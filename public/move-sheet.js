// One strength exercise: the figure doing it, which muscles work and how to do it well.
import { html, useEffect, useRef, useState } from './preact.js';
import { NAMES } from './anatomy.js';
import { moment, ready, shot } from './figure.js';
import { Icon } from './icons.js';
import { Sheet } from './sheet.js';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const num = (n) => n.toLocaleString('es-CO', { maximumFractionDigits: 1 });

/** Still figure for the list. `busy` is true while the big figure has the canvas: ask again after. */
export function Thumb({ move, busy }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    if (src || busy) return;
    let on = true;
    shot(move).then((s) => on && setSrc(s));
    return () => { on = false; };
  }, [move, busy, src]);
  return html`<span class="move-pic ${src ? 'on' : ''}">${src && html`<img src=${src} alt="" width="56" height="56" draggable=${false} />`}</span>`;
}

function Figure({ move }) {
  const box = useRef(), phase = useRef(), turn = useRef({ az: 0, from: null, moved: false }), clock = useRef(0);
  const [state, setState] = useState('wait'), [play, setPlay] = useState(() => !calm());
  const playing = useRef(play), draw = useRef(() => {});
  playing.current = play;

  useEffect(() => {
    let raf = 0, last = 0, stage = null, on = true, text = '';
    const size = () => Math.round(box.current.clientWidth * Math.min(2, devicePixelRatio || 1));
    draw.current = () => {
      if (!stage || !box.current) return;
      const now = moment(move, clock.current);
      // Paused before it ever moved (reduced motion): show the hard part, not the start.
      const pose = clock.current ? now : { ...now, k: move.thumb ?? 0.85, glow: 1 };
      stage.render(move, { ...pose, az: move.cam[0] + turn.current.az, size: size() });
      const say = `${now.label}${now.secs ? ` · ${num(now.secs)} s` : ''}`;
      if (say !== text) phase.current.textContent = text = say;
    };
    const tick = (t) => {
      if (playing.current && last) clock.current += Math.min(0.1, (t - last) / 1000);
      last = t;
      if (playing.current) draw.current();
      raf = requestAnimationFrame(tick);
    };
    ready().then((s) => {
      if (!on) return;
      if (!s) return setState('none');
      stage = s;
      box.current.append(s.canvas);
      draw.current();
      setState('on');
      raf = requestAnimationFrame(tick);
    });
    return () => { on = false; cancelAnimationFrame(raf); stage?.canvas.remove(); };
  }, [move]);

  const down = (e) => { e.currentTarget.setPointerCapture(e.pointerId); turn.current.from = { x: e.clientX, az: turn.current.az }; turn.current.moved = false; };
  const drag = (e) => {
    const s = turn.current;
    if (!s.from) return;
    const dx = e.clientX - s.from.x;
    if (Math.abs(dx) > 6) s.moved = true;
    if (s.moved) { s.az = s.from.az - dx * 0.6; if (!playing.current) draw.current(); }
  };
  const up = () => { turn.current.from = null; };
  const toggle = () => setPlay((p) => !p);

  if (state === 'none') return null;
  return html`<div class="figure ${state}">
    <div class="figure-stage" ref=${box} role="img" aria-label="Figura haciendo el ejercicio" onPointerDown=${down} onPointerMove=${drag}
      onPointerUp=${() => { up(); if (!turn.current.moved) toggle(); }} onPointerCancel=${up}></div>
    <span class="figure-phase" ref=${phase} aria-hidden="true"></span>
    <span class="figure-hint muted" aria-hidden="true">Arrastra para girar</span>
    <button class="pill icon figure-play" aria-label=${play ? 'Pausar' : 'Reproducir'} onClick=${toggle}><${Icon} n=${play ? 'pause' : 'play'} size=${18} /></button>
  </div>`;
}

export function MoveSheet({ e, move, on, onToggle, onClose }) {
  const muscles = Object.entries(move.hi).sort((a, b) => b[1] - a[1]);
  return html`<${Sheet} title=${e.n} cls="move-sheet" onClose=${onClose}>${(close) => html`
    <${Figure} move=${move} />
    <div class="move-how"><span class="sets display">${e.s ? html`${e.s}<small>x</small>` : ''}${e.r}</span><p class="muted">${e.c}</p></div>
    <h3 class="move-h">Trabaja</h3>
    <ul class="muscles">${muscles.map(([g, v]) => html`<li class=${v < 0.6 ? 'soft' : v < 1 ? 'mid' : ''}>${NAMES[g]}${v < 0.6 && html`<span class="sr"> (ayuda)</span>`}</li>`)}</ul>
    <p class="move-tip"><b>Ojo:</b> ${move.tip}</p>
    ${onToggle && html`<button class="cta ${on ? 'undo' : 'gym'}" onClick=${() => { onToggle(); close(); }}>${on ? 'Quitar la marca' : 'Marcar como hecho'}</button>`}`}
  </${Sheet}>`;
}
