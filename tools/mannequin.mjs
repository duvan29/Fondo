// Turns the sculpted body into a smooth mannequin: everyday athletic proportions, a clean head without features, and softer muscles.
// Run it after tools/body.mjs, on the body.bin that it writes:
//   node tools/mannequin.mjs <sculpted body> public/body.bin
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { ANKLE, ARM_DIR, ARM_OUT, FIRST, GROUPS, HAND, HIP, KNEE, NARROW, SH, WR, handDir, inHand } from '../public/anatomy.js';

const [from, to] = process.argv.slice(2);
if (!from || !to || from === to) throw new Error('node tools/mannequin.mjs <sculpted body> <result>');
const SCALE = 16000;

// ---- Read the left half: the first `middle` points sit on the line between both halves ----
const file = gunzipSync(readFileSync(from)), raw = file.buffer.slice(file.byteOffset, file.byteOffset + file.length);
const [n, middle, corners] = new Uint32Array(raw, 0, 3);
let at = 12;
const take = (Type, size) => { const a = new Type(raw, at, size); at += a.byteLength; return a; };
const pos = take(Int16Array, n * 3), steps = take(Int16Array, corners), nrm = take(Int8Array, n * 3);
const KEYS = [['group', Uint8Array, 3], ['bone', Uint8Array, 2], ['weight', Uint8Array, 1], ['share', Uint8Array, 2], ['crease', Uint8Array, 1], ['shade', Uint8Array, 1], ['fiber', Int8Array, 1]];
const attr = Object.fromEntries(KEYS.map(([k, T, s]) => [k, take(T, n * s)]));
const P = [];
for (let v = 0; v < n; v++) {
  const pick = ([k, , s]) => [k, [...attr[k].subarray(v * s, v * s + s)]];
  P.push({ p: [0, 1, 2].map((c) => pos[v * 3 + c] / SCALE), n: [0, 1, 2].map((c) => nrm[v * 3 + c] / 127), mid: v < middle, ...Object.fromEntries(KEYS.map(pick)) });
}
let tris = [];
for (let i = 0, last = 0; i < corners; i += 3) { const t = []; for (let c = 0; c < 3; c++) t.push((last = (last + steps[i + c]) & 65535)); tris.push(t); }

// ---- Sculpt ----
const step = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const bell = (v, s) => Math.exp(-(v * v) / (2 * s * s));
// Proportions: the sculpted body is a bodybuilder. Each part gets slimmer around its own bone, so the skeleton still fits.
const around = (root, dir, k) => { const l = Math.hypot(...dir), d = dir.map((v) => v / l); return (p) => {
  const t = p.reduce((s, v, i) => s + (v - root[i]) * d[i], 0);
  return p.map((v, i) => { const c = root[i] + d[i] * t; return c + (v - c) * k; });
}; };
const trunk = ([x, y, z]) => { const up = step(1.1, 1.3, y); return [x * (1 - (NARROW / SH[0]) * up), y, z * (0.99 - 0.04 * up)]; };
const dirOf = (a, b) => b.map((v, i) => v - a[i]);
const SLIM = { 0: trunk, 1: trunk, 2: trunk, 3: trunk, 4: trunk, 5: around(SH, ARM_DIR, 0.93), 6: around(SH, ARM_DIR, 0.95), 11: around(HIP, dirOf(HIP, KNEE), 0.98), 12: around(KNEE, dirOf(KNEE, ANKLE), 0.98) };
function slim({ p, bone, weight }) {
  const w = weight[0] / 255, [a, b] = bone.map((i) => (SLIM[i] ? SLIM[i](p) : p));
  return a.map((v, i) => v * w + b[i] * (1 - w));
}
// The head is two soft eggs melted together, the skull and the face, over a plain neck that leans forward.
const BIG = 1.03, CHIN = 1.534; // the size of the head, growing up from the chin
const EGGS = [[[0, 1.672, 0], [0.0745, 0.082, 0.081]], [[0, 1.618, 0.034], [0.061, 0.084, 0.059]]].map(([c, r]) => [[0, CHIN + (c[1] - CHIN) * BIG, c[2] * BIG], r.map((v) => v * BIG)]), HEART = [0, 1.645, 0.008];
const egg = (p, [c, r]) => (Math.hypot(...p.map((v, i) => (v - c[i]) / r[i])) - 1) * Math.min(...r);
const melt = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * k) / 4; };
const neck = ([x, y, z]) => Math.max(y - 1.63, (Math.hypot(x / 0.0575, (z + 0.016 - (y - 1.5) * 0.12) / 0.055) - 1) * 0.055);
const inside = (p) => melt(melt(...EGGS.map((e) => egg(p, e)), 0.03), neck(p), 0.018);
function sculpt(p) {
  const d = p.map((v, i) => v - HEART[i]), l = Math.hypot(...d), u = d.map((v) => v / l);
  let lo = 0, hi = 0.18;
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (inside(HEART.map((v, c) => v + u[c] * m)) < 0) lo = m; else hi = m; }
  const [x, y, z] = HEART.map((v, c) => v + u[c] * lo), front = step(0.03, 0.07, z);
  // Only hints of a face: brow, nose bridge, cheekbones.
  const relief = front * (-0.0032 * bell(x - 0.027, 0.014) * bell(y - 1.655, 0.013) + 0.0028 * bell(x, 0.009) * bell(y - 1.632, 0.02)) + 0.0022 * bell(x - 0.05, 0.014) * bell(y - 1.628, 0.014) * step(0.01, 0.05, z);
  const w = step(1.522, 1.552, p[1] + 0.45 * p[2]), r = l + (lo + relief - l) * w; // w: 0 on the shoulders, 1 from the neck up
  return { p: HEART.map((v, c) => v + u[c] * r), w };
}
const old = P.map((a) => a.p);
P.forEach((a) => { a.p = slim(a); if (a.mid) a.p[0] = 0; });

