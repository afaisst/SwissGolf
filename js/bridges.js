// SwissGolf – Wooden bridges: plank deck, side beams, piles and a low hand rail (placed by buildBridge in main.js)
'use strict';

const BRIDGE = (() => {
  const TOP = 0.075;            // top of the planks above the bridge origin (onBridge's walking height relies on it)
  const RAIL_TOP = 0.62;        // top of the hand rail above the bridge origin
  const PITCH = 0.15;           // width of one plank, including its joint
  const ROWS = 16, PLANKS = 12; // texture rows: 0–11 deck planks (dark joints, screws), 12–15 plain timber
  const GRAIN = 3.2;            // metres of timber along one texture width

  /* ---------------- wood texture: one board per row, grain running along u ---------------- */
  function woodTexture() {
    const W = 1024, H = 1024, rh = H / ROWS, r = mulberry32(4711);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), im = g.createImageData(W, H), D = im.data;
    for (let row = 0; row < ROWS; row++) {
      const plank = row < PLANKS, tone = r(), seed = row * 37.7, bow = (r() - 0.5) * 26;
      const base = [156 + tone * 24, 110 + tone * 18, 66 + tone * 12];
      const knots = [];
      for (let k = Math.floor(r() * 3.4); k > 0; k--) knots.push([60 + r() * (W - 120), rh * (0.25 + r() * 0.5), 3 + r() * 3.5]);
      for (let y = 0; y < rh; y++) for (let x = 0; x < W; x++) {
        // growth rings: long wavy lines that flow around the knots
        let yy = y + bow * Math.sin(Math.PI * x / W) + (vnoise(x * 0.006 + seed, y * 0.02) - 0.5) * 22, dark = 0;
        for (const [kx, ky, kr] of knots) {
          const dx = (x - kx) / 2.6, dy = y - ky, d = Math.hypot(dx, dy);
          yy += Math.sign(dy) * -kr * 1.6 * Math.exp(-d * d / (kr * kr * 9));
          dark = Math.max(dark, 1 - smoothstep(kr * 0.55, kr * 1.25, d));
        }
        const ring = Math.pow(0.5 + 0.5 * Math.sin(yy * 0.62 + seed), 3);
        const fibre = vnoise(x * 0.035 + seed, y * 1.7 + seed) - 0.5, patch = vnoise(x * 0.012 - seed, y * 0.05 + seed) - 0.5;
        let f = 1 - ring * 0.2 + fibre * 0.22 + patch * 0.16;
        f *= 1 - dark * 0.5;
        const crack = vnoise(x * 0.012 + seed * 3, y * 0.9 + seed); if (crack > 0.9) f *= 1 - (crack - 0.9) * 3.5;   // drying cracks
        if (plank) { const e = Math.min(y, rh - 1 - y); f *= e < 1 ? 0.2 : e < 2 ? 0.5 : e < 4 ? 0.86 : 1; }           // joint and worn edge
        const grey = 0.16 + patch * 0.3, i = ((row * rh + y) * W + x) * 4, lum = (base[0] + base[1] + base[2]) / 3;    // slightly weathered
        for (let k = 0; k < 3; k++) D[i + k] = clamp(lerp(base[k], lum, clamp(grey, 0, 1)) * f, 0, 255);
        D[i + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0);
    // two screws where the plank rests on each side beam (symmetric, so mirrored planks still fit)
    for (let row = 0; row < PLANKS; row++) for (const u of [0.05, 0.95]) for (const v of [0.26, 0.74]) {
      const x = u * W, y = (row + v) * rh;
      g.fillStyle = 'rgba(40,26,16,0.55)'; g.beginPath(); g.ellipse(x, y, 2.6, 3.4, 0, 0, 7); g.fill();
      g.fillStyle = '#6f6a64'; g.beginPath(); g.ellipse(x, y, 1.5, 2.2, 0, 0, 7); g.fill();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
    return t;
  }
  let mat = null;
  function material() {
    if (!mat) { const t = woodTexture(); mat = new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 0.6, vertexColors: true, roughness: 0.82, metalness: 0 }); }
    return mat;
  }

  /* ---------------- all timber of a bridge goes into one mesh ---------------- */
  function builder() {
    const pos = [], nor = [], uv = [], col = [], idx = [];
    // p: four corners, counter-clockwise from outside; t: their [u, v]
    function quad(p, t, tint) {
      const a = p[0], b = p[1], d = p[3], o = pos.length / 3;
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
      for (let i = 0; i < 4; i++) { pos.push(...p[i]); nor.push(nx / l, ny / l, nz / l); uv.push(...t[i]); col.push(...tint); }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const rowV = (row, f) => 1 - (row + f) / ROWS;
    // straight timber with a cross-section `prof` (counter-clockwise seen from +axis), running from a to b along x, y or z
    function timber(axis, prof, a, b, row, u0, tint, endTint) {
      const at = (q, t) => axis === 'z' ? [q[0], q[1], t] : axis === 'x' ? [t, q[0], q[1]] : [q[1], t, q[0]];
      const n = prof.length, per = prof.map((q, i) => Math.hypot(prof[(i + 1) % n][0] - q[0], prof[(i + 1) % n][1] - q[1]));
      let f = 0.06;
      for (let i = 0; i < n; i++) {
        const q = prof[i], q2 = prof[(i + 1) % n], h = Math.min(0.88, per[i] / PITCH);
        if (f + h > 0.95) f = 0.06;
        const u1 = u0 + (b - a) / GRAIN, v0 = rowV(row, f), v1 = rowV(row, f + h); f += h;
        quad([at(q, a), at(q2, a), at(q2, b), at(q, b)], [[u0, v0], [u0, v1], [u1, v1], [u1, v0]], tint);
      }
      // end grain (the profiles are convex: a fan of quads is enough)
      const e = q => [u0 + q[0] * 0.05, rowV(row, 0.5 + clamp(q[1] - prof[0][1], -0.05, 0.05) * 6)], et = endTint || tint.map(c => c * 0.72);
      for (let i = 1; i < n - 1; i += 2) {
        const f4 = [prof[0], prof[i], prof[i + 1], prof[(i + 2) % n]];
        quad(f4.map(q => at(q, b)), f4.map(e), et);
        const r4 = [f4[0], f4[3], f4[2], f4[1]]; quad([r4[1], r4[2], r4[3], r4[0]].map(q => at(q, a)), [r4[1], r4[2], r4[3], r4[0]].map(e), et);
      }
    }
    return { quad, timber, rowV, mesh() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
      const m = new THREE.Mesh(g, material()); m.castShadow = m.receiveShadow = true; return m;
    } };
  }
  const rect = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const chamfer = (x0, x1, y0, y1, c) => [[x0, y0], [x1, y0], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c]];   // bevelled top edges

  // one straight span: w wide (x), len long (z), origin in the middle of the deck; seed keeps the look of each bridge fixed
  function model(w, len, seed) {
    const B = builder(), r = mulberry32(seed), hw = w / 2, hl = len / 2;
    const tone = () => { const k = 0.86 + r() * 0.2, warm = (r() - 0.5) * 0.07; return [k * (1 + warm), k, k * (1 - warm)]; };
    const plain = () => PLANKS + Math.floor(r() * (ROWS - PLANKS));

    // deck: planks laid across, each with its own board, tone, length and a hair of height difference
    const n = Math.round(len / PITCH), p = len / n;
    let last = -1;
    for (let i = 0; i < n; i++) {
      let row = Math.floor(r() * PLANKS); if (row === last) row = (row + 1) % PLANKS; last = row;
      const z0 = -hl + i * p, z1 = z0 + p, y1 = TOP - r() * 0.003, y0 = y1 - 0.045, x0 = -hw - 0.05 - r() * 0.018, x1 = hw + 0.05 + r() * 0.018;
      const fl = r() < 0.5, a = fl ? 1 : 0, b = 1 - a, t = tone(), v0 = B.rowV(row, 0), v1 = B.rowV(row, 1), g = 0.004;
      B.quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [[a, v1], [b, v1], [b, v0], [a, v0]], t);
      const et = t.map(c => c * 0.8), vm = B.rowV(row, 0.2), vn = B.rowV(row, 0.8);
      B.quad([[x1, y0, z1 - g], [x1, y0, z0 + g], [x1, y1, z0 + g], [x1, y1, z1 - g]], [[0.2, vm], [0.2, vn], [0.22, vn], [0.22, vm]], et);
      B.quad([[x0, y0, z0 + g], [x0, y0, z1 - g], [x0, y1, z1 - g], [x0, y1, z0 + g]], [[0.2, vm], [0.2, vn], [0.22, vn], [0.22, vm]], et);
      if (i === 0) B.quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [[0, vm], [1, vm], [1, vn], [0, vn]], et);
      if (i === n - 1) B.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [[0, vm], [1, vm], [1, vn], [0, vn]], et);
    }
    const under = TOP - 0.048, dark = [0.62, 0.6, 0.58];
    B.quad([[-hw, under, -hl], [hw, under, -hl], [hw, under, hl], [-hw, under, hl]], [[0, B.rowV(13, 0.1)], [1, B.rowV(13, 0.1)], [1, B.rowV(13, 0.9)], [0, B.rowV(13, 0.9)]], [0.3, 0.28, 0.26]);

    // a beam across each end, set into the bank: no view of the water under the first plank
    for (const e of [-1, 1]) B.timber('x', rect(under - 0.6, under, e * (hl - 0.09) - 0.07, e * (hl - 0.09) + 0.07), -hw + 0.07, hw - 0.07, plain(), r(), [0.78, 0.75, 0.72]);

    const nBay = Math.max(1, Math.round((len - 0.4) / 2.1)), postZ = k => -hl + 0.2 + k * (len - 0.4) / nBay;
    for (const side of [-1, 1]) {
      const c = side * hw, box = (o, h, y0, y1) => rect(c + o - h, c + o + h, y0, y1);
      // side beam under the planks
      B.timber('z', rect(c - 0.07, c + 0.07, under - 0.22, under), -hl + 0.02, hl - 0.02, plain(), r(), [0.78, 0.75, 0.72]);
      // posts stand on the deck edge; the end posts are heavier, a little taller and pointed
      for (let k = 0; k <= nBay; k++) {
        const end = k === 0 || k === nBay, h = end ? 0.07 : 0.05, z = postZ(k), y1 = end ? RAIL_TOP + 0.05 : RAIL_TOP - 0.045, t = tone(), row = plain(), u = r();
        B.timber('y', rect(z - h, z + h, c - h, c + h), TOP - 0.01, y1, row, u, t);
        if (end) {
          const a = [c, y1 + 0.045, z], q = [[c - h, y1, z + h], [c + h, y1, z + h], [c + h, y1, z - h], [c - h, y1, z - h]];
          for (let i = 0; i < 4; i++) B.quad([q[i], q[(i + 1) % 4], a, a], [[u, B.rowV(row, 0.1)], [u, B.rowV(row, 0.9)], [u + 0.03, B.rowV(row, 0.5)], [u + 0.03, B.rowV(row, 0.5)]], t);
        }
        // every second post continues below as a pile, joined to its partner by a cross beam
        if (!end && k % 2 === 0 || nBay === 2 && k === 1) {
          B.timber('y', rect(z - 0.09, z + 0.09, c - side * 0.2 - 0.09, c - side * 0.2 + 0.09), -2.4, under - 0.2, plain(), r(), dark);
          if (side > 0) B.timber('x', rect(under - 0.36, under - 0.22, z - 0.07, z + 0.07), -hw - 0.05, hw + 0.05, plain(), r(), dark);
        }
      }
      // hand rail: a flat board with bevelled edges on top of the posts, and a slimmer rail half-way up
      const rz = postZ(0) + 0.07;
      B.timber('z', chamfer(c - 0.075, c + 0.075, RAIL_TOP - 0.045, RAIL_TOP, 0.012), -Math.abs(rz), Math.abs(rz), plain(), r(), [1.04, 1.02, 1]);
      B.timber('z', rect(c - 0.02, c + 0.02, 0.29, 0.38), -Math.abs(rz), Math.abs(rz), plain(), r(), tone());
    }
    return B.mesh();
  }
  return { model };
})();

