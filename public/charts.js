// SVG charts. One axis each; the value being read is shown in the card header, not over the finger.
import { html, useEffect, useRef, useState } from './preact.js';
import { clock } from './data.js';
import { area, curveMonotoneX, line } from './shape.js';

const seen = new Set(); // entrance animations play once per session, not on every tab switch

/** 'pending' until the chart is on screen (above the tab bar), then 'drawn'. Empty when it already played. */
function useEntrance(id) {
  const ref = useRef(null);
  const [state, set] = useState(seen.has(id) ? '' : 'pending');
  useEffect(() => {
    if (state !== 'pending') return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); seen.add(id); set('drawn'); } }, { threshold: 0.4, rootMargin: '0px 0px -80px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return [ref, state];
}

function Arc({ r, w, value, cls, c, delay }) {
  const len = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value || 0));
  return html`
    <circle class="track ${cls}" cx=${c} cy=${c} r=${r} stroke-width=${w} />
    <circle class="arc ${cls} ${v ? '' : 'none'}" cx=${c} cy=${c} r=${r} stroke-width=${w}
      style=${delay ? { transitionDelay: `${delay}ms` } : null} stroke-dasharray=${len} stroke-dashoffset=${len * (1 - v)} transform="rotate(-90 ${c} ${c})" />`;
}

/** Three concentric rings: [value 0..1, colour class], outermost first. */
export function Rings({ values, label }) {
  const [ref, state] = useEntrance('rings');
  return html`<svg ref=${ref} class="rings" viewBox="0 0 132 132" role="img" aria-label=${label}>
    ${values.map(([v, cls], i) => html`<${Arc} r=${58 - i * 17} w=${14} c=${66} cls=${cls} value=${state === 'pending' ? 0 : v} delay=${i * 60} />`)}
  </svg>`;
}

// Medio anillo, del extremo de arriba al de abajo: side 1 es la mitad derecha, 0 la izquierda.
function Half({ side, r, w, c, value, cls }) {
  const len = Math.PI * r, v = Math.max(0, Math.min(1, value || 0));
  const d = `M ${c} ${side ? c - r : c + r} A ${r} ${r} 0 0 1 ${c} ${side ? c + r : c - r}`;
  return html`<path class="track ${cls}" d=${d} stroke-width=${w} />
    <path class="arc ${cls} ${v ? '' : 'none'}" d=${d} stroke-width=${w} stroke-dasharray=${len} stroke-dashoffset=${len * (1 - v)} />`;
}

/** Dos entrenos el mismo día: a la derecha la carrera (naranja), a la izquierda la fuerza (azul). */
export const SplitRing = ({ run, gym, size = 34, w = 4.5 }) => html`
  <svg class="ring split" width=${size} height=${size} viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <${Half} side=${1} r=${(size - w) / 2} w=${w} c=${size / 2} cls="run" value=${run} />
    <${Half} side=${0} r=${(size - w) / 2} w=${w} c=${size / 2} cls="gym" value=${gym} />
  </svg>`;

export const Ring = ({ value, cls, size = 34, w = 4.5 }) => html`
  <svg class="ring" width=${size} height=${size} viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <${Arc} r=${(size - w) / 2} w=${w} c=${size / 2} cls=${cls} value=${value} />
  </svg>`;

/** Shape of the session: width is time, height is effort. */
export function Profile({ blocks }) {
  const total = blocks.reduce((s, b) => s + b[0], 0);
  return html`<div class="profile" aria-hidden="true">
    ${blocks.map(([min, z], i) => html`<i style=${{ flexGrow: min / total, height: `${16 + z * 12}%`, animationDelay: `${Math.min(i * 22, 300)}ms` }}></i>`)}
  </div>`;
}

/** Tap or drag sideways to pick an index; vertical drags still scroll the page. */
function useScrub(n, sel, onSel, pad, W) {
  const at = (e) => {
    const b = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - b.left) / b.width) * W;
    return Math.max(0, Math.min(n - 1, Math.floor(((x - pad.l) / (W - pad.l - pad.r)) * n)));
  };
  return {
    onPointerDown: (e) => { const i = at(e); onSel(i === sel && e.pointerType !== 'mouse' ? null : i); },
    onPointerMove: (e) => { if (e.pointerType === 'mouse' || e.buttons) { const i = at(e); if (i !== sel) onSel(i); } },
    onPointerLeave: (e) => { if (e.pointerType === 'mouse') onSel(null); },
    onKeyDown: (e) => {
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (d) { e.preventDefault(); onSel(Math.max(0, Math.min(n - 1, (sel ?? n - 1) + d))); }
    },
    tabindex: 0,
  };
}

