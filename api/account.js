// The owner adds people and hands each one a 4-digit code; whoever signs in can change their own.
import { randomInt } from 'node:crypto';
import { db } from '../lib/db.js';
import { body, guard, holder, json, session, sessionCookie } from '../lib/auth.js';
import { attempt, forget } from '../lib/limit.js';
import { DAY, easy, hashPassword, newSalt, OWNER, PIN, USER } from '../lib/users.js';

const isOwner = async (request) => (await session(request))?.user === OWNER;
function randomCode() {
  let code;
  do code = String(randomInt(10000)).padStart(4, '0'); while (easy(code));
  return code;
}
/** What they type to sign in: their first name, without accents. */
function handle(name) {
  const words = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const base = ((words[0]?.length >= 3 ? words[0] : words.join('')) ?? '').slice(0, 18);
  return USER.test(base) ? base : null;
}

export const GET = guard(async (request) => {
  if (!(await isOwner(request))) return json({ error: 'login' }, 401);
  const people = await (await db()).collection('users').find({}, { projection: { name: 1 } }).sort({ created: 1 }).toArray();
  return json({ people: people.map((p) => ({ user: p._id, name: p.name })) });
});

/** `{ name }` adds a person; `{ user }` gives someone who is already in a new code. */
export const PUT = guard(async (request) => {
  if (!(await isOwner(request))) return json({ error: 'login' }, 401);
  const data = await body(request, 500);
  const store = await db(), users = store.collection('users');
  let code;
  do code = randomCode(); while (await holder(store, code));
  const salt = newSalt(), secret = { salt, hash: await hashPassword(code, salt), temp: true };
  // A code just handed out has to work, even after too many wrong ones today.
  await forget(store, 'codes', DAY);
  if (typeof data?.user === 'string') {
    const { matchedCount } = await users.updateOne({ _id: data.user }, { $set: secret });
    if (!matchedCount) return json({ error: 'user' }, 404);
    return json({ user: data.user, code });
  }
  const name = typeof data?.name === 'string' ? data.name.trim() : '';
  const base = /^[\p{L} .'-]{1,40}$/u.test(name) ? handle(name) : null;
  if (!base) return json({ error: 'name' }, 400);
  for (let n = 1; n < 20; n++) {
    const user = n === 1 ? base : base + n;
    if (user === OWNER) continue;
    try { await users.insertOne({ _id: user, name, ...secret, created: new Date() }); } catch (e) {
      if (e.code === 11000) continue;
      throw e;
    }
    return json({ user, code });
  }
  return json({ error: 'name' }, 409);
});

/** Whoever is signed in chooses their code. */
export const POST = guard(async (request) => {
  const who = await session(request);
  if (!who) return json({ error: 'login' }, 401);
  const code = (await body(request, 500))?.code;
  if (typeof code !== 'string' || !PIN.test(code) || easy(code)) return json({ error: 'code' }, 400);
  const store = await db();
  // Being turned down says that somebody has that code, so changes are counted.
  if ((await attempt(store, 'change:' + who.user, 10, DAY)).blocked) return json({ error: 'attempts' }, 429);
  const other = await holder(store, code);
  if (other && other._id !== who.user) return json({ error: 'code' }, 400);
  const salt = newSalt(), hash = await hashPassword(code, salt);
  if (who.user === OWNER) await store.collection('codes').replaceOne({ _id: OWNER }, { salt, hash }, { upsert: true });
  else await store.collection('users').updateOne({ _id: who.user }, { $set: { salt, hash }, $unset: { temp: '' } });
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(request, who.user, salt) });
});
