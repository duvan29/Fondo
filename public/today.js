import { html, useEffect, useLayoutEffect, useMemo, useRef, useState } from './preact.js';
import { add, between, cap, clock, dayMonth, KIND, longDate, monday, num, weekday, WEEKDAYS } from './data.js';
import { MiniBars, Profile, Ring, Rings, Spark, SplitRing } from './charts.js';
import { setCheck } from './store.js';
import { Sheet } from './sheet.js';
import { Icon } from './icons.js';
import { Calendar } from './calendar.js';
import { Logo, tracked } from './logo.js';
import { Account, ACCOUNT_BUTTON } from './account.js';
import { Health } from './health.js';
import { Calm } from './calm.js';
import { moveFor } from './moves.js';
import { MoveSheet, Thumb } from './move-sheet.js';

export const Check = ({ on, cls = '' }) => html`<span class="check ${cls} ${on ? 'on' : ''}" aria-hidden="true">
  <svg viewBox="0 0 24 24"><path d="M6.500 12.500l3.800 3.800 7.700-8.300" pathLength="1" /></svg></span>`;

const color = (d) => (d?.t === 'carrera' ? 'run' : 'gym');
/** "6 km duros: 20 min fuerte controlado" -> "20 min fuerte controlado" (the km go in the big number). */
const shortTitle = (d) => cap(d.titulo.replace(/^[\d,]+ km( duros)?:?\s*/, ''));
const minutes = (d) => Math.round(d.perfil.reduce((s, b) => s + b[0], 0) / 5) * 5;

function WeekStrip({ m, day, setDay }) {
  const box = useRef();
  const first = monday(m.first);
  const count = Math.floor(between(first, m.plan.dias.at(-1).f) / 7) + 1;
  const index = Math.max(0, Math.min(count - 1, Math.floor(between(first, day) / 7)));
  const mounted = useRef(false);
  useLayoutEffect(() => {
    const el = box.current;
    el.scrollTo({ left: index * el.clientWidth, behavior: mounted.current ? 'smooth' : 'instant' });
    mounted.current = true;
  }, [index]);
  return html`<div class="strip" ref=${box}>
    ${Array.from({ length: count }, (_, w) => html`<div class="week" key=${w}>
      ${WEEKDAYS.map((name, i) => {
        const f = add(first, w * 7 + i), gone = m.movedTo(f), d = gone ? undefined : m.days.get(f), extra = !d && m.realRun(f), p = extra ? 1 : m.progress(f);
        const two = d?.t === 'fuerza' && m.realRun(f);
        const what = d ? (d.t === 'carrera' ? `${num(d.km)} km` : 'fuerza') : extra ? `${num(extra.km)} km` : gone ? `carrera pasada al ${longDate(gone)}` : 'descanso';
        return html`<button class="day ${f === day ? 'sel' : ''} ${f === m.today ? 'today' : ''}" aria-pressed=${f === day}
          aria-label=${`${longDate(f)}, ${what}${p === 1 ? ', hecho' : ''}${two ? `, y carrera de ${num(two.km)} km` : ''}`} onClick=${() => setDay(f)}>
          <span>${name[0].toUpperCase()}</span>
          <span class="day-ring">${two ? html`<${SplitRing} run=${1} gym=${p} />` : d || extra ? html`<${Ring} value=${p} cls=${extra ? 'run' : color(d)} />` : html`<i class="rest-dot"></i>`}<b>${+f.slice(8)}</b></span>
        </button>`;
      })}
    </div>`)}
  </div>`;
}

const Stat = ({ v, u, l }) => html`<div class="stat"><b class="display">${v}${u && html`<small>${u}</small>`}</b><span>${l}</span></div>`;

const RunStats = ({ run }) => html`<span class="stats"><${Stat} v=${clock(run.s)} l="Tiempo" /><${Stat} v=${clock(run.r)} l="Ritmo por km" />${run.cad && html`<${Stat} v=${num(run.cad, 0)} l="Pasos por min" />`}</span>`;