const niceTop = (v, steps) => steps.find((s) => s >= v) ?? Math.ceil(v / 10) * 10;

/** Bars of real km in front of the planned km. */
export function WeekBars({ id = 'weekbars', data, sel, onSel, label }) {
  const W = 326, H = 158, pad = { l: 0, r: 26, t: 8, b: 22 };
  const [ref, state] = useEntrance(id);
  const top = niceTop(Math.max(...data.map((d) => Math.max(d.real, d.plan))), [10, 20, 30, 40, 50, 60, 80, 100, 120, 160, 200, 300, 400]);
  const slot = (W - pad.l - pad.r) / data.length;
  const bw = Math.min(22, slot - Math.min(6, slot * 0.35)), r = Math.min(6, bw / 2);
  const y = (v) => pad.t + (1 - v / top) * (H - pad.t - pad.b);
  const bar = (v, cls, i) => v > 0 && html`<path class=${cls} style=${cls === 'fill-run' ? { transform: `scaleY(${state === 'pending' ? 0 : 1})`, transitionDelay: `${i * 30}ms` } : null}
    d=${`M${(pad.l + i * slot + (slot - bw) / 2).toFixed(1)} ${H - pad.b}v${(Math.min(-0.1, y(v) - H + pad.b + r)).toFixed(1)}q0 -${r} ${r} -${r}h${(bw - 2 * r).toFixed(1)}q${r} 0 ${r} ${r}v${Math.max(0.1, H - pad.b - y(v) - r).toFixed(1)}z`} />`;
  return html`<svg ref=${ref} class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label=${label} ...${useScrub(data.length, sel, onSel, pad, W)}>
    ${[top / 2, top].map((g) => html`<line class="grid" x1="0" x2=${W - pad.r} y1=${y(g)} y2=${y(g)} /><text class="tick" x=${W} y=${y(g) + 4} text-anchor="end">${g}</text>`)}
    <line class="base" x1="0" x2=${W - pad.r} y1=${H - pad.b} y2=${H - pad.b} />
    ${data.map((d, i) => html`<g class=${sel != null && sel !== i ? 'dim' : ''}>${bar(d.plan, 'fill-plan', i)}${bar(d.real, 'fill-run', i)}
      ${d.tick && html`<text class="tick" x=${pad.l + i * slot + slot / 2} y=${H - 5} text-anchor="middle">${d.tick}</text>`}</g>`)}
  </svg>`;
}

/** Fades from the series colour to nothing, so the area reads as the shadow of its line. */
const Fade = ({ id, cls }) => html`<linearGradient id=${id} x1="0" y1="0" x2="0" y2="1"><stop class="stop ${cls}" offset="0" stop-opacity=".38" /><stop class="stop ${cls}" offset="1" stop-opacity="0" /></linearGradient>`;

const Now = ({ x, y, cls }) => html`<circle class="halo ${cls}" cx=${x} cy=${y} r="12" /><circle class="dot ${cls}" cx=${x} cy=${y} r="6" />`;

const curve = (pts) => line().curve(curveMonotoneX)(pts);
const under = (pts, base) => area().y0(base).y1((p) => p[1]).curve(curveMonotoneX)(pts);

