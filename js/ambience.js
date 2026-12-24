// SwissGolf – ambience: bird song from the trees, and what a golf ball and a club do to the turf (divots, pitch marks)
'use strict';

/* =====================================================================
   Turf marks. Sand has its own marks (bunker.js); these are for grass.
   turfShot() and turfLanding() are called by main.js and decide what mark a shot leaves, turfMark() makes it.
   Over Wi-Fi netgame.js sends every turfMark() to the others.
   ===================================================================== */
const TURF = { im: {}, n: {}, marks: {}, fixing: [], bits: [], pelts: [], built: false };      // marks[kind][i]: { kind, i, x, z, yaw, size, k } – k: 1 = open, 0 = fixed
const TURF_FIX_T = 2.6;                           // s until a mark has closed (repair.js)
const TURF_KINDS = {                              // width and length in m (length = direction of the shot), how many are kept
  divot: { w: 0.11, l: 0.24, max: 160, draw: g => divotDrawing(g, 11, false) },
  fatal: { w: 0.19, l: 0.52, max: 60, draw: g => divotDrawing(g, 23, true) },
  pitch: { w: 0.17, l: 0.17, max: 160, draw: g => pitchDrawing(g) },
  skid: { w: 0.14, l: 0.5, max: 60, draw: g => divotDrawing(g, 41, false) },
};
const TURF_SOFT = new Set([S_ROUGH, S_SEMI, S_FAIR, S_FRINGE, S_GREEN, S_TEE, S_DEEP, S_FOREST, S_RANGE]);

