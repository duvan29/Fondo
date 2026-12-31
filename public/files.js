// Reads what Garmin and Strava let you export. The file never leaves the phone; only the runs are sent.
const MAX = 40e6;

export function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = text.charCodeAt(0) === 0xfeff ? 1 : 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(Boolean));
}

// Finds activities.csv inside the Strava ZIP by its index, without loading the rest (photos, messages, profile).
async function activitiesFromZip(file) {
  const view = async (from, to) => new DataView(await file.slice(from, to).arrayBuffer());
  const tailAt = Math.max(0, file.size - 65557), tail = await view(tailAt, file.size);
  let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw Error('El ZIP está incompleto. Descárgalo otra vez.');
  const size = tail.getUint32(e + 12, true), at = tail.getUint32(e + 16, true);
  const dir = await view(at, at + size), names = new TextDecoder();
  for (let p = 0; p + 46 <= dir.byteLength && dir.getUint32(p, true) === 0x02014b50;) {
    const n = dir.getUint16(p + 28, true), name = names.decode(new Uint8Array(dir.buffer, p + 46, n));
    if (/(^|\/)(activities|actividades)\.csv$/i.test(name)) {
      const method = dir.getUint16(p + 10, true), packed = dir.getUint32(p + 20, true), start = dir.getUint32(p + 42, true);
      if (dir.getUint32(p + 24, true) > MAX) throw Error('La lista de actividades pesa demasiado.');
      const head = await view(start, start + 30), from = start + 30 + head.getUint16(26, true) + head.getUint16(28, true);
      const body = file.slice(from, from + packed);
      if (method === 0) return body.text();
      if (method !== 8 || !globalThis.DecompressionStream) throw Error('Este navegador no abre el ZIP. Ábrelo tú y agrega solo activities.csv.');
      return new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    p += 46 + n + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
  }
  throw Error('Ese ZIP no trae activities.csv. ¿Es el que te mandó Strava?');
}

const MONTHS = { jan: 0, ene: 0, feb: 1, mar: 2, apr: 3, abr: 3, may: 4, jun: 5, jul: 6, aug: 7, ago: 7, sep: 8, set: 8, oct: 9, nov: 10, dec: 11, dic: 11 };

/** "2026-12-27 06:12:33", "Dec 27, 2026, 1:00:00 PM" or "27 dic 2026, 13:00:00". Strava writes them in UTC. */
function when(text, utc) {
  let y, mo, d, h, mi, m;
  if ((m = text.match(/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/))) [y, mo, d, h, mi] = [+m[1], m[2] - 1, +m[3], +m[4], +m[5]];
  else {
    const en = text.match(/^([a-z]{3})[a-z]*\.? (\d{1,2}), (\d{4}),? (\d{1,2}):(\d\d)(?::\d\d)?\s*([ap])?/i);
    const es = !en && text.match(/^(\d{1,2})(?: de)? ([a-z]{3})[a-z]*\.?(?: de)? (\d{4}),? (\d{1,2}):(\d\d)(?::\d\d)?\s*([ap])?/i);
    if (!en && !es) return null;
    const [, a, b, year, hour, min, half] = en || es;
    [y, mo, d, h, mi] = [+year, MONTHS[(en ? a : b).toLowerCase()], +(en ? b : a), +hour, +min];
    if (half) h = (h % 12) + (/p/i.test(half) ? 12 : 0);
  }
  if (mo === undefined) return null;
  const x = utc ? new Date(Date.UTC(y, mo, d, h, mi)) : new Date(y, mo, d, h, mi);
  const two = (n) => String(n).padStart(2, '0');
  return { f: `${x.getFullYear()}-${two(x.getMonth() + 1)}-${two(x.getDate())}`, h: `${two(x.getHours())}:${two(x.getMinutes())}` };
}

/** Garmin follows the phone's language: "7,02" is a decimal and "1,024" a thousand. */
function number(text, strava) {
  let t = String(text ?? '').replace(/\s/g, '');
  if (strava) return parseFloat(t.replace(',', '.'));
  if (t.includes(',') && t.includes('.')) t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replaceAll('.', '').replace(',', '.') : t.replaceAll(',', '');
  else if (/^\d{1,3}([.,]\d{3})+$/.test(t)) t = t.replace(/[.,]/g, '');
  else t = t.replace(',', '.');
  return parseFloat(t);
}

const seconds = (text) => String(text ?? '').split(':').reduce((s, x) => s * 60 + Number(x.replace(',', '.')), 0);

/** Only the runs, and only what the app draws: never heart rate, routes, names or notes. */
export async function readActivities(file) {
  const zip = new DataView(await file.slice(0, 4).arrayBuffer());
  const isZip = zip.byteLength === 4 && zip.getUint32(0, true) === 0x04034b50;
  if (!isZip && file.size > MAX) throw Error('Ese archivo pesa demasiado.');
  const rows = parseCsv(isZip ? await activitiesFromZip(file) : await file.text());
  const head = (rows[0] || []).map((h) => h.trim());
  const col = (re) => head.findIndex((h) => re.test(h));
  const strava = /activity id|id de (la )?actividad/i.test(head[0] ?? '');
  const at = {
    type: col(/^(activity type|tipo de actividad)$/i),
    date: col(/^(activity date|fecha de la actividad|date|fecha)$/i),
    km: col(/^(distance|distancia)$/i),
    time: strava ? col(/^(moving time|tiempo en movimiento)$/i) : col(/^(time|tiempo)$/i),
    sube: col(/^(total ascent|ascenso total|subida total|elevation gain|desnivel positivo|ganancia de altitud)$/i),
    cal: col(/^(calories|calor[ií]as)$/i),
  };
  if (strava && at.time < 0) at.time = col(/^(elapsed time|tiempo transcurrido)$/i);
  if (rows.length < 2 || [at.type, at.date, at.km, at.time].includes(-1)) throw Error('No parece una lista de actividades de Garmin o Strava.');
  const runs = [];
  for (const r of rows.slice(1)) {
    if (!/run|carrera|correr|trote|cinta/i.test(r[at.type] ?? '')) continue;
    const date = when((r[at.date] ?? '').trim(), strava);
    const km = number(r[at.km], strava), s = Math.round(strava ? number(r[at.time], true) : seconds(r[at.time]));
    if (!date || !(km >= 0.1 && km <= 400) || !(s >= 30 && s <= 200000)) continue;
    const sube = Math.round(number(r[at.sube], strava)), cal = Math.round(number(r[at.cal], strava));
    runs.push({ ...date, km: Math.round(km * 100) / 100, s, ...(sube >= 0 && sube <= 20000 && { sube }), ...(cal >= 1 && cal <= 30000 && { cal }) });
  }
  if (!runs.length) throw Error('Ese archivo no trae carreras.');
  runs.sort((a, b) => (a.f + a.h).localeCompare(b.f + b.h));
  return { source: strava ? 'strava' : 'garmin', runs: runs.slice(-5000) };
}
