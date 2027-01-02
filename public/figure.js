// Draws the anatomical figure with plain WebGL. One canvas is shared by the thumbnails and the big view.
import { ARM_DIR, FIRST, GROUPS, WR, add, mul, restGrip, solve } from './anatomy.js';

// Each vertex belongs to up to three groups, so colours meet in a clean line instead of following the triangles.
const VERT = `
attribute vec3 aPos, aNorm, aGroup; attribute vec2 aBone, aShare; attribute float aWeight, aCrease, aShade, aFiber;
uniform mat4 uB[48], uVP; uniform vec4 uTint[21]; uniform vec3 uLight; uniform float uMode;
varying vec3 vN, vP, vBase; varying vec2 vOn; varying float vCrease, vShade, vFiber;
void main() {
  mat4 m = uB[int(aBone.x)] * aWeight + uB[int(aBone.y)] * (1. - aWeight);
  vec4 p = m * vec4(aPos, 1.);
  vN = mat3(m[0].xyz, m[1].xyz, m[2].xyz) * aNorm;
  vec4 a = uTint[int(aGroup.x)], b = uTint[int(aGroup.y)], c = uTint[int(aGroup.z)];
  vec3 w = vec3(aShare, 1. - aShare.x - aShare.y), on = vec3(a.w, b.w, c.w);
  vBase = a.rgb * w.x + b.rgb * w.y + c.rgb * w.z;
  vOn = vec2(dot(w, on), dot(w, step(.1, on)));
  vCrease = aCrease; vShade = aShade; vFiber = aFiber;
  if (uMode > 1.5) { p.xyz -= uLight * max(p.y, 0.) / uLight.y; p.y = .002; }
  vP = p.xyz;
  gl_Position = uVP * p;
}`;
const FRAG = `
#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform float uMode, uGlow; uniform vec3 uEye, uKey;
varying vec3 vN, vP, vBase; varying vec2 vOn; varying float vCrease, vShade, vFiber;
// Effort to orange: pale peach when it only helps, strong orange when it does the work.
vec3 heat(float e) { return e < .6 ? mix(vec3(1., .83, .62), vec3(1., .63, .28), smoothstep(.2, .6, e)) : mix(vec3(1., .63, .28), vec3(.99, .44, .09), smoothstep(.6, 1., e)); }
void main() {
  if (uMode > 1.5) { gl_FragColor = vec4(0., 0., 0., .38); return; }
  vec3 n = normalize(vN), v = normalize(uEye - vP), h = normalize(uKey + v), base = vec3(.235, .24, .27);
  float shine = .3, shade = 1.;
  if (uMode < .5) {
    base = mix(vBase, heat(vOn.x / max(vOn.y, .01) * uGlow), smoothstep(.45, .55, vOn.y));
    // Muscle fibres: grooves along each muscle, deeper on the ones that work.
    // Up close they are fine; when the figure is small they turn into fewer, thicker ones, so they can still be seen.
    float on = smoothstep(.45, .55, vOn.y), thin = fwidth(vFiber), real = step(.0001, thin) * mix(.6, 1., on);
    float fine = clamp(1.6 - thin * 18. * .9, 0., 1.) * real, thick = clamp(1.7 - thin * 8. * .7, 0., 1.) * real - fine * 1.3;
    vec2 wave = vFiber * vec2(18., 8.), deep = vec2(fine, max(thick, 0.));
    vec3 px = dFdx(vP), py = dFdy(vP), r1 = cross(py, n), r2 = cross(n, px);
    float area = dot(px, r1), bump = dot(cos(wave) * vec2(18. * .00017, 8. * .0007), deep);
    n = normalize(abs(area) * n - sign(area) * bump * (dFdx(vFiber) * r1 + dFdy(vFiber) * r2));
    base *= 1. - mix(.055, .11, on) * dot(.5 - .5 * sin(wave), deep * vec2(1., 1.4));
    // The line between two muscles: about a pixel wide at any size. Only a hint on the body, clearer on the muscles that work.
    // A triangle with all three corners on a border has no slope: it stays clean instead of turning into a stain.
    float slope = fwidth(vCrease), w = clamp(slope * 1.6, .35, 1.);
    base *= 1. - mix(.1, .4, smoothstep(.45, .55, vOn.y)) * smoothstep(1. - w, 1., vCrease) * min(1., .6 / w) * step(.0005, slope);
    shine = .05; shade = vShade;
  }
  float key = max(dot(n, uKey), 0.), wrap = max(dot(n, uKey) * .5 + .5, 0.);
  float sky = n.y * .5 + .5, rim = pow(1. - max(dot(n, v), 0.), 3.);
  // White needs more light from around and less from the lamp, or it burns out on one side and turns grey on the other.
  vec3 lit = uMode < .5 ? vec3(.20, .27, .50) : vec3(.16, .30, .68);
  vec3 c = base * ((lit.x + .24 * sky + lit.y * wrap * wrap) * shade + lit.z * key * mix(1., shade, .5));
  c += shine * pow(max(dot(n, h), 0.), 24.) * shade;
  c += rim * (uMode < .5 ? vec3(.03) : vec3(.20, .21, .34)) * (.4 + .6 * sky) * shade;
  gl_FragColor = vec4(pow(c, vec3(.92)), 1.);
}`;
const FLOOR_V = 'attribute vec2 aXY; uniform mat4 uVP; uniform vec3 uAt; varying vec2 vXY; void main(){ vXY = aXY; gl_Position = uVP * vec4(uAt.x + aXY.x * uAt.z, 0., uAt.y + aXY.y * uAt.z, 1.); }';
const FLOOR_F = 'precision mediump float; varying vec2 vXY; void main(){ float r = length(vXY), a = smoothstep(1., .25, r) * .5; gl_FragColor = vec4(vec3(.34, .34, .40) * a, a); }';

