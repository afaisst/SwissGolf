// SwissGolf – simple Swiss buildings on the OpenStreetMap footprints that have no model of their own: houses with a
// stone base, plastered ground floor and timber upper floor under a tiled gable roof, farmhouses with a barn half,
// board sheds, open shelters, flats and halls. Unterengstringen also gets the gravel works (Kieswerk) across the road
// from the club house and the house, carport and greenhouse by hole 3, both after aerial photos.
// Everything goes into a handful of merged meshes (one per material), so all buildings together cost a few draw calls.
// Local frame of a building: p along its axis, q to the left of it, y up (world heights), metres.
'use strict';

const HOUSES = (() => {
  /* ---------------- materials: light, neutral textures tinted by vertex colours ---------------- */
  const cv = () => { const c = document.createElement('canvas'); c.width = c.height = 256; return c; };
  const rng = seed => { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
  const SIZE = { boards: 2.4, stone: 2.4, tiles: 2.4, metal: 9, sheet: 6, plaster: 4 };       // metres per texture repeat
  const specks = (g, r, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${r() * a})`; g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2); } };
  const PAINT = {
    boards(g, r) {                                   // vertical boards, 15 cm
      for (let i = 0; i < 16; i++) {
        const v = 196 + r() * 50; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(i * 16, 0, 16, 256);
        for (let k = 0; k < 22; k++) { g.fillStyle = `rgba(${r() < 0.4 ? '255,255,255' : '40,30,20'},0.13)`; g.fillRect(i * 16 + r() * 15, r() * 256, 1, 20 + r() * 70); }
        g.fillStyle = 'rgba(20,14,10,0.6)'; g.fillRect(i * 16 + 14.6, 0, 1.4, 256);
      }
    },
    stone(g, r) {                                    // rubble masonry
      g.fillStyle = '#b9b5ac'; g.fillRect(0, 0, 256, 256);
      for (let row = 0; row < 8; row++) { const cuts = [0]; while (cuts[cuts.length - 1] < 200) cuts.push(cuts[cuts.length - 1] + 26 + r() * 30); cuts.push(256);
        for (let i = 0; i < cuts.length - 1; i++) { const v = 170 + r() * 70; g.fillStyle = `rgb(${v},${v - 4},${v - 12})`; g.fillRect(cuts[i] + 1.5, row * 32 + 1.5, cuts[i + 1] - cuts[i] - 3, 29); } }
      specks(g, r, 3000, 0.12);
    },
    tiles(g, r) {                                    // rows of roof tiles, 30 cm
      for (let row = 0; row < 8; row++) for (let c = 0; c < 12; c++) {
        const v = 186 + r() * 54, x = c * 256 / 12; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, row * 32, 22, 32);
        g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x, row * 32, 2, 32); g.fillStyle = 'rgba(0,0,0,0.42)'; g.fillRect(x, row * 32 + 27, 22, 5);
      }
      specks(g, r, 1500, 0.1);
    },
    sheet(g, r) { for (let i = 0; i < 32; i++) { g.fillStyle = i & 1 ? '#d6d6d6' : '#ececec'; g.fillRect(i * 8, 0, 8, 256); } specks(g, r, 800, 0.05); },   // trapezoidal sheet metal
    metal(g, r) {                                    // the same, old: panel joints and soft rust runs
      PAINT.sheet(g, r);
      for (let i = 0; i < 16; i++) { const x = r() * 246, y = r() * 256, h = 50 + r() * 150, w = 2 + r() * 7, a = 0.12 + r() * 0.24; for (const oy of [0, -256]) { const gr = g.createLinearGradient(0, y + oy, 0, y + oy + h); gr.addColorStop(0, 'rgba(150,100,55,0)'); gr.addColorStop(0.2, `rgba(150,100,55,${a})`); gr.addColorStop(1, 'rgba(150,110,70,0)'); g.fillStyle = gr; g.fillRect(x, y + oy, w, h); g.fillRect(x - 1.5, y + oy, w + 3, h); } }
      for (const x of [0, 85, 170]) { g.fillStyle = 'rgba(60,60,60,0.25)'; g.fillRect(x, 0, 1.2, 256); }
    },
    plaster(g, r) { g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, 256, 256); specks(g, r, 5000, 0.07); },
  };
  let B = {}, F = null, R = null;                    // batches per material, current frame, current random source
  const batch = k => B[k] || (B[k] = { p: [], n: [], c: [], uv: [] });
  const _c = new THREE.Color(), COL = new Map();
  const rgb = h => { let v = COL.get(h); if (!v) { _c.set(h); COL.set(h, v = [_c.r, _c.g, _c.b]); } return v; };
  const frame = (ox, os, ux, us) => { const l = Math.hypot(ux, us); return { ox, os, ux: ux / l, us: us / l }; };
  const xs = (p, q) => [F.ox + p * F.ux - q * F.us, F.os + p * F.us + q * F.ux];
  const W = ([p, q, y]) => { const [x, s] = xs(p, q); return [x, y, -s]; };

  // a flat polygon (3 or 4 corners); texture runs along its first edge
  function poly(m, pts, col) {
    const b = batch(m), P = pts.map(W), c = rgb(col), S = SIZE[m] || 1;
    const sub = (a, o) => [a[0] - o[0], a[1] - o[1], a[2] - o[2]], dot = (a, o) => a[0] * o[0] + a[1] * o[1] + a[2] * o[2];
    const e = sub(P[1], P[0]), f = sub(P[P.length - 1], P[0]);
    let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const nl = Math.hypot(...n) || 1; n = n.map(v => v / nl);
    const el = Math.hypot(...e) || 1, U = e.map(v => v / el), V = [n[1] * U[2] - n[2] * U[1], n[2] * U[0] - n[0] * U[2], n[0] * U[1] - n[1] * U[0]];
    for (let i = 1; i < P.length - 1; i++) for (const k of [0, i, i + 1]) {
      const d = sub(P[k], P[0]); b.p.push(...P[k]); b.n.push(...n); b.c.push(...c); b.uv.push(dot(d, U) / S, dot(d, V) / S);
    }
  }
  const wall = (m, p0, q0, p1, q1, y0, y1, col) => poly(m, [[p0, q0, y0], [p1, q1, y0], [p1, q1, y1], [p0, q0, y1]], col);
  function walls(m, r, y0, y1, col) {                // four walls, seen from outside
    const [a, b, c, d] = r; wall(m, a, c, b, c, y0, y1, col); wall(m, b, c, b, d, y0, y1, col); wall(m, b, d, a, d, y0, y1, col); wall(m, a, d, a, c, y0, y1, col);
  }
  const lid = (m, [a, b, c, d], y, col) => poly(m, [[a, c, y], [b, c, y], [b, d, y], [a, d, y]], col);
  function box(m, r, y0, y1, col, topCol) { walls(m, r, y0, y1, col); lid(m, r, y1, topCol || col); if (y0 > (F.y0 ?? -1e9) + 0.5) poly(m, [[r[0], r[3], y0], [r[1], r[3], y0], [r[1], r[2], y0], [r[0], r[2], y0]], col); }
  function solid([a, b, c, d], y0, y1) {
    if (typeof addSolid !== 'function') return;
    const [x, s] = xs((a + b) / 2, (c + d) / 2);
    addSolid({ cx: x, cz: -s, ux: F.ux, uz: -F.us, hl: (b - a) / 2, hw: (d - c) / 2, y0, y1, kind: 'wall' });
  }
  // a roof slab: top, underside and a fascia board around it. pts: corners of the top, th: thickness
  function slab(m, pts, th, col, edge = 0x4a3a2c) {
    poly(m, pts, col);
    const lo = pts.map(([p, q, y]) => [p, q, y - th]); poly('boards', lo.slice().reverse(), edge);
    for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; poly('plain', [lo[i], lo[j], pts[j], pts[i]], edge); }
  }
  // gable roof with the ridge along p; the triangles of the gables in material gm
  function gable(r, yE, rise, over, col, gm, gcol, rm = 'tiles', overP = over) {
    const [a, b, c, d] = r, m = (c + d) / 2, hw = (d - c) / 2, dy = rise / hw * over, t = 0.16;
    slab(rm, [[a - overP, c - over, yE - dy + t], [b + overP, c - over, yE - dy + t], [b + overP, m, yE + rise + t], [a - overP, m, yE + rise + t]], t, col);
    slab(rm, [[b + overP, d + over, yE - dy + t], [a - overP, d + over, yE - dy + t], [a - overP, m, yE + rise + t], [b + overP, m, yE + rise + t]], t, col);
    poly(gm, [[a, d, yE], [a, c, yE], [a, m, yE + rise]], gcol); poly(gm, [[b, c, yE], [b, d, yE], [b, m, yE + rise]], gcol);
  }
  // flat piece on a wall. side: 's' (q0), 'n' (q1), 'w' (p0), 'e' (p1); t: position along the wall from its low end
  function plate(m, r, side, t, w, y0, y1, out, col) {
    const [a, b, c, d] = r, h = w / 2;
    if (side === 's') wall(m, a + t - h, c - out, a + t + h, c - out, y0, y1, col);
    else if (side === 'n') wall(m, a + t + h, d + out, a + t - h, d + out, y0, y1, col);
    else if (side === 'e') wall(m, b + out, c + t - h, b + out, c + t + h, y0, y1, col);
    else wall(m, a - out, c + t + h, a - out, c + t - h, y0, y1, col);
  }
  const len = (r, side) => side === 's' || side === 'n' ? r[1] - r[0] : r[3] - r[2];
  function win(r, side, t, y, w, h, o = {}) {
    if (o.shut) for (const k of [-1, 1]) plate('trim', r, side, t + k * (w * 0.75 + 0.06), w * 0.5, y, y + h, 0.05, o.shut);
    plate('trim', r, side, t, w + 0.18, y - 0.09, y + h + 0.09, 0.03, o.frame || 0xf2efe8);
    plate('glass', r, side, t, w, y, y + h, 0.05, 0xffffff);
    if (w > 0.7) plate('bars', r, side, t, 0.06, y, y + h, 0.06, o.frame || 0xf2efe8);
  }
  function winRow(r, side, y, w, h, step, o = {}, skip) {
    const L = len(r, side), n = Math.floor((L - 1) / step); if (n < 1) return;
    for (let i = 0; i < n; i++) { const t = L / 2 + (i - (n - 1) / 2) * step; if (skip && Math.abs(t - skip[0]) < skip[1]) continue; win(r, side, t, y, w, h, o); }
  }
  // boarded double door with a frame and diagonal braces' worth of a darker middle line
  function door(r, side, t, y, w, h, col, frameCol = 0x3f3024) {
    plate('trim', r, side, t, w + 0.24, y, y + h + 0.12, 0.03, frameCol); plate('doors', r, side, t, w, y, y + h, 0.06, col);
    if (w > 1.6) plate('bars', r, side, t, 0.07, y, y + h, 0.07, frameCol);
  }
  function cylinder(m, p, q, rad, y0, y1, col, cone = 0, coneCol = col, seg = 14) {
    const b = batch(m), S = SIZE[m] || 1;
    const V = (i, r, y) => { const a = i / seg * Math.PI * 2; return W([p + Math.cos(a) * r, q + Math.sin(a) * r, y]); };
    const N = i => { const a = i / seg * Math.PI * 2, o = W([0, 0, 0]), n = W([Math.cos(a), Math.sin(a), 0]); return [n[0] - o[0], 0, n[2] - o[2]]; };
    for (let i = 0; i < seg; i++) {
      for (const [k, y] of [[i, y0], [i + 1, y0], [i + 1, y1], [i, y0], [i + 1, y1], [i, y1]]) { b.p.push(...V(k, rad, y)); b.n.push(...N(k)); b.c.push(...rgb(col)); b.uv.push(k / seg * 6.28 * rad / S, y / S); }
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      poly('plain', [[p + Math.cos(a0) * rad, q + Math.sin(a0) * rad, y1], [p + Math.cos(a1) * rad, q + Math.sin(a1) * rad, y1], [p, q, y1 + cone]], coneCol);
    }
  }
  function height(r) { const h = []; for (const p of [r[0], r[1]]) for (const q of [r[2], r[3]]) h.push(heightAt(...xs(p, q))); return [Math.min(...h), Math.max(...h)]; }
  const sideGround = (r, side) => { const [a, b, c, d] = r, m = (a + b) / 2, n = (c + d) / 2; return heightAt(...(side === 's' ? xs(m, c) : side === 'n' ? xs(m, d) : side === 'e' ? xs(b, n) : xs(a, n))); };
  const highSide = (r, sides) => sides.slice().sort((i, j) => sideGround(r, j) - sideGround(r, i))[0];
  const pick = a => a[Math.floor(R() * a.length)];

  /* ---------------- building types (r = [p0, p1, q0, q1], ridge along p) ---------------- */
  const WOOD = [0x8a5d3b, 0x7a5033, 0x9a6b44, 0x6b4a33, 0x8d7359], ROOF = [0xb4623f, 0xa85a40, 0x96543f, 0x84584a, 0xab6a4c], WALLS = [0xf1ece0, 0xf5f1e8, 0xe9dfcb, 0xeee6d6];
  const SHUT = [0x55704c, 0x8a3b2e, 0x6b4a33, 0x4f6478];
  function house(r, o = {}) {
    const [lo, hi] = height(r), L = r[1] - r[0], Wd = r[3] - r[2], y = hi + 0.1, g = 2.6, u = o.low ? 0.7 : 2.4;
    const wc = pick(WALLS), wood = pick(WOOD), roof = o.roof || pick(ROOF), shut = pick(SHUT), rise = clamp(Wd * 0.3, 1.4, 4.6), top = y + g + u;
    walls('stone', [r[0] - 0.06, r[1] + 0.06, r[2] - 0.06, r[3] + 0.06], lo - 0.5, y + 0.45, 0xc9c4b8);
    walls('plaster', r, y + 0.4, y + g, wc);
    walls('boards', [r[0] - 0.05, r[1] + 0.05, r[2] - 0.05, r[3] + 0.05], y + g, top, wood);
    gable(r, top, rise, Math.min(1, Wd * 0.12), roof, 'boards', wood);
    const ds = highSide(r, ['s', 'n']), dt = L * (0.3 + 0.4 * R());
    door(r, ds, dt, y, 1.05, 2.1, wood);
    for (const sd of ['s', 'n', 'e', 'w']) {
      winRow(r, sd, y + 0.95, 1, 1.2, 3, { shut }, sd === ds ? [dt, 1.9] : null);
      if (!o.low) winRow(r, sd, y + g + 0.75, 0.95, 1.1, 3, { shut });
      if ((sd === 'e' || sd === 'w') && rise > 2) win(r, sd, Wd / 2, top + rise * 0.2, 0.8, 0.9);
    }
    if (!o.low && Wd > 6.5) {                        // balcony across the sunnier gable, plank railing
      const e = F.us * 1 > 0 ? 'w' : 'e', p0 = e === 'e' ? r[1] : r[0] - 1.2, b = [p0, p0 + 1.2, r[2] + 0.8, r[3] - 0.8], rail = e === 'e' ? b[1] : b[0];
      box('boards', b, y + g - 0.12, y + g + 0.05, wood);
      box('boards', [rail - 0.04, rail + 0.04, b[2], b[3]], y + g + 0.15, y + g + 0.95, wood);
      for (const q of [b[2], b[3]]) box('boards', [b[0], b[1], q - 0.04, q + 0.04], y + g + 0.15, y + g + 0.95, wood);
    }
    const cp = r[0] + L * 0.35, cq = (r[2] + r[3]) / 2 + Wd * 0.12; box('stone', [cp - 0.35, cp + 0.35, cq - 0.35, cq + 0.35], top + rise * 0.5, top + rise + 0.9, 0xc9c4b8);
    solid(r, lo - 0.5, top + rise * 0.6);
  }
  // farmhouse: dwelling at one end (plaster, windows), barn with big doors at the other, one large roof
  function farm(r, o = {}) {
    const [lo, hi] = height(r), L = r[1] - r[0], Wd = r[3] - r[2], y = Math.min(hi, lo + 2) + 0.1, wh = o.h || 4.8, top = y + wh;
    const wood = pick(WOOD), wc = pick(WALLS), roof = pick(ROOF), rise = clamp(Wd * 0.27, 2, 6), k = o.barn ? r[0] : r[0] + L * 0.42;
    walls('stone', [r[0] - 0.06, r[1] + 0.06, r[2] - 0.06, r[3] + 0.06], lo - 0.5, y + 0.8, 0xc9c4b8);
    const barn = [k, r[1], r[2], r[3]]; walls('boards', barn, y + 0.7, top, wood);
    if (!o.barn) {
      const h = [r[0] - 0.04, k, r[2] - 0.04, r[3] + 0.04]; walls('plaster', h, y + 0.7, top, wc);
      const shut = pick(SHUT);
      for (const sd of ['s', 'n', 'w']) { winRow(h, sd, y + 1.1, 1, 1.2, 2.9, { shut }); winRow(h, sd, y + 3.1, 1, 1.15, 2.9, { shut }); }
      const cp = r[0] + L * 0.2, cq = (r[2] + r[3]) / 2 + 1; box('stone', [cp - 0.45, cp + 0.45, cq - 0.45, cq + 0.45], top + rise * 0.5, top + rise + 1, 0xc9c4b8);
    }
    gable(r, top, rise, 1, roof, 'boards', wood);
    const bl = r[1] - k;
    for (const sd of ['s', 'n']) for (let i = 0, n = Math.max(1, Math.floor(bl / 11)); i < n; i++) door(barn, sd, bl * (i + 0.5) / n, y, 3.4, 3.5, pick(WOOD));
    door(r, 'e', Wd / 2, y, Math.min(3.6, Wd * 0.4), 3.4, pick(WOOD));
    solid(r, lo - 0.5, top + rise * 0.6);
  }
  function shed(r, o = {}) {
    const [lo, hi] = height(r), L = r[1] - r[0], Wd = r[3] - r[2], A = L * Wd, y = hi + 0.03, wh = A < 9 ? 2 : A < 45 ? 2.25 : 2.9, wood = pick(WOOD), top = y + wh;
    const mono = o.mono ?? (R() < 0.3), rise = clamp(Wd * 0.3, 0.45, 2), roof = pick([0x8a4a36, 0x5a5148, 0x6d6a64, 0x7c4636]), rm = R() < 0.5 && A < 30 ? 'boards' : 'tiles', ov = A < 9 ? 0.18 : 0.35;
    walls('stone', [r[0] - 0.04, r[1] + 0.04, r[2] - 0.04, r[3] + 0.04], lo - 0.4, y + 0.1, 0xb5b0a6); walls('boards', r, y + 0.08, top, wood);
    if (mono) {
      const [a, b, c, d] = r, k = 0.35 / Wd;
      slab(rm, [[a - ov, c - ov, top - k * ov + 0.1], [b + ov, c - ov, top - k * ov + 0.1], [b + ov, d + ov, top + 0.35 + k * ov + 0.1], [a - ov, d + ov, top + 0.35 + k * ov + 0.1]], 0.1, roof);
      wall('boards', b, d, a, d, top, top + 0.35, wood); poly('boards', [[b, c, top], [b, d, top], [b, d, top + 0.35]], wood); poly('boards', [[a, d, top], [a, c, top], [a, d, top + 0.35]], wood);
    } else gable(r, top, rise, ov, roof, 'boards', wood, rm);
    const sd = L > 2.6 ? highSide(r, ['s', 'n']) : highSide(r, ['e', 'w']), l = len(r, sd), dw = A > 45 ? 2.4 : Math.min(0.95, l * 0.5);
    door(r, sd, l > 3 ? l * 0.32 : l / 2, y, dw, Math.min(wh - 0.15, A > 45 ? 2.5 : 1.9), 0x6b4a33);
    if (l > 3) win(r, sd, l * 0.74, y + 1, Math.min(0.8, l * 0.2), 0.7, { frame: pick([0xf2efe8, 0x55704c, 0x8a3b2e]) });
    if (A > 12) for (const e of ['e', 'w']) win(r, e, Wd / 2, y + 1, 0.7, 0.7);
    solid(r, lo - 0.4, top + rise * 0.5);
  }
  /* ---------------- rain shelters on the course: open to the nearest hole, golfers walk in and sit on the bench ---------------- */
  // Each has a frame with q0 = open front and a level floor the terrain is graded to (pad), so everybody stands on it.
  const SHELTERS = [];
  function findShelters() {
    SHELTERS.length = 0;
    for (let i = FEAT.buildings.length - 1; i >= 0; i--) {
      const f = FEAT.buildings[i]; if (f.t.a !== 'shelter') continue;
      if (customHouses().some(h => h.at[0] > f.bb[0] - 1 && h.at[0] < f.bb[2] + 1 && h.at[1] > f.bb[1] - 1 && h.at[1] < f.bb[3] + 1)) continue;   // modelled in detail
      let P = f.pts.slice(0, -1); const a = analyse(P); let r = along(a.fr, [0, a.w, 0, a.d]);
      const near = q => { const [x, s] = xs((r[0] + r[1]) / 2, q); return Math.min(...FEAT.holeLines.map(l => lineDist(x, s, l))); };
      if (near(r[3] + 3) < near(r[2] - 3)) { F = { ...F, ux: -F.ux, us: -F.us }; r = [-r[1], -r[0], -r[3], -r[2]]; }
      const hs = [[r[0], r[2]], [r[1], r[2]], [r[1], r[3]], [r[0], r[3]]].map(q => baseHeight(...xs(...q)));
      SHELTERS.push({ F: { ...F }, r, y: (Math.min(...hs) + Math.max(...hs)) / 2 });
      FEAT.buildings.splice(i, 1);                   // not a closed building any more: hard ground
      const pts = [[r[0], r[2]], [r[1], r[2]], [r[1], r[3]], [r[0], r[3]], [r[0], r[2]]].map(q => xs(...q));
      FEAT.parking.push({ t: { a: 'parking', lb: 'shelter' }, pts, bb: bbox(pts, 0) });
    }
  }
  const local = (S, x, s) => { const dx = x - S.F.ox, ds = s - S.F.os; return [dx * S.F.ux + ds * S.F.us, -dx * S.F.us + ds * S.F.ux]; };
  const outside = (S, x, s) => { const [p, q] = local(S, x, s); return Math.hypot(Math.max(S.r[0] - p, 0, p - S.r[1]), Math.max(S.r[2] - q, 0, q - S.r[3])); };
  const shelterAt = (x, s, m = 0) => SHELTERS.find(S => outside(S, x, s) <= m) || null;
  function pad(x, s, h) {
    for (const S of SHELTERS) { if (Math.abs(x - S.F.ox) > 30 || Math.abs(s - S.F.os) > 30) continue; const d = outside(S, x, s); if (d < 4.5) h = lerp(S.y - 0.02, h, smoothstep(1.5, 4.5, d)); }
    return h;
  }
  function shelter(S) {
    F = S.F; const [a, b, c, d] = S.r, r = S.r, y = S.y, top = y + 2.4, t = 0.07, wood = 0x7a5033, m = c + (d - c) * 0.4, rise = clamp((d - c) * 0.32, 0.6, 1.5); F.y0 = y - 0.5;
    walls('stone', r, y - 0.5, y, 0xb5b0a6); lid('stone', r, y, 0xb5b0a6);
    box('boards', [a, b, d - t, d], y, top, wood); box('boards', [a, a + t, m, d], y, top, wood); box('boards', [b - t, b, m, d], y, top, wood);
    for (const p of [a, b - 0.14]) { box('boards', [p, p + 0.14, c, c + 0.14], y, top, wood); solid([p, p + 0.14, c, c + 0.14], y, top); }
    gable(r, top, rise, 0.4, 0x96543f, 'boards', wood);
    solid([a, b, d - 0.12, d], y, top); solid([a, a + 0.12, m, d], y, top); solid([b - 0.12, b, m, d], y, top); solid(r, top, top + rise * 0.6);
    // benches along the back wall, two seats each
    const n = Math.max(1, Math.floor((b - a - 0.5) / 2.1)), w = Math.min(2, (b - a - 0.4) / n), Q = d - 0.36;
    for (let i = 0; i < n; i++) {
      const p = (a + b) / 2 + (i - (n - 1) / 2) * (w + 0.1), h = w / 2, k = [p - h, p + h, Q - 0.22, Q + 0.22], col = 0xa9784f;
      for (let e = 0; e < 3; e++) box('plain', [k[0], k[1], k[2] + e * 0.15, k[2] + e * 0.15 + 0.14], y + 0.4, y + 0.45, col);
      for (const e of [k[0] + 0.15, k[1] - 0.25]) box('plain', [e, e + 0.1, k[2] + 0.04, k[3] - 0.04], y, y + 0.4, 0x6b4a33);
      solid(k, y, y + 0.47);
      if (typeof BENCH !== 'undefined') { const [x, s] = xs(p, Q); BENCH.add(new THREE.Matrix4().makeRotationY(Math.atan2(F.us, F.ux)).setPosition(x, y, -s), 0, 0, 0, 1, h, 0.22, true); }
    }
  }
  // camera behind a golfer in or next to a shelter: stays clear of its walls and roof; right in front of a wall we look
  // through the golfer's own eyes (called by updateWalk with the wanted position, which is changed in place)
  let hid = null;
  const show = () => { if (hid) { hid.visible = true; hid = null; } };
  function camera(cp, gy) {
    const px = game.player.x, ps = -game.player.z, dx = cp.x - px, ds = -cp.z - ps, L = Math.hypot(dx, ds), S = shelterAt(px, ps, 7);
    let D = L, H = 2.5;
    if (S && L > 0.1) {
      const [p, q] = local(S, px, ps), [p1, q1] = local(S, cp.x, -cp.z), up = (p1 - p) / L, uq = (q1 - q) / L, [a, b, c, d] = S.r;
      if (outside(S, px, ps) === 0) {                // inside: up to the wall behind, or a little way out of the open front
        const tp = up > 0 ? (b - p) / up : up < 0 ? (a - p) / up : 1e9, tq = uq > 0 ? (d - q) / uq : uq < 0 ? (c - q) / uq : 1e9;
        D = tq < tp && uq < 0 ? Math.max(tq, 3) : Math.min(3, Math.min(tp, tq) - 0.25); H = 1.8;
      } else {                                       // outside: does the line to the camera run into the shelter or its eaves?
        let t0 = 0, t1 = L; const o = 0.5;
        for (const [v, u, lo, hi] of [[p, up, a - o, b + o], [q, uq, c - o, d + o]]) { if (Math.abs(u) < 1e-6) { if (v < lo || v > hi) t1 = -1; continue; } const e = (lo - v) / u, f = (hi - v) / u; t0 = Math.max(t0, Math.min(e, f)); t1 = Math.min(t1, Math.max(e, f)); }
        if (t1 > t0 + 0.05) { D = t0 - 0.2; H = 1.62 + 0.88 * clamp(D / L, 0, 1); }
      }
      D = Math.max(D, 0.05); if (D < 0.9) H = 1.62;
      cp.set(px + dx / L * D, gy + H, -(ps + ds / L * D));
    }
    if (D < 0.9 && L > 1) { if (hid !== golfer.root) show(); hid = golfer.root; hid.visible = false; } else show();
  }
  const tick = () => { if (hid && (game.mode !== 'walk' || hid !== golfer.root)) show(); };
  function flats(r, H, bal = true) {
    const [lo, hi] = height(r), y = lo + Math.min(1, hi - lo), n = Math.max(1, Math.round(H / 2.9)), top = y + n * 2.9 + 0.3, wc = pick(WALLS), wood = 0x8a5d3b;
    walls('stone', r, lo - 0.5, y + 0.4, 0xb9b5ac); walls('plaster', r, y + 0.4, top, wc);
    slab('plain', [[r[0] - 0.5, r[2] - 0.5, top + 0.2], [r[1] + 0.5, r[2] - 0.5, top + 0.2], [r[1] + 0.5, r[3] + 0.5, top + 0.2], [r[0] - 0.5, r[3] + 0.5, top + 0.2]], 0.3, 0x7b7d7c, 0x6b4a33);
    const bs = F.ux > 0 ? 's' : 'n';                 // balconies to the south
    for (let i = 0; i < n; i++) {
      const f = y + i * 2.9 + 0.3;
      for (const sd of ['s', 'n', 'e', 'w']) winRow(r, sd, f + 0.75, 1.3, 1.35, 3.1, { shut: 0x6b4a33 });
      if (bal && n > 1 && i > 0) { const L = r[1] - r[0], q = bs === 's' ? r[2] - 1.4 : r[3], b = [r[0] + L * 0.12, r[1] - L * 0.12, q, q + 1.4], rq = bs === 's' ? b[2] : b[3]; box('plain', b, f - 0.15, f, 0xcfcac0); box('boards', [b[0], b[1], rq - 0.04, rq + 0.04], f, f + 0.95, wood); }
    }
    door(r, bs === 's' ? 'n' : 's', (r[1] - r[0]) / 2, y, 1.5, 2.2, 0x6b4a33); solid(r, lo - 0.5, top);
  }
  function hall(r, H, col = 0xc3cad0) {              // sheet-metal hall: concrete base, ribbon windows, roller doors
    const [lo, hi] = height(r), y = hi, top = y + H; walls('stone', r, lo - 0.5, y + 1, 0xbdbab3); walls('sheet', r, y + 1, top, col);
    slab('plain', [[r[0] - 0.3, r[2] - 0.3, top + 0.15], [r[1] + 0.3, r[2] - 0.3, top + 0.15], [r[1] + 0.3, r[3] + 0.3, top + 0.15], [r[0] - 0.3, r[3] + 0.3, top + 0.15]], 0.5, 0x8d9092, 0x5b6f80);
    for (const sd of ['s', 'n', 'e', 'w']) {
      const L = len(r, sd); if (L < 6) continue;
      plate('trim', r, sd, L / 2, L - 3, top - 2.2, top - 1.1, 0.03, 0x5b6f80);
      for (let i = 0, n = Math.floor((L - 3.4) / 2); i < n; i++) plate('glass', r, sd, L / 2 + (i - (n - 1) / 2) * 2, 1.8, top - 2.1, top - 1.2, 0.05, 0xffffff);
      for (let i = 0, n = Math.floor(L / 16); i < n && H > 5; i++) door(r, sd, L * (i + 0.5) / n, y, 4, 4, 0xdfe2e4, 0x5b6f80);
    }
    solid(r, lo - 0.5, top);
  }

  // weir across the river: concrete piers with steel gates between them, a walkway with railings and a small gatehouse
  function weir(r) {
    const [lo, hi] = height(r), y = hi + 0.6, conc = 0xc6c2b8, L = r[1] - r[0], n = Math.round(L / 9), bed = Math.min(lo, heightAt(...xs(L / 2, (r[2] + r[3]) / 2))) - 3;
    box('plain', [r[0], r[1], r[2], r[3]], y - 0.45, y, conc);
    for (let i = 0; i <= n; i++) { const p = r[0] + (L - 1.2) * i / n; box('stone', [p, p + 1.2, r[2] - 1.2, r[3] + 1.2], bed, y - 0.4, conc); if (i < n) wall('sheet', p + 1.2, (r[2] + r[3]) / 2, p + (L - 1.2) / n, (r[2] + r[3]) / 2, bed, y - 1.3, 0x5b7466); }
    for (const q of [r[2] + 0.05, r[3] - 0.1]) { for (const h of [0.5, 1]) box('plain', [r[0], r[1], q, q + 0.05], y + h, y + h + 0.05, 0x6d747a); for (let p = r[0]; p <= r[1]; p += 2.5) box('plain', [p, p + 0.05, q, q + 0.05], y, y + 1, 0x6d747a); }
    const g = [r[0] + 0.3, r[0] + 5.5, r[2] - 0.8, r[3] + 0.8]; walls('plaster', g, y - 0.3, y + 2.7, 0xe9e4d8); gable(g, y + 2.7, 1.2, 0.35, 0x96543f, 'plaster', 0xe9e4d8); win(g, 's', 2.6, y + 1, 1.2, 1); win(g, 'n', 2.6, y + 1, 1.2, 1); door(g, 'e', (g[3] - g[2]) / 2, y, 1, 2, 0x6b4a33);
  }

  /* ---------------- footprint → rectangles ---------------- */
  // frame along the side of the smallest enclosing rectangle; right-angled outlines are cut into rectangles, largest first
  function analyse(P) {
    let best = null; const n = P.length;
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n]; let ux = b[0] - a[0], us = b[1] - a[1]; const l = Math.hypot(ux, us); if (l < 0.8) continue; ux /= l; us /= l;
      const p = P.map(v => v[0] * ux + v[1] * us), q = P.map(v => -v[0] * us + v[1] * ux), p0 = Math.min(...p), p1 = Math.max(...p), q0 = Math.min(...q), q1 = Math.max(...q), A = (p1 - p0) * (q1 - q0);
      if (!best || A < best.A - 0.01) best = { A, ux, us, p, q, p0, p1, q0, q1 };
    }
    const area = Math.abs(P.reduce((s, a, i) => { const b = P[(i + 1) % n]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
    const fr = frame(best.p0 * best.ux - best.q0 * best.us, best.p0 * best.us + best.q0 * best.ux, best.ux, best.us);
    const pp = best.p.map(v => v - best.p0), qq = best.q.map(v => v - best.q0), full = [0, best.p1 - best.p0, 0, best.q1 - best.q0];
    if (area > best.A * 0.9) return { fr, rects: [full], w: full[1], d: full[3] };
    const cuts = a => { const s = a.slice().sort((i, j) => i - j), o = []; for (const v of s) if (!o.length || v - o[o.length - 1] > 0.7) o.push(v); return o; };
    const cp = cuts(pp), cq = cuts(qq), Q = pp.map((v, i) => [v, qq[i]]), on = [];
    for (let i = 0; i < cp.length - 1; i++) { on.push([]); for (let j = 0; j < cq.length - 1; j++) on[i].push(pointInPoly((cp[i] + cp[i + 1]) / 2, (cq[j] + cq[j + 1]) / 2, Q)); }
    const rects = [];
    for (;;) {
      let b = null;
      for (let i0 = 0; i0 < on.length; i0++) for (let i1 = i0; i1 < on.length; i1++) for (let j0 = 0; j0 < on[0].length; j0++) for (let j1 = j0; j1 < on[0].length; j1++) {
        let ok = true; for (let i = i0; i <= i1 && ok; i++) for (let j = j0; j <= j1; j++) if (!on[i][j]) { ok = false; break; }
        const A = (cp[i1 + 1] - cp[i0]) * (cq[j1 + 1] - cq[j0]); if (ok && (!b || A > b.A)) b = { A, i0, i1, j0, j1 };
      }
      if (!b || b.A < 3) break;
      for (let i = b.i0; i <= b.i1; i++) for (let j = b.j0; j <= b.j1; j++) on[i][j] = false;
      rects.push([cp[b.i0], cp[b.i1 + 1], cq[b.j0], cq[b.j1 + 1]]);
    }
    return { fr, rects: rects.length ? rects : [full], w: full[1], d: full[3] };
  }
  // turn the frame by 90° so that p runs along the longer side
  function along(fr, r) {
    if (r[1] - r[0] >= r[3] - r[2]) { F = fr; return r; }
    F = { ox: fr.ox, os: fr.os, ux: -fr.us, us: fr.ux }; return [r[2], r[3], -r[1], -r[0]];
  }

  /* ---------------- Unterengstringen: gravel works, houses by hole 3 ---------------- */
  // gravel works: r along the road (south-east), n away from it, origin at the mill's corner nearest the club house
  const KIES = { o: [181.7, 48.9], u: [36.5, -28.6] };
  // white house by hole 3: p towards the fairway, q along the river (north), origin at its south-west corner
  const RIVER = { o: [-436.2, 183.5], u: [10.4, -4.8], extra: { green: [-3.5, 5, -20, -2.2], garden: [9.5, 17, -21, -13] } };
  const ring = (G, [a, b, c, d]) => { const s = F; F = frame(...G.o, ...G.u); const q = [[a, c], [b, c], [b, d], [a, d], [a, c]].map(v => xs(...v)); F = s; return q; };
  function addFeatures() {
    findShelters();
    if (typeof COURSE_DEF === 'undefined' || SWISSGOLF.current !== 'Unterengstringen') return;
    const add = (list, t, pts) => list.push({ t, pts, bb: bbox(pts, 0), area: polyArea(pts) });
    add(FEAT.parking, { a: 'parking', lb: 'kieswerk' }, ring(KIES, [-104, 100, -27, 78]));       // the yard: bare hard ground
    for (const k in RIVER.extra) add(FEAT.buildings, { b: 'yes', sg: k }, ring(RIVER, RIVER.extra[k]));
  }
  function kieswerk() {
    F = frame(...KIES.o, ...KIES.u); const y = heightAt(...xs(20, 2)), lo = y - 2.5; F.y0 = lo;
    const steel = 0xaab8c6, pale = 0xc6ced6, rust = 0x8c4a3a, cream = 0xeadfc4, conc = 0xd6d2c8, grey = 0x9aa0a5;
    const block = (m, r, h, col, top) => { box(m, r, lo, y + h, col, top || grey); solid(r, lo, y + h); };
    const roofed = (m, r, h, rise, col, roof, rm = 'metal') => { walls(m, r, lo, y + h, col); gable(r, y + h, rise, 0.35, roof, m, col, rm); solid(r, lo, y + h + rise * 0.6); };
    // the mill: high part with the head house, lower part to the south-east
    roofed('metal', [0, 26, 0, 17.6], 23, 4.2, steel, pale); roofed('metal', [26, 46.4, 0.4, 17.2], 17.5, 3.6, pale, grey);
    roofed('metal', [0.6, 8, 9.5, 17], 30, 1.6, steel, pale);
    const hi = [0, 26, 0, 17.6], low = [26, 46.4, 0.4, 17.2], head = [0.6, 8, 9.5, 17];
    for (const t of [2.2, 5.2]) win(head, 's', t, y + 27.5, 1.5, 1.2, { frame: 0x6d747a });
    for (const [t, h] of [[6, 4], [14, 12], [14, 19], [21, 8]]) win(hi, 's', t, y + h, 1, 1.5, { frame: 0x6d747a });
    for (const [t, h] of [[5, 13], [12, 13], [17, 6]]) win(low, 's', t, y + h, 1.3, 1.1, { frame: 0x6d747a });
    for (const h of [5, 12, 18]) win(hi, 'w', 8.8, y + h, 1.1, 1.4, { frame: 0x6d747a });
    plate('trim', hi, 's', 18, 2, y + 2.5, y + 11, 0.03, 0x8a5a3c); plate('trim', hi, 's', 11, 0.7, y + 1, y + 22, 0.03, 0xb99a68); plate('trim', low, 's', 9, 0.6, y + 1, y + 17, 0.03, 0xb99a68);
    plate('trim', hi, 's', 13, 26, y - 1, y + 1.6, 0.03, conc); plate('trim', low, 's', 10.2, 20.4, y - 1, y + 1.6, 0.03, conc);
    // cream house with the rusty roof, workshop with its gable to the road, long flat shed (OSM outline)
    const cr = [-23, -8.3, -1.8, 11.3]; walls('plaster', cr, lo, y + 7.5, cream); gable(cr, y + 7.5, 3.4, 0.4, 0xa0573f, 'plaster', cream); solid(cr, lo, y + 10);
    winRow(cr, 's', y + 4.6, 1, 1.2, 4.5); door(cr, 'w', 5, y, 3, 3.2, 0x6b4a33);
    F = frame(...xs(-15.5, 10.2), -F.us, F.ux); F.y0 = lo;                                       // ridge away from the road
    const ws = [0, 21.8, 0, 12.9]; walls('plaster', ws, lo, y + 5.5, cream); gable(ws, y + 5.5, 4, 0.6, 0x5d4238, 'plaster', cream); solid(ws, lo, y + 8);
    win(ws, 'w', 6.4, y + 2, 4.2, 2.6); winRow(ws, 's', y + 2.2, 1.2, 1.4, 3.4);
    F = frame(...KIES.o, ...KIES.u); F.y0 = lo;
    const fl = [-41.6, -28.4, 10.2, 44.3]; block('plaster', fl, 4.6, cream, 0x7d726c); winRow(fl, 's', y + 2.4, 1.6, 1, 2.6); winRow(fl, 'w', y + 2.4, 1.6, 1, 3.4);
    // five sheds side by side under dark red roofs
    for (let i = 0; i < 5; i++) { const r = [-98, -79, 2 + i * 7, 9 + i * 7]; walls('plaster', r, lo, y + 4.4, cream); gable(r, y + 4.4, 1.5, 0.15, i & 1 ? rust : 0x6e3a34, 'plaster', cream, 'metal'); solid(r, lo, y + 5); door(r, 'e', 3.5, y, 3.6, 3.4, 0x7d8a86); }
    winRow([-98, -79, 2, 9], 's', y + 1.8, 1.5, 1.2, 2.4);
    // small screening tower on concrete legs, silo group, white tower with its dark frame, all behind the mill
    const st = [-36, -28, 54, 62]; box('metal', st, y + 9, y + 21, steel, rust); for (const p of [-35.5, -29.5]) for (const q of [54.5, 60.5]) block('plain', [p, p + 1.2, q, q + 1.2], 9, conc);
    block('plaster', [2, 17, 55, 68], 9, 0xe4e1da); for (let i = 0; i < 6; i++) cylinder('metal', 4.8 + (i % 3) * 4.8, 58 + (i > 2 ? 7 : 0), 2.1, y + 9, y + 19 + (i % 2), [0xb0564a, 0xc4c8cb, 0x9aa5ae][i % 3], 1.8, 0xb9bec2);
    const wt = [79, 89, 9, 19]; block('plaster', wt, 37, 0xeceeee, 0xb9bec2); for (let i = 0; i < 6; i++) win(wt, 'w', 5, y + 4 + i * 5.4, 1, 1.6, { frame: 0x6d747a });
    block('metal', [68, 79, 11, 20], 20, 0x4d5257, 0x3f4448); for (const n of [26, 32]) for (const r of [66, 72]) { cylinder('metal', r, n, 2.6, lo, y + 24, 0xb9c0c6, 2.4, 0x9aa0a5); solid([r - 2.4, r + 2.4, n - 2.4, n + 2.4], lo, y + 24); }
    // conveyor bridges
    const belt = (a, b, col) => {
      const s = F, [x0, s0] = xs(a[0], a[1]), [x1, s1] = xs(b[0], b[1]), L = Math.hypot(x1 - x0, s1 - s0); F = frame(x0, s0, x1 - x0, s1 - s0); const w = 1.2, h = 2.2, A = y + a[2], Z = y + b[2];
      poly('metal', [[0, -w, A], [L, -w, Z], [L, -w, Z + h], [0, -w, A + h]], col); poly('metal', [[L, w, Z], [0, w, A], [0, w, A + h], [L, w, Z + h]], col);
      poly('metal', [[0, -w, A + h], [L, -w, Z + h], [L, w, Z + h], [0, w, A + h]], col); poly('plain', [[0, w, A], [L, w, Z], [L, -w, Z], [0, -w, A]], 0x4d5257);
      for (let d = 11; d < L - 6; d += 13) for (const q of [-1, 0.75]) box('plain', [d, d + 0.25, q, q + 0.25], lo, A + (Z - A) * d / L, 0x6d747a);
      F = s; F.y0 = lo;
    };
    belt([-28, 57, 17], [1, 14, 20], 0x8f6a5c); belt([44, 12, 13], [80, 15, 30], 0xaab4bc); belt([-62, 60, 1], [-35, 58, 15], 0xaab4bc); belt([17, 60, 5], [66, 29, 22], 0xaab4bc);
    // gravel: walled bays in front of the mill and heaps in the yard
    const wl = r => { box('plain', r, lo, y + 1.9, conc); solid(r, lo, y + 1.9); };
    wl([24, 56, -19.5, -19]); wl([47, 47.5, -19, -3]); wl([56, 56.5, -19, -3]); wl([-98, -26, -13.5, -13]); wl([47, 56, -3.5, -3]);
    const pile = (p, q, rad, h, col, sd) => {
      const b = batch('plain'), n = 22, m = 5, r = rng(sd), k = Array.from({ length: n }, () => 0.86 + r() * 0.24), c = rgb(col);
      const pt = (i, j) => { const a = i / n * Math.PI * 2, t = j / m, rr = rad * (1 - t) * k[i % n]; const [x, s] = xs(p + Math.cos(a) * rr, q + Math.sin(a) * rr); return [x, y - 0.4 + (h + 0.4) * (1 - Math.pow(1 - t, 1.25)), -s]; };
      const nm = i => { const a = i / n * Math.PI * 2, o = W([0, 0, 0]), e = W([Math.cos(a), Math.sin(a), 0]), v = [e[0] - o[0], rad / h * 0.9, e[2] - o[2]], l = Math.hypot(...v); return v.map(q => q / l); };
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) for (const [a, d] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) { b.p.push(...pt(a, d)); b.n.push(...nm(a)); const f = 0.9 + 0.1 * k[a % n]; b.c.push(c[0] * f, c[1] * f, c[2] * f); b.uv.push(0, 0); }
      solid([p - rad * 0.6, p + rad * 0.6, q - rad * 0.6, q + rad * 0.6], y - 1, y + h * 0.6);
    };
    pile(8, -9, 6.5, 3.6, 0xb3a68e, 1); pile(19, -8.5, 6, 3.4, 0x9f9484, 2); pile(33, -9.5, 9, 6, 0xb9ad96, 3); pile(51.8, -11, 4, 2.8, 0xa39b8d, 4); pile(-17, -9, 6, 3.6, 0xc9bfa9, 5);
    pile(-58, 20, 10, 6, 0xb7a486, 6); pile(-60, 45, 12, 7, 0xa89d8b, 7); pile(36, 48, 13, 7.5, 0xaaa294, 8); pile(-52, -18.5, 5, 2.6, 0xc2b8a2, 9); pile(-40, -18.8, 4.2, 2, 0xb9ad96, 10);
  }
  function riverHouse() {                            // white two-storey house, low gable roof, covered balcony cut out at the fairway corner
    F = frame(...RIVER.o, ...RIVER.u); const main = [0, 11.5, 4.1, 14.3], wing = [0, 7.6, 0, 4.1], [lo, hi] = height([0, 11.5, 0, 14.3]), y = hi + 0.1, yE = y + 5.1, m = 7.2, rise = 1.9, wc = 0xf1f0ea, k = rise / m, rc = 0xa9a396, t = 0.16, ov = 0.7;
    F.y0 = lo;
    for (const r of [main, wing]) { walls('stone', r, lo - 0.5, y + 0.3, 0xc4c0b6); walls('plaster', r, y + 0.3, yE, wc); solid(r, lo - 0.5, yE + 1); }
    const h = q => yE + rise - Math.abs(q - m) * k + t, gp = (p, a, b, f) => poly('plaster', f ? [[p, a, yE], [p, b, yE], [p, b, h(b) - t], [p, a, h(a) - t]] : [[p, b, yE], [p, a, yE], [p, a, h(a) - t], [p, b, h(b) - t]], wc);
    slab('sheet', [[-ov, 3.6, h(3.6)], [11.5 + ov, 3.6, h(3.6)], [11.5 + ov, m, h(m)], [-ov, m, h(m)]], t, rc, 0xe4e0d6);
    slab('sheet', [[-ov, -ov, h(-ov)], [7.6 + ov, -ov, h(-ov)], [7.6 + ov, 3.6, h(3.6)], [-ov, 3.6, h(3.6)]], t, rc, 0xe4e0d6);
    slab('sheet', [[11.5 + ov, 14.3 + ov, h(14.3 + ov)], [-ov, 14.3 + ov, h(14.3 + ov)], [-ov, m, h(m)], [11.5 + ov, m, h(m)]], t, 0x7d8288, 0xe4e0d6);
    for (const [p, f] of [[0, false], [11.5, true]]) { gp(p, 4.1, m, f); gp(p, m, 14.3, f); }
    gp(0, 0, 4.1, false); gp(7.6, 0, 4.1, true);
    const dk = { frame: 0x4b4640 };
    for (const [q, w] of [[2, 1.6], [4.8, 1.5], [8, 1.4]]) { win(main, 'e', q, y + 3.4, w, 1.3, dk); win(main, 'e', q, y + 0.9, w, 1.2, dk); }
    winRow(main, 'n', y + 3.4, 1.2, 1.2, 2.8, dk); winRow(main, 'n', y + 0.9, 1.2, 1.2, 2.8, dk); winRow([0, 7.6, 0, 14.3], 's', y + 3.4, 1.3, 1.2, 2.3, dk); winRow([0, 7.6, 0, 14.3], 's', y + 0.9, 1.3, 1.2, 2.3, dk); winRow([0, 7.6, 0, 14.3], 'w', y + 3.4, 1.2, 1.2, 3.2, dk);
    plate('glass', main, 's', 9.6, 2.8, y + 2.8, y + 4.8, 0.05, 0xffffff); plate('glass', main, 's', 9.6, 2.8, y + 0.2, y + 2.2, 0.05, 0xffffff);
    const b = [7.6, 11.5, 0.2, 4.1]; box('plain', b, y + 2.45, y + 2.65, 0xdad6cc);              // balcony on two posts, dark railing
    box('boards', [11.4, 11.5, 0.2, 4.1], y + 2.75, y + 3.55, 0x5b4636); box('boards', [7.6, 11.5, 0.2, 0.3], y + 2.75, y + 3.55, 0x5b4636); box('plain', [11.2, 11.45, 0.25, 0.5], lo - 0.5, y + 2.45, 0xdad6cc);
    box('stone', [5, 5.7, 8, 8.7], yE + 1, yE + 2.8, 0xc9c4b8);
    for (const q of [3, 5.4]) poly('glass', [[4.5, q, h(q) + 0.05], [5.5, q, h(q) + 0.05], [5.5, q + 0.9, h(q + 0.9) + 0.05], [4.5, q + 0.9, h(q + 0.9) + 0.05]], 0xffffff);
  }
  function carport(r) {                              // timber carport, slightly pitched grey-green roof, open towards the house
    const [lo, hi] = height(r), y = hi, [a, b, c, d] = r, wood = 0x5b4636; F.y0 = lo;
    slab('sheet', [[a - 0.5, c - 0.5, y + 3.1], [b + 0.5, c - 0.5, y + 3.1], [b + 0.5, d + 0.5, y + 3.7], [a - 0.5, d + 0.5, y + 3.7]], 0.25, 0x93a097);
    wall('boards', b, d, a, d, lo - 0.4, y + 3.4, wood); poly('boards', [[a, d, lo - 0.4], [a, c, lo - 0.4], [a, c, y + 2.9], [a, d, y + 3.4]], wood); poly('boards', [[b, (c + d) / 2, lo - 0.4], [b, d, lo - 0.4], [b, d, y + 3.4], [b, (c + d) / 2, y + 3.1]], wood);
    for (let i = 0; i < 5; i++) { const p = a + (b - a - 0.2) * i / 4; box('plain', [p, p + 0.2, c, c + 0.2], lo - 0.4, y + 2.95, wood); }
    box('boards', [a + 0.6, a + 5, d - 1.2, d - 0.1], lo, y + 1.5, 0xa98a62); solid(r, lo - 0.4, y + 3.4);
  }
  function greenhouse(r) {
    const [lo, hi] = height(r), y = hi, [a, b, c, d] = r, m = (a + b) / 2, col = 0xa9c4bd, rib = 0xe6ebe8; F.y0 = lo;
    walls('plain', r, lo - 0.3, y + 2.3, col);
    for (const [e, f] of [[a, 1], [b, -1]]) poly('plain', f > 0 ? [[a - 0.1, d, y + 2.3], [a - 0.1, c, y + 2.3], [m, c, y + 3.9], [m, d, y + 3.9]] : [[b + 0.1, c, y + 2.3], [b + 0.1, d, y + 2.3], [m, d, y + 3.9], [m, c, y + 3.9]], 0x9dbdb5);
    poly('plain', [[a, c, y + 2.3], [b, c, y + 2.3], [m, c, y + 3.9]], col); poly('plain', [[b, d, y + 2.3], [a, d, y + 2.3], [m, d, y + 3.9]], col);
    for (let q = c; q <= d + 0.01; q += (d - c) / 12) {
      for (const [p, o] of [[a, -0.04], [b, 0.04]]) wall('bars', p + o, q - 0.04, p + o, q + 0.04, lo, y + 2.3, rib);
      for (const p of [a, b]) poly('bars', [[p, q - 0.04, y + 2.34], [p, q + 0.04, y + 2.34], [m, q + 0.04, y + 3.94], [m, q - 0.04, y + 3.94]], rib);
    }
    door(r, 's', (b - a) / 2, y, 1.6, 2, 0xd9e2de, rib); solid(r, lo - 0.3, y + 3);
  }
  const inBB = (f, x, s) => x > f.bb[0] && x < f.bb[2] && s > f.bb[1] && s < f.bb[3];
  function special(f, a) {
    if (SWISSGOLF.current !== 'Unterengstringen') return false;
    if (f.t.sg) { const r = RIVER.extra[f.t.sg]; F = frame(...RIVER.o, ...RIVER.u); if (f.t.sg === 'green') greenhouse(r); else shed(along(F, r), { mono: true }); return true; }
    if (inBB(f, 205, 41)) { kieswerk(); return true; }
    if (inBB(f, 172, 77)) return true;                                                          // part of the gravel works
    if (inBB(f, -428, 190) && f.area > 120) { riverHouse(); return true; }
    if (inBB(f, -420, 201)) { const r = along(a.fr, a.rects[0]); carport(r); return true; }
    return false;
  }

  /* ---------------- one footprint; returns false to keep the plain version (roofs on posts) ---------------- */
  function add(f, P) {
    const b = f.t.b;
    if (b === 'roof' || f.t.g === 'clubhouse') return false;
    const cx = (f.bb[0] + f.bb[2]) / 2, cs = (f.bb[1] + f.bb[3]) / 2; R = rng(Math.round(cx * 31 + cs * 977 + 1e6)); for (let i = 0; i < 4; i++) R();
    const a = analyse(P); if (special(f, a)) return true;
    if (b === 'industrial' && f.t.ly) { const q = along(a.fr, [0, a.w, 0, a.d]); F.y0 = height(q)[0]; weir(q); return true; }
    const main = a.rects[0], mA = (main[1] - main[0]) * (main[3] - main[2]);
    a.rects.forEach((r0, i) => {
      const r = along(a.fr, r0), A = (r[1] - r[0]) * (r[3] - r[2]), w = r[3] - r[2], sd = R;
      F.y0 = height(r)[0];
      if (b === 'apartments') flats(r, 12); else if (b === 'hotel') flats(r, 6, false);
      else if (b === 'industrial' || b === 'commercial') hall(r, b === 'industrial' ? 8 : 4);
      else if (b === 'shed' || b === 'garage' || b === 'garages' || A < 50) shed(r);
      else if (b === 'stable' || b === 'farm_auxiliary') farm(r, { barn: true, h: A > 300 ? 4.6 : 3.6 });
      else if (i > 0) { if (w < 4) shed(r, { mono: true }); else farm(r, { barn: true, h: A > mA * 0.4 ? 4.4 : 3.4 }); }
      else if (b === 'farm' || A > 240) farm(r);
      else house(r, { low: A < 75 });
      R = sd;
    });
    return true;
  }
  function finish() {
    for (const S of SHELTERS) shelter(S);
    const std = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.5, ...o });
    const layer = k => ({ polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -4 * k });
    const maps = {}, map = k => { if (!maps[k]) { const c = cv(); PAINT[k](c.getContext('2d'), rng(k.length * 97 + k.charCodeAt(0))); const t = maps[k] = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; } return maps[k]; };
    for (const k in B) {
      const b = B[k], g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      const m = k === 'glass' ? std({ color: 0x2f3d4a, roughness: 0.15, metalness: 0.3, envMapIntensity: 1, ...layer(2) }) : k === 'trim' ? std(layer(1)) : k === 'bars' ? std(layer(3))
        : k === 'doors' ? std({ map: map('boards'), ...layer(2) }) : k === 'plain' ? std() : std({ map: map(k) });
      const mesh = new THREE.Mesh(g, m); mesh.name = 'houses-' + k; mesh.receiveShadow = true; mesh.castShadow = !['glass', 'trim', 'bars', 'doors'].includes(k); world.add(mesh);
    }
    B = {};
  }
  return { add, finish, addFeatures, pad, camera, tick, shelterAt, shelters: SHELTERS };
})();

if (typeof loadFeatures === 'function') { const _lf = loadFeatures; loadFeatures = function loadFeatures(raw) { _lf(raw); HOUSES.addFeatures(); }; }
if (typeof rangePad === 'function') { const _rp = rangePad; rangePad = function rangePad(x, s, h) { return HOUSES.pad(x, s, _rp(x, s, h)); }; }
if (typeof updateVegetation === 'function') { const _uv = updateVegetation; updateVegetation = function updateVegetation(dt) { _uv(dt); HOUSES.tick(); }; }