function DoneButton({ on, label, onClick }) {
  return html`<button class="cta ink ${on ? 'done' : ''}" aria-pressed=${on} onClick=${onClick}>
    <${Check} on=${on} cls="ink" />${on ? 'Hecho' : label}</button>`;
}

function Hero({ m, day, open }) {
  const d = m.days.get(day);
  const run = m.runFor(day), gone = m.movedTo(day);
  if (gone) return html`<section class="card"><h2>${num(d.km)} km, ${KIND[d.sub].toLowerCase()}</h2>
    <p class="muted">La hiciste el ${WEEKDAYS[weekday(gone)]} ${+gone.slice(8)}.</p></section>`;
  // Un día de descanso donde se corrió lo de otro día: basta la tarjeta de esa carrera
  if (!d && !run && m.realRun(day)) return null;
  if (!d && run) return html`<section class="card hero run">
    <div class="hero-tap">
      <span class="hero-kind">Carrera libre</span>
      <span class="display hero-num">${tracked(num(run.km))}<small>km</small></span>
      <${RunStats} run=${run} />
    </div>
    <p class="from-watch"><${Check} on cls="ink" />Ya cuenta en tu semana</p>
  </section>`;
  if (!d && day < m.today) return html`<section class="card hero rest">
    <p class="hero-kind">${day < m.plan.dias[0].f ? 'Antes del plan' : 'Descanso'}</p>
    <p class="display hero-word">Sin carrera</p>
  </section>`;
  if (!d) {
    const next = m.nextTraining(day);
    return html`<section class="card hero rest">
      <p class="hero-kind">Descanso</p>
      <p class="display hero-word">Recarga</p>
      <p>Hoy el trabajo es dormir y comer bien.${next ? ` Sigue ${WEEKDAYS[weekday(next.f)]}: ${next.t === 'carrera' ? next.titulo : `fuerza, ${next.titulo}`}.` : ''}</p>
    </section>`;
  }
  const future = day > m.today;
  if (d.t === 'fuerza') {
    const n = d.ej.filter((_, i) => m.val(`${day}/fuerza/${i}`)).length;
    return html`<section class="card hero gym">
      <button class="hero-tap" onClick=${open} aria-label=${`Abrir fuerza: ${d.titulo}`}>
        <span class="hero-kind">Fuerza</span>
        <span class="display hero-num">${n}<small>de ${d.ej.length}</small></span>
        <span class="hero-title">${cap(d.titulo)}</span>
        <span class="pips" aria-hidden="true">${d.ej.map((_, i) => html`<i class=${m.val(`${day}/fuerza/${i}`) ? 'on' : ''}></i>`)}</span>
      </button>
      ${!future && html`<button class="cta ink" onClick=${open}>${n === d.ej.length ? 'Ver ejercicios' : n ? 'Seguir' : 'Empezar'}</button>`}
    </section>`;
  }
  const done = m.progress(day) === 1;
  return html`<section class="card hero run">
    <button class="hero-tap" onClick=${open} aria-label=${`Abrir ${d.titulo}`}>
      <span class="hero-kind">${KIND[d.sub]}</span>
      <span class="display hero-num">${tracked(num(run?.km ?? d.km))}<small>km</small></span>
      <span class="hero-title">${shortTitle(d)}</span>
      ${run ? html`<${RunStats} run=${run} />`
        : html`<${Profile} blocks=${d.perfil} /><span class="hero-foot"><span>Unos ${minutes(d)} min</span><span>${d.pasos.length > 1 ? `${d.pasos.length} partes` : d.pasos[0]?.r + ' por km'}</span></span>`}
    </button>
    ${run ? html`<p class="from-watch"><${Check} on cls="ink" />${run.f === day ? `Llegó de ${m.source}` : `Hecha el ${WEEKDAYS[weekday(run.f)]} ${+run.f.slice(8)}`}</p>`
      : !future && html`<${DoneButton} on=${done} label="Marcar hecho" onClick=${() => setCheck(`${day}/carrera`, !done)} />`}
  </section>`;
}

