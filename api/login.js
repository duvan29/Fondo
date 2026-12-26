import { createHash } from 'node:crypto';
import { db, env } from '../lib/db.js';
import { body, guard, json, same, sessionCookie } from '../lib/auth.js';

const LIMIT = 8;
const WINDOW = 15 * 60e3;

export const POST = guard(async (request) => {
  const data = await body(request, 1000);
  if (typeof data?.code !== 'string') return json({ error: 'code' }, 400);
  const attempts = (await db()).collection('attempts');
  // Vercel sets this header itself. Only a hash of the address is stored, for 15 minutes.
  const ip = request.headers.get('x-real-ip') ?? 'local';
  const _id = createHash('sha256').update(`${env('SESSION_SECRET')}:${ip}:${Math.floor(Date.now() / WINDOW)}`).digest('hex');
  // Counted before comparing, so parallel guesses cannot slip through.
  const { n } = await attempts.findOneAndUpdate({ _id }, { $inc: { n: 1 }, $setOnInsert: { expires: new Date(Date.now() + WINDOW) } }, { upsert: true, returnDocument: 'after' });
  if (n > LIMIT) return json({ error: 'attempts' }, 429);
  if (!same(data.code.trim(), env('APP_CODE'))) return json({ error: 'code' }, 401);
  await attempts.deleteOne({ _id });
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(request) });
});
