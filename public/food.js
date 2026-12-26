import { html, useState } from './preact.js';
import { add, cap, dayMonth, longDate, sunday, weekday } from './data.js';
import { setCheck, setChecks } from './store.js';
import { Check } from './today.js';
import { Ring } from './charts.js';
import { Icon } from './icons.js';

const VIEWS = [['hoy', 'Hoy'], ['mercado', 'Mercado'], ['cocina', 'Cocina']];
let remembered = 'hoy';

/** Splits "**bold** text" into safe nodes. */
const rich = (s) => s.split(/\*\*(.+?)\*\*/).map((x, i) => (i % 2 ? html`<b>${x}</b>` : x));

function Segment({ value, onChange }) {
  const i = VIEWS.findIndex(([id]) => id === value);
  return html`<div class="segment" role="tablist"><i style=${{ transform: `translateX(${i * 100}%)` }}></i>
    ${VIEWS.map(([id, name]) => html`<button role="tab" aria-selected=${id === value} onClick=${() => onChange(id)}>${name}</button>`)}</div>`;
}

function Meals({ m }) {
  const menu = m.menu(m.today);
  if (!menu) return html`<section class="card"><h2>El menú empieza el domingo</h2><p class="muted">Mira Mercado para dejar todo comprado antes.</p></section>`;
  const done = menu.meals.filter((x) => x.done).length;
  return html`
    <section class="card food-hero"><div><p class="hero-kind">${menu.etiqueta}, semana ${menu.week}</p>
      <p class="display hero-num">${done}<small>de ${menu.meals.length} comidas</small></p></div>
      <${Ring} value=${done / menu.meals.length} cls="ink" size=${84} w=${12} /></section>
    ${menu.thaw && html`<section class="card thaw"><${Icon} n="cold" size=${28} />
      <p><b>Saca del congelador</b><span class="muted">${cap(menu.thaw)}</span></p></section>`}
    <ul class="card list">${menu.meals.map((x) => html`<li key=${x.id}><button class="row" role="checkbox" aria-checked=${x.done} onClick=${() => setCheck(x.id, !x.done)}>
      <${Check} on=${x.done} cls="food" /><span class="row-main"><span class="meal-name">${x.n}</span><b>${x.plato || cap(x.que)}</b>${x.plato && html`<span class="muted">${cap(x.que)}</span>`}</span></button></li>`)}</ul>`;
}

/** From Friday on, shopping and cooking are about the week that starts next Sunday. */
const defaultWeek = (m) => {
  const s = sunday(m.today), next = add(s, 7);
  return !m.foodWeek(s) || [4, 5].includes(weekday(m.today)) ? next : s;
};

function WeekPicker({ m, week, setWeek }) {
  const s = sunday(m.today);
  return html`<div class="weeks">${[s, add(s, 7)].filter((f) => m.foodWeek(f)).map((f) => html`<button class="pill ${f === week ? 'on' : ''}" aria-pressed=${f === week} onClick=${() => setWeek(f)}>
    Desde el ${dayMonth(f)}</button>`)}</div>`;
}

function Market({ m, week, setWeek }) {
  const [ask, setAsk] = useState(false);
  const { mercado } = m.food.semanas[m.foodWeek(week)];
  const id = (item) => `mercado/${week}/${item}`;
  const all = mercado.flatMap((s) => s.items), got = all.filter((x) => m.val(id(x)));
  return html`<${WeekPicker} m=${m} week=${week} setWeek=${setWeek} />
    <section class="card food-hero"><div><p class="hero-kind">Mercado, semana ${m.foodWeek(week)}</p>
      <p class="display hero-num">${got.length}<small>de ${all.length}</small></p></div><${Ring} value=${got.length / all.length} cls="ink" size=${84} w=${12} /></section>
    ${mercado.map((s) => html`<section key=${s.s}><h2 class="section">${s.s}</h2><ul class="card list">${s.items.map((x) => {
      const on = !!m.val(id(x)), cut = x.indexOf(', '), [name, qty] = cut < 0 ? [x, ''] : [x.slice(0, cut), x.slice(cut + 2)];
      return html`<li key=${x}><button class="row ${on ? 'got' : ''}" role="checkbox" aria-checked=${on} onClick=${() => setCheck(id(x), !on)}><${Check} on=${on} cls="food" />
        <span class="row-main"><b>${name}</b>${qty && html`<span class="muted">${qty}</span>`}</span></button></li>`;
    })}</ul></section>`)}
    ${got.length > 0 && (ask
      ? html`<div class="confirm"><p>¿Desmarcar los ${got.length} productos?</p><button class="pill" onClick=${() => setAsk(false)}>Cancelar</button><button class="pill danger" onClick=${() => { setChecks(got.map((x) => [id(x), false])); setAsk(false); }}>Desmarcar</button></div>`
      : html`<button class="pill reset" onClick=${() => setAsk(true)}>Empezar de cero</button>`)}`;
}

function Kitchen({ m, week, setWeek }) {
  const w = m.food.semanas[m.foodWeek(week)];
  return html`<${WeekPicker} m=${m} week=${week} setWeek=${setWeek} />
    <h2 class="section">Cocina del ${longDate(week)}</h2>
    <ol class="card cook">${w.cocina.map((s) => html`<li><p>${rich(s)}</p></li>`)}</ol>
    <h2 class="section">Tuppers</h2>
    <ul class="card list">${w.tupper.map((t) => html`<li class="row"><span class="row-main"><span class="meal-name">${t.dia}</span><b>${t.plato}</b><span class="muted">${cap(t.que)}</span></span></li>`)}</ul>`;
}

export function Food({ m }) {
  const [view, setView] = useState(remembered);
  const [week, setWeek] = useState(() => defaultWeek(m));
  const pick = (v) => { remembered = v; setView(v); scrollTo(0, 0); };
  return html`<header class="top"><div><p class="muted">${cap(longDate(m.today))}</p><h1>Comida</h1></div></header>
    <${Segment} value=${view} onChange=${pick} />
    <div class="view" key=${view}>${view === 'hoy' ? html`<${Meals} m=${m} />` : view === 'mercado' ? html`<${Market} m=${m} week=${week} setWeek=${setWeek} />` : html`<${Kitchen} m=${m} week=${week} setWeek=${setWeek} />`}</div>`;
}
