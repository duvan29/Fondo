// What a person may tell us about themselves, and the runs that come from their own file. Anything else is dropped.
const DATE = /^(?:19|20)\d\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/;
const TEXTS = { meta: 20, carrera: 120, objetivo: 200, nivel: 20, km: 20, historial: 2000, momento: 20, fuerza: 500, molestias: 1000, reloj: 80, contexto: 6000 };
const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

export function cleanProfile(raw) {
  if (!isObject(raw)) return null;
  const out = {};
  for (const [name, max] of Object.entries(TEXTS)) {
    if (raw[name] === undefined || raw[name] === '') continue;
    if (typeof raw[name] !== 'string' || raw[name].length > max) return null;
    out[name] = raw[name].trim();
  }
  if (raw.fecha) {
    if (!DATE.test(raw.fecha)) return null;
    out.fecha = raw.fecha;
  }
  if (raw.dias) {
    if (!Array.isArray(raw.dias) || raw.dias.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return null;
    out.dias = [...new Set(raw.dias)].sort();
  }
  return out.meta ? out : null;
}

const between = (x, min, max) => typeof x === 'number' && x >= min && x <= max;
export function cleanFile(raw) {
  if (!isObject(raw) || !['garmin', 'strava'].includes(raw.source) || !Array.isArray(raw.runs) || !raw.runs.length || raw.runs.length > 5000) return null;
  const runs = [];
  for (const r of raw.runs) {
    if (!isObject(r) || !DATE.test(r.f) || !between(r.km, 0.1, 400) || !between(r.s, 30, 200_000)) continue;
    const run = { f: r.f, km: Math.round(r.km * 100) / 100, s: Math.round(r.s), r: Math.round(r.s / r.km) };
    if (/^[0-2]\d:[0-5]\d$/.test(r.h)) run.h = r.h;
    if (between(r.sube, 0, 20_000)) run.sube = Math.round(r.sube);
    if (between(r.cal, 1, 30_000)) run.cal = Math.round(r.cal);
    runs.push(run);
  }
  if (!runs.length) return null;
  runs.sort((a, b) => (a.f + (a.h ?? '')).localeCompare(b.f + (b.h ?? '')));
  return { source: raw.source, from: runs[0].f, to: runs.at(-1).f, runs };
}
