// State, offline queue and server sync.
import { localDate, model } from './data.js';

const KEY = 'fondo';
const demoUrl = document.querySelector('meta[name="fondo-demo"]')?.content;
const listeners = new Set();

let state = { status: 'loading', plan: null, garmin: null, checks: {}, queue: {}, today: localDate(), demo: !!demoUrl, offline: false };
let view = null;

function emit(patch) {
  state = { ...state, ...patch };
  view = state.plan ? model(state) : null;
  listeners.forEach((fn) => fn());
}

export const getState = () => state;
export const getModel = () => view;
export const subscribe = (fn) => (listeners.add(fn), () => listeners.delete(fn));

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; }
}
function save() {
  if (state.demo) return;
  const { plan, garmin, checks, queue } = state;
  try { localStorage.setItem(KEY, JSON.stringify({ plan, garmin, checks, queue })); } catch { /* private mode or full */ }
}

/** Newest timestamp wins, here and on the server. */
const merge = (server, queue) => {
  const out = { ...server };
  for (const [id, c] of Object.entries(queue)) if (!out[id] || c.ts >= out[id].ts) out[id] = c;
  return out;
};

export function setChecks(entries) {
  const ts = Date.now();
  const fresh = Object.fromEntries(entries.map(([id, v]) => [id, { v, ts }]));
  emit({ checks: { ...state.checks, ...fresh }, queue: { ...state.queue, ...fresh } });
  save();
  if (!state.demo) flushSoon();
}
export const setCheck = (id, v) => setChecks([[id, v]]);

let timer;
const flushSoon = () => { clearTimeout(timer); timer = setTimeout(flush, 600); };

async function api(path, options) {
  const res = await fetch('/api/' + path, {
    ...options, credentials: 'same-origin', cache: 'no-store',
    headers: options?.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  if (res.status === 401 && path !== 'login') { emit({ status: 'login' }); throw new Error('login'); }
  return res;
}

let flushing = false;
export async function flush() {
  const sent = Object.entries(state.queue).slice(0, 200);
  if (flushing || state.demo || !sent.length) return;
  flushing = true;
  try {
    const res = await api('checks', {
      method: 'PUT', body: JSON.stringify({ changes: sent.map(([id, c]) => ({ id, value: c.v, ts: c.ts })) }),
    });
    if (!res.ok) throw new Error(String(res.status));
    // Keep whatever changed while the request was in flight.
    const queue = { ...state.queue };
    for (const [id, c] of sent) if (queue[id]?.ts === c.ts) delete queue[id];
    emit({ queue, offline: false });
    save();
    if (Object.keys(queue).length) flushSoon();
  } catch { emit({ offline: true }); } finally { flushing = false; }
}

export async function refresh() {
  if (state.demo) return;
  if (state.today !== localDate()) emit({ today: localDate() });
  try {
    await flush();
    const res = await api('state');
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    emit({ plan: data.plan, garmin: data.garmin, checks: merge(data.checks, state.queue), offline: false, status: data.plan ? 'ready' : 'empty' });
    save();
  } catch {
    if (state.status !== 'login') emit({ offline: true, status: state.plan ? 'ready' : 'error' });
  }
}

/** Returns '' on success or a message to show. */
export async function login(code) {
  try {
    const res = await api('login', { method: 'POST', body: JSON.stringify({ code }) });
    if (res.status === 429) return 'Demasiados intentos. Espera 15 minutos.';
    if (res.status === 401) return 'Ese código no es. Revísalo e intenta otra vez.';
    if (!res.ok) return 'El servidor no respondió bien. Intenta en un minuto.';
    emit({ status: 'loading' });
    await refresh();
    return '';
  } catch { return 'No hay conexión. Intenta cuando tengas internet.'; }
}

export async function start() {
  if (demoUrl) {
    const demo = await (await fetch(demoUrl)).json();
    emit({ ...demo, status: 'ready' });
    return;
  }
  const saved = load();
  if (saved.plan) emit({ ...saved, status: 'ready' });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); else flush(); });
  addEventListener('online', refresh);
  await refresh();
}