/** La segunda carrera del día: la de otro día del plan que se corrió hoy, o una suelta en día de fuerza. */
function Also({ run, open }) {
  const body = html`<span class="hero-kind">${run.de ? `Carrera del ${WEEKDAYS[weekday(run.de)]}` : 'Carrera libre'}</span>
    <span class="display hero-num">${tracked(num(run.km))}<small>km</small></span>
    <${RunStats} run=${run} />`;
  return html`<section class="card hero run">
    ${run.de ? html`<button class="hero-tap" onClick=${() => open(run.de)} aria-label=${`Abrir carrera del ${WEEKDAYS[weekday(run.de)]}`}>${body}</button>` : html`<div class="hero-tap">${body}</div>`}
    <p class="from-watch"><${Check} on cls="ink" />Ya cuenta en tu semana</p>
  </section>`;
}

/** Con dos entrenos, cada tarjeta se pliega a una fila; abre sola la que falte por hacer. */
function Fold({ cls, kind, value, done, children }) {
  const [on, setOn] = useState(!done);
  return html`<section class="card fold ${cls} ${on ? 'open' : ''}">
    <button class="fold-head" aria-expanded=${on} aria-label=${`${kind}, ${value}${done ? ', hecho' : ''}`} onClick=${() => setOn(!on)}>
      <${Check} on=${done} cls="ink" />
      <span><b>${kind}</b><small>${value}</small></span>
      <${Icon} n="next" cls="fold-chev" />
    </button>
    ${on && children}
  </section>`;
}

/** La carrera (mañana) arriba y la fuerza abajo, igual que los colores del anillo. */
function Duo({ m, day, run, hero, open }) {
  const d = m.days.get(day), own = m.runFor(day);
  const second = html`<${Fold} cls="run" kind=${run.de ? `Carrera del ${WEEKDAYS[weekday(run.de)]}` : 'Carrera libre'} value=${`${num(run.km)} km · ${clock(run.s)}`} done=${true}>
    <${Also} run=${run} open=${open} /></${Fold}>`;
  const n = d?.ej?.filter((_, i) => m.val(`${day}/fuerza/${i}`)).length;
  const main = html`<${Fold} cls=${d?.t === 'fuerza' ? 'gym' : 'run'}
    kind=${d ? (d.t === 'fuerza' ? 'Fuerza' : KIND[d.sub]) : 'Carrera libre'}
    value=${d?.t === 'fuerza' ? `${n} de ${d.ej.length} ejercicios` : `${num(own?.km ?? d.km)} km`}
    done=${d ? m.progress(day) === 1 : true}>${hero}</${Fold}>`;
  return d?.t === 'fuerza' ? [second, main] : [main, second];
}

const EFFORT = ['', 'Muy fácil', 'Muy fácil', 'Fácil', 'Cómodo', 'Algo duro', 'Duro', 'Muy duro', 'Muy duro', 'Casi al límite', 'Al límite'];

function Feedback({ m, day }) {
  const e = m.val(`${day}/esfuerzo`) || 0;
  const [note, setNote] = useState(m.val(`${day}/nota`) || '');
  const saved = useRef(note);
  const save = () => { if (note.trim() !== saved.current) { saved.current = note.trim(); setCheck(`${day}/nota`, note.trim()); } };
  const latest = useRef(save); latest.current = save;
  useEffect(() => () => latest.current(), []);
  return html`<section class="block"><h3>¿Qué tan duro se sintió?</h3>
    <div class="effort" role="radiogroup" aria-label="Esfuerzo del 1 al 10">
      ${Array.from({ length: 10 }, (_, i) => i + 1).map((n) => html`<button role="radio" aria-checked=${n === e} aria-label=${`${n}, ${EFFORT[n]}`} class=${n <= e ? 'on' : ''}
        onClick=${() => setCheck(`${day}/esfuerzo`, n === e ? 0 : n)}><i style=${{ height: `${22 + n * 7.8}%` }}></i><span>${n}</span></button>`)}
    </div>
    <p class="muted effort-word" aria-live="polite">${e ? EFFORT[e] : 'Toca un número. Con esto ajusto la semana siguiente.'}</p>
    <label class="note"><span>Nota para el coach</span>
      <textarea rows="2" maxlength="500" value=${note} placeholder="Cómo te sentiste, clima, molestias" onInput=${(ev) => setNote(ev.target.value)} onBlur=${save}></textarea></label>
  </section>`;
}

