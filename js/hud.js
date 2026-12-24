// SwissGolf – HUD graphics: lie icons, flag / height-to-pin read-out, club icons and the club picker, analog clock to set the time
'use strict';

const HUD = (() => {
  const $h = id => document.getElementById(id);

  /* ---------- lie icons: a ball on the surface it lies on ---------- */
  const BALL = (cx, cy, r = 7) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#lieBallSh)"/>`;
  const blades = (col, n, h, seed, y0 = 48) => { let s = '', r = seed; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < n; i++) { const x = 2 + rnd() * 44, hh = h * (0.6 + 0.6 * rnd()), lean = (rnd() - 0.5) * 6; s += `<path d="M${x.toFixed(1)} ${y0} q${(lean / 2).toFixed(1)} ${(-hh / 2).toFixed(1)} ${lean.toFixed(1)} ${(-hh).toFixed(1)}" stroke="${col}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`; } return s; };
  const stripes = (a, b) => `<rect width="48" height="48" fill="${a}"/><path d="M-10 40 L40 -10 L52 -10 L2 40 Z M10 60 L60 10 L60 22 L22 60 Z" fill="${b}"/>`;
  const dots = (n, col, r, a, b) => [...Array(n)].map((_, i) => `<circle cx="${(i * a) % 46 + 1}" cy="${(i * b) % 46 + 1}" r="${r}" fill="${col}"/>`).join('');
  const LIE_ART = {
    tee: () => stripes('#6fbf45', '#80cc52') + `<path d="M22 30 h4 l-1 14 h-2 z" fill="#f4f4f4"/><rect x="19.5" y="28.5" width="9" height="2.2" rx="1" fill="#f4f4f4"/>` + BALL(24, 21),
    fairway: () => stripes('#6cb43f', '#7cc24a') + BALL(24, 27),
    fringe: () => `<rect width="48" height="48" fill="#5eae3f"/>` + BALL(24, 27),
    green: () => `<rect width="48" height="48" fill="#79c94f"/><ellipse cx="24" cy="36" rx="16" ry="4" fill="#6dbb45"/>` + BALL(24, 28),
    semi: () => `<rect width="48" height="48" fill="#5d9e37"/>` + blades('#77b84a', 26, 8, 3) + BALL(24, 29) + blades('#6aaa40', 14, 6, 7, 40),
    rough: () => `<rect width="48" height="48" fill="#4f8a2f"/>` + blades('#69a83f', 30, 14, 11) + BALL(24, 31) + blades('#5c9a36', 22, 12, 5, 44),
    deep: () => `<rect width="48" height="48" fill="#46782a"/>` + blades('#5e963a', 30, 20, 13) + BALL(24, 33) + blades('#538a32', 30, 18, 9, 46),
    woods: () => `<rect width="48" height="48" fill="#3b5e24"/><circle cx="12" cy="12" r="10" fill="#2f4e1c"/><circle cx="36" cy="10" r="12" fill="#2a4619"/>` + blades('#557d32', 20, 10, 17) + BALL(24, 32),
    bunker: () => `<rect width="48" height="48" fill="#e6d6ae"/><path d="M0 34 q12 -5 24 0 t24 0 v14 h-48z" fill="#d8c597"/>` + dots(18, '#c4ae7c', 0.8, 17, 29) + `<ellipse cx="24" cy="35" rx="9" ry="3" fill="#bca577"/>` + BALL(24, 30),
    water: () => `<rect width="48" height="48" fill="#3a7fae"/><path d="M0 22 q6 -4 12 0 t12 0 t12 0 t12 0 M0 32 q6 -4 12 0 t12 0 t12 0 t12 0" stroke="#8cc4e6" stroke-width="2" fill="none"/>`,
    path: () => `<rect width="48" height="48" fill="#a49a86"/>` + dots(20, '#8c836f', 1.2, 13, 31) + BALL(24, 27),
  };
  function lieKey(s) {
    return { [S_TEE]: 'tee', [S_FAIR]: 'fairway', [S_RANGE]: 'fairway', [S_FRINGE]: 'fringe', [S_GREEN]: 'green', [S_SEMI]: 'semi', [S_ROUGH]: 'rough', [S_DEEP]: 'deep',
      [S_FOREST]: 'woods', [S_BUNKER]: 'bunker', [S_WATER]: 'water', [S_PATH]: 'path', [S_ROAD]: 'path', [S_BUILDING]: 'path' }[s] || 'rough';
  }
  function lieIcon(s) {
    return `<svg viewBox="0 0 48 48"><defs><clipPath id="lieClip"><circle cx="24" cy="24" r="22"/></clipPath>
      <radialGradient id="lieBallSh" cx=".35" cy=".3" r=".8"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient></defs>
      <g clip-path="url(#lieClip)">${LIE_ART[lieKey(s)]()}</g><circle cx="24" cy="24" r="22" fill="none" stroke="#fff" stroke-width="2.5"/></svg>`;
  }

  /* ---------- club icons ---------- */
  const METAL = '<linearGradient id="cMetal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f6f8"/><stop offset=".55" stop-color="#aab0b8"/><stop offset="1" stop-color="#6d737b"/></linearGradient>';
  function clubKind(c) { return c.putter ? 'putter' : /^(DR|\dW)$/.test(c.id) ? 'wood' : /H$/.test(c.id) ? 'hybrid' : /^(PW|GW|SW|LW)$/.test(c.id) ? 'wedge' : 'iron'; }
  function clubIcon(c) {
    const k = clubKind(c); let head;
    if (k === 'wood') { const s = c.id === 'DR' ? 1 : 0.85; head = `<ellipse cx="${(18 - 2 * s).toFixed(1)}" cy="30" rx="${(11 * s).toFixed(1)}" ry="${(7 * s).toFixed(1)}" fill="#2b2f36" stroke="#8a9099" stroke-width="1.2"/><ellipse cx="${(15 - 2 * s).toFixed(1)}" cy="28" rx="${(5 * s).toFixed(1)}" ry="${(2.2 * s).toFixed(1)}" fill="#fff" opacity=".25"/>`; }
    else if (k === 'hybrid') head = `<path d="M8 30 q2 -7 13 -6 l4 1 q2 4 -1 7 q-9 4 -16 -2z" fill="#3a3f47" stroke="#8a9099" stroke-width="1.2"/>`;
    else if (k === 'wedge') head = `<path d="M9 21 L24 25 L24 33 Q14 36 8 31 Z" fill="url(#cMetal)" stroke="#5c6168" stroke-width="1"/><path d="M11 26.5 h11 M11 29 h11" stroke="#5c6168" stroke-width=".8"/>`;
    else if (k === 'putter') head = `<rect x="7" y="27" width="18" height="6" rx="2" fill="url(#cMetal)" stroke="#5c6168" stroke-width="1"/><path d="M16 27 v6" stroke="#fff" stroke-width="1"/>`;
    else head = `<path d="M8 25 L24 26 L24 33 Q14 35 7 32 Z" fill="url(#cMetal)" stroke="#5c6168" stroke-width="1"/><path d="M10 28 h12 M10 30.5 h12" stroke="#5c6168" stroke-width=".8"/>`;
    const shaft = '<path d="M33 3 L23 27" stroke="#c9ccd1" stroke-width="2.2" stroke-linecap="round"/><path d="M33 3 L31 8.5" stroke="#222" stroke-width="3.6" stroke-linecap="round"/>';
    return `<svg viewBox="0 0 40 40"><defs>${METAL}</defs>${shaft}${head}</svg>`;
  }
  const short = c => c.putter ? 'Pt' : c.id === 'DR' ? 'Dr' : c.id.replace(/^(\d)([IWH])$/, (m, n, t) => n + t.toLowerCase());

  // club button (bottom left in swing mode) + the picker it opens
  function renderBag(rec, sel, open, carryOf) {
    const c = CLUBS[sel], btn = $h('clubBtn'); if (!btn) return;
    btn.innerHTML = `<span class="cb-ico">${clubIcon(c)}<span class="cb-id">${short(c)}</span></span><span class="cb-txt"><b>${c.name}</b><span>${carryOf(sel) ? 'carry ' + carryOf(sel) : ''}${sel === rec ? ' <i>★</i>' : ''}</span></span>`;
    btn.onclick = ev => { ev.stopPropagation(); ui.toggleBag(); };
    const grid = $h('clubGrid');
    grid.innerHTML = CLUBS.map((k, i) => `<button class="ctile ${i === sel ? 'sel' : ''} ${i === rec ? 'rec' : ''}" data-i="${i}" title="${k.name}">${clubIcon(k)}<b>${short(k)}</b><span>${carryOf(i) || '&nbsp;'}</span>${i === rec ? '<i>★</i>' : ''}</button>`).join('');
    grid.querySelectorAll('.ctile').forEach(b => b.onclick = ev => { ev.stopPropagation(); selectClub(+b.dataset.i); ui.closeBag(); });
    $h('clubPop').classList.toggle('hidden', !open);
  }

  /* ---------- flag distance, height difference ball → hole, lie (every frame, DOM written only on change) ---------- */
  let last = '';
  function frame() {
    if (typeof game === 'undefined' || game.mode === 'intro' || typeof pin === 'undefined') return;
    mullFrame();
    const fl = vmode() === 'flight' && game.shot, bx = fl ? game.shot.x : game.ball.x, bz = fl ? game.shot.z : game.ball.z;
    const dh = Hw(pin.x, pin.z) - Hw(bx, bz), lie = fl ? null : (game.ballOnTee ? S_TEE : lieAt(bx, bz));
    const ad = Math.abs(dh), dir = ad < 0.3 ? 'flat' : dh > 0 ? 'up' : 'down';
    const sig = dir + ad.toFixed(1) + '|' + lie;
    if (sig === last) return; last = sig;
    const e = $h('hcElev'); if (!e) return;
    e.dataset.dir = dir; $h('elevTxt').textContent = dir === 'flat' ? 'level' : ad.toFixed(1) + ' m';
    e.title = dir === 'up' ? 'Uphill: the hole is higher than the ball' : dir === 'down' ? 'Downhill: the hole is lower than the ball' : 'Ball and hole at about the same height';
    if (lie !== null) { $h('lieIco').innerHTML = lieIcon(lie); $h('lie').textContent = SURF[lie].name; }
  }

  /* ---------- mulligan: for 5 s after the ball comes to rest the player may replay that shot without penalty ---------- */
  const MULL_S = 5;
  let mullUntil = 0;
  function offerMulligan() {
    const btn = $h('mullBtn'); if (!btn) return;
    mullUntil = performance.now() + MULL_S * 1000;
    btn.classList.remove('hidden');
    btn.querySelector('.mu-go').onclick = ev => { ev.stopPropagation(); if (typeof mulligan === 'function' && mulligan()) hideMull(); };
    // × – no mulligan wanted: play on at once (over Wi-Fi the turn passes to the next player)
    btn.querySelector('.mu-x').onclick = ev => { ev.stopPropagation(); game.mullSnap = null; hideMull(); if (game.mode === 'result') game.resultT = 9; };
  }
  function hideMull() { mullUntil = 0; const b = $h('mullBtn'); if (b) b.classList.add('hidden'); }
  function mullFrame() {
    if (!mullUntil) return;
    const left = mullUntil - performance.now(), m = game.mullSnap;
    if (left <= 0 || !m || CUR !== m.cur || !['result', 'walk'].includes(game.mode)) { hideMull(); return; }
    $h('mullBtn').style.setProperty('--left', (left / (MULL_S * 1000)).toFixed(3));
  }

  /* ---------- analog clock: click the clock in the HUD, drag the hands ---------- */
  let dragHand = null;
  const NUMS = [...Array(12)].map((_, i) => { const a = (i + 1) * Math.PI / 6; return `<text x="${(100 + Math.sin(a) * 72).toFixed(1)}" y="${(100 - Math.cos(a) * 72 + 6).toFixed(1)}">${i + 1}</text>`; }).join('');
  const TICKS = [...Array(60)].map((_, i) => { const a = i * Math.PI / 30, r1 = i % 5 ? 88 : 83; return `<line x1="${(100 + Math.sin(a) * r1).toFixed(1)}" y1="${(100 - Math.cos(a) * r1).toFixed(1)}" x2="${(100 + Math.sin(a) * 92).toFixed(1)}" y2="${(100 - Math.cos(a) * 92).toFixed(1)}" stroke-width="${i % 5 ? 1 : 2.6}"/>`; }).join('');
  function buildClock() {
    const pop = $h('clockPop'); if (!pop || pop.dataset.built) return; pop.dataset.built = 1;
    pop.innerHTML = `<svg id="dial" viewBox="0 0 200 200">
        <circle cx="100" cy="100" r="96" class="d-face"/><g class="d-ticks">${TICKS}</g><g class="d-nums">${NUMS}</g>
        <g id="dialIco" transform="translate(88 124) scale(.75)"></g>
        <g id="hHour" class="d-hand hh"><line x1="100" y1="112" x2="100" y2="54"/><circle cx="100" cy="54" r="9" class="d-grip"/></g>
        <g id="hMin" class="d-hand mh"><line x1="100" y1="114" x2="100" y2="26"/><circle cx="100" cy="26" r="8" class="d-grip"/></g>
        <circle cx="100" cy="100" r="5" fill="#ffd24a"/></svg>
      <div class="cp-row"><b id="cpTime"></b><div class="cp-ampm"><button data-pm="0">AM</button><button data-pm="1">PM</button></div></div>
      <div class="cp-hint">Drag the hands to set the time</div>
      <button id="cpDone" class="primary">Done</button>`;
    const svg = $h('dial');
    const ang = e => { const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 200 - 100, y = (e.clientY - r.top) / r.height * 200 - 100; return (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1; };
    const move = e => {
      if (!dragHand) return;
      const a = ang(e); let m = Math.floor(WEATHER.clock); const hr = Math.floor(m / 60), mi = m % 60;
      if (dragHand === 'min') {
        const nm = Math.round(a * 60) % 60; let h = hr;
        if (mi > 45 && nm < 15) h++; else if (mi < 15 && nm > 45) h--;     // passing 12 moves the hour on (or back)
        m = h * 60 + nm;
      } else m = ((hr >= 12 ? 12 : 0) + Math.round(a * 12) % 12) * 60 + mi;
      setClock(m); refresh();
    };
    const down = (h, e) => { dragHand = h; svg.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation(); move(e); };
    $h('hHour').addEventListener('pointerdown', e => down('hour', e));
    $h('hMin').addEventListener('pointerdown', e => down('min', e));
    svg.addEventListener('pointerdown', e => { if (!dragHand) down('min', e); });       // press anywhere on the face: the minute hand jumps there
    svg.addEventListener('pointermove', move);
    const up = () => { dragHand = null; }; svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    pop.querySelectorAll('.cp-ampm button').forEach(b => b.onclick = () => { setClock(Math.floor(WEATHER.clock) % 720 + (b.dataset.pm === '1' ? 720 : 0)); refresh(); });
    $h('cpDone').onclick = () => toggleClock(false);
    pop.addEventListener('pointerdown', e => e.stopPropagation());
  }
  function refresh() {
    const m = Math.floor(WEATHER.clock), mi = m % 60;
    $h('hHour').setAttribute('transform', `rotate(${((m / 60 % 12) * 30).toFixed(2)} 100 100)`);
    $h('hMin').setAttribute('transform', `rotate(${mi * 6} 100 100)`);
    $h('cpTime').textContent = fmtClock(m);
    $h('clockPop').querySelectorAll('.cp-ampm button').forEach(b => b.classList.toggle('on', (b.dataset.pm === '1') === (m >= 720)));
    $h('dialIco').innerHTML = CLOCK_ICONS[clockPhase()];
    $h('clockPop').dataset.phase = clockPhase();
  }
  function clockOpen() { const p = $h('clockPop'); return !!p && !p.classList.contains('hidden'); }
  function toggleClock(on) {
    on = on ?? !clockOpen(); buildClock();
    $h('clockPop').classList.toggle('hidden', !on); $h('clockBox').classList.toggle('open', on);
    if (on) { if (document.pointerLockElement) document.exitPointerLock(); refresh(); }
  }
  function init() {
    const b = $h('clockBox'); if (!b) return;
    b.title = 'Time of day – click to set the time (the clock runs in real time)';
    b.addEventListener('click', e => { e.stopPropagation(); toggleClock(); });
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', init); else init();
  return { lieIcon, clubIcon, renderBag, frame, toggleClock, clockOpen, offerMulligan, hideMull };
})();
