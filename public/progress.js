import { html, useState } from './preact.js';
import { add, between, cap, clock, dayMonth, longDate, monday, num } from './data.js';
import { Line, Road, WeekBars } from './charts.js';
import { Sheet } from './sheet.js';
import { Laps } from './today.js';
import { Icon } from './icons.js';

const Head = ({ icon, title, value, unit, sub }) => html`<header class="chart-head"><h2><${Icon} n=${icon} size=${20} cls="run" />${title}</h2>
  <p class="display chart-num">${value}${unit && html`<small>${unit}</small>`}</p><p class="muted" aria-live="polite">${sub}</p></header>`;

function Volume({ m }) {
  const [sel, setSel] = useState(null);
  const start = monday(m.today);
  const data = Array.from({ length: 10 }, (_, i) => add(start, (i - 9) * 7)).map((f, i) => ({ f, real: m.realKm(f), plan: m.planKm(f), tick: (9 - i) % 3 ? '' : dayMonth(f) }));
  const d = data[sel ?? 9];
  return html`<section class="card"><${Head} icon="chart" title="Kilómetros por semana" value=${num(d.real)} unit="km"
      sub=${`${sel == null || sel === 9 ? 'Esta semana' : `Semana del ${dayMonth(d.f)}`}${d.plan ? `, plan ${num(d.plan)} km` : ''}`} />
    <${WeekBars} data=${data} sel=${sel} onSel=${setSel} label="Kilómetros por semana, reales y del plan" />
    <p class="legend"><span><i class="key run"></i>Corridos</span><span><i class="key plan"></i>Plan</span></p></section>`;
}

function Prediction({ m }) {
  const [sel, setSel] = useState(null);
  const all = m.garmin?.pred ?? [];
  if (!all.length) return null;
  const d = all[sel ?? all.length - 1], diff = all[0].k21 - d.k21, gap = d.k10 - m.plan.reto.seg;
  const text = sel != null ? dayMonth(d.f) : all.length < 2 || !diff ? `Medida el ${dayMonth(d.f)}` : `${clock(Math.abs(diff))} ${diff > 0 ? 'más rápido' : 'más lento'} que el ${dayMonth(all[0].f)}`;
  return html`<section class="card"><${Head} icon="medal" title="Tu media hoy, según Garmin" value=${clock(d.k21)} sub=${text} />
    ${all.length > 2 ? html`<${Line} id="pred" data=${all.map((p) => ({ v: p.k21, tick: dayMonth(p.f) }))} sel=${sel} onSel=${setSel} invert label="Predicción de la media en el tiempo, más rápido arriba" />` : ''}
    <div class="trio"><div><span class="muted">5K</span><b class="display">${clock(d.k5)}</b></div><div><span class="muted">10K</span><b class="display">${clock(d.k10)}</b></div><div><span class="muted">21K</span><b class="display">${clock(d.k21)}</b></div></div>
    <p class="muted reto">${gap <= 0 ? 'Tu reto de los 10K en menos de 1 hora ya está a tu alcance.' : `Tu reto aparte: te faltan ${clock(gap)} para bajar de 1 hora en 10K.`}</p></section>`;
}

function Pace({ m }) {
  const [sel, setSel] = useState(null);
  const runs = m.runs.slice(-40);
  if (runs.length < 3) return null;
  const r = runs[sel ?? runs.length - 1];
  return html`<section class="card"><${Head} icon="fast" title="Ritmo por carrera" value=${clock(r.r)} unit="por km" sub=${`${dayMonth(r.f)}, ${num(r.km)} km`} />
    <${Line} id="pace" data=${runs.map((x) => ({ v: x.r, tick: dayMonth(x.f) }))} sel=${sel} onSel=${setSel} invert label="Ritmo de cada carrera, más rápido arriba" />
    <p class="muted">Más arriba es más rápido. Los días suaves deben ir lentos.</p></section>`;
}

function Vo2({ m }) {
  const [sel, setSel] = useState(null);
  const v = m.garmin?.vo2 ?? [];
  if (v.length < 3) return null;
  const d = v[sel ?? v.length - 1], diff = d.v - v[0].v;
  return html`<section class="card"><${Head} icon="heart" title="VO2 máx" value=${num(d.v)} sub=${sel == null ? `${diff >= 0 ? 'Subió' : 'Bajó'} ${num(Math.abs(diff))} desde el ${dayMonth(v[0].f)}` : dayMonth(d.f)} />
    <${Line} id="vo2" data=${v.map((x) => ({ v: x.v, tick: dayMonth(x.f) }))} sel=${sel} onSel=${setSel} format=${(x) => num(x)} label="VO2 máx en el tiempo" H=${130} /></section>`;
}

