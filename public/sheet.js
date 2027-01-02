// Bottom sheet on a native <dialog>: focus trap and Escape come for free, the header drags it down.
import { html, useLayoutEffect, useRef } from './preact.js';
import { Icon } from './icons.js';

const EASE = 'cubic-bezier(.32,.72,0,1)';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Children can be a function: it receives `close`, to leave with the same animation. */
export function Sheet({ title, sub, cls = '', onClose, children }) {
  const dialog = useRef(), panel = useRef(), veil = useRef(), drag = useRef(null), closing = useRef(false);

  const enter = () => {
    const o = { duration: calm() ? 150 : 420, easing: EASE };
    veil.current.animate([{ opacity: 0 }, { opacity: 1 }], o);
    panel.current.animate(calm() ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'translateY(100%)' }, { transform: 'none' }], o);
  };

  const close = (from = 0) => {
    if (closing.current) return;
    closing.current = true;
    const o = { duration: calm() ? 120 : 280, easing: EASE, fill: 'forwards' };
    veil.current.animate([{ opacity: veil.current.style.opacity || 1 }, { opacity: 0 }], o);
    const a = panel.current.animate(calm() ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: `translateY(${from}px)` }, { transform: 'translateY(100%)' }], o);
    a.onfinish = () => { dialog.current?.close(); onClose(); };
  };

  useLayoutEffect(() => {
    const d = dialog.current;
    d.showModal();
    document.documentElement.classList.add('locked');
    enter();
    return () => {
      if (d.open) d.close();
      // A sheet can sit on top of another: the page stays locked until the last one leaves.
      if (!document.querySelector('dialog[open]')) document.documentElement.classList.remove('locked');
    };
  }, []);

  const move = (y) => {
    // Upwards it resists, downwards it follows the finger 1:1.
    const dy = y > 0 ? y : -Math.sqrt(-y) * 1.5;
    panel.current.style.transform = `translateY(${dy}px)`;
    veil.current.style.opacity = String(1 - Math.max(0, dy) / panel.current.offsetHeight);
  };
  const down = (e) => {
    if (e.target.closest('button') || closing.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { y: e.clientY, t: e.timeStamp, last: e.clientY, v: 0 };
  };
  const drg = (e) => {
    const s = drag.current;
    if (!s) return;
    const dt = e.timeStamp - s.t;
    if (dt > 0) s.v = 0.7 * ((e.clientY - s.last) / dt) + 0.3 * s.v;
    s.last = e.clientY; s.t = e.timeStamp;
    move(e.clientY - s.y);
  };
  const up = (e) => {
    const s = drag.current;
    if (!s) return;
    drag.current = null;
    const dy = s.last - s.y, v = e.timeStamp - s.t > 80 ? 0 : s.v;
    if (dy > 0 && (v > 0.5 || dy + v * 200 > panel.current.offsetHeight * 0.4)) return close(dy);
    const from = panel.current.style.transform;
    panel.current.style.transform = ''; veil.current.style.opacity = '';
    panel.current.animate([{ transform: from || 'none' }, { transform: 'none' }], { duration: 320, easing: EASE });
  };

  return html`<dialog ref=${dialog} class="sheet ${cls}" aria-label=${title} onCancel=${(e) => { e.preventDefault(); close(); }}>
    <div class="veil" ref=${veil} onClick=${() => close()}></div>
    <div class="panel" ref=${panel}>
      <header onPointerDown=${down} onPointerMove=${drg} onPointerUp=${up} onPointerCancel=${up}>
        <i class="grip"></i>
        <div class="sheet-title"><h2>${title}</h2>${sub && html`<p>${sub}</p>`}</div>
        <button class="close" aria-label="Cerrar" onClick=${() => close()}>
          <${Icon} n="close" size=${15} />
        </button>
      </header>
      <div class="sheet-body">${typeof children === 'function' ? children(close) : children}</div>
    </div>
  </dialog>`;
}