export function Laps({ run }) {
  const laps = (run.v ?? []).filter(([km]) => km >= 0.2);
  if (laps.length < 2) return null;
  const slow = Math.max(...laps.map((l) => l[1])), fast = Math.min(...laps.map((l) => l[1]));
  return html`<section class="block"><h3>Kilómetro a kilómetro</h3>
    <ol class="laps">${laps.map(([km, r], i) => html`<li><span>${km >= 0.95 && km <= 1.05 ? i + 1 : num(km, 2)}</span>
      <i><b style=${{ width: `${45 + 55 * ((slow - r) / (slow - fast || 1))}%` }}></b></i><span>${clock(r)}</span></li>`)}</ol>
    <p class="muted">La barra más larga es el tramo más rápido.</p></section>`;
}

function RunSheet({ m, day, onClose }) {
  const d = m.days.get(day), run = m.runFor(day);
  return html`<${Sheet} title=${d.sub === 'carrera' ? d.titulo : `${num(d.km)} km, ${KIND[d.sub].toLowerCase()}`} sub=${cap(longDate(day))} onClose=${onClose}>
    ${run && html`<div class="stats sheet-stats"><${Stat} v=${num(run.km, 2)} u="km" l="Distancia" /><${Stat} v=${clock(run.s)} l="Tiempo" /><${Stat} v=${clock(run.r)} l="Ritmo por km" /></div>`}
    <section class="block"><h3>Antes</h3><p>${cap(d.antes)}</p></section>
    <section class="block"><h3>El entrenamiento</h3>
      <ol class="steps">${d.pasos.map((s) => html`<li><i class="z z${s.z}"></i><div><b>${s.n}</b><span>${cap(s.t)}</span>${s.d && html`<span class="muted">${cap(s.d)}</span>`}</div>
        ${s.r && html`<div class="step-pace"><b>${s.r}</b><span class="muted">por km</span></div>`}</li>`)}</ol>
      ${d.nota && html`<p class="muted">${cap(d.nota)}</p>`}${d.agua && html`<p class="muted">Lleva agua.</p>`}</section>
    <section class="block"><h3>Después</h3><p>${cap(d.despues)}</p></section>
    ${run && html`<${Laps} run=${run} />`}
    ${day <= m.today && html`<${Feedback} m=${m} day=${day} />`}
  </${Sheet}>`;
}

function GymSheet({ m, day, onClose }) {
  const d = m.days.get(day), [open, setOpen] = useState(null), late = day > m.today;
  const idOf = (i) => `${day}/fuerza/${i}`, flip = (i) => setCheck(idOf(i), !m.val(idOf(i)));
  const moves = useMemo(() => d.ej.map((e) => moveFor(e.n)), [d]);
  return html`<${Sheet} title="Fuerza" sub=${`${cap(d.titulo)}, ${longDate(day)}`} onClose=${onClose}>
    <ul class="list moves">${d.ej.map((e, i) => {
      const on = !!m.val(idOf(i)), move = moves[i];
      const text = html`<span class="row-main"><b>${e.n}</b><span class="muted"><span class="move-sets">${e.s ? `${e.s} × ` : ''}${e.r}</span>${e.c ? ` · ${e.c}` : ''}</span></span>`;
      return html`<li class="move ${on ? 'done' : ''}">
        ${move ? html`<button class="row" aria-label=${`Ver ${e.n}`} onClick=${() => setOpen(i)}><${Thumb} move=${move} busy=${open !== null} />${text}</button>` : html`<div class="row">${text}</div>`}
        <button class="move-check" role="checkbox" aria-checked=${on} aria-label=${e.n} disabled=${late} onClick=${() => flip(i)}><${Check} on=${on} cls="gym" /></button></li>`;
    })}</ul>
    ${!late && html`<${Feedback} m=${m} day=${day} />`}
  </${Sheet}>
  ${open !== null && html`<${MoveSheet} e=${d.ej[open]} move=${moves[open]} on=${!!m.val(idOf(open))} onToggle=${late ? null : () => flip(open)} onClose=${() => setOpen(null)} />`}`;
}

