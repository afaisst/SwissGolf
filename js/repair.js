// SwissGolf – fixing the turf: R next to a divot or a pitch mark. The golfer lays the club down, goes down on one knee, takes
// a repair tool out of the pocket and works the turf together from the edges until the mark has closed.
//
// The whole movement follows from one number, pose.fix = seconds since the golfer started to go down (0 = not repairing).
// Over Wi-Fi this number and the place of the mark are part of the picture every player sends of himself (netgame.js).
// The marks themselves: ambience.js (TURF, fixTurf).
'use strict';

const REPAIR = (() => {
  const REACH = 1.1, SPOT = 0.6, STEP_T = 0.45;            // how near a mark has to be; the mark is then this far in front of the golfer; time to step up to it
  const DOWN = 0.8, POCKET = 1.25, WORK = 1.7, WORK_END = WORK + TURF_FIX_T, PAT_END = WORK_END + 0.7, PUT = PAT_END + 0.35, UP = PUT + 0.4, END = UP + 0.8;
  const POKES = 4, POKE_T = TURF_FIX_T / POKES;
  const NAMES = { pitch: ['Fix the pitch mark', 'Pitch mark fixed'] }, name = (kind, i) => (NAMES[kind] || ['Fix the divot', 'Divot fixed'])[i];
  let job = null;

  /* ---------- which mark, and where to kneel ---------- */
  function near() {
    if (job || game.mode !== 'walk' || !PLAYERS.length || game.swimming || game.rake >= 0 || DROP.busy() || BENCH.seated()) return null;
    const x = game.player.x - Math.sin(game.yaw) * 0.35, z = game.player.z - Math.cos(game.yaw) * 0.35;      // rather one in front than one behind
    let best = null, bd = REACH;
    for (const kind in TURF.marks) for (const m of TURF.marks[kind]) {
      if (m.k < 1) continue;
      const d = Math.hypot(m.x - x, m.z - z); if (d < bd) { bd = d; best = m; }
    }
    return best;
  }
  const free = (x, z) => !walkBlockedByTree(x, z) && !buildingAt(x, -z) && !solidAt(x, z, 0.3) && playerWaterDepth(x, z) < 0.25 && !bodyBlocked(x, z, 1e9, 1e9);
  // from where the golfer stands, or else from the nearest side with enough room
  function place(m) {
    const dx = game.player.x - m.x, dz = game.player.z - m.z, a0 = Math.hypot(dx, dz) > 0.12 ? Math.atan2(dx, dz) : game.yaw;
    for (const da of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) {
      const x = m.x + Math.sin(a0 + da) * SPOT, z = m.z + Math.cos(a0 + da) * SPOT;
      if (free(x, z)) return { x, z, yaw: a0 + da };       // (yaw: looking at the mark)
    }
    return null;
  }

  // R: true if it was for a mark
  function key() {
    if (job) return true;
    const m = near(); if (!m) return false;
    if (game.carry) { showMsg('Put the balls down first<small>press E</small>', 1.6); return true; }
    const to = place(m); if (!to) { showMsg('Not enough room here', 1.4); return true; }
    job = { t: -STEP_T, m, to, from: { x: game.player.x, z: game.player.z, yaw: game.yaw }, who: PLAYERS[CUR], id: 1 + Math.floor(Math.random() * 1e9), side: 0 };
    return true;
  }
  function stop() { if (job) { job.who.pose.fix = 0; job = null; } }

  // every frame, after updateWalk()
  function update(dt) {
    if (!job) return;
    const J = job, p = game.player;
    if (game.mode !== 'walk' || PLAYERS[CUR] !== J.who || game.swimming || (J.t > 0 && Math.hypot(p.x - J.to.x, p.z - J.to.z) > 0.05)) { stop(); return; }     // (something else has moved him away)
    const was = J.t; J.t += dt;
    if (was < 0) {                                         // stepping up to the mark
      const k = smoothstep(-STEP_T, 0, J.t), d = Math.hypot(J.to.x - J.from.x, J.to.z - J.from.z), dy = Math.atan2(Math.sin(J.to.yaw - J.from.yaw), Math.cos(J.to.yaw - J.from.yaw));
      p.x = lerp(J.from.x, J.to.x, k); p.z = lerp(J.from.z, J.to.z, k); game.yaw = J.from.yaw + dy * k;
      if (J.t < 0) { pose.speed = d / STEP_T; pose.phase += dt * pose.speed * 5.2; }
      return;
    }
    pose.speed = 0; pose.phase = 0; pose.fix = Math.max(J.t, 0.001);
    if (was < WORK && J.t >= WORK) fixTurf(J.m.x, J.m.z);
    for (let i = 0; i < POKES; i++) { const t = WORK + (i + 0.3) * POKE_T; if (was < t && J.t >= t) sfx.thud(3); }
    for (const t of [WORK_END + 0.25, WORK_END + 0.55]) if (was < t && J.t >= t) sfx.thud(5);
    if (J.t >= END) { stop(); showMsg(name(J.m.kind, 1), 1.2); }
  }

  // look at the work from the side, where the club is not in the way. False: leave the camera behind the golfer
  const cp = new THREE.Vector3(), lk = new THREE.Vector3();
  function camera(dt) {
    if (!job || job.t < 0 || job.t > UP) return false;
    const { x, z } = job.m, a = job.to.yaw, fx = -Math.sin(a), fz = -Math.cos(a);
    if (!job.side) job.side = [1, -1].find(s => { const cx = x + (fx * 0.35 + fz * 1.0 * s) * 2, cz = z + (fz * 0.35 - fx * 1.0 * s) * 2; return !walkBlockedByTree(cx, cz) && !buildingAt(cx, -cz) && !solidAt(cx, cz, 0.3); }) || 9;
    if (job.side === 9) return false;
    const s = job.side, y = Hw(x, z);
    cp.set(x + fx * 0.75 + fz * 1.45 * s, y + 0.95, z + fz * 0.75 - fx * 1.45 * s); lk.set(x - fx * 0.2, y + 0.33, z - fz * 0.2);
    setCam(cp, lk, 1 - Math.exp(-dt * 4)); return true;
  }

  // help bar
  function actions() {
    if (job) return [['', 'Fixing the turf…']];
    const m = near(); return m ? [['R', name(m.kind, 0)]] : null;
  }

  /* ---------- the movement at time t: used by PEOPLE.update() for every golfer who kneels, here or at another computer ---------- */
  // down: 0 standing … 1 on one knee; hand: right hand between two places, k = how far; pat: height of the patting left hand (null: at rest)
  function stage(t) {
    const S = { down: smoothstep(0, DOWN, t) * (1 - smoothstep(UP, END, t)), tool: t > POCKET && t < PUT, pat: null, tip: null };
    const K = [[0, 'side'], [DOWN, 'club'], [POCKET, 'pocket'], [WORK, 'spot'], [WORK_END, 'spot'], [PUT, 'pocket'], [UP, 'club'], [END, 'side']];
    let i = 0; while (i < K.length - 2 && t >= K[i + 1][0]) i++;
    S.from = K[i][1]; S.to = K[i + 1][1]; S.k = smoothstep(K[i][0], K[i + 1][0], t);
    S.held = t < DOWN || t > UP;                           // the club: in the hand, or lying on the grass
    // the tool goes in at the edge, all around, and pushes the turf towards the middle
    const w = clamp(t - WORK, 0, TURF_FIX_T - 1e-4), n = Math.floor(w / POKE_T), u = w / POKE_T - n, a = 0.6 + n * Math.PI / 2;
    const deep = smoothstep(0.08, 0.3, u) * (1 - smoothstep(0.78, 0.98, u)), push = smoothstep(0.3, 0.7, u);
    S.tip = { x: Math.cos(a) * (0.055 - 0.02 * push), z: Math.sin(a) * (0.055 - 0.02 * push), y: 0.045 - 0.065 * deep, a, lean: 0.25 + 0.45 * push * deep };
    if (t > WORK_END - 0.1 && t < PUT) S.pat = { k: smoothstep(WORK_END - 0.1, WORK_END + 0.15, t) * (1 - smoothstep(PAT_END - 0.1, PUT, t)), up: 0.05 * Math.abs(Math.cos((t - WORK_END - 0.25) / 0.3 * Math.PI)) };
    return S;
  }
  // two steel prongs and a red handle, tip at the origin, handle upwards
  function tool() {
    const g = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0xd4d8dc, metalness: 0.85, roughness: 0.3 }), red = new THREE.MeshStandardMaterial({ color: 0xc62828, roughness: 0.5 });
    const add = (geo, m, x, y) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, 0); o.castShadow = true; g.add(o); };
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.0028, 0.0012, 0.045, 6), steel, s * 0.008, 0.0225);
    add(new THREE.BoxGeometry(0.024, 0.012, 0.007), steel, 0, 0.05); add(new THREE.BoxGeometry(0.026, 0.06, 0.011), red, 0, 0.085);
    g.scale.setScalar(1.4); return g;                      // (a little larger than life, or nobody would see it)
  }
  // height of the ground at a point of the golfer's own frame
  const _g = new THREE.Vector3();
  function ground(root, x, z) { _g.set(x, 0, z).multiply(root.scale).applyQuaternion(root.quaternion).add(root.position); return (Hw(_g.x, _g.z) - root.position.y) / root.scale.y; }

  return { SPOT, key, update, stop, camera, actions, stage, tool, ground, busy: () => !!job,
    mark: () => job && job.t >= WORK ? [job.m.x, job.m.z, job.id] : null };      // the mark being closed (for the others over Wi-Fi)
})();
