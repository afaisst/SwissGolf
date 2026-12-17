// SwissGolf – wildlife: mallards paddling on the ponds, Canada geese grazing in the rough (they walk away from
// golfers who come too close), flocks of small birds and red kites circling over the course.
// buildWildlife() places them once the course is built; updateWildlife(dt) animates them every frame.
const WILD = { ducks: [], geese: [], flocks: [], kites: [], feathers: [], t: 0 };

function wildRng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const _wm = {};
function wildMat(hex, o = {}) { const k = hex + JSON.stringify(o); return _wm[k] || (_wm[k] = new THREE.MeshStandardMaterial(Object.assign({ color: hex, roughness: 0.8, flatShading: true }, o))); }
const _wg = {
  sphere: new THREE.SphereGeometry(1, 10, 8),
  cone: new THREE.ConeGeometry(1, 1, 6),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 6)
};
function wpart(parent, geo, mat, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz); m.castShadow = true; parent.add(m); return m;
}

/* ---------------- models (facing +z) ---------------- */
function makeDuck(male) {
  const g = new THREE.Group();
  const body = male ? wildMat(0x8d8a84) : wildMat(0x7a5a3a), head = male ? wildMat(0x1f6b3a, { roughness: 0.4, metalness: 0.2 }) : wildMat(0x6e5134);
  wpart(g, _wg.sphere, body, 0, 0.04, 0, 0.11, 0.08, 0.19);
  if (male) wpart(g, _wg.sphere, wildMat(0x5b3a2a), 0, 0.06, 0.1, 0.085, 0.07, 0.08);           // chestnut breast
  wpart(g, _wg.cone, male ? wildMat(0x222222) : body, 0, 0.08, -0.19, 0.04, 0.09, 0.03, -1.9);  // tail
  wpart(g, _wg.cyl, male ? wildMat(0xf2f2ee) : body, 0, 0.12, 0.13, 0.03, 0.06, 0.03, 0.3);      // neck (white ring on the drake)
  const h = new THREE.Group(); h.position.set(0, 0.16, 0.15); g.add(h);
  wpart(h, _wg.sphere, head, 0, 0, 0, 0.045, 0.045, 0.055);
  wpart(h, _wg.sphere, wildMat(male ? 0xe8b423 : 0xc98a2a), 0, -0.01, 0.06, 0.02, 0.01, 0.035);  // bill
  g.userData.head = h;
  return g;
}
// goose legs: hip → shank (tibia) → hock (the joint that points backwards) → tarsus → webbed foot
const GOOSE_LEG = { hip: 0.31, l1: 0.105, l2: 0.12, ank: 0.013, drop: 0.1 };   // drop: the body sits low on short legs
function gooseLegGeo() {
  if (!_wg.gleg) { _wg.gleg = new THREE.CylinderGeometry(1, 0.75, 1, 6); _wg.gleg.translate(0, -0.5, 0); }   // unit bone hanging down from its joint
  return _wg.gleg;
}
function gooseFootGeo() {
  if (_wg.gfoot) return _wg.gfoot;
  // three front toes joined by a web whose edge curves back between the toes
  const toes = [[-0.6, 0.085], [0, 0.1], [0.6, 0.085]], P = [[-0.012, -0.014]];
  toes.forEach(([a, l], i) => {
    if (i) { const [a0, l0] = toes[i - 1], am = (a + a0) / 2, lm = 0.7 * (l + l0) / 2; P.push([Math.sin(am) * lm, Math.cos(am) * lm]); }
    const tx = Math.sin(a) * l, ty = Math.cos(a) * l, px = Math.cos(a) * 0.006, py = -Math.sin(a) * 0.006;
    P.push([tx - px, ty - py], [tx + Math.sin(a) * 0.004, ty + Math.cos(a) * 0.004], [tx + px, ty + py]);
  });
  P.push([0.012, -0.014]);
  const sh = new THREE.Shape(); sh.moveTo(P[0][0], P[0][1]); for (const p of P.slice(1)) sh.lineTo(p[0], p[1]);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: false });
  geo.rotateX(Math.PI / 2); geo.translate(0, 0.006, 0);                                              // lies flat, toes forward (+z)
  return (_wg.gfoot = geo);
}
function makeGoose() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const brown = wildMat(0x7d6e5c), pale = wildMat(0xd9d0c0), black = wildMat(0x1c1b1a), white = wildMat(0xf4f2ee);
  const skin = wildMat(0x232221, { roughness: 0.55 }), web = wildMat(0x232221, { roughness: 0.55, side: THREE.DoubleSide });
  wpart(body, _wg.sphere, brown, 0, 0.42, 0, 0.16, 0.14, 0.3);
  wpart(body, _wg.sphere, pale, 0, 0.36, 0.06, 0.13, 0.1, 0.2);                                       // pale breast
  wpart(body, _wg.cone, black, 0, 0.44, -0.3, 0.07, 0.12, 0.05, -1.75);                                // tail
  wpart(body, _wg.sphere, white, 0, 0.4, -0.24, 0.07, 0.05, 0.05);                                      // white under-tail
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.072, GOOSE_LEG.hip, 0.02); body.add(hip);
    wpart(hip, _wg.sphere, brown, 0, -0.01, -0.005, 0.042, 0.06, 0.055);                               // feathered thigh, blends into the belly
    const up = new THREE.Group(); hip.add(up);
    wpart(up, gooseLegGeo(), skin, 0, -0.03, 0, 0.02, GOOSE_LEG.l1 - 0.03, 0.022);
    const kn = new THREE.Group(); kn.position.y = -GOOSE_LEG.l1; up.add(kn);
    wpart(kn, _wg.sphere, skin, 0, 0, 0, 0.016, 0.017, 0.018);                                         // hock
    wpart(kn, gooseLegGeo(), skin, 0, 0, 0, 0.013, GOOSE_LEG.l2, 0.014);                               // tarsus
    const an = new THREE.Group(); an.position.y = -GOOSE_LEG.l2; kn.add(an);
    const foot = new THREE.Group(); foot.position.y = -GOOSE_LEG.ank; an.add(foot);
    const fm = new THREE.Mesh(gooseFootGeo(), web); fm.castShadow = true; foot.add(fm);
    for (const [a, l] of [[-0.6, 0.085], [0, 0.1], [0.6, 0.085]]) {                                     // toe ridges on top of the web
      const t = wpart(foot, _wg.cyl, skin, Math.sin(a) * l * 0.5, 0.008, Math.cos(a) * l * 0.5, 0.006, l, 0.005);
      t.rotation.order = 'YXZ'; t.rotation.set(Math.PI / 2, a, 0);
    }
    legs.push({ s, hip, up, kn, an, foot });
  }
  const neck = new THREE.Group(); neck.position.set(0, 0.46, 0.24); body.add(neck);
  const n = new THREE.Mesh(_wg.cyl, black); n.scale.set(0.028, 0.38, 0.028); n.position.y = 0.19; n.castShadow = true; neck.add(n);
  const head = new THREE.Group(); head.position.set(0, 0.4, 0.02); neck.add(head);
  wpart(head, _wg.sphere, black, 0, 0, 0.02, 0.04, 0.042, 0.065);
  for (const s of [-1, 1]) wpart(head, _wg.sphere, white, s * 0.03, -0.01, 0.0, 0.012, 0.03, 0.035);   // white chinstrap
  wpart(head, _wg.cone, black, 0, -0.005, 0.1, 0.018, 0.06, 0.016, Math.PI / 2);                       // bill
  g.userData.neck = neck; g.userData.body = body; g.userData.legs = legs;
  gooseGait({ g, x: 0, s: 0 }, 0);
  return g;
}
// two-bone leg: point the shank/tarsus chain at a foot target (dz forward, dy down, in the hip's frame), hock bending backwards
function poseGooseLeg(L, dz, dy, pitch, fold) {
  const l1 = GOOSE_LEG.l1, l2 = GOOSE_LEG.l2, D = Math.min(l1 + l2 - 1e-3, Math.max(0.06, Math.hypot(dz, dy)));
  const phi = Math.atan2(-dz, -dy);
  const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D))));
  const b = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + l2 * l2 - D * D) / (2 * l1 * l2))));
  const t1 = phi + a, t2 = b - Math.PI;
  L.up.rotation.x = t1; L.kn.rotation.x = t2; L.an.rotation.x = -(t1 + t2) + pitch;
  L.foot.scale.x = 1 - fold;
}
// walking gait, driven by how far the goose actually moved: one foot planted while the other swings forward,
// the body rolling over the standing leg (the waddle), bobbing a little, the head nodding with each step
const _gv = new THREE.Vector3(), _gm = new THREE.Matrix4();
function gooseGait(q, dt) {
  const ud = q.g.userData, body = ud.body; if (!ud.legs) return;
  let d = q.lx === undefined ? 0 : Math.hypot(q.x - q.lx, q.s - q.ls); q.lx = q.x; q.ls = q.s;
  if (d > 1) d = 0;
  q.v = lerp(q.v || 0, dt > 0 ? Math.min(3, d / dt) : 0, Math.min(1, dt * 8));
  const v = q.v, w = Math.min(1, v / 0.12), run = Math.min(1, v / 1.8);
  const stride = Math.min(0.2, 0.1 + 0.06 * v), duty = 0.62 - 0.17 * run;
  q.gp = ((q.gp || 0) + (v > 0.02 ? v / stride * dt : 0)) % 1;
  const ph = 2 * Math.PI * (q.gp - duty / 2), roll = w * (0.085 - 0.035 * run) * Math.sin(ph + Math.PI / 2);
  body.position.set(-w * 0.012 * Math.sin(ph + Math.PI / 2), -GOOSE_LEG.drop + w * (0.006 * Math.cos(2 * ph) - 0.015 * run), w * 0.02 * run);
  body.rotation.set(w * 0.12 * run, 0, roll);                                                          // leans forward when running
  body.updateMatrix(); _gm.copy(body.matrix).invert();
  const lift = 0.03 + 0.02 * run;
  for (const L of ud.legs) {
    const p = (q.gp + (L.s > 0 ? 0.5 : 0)) % 1;
    let z, y = 0, pitch = 0, fold = 0;
    if (p < duty) z = stride * (0.5 - p / duty);                                                       // planted: slides back under the body
    else {
      const u = (p - duty) / (1 - duty), e = u * u * (3 - 2 * u), sw = Math.sin(Math.PI * u);
      z = stride * (e - 0.5); y = lift * sw; pitch = 0.55 * sw; fold = 0.4 * sw;                       // swing: lifted, toes droop, web folds
    }
    _gv.set(L.s * 0.08, GOOSE_LEG.ank + w * y, 0.03 + w * z).applyMatrix4(_gm);
    const dx = _gv.x - L.hip.position.x, dy = _gv.y - L.hip.position.y, dz = _gv.z - L.hip.position.z;
    const tz = Math.atan2(dx, -dy); L.hip.rotation.z = tz;
    poseGooseLeg(L, dz, -Math.hypot(dx, dy), w * pitch - body.rotation.x, w * fold);
    L.foot.rotation.z = -(roll + tz);
  }
  if (dt > 0) ud.neck.rotation.x += w * 0.06 * Math.sin(2 * ph);
}
function makeBird(span, hex) {
  const g = new THREE.Group(), m = wildMat(hex, { side: THREE.DoubleSide });
  wpart(g, _wg.sphere, m, 0, 0, 0, span * 0.08, span * 0.07, span * 0.28);
  wpart(g, _wg.cone, m, 0, 0, -span * 0.3, span * 0.07, span * 0.16, span * 0.02, -Math.PI / 2);
  const wings = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group(); p.position.set(s * span * 0.05, 0, 0); g.add(p);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(span * 0.5, span * 0.18), m);
    w.rotation.x = -Math.PI / 2; w.position.x = s * span * 0.25; p.add(w); p.userData.s = s; wings.push(p);
  }
  g.userData.wings = wings;
  return g;
}
function makeKite() {      // red kite (Rotmilan): long angled wings, rufous body, forked tail
  const g = new THREE.Group(), body = wildMat(0x9c4a22, { side: THREE.DoubleSide }), dark = wildMat(0x2b2420, { side: THREE.DoubleSide }), pale = wildMat(0xd8d2c8, { side: THREE.DoubleSide });
  wpart(g, _wg.sphere, body, 0, 0, 0, 0.09, 0.08, 0.32);
  wpart(g, _wg.sphere, pale, 0, 0.02, 0.32, 0.06, 0.06, 0.07);
  for (const s of [-1, 1]) {           // forked tail
    const t = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.34), body); t.rotation.set(-Math.PI / 2, 0, s * 0.25); t.position.set(s * 0.05, 0, -0.42); g.add(t);
  }
  const wings = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group(); p.position.set(s * 0.06, 0, 0.04); g.add(p);
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.32), body); inner.rotation.x = -Math.PI / 2; inner.position.x = s * 0.21; p.add(inner);
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.22), dark); outer.rotation.set(-Math.PI / 2, 0, s * 0.25); outer.position.set(s * 0.58, 0, -0.04); p.add(outer);
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.12), pale); patch.rotation.x = -Math.PI / 2; patch.position.set(s * 0.5, -0.003, 0); p.add(patch);
    p.userData.s = s; wings.push(p);
  }
  g.userData.wings = wings;
  return g;
}

