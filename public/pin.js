// The four-digit code: a keypad like the one that unlocks a phone, and choosing your own.
import { html, useEffect, useRef, useState } from './preact.js';
import { changeCode } from './store.js';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

/** Sends itself on the fourth digit. `onDone(code)` answers the error to show, or ''. */
export function Pad({ onDone }) {
  const [code, setCode] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const typed = useRef(''), locked = useRef(false), done = useRef(onDone), box = useRef(null);
  done.current = onDone;
  const press = async (key) => {
    if (locked.current) return;
    typed.current = key === 'del' ? typed.current.slice(0, -1) : typed.current + key;
    setCode(typed.current);
    setError('');
    if (typed.current.length < 4) return;
    locked.current = true;
    setBusy(true);
    const answer = await done.current(typed.current);
    typed.current = '';
    locked.current = false;
    setBusy(false);
    setCode('');
    setError(answer);
  };
  useEffect(() => {
    // Opened inside a sheet: put away the phone's keyboard and bring the whole pad into view.
    document.activeElement?.blur?.();
    box.current.scrollIntoView({ block: 'nearest' });
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.target.matches?.('input, textarea')) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  return html`<div ref=${box} class="pad" aria-busy=${busy}>
    <div class="dots" role="img" aria-label=${`${code.length} de 4 números`}>
      ${[0, 1, 2, 3].map((i) => html`<span key=${i} class=${i < code.length ? 'on' : ''} />`)}
    </div>
    <p class="error" role="alert">${error}</p>
    <div class="digits">
      ${KEYS.map((key) => key === ''
        ? html`<span key="gap" />`
        : html`<button type="button" key=${key} class=${key === 'del' ? 'digit del' : 'digit'} aria-label=${key === 'del' ? 'Borrar' : key} onClick=${() => press(key)}>${key === 'del' ? '⌫' : key}</button>`)}
    </div>
  </div>`;
}

/** One's own code, typed twice. `onSaved()` once the server has it. */
export function NewCode({ onSaved }) {
  const [first, setFirst] = useState(''), [mismatch, setMismatch] = useState('');
  const done = async (code) => {
    setMismatch('');
    if (!first) {
      setFirst(code);
      return '';
    }
    if (code !== first) {
      setFirst('');
      setMismatch('No coinciden. Empieza otra vez.');
      return '';
    }
    const error = await changeCode(code);
    if (error) setFirst('');
    else onSaved?.();
    return error;
  };
  return html`<p class="muted" role="status">${mismatch || (first ? 'Escríbelo otra vez.' : 'Elige 4 números.')}</p>
    <${Pad} onDone=${done} />`;
}
