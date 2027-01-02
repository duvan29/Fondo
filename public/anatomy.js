// The body of the exercise figures: muscle groups, skeleton and the maths that puts it in a pose.
// The shape itself is sculpted once by tools/body.mjs and saved in body.bin. Units are metres: y up, z to the front, +x is the figure's left side.

// ---- Vectors and turns ----
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const lerp = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.sqrt(dot(a, a));
export const norm = (a) => mul(a, 1 / (len(a) || 1));
const flip = (a) => [-a[0], a[1], a[2]];
// A turn is three columns: where each axis ends up.
const mv = (m, v) => add(add(mul(m[0], v[0]), mul(m[1], v[1])), mul(m[2], v[2]));
const mm = (a, b) => b.map((c) => mv(a, c));
const tr = (m) => [0, 1, 2].map((i) => [m[0][i], m[1][i], m[2][i]]);
function euler([pitch, yaw, roll] = [0, 0, 0]) {
  const [cp, sp, cy, sy, cr, sr] = [pitch, yaw, roll].flatMap((d) => [Math.cos((d * Math.PI) / 180), Math.sin((d * Math.PI) / 180)]);
  return mm([[cy, 0, -sy], [0, 1, 0], [sy, 0, cy]], mm([[cr, sr, 0], [-sr, cr, 0], [0, 0, 1]], [[1, 0, 0], [0, cp, sp], [0, -sp, cp]]));
}
const basis = (dir, pole) => { const a = norm(dir), b = norm(sub(pole, mul(a, dot(pole, a)))); return [a, b, cross(a, b)]; };
// The turn that takes one direction (and the side it faces) to another.
const align = (dir0, pole0, dir, pole) => mm(basis(dir, pole), tr(basis(dir0, pole0)));

// ---- Muscle groups ----
export const GROUPS = ['fill', 'tendon', 'skin', 'chest', 'abs', 'obliques', 'lowerback', 'lats', 'upperback', 'delts', 'biceps', 'triceps', 'forearms', 'glutes', 'quads', 'hams', 'adductors', 'calves', 'shins', 'serratus', 'neck'];
export const NAMES = {
  chest: 'Pecho', abs: 'Abdomen', obliques: 'Oblicuos', lowerback: 'Espalda baja', lats: 'Dorsales', upperback: 'Espalda alta', delts: 'Hombros', biceps: 'Bíceps', triceps: 'Tríceps', forearms: 'Antebrazos',
  glutes: 'Glúteos', quads: 'Cuádriceps', hams: 'Isquiotibiales', adductors: 'Aductores', calves: 'Pantorrillas', shins: 'Tibial',
};

