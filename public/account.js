// Your own corner: sync, ask for a change, your answers, your runs, your code, the people you added and signing out.
import { html, useEffect, useState } from './preact.js';
import { giveCode, logout, open, people, sendMe } from './store.js';
import { NewCode } from './pin.js';
import { dayMonth } from './data.js';
import { Activities, Dictate, Setup } from './setup.js';
import { Sheet } from './sheet.js';
import { Icon } from './icons.js';

/** The computer does the reading, so this leaves a request it picks up when it is on. */
export function SyncButton({ state }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  if (state.demo) return null;
  const waiting = open(state.pedidos?.sync), read = state.garmin?.leido;
  const ask = async () => {
    setBusy(true);
    setError(await sendMe({ sync: true }));
    setBusy(false);
  };
  return html`<div class="sync">
    <button type="button" class="pill" disabled=${waiting || busy} onClick=${ask}><${Icon} n="sync" size=${18} />${waiting ? 'Pedida' : 'Sincronizar'}</button>
    <p class="muted" role="status">${error || (waiting ? (state.user?.owner ? 'Llega cuando el computador esté encendido.' : 'Llega cuando abras tu coach en el computador.') : read ? `Al día con Garmin: ${dayMonth(read)}` : 'Todavía no se ha leído tu Garmin.')}</p>
  </div>`;
}

function Changes({ state }) {
  const [text, setText] = useState(''), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  const asked = (state.pedidos?.cambios ?? []).slice(-3).reverse();
  const send = async () => {
    setBusy(true);
    const error = await sendMe({ cambio: text.trim() });
    setBusy(false);
    setMessage(error || 'Anotado. Se aplica en la próxima revisión del plan.');
    if (!error) setText('');
  };
  return html`<section class="block">
    <${Dictate} id="change" label="Pedir un cambio al plan" max=${1500} rows=${3} value=${text} onInput=${(v) => { setText(v); setMessage(''); }} placeholder="El jueves no puedo, muéveme la tirada al viernes" />
    ${text.trim() && html`<button type="button" class="cta run" aria-busy=${busy} disabled=${busy} onClick=${send}>Enviar el cambio</button>`}
    <p class="muted" role="status">${message}</p>
    ${asked.length > 0 && html`<ul class="asks">${asked.map((a) => html`<li key=${a.ts}><span>${a.text}</span><small class="muted">${a.done ? 'Hecho' : 'Pendiente'}</small></li>`)}</ul>`}
  </section>`;
}

/** The owner adds people and hands each one a code; they change it on their first visit. */
function People() {
  const [list, setList] = useState([]), [name, setName] = useState(''), [busy, setBusy] = useState(false);
  const [given, setGiven] = useState(null), [copied, setCopied] = useState(false), [error, setError] = useState('');
  const load = async () => setList((await people()).people ?? []);
  useEffect(() => { load(); }, []);
  const give = async (data) => {
    if (busy) return;
    setBusy(true);
    setCopied(false);
    const result = await giveCode(data);
    setError(result.error ?? '');
    setGiven(result.code ? result : null);
    if (result.code && data.name) setName('');
    await load();
    setBusy(false);
  };
  const renew = (p) => confirm(`¿Darle un código nuevo a ${p.name}? El que tiene deja de servir.`) && give({ user: p.user });
  const add = (e) => {
    e.preventDefault();
    if (name.trim()) give({ name: name.trim() });
  };
  const copy = () => navigator.clipboard?.writeText(`Entra a ${location.origin}\nCódigo: ${given.code}`).then(() => setCopied(true), () => {});
  return html`<section class="block note people">
    <span>Personas</span>
    ${list.length > 0 && html`<ul class="asks">${list.map((p) => html`<li key=${p.user}><span>${p.name} <small class="muted">${p.user}</small></span><button type="button" class="pill" disabled=${busy} onClick=${() => renew(p)}>Nuevo código</button></li>`)}</ul>`}
    <form onSubmit=${add}>
      <label for="person">Nombre</label>
      <input id="person" autocomplete="off" maxlength="40" value=${name} onInput=${(e) => { setName(e.target.value); setError(''); }} />
      <button type="submit" class="pill wide" disabled=${busy || !name.trim()}><${Icon} n="invite" size=${18} />Agregar</button>
    </form>
    ${given && html`<p class="muted">Este código solo se ve ahora.</p>
      <p class="display invite-code">${given.code}</p>
      <button type="button" class="pill" onClick=${copy}>${copied ? 'Copiado' : 'Copiar mensaje'}</button>`}
    <p class="error" role="alert">${error}</p>
  </section>`;
}

/** Changing one's own four digits. */
function MyCode() {
  const [open, setOpen] = useState(false), [saved, setSaved] = useState(false);
  return html`<section class="block note">
    ${open
      ? html`<${NewCode} onSaved=${() => { setOpen(false); setSaved(true); }} />`
      : html`<button type="button" class="pill wide" onClick=${() => { setSaved(false); setOpen(true); }}>Cambiar mi código</button>`}
    <p class="muted" role="status">${saved ? 'Código cambiado.' : ''}</p>
  </section>`;
}

// The header button is put away for now: true brings the account sheet back.
export const ACCOUNT_BUTTON = false;

export function SignOut() {
  const [error, setError] = useState('');
  return html`<div class="note signout">
    <button type="button" class="pill reset" onClick=${async () => setError(await logout())}><${Icon} n="out" size=${18} />Cerrar sesión</button>
    <p class="error" role="alert">${error}</p>
  </div>`;
}

export function Account({ state, onClose }) {
  const [editing, setEditing] = useState(false);
  return html`<${Sheet} title=${editing ? 'Tus respuestas' : 'Tu cuenta'} sub=${state.user?.name} onClose=${onClose}>
    ${(close) => editing
      ? html`<${Setup} state=${state} onDone=${close} />`
      : html`<${SyncButton} state=${state} />
          <${Changes} state=${state} />
          <section class="block"><button type="button" class="pill wide" onClick=${() => setEditing(true)}><${Icon} n="edit" size=${18} />Mis respuestas</button></section>
          <section class="block"><${Activities} state=${state} /></section>
          ${state.user?.owner && html`<${People} />`}
          ${state.user && !state.user.owner && html`<section class="block note">
            <span>Tu coach</span>
            <p class="muted">Cambia tu plan y pásalo a tu reloj.</p>
            <a class="pill wide" href="coach/index.html" target="_blank">Ver la guía</a>
          </section>`}
          <${MyCode} />
          <${SignOut} />`}
  <//>`;
}