// ---- Small matrix helpers ----
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const FOV = Math.tan((15 * Math.PI) / 180);
const times = (a, b) => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};

// ---- Objects around the body ----
function propMesh(list) {
  const pos = [], nrm = [], bone = [], idx = [];
  const quad = (p, n, b) => { const s = pos.length / 3; p.forEach((v, i) => { pos.push(...v); nrm.push(...(n[i] || n[0])); bone.push(b, b); }); idx.push(s, s + 1, s + 2, s, s + 2, s + 3); };
  for (const o of list) {
    if (o.box) {
      const [c, s] = o.box;
      for (let a = 0; a < 3; a++) for (const d of [-1, 1]) {
        const u = (a + 1) % 3, w = (a + 2) % 3, n = [0, 0, 0]; n[a] = d;
        quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const p = [...c]; p[a] += (d * s[a]) / 2; p[u] += (i * s[u]) / 2; p[w] += (j * s[w]) / 2; return p; }), [n], o.bone);
      }
    } else {
      const [a, b, r] = o.rod, ax = norm(sub(b, a)), u = norm(cross(ax, Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), w = cross(ax, u), N = 14;
      const ring = (i) => { const t = (i / N) * Math.PI * 2; return u.map((v, k) => v * Math.cos(t) + w[k] * Math.sin(t)); };
      const at = (p, n) => p.map((v, k) => v + n[k] * r);
      for (let i = 0; i < N; i++) {
        const n0 = ring(i), n1 = ring(i + 1);
        quad([at(a, n0), at(a, n1), at(b, n1), at(b, n0)], [n0, n1, n1, n0], o.bone);
        quad([a, at(a, n1), at(a, n0), a], [ax.map((v) => -v)], o.bone);
        quad([b, at(b, n0), at(b, n1), b], [ax], o.bone);
      }
    }
  }
  const count = pos.length / 3, zero = new Float32Array(count);
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), bone: new Float32Array(bone), weight: new Float32Array(count).fill(1), group: new Float32Array(count * 3), share: new Float32Array(count * 2), crease: zero, shade: zero, fiber: zero, idx: new Uint16Array(idx) };
}

// ---- The shared canvas ----
const TINT = { muscle: [0.85, 0.845, 0.835], fill: [0.85, 0.845, 0.835], neck: [0.85, 0.845, 0.835], tendon: [0.855, 0.85, 0.84], skin: [0.855, 0.85, 0.84] };
let stage;
const ATTRS = [['aPos', 'pos', 3], ['aNorm', 'nrm', 3], ['aBone', 'bone', 2], ['aWeight', 'weight', 1], ['aGroup', 'group', 3], ['aShare', 'share', 2], ['aCrease', 'crease', 1], ['aShade', 'shade', 1], ['aFiber', 'fiber', 1]];

