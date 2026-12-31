import { key, mine, unkey } from './users.js';

// What a check may look like. Anything else is dropped, so one bad item never blocks the phone's queue.
const DAY = String.raw`20\d\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])`;
const DONE = new RegExp(`^(?:${DAY}/(?:carrera|fuerza/\\d{1,2}|comida/[\\p{L} ]{3,30})|mercado/${DAY}/[^\\p{C}]{1,120})$`, 'u');
const EFFORT = new RegExp(`^${DAY}/esfuerzo$`);
const NOTE = new RegExp(`^${DAY}/nota$`);

export function valid({ id, value, ts } = {}) {
  if (typeof id !== 'string' || !Number.isSafeInteger(ts) || ts <= 0) return false;
  if (DONE.test(id)) return typeof value === 'boolean';
  if (EFFORT.test(id)) return Number.isInteger(value) && value >= 0 && value <= 10;
  return NOTE.test(id) && typeof value === 'string' && value.length <= 500;
}

export async function readChecks(db, user) {
  const rows = await db.collection('checks').find(mine(user)).toArray();
  return Object.fromEntries(rows.map(({ _id, v, ts }) => [unkey(user, _id), { v, ts }]));
}

export async function saveChecks(db, user, changes) {
  const now = Date.now();
  const writes = changes.filter((c) => valid(c ?? {})).map(({ id, value, ts: sent }) => {
    const ts = Math.min(sent, now); // a phone with a fast clock must not win forever
    return { updateOne: {
      filter: { _id: key(user, id) },
      // Newest timestamp wins, so a late retry never undoes a later tap.
      update: [{ $set: { v: { $cond: [{ $gte: [ts, { $ifNull: ['$ts', 0] }] }, { $literal: value }, '$v'] }, ts: { $max: ['$ts', ts] } } }],
      upsert: true,
    } };
  });
  if (writes.length) await db.collection('checks').bulkWrite(writes);
  return writes.length;
}
