// One entry per strength exercise: which muscles light up, where the camera sits and how the body moves.
import { BONES, lerp } from './anatomy.js';

const rad = (d) => (d * Math.PI) / 180;
const mirror = (s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Array.isArray(v) ? [-v[0], v[1], v[2]] : v]));
const pose = (p) => ({ hip: [0, 0.945, 0], rot: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], ...p });
const arms = (l, r) => ({ handL: l, handR: r || mirror(l) });
const legs = (l, r) => ({ footL: l, footR: r || mirror(l) });
const sides = (side, one, other) => (side === 'L' ? [one, mirror(other)] : [other, mirror(one)]);

// An arm at rest: the wrist follows the forearm, the elbow is never locked and the fingers fall half open.
const hang = (drop = [0.1, -0.585, 0.05]) => ({ free: drop.map((v) => v * 0.895), palm: [-1, 0, -0.3], pole: [0.4, 0, -1], soft: 0.15 });
const carry = (drop) => ({ drop, dir: [0, -1, 0], palm: [-1, 0, 0], pole: [0, 0, -1], curl: 105 });
// Going down, the forearms come up by themselves and the hands end relaxed in front of the chest.
const gather = (k) => ({ free: lerp([0.09, -0.524, 0.045], [-0.05, -0.15, 0.36], k), palm: lerp([-1, 0, -0.3], [-1, -0.25, 0], k), pole: lerp([0.4, 0, -1], [0.6, -1, -0.3], k), soft: lerp(0.15, 1, k) });
const stand = (x = 0.12) => ({ at: [x, 0.08, 0], toe: [0.15, 0, 1], up: [0, 1, 0], pole: [0.1, 0, 1] });

// ---- Things to hold or lean on ----
const box = (at, size, bone = BONES.still) => ({ box: [at, size], bone });
const rod = (a, b, r = 0.022, bone = BONES.still) => ({ rod: [a, b, r], bone });
const chair = (z, back, seat = 0.45) => [
  box([0, seat - 0.02, z], [0.44, 0.04, 0.38]),
  ...[-0.19, 0.19].flatMap((x) => [rod([x, 0, z - 0.16], [x, seat - 0.03, z - 0.16]), rod([x, 0, z + 0.16], [x, seat - 0.03, z + 0.16]),
    rod([x, seat, z + back * 0.17], [x, seat + 0.38, z + back * 0.17])]),
  box([0, seat + 0.33, z + back * 0.17], [0.42, 0.1, 0.028]),
];
const table = [box([0, 0.7, 1.46], [0.9, 0.045, 0.6]),
  ...[-0.4, 0.4].flatMap((x) => [rod([x, 0, 1.22], [x, 0.69, 1.22], 0.025), rod([x, 0, 1.72], [x, 0.69, 1.72], 0.025)])];
const parallel = (y, half = 0.42) => [-0.27, 0.27].flatMap((x) => [rod([x, y, -half], [x, y, half]),
  rod([x, 0, -half + 0.04], [x, y, -half + 0.04], 0.018), rod([x, 0, half - 0.04], [x, y, half - 0.04], 0.018)]);
const pullBar = [rod([-0.66, 2.22, 0], [0.66, 2.22, 0], 0.02), rod([-0.64, 0, 0], [-0.64, 2.24, 0], 0.028), rod([0.64, 0, 0], [0.64, 2.24, 0], 0.028)];
const bottles = (restGrip) => ['L', 'R'].flatMap((s) => {
  const [x, y, z] = restGrip(s), bone = BONES[`hand${s}`];
  return [rod([x, y, z - 0.105], [x, y, z + 0.075], 0.027, bone), rod([x, y, z + 0.075], [x, y, z + 0.11], 0.013, bone)];
});
const suitcase = [box([0, 1.285, 0.325], [0.34, 0.27, 0.15], BONES.chest), rod([-0.07, 1.44, 0.325], [0.07, 1.44, 0.325], 0.014, BONES.chest)];

