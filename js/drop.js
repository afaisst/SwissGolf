// SwissGolf – dropping a new ball after a penalty (Rule 14.3): the dropping area is drawn on the grass, the player
// walks (or drives) there and lets a ball fall from knee height. It has to come to rest inside the area; if it rolls
// out it is dropped once more, and after the second time placed where it first touched the ground.
//
// A dropping area is a plain object (saved with the game): game.drop = { type, px, ps, D, wm, lie, x, z, tries, … }
//   px, ps  the hole; D  distance no spot may be nearer to it; wm  metres to stay clear of the water
//   lie     'general' (no bunker), 'bunker' (only bunker) or 'any'; x, z  suggested spot (the beacon stands there)
//   circle: cx, cs, R            within one / two club-lengths of a point
//   line:   cx, cs, ux, us, L, W on the line hole – crossing point, going back
//   wedge:  a0, a1, L, W         Local Rule E-5: between the lines through the out-of-bounds point and the fairway
'use strict';

const DROP = (() => {
  const HAND = { fwd: 0.45, left: 0.42 };                    // where the ball leaves the hand, seen from the golfer
  const KNEE = 0.52, BEND_T = 0.55, WATER_EDGE = 1.8;        // the red stakes stand 1.2 – 2 m from the water
  const LINE_BACK = 60, E5_BACK = 25;                        // how far back the area is drawn (the Rules set no limit)
  let mesh = null, shown = null, fall = null;

  /* ---------- the area: signed distance in metres, negative inside ---------- */
  function shapeDist(d, x, s) {
    if (d.type === 'line') {
      const dx = x - d.cx, ds = s - d.cs, t = dx * d.ux + ds * d.us, v = dx * d.us - ds * d.ux;
      return Math.max(Math.abs(v) - d.W, -t, t - d.L);
    }
    const qx = x - d.px, qs = s - d.ps, r = Math.hypot(qx, qs);
    if (d.type === 'circle') return Math.max(Math.hypot(x - d.cx, s - d.cs) - d.R, d.D - r);
    const sg = Math.sin(d.a1 - d.a0) >= 0 ? 1 : -1, cr = a => sg * (Math.cos(a) * qs - Math.sin(a) * qx);
    if (Math.cos(d.a0) * qx + Math.sin(d.a0) * qs < 0) return 99;            // behind the hole
    return Math.max(-cr(d.a0) - d.W, cr(d.a1) - d.W, d.D - r, r - d.D - d.L);
  }
  // ground that is never part of the area: water, out of bounds, greens, and bunkers (or everything but the bunker)
  function groundDist(d, x, s) {
    let v = Math.max(d.wm - waterDist(x, s), 0.1 - greenDist(x, s));
    if (d.lie === 'bunker') v = Math.max(v, bunkerDist(x, s)); else if (d.lie === 'general') v = Math.max(v, 0.1 - bunkerDist(x, s));
    let n = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (isOB(x + a * 0.3, s + b * 0.3)) n++;   // (smooths the raster)
    if (n) v = Math.max(v, (n / 9 - 0.4) * 0.8);
    return v;
  }
  function areaDist(d, x, s) { const a = shapeDist(d, x, s); return a > 0.6 ? a : Math.max(a, groundDist(d, x, s)); }
  const inside = (d, x, s) => areaDist(d, x, s) <= 0 && !walkBlockedByTree(x, -s);

  // rectangle around the shape: origin, axis (ux, us) pointing away from the hole, extent [u0, u1] x [v0, v1]
  function frameOf(d) {
    if (d.type === 'line') return { ox: d.cx, os: d.cs, ux: d.ux, us: d.us, u0: -0.2, u1: d.L + 0.2, v0: -d.W - 0.2, v1: d.W + 0.2 };
    if (d.type === 'circle') { const l = Math.hypot(d.cx - d.px, d.cs - d.ps) || 1, r = d.R + 0.2; return { ox: d.cx, os: d.cs, ux: (d.cx - d.px) / l, us: (d.cs - d.ps) / l, u0: -r, u1: r, v0: -r, v1: r }; }
    const am = d.a0 + Math.atan2(Math.sin(d.a1 - d.a0), Math.cos(d.a1 - d.a0)) / 2, h = Math.abs(Math.atan2(Math.sin(d.a1 - d.a0), Math.cos(d.a1 - d.a0))) / 2;
    const V = (d.D + d.L) * Math.sin(h) + d.W + 0.2;
    return { ox: d.px, os: d.ps, ux: Math.cos(am), us: Math.sin(am), u0: d.D * Math.cos(h) - d.W - 0.2, u1: d.D + d.L + 0.2, v0: -V, v1: V };
  }
  const at = (f, u, v) => [f.ox + f.ux * u + f.us * v, f.os + f.us * u - f.ux * v];

  // pick the suggested spot (best lie, close to the reference point); null when there is no room for a drop
  function finish(d, rx, rs) {
    const f = frameOf(d), st = d.type === 'wedge' ? 0.8 : 0.25; let best = null, bv = -1e9, n = 0;
    for (let u = f.u0; u <= f.u1; u += st) for (let v = f.v0; v <= f.v1; v += st) {
      const [x, s] = d.type === 'line' ? at(f, u, 0) : at(f, u, v);
      if (areaDist(d, x, s) > -0.1 || !inside(d, x, s)) continue;
      n++;
      const val = (d.type === 'circle' ? (LIE_PREF[CLS[cell(x, s)]] ?? 1) * 10 : 0) - Math.hypot(x - rx, s - rs);
      if (val > bv) { bv = val; best = [x, s]; }
      if (d.type === 'line') break;                          // one sample per step along the line
    }
    if (!best || n * st * st < 0.4) return null;
    d.x = best[0]; d.z = -best[1]; d.tries = 0;
    return d;
  }
  // the point where the ball crossed into the penalty area: on its edge, not at the water itself
  function edgePoint(x, s) {
    for (let i = 0; i < 40 && waterDist(x, s) < WATER_EDGE; i++) {
      const e = 0.3, gx = waterDist(x + e, s) - waterDist(x - e, s), gs = waterDist(x, s + e) - waterDist(x, s - e), l = Math.hypot(gx, gs);
      if (l < 1e-6) break; x += gx / l * 0.1; s += gs / l * 0.1;
    }
    return [x, s];
  }
  const hole = () => ({ px: pin.x, ps: -pin.z });
  const areas = {
    // Rule 17.1d(2) back on the line
    line(cross) {
      const [cx, cs] = edgePoint(cross.x, -cross.z), h = hole(), l = Math.hypot(cx - h.px, cs - h.ps) || 1, ux = (cx - h.px) / l, us = (cs - h.ps) / l;
      const d = { type: 'line', ...h, D: l, cx, cs, ux, us, L: LINE_BACK, W: CLUB_LENGTH, wm: WATER_EDGE, lie: 'any' };
      return finish(d, cx, cs);
    },
    // Rule 17.1d(3) lateral relief: two club-lengths
    lateral(cross) {
      const [cx, cs] = edgePoint(cross.x, -cross.z), h = hole();
      return finish({ type: 'circle', ...h, D: Math.hypot(cx - h.px, cs - h.ps), cx, cs, R: 2 * CLUB_LENGTH, wm: WATER_EDGE, lie: 'any' }, cx, cs);
    },
    // Rule 14.6 stroke and distance: one club-length from the previous spot, in the same kind of area
    previous(prev) {
      const h = hole(), cx = prev.x, cs = -prev.z;
      return finish({ type: 'circle', ...h, D: Math.hypot(cx - h.px, cs - h.ps), cx, cs, R: CLUB_LENGTH, wm: 0.3, lie: lieAt(prev.x, prev.z) === S_BUNKER ? 'bunker' : 'general' }, cx, cs);
    },
    // Model Local Rule E-5: from two club-lengths outside the out-of-bounds point to two club-lengths into the fairway
    e5(cross, fair) {
      const h = hole(), a0 = Math.atan2(-cross.z - h.ps, cross.x - h.px), a1 = Math.atan2(-fair.z - h.ps, fair.x - h.px);
      return finish({ type: 'wedge', ...h, D: Math.hypot(cross.x - h.px, -cross.z - h.ps), a0, a1, L: E5_BACK, W: 2 * CLUB_LENGTH, wm: WATER_EDGE, lie: 'general' }, fair.x, -fair.z);
    },
  };

  /* ---------- painted on the grass: a soft white fill with a white outline ---------- */
  function clearMesh() { if (mesh) { world.remove(mesh); mesh.geometry.dispose(); mesh.material.map.dispose(); mesh.material.dispose(); mesh = null; } shown = null; }
  function buildMesh(d) {
    clearMesh(); shown = d;
    const f = frameOf(d), U = f.u1 - f.u0, V = f.v1 - f.v0;
    const px = Math.max(0.025, Math.sqrt(U * V / 160000)), W = Math.max(8, Math.ceil(U / px)), H = Math.max(8, Math.ceil(V / px));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d'), img = ctx.createImageData(W, H), bw = Math.max(0.055, px * 1.1);       // half the width of the outline
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const u = f.u0 + (i + 0.5) / W * U, v = f.v0 + (j + 0.5) / H * V, [x, s] = at(f, u, v), sd = areaDist(d, x, s) + bw;
      let a = sd < 0 ? 0.24 : 0;
      a = Math.max(a, 0.95 * clamp((bw - Math.abs(sd)) / px + 0.5, 0, 1));
      if (d.type === 'line' && sd < 0) a = Math.max(a, (u % 1 + 1) % 1 < 0.6 ? 0.85 * clamp((0.035 - Math.abs(v)) / px + 0.5, 0, 1) : 0);   // dashed centre line
      const k = (j * W + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = a * 255;
    }
    ctx.putImageData(img, 0, 0);
    const nu = clamp(Math.ceil(U / 0.3), 4, 160), nv = clamp(Math.ceil(V / 0.3), 4, 240), pos = [], uv = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const [x, s] = at(f, f.u0 + i / nu * U, f.v0 + j / nv * V);
      pos.push(x, Hw(x, -s) + 0.035, -s); uv.push(i / nu, 1 - j / nv);
      if (i < nu && j < nv) { const a = j * (nu + 1) + i, b = a + 1, e = a + nu + 1; idx.push(a, b, e, b, e + 1, e); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const map = new THREE.CanvasTexture(c); map.anisotropy = 8;
    mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    mesh.renderOrder = 4; world.add(mesh);
  }
  // small ring: where the ball will be dropped
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.95, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
  ring.scale.setScalar(0.13); ring.renderOrder = 5; ring.visible = false; scene.add(ring);

  /* ---------- the spot in front of the golfer ---------- */
  function handSpot() {
    const fx = -Math.sin(game.yaw), fz = -Math.cos(game.yaw);
    return { x: game.player.x + fx * HAND.fwd + fz * HAND.left, z: game.player.z + fz * HAND.fwd - fx * HAND.left };
  }
  function spot() {
    const d = game.drop, h = handSpot();
    if (d.type === 'line') {                                 // the ball has to be dropped on the line itself
      const dx = h.x - d.cx, ds = -h.z - d.cs, t = dx * d.ux + ds * d.us, v = dx * d.us - ds * d.ux;
      if (Math.abs(v) <= d.W) { h.x = d.cx + d.ux * t; h.z = -(d.cs + d.us * t); }
    }
    h.ok = inside(d, h.x, -h.z);
    return h;
  }
  const near = () => shapeDist(game.drop, game.player.x, -game.player.z) < 3;
  const dist = () => { const d = game.drop, g = Math.hypot(game.player.x - d.x, game.player.z - d.z); return Math.min(g, Math.max(0, shapeDist(d, game.player.x, -game.player.z))); };   // golfer to the area
  const active = () => !!game.drop && game.mode === 'walk' && !game.practice;

  function begin(d) { d.tries = 0; game.drop = d; fall = null; game.ball.set(d.x, 0, d.z); game.ballOnTee = false; placeBallMesh(); }
  function reset() { fall = null; if (typeof pose !== 'undefined' && pose) pose.drop = 0; clearMesh(); ring.visible = false; }

  // Space: returns true when the key was used
  function key() {
    if (!active() || game.swimming) return false;
    if (fall) return true;
    const h = spot();
    if (!h.ok) { if (!near()) return false; showMsg('Not here<small>the ball has to be dropped inside the marked area</small>', 1.8); return true; }
    if (game.rake >= 0) { showMsg('Put the rake down first<small>press E</small>', 1.6); return true; }
    if (game.carry) { showMsg('Put the balls down first<small>press E</small>', 1.6); return true; }
    const q = handSpot();
    fall = { t: 0, x: h.x, z: h.z, from: { x: game.player.x, z: game.player.z }, dx: h.x - q.x, dz: h.z - q.z, st: null, up: 0 };
    return true;
  }
  function release() {
    const a = Math.random() * 6.283, v = 0.05 + Math.random() * 0.15;
    fall.st = { t: 0, mode: 'flight', x: fall.x, y: Hw(fall.x, fall.z) + KNEE, z: fall.z, vx: Math.cos(a) * v, vy: 0, vz: Math.sin(a) * v, w: 0, ax: 1, ay: 0, az: 0,
      landed: false, bounces: 0, treeId: -1, start: { x: fall.x, z: fall.z }, lastDry: { x: fall.x, z: fall.z }, lastIn: { x: fall.x, z: fall.z } };
  }
  const still = { x: 0, z: 0 };
  function settled(ev) {
    const d = game.drop, st = fall.st, c = st.carry || st;
    // back on the line the ball may roll one club-length from where it landed, otherwise it must stay in the area
    const good = ev.type === 'rest' && (d.type === 'line' ? Math.hypot(st.x - c.x, st.z - c.z) <= CLUB_LENGTH && groundDist(d, st.x, -st.z) <= 0 : areaDist(d, st.x, -st.z) <= 0.02);
    let x = st.x, z = st.z;
    if (!good) {
      if (++d.tries < 2) { fall = null; showMsg('Rolled out of the area<small>drop the ball once more</small>', 2.6); updateHUD(); return; }
      x = c.x; z = c.z;
    }
    fall = null; game.drop = null;
    game.ball.set(x, 0, z); game.ballOnTee = false; placeBallMesh();
    showMsg(good ? `Ball in play<small>${fmt(distToPin(x, z))} to the pin</small>` : 'Rolled out again<small>the ball is placed where it landed</small>', 2.6);
    updateHUD();
  }

  // every frame
  function update(dt) {
    const d = game.drop;
    if (d !== shown) { if (d) buildMesh(d); else clearMesh(); }
    const vis = !!d && !document.body.classList.contains('scenic');
    if (mesh) { mesh.visible = vis; mesh.material.opacity = 0.88 + 0.12 * Math.sin(performance.now() / 450); }
    pose.drop = pose.mode !== 'walk' ? 0 : clamp((pose.drop || 0) + (fall && !(fall.st && fall.st.landed) ? 1 : -1) * dt / (BEND_T * 0.8), 0, 1);
    if (!active()) { ring.visible = false; return; }
    if (!fall) {
      ballMesh.visible = false;
      const h = spot(); ring.visible = vis && h.ok && !game.swimming;
      ring.position.set(h.x, Hw(h.x, h.z) + 0.045, h.z);
      return;
    }
    ring.visible = false; ballMesh.visible = true;
    fall.t += dt;
    if (!fall.st) {                                          // bending down (and stepping up to the line)
      const k = smoothstep(0, BEND_T * 0.8, fall.t);
      game.player.x = fall.from.x + fall.dx * k; game.player.z = fall.from.z + fall.dz * k;
      const q = handSpot(); ballMesh.position.set(q.x, Hw(q.x, q.z) + lerp(0.85, KNEE, k), q.z);
      if (fall.t >= BEND_T) release();
      return;
    }
    const st = fall.st;
    for (let i = Math.max(1, Math.round(dt / DT)); i > 0; i--) {
      const ev = physStep(st, still, null, null);
      if (!ev) continue;
      if (ev.type === 'bounce') { if (st.bounces === 1) sfx.thud(ev.speed); continue; }
      if (ev.type === 'lip') continue;
      settled(ev); return;
    }
    ballMesh.position.set(st.x, st.y, st.z);
  }

  // help bar
  function actions() {
    if (!active() || game.swimming) return null;
    if (fall) return [];
    if (spot().ok) return [['SPACE', 'Drop the ball']];
    return near() && !nearCart() ? [['', 'Step into the marked area to drop the ball']] : null;
  }
  // on the minimap: P maps world (x, z) to pixels
  function drawMap(ctx, P) {
    const d = game.drop; if (!d) return;
    ctx.save(); ctx.strokeStyle = '#ffd54f'; ctx.fillStyle = 'rgba(255,213,79,.35)'; ctx.lineWidth = 2; ctx.beginPath();
    if (d.type === 'line') { const a = P(d.cx, -d.cs), b = P(d.cx + d.ux * d.L, -(d.cs + d.us * d.L)); ctx.moveTo(...a); ctx.lineTo(...b); }
    else if (d.type === 'circle') { const [x, y] = P(d.cx, -d.cs); ctx.arc(x, y, 7, 0, 7); }
    else {
      const da = Math.atan2(Math.sin(d.a1 - d.a0), Math.cos(d.a1 - d.a0)), N = 16;
      for (let i = 0; i <= 2 * N + 1; i++) { const out = i > N, a = d.a0 + da * (out ? 2 * N + 1 - i : i) / N, r = d.D + (out ? d.L : 0); ctx.lineTo(...P(d.px + Math.cos(a) * r, -(d.ps + Math.sin(a) * r))); }
      ctx.closePath(); ctx.fill();
    }
    ctx.stroke(); ctx.restore();
  }
  return { areas, begin, reset, key, update, actions, drawMap, dist, busy: () => !!fall, get mesh() { return mesh; }, areaDist, inside };
})();
