// SwissGolf – sitting on benches: E next to a bench sits the golfer down, E again gets him up. Two seats per bench.
//
// There is no extra state: a golfer sits when his position (p.pos) is exactly on a seat. Benches are solid, so nobody gets
// there by walking, and everything that moves a golfer elsewhere (jump to the ball, new hole, hitting) also ends the sitting.
// It works the same for players sharing a computer, for saved rounds and over Wi-Fi, where the position is sent anyway.
'use strict';

const BENCH = (() => {
  const SEATS = [];                                      // { b, k, x, y, z, yaw } – y: where the figure's feet would be, yaw: way it faces
  const REACH = 1.0, SIT_Y = -0.28;                      // the sitting figure's hips are this much lower than standing (as on the terrace chairs)
  let shownIndoor = false;

  // a bench in a model's frame (matrix m): centre (x, y, z) on the ground, looking to local +z (dir = 1) or -z (dir = -1)
  function add(m, x, y, z, dir, halfW, halfD, indoor = false) {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(m), d = new THREE.Vector3(0, 0, dir).transformDirection(m), yaw = Math.atan2(d.x, d.z);
    const b = { x: v.x, y: v.y, z: v.z, yaw, halfW, halfD, indoor };
    for (const k of [0, 1]) { const o = (k ? -1 : 1) * 0.42, [sx, sz] = at(b, o, 0); SEATS.push({ b, k, x: sx, y: b.y + SIT_Y, z: sz, yaw }); }
  }
  const at = (b, r, f) => [b.x + r * Math.cos(b.yaw) + f * Math.sin(b.yaw), b.z - r * Math.sin(b.yaw) + f * Math.cos(b.yaw)];      // along the bench, to its front
  function distTo(b, x, z) {
    const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - b.halfW), Math.max(0, Math.abs(dx * s + dz * c) - b.halfD));
  }
  const seatOf = p => !p || p.inCart ? null : SEATS.find(s => Math.hypot(p.pos.x - s.x, p.pos.z - s.z) < 0.1) || null;
  const mine = () => game.mode === 'walk' ? seatOf(PLAYERS[CUR]) : null;
  const sitter = s => PLAYERS.find(p => p.i !== CUR && seatOf(p) === s) || null;

  // the bench E would use here; anything else E or Space can do right here comes first, of a cart and a bench the closer one
  function here() {
    if (game.mode !== 'walk' || !PLAYERS.length || !SEATS.length || mine() || game.rake >= 0 || game.carry || game.swimming || DROP.busy()) return null;
    const { x, z } = game.player; let b = null, d = REACH;
    for (const s of SEATS) { const q = distTo(s.b, x, z); if (q < d) { d = q; b = s.b; } }
    if (!b || nearBall() || nearRake() || practiceActions() || DROP.actions()) return null;
    if (nearCart() && CARTS.some(c => c.group && Math.hypot(x - c.x, z - c.z) < 2.6 && cartDist(c, x, z) < d)) return null;
    return b;
  }
  const seatsOf = b => SEATS.filter(s => s.b === b);
  const freeSeat = b => seatsOf(b).filter(s => !sitter(s)).sort((p, q) => Math.hypot(p.x - game.player.x, p.z - game.player.z) - Math.hypot(q.x - game.player.x, q.z - game.player.z))[0] || null;

  function moveTo(x, z) { game.player.set(x, 0, z); pose.speed = 0; pose.phase = 0; }
  function sit(s) {
    moveTo(s.x, s.z); game.yaw = s.yaw + Math.PI; camSnap = true;
    const o = seatsOf(s.b).map(sitter).find(Boolean);
    showMsg(o ? `You sit next to ${o.name}<small>E to stand up</small>` : 'Have a seat<small>E to stand up</small>', 1.8);
  }
  function stand(s) {
    const r = s.k ? -0.42 : 0.42, W = s.b.halfW + 0.45, D = s.b.halfD + 0.45;
    const ok = ([x, z]) => !walkBlockedByTree(x, z) && !buildingAt(x, -z) && !solidAt(x, z, 0.3) && playerWaterDepth(x, z) < 0.25
      && !CARTS.some(c => c.group && cartDist(c, x, z) < 0.35) && !PLAYERS.some(p => p.i !== CUR && !p.inCart && Math.hypot(p.pos.x - x, p.pos.z - z) < 0.65);
    const spots = [[r, D], [r * 2, D], [0, D], [-r, D], [r, D + 0.7], [Math.sign(r) * W, 0], [-Math.sign(r) * W, 0], [r, -D]].map(([a, f]) => at(s.b, a, f));
    moveTo(...(spots.find(ok) || spots[0]));
    pose.mode = 'walk'; pose.chair = false; camSnap = true;
  }
  // E: true if it was for a bench
  function key() {
    if (game.mode !== 'walk') return false;
    const s = mine(); if (s) { stand(s); return true; }
    const b = here(); if (!b) return false;
    const f = freeSeat(b); if (f) sit(f); else showMsg('The bench is full', 1.4);
    return true;
  }
  function actions() {
    if (mine()) return [['E', 'Stand up'], [typeof TOUCH !== 'undefined' && TOUCH.on() ? 'DRAG' : 'ARROWS', 'Look around']];
    const b = here(); if (!b) return null;
    if (!freeSeat(b)) return [['', 'The bench is full']];
    const o = seatsOf(b).map(sitter).find(Boolean);
    return [['E', o ? `Sit next to ${o.name}` : 'Sit on the bench']];
  }

  function place(p, s) {
    const g = p.fig.root; g.position.set(s.x, s.y, s.z); g.rotation.set(0, s.yaw, 0); g.visible = true;
    Object.assign(p.pose, { mode: 'sit', chair: true, drive: false, swim: false, speed: 0 });
  }
  const eye = new THREE.Vector3();
  // every frame for the golfer we steer, after updateWalk() has done the looking around and the camera
  function frame() {
    let s = mine(); const P = PLAYERS[CUR];
    if (!s) { if (pose.mode === 'sit') { pose.mode = 'walk'; pose.chair = false; } if (shownIndoor) { shownIndoor = false; P.fig.root.visible = true; camSnap = true; } return; }
    const o = sitter(s);
    if (o && o.i < CUR) {                                // over Wi-Fi two can take the same seat at the same moment: the later player moves over
      const f = freeSeat(s.b); if (!f) { stand(s); showMsg('The bench is full', 1.4); return; }
      moveTo(f.x, f.z); s = f;
    }
    place(P, s);
    shownIndoor = s.b.indoor;
    if (s.b.indoor) {                                    // a wall right behind the bench: look through the golfer's own eyes
      P.fig.root.visible = false;
      const fx = -Math.sin(game.yaw), fz = -Math.cos(game.yaw);
      eye.set(s.x + Math.sin(s.yaw) * 0.12, s.y + 1.62, s.z + Math.cos(s.yaw) * 0.12);
      camPos.copy(eye); camLook.set(eye.x + fx * 10, eye.y - 0.6, eye.z + fz * 10); camera.position.copy(camPos); camera.lookAt(camLook);
    }
  }
  // somebody who isn't being steered right now
  function park(p) { const s = seatOf(p); if (!s) return false; place(p, s); updateGolfer(p.fig, p.pose, p.club); return true; }

  return { add, key, actions, frame, park, seated: () => !!mine(), seats: SEATS };
})();

updateWalk = (f => dt => { f(dt); BENCH.frame(); })(updateWalk);
parkFigure = (f => p => { if (!BENCH.park(p)) f(p); })(parkFigure);