function RingsCard({ m, day }) {
  // Weeks before the plan have nothing to compare with: just what was run.
  if (monday(day) < monday(m.plan.dias[0].f)) {
    const n = m.weekOf(day).filter((f) => m.realRun(f)).length;
    return html`<section class="card rings-card"><header><h2>${monday(day) === monday(m.today) ? 'Esta semana' : `Semana del ${dayMonth(monday(day))}`}</h2><p class="muted">Antes del plan</p></header>
      <p class="display tile-num">${num(m.realKm(day))}<small>km</small></p><p class="muted">${n} ${n === 1 ? 'día' : 'días'} con carrera</p></section>`;
  }
  const r = m.rings(day), n = m.weekNumber(day);
  const pct = ([a, b]) => (b ? a / b : 0);
  const rows = [['Correr', 'run', `${num(r.km[0])}`, `${num(r.km[1])} km`], ['Fuerza', 'gym', r.strength[0], r.strength[1]], m.plan.comida && ['Comidas', 'food', r.meals[0], r.meals[1]]].filter(Boolean);
  const values = [[pct(r.km), 'run'], [pct(r.strength), 'gym'], ...(m.plan.comida ? [[pct(r.meals), 'food']] : [])];
  return html`<section class="card rings-card"><header><h2>${monday(day) === monday(m.today) ? 'Esta semana' : `Semana ${n}`}</h2><p class="muted">${n <= 0 ? 'Arranque' : m.weeks ? `${n} de ${m.weeks}` : ''}</p></header>
    <div class="rings-row"><${Rings} label=${rows.map((x) => `${x[0]} ${x[2]} de ${x[3]}`).join(', ')} values=${values} />
      <dl>${rows.map(([l, c, a, b]) => html`<div><dt><i class="key ${c}"></i>${l}</dt><dd class="display">${a}<small>/${b}</small></dd></div>`)}</dl></div>
  </section>`;
}

function Tiles({ m, go }) {
  const menu = m.menu(m.today), next = menu?.meals.find((x) => !x.done);
  const left = m.race && between(m.today, m.race.f), vo2 = m.garmin?.vo2 ?? [];
  const weeks = Array.from({ length: 6 }, (_, i) => add(monday(m.today), (i - 5) * 7)).map((f) => m.realKm(f));
  // Three tiles would leave a hole in the grid, so without a meal plan the race goes across.
  return html`<div class="bento">
    ${m.race && html`<button class="card tile race ${m.plan.comida ? '' : 'wide'}" onClick=${() => go('progreso')}><h2><${Icon} n="flag" size=${18} />Para ${m.goalName}</h2><p class="display tile-num">${left}<small>${left === 1 ? 'día' : 'días'}</small></p><p class="muted">${dayMonth(m.race.f)}</p></button>`}
    ${m.plan.comida && html`<button class="card tile" onClick=${() => go('comida')}><h2><${Icon} n="food" size=${18} cls="food" />${next ? next.n : 'Comidas'}</h2>
      <p class="tile-text">${next ? next.plato || cap(next.que) : menu ? 'Listo por hoy' : 'Empieza el domingo'}</p>
      ${menu && html`<p class="muted">${menu.meals.filter((x) => x.done).length} de ${menu.meals.length} hoy</p>`}</button>`}
    <button class="card tile" onClick=${() => go('progreso')}><h2><${Icon} n="road" size=${18} cls="run" />Kilómetros</h2><p class="display tile-num">${num(weeks.at(-1))}<small>km</small></p>
      <${MiniBars} values=${weeks} /></button>
    <button class="card tile" onClick=${() => go('progreso')}><h2><${Icon} n="heart" size=${18} cls="run" />VO2 máx</h2><p class="display tile-num">${vo2.length ? num(vo2.at(-1).v) : '–'}</p>
      ${vo2.length > 2 ? html`<${Spark} values=${vo2.map((x) => x.v)} />` : html`<p class="muted">${vo2.length ? `Medido el ${dayMonth(vo2.at(-1).f)}` : 'Aún sin datos'}</p>`}</button>
  </div>`;
}

