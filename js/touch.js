// SwissGolf – touch controls for tablets and phones (Settings → Touch controls; on by default on touch screens).
//  * walking: a joystick next to the map (ball in a circle) – push it the way you want to go, to the rim to run;
//    drag anywhere on the course to turn the golfer
//  * golf cart: the same joystick steers (up = gas, down = brake / reverse, sideways = steer); drag to look around
//  * the keys in the help bar at the bottom (Space, E, R, G, V …) can be tapped
// The keyboard keeps working alongside all of this.
'use strict';

const TOUCH = (() => {
  const joy = document.getElementById('joystick'), knob = document.getElementById('joyKnob');
  const st = { id: null, cx: 0, cy: 0, x: 0, y: 0 };      // x: right, y: forward (up), length <= 1
  const DEAD = 0.12;
  let drag = null, shown = false, lastMode = null, held = null;

  const on = () => document.body.classList.contains('touch');
  const reach = () => joy.clientWidth * 0.5 * 0.62;          // how far the ball travels from the centre
  function setKnob() { const r = reach(); knob.style.transform = `translate(-50%, -50%) translate(${(st.x * r).toFixed(1)}px, ${(-st.y * r).toFixed(1)}px)`; }
  function moveStick(e) {
    const r = reach() || 1; let dx = (e.clientX - st.cx) / r, dy = -(e.clientY - st.cy) / r;
    const L = Math.hypot(dx, dy); if (L > 1) { dx /= L; dy /= L; }
    st.x = dx; st.y = dy; setKnob();
  }
  function release(e) {
    if (e && e.pointerId !== st.id) return;
    st.id = null; st.x = st.y = 0; setKnob(); joy.classList.remove('active');
  }
  joy.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation(); if (typeof sfx !== 'undefined') sfx.init();
    if (st.id !== null) return;
    const b = joy.getBoundingClientRect(); st.id = e.pointerId; st.cx = b.left + b.width / 2; st.cy = b.top + b.height / 2;
    try { joy.setPointerCapture(e.pointerId); } catch (er) { }
    joy.classList.add('active'); moveStick(e);
  });
  joy.addEventListener('pointermove', e => { if (e.pointerId === st.id) moveStick(e); });
  joy.addEventListener('pointerup', release); joy.addEventListener('pointercancel', release); joy.addEventListener('lostpointercapture', release);
  joy.addEventListener('contextmenu', e => e.preventDefault());

  const active = () => st.id !== null && Math.hypot(st.x, st.y) > DEAD;
  // walking: forward/back speed (-0.6 … 1), turn rate (-1 … 1, + = left), run when pushed to the rim
  function walk() {
    if (!active()) return null;
    const L = Math.hypot(st.x, st.y), a = Math.atan2(st.x, st.y);      // a: 0 = straight ahead, + = right
    const m = clamp((L - DEAD) / (0.9 - DEAD), 0, 1);
    if (Math.abs(a) > 2.2) return { turn: 0, mv: -0.6 * m, run: false };      // pulled back: step backwards
    return { turn: clamp(-a / (Math.PI / 2), -1, 1), mv: m * Math.max(0.3, Math.cos(a)), run: L > 0.96 && Math.abs(a) < 0.7 };
  }
  // cart: throttle (-1 … 1) and steering (-1 … 1, + = left)
  function cart() {
    if (!active()) return null;
    const dz = v => Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD);
    return { thr: dz(st.y), steer: -dz(st.x) };
  }

  // drag on the course: turn the golfer (walking) or look around (cart; the mouse already does that in cart.js)
  canvas.addEventListener('pointerdown', e => {
    if (!on() || drag || !(game.mode === 'walk' || (game.mode === 'cart' && e.pointerType !== 'mouse'))) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch (er) { }
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    if (game.mode === 'walk' && !(game.rakeT > 0) && !REPAIR.busy()) game.yaw -= dx * 0.006;
    else if (game.mode === 'cart') {
      let l = (CART.look || 0) + dx * 0.0045;
      CART.look = ((l + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      CART.lookPitch = clamp((CART.lookPitch || 0) + dy * 0.0045, -1.0, 1.0);
    }
  });
  const endDrag = e => { if (drag && e.pointerId === drag.id) drag = null; };
  canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);

  // help bar: tap (and hold) a key
  const CODES = { SPACE: 'Space', E: 'KeyE', R: 'KeyR', G: 'KeyG', V: 'KeyV', C: 'KeyC', J: 'KeyJ', T: 'KeyT' };
  const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, key: code === 'Space' ? ' ' : code.slice(-1).toLowerCase(), bubbles: true }));
  function tapCode(k) { return CODES[k] || null; }
  function letGo(e) { if (held && (!e || e.pointerId === held.id)) { key('keyup', held.code); held.el.classList.remove('press'); held = null; } }
  $('actionBar').addEventListener('pointerdown', e => {
    if (!on()) return;
    const a = e.target.closest('.act[data-key]'); if (!a) return;
    e.preventDefault(); e.stopPropagation(); letGo(); if (typeof sfx !== 'undefined') sfx.init();
    held = { id: e.pointerId, code: a.dataset.key, el: a }; a.classList.add('press');
    key('keydown', held.code);
  });
  addEventListener('pointerup', letGo); addEventListener('pointercancel', letGo);

  // help-bar items for touch: the joystick instead of the arrow keys, a finger instead of the mouse
  function mapItems(items) {
    if (!on() || !items) return items;
    const out = [];
    for (const [k, t] of items) {
      if (k === 'SHIFT') continue;                                                    // running: push the joystick to the rim
      if (k === 'ARROWS' && t === 'Walk') { out.push(['STICK', 'Walk – push to the rim to run'], ['SWIPE', 'Drag to turn']); continue; }
      out.push([k === 'ARROWS' ? 'STICK' : k === 'DRAG' ? 'SWIPE' : k, t]);
    }
    return out;
  }

  // show the joystick while walking or driving
  function tick() {
    requestAnimationFrame(tick);
    const m = typeof game !== 'undefined' ? game.mode : 'intro';
    const vis = on() && (m === 'walk' || m === 'cart') && !document.body.classList.contains('scenic');
    if (m !== lastMode) { release(); lastMode = m; }
    if (vis !== shown) { shown = vis; joy.classList.toggle('hidden', !vis); if (!vis) release(); }
    joy.classList.toggle('cart', m === 'cart');
  }
  requestAnimationFrame(tick);
  addEventListener('blur', () => { release(); letGo(); drag = null; });
  addEventListener('touchcfg', () => { release(); drag = null; });
  return { on, walk, cart, mapItems, tapCode, stickHeld: () => st.id !== null };
})();