// ---- Families of movement ----
const squat = (kind) => (k) => pose({
  hip: [0, lerp(0.945, 0.54, k), lerp(0, -0.24, k)], rot: [lerp(2, 32, k), 0, 0], chest: [lerp(0, 5, k), 0, 0], neck: [lerp(0, -18, k), 0, 0],
  ...legs({ at: [0.15, 0.08, 0], toe: [0.25, 0, 1], up: [0, 1, 0], pole: [0.3, 0, 1] }),
  ...arms(kind === 'maleta'
    ? { rel: [0.01, -0.13, 0.31], dir: [0, 0, 1], palm: [-1, 0, 0], pole: [0.6, -1, -0.2] }
    : gather(k)),
});

const lunge = (k, side) => {
  const front = stand(0.11), arc = Math.sin(Math.PI * k) * 0.07;
  const back = { at: lerp([0.11, 0.08, 0], [0.11, 0.19, -0.66], k).map((v, i) => (i === 1 ? v + arc : v)),
    toe: lerp([0.1, 0, 1], [0, -0.75, 0.65], k), up: lerp([0, 1, 0], [0, 0.65, 0.75], k), pole: [0, -0.3, 1] };
  const [footL, footR] = sides(side, back, front);
  return pose({ hip: [0, lerp(0.945, 0.57, k), lerp(0, -0.3, k)], rot: [lerp(2, 8, k), 0, 0], footL, footR, ...arms(gather(k * 0.85)) });
};

const bulgarian = (loaded) => (k) => pose({
  hip: [0, lerp(0.88, 0.6, k), lerp(-0.12, -0.18, k)], rot: [lerp(8, 20, k), 0, 0], neck: [lerp(-4, -10, k), 0, 0],
  footL: { at: [0.11, 0.08, 0.1], toe: [0.15, 0, 1], up: [0, 1, 0], pole: [0.1, 0, 1] },
  footR: { at: [-0.11, 0.54, -0.55], toe: [0, -0.2, -1], up: [0, -1, 0.2], pole: [0, -1, 0.5] },
  ...arms(loaded ? carry([0.08, -0.6, 0.04]) : hang([0.08, -0.6, 0.02])),
});

// Lying on the back with the head towards -z; the arms rest flat on the floor.
const floorArms = (z) => arms({ at: [0.31, 0.022, z + 0.56], dir: [0, 0, 1], palm: [0, -1, 0], pole: [1, 0.1, 0] });
const bridge = (single) => (k) => {
  const y = lerp(0.143, 0.388, k), a = Math.asin((y - 0.126) / 0.47), deg = (a * 180) / Math.PI;
  const plant = { at: [0.12, 0.08, 0.44], toe: [0.1, 0, 1], up: [0, 1, 0], pole: [0.1, 1, 0.2] };
  return pose({
    hip: [0, y, 0], rot: [-90 - deg, 0, 0], neck: [deg * 1.2, 0, 0],
    footL: single ? { rel: [0.02, -0.845, 0.01], toe: [0, 0, 1], up: [0, 1, 0], pole: [0, 0, 1] } : plant, footR: mirror(plant),
    ...floorArms(-0.47 * Math.cos(a)),
  });
};

const pushUp = (high) => (k) => {
  const b = rad(high ? lerp(47.5, 33.4, k) : lerp(15.9, 1, k)), up = [0, Math.sin(b), Math.cos(b)];
  const y = high ? 0.744 : 0.022, z = high ? 1.19 : 1.29, back = high ? -0.065 : -0.02;
  return pose({
    hip: [0, 0.188 + up[1] * 0.87, back + up[2] * 0.87], rot: [90 - (b * 180) / Math.PI, 0, 0], neck: [high ? -8 : -14, 0, 0],
    ...legs({ at: [0.1, 0.188, back], toe: [0, -0.75, 0.66], up: [0, 0.66, 0.75], pole: [0, -1, 0.4] }),
    ...arms({ at: [0.26, y, z], dir: [0, 0, 1], palm: [0, -1, 0], pole: [0.75, 0, -0.65] }),
  });
};

