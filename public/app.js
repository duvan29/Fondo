import { html, render, useEffect, useLayoutEffect, useRef, useState } from './preact.js';
import { getState, getModel, login, refresh, start, subscribe } from './store.js';
import { Today } from './today.js';
import { Food } from './food.js';
import { Progress } from './progress.js';
import { Icon } from './icons.js';

const TABS = [
  ['hoy', 'Hoy', 'run'],
  ['comida', 'Comida', 'food'],
  ['progreso', 'Progreso', 'chart'],
];

const readTab = () => (TABS.some(([id]) => '#' + id === location.hash) ? location.hash.slice(1) : 'hoy');

function useStore() {
  const [, tick] = useState(0);
  // Layout effect: it must be listening before start() emits, and plain effects wait for a paint.
  useLayoutEffect(() => subscribe(() => tick((n) => n + 1)), []);
  return [getState(), getModel()];
}

function TabBar({ tab, onTab }) {
  const i = TABS.findIndex(([id]) => id === tab), nav = useRef(null), last = useRef(i);
  // The highlight slides in CSS; here it stretches on the way and the icon pops when it arrives.
  useLayoutEffect(() => {
    if (last.current === i) return;
    const far = Math.abs(last.current - i);
    last.current = i;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    nav.current.querySelector('.thumb').animate({ scale: ['1 1', `${1 + 0.1 * far} .9`, '1 1'], offset: [0, 0.35, 1], easing: 'ease-out' }, 420);
    nav.current.querySelector('.on svg').animate({ scale: [0.82, 1.1, 1], offset: [0, 0.5, 1], easing: 'ease-out' }, 380);
  }, [i]);
  return html`<nav ref=${nav} class="tabs" aria-label="Secciones">
    <i class="thumb" style=${{ translate: `${i * 100}%` }}></i>
    ${TABS.map(([id, name, icon]) => html`<button key=${id} class=${id === tab ? 'on' : ''} aria-current=${id === tab ? 'page' : undefined} onClick=${() => onTab(id)}>
      <${Icon} n=${icon} size=${25} /><span>${name}</span>
    </button>`)}
  </nav>`;
}

// Same drawing as icons/logo.svg, without the black square: the two zeros are running tracks.
const Lane = ({ x }) => html`<g transform=${`translate(${x} 0)`}>
  <rect class="lane" x="24" y="24" width="80" height="202" rx="40" stroke-width="48" />
  <rect class="lane-line" x="24" y="24" width="80" height="202" rx="40" stroke-width="10" />
</g>`;
const Logo = () => html`<svg class="logo" viewBox="-54 0 532 250" fill="none" role="img" aria-label="2600">
  <g transform="skewX(-12)">
    <path stroke="currentColor" stroke-width="36" d="M18 67.5V50Q18 18 50 18Q82 18 82 50V85Q82 107.5 72 125L18 200V232H100" />
    <path transform="translate(110 0)" stroke="currentColor" stroke-width="36" d="M82 67.5V50Q82 18 50 18Q18 18 18 50V200Q18 232 50 232Q82 232 82 200V144.5Q82 112.5 50 112.5H18" />
    <${Lane} x=${220} /><${Lane} x=${358} />
  </g>
</svg>`;

function Login() {
  const [code, setCode] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (busy || !code) return;
    setBusy(true);
    setError(await login(code));
    setBusy(false);
  };
  return html`<main class="gate">
    <h1><${Logo} /></h1>
    <p class="muted">Escribe tu código para ver el plan. Este iPhone lo recuerda.</p>
    <form onSubmit=${submit}>
      <label for="code">Código</label>
      <input id="code" type="password" autocomplete="current-password" value=${code} onInput=${(e) => { setCode(e.target.value); setError(''); }} aria-describedby="code-error" />
      <p id="code-error" class="error" role="alert">${error}</p>
      <button class="cta run" type="submit" aria-busy=${busy}>${busy ? 'Entrando…' : 'Entrar'}</button>
    </form>
  </main>`;
}

const Message = ({ title, text, action }) => html`<main class="gate"><h1>${title}</h1><p class="muted">${text}</p>
  ${action && html`<button class="cta run" onClick=${action}>Intentar de nuevo</button>`}</main>`;

function App() {
  const [state, m] = useStore();
  const [tab, setTab] = useState(readTab);
  const [day, setDay] = useState(null);
  const scroll = useRef({});

  useEffect(() => {
    const onHash = () => setTab(readTab());
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  const go = (id) => {
    if (id === tab) {
      if (id === 'hoy') setDay(null);
      scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    scroll.current[tab] = scrollY;
    setTab(id);
    try { history.replaceState(null, '', '#' + id); } catch { /* sandboxed page */ }
  };
  // Each tab keeps its own scroll position, as native tabs do.
  useLayoutEffect(() => { scrollTo(0, scroll.current[tab] ?? 0); }, [tab]);

  if (state.status === 'login') return html`<${Login} />`;
  if (state.status === 'empty') return html`<${Message} title="Falta el plan" text="El computador todavía no ha enviado el plan. Corre la sincronización y vuelve a abrir la app." action=${refresh} />`;
  if (state.status === 'error') return html`<${Message} title="Sin conexión" text="La primera vez hace falta internet para bajar el plan. Después funciona sin señal." action=${refresh} />`;
  if (!m) return html`<main class="gate" aria-busy="true"></main>`;

  const View = { hoy: Today, comida: Food, progreso: Progress }[tab];
  return html`
    ${state.demo && html`<p class="demo">Datos de ejemplo: así se vería el 17 de febrero de 2027</p>`}
    <main key=${tab} class="view"><${View} m=${m} state=${state} day=${day ?? m.today} setDay=${setDay} go=${go} /></main>
    ${state.offline && html`<p class="toast" role="status">Sin conexión. Lo que marques se guarda aquí y se envía después.</p>`}
    <${TabBar} tab=${tab} onTab=${go} />`;
}

render(html`<${App} />`, document.getElementById('app'));
start().catch(() => { document.getElementById('app').innerHTML = '<main class="gate"><h1>No cargó</h1><p class="muted">Cierra la app y vuelve a abrirla.</p></main>'; });

if ('serviceWorker' in navigator && !getState().demo && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
