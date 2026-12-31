import { localDate, model } from './data.js';

const KEY = 'fondo';
const DRAFT = '2600-borrador';
const OWNER = 'duvan';
const demoUrl = document.querySelector('meta[name="fondo-demo"]')?.content;
const listeners = new Set();
const EMPTY = { user: null, plan: null, garmin: null, perfil: null, salud: null, archivo: null, pedidos: {}, checks: {}, queue: {} };

let state = { ...EMPTY, status: 'loading', today: localDate(), demo: !!demoUrl, offline: false };
let view = null;

/** Someone without a plan still gets their own runs analysed. */
function blankPlan(today) {
  const d = new Date(`${today}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return { inicio: localDate(d), dias: [], fases: [], meta: null };
}

function emit(patch) {
  state = { ...state, ...patch };
  view = state.user || state.plan ? model(state.plan ? state : { ...state, plan: blankPlan(state.today) }) : null;
  listeners.forEach((fn) => fn());
}

export const getState = () => state;
export const getModel = () => view;
export const subscribe = (fn) => (listeners.add(fn), () => listeners.delete(fn));

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
    // Before accounts existed, everything on the phone was the owner's.
    if (saved.plan && !saved.user) saved.user = { id: OWNER, name: 'Duvan', owner: true };
    return saved;
  } catch {
    return {};
  }
}

function save() {
  if (state.demo) return;
  const { user, plan, garmin, perfil, salud, archivo, pedidos, checks, queue } = state;
  try {
    localStorage.setItem(KEY, JSON.stringify({ user, plan, garmin, perfil, salud, archivo, pedidos, checks, queue }));
  } catch {
    // Private mode or full storage: the server still has everything.
  }
}

function wipe(patch) {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(DRAFT);
  } catch {
    // Nothing was stored.
  }
  emit({ ...EMPTY, offline: false, ...patch });
}

export function readDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT));
    return draft?.user === state.user?.id ? draft.perfil : null;
  } catch {
    return null;
  }
}

export function saveDraft(perfil) {
  try {
    if (perfil) localStorage.setItem(DRAFT, JSON.stringify({ user: state.user?.id, perfil }));
    else localStorage.removeItem(DRAFT);
  } catch {
    // The answers stay on screen.
  }
}

/** Newest timestamp wins, here and on the server. */
function merge(server, queue) {
  const out = { ...server };
  for (const [id, c] of Object.entries(queue)) if (!out[id] || c.ts >= out[id].ts) out[id] = c;
  return out;
}

export function setChecks(entries) {
  const ts = Date.now();
  const fresh = Object.fromEntries(entries.map(([id, v]) => [id, { v, ts }]));
  emit({ checks: { ...state.checks, ...fresh }, queue: { ...state.queue, ...fresh } });
  save();
  if (!state.demo) flushSoon();
}

export const setCheck = (id, v) => setChecks([[id, v]]);

let timer;
let flushing = false;

function flushSoon() {
  clearTimeout(timer);
  timer = setTimeout(flush, 600);
}

async function api(path, options) {
  const res = await fetch(`/api/${path}`, {
    ...options,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: options?.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  if (res.status === 401 && path !== 'login') {
    emit({ status: 'login' });
    throw new Error('login');
  }
  return res;
}

const send = (path, method, body) => api(path, { method, body: JSON.stringify(body) });

export async function flush() {
  const user = state.user?.id;
  const sent = Object.entries(state.queue).slice(0, 200);
  if (flushing || state.demo || state.status === 'login' || !sent.length) return;
  flushing = true;
  try {
    const res = await send('checks', 'PUT', { changes: sent.map(([id, c]) => ({ id, value: c.v, ts: c.ts })) });
    if (!res.ok) throw new Error('checks');
    if (state.user?.id !== user) return;
    // Keep whatever changed while the request was in flight.
    const queue = { ...state.queue };
    for (const [id, c] of sent) if (queue[id]?.ts === c.ts) delete queue[id];
    emit({ queue, offline: false });
    save();
    if (Object.keys(queue).length) flushSoon();
  } catch {
    emit({ offline: true });
  } finally {
    flushing = false;
  }
}

const settled = () => (state.plan ? 'ready' : state.user ? 'empty' : 'error');

export async function refresh() {
  if (state.demo) return;
  if (state.today !== localDate()) emit({ today: localDate() });
  try {
    const res = await api('state');
    if (!res.ok) throw new Error('state');
    const data = await res.json();
    // Pending checks belong to whoever made them: never send them as someone else.
    const queue = !state.user || state.user.id === data.user.id ? state.queue : {};
    emit({
      user: data.user,
      plan: data.plan,
      garmin: data.garmin,
      perfil: data.perfil,
      salud: data.salud,
      archivo: data.archivo,
      pedidos: data.pedidos ?? {},
      queue,
      checks: merge(data.checks, queue),
      offline: false,
      status: data.plan ? 'ready' : 'empty',
    });
    save();
    await flush();
  } catch {
    if (state.status !== 'login') emit({ offline: true, status: settled() });
  }
}

const NO_NET = 'No hay conexión. Intenta cuando tengas internet.';
const BUSY = 'Demasiados intentos. Prueba de nuevo más tarde.';
const DOWN = 'El servidor no respondió bien. Intenta en un minuto.';

async function enter(user) {
  if (state.user && state.user.id !== user) wipe({ status: 'loading' });
  else emit({ status: 'loading' });
  await refresh();
  return '';
}

/** The code alone says who it is. */
export async function login(code) {
  let user;
  try {
    const res = await send('login', 'POST', { code });
    if (res.status === 429) return BUSY;
    if (res.status === 401 || res.status === 400) return 'Ese código no es. Revísalo e intenta otra vez.';
    if (!res.ok) return DOWN;
    ({ user } = await res.json());
  } catch {
    return NO_NET;
  }
  return enter(user);
}

export async function logout() {
  await flush();
  try {
    const res = await api('login', { method: 'DELETE' });
    if (!res.ok) return DOWN;
  } catch {
    return NO_NET;
  }
  wipe({ status: 'login' });
  return '';
}

/** The people the owner has added, or a new code for one of them. */
async function account(options) {
  try {
    const res = await api('account', options);
    if (res.status === 400) return { error: 'Escribe su nombre, solo letras.' };
    return res.ok ? await res.json() : { error: DOWN };
  } catch {
    return { error: NO_NET };
  }
}
export const people = () => account();
/** `{ name }` for someone new, `{ user }` for a new code. Answers `{ user, code }`. */
export const giveCode = (data) => account({ method: 'PUT', body: JSON.stringify(data) });

export async function changeCode(code) {
  if (state.demo) return 'Esto es una muestra: aquí no se guarda nada.';
  try {
    const res = await send('account', 'POST', { code });
    if (res.status === 400) return 'Ese no sirve. Pon otro.';
    if (res.status === 429) return BUSY;
    if (!res.ok) return DOWN;
  } catch (error) {
    return error.message === 'login' ? 'Tu sesión venció. Entra otra vez.' : NO_NET;
  }
  emit({ user: { ...state.user, temp: false } });
  return '';
}

/** Profile, activity file, sync request or plan change. '' means it arrived. */
export async function sendMe(body) {
  if (state.demo) return 'Esto es una muestra: aquí no se envía nada.';
  try {
    const res = await send('me', 'POST', body);
    if (res.status === 400) {
      const { error } = await res.json().catch(() => ({}));
      return error === 'archivo' ? 'No pude leer las carreras de ese archivo.' : 'Falta algún dato. Revisa tus respuestas.';
    }
    if (!res.ok) return DOWN;
  } catch (error) {
    return error.message === 'login' ? 'Tu sesión venció. Entra otra vez.' : NO_NET;
  }
  await refresh();
  return '';
}

export const open = (ask) => !!ask && !ask.done;

export async function start() {
  if (demoUrl) {
    const demo = await (await fetch(demoUrl)).json();
    emit({ ...demo, status: 'ready' });
    return;
  }
  const saved = load();
  if (saved.user) emit({ ...saved, status: saved.plan ? 'ready' : 'empty' });
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'visible' ? refresh() : flush()));
  addEventListener('online', refresh);
  // Another tab signed in as someone else, or signed out.
  addEventListener('storage', (e) => {
    if (e.key === KEY && load().user?.id !== state.user?.id) location.reload();
  });
  setInterval(() => {
    if (document.visibilityState === 'visible' && state.status !== 'login' && open(state.pedidos.sync)) refresh();
  }, 30_000);
  await refresh();
}
