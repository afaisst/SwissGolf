// SwissGolf – W: wave, D: duck. Walking, swimming (waving only), sitting on a bench or in a cart, and also while watching
// somebody else play over Wi-Fi. A tap makes the move once; holding the key keeps the arm up / the head down.
//
// Three numbers in the pose say it all: hi (0…1, arm raised), hiT (seconds, swings the hand) and duck (0…1).
// PEOPLE.update() draws them; over Wi-Fi they are part of the picture every player sends of himself (netgame.js).
'use strict';

const MOVES = (() => {
  const WAVE_T = 2.4, DUCK_T = 0.9, UP = 4.5, DOWN = 6;     // seconds a tap lasts; how fast the arm and the body move (1/s)
  let who = null, wave = 0, duck = 0, holdW = false, holdD = false;

  // the golfer we steer; watching over Wi-Fi: our own one, who stands there meanwhile
  function mine() {
    if (!PLAYERS.length) return null;
    if (game.mode === 'watch') return NETG.turn() === NETG.me() ? null : PLAYERS[NETG.me()] || null;
    return game.mode === 'walk' || game.mode === 'cart' ? PLAYERS[CUR] : null;
  }
  const busy = () => DROP.busy() || REPAIR.busy() || (game.mode === 'walk' && (game.rake >= 0 || !!game.carry));

  // W or D: true if the key was for us
  function key(e) {
    const w = e.code === 'KeyW'; if (!w && e.code !== 'KeyD') return false;
    if (e.metaKey || e.ctrlKey || e.altKey || !mine()) return true;       // (a shortcut of the browser)
    if (busy()) { showMsg(`Put the ${game.rake >= 0 ? 'rake' : 'balls'} down first<small>press E</small>`, 1.4); return true; }
    if (w) { wave = WAVE_T; holdW = true; } else if (!game.swimming) { duck = DUCK_T; holdD = true; }
    if (!mine().fig.root.visible && !(game.swimming && !w)) showMsg(w ? 'You wave' : 'You duck', 1);       // looking through the golfer's own eyes
    return true;
  }

  function clear(p) { p.pose.hi = p.pose.hiT = p.pose.duck = 0; }
  const redraw = p => { if (p !== PLAYERS[CUR] && !p.inCart) updateGolfer(p.fig, p.pose, p.club); };        // (nobody else draws a golfer who just stands there)
  // every frame, before the golfers are drawn and sent
  function update(dt) {
    const p = mine();
    if (p !== who) {
      if (who && PLAYERS.includes(who) && (who.pose.hi || who.pose.duck)) { clear(who); redraw(who); }
      who = p; wave = duck = 0; holdW = holdD = false;
    }
    if (!p) return;
    if (busy()) { wave = duck = 0; holdW = holdD = false; }
    if (game.swimming && game.mode === 'walk') { duck = 0; holdD = false; }
    if (!keys.KeyW) holdW = false; if (!keys.KeyD) holdD = false;
    wave = Math.max(0, wave - dt); duck = Math.max(0, duck - dt);
    const s = p.pose, was = s.hi || s.duck, to = (v, on, k) => clamp((v || 0) + (on ? dt : -dt) * k, 0, 1);
    s.hi = to(s.hi, wave > 0 || holdW, UP); s.hiT = s.hi > 0 ? (s.hiT || 0) + dt : 0;
    s.duck = to(s.duck, duck > 0 || holdD, DOWN);
    if (was || s.hi || s.duck) redraw(p);
  }

  return { key, update, low: () => holdD || duck > 0 };
})();