/* ---------- where the bridges go, and how the paths meet them ---------- */
function planBridges() {
  const runs = [];
  // walk along every path from OpenStreetMap and put a wooden bridge over each stretch that crosses water
  for (const f of FEAT.paths.concat(FEAT.roads)) {
    const P = f.pts, samples = [];
    for (let i = 0; i < P.length - 1; i++) {
      const L = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
      for (let d = 0; d < L; d += 0.5) { const t = d / L; samples.push([lerp(P[i][0], P[i + 1][0], t), lerp(P[i][1], P[i + 1][1], t), i]); }
    }
    let run = null;
    // one bridge per water crossing; it follows the path: a curved crossing is split into straight spans
    const flush = () => {
      if (!run || run.length < 2) { run = null; return; }
      // extend the crossing 3.5 m along the path on both sides, so the bridge lands on dry ground
      const first = run[0], last = run[run.length - 1];
      const i0 = samples.indexOf(first), i1 = samples.indexOf(last);
      let j0 = Math.max(0, i0 - 7), j1 = Math.min(samples.length - 1, i1 + 7);
      const ground = q => heightRaw(q[0], q[1], false);
      const deckH = Math.max(ground(samples[j0]), ground(samples[j1]), waterLevel((first[0] + last[0]) / 2, (first[1] + last[1]) / 2) + 0.5) - 0.1;
      // make it longer until both ends rest on the bank: further along the path, then straight on past its end
      while (j0 > 0 && i0 - j0 < 40 && ground(samples[j0]) < deckH - 0.12) j0--;
      while (j1 < samples.length - 1 && j1 - i1 < 40 && ground(samples[j1]) < deckH - 0.12) j1++;
      const pts = samples.slice(j0, j1 + 1);
      const reachBank = (end, prev, add) => {
        const dx = end[0] - prev[0], ds = end[1] - prev[1], l = Math.hypot(dx, ds) || 1;
        for (let k = 1, q = end; k <= 24 && ground(q) < deckH - 0.12; k++) { q = [end[0] + dx / l * 0.5 * k, end[1] + ds / l * 0.5 * k, end[2]]; add(q); }
      };
      if (pts.length >= 2) { reachBank(pts[0], pts[1], q => pts.unshift(q)); reachBank(pts[pts.length - 1], pts[pts.length - 2], q => pts.push(q)); }
      // split into straight spans wherever the path turns by more than ~8°
      const spans = []; let a = 0;
      const head = (i, j) => Math.atan2(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]);
      for (let k = 2; k < pts.length; k++) {
        const h0 = head(a, a + 1), h1 = head(k - 1, k);
        let dh = Math.abs(h1 - h0); if (dh > Math.PI) dh = 2 * Math.PI - dh;
        if (dh > 0.14 && k - 1 - a >= 2) { spans.push([a, k - 1]); a = k - 1; }
      }
      spans.push([a, pts.length - 1]);
      const w = Math.max(2.4, f.w + 0.4);
      for (const [i, j] of spans) {
        const A = pts[i], Bp = pts[j], dx = Bp[0] - A[0], ds = Bp[1] - A[1];
        const len = Math.hypot(dx, ds) + 0.4, ang = Math.atan2(dx, ds), x = (A[0] + Bp[0]) / 2, bs = (A[1] + Bp[1]) / 2;  // +0.4: spans overlap at the joints
        bridges.push({ x, s: bs, ang, len, w, h: deckH + 0.08, ends: [ground(A) - deckH, ground(Bp) - deckH] });
      }
      const bFirst = bridges[bridges.length - spans.length], bLast = bridges[bridges.length - 1];
      runs.push({ f, ends: [bridgeEnd(bFirst, -1), bridgeEnd(bLast, 1)] });
      run = null;
    };
    for (const p of samples) { if (waterDist(p[0], p[1]) < 0.6) (run = run || []).push(p); else flush(); }
    flush();
  }
  for (const r of runs) if (runs.filter(q => q.f === r.f).length === 1) alignPaths(r);
  if (!runs.length) return;
  rasterize();                                                      // the paths have moved: redraw the surface map
  for (const t of FEAT.tees) if (t.t.made) fillPoly(t.pts, i => { CLS[i] = S_TEE; });
}
// the middle of a deck's outer edge and the direction leading off the bridge there
function bridgeEnd(b, side) {
  const dx = Math.sin(b.ang) * side, ds = Math.cos(b.ang) * side, l = b.len / 2;
  return { x: b.x + dx * l, s: b.s + ds * l, dx, ds, w: b.w, h: b.h };
}
// The mapped paths often reach a bridge at an angle or beside its middle. Lead them off the deck straight and centred,
// then in a smooth curve back to the mapped line. The path that carries the bridge ends at the deck on both sides.
const APPROACH = { R: 9, straight: 1.6, list: [] };
function alignPaths({ f, ends }) {
  const all = FEAT.paths.concat(FEAT.roads), home = FEAT.roads.includes(f) ? FEAT.roads : FEAT.paths, own = f.pts;
  const same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.3;
  ends.forEach((e, k) => {
    const off = p => (p[0] - e.x) * e.dx + (p[1] - e.s) * e.ds;     // how far beyond the deck
    // the mapped line from the bridge outwards: the rest of the bridge's own path, then the path joined to its end
    const node = k ? own[own.length - 1] : own[0];
    const next = all.find(g => g !== f && (same(g.pts[0], node) || same(g.pts[g.pts.length - 1], node)));
    const rest = (k ? own.slice() : own.slice().reverse());
    let line = [];
    for (let i = rest.length - 1; i >= 0 && off(rest[i]) > 0; i--) line.unshift(rest[i]);
    if (next) line = line.concat((same(next.pts[0], node) ? next.pts.slice() : next.pts.slice().reverse()).slice(line.length ? 1 : 0));
    // follow it until it is R away from the deck, or to the first junction with another path
    let i = 0, p = null;
    for (; i < line.length && !p; i++) {
      const q = line[i], a = i ? line[i - 1] : [e.x, e.s], L = Math.hypot(q[0] - a[0], q[1] - a[1]);
      for (let d = 0; d <= L; d += 0.25) { const c = [lerp(a[0], q[0], L ? d / L : 0), lerp(a[1], q[1], L ? d / L : 0)]; if (Math.hypot(c[0] - e.x, c[1] - e.s) >= APPROACH.R) { p = c; break; } }
      if (!p && !same(q, node) && all.some(g => g !== f && g !== next && g.pts.some(o => same(o, q)))) p = q;
      if (p) break;
    }
    const at = d => [e.x + e.dx * d, e.s + e.ds * d];
    let pts;
    if (!p) pts = [at(0), at(Math.max(3, line.length ? off(line[line.length - 1]) : 0))];   // a short dead end: straight on
    else {
      const tail = line.slice(i).filter(q => !same(q, p)), a = at(APPROACH.straight), t = tail[0] || p, b0 = tail[0] ? p : line[i - 1] || a;
      const tl = Math.hypot(t[0] - b0[0], t[1] - b0[1]) || 1, h = Math.hypot(p[0] - a[0], p[1] - a[1]) * 0.4;
      const c1 = [a[0] + e.dx * h, a[1] + e.ds * h], c2 = [p[0] - (t[0] - b0[0]) / tl * h, p[1] - (t[1] - b0[1]) / tl * h];
      pts = [at(0)];
      for (let n = 0; n <= 14; n++) { const u = n / 14, v = 1 - u; pts.push([0, 1].map(c => v * v * v * a[c] + 3 * v * v * u * c1[c] + 3 * v * u * u * c2[c] + u * u * u * p[c])); }
      pts.push(...tail);
    }
    const g = next || { t: f.t, w: f.w };
    if (!next) home.push(g);
    g.pts = pts; g.bb = bbox(pts, g.w);
    (g.flare = g.flare || []).push({ x: e.x, s: e.s, w: e.w - 0.4 });  // as wide as the deck where it starts
    APPROACH.list.push(e);
  });
  f.deck = true; f.pts = [[ends[0].x, ends[0].s], [ends[1].x, ends[1].s]]; f.bb = bbox(f.pts, f.w);
}
// the ground at a bridge end is levelled so that the gravel comes up flush with the planks (used by heightRaw)
function bridgeApproach(x, s, h) {
  for (const e of APPROACH.list) {
    const dx = x - e.x, ds = s - e.s, a = dx * e.dx + ds * e.ds, c = Math.abs(dx * e.ds - ds * e.dx);
    if (a < -2.5 || a > 5 || c > e.w / 2 + 2.6) continue;
    const k = smoothstep(-2.5, -1.2, a) * (1 - smoothstep(1, 5, a)) * (1 - smoothstep(e.w / 2 + 0.8, e.w / 2 + 2.6, c));
    h = lerp(h, e.h - 0.09, k);                                     // gravel lies 7 cm above the ground (paths.js)
  }
  return h;
}
