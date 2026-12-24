// SwissGolf – how the golfer feels about the shot that has just ended:
//   THROW  a putt from 1 m or less that stays out: throws the club away and has to pick it up again (E)
//   WAIST  a longer putt that passes or stops within 10 cm of the hole: slaps the left hand on the hip
//   EYES   a mishit (st.fatal, physics.js): covers the eyes with the left hand, already while the ball is on its way
//   SWING  in the hole from 3 m or more: swings the fist over the head
//   FIST   in the hole from closer: clenches the fist
//
// Everything follows from two numbers in the pose: emo (which one) and emoT (seconds since it began). PEOPLE draws them with
// stage(); over Wi-Fi they are part of the picture every player sends of himself (netgame.js). A thrown club is p.lost =
// { x, z, a, k }: where its middle comes to lie, the way the head points and which club it is.
'use strict';

const EMOTE = (() => {
  const THROW = 1, WAIST = 2, EYES = 3, SWING = 4, FIST = 5, PICKUP = 6;
  const SHORT = 1, CLOSE = 0.10, LONG = 3;                 // m: "should have gone in", "so close" (from the edge of the hole), "what a putt"
  const DUR = [0, 3.4, 3.1, 4.4, 3.3, 2.5, 1.3];           // s
  const REL = 0.98, FLY = 0.85, SLIDE = 0.35;              // the club leaves the hand, flies, slides on
  const LOOP = [1.2, 2.4];                                 // hand on the eyes: goes round here until the ball has stopped
  const PICK = 0.62, REACH = 1.4;                          // the club is in the hand again; how near one has to be
  const SHOW = ['flight', 'result', 'holed', 'penalty'];
  let who = null, rest0 = 0, job = null, cam = null;

  /* ---------- the movements ---------- */
  // K: [t, values…] in order of t, eased from one to the next
  function track(K, t) {
    let i = 0; while (i < K.length - 2 && t >= K[i + 1][0]) i++;
    const a = K[i], b = K[i + 1], k = smoothstep(a[0], b[0], t); return a.slice(1).map((v, j) => lerp(v, b[j + 1], k));
  }
  const T = {
    [THROW]: { chest: [[0, 0, 0], [0.4, 0.12, 0], [0.8, -0.14, -0.4], [1.04, 0.34, 0.35], [1.6, 0.16, 0.05], [2.9, 0.14, 0], [3.4, 0, 0]],
      head: [[0, 0.1, 0], [0.4, 0.4, 1], [0.8, 0.1, 1], [2, 0.12, 1], [2.9, 0.3, 1], [3.4, 0.06, 0]], shake: [1.7, 2.9, 0.22],
      right: [[0, -0.25, 0.9, 0.2, 0], [0.35, -0.3, 1.1, 0.25, 1], [0.8, -0.36, 1.72, -0.1, 1], [REL, -0.16, 1.56, 0.56, 1], [1.2, 0, 1.12, 0.5, 1], [1.7, -0.25, 0.9, 0.2, 0]],
      club: [[0, 0, -0.55, 0.85], [0.35, 0, 0.2, 0.9], [0.8, 0, 0.6, -0.8], [REL, 0, 0.55, 0.85]],
      left: [[0, 0.3, 0.95, 0.2, 0], [0.5, 0.34, 1.05, 0.3, 1], [1.2, 0.36, 0.98, 0.02, 1], [1.6, 0.28, 1.36, 0.3, 1], [1.8, 0.28, 1.2, 0.36, 1], [2.05, 0.28, 1.4, 0.3, 1], [2.25, 0.28, 1.2, 0.36, 1], [2.8, 0.28, 1.16, 0.3, 1], [3.3, 0.3, 0.9, 0.1, 0]], fist: 2.35 },
    [WAIST]: { chest: [[0, 0, 0], [0.5, 0, 0], [0.8, 0.2, 0], [2.6, 0.17, 0], [3.1, 0, 0]], head: [[0, 0.1, 0], [0.45, -0.12, 1], [0.8, 0.42, 1], [2.6, 0.38, 1], [3.1, 0.06, 0]], shake: [1.4, 2.7, 0.2],
      left: [[0, 0.3, 0.9, 0.12, 0], [0.5, 0.52, 1.24, 0.16, 1], [0.72, 0.235, 0.95, 0.03, 1], [0.98, 0.42, 1.08, 0.1, 1], [1.16, 0.235, 0.95, 0.03, 1], [2.6, 0.235, 0.95, 0.03, 1], [3.1, 0.3, 0.86, 0.06, 0]], ref: 'hip', pole: [0.9, 0.1, -0.55], fist: 0.45 },
    [EYES]: { chest: [[0, 0, 0], [0.6, 0.2, 0], [4, 0.2, 0], [4.4, 0, 0]], head: [[0, 0.1, 0], [0.6, 0.36, 1], [4, 0.36, 1], [4.4, 0.06, 0]], shake: [LOOP[0], 4, 0.13],
      left: [[0, 0.3, 1.1, 0.3, 0], [0.6, 0.03, 1.618, 0.135, 1], [3.75, 0.03, 1.618, 0.135, 1], [4.4, 0.34, 1.0, 0.25, 0]], ref: 'head', pole: [1, -0.4, 0.15], fist: 0.25 },
    [SWING]: { chest: [[0, 0, 0], [0.6, -0.1, 0], [2.4, -0.1, 0], [2.7, 0.1, 0.1], [3.3, 0, 0]], head: [[0, 0.1, 0], [0.5, -0.12, 1], [2.8, 0, 1], [3.3, 0.06, 0]],
      left: [[0, 0.45, 1.1, 0.35, 0], [0.3, 0.5, 1.5, 0.3, 0.9], [0.55, 0.17, 1.99, 0.06, 1], [2.35, 0.17, 1.99, 0.06, 1], [2.65, 0.27, 1.32, 0.33, 1], [2.9, 0.27, 1.36, 0.32, 1], [3.3, 0.34, 0.95, 0.15, 0]], circle: [0.55, 2.35, 0.17], pole: [0.6, -0.8, -0.3], fist: 2.35 },
    [FIST]: { chest: [[0, 0, 0], [0.4, -0.06, 0], [0.62, 0.14, 0.14], [0.9, 0, 0.05], [1.12, 0.12, 0.14], [2, 0.02, 0.05], [2.5, 0, 0]], head: [[0, 0.1, 0], [0.4, -0.05, 1], [2, -0.03, 1], [2.5, 0.06, 0]],
      left: [[0, 0.36, 1.05, 0.3, 0], [0.4, 0.27, 1.56, 0.24, 1], [0.6, 0.27, 1.32, 0.33, 1], [0.88, 0.27, 1.52, 0.26, 1], [1.08, 0.27, 1.32, 0.33, 1], [2, 0.27, 1.38, 0.31, 1], [2.5, 0.34, 0.95, 0.15, 0]], pole: [0.45, -1, -0.3], fist: 2.35 },
  };
  const arm = K => K ? { p: K.slice(0, 3), w: K[3] } : null;
  // the pose at time t, on top of standing relaxed: chest and head (pitch, yaw), left hand, right hand with the club
  function stage(kind, t) {
    const M = T[kind]; if (!M) return null;
    const [cp, cy] = track(M.chest, t), [hp, hw] = track(M.head, t), S = { cp, cy, hp, hw, hy: 0, L: arm(track(M.left, t)), R: M.right ? arm(track(M.right, t)) : null, club: M.club ? track(M.club, t) : null, ref: M.ref || 'chest', pole: M.pole || [0.6, -1, -0.35], fist: M.fist };
    if (M.shake) { const [a, b, s] = M.shake; S.hy = s * Math.sin((t - a) / 0.6 * Math.PI * 2 * 0.5) * smoothstep(a, a + 0.15, t) * (1 - smoothstep(b - 0.2, b, t)); }
    if (M.circle) { const [a, b, r] = M.circle, u = smoothstep(a - 0.1, a + 0.15, t) * (1 - smoothstep(b - 0.1, b + 0.1, t)), w = (t - a) * 11; S.L.p[0] += r * u * Math.cos(w); S.L.p[2] += r * u * Math.sin(w); }
    return S;
  }
  const bend = t => smoothstep(0, PICK - 0.05, t) * (1 - smoothstep(PICK + 0.08, DUR[PICKUP] - 0.05, t));       // picking the club up

  /* ---------- which one is it? ---------- */
  const edge = d => d - CUP_R;
  // closest the ball has come to the hole, from picture to picture
  function follow(st) {
    const x0 = st.ex ?? st.start.x, z0 = st.ez ?? st.start.z, dx = st.x - x0, dz = st.z - z0, l = dx * dx + dz * dz;
    const k = l > 0 ? clamp(((pin.x - x0) * dx + (pin.z - z0) * dz) / l, 0, 1) : 0;
    st.near = Math.min(st.near ?? 1e9, Math.hypot(x0 + dx * k - pin.x, z0 + dz * k - pin.z)); st.ex = st.x; st.ez = st.z;
  }
  function judge(ev) {
    const st = game.shot; if (!st || game.practice || !PLAYERS.length) return;
    follow(st);
    const d = Math.hypot(st.start.x - pin.x, st.start.z - pin.z), putt = CLUBS[game.club].putter || Sw(st.start.x, st.start.z) === S_GREEN;
    if (ev.type === 'holed') { stop(); start(d >= LONG ? SWING : FIST); }
    else if (putt && d <= SHORT) { stop(); start(THROW); }
    else if (putt && edge(st.near) <= CLOSE) { stop(); start(WAIST); }
    else if (st.fatal && !who) start(EYES);
  }
  function start(kind) {
    who = PLAYERS[CUR]; rest0 = pose.rest || 0; pose.emo = kind; pose.emoT = 0.001;
    if (kind === THROW) who.lost = landing();
  }
  function stop() {
    if (!who) return; const s = who.pose;
    if (s.emo === THROW && s.emoT < REL) who.lost = null;  // interrupted before he let go
    s.emo = s.emoT = 0; who = null;
  }

  /* ---------- the club on the ground ---------- */
  const free = (x, z) => x > X0 + 4 && x < X1 - 4 && -z > S0 + 4 && -z < S1 - 4 && !walkBlockedByTree(x, z) && !buildingAt(x, -z) && !solidAt(x, z, 0.4) && playerWaterDepth(x, z) < 0.05;
  const clear = (x, z) => free(x, z) && Math.hypot(x - pin.x, z - pin.z) > 0.9 && Math.hypot(x - game.shot.x, z - game.shot.z) > 0.9
    && !PLAYERS.some(p => p !== who && !p.inCart && Math.hypot(p.pos.x - x, p.pos.z - z) < 1) && !CARTS.some(c => c.group && cartDist(c, x, z) < 0.7);
  // a few metres in front of him, where he can walk to
  function landing() {
    const g = golfer.root.position, a0 = golfer.root.rotation.y + 0.5 + (Math.random() - 0.5) * 0.6;
    for (const r of [4.6, 3.8, 3, 2.2, 1.5]) for (const da of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3]) {
      const a = a0 + da, at = d => [g.x + Math.sin(a) * d, g.z + Math.cos(a) * d]; let ok = clear(...at(r));
      for (let d = 0.5; ok && d < r; d += 0.3) ok = free(...at(d));
      if (ok) { const [x, z] = at(r); return { x, z, a: a + (Math.random() - 0.5) * 0.8, k: game.club }; }
    }
    return { x: g.x + Math.sin(a0) * 0.8, z: g.z + Math.cos(a0) * 0.8, a: a0 + 1.4, k: game.club };
  }
  const flying = p => p.pose.emo === THROW && p.pose.emoT < REL + FLY + SLIDE;
  const inHand = p => !p.lost || (p.pose.emo === THROW && p.pose.emoT < REL);
  const what = k => CLUBS[k].putter ? 'putter' : 'club';

  function build(g) {
    const m = new THREE.Group(), add = (geo, src) => { const o = new THREE.Mesh(geo, src.material); o.castShadow = true; m.add(o); return o; }, limb = (r0, r1) => new THREE.CylinderGeometry(r1, r0, 1, 10).translate(0, 0.5, 0);
    m.shaft = add(limb(0.007, 0.009), g.shaft); m.grip = add(limb(0.013, 0.013), g.grip); m.head = add(new THREE.BoxGeometry(0.03, 0.05, 0.1), g.clubHead);
    scene.add(m); return m;
  }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), h = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);
  function draw(p) {
    const g = p.fig, s = p.pose, held = inHand(p); s.lost = !held;
    if (held) {
      if (g.loose) g.loose.visible = false;
      if (s.emo === THROW && g.root.visible) { g.root.updateMatrixWorld(); (g.from = g.from || [new THREE.Vector3(), new THREE.Vector3()])[0].copy(g.grip.position).applyMatrix4(g.root.matrixWorld); g.from[1].copy(g.clubHead.position).applyMatrix4(g.root.matrixWorld); }
      return;
    }
    const L = p.lost, len = CLUBS[L.k].len, m = g.loose = g.loose || build(g); m.visible = true;
    h.set(Math.sin(L.a), 0, Math.cos(L.a));                // lying: grip a, head b
    const lie = (o, k, y) => { o.set(L.x + h.x * k, 0, L.z + h.z * k); o.y = Hw(o.x, o.z) + y; };
    lie(a, -len / 2, 0.016); lie(b, len / 2, 0.026);
    if (flying(p) && g.from) {                             // on its way: middle c, turning head over grip in the plane it will lie in
      const t = s.emoT - REL, u = clamp(t / FLY, 0, 1), k = 0.82 * u + 0.18 * (1 - (1 - clamp((t - FLY) / SLIDE, 0, 1)) ** 2);
      const end = c.copy(a).add(b).multiplyScalar(0.5).y; c.copy(g.from[0]).add(g.from[1]).multiplyScalar(0.5); d.copy(g.from[1]).sub(g.from[0]).normalize();
      const f0 = Math.atan2(d.y, d.x * h.x + d.z * h.z), f = lerp(f0, -4 * Math.PI, u), y0 = c.y;
      c.x = lerp(c.x, L.x, k); c.z = lerp(c.z, L.z, k);
      c.y = u < 1 ? Math.max(lerp(y0, end, u) + 5 * u * (1 - u), Hw(c.x, c.z) + 0.03 + Math.abs(Math.sin(f)) * len * 0.45) : Hw(c.x, c.z) + 0.02 + 0.1 * Math.sin(Math.PI * clamp((t - FLY) / SLIDE, 0, 1));
      const q = Math.min(1, u * 5); d.multiplyScalar(1 - q); d.x += h.x * Math.cos(f) * q; d.z += h.z * Math.cos(f) * q; d.y += Math.sin(f) * q; d.normalize();
      a.copy(c).addScaledVector(d, -len / 2); b.copy(c).addScaledVector(d, len / 2);
    } else d.copy(b).sub(a).normalize();
    pointLimb(m.shaft, a, b); pointLimb(m.grip, a, c.copy(a).addScaledVector(d, 0.26)); m.head.position.copy(b); m.head.quaternion.setFromUnitVectors(DOWN, d);
  }
  // a small arrow over my own club, a thin thing in the grass
  let mark = null;
  function marker() {
    const p = PLAYERS[CUR], on = !!p && !!p.lost && !job && game.mode === 'walk' && !flying(p) && !document.body.classList.contains('scenic');
    if (!mark) { if (!on) return; mark = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xffd21f, fog: false })); scene.add(mark); }
    mark.visible = on; if (!on) return;
    const s = Math.max(1, camera.position.distanceTo(mark.position) / 9);
    mark.position.set(p.lost.x, Hw(p.lost.x, p.lost.z) + 0.45 * s + 0.05 * Math.sin(performance.now() / 250), p.lost.z); mark.scale.setScalar(s); mark.rotation.y += 0.03;
  }

  /* ---------- E: pick it up again ---------- */
  function near() {
    const p = PLAYERS[CUR]; if (!p || !p.lost || job || game.mode !== 'walk' || game.swimming || game.rake >= 0 || game.carry || DROP.busy() || REPAIR.busy() || BENCH.seated()) return false;
    const L = p.lost, dx = game.player.x - L.x, dz = game.player.z - L.z, l = CLUBS[L.k].len / 2, k = clamp(dx * Math.sin(L.a) + dz * Math.cos(L.a), -l, l);
    return Math.hypot(dx - Math.sin(L.a) * k, dz - Math.cos(L.a) * k) < REACH;
  }
  function key() {
    if (job) return true;
    if (!near()) return false;
    const p = PLAYERS[CUR], P0 = game.player, L = p.lost, l = CLUBS[L.k].len / 2 - 0.15, gx = L.x - Math.sin(L.a) * l, gz = L.z - Math.cos(L.a) * l;
    const a0 = Math.atan2(P0.x - gx, P0.z - gz); let to = { x: P0.x, z: P0.z };
    for (const da of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
      const x = gx + Math.sin(a0 + da) * 0.52, z = gz + Math.cos(a0 + da) * 0.52;
      if (free(x, z) && !bodyBlocked(x, z, 1e9, 1e9)) { to = { x, z }; break; }
    }
    to.yaw = Math.atan2(to.x - gx, to.z - gz);
    job = { p, to, from: { x: P0.x, z: P0.z, yaw: game.yaw }, step: 0.25 + 0.3 * Math.hypot(to.x - P0.x, to.z - P0.z), t: 0 };
    return true;
  }
  function picking(dt) {
    const { p, to, from, step } = job, s = p.pose;
    if (game.mode !== 'walk' || PLAYERS[CUR] !== p) { s.emo = s.emoT = 0; job = null; return; }
    job.t += dt; const k = smoothstep(0, step, job.t), t = job.t - step;
    game.player.x = lerp(from.x, to.x, k); game.player.z = lerp(from.z, to.z, k); game.yaw = from.yaw + Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw)) * k;
    if (t < 0) { pose.speed = Math.hypot(to.x - from.x, to.z - from.z) / step; pose.phase += dt * pose.speed * 5.2; return; }
    pose.speed = 0; pose.phase = 0; s.emo = PICKUP; s.emoT = Math.max(t, 0.001);
    if (t >= PICK) p.lost = null;
    if (t >= DUR[PICKUP]) { s.emo = s.emoT = 0; job = null; }
  }
  function actions() {
    if (job) return [['', 'Picking up the club…']];
    const p = PLAYERS[CUR]; if (!p || !p.lost) return null;
    return near() ? [['E', `Pick up your ${what(p.lost.k)}`]] : nearBall() ? [['', `Pick up your ${what(p.lost.k)} first`]] : null;
  }
  // Space at a ball without a club: true if that was the case
  function blocks() {
    const p = PLAYERS[CUR]; if (game.mode !== 'walk' || !p || !p.lost || !(nearBall() || nearRangeBall() >= 0 || nearPuttBall())) return false;
    showMsg(`Pick up your ${what(p.lost.k)} first<small>you threw it away – press E next to it</small>`, 1.8); return true;
  }

  /* ---------- look the golfer in the face ---------- */
  const cp = new THREE.Vector3(), lk = new THREE.Vector3();
  function camera_(dt) {
    const p = PLAYERS[CUR], k = p.pose.emo, r = p.fig.root.position, yaw = p.fig.root.rotation.y + 0.5, far = k === THROW ? 4.6 : 3.1;
    const at = da => [r.x + Math.sin(yaw + da) * far, r.z + Math.cos(yaw + da) * far];
    if (!cam || cam.p !== p || cam.k !== k) {
      const ok = da => { const [x, z] = at(da); return !walkBlockedByTree(x, z) && !buildingAt(x, -z) && !solidAt(x, z, 0.3) && !PLAYERS.some(q => q !== p && !q.inCart && Math.hypot(q.pos.x - x, q.pos.z - z) < 1); };
      cam = { p, k, da: (k === THROW ? [1.15, -1.15, 1.6, -1.6, 0.8, -0.8] : [0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 0]).find(ok) };
      if (cam.da !== undefined && camPos.distanceTo(r) > 25) camSnap = true;
    }
    if (cam.da === undefined) return;
    const [x, z] = at(cam.da), side = k === THROW ? 0.9 : 0;                                             // (a throw: room for the club)
    cp.set(x, Math.max(r.y, Hw(x, z)) + 1.6, z); lk.set(r.x + Math.sin(yaw) * side, r.y + 1.2, r.z + Math.cos(yaw) * side);
    setCam(cp, lk, 1 - Math.exp(-dt * 3.5));
  }

  /* ---------- every frame, before the golfers are drawn and sent ---------- */
  function update(dt) {
    const p = PLAYERS[CUR]; if (!p) return;
    const st = game.shot, own = game.mode !== 'watch';
    if (own && game.mode === 'flight' && st && st.start && !game.practice) { follow(st); if (st.fatal && !who && game.followT > 1) start(EYES); }
    if (who) {
      const s = who.pose, was = s.emoT;
      if (who !== p || !SHOW.includes(game.mode)) stop();
      else {
        s.emoT += dt; if (s.emo === EYES && game.mode === 'flight' && s.emoT > LOOP[1]) s.emoT -= LOOP[1] - LOOP[0];
        s.rest = clamp(Math.max(s.rest || 0, rest0 + s.emoT / 0.9), 0.001, 1);                              // the club comes down first, a little faster than usual
        const at = t => was < t && s.emoT >= t;
        if (s.emo === WAIST && (at(0.72) || at(1.16))) sfx.thud(4);
        if (s.emo === THROW && at(REL + FLY)) sfx.thud(5);
        if (s.emoT >= DUR[s.emo]) { const k = s.emo; stop(); if (k === THROW) showMsg(`Pick up your ${what(p.lost.k)} again<small>press E next to it</small>`, 2.6); }
      }
    } else if (own && !job) p.pose.emo = 0;
    if (job) picking(dt);
    if (['result', 'holed', 'penalty'].includes(vmode()) && p.pose.emo && p.pose.emo !== PICKUP) camera_(dt); else if (!p.pose.emo) cam = null;
    for (const q of PLAYERS) draw(q);
    marker();
  }
  function reset() { stop(); if (job) { job.p.pose.emo = 0; job = null; } for (const p of PLAYERS) { p.lost = null; p.pose.emo = p.pose.emoT = 0; } }      // a new hole: everybody has his clubs

  return { PICKUP, stage, bend, judge, update, reset, key, actions, blocks, busy: () => !!job, playing: () => !!who, extra: () => who ? Math.max(0, DUR[who.pose.emo] * 1000 - 2300) : 0,
    lost: p => p.lost ? [p.lost.x, p.lost.z, p.lost.a, p.lost.k] : null, setLost: (p, q) => { p.lost = q ? { x: +q[0], z: +q[1], a: +q[2], k: clamp(q[3] | 0, 0, CLUBS.length - 1) } : null; } };
})();

shotFinished = (f => ev => { EMOTE.judge(ev); f(ev); })(shotFinished);
startHole = (f => (...a) => { EMOTE.reset(); return f(...a); })(startHole);
disposeGolfer = (f => g => { if (g.loose) { scene.remove(g.loose); g.loose.children.forEach(o => o.geometry.dispose()); } f(g); })(disposeGolfer);
