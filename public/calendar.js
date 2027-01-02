// Past runs and the whole plan as a scrolling calendar. Tap a day and the app moves there.
import { html, useLayoutEffect, useRef } from './preact.js';
import { add, cap, longDate, monday, monthName, num, weekday, WEEKDAYS } from './data.js';
import { Ring, SplitRing } from './charts.js';
import { Sheet } from './sheet.js';

/** Weeks of the plan grouped by month: [{ id: '2027-01', weeks: [[iso | null x7]] }]. */
export function months(from, to) {
  const out = [];
  for (let f = monday(from), end = add(monday(to), 6); f <= end; f = add(f, 1)) {
    const id = f.slice(0, 7), i = weekday(f);
    if (out.at(-1)?.id !== id) out.push({ id, weeks: [] });
    const weeks = out.at(-1).weeks;
    if (!weeks.length || i === 0) weeks.push(Array(7).fill(null));
    weeks.at(-1)[i] = f;
  }
  return out;
}

function Day({ f, m, day, onPick }) {
  const gone = m.movedTo(f), d = gone ? undefined : m.days.get(f), extra = !d && m.realRun(f), p = extra ? 1 : m.progress(f);
  const two = d?.t === 'fuerza' && m.realRun(f);
  const race = f === m.race?.f;
  const what = race ? (m.goal === '21K' ? 'media maratón' : m.goal) : d ? (d.t === 'carrera' ? `${num(d.km)} km` : 'fuerza') : extra ? `${num(extra.km)} km` : gone ? `carrera pasada al ${longDate(gone)}` : 'descanso';
  return html`<button class="cal-day ${f === day ? 'sel' : ''} ${f === m.today ? 'today' : ''} ${race ? 'race' : ''}" aria-pressed=${f === day}
    aria-label=${`${longDate(f)}, ${what}${p === 1 ? ', hecho' : ''}${two ? `, y carrera de ${num(two.km)} km` : ''}`} onClick=${() => onPick(f)}>
    <span class="day-ring">${two ? html`<${SplitRing} run=${1} gym=${p} />` : d || extra ? html`<${Ring} value=${p} cls=${extra || d.t === 'carrera' ? 'run' : 'gym'} />` : null}<b>${+f.slice(8)}</b></span>
  </button>`;
}

/** "38,9 km · 7 carreras" for a month with runs, '' otherwise. */
function total(m, id) {
  const runs = m.runs.filter((r) => r.f.startsWith(id));
  return runs.length ? `${num(runs.reduce((s, r) => s + r.km, 0))} km · ${runs.length} ${runs.length === 1 ? 'carrera' : 'carreras'}` : '';
}

export function Calendar({ m, day, setDay, onClose }) {
  const box = useRef();
  // Opens on the month of the chosen day, already in place before the sheet slides in.
  useLayoutEffect(() => {
    const el = box.current.querySelector(`[data-month="${day.slice(0, 7)}"]`), body = box.current.parentElement;
    if (el) body.scrollTop = el.offsetTop - box.current.querySelector('.cal-week').offsetHeight;
  }, []);
  return html`<${Sheet} title="Calendario" cls="cal-sheet" onClose=${onClose}>${(close) => {
    const pick = (f) => { setDay(f); close(); };
    return html`<div class="cal" ref=${box}>
      <div class="cal-week" aria-hidden="true">${WEEKDAYS.map((n) => html`<span>${n[0].toUpperCase()}</span>`)}</div>
      ${months(m.first, m.plan.dias.at(-1).f).map(({ id, weeks }) => html`<section key=${id} data-month=${id}>
        <h3>${cap(monthName(id))} <span class="muted">${id.slice(0, 4)}</span><small class="muted">${total(m, id)}</small></h3>
        <div class="cal-grid">${weeks.flat().map((f) => (f ? html`<${Day} f=${f} m=${m} day=${day} onPick=${pick} />` : html`<i></i>`))}</div>
      </section>`)}
    </div>
    <footer class="cal-foot"><p class="legend"><span><i class="key run"></i>Correr</span><span><i class="key gym"></i>Fuerza</span></p>
      <button class="pill" onClick=${() => pick(null)}>Ir a hoy</button></footer>`;
  }}</${Sheet}>`;
}