/* ---------------- placement ---------------- */
function wildOK(x, s) { return x > X0 + 10 && x < X1 - 10 && s > S0 + 10 && s < S1 - 10; }
// ground a goose may walk on (anything but water, sand, paths, roads, buildings and the woods)
function gooseGround(x, s) {
  const k = cell(x, s); if (k < 0 || !wildOK(x, s)) return false;
  const c = CLS[k]; return c !== S_WATER && c !== S_BUNKER && c !== S_PATH && c !== S_ROAD && c !== S_BUILDING && c !== S_FOREST && c !== S_DEEP;
}
// how much a goose likes a spot: rough is home, fairways and greens only now and then
function goosePref(x, s) { const c = CLS[cell(x, s)]; return c === S_ROUGH ? 1 : c === S_SEMI ? 0.5 : 0.18; }
function buildWildlife() {
  const r = wildRng(COURSE_DEF.terrain.length * 7919 + 13);
  // --- ducks: on the larger ponds (OSM or found in the terrain) ---
  const ponds = [];
  for (let s = S0 + 10; s < S1 - 10; s += 6) for (let x = X0 + 10; x < X1 - 10; x += 6) {
    if (waterDist(x, s) > -2.5) continue;
    if (ponds.some(p => Math.hypot(p[0] - x, p[1] - s) < 45)) continue;
    ponds.push([x, s]);
  }
  for (const [px, ps] of ponds.sort(() => r() - 0.5).slice(0, 7)) {
    const level = waterLevel(px, ps), n = 2 + Math.floor(r() * 4);
    for (let k = 0; k < n; k++) {
      let x = px, s = ps;
      for (let t = 0; t < 20; t++) { const a = r() * 6.28, d = r() * 6; if (waterDist(px + Math.cos(a) * d, ps + Math.sin(a) * d) < -1) { x = px + Math.cos(a) * d; s = ps + Math.sin(a) * d; break; } }
      const g = makeDuck(k % 2 === 0); g.position.set(x, level, -s); g.rotation.y = r() * 6.28; scene.add(g);
      WILD.ducks.push({ g, x, s, level, home: [px, ps], tx: x, ts: s, wait: r() * 4, ph: r() * 6 });
    }
  }
  // --- Canada geese: small groups that roam the course – mostly in the rough, now and then out on a fairway or green ---
  const rough = [], open = [];
  for (let s = S0 + 20; s < S1 - 20; s += 5) for (let x = X0 + 20; x < X1 - 20; x += 5) {
    const k = cell(x, s); if (k < 0 || !INCOURSE[k]) continue;
    if (!gooseGround(x, s) || pathDist(x, s) < 4 || waterDist(x, s) < 3 || bunkerDist(x, s) < 5 || teeDist(x, s) < 8) continue;
    if (treesNear(x, -s).some(t => Math.hypot(t.x - x, t.z + s) < 5)) continue;
    if (CLS[k] === S_ROUGH && fairwayDist(x, s) >= 5 && greenDist(x, s) >= 10) rough.push([x, s]);
    else if (CLS[k] === S_FAIR || CLS[k] === S_GREEN || CLS[k] === S_FRINGE || CLS[k] === S_SEMI) open.push([x, s]);
  }
  const groups = [];
  const pick = (list, max) => { let n = 0; for (const sp of list.sort(() => r() - 0.5)) { if (n >= max) break; if (groups.some(g => Math.hypot(g[0] - sp[0], g[1] - sp[1]) < 90)) continue; groups.push(sp); n++; } };
  pick(rough, 5); pick(open, 1 + (r() < 0.4 ? 1 : 0));
  for (const [gx, gs] of groups) {
    const grp = { cx: gx, cs: gs }, n = 4 + Math.floor(r() * 5);
    for (let k = 0; k < n; k++) {
      let x = gx, s = gs;
      for (let t = 0; t < 12; t++) { const a = r() * 6.28, d = 1 + r() * 5, xx = gx + Math.cos(a) * d, ss = gs + Math.sin(a) * d; if (gooseGround(xx, ss)) { x = xx; s = ss; break; } }
      const g = makeGoose(); g.position.set(x, heightAt(x, s), -s); g.rotation.y = r() * 6.28; scene.add(g);
      WILD.geese.push({ g, grp, x, s, yaw: g.rotation.y, tx: x, ts: s, state: 'graze', timer: r() * 5, ph: r() * 6, neck: 2.3 });
    }
  }
  // --- birds: flocks of small birds and two red kites ---
  const cx = (X0 + X1) / 2, cs = (S0 + S1) / 2, span = Math.min(X1 - X0, S1 - S0);
  for (let f = 0; f < 3; f++) {
    const fl = { cx: cx + (r() - 0.5) * span * 0.4, cs: cs + (r() - 0.5) * span * 0.4, R: span * (0.18 + r() * 0.2), h: 35 + r() * 35, w: (r() < 0.5 ? -1 : 1) * (9 + r() * 4), a: r() * 6.28, birds: [] };
    const n = 5 + Math.floor(r() * 5);
    for (let k = 0; k < n; k++) { const b = makeBird(0.32, 0x2d2a28); b.castShadow = false; scene.add(b); fl.birds.push({ g: b, k, ph: r() * 6, jx: (r() - 0.5) * 0.6, jy: (r() - 0.5) * 0.6 }); }
    WILD.flocks.push(fl);
  }
  for (let k = 0; k < 2; k++) {
    const g = makeKite(); scene.add(g);
    WILD.kites.push({ g, cx: cx + (r() - 0.5) * span * 0.5, cs: cs + (r() - 0.5) * span * 0.5, R: 35 + r() * 45, h: 60 + r() * 40, a: r() * 6.28, w: (r() < 0.5 ? -1 : 1) * 0.12, drift: r() * 6.28 });
  }
}