const pike = (k) => pose({
  hip: [0, lerp(0.862, 0.745, k), lerp(0.464, 0.6, k)], rot: [lerp(130, 141, k), 0, 0], neck: [lerp(-8, -22, k), 0, 0],
  ...legs({ at: [0.11, 0.18, 0.02], toe: [0, -0.7, 0.7], up: [0, 0.7, 0.7], pole: [0, 0.3, 1] }),
  ...arms({ at: [0.26, 0.022, 0.95], dir: [0, 0, 1], palm: [0, -1, 0], pole: [0.8, 0, -0.5] }),
});

const plank = (k, side, t) => {
  const b = Math.asin(0.157 / 1.34), breathe = Math.sin(t * 2.2) * 0.004;
  return pose({
    hip: [0, 0.188 + Math.sin(b) * 0.87 + breathe, Math.cos(b) * 0.87], rot: [90 - (b * 180) / Math.PI, 0, 0], neck: [-12, 0, 0],
    ...legs({ at: [0.1, 0.188, 0], toe: [0, -0.75, 0.66], up: [0, 0.66, 0.75], pole: [0, -1, 0.4] }),
    ...arms({ wrist: [0.19, 0.03, Math.cos(b) * 1.34 + 0.27], dir: [-0.15, 0, 1], palm: [0, -1, 0], pole: [0.1, -1, -0.3] }),
  });
};

const sidePlank = (k, side, t) => {
  const b = rad(19.8), y = 0.11 + Math.sin(b) * 0.87 + Math.sin(t * 2.2) * 0.004, x = Math.cos(b) * 0.87;
  const shoulder = x + 0.47 * Math.cos(b) + 0.19 * Math.sin(b);
  return pose({
    hip: [x, y, 0], rot: [0, 0, -70.2],
    footL: { rel: [-0.05, -0.845, 0], toe: [0, 0, 1], up: [0, 1, 0], pole: [0, 0, 1] },
    footR: { rel: [0.05, -0.845, 0], toe: [0, 0, 1], up: [0, 1, 0], pole: [0, 0, 1] },
    handL: { wrist: [shoulder, 0.03, 0.27], dir: [0, 0, 1], palm: [0, -1, 0], pole: [0, -1, -0.1] },
    handR: { rel: [-0.06, -0.59, 0.03], dir: [0, -1, 0], palm: [1, 0, 0], pole: [0, 0, -1] },
  });
};

const lSit = (k, side, t) => pose({
  hip: [0, 0.69 + Math.sin(t * 3) * 0.003, 0], rot: [-5, 0, 0], neck: [4, 0, 0],
  ...legs({ at: [0.1, 0.69, 0.85], toe: [0, 1, 0.15], up: [0, 0.15, -1], pole: [0, 1, 0] }),
  ...arms({ at: [0.27, 0.62, 0], dir: [0, 0, 1], palm: [-1, 0, 0], pole: [0.2, 0, -1], curl: 110 }),
});

const dips = (onChair) => (k) => pose({
  hip: [0, lerp(1.14, 0.96, k), lerp(0, -0.04, k)], rot: [lerp(4, 20, k), 0, 0], neck: [lerp(0, -10, k), 0, 0],
  ...legs(onChair
    ? { at: [0.1, 0.54, 0.56], toe: [0, 0.9, 0.45], up: [0, 0.45, -0.9], pole: [0, 1, 0.3] }
    : { rel: [0.02, -0.62, -0.36], toe: [0, -0.6, 0.8], up: [0, 0.8, 0.6], pole: [0, 0, 1] }),
  ...arms({ at: [0.27, 1.07, 0], dir: [0, 0, 1], palm: [-1, 0, 0], pole: [0.25, 0, -1], curl: 110 }),
});

