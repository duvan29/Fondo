// What a person tells the app so their plan can be made: five short steps, typed or spoken.
import { html, useEffect, useLayoutEffect, useRef, useState } from './preact.js';
import { readDraft, saveDraft, sendMe } from './store.js';
import { dayMonth } from './data.js';
import { readActivities } from './files.js';
import { Icon } from './icons.js';

const Speech = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
const NO_MIC = 'Aquí no pude usar el micrófono. Usa el del teclado.';

/** A text box that can also be spoken into. What was heard stays editable. */
export function Dictate({ id, label, value = '', onInput, max, rows = 4, placeholder }) {
  const [on, setOn] = useState(false), [note, setNote] = useState('');
  const mic = useRef(null), wanted = useRef(false), text = useRef(value);
  text.current = value;

  useEffect(() => () => { wanted.current = false; mic.current?.abort(); }, []);

  const stop = () => { wanted.current = false; mic.current?.stop(); setOn(false); };
  const listen = () => {
    const r = new Speech();
    Object.assign(r, { lang: 'es-CO', continuous: true, interimResults: false });
    r.onresult = (e) => {
      let heard = '';
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) heard += e.results[i][0].transcript;
      if (!heard.trim()) return;
      text.current = `${text.current.trimEnd()} ${heard.trim()}`.trimStart().slice(0, max);
      onInput(text.current);
    };
    r.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      wanted.current = false;
      setNote(NO_MIC);
    };
    // Phones cut the recognition after a pause: keep going until the person says stop.
    r.onend = () => {
      if (wanted.current) {
        try { r.start(); return; } catch { wanted.current = false; }
      }
      setOn(false);
    };
    try {
      r.start();
      mic.current = r;
      wanted.current = true;
      setOn(true);
      setNote('');
    } catch {
      setNote(NO_MIC);
    }
  };

  return html`<div class="note">
    <label for=${id}>${label}</label>
    <textarea id=${id} rows=${rows} maxlength=${max} placeholder=${placeholder} value=${value} onInput=${(e) => onInput(e.target.value)}></textarea>
    ${Speech && html`<button type="button" class="pill mic ${on ? 'on' : ''}" aria-pressed=${on} onClick=${on ? stop : listen}><${Icon} n="mic" size=${18} />${on ? 'Parar' : 'Dictar'}</button>`}
    <p class="muted" role="status">${note || (Speech ? 'Al dictar, el audio puede pasar por Apple o Google.' : 'Para dictar, usa el micrófono del teclado.')}</p>
  </div>`;
}

const day = (iso) => `${dayMonth(iso)} ${iso.slice(0, 4)}`;

/** Brings runs from the file Garmin or Strava let a person export. It is read on the phone. */
export function Activities({ state }) {
  const [message, setMessage] = useState('');
  // Saved as soon as it is picked, so asking for the plan never leaves the runs behind
  const pick = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setMessage('Leyendo…');
    try {
      const { source, runs } = await readActivities(file);
      setMessage('Guardando…');
      setMessage((await sendMe({ archivo: { source, runs } })) || '');
    } catch (error) {
      setMessage(error instanceof RangeError ? 'Ese archivo está dañado. Descárgalo otra vez.' : error.message);
    }
  };
  const saved = state.archivo;
  return html`<div class="note">
    <span>Tus carreras de Garmin o Strava</span>
    ${saved && html`<p class="muted">Guardadas: ${saved.count}, del ${day(saved.from)} al ${day(saved.to)}.</p>`}
    <label class="pill file"><${Icon} n="upload" size=${18} />Elegir archivo (CSV o ZIP)<input type="file" accept=".csv,.zip,text/csv,application/zip" onChange=${pick} /></label>
    <p class="muted">Del archivo solo suben fecha, hora, distancia, tiempo, subida y calorías: nada de pulso ni ubicación.</p>
    <p class="muted" role="status">${message}</p>
    <details class="how"><summary>Cómo sacar el archivo</summary>
      <p class="muted"><b>Garmin:</b> en connect.garmin.com abre Actividades, baja hasta que carguen todas y toca Exportar CSV.</p>
      <p class="muted"><b>Strava:</b> en strava.com entra a Configuración, Mi cuenta, Descargar tu cuenta y pide el archivo. Llega un ZIP al correo: súbelo tal cual.</p>
    </details>
  </div>`;
}

const Chips = ({ label, options, picked, onPick }) => html`<div class="note" role="group" aria-label=${label}>
  <span>${label}</span>
  <div class="chips">${options.map(([value, name, full]) => html`<button type="button" key=${value} class="pill ${picked(value) ? 'on' : ''}" aria-pressed=${picked(value)} aria-label=${full} onClick=${() => onPick(value)}>${name}</button>`)}</div>
</div>`;

