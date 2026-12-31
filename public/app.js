import { html, render, useEffect, useLayoutEffect, useRef, useState } from './preact.js';
import { getState, getModel, login, open, refresh, start, subscribe } from './store.js';
import { Today } from './today.js';
import { Food } from './food.js';
import { Months, Pace, Progress, Runs, Totals, Volume } from './progress.js';
import { Logo } from './logo.js';
import { Account, ACCOUNT_BUTTON, SignOut, SyncButton } from './account.js';
import { Setup } from './setup.js';
import { NewCode, Pad } from './pin.js';
import { Icon } from './icons.js';

const TABS = [
  ['hoy', 'Hoy', 'shoe'],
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

function TabBar({ tabs, tab, onTab }) {
  const i = tabs.findIndex(([id]) => id === tab), nav = useRef(null), last = useRef(i);
  // The highlight slides in CSS; here it stretches on the way and the icon pops when it arrives.
  useLayoutEffect(() => {
    if (last.current === i) return;
    const far = Math.abs(last.current - i);
    last.current = i;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    nav.current.querySelector('.thumb').animate({ scale: ['1 1', `${1 + 0.1 * far} .9`, '1 1'], offset: [0, 0.35, 1], easing: 'ease-out' }, 420);
    nav.current.querySelector('.on svg').animate({ scale: [0.82, 1.1, 1], offset: [0, 0.5, 1], easing: 'ease-out' }, 380);
  }, [i]);
  return html`<nav ref=${nav} class="tabs ${tabs.length < 3 ? 'two' : ''}" aria-label="Secciones">
    <i class="thumb" style=${{ translate: `${i * 100}%` }}></i>
    ${tabs.map(([id, name, icon]) => html`<button key=${id} class=${id === tab ? 'on' : ''} aria-current=${id === tab ? 'page' : undefined} onClick=${() => onTab(id)}>
      <${Icon} n=${icon} size=${25} /><span>${name}</span>
    </button>`)}
  </nav>`;
}

// The loading screen is in index.html. Each time it shows, it stays for one whole lap, so it never just flashes.
const LAP = 950;
let lift;
function splash(loading) {
  const el = document.getElementById('splash');
  if (!el) return;
  const laps = el.getAnimations?.({ subtree: true }) ?? [];
  clearTimeout(lift);
  if (loading) {
    if (el.classList.contains('gone')) laps.forEach((a) => { a.currentTime = 0; });
    el.classList.remove('gone');
  } else {
    // With reduced motion there is no lap to wait for.
    lift = setTimeout(() => el.classList.add('gone'), laps.length ? Math.max(0, LAP - laps[0].currentTime) : 0);
  }
}

/** Like unlocking a phone: only the code, which says who it is. */
function Login() {
  const [long, setLong] = useState(false), [password, setPassword] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!password) return setError('Escribe la clave.');
    setBusy(true);
    setError(await login(password));
    setBusy(false);
  };
  return html`<main class="gate">
    <h1><${Logo} /></h1>
    ${long
      ? html`<form onSubmit=${submit}>
          <label for="password">Clave larga</label>
          <input id="password" type="password" autocomplete="current-password" value=${password} onInput=${(e) => { setPassword(e.target.value); setError(''); }} aria-describedby="gate-error" />
          <p id="gate-error" class="error" role="alert">${error}</p>
          <button class="cta run" type="submit" aria-busy=${busy}>${busy ? 'Entrando…' : 'Entrar'}</button>
        </form>`
      : html`<p>Tu código.</p>
          <${Pad} onDone=${login} />`}
    <div class="others">
      <button type="button" class="pill reset" onClick=${() => { setLong(!long); setError(''); }}>${long ? 'Usar mi código' : 'Usar la clave larga'}</button>
    </div>
  </main>`;
}

function FirstCode({ state, onLater }) {
  return html`<main class="gate">
    <h1><${Logo} /></h1>
    <p>Pon tu propio código, ${state.user.name}.</p>    <${NewCode} />
    <button type="button" class="pill reset" onClick=${onLater}>Después</button>
  </main>`;
}