// The sculpted hand goes away, and the forearm narrows into the wrist of the new one.
// The palm: slices across the hand. How far along, middle and half width (thumb side), middle and half thickness (palm side).
const PALM = [[-0.02, 0, 0.0285, 0.002, 0.0195], [0, 0.001, 0.0293, 0.002, 0.019], [0.018, 0.001, 0.032, 0.003, 0.0175], [0.04, 0, 0.0375, 0.003, 0.0165], [0.062, 0, 0.0395, 0.002, 0.0148], [0.08, 0, 0.0385, 0.001, 0.0125], [0.091, 0.002, 0.034, 0.001, 0.0095], [0.098, 0.004, 0.025, 0.001, 0.0055], [0.101, 0.005, 0.008, 0.001, 0.0015]];
const slice = (t) => { let i = 0; while (i < PALM.length - 2 && PALM[i + 1][0] < t) i++; const [a, b] = [PALM[i], PALM[i + 1]], k = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))); return a.map((v, c) => v + (b[c] - v) * k); };
const local = (p) => { const d = p.map((v, i) => v - WR[i]), on = (a) => d.reduce((s, v, i) => s + v * a[i], 0); return [on(ARM_DIR), -on(ARM_OUT), d[2]]; };
const ROUND = 2.4, reach = (s, p, z) => (Math.abs((p - s[3]) / s[4]) ** ROUND + Math.abs((z - s[1]) / s[2]) ** ROUND) ** (1 / ROUND);
const turnAt = (t) => step(-0.03, 0.022, t); // how much the wrist already follows the hand
const gone = P.map((a) => [7, 18, 20, 22].includes(a.bone[0]) && local(a.p)[0] > 0.002);
tris = tris.filter((t) => !t.some((v) => gone[v]));
P.forEach((a, i) => {
  if (gone[i] || ![6, 7].includes(a.bone[0])) return;
  const [t, p, z] = local(a.p), k = step(-0.1, -0.02, t);
  if (!k) return;
  const s = slice(t), r = reach(s, p, z), m = 1 + ((1.004 - 0.04 * step(-0.012, 0.002, t)) / r - 1) * k;
  a.p = inHand([t, s[3] + (p - s[3]) * m, s[1] + (z - s[1]) * m]);
  if (t > -0.034) { a.bone = [7, 6]; a.weight = [turnAt(t) * 255]; }
});
const zone = P.map((a) => a.p[1] > 1.49 && a.p[0] < 0.1);
P.forEach((a, i) => { if (!zone[i]) return; const s = sculpt(a.p); a.p = s.p; if (a.mid) a.p[0] = 0; a.shade = [a.shade[0] + (255 - a.shade[0]) * s.w * 0.8]; a.crease = [a.crease[0] * (1 - s.w)]; });