/* ---------------- animation ---------------- */
const _wv = new THREE.Vector3();
function turnTo(cur, want, k) { let d = want - cur; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; return cur + d * k; }
function updateWildlife(dt) {
  WILD.t += dt; const t = WILD.t, cam = camera.position;
  const px = game.player ? game.player.x : 0, pz = game.player ? game.player.z : 0;
  // ducks: paddle slowly to a new spot in the pond, rest, bob on the water
  for (const d of WILD.ducks) {
    if ((d.x - cam.x) ** 2 + (d.s + cam.z) ** 2 > 300 * 300) continue;
    if (d.wait > 0) d.wait -= dt;
    else {
      const dx = d.tx - d.x, ds = d.ts - d.s, L = Math.hypot(dx, ds);
      if (L < 0.2) {
        d.wait = 2 + Math.random() * 6;
        for (let k = 0; k < 10; k++) { const a = Math.random() * 6.28, rr = Math.random() * 10, x = d.home[0] + Math.cos(a) * rr, s = d.home[1] + Math.sin(a) * rr; if (waterDist(x, s) < -1.2) { d.tx = x; d.ts = s; break; } }
      } else {
        const v = 0.3 * dt; d.x += dx / L * v; d.s += ds / L * v;
        d.g.rotation.y = turnTo(d.g.rotation.y, Math.atan2(dx, -ds), Math.min(1, dt * 2));
      }
    }
    d.g.position.set(d.x, d.level + 0.01 * Math.sin(t * 1.7 + d.ph), -d.s);
    d.g.userData.head.rotation.x = d.wait > 0 ? 0.25 * Math.sin(t * 0.7 + d.ph) : 0;
  }
  // geese: graze (head down, pecking), look up now and then, wander a little; walk away from a golfer who comes close
  for (const q of WILD.geese) {
    if (q.dead) { gooseFall(q, dt); continue; }
    if ((q.x - cam.x) ** 2 + (q.s + cam.z) ** 2 > 300 * 300) continue;
    if (q.scare > 0) q.scare -= dt;
    const fx = q.scare > 0 ? q.sx : px, fz = q.scare > 0 ? -q.ss : pz;          // flee from the golfer, or from where a goose was hit
    const dp = Math.hypot(q.x - fx, -q.s - fz);
    if (dp < 9 && q.state !== 'flee') { q.state = 'flee'; }
    if (q.state === 'flee') {
      let ax = q.x - fx, as = q.s + fz; const L = Math.hypot(ax, as) || 1; ax /= L; as /= L;
      const v = (q.scare > 0 ? 2.2 : 1.3) * dt, nx = q.x + ax * v, ns = q.s + as * v;
      if (gooseGround(nx, ns)) { q.x = nx; q.s = ns; }
      q.yaw = turnTo(q.yaw, Math.atan2(ax, -as), Math.min(1, dt * 5));
      q.neck = lerp(q.neck, 0.15, Math.min(1, dt * 4));
      if (dp > 15 && !(q.scare > 0)) { q.state = 'look'; q.timer = 2 + Math.random() * 2; q.grp.cx = q.x; q.grp.cs = q.s; }
    } else {
      q.timer -= dt;
      if (q.timer <= 0) {
        const r = Math.random();
        if (r < 0.55) { q.state = 'graze'; q.timer = 4 + Math.random() * 8; }
        else if (r < 0.8) { q.state = 'look'; q.timer = 1.5 + Math.random() * 3; }
        else {
          // the group drifts across the course; new spots in the rough are taken readily, fairways and greens rarely
          if (Math.random() < 0.2) for (let k = 0; k < 6; k++) {
            const a = Math.random() * 6.28, d = 3 + Math.random() * 7, x = q.grp.cx + Math.cos(a) * d, s = q.grp.cs + Math.sin(a) * d;
            if (gooseGround(x, s) && Math.random() < goosePref(x, s)) { q.grp.cx = x; q.grp.cs = s; break; }
          }
          for (let k = 0; k < 6; k++) {
            const a = Math.random() * 6.28, d = 1 + Math.random() * 4, x = q.grp.cx + Math.cos(a) * d, s = q.grp.cs + Math.sin(a) * d;
            if (gooseGround(x, s)) { q.state = 'walk'; q.timer = 12; q.tx = x; q.ts = s; break; }
          }
          if (q.state !== 'walk') { q.state = 'look'; q.timer = 2; }
        }
      }
      if (q.state === 'walk') {
        const dx = q.tx - q.x, ds = q.ts - q.s, L = Math.hypot(dx, ds);
        if (L < 0.15) { q.state = 'graze'; q.timer = 3 + Math.random() * 6; }
        else if (q.timer <= 0.05) { q.state = 'graze'; q.timer = 3; }
        else { const v = 0.35 * dt; q.x += dx / L * v; q.s += ds / L * v; q.yaw = turnTo(q.yaw, Math.atan2(dx, -ds), Math.min(1, dt * 3)); }
        q.neck = lerp(q.neck, 0.5, Math.min(1, dt * 3));
      } else if (q.state === 'graze') q.neck = lerp(q.neck, 2.3 + 0.12 * Math.max(0, Math.sin(t * 5 + q.ph)), Math.min(1, dt * 4));
      else q.neck = lerp(q.neck, 0.05, Math.min(1, dt * 3));
    }
    q.g.position.set(q.x, heightAt(q.x, q.s), -q.s);
    q.g.rotation.set(0, q.yaw, 0);
    q.g.userData.neck.rotation.x = q.neck;
    gooseGait(q, dt);
  }
  updateFeathers(dt);
  // flocks: a V of small birds on a big lazy loop, flapping with short glides
  for (const fl of WILD.flocks) {
    fl.a += fl.w / fl.R * dt;
    const x = fl.cx + Math.cos(fl.a) * fl.R, s = fl.cs + Math.sin(fl.a) * fl.R * 0.7, y = fl.h + 6 * Math.sin(fl.a * 2.3);
    const hx = -Math.sin(fl.a) * Math.sign(fl.w), hs = Math.cos(fl.a) * 0.7 * Math.sign(fl.w), hl = Math.hypot(hx, hs);
    const fx = hx / hl, fs = hs / hl, yaw = Math.atan2(fx, -fs);
    for (const b of fl.birds) {
      const row = Math.ceil(b.k / 2), side = b.k === 0 ? 0 : (b.k % 2 ? 1 : -1);
      const back = row * 1.6, lat = side * row * 1.3;
      const bx = x - fx * back + fs * lat + b.jx, bs = s - fs * back - fx * lat + b.jy;
      b.g.position.set(bx, y + Math.sin(t * 1.3 + b.ph) * 0.4, -bs);
      b.g.rotation.set(0, yaw, -0.25 * Math.sign(fl.w));
      const glide = Math.sin(t * 0.5 + b.ph) > 0.6, flap = glide ? 0.12 : Math.sin(t * 13 + b.ph) * 0.7;
      for (const w of b.g.userData.wings) w.rotation.z = w.userData.s * flap;
    }
  }
  // red kites: slow circling glide on the thermals, the tail twisting, an occasional wing beat
  for (const k of WILD.kites) {
    k.a += k.w * dt; k.drift += dt * 0.01;
    const cx = k.cx + Math.cos(k.drift) * 60, cs = k.cs + Math.sin(k.drift) * 60;
    const x = cx + Math.cos(k.a) * k.R, s = cs + Math.sin(k.a) * k.R, y = k.h + 4 * Math.sin(k.a * 0.5);
    const sg = Math.sign(k.w), yaw = Math.atan2(-Math.sin(k.a) * sg, -Math.cos(k.a) * sg);
    k.g.position.set(x, y, -s); k.g.rotation.set(0, yaw, -0.35 * sg);
    const beat = Math.sin(t * 0.4 + k.R) > 0.85 ? Math.sin(t * 7) * 0.35 : 0.1;
    for (const w of k.g.userData.wings) w.rotation.z = w.userData.s * beat;
  }
}