// torn turf: bare soil with a ragged outline, a dark near edge and a frayed rim of dry grass. Top of the canvas = towards the target
function divotDrawing(g, seed, deep) {
  const r = mulberry32(seed), W = 128, H = 256, n = 44, edge = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, k = 0.88 + 0.07 * Math.sin(a * 3 + seed) + (r() - 0.5) * (deep ? 0.16 : 0.14);
    edge.push([W / 2 + Math.cos(a) * 50 * k * (Math.sin(a) > 0 ? 0.86 : 1), H / 2 + Math.sin(a) * 112 * k]);
  }
  const path = s => { g.beginPath(); edge.forEach(([x, y], i) => { const X = W / 2 + (x - W / 2) * s, Y = H / 2 + (y - H / 2) * s; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); };
  path(1.08); g.fillStyle = 'rgba(150,140,72,0.35)'; g.fill();
  const soil = g.createLinearGradient(0, H * 0.95, 0, H * 0.05);          // deepest where the club went in
  soil.addColorStop(0, 'rgba(52,35,20,0.98)'); soil.addColorStop(0.45, 'rgba(84,59,35,0.97)'); soil.addColorStop(1, 'rgba(112,84,52,0.85)');
  path(1); g.fillStyle = soil; g.fill();
  g.save(); path(1); g.clip();
  for (let i = 0; i < (deep ? 420 : 240); i++) {                           // crumbs of soil
    const v = r(); g.fillStyle = v < 0.5 ? `rgba(38,25,14,${0.25 + r() * 0.4})` : `rgba(${140 + r() * 30},${108 + r() * 24},70,${0.2 + r() * 0.35})`;
    g.beginPath(); g.arc(r() * W, r() * H, 0.8 + r() * (deep ? 4 : 2.6), 0, 7); g.fill();
  }
  for (let i = 0; i < 7; i++) { g.strokeStyle = `rgba(36,24,13,${0.2 + r() * 0.2})`; g.lineWidth = 1.5 + r() * 2.5; const x = 24 + r() * 80; g.beginPath(); g.moveTo(x, H); g.lineTo(x + (r() - 0.5) * 16, 0); g.stroke(); }
  g.restore();
  for (let i = 0; i < 110; i++) {                                          // blades torn along the rim
    const [x, y] = edge[(r() * n) | 0], a = r() * 7, l = 4 + r() * 8;
    g.strokeStyle = r() < 0.5 ? `rgba(170,158,88,${0.4 + r() * 0.4})` : `rgba(78,104,40,${0.5 + r() * 0.4})`; g.lineWidth = 1 + r() * 1.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
}
// the dent of a landing ball: a dark hollow, bruised grass around it and a raised lip on the far side
function pitchDrawing(g) {
  const c = 64, r = mulberry32(5);
  let q = g.createRadialGradient(c, c, 14, c, c, 58); q.addColorStop(0, 'rgba(74,84,34,0.55)'); q.addColorStop(1, 'rgba(74,84,34,0)');
  g.fillStyle = q; g.fillRect(0, 0, 128, 128);
  q = g.createRadialGradient(c, c + 5, 2, c, c, 27); q.addColorStop(0, 'rgba(40,30,16,0.95)'); q.addColorStop(0.6, 'rgba(66,52,28,0.85)'); q.addColorStop(1, 'rgba(70,70,32,0)');
  g.fillStyle = q; g.beginPath(); g.arc(c, c, 27, 0, 7); g.fill();
  g.lineCap = 'round'; g.lineWidth = 6; g.strokeStyle = 'rgba(186,196,112,0.75)'; g.beginPath(); g.arc(c, c, 27, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
  g.lineWidth = 3; g.strokeStyle = 'rgba(48,52,22,0.5)'; g.beginPath(); g.arc(c, c, 32, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
  for (let i = 0; i < 40; i++) { const a = r() * 7, d = 24 + r() * 16; g.fillStyle = `rgba(80,58,34,${0.3 + r() * 0.4})`; g.beginPath(); g.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, 0.8 + r() * 1.4, 0, 7); g.fill(); }
}
function buildTurf() {
  TURF.built = true;
  for (const [k, d] of Object.entries(TURF_KINDS)) { TURF.im[k] = decalMesh(sandTexture(128, k === 'pitch' ? 128 : 256, d.draw), d.w, d.l, d.max); TURF.n[k] = 0; TURF.marks[k] = []; }
}
function clearTurfMarks() {
  for (const k in TURF.im) { TURF.n[k] = 0; TURF.im[k].count = 0; TURF.marks[k] = []; }
  TURF.fixing = [];
  for (const p of TURF.pelts) dropPelt(p); TURF.pelts = [];
}

// kind: see TURF_KINDS; yaw: direction of the shot; size: 1 = normal; dirt: how much earth flies (0–1); surf: the grass it is in
const _tfM = new THREE.Matrix4(), _tfQ = new THREE.Quaternion(), _tfQ2 = new THREE.Quaternion(), _tfN = new THREE.Vector3(), _tfP = new THREE.Vector3(), _tfS = new THREE.Vector3(), _tfUp = new THREE.Vector3(0, 1, 0);
function turfMark(kind, x, z, yaw, size, dirt, surf) {
  if (!TURF.built) buildTurf();
  const im = TURF.im[kind]; if (!im) return;
  const i = TURF.n[kind]++ % TURF_KINDS[kind].max;
  placeTurf(TURF.marks[kind][i] = { kind, i, x, z, yaw, size, k: 1 });
  im.count = Math.min(TURF.n[kind], TURF_KINDS[kind].max);
  if (dirt > 0) throwTurf(x, z, yaw, dirt, surf, kind === 'divot' || kind === 'fatal');
}
function placeTurf(m) {
  const w = m.size * m.k, l = m.kind === 'pitch' ? w : m.k > 0 ? m.size * (0.4 + 0.6 * m.k) : 0;      // a divot closes from the sides, a pitch mark all around
  _tfQ.setFromUnitVectors(_tfUp, _tfN.fromArray(terrainNormal(m.x, m.z))).multiply(_tfQ2.setFromAxisAngle(_tfUp, m.yaw));
  const im = TURF.im[m.kind]; im.setMatrixAt(m.i, _tfM.compose(_tfP.set(m.x, Hw(m.x, m.z) + 0.01, m.z), _tfQ, _tfS.set(w, 1, l))); im.instanceMatrix.needsUpdate = true;
}
// somebody repairs the turf at (x, z): all marks there close, and the flaps of turf that flew out of them are put back
function fixTurf(x, z) {
  const here = o => Math.hypot(o.x - x, o.z - z) < 0.3;
  for (const k in TURF.marks) for (const m of TURF.marks[k]) if (m.k === 1 && here(m)) { m.k = 0.999; TURF.fixing.push(m); }
  TURF.pelts = TURF.pelts.filter(p => { if (!here(p.from)) return true; dropPelt(p); return false; });
}

// the club has hit the ball (st: the shot, lie: where the ball lay)
function turfShot(st, lie) {
  const c = CLUBS[game.club], P = game.power, yaw = game.aimYaw;
  if (c.putter || !TURF_SOFT.has(lie) || (game.practice && game.practice.kind === 'range')) return;      // (the range has mats)
  const at = d => [game.ball.x - Math.sin(yaw) * d, game.ball.z - Math.cos(yaw) * d];
  if (st.fatal) {                                 // a bad strike: the club digs a long gash and earth flies
    const s = 0.7 + 0.45 * P, [x, z] = at(0.2 * s);
    turfMark('fatal', x, z, yaw + (Math.random() - 0.5) * 0.25, s, 0.5 + 0.5 * P, lie); sfx.thud(15); return;
  }
  const wood = game.club <= 3;                    // woods and the hybrid sweep the ball away; off a tee peg they don't touch the ground
  if (P < 0.3 || (wood && lie === S_TEE)) return;
  const s = (wood ? 0.55 : 0.7) + 0.4 * P, [x, z] = at(0.13 * s);          // the divot starts at the ball, not behind it
  turfMark('divot', x, z, yaw + (Math.random() - 0.5) * 0.12, lie === S_TEE ? s * 0.8 : s, (wood ? 0.12 : 0.3) * P, lie);
}
// the ball has come down (ev: the bounce from physStep, ev.speed = speed into the ground)
function turfLanding(st, ev) {
  if (!TURF_SOFT.has(ev.surf) || st.bounces > 2) return;
  const vh = Math.hypot(st.vx, st.vz), yaw = Math.atan2(-st.vx, -st.vz);
  if (st.fatal && st.bounces === 1 && vh > 6) { turfMark('skid', st.x, st.z, yaw, clamp(vh / 28, 0.5, 1.1), 0.25, ev.surf); return; }     // low and hot: it ploughs along
  if (ev.speed < 5) return;
  turfMark('pitch', st.x, st.z, yaw, clamp(ev.speed / 18, 0.55, 1.25) * (st.bounces === 1 ? 1 : 0.7), st.bounces === 1 ? 0.06 : 0, ev.surf);
}

/* ---------- earth and grass flying off the club ---------- */
const TURF_GREEN = { [S_GREEN]: 0x7fae4c, [S_FRINGE]: 0x6f9f42, [S_FAIR]: 0x6c9a40, [S_TEE]: 0x6c9a40, [S_SEMI]: 0x5d8a38 };
function peltGeometry() {                         // a flap of turf: grass on top, soil below, uneven rim
  const g = new THREE.CylinderGeometry(0.5, 0.42, 0.2, 9, 1), p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.28 * Math.sin(a * 3 + 1) + 0.12 * Math.sin(a * 5), top = p.getY(i) > 0;
    p.setXYZ(i, p.getX(i) * k * 0.62, p.getY(i) + (top ? 0.05 * Math.sin(a * 4) : 0), p.getZ(i) * k);
    col.set(top ? [1, 1, 1] : [0.62, 0.36, 0.38], i * 3);                  // (times the grass colour = brown)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
function dropPelt(p) { world.remove(p.m); p.m.material.dispose(); }
function throwTurf(x, z, yaw, k, surf, club) {
  if (!FX.dropTex) FX.dropTex = dropTexture();
  if (!TURF.peltGeo) TURF.peltGeo = peltGeometry();
  const green = new THREE.Color(TURF_GREEN[surf] || 0x557a34), y0 = Hw(x, z) + 0.02, dx = -Math.sin(yaw), dz = -Math.cos(yaw), N = Math.round(30 + 330 * k);
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), col = new Float32Array(N * 3), c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const j = i * 3, f = (club ? 0.6 + Math.random() * 6 : (Math.random() - 0.3) * 1.6) * (0.5 + 0.6 * k), s = (Math.random() - 0.5) * (club ? 2.8 : 1.6) * (0.5 + k), u = (0.6 + Math.random() * 3.8) * (0.45 + 0.65 * k);
    pos.set([x + (Math.random() - 0.5) * 0.08, y0, z + (Math.random() - 0.5) * 0.08], j); vel.set([dx * f - dz * s, u, dz * f + dx * s], j);
    if (Math.random() < 0.3) c.copy(green).multiplyScalar(0.6 + Math.random() * 0.5); else c.set(0x5a3d23).multiplyScalar(0.6 + Math.random() * 0.8);
    col.set([c.r, c.g, c.b], j);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.035, map: FX.dropTex, vertexColors: true, transparent: true, depthWrite: false }));
  pts.frustumCulled = false; scene.add(pts); TURF.bits.push({ t: 0, pts, pos, vel, N });
  if (!club) return;
  // the flaps of turf land a few metres on and stay there for the round
  for (let i = 0, n = k > 0.45 ? 3 : k > 0.15 ? 1 : 0; i < n; i++) {
    const m = new THREE.Mesh(TURF.peltGeo, new THREE.MeshStandardMaterial({ color: green.clone().multiplyScalar(0.6), vertexColors: true, roughness: 1 }));
    const s = (i ? 0.06 + Math.random() * 0.05 : 0.12 + 0.12 * k), f = (2 + Math.random() * 2.5) * (0.6 + 0.6 * k), side = (Math.random() - 0.5) * 1.4;
    m.scale.set(s, s * 0.7, s); m.position.set(x, y0 + 0.02, z); m.castShadow = true; m.receiveShadow = true; world.add(m);
    TURF.pelts.push({ m, s, from: { x, z }, fly: true, v: new THREE.Vector3(dx * f - dz * side, 2 + Math.random() * 1.8, dz * f + dx * side), w: (Math.random() - 0.5) * 16 });
  }
  while (TURF.pelts.length > 80) dropPelt(TURF.pelts.shift());
}
function updateTurf(dt) {
  TURF.fixing = TURF.fixing.filter(m => {
    if (TURF.marks[m.kind][m.i] !== m) return false;                       // (its place has been taken by a new mark)
    m.k = Math.max(0, m.k - dt / TURF_FIX_T); placeTurf(m); return m.k > 0;
  });
  for (let s = TURF.bits.length - 1; s >= 0; s--) {
    const B = TURF.bits[s]; B.t += dt;
    for (let i = 0; i < B.N; i++) {
      const j = i * 3; if (B.vel[j + 1] === -99) continue;
      B.vel[j + 1] -= 9.81 * dt; B.vel[j] *= 1 - 0.8 * dt; B.vel[j + 2] *= 1 - 0.8 * dt;
      for (let a = 0; a < 3; a++) B.pos[j + a] += B.vel[j + a] * dt;
      const h = Hw(B.pos[j], B.pos[j + 2]) + 0.012; if (B.pos[j + 1] < h) { B.pos[j + 1] = h; B.vel[j + 1] = -99; }        // lies on the grass
    }
    B.pts.geometry.attributes.position.needsUpdate = true;
    B.pts.material.opacity = 1 - smoothstep(9, 14, B.t);
    if (B.t > 14) { scene.remove(B.pts); B.pts.geometry.dispose(); B.pts.material.dispose(); TURF.bits.splice(s, 1); }
  }
  for (const p of TURF.pelts) {
    if (!p.fly) continue;
    p.v.y -= 9.81 * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += p.w * dt; p.m.rotation.z += p.w * 0.6 * dt;
    const h = Hw(p.m.position.x, p.m.position.z) + p.s * 0.06;
    if (p.m.position.y < h) { p.m.position.y = h; p.fly = false; p.m.rotation.set((Math.random() - 0.5) * 0.3 + (Math.random() < 0.5 ? Math.PI : 0), Math.random() * 6.28, (Math.random() - 0.5) * 0.3); }
  }
}

