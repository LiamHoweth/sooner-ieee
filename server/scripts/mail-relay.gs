/**
 * IEEE Sooners website mail relay (Google Apps Script).
 *
 * Railway's Hobby plan blocks SMTP, so the API posts each email here over HTTPS and this script
 * sends it from the Google account that owns it (the chapter Gmail). Free, no extra service.
 * Setup and handover: docs/BACKEND.md → "Email".
 *
 * Script property SECRET must equal the API's MAIL_RELAY_SECRET. Without it, nothing is sent.
 */

const MAX_RECIPIENTS = 10;
const MAX_SUBJECT = 200;
const MAX_BODY = 20000;
// A ceiling on emails per day, below Gmail's own quota, so a leaked secret can't turn the chapter
// account into a spam cannon (and leaves room for password resets).
const MAX_PER_DAY = 60;
// Every email says where it came from, so a forged one stands out.
const SUBJECT_PREFIX = '[IEEE Sooners website] ';

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const secret = PropertiesService.getScriptProperties().getProperty('SECRET');
    if (!secret || body.secret !== secret) return reply({ ok: false, error: 'unauthorized' });

    const to = Array.isArray(body.to) ? body.to.filter(isEmail).slice(0, MAX_RECIPIENTS) : [];
    if (to.length === 0) return reply({ ok: false, error: 'no valid recipients' });

    if (!countToday()) return reply({ ok: false, error: 'daily limit reached' });

    const options = { name: 'IEEE Sooners website' };
    if (isEmail(body.replyTo)) options.replyTo = body.replyTo;
    MailApp.sendEmail(
      to.join(','),
      (SUBJECT_PREFIX + String(body.subject || 'Message')).slice(0, MAX_SUBJECT),
      String(body.text || '').slice(0, MAX_BODY),
      options,
    );
    return reply({ ok: true });
  } catch (error) {
    return reply({ ok: false, error: String(error) });
  }
}

/** Run this once from the editor: it asks for permission to send email and sends you a test. */
function sendTest() {
  const me = Session.getActiveUser().getEmail();
  MailApp.sendEmail(me, 'IEEE Sooners mail relay works', 'The website can now send email through this account.');
}

/** Counts one send against today's limit. Returns false once the limit is reached. */
function countToday() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const props = PropertiesService.getScriptProperties();
    const today = Utilities.formatDate(new Date(), 'America/Chicago', 'yyyy-MM-dd');
    const count = props.getProperty('COUNT_DATE') === today ? Number(props.getProperty('COUNT') || 0) : 0;
    if (count >= MAX_PER_DAY) return false;
    props.setProperties({ COUNT_DATE: today, COUNT: String(count + 1) });
    return true;
  } finally {
    lock.releaseLock();
  }
}

function isEmail(value) {
  return typeof value === 'string' && /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(value);
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