const grip = (pole) => ({ at: [0.29, 2.215, 0], dir: [0, 1, 0], palm: [0, 0, 1], pole, curl: 115 });
const hangLegs = { rel: [0.01, -0.84, 0.05], toe: [0, -0.7, 0.7], up: [0, 0.7, 0.7], pole: [0, 0, 1] };
const dead = (k, side, t) => pose({
  hip: [0, 1.165, Math.sin(t * 1.4) * 0.012], shrug: [0, -0.015, 0], rot: [0, 0, 0],
  ...legs(hangLegs), ...arms(grip([1, 0, -0.3])),
});
const pull = (k) => pose({
  hip: [0, lerp(1.15, 1.61, k), lerp(0, -0.11, k)], rot: [lerp(0, -9, k), 0, 0], neck: [lerp(0, -10, k), 0, 0],
  ...legs({ ...hangLegs, rel: lerp([0.01, -0.83, -0.05], [0.01, -0.72, -0.34], k) }),
  ...arms(grip(lerp([1, 0, -0.3], [0.9, -0.6, 0.15], k))),
});
const kneeBar = (k) => pose({
  hip: [0, 1.168, lerp(0, 0.06, k)], rot: [lerp(0, -24, k), 0, 0], spine: [lerp(0, 11, k), 0, 0], neck: [lerp(0, 10, k), 0, 0],
  ...legs({ rel: lerp([0.01, -0.84, 0.05], [0.01, -0.3, 0.33], k), toe: [0, -0.6, 0.8], up: [0, 0.8, 0.6], pole: [0, 0.5, 1] }),
  ...arms(grip([1, 0, -0.3])),
});

const kneeFloor = (k) => pose({
  hip: [0, lerp(0.135, 0.19, k), 0], rot: [-90 - 9 * k, 0, 0], neck: [lerp(8, 14, k), 0, 0],
  ...legs({ rel: lerp([0.01, -0.57, 0.12], [0.01, 0.0, 0.39], k), toe: [0, -0.3, 1], up: [0, 1, 0.3], pole: [0, 0.4, 1] }),
  ...floorArms(-0.47),
});

const deadBug = (k, side) => {
  const table90 = { rel: [0.01, -0.43, 0.42], toe: [0, 0, 1], up: [0, 1, 0], pole: [0, 0.2, 1] };
  const reach = { ...table90, rel: lerp(table90.rel, [0.01, -0.83, 0.1], k) };
  const handUp = { rel: [0.02, 0, 0.59], dir: [0, 0, 1], palm: [0, -1, 0], pole: [1, -0.4, 0], soft: 0 };
  const over = { ...handUp, rel: lerp(handUp.rel, [0.02, 0.59, 0.07], k), dir: lerp([0, 0, 1], [0, 1, 0], k), palm: lerp([0, -1, 0], [0, 0, 1], k) };
  const [handL, handR] = sides(side, over, handUp);
  // The opposite leg goes out with the arm.
  const [footL, footR] = sides(side === 'L' ? 'R' : 'L', reach, table90);
  return pose({ hip: [0, 0.137, 0], rot: [-90, 0, 0], neck: [10, 0, 0], handL, handR, footL, footR });
};

const calf = ({ single, bent, loaded }) => (k) => {
  const a = rad(38 * k), s = Math.sin(a), c = Math.cos(a), ay = 0.02 + 0.17 * s + 0.06 * c, az = 0.16 - 0.17 * c;
  const on = (x) => ({ at: [x, ay, az], toe: [0, -s, c], up: [0, c, s], pole: [0.1, 0, 1] });
  return pose({
    hip: [single ? -0.05 : 0, (bent ? 0.84 : 0.945) + (ay - 0.08), az + 0.01], rot: [bent ? 8 : 0, 0, 0],
    footL: single ? { rel: [0.0, -0.62, -0.36], toe: [0, -0.7, 0.7], up: [0, 0.7, 0.7], pole: [0, 0, 1] } : on(0.1), footR: mirror(on(single ? 0.06 : 0.1)),
    ...arms(loaded ? carry([0.08, -0.6, 0.03]) : hang()),
  });
};