// ---- Normals: turn each one as much as the surface turned ----
function normals(points) {
  const out = points.map(() => [0, 0, 0]);
  for (const [a, b, c] of tris) {
    const u = points[b].map((v, i) => v - points[a][i]), w = points[c].map((v, i) => v - points[a][i]);
    const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const v of [a, b, c]) f.forEach((k, i) => { out[v][i] += k; });
  }
  return out.map((m, i) => { if (P[i].mid) m[0] = 0; const l = Math.hypot(...m) || 1; return m.map((k) => k / l); });
}
const was = normals(old), now = normals(P.map((a) => a.p));
P.forEach((a, i) => {
  const sign = was[i].reduce((s, v, c) => s + v * a.n[c], 0) < 0 ? -1 : 1;
  const m = a.n.map((v, c) => v + sign * (now[i][c] - was[i][c])), l = Math.hypot(...m) || 1;
  a.n = m.map((v) => v / l);
});

// ---- Softer muscles: even out the direction of the surface, except on hands and feet ----
const near = P.map(() => new Set());
for (const t of tris) for (let c = 0; c < 3; c++) { near[t[c]].add(t[(c + 1) % 3]); near[t[(c + 1) % 3]].add(t[c]); }
const HARD = new Set([7, 13, 18, 20, 22]);
let soft = P.map((a) => a.n);
for (let i = 0; i < 3; i++) soft = soft.map((m, v) => {
  if (HARD.has(P[v].bone[0])) return m;
  const s = [...m]; for (const k of near[v]) soft[k].forEach((e, c) => { s[c] += e; });
  if (P[v].mid) s[0] = 0;
  const l = Math.hypot(...s) || 1; return s.map((e) => e / l);
});
P.forEach((a, i) => { a.n = soft[i]; });

