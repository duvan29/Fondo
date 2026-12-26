import { db } from '../lib/db.js';
import { guard, hasSession, json } from '../lib/auth.js';
import { readChecks } from '../lib/checks.js';

export const GET = guard(async (request) => {
  if (!hasSession(request)) return json({ error: 'login' }, 401);
  const fondo = await db();
  const [docs, checks] = await Promise.all([fondo.collection('docs').find().toArray(), readChecks(fondo)]);
  const read = (id) => docs.find((d) => d._id === id)?.data ?? null;
  return json({ plan: read('plan'), garmin: read('garmin'), checks });
});
