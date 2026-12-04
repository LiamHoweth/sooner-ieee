'use client';

import { CheckCircle2, Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { isEmail } from '@/components/contact-form';
import { api, ApiError, apiConfigured } from '@/lib/api';
import { chapter } from '@/lib/chapter-content';
import { sitePath } from '@/lib/site-path';

// Levels and ways to help follow the chapter's sponsorship packet (2025-26). The
// values must match LEVELS and INTERESTS in server/src/sponsors.ts.
const LEVELS = [
  {
    value: 'crimson',
    name: 'Crimson',
    amount: '$100+',
    benefits: 'Your organization’s name and link on our website, and a thank-you on our social media.',
  },
  {
    value: 'gold',
    name: 'Gold',
    amount: '$1,000+',
    benefits: 'Everything in Crimson, plus your logo on team shirts and event banners, and access to our student resume bank.',
  },
  {
    value: 'diamond',
    name: 'Diamond',
    amount: '$2,500+',
    benefits: 'Everything in Gold, plus premier logo placement on the website, shirts and banners, and priority for future collaborations.',
  },
  {
    value: 'in-kind',
    name: 'Non-monetary',
    amount: 'Time, equipment or expertise',
    benefits: 'Workshops, equipment, software or mentorship. We recognize it at the level that matches its estimated value.',
  },
  {
    value: 'not-sure',
    name: 'Not sure yet',
    amount: '',
    benefits: 'Tell us what you have in mind and the officers will walk you through the options.',
  },
];

const INTERESTS = [
  { value: 'workshop', label: 'Host a workshop or industry event', hint: 'A hands-on session, guest lecture or networking night.' },
  { value: 'equipment', label: 'Provide equipment or resources', hint: 'Parts, tools or software licenses for projects and competitions.' },
  { value: 'mentorship', label: 'Mentor students', hint: 'Career advice, internships or a visit to your site.' },
  { value: 'recruiting', label: 'Recruit at our events', hint: 'Meet members at our events, competitions and workshops.' },
  { value: 'conference', label: 'Support our conference team', hint: 'Help send our robotics team and competitors to the IEEE Region 5 Conference.' },
  { value: 'other', label: 'Something else', hint: '' },
];

// Mirrors applicationSchema in server/src/sponsors.ts.
const LIMITS = { organization: 160, contactName: 120, email: 200, phone: 40, website: 300, timeline: 160, message: 4000 };

type Values = {
  organization: string;
  contactName: string;
  email: string;
  phone: string;
  website: string;
  budget: string;
  timeline: string;
  message: string;
};
type Field = keyof Values;
type Errors = Partial<Record<Field, string>>;

const EMPTY: Values = { organization: '', contactName: '', email: '', phone: '', website: '', budget: '', timeline: '', message: '' };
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
  if (!LEVELS.some((level) => level.value === values.budget)) errors.budget = 'Choose a sponsorship level.';
  if (values.timeline.trim().length > LIMITS.timeline) errors.timeline = `Keep this under ${LIMITS.timeline} characters.`;
  if (values.message.trim().length > LIMITS.message) errors.message = `Keep it under ${LIMITS.message} characters.`;
  return errors;
}

type Status = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'error'; message: string };

export function SponsorApplicationForm() {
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

  function update(field: Field, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
    // Re-check as they type only once a field has been flagged, so errors clear without nagging.
    if (touched[field]) setErrors((previous) => ({ ...previous, [field]: validate({ ...values, [field]: value })[field] }));
  }

  function blur(field: Field) {
    // Show the visitor the address that will be sent.
    const next = field === 'website' ? { ...values, website: normalizeWebsite(values.website) } : values;
    if (next.website !== values.website) setValues(next);
    setTouched((previous) => ({ ...previous, [field]: true }));
    setErrors((previous) => ({ ...previous, [field]: validate(next)[field] }));
  }

  function focusField(field: Field) {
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
      interests: form.getAll('interests').filter((value): value is string => typeof value === 'string'),
      budget: values.budget,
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
      // A field-level problem from the server shows beside that field too.
      const reported = apiError?.field ?? '';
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
        <h3>Thank you. Your application is in.</h3>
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
          <h3>Applications open soon.</h3>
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
  const textField = (field: Exclude<Field, 'budget'>) => ({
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

      {/* Sent as `budget`, the API's name for the sponsorship level. */}
      <fieldset className="apply-levels" aria-describedby={describedBy('budget')} data-invalid={errors.budget ? '' : undefined}>
        <legend>Sponsorship level</legend>
        {fieldMessage('budget')}
        {LEVELS.map((level) => (
          <label key={level.value}>
            <input
              type="radio"
              name="budget"
              value={level.value}
              required
              checked={values.budget === level.value}
              onChange={(event) => {
                setValues((previous) => ({ ...previous, budget: event.target.value }));
                setErrors((previous) => ({ ...previous, budget: undefined }));
              }}
            />
            <span className="apply-level-name">
              {level.name}
              {level.amount && <span className="apply-level-amount">{level.amount}</span>}
            </span>
            <span className="apply-level-benefits">{level.benefits}</span>
          </label>
        ))}
      </fieldset>

      <fieldset className="apply-interests">
        <legend>
          How would you like to get involved? <small>(optional, pick any)</small>
        </legend>
        {INTERESTS.map((interest) => (
          <label key={interest.value}>
            <input type="checkbox" name="interests" value={interest.value} />
            <span>
              {interest.label}
              {interest.hint && <small className="apply-interest-hint">{interest.hint}</small>}
            </span>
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
          {status.kind === 'sending' ? 'Sending…' : 'Send application'}
        </button>
        <p aria-live="polite" className={status.kind === 'error' ? 'apply-error' : 'apply-note'}>
          {status.kind === 'error' ? (
            status.message
          ) : (
            <>
              We only use your details to arrange sponsorship, with our treasurer and the OU Foundation if you give.
              Declined applications are deleted after two years. <a href={sitePath('/privacy#privacy')}>Privacy</a>
            </>
          )}
        </p>
      </div>
    </form>
  );
}