// ---- Skeleton at rest: arms 40 degrees out, palms in ----
const UP_ARM = 0.29, FORE = 0.265;
export const ARM_DIR = [Math.sin(0.7), -Math.cos(0.7), 0], ARM_OUT = [Math.cos(0.7), Math.sin(0.7), 0];
export const NARROW = 0.008; // how much closer to the chest the finished figure has its shoulders than the sculpted one
export const SH = [0.203, 1.405, 0], EL = add(SH, mul(ARM_DIR, UP_ARM)), WR = add(EL, mul(ARM_DIR, FORE));
export const HIP = [0.102, 0.93, 0], KNEE = [0.108, 0.51, 0], ANKLE = [0.108, 0.08, 0];
// Hand of the sculpted body, which the finished one replaces: the knuckles, how long the first finger bone is, and where the thumb starts and points.
export const KNUCKLE = add(WR, mul(ARM_DIR, 0.075)), FINGER = 0.04;
export const THUMB = add(add(WR, mul(ARM_DIR, 0.032)), [0, 0, 0.034]), THUMB_DIR = norm(add(add(mul(ARM_DIR, 0.78), mul(ARM_OUT, -0.25)), [0, 0, 0.55]));
const THIGH = len(sub(KNEE, HIP)), SHIN = len(sub(ANKLE, KNEE));
export const GRIP = 0.065; // from the wrist to what the hand holds
export const BONES = { pelvis: 0, spine: 1, chest: 2, neck: 3, head: 4, armL: 5, foreL: 6, handL: 7, armR: 8, foreR: 9, handR: 10, thighL: 11, shinL: 12, footL: 13, thighR: 14, shinR: 15, footR: 16, still: 17, fingL: 18, fingR: 19, tipL: 20, tipR: 21, thumbL: 22, thumbR: 23 };
// The finished hand (tools/mannequin.mjs builds its shape). Places are [towards the fingertips, towards the palm, towards the thumb] from the wrist.
// Each finger: where it starts, how long its three bones are and how thick it is. Index to little finger, then the thumb.
export const HAND = [
  { at: [0.090, 0.001, 0.0285], len: [0.042, 0.025, 0.021], r: 0.0094 },
  { at: [0.094, 0, 0.0095], len: [0.046, 0.029, 0.022], r: 0.0096 },
  { at: [0.089, 0.001, -0.0095], len: [0.043, 0.027, 0.021], r: 0.0092 },
  { at: [0.081, 0.003, -0.0275], len: [0.034, 0.020, 0.019], r: 0.0083 },
  { at: [0.020, 0.008, 0.020], len: [0.046, 0.033, 0.027], r: 0.0104 },
];
export const inHand = ([t, p, z]) => [WR[0] + ARM_DIR[0] * t - ARM_OUT[0] * p, WR[1] + ARM_DIR[1] * t - ARM_OUT[1] * p, WR[2] + z];
export const handDir = (f) => (f === 4 ? [0.78, 0.25, 0.57] : [1, 0, 0]);
export const FIRST = { L: 18, R: 33 }; // bones of the left and right fingers: three each
export const JOINTS = 48;
const KNOTS = HAND.flatMap(({ at, len }, f) => { const d = norm(handDir(f)); return [0, len[0], len[0] + len[1]].map((s) => inHand(add(at, mul(d, s)))); });
// Hand shapes: how much each joint bends (degrees), how far the fingers open sideways, and where the three thumb bones point.
const FLAT = { bend: [[2, 4, 3], [1, 4, 3], [2, 5, 3], [3, 6, 4]], open: [6, 1, -4, -10], thumb: [[0.74, 0.03, 0.67], [0.88, 0.03, 0.47], [0.95, 0, 0.3]] };
const CALM = { bend: [[14, 20, 10], [20, 26, 14], [25, 31, 17], [29, 34, 19]], open: [3, 0, -2, -4], thumb: [[0.8, 0.38, 0.46], [0.92, 0.3, 0.24], [0.96, 0.27, 0.05]] };
const FIST = { bend: [[74, 92, 52], [78, 94, 52], [80, 94, 52], [82, 92, 50]], open: [-1, 0, 1, 2], thumb: [[0.68, 0.66, 0.32], [0.45, 0.62, -0.64], [0.2, 0.15, -0.97]] };
const HOLD = { bend: [[70, 74, 40], [73, 75, 40], [75, 74, 40], [78, 72, 38]], open: [1, 0, -1, -2], thumb: [[0.62, 0.74, 0.26], [0.4, 0.72, -0.56], [0.15, 0.3, -0.94]] };
const REST = [
  [0, 0.95, 0], [0, 1.06, 0], [0, 1.22, 0], [0, 1.47, -0.01], [0, 1.57, 0],
  SH, EL, WR, flip(SH), flip(EL), flip(WR),
  HIP, KNEE, ANKLE, flip(HIP), flip(KNEE), flip(ANKLE), [0, 0, 0],
  ...KNOTS, ...KNOTS.map(flip),
];
export const restGrip = (side) => { const g = add(WR, mul(ARM_DIR, GRIP)); return side === 'L' ? g : flip(g); };

// ---- Pose ----
// Two bones that reach a target, bending towards the pole.
function twoBone(root, target, a, b, pole) {
  const v = sub(target, root), dir = norm(v), d = Math.min(Math.max(len(v), Math.abs(a - b) + 0.02), a + b - 0.001);
  const cos = Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)));
  let side = sub(pole, mul(dir, dot(pole, dir)));
  side = len(side) < 1e-4 ? [0, 0, 1] : norm(side);
  return { mid: add(root, add(mul(dir, a * cos), mul(side, a * Math.sqrt(1 - cos * cos)))), end: add(root, mul(dir, d)), side };
}