/* =====================================================================
   Birds. A few of them sit in real trees around the player; each keeps singing from its tree for a while, then another one
   takes over somewhere else. Loudness, left / right and echo follow from where the tree is. The songs are synthesised like
   all sounds of the game: common Swiss birds in summer, and a tawny owl after dark.
   ===================================================================== */
const BIRDS = { list: [], voices: [], wait: 1.5, max: 8, reach: 120,
  hoot: 30, HOOT: { woodPigeon: 1, tawnyOwl: 1 } };                        // hoot: s until the next "uhu" – owl and pigeon together about once in 2 minutes

// one whistled note: f = pitches in Hz the note slides through; o.vib / o.rate: trill depth (share of the pitch) and speed in Hz; o.trem: flutter
function birdNote(ac, out, t, dur, f, gain, o = {}) {
  const n = Math.max(12, Math.ceil(dur * (o.rate || o.trem ? 500 : 150))), F = new Float32Array(n), G = new Float32Array(n), att = o.att || 0.18;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1), p = u * (f.length - 1), k = Math.min(f.length - 2, Math.floor(p)), s = u * dur;
    F[i] = f[k] * Math.pow(f[k + 1] / f[k], p - k) * (1 + (o.vib || 0) * Math.sin(s * (o.rate || 0) * 2 * Math.PI));
    G[i] = gain * smoothstep(0, att, u) * smoothstep(0, 0.45, 1 - u) * (o.trem ? 0.55 + 0.45 * Math.sin(s * o.trem * 2 * Math.PI) : 1);
  }
  const os = ac.createOscillator(), g = ac.createGain();
  if (!ac.birdWave) ac.birdWave = ac.createPeriodicWave(new Float32Array(4), new Float32Array([0, 1, 0.09, 0.03]), { disableNormalization: true });
  os.setPeriodicWave(ac.birdWave); os.frequency.setValueCurveAtTime(F, t, dur); g.gain.value = 0; g.gain.setValueCurveAtTime(G, t, dur);
  os.connect(g).connect(out); os.start(t); os.stop(t + dur + 0.01);
}
// song(note, r, B): r = random numbers, B = this bird's own numbers (0–1, always the same for one bird). Returns the length in s
const SONGS = {
  // Amsel: slow, mellow flute phrases with a short, thin twitter at the end
  blackbird: { gain: 0.95, pause: [3, 6], song(note, r, B) {
    let t = 0; const n = 3 + (r() * 4 | 0), base = 1850 + 350 * B[0];
    for (let i = 0; i < n; i++) {
      const d = 0.13 + r() * 0.24, a = base * (0.92 + 0.5 * B[1 + (r() * 5 | 0)]), b = base * (0.92 + 0.5 * B[1 + (r() * 5 | 0)]);
      note(t, d, r() < 0.4 ? [a, a * 1.02, a * 0.98] : [a, (a + b) / 2 * 1.05, b], 0.8 + r() * 0.2, r() < 0.25 ? { vib: 0.035, rate: 28 } : {}); t += d + 0.02 + r() * 0.09;
    }
    for (let i = 0, m = 3 + (r() * 5 | 0); i < m; i++) { const f = 4200 + r() * 2300; note(t, 0.05, [f, f * (0.8 + r() * 0.4)], 0.2); t += 0.055 + r() * 0.03; }
    return t; } },
  // Kohlmeise: "zi-bäh, zi-bäh, zi-bäh"
  greatTit: { gain: 0.6, pause: [3, 7], song(note, r, B) {
    const hi = 4300 + 700 * B[0], lo = hi * (0.72 + 0.08 * B[1]), n = 4 + (r() * 4 | 0), T = 0.36 + 0.08 * B[2];
    for (let i = 0; i < n; i++) { note(i * T, 0.1, [hi * 1.03, hi], 0.8); note(i * T + 0.15, 0.15, [lo, lo * 0.98], 1); }
    return n * T; } },
  // Buchfink: a trill that speeds down the scale and ends in a flourish
  chaffinch: { gain: 0.62, pause: [5, 9], song(note, r, B) {
    let t = 0; const top = 5200 + 600 * B[0];
    for (const [n, f, dt] of [[4 + (B[1] * 2 | 0), top, 0.125], [5, top * 0.84, 0.1], [4 + (B[2] * 3 | 0), top * 0.68, 0.085]])
      for (let i = 0; i < n; i++) { note(t, dt * 0.72, [f * 1.16, f * 0.86, f * 0.74], 0.55 + 0.4 * Math.min(1, t)); t += dt; }
    note(t, 0.1, [top * 0.6, top * 0.95], 0.9); note(t + 0.11, 0.16, [top * 1.02, top * 0.7, top * 0.5], 1); note(t + 0.29, 0.07, [top * 0.62, top * 0.55], 0.6);
    return t + 0.4; } },
  // Zilpzalp: "zilp zalp zalp zilp zalp …"
  chiffchaff: { gain: 0.5, pause: [4, 8], song(note, r, B) {
    const n = 7 + (r() * 8 | 0), T = 0.27 + 0.05 * B[0];
    for (let i = 0; i < n; i++) { const f = (i % 2 === 0) !== (r() < 0.25) ? 4900 : 4050; note(i * T, 0.1, [f * 1.45, f * 1.05, f], 0.85 + 0.15 * r(), { att: 0.08 }); }
    return n * T; } },
  // Ringeltaube: five deep coos, repeated
  woodPigeon: { gain: 1.0, pause: [8, 16], song(note, r, B) {
    const f = 440 + 50 * B[0]; let t = 0;
    for (let k = 0, m = 2 + (r() * 2 | 0); k < m; k++) for (const [d, p, g, gap] of [[0.22, 0.96, 0.6, 0.06], [0.52, 1.06, 1, 0.08], [0.48, 1, 0.9, 0.2], [0.2, 0.98, 0.7, 0.08], [0.26, 0.95, 0.65, 0.3]]) { note(t, d, [f * p * 0.95, f * p, f * p * 0.95], g, { att: 0.3 }); t += d + gap; }
    return t; } },
  // Rotmilan: a drawn-out whistle that falls, then trembles up and down
  redKite: { gain: 0.6, pause: [14, 30], song(note, r) {
    const f = 2500 + 250 * r(); note(0, 0.75, [f * 0.95, f * 1.12, f * 0.85], 1);
    let t = 0.8; for (let i = 0, n = 3 + (r() * 3 | 0); i < n; i++) { note(t, 0.2, [f * 0.85, f * 1.05, f * 0.82], 0.8 - 0.08 * i); t += 0.21; }
    return t; } },
  // Waldkauz: one hoot, a pause, then the long trembling one
  tawnyOwl: { gain: 1.0, pause: [12, 25], song(note, r, B) {
    const f = 760 + 90 * B[0]; note(0, 0.7, [f * 0.94, f, f * 0.88], 0.9, { att: 0.3 }); note(3.1, 0.16, [f * 0.9, f * 0.93], 0.5); note(3.55, 1.5, [f * 0.95, f * 1.03, f * 0.9], 1, { trem: 9, att: 0.12 });
    return 5.1; } },
};
// which birds sing now, and how many: most in the morning and evening, few at noon (none in the rain: updateBirds)
function birdsNow() {
  const el = WEATHER.sunEl, h = WEATHER.clock / 60, wet = WEATHER.fog ? 0.6 : 1;
  if (el < -5) return { max: 1, mix: { tawnyOwl: BIRDS.hoot > 0 ? 0 : 1 } };
  const noon = 1 - smoothstep(1.5, 5, Math.abs(h - 13.3)), n = BIRDS.max * wet * (1 - 0.5 * noon);
  return { max: Math.max(1, Math.round(n)), mix: { blackbird: el < 25 ? 4 : 1, greatTit: 2.5, chaffinch: 3, chiffchaff: 2.5, woodPigeon: BIRDS.hoot > 0 ? 0 : 1.5, redKite: el > 12 && WILD.kites.length ? 0.8 : 0 } };
}
function newBird(mix) {
  let k = Object.values(mix).reduce((a, b) => a + b, 0) * Math.random(), sp = null;
  for (const n in mix) { k -= mix[n]; if (k <= 0 && mix[n] > 0) { sp = n; break; } }
  if (!sp) return;
  let at = null;
  if (sp === 'redKite') { if (BIRDS.list.some(b => b.sp === sp)) return; const q = WILD.kites[Math.random() * WILD.kites.length | 0].g; at = () => q.position; }     // the one circling up there
  else {
    for (let i = 0; i < 80 && !at; i++) {
      const t = trees[Math.random() * trees.length | 0]; if (!t) return;
      const d = Math.hypot(t.x - camera.position.x, t.z - camera.position.z);
      if (d > 10 && d < BIRDS.reach && !BIRDS.list.some(b => b.tree === t)) { const p = new THREE.Vector3(t.x, t.cy, t.z); at = () => p; at.tree = t; }
    }
    if (!at) return;
  }
  BIRDS.list.push({ sp, at, tree: at.tree, own: Array.from({ length: 6 }, Math.random), wait: Math.random() * 3, songs: 3 + (Math.random() * 7 | 0) });
}
// how a bird at p sounds from here
function birdPlace(v, p) {
  const e = camera.matrixWorld.elements, dx = p.x - camera.position.x, dy = p.y - camera.position.y, dz = p.z - camera.position.z, d = Math.hypot(dx, dy, dz) || 1;
  v.pan.pan.value = clamp((dx * e[0] + dy * e[1] + dz * e[2]) / d, -1, 1) * 0.8;
  v.gain.gain.value = 0.18 * 16 / (16 + d); v.far.frequency.value = Math.max(2500, 14000 * Math.exp(-d / 110)); v.echo.gain.value = Math.min(0.9, 0.15 + d / 130);
}
// the echo of the woods, shared by all birds
function birdEcho(B) {
  if (BIRDS.echo && BIRDS.echo.context === B.ac) return BIRDS.echo;
  const n = B.ac.sampleRate * 1.3 | 0, buf = B.ac.createBuffer(2, n, B.ac.sampleRate), c = B.ac.createConvolver();
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4); }
  c.buffer = buf; c.connect(B.out); return (BIRDS.echo = c);
}
function sing(B, b) {
  const S = SONGS[b.sp], ac = B.ac, v = { at: b.at, bus: ac.createGain(), far: ac.createBiquadFilter(), gain: ac.createGain(), pan: ac.createStereoPanner(), echo: ac.createGain() };
  v.bus.gain.value = S.gain; v.far.type = 'lowpass'; v.far.Q.value = 0.3;
  v.bus.connect(v.far).connect(v.gain).connect(v.pan).connect(B.out); v.gain.connect(v.echo).connect(birdEcho(B));
  birdPlace(v, b.at());
  const t0 = ac.currentTime + 0.05, len = S.song((t, d, f, g, o) => birdNote(ac, v.bus, t0 + t, d, f, g, o), Math.random, b.own);
  v.end = t0 + len + 0.2; BIRDS.voices.push(v); return len;
}
function updateBirds(dt) {
  const B = sfx.bus;                                                       // null: sound off, or not allowed yet by the browser
  if (!B || game.mode === 'intro') { BIRDS.wait = 1; return; }
  for (let i = BIRDS.voices.length - 1; i >= 0; i--) {
    const v = BIRDS.voices[i];
    if (B.ac.currentTime > v.end) { v.pan.disconnect(); v.echo.disconnect(); BIRDS.voices.splice(i, 1); } else birdPlace(v, v.at());
  }
  if (WEATHER.rain) { BIRDS.list = []; BIRDS.wait = 3; return; }           // no birds in the rain (a song that has begun ends)
  BIRDS.wait -= dt; BIRDS.hoot -= dt;
  if (BIRDS.wait <= 0) {                                                   // now and then: who is here?
    const N = birdsNow(); BIRDS.wait = BIRDS.list.length < N.max / 2 ? 0.4 : 1.5 + Math.random() * 3;      // (a new round: the chorus starts quickly)
    BIRDS.list = BIRDS.list.filter(b => b.songs > 0 && N.mix[b.sp] && b.at().distanceTo(camera.position) < BIRDS.reach * 1.6);
    if (BIRDS.list.length > N.max) BIRDS.list.length = N.max; else if (BIRDS.list.length < N.max) newBird(N.mix);
  }
  for (const b of BIRDS.list) {
    if (b.songs <= 0 || (b.wait -= dt) > 0) continue;
    if (BIRDS.HOOT[b.sp]) { if (BIRDS.hoot > 0) continue; BIRDS.hoot = 120 + Math.random() * 40; }
    const [a, c] = SONGS[b.sp].pause; b.wait = sing(B, b) + a + Math.random() * (c - a); b.songs--;
  }
}
function updateAmbience(dt) { updateTurf(dt); updateBirds(dt); }
