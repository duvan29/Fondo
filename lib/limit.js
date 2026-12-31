import { createHash } from 'node:crypto';
import { env } from './db.js';

const WINDOW = 15 * 60e3;
const idOf = (what, window) => createHash('sha256').update(`${env('SESSION_SECRET')}:${what}:${Math.floor(Date.now() / window)}`).digest('hex');
/** Counts one attempt before anything is compared, so parallel guesses cannot slip through. Only a hash is stored, until the window ends. */
export async function attempt(db, what, limit, window = WINDOW) {
  const attempts = db.collection('attempts');
  const _id = idOf(what, window);
  const { n } = await attempts.findOneAndUpdate({ _id }, { $inc: { n: 1 }, $setOnInsert: { expires: new Date(Date.now() + window) } }, { upsert: true, returnDocument: 'after' });
  return { blocked: n > limit, clear: () => attempts.deleteOne({ _id }), undo: () => attempts.updateOne({ _id }, { $inc: { n: -1 } }) };
}
/** Starts that count again. */
export const forget = (db, what, window = WINDOW) => db.collection('attempts').deleteOne({ _id: idOf(what, window) });
/** Vercel sets this header itself. */
export const address = (request) => request.headers.get('x-real-ip') ?? 'local';
