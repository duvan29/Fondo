// For the days without a run: a guided stretch and a breathing timer.
import { html, useEffect, useState } from './preact.js';
import { Sheet } from './sheet.js';

const HOLD = 30, BREATHE = 300;
const STRETCHES = [
  ['Pantorrilla, rodilla recta', 'Manos en la pared, talón de atrás en el piso.', 2],
  ['Pantorrilla, rodilla doblada', 'Igual, doblando un poco la rodilla de atrás.', 2],
  ['Cuádriceps', 'De pie, talón al glúteo, rodillas juntas.', 2],
  ['Isquiotibiales', 'Talón en un escalón bajo, espalda recta.', 2],
  ['Flexor de cadera', 'Una rodilla en el piso, lleva la cadera al frente.', 2],
  ['Glúteo', 'Tobillo sobre la rodilla contraria, siéntate hacia atrás.', 2],
  ['Pecho', 'Antebrazo en el marco de la puerta, gira el cuerpo hacia afuera.', 2],
  ['Espalda', 'Manos juntas al frente, redondea la espalda y respira.', 1],
].flatMap(([name, how, sides]) => (sides === 2 ? ['Izquierdo', 'Derecho'] : ['']).map((side) => ({ name, how, side })));

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Time spent running, in ms. Counted from timestamps, so a locked phone does not lose seconds. */
function useElapsed(running) {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    if (!running) return;
    let last = Date.now();
    const timer = setInterval(() => { const now = Date.now(), passed = now - last; last = now; setMs((v) => v + passed); }, 200);
    return () => clearInterval(timer);
  }, [running]);
  return [ms, setMs];
}

function useAwake() {
  useEffect(() => {
    let lock, gone = false;
    navigator.wakeLock?.request('screen').then((l) => { if (gone) l.release(); else lock = l; }, () => {});
    return () => { gone = true; lock?.release(); };
  }, []);
}

function Stretch({ close }) {
  const [running, setRunning] = useState(true);
  const [ms, setMs] = useElapsed(running);
  useAwake();
  const i = Math.floor(ms / (HOLD * 1000)), step = STRETCHES[i];
  if (!step) return html`<div class="calm"><p class="display calm-num">Listo</p><p class="muted">Tirón suave, nunca dolor. Toma agua.</p>
    <button class="cta run" onClick=${() => close()}>Cerrar</button></div>`;
  return html`<div class="calm">
    <p class="muted">${i + 1} de ${STRETCHES.length}</p>
    <h3 class="display">${step.name}</h3>
    <p class="calm-side">${step.side || ' '}</p>
    <p class="display calm-num">${HOLD - Math.floor((ms / 1000) % HOLD)}</p>
    <p class="muted">${step.how}</p>
    <div class="calm-buttons">
      <button class="pill wide" onClick=${() => setRunning(!running)}>${running ? 'Pausa' : 'Seguir'}</button>
      <button class="pill wide" onClick=${() => setMs((i + 1) * HOLD * 1000)}>Siguiente</button>
    </div></div>`;
}

function Breathe({ close }) {
  const [running, setRunning] = useState(true);
  const [ms] = useElapsed(running);
  useAwake();
  const s = ms / 1000, inhale = s > 0 && s % 10 < 4;
  if (s >= BREATHE) return html`<div class="calm"><p class="display calm-num">Listo</p><p class="muted">Cinco minutos tranquilos.</p>
    <button class="cta run" onClick=${() => close()}>Cerrar</button></div>`;
  return html`<div class="calm">
    <p class="muted">Quedan ${clock(Math.ceil(BREATHE - s))}</p>
    <div class="breath-box"><i class=${inhale ? 'breath in' : 'breath'} /><b class="display">${inhale ? 'Inhala' : 'Exhala'}</b></div>
    <p class="muted">4 segundos por la nariz, 6 soltando.</p>
    <div class="calm-buttons"><button class="pill wide" onClick=${() => setRunning(!running)}>${running ? 'Pausa' : 'Seguir'}</button></div></div>`;
}

const KINDS = { estirar: ['Estirar', '8 min, todo el cuerpo', Stretch], respirar: ['Respirar', '5 min, para bajar revoluciones', Breathe] };

export function Calm() {
  const [open, setOpen] = useState(null);
  const [title, sub, Body] = KINDS[open] ?? [];
  return html`<section class="card calm-card">
    <h2>Sin carrera hoy</h2>
    <div class="calm-buttons">
      <button class="pill wide" onClick=${() => setOpen('estirar')}>Estirar 8 min</button>
      <button class="pill wide" onClick=${() => setOpen('respirar')}>Respirar 5 min</button>
    </div>
    ${open && html`<${Sheet} title=${title} sub=${sub} onClose=${() => setOpen(null)}>${(close) => html`<${Body} close=${close} />`}<//>`}
  </section>`;
}
