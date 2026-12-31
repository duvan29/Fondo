// The owner's health from the Garmin: one status, last night, how much to sleep, recovery and VO2 max.
import { html, useState } from './preact.js';
import { between, dayMonth } from './data.js';
import { Spark } from './charts.js';
import { Sheet } from './sheet.js';
import { Icon } from './icons.js';

const LIGHT = { verde: ['go', 'Vas bien'], 'ámbar': ['warn', 'Con calma'], rojo: ['stop', 'A recuperar'] };
const STAGES = [['profundo', 'Profundo'], ['rem', 'REM'], ['ligero', 'Ligero'], ['despierto', 'Despierto']];
const fmt = (v, digits = 0) => v.toLocaleString('es-CO', { maximumFractionDigits: digits });
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const time12 = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`; };

/** Hours left until recovered; 0 when there is nothing pending. */
const pending = (recupera) => Math.max(0, Math.ceil((Date.parse(recupera?.hasta ?? '') - Date.now()) / 36e5) || 0);

function Days({ title, dias, k, goal, unit = '', digits = 0 }) {
  const known = dias.map((d) => d[k]).filter((v) => v != null);
  if (!known.length) return null;
  const top = Math.max(goal ?? 0, ...known);
  const week = mean(dias.slice(-7).map((d) => d[k]).filter((v) => v != null)) || mean(known);
  return html`<section class="card block"><div class="chart-head"><h2>${title}</h2></div>
    <p class="display chart-num">${fmt(week, digits)}<small> ${unit}</small></p>
    <div class="days" role="img" aria-label=${`${title}: últimos ${dias.length} días`}>
      ${dias.map((d) => html`<i key=${d.f} class=${goal && d[k] >= goal ? 'hit' : ''} style=${{ height: `${d[k] == null ? 0 : Math.max(4, (d[k] / top) * 100)}%` }}></i>`)}</div>
    <p class="muted">Promedio de 7 días${goal ? ` · en verde, los de ${fmt(goal, digits)} ${unit} o más` : ''}</p></section>`;
}

function Night({ salud }) {
  const n = salud.noche;
  const total = n ? STAGES.reduce((a, [k]) => a + (n[k] ?? 0), 0) : 0;
  const [bed, half] = salud.acuestate ? time12(salud.acuestate).split(/ (.+)/) : [];
  const figs = [
    n?.nota != null && ['Nota Garmin', n.nota, '/100'],
    salud.meta && ['Duerme hoy', fmt(salud.meta, 1), 'h'],
    bed && ['Acuéstate', bed, half],
  ].filter(Boolean);
  return html`<section class="card block">
    <div class="chart-head"><h2>Sueño</h2></div>
    ${n ? html`<p class="display chart-num">${fmt(n.sueno, 1)}<small> h${n.necesita ? ` de ${fmt(n.necesita, 1)}` : ''}</small></p>
      ${total > 0 && html`<div class="stages" aria-hidden="true">${STAGES.map(([k]) => html`<i key=${k} class=${k} style=${{ flexGrow: n[k] ?? 0 }} />`)}</div>
        <ul class="stages-key">${STAGES.map(([k, label]) => html`<li key=${k}><i class=${k} />${label} <b class="display">${fmt(n[k] ?? 0, 1)}<small>h</small></b></li>`)}</ul>`}`
    : html`<p class="muted">Anoche no quedó registro. Duerme con el reloj puesto.</p>`}
    ${figs.length > 0 && html`<div class="trio">${figs.map(([l, v, u]) => html`<div key=${l}><span class="muted">${l}</span><b class="display">${v}<small>${u}</small></b></div>`)}</div>`}
  </section>`;
}

function Recovery({ recupera }) {
  if (!recupera) return null;
  const hours = pending(recupera);
  return html`<section class="card block">
    <div class="chart-head"><h2>Recuperación</h2></div>
    <p class="display chart-num">${hours ? html`${hours}<small> h</small>` : 'Listo'}</p>
    <p class="muted">${hours ? `Te falta por tu última ${recupera.de}.` : 'No tienes carga pendiente.'} Es un cálculo de 2600: el número de tu reloj no llega a Garmin Connect.</p></section>`;
}

function Vo2({ vo2 }) {
  if (!vo2.length) return null;
  const last = vo2.at(-1);
  return html`<section class="card block">
    <div class="chart-head"><h2>VO2 máx</h2></div>
    <p class="display chart-num">${fmt(last.v, 1)}</p>
    ${vo2.length > 2 && html`<${Spark} values=${vo2.map((x) => x.v)} />`}
    <p class="muted">Medido el ${dayMonth(last.f)}. Míralo por mes, no por día.</p>
    <h3 class="how-title">Cómo subirlo</h3>
    <ul class="how">
      <li><b>No te saltes la calidad del miércoles.</b> Es lo que más lo mueve.</li>
      <li><b>Suaves de verdad.</b> Si no puedes hablar, baja el ritmo.</li>
      <li><b>Constancia y sueño.</b> Tus 4 carreras y la noche completa.</li>
    </ul></section>`;
}

/** Only when the summary is from today or yesterday: older advice is no advice. */
export function Health({ salud, vo2, today }) {
  const [open, setOpen] = useState(false);
  if (!salud || between(salud.f, today) > 1) return null;
  const [cls, label] = LIGHT[salud.color] ?? LIGHT.verde;
  const n = salud.noche, hours = pending(salud.recupera);
  // Today's steps are still counting, so they are left out of the history
  const walked = salud.dias.filter((d) => d.f !== salud.f);
  return html`
    <button class=${`card health ${cls}`} aria-haspopup="dialog" onClick=${() => setOpen(true)}>
      <span class="health-head"><i class="health-dot"></i>${label}<${Icon} n="next" size=${16} cls="muted" /></span>
      <span class="health-figs">
        <span><b class="display">${n ? html`${fmt(n.sueno, 1)}<small>h</small>` : '–'}</b><small>${salud.f === today ? 'dormiste' : 'antenoche'}</small></span>
        ${salud.meta && html`<span><b class="display">${fmt(salud.meta, 1)}<small>h</small></b><small>duerme hoy</small></span>`}
        ${salud.recupera && html`<span><b class="display">${hours ? html`${hours}<small>h</small>` : 'Listo'}</b><small>recuperación</small></span>`}
      </span></button>
    ${open && html`<${Sheet} title="Tu salud" sub=${label} cls="health-sheet" onClose=${() => setOpen(false)}>
      ${salud.motivos.length > 0 && html`<p class="muted why">${salud.motivos.join(' · ')}</p>`}
      <${Night} salud=${salud} />
      <${Recovery} recupera=${salud.recupera} />
      <${Vo2} vo2=${vo2} />
      <${Days} title="Sueño, 14 días" dias=${salud.dias} k="sueno" goal=${salud.meta || 8} unit="h" digits=${1} />
      <${Days} title="Pasos" dias=${walked} k="pasos" goal=${7500} />
      <${Days} title="Pulso en reposo" dias=${salud.dias} k="fc" unit="ppm" />
    <//>`}`;
}
