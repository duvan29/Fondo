import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { env } from './db.js';

const DAYS = 180;
const NAME = 'fondo';
const digest = (text) => createHash('sha256').update(String(text)).digest();
/** Constant-time comparison; hashing first hides the length too. */
export const same = (a, b) => timingSafeEqual(digest(a), digest(b));

// The code is part of the key, so changing APP_CODE closes every open session.
const sign = (expires) => createHmac('sha256', `${env('SESSION_SECRET')}:${env('APP_CODE')}`).update(`session:${expires}`).digest('base64url');

export function sessionCookie(request) {
  const expires = Date.now() + DAYS * 864e5;
  const secure = new URL(request.url).hostname === 'localhost' ? '' : '; Secure';
  return `${NAME}=${expires}.${sign(expires)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${DAYS * 86400}${secure}`;
}

export function hasSession(request) {
  const raw = (request.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(NAME + '='))?.slice(NAME.length + 1) ?? '';
  const [expires, signature] = raw.split('.');
  return /^\d{13}$/.test(expires) && Number(expires) > Date.now() && same(signature, sign(expires));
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