export function Today({ m, state, day, setDay, go }) {
  const [open, setOpen] = useState(null);
  const [calendar, setCalendar] = useState(false);
  const [account, setAccount] = useState(false);
  const d = m.days.get(day);
  const also = m.runs.find((r) => r.f === day && r.de) ?? (d?.t === 'fuerza' ? m.realRun(day) : null);
  const gap = between(m.today, day);
  const title = { '-1': 'Ayer', 0: 'Hoy', 1: 'Mañana' }[gap] 
    ?? (day.slice(0, 7) === m.today.slice(0, 7) ? cap(`${WEEKDAYS[weekday(day)]} ${+day.slice(8)}`) : cap(`${WEEKDAYS[weekday(day)].slice(0, 3)} ${dayMonth(day)}`));
  const phase = monday(day) < monday(m.plan.dias[0].f) ? null : m.phase(m.weekNumber(day));
  const hero = html`<${Hero} key=${day} m=${m} day=${day} open=${() => setOpen(day)} />`;
  const strip = useMemo(() => html`<${WeekStrip} m=${m} day=${day} setDay=${setDay} />`, [m, day]);
  return html`
    <header class="top"><h1 aria-label=${`${title}, ${longDate(day)}`}>${title}</h1>
      <div class="top-actions">${gap === 0 ? html`<${Logo} small />`
        : html`<button class="pill" aria-label="Volver a hoy" onClick=${() => setDay(null)}>Hoy</button>`}
        <button class="pill icon" aria-label="Abrir calendario" aria-haspopup="dialog" onClick=${() => setCalendar(true)}><${Icon} n="calendar" size=${22} /></button>
        ${ACCOUNT_BUTTON && !state.demo && html`<button class="pill icon" aria-label="Tu cuenta" aria-haspopup="dialog" onClick=${() => setAccount(true)}><${Icon} n="user" size=${22} /></button>`}</div></header>
    ${strip}
    ${also && (d || m.runFor(day))
      ? html`<${Duo} key=${day} m=${m} day=${day} run=${also} hero=${hero} open=${setOpen} />`
      : html`${hero}${also && html`<${Also} run=${also} open=${setOpen} />`}`}
    ${!d && m.runFor(day)?.v?.length > 1 && html`<section class="card"><${Laps} run=${m.runFor(day)} /></section>`}
    ${day === m.today && html`<${Health} salud=${state.salud} vo2=${m.garmin?.vo2 ?? []} today=${m.today} />`}
    ${day === m.today && state.salud && d?.t !== 'carrera' && !m.realRun(day) && html`<${Calm} />`}
    <${RingsCard} m=${m} day=${day} />
    <${Tiles} m=${m} go=${go} />
    ${phase && html`<section class="card phase"><h2>Fase: ${phase.nombre}</h2><p class="muted">${phase.texto}</p></section>`}
    ${open && m.days.get(open) && html`<${m.days.get(open).t === 'carrera' ? RunSheet : GymSheet} m=${m} day=${open} onClose=${() => setOpen(null)} />`}
    ${calendar && html`<${Calendar} m=${m} day=${day} setDay=${setDay} onClose=${() => setCalendar(false)} />`}
    ${account && html`<${Account} m=${m} state=${state} onClose=${() => setAccount(false)} />`}`;
}
