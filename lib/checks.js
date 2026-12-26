// What a check may look like. Anything else is dropped, so one bad item never blocks the phone's queue.
const DAY = String.raw`20\d\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])`;
const DONE = new RegExp(`^(?:${DAY}/(?:carrera|fuerza/\\d{1,2}|comida/[\\p{L} ]{3,30})|mercado/${DAY}/[^\\p{C}]{1,120})$`, 'u');
const EFFORT = new RegExp(`^${DAY}/esfuerzo$`);
const NOTE = new RegExp(`^${DAY}/nota$`);

export function valid({ id, value, ts } = {}) {
  if (typeof id !== 'string' || !Number.isSafeInteger(ts) || ts <= 0) return false;
  if (DONE.test(id)) return typeof value === 'boolean';
  if (EFFORT.test(id)) return Number.isInteger(value) && value >= 0 && value <= 10;
  return NOTE.test(id) && typeof value === 'string' && value.length <= 500;
}

export async function readChecks(db) {
  const rows = await db.collection('checks').find().toArray();
  return Object.fromEntries(rows.map(({ _id, v, ts }) => [_id, { v, ts }]));
}