const balance = (k, side, t) => {
  const sway = Math.sin(t * 1.7) * 2.2;
  return pose({
    hip: [-0.06, 0.935, 0], rot: [0, 0, sway * 0.6], chest: [0, 0, -sway],
    footL: { rel: [0.0, -0.57, -0.17], toe: [0, -0.5, 0.85], up: [0, 0.85, 0.5], pole: [0, 0, 1] },
    footR: { at: [-0.07, 0.08, 0], toe: [-0.15, 0, 1], up: [0, 1, 0], pole: [0, 0, 1] },
    ...arms(hang([0.27 + sway * 0.006, -0.52, 0.03])),
  });
};

const hinge = (loaded) => (k, side) => pose({
  hip: [-0.04, lerp(0.94, 0.9, k), lerp(0, -0.12, k)], rot: [lerp(2, 76, k), 0, 0], neck: [lerp(0, -22, k), 0, 0],
  footL: { rel: lerp([0.01, -0.81, -0.03], [0.01, -0.845, -0.01], k), toe: [0, 0, 1], up: [0, 1, 0], pole: [0, 0, 1] },
  footR: { at: [-0.09, 0.08, 0], toe: [-0.1, 0, 1], up: [0, 1, 0], pole: [0, 0, 1] },
  ...arms(loaded ? carry([0.02, -0.6, 0.05]) : hang([0.02, -0.6, 0.05])),
});

const row = (k) => {
  const s = lerp(0.41, 0.72, k), g = Math.asin((s - 0.47) / 0.89), deg = (g * 180) / Math.PI;
  return pose({
    hip: [0, 0.47 + Math.sin(g) * 0.42, 0.86 - Math.cos(g) * 0.42], rot: [-90 + deg, 0, 0], neck: [lerp(4, 16, k), 0, 0],
    ...legs({ at: [0.13, 0.08, 0.9], toe: [0.1, 0, 1], up: [0, 1, 0], pole: [0.1, 1, 0] }),
    ...arms({ at: [0.27, 0.95, 0], dir: [0, 1, 0], palm: [-1, 0, 0], curl: 115, pole: [0.8, -0.4, 0.4] }),
  });
};

const lateral = (k) => {
  const a = rad(lerp(7, 86, k)), reach = 0.585;
  return pose({
    ...legs(stand()),
    ...arms({ drop: [Math.sin(a) * reach, -Math.cos(a) * reach, 0.07], curl: 105, dir: [Math.sin(a), -Math.cos(a), 0.05], palm: [-Math.cos(a), -Math.sin(a), 0], pole: [0, 0, -1] }),
  });
};

// ---- Catalogue ----
const reps = (go, goLabel, hold, back, backLabel, rest = 0.5) => ({ go: [go, goLabel], hold, back: [back, backLabel], rest });
const HOLD = { still: true };
const down = reps(2, 'Baja', 0.4, 1.2, 'Sube');

const M = (re, hi, az, el, tempo, move, tip, extra = {}) => ({ re, hi, cam: [az, el], tempo, pose: move, tip, ...extra });
// Effort of each group: the first one leads, the rest of `main` work hard and `help` only assists.
const muscles = (main, help = []) => Object.fromEntries([...main.map((g, i) => [g, i ? 0.8 : 1]), ...help.map((g) => [g, 0.4])]);