function makeStage(mesh) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, stencil: true, premultipliedAlpha: true });
  if (!gl) return null;
  let main, floor, disc, body, props = new Map();
  const program = (v, f) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || 'shader');
    const u = {};
    return { p, a: (n) => gl.getAttribLocation(p, n), u: (n) => (u[n] === undefined ? (u[n] = gl.getUniformLocation(p, n)) : u[n]) };
  };
  const upload = (m) => {
    const buf = (type, data) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, data, gl.STATIC_DRAW); return b; };
    return { n: m.idx.length, idx: buf(gl.ELEMENT_ARRAY_BUFFER, m.idx), at: ATTRS.map(([, k]) => buf(gl.ARRAY_BUFFER, m[k])) };
  };
  const setup = () => {
    gl.getExtension('OES_standard_derivatives');
    main = program(VERT, FRAG); floor = program(FLOOR_V, FLOOR_F);
    disc = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, disc); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    body = upload(mesh); props = new Map();
  };
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', setup);
  setup();

  const draw = (m) => {
    ATTRS.forEach(([name, , size], i) => { const l = main.a(name); if (l < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, m.at[i]); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.idx);
    gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
  };

  return {
    canvas,
    render(move, { k, side = 'L', t = 0, az, size, glow = 1 }) {
      if (gl.isContextLost()) return;
      if (canvas.width !== size) canvas.width = canvas.height = size;
      const { mats } = solve(move.pose(k, side, t)), cam = camera(move, az);
      if (!props.has(move)) props.set(move, move.props ? upload(propMesh(move.props(restGrip))) : null);
      const extra = props.get(move);

      gl.viewport(0, 0, size, size);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(floor.p);
      gl.uniformMatrix4fv(floor.u('uVP'), false, cam.vp);
      gl.uniform3f(floor.u('uAt'), cam.at[0], cam.at[2], cam.spread);
      for (let i = 0; i < ATTRS.length; i++) gl.disableVertexAttribArray(i);
      gl.bindBuffer(gl.ARRAY_BUFFER, disc);
      const xy = floor.a('aXY'); gl.enableVertexAttribArray(xy); gl.vertexAttribPointer(xy, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disableVertexAttribArray(xy);

      gl.useProgram(main.p);
      gl.uniformMatrix4fv(main.u('uVP'), false, cam.vp);
      gl.uniformMatrix4fv(main.u('uB[0]'), false, mats);
      gl.uniform4fv(main.u('uTint[0]'), GROUPS.flatMap((g) => [...(TINT[g] || TINT.muscle), move.hi[g] || 0]));
      gl.uniform1f(main.u('uGlow'), glow);
      gl.uniform3fv(main.u('uEye'), cam.eye);
      gl.uniform3fv(main.u('uKey'), cam.key);
      gl.uniform3fv(main.u('uLight'), norm([cam.key[0] * 0.35, 1, cam.key[2] * 0.35]));
      // Shadow: the stencil keeps overlapping limbs from getting darker.
      gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(main.u('uMode'), 2);
      draw(body); if (extra) draw(extra);
      gl.disable(gl.STENCIL_TEST);
      gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      gl.uniform1f(main.u('uMode'), 0); draw(body);
      if (extra) { gl.uniform1f(main.u('uMode'), 1); draw(extra); }
    },
  };
}

// Frames every pose of the movement, so the camera stays still while the body moves.
const TIP = add(WR, mul(ARM_DIR, 0.18)), frames = new WeakMap();
function camera(move, az) {
  if (!frames.has(move)) {
    const pts = [];
    for (const side of move.alt ? ['L', 'R'] : ['L']) for (const k of move.tempo.still ? [0] : [0, 0.5, 1]) {
      const s = solve(move.pose(k, side, 0)), j = s.joints;
      for (const i of [0, 2, 5, 6, 8, 9, 12, 15]) pts.push([...j[i], 0.1]);
      pts.push([...s.move(4, [0, 1.66, 0.02]), 0.13]);
      for (const [i, x] of [[7, 1], [10, -1]]) pts.push([...j[i], 0.06], [...s.move(i, [x * TIP[0], TIP[1], TIP[2]]), 0.04]);
      for (const [i, x] of [[13, 1], [16, -1]]) pts.push([...j[i], 0.08], [...s.move(i, [x * 0.13, 0.04, 0.17]), 0.05]);
    }
    for (const o of (move.props ? move.props(restGrip) : [])) if (o.bone === 17 && o.box) for (const d of [-1, 1]) pts.push([o.box[0][0] + (d * o.box[1][0]) / 2, o.box[0][1], o.box[0][2], 0.05]);
    frames.set(move, pts);
  }
  const pts = frames.get(move), a = ((az ?? move.cam[0]) * Math.PI) / 180, e = (move.cam[1] * Math.PI) / 180;
  const back = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], right = [Math.cos(a), 0, -Math.sin(a)], up = cross(back, right);
  const lo = [9, 9], hi = [-9, -9];
  for (const p of pts) [right, up].forEach((axis, i) => { const v = dot(p, axis); lo[i] = Math.min(lo[i], v - p[3]); hi[i] = Math.max(hi[i], v + p[3]); });
  const cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2;
  let mz = 0; for (const p of pts) mz += dot(p, back) / pts.length;
  const at = [0, 1, 2].map((i) => right[i] * cx + up[i] * cy + back[i] * mz);
  let d = 1;
  for (const p of pts) { const q = sub(p, at); for (const axis of [right, up]) d = Math.max(d, (Math.abs(dot(q, axis)) + p[3]) / FOV + dot(q, back)); }
  d *= 1.03;
  const eye = at.map((v, i) => v + back[i] * d), near = 0.3, far = d + 5;
  const view = new Float32Array([right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0, -dot(right, eye), -dot(up, eye), -dot(back, eye), 1]);
  const proj = new Float32Array([1 / FOV, 0, 0, 0, 0, 1 / FOV, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
  const key = norm([right[0] * -0.5 + back[0] * 0.62, 0.78, right[2] * -0.5 + back[2] * 0.62]);
  return { vp: times(proj, view), eye, at, key, spread: Math.max(hi[0] - lo[0], hi[1] - lo[1]) * 0.75 };
}

// ---- Loading ----
// body.bin has the left half of the figure, compressed (see tools/body.mjs). The right half is its mirror.
export async function openBody(stream) {
  const raw = await new Response(stream.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const [n, middle, corners] = new Uint32Array(raw, 0, 3), total = 2 * n - middle;
  let at = 12;
  const take = (Type, size) => { const a = new Type(raw, at, size); at += a.byteLength; return a; };
  const both = (Type, size, data, turn) => {
    const out = new Type(total * size);
    for (let v = 0; v < n; v++) for (let c = 0; c < size; c++) {
      const x = data[v * size + c];
      out[v * size + c] = turn(x, c, 1);
      if (v >= middle) out[(n + v - middle) * size + c] = turn(x, c, -1);
    }
    return out;
  };
  const MIRROR = [0, 1, 2, 3, 4, 8, 9, 10, 5, 6, 7, 14, 15, 16, 11, 12, 13, 17], plain = (k) => (x) => x * k;
  const pos = both(Float32Array, 3, take(Int16Array, n * 3), (x, c, s) => (c ? x : x * s) / 16000);
  const steps = take(Int16Array, corners), idx = new Uint16Array(corners * 2);
  for (let i = 0, last = 0; i < corners; i++) idx[i] = last = (last + steps[i]) & 65535;
  for (let i = 0; i < corners; i += 3) [0, 2, 1].forEach((e, c) => { const v = idx[i + e]; idx[corners + i + c] = v < middle ? v : n + v - middle; });
  return {
    pos, idx,
    nrm: both(Float32Array, 3, take(Int8Array, n * 3), (x, c, s) => (c ? x : x * s) / 127),
    group: both(Float32Array, 3, take(Uint8Array, n * 3), plain(1)),
    bone: both(Float32Array, 2, take(Uint8Array, n * 2), (x, c, s) => (s > 0 ? x : x > 17 ? x + FIRST.R - FIRST.L : MIRROR[x])),
    weight: both(Float32Array, 1, take(Uint8Array, n), plain(1 / 255)),
    share: both(Float32Array, 2, take(Uint8Array, n * 2), plain(1 / 255)),
    crease: both(Float32Array, 1, take(Uint8Array, n), plain(1 / 255)),
    shade: both(Float32Array, 1, take(Uint8Array, n), plain(1 / 255)),
    fiber: both(Float32Array, 1, take(Int8Array, n), plain(Math.PI / 127)),
  };
}
let loading;
export function ready() {
  loading ||= fetch('./body.bin').then((r) => openBody(r.body)).then((mesh) => (stage = makeStage(mesh))).catch(() => { loading = null; return null; });
  return loading;
}

// ---- Timeline ----
const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)));
export function moment(move, t) {
  const T = move.tempo;
  if (T.still) return { k: 0, side: 'L', t, label: 'Aguanta', glow: 0.86 + 0.14 * Math.sin(t * 2.2) };
  const total = T.go[0] + T.hold + T.back[0] + T.rest, n = Math.floor(t / total), side = move.alt && n % 2 ? 'R' : 'L';
  let x = t - n * total;
  if (x < T.go[0]) return { k: ease(x / T.go[0]), side, t, label: T.go[1], secs: T.go[0], glow: 0.6 + 0.4 * ease(x / T.go[0]) };
  x -= T.go[0];
  if (x < T.hold) return { k: 1, side, t, label: T.go[1], secs: T.go[0], glow: 1 };
  x -= T.hold;
  if (x < T.back[0]) return { k: 1 - ease(x / T.back[0]), side, t, label: T.back[1], secs: T.back[0], glow: 1 - 0.4 * ease(x / T.back[0]) };
  return { k: 0, side, t, label: T.back[1], secs: T.back[0], glow: 0.6 };
}

// ---- Still pictures for the list ----
const shots = new Map();
let queue = Promise.resolve();
export function shot(move, size = 168) {
  if (!shots.has(move)) {
    shots.set(move, (queue = queue.then(ready).then((s) => new Promise((done) => requestAnimationFrame(() => {
      if (!s || s.canvas.isConnected) { shots.delete(move); return done(''); }
      s.render(move, { k: move.thumb ?? 0.85, size });
      done(s.canvas.toDataURL());
    })))));
  }
  return shots.get(move);
}
