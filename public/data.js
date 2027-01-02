// Pure helpers over the plan, the Garmin summary and the checks. No DOM here.

const DAY = 86400000;
export const WEEKDAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const ms = (iso) => Date.parse(iso + 'T00:00:00Z');
export const add = (iso, days) => new Date(ms(iso) + days * DAY).toISOString().slice(0, 10);
export const between = (a, b) => Math.round((ms(b) - ms(a)) / DAY);
export const weekday = (iso) => (new Date(ms(iso)).getUTCDay() + 6) % 7; // 0 = Monday
export const monday = (iso) => add(iso, -weekday(iso));
export const sunday = (iso) => add(iso, -((weekday(iso) + 1) % 7)); // the food week starts on Sunday
export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const num = (x, d = 1) => x.toLocaleString('es-CO', { maximumFractionDigits: d });
export const dayMonth = (iso) => `${+iso.slice(8)} ${MONTHS[+iso.slice(5, 7) - 1].slice(0, 3)}`;
export const monthName = (iso) => MONTHS[+iso.slice(5, 7) - 1];
export const longDate = (iso) => `${WEEKDAYS[weekday(iso)]} ${+iso.slice(8)} de ${MONTHS[+iso.slice(5, 7) - 1]}`;
export const clock = (s) => {
  s = Math.round(s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
};

export const KIND = { suave: 'Carrera suave', calidad: 'Día duro', tramos: 'Fondo', carrera: 'Carrera' };

/** How the app calls each goal. `plan.meta.corto` picks it. */
export const GOAL = { '5K': 'los 5K', '10K': 'los 10K', '21K': 'la media', '42K': 'la maratón' };
const PHASE = { 1: 'Base', 9: 'Ritmo', 17: 'Media', 28: 'Afinar' };

/** Every lookup the views need. Rebuilt when the plan, Garmin or the checks change. */
export function model({ plan, garmin, checks, today }) {
  const days = new Map(plan.dias.map((d) => [d.f, d]));
  const runs = garmin?.runs ?? [];
  const runsByDay = new Map();
  for (const r of runs) runsByDay.set(r.f, [...(runsByDay.get(r.f) ?? []), r]);

  const val = (id) => checks[id]?.v;
  const moved = new Map(runs.filter((r) => r.de).map((r) => [r.de, r]));
  const realRun = (f) => (runsByDay.get(f) ?? []).reduce((a, b) => (!a || b.km > a.km ? b : a), null);

  // Si el plan de un día se hizo en otra fecha, la carrera solo cuenta allá
  const movedTo = (f) => { const r = moved.get(f); return r && r.f !== f ? r.f : null; };

  /** 0..1 on training days, null on rest days. */
  // La carrera que cumple el plan de un día: la que se movió desde él, o la hecha ese día que no sea de otro
  const longest = (list) => list.reduce((a, b) => (!a || b.km > a.km ? b : a), null);
  const runFor = (f) => moved.get(f) ?? longest((runsByDay.get(f) ?? []).filter((r) => !r.de));
  const progress = (f) => {
    const d = days.get(f);
    if (!d || movedTo(f)) return null;
    if (d.t === 'carrera') return val(`${f}/carrera`) || runFor(f) ? 1 : 0;
    return d.ej.filter((_, i) => val(`${f}/fuerza/${i}`)).length / d.ej.length;
  };

  const weekOf = (f) => Array.from({ length: 7 }, (_, i) => add(monday(f), i));
  const planKm = (f) => weekOf(f).reduce((s, x) => s + (days.get(x)?.km ?? 0), 0);
  const realKm = (f) => weekOf(f).reduce((s, x) => {
    const done = (runsByDay.get(x) ?? []).reduce((a, r) => a + r.km, 0);
    return s + (done || (val(`${x}/carrera`) && !moved.has(x) ? days.get(x)?.km ?? 0 : 0));
  }, 0);

  // Un menú sin semanas tumbaba toda la pantalla: se trata como si no hubiera comida.
  if (plan.comida && !plan.comida.semanas) delete plan.comida;
  const food = plan.comida;
  const foodWeek = (f) => {
    if (!food) return null;
    const n = between(food.inicioA, sunday(f)) / 7;
    return n < 0 ? null : n % 2 ? 'B' : 'A';
  };
  const menu = (f) => {
    const w = foodWeek(f);
    if (!w) return null;
    const day = food.semanas[w].dias[(weekday(f) + 1) % 7];
    return {
      ...day,
      week: w,
      thaw: food.semanas[w].sacar[day.dia] ?? '',
      meals: day.comidas.map((c) => ({ ...c, id: `${f}/comida/${c.n}`, done: !!val(`${f}/comida/${c.n}`) })),
    };
  };

  const rings = (f) => {
    const w = weekOf(f);
    const strength = w.filter((x) => days.get(x)?.t === 'fuerza');
    const meals = w.flatMap((x) => menu(x)?.meals ?? []);
    return {
      km: [realKm(f), planKm(f)],
      strength: [strength.filter((x) => progress(x) === 1).length, strength.length],
      meals: [meals.filter((m) => m.done).length, meals.length],
    };
  };

  return {
    // First day with something to show: past runs come before the plan.
    first: [today, plan.dias[0]?.f, runs[0]?.f].filter(Boolean).sort()[0],
    plan, garmin, today, days, runs, val, realRun, runFor, movedTo, progress, weekOf, planKm, realKm, food, foodWeek, menu, rings,
    phase: (sem) => plan.fases.filter((p) => p.sem <= Math.max(sem, 1)).at(-1),
    weekNumber: (f) => Math.floor(between(plan.inicio, monday(f)) / 7) + 1,
    race: plan.meta,
    goal: plan.meta?.corto ?? '21K',
    goalName: GOAL[plan.meta?.corto ?? '21K'] ?? 'la meta',
    weeks: plan.meta ? Math.floor(between(plan.inicio, monday(plan.meta.f)) / 7) + 1 : 0,
    phases: plan.fases.map((p) => ({ ...p, corto: p.corto ?? PHASE[p.sem] ?? p.nombre })),
    source: garmin && !garmin.leido ? 'tu archivo' : 'tu Garmin',
    nextTraining: (f) => plan.dias.find((d) => d.f > f),
  };
}
