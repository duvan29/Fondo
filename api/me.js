// What a person does with their own space: answer the questions, bring their runs, ask for a sync, a plan or a change.
import { db } from '../lib/db.js';
import { body, guard, json, session } from '../lib/auth.js';
import { cleanFile, cleanProfile } from '../lib/profile.js';
import { cleanPlan } from '../lib/plan.js';
import { close, key, OWNER, putDoc } from '../lib/users.js';

export const POST = guard(async (request) => {
  const who = await session(request);
  if (!who) return json({ error: 'login' }, 401);
  const data = await body(request, 1_500_000);
  if (!data) return json({ error: 'body' }, 400);
  if (data.programa !== undefined) return savePlan(who, data);

  const perfil = data.perfil === undefined ? undefined : cleanProfile(data.perfil);
  const archivo = data.archivo === undefined ? undefined : cleanFile(data.archivo);
  const cambio = data.cambio === undefined ? undefined : typeof data.cambio === 'string' && data.cambio.trim();
  if (perfil === null) return json({ error: 'perfil' }, 400);
  if (archivo === null) return json({ error: 'archivo' }, 400);
  if (cambio !== undefined && !(cambio && cambio.length <= 1500)) return json({ error: 'cambio' }, 400);

  const ts = Date.now();
  const set = {};
  if (data.sync === true) set['data.sync'] = { ts };
  if (data.plan === true) set['data.plan'] = { ts };
  const update = { ...(Object.keys(set).length && { $set: set }), ...(cambio && { $push: { 'data.cambios': { $each: [{ ts, text: cambio }], $slice: -20 } } }) };
  if (!perfil && !archivo && !Object.keys(update).length) return json({ error: 'empty' }, 400);

  const store = await db();
  // Answers and runs first: whoever reads the request must already find them.
  await Promise.all([perfil && putDoc(store, who.user, 'perfil', perfil), archivo && putDoc(store, who.user, 'archivo', { ...archivo, when: ts })]);
  // Their own coach brought the runs, so what was asked before reading counts as synced.
  if (archivo && Number.isSafeInteger(data.leido)) await close(store, who.user, { sync: data.leido });
  if (Object.keys(update).length) await store.collection('docs').updateOne({ _id: key(who.user, 'pedidos') }, update, { upsert: true });
  return json({ ok: true, runs: archivo?.runs.length });
});

/** Their own coach writes the whole plan. Food stays as it was, and requests read before writing count as served. */
async function savePlan(who, { programa, leido, simular }) {
  // The owner's plan is written from their PC, which would overwrite anything saved here.
  if (who.user === OWNER) return json({ error: 'owner' }, 400);
  const { plan, why } = cleanPlan(programa);
  if (why) return json({ error: 'plan', why }, 400);
  if (simular) return json({ ok: true, dias: plan.dias.length });
  const store = await db();
  const before = await store.collection('docs').findOne({ _id: key(who.user, 'plan') });
  if (before?.data?.comida) plan.comida = before.data.comida;
  await putDoc(store, who.user, 'plan', plan);
  if (Number.isSafeInteger(leido)) await close(store, who.user, { plan: leido, cambios: leido });
  return json({ ok: true, dias: plan.dias.length });
}