export function solve(pose) {
  const R = [], p = [];
  const set = (i, rot, at) => { R[i] = rot; p[i] = at; };
  const from = (i, parent) => add(p[parent], mv(R[parent], sub(REST[i], REST[parent])));
  const child = (i, parent, turn) => set(i, mm(R[parent], euler(turn)), from(i, parent));
  set(0, euler(pose.rot), pose.hip);
  child(1, 0, pose.spine); child(2, 1, pose.chest); child(3, 2, pose.neck); child(4, 3, pose.head);
  set(17, euler(), [0, 0, 0]);

  for (const [side, up] of [['L', 5], ['R', 8]]) {
    const mir = side === 'L' ? (v) => v : flip, h = pose[`hand${side}`];
    const sh = add(p[2], mv(R[2], sub(add(mir(sub(SH, [NARROW, 0, 0])), mir(pose.shrug || [0, 0, 0])), REST[2])));
    // rel: measured from the shoulder and turning with the trunk. drop: hangs straight down.
    const turn = h.rel ? R[2] : euler();
    const palm = mv(turn, h.palm);
    let dir = norm(mv(turn, h.dir || [0, -1, 0]));
    const grip = h.rel ? add(sh, mv(R[2], h.rel)) : h.drop ? add(sh, h.drop) : h.at;
    const curl = ((h.curl || 0) * Math.PI) / 180; // closed fingers hold the bar against the palm
    // free: where the wrist goes, from the shoulder. The hand just follows the forearm, so the wrist never looks forced.
    const wrist = h.free ? add(sh, h.free) : h.wrist || sub(sub(grip, mul(dir, GRIP)), mul(palm, curl ? 0.03 : 0));
    const ik = twoBone(sh, wrist, UP_ARM, FORE, mv(turn, h.pole));
    if (h.free) dir = norm(sub(ik.end, ik.mid));
    const u0 = mir(ARM_DIR), pole0 = [0, 0, -1], in0 = mir(mul(ARM_OUT, -1));
    set(up, align(u0, pole0, sub(ik.mid, sh), ik.side), sh);
    set(up + 1, align(u0, pole0, sub(ik.end, ik.mid), ik.side), ik.mid);
    set(up + 2, align(u0, in0, dir, palm), ik.end);
    // soft: a hand that holds nothing, from calm (0) to a loose fist (1).
    const hand = up + 2, a = h.soft === undefined ? (curl ? HOLD : FLAT) : CALM, b = h.soft === undefined ? a : FIST, k = h.soft || 0;
    const thumbSide = mv(R[hand], [0, 0, 1]);
    HAND.forEach((_, f) => {
      let parent = hand, angle = 0;
      for (let j = 0; j < 3; j++) {
        const i = FIRST[side] + f * 3 + j;
        if (f < 4) {
          angle += (lerp(a.bend[f][j], b.bend[f][j], k) * Math.PI) / 180;
          const open = (lerp(a.open[f], b.open[f], k) * Math.PI) / 180, d = add(mul(dir, Math.cos(open)), mul(thumbSide, Math.sin(open)));
          set(i, align(u0, in0, add(mul(d, Math.cos(angle)), mul(palm, Math.sin(angle))), sub(mul(palm, Math.cos(angle)), mul(d, Math.sin(angle)))), from(i, parent));
        } else {
          const [t, p0, z] = lerp(a.thumb[j], b.thumb[j], k), to = norm(add(add(mul(dir, t), mul(palm, p0)), mul(thumbSide, z)));
          const was = mv(R[hand], mir(sub(KNOTS[13], KNOTS[12]))), axis = cross(was, to);
          set(i, len(axis) < 1e-6 ? R[hand] : mm(align(was, axis, to, axis), R[hand]), from(i, parent));
        }
        parent = i;
      }
    });
  }
  for (const [side, up] of [['L', 11], ['R', 14]]) {
    const mir = side === 'L' ? (v) => v : flip, f = pose[`foot${side}`];
    const hip = from(up, 0), turn = f.rel ? R[0] : euler();
    const ik = twoBone(hip, f.rel ? add(hip, mv(R[0], f.rel)) : f.at, THIGH, SHIN, mv(turn, f.pole));
    set(up, align(mir(sub(KNEE, HIP)), [0, 0, 1], sub(ik.mid, hip), ik.side), hip);
    set(up + 1, align(mir(sub(ANKLE, KNEE)), [0, 0, 1], sub(ik.end, ik.mid), ik.side), ik.mid);
    set(up + 2, align([0, 0, 1], [0, 1, 0], mv(turn, f.toe), mv(turn, f.up)), ik.end);
  }

  const mats = new Float32Array(JOINTS * 16);
  for (let i = 0; i < JOINTS; i++) { const t = sub(p[i], mv(R[i], REST[i])); mats.set([...R[i][0], 0, ...R[i][1], 0, ...R[i][2], 0, ...t, 1], i * 16); }
  return { mats, joints: p, move: (i, v) => add(p[i], mv(R[i], sub(v, REST[i]))) };
}
