import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { z } from 'zod';

import {
  type Admin,
  adminForToken,
  allow,
  cancelResets,
  checkLogin,
  clearThrottle,
  endAllSessions,
  findAdminByLogin,
  getAdmin,
  hashPassword,
  hit,
  limited,
  listAdmins,
  logout,
  newToken,
  passwordProblem,
  sha256,
  startSession,
  verifyPassword,
} from './auth.js';
import type { Config } from './config.js';
import { audit, type Db, now } from './db.js';
import { createInvite, INVITE_DAYS, inviteSchema, listPendingInvites, pendingInvite, revokeInvite, useInvite } from './invites.js';
import type { Mailer } from './mail.js';
import { ipBucket } from './net.js';
import { deleteMessage, listMessages, messageSchema, messageUpdateSchema, saveMessage, unreadMessages, updateMessage } from './messages.js';
import {
  deletePost,
  getPost,
  getPublished,
  listAll,
  listPublished,
  postInputSchema,
  referencedUploads,
  savePost,
  serializePost,
} from './posts.js';
import {
  applicationSchema,
  applicationsCsv,
  applicationUpdateSchema,
  deleteApplication,
  listApplications,
  saveApplication,
  updateApplication,
} from './sponsors.js';
import { deleteUpload, findUpload, listUploads, MAX_UPLOAD_BYTES, saveUpload, uploadFileName, uploadsExist } from './uploads.js';

type Env = { Variables: { admin: Admin; token: string } };

export const VERSION = '1.0.0';

const loginSchema = z.object({
  login: z.string().trim().min(1).max(200),
  password: z.string().min(1).max(1024),
  remember: z.boolean().default(false),
});

const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,32}$/, 'Usernames are 3–32 letters, numbers, dots, dashes or underscores');

const newAdminSchema = z.object({
  username,
  email: z.string().trim().toLowerCase().email('Use a valid email address').max(200),
  displayName: z.string().trim().min(1).max(80),
  role: z.enum(['owner', 'admin']).default('admin'),
  password: z.string(),
});

/** Most JSON bodies are a few hundred bytes; routes that need more set their own limit. */
const smallBody = bodyLimit({ maxSize: 16 * 1024 });

// Sign-in throttles. Failures count per account from one address (so a stranger can't lock an
// officer out everywhere) and, more loosely, per account from everywhere (so a botnet can't
// guess forever). Successful sign-ins don't count.
const LOGIN_WINDOW = 15 * 60;
const LOGIN_FAILS_PER_ADDRESS = 10;
const LOGIN_FAILS_PER_ACCOUNT_HOUR = 50;
const ALERTS_PER_HOUR = 30;
const UPLOADS_PER_DAY = 150;
const UPLOAD_BYTES_PER_DAY = 500 * 1024 * 1024;

/** A whole-number query parameter clamped to [min, max], or the fallback when missing or not a number. */
function intParam(value: string | undefined, fallback: number, min: number, max: number) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? Math.min(Math.max(parsed, min), max) : fallback;
}

/** A positive pixel size from the upload form, or null. */
function pixelSize(value: unknown) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= 20000 ? parsed : undefined;
}

const inviteTokenSchema = z.object({ token: z.string().min(20).max(200) });

const acceptInviteSchema = inviteTokenSchema.extend({
  username,
  email: z.string().trim().toLowerCase().email('Use a valid email address').max(200),
  displayName: z.string().trim().min(1, 'Add your name').max(80),
  password: z.string(),
  remember: z.boolean().default(false),
});

const adminUpdateSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  email: z.string().trim().toLowerCase().email().max(200).optional(),
  role: z.enum(['owner', 'admin']).optional(),
  disabled: z.boolean().optional(),
  password: z.string().optional(),
});