function Path({ m }) {
  const [sel, setSel] = useState(null);
  const now = Math.max(0, Math.min(29, m.weekNumber(m.today) - 1));
  const starts = new Map(m.plan.fases.map((p) => [p.sem, p]));
  const names = { 1: 'Base', 9: 'Ritmo', 17: 'Media', 28: 'Afinar' };
  const weeks = Array.from({ length: 30 }, (_, i) => {
    const f = add(m.plan.inicio, i * 7);
    return { f, plan: m.planKm(f), real: f <= m.today ? m.realKm(f) : 0, phase: starts.has(i + 1) ? names[i + 1] : '' };
  });
  const i = sel ?? now, w = weeks[i];
  return html`<section class="card"><${Head} icon="flag" title="El camino a los 21K" value=${`${i + 1}`} unit="de 30 semanas" sub=${`${dayMonth(w.f)}, ${i < now ? `${num(w.real)} de ` : ''}${num(w.plan)} km. ${m.phase(i + 1).nombre}`} />
    <${Road} weeks=${weeks} now=${now} sel=${sel} onSel=${setSel} goal="21K" label="Kilómetros planeados en las 30 semanas" />
    <p class="legend"><span><i class="key run"></i>Corridos</span><span><i class="key plan"></i>Plan</span></p></section>`;
}

function Totals({ m }) {
  if (!m.runs.length) return null;
  const total = m.runs.reduce((s, r) => s + r.km, 0), long = m.runs.reduce((a, r) => (r.km > a.km ? r : a));
  const best = m.runs.filter((r) => r.km >= 4.5).reduce((a, r) => (!a || r.r < a.r ? r : a), null);
  const recent = m.runs.filter((r) => r.cad).slice(-5), cad = recent.reduce((s, r) => s + r.cad, 0) / recent.length;
  const T = ({ n, t, v, u, s }) => html`<div class="card tile"><h2><${Icon} n=${n} size=${18} cls="run" />${t}</h2><p class="display tile-num">${v}${u && html`<small>${u}</small>`}</p><p class="muted">${s}</p></div>`;
  return html`<div class="bento"><${T} n="sum" t="Total" v=${num(total, 0)} u="km" s=${`${m.runs.length} carreras`} /><${T} n="long" t="La más larga" v=${num(long.km)} u="km" s=${dayMonth(long.f)} />
    ${best && html`<${T} n="medal" t="Mejor ritmo" v=${clock(best.r)} u="/km" s=${`${num(best.km)} km, ${dayMonth(best.f)}`} />`}${recent.length > 0 && html`<${T} n="step" t="Cadencia" v=${num(cad, 0)} u="ppm" s="Últimas 5" />`}</div>`;
}

function Runs({ m }) {
  const [run, setRun] = useState(null), [more, setMore] = useState(false);
  const list = [...m.runs].reverse();
  const dated = (f) => cap(longDate(f)) + (f.slice(0, 4) === m.today.slice(0, 4) ? '' : ` de ${f.slice(0, 4)}`);
  if (!list.length) return html`<section class="card"><h2>Aún no hay carreras</h2><p class="muted">Cuando el reloj sincronice con Garmin, aparecen aquí.</p></section>`;
  return html`<h2 class="section">Carreras</h2>
    <ul class="card list">${list.slice(0, more ? undefined : 6).map((r) => html`<li key=${r.f + r.h}><button class="row" onClick=${() => setRun(r)}>
      <span class="run-km display">${num(r.km)}<small>km</small></span><span class="row-main"><b>${clock(r.r)} por km</b><span class="muted">${dated(r.f)}</span></span>
      <${Icon} n="next" size=${16} cls="chev" /></button></li>`)}</ul>
    ${list.length > 6 && !more && html`<button class="pill reset" onClick=${() => setMore(true)}>Ver todas</button>`}
    ${run && html`<${Sheet} title=${`${num(run.km, 2)} km`} sub=${`${dated(run.f)}${run.h ? `, ${run.h}` : ''}`} onClose=${() => setRun(null)}>
      <div class="facts">${[['Tiempo', clock(run.s)], ['Ritmo', clock(run.r), 'por km'], run.cad && ['Cadencia', num(run.cad, 0), 'ppm'], ['Subida', num(run.sube, 0), 'm'], run.cal && ['Calorías', num(run.cal, 0), 'kcal']].filter((x) => x).map(([l, v, u]) => html`<div><span class="muted">${l}</span><b class="display">${v}${u && html`<small>${u}</small>`}</b></div>`)}</div>
      <${Laps} run=${run} /></${Sheet}>`}`;
}

export function Progress({ m }) {
  return html`<header class="top"><div><p class="muted">${between(m.today, m.plan.meta.f)} días para la media</p><h1>Progreso</h1></div></header>
    <${Volume} m=${m} /><${Totals} m=${m} /><${Prediction} m=${m} /><${Path} m=${m} /><${Pace} m=${m} /><${Vo2} m=${m} /><${Runs} m=${m} />`;
}
