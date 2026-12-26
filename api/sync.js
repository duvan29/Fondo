// The coach on the PC writes the plan and the Garmin runs here, and reads the checks back.
import { db } from '../lib/db.js';
import { body, guard, hasSyncSecret, json } from '../lib/auth.js';
import { readChecks } from '../lib/checks.js';

const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const pick = (row, keys) => Object.fromEntries(keys.filter((k) => row?.[k] !== undefined).map((k) => [k, row[k]]));
// Only these fields are ever stored: no location, names, heart rate or weight.
const garminOnly = (g) => ({
  runs: g.runs.map((r) => pick(r, ['f', 'h', 'km', 's', 'r', 'cad', 'sube', 'cal', 'v'])),
  pred: (g.pred ?? []).map((p) => pick(p, ['f', 'k5', 'k10', 'k21'])),
  vo2: (g.vo2 ?? []).map((v) => pick(v, ['f', 'v'])),
  leido: g.leido,
});

export const GET = guard(async (request) => {
  if (!hasSyncSecret(request)) return json({ error: 'secret' }, 401);
  return json({ checks: await readChecks(await db()) });
});

export const POST = guard(async (request) => {
  if (!hasSyncSecret(request)) return json({ error: 'secret' }, 401);
  const data = await body(request, 2_000_000);
  const { plan, garmin } = data ?? {};
  if (!plan && !garmin) return json({ error: 'empty' }, 400);
  if (plan && !(isObject(plan) && Array.isArray(plan.dias) && isObject(plan.comida))) return json({ error: 'plan' }, 400);
  if (garmin && !(isObject(garmin) && Array.isArray(garmin.runs))) return json({ error: 'garmin' }, 400);
  const docs = (await db()).collection('docs');
  const put = (_id, value) => docs.replaceOne({ _id }, { data: value, updated: new Date() }, { upsert: true });
  await Promise.all([plan && put('plan', plan), garmin && put('garmin', garminOnly(garmin))]);
  return json({ ok: true });
});
