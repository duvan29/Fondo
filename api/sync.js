// The coach on the PC writes the plan, the Garmin runs and what the runner said in chat (effort, note), and reads back
// the checks, the answers and the requests. Everything is for one person: `user`, or the owner when it is left out.
import { db } from '../lib/db.js';
import { body, guard, hasSyncSecret, json } from '../lib/auth.js';
import { cleanFile, cleanProfile } from '../lib/profile.js';
import { readChecks, saveChecks } from '../lib/checks.js';
import { close, key, OWNER, putDoc, readDocs, USER } from '../lib/users.js';

const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const pick = (row, keys) => Object.fromEntries(keys.filter((k) => row?.[k] !== undefined).map((k) => [k, row[k]]));
// Only these fields are ever stored: no location, names, heart rate or weight.
const garminOnly = (g) => ({
  runs: g.runs.map((r) => pick(r, ['f', 'h', 'km', 's', 'r', 'cad', 'sube', 'cal', 'v', 'de'])),
  pred: (g.pred ?? []).map((p) => pick(p, ['f', 'k5', 'k10', 'k21'])),
  vo2: (g.vo2 ?? []).map((v) => pick(v, ['f', 'v'])),
  leido: g.leido,
});

const COLORS = ['verde', 'ámbar', 'rojo'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const list = (x, n) => (Array.isArray(x) ? x.slice(0, n) : []);
const text = (v, n) => String(v ?? '').slice(0, n);
const num = (v) => (Number.isFinite(v) ? v : null);
const HOUR = /^\d{2}:\d{2}$/;
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const NIGHT = ['sueno', 'nota', 'necesita', 'profundo', 'ligero', 'rem', 'despierto'];
// The owner's daily health summary, sent only if he turned it on. Never weight or location.
function healthOnly(s) {
  if (!isObject(s) || !DATE.test(s.f) || !COLORS.includes(s.color)) return null;
  return {
    f: s.f, color: s.color,
    noche: num(s.noche?.sueno) === null ? null : Object.fromEntries(NIGHT.map((k) => [k, num(s.noche[k])])),
    meta: num(s.meta),
    acuestate: HOUR.test(s.acuestate) ? s.acuestate : null,
    recupera: isObject(s.recupera) ? { hasta: STAMP.test(s.recupera.hasta) ? s.recupera.hasta : null, de: text(s.recupera.de, 20) } : null,
    motivos: list(s.motivos, 6).map((m) => text(m, 200)),
    consejos: list(s.consejos, 3).map((c) => ({ titulo: text(c?.titulo, 80), detalle: text(c?.detalle, 400) })),
    dias: list(s.dias, 14).filter((d) => DATE.test(d?.f)).map((d) => ({ f: d.f, sueno: num(d.sueno), pasos: num(d.pasos), fc: num(d.fc) })),
  };
}

async function known(store, user) {
  if (user === OWNER) return true;
  return typeof user === 'string' && USER.test(user) && !!(await store.collection('users').findOne({ _id: user }, { projection: { _id: 1 } }));
}

/** Everyone and what they are waiting for, so the PC knows what to do without opening each person. */
async function people(store) {
  const users = await store.collection('users').find({}, { projection: { name: 1 } }).toArray();
  const all = [{ _id: OWNER, name: 'Duvan' }, ...users];
  const ids = ['pedidos', 'plan', 'garmin'];
  const rows = await store.collection('docs').find({ _id: { $in: all.flatMap((u) => ids.map((id) => key(u._id, id))) } }, { projection: { updated: 1, 'data.sync': 1, 'data.plan': 1, 'data.cambios': 1 } }).toArray();
  const row = (u, id) => rows.find((r) => r._id === key(u._id, id));
  return all.map((u) => {
    const p = row(u, 'pedidos')?.data ?? {};
    const open = (x) => (x && !x.done ? x.ts : null);
    return {
      user: u._id, name: u.name, hasPlan: !!row(u, 'plan'), garmin: row(u, 'garmin')?.updated ?? null,
      pending: { sync: open(p.sync), plan: open(p.plan), cambios: (p.cambios ?? []).filter((c) => !c.done) },
    };
  });
}

/** Closes only what had been asked by the time the PC read it: a newer request stays open. */
/** Fills in what a friend handed over in a file. What they already typed or uploaded in the app stays. */
async function preload(store, user, docs) {
  const loaded = {};
  for (const [id, data] of Object.entries(docs)) {
    if (!data) continue;
    const { upsertedCount } = await store.collection('docs').updateOne({ _id: key(user, id) }, { $setOnInsert: { data, updated: new Date() } }, { upsert: true });
    loaded[id] = upsertedCount === 1;
  }
  return loaded;
}

export const GET = guard(async (request) => {
  if (!hasSyncSecret(request)) return json({ error: 'secret' }, 401);
  const query = new URL(request.url).searchParams;
  const store = await db();
  if (query.has('people')) return json({ people: await people(store) });
  const user = query.get('user') ?? OWNER;
  if (!(await known(store, user))) return json({ error: 'user' }, 404);
  const [docs, checks] = await Promise.all([query.has('user') && readDocs(store, user), readChecks(store, user)]);
  if (!docs) return json({ checks });
  return json({ checks, perfil: docs.perfil ?? null, archivo: docs.archivo ?? null, pedidos: docs.pedidos ?? {} });
});

export const POST = guard(async (request) => {
  if (!hasSyncSecret(request)) return json({ error: 'secret' }, 401);
  const data = await body(request, 2_000_000);
  const { user = OWNER, plan, garmin, changes, done } = data ?? {};
  const perfil = data?.perfil === undefined ? undefined : cleanProfile(data.perfil);
  const archivo = data?.archivo === undefined ? undefined : cleanFile(data.archivo);
  if (perfil === null || (perfil && user === OWNER)) return json({ error: 'perfil' }, 400);
  if (archivo === null || (archivo && user === OWNER)) return json({ error: 'archivo' }, 400);
  // `salud: false` takes it off the app
  const salud = data?.salud === undefined || data.salud === false ? data?.salud : healthOnly(data.salud);
  if (salud === null || (salud !== undefined && user !== OWNER)) return json({ error: 'salud' }, 400);
  if (changes && !(Array.isArray(changes) && changes.length <= 200)) return json({ error: 'changes' }, 400);
  if (!plan && !garmin && !changes && !perfil && !archivo && salud === undefined && !isObject(done)) return json({ error: 'empty' }, 400);
  if (plan && !(isObject(plan) && Array.isArray(plan.dias) && isObject(plan.meta) && (!plan.comida || isObject(plan.comida)))) return json({ error: 'plan' }, 400);
  if (garmin && !(isObject(garmin) && Array.isArray(garmin.runs))) return json({ error: 'garmin' }, 400);
  const store = await db();
  if (!(await known(store, user))) return json({ error: 'user' }, 404);
  // The app words every screen after the distance: a plan that leaves it out takes it from the runner's answers
  if (plan && !plan.meta.corto) {
    const corto = (await readDocs(store, user)).perfil?.meta;
    if (corto) plan.meta = { ...plan.meta, corto };
  }
  const loaded = await preload(store, user, { perfil, archivo: archivo && { ...archivo, when: Date.now() } });
  const [saved] = await Promise.all([changes && saveChecks(store, user, changes), plan && putDoc(store, user, 'plan', plan), garmin && putDoc(store, user, 'garmin', garminOnly(garmin))]);
  if (salud) await putDoc(store, user, 'salud', salud);
  if (salud === false) await store.collection('docs').deleteOne({ _id: key(user, 'salud') });
  if (isObject(done)) await close(store, user, done);
  return json({ ok: true, saved, ...((perfil || archivo) && { loaded }) });
});