const GOALS = [['5K', '5K'], ['10K', '10K'], ['21K', 'Media'], ['42K', 'Maratón']];
const LEVELS = [['empezando', 'Empezando'], ['retomando', 'Retomando'], ['constante', 'Constante'], ['avanzado', 'Avanzado']];
const DAYS = [[1, 'L', 'lunes'], [2, 'M', 'martes'], [3, 'X', 'miércoles'], [4, 'J', 'jueves'], [5, 'V', 'viernes'], [6, 'S', 'sábado'], [0, 'D', 'domingo']];
const TIMES = [['mañana', 'Mañana'], ['mediodía', 'Mediodía'], ['noche', 'Noche'], ['varía', 'Varía']];
const TITLES = ['Tu meta', 'Cómo estás hoy', 'Tu semana', 'Lo que quieras contar', 'Tu reloj y tus carreras'];

export function Setup({ state, onDone }) {
  const [p, setP] = useState(() => readDraft() ?? state.perfil ?? {});
  const [step, setStep] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const top = useRef(null);
  useLayoutEffect(() => {
    const sheet = top.current.closest('.sheet-body');
    if (sheet) sheet.scrollTop = 0;
    else scrollTo(0, 0);
  }, [step]);

  const set = (name) => (value) => {
    setError('');
    setP((old) => {
      const next = { ...old, [name]: value };
      saveDraft(next);
      return next;
    });
  };
  const input = (name, label, props) => html`<label class="note">${label}
    <input ...${props} value=${p[name] ?? ''} onInput=${(e) => set(name)(e.target.value)} /></label>`;
  const box = (name, label, max, placeholder, rows) => html`<${Dictate} key=${name} id=${`p-${name}`} label=${label} max=${max} rows=${rows} placeholder=${placeholder} value=${p[name] ?? ''} onInput=${set(name)} />`;
  const chips = (name, label, options) => html`<${Chips} label=${label} options=${options} picked=${(v) => p[name] === v} onPick=${set(name)} />`;
  const days = p.dias ?? [];

  const steps = [
    () => html`${chips('meta', '¿Para qué distancia te preparas?', GOALS)}
      ${input('carrera', 'Carrera (si ya la tienes)', { maxlength: 120, placeholder: 'Media Maratón de Bogotá' })}
      ${input('fecha', 'Fecha de la carrera', { type: 'date' })}
      ${input('objetivo', '¿Qué quieres lograr?', { maxlength: 200, placeholder: 'Terminarla, o bajar de 2 horas' })}`,
    () => html`${chips('nivel', 'Ahora mismo estás', LEVELS)}
      ${input('km', 'Kilómetros por semana hoy', { maxlength: 20, inputmode: 'decimal', placeholder: '15' })}
      ${box('historial', 'Tu historia corriendo', 2000, 'Carreras que has hecho, tus mejores tiempos, cuánto llevas parado…')}`,
    () => html`<${Chips} label="Días que puedes entrenar" options=${DAYS} picked=${(v) => days.includes(v)} onPick=${(v) => set('dias')(days.includes(v) ? days.filter((d) => d !== v) : [...days, v])} />
      ${chips('momento', '¿A qué hora sueles salir?', TIMES)}
      ${box('fuerza', 'Fuerza: qué haces y con qué equipo', 500, 'Gimnasio dos veces, o nada todavía', 2)}
      ${box('molestias', 'Molestias o lesiones', 1000, 'Ninguna, o qué te duele y cuándo', 2)}`,
    () => box('contexto', 'Todo lo demás que ayude a armar tu plan', 6000, 'Tu trabajo, tus horarios, viajes, lo que te cuesta, lo que te gusta…', 7),
    () => html`${input('reloj', 'Tu reloj', { maxlength: 80, placeholder: 'Garmin Forerunner 165' })}
      <${Activities} state=${state} />`,
  ];

  const send = async (plan) => {
    if (busy) return;
    if (!p.meta) { setStep(0); setError('Elige la distancia.'); return; }
    setBusy(true);
    const problem = await sendMe(plan ? { perfil: p, plan: true } : { perfil: p });
    setBusy(false);
    if (problem) return setError(problem);
    saveDraft(null);
    onDone?.();
  };
  const next = (e) => {
    e.preventDefault();
    if (step === 0 && !p.meta) return setError('Elige la distancia.');
    setStep(step + 1);
  };
  const last = step === steps.length - 1;

  return html`<form ref=${top} class="setup" onSubmit=${(e) => (last ? (e.preventDefault(), send(true)) : next(e))}>
    <header><p class="muted">Paso ${step + 1} de ${steps.length}</p><h2 class="section">${TITLES[step]}</h2></header>
    <div key=${step} class="fields">${steps[step]()}</div>
    <p class="error" role="alert">${error}</p>
    <div class="step-nav">
      ${step > 0 && html`<button type="button" class="pill" onClick=${() => setStep(step - 1)}>Atrás</button>`}
      <button class="cta run" type="submit" aria-busy=${busy} disabled=${busy}>${!last ? 'Siguiente' : busy ? 'Enviando…' : state.plan ? 'Pedir un plan nuevo' : 'Pedir mi plan'}</button>
    </div>
    ${last && state.plan && html`<button type="button" class="pill reset" disabled=${busy} onClick=${() => send(false)}>Solo guardar</button>`}
  </form>`;
}
