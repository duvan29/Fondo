import { db } from '../lib/db.js';
import { body, guard, hasSession, json } from '../lib/auth.js';
import { valid } from '../lib/checks.js';

export const PUT = guard(async (request) => {
  if (!hasSession(request)) return json({ error: 'login' }, 401);
  const data = await body(request, 200_000);
  if (!Array.isArray(data?.changes) || data.changes.length > 200) return json({ error: 'changes' }, 400);
  const now = Date.now();
  const writes = data.changes.filter((c) => valid(c ?? {})).map(({ id, value, ts: sent }) => {
    const ts = Math.min(sent, now); // a phone with a fast clock must not win forever
    return { updateOne: {
      filter: { _id: id },
      // Newest timestamp wins, so a late retry never undoes a later tap.
      update: [{ $set: { v: { $cond: [{ $gte: [ts, { $ifNull: ['$ts', 0] }] }, { $literal: value }, '$v'] }, ts: { $max: ['$ts', ts] } } }],
      upsert: true,
    } };
  });
  if (writes.length) await (await db()).collection('checks').bulkWrite(writes);
  return json({ saved: writes.length });
});
