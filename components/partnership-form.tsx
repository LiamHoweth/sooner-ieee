'use client';

import { CheckCircle2, Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { isEmail } from '@/components/contact-form';
import { api, ApiError, apiConfigured } from '@/lib/api';
import { chapter } from '@/lib/chapter-content';
import { partnershipWays } from '@/lib/partnership-packet';
import { sitePath } from '@/lib/site-path';

// The choices are the five ways to partner from the chapter's 2026-27 partnership packet
// (lib/partnership-packet.ts), which replaced the 2025-26 sponsorship packet and its levels,
// plus "Something else". Each value is sent in `interests` and must be in INTERESTS in
// server/src/sponsors.ts; the admin inbox labels them in components/admin/inbox-panel.tsx.
// The API keeps its old names (/api/sponsor-applications) on purpose.
const WAYS = [
  ...partnershipWays.map((way) => ({ value: way.value, name:way.title, detail: way.description })),
  { value: 'other', name: 'Something else', detail: 'Another idea, or not sure yet? Tell us about it in the message below.' },
];

// Mirrors applicationSchema in server/src/sponsors.ts.
const LIMITS = { organization: 160, contactName: 120, email: 200, phone: 40, website: 300, timeline: 160, message: 4000 };

type Values = {
  organization: string;
  contactName: string;
  email: string;
  phone: string;
  website: string;
  interests: string[];
  timeline: string;
  message: string;
};
type Field = keyof Values;
type TextField = Exclude<Field, 'interests'>;
type Errors = Partial<Record<Field, string>>;

const EMPTY: Values = {
  organization: '',
  contactName: '',
  email: '',
  phone: '',
  website: '',
  interests: [],
  timeline: '',
  message: '',
};
// Form order, so the first problem gets focus.
const FIELDS = Object.keys(EMPTY) as Field[];

const HINTS: Partial<Record<Field, string>> = {
  website: 'For example acme.com. We add https:// if it is missing.',
};

/** "acme.com" becomes "https://acme.com"; the server only accepts http(s) links. */
function normalizeWebsite(raw: string) {
  const value = raw.trim();
  if (!value || /^[a-z][a-z\d+.-]*:/i.test(value)) return value;
  return `https://${value.replace(/^\/+/, '')}`;
}

function isWebsite(value: string) {
  if (!/^https?:\/\//i.test(value) || /\s/.test(value)) return false;
  try {
    const { hostname } = new URL(value);
    return /^[^.]+(\.[^.]+)+$/.test(hostname);
  } catch {
    return false;
  }
}

function validate(values: Values): Errors {
  const errors: Errors = {};
  const organization = values.organization.trim();
  const contactName = values.contactName.trim();
  const email = values.email.trim();
  const website = normalizeWebsite(values.website);
  if (!organization) errors.organization = 'Enter your organization.';
  else if (organization.length > LIMITS.organization) errors.organization = `Keep this under ${LIMITS.organization} characters.`;
  if (!contactName) errors.contactName = 'Enter your name.';
  else if (contactName.length > LIMITS.contactName) errors.contactName = `Keep your name under ${LIMITS.contactName} characters.`;
  if (!email) errors.email = 'Enter your work email.';
  else if (!isEmail(email) || email.length > LIMITS.email) errors.email = 'Enter an email address like name@example.com.';
  if (values.phone.trim().length > LIMITS.phone) errors.phone = `Keep this under ${LIMITS.phone} characters.`;
  if (website && !isWebsite(website)) errors.website = 'Enter a web address like acme.com.';
  else if (website.length > LIMITS.website) errors.website = `Keep this under ${LIMITS.website} characters.`;
  if (!values.interests.some((value) => WAYS.some((way) => way.value === value)))
    errors.interests = 'Choose at least one way to partner.';
  if (values.timeline.trim().length > LIMITS.timeline) errors.timeline = `Keep this under ${LIMITS.timeline} characters.`;
  if (values.message.trim().length > LIMITS.message) errors.message = `Keep it under ${LIMITS.message} characters.`;
  return errors;
}

type Status = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'error'; message: string };

export function PartnershipForm() {
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);

  // Move focus to the confirmation so screen readers announce it.
  useEffect(() => {
    if (status.kind === 'sent') doneRef.current?.focus();
  }, [status.kind]);

  function update(field: TextField, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
    // Re-check as they type only once a field has been flagged, so errors clear without nagging.
    if (touched[field]) setErrors((previous) => ({ ...previous, [field]: validate({ ...values, [field]: value })[field] }));
  }

  function blur(field: TextField) {
    // Show the visitor the address that will be sent.
    const next = field === 'website' ? { ...values, website: normalizeWebsite(values.website) } : values;
    if (next.website !== values.website) setValues(next);
    setTouched((previous) => ({ ...previous, [field]: true }));
    setErrors((previous) => ({ ...previous, [field]: validate(next)[field] }));
  }

  function toggleWay(value: string, checked: boolean) {
    // Kept in the order the choices are listed, so the inbox reads the same way.
    const interests = WAYS.map((way) => way.value).filter((option) =>
      option === value ? checked : values.interests.includes(option),
    );
    setValues((previous) => ({ ...previous, interests }));
    // Like the text fields: only re-checked once flagged, so the error clears on the first tick.
    if (touched.interests) setErrors((previous) => ({ ...previous, interests: validate({ ...values, interests }).interests }));
  }

  function focusField(field: Field) {
    // For the choices this is the first checkbox.
    formRef.current?.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();
  }

  async function onSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    setTouched(Object.fromEntries(FIELDS.map((name) => [name, true])));
    const first = FIELDS.find((name) => found[name]);
    if (first) {
      setStatus({ kind: 'idle' });
      focusField(first);
      return;
    }

    const form = new FormData(event.currentTarget);
    const fax = form.get('fax');
    const website = normalizeWebsite(values.website);
    setValues((previous) => ({ ...previous, website }));
    const body = {
      organization: values.organization.trim(),
      contactName: values.contactName.trim(),
      email: values.email.trim(),
      phone: values.phone.trim(),
      website,
      interests: values.interests,
      timeline: values.timeline.trim(),
      message: values.message.trim(),
      fax: typeof fax === 'string' ? fax : '',
    };
    setStatus({ kind: 'sending' });
    try {
      await api('/api/sponsor-applications', { method: 'POST', body });
      setStatus({ kind: 'sent' });
    } catch (error) {
      const apiError = error instanceof ApiError ? error : null;
      const message = apiError?.message ?? 'Something went wrong.';
      // A field-level problem from the server shows beside that field too. Array
      // problems come back as "interests.0", so only the first part counts.
      const reported = apiError?.field?.split('.')[0] ?? '';
      const serverField = (FIELDS as string[]).includes(reported) ? (reported as Field) : undefined;
      if (serverField) {
        // Client checks passed, so this is the only error to show.
        setErrors({ [serverField]: message });
        focusField(serverField);
      }
      setStatus({ kind: 'error', message });
    }
  }

  if (status.kind === 'sent') {
    return (
      <div className="apply-done" ref={doneRef} tabIndex={-1}>
        <CheckCircle2 aria-hidden="true" />
        <h3>Thank you. Your message is in.</h3>
        <p>
          The officers will reply by email, usually within a week. Questions in the meantime go to{' '}
          <a href={`mailto:${chapter.email}`}>{chapter.email}</a>.
        </p>
      </div>
    );
  }

  if (!apiConfigured) {
    return (
      <div className="empty-panel">
        <div>
          <h3>Partnership inquiries open here soon.</h3>
          <p>
            Until then, email <a href={`mailto:${chapter.email}`}>{chapter.email}</a> and the officers will follow up.
          </p>
        </div>
      </div>
    );
  }

  // Same inline message pattern as the contact form (styles under "contact" in globals.css).
  const describedBy = (field: Field) => `apply-${field}-msg`;
  const fieldMessage = (field: Field) => (
    <span className={errors[field] ? 'contact-msg contact-msg-error' : 'contact-msg'} id={describedBy(field)}>
      <span>{errors[field] ?? HINTS[field] ?? ''}</span>
    </span>
  );
  // Props shared by every text field.
  const textField = (field: TextField) => ({
    name: field,
    maxLength: LIMITS[field],
    value: values[field],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => update(field, event.target.value),
    onBlur: () => blur(field),
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': describedBy(field),
  });

  return (
    <form className="apply-form" ref={formRef} onSubmit={onSubmit} noValidate aria-busy={status.kind === 'sending'}>
      <div className="apply-grid">
        <label>
          <span>Organization</span>
          <input {...textField('organization')} required autoComplete="organization" />
          {fieldMessage('organization')}
        </label>
        <label>
          <span>Your name</span>
          <input {...textField('contactName')} required autoComplete="name" />
          {fieldMessage('contactName')}
        </label>
        <label>
          <span>Work email</span>
          <input {...textField('email')} type="email" required autoComplete="email" />
          {fieldMessage('email')}
        </label>
        <label>
          <span>
            Phone <small>(optional)</small>
          </span>
          <input {...textField('phone')} type="tel" autoComplete="tel" />
          {fieldMessage('phone')}
        </label>
        <label>
          <span>
            Website <small>(optional)</small>
          </span>
          {/* Text, not type="url", so "acme.com" is accepted; https:// is added on blur. */}
          <input
            {...textField('website')}
            inputMode="url"
            autoComplete="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
          {fieldMessage('website')}
        </label>
      </div>

      {/* Required: at least one. No `required` on the boxes, which would announce each one as required. */}
      <fieldset className="apply-ways" aria-describedby={describedBy('interests')} data-invalid={errors.interests ? '' : undefined}>
        <legend>
          How would you like to partner? <small>(choose one or more)</small>
        </legend>
        {fieldMessage('interests')}
        {WAYS.map((way) => (
          <label key={way.value}>
            <input
              type="checkbox"
              name="interests"
              value={way.value}
              checked={values.interests.includes(way.value)}
              onChange={(event) => toggleWay(way.value, event.target.checked)}
            />
            <span className="apply-way-name">{way.name}</span>
            <span className="apply-way-detail">{way.detail}</span>
          </label>
        ))}
      </fieldset>

      <label>
        <span>
          Timing <small>(optional)</small>
        </span>
        <input {...textField('timeline')} placeholder="e.g. a talk in February" />
        {fieldMessage('timeline')}
      </label>
      <label>
        <span>
          Anything else? <small>(optional)</small>
        </span>
        <textarea {...textField('message')} rows={5} />
        {fieldMessage('message')}
      </label>

      {/* Spam trap: hidden from people and screen readers. */}
      <label className="apply-trap" aria-hidden="true">
        Fax
        <input name="fax" tabIndex={-1} autoComplete="off" />
      </label>

      <div className="apply-actions">
        <button className="button button-crimson" type="submit" disabled={status.kind === 'sending'}>
          <Send aria-hidden="true" />
          {status.kind === 'sending' ? 'Sending…' : 'Send'}
        </button>
        <p aria-live="polite" className={status.kind === 'error' ? 'apply-error' : 'apply-note'}>
          {status.kind === 'error' ? (
            status.message
          ) : (
            <>
              We only use your details to arrange a partnership, with our treasurer and the OU Foundation if you give.
              Declined inquiries are deleted after two years. <a href={sitePath('/privacy#privacy')}>Privacy</a>
            </>
          )}
        </p>
      </div>
    </form>
  );
}
