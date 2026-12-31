// The 2600 drawing: icons/logo.svg without the black square. Its two zeros are running tracks.
import { html } from './preact.js';

const Lane = ({ x = 0 }) => html`<g transform=${`translate(${x} 0)`}>
  <rect class="lane" x="24" y="24" width="80" height="202" rx="40" stroke-width="48" />
  <rect class="lane-line" x="24" y="24" width="80" height="202" rx="40" stroke-width="10" />
</g>`;

export const Logo = ({ small }) => html`<svg class=${small ? 'logo mark' : 'logo'} viewBox="-54 0 532 250" fill="none" role="img" aria-label="2600">
  <g transform="skewX(-12)">
    <path stroke="currentColor" stroke-width="36" d="M18 67.5V50Q18 18 50 18Q82 18 82 50V85Q82 107.5 72 125L18 200V232H100" />
    <path transform="translate(110 0)" stroke="currentColor" stroke-width="36" d="M82 67.5V50Q82 18 50 18Q18 18 18 50V200Q18 232 50 232Q82 232 82 200V144.5Q82 112.5 50 112.5H18" />
    <${Lane} x=${220} /><${Lane} x=${358} />
  </g>
</svg>`;

const Zero = () => html`<svg class="zero" viewBox="-41 0 157 250" fill="none" role="img" aria-label="0">
  <g transform="skewX(-12)"><${Lane} /></g>
</svg>`;

/** A figure with its zeros drawn as tracks. Only for the day's main number: everywhere would be noise. */
export const tracked = (text) => String(text).split('0').flatMap((part, i) => (i ? [html`<${Zero} />`, part] : [part]));