/** Smooth line over a soft area. `invert` puts small values (faster) on top. */
export function Line({ id, data, sel, onSel, label, invert, cls = 'run', format = clock, H = 150 }) {
  const W = 326, pad = { l: 6, r: 44, t: 16, b: 24 };
  const [ref, drawn] = useEntrance(id);
  const vals = data.map((d) => d.v);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const m = (hi - lo || hi * 0.05) * 0.14;
  lo -= m; hi += m;
  const slot = (W - pad.l - pad.r) / data.length, base = H - pad.b;
  const x = (i) => pad.l + (i + 0.5) * slot;
  const y = (v) => { const t = (v - lo) / (hi - lo); return pad.t + (invert ? t : 1 - t) * (base - pad.t); };
  const last = data.length - 1, cur = sel ?? last;
  const step = Math.max(1, Math.ceil(data.length / 5));
  const pts = data.map((d, i) => [x(i), y(d.v)]);
  return html`<svg ref=${ref} class="chart ${drawn}" viewBox="0 0 ${W} ${H}" role="img" aria-label=${label} ...${useScrub(data.length, sel, onSel, pad, W)}>
    <defs><${Fade} id=${`fade-${id}`} cls=${cls} /></defs>
    ${[lo + m, hi - m].map((v) => html`<line class="grid" x1="0" x2=${W - pad.r + 6} y1=${y(v)} y2=${y(v)} /><text class="tick" x=${W} y=${y(v) + 4} text-anchor="end">${format(v)}</text>`)}
    <path class="area" d=${under(pts, base)} fill=${`url(#fade-${id})`} />
    ${sel != null && html`<line class="cursor" x1=${x(cur)} x2=${x(cur)} y1=${pad.t - 8} y2=${base} />`}
    <path class="line ${cls}" d=${curve(pts)} pathLength="1" />
    ${data.length < 16 && pts.map((p, i) => i !== cur && html`<circle class="point ${cls}" cx=${p[0]} cy=${p[1]} r="2.75" />`)}
    <${Now} x=${pts[cur][0]} y=${pts[cur][1]} cls=${cls} />
    ${data.map((d, i) => (last - i) % step === 0 && html`<text class="tick" x=${x(i)} y=${H - 5} text-anchor="middle">${d.tick}</text>`)}
  </svg>`;
}

/** The 30 weeks to the half marathon, drawn like the elevation profile of a route. */
export function Road({ weeks, now, sel, onSel, goal, label }) {
  const W = 326, H = 146, pad = { l: 0, r: 0, t: 28, b: 24 }, base = H - pad.b;
  const [ref, drawn] = useEntrance('road');
  const top = Math.max(...weeks.map((w) => Math.max(w.plan, w.real)));
  const slot = W / weeks.length, cur = sel ?? now;
  const x = (i) => (i + 0.5) * slot, y = (v) => pad.t + (1 - v / top) * (base - pad.t);
  const plan = [[0, y(weeks[0].plan)], ...weeks.map((w, i) => [x(i), y(w.plan)]), [W, y(weeks.at(-1).plan)]];
  const past = weeks.slice(0, now); // only finished weeks: the current one is still being run
  const real = past.length ? [[0, y(past[0].real)], ...past.map((w, i) => [x(i), y(w.real)])] : [];
  const at = cur < now ? [weeks[cur].real, 'run'] : [weeks[cur].plan, 'white'];
  return html`<svg ref=${ref} class="chart ${drawn}" viewBox="0 0 ${W} ${H}" role="img" aria-label=${label} ...${useScrub(weeks.length, sel, onSel, pad, W)}>
    <defs><${Fade} id="fade-road" cls="run" /></defs>
    <path class="hill" d=${under(plan, base)} /><path class="ridge" d=${curve(plan)} />
    ${real.length > 0 && html`<path class="area" d=${under(real, base)} fill="url(#fade-road)" /><path class="line run" d=${curve(real)} pathLength="1" />`}
    <line class="base" x1="0" x2=${W} y1=${base} y2=${base} />
    ${sel != null && html`<line class="cursor" x1=${x(cur)} x2=${x(cur)} y1=${pad.t - 8} y2=${base} />`}
    <line class="finish" x1=${W - 1} x2=${W - 1} y1=${pad.t - 8} y2=${base} /><text class="tick strong" x=${W} y=${pad.t - 14} text-anchor="end">${goal}</text>
    <${Now} x=${x(cur)} y=${y(at[0])} cls=${at[1]} />
    ${weeks.map((w, i) => w.phase && html`<text class="tick" x=${i * slot} y=${H - 5}>${w.phase}</text>`)}
  </svg>`;
}

export function Spark({ values }) {
  const [ref, drawn] = useEntrance('spark');
  const lo = Math.min(...values), hi = Math.max(...values), W = 140, H = 40;
  const p = values.map((v, i) => [2 + (i / Math.max(1, values.length - 1)) * (W - 10), H - 8 - ((v - lo) / (hi - lo || 1)) * (H - 16)]);
  return html`<svg ref=${ref} class="spark ${drawn}" viewBox="0 0 ${W} ${H}" aria-hidden="true">
    <defs><${Fade} id="fade-spark" cls="run" /></defs>
    <path class="area" d=${under(p, H)} fill="url(#fade-spark)" /><path class="line run" d=${curve(p)} pathLength="1" />
    <circle class="dot run" cx=${p.at(-1)[0]} cy=${p.at(-1)[1]} r="4.5" /></svg>`;
}

/** Last six weeks at a glance; the current one is highlighted. */
export function MiniBars({ values }) {
  const [ref, state] = useEntrance('minibars');
  const top = Math.max(...values, 1);
  return html`<span ref=${ref} class="minibars ${state}" aria-hidden="true">
    ${values.map((v, i) => html`<i class=${i === values.length - 1 ? 'on' : ''} style=${{ height: `${Math.max(6, (v / top) * 100)}%`, transitionDelay: `${i * 45}ms` }}></i>`)}
  </span>`;
}