export function createApp({ db, config, mailer }: { db: Db; config: Config; mailer: Mailer }) {
  const app = new Hono<Env>();

  const uploadUrl = (id: string) => {
    const fileName = uploadFileName(db, id);
    return fileName ? `${config.publicApiUrl}/uploads/${fileName}` : '';
  };

  // Who hears about new partnership inquiries and contact messages: NOTIFY_EMAILS, which
  // defaults to the chapter inbox (ieee@ou.edu).
  const alertRecipients = () => config.notifyEmails;

  // The rate-limit bucket for this request's client (see ipBucket for IPv6).
  const clientIp = (c: Context) => {
    if (config.trustProxy) {
      // Railway documents X-Real-IP as the client address. Fall back to the last X-Forwarded-For
      // hop, the one the proxy appended; earlier entries are client-supplied.
      const forwarded = c.req.header('x-real-ip')?.trim() || c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim();
      if (forwarded) return ipBucket(forwarded);
    }
    const incoming = (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming;
    return ipBucket(incoming?.socket?.remoteAddress ?? 'unknown');
  };

  // Form alerts share one hourly budget, so a flood of submissions can't use up the mail quota
  // that password resets and invites also need. Everything is still saved to the inbox.
  const sendAlert = (subject: string, text: string, replyTo: string) => {
    if (!allow(db, 'alerts:hour', ALERTS_PER_HOUR, 3600)) {
      console.warn('[mail] alert skipped: hourly alert limit reached');
      return;
    }
    void mailer.send(alertRecipients(), subject, text, { replyTo });
  };

  const readJson = async (c: Context): Promise<{ body: unknown } | { error: Response }> => {
    try {
      return { body: await c.req.json() };
    } catch {
      return { error: c.json({ error: 'Send JSON.' }, 400) };
    }
  };

  const parse = async <T extends z.ZodTypeAny>(c: Context, schema: T) => {
    const json = await readJson(c);
    if ('error' in json) return { error: json.error } as const;
    return validate(c, schema, json.body);
  };

  const validate = <T extends z.ZodTypeAny>(c: Context, schema: T, body: unknown) => {
    const result = schema.safeParse(body);
    if (!result.success) {
      const issue = result.error.issues[0];
      return { error: c.json({ error: issue?.message ?? 'Check the form.', field: issue?.path.join('.') }, 400) } as const;
    }
    return { data: result.data as z.infer<T> } as const;
  };

  app.use('*', secureHeaders({ crossOriginResourcePolicy: 'cross-origin' }));
  app.use(
    '/api/*',
    cors({
      origin: (origin) => (config.allowedOrigins.includes(origin) ? origin : null),
      allowHeaders: ['Authorization', 'Content-Type'],
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      maxAge: 600,
    }),
  );
  app.use('/api/*', async (c, next) => {
    await next();
    c.header('Cache-Control', c.res.headers.get('Cache-Control') ?? 'no-store');
  });

  // ------------------------------------------------------------------ public
  app.get('/api/health', (c) => {
    db.prepare('SELECT 1').get();
    return c.json({ ok: true, version: VERSION, email: mailer.enabled });
  });

  app.get('/api/posts', (c) => {
    const limit = intParam(c.req.query('limit'), 12, 1, 50);
    const offset = intParam(c.req.query('offset'), 0, 0, 100000);
    const category = c.req.query('category') || undefined;
    const posts = listPublished(db, limit, offset, category).map((row) => serializePost(row, uploadUrl));
    c.header('Cache-Control', 'public, max-age=30');
    return c.json({ posts });
  });

  app.get('/api/posts/:slug', (c) => {
    const row = getPublished(db, c.req.param('slug'));
    if (!row) return c.json({ error: 'Post not found.' }, 404);
    c.header('Cache-Control', 'public, max-age=30');
    return c.json({ post: serializePost(row, uploadUrl) });
  });

  app.get('/uploads/:file', (c) => {
    const upload = findUpload(db, config.dataDir, c.req.param('file'));
    if (!upload) return c.text('Not found', 404);
    return new Response(Readable.toWeb(upload.stream()) as ReadableStream, {
      headers: {
        'Content-Type': upload.mime,
        'Content-Length': String(upload.size),
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  });

  // The partnership form. Route and table keep the old "sponsor" names so cached forms still work.
  app.post('/api/sponsor-applications', bodyLimit({ maxSize: 64 * 1024 }), async (c) => {
    if (!allow(db, `apply:${clientIp(c)}`, 5, 3600)) {
      return c.json({ error: 'Too many inquiries from this connection. Email ieee@ou.edu instead.' }, 429);
    }
    const parsed = await parse(c, applicationSchema);
    if ('error' in parsed) return parsed.error;
    const input = parsed.data;
    if (input.fax) return c.json({ ok: true }); // honeypot: pretend success, store nothing
    const id = saveApplication(db, input);
    sendAlert(
      `New partnership inquiry: ${input.organization}`,
      `${input.contactName} <${input.email}> from ${input.organization} sent a partnership inquiry to IEEE Sooners.\n\n` +
        // Only a cached copy of the old form still sends a level.
        `Interests: ${input.interests.join(', ') || 'not specified'}\n${input.budget ? `Level: ${input.budget}\n` : ''}` +
        `Timeline: ${input.timeline || 'not specified'}\n\n${input.message}\n\nReview it in the admin area: ${config.adminUrl}`,
      input.email,
    );
    return c.json({ ok: true, id }, 201);
  });

  // Contact form. The response never says whether a message was stored, so bots learn nothing.
  app.post('/api/messages', bodyLimit({ maxSize: 64 * 1024 }), async (c) => {
    if (!allow(db, `contact:${clientIp(c)}`, 5, 600)) {
      return c.json({ error: 'Too many messages from this connection. Wait a few minutes, or email ieee@ou.edu.' }, 429);
    }
    const json = await readJson(c);
    if ('error' in json) return json.error;
    // Honeypot: checked before validation so a bot gets the same answer whatever else it sends.
    const trap = (json.body as { website?: unknown } | null)?.website;
    if (typeof trap === 'string' && trap.trim() !== '') return c.json({ ok: true }, 201);
    const parsed = validate(c, messageSchema, json.body);
    if ('error' in parsed) return parsed.error;
    const input = parsed.data;
    saveMessage(db, input);
    sendAlert(
      `New ${input.topic.toLowerCase()} message: ${input.name}`,
      `${input.name} <${input.email}>${input.organization ? ` from ${input.organization}` : ''} sent a message through the contact form.\n\n` +
        `Topic: ${input.topic}\n\n${input.message}\n\nReply to this email to answer them, then archive it in the admin inbox: ${config.adminUrl}`,
      input.email,
    );
    return c.json({ ok: true }, 201);
  });

  // -------------------------------------------------------------------- auth
  app.post('/api/auth/login', bodyLimit({ maxSize: 8 * 1024 }), async (c) => {
    const parsed = await parse(c, loginSchema);
    if ('error' in parsed) return parsed.error;
    const { login: name, password, remember } = parsed.data;
    const ip = clientIp(c);
    // Key per account (by id, so username and email share one budget), or per typed name for unknown accounts.
    const account = findAdminByLogin(db, name)?.id ?? `name:${name.toLowerCase()}`;
    const fromHere = `login-fail:${account}:${ip}`;
    const everywhere = `login-fail:${account}`;
    if (
      !allow(db, `login-ip:${ip}`, 30, LOGIN_WINDOW) ||
      limited(db, fromHere, LOGIN_FAILS_PER_ADDRESS, LOGIN_WINDOW) ||
      limited(db, everywhere, LOGIN_FAILS_PER_ACCOUNT_HOUR, 3600)
    ) {
      return c.json({ error: 'Too many sign-in attempts. Wait 15 minutes and try again.' }, 429);
    }
    const admin = await checkLogin(db, name, password);
    if (!admin) {
      hit(db, fromHere, LOGIN_WINDOW);
      hit(db, everywhere, 3600);
      return c.json({ error: 'That username or password is not right.' }, 401);
    }
    clearThrottle(db, fromHere);
    audit(db, admin.id, 'login');
    return c.json(startSession(db, admin.id, remember, c.req.header('user-agent') ?? ''));
  });

  app.post('/api/auth/forgot', bodyLimit({ maxSize: 8 * 1024 }), async (c) => {
    const parsed = await parse(c, z.object({ login: z.string().trim().min(1).max(200) }));
    if ('error' in parsed) return parsed.error;
    const generic = c.json({
      ok: true,
      emailEnabled: mailer.enabled,
      message: mailer.enabled
        ? 'If that account exists, a reset link is on its way to its email.'
        : 'Email is not set up yet. Ask the site owner to reset your password.',
    });
    if (!mailer.enabled || !allow(db, `forgot:${clientIp(c)}`, 5, 3600)) return generic;
    const admin = findAdminByLogin(db, parsed.data.login);
    if (!admin || admin.disabled_at) return generic;
    // One live link at a time: a new request cancels older ones.
    cancelResets(db, admin.id);
    const token = newToken();
    db.prepare('INSERT INTO password_resets (token_hash, admin_id, expires_at) VALUES (?, ?, ?)').run(
      sha256(token),
      admin.id,
      new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    );
    void mailer.send(
      [admin.email],
      'Reset your IEEE Sooners admin password',
      `Hi ${admin.display_name},\n\nUse this link within an hour to choose a new password:\n${config.adminUrl}#reset=${token}\n\nIf you did not ask for this, ignore this email.`,
    );
    audit(db, admin.id, 'password-reset-requested');
    return generic;
  });

  app.post('/api/auth/reset', bodyLimit({ maxSize: 8 * 1024 }), async (c) => {
    const parsed = await parse(c, z.object({ token: z.string().min(20).max(200), password: z.string() }));
    if ('error' in parsed) return parsed.error;
    const problem = passwordProblem(parsed.data.password);
    if (problem) return c.json({ error: problem }, 400);
    if (!allow(db, `reset:${clientIp(c)}`, 20, 900)) return c.json({ error: 'Too many attempts. Wait 15 minutes and try again.' }, 429);
    const tokenHash = sha256(parsed.data.token);
    const row = db.prepare('SELECT admin_id FROM password_resets WHERE token_hash = ?').get(tokenHash) as { admin_id: number } | undefined;
    // Burn the link before the slow hash, in one statement, so two requests can't both use it.
    const burned = db
      .prepare('UPDATE password_resets SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?')
      .run(now(), tokenHash, now()).changes;
    const target = row ? getAdmin(db, row.admin_id) : undefined;
    if (!row || burned !== 1 || !target || target.disabled_at) {
      return c.json({ error: 'That reset link has expired. Ask for a new one.' }, 400);
    }
    db.prepare('UPDATE admins SET password_hash = ?, updated_at = ? WHERE id = ?').run(
      await hashPassword(parsed.data.password),
      now(),
      row.admin_id,
    );
    cancelResets(db, row.admin_id);
    endAllSessions(db, row.admin_id);
    audit(db, row.admin_id, 'password-reset');
    return c.json({ ok: true });
  });

  // Invite links. Tokens travel in the body, not the URL, so they stay out of request logs.
  const inviteGone = (c: Context) => c.json({ error: 'This invite link has expired or was already used. Ask an owner for a new one.' }, 410);

  app.post('/api/invites/lookup', bodyLimit({ maxSize: 8 * 1024 }), async (c) => {
    if (!allow(db, `invite:${clientIp(c)}`, 30, 900)) return c.json({ error: 'Too many attempts. Wait 15 minutes and try again.' }, 429);
    const parsed = await parse(c, inviteTokenSchema);
    if ('error' in parsed) return parsed.error;
    const invite = pendingInvite(db, parsed.data.token);
    if (!invite) return inviteGone(c);
    return c.json({ invite: { email: invite.email, displayName: invite.displayName, role: invite.role, expiresAt: invite.expiresAt } });
  });

  app.post('/api/invites/accept', bodyLimit({ maxSize: 8 * 1024 }), async (c) => {
    if (!allow(db, `invite:${clientIp(c)}`, 30, 900)) return c.json({ error: 'Too many attempts. Wait 15 minutes and try again.' }, 429);
    const parsed = await parse(c, acceptInviteSchema);
    if ('error' in parsed) return parsed.error;
    const input = parsed.data;
    const problem = passwordProblem(input.password);
    if (problem) return c.json({ error: problem, field: 'password' }, 400);
    const preview = pendingInvite(db, input.token);
    if (!preview) return inviteGone(c);
    // An invite made for a specific address can only create an account with that address.
    if (preview.email && preview.email !== input.email) {
      return c.json({ error: `This invite is for ${preview.email}. Use that address, or ask an owner for a new invite.`, field: 'email' }, 400);
    }
    const passwordHash = await hashPassword(input.password);
    // Re-check inside one transaction so two tabs can't both use the same link.
    db.exec('BEGIN IMMEDIATE');
    let adminId = 0;
    try {
      const invite = pendingInvite(db, input.token);
      if (!invite) {
        db.exec('ROLLBACK');
        return inviteGone(c);
      }
      const stamp = now();
      const result = db
        .prepare(`INSERT INTO admins (username, email, display_name, role, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(input.username, input.email, input.displayName, invite.role, passwordHash, stamp, stamp);
      adminId = Number(result.lastInsertRowid);
      useInvite(db, invite.id, adminId);
      audit(db, adminId, 'invite-accepted', input.username);
      db.exec('COMMIT');
    } catch {
      db.exec('ROLLBACK');
      return c.json({ error: 'That username or email is already in use.' }, 409);
    }
    return c.json(startSession(db, adminId, input.remember, c.req.header('user-agent') ?? ''), 201);
  });

  // Everything below needs a signed-in admin.
  app.use('/api/auth/me', requireAdmin);
  app.use('/api/auth/logout', requireAdmin);
  app.use('/api/auth/password', requireAdmin);
  app.use('/api/admin/*', requireAdmin);

  async function requireAdmin(c: Context<Env>, next: () => Promise<void>) {
    const header = c.req.header('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const admin = token ? adminForToken(db, token) : null;
    if (!admin) return c.json({ error: 'Sign in again.' }, 401);
    c.set('admin', admin);
    c.set('token', token);
    await next();
  }

  const ownerOnly = (c: Context<Env>) =>
    c.get('admin').role === 'owner' ? null : c.json({ error: 'Only an owner can do that.' }, 403);

  app.get('/api/auth/me', (c) => c.json({ admin: c.get('admin'), emailEnabled: mailer.enabled }));

  app.patch('/api/auth/me', smallBody, async (c) => {
    const parsed = await parse(
      c,
      z.object({
        displayName: z.string().trim().min(1).max(80),
        email: z.string().trim().toLowerCase().email().max(200),
        password: z.string().max(1024).optional(),
      }),
    );
    if ('error' in parsed) return parsed.error;
    const admin = c.get('admin');
    const emailChanged = parsed.data.email !== admin.email;
    if (emailChanged) {
      // The email is where reset links go, so changing it needs the password: a stolen session
      // alone must not be enough to take the account over.
      if (!allow(db, `pwcheck:${admin.id}`, 10, 900)) return c.json({ error: 'Too many attempts. Wait 15 minutes and try again.' }, 429);
      const row = db.prepare('SELECT password_hash FROM admins WHERE id = ?').get(admin.id) as { password_hash: string };
      if (!parsed.data.password || !(await verifyPassword(parsed.data.password, row.password_hash))) {
        return c.json({ error: 'Enter your current password to change your email.', field: 'password' }, 400);
      }
    }
    try {
      db.prepare('UPDATE admins SET display_name = ?, email = ?, updated_at = ? WHERE id = ?').run(
        parsed.data.displayName,
        parsed.data.email,
        now(),
        admin.id,
      );
    } catch {
      return c.json({ error: 'Another admin already uses that email.' }, 409);
    }
    if (emailChanged) {
      cancelResets(db, admin.id);
      audit(db, admin.id, 'email-changed');
      void mailer.send(
        [admin.email],
        'Your IEEE Sooners admin email was changed',
        `Hi ${admin.display_name},\n\nThe email on your IEEE Sooners admin account (@${admin.username}) was changed to ${parsed.data.email}.\n\n` +
          `If you didn't do this, tell a site owner straight away so they can disable the account.`,
      );
    }
    return c.json({ admin: getAdmin(db, admin.id) });
  });

  app.post('/api/auth/logout', (c) => {
    logout(db, c.get('token'));
    return c.json({ ok: true });
  });

  app.post('/api/auth/password', smallBody, async (c) => {
    const parsed = await parse(c, z.object({ current: z.string().max(1024), next: z.string() }));
    if ('error' in parsed) return parsed.error;
    const admin = c.get('admin');
    if (!allow(db, `pwcheck:${admin.id}`, 10, 900)) return c.json({ error: 'Too many attempts. Wait 15 minutes and try again.' }, 429);
    const row = db.prepare('SELECT password_hash FROM admins WHERE id = ?').get(admin.id) as { password_hash: string };
    if (!(await verifyPassword(parsed.data.current, row.password_hash))) {
      return c.json({ error: 'Your current password is not right.' }, 400);
    }
    const problem = passwordProblem(parsed.data.next);
    if (problem) return c.json({ error: problem }, 400);
    db.prepare('UPDATE admins SET password_hash = ?, updated_at = ? WHERE id = ?').run(await hashPassword(parsed.data.next), now(), admin.id);
    // Sign out other devices, keep this one.
    db.prepare('DELETE FROM sessions WHERE admin_id = ? AND token_hash != ?').run(admin.id, sha256(c.get('token')));
    cancelResets(db, admin.id);
    audit(db, admin.id, 'password-changed');
    return c.json({ ok: true });
  });

  // ------------------------------------------------------------------- posts
  app.get('/api/admin/posts', (c) => c.json({ posts: listAll(db).map((row) => serializePost(row, uploadUrl)) }));

  app.get('/api/admin/posts/:id', (c) => {
    const row = getPost(db, Number(c.req.param('id')));
    return row ? c.json({ post: serializePost(row, uploadUrl) }) : c.json({ error: 'Post not found.' }, 404);
  });

  const writePost = async (c: Context<Env>, id?: number) => {
    const parsed = await parse(c, postInputSchema);
    if ('error' in parsed) return parsed.error;
    if (!uploadsExist(db, referencedUploads(parsed.data))) {
      return c.json({ error: 'One of the images is missing. Upload it again.' }, 400);
    }
    const savedId = savePost(db, parsed.data, c.get('admin').id, id);
    if (!savedId) return c.json({ error: 'Post not found.' }, 404);
    if (typeof savedId === 'object') return c.json(savedId, 400);
    audit(db, c.get('admin').id, id ? 'post-updated' : 'post-created', String(savedId));
    return c.json({ post: serializePost(getPost(db, savedId)!, uploadUrl) }, id ? 200 : 201);
  };

  app.post('/api/admin/posts', bodyLimit({ maxSize: 1024 * 1024 }), (c) => writePost(c));
  app.patch('/api/admin/posts/:id', bodyLimit({ maxSize: 1024 * 1024 }), (c) => writePost(c, Number(c.req.param('id'))));

  app.delete('/api/admin/posts/:id', (c) => {
    const id = Number(c.req.param('id'));
    if (!deletePost(db, id)) return c.json({ error: 'Post not found.' }, 404);
    audit(db, c.get('admin').id, 'post-deleted', String(id));
    return c.json({ ok: true });
  });

  // ----------------------------------------------------------------- uploads
  app.post('/api/admin/uploads', bodyLimit({ maxSize: MAX_UPLOAD_BYTES + 64 * 1024 }), async (c) => {
    const form = await c.req.formData().catch(() => null);
    const file = form?.get('file');
    if (!(file instanceof File)) return c.json({ error: 'Choose an image to upload.' }, 400);
    // A daily cap per officer, so one account can't fill the volume the database also lives on.
    const today = db
      .prepare('SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS bytes FROM uploads WHERE uploaded_by = ? AND created_at > ?')
      .get(c.get('admin').id, new Date(Date.now() - 24 * 3600 * 1000).toISOString()) as { n: number; bytes: number };
    if (today.n >= UPLOADS_PER_DAY || today.bytes + file.size > UPLOAD_BYTES_PER_DAY) {
      return c.json({ error: 'That is the upload limit for today. Try again tomorrow, or reuse photos from the library.' }, 429);
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const dims = { width: pixelSize(form?.get('width')), height: pixelSize(form?.get('height')) };
    const saved = saveUpload(db, config.dataDir, bytes, file.name, c.get('admin').id, dims);
    if ('error' in saved) return c.json({ error: saved.error }, 400);
    audit(db, c.get('admin').id, 'upload', saved.id);
    return c.json({ id: saved.id, url: `${config.publicApiUrl}/uploads/${saved.fileName}` }, 201);
  });

  app.get('/api/admin/uploads', (c) =>
    c.json({
      uploads: listUploads(db).map((row) => ({ ...row, url: `${config.publicApiUrl}/uploads/${row.file_name}` })),
    }),
  );

  app.delete('/api/admin/uploads/:id', (c) => {
    const id = c.req.param('id');
    const inUse = (db.prepare("SELECT COUNT(*) AS n FROM posts WHERE cover_upload_id = ? OR blocks LIKE ?").get(id, `%${id}%`) as { n: number }).n;
    if (inUse) return c.json({ error: 'That image is used in a post. Remove it from the post first.' }, 409);
    if (!deleteUpload(db, config.dataDir, id)) return c.json({ error: 'Image not found.' }, 404);
    audit(db, c.get('admin').id, 'upload-deleted', id);
    return c.json({ ok: true });
  });

  // ------------------------------- partnership inquiries (sponsor_applications)
  app.get('/api/admin/sponsor-applications', (c) => c.json({ applications: listApplications(db) }));

  // The CSV is a bulk copy of contact details, so (like the JSON export) it's owner-only.
  app.get('/api/admin/sponsor-applications.csv', (c) => {
    const denied = ownerOnly(c);
    if (denied) return denied;
    audit(db, c.get('admin').id, 'applications-exported');
    c.header('Content-Type', 'text/csv; charset=utf-8');
    c.header('Content-Disposition', `attachment; filename="partnership-inquiries-${now().slice(0, 10)}.csv"`);
    return c.body(applicationsCsv(db));
  });

  app.patch('/api/admin/sponsor-applications/:id', smallBody, async (c) => {
    const parsed = await parse(c, applicationUpdateSchema);
    if ('error' in parsed) return parsed.error;
    const updated = updateApplication(db, Number(c.req.param('id')), parsed.data);
    if (!updated) return c.json({ error: 'Inquiry not found.' }, 404);
    audit(db, c.get('admin').id, 'application-updated', c.req.param('id'));
    return c.json({ application: updated });
  });

  app.delete('/api/admin/sponsor-applications/:id', (c) => {
    const denied = ownerOnly(c);
    if (denied) return denied;
    if (!deleteApplication(db, Number(c.req.param('id')))) return c.json({ error: 'Inquiry not found.' }, 404);
    audit(db, c.get('admin').id, 'application-deleted', c.req.param('id'));
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------- contact inbox
  app.get('/api/admin/messages', (c) => {
    const status = c.req.query('status');
    const filter = status === 'archived' || status === 'all' ? status : 'open';
    return c.json({ messages: listMessages(db, filter), unread: unreadMessages(db) });
  });

  app.patch('/api/admin/messages/:id', smallBody, async (c) => {
    const parsed = await parse(c, messageUpdateSchema);
    if ('error' in parsed) return parsed.error;
    const updated = updateMessage(db, Number(c.req.param('id')), parsed.data, c.get('admin').id);
    if (!updated) return c.json({ error: 'Message not found.' }, 404);
    if (parsed.data.archived !== undefined) audit(db, c.get('admin').id, parsed.data.archived ? 'message-archived' : 'message-reopened', c.req.param('id'));
    return c.json({ message: updated });
  });

  app.delete('/api/admin/messages/:id', (c) => {
    const denied = ownerOnly(c);
    if (denied) return denied;
    if (!deleteMessage(db, Number(c.req.param('id')))) return c.json({ error: 'Message not found.' }, 404);
    audit(db, c.get('admin').id, 'message-deleted', c.req.param('id'));
    return c.json({ ok: true });
  });

  // Badge numbers for the dashboard nav: unread open messages and partnership inquiries still marked new.
  app.get('/api/admin/inbox/counts', (c) =>
    c.json({
      messages: unreadMessages(db),
      applications: (db.prepare("SELECT COUNT(*) AS n FROM sponsor_applications WHERE status = 'new'").get() as { n: number }).n,
    }),
  );

  // ------------------------------------------------------- admin accounts
  app.get('/api/admin/users', (c) => c.json({ admins: listAdmins(db) }));

  app.get('/api/admin/invites', (c) => {
    const denied = ownerOnly(c);
    if (denied) return denied;
    return c.json({ invites: listPendingInvites(db) });
  });

  app.post('/api/admin/invites', bodyLimit({ maxSize: 8 * 1024 }), async (c) => {
    const denied = ownerOnly(c);
    if (denied) return denied;
    const parsed = await parse(c, inviteSchema);
    if ('error' in parsed) return parsed.error;
    const input = parsed.data;
    const me = c.get('admin');
    const { token, invite } = createInvite(db, input, me.id);
    // The token goes in the #fragment, which browsers never send to the server, so it stays out
    // of access logs.
    const link = new URL(config.adminUrl);
    link.hash = `invite=${token}`;
    const url = link.toString();
    // Only report emailed when the send actually went through; the link is returned either way.
    let emailed = false;
    if (input.sendEmail && input.email && mailer.enabled) {
      emailed = await mailer
        .send(
          [input.email],
          'Your IEEE Sooners officer account',
          `Hi${input.displayName ? ` ${input.displayName}` : ''},\n\n${me.display_name} invited you to the IEEE Sooners website admin area.\n` +
            `Open this link within ${INVITE_DAYS} days to choose your username and password. It works once:\n${url}\n\nIf you weren't expecting this, ignore this email.`,
        )
        .catch(() => false);
    }
    audit(db, me.id, 'invite-created', input.email || input.displayName || String(invite.id));
    return c.json({ invite, token, url, emailed }, 201);
  });

  app.delete('/api/admin/invites/:id', (c) => {
    const denied = ownerOnly(c);
    if (denied) return denied;
    if (!revokeInvite(db, Number(c.req.param('id')))) return c.json({ error: 'Invite not found or already used.' }, 404);
    audit(db, c.get('admin').id, 'invite-revoked', c.req.param('id'));
    return c.json({ ok: true });
  });

  app.post('/api/admin/users', smallBody, async (c) => {
    const denied = ownerOnly(c);
    if (denied) return denied;
    const parsed = await parse(c, newAdminSchema);
    if ('error' in parsed) return parsed.error;
    const input = parsed.data;
    const problem = passwordProblem(input.password);
    if (problem) return c.json({ error: problem, field: 'password' }, 400);
    const stamp = now();
    try {
      const result = db
        .prepare(
          `INSERT INTO admins (username, email, display_name, role, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(input.username, input.email, input.displayName, input.role, await hashPassword(input.password), stamp, stamp);
      audit(db, c.get('admin').id, 'admin-created', input.username);
      return c.json({ admin: getAdmin(db, Number(result.lastInsertRowid)) }, 201);
    } catch {
      return c.json({ error: 'That username or email is already in use.' }, 409);
    }
  });

  app.patch('/api/admin/users/:id', smallBody, async (c) => {
    const denied = ownerOnly(c);
    if (denied) return denied;
    const parsed = await parse(c, adminUpdateSchema);
    if ('error' in parsed) return parsed.error;
    const id = Number(c.req.param('id'));
    const update = parsed.data;
    const me = c.get('admin');
    if (id === me.id && update.disabled) return c.json({ error: 'You cannot disable your own account.' }, 400);
    if (update.password !== undefined) {
      const problem = passwordProblem(update.password);
      if (problem) return c.json({ error: problem, field: 'password' }, 400);
    }
    // Hash first: the slow part must not run inside the transaction below.
    const passwordHash = update.password !== undefined ? await hashPassword(update.password) : null;

    // Check and update in one transaction, so two owners demoting each other at once can't
    // leave the site with no owner.
    db.exec('BEGIN IMMEDIATE');
    let target: Admin | undefined;
    try {
      target = getAdmin(db, id);
      if (!target) {
        db.exec('ROLLBACK');
        return c.json({ error: 'Admin not found.' }, 404);
      }
      const owners = listAdmins(db).filter((admin) => admin.role === 'owner' && !admin.disabled_at);
      const losingOwner = target.role === 'owner' && !target.disabled_at && (update.role === 'admin' || update.disabled === true);
      if (losingOwner && owners.length <= 1) {
        db.exec('ROLLBACK');
        return c.json({ error: 'Keep at least one active owner. Promote someone else first.' }, 400);
      }
      db.prepare(`UPDATE admins SET display_name = ?, email = ?, role = ?, disabled_at = ?, updated_at = ? WHERE id = ?`).run(
        update.displayName ?? target.display_name,
        update.email ?? target.email,
        update.role ?? target.role,
        update.disabled === undefined ? target.disabled_at : update.disabled ? now() : null,
        now(),
        id,
      );
      if (passwordHash) db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(passwordHash, id);
      // Someone who loses owner rights shouldn't leave owner-made invites behind them.
      if (losingOwner) {
        db.prepare('UPDATE admin_invites SET revoked_at = ? WHERE created_by = ? AND used_at IS NULL AND revoked_at IS NULL').run(now(), id);
      }
      db.exec('COMMIT');
    } catch {
      db.exec('ROLLBACK');
      return c.json({ error: 'Another admin already uses that email.' }, 409);
    }
    if (update.disabled || passwordHash) endAllSessions(db, id);
    if (update.disabled || passwordHash || (update.email && update.email !== target.email)) cancelResets(db, id);
    audit(db, me.id, 'admin-updated', target.username);
    return c.json({ admin: getAdmin(db, id) });
  });

  // ---------------------------------------------------------------- backups
  app.get('/api/admin/export', (c) => {
    const denied = ownerOnly(c);
    if (denied) return denied;
    audit(db, c.get('admin').id, 'export');
    c.header('Content-Disposition', `attachment; filename="ieee-sooners-export-${now().slice(0, 10)}.json"`);
    return c.json({
      exportedAt: now(),
      version: VERSION,
      admins: listAdmins(db),
      posts: listAll(db).map((row) => serializePost(row, uploadUrl)),
      sponsorApplications: listApplications(db),
      contactMessages: listMessages(db),
      uploads: listUploads(db).map((row) => ({ ...row, url: `${config.publicApiUrl}/uploads/${row.file_name}` })),
    });
  });

  app.get('/api/admin/backup.sqlite', async (c) => {
    const denied = ownerOnly(c);
    if (denied) return denied;
    const file = path.join(tmpdir(), `ieee-backup-${Date.now()}.sqlite`);
    db.prepare('VACUUM INTO ?').run(file);
    const { readFileSync } = await import('node:fs');
    const bytes = readFileSync(file);
    rmSync(file, { force: true });
    audit(db, c.get('admin').id, 'backup-downloaded');
    return new Response(bytes, {
      headers: {
        'Content-Type': 'application/vnd.sqlite3',
        'Content-Disposition': `attachment; filename="ieee-sooners-${now().slice(0, 10)}.sqlite"`,
        'Cache-Control': 'no-store',
      },
    });
  });

  app.get('/api/admin/activity', (c) =>
    c.json({
      activity: db
        .prepare(
          `SELECT l.action, l.target, l.created_at, a.display_name FROM audit_log l LEFT JOIN admins a ON a.id = l.admin_id
           ORDER BY l.id DESC LIMIT 100`,
        )
        .all(),
    }),
  );

  app.notFound((c) => c.json({ error: 'Not found.' }, 404));
  app.onError((error, c) => {
    // Expected refusals from middleware (for example 413 from bodyLimit) keep their status.
    if (error instanceof HTTPException) return c.json({ error: error.status === 413 ? 'That request is too large.' : error.message || 'Request refused.' }, error.status);
    console.error('[api]', error);
    return c.json({ error: 'Something went wrong on the server.' }, 500);
  });

  return app;
}
