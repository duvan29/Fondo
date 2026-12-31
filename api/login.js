// Only the code is typed, and it says who is signing in: no two people share one (see `holder`).
import { db, env } from '../lib/db.js';
import { body, guard, holder, json, noCookie, same, sessionCookie } from '../lib/auth.js';
import { address, attempt } from '../lib/limit.js';
import { DAY, GUESSES, OWNER, PIN } from '../lib/users.js';

export const POST = guard(async (request) => {
  const data = await body(request, 1000);
  if (typeof data?.code !== 'string') return json({ error: 'code' }, 400);
  const code = data.code.trim(), short = PIN.test(code);
  const store = await db();
  const here = await attempt(store, address(request), 8);
  if (here.blocked) return json({ error: 'attempts' }, 429);
  // There is no name to count against, so one count for everybody, from any address. The long code has its own.
  const all = await (short ? attempt(store, 'codes', GUESSES, DAY) : attempt(store, 'long', 40));
  if (all.blocked) return json({ error: 'attempts' }, 429);
  let found = null;
  if (same(code, env('APP_CODE'))) found = { _id: OWNER, salt: (await store.collection('codes').findOne({ _id: OWNER }))?.salt };
  else if (short) found = await holder(store, code);
  if (!found) return json({ error: 'code' }, 401);
  // Only this try is taken back from the shared count: signing in does not buy anyone more guesses.
  await Promise.all([here.clear(), all.undo()]);
  return json({ ok: true, user: found._id }, 200, { 'Set-Cookie': sessionCookie(request, found._id, found.salt) });
});

export const DELETE = guard(async (request) => json({ ok: true }, 200, { 'Set-Cookie': noCookie(request) }));
