// Who is who, and where each person's data lives.
import { randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';

/** The first runner. Signs in with APP_CODE, and their documents keep the names they had before there were more people. */
export const OWNER = 'duvan';
export const USER = /^[a-z0-9]{3,20}$/;

const PREFIXED = /^[a-z0-9]{3,20}:/;
/** Document name for a person. Every read and write of personal data goes through `key` or `mine`. */
export const key = (user, id) => (user === OWNER ? id : `${user}:${id}`);
/** Filter that matches only that person's documents. */
export const mine = (user) => ({ _id: user === OWNER ? { $not: PREFIXED } : { $regex: `^${user}:` } });
export const unkey = (user, id) => (user === OWNER ? id : id.slice(user.length + 1));

/** A code typed on a keypad, like unlocking a phone. */
export const PIN = /^\d{4}$/;
/** The first ones anybody would try. */
export const easy = (code) => /^(\d)\1{3}$/.test(code) || code === '1234' || code === '4321';
/** Four digits are only 10,000 codes, so each name takes this many guesses a day, from any address. */
export const GUESSES = 10;
export const DAY = 864e5;

export const newSalt = () => randomBytes(16).toString('base64url');
const derive = promisify(scrypt);
export const hashPassword = async (password, salt) => (await derive(password.normalize('NFKC'), salt, 32, { N: 2 ** 15, r: 8, p: 3, maxmem: 2 ** 26 })).toString('base64url');

export async function readDocs(db, user) {
  const rows = await db.collection('docs').find(mine(user)).toArray();
  return Object.fromEntries(rows.map((d) => [unkey(user, d._id), d.data]));
}
export const putDoc = (db, user, id, data) => db.collection('docs').replaceOne({ _id: key(user, id) }, { data, updated: new Date() }, { upsert: true });

/** Marks requests as served: the ones made up to the time the coach says it read them. */
export async function close(store, user, done) {
  const now = Date.now();
  const _id = key(user, 'pedidos');
  const docs = store.collection('docs');
  const upTo = (x) => (Number.isSafeInteger(x) ? x : 0);
  await Promise.all([
    ...['sync', 'plan'].filter((k) => upTo(done[k])).map((k) => docs.updateOne({ _id, [`data.${k}.ts`]: { $lte: done[k] } }, { $set: { [`data.${k}.done`]: now } })),
    upTo(done.cambios) && docs.updateOne({ _id, 'data.cambios': { $exists: true } }, { $set: { 'data.cambios.$[c].done': now } }, { arrayFilters: [{ 'c.ts': { $lte: done.cambios }, 'c.done': { $exists: false } }] }),
  ]);
}