/** Someone without a plan yet: answer the questions, then watch their own runs while it is made. */
function Start({ state, m }) {
  const [creating, setCreating] = useState(false), [account, setAccount] = useState(false);
  const asked = open(state.pedidos?.plan);
  useLayoutEffect(() => scrollTo(0, 0), [creating]);

  if (creating) return html`<main class="view">
    <header class="top"><h1>Tu plan</h1><button class="pill" onClick=${() => setCreating(false)}>Salir</button></header>
    <${Setup} state=${state} onDone=${() => setCreating(false)} />
  </main>`;

  return html`<main class="view">
    <header class="top"><h1>Hola, ${state.user.name.split(' ')[0]}</h1>
      ${ACCOUNT_BUTTON && asked && html`<button class="pill icon" aria-label="Tu cuenta" aria-haspopup="dialog" onClick=${() => setAccount(true)}><${Icon} n="user" size=${22} /></button>`}</header>
    ${asked
      ? html`<section class="card"><h2>Tu plan se está preparando</h2><p class="muted">Cuando esté listo aparece aquí.</p></section>
          <${SyncButton} state=${state} />
          ${!ACCOUNT_BUTTON && html`<${SignOut} />`}
          <${Volume} m=${m} /><${Months} m=${m} /><${Totals} m=${m} /><${Pace} m=${m} /><${Runs} m=${m} />`
      : html`<section class="card start"><h2>Un plan a tu medida</h2><p class="muted">Cuenta tu meta y cómo entrenas. Son cinco pasos.</p>
            <button class="cta run" onClick=${() => setCreating(true)}>Crear mi plan</button></section>
          <${SignOut} />`}
    ${account && html`<${Account} state=${state} onClose=${() => setAccount(false)} />`}
  </main>`;
}

const Message = ({ title, text, action }) => html`<main class="gate"><h1>${title}</h1><p class="muted">${text}</p>
  ${action && html`<button class="cta run" onClick=${action}>Intentar de nuevo</button>`}</main>`;

function App() {
  const [state, m] = useStore();
  const [tab, setTab] = useState(readTab);
  const [day, setDay] = useState(null);
  const scroll = useRef({});
  const [later, setLater] = useState('');

  useEffect(() => {
    const onHash = () => setTab(readTab());
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  // Another person on this phone starts from the top.
  useLayoutEffect(() => { setDay(null); scroll.current = {}; }, [state.user?.id]);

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

  const loading = !m && !['login', 'empty', 'error'].includes(state.status);
  useLayoutEffect(() => splash(loading), [loading]);

  if (state.status === 'login') return html`<${Login} />`;
  if (state.user?.temp && later !== state.user.id) return html`<${FirstCode} state=${state} onLater=${() => setLater(state.user.id)} />`;
  if (state.status === 'empty' && !state.user?.owner && m) return html`<${Start} state=${state} m=${m} />`;
  if (state.status === 'empty') return html`<${Message} title="Falta el plan" text="El computador todavía no ha enviado el plan. Corre la sincronización y vuelve a abrir la app." action=${refresh} />`;
  if (state.status === 'error') return html`<${Message} title="Sin conexión" text="La primera vez hace falta internet para bajar el plan. Después funciona sin señal." action=${refresh} />`;
  if (!m) return html`<main class="gate" aria-busy="true"></main>`;

  const tabs = m.plan.comida ? TABS : TABS.filter(([id]) => id !== 'comida');
  const shown = tabs.some(([id]) => id === tab) ? tab : 'hoy';
  const View = { hoy: Today, comida: Food, progreso: Progress }[shown];
  return html`
    ${state.demo && html`<p class="demo">Datos de ejemplo: así se vería el 17 de febrero de 2027</p>`}
    <main key=${shown} class="view"><${View} m=${m} state=${state} day=${day ?? m.today} setDay=${setDay} go=${go} /></main>
    ${state.offline && html`<p class="toast" role="status">Sin conexión. Lo que marques se guarda aquí y se envía después.</p>`}
    <${TabBar} tabs=${tabs} tab=${shown} onTab=${go} />`;
}

render(html`<${App} />`, document.getElementById('app'));
start().catch(() => { document.getElementById('splash')?.remove(); document.getElementById('app').innerHTML = '<main class="gate"><h1>No cargó</h1><p class="muted">Cierra la app y vuelve a abrirla.</p></main>'; });

if ('serviceWorker' in navigator && !getState().demo && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