const LIST = [
  M(/colgarte/i, muscles(['forearms', 'lats'], ['delts', 'upperback']), 150, 4, HOLD, dead, 'No subas los hombros a las orejas.', { props: () => pullBar }),
  M(/dominadas: intenta/i, muscles(['lats', 'biceps'], ['upperback', 'forearms']), 155, 4, reps(1.4, 'Sube', 0.5, 3, 'Baja lento', 0.6), pull, 'Sin balancearte ni patear para subir.', { props: () => pullBar }),
  M(/dominadas.*bajada/i, muscles(['lats', 'biceps'], ['upperback', 'forearms']), 155, 4, reps(4, 'Baja lento', 0.4, 0.9, 'Vuelve a la silla', 0.6), (k) => pull(1 - k), 'No te dejes caer: frena todo el recorrido.', { props: () => pullBar, thumb: 0.3 }),
  M(/dominadas/i, muscles(['lats', 'biceps'], ['upperback', 'forearms']), 155, 4, reps(1.4, 'Sube', 0.5, 2, 'Baja'), pull, 'Sin balancearte ni patear para subir.', { props: () => pullBar }),
  M(/fondos.*silla/i, muscles(['triceps', 'chest'], ['delts']), 64, 8, down, dips(true), 'No bajes más de 90° en el codo ni encojas los hombros.', { props: () => [...parallel(1.05, 0.3), ...chair(0.62, 1)] }),
  M(/fondos/i, muscles(['triceps', 'chest'], ['delts']), 50, 8, down, dips(false), 'No bajes más de 90° en el codo ni encojas los hombros.', { props: () => parallel(1.05, 0.3) }),
  M(/pica/i, muscles(['delts', 'triceps'], ['upperback']), 68, 12, down, pike, 'La cabeza va hacia delante de las manos, no entre ellas.'),
  M(/flexiones.*elevadas/i, muscles(['chest', 'triceps'], ['delts', 'abs']), 42, 3, down, pushUp(true), 'No dejes caer la cadera; codos a unos 45° del cuerpo.', { props: () => table }),
  M(/flexiones/i, muscles(['chest', 'triceps'], ['delts', 'abs']), 42, 3, down, pushUp(false), 'No dejes caer la cadera; codos a unos 45° del cuerpo.'),
  M(/rodillas al pecho.*acostado/i, muscles(['abs'], ['obliques']), 66, 24, reps(1.4, 'Sube', 0.5, 2, 'Baja'), kneeFloor, 'Sube con el abdomen, sin tomar impulso.'),
  M(/rodillas al pecho/i, muscles(['abs'], ['forearms', 'lats']), 58, 4, reps(1.4, 'Sube', 0.5, 2.2, 'Baja lento'), kneeBar, 'Sin columpiarte: sube lento y baja más lento.', { props: () => pullBar }),
  M(/plancha lateral/i, muscles(['obliques'], ['abs', 'glutes', 'delts']), 14, 10, HOLD, sidePlank, 'Cadera arriba, en línea con hombros y tobillos.'),
  M(/plancha/i, muscles(['abs'], ['glutes', 'delts', 'quads']), 62, -16, HOLD, plank, 'La cadera no se hunde ni se levanta.'),
  M(/sost[eé]n en l/i, muscles(['abs', 'quads'], ['triceps']), 58, 10, HOLD, lSit, 'Si no puedes con las piernas rectas, recoge las rodillas.', { props: () => parallel(0.6, 0.3) }),
  M(/b[uú]lgara.*peso/i, muscles(['quads', 'glutes'], ['hams', 'calves']), 68, 8, down, bulgarian(true), 'El peso va en la pierna de adelante.', { props: (g) => [...chair(-0.69, -1), ...bottles(g)] }),
  M(/b[uú]lgara/i, muscles(['quads', 'glutes'], ['hams', 'calves']), 68, 8, down, bulgarian(false), 'El peso va en la pierna de adelante.', { props: () => chair(-0.69, -1) }),
  M(/sentadilla.*silla/i, muscles(['quads', 'glutes'], ['adductors', 'lowerback']), 48, 8, reps(3, 'Baja', 0.3, 1.2, 'Sube'), squat('aire'), 'Rodillas hacia donde apuntan los pies, talones en el piso.', { props: () => chair(-0.4, -1, 0.43) }),
  M(/sentadilla.*maleta/i, muscles(['quads', 'glutes'], ['adductors', 'lowerback']), 44, 8, reps(3, 'Baja', 0.3, 1.2, 'Sube'), squat('maleta'), 'Rodillas hacia donde apuntan los pies, talones en el piso.', { props: () => suitcase }),
  M(/sentadilla/i, muscles(['quads', 'glutes'], ['adductors', 'lowerback']), 46, 8, down, squat('aire'), 'Rodillas hacia donde apuntan los pies, talones en el piso.'),
  M(/puente.*una pierna/i, muscles(['glutes'], ['hams', 'lowerback']), 66, 16, reps(1.2, 'Sube', 1, 1.6, 'Baja'), bridge(true), 'Sube con los glúteos, sin arquear la espalda baja.'),
  M(/puente/i, muscles(['glutes'], ['hams', 'lowerback']), 66, 16, reps(1.2, 'Sube', 1, 1.6, 'Baja'), bridge(false), 'Sube con los glúteos, sin arquear la espalda baja.'),
  M(/zancada/i, muscles(['quads', 'glutes'], ['hams', 'calves']), 64, 10, reps(1.6, 'Atrás y baja', 0.3, 1.3, 'Sube'), lunge, 'La rodilla de atrás baja recta; tronco erguido.', { alt: true }),
  M(/peso muerto.*con peso/i, muscles(['hams', 'glutes'], ['lowerback']), 70, 8, reps(2.2, 'Baja', 0.3, 1.4, 'Sube'), hinge(true), 'Espalda recta y cadera sin girar.', { props: bottles }),
  M(/peso muerto/i, muscles(['hams', 'glutes'], ['lowerback']), 70, 8, reps(2.2, 'Baja', 0.3, 1.4, 'Sube'), hinge(false), 'Espalda recta y cadera sin girar.'),
  M(/talones con rodillas/i, muscles(['calves']), 122, 6, reps(1, 'Sube', 0.4, 3, 'Baja lento'), calf({ bent: true }), 'Sube hasta el tope y baja controlado.'),
  M(/talones a una pierna con peso/i, muscles(['calves']), 122, 6, reps(1, 'Sube', 0.4, 3, 'Baja lento'), calf({ single: true, loaded: true }), 'Sube hasta el tope y baja controlado.', { props: bottles }),
  M(/talones a una pierna/i, muscles(['calves']), 122, 6, reps(1, 'Sube', 0.4, 3, 'Baja lento'), calf({ single: true }), 'Sube hasta el tope y baja controlado.'),
  M(/talones/i, muscles(['calves']), 122, 6, reps(1, 'Sube', 0.4, 3, 'Baja lento'), calf({}), 'Sube hasta el tope y baja controlado.'),
  M(/equilibrio/i, muscles(['calves', 'glutes'], ['abs']), 128, 6, HOLD, balance, 'Mirada en un punto fijo y rodilla apenas doblada.'),
  M(/bicho muerto/i, muscles(['abs'], ['obliques', 'quads']), 52, 34, reps(1.8, 'Estira', 0.5, 1.4, 'Vuelve'), deadBug, 'Espalda baja pegada al piso todo el tiempo.', { alt: true }),
  M(/remo/i, muscles(['upperback', 'lats'], ['biceps', 'delts']), 64, 18, reps(1.3, 'Sube', 0.6, 1.8, 'Baja'), row, 'Cuerpo como una tabla; junta las escápulas arriba.', { props: () => parallel(0.95, 0.4) }),
  M(/elevaciones laterales/i, muscles(['delts'], ['upperback']), 18, 6, reps(1.2, 'Sube', 0.3, 2, 'Baja lento'), lateral, 'Sin impulso y sin pasar la altura de los hombros.', { props: bottles }),
];

export const moveFor = (name) => LIST.find((m) => m.re.test(name));
