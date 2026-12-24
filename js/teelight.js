// SwissGolf – the way to the next tee: after a hole a tall yellow light stands on the tee you play from next. It can be seen from
// far away, over the trees and (faintly) through them, but not through carts and golfers, fades out when you get there and is gone once you have teed off.
//
// Nothing has to be switched on or off: whether it is lit follows from the round (own ball not played yet, a hole finished before,
// still away from the tee), so it is also right after loading a saved round, and for every player of a Wi-Fi round on his own.
'use strict';

const TEELIGHT = (() => {
  const H = 75, NEAR = 11, FAR = 24;                       // height (more from far away); distance from the camera where it is gone / fully lit
  let beam = null, ghost = null, pool = null, at = '', k = 0, next = 0;
  const U = { uK: { value: 0 }, uT: { value: 0 }, uBase: { value: new THREE.Vector3() } };

  // a strip that always faces the viewer (whichever camera draws it) and never gets thinner than a few pixels
  const VERT = `
    uniform vec3 uBase; varying vec2 vP; varying float vUp, vFar;
    void main() {
      vec3 to = uBase - cameraPosition; float d = max(length(to.xz), 0.1);
      vec3 side = vec3(-to.z, 0.0, to.x) / d;
      vec3 w = uBase + side * position.x * max(1.5, d * 0.02) + vec3(0.0, position.y * max(${H.toFixed(1)}, d * 0.35), 0.0);
      vFar = smoothstep(80.0, 250.0, d); vP = position.xy; vUp = (w.y - cameraPosition.y) / d;
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
    }`;
  // colours go to the screen as they are (no tone mapping, no fog): the same bright yellow by day and by night
  const FRAG = `
    uniform float uK, uT, uSeen; varying vec2 vP; varying float vUp, vFar;
    void main() {
      float x = abs(vP.x), core = 1.0 - smoothstep(0.10, 0.30, x), glow = pow(max(1.0 - x, 0.0), 2.2);
      float run = 0.5 + 0.5 * sin(vP.y * 34.0 - uT * 3.2);                      // soft waves of light going up
      float a = max(core * 0.95, glow * (0.50 + 0.14 * run)) * (1.0 - smoothstep(0.55, 1.0, vP.y));
      if (uSeen < 1.0) a *= mix(uSeen, 0.75, vFar) * smoothstep(0.0, mix(0.12, 0.03, vFar), vUp - mix(0.03, 0.0, vFar));   // behind something: faint, and not across the golfer
      vec3 c = mix(vec3(1.0, 0.80, 0.0), vec3(1.0, 0.95, 0.42), core * (0.75 + 0.25 * run));
      gl_FragColor = vec4(c, a * uK);
    }`;
  const POOL = `
    uniform float uK, uT; varying vec2 vP;
    void main() {
      float r = length(vP), ring = fract(uT * 0.35);
      float a = 0.55 * pow(max(1.0 - r, 0.0), 1.3) + 0.5 * (1.0 - smoothstep(0.0, 0.10, abs(r - ring))) * (1.0 - ring);
      gl_FragColor = vec4(1.0, 0.84, 0.08, a * uK);
    }`;

  function build() {
    const mat = (o, uniforms, fragmentShader, vertexShader) => new THREE.ShaderMaterial(Object.assign({ uniforms: Object.assign({}, U, uniforms), vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide }, o));
    const strip = new THREE.PlaneGeometry(2, 1, 1, 1); strip.translate(0, 0.5, 0);
    beam = new THREE.Mesh(strip, mat({}, { uSeen: { value: 1 } }, FRAG, VERT));
    ghost = new THREE.Mesh(strip, mat({ depthFunc: THREE.GreaterDepth, stencilWrite: true, stencilFunc: THREE.NotEqualStencilFunc, stencilRef: 1 }, { uSeen: { value: 0.45 } }, FRAG, VERT));
    const disc = new THREE.RingGeometry(0.01, 1, 40, 6); disc.rotateX(-Math.PI / 2);
    pool = new THREE.Mesh(disc, mat({ polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }, {}, POOL,
      'varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'));
    for (const m of [ghost, beam, pool]) { m.frustumCulled = false; m.visible = false; scene.add(m); }
  }
  // carts and golfers hide the light completely: they mark their pixels in the stencil buffer, and the faint light is left out there
  function solid(o) {
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && !m.stencilWrite && !(m.transparent && m.opacity < 0.9))
      Object.assign(m, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
  }
  function hideBehind(dt) {
    for (const c of CARTS) if (c.mirror) solid(c.mirror);                      // (its material changes when the cart reverses)
    if ((next -= dt) > 0) return; next = 0.5;
    for (const g of [...CARTS.map(c => c.group), ...PLAYERS.map(p => p.fig.root)]) if (g) g.traverse(o => { if (o.isMesh) solid(o); });
  }
  // stand it on a tee; the pool of light lies on the ground
  function place(x, z) {
    const y = Hw(x, z), R = 3.2, p = pool.geometry.attributes.position, uv = pool.geometry.attributes.uv;
    U.uBase.value.set(x, y, z); for (const m of [beam, ghost, pool]) m.position.set(x, y, z);     // (the strips use uBase; their position is for the drawing order: before the windscreen of a cart)
    for (let i = 0; i < p.count; i++) { const u = (uv.getX(i) * 2 - 1) * R, v = (uv.getY(i) * 2 - 1) * R; p.setXYZ(i, u, Hw(x + u, z + v) - y + 0.03, v); }
    p.needsUpdate = true;
  }
  const wanted = () => PLAYERS.length > 0 && game.ballOnTee && !PLAYERS[CUR].holed && !game.practice && (vmode() === 'walk' || vmode() === 'cart')
    && Object.keys(PLAYERS[CUR].scores).length > 0 && !document.body.classList.contains('scenic');

  // every frame, after updateBeacons()
  function update(dt) {
    const on = wanted(); let to = 0;
    if (on) {
      if (!beam) build();
      const b = game.ball, key = b.x.toFixed(2) + ',' + b.z.toFixed(2);
      if (key !== at) { at = key; k = 0; place(b.x, b.z); }                    // (another hole, or another player's tee)
      to = smoothstep(NEAR, FAR, Math.hypot(camera.position.x - b.x, camera.position.z - b.z));
    }
    if (!beam) return;
    k += (to - k) * (1 - Math.exp(-dt * 4)); if (!on || (to === 0 && k < 0.01)) k = 0;
    U.uK.value = k; U.uT.value += dt;
    beam.visible = ghost.visible = pool.visible = k > 0;
    if (k > 0) hideBehind(dt);
    if (k > 0.4) PLAYERS[CUR].beacon.visible = false;                          // the thin beam over the ball would stand in the middle of it
  }
  return { update, lit: () => k };
})();
