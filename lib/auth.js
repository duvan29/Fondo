import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { db, env } from './db.js';
import { hashPassword, OWNER, USER } from './users.js';

const DAYS = 180;
const NAME = 'fondo';
const digest = (text) => createHash('sha256').update(String(text)).digest();
/** Constant-time comparison; hashing first hides the length too. */
export const same = (a, b) => timingSafeEqual(digest(a), digest(b));

// The code or the password salt is part of the key, so changing either one closes that person's open sessions.
const hmac = (secret, text) => createHmac('sha256', `${env('SESSION_SECRET')}:${secret}`).update(text).digest('base64url');
// The owner has a salt only after choosing a 4-digit code.
const sign = (user, expires, salt = '') => (user === OWNER ? hmac(env('APP_CODE') + salt, `session:${expires}`) : hmac(salt, `session:${expires}:${user}`));

const cookie = (request, value, age) => `${NAME}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${new URL(request.url).hostname === 'localhost' ? '' : '; Secure'}`;
export const noCookie = (request) => cookie(request, '', 0);
/** The owner's cookie has no name in it: that is how it was before there were more people. */
export function sessionCookie(request, user, salt) {
  const expires = Date.now() + DAYS * 864e5;
  return cookie(request, [expires, ...(user === OWNER ? [] : [user]), sign(user, expires, salt)].join('.'), DAYS * 86400);
}

/** `{ user, name }` of whoever is signed in, or null. `temp` means they still have the code they were given. */
export async function session(request) {
  const raw = (request.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(NAME + '='))?.slice(NAME.length + 1) ?? '';
  const parts = raw.split('.'), expires = parts[0], signature = parts.at(-1);
  if (parts.length < 2 || parts.length > 3 || !/^\d{13}$/.test(expires) || Number(expires) <= Date.now()) return null;
  if (parts.length === 2) {
    const own = await (await db()).collection('codes').findOne({ _id: OWNER }, { projection: { salt: 1 } });
    return same(signature, sign(OWNER, expires, own?.salt)) ? { user: OWNER, name: 'Duvan' } : null;
  }
  const user = parts[1];
  if (!USER.test(user) || user === OWNER) return null;
  const found = await (await db()).collection('users').findOne({ _id: user });
  return found && same(signature, sign(user, expires, found.salt)) ? { user, name: found.name, temp: !!found.temp } : null;
}

export function hasSyncSecret(request) {
  const token = (request.headers.get('authorization') ?? '').match(/^Bearer (.+)$/)?.[1];
  return !!token && same(token, env('SYNC_SECRET'));
}

export const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

/** Parsed JSON body, or null if it is not JSON or is larger than `max` bytes. */
export async function body(request, max) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) return null;
  const text = await request.text();
  if (text.length > max) return null;
  try { return JSON.parse(text); } catch { return null; }
}

/** Unexpected errors: detail to the log, never to the client. */
export const guard = (handler) => async (request) => {
  try { return await handler(request); } catch (e) { console.error(e); return json({ error: 'server' }, 500); }
};

/** Whose 4-digit code this is, or null. */
export async function holder(store, code) {
  const [own, people] = await Promise.all([store.collection('codes').findOne({ _id: OWNER }), store.collection('users').find().toArray()]);
  // Someone saved without a code yet cannot be matched, and must not break the search for the rest.
  const all = (own ? [own, ...people] : people).filter((p) => p.salt);
  const hits = await Promise.all(all.map(async (p) => same(await hashPassword(code, p.salt), p.hash)));
  return all[hits.indexOf(true)] ?? null;
}