/* ---------------- a ball that hits a goose ---------------- */
// Only a direct hit on the body counts (the ball has to fly into it – a rolling ball passes between the legs).
function gooseHit(st) {
  for (const q of WILD.geese) {
    if (q.dead) continue;
    const dx = st.x - q.x, dz = st.z + q.s; if (dx * dx + dz * dz > 1) continue;
    const yaw = q.yaw, c = Math.cos(yaw), sn = Math.sin(yaw);
    const lx = dx * c - dz * sn, lz = dx * sn + dz * c, ly = st.y - (heightAt(q.x, q.s) + 0.32);   // into the goose's own frame
    const e = (lx / 0.19) ** 2 + (ly / 0.17) ** 2 + (lz / 0.33) ** 2;                              // body ellipsoid + ball
    if (e > 1) continue;
    q.dead = true; q.fall = 0; q.fallDir = (lx >= 0 ? -1 : 1);                                    // topples away from the ball
    q.hitV = Math.hypot(st.vx, st.vy, st.vz);
    featherBurst(st.x, st.y, st.z, st.vx, st.vz, q.hitV);
    // the ball bounces off, losing most of its speed
    const n = new THREE.Vector3(dx, ly, dz).normalize(), vn = st.vx * n.x + st.vy * n.y + st.vz * n.z;
    if (vn < 0) { st.vx -= 1.4 * vn * n.x; st.vy -= 1.4 * vn * n.y; st.vz -= 1.4 * vn * n.z; }
    st.vx *= 0.3; st.vy *= 0.3; st.vz *= 0.3; if (st.w) st.w *= 0.3;
    if (typeof sfx !== 'undefined' && sfx.thud) sfx.thud(4);
    // the rest of the group takes off running from the spot
    for (const o of WILD.geese) if (!o.dead && Math.hypot(o.x - q.x, o.s - q.s) < 25) { o.state = 'flee'; o.scare = 3 + Math.random() * 2; o.sx = q.x; o.ss = q.s; }
    return true;
  }
  return false;
}
function gooseFall(q, dt) {
  if (q.fall < 1) {
    q.fall = Math.min(1, q.fall + dt * 2.5);
    const f = q.fall * q.fall, g = q.g, h = heightAt(q.x, q.s);
    // tip over sideways onto the ground and stay there, neck stretched out limp
    g.rotation.set(0, q.yaw, q.fallDir * f * 1.45);
    g.position.set(q.x, h + f * 0.13, -q.s);
    g.userData.neck.rotation.x = lerp(q.neck, 1.45, f);
    g.userData.neck.rotation.z = q.fallDir * -0.3 * f;
  }
}
const _fGeo = new THREE.PlaneGeometry(0.05, 0.12);
function featherBurst(x, y, z, vx, vz, speed) {
  const mats = [wildMat(0x7d6e5c, { side: THREE.DoubleSide }), wildMat(0xd9d0c0, { side: THREE.DoubleSide }), wildMat(0xf4f2ee, { side: THREE.DoubleSide })];
  for (const m of mats) { m.transparent = true; }
  const L = Math.hypot(vx, vz) || 1, k = Math.min(1, speed / 30);
  for (let i = 0; i < 46; i++) {
    const m = mats[i % 3].clone(); const f = new THREE.Mesh(_fGeo, m);
    f.position.set(x, y, z); f.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); scene.add(f);
    const a = Math.random() * 6.28, sp = 0.6 + Math.random() * 2.2;
    WILD.feathers.push({ m: f, vx: Math.cos(a) * sp + vx / L * 1.5 * k, vy: 0.8 + Math.random() * 2.2, vz: Math.sin(a) * sp + vz / L * 1.5 * k,
      spin: [(Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8], ph: Math.random() * 6, life: 5 + Math.random() * 4, age: 0 });
  }
}
function updateFeathers(dt) {
  const F = WILD.feathers; if (!F.length) return;
  const wx = typeof wind !== 'undefined' ? wind.x : 0, wz = typeof wind !== 'undefined' ? wind.z : 0;
  for (let i = F.length - 1; i >= 0; i--) {
    const f = F[i]; f.age += dt;
    // light feathers: strong drag, carried by the wind, slowly see-sawing down
    const drag = Math.min(1, dt * 2.5);
    f.vx += (wx * 0.8 - f.vx) * drag; f.vz += (wz * 0.8 - f.vz) * drag;
    f.vy += (-0.35 - f.vy) * Math.min(1, dt * 3);
    const p = f.m.position;
    p.x += (f.vx + Math.sin(f.age * 3 + f.ph) * 0.25) * dt; p.y += f.vy * dt; p.z += f.vz * dt;
    const g = Hw(p.x, p.z) + 0.01;
    if (p.y <= g) { p.y = g; f.vx = f.vz = f.vy = 0; }
    else { f.m.rotation.x += f.spin[0] * dt; f.m.rotation.y += f.spin[1] * dt; f.m.rotation.z += f.spin[2] * dt; }
    const left = f.life - f.age; if (left < 1.5) f.m.material.opacity = Math.max(0, left / 1.5);
    if (left <= 0) { scene.remove(f.m); f.m.material.dispose(); F.splice(i, 1); }
  }
}
