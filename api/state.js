import { db } from '../lib/db.js';
import { guard, json, session } from '../lib/auth.js';
import { readChecks } from '../lib/checks.js';
import { OWNER, readDocs } from '../lib/users.js';

/** Garmin wins; the imported file only fills the days Garmin does not have. */
function runsOf(garmin, file) {
  if (!file) return garmin ?? null;
  const known = new Set((garmin?.runs ?? []).map((r) => r.f));
  const runs = [...file.runs.filter((r) => !known.has(r.f)), ...(garmin?.runs ?? [])];
  runs.sort((a, b) => (a.f + (a.h ?? '')).localeCompare(b.f + (b.h ?? '')));
  // Without a PC of the owner's reading their Garmin, the last file is what they are up to date with (Colombia).
  const read = garmin?.leido ?? (file.source === 'garmin' && file.when ? new Date(file.when - 5 * 3600e3).toISOString().slice(0, 10) : null);
  return { pred: [], vo2: [], ...garmin, leido: read, runs };
}

export const GET = guard(async (request) => {
  const who = await session(request);
  if (!who) return json({ error: 'login' }, 401);
  const fondo = await db();
  const [docs, checks] = await Promise.all([readDocs(fondo, who.user), readChecks(fondo, who.user)]);
  const { runs, ...file } = docs.archivo ?? {};
  return json({
    user: { id: who.user, name: who.name, owner: who.user === OWNER, temp: !!who.temp },
    plan: docs.plan ?? null,
    garmin: runsOf(docs.garmin, docs.archivo),
    perfil: docs.perfil ?? null,
    salud: docs.salud ?? null,
    archivo: runs ? { ...file, count: runs.length } : null,
    pedidos: docs.pedidos ?? {},
    checks,
  });
});