// ---- The new hand: a palm, four fingers and a thumb, each a closed tube ----
const SKIN = GROUPS.indexOf('skin'), AROUND = { palm: 30, finger: 14 };
const len3 = (v) => Math.hypot(...v), cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const ease = (v) => Math.sqrt(Math.max(0, 1 - v * v));
// Thickness of a finger along its length: a little wider at the joints, round at the tip.
function thick({ len, r }, f, s) {
  const all = len[0] + len[1] + len[2], tip = r * 0.8;
  const body = f === 4 ? r * (1.42 - 0.44 * step(-0.005, len[0], s)) : r * (1.06 - 0.06 * step(0, len[0], s));
  const w = body * (1 - 0.16 * step(len[0], all, s)) + 0.0007 * bell(s - len[0], 0.0045) + 0.0005 * bell(s - len[0] - len[1], 0.004);
  return s > all - tip ? w * ease((s - all + tip) / tip) : w;
}
const parts = [(q) => { const s = slice(q[0]); return Math.max((reach(s, q[1], q[2]) - 1) * Math.min(s[2], s[4]), q[0] - 0.101); }];
HAND.forEach((h, f) => {
  const d = handDir(f), l = len3(d), u = d.map((v) => v / l), all = h.len.reduce((a, b) => a + b);
  parts.push((q) => { const w = q.map((v, i) => v - h.at[i]), s = Math.max(-0.012, Math.min(all - h.r * 0.5, w.reduce((a, v, i) => a + v * u[i], 0))); return len3(w.map((v, i) => v - u[i] * s)) - thick(h, f, s); });
});
// Light runs softly from the palm into each finger, as if it were one piece.
function facing(q, own) {
  const field = (x) => own.map((i) => parts[i](x)).reduce((a, b) => melt(a, b, 0.009)), e = 0.0004;
  const g = [0, 1, 2].map((c) => { const a = [...q], b = [...q]; a[c] += e; b[c] -= e; return field(a) - field(b); }), l = len3(g) || 1;
  const o = inHand([0, 0, 0]), w = inHand(g.map((v) => v / l)); return w.map((v, i) => v - o[i]);
}
function tube(rings, around, own) {
  const first = P.length;
  for (const { at, bone, weight } of rings) for (let i = 0; i < around; i++) {
    const q = at((i / around) * Math.PI * 2);
    P.push({ p: inHand(q), n: facing(q, own), mid: false, group: [SKIN, SKIN, SKIN], bone, weight: [weight * 255], share: [255, 0], crease: [0], shade: [250], fiber: [0] });
  }
  for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < around; i++) {
    const a = first + r * around + i, b = first + r * around + ((i + 1) % around); tris.push([a, b, a + around], [b, b + around, a + around]);
  }
}
tube([-0.013, -0.007, 0, 0.008, 0.016, 0.025, 0.034, 0.043, 0.052, 0.061, 0.07, 0.078, 0.085, 0.091, 0.095, 0.098, 0.1, 0.101].map((t) => ({
  at: (a) => { const s = slice(t), c = Math.cos(a), i = Math.sin(a), m = (Math.abs(c) ** ROUND + Math.abs(i) ** ROUND) ** (-1 / ROUND); return [t, s[3] + s[4] * c * m, s[1] + s[2] * i * m]; },
  bone: [7, 6], weight: turnAt(t),
})), AROUND.palm, [0, 1, 2, 3, 4, 5]);
HAND.forEach((h, f) => {
  const d = handDir(f), l = len3(d), u = d.map((v) => v / l), v0 = cross3([0, 1, 0], u), v = v0.map((e) => e / len3(v0)), w = cross3(u, v);
  const [a, b, c] = h.len, all = a + b + c, id = FIRST.L + f * 3, tip = h.r * 0.8, rings = [];
  const stops = [-0.016, -0.009, -0.004, 0, 0.004, 0.009, 0.016, a * 0.55, a - 0.009, a - 0.0045, a, a + 0.0045, a + 0.009, a + b - 0.007, a + b - 0.0035, a + b, a + b + 0.0035, a + b + 0.007, ...[0, 0.35, 0.62, 0.82, 0.94, 0.985, 1].map((k) => all - tip + tip * k)];
  for (const s of stops) {
    // Which two bones meet here, and how much of the far one.
    const [near, far, joint, soft] = s < a / 2 ? [7, id, 0, f === 4 ? 0.014 : 0.008] : s < a + b / 2 ? [id, id + 1, a, 0.008] : [id + 1, id + 2, a + b, 0.0065];
    rings.push({ at: (t) => { const r = thick(h, f, s), x = Math.cos(t) * r, y = Math.sin(t) * r; return h.at.map((e, i) => e + u[i] * s + v[i] * x + w[i] * y); }, bone: [far, near], weight: step(joint - soft, joint + soft, s) });
  }
  tube(rings, AROUND.finger, [0, f + 1]);
});
// Points that no triangle uses any more
const used = new Set(tris.flat()), kept = [...P.keys()].filter((v) => used.has(v)), renamed = new Map(kept.map((v, i) => [v, i]));
tris = tris.map((t) => t.map((v) => renamed.get(v)));
P.splice(0, P.length, ...kept.map((v) => P[v]));

// ---- Save, middle points first ----
const order = [...P.keys()].sort((a, b) => P[b].mid - P[a].mid || a - b), place = []; order.forEach((v, i) => { place[v] = i; });
const N = P.length, M = P.filter((a) => a.mid).length, flat = tris.flat().map((v) => place[v]);
if (2 * N - M > 65535) throw new Error('Too many points for 16-bit indices');
const list = order.map((v) => P[v]), int = (Type, rows) => Buffer.from(Type.from(rows.flat().map(Math.round)).buffer);
writeFileSync(to, gzipSync(Buffer.concat([
  Buffer.from(Uint32Array.of(N, M, flat.length).buffer), int(Int16Array, list.map((a) => a.p.map((v) => v * SCALE))),
  Buffer.from(Int16Array.from(flat.map((v, i) => v - (i ? flat[i - 1] : 0))).buffer), int(Int8Array, list.map((a) => a.n.map((v) => v * 127))),
  ...KEYS.map(([k, Type]) => int(Type, list.map((a) => a[k]))),
]), { level: 9 }));
console.log(`${N} points, ${tris.length} triangles`);
