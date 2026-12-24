// SwissGolf – playing together on the same Wi-Fi, part 2: the round (part 1, connection and lobby: js/net.js).
//
// Every computer runs the whole game with all players. Everybody walks and drives with their own player all the time and
// sends a picture of themselves 15–30 times a second (f). The others are drawn from these pictures, 0.15 s late, so they
// move smoothly from one to the next. Hitting goes in turns: only the browser "in control" (normally the one of the player
// whose turn it is) can play the ball. It adds the ball to its pictures and also sends
//   e  single things: the hit, sounds, messages
//   s  the complete state of the round, each time a turn is over – strokes, balls and scores are what this says
// The ball flight is recorded, not recomputed, so everybody sees exactly the shot that was hit.
// Cart seats are given out by the helper (g / o): the first one in a cart drives, the second one rides along.
//
// What this browser shows (focus()): its own player; the current player while it plays for somebody who is away (only after T,
// so nobody is suddenly pulled out of a cart); or, in mode 'watch', the current player through his eyes (T).
//
// The game's own functions are wrapped here (at the bottom) instead of being changed in their files.
'use strict';

const NETG = (() => {
  const DELAY = 150;                                   // ms
  const SHOT = ['aim', 'charge', 'down', 'flight', 'result', 'penalty', 'holed'];
  let on = false, myIdx = -1, inner = 0, tell = 0;     // inner: our own calls of wrapped functions; tell: messages everybody should see
  let epoch = 0, seq = 0, stBy = 0, turn = 0, over = false, turnDue = false, startT = 0, watching = false, home = [];
  let tl = [], offs = {}, R = [], traj = [], flightT0 = 0;      // R[i]: the pictures of player i, { q: still to come, A: the last one shown }
  let helping = false;                                 // we have agreed to play this turn for somebody who is away
  let lastSent = 0, lastSig = '', samples = [], leftT = 0, fixes = [], fixSeen = {};      // fixes: divots others are closing; fixSeen: the last one of each player
  const isCtl = () => on && NET.room && NET.room.ctl === NET.room.you;
  const r3 = v => Math.round(v * 1000) / 1000;
  const lerpA = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
  const cur = () => PLAYERS[CUR], turnP = () => PLAYERS[turn];
  const absent = () => isCtl() && !over && turn !== myIdx && !helping;       // it is up to us to play for somebody, but we have not taken over yet
  const gone = i => { const q = NET.room && NET.room.players[i]; return !!q && !q.online; };
  const nameTag = p => `<span style="color:${p.col.css}">●</span> ${p.name}`;
  const pinM = p => p.ballOnTee ? 'on the tee' : `${fmt(distToPin(p.ball.x, p.ball.z))} to the pin`;
  const own = fn => { inner++; try { return fn(); } finally { inner--; } };
  const live = () => performance.now();
  // the player this browser moves: its own, or the one who is away
  const mover = () => game.mode !== 'watch' ? CUR : turn === myIdx && !isCtl() ? -1 : myIdx;
  const seatOf = i => CARTS.find(c => c.occ.includes(i)) || null;
  const isDriver = i => { const c = seatOf(i); return !!c && c.occ[0] === i; };
  const rider = () => game.mode === 'cart' && !!CART.occ.length && CART.occ[0] !== CUR;

  /* ================= the state of the round ================= */
  function snapshot() {
    const r2 = v => Math.round(v * 100) / 100, pins = {};
    for (const no of HOLE_NOS) { const p = FLAGS[no].pin; pins[no] = [r3(p.x), r3(p.z), p.pos]; }
    return { t: live(), by: NET.room.you, epoch, seq, hole: COURSE.number, pins, cur: turn,
      players: playersSaveData().map((d, i) => Object.assign(d, { ball: { x: r3(PLAYERS[i].ball.x), z: r3(PLAYERS[i].ball.z) } })),
      carts: CARTS.map(c => ({ x: r2(c.x), z: r2(c.z), yaw: r3(c.yaw), broken: !!c.broken, flooded: !!c.flooded })),
      wind: { x: wind.base.x, z: wind.base.z }, windLevel: WEATHER.wind, weather: WEATHER.preset, clock: WEATHER.clock, over: over || '',
      done: !!over && !nextHoleNo() };                                  // (the last hole is finished: nothing left to continue)
  }
  // the turn is over (or a hole has started): tell everybody how things stand
  // how: 'walk' – a new hole, but everybody stays where he is and makes his own way to the tee
  function commit(next = turn, fresh = false, quiet = fresh, how = 'tee') {
    turnDue = false; if (!fresh) sendFrame(true);
    if (fresh && how === 'tee') { R = []; seat({ occ: [] }); makeRoom(); }
    if (fresh || next !== turn) helping = false;
    turn = next; seq++; stBy = NET.room.you;
    const st = Object.assign(snapshot(), { how }); NET.last = { ctl: NET.room.ctl, st };
    NET.send('s', turn, over ? 1 : 0, fresh && how === 'tee' ? 1 : 0, JSON.stringify(st));
    NET.room.ctl = over ? NET.room.you : NET.controlFor(turn); NET.room.n++;           // (the helper decides, by the same rule)
    settle(); refreshBalls(); if (how === 'walk') onward(); else if (!quiet) announce();
  }
  function setPose(c, q) { const keep = CART; CART = c; Object.assign(c, { x: +q[0], z: +q[1], yaw: +q[2], speed: 0 }); placeCart(0); CART = keep; }
  function put(p) { const g = p.fig.root; g.position.set(p.pos.x, Hw(p.pos.x, p.pos.z), p.pos.z); g.rotation.set(0, p.yaw + Math.PI, 0); g.visible = true; }
  function apply(d) {
    const st = d.st,
      // (flags elsewhere: the round was started by another browser, because this one was still loading and counted as away)
      flags = HOLE_NOS.some(no => { const q = st.pins && st.pins[no]; return q && Math.hypot(FLAGS[no].pin.x - q[0], FLAGS[no].pin.z - q[1]) > 0.01; }),
      fresh = st.epoch !== epoch || COURSE.number !== st.hole || flags,
      stay = fresh && st.how === 'walk' && st.epoch === epoch + 1;            // (somebody who comes back later is put where he was last seen)
    own(() => {
      if (fresh) {
        for (const no of HOLE_NOS) { const q = st.pins && st.pins[no]; if (!q || !PIN_COL[q[2]]) continue;
          const f = FLAGS[no]; f.pin = { x: +q[0], z: +q[1], pos: q[2] }; f.group.position.set(f.pin.x, Hw(f.pin.x, f.pin.z), f.pin.z); f.cloth.material.color.set(PIN_COL[f.pin.pos]); }
        if (COURSE.holes[st.hole]) setHole(st.hole);
        if (game.mode === 'watch') game.mode = 'walk';
        if (stay) startHole(game.tee, 'walk'); else { freshStart(); startHole(game.tee, 'tee'); R = []; }
        watching = false;
      } else if (SHOT.includes(game.mode)) {                             // we were away and somebody else has gone on playing
        ui.hideCard(); HUD.hideMull(); game.mode = 'walk'; pose.mode = 'walk'; DROP.reset();
      }
      epoch = st.epoch; seq = st.seq; stBy = st.by; over = st.over || false; turnDue = false; game.penalty = null; game.mullSnap = null; game.shot = null; traj = [];
      if (st.weather !== WEATHER.preset) setWeather(st.weather);
      if (st.windLevel !== WEATHER.wind) setWindLevel(st.windLevel);
      setWindBase(st.wind);
      if (Math.abs(WEATHER.clock - st.clock) > 1) setClock(+st.clock);
      storeActive();
      st.players.forEach((d, i) => {
        const P = PLAYERS[i]; if (!P) return;
        for (const k in P.scores) delete P.scores[k];
        for (const k in d.scores) P.scores[k] = +d.scores[k] || 0;
        for (const k in d.stats) P.stats[k] = +d.stats[k] || 0;
        Object.assign(P, { ballOnTee: !!d.ballOnTee, strokes: +d.strokes || 0, prev: d.prev || null, drop: d.drop || null, holed: !!d.holed });
        P.ball.set(+d.ball.x, 0, +d.ball.z); if (P.holed) P.ball.set(pin.x, Hw(pin.x, pin.z) - 0.08, pin.z);
        if (fresh && !stay) { P.pos.set(+d.pos.x, 0, +d.pos.z); P.yaw = +d.yaw || 0; }
      });
      if (fresh && !stay) {                                              // where everybody is – or was last seen, if we come back during the hole
        const S = NET.seats || {};
        CARTS.forEach((c, i) => { const q = st.carts[i]; if (q) { setPose(c, [q.x, q.z, q.yaw]); c.broken = !!q.broken; c.flooded = !!q.flooded; } const l = S.carts && S.carts[i]; if (l) setPose(c, l); });
        PLAYERS.forEach((p, i) => { const l = S.pos && S.pos[i]; if (l) { p.pos.set(+l[0], 0, +l[1]); p.yaw = +l[2]; } put(p); });
      }
      for (const k of ['ballOnTee', 'strokes', 'prev', 'drop'].concat(fresh && !stay ? ['yaw'] : [])) game[k] = cur()[k];
      trail.material.opacity = 0.35; if (fresh) camSnap = true;
      if (fresh || st.cur !== turn) helping = false;
      turn = st.cur; refreshBalls();
      if (fresh && !stay && !over) ui.holeBanner((COURSE.teeSpots[game.tee] || Object.values(COURSE.teeSpots)[0]).len);     // (now with the right wind)
    });
    if (fresh && CUR !== myIdx) own(() => { storeActive(); activate(PLAYERS[myIdx]); });
    seat(NET.seats, true); settle();
    if (over) { game.wmode = 'holed'; own(() => ui.holeOut(over)); }
    else if (stay) onward();
    else if (!fresh || isCtl()) announce();
  }
  function onward() { showMsg(`Hole ${COURSE.number}<small>Make your way to the ${PLAYERS[myIdx].tee} tee – follow the yellow light</small>`, 3.5); if (isCtl()) document.title = '⛳ Your turn – SwissGolf'; }
  const freshStart = () => PLAYERS.forEach(p => { p.cart = home[p.i]; p.inCart = false; });      // back to the cart chosen in the lobby
  // what do I see and steer? (see the top of the file)
  function settle() {
    if (!on || !PLAYERS.length || game.mode === 'intro') return;
    if (over) { if (game.mode !== 'holed') { focus(myIdx, true); game.wmode = 'holed'; } }
    else if (isCtl()) { watching = false; focus(absent() ? myIdx : turn, false); }
    else focus(turn === myIdx || watching ? turn : myIdx, turn === myIdx || watching);
    updateHUD();
  }
  function focus(i, w) {
    if (CUR === i && (game.mode === 'watch') === w) return;
    if (game.mode === 'cart' && !rider()) CART.speed = 0;
    if (game.rake >= 0) dropRake(true);
    endAimDrag(); HUD.hideMull(); $('prompt').style.display = 'none'; if (!over) ui.closeBag?.();
    storeActive(); const old = cur();
    if (game.mode !== 'watch' && CUR !== myIdx) delete R[CUR];            // we moved him ourselves: his old pictures are out of date
    if (game.mode !== 'watch') old.pose.speed = 0;
    if (CUR !== i || game.mode === 'watch') activate(PLAYERS[i]);
    if (!old.inCart && old !== cur()) parkFigure(old);
    const P = cur(); pose.drop = 0; pose.look = null; pose.lookK = 0; game.penalty = null; game.stamina = 1; game.exhausted = false; game.shot = null; BALLCAM.active = false;
    if (w) { game.mode = 'watch'; game.wmode = P.inCart ? 'cart' : 'walk'; }
    else { if (P.inCart) CART.prevYaw = CART.yaw; else put(P); }
    camSnap = true; lastSig = '';
  }
  function announce() {
    if (over) return;
    const P = turnP(), nth = `${ordinal((turn === CUR ? game.strokes : P.strokes) + 1)} shot · ${pinM({ ballOnTee: turn === CUR ? game.ballOnTee : P.ballOnTee, ball: P.ball })}`;
    if (!isCtl()) { showMsg(`${nameTag(P)}<small>${nth}</small>`, 2.2); document.title = 'SwissGolf'; return; }
    showMsg(turn === myIdx ? `Your turn!<small>${nth}</small>` : `${nameTag(P)}<small>${helping ? 'You play this shot for them' : 'left the game – press T to play this shot for them'}</small>`, 3);
    sfx.thock(); setTimeout(() => sfx.thock(), 160);
  }
  function setWindBase(w) { if (w && isFinite(w.x) && isFinite(w.z)) { wind.base.x = wind.x = +w.x; wind.base.z = wind.z = +w.z; } }

  /* ================= who sits in which cart ================= */
  // the helper's list of seats; everybody takes it over at once
  function seat(S, quiet) {
    if (!S || !PLAYERS.length) return;
    const before = PLAYERS.map(p => seatOf(p.i)), drove = isDriver(CUR);
    CARTS.forEach((c, i) => {
      let occ = ((S.occ || [])[i] || []).filter(k => PLAYERS[k]);
      if (occ.includes(CUR) && leftT && live() - leftT < 2000) occ = occ.filter(k => k !== CUR);          // (we have just got out, the helper doesn't know yet)
      const l = S.carts && S.carts[i], d = c.occ[0]; c.occ = occ;
      if (l && !quiet && d !== undefined && !occ.length && d !== mover()) setPose(c, l);                       // left standing here
    });
    if (!(S.occ || []).some(o => o.includes(CUR))) leftT = 0;
    for (const p of PLAYERS) {
      const c = seatOf(p.i), b = before[p.i]; p.inCart = !!c; if (c) p.cart = c.idx;
      if (p.i === CUR || c === b) continue;
      if (!c && b) { const x = b.x - Math.cos(b.yaw) * 1.3, z = b.z + Math.sin(b.yaw) * 1.3; p.pos.set(x, 0, z); p.yaw = b.yaw; put(p); }   // (his own pictures follow)
      if (c && !quiet && game.mode === 'cart' && c === CART) showMsg(`${nameTag(p)}<small>${c.occ[0] === p.i ? 'drives' : 'rides along with you'}</small>`, 1.8);
    }
    const c = seatOf(CUR);
    if (game.mode === 'watch') { if (c) CART = c; }
    else if (c && game.mode === 'walk') {
      CART = c; const sp = c.speed; own(() => enterCart()); c.speed = sp;
      const o = c.occ.find(k => k !== CUR); if (o !== undefined && !quiet) showMsg(rider() ? `You ride with ${PLAYERS[o].name}<small>E to get out when the cart has stopped</small>` : 'Hop in!', 2.4);
    } else if (c && game.mode === 'cart') { CART = c; if (!drove && !quiet && isDriver(CUR)) { c.speed = 0; c.prevYaw = c.yaw; showMsg('You drive now', 1.8); } }
    else if (c) NET.send('o', CUR);                                                            // already addressing the ball
    else if (game.mode === 'cart') { CART.speed = 0; own(() => exitCart()); }
  }
  // the cart I can get into: a free seat if there is one
  function cartHere() {
    const near = CARTS.filter(c => c.group && Math.hypot(game.player.x - c.x, game.player.z - c.z) < 2.6 && Math.abs(c.speed) < 0.6), ok = c => c.occ.length < 2 && !c.broken;
    return near.find(c => ok(c) && c.occ.length) || near.find(c => ok(c) && c.idx === cur().cart) || near.find(ok) || near[0] || null;
  }
  function cartActions() {
    const c = cartHere(); if (!c) return null;
    if (c.broken) return [['', c.flooded ? 'The cart drowned – you have to walk' : 'The cart is broken down – you have to walk']];
    if (c.occ.length > 1) return [['', 'The cart is full']];
    return [['E', c.occ.length ? `Ride with ${PLAYERS[c.occ[0]].name}` : 'Get in the golf cart']];
  }

  /* ================= whose turn is it? ================= */
  // Rules of Golf: on the tee the best score of the hole before goes first, afterwards the ball farthest from the hole
  function nextPlayer() {
    storeActive();
    const open = PLAYERS.filter(p => !p.holed); if (!open.length) return null;
    const tee = open.filter(p => p.ballOnTee), prev = lastPlayedHole();
    if (tee.length) return tee.sort((a, b) => a.strokes - b.strokes || (prev == null ? 0 : a.scores[prev] - b.scores[prev]) || a.i - b.i)[0];
    return open.reduce((a, b) => distToPin(b.ball.x, b.ball.z) > distToPin(a.ball.x, a.ball.z) ? b : a);
  }
  const mullOpen = () => !$('mullBtn').classList.contains('hidden');
  function pass(i) {
    if (CUR !== myIdx && game.mode === 'cart') { CART.speed = 0; }
    commit(i);
  }
  // Whoever stands where the current player is going to swing steps back. At the start of a hole the browser in control does
  // this for everybody, later each one for himself.
  function makeRoom(only) {
    const T = only === undefined ? cur() : turnP(), b = T.ball, a0 = Math.atan2(b.x - pin.x, b.z - pin.z); let n = 0, moved = false;
    for (const p of PLAYERS) {
      if (p === T || p.inCart || (only !== undefined && p.i !== only) || Math.hypot(p.pos.x - b.x, p.pos.z - b.z) > 2.6) continue;
      for (let k = n; k < 14; k++) {
        const a = a0 + (k % 2 ? -1 : 1) * (0.55 + 0.35 * (k >> 1)), x = b.x + Math.sin(a) * 3.6, z = b.z + Math.cos(a) * 3.6;
        if (!freeSpot(x, z, p.i)) continue;
        p.pos.set(x, 0, z); p.yaw = yawTo(x, z, pin.x, pin.z); if (p.i === CUR) game.yaw = p.yaw; put(p); n = k + 1; moved = true; break;
      }
    }
    return moved;
  }
  const freeSpot = (x, z, i) => !walkBlockedByTree(x, z) && !buildingAt(x, -z) && !solidAt(x, z, 0.3) && playerWaterDepth(x, z) < 0.25
    && !CARTS.some(c => c.group && cartDist(c, x, z) < 0.35) && !PLAYERS.some(p => p.i !== i && !p.inCart && Math.hypot(p.pos.x - x, p.pos.z - z) < 0.7);
  // After a shot: wait for the penalty drop and the mulligan button, then it is the next player's turn. The player is free to
  // walk off meanwhile; getting into a cart means he does not want a mulligan.
  function turnCheck() {
    if (!turnDue || !isCtl() || !(game.mode === 'walk' || (game.mode === 'cart' && (CUR === myIdx || Math.abs(CART.speed) < 0.3)))) return;
    if (game.drop || game.penalty || DROP.busy() || mullOpen()) return;
    const n = nextPlayer(); if (n) pass(n.i);
  }
  function waitingFor() {                                // somebody is still loading the course (after 90 s we start without them)
    if (live() - startT > 90000) return null;
    const p = NET.room.players.find(q => q.online && !q.ready); return p ? p.name : null;
  }

  /* ================= sending ================= */
  function sendFrame(force) {
    if (!NET.room || game.mode === 'intro') return;
    const i = mover(), P = PLAYERS[i]; if (!P) return;
    const act = i === CUR && game.mode !== 'watch', ctl = act && isCtl() && i === turn, now = live(), m = act ? game.mode : P.inCart ? 'cart' : 'walk';
    const quick = m === 'charge' || m === 'down' || m === 'flight';
    if (ctl && m === 'flight' && game.shot) samples.push(Math.round(now), r3(game.shot.x), r3(game.shot.y), r3(game.shot.z));
    if (!force && now - lastSent < (quick ? 33 : 66)) return;
    const q = P.fig.root.position, s = P.pose, c = seatOf(i), drives = !!c && c.occ[0] === i, yaw = r3(act ? game.yaw : P.yaw);
    const f = { i, q: seq, m, p: [r3(q.x), r3(q.y), r3(q.z), r3(P.fig.root.rotation.y)], yaw, c: act ? game.club : P.club,
      ps: [s.mode, r3(s.phase), r3(s.theta), r3(s.cock), r3(s.speed), s.swim ? 1 : 0, r3(s.drop || 0), r3(s.fix || 0), r3(s.hi || 0), r3(s.hiT || 0), r3(s.duck || 0), r3(s.rest || 0), s.emo || 0, r3(s.emoT || 0)] };
    if (P.lost) f.lc = EMOTE.lost(P).map(r3);                                // threw his club away: where it lies (emotions.js)
    if (act && REPAIR.mark()) f.fx = REPAIR.mark().map(r3);                 // fixing a divot: anybody can, at any time, so it goes with the pictures
    if (drives) f.ct = [c.idx, r3(c.x), r3(c.z), r3(c.yaw), r3(c.speed), r3(c.steer || 0), c.broken ? 1 : 0, c.flooded ? 1 : 0];
    if (ctl) {                                                           // the shot, for those who watch
      const b = ballMesh.position;
      Object.assign(f, { w: r3(game.power), a: Math.round(game.aimYaw * 1e4) / 1e4, k: game.strokes, ot: game.ballOnTee ? 1 : 0, h: P.holed ? 1 : 0,
        b: [r3(game.ball.x), r3(game.ball.z)], bm: [r3(b.x), r3(b.y), r3(b.z), ballMesh.visible ? 1 : 0], tp: teePeg.visible ? 1 : 0, d: game.drop || null });
      if (m === 'flight' && game.shot) f.rl = game.shot.mode === 'roll' ? 1 : 0;
    }
    const sig = JSON.stringify(f);
    if (!force && sig === lastSig && !samples.length && now - lastSent < 400) return;
    lastSig = sig; lastSent = now;
    if (samples.length) { f.s = samples; samples = []; }
    f.t = now; f.by = NET.room.you;
    NET.send('f', i, drives ? c.idx : '-', drives ? JSON.stringify([r3(c.x), r3(c.z), r3(c.yaw)]) : '-', JSON.stringify([r3(P.pos.x), r3(P.pos.z), yaw]), JSON.stringify(f));
  }
  function ev(k, data) { if (isCtl() && game.mode !== 'watch') NET.send('e', JSON.stringify(Object.assign({ t: live(), by: NET.room.you, k }, data))); }
  const request = q => NET.send('q', JSON.stringify(q));

  /* ================= receiving ================= */
  function recv(kind, d) {
    if (!on) return;
    const now = live();
    if (kind === 'f' || kind === 'e') {
      const o = now - d.t; offs[d.by] = offs[d.by] === undefined || o < offs[d.by] ? o : offs[d.by] + (o - offs[d.by]) * 0.01;
      if (kind === 'e') { if (!isCtl()) tl.push({ kind, d }); return; }
      if (d.s && !isCtl()) for (let i = 0; i + 3 < d.s.length; i += 4) traj.push([d.s[i], d.s[i + 1], d.s[i + 2], d.s[i + 3], d.rl]);
      if (!PLAYERS[d.i]) return;
      if (d.fx && d.by !== NET.room.you && fixSeen[d.i] !== d.fx[2]) { fixSeen[d.i] = d.fx[2]; fixes.push(d); }
      const r = R[d.i] = R[d.i] || { q: [], A: null }; r.q.push(d); if (r.q.length > 200) r.q.splice(0, 150);
    } else if (kind === 's') {
      if (d.st) {
        if (d.st.epoch === epoch && d.st.seq === seq && d.st.by === stBy) { seat(NET.seats); settle(); return; }        // only the connection was renewed
        tl.push({ kind, d }); if (d.ctl === NET.room.you && !over) document.title = '⛳ Your turn – SwissGolf';
      } else settle();                                                   // our own state came back: who is in control now
    } else if (kind === 'c') {                                           // somebody went away: back to the last finished turn
      tl = []; if (NET.last && NET.last.st) apply(NET.last); else if (isCtl()) begin();
    } else if (kind === 'g') seat(d);
    else if (kind === 'room') { if (d.phase === 'lobby') quit(); else { if (PLAYERS.length && game.mode !== 'intro') { ui.update(); const m = NET.me(); if (m && m.online && !m.ready) NET.send('r'); } document.body.classList.toggle('nethost', NET.isHost()); } }
    else if (kind === 'v') environment(d);
    else if (kind === 'saved') { const o = NET.isHost(); showMsg(d ? `Round saved<small>on the ${o ? 'host' : "host's"} computer, by itself after every turn · continue it under “Wi-Fi game”</small>` : 'Could not save the round on the host computer', 3); }
    else if (kind === 'q' && isCtl()) answer(d);
  }
  function answer(d) {
    const q = d.q || {};
    if (q.w === 'restart') { if (d.host) { ui.hideCard(); startHole(game.tee); } return; }
    if (!over) return;
    if (q.w === 'hole' && q.no === nextHoleNo()) goToHole(q.no, q.how === 'walk' ? 'walk' : 'tee');
    else if (q.w === 'replay') startHole(game.tee);
    else if (q.w === 'round' && !nextHoleNo()) ui.newRound();
  }
  function environment(d) {
    own(() => {
      if (d.weather) setWeather(d.weather);
      if (d.wind) { setWindLevel(d.windLevel); setWindBase(d.wind); }
      if (isFinite(d.clock)) setClock(+d.clock);
    });
  }
  // only what the game itself puts into its messages: small, b, br and coloured spans
  const clean = h => String(h).slice(0, 400).replace(/<(?!\/?small>|br>|\/?b>|\/span>|span style="color:#[0-9a-f]{3,6}">)/gi, '&lt;');
  function happen(e, late) {
    const w = game.mode === 'watch';
    if (e.k === 'hit') {
      const x = +e.p[0], y = +e.p[1], z = +e.p[2]; trailReset(); trailPush(x, y, z); flightT0 = e.t;
      if (w) { BALLCAM.active = !e.putt; BALLCAM.snap = true; BALLCAM.from.set(x, 0, z); game.flightCam = null; pose.lookK = 0; }
      if (e.sand && !late) { const dx = -Math.sin(e.a), dz = -Math.cos(e.a); addSandDecal('blasts', x + dx * 0.08, z + dz * 0.08, e.a + Math.PI / 2, 0.6 + 0.6 * e.w); spawnSandSpray(x, z, dx, dz, e.w); }
    } else if (e.k === 'turf') { if (TURF_KINDS[e.n]) turfMark(e.n, +e.x, +e.z, +e.a, clamp(+e.s || 1, 0.2, 2), late ? 0 : clamp(+e.d || 0, 0, 1), e.l | 0); }
    else if (late) return;
    else if (e.k === 'msg') { const h = clean(e.h); showMsg(w || h.startsWith('<span') || !turnP() ? h : `${nameTag(turnP())} ·<b></b> ${h}`, clamp(+e.d || 2, 0.5, 5)); }
    else if (e.k === 'snd') { if (SOUNDS.includes(e.n)) sfx[e.n](...(e.a || []).map(Number)); }
    else if (e.k === 'splash') spawnSplash(+e.x, +e.z, +e.v);
  }

  /* ================= every frame ================= */
  const due = d => d.t + (offs[d.by] ?? live() - d.t) + DELAY;
  // tell everybody when somebody leaves the round or comes back
  let left = [];
  function whoLeft() {
    PLAYERS.forEach((p, i) => {
      const g = gone(i); if (g === !!left[i]) return;
      left[i] = g; if (i !== myIdx) showMsg(`${nameTag(p)}<small>${g ? 'left the game – their player waits until they are back' : 'is back in the game'}</small>`, 3.5);
    });
  }
  function tick(dt) {
    if (!NET.room || !PLAYERS.length) return;
    whoLeft();
    const now = live();
    if (isCtl()) {
      const s = tl.filter(x => x.kind === 's').pop(); tl = [];
      if (s) apply(s.d); else if (game.mode === 'watch' && !over) settle();                      // it is our turn now
      if (turn !== myIdx && !over && !turnDue && !SHOT.includes(game.mode) && !DROP.busy()) {                             // he is back: his turn again
        const q = NET.room.players[turn]; if (q && q.online && q.ready) { helping = false; commit(turn); }
      }
      turnCheck();
    } else {
      if (!over && SHOT.includes(game.mode)) { ui.hideCard(); HUD.hideMull(); game.mode = 'walk'; pose.mode = 'walk'; }        // (control was taken away)
      while (tl.length) {
        const it = tl[0], d = it.kind === 's' ? it.d.st : it.d, u = due(d);
        if (u > now) break;
        tl.shift();
        if (it.kind === 's') apply(it.d); else happen(d, now - u > 1500);
      }
      settleIfWrong();
    }
    fixes = fixes.filter(d => { if (due(d) > now) return true; fixTurf(+d.fx[0], +d.fx[1]); return false; });
    const mv = mover();
    for (const p of PLAYERS) if (p.i !== mv) remote(p, dt); else if (p.i !== CUR) { const s = seatOf(p.i); if (s && s.occ[0] === p.i) s.speed = 0; }
    stepAside(); marker(); turnTag();
  }
  function settleIfWrong() { if (!over && ((turn === myIdx || watching) !== (game.mode === 'watch') || (game.mode === 'watch' && CUR !== turn))) settle(); }

  // Where is a player between the last picture shown (A) and the next one (B)?
  function sample(i) {
    const r = R[i]; if (!r) return null;
    const now = live();
    while (r.q.length && due(r.q[0]) <= now) r.A = r.q.shift();
    const A = r.A; if (!A) return null;
    let B = r.q[0]; if (!B || B.by !== A.by) B = A;
    const t = now - offs[A.by] - DELAY;
    return { A, B, t, k: B.t > A.t ? clamp((t - A.t) / (B.t - A.t), 0, 1) : 0, stale: B === A && t - A.t > 1200 };
  }
  // draw somebody else (or, in mode 'watch', the player we watch: then his things are also the ones in `game`)
  function remote(p, dt) {
    const S = sample(p.i), c = seatOf(p.i); if (!S) { if (!c) { p.pose.speed = 0; if (p.i !== CUR) parkFigure(p); } return; }
    const { A, B, k } = S, L = (a, b) => lerp(a, b, k), act = p.i === CUR, set = (n, v) => { p[n] = v; if (act) game[n] = v; }, g = p.fig.root;
    { const f = j => S.stale ? 0 : L(A.ps[j] || 0, B.ps[j] || 0); p.pose.hi = f(8); p.pose.hiT = f(9); p.pose.duck = f(10); }       // waving and ducking, also in a cart (moves.js)
    p.pose.emo = S.stale ? 0 : A.ps[12] || 0; p.pose.emoT = B.ps[12] === A.ps[12] && B.ps[13] > A.ps[13] ? L(A.ps[13], B.ps[13]) : A.ps[13] || 0; EMOTE.setLost(p, A.lc);
    set('yaw', lerpA(A.yaw, B.yaw, k)); set('club', clamp(A.c | 0, 0, CLUBS.length - 1));
    if (c) { if (c.occ[0] === p.i && A.ct && A.ct[0] === c.idx) moveCart(c, A.ct, B.ct && B.ct[0] === c.idx ? B.ct : A.ct, k, S.stale, dt); }     // (updateOccupants() seats him)
    else if (A.m !== 'cart') {
      const x = L(A.p[0], B.p[0]), z = L(A.p[2], B.p[2]), ps = p.pose, far = Math.hypot(A.p[0] - B.p[0], A.p[2] - B.p[2]) > 4;             // (jumped to the ball)
      p.pos.set(far ? A.p[0] : x, 0, far ? A.p[2] : z); g.position.set(p.pos.x, far ? A.p[1] : L(A.p[1], B.p[1]), p.pos.z); g.rotation.set(0, lerpA(A.p[3], B.p[3], k), 0); g.visible = true;
      ps.mode = A.ps[0]; ps.phase = L(A.ps[1], B.ps[1]); ps.theta = L(A.ps[2], B.ps[2]); ps.cock = L(A.ps[3], B.ps[3]); ps.rest = L(A.ps[11] || 0, B.ps[11] || 0); ps.speed = S.stale ? 0 : L(A.ps[4], B.ps[4]); ps.swim = !!A.ps[5]; ps.drop = A.ps[6]; ps.fix = S.stale ? 0 : B.ps[7] > A.ps[7] ? L(A.ps[7], B.ps[7]) : A.ps[7] || 0; ps.chair = ps.mode === 'sit'; ps.drive = false;
      if (p.i === turn && A.m === 'flight' && traj.length) { ps.look = ps.look || new THREE.Vector3(); ps.look.set(traj[0][1], traj[0][2], traj[0][3]); ps.lookK = Math.min(1, (ps.lookK || 0) + dt * 1.6); }
      else if (A.m === 'walk') { ps.look = null; ps.lookK = 0; }
      if (!act) updateGolfer(p.fig, ps, p.club);
    } else if (!act && gone(p.i)) parkFigure(p);                               // he left while sitting in a cart: he stands beside it
    if (p.i !== turn || A.q !== seq || !A.b) return;
    // the shot: ball, strokes, dropping area
    const was = act ? game : p, moved = was.strokes !== A.k || was.ballOnTee !== !!A.ot || p.ball.x !== A.b[0] || p.ball.z !== A.b[1];
    if (moved) { set('strokes', A.k | 0); set('ballOnTee', !!A.ot); p.ball.set(A.b[0], Hw(A.b[0], A.b[1]) + BR, A.b[1]); updateHUD(); }
    if (JSON.stringify(was.drop || null) !== JSON.stringify(A.d)) set('drop', A.d);
    if (act) { game.power = A.w; game.aimYaw = lerpA(A.a, B.a ?? A.a, k); }
    const m = p.ballMesh, bm = B.bm || A.bm; m.visible = !!A.bm[3]; p.teePeg.visible = !!A.tp; m.position.set(L(A.bm[0], bm[0]), L(A.bm[1], bm[1]), L(A.bm[2], bm[2]));
    if (A.m === 'flight' && traj.length) flight(p, S.t);
    else if (A.m !== 'charge' && A.m !== 'down') while (traj.length && traj[0][0] < S.t) traj.shift();
  }
  function moveCart(c, a, b, k, stale, dt) {
    const x = lerp(a[1], b[1], k), z = lerp(a[2], b[2], k), yaw = lerpA(a[3], b[3], k), v = stale ? 0 : lerp(a[4], b[4], k), d = Math.hypot(x - c.x, z - c.z);
    if (c === CART && rider() && dt > 0) { const w = Math.atan2(Math.sin(yaw - c.yaw), Math.cos(yaw - c.yaw)) / dt, keep = c.sv ?? v; c.sv = lerp(keep, v, 0.3); own(() => cartHeadMotion(dt, (c.sv - keep) / dt, v * w)); }
    c.steer = lerp(a[5], b[5], k); c.speed = v; c.broken = !!a[6]; c.flooded = !!a[7];
    if (!d && yaw === c.yaw && !v) return;
    c.x = x; c.z = z; c.yaw = yaw;
    const keep = CART; CART = c; placeCart(dt); CART = keep;
    c.onBunkerMsg = c.onGreenMsg = true; if (d > 0.001 && d < 3) cartTracks(c, d);                     // (the driver gets the messages)
    for (const w of c.wheels) w.rotation.x -= v / c.WHEEL_R * dt;
    for (const q of c.frontPivots) q.rotation.y = c.steer;
    if (c.steeringWheel) c.steeringWheel.rotation.y = c.steer * 2.2;
  }
  // replay the recorded flight
  let fl = null;
  function flight(p, t) {
    let q = null;
    while (traj.length > 1 && traj[1][0] <= t) { q = traj.shift(); if (!q[4]) trailPush(q[1], q[2], q[3]); }
    const a = traj[0], b = traj[1] || a, k = b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0]), 0, 1) : 0, s = Math.max(1, b[0] - a[0]) / 1000;
    fl = { x: lerp(a[1], b[1], k), y: lerp(a[2], b[2], k), z: lerp(a[3], b[3], k), vx: (b[1] - a[1]) / s, vz: (b[3] - a[3]) / s, vy: 0, mode: a[4] ? 'roll' : 'flight', t: (t - flightT0) / 1000 };
    p.ballMesh.position.set(fl.x, fl.y, fl.z); p.ballMesh.visible = true;
    if (p.i === CUR) game.shot = fl;
  }
  // somebody is about to swing right next to me
  let asideT = 0;
  function stepAside() {
    if (isCtl() || game.mode !== 'walk' || CUR !== myIdx || turn === myIdx || live() - asideT < 1500) return;
    const A = R[turn] && R[turn].A, P = turnP(); if (!A || !['aim', 'charge'].includes(A.m) || A.q !== seq) return;
    asideT = live();
    if (makeRoom(myIdx)) { camSnap = true; showMsg(`${nameTag(P)}<small>is about to hit – you step aside</small>`, 1.8); }
  }

  /* ---------- mode 'watch': the camera follows the player whose turn it is ---------- */
  const camA = new THREE.Vector3(), camB = new THREE.Vector3();
  function watch(dt) {
    aimRing.visible = powRing.visible = aimLine.visible = aimArrow.visible = false; $('prompt').style.display = 'none';
    const P = cur(), A = R[CUR] && R[CUR].A, g = golfer.root.position; if (!P) return;
    if (over) return;
    const m = P.inCart ? 'cart' : A && A.m !== 'cart' && (A.q === seq || A.m === 'walk') ? A.m : 'walk';
    if (game.wmode !== m) { const was = game.wmode; game.wmode = m; if (m === 'aim' || (m === 'cart') !== (was === 'cart')) camSnap = true; updateHUD(); }
    if (m === 'aim' || m === 'charge' || m === 'down') {
      const b = game.ball, tx = -Math.sin(game.aimYaw), tz = -Math.cos(game.aimYaw), putt = CLUBS[game.club].putter, back = putt ? 3 : 4.6, D = putt ? Math.min(8, distToPin(b.x, b.z) + 1) : 35;
      camA.set(b.x - tx * back - tz * 0.5, b.y + (putt ? 1.3 : 1.9), b.z - tz * back + tx * 0.5);
      camB.set(b.x + tx * D, Hw(b.x + tx * D, b.z + tz * D) + (putt ? 0 : 0.6), b.z + tz * D);
      setCam(camA, camB, 1 - Math.exp(-dt * 8));
    } else if (m === 'flight' && game.shot && fl) flightCam(fl, dt);
    else if (m === 'cart') {
      const fx = -Math.sin(CART.yaw), fz = -Math.cos(CART.yaw);
      camA.set(CART.x - fx * 6.4, CART.y + 3.8, CART.z - fz * 6.4); camB.set(CART.x + fx * 4, CART.y + 1, CART.z + fz * 4);
      setCam(camA, camB, 1 - Math.exp(-dt * 4));
    } else if (m === 'walk') behind(g.x, g.y, g.z, game.yaw, dt);
  }
  function behind(x, y, z, yaw, dt) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    camA.set(x - fx * 5.2, y + 2.5, z - fz * 5.2); camB.set(x + fx * 6, y + 1.2, z + fz * 6); setCam(camA, camB, 1 - Math.exp(-dt * 5));
  }
  // the same cameras as for the player who hit it (updateFlight in main.js)
  function flightCam(st, dt) {
    const v = Math.hypot(st.vx, st.vz), F = game.flightCam || (game.flightCam = { dx: -Math.sin(game.aimYaw), dz: -Math.cos(game.aimYaw) }), putt = CLUBS[game.club].putter;
    if (v > 1) { F.dx = lerp(F.dx, st.vx / v, Math.min(1, dt * 2)); F.dz = lerp(F.dz, st.vz / v, Math.min(1, dt * 2)); }
    const back = putt ? 3.5 : 13;
    camA.set(st.x - F.dx * back, Math.max(st.y, Hw(st.x, st.z)) + (putt ? 1.4 : 4.5), st.z - F.dz * back); camB.set(st.x, st.y, st.z);
    if (BALLCAM.active) { camLook.lerp(camB, 1 - Math.exp(-dt * (st.t < 0.6 ? 6 : 3))); camera.lookAt(camLook); ballCamFollow(camA, camB, dt); }
    else setCam(camA, camB, 1 - Math.exp(-dt * 3));
  }
  // after DROP.update(), which resets the bending down; then send our own picture
  function late() {
    const A = R[CUR] && R[CUR].A;
    if (game.mode === 'watch') { if (A && !cur().inCart) pose.drop = A.ps[6]; }
    else if (cur() && cur().holed) $('prompt').style.display = 'none';
    sendFrame(false);
  }
  function toggleWatch() {
    if (over || turn === myIdx || DROP.busy() || REPAIR.busy() || !['walk', 'cart', 'watch'].includes(game.mode)) return;
    if (game.mode === 'cart' && !rider() && Math.abs(CART.speed) > 0.5) { showMsg('Stop the cart first', 1.2); return; }
    if (isCtl()) { if (!turnDue) { helping = !helping; settle(); if (helping) announce(); } return; }                  // play for somebody who is away, or back to our own player
    watching = !watching; settle();
  }

  /* ================= marking the player whose turn it is ================= */
  let mark = null, tagSig = '';
  function marker() {
    if (!mark) { const g = new THREE.ConeGeometry(0.2, 0.42, 4); g.rotateX(Math.PI); mark = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ fog: false })); scene.add(mark); }
    const P = turnP(), A = R[turn] && R[turn].A;
    mark.visible = !over && !!P && !P.holed && CUR !== turn && !(A && A.q === seq && A.m === 'flight') && !document.body.classList.contains('scenic');
    if (!mark.visible) return;
    const c = seatOf(turn), g = P.fig.root.position, y = c ? c.y + 2.35 : g.y + 2.25, d = camera.position.distanceTo(g), s = Math.max(1, d / 22);
    mark.material.color.set(P.col.hex); mark.scale.setScalar(s); mark.rotation.y += 0.03;
    mark.position.set(g.x, y + 0.25 * s + 0.08 * Math.sin(live() / 250), g.z);
  }
  function turnTag() {
    let el = $('turnTag'); if (!el) { el = document.createElement('div'); el.id = 'turnTag'; $('playersBar').after(el); el.onclick = toggleWatch; }
    const P = turnP(), mine = turn === myIdx, c = turn === CUR ? game : P, A = R[turn] && R[turn].A;
    const busy = turnDue || (A && A.q === seq && SHOT.includes(A.m)) || (turn === CUR && SHOT.includes(game.mode));
    const html = over || !P || (mine && turnDue) ? '' : mine ? `<b>${isCtl() ? 'Your turn' : 'The host plays for you'}</b>` : `<i style="background:${P.col.css}"></i><b>${P.name}</b><span>${gone(turn) && !helping && !busy ? 'left the game' : busy ? 'is playing' : `is next · ${pinM({ ballOnTee: c.ballOnTee, ball: P.ball })}`}</span>${isCtl() ? turnDue ? '' : helping ? '<kbd>T</kbd><span>back to your player</span>' : '<span class="tbtn">Play this shot for them</span><kbd>T</kbd>' : `<kbd>T</kbd><span>${watching ? 'back to your player' : 'watch'}</span>`}`;
    if (html === tagSig) return; tagSig = html; el.innerHTML = html; el.className = html ? mine && isCtl() ? 'on mine' : 'on' : '';
  }

  /* ================= help bar, player chips, jump ================= */
  function actions(items) {
    if (NET.offline) return [['', 'No connection to the host computer – trying again…']];
    if (over) return null;
    if (game.mode === 'watch') {
      const w = turn === myIdx ? [['', 'The host plays this shot for you']] : [['T', 'Back to your player']];
      return game.wmode === 'flight' ? null : w;
    }
    if (absent()) items = [['T', `Play this shot for ${turnP().name}`]].concat(items || []);
    if (rider()) return (absent() ? [items[0]] : []).concat([['', `${PLAYERS[CART.occ[0]].name} is driving`]]).concat(Math.abs(CART.speed) < 0.6 ? [['E', 'Get out']] : [], [['V', 'Change view'], ['DRAG', 'Look around']]);
    if (game.mode !== 'walk' || DROP.busy() || REPAIR.busy() || game.rake >= 0) return items;
    if (isCtl() && !turnDue && !absent()) { const w = waitingFor(); if (w && nearBall()) return [['', `Waiting for ${w} to load the course…`]]; }
    else if (nearBall() && !turnDue) items = [['', `Wait – ${turnP().name} is next to hit`]].concat((items || []).filter(i => i[0] !== 'SPACE'));
    if (canJump()) return (items || []).concat([['J', game.drop ? 'Jump to the dropping area' : game.ballOnTee ? 'Jump to the tee' : 'Jump to your ball']]);
    return items;
  }
  const jumpDist = () => game.drop ? DROP.dist() : Math.hypot(game.player.x - game.ball.x, game.player.z - game.ball.z);
  const canJump = () => game.mode === 'walk' && !DROP.busy() && !REPAIR.busy() && !cur().holed && jumpDist() > 6;
  // nobody has to walk 200 m: J puts the golfer right behind his ball
  function jump() {
    if (!canJump()) return;
    if (game.rake >= 0) dropRake(true);
    const T = game.drop || game.ball, a0 = Math.atan2(T.x - pin.x, T.z - pin.z); let best = null;       // (on the tee the others wait behind)
    for (const r of game.ballOnTee && turn !== CUR ? [3.4, 4.2, 5] : [1.0, 1.2, 0.8]) for (const da of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, 3.1]) {
      const x = T.x + Math.sin(a0 + da) * r, z = T.z + Math.cos(a0 + da) * r;
      if (!best && freeSpot(x, z, CUR)) best = [x, z];
    }
    const [x, z] = best || [T.x + Math.sin(a0), T.z + Math.cos(a0)];
    game.player.set(x, 0, z); game.yaw = yawTo(x, z, pin.x, pin.z); game.stamina = 1; game.exhausted = false; pose.speed = 0; camSnap = true;
  }
  const chip = i => !on || !NET.room ? '' : i === myIdx ? 'you' : NET.room.players[i] && !NET.room.players[i].online ? 'away' : '';

  /* ================= start and end ================= */
  function begin() {                                      // the first player's browser starts the first hole for everybody
    epoch = 1; over = false; if (game.mode === 'watch') game.mode = 'walk'; commit(CUR, true);
  }
  function started() {
    startT = live(); tl = []; offs = {}; R = []; traj = []; turnDue = false; over = helping = false; left = []; epoch = seq = stBy = 0; turn = CUR; samples = []; fixes = []; fixSeen = {}; watching = false; leftT = 0; home = PLAYERS.map(p => p.cart);
    document.body.classList.add('netplay'); document.body.classList.toggle('nethost', NET.isHost());
    NET.send('r');
    if (NET.last && NET.last.st) apply(NET.last);
    else if (isCtl()) begin();
    else settle();
    updateHUD();
  }
  function stop() { on = false; over = false; tl = []; R = []; if (mark) mark.visible = false; const t = $('turnTag'); if (t) { t.className = ''; tagSig = ''; t.innerHTML = ''; } document.body.classList.remove('netplay', 'nethost'); document.title = 'SwissGolf'; }
  function quit() { stop(); ui.toMainMenu(); menu.pane('paneNet'); NET.render(); }      // the host ended the round

  /* ================= wrapped game functions ================= */
  const SOUNDS = ['hit', 'thud', 'thock', 'splash', 'cup', 'cheer', 'leaves'];
  for (const n of SOUNDS) { const f = sfx[n]; sfx[n] = (...a) => { f(...a); if (on && !inner && (SHOT.includes(game.mode) || DROP.busy())) ev('snd', { n, a: a.map(v => typeof v === 'number' ? r3(v) : +v) }); }; }
  const wrap = (f, g) => (...a) => on ? g(f, ...a) : f(...a);
  const telling = (f, ...a) => { tell++; try { return f(...a); } finally { tell--; } };
  const hostOnly = data => (orig, ...a) => {
    if (inner) return orig(...a);
    if (!NET.isHost()) { showMsg('Only the host can change this', 1.6); $('weatherSel2').value = WEATHER.preset; $('windSel2').value = WEATHER.wind; return; }
    orig(...a); NET.send('v', JSON.stringify(data()));
  };

  showMsg = wrap(showMsg, (f, h, d) => { f(h, d); if (tell) ev('msg', { h, d }); });
  launch = wrap(launch, f => {
    const b = game.ball, sand = !game.ballOnTee && lieAt(b.x, b.z) === S_BUNKER;
    ev('hit', { p: [r3(b.x), r3(b.y), r3(b.z)], putt: !!CLUBS[game.club].putter, sand, a: game.aimYaw, w: game.power });
    f(); turnDue = true;
  });
  shotFinished = wrap(shotFinished, telling);
  takeRelief = wrap(takeRelief, telling);
  mulligan = wrap(mulligan, f => { const r = telling(f); if (r) { HUD.hideMull(); commit(turn, false, true); } return r; });
  spawnSplash = wrap(spawnSplash, (f, x, z, v) => { f(x, z, v); if (!inner) ev('splash', { x: r3(x), z: r3(z), v: r3(v) }); });
  turfMark = wrap(turfMark, (f, n, x, z, a, s, d, l) => { f(n, x, z, a, s, d, l); if (!inner) ev('turf', { n, x: r3(x), z: r3(z), a: r3(a), s: r3(s), d: r3(d), l }); });
  nextToPlay = wrap(nextToPlay, nextPlayer);
  nearBall = wrap(nearBall, f => !cur().holed && f());
  switchPlayer = wrap(switchPlayer, (f, i, auto) => {
    if (inner) return f(i, auto);
    if (!auto) { if (i !== CUR) showMsg('The turns change by themselves<small>the ball farthest from the hole is next</small>', 2); return; }
    if (isCtl()) pass(i);
  });
  enterAim = wrap(enterAim, f => {
    if (!turnDue && !(isCtl() && turn === CUR)) { showMsg(`It's ${turnP().name}'s turn<small>${game.ballOnTee ? 'wait until it is yours' : 'the ball farthest from the hole is next'}</small>`, 1.8); return; }
    const w = waitingFor(); if (w) { showMsg(`Waiting for ${w} to load the course…`, 1.6); return; }
    if (turnDue) { HUD.hideMull(); game.mullSnap = null; turnCheck(); if (!isCtl() || turn !== CUR || game.mode !== 'walk') return; }   // no mulligan wanted: next player
    f();
  });
  storeActive = wrap(storeActive, f => { f(); const p = cur(); if (p) p.inCart = !!seatOf(p.i); });
  // any cart with a free seat will do; the helper says who gets it
  nearCart = wrap(nearCart, () => !!cartHere()); nearOtherCart = wrap(nearOtherCart, () => null);
  enterCart = wrap(enterCart, f => {
    if (inner) return f();
    const c = cartHere(), a = cartActions(); if (!c) return;
    if (!a[0][0]) { showMsg(a[0][1], 1.8); return; }
    NET.send('g', CUR, c.idx);
  });
  exitCart = wrap(exitCart, f => {
    if (inner) return f();
    const r = rider(); if (Math.abs(CART.speed) > (r ? 0.6 : 0.5)) { showMsg(r ? 'Wait until the cart stops' : 'Stop the cart first', 1.2); return; }
    if (!r) { CART.speed = 0; sendFrame(true); }                         // where it stands now
    const sp = CART.speed; CART.speed = 0; f(); CART.speed = sp; leftT = live(); NET.send('o', CUR); sendFrame(true);
  });
  startHole = wrap(startHole, (f, tee, how) => {
    if (inner) return f(tee, how);
    if (!isCtl()) { request({ w: over ? 'replay' : 'restart' }); ui.hideCard(); return; }
    if (game.mode === 'watch') game.mode = 'walk';
    freshStart(); own(() => f(tee, 'tee')); epoch++; over = false; commit(CUR, true);
  });
  goToHole = wrap(goToHole, (f, no, how = 'tee') => {
    if (inner) return f(no, how);
    if (!isCtl()) { request({ w: 'hole', no, how }); return; }
    if (game.mode === 'watch') game.mode = 'walk';
    if (how === 'tee') freshStart();
    own(() => f(no, how)); epoch++; over = false; commit(CUR, true, true, how);
  });
  const may = what => { if (!on || isCtl()) return true; request({ w: what }); return false; };
  setWeather = wrap(setWeather, hostOnly(() => ({ weather: WEATHER.preset })));
  setWindLevel = wrap(setWindLevel, hostOnly(() => ({ windLevel: WEATHER.wind, wind: { x: wind.base.x, z: wind.base.z } })));
  setClock = wrap(setClock, hostOnly(() => ({ clock: WEATHER.clock })));
  // the driving range and the putting green would hold up the others
  practiceInteract = wrap(practiceInteract, () => false); practiceActions = wrap(practiceActions, () => null); nearRangeBall = wrap(nearRangeBall, () => -1);

  const ui0 = { startRound: ui.startRound, holeOut: ui.holeOut, penalty: ui.penalty, saveGame: ui.saveGame }, menu0 = menu.showMenu;
  ui.startRound = st => {
    on = false; if (!st.net) { stop(); return ui0.startRound(st); }
    if (!NET.room || NET.room.phase !== 'play' || !NET.me()) { menu.showMenu(); menu.pane('paneNet'); return; }        // ended while we were loading
    myIdx = NET.room.players.findIndex(p => p.pid === NET.room.you);
    on = true; own(() => ui0.startRound(st)); started();
  };
  ui.holeOut = name => { if (!on || inner) return ui0.holeOut(name); if (!isCtl()) return; over = name; ui0.holeOut(name); commit(); };
  ui.saveGame = () => { if (on) { NET.send('w'); ui.togglePause(false); } else ui0.saveGame(); };
  ui.penalty = p => { if (on && (!isCtl() || !p || game.mode !== 'penalty')) return; ui0.penalty(p); };
  menu.showMenu = () => { const was = on; if (was) { stop(); NET.leave(); } menu0(); if (was) { menu.pane('paneNet'); NET.render(); } };

  return { on: () => on, me: () => myIdx, turn: () => turn, may, tick, watch, late, recv, actions, cartActions, rider, chip, jump, toggleWatch,
    debug: () => ({ epoch, seq, turn, over, turnDue, watching, tl: tl.length, isCtl: isCtl(), traj: traj.length, frames: R.map(r => r && r.A && r.A.m) }) };
})();
