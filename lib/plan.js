// A plan written by someone's own coach. Checked before it is saved: a shape the app cannot draw would blank their screen.
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v, max = 600) => typeof v === 'string' && v.length <= max;
const list = (v, max) => Array.isArray(v) && v.length > 0 && v.length <= max;
const date = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
const GOALS = ['5K', '10K', '21K', '42K'];
const RUN = ['f', 'sem', 't', 'sub', 'km', 'titulo', 'detalle', 'pasos', 'perfil', 'antes', 'despues', 'nota', 'agua'];
const STRENGTH = ['f', 'sem', 't', 'titulo', 'ej'];

function wrongDay(d) {
  const fields = d.t === 'carrera' ? RUN : d.t === 'fuerza' ? STRENGTH : null;
  if (!fields) return `el día ${d.f}: t es "carrera" o "fuerza"`;
  const missing = fields.filter((c) => d[c] === undefined);
  if (missing.length) return `al ${d.f} le falta ${missing.join(', ')}`;
  if (!Number.isInteger(d.sem) || !text(d.titulo, 120)) return `sem o titulo del ${d.f}`;
  if (d.t === 'fuerza') {
    if (!list(d.ej, 20) || !d.ej.every((e) => isObject(e) && text(e.n, 120) && Number.isInteger(e.s) && e.s >= 0 && e.s <= 20 && text(e.r, 60) && text(e.c))) return `ejercicios del ${d.f}: {n, s, r, c}`;
    return null;
  }
  if (!(d.km > 0 && d.km <= 100)) return `km del ${d.f}`;
  if (!list(d.pasos, 20) || !d.pasos.every((p) => isObject(p) && text(p.n, 60) && text(p.t, 300))) return `pasos del ${d.f}: {n, t}`;
  if (!list(d.perfil, 200) || !d.perfil.every((x) => Array.isArray(x) && x.length === 2 && x[0] > 0 && Number.isInteger(x[1]) && x[1] >= 1 && x[1] <= 7)) return `perfil del ${d.f}: [minutos, zona 1 a 7]`;
  return null;
}

/** `{ plan }` ready to save, or `{ why }` in words their coach can act on. Food is not written from here. */
export function cleanPlan(raw) {
  if (!isObject(raw)) return { why: 'no es un plan' };
  const { comida, ...plan } = raw;
  const extra = Object.keys(plan).filter((k) => !['inicio', 'meta', 'reto', 'fases', 'dias'].includes(k));
  if (extra.length) return { why: `sobran campos: ${extra.join(', ')}` };
  if (!date(plan.inicio) || new Date(plan.inicio).getUTCDay() !== 1) return { why: 'inicio debe ser un lunes' };
  const m = plan.meta;
  if (!isObject(m) || !date(m.f) || m.f <= plan.inicio || !text(m.n, 120) || !m.n || !GOALS.includes(m.corto)) return { why: 'meta lleva fecha (f), nombre (n) y corto: 5K, 10K, 21K o 42K' };
  if (plan.reto !== undefined && !(isObject(plan.reto) && text(plan.reto.n, 120) && plan.reto.seg > 0)) return { why: 'reto: {n, seg}' };
  if (!list(plan.fases, 20) || !plan.fases.every((f) => isObject(f) && Number.isInteger(f.sem) && text(f.nombre, 80) && text(f.texto))) return { why: 'cada fase lleva sem, nombre y texto' };
  if (!list(plan.dias, 600) || !plan.dias.every((d) => isObject(d) && date(d.f))) return { why: 'cada día lleva su fecha (f)' };
  if (!plan.dias.every((d, i) => !i || plan.dias[i - 1].f < d.f)) return { why: 'los días van en orden y sin repetir fecha' };
  for (const d of plan.dias) { const why = wrongDay(d); if (why) return { why }; }
  return { plan };
}
