// SwissGolf – Golf cart (electric, silent): model, driving physics, first-/third-person camera
'use strict';

// One object per cart; CART is the cart the active player uses (swapped by players.js)
function newCart(idx = 0, bags = 1, num = idx + 1) {
  return {
    idx, bags, num, occ: [], group: null, wheels: [], frontPivots: [], steeringWheel: null,
    x: 0, z: 0, yaw: 0, speed: 0, steer: 0, pitch: 0, roll: 0, y: 0,
    view: 'first', // 'first' | 'third'
    WHEELBASE: 1.65, TRACK: 1.1, MAX_FWD: 7.0, MAX_REV: 2.8, WHEEL_R: 0.24, HALF_LEN: 1.35,
    PARK: { x: -2.5, s: -4, yaw: 0 },
    SEAT: new THREE.Vector3(-0.27, 1.58, 0.32), // driver eye position (cart-local; forward = -Z)
    head: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, pitch: 0, roll: 0, aLon: 0, aLat: 0, t: 0 },
    damage: 0, broken: false, flooded: false, smokeT: 0, trackAcc: 0,   // crashes dent the cart; too many (or deep water) and it breaks down
  };
}
let CARTS = [newCart(0, 1)], CART = CARTS[0], CART_MODEL = null;

// ---------- 3D model (models/golfcart/cart_model.js, built by tools/build_cart.py) ----------
// "Golf Cart (various)" by Ian Gibb, CC-BY-4.0 – the variant with one golf bag
async function loadCartModel() {
  const m = SWISSGOLF.models && SWISSGOLF.models.golfcart;
  if (!m || typeof DecompressionStream === 'undefined') return;
  try {
    const raw = await inflateB64(m.data), buf = raw instanceof ArrayBuffer ? raw : raw.buffer;
    let nv = 0, nt = 0; for (const p of m.parts) { nv += p.nv; nt += p.nt; }
    const pos = new Uint16Array(buf, 0, nv * 3), idx = new Uint16Array(buf, nv * 6, nt * 3), nrm = new Int8Array(buf, nv * 6 + nt * 6, nv * 3);
    let ov = 0, ot = 0;
    const parts = m.parts.map(p => {
      const P = new Float32Array(p.nv * 3), N = new Float32Array(p.nv * 3);
      for (let i = 0; i < p.nv * 3; i++) { const k = i % 3; P[i] = m.lo[k] + pos[ov * 3 + i] / 65535 * m.span[k]; N[i] = nrm[ov * 3 + i] / 127; }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      geo.setIndex(new THREE.BufferAttribute(idx.slice(ot * 3, (ot + p.nt) * 3), 1));
      geo.computeBoundingSphere();
      ov += p.nv; ot += p.nt;
      return Object.assign({ geo }, p);
    });
    CART_MODEL = Object.assign({}, m, { parts, data: null });
  } catch (e) { console.warn('golf cart model failed to load – using the simple cart', e); }
}

function buildCart() { setupCarts([1]); }
// bags[i] = number of golf bags on cart i (1 or 2 – two players share a cart)
function setupCarts(bags, nums) {
  for (const c of CARTS) if (c.group) { scene.remove(c.group); c.group.traverse(o => { if (o.isMesh && o.userData.own) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } if (o.isMesh && o.userData.dentGeo) o.geometry.dispose(); }); clearSmoke(c); }
  clearTracks();
  CARTS = bags.map((b, i) => newCart(i, b, nums ? nums[i] : i + 1));
  for (const c of CARTS) { CART = c; if (CART_MODEL) buildCartModel(); else buildCartSimple(); addCartNumbers(c); scene.add(c.group); }
  CART = CARTS[0];
  resetCarts();
}

function buildCartModel() {
  const m = CART_MODEL, g = new THREE.Group();
  const mats = {};
  // golf bag in white / black (the model ships it in pink / magenta / green)
  const BAG_COLOURS = { 'colour 2': [0.78, 0.78, 0.76], 'colour 3': [0.012, 0.012, 0.012], 'Bag Colour': [0.012, 0.012, 0.012], golf_bag: [0.42, 0.42, 0.42] };
  for (const p of m.parts) if (BAG_COLOURS[p.name]) p.color = BAG_COLOURS[p.name];
  const SWISS_RED = new THREE.Color(0xd52b1e).convertSRGBToLinear();   // painted body in Swiss red
  for (const p of m.parts) if (p.name === 'Material') p.color = [SWISS_RED.r, SWISS_RED.g, SWISS_RED.b];
  const matFor = p => {
    const key = p.color.join() + '|' + p.rough;
    if (!mats[key]) {
      const c = p.color.map(v => Math.max(v, 0.012)); // nothing is pitch black in daylight
      mats[key] = new THREE.MeshStandardMaterial({ roughness: p.name === 'Tire' ? 0.92 : Math.min(p.rough, 0.85), metalness: p.name.includes('Metal') || p.name.includes('metal') ? 0.6 : 0, side: THREE.DoubleSide });
      mats[key].color.setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace);
      if (p.name === 'Material') { mats[key].roughness = 0.35; CART.paintMat = mats[key]; } // glossy painted body
    }
    return mats[key];
  };
  const mesh = p => { const o = new THREE.Mesh(p.geo, matFor(p)); o.castShadow = true; o.receiveShadow = true; return o; };
  // wheels: pivot (steering, front only) -> spinning group
  const wg = m.wheels.map(w => {
    const pivot = new THREE.Group(); pivot.position.fromArray(w.c); g.add(pivot);
    const spin = new THREE.Group(); pivot.add(spin);
    CART.wheels.push(spin); if (w.front) CART.frontPivots.push(pivot);
    return spin;
  });
  // steering wheel: pivot whose local Y is the steering column axis
  const st = m.steer, sw = new THREE.Group(); sw.position.fromArray(st.c);
  sw.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().fromArray(st.axis).normalize());
  const swSpin = new THREE.Group(); sw.add(swSpin); g.add(sw);
  const inv = sw.quaternion.clone().invert();
  const bagGroup = 'bag' + Math.min(2, Math.max(1, CART.bags));
  for (const p of m.parts) {
    if (p.group === 'body' || p.group === bagGroup) g.add(mesh(p));
    else if (p.group.startsWith('bag')) continue;
    else if (p.group === 'steer') { if (!p.steerReady) { p.geo.applyQuaternion(inv); p.steerReady = true; } swSpin.add(mesh(p)); }
    else wg[+p.group.slice(5)].add(mesh(p));
  }
  CART.steeringWheel = swSpin;
  addSwissCross(g);
  // windscreen (the model has a frame but no glass)
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.72), new THREE.MeshStandardMaterial({ color: 0xd8ecff, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false }));
  ws.position.set(0, m.wsY || 1.25, m.wsZ || -0.66); ws.rotation.x = 0.06; ws.renderOrder = 2; g.add(ws);
  CART.windscreen = ws;
  CART.mirror = addMirror(g, (m.wsY || 1.25) + 0.25, (m.wsZ || -0.66) + 0.05);
  const fw = m.wheels.filter(w => w.front), bw = m.wheels.filter(w => !w.front);
  CART.WHEELBASE = Math.abs(bw[0].c[2] - fw[0].c[2]);
  CART.TRACK = Math.abs(fw[1].c[0] - fw[0].c[0]);
  CART.WHEEL_R = m.wheelRadius;
  CART.HALF_LEN = m.size[2] / 2;
  CART.SEAT.set(st.c[0], 1.36, 0.38);
  CART.group = g;
}

// white Swiss cross on the front cowl: find the cowl surface by casting a ray at it from the front
function addSwissCross(g) {
  g.updateMatrixWorld(true);
  const body = g.children.filter(o => o.isMesh && o.material === CART.paintMat);
  const ray = new THREE.Raycaster();
  const hits = [];                                           // scan up the nose; keep hits on the forward-facing panel
  for (let y = 0.3; y <= 0.9; y += 0.01) {
    ray.set(new THREE.Vector3(0, y, -4), new THREE.Vector3(0, 0, 1));
    const h = ray.intersectObjects(body, false)[0];
    if (!h || !h.face) continue;
    const nn = h.face.normal.clone().transformDirection(h.object.matrixWorld);
    if (Math.abs(nn.z) > 0.6) hits.push({ h, n: nn.z > 0 ? nn.negate() : nn });
  }
  if (!hits.length) return;
  const zFront = Math.min(...hits.map(o => o.h.point.z));
  const front = hits.filter(o => o.h.point.z < zFront + 0.08);   // the nose panel, not the body behind the bumper
  const { h: hit, n } = front[front.length >> 1];           // middle of the front panel
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x3a3a3a, roughness: 0.35, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const cross = new THREE.Group();
  const L = 0.16, a = L * 6 / 20;                           // Swiss cross: arms 6 wide, 20 across
  for (const [w, h] of [[L, a], [a, L]]) cross.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat));
  cross.position.copy(hit.point).addScaledVector(n, 0.006); cross.position.y += 0.012;
  cross.lookAt(cross.position.clone().add(n));               // plane faces along the surface normal
  g.add(cross);
  CART.swissCross = cross;
}

// cart numbers: white discs with a black number – one on each side, two on the back next to the bag holder
function numberTexture(n) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill();
  g.lineWidth = 6; g.strokeStyle = '#1b1b1b'; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke();
  g.fillStyle = '#1b1b1b'; g.font = '900 82px "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function addCartNumbers(c) {
  const g = c.group; if (!g || !c.paintMat) return;
  g.updateMatrixWorld(true);
  const body = g.children.filter(o => o.isMesh && o.material === c.paintMat), ray = new THREE.Raycaster();
  const mat = new THREE.MeshStandardMaterial({ map: numberTexture(c.num), transparent: true, roughness: 0.4, emissive: 0x2a2a2a, emissiveMap: null, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  // cast rays along `dir` from points along y; keep hits on panels facing back along the ray, on the outermost surface
  const scan = (ox, oz, dir, axis) => {
    const hits = [];
    for (let y = 0.3; y <= 0.95; y += 0.01) {
      ray.set(new THREE.Vector3(ox, y, oz), dir);
      const h = ray.intersectObjects(body, false)[0]; if (!h || !h.face) continue;
      const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
      if (n.dot(dir) < -0.6) hits.push({ h, n });
    }
    if (!hits.length) return null;
    const outer = axis === 'x' ? (dir.x < 0 ? Math.max(...hits.map(o => o.h.point.x)) : Math.min(...hits.map(o => o.h.point.x))) : Math.max(...hits.map(o => o.h.point.z));
    const ok = hits.filter(o => Math.abs((axis === 'x' ? o.h.point.x : o.h.point.z) - outer) < 0.06);
    return ok[ok.length >> 1];
  };
  const put = (hit, size) => {
    if (!hit) return;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat); m.userData.own = true;
    m.position.copy(hit.h.point).addScaledVector(hit.n, 0.006);
    m.lookAt(m.position.clone().add(hit.n)); g.add(m);
  };
  put(scan(4, 0.62, new THREE.Vector3(-1, 0, 0), 'x'), 0.2);      // right side, rear body
  put(scan(-4, 0.62, new THREE.Vector3(1, 0, 0), 'x'), 0.2);      // left side
  put(scan(0.36, 4, new THREE.Vector3(0, 0, -1), 'z'), 0.14);     // back, right of the bag holder
  put(scan(-0.36, 4, new THREE.Vector3(0, 0, -1), 'z'), 0.14);    // back, left
}

function buildCartSimple() {
  const g = new THREE.Group();
  const M = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.55 }, o));
  const white = M(0xf4f4f2), red = M(0xc8102e), dark = M(0x222428, { roughness: 0.8 }), seatM = M(0xd8c7a4, { roughness: 0.9 }),
    metal = M(0x9aa0a6, { metalness: 0.8, roughness: 0.3 }), tire = M(0x151515, { roughness: 0.95 });
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  // chassis & body
  box(1.2, 0.18, 2.35, dark, 0, 0.36, 0);            // floor pan
  box(1.22, 0.32, 0.75, white, 0, 0.6, 0.78);         // rear body under the seat
  box(1.18, 0.5, 0.62, red, 0, 0.66, -0.9);           // front cowl (Swiss red)
  box(1.0, 0.22, 0.4, white, 0, 0.98, -0.95);         // dashboard
  { // white cross on the cowl
    const wm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const c1 = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.07), wm), c2 = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.22), wm);
    for (const c of [c1, c2]) { c.position.set(0, 0.7, -1.215); c.rotation.y = Math.PI; g.add(c); }
  }
  box(1.02, 0.14, 0.5, seatM, 0, 0.84, 0.32);         // seat cushion
  box(1.02, 0.5, 0.1, seatM, 0, 1.12, 0.6);           // backrest
  box(1.22, 0.08, 0.5, metal, 0, 0.8, 1.32);          // bag rack
  // roof on four posts
  for (const [x, z] of [[-0.56, -0.62], [0.56, -0.62], [-0.56, 0.62], [0.56, 0.62]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.3, 8), metal); p.position.set(x, 1.55, z); p.castShadow = true; g.add(p);
  }
  box(1.3, 0.06, 1.75, white, 0, 2.21, 0.05);
  // windshield
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.95), new THREE.MeshStandardMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.18, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false }));
  ws.position.set(0, 1.62, -0.66); ws.rotation.x = 0.08; g.add(ws);
  CART.mirror = addMirror(g, 1.97, -0.6);
  // steering column + wheel (driver on the left)
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.43, 8), dark); col.position.set(-0.27, 1.11, -0.56); col.rotation.x = 0.72; g.add(col);
  const sw = new THREE.Group(); sw.position.set(-0.27, 1.27, -0.42); sw.rotation.x = 0.95; g.add(sw); // wheel faces the driver; it spins about its local Y axis
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 8, 24), dark); rim.rotation.x = Math.PI / 2; sw.add(rim);
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.015, 0.03), dark); sw.add(spoke);
  CART.steeringWheel = sw;
  // golf bag with clubs on the back
  const bag = new THREE.Group(); bag.position.set(0, 0.85, 1.38); bag.rotation.x = -0.25; g.add(bag);
  const bagBody = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.85, 14), red); bagBody.position.y = 0.42; bagBody.castShadow = true; bag.add(bagBody);
  for (let i = 0; i < 7; i++) {
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.35, 5), metal); const a = i / 7 * Math.PI * 2;
    sh.position.set(Math.cos(a) * 0.07, 0.98, Math.sin(a) * 0.07); bag.add(sh);
    const hd = new THREE.Mesh(new THREE.SphereGeometry(i < 3 ? 0.05 : 0.03, 8, 6), i < 3 ? dark : metal); hd.position.set(Math.cos(a) * 0.07, 1.17, Math.sin(a) * 0.07); bag.add(hd);
  }
  // wheels
  const wg = new THREE.CylinderGeometry(0.24, 0.24, 0.17, 18); wg.rotateZ(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.12, 0.12, 0.18, 12); hub.rotateZ(Math.PI / 2);
  for (const [x, z, front] of [[-0.6, -0.82, 1], [0.6, -0.82, 1], [-0.6, 0.83, 0], [0.6, 0.83, 0]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.24, z); g.add(pivot);
    const w = new THREE.Group(); pivot.add(w);
    const t = new THREE.Mesh(wg, tire); t.castShadow = true; w.add(t);
    const h = new THREE.Mesh(hub, metal); w.add(h);
    CART.wheels.push(w); if (front) CART.frontPivots.push(pivot);
  }
  CART.group = g;
}

// ---------- rear-view mirror ----------
// A small mirror hangs from the roof above the windscreen. In the first-person view a second camera looks backwards
// from the driver's head and paints its picture (flipped left / right, like a mirror) onto the glass.
// That draws the course a second time, so it only happens while the cart rolls backwards (and a moment longer, so the
// picture does not flicker when shunting); otherwise the glass is plain grey.
const MIRROR = { rt: null, cam: null, mat: null, cart: null, n: 0, until: 0, REV: -0.15, LINGER: 1200 };   // m/s, ms
function mirrorOff() {
  if (MIRROR.cart && MIRROR.cart.mirror) MIRROR.cart.mirror.material = MIRROR.cart.mirror.userData.plain;
  MIRROR.cart = null; MIRROR.until = 0;
}
function addMirror(g, y, z) {
  const m = new THREE.Group(); m.position.set(0, y, z);
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.55 });
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.22, 6), dark); stalk.position.y = 0.13; m.add(stalk);
  const tilt = new THREE.Group(); tilt.rotation.set(0.14, -0.14, 0); m.add(tilt);     // turned a little down and towards the driver (left)
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.1, 0.035), dark); tilt.add(housing);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.082), new THREE.MeshBasicMaterial({ color: 0x7d8790 }));
  glass.position.z = 0.0181; glass.userData.plain = glass.material; tilt.add(glass);
  g.add(m); return glass;
}
function renderMirror() {
  const c = CART;
  if (!c || !c.mirror || !c.group || game.mode !== 'cart' || c.view !== 'first' || document.body.classList.contains('scenic')) { mirrorOff(); return; }
  if (MIRROR.cart && MIRROR.cart !== c) mirrorOff();                      // the active player changed carts
  const now = performance.now();
  if (c.speed < MIRROR.REV) MIRROR.until = now + MIRROR.LINGER;
  if (now >= MIRROR.until) { mirrorOff(); return; }
  if (!MIRROR.rt) {
    MIRROR.rt = new THREE.WebGLRenderTarget(448, 120);
    MIRROR.cam = new THREE.PerspectiveCamera(22, 448 / 120, 1.0, 4000);   // near plane 1 m: no view of the back of one's own head
    MIRROR.cam.layers.set(0); MIRROR.cam.layers.enable(1);                // the cheap trees, like the ball cam
    const t = MIRROR.rt.texture; t.repeat.x = -1; t.offset.x = 1;         // mirrored left / right
    MIRROR.mat = new THREE.MeshBasicMaterial({ map: t });
  }
  if (MIRROR.cart !== c) { c.mirror.material = MIRROR.mat; MIRROR.cart = c; MIRROR.n = 0; }   // switched on: draw at once, no old picture
  if (MIRROR.n++ % 2) return;                                             // every other frame is plenty
  const cam = MIRROR.cam;
  c.group.updateMatrixWorld();
  cam.position.set(c.SEAT.x * 0.5, c.SEAT.y + 0.12, c.SEAT.z).applyMatrix4(c.group.matrixWorld);
  cam.quaternion.copy(c.group.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.04, Math.PI, 0, 'YXZ')));
  const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(MIRROR.rt); renderer.render(scene, cam); renderer.setRenderTarget(null);
  renderer.shadowMap.autoUpdate = auto;
}

function findCartPark(tee = 'white') {
  // park on a cart path / track near the white tee, facing along it; widen the search if there is none,
  // and as a last resort park on the grass beside the tee – the cart must always be somewhere sensible
  const t = COURSE.teeSpots[tee] || COURSE.teeSpots.white || Object.values(COURSE.teeSpots)[0]; if (!t) return;
  const ok = (x, s) => x > X0 + 6 && x < X1 - 6 && s > S0 + 6 && s < S1 - 6 && teeDist(x, s) > 2 && greenDist(x, s) > 4 && waterDist(x, s) > 2.5
    && !buildingAt(x, s) && !HOUSES.shelterAt(x, s, 1) && !cartBlocked(x, -s, CART, true) && !isRail(x, s);
  const yawH = yawTo(t.x, -t.s, pin ? pin.x : t.x, pin ? pin.z : -t.s - 1);
  const hx = -Math.sin(yawH), hs = Math.cos(yawH);                  // direction tee -> hole (course frame)
  // where is a spot relative to the line of play? beside the tee is best: visible from the tee, never in the way
  const where = (x, s, d) => { const c = ((x - t.x) * hx + (s - t.s) * hs) / Math.max(d, 1e-6); return c > 0.82 ? 25 : c < -0.5 ? 12 : c < 0 ? 6 : 0; };   // ahead-beside (35–90°) is best: in view, not in the way
  const cands = (lo, hi, grass) => {
    const out = [];
    if (!grass) {
      for (const f of FEAT.paths.concat(FEAT.roads)) for (let i = 0; i < f.pts.length - 1; i++) {
        const a = f.pts[i], b = f.pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let d = 0; d <= L; d += 1) {
          const x = lerp(a[0], b[0], d / L), s = lerp(a[1], b[1], d / L), dist = Math.hypot(x - t.x, s - t.s);
          if (dist < lo || dist > hi || !ok(x, s)) continue;
          let dx = b[0] - a[0], ds = b[1] - a[1]; if (dx * hx + ds * hs < 0) { dx = -dx; ds = -ds; }   // point it towards the hole
          out.push({ x, s, yaw: Math.atan2(-dx, ds), score: dist + where(x, s, dist) });
        }
      }
    } else {
      for (let r = lo; r <= hi; r += 2) for (let a = 0; a < 6.283; a += 0.25) {
        const x = t.x + Math.cos(a) * r, s = t.s + Math.sin(a) * r;
        if (!ok(x, s) || isOB(x, s) || bunkerDist(x, s) < 2 || fairwayDist(x, s) < 1 || walkBlockedByTree(x, -s)) continue;
        out.push({ x, s, yaw: yawH, score: r * 1.4 + where(x, s, r) });
      }
    }
    return out;
  };
  const best = list => list.reduce((m, c) => !m || c.score < m.score ? c : m, null);
  // close to the tee first (a path within 20 m or the grass beside the tee), else further away
  CART.PARK = best(cands(6, 20, false).concat(cands(7, 16, true))) || best(cands(20, 70, false).concat(cands(16, 40, true))) || CART.PARK;
}
function isRail(x, s) { for (const f of FEAT.rails) if (lineDist(x, s, f.pts) < (typeof RAIL_OB === 'number' ? RAIL_OB : 3) + 1.5) return true; return false; }
function resetCart() { resetCarts(); }
// all carts park in a row on the path next to the tee (the first one closest)
// carts park next to the tee their players play from; carts going to the same tee line up behind each other
function resetCarts() {
  const keep = CART;
  for (const c of CARTS) { c.x = 1e6; c.z = 1e6; }        // not parked yet
  const teeOf = c => (typeof PLAYERS !== 'undefined' && PLAYERS.find(p => p.cart === c.idx)?.tee) || 'white';
  const groups = {};
  for (const c of CARTS) (groups[teeOf(c)] = groups[teeOf(c)] || []).push(c);
  for (const [tee, list] of Object.entries(groups)) {
    const c0 = list[0]; CART = c0;
    findCartPark(tee);
    const P = c0.PARK, fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), rx = -fz, rz = fx;
    list.forEach((c, i) => {
      CART = c;
      let x = P.x, z = -P.s;
      if (i) { // behind the first cart; if that spot is blocked, beside it
        const tries = [[-3.4 * i, 0], [-3.4 * i, 1.6], [-3.4 * i, -1.6], [3.4 * i, 0], [0, 1.7 * i], [0, -1.7 * i]];
        for (const [a, b] of tries) { const tx = P.x + fx * a + rx * b, tz = -P.s + fz * a + rz * b; if (!cartBlocked(tx, tz, c, true)) { x = tx; z = tz; break; } }
      }
      c.x = x; c.z = z; c.yaw = P.yaw; c.speed = 0; c.steer = 0; c.pitch = c.roll = 0; c.y = 0;
      placeCart(0);
    });
  }
  CART = keep;
}

function cartHeightAt(x, z) {
  let h = Hw(x, z);
  const br = onBridge(x, -z); if (br) h = Math.max(h, br.h);
  return h;
}

const BUMPINESS = { [S_ROUGH]: 1, [S_DEEP]: 1, [S_FOREST]: 1, [S_SEMI]: 0.55, [S_FAIR]: 0.18, [S_RANGE]: 0.25, [S_FRINGE]: 0.15, [S_TEE]: 0.15, [S_GREEN]: 0.1, [S_PATH]: 0.12, [S_ROAD]: 0.06, [S_BUNKER]: 0.6 };
function surfaceBumpiness(x, z) { const b = BUMPINESS[Sw(x, z)]; return b ?? 0.5; }
function placeCart(dt) {
  const fx = -Math.sin(CART.yaw), fz = -Math.cos(CART.yaw), rx = -fz, rz = fx; // forward and right
  const hb = CART.WHEELBASE / 2, ht = CART.TRACK / 2;
  const hF = cartHeightAt(CART.x + fx * hb, CART.z + fz * hb), hB = cartHeightAt(CART.x - fx * hb, CART.z - fz * hb);
  const hR = cartHeightAt(CART.x + rx * ht, CART.z + rz * ht), hL = cartHeightAt(CART.x - rx * ht, CART.z - rz * ht);
  // how bumpy the ground is: rough = full bumps, fairway and paths ride smoothly (suspension soaks up the small stuff)
  const R = CART.ride = dt > 0 ? lerp(CART.ride ?? 1, surfaceBumpiness(CART.x, CART.z), 1 - Math.exp(-dt * 4)) : surfaceBumpiness(CART.x, CART.z);
  const k = dt > 0 ? 1 - Math.exp(-dt * lerp(2.5, 10, R)) : 1, ky = dt > 0 ? 1 - Math.exp(-dt * lerp(5, 30, R)) : 1;
  CART.pitch = lerp(CART.pitch, Math.atan2(hF - hB, CART.WHEELBASE), k);
  CART.roll = lerp(CART.roll, Math.atan2(hR - hL, CART.TRACK), k);
  const yT = (hF + hB + hR + hL) / 4 - (cartWaterDepth(CART.x, CART.z) > 0.3 ? 0.12 : 0);   // in the water it sinks into the mud
  CART.y = clamp(lerp(CART.y || yT, yT, ky), yT - 0.03, yT + 0.03); // filter small bumps, but never sink into a slope
  CART.group.position.set(CART.x, CART.y, CART.z);
  CART.group.rotation.set(CART.pitch, CART.yaw, CART.roll, 'YXZ');
}

function cartBlocked(x, z, self = CART, park = false) {
  for (const o of CARTS) {
    if (o === self || !o.group) continue;
    if (park ? Math.hypot(x - o.x, z - o.z) < 2.6 : cartDist(o, x, z) < 0.15) return 'cart';   // driving: bumper / centre must stay out of the other cart
  }
  if (x < X0 + 3 || x > X1 - 3 || -z < S0 + 3 || -z > S1 - 3) return 'edge';
  const s = -z;
  if (park && Sw(x, z) === S_WATER && !onBridge(x, s)) return 'water';     // driving into the water is allowed (and ends wet)
  for (const t of treesNear(x, z)) if (Math.hypot(x - t.x, z - t.z) < 0.9) return 'tree';
  if (buildingAt(x, s) || HOUSES.shelterAt(x, s, 0.7)) return 'building';
  if (typeof solidAt === 'function' && solidAt(x, z, 0.7)) return 'building';
  if (park && greenDist(x, s) < 1.5) return 'green';
  if (park && bunkerDist(x, s) < 0.3) return 'bunker';           // driving through a bunker is allowed (deep ruts, slow going)
  if (park && teeDist(x, s) < 0) return 'tee';
  return null;
}
const CART_RULE_MSG = { bunker: 'Keep the cart out of the bunker', bridge: 'Crash! Mind the bridge', tree: 'Crash!', building: 'Crash!', cart: 'Careful – another cart' };
const CART_CRASH = new Set(['tree', 'building', 'bridge', 'cart', 'edge']);

function updateCart(dt) {
  if (NETG.on() && NETG.rider()) { cartCamera(dt); return; }            // somebody else drives over Wi-Fi: netgame.js moves the cart
  const dead = CART.broken;                                   // a broken-down cart does not drive any more
  const stick = typeof TOUCH !== 'undefined' ? TOUCH.cart() : null;    // touch joystick: analog gas / brake and steering
  const thr = dead ? 0 : clamp((keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0) + (stick ? stick.thr : 0), -1, 1);
  const hand = keys.Space;
  let v = CART.speed;
  const depth = cartWaterDepth(CART.x, CART.z);
  // half throttle cruises at about half the top speed (the keys are full throttle)
  if (thr > 0 && v < thr * CART.MAX_FWD + 0.05) v += (v < 0 ? 10 : 2.4 * (1 - Math.max(0, v) / CART.MAX_FWD * 0.6)) * Math.max(thr, v < 0 ? 1 : 0.35) * dt;
  else if (thr < 0) v -= (v > 0.1 ? 10 : 1.6) * -thr * dt;   // braking: twice as strong as before
  else v -= Math.sign(v) * Math.min(Math.abs(v), 2.0 * dt);   // coasting slows the cart down quickly
  if (hand) v -= Math.sign(v) * Math.min(Math.abs(v), 14 * dt);
  v -= GRAV * Math.sin(CART.pitch) * 0.35 * dt; // hills slow you down / speed you up
  v = clamp(v, -CART.MAX_REV, CART.MAX_FWD);
  if (depth > 0.02) v = clamp(v * (1 - Math.min(0.9, dt * 3 * depth)), -1.4, 1.6);   // water drags the cart down to a crawl
  if (Sw(CART.x, CART.z) === S_BUNKER) v = clamp(v * (1 - Math.min(0.5, dt * 1.2)), -1.2, 2.2);   // soft sand: wheels dig in
  if (dead) v -= Math.sign(v) * Math.min(Math.abs(v), 6 * dt);
  // steering (less lock at speed)
  const target = clamp((keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0) + (stick ? stick.steer : 0), -1, 1) * lerp(0.55, 0.28, clamp(Math.abs(v) / CART.MAX_FWD, 0, 1));
  CART.steer += clamp(target - CART.steer, -2.2 * dt, 2.2 * dt);
  const yaw = CART.yaw + v / CART.WHEELBASE * Math.tan(CART.steer) * dt;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const nx = CART.x + fx * v * dt, nz = CART.z + fz * v * dt;
  const bump = Math.sign(v) * CART.HALF_LEN; // check the bumper
  const hitP = Math.abs(v) > 0.01 ? cartHitsGolfer(CART, nx, nz, yaw) : null;
  const rx = -fz * 0.6, rz = fx * 0.6;          // bumper corners
  const why = Math.abs(v) > 0.01 ? (cartBlocked(nx + fx * bump, nz + fz * bump) || cartBlocked(nx, nz) || bridgeSide(nx + fx * bump, nz + fz * bump) || (hitP ? 'golfer' : null)
    || CARTS.some(o => o !== CART && o.group && [1, -1].some(sd => cartDist(o, nx + fx * bump + rx * sd, nz + fz * bump + rz * sd) < 0.1)) && 'cart') : null;
  if (why) {
    if (Math.abs(v) > 1.5) sfx.thock();
    const crash = CART_CRASH.has(why) && Math.abs(v) > 1.2;
    if (crash) cartCrash(CART, v);
    const msg = why === 'golfer' ? `Watch out – ${hitP.name} is in the way` : crash || why === 'bunker' ? (CART.broken ? null : CART_RULE_MSG[why]) : null;
    if (msg && performance.now() - (CART.lastMsg || 0) > 2500) { showMsg(msg, 1.4); CART.lastMsg = performance.now(); }
    v = 0;
  } else { CART.x = nx; CART.z = nz; CART.yaw = yaw; }
  // into the water: the cart sinks onto the bed; deeper than ~55 cm the motor floods and the cart is finished
  if (depth > 0.05 && !CART.wet) { CART.wet = true; sfx.splash(); }
  if (depth <= 0.05) CART.wet = false;
  if (depth > 0.55 && !CART.flooded) {
    CART.flooded = CART.broken = true; v = 0;
    showMsg(`Splash! The cart is flooded<small>${depth > 1.0 ? 'E to get out – you will have to swim back to the shore' : 'E to get out and wade back to dry land'}</small>`, 3.2);
  }
  // tracks on the tees and greens (they stay for the rest of the round)
  if (Math.abs(v) > 0.05) cartTracks(CART, Math.abs(v) * dt);
  const yawRate = dt > 0 ? (CART.yaw - (CART.prevYaw ?? CART.yaw)) / dt : 0; CART.prevYaw = CART.yaw;
  if (dt > 0) cartHeadMotion(dt, (v - CART.speed) / dt, v * yawRate);
  CART.speed = v;
  placeCart(dt);
  // wheels & steering wheel
  for (const w of CART.wheels) w.rotation.x -= v / CART.WHEEL_R * dt;
  for (const p of CART.frontPivots) p.rotation.y = CART.steer;
  CART.steeringWheel.rotation.y = CART.steer * 2.2; // left = counter-clockwise, as seen by the driver
  cartCamera(dt);
}
function cartCamera(dt) {
  if (CART.view === 'first') {
    CART.group.updateMatrixWorld();
    const H = CART.head, look = CART.look || 0, pitch = clamp(-0.16 + (CART.lookPitch || 0), -1.2, 0.9);
    // the eyes sit a little in front of the neck, so turning the head moves them on a small circle
    const neck = CART.SEAT.clone().add(new THREE.Vector3(H.x, H.y, H.z)); if (NETG.on() && NETG.rider()) neck.x -= 2 * CART.SEAT.x;    // the seat on the right
    const eyeL = neck.add(new THREE.Vector3(-Math.sin(look) * 0.09, 0, 0.09 - Math.cos(look) * 0.09));
    const eye = eyeL.applyMatrix4(CART.group.matrixWorld);
    const q = CART.group.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch + H.pitch, look, H.roll, 'YXZ')));
    camera.position.copy(eye); camera.quaternion.copy(q);
    camPos.copy(eye); camLook.copy(eye).add(new THREE.Vector3(0, 0, -10).applyQuaternion(q));
  } else { // chase camera; the mouse orbits it around the cart
    const a = CART.yaw + (CART.look || 0), bx = -Math.sin(a), bz = -Math.cos(a), el = clamp(0.42 - (CART.lookPitch || 0), 0.1, 1.2);
    const cp = new THREE.Vector3(CART.x - bx * 7 * Math.cos(el), CART.y + 1 + 7 * Math.sin(el), CART.z - bz * 7 * Math.cos(el));
    const lk = new THREE.Vector3(CART.x + bx * 4, CART.y + 1.0, CART.z + bz * 4);
    setCam(cp, lk, 1 - Math.exp(-dt * 4));
  }
  // HUD prompt
  $('prompt').style.display = 'none';      // the keys are in the big help bar, the speed on the dial
  speedo(Math.abs(CART.speed) * 3.6);
}

// ---------- driver's head: mouse look + inertia ----------
function cartMouseLook(e) {
  if (document.pointerLockElement !== canvas && !(e.buttons & 1)) return; // not grabbed: drag with the left button
  if (Math.abs(e.movementX) > 150 || Math.abs(e.movementY) > 150) return;   // pointer-lock jumps
  const k = document.pointerLockElement === canvas ? -0.0028 : 0.0032;   // dragging moves the scenery (like Street View)
  let l = (CART.look || 0) + e.movementX * k;
  l = ((l + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;  // wrap: 360° around
  CART.look = l;
  CART.lookPitch = clamp((CART.lookPitch || 0) + e.movementY * k, -1.0, 1.0);
}
// The body is pushed opposite to the cart's acceleration: braking -> head forward, accelerating -> back,
// curves -> outwards. A slightly under-damped spring gives the little rebound when the cart stops.
function cartHeadMotion(dt, aLon, aLat) {
  const H = CART.head, k = 1 - Math.exp(-dt / 0.08);
  H.aLon += (clamp(aLon, -12, 8) - H.aLon) * k; H.aLat += (clamp(aLat, -6, 6) - H.aLat) * k;
  const tz = clamp(H.aLon * 0.028, -0.16, 0.09);   // +z = backwards in the cart frame
  const tx = clamp(H.aLat * 0.03, -0.11, 0.11);    // left turn (aLat > 0) pushes the head to the right (+x)
  const K = 70, C = 10, n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
  for (let i = 0; i < n; i++) {
    H.vx += (K * (tx - H.x) - C * H.vx) * h; H.x += H.vx * h;
    H.vz += (K * (tz - H.z) - C * H.vz) * h; H.z += H.vz * h;
  }
  // a little road feel: faster = more vibration, bumpy terrain = more nodding
  H.t += dt * (8 + Math.abs(CART.speed) * 2);
  const vib = Math.min(1, Math.abs(CART.speed) / CART.MAX_FWD) * lerp(0.15, 1, CART.ride ?? 1);
  H.y = Math.sin(H.t * 2.3) * 0.004 * vib + Math.sin(H.t * 0.9) * 0.006 * vib;
  H.pitch = H.z * 0.6 + Math.sin(H.t * 1.7) * 0.004 * vib; // nod forward when braking
  H.roll = -H.x * 0.5;                                     // lean with the head
}

function nearCart() { return Math.hypot(game.player.x - CART.x, game.player.z - CART.z) < 2.6 && Math.abs(CART.speed) < 0.1; }
function nearOtherCart() { return CARTS.find(c => c !== CART && Math.hypot(game.player.x - c.x, game.player.z - c.z) < 2.6) || null; }

function enterCart() {
  if (CART.broken && !CART.occ.includes(CUR)) { showMsg(`The cart is broken down<small>${CART.flooded ? 'it drowned in the water' : 'too many crashes'} – you'll have to walk</small>`, 2.2); return; }
  pose.swim = false;
  if (!CART.occ.includes(CUR)) { if (CART.occ.length >= 2) { showMsg('The cart is full', 1.4); return; } CART.occ.push(CUR); }
  game.mode = 'cart'; CART.speed = 0; CART.look = 0; CART.lookPitch = 0; CART.prevYaw = CART.yaw;
  Object.assign(CART.head, { x: 0, y: 0, z: 0, vx: 0, vz: 0, aLon: 0, aLat: 0 });
  if (document.pointerLockElement) document.exitPointerLock(); // cursor stays free: drag with the left button to look around
  golfer.root.visible = false;
  camSnap = true;
  showMsg(typeof TOUCH !== 'undefined' && TOUCH.on() ? 'Hop in!<small>Drive with the joystick · tap E to get out</small>' : 'Hop in!<small>Drive with the arrow keys · E to get out</small>', 2);
  updateHUD();
}

function exitCart() {
  if (Math.abs(CART.speed) > 0.5) { showMsg('Stop the cart first', 1.2); return; }
  CART.speed = 0;
  const side = NETG.on() && NETG.rider() ? -1 : 1;                       // a passenger gets out on the right
  CART.occ = CART.occ.filter(i => i !== CUR);
  if (document.pointerLockElement) document.exitPointerLock();
  const fx = -Math.sin(CART.yaw), fz = -Math.cos(CART.yaw), lx = fz * side, lz = -fx * side; // left of the cart
  const spots = [[lx * 1.3, lz * 1.3], [-lx * 1.3, -lz * 1.3], [fx * 2.2, fz * 2.2], [-fx * 2.3, -fz * 2.3]];
  let ok = spots[0];
  for (const s of spots) { const x = CART.x + s[0], z = CART.z + s[1]; if (Sw(x, z) !== S_WATER && !walkBlockedByTree(x, z)) { ok = s; break; } }
  if (Sw(CART.x + ok[0], CART.z + ok[1]) === S_WATER) {   // all around is water: step out on the side nearest the shore
    let best = null; for (const s of spots) { const d = playerWaterDepth(CART.x + s[0], CART.z + s[1]); if (!best || d < best.d) best = { s, d }; } ok = best.s;
  }
  game.player.set(CART.x + ok[0], 0, CART.z + ok[1]);
  game.yaw = CART.yaw;
  game.mode = 'walk'; pose.mode = 'walk';
  golfer.root.visible = true;
  camSnap = true;
  updateHUD();
}

function drawCartOnMap(ctx, P) {
  const [x, y] = P(CART.x, CART.z);
  ctx.save(); ctx.translate(x, y); ctx.rotate(-CART.yaw);
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#c8102e'; ctx.lineWidth = 1.5;
  ctx.fillRect(-3, -5, 6, 10); ctx.strokeRect(-3, -5, 6, 10);
  ctx.restore();
}

// ---------- speedometer: 0–25 km/h on a half dial, white → green → red ----------
const SPEEDO_MAX = 25;
let speedoBuilt = false;
function speedo(kmh) {
  const el = $('speedo'); if (!el) return;
  if (!speedoBuilt) {
    speedoBuilt = true;
    let t = '', l = '';
    for (let k = 0; k <= SPEEDO_MAX; k += 5) {
      const a = Math.PI * (1 - k / SPEEDO_MAX), c = Math.cos(a), sn = Math.sin(a);
      t += `<line x1="${80 + c * 56}" y1="${92 - sn * 56}" x2="${80 + c * 48}" y2="${92 - sn * 48}"/>`;
      l += `<text x="${80 + c * 77}" y="${96 - sn * 77}" text-anchor="middle">${k}</text>`;
    }
    $('spTicks').innerHTML = t; $('spLbls').innerHTML = l;
  }
  const f = Math.min(1, kmh / SPEEDO_MAX), a = Math.PI * (1 - f);
  $('spNeedle').setAttribute('x2', (80 + Math.cos(a) * 54).toFixed(1)); $('spNeedle').setAttribute('y2', (92 - Math.sin(a) * 54).toFixed(1));
  $('spVal').textContent = kmh.toFixed(0);
}

// ---------- water, crashes, dents, smoke and tyre tracks ----------
function cartWaterDepth(x, z) {
  if (Sw(x, z) !== S_WATER || onBridge(x, -z)) return 0;
  return Math.max(0, waterLevel(x, -z) - Hw(x, z));
}
// hitting the side of a bridge (from the water or the bank below the deck) or driving off its edge
function bridgeSide(x, z) {
  const here = onBridge(CART.x, -CART.z), there = onBridge(x, -z);
  if (!here && there && there.h - CART.y > 0.35) return 'bridge';
  if (here && !there && here.h - Hw(x, z) > 0.45) return 'bridge';
  return null;
}
// a crash dents the body where it hit; enough damage and the cart breaks down (and smokes)
function cartCrash(c, v) {
  const hit = (Math.abs(v) - 1.0) * 0.1;
  c.damage = Math.min(1.2, c.damage + hit);
  if (!c.bodyZ) {                                              // where the body ends, front (nose) and back (the rear board / bumper)
    let lo = 1e9, hi = -1e9;
    for (const o of c.group.children) if (o.isMesh && o !== c.windscreen && o.geometry.attributes.position.count > 50) {
      o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox; if (bb.min.y > 0.9) continue;
      lo = Math.min(lo, bb.min.z); hi = Math.max(hi, bb.max.z);
    }
    c.bodyZ = lo < hi ? [lo, hi] : [-c.HALF_LEN, c.HALF_LEN];
  }
  const front = v > 0, x = (Math.random() - 0.5) * 0.9;
  const P = new THREE.Vector3(x, front ? 0.3 + Math.random() * 0.35 : 0.22 + Math.random() * 0.3, front ? c.bodyZ[0] + 0.02 : c.bodyZ[1] - 0.02);
  const depth = Math.min(0.32, 0.13 + hit * 0.9);
  dentCart(c, P, new THREE.Vector3(-x * 0.25, -0.1, front ? 1 : -1).normalize(), depth);
  // a hard knock also bends the corner next to it a little
  if (hit > 0.2) dentCart(c, P.clone().add(new THREE.Vector3(Math.sign(x || 1) * 0.35, 0.12, front ? 0.12 : -0.12)), new THREE.Vector3(-Math.sign(x || 1) * 0.5, 0, front ? 1 : -1).normalize(), depth * 0.6);
  if (c.damage >= 1 && !c.broken) {
    c.broken = true; c.speed = 0;
    showMsg('The cart broke down!<small>smoke pours out – E to get out, from here you walk</small>', 3);
  } else if (!c.broken && c.damage > 0.5 && performance.now() - (c.lastWarn || 0) > 4000) { c.lastWarn = performance.now(); showMsg('Crash!<small>the cart is badly dented – one more like that and it breaks down</small>', 2.2); }
}
// Refine the mesh around the impact so even big flat panels can crumple: every edge longer than `thr` whose middle is
// near P is split. The decision depends only on the edge, so both triangles sharing it agree – no cracks.
function refineAround(geo, P, R, thr = 0.06, maxIter = 5) {
  const pa = geo.attributes.position, na = geo.attributes.normal, ca = geo.attributes.color;
  let V = [];                                         // flat list of vertices, 3 per triangle: [px,py,pz,nx,ny,nz,r,g,b]
  for (let i = 0; i < pa.count; i++) V.push([pa.getX(i), pa.getY(i), pa.getZ(i), na.getX(i), na.getY(i), na.getZ(i), ca.getX(i), ca.getY(i), ca.getZ(i)]);
  const mid = (a, b) => { const m = a.map((v, k) => (v + b[k]) / 2); const l = Math.hypot(m[3], m[4], m[5]) || 1; m[3] /= l; m[4] /= l; m[5] /= l; return m; };
  const R2 = (R + 0.15) ** 2, t2 = thr * thr;
  const split = (a, b) => {
    const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2]; if (dx * dx + dy * dy + dz * dz <= t2) return false;
    const mx = (a[0] + b[0]) / 2 - P.x, my = (a[1] + b[1]) / 2 - P.y, mz = (a[2] + b[2]) / 2 - P.z;
    return mx * mx + my * my + mz * mz < R2;
  };
  for (let it = 0; it < maxIter; it++) {
    const out = []; let any = false;
    for (let t = 0; t < V.length; t += 3) {
      let a = V[t], b = V[t + 1], c = V[t + 2];
      let sAB = split(a, b), sBC = split(b, c), sCA = split(c, a);
      const n = sAB + sBC + sCA;
      if (!n) { out.push(a, b, c); continue; }
      any = true;
      if (n === 3) { const ab = mid(a, b), bc = mid(b, c), cr = mid(c, a); out.push(a, ab, cr, ab, b, bc, cr, bc, c, ab, bc, cr); continue; }
      // rotate so that the pattern is fixed: for one split it is AB, for two splits the unsplit edge is CA
      for (let r = 0; r < 3; r++) {
        if ((n === 1 && sAB) || (n === 2 && !sCA)) break;
        [a, b, c] = [b, c, a]; [sAB, sBC, sCA] = [sBC, sCA, sAB];
      }
      if (n === 1) { const m = mid(a, b); out.push(a, m, c, m, b, c); }
      else { const m1 = mid(a, b), m2 = mid(b, c); out.push(m1, b, m2, a, m1, m2, a, m2, c); }
    }
    V = out; if (!any) break;
  }
  const P3 = new Float32Array(V.length * 3), N3 = new Float32Array(V.length * 3), C3 = new Float32Array(V.length * 3);
  V.forEach((v, i) => { P3.set(v.slice(0, 3), i * 3); N3.set(v.slice(3, 6), i * 3); C3.set(v.slice(6, 9), i * 3); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P3, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N3, 3)); g.setAttribute('color', new THREE.BufferAttribute(C3, 3));
  g.computeBoundingSphere(); return g;
}
function dentCart(c, P, dir, depth) {
  const R = 0.58;
  c.group.traverse(o => {
    if (!o.isMesh || !o.geometry.attributes.position || o === c.windscreen) return;
    if (o.parent !== c.group) return;                                                 // body panels only (not wheels, steering)
    const inv = new THREE.Matrix4().copy(o.matrix).invert(), lp = P.clone().applyMatrix4(inv);
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (o.geometry.boundingBox.distanceToPoint(lp) > R) return;                       // too far away to be touched
    if (!o.userData.dentGeo) {
      o.userData.origGeo = o.geometry; o.userData.dentGeo = true;
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      if (!g.attributes.normal) g.computeVertexNormals();
      g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
      o.geometry = g;
      // scuffs: vertex colours darken the dented paint (own material, so the other carts stay clean)
      o.userData.origMat = o.material; o.material = o.material.clone(); o.material.vertexColors = true;
    }
    const old = o.geometry; o.geometry = refineAround(old, lp, R); old.dispose();
    const ld = dir.clone().transformDirection(inv), pos = o.geometry.attributes.position, col = o.geometry.attributes.color, nor = o.geometry.attributes.normal;
    const hitTri = new Uint8Array(pos.count / 3);
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i), dx = px - lp.x, dy = py - lp.y, dz = pz - lp.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d >= R) continue;
      // crumpled, not smooth: the push varies from point to point (by position, so shared corners stay together)
      const n = Math.sin(px * 13.1 + py * 7.3) * Math.cos(py * 11.7 - pz * 8.9) * Math.sin(pz * 9.7 + px * 5.3);
      const f = (1 - d / R) ** 1.5 * depth * (0.75 + 0.5 * Math.abs(n));
      const w = 0.18 * f * n;                                                       // a few broad creases
      pos.setXYZ(i, px + ld.x * f + w, py + ld.y * f - f * 0.2 + w * 0.5, pz + ld.z * f);
      const k = Math.max(0.38, col.getX(i) - Math.min(0.6, f / depth * 0.7) * (0.6 + 0.4 * Math.abs(n)));   // scraped, dirty paint
      col.setXYZ(i, k, k * 0.97, k * 0.94);
      hitTri[(i / 3) | 0] = 1;
    }
    // facets in the dent: flat normals there, so the crumples catch the light
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    for (let t = 0; t < hitTri.length; t++) if (hitTri[t]) {
      A.fromBufferAttribute(pos, t * 3); B.fromBufferAttribute(pos, t * 3 + 1); C.fromBufferAttribute(pos, t * 3 + 2);
      const nn = B.sub(A).cross(C.sub(A)).normalize();
      for (let k = 0; k < 3; k++) nor.setXYZ(t * 3 + k, nn.x, nn.y, nn.z);
    }
    o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere();
  });
}
// a fresh cart from the club: used when the next hole is started from its tee
function repairCart(c) {
  if (!c.damage && !c.broken) return;
  c.group.traverse(o => { if (o.isMesh && o.userData.dentGeo) { o.geometry.dispose(); o.geometry = o.userData.origGeo; o.material.dispose(); o.material = o.userData.origMat; o.userData.dentGeo = false; } });
  c.damage = 0; c.broken = c.flooded = c.wet = false; clearSmoke(c);
}

// smoke: soft grey puffs rising from under the seat of a broken-down cart (not when it drowned)
let SMOKE_TEX = null;
function smokeTex() {
  if (SMOKE_TEX) return SMOKE_TEX;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); SMOKE_TEX = new THREE.CanvasTexture(cv); return SMOKE_TEX;
}
function clearSmoke(c) { for (const p of c.smoke || []) scene.remove(p.s); c.smoke = []; }
function updateCartFx(dt) {
  for (const c of CARTS) {
    if (!c.group) continue;
    c.smoke = c.smoke || [];
    if (c.broken && !c.flooded) {
      c.smokeT -= dt;
      if (c.smokeT <= 0 && c.smoke.length < 40) {
        c.smokeT = 0.12 + Math.random() * 0.1;
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex(), color: 0x3a3c3e, transparent: true, opacity: 0.85, depthWrite: false }));
        const p = new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.75, 0.55 + Math.random() * 0.3).applyMatrix4(c.group.matrixWorld);
        s.position.copy(p); s.scale.setScalar(0.5); scene.add(s);
        c.smoke.push({ s, age: 0, life: 2.6 + Math.random() * 1.4, vx: (Math.random() - 0.5) * 0.25, vz: (Math.random() - 0.5) * 0.25 });
      }
    }
    for (let i = c.smoke.length - 1; i >= 0; i--) {
      const p = c.smoke[i]; p.age += dt;
      const k = p.age / p.life;
      p.s.position.x += (p.vx + wind.x * 0.35 * k) * dt; p.s.position.z += (p.vz + wind.z * 0.35 * k) * dt; p.s.position.y += (0.9 - 0.4 * k) * dt;
      p.s.scale.setScalar(0.5 + k * 3.2); p.s.material.opacity = 0.85 * (1 - k) * Math.min(1, p.age * 4);
      p.s.material.color.setScalar(0.22 + 0.4 * k);
      if (k >= 1) { scene.remove(p.s); p.s.material.dispose(); c.smoke.splice(i, 1); }
    }
  }
}

// tyre tracks: flattened, darker grass under the wheels on tees, greens and fringes – kept for the rest of the round
const TRACK_MAX = 24000;
let TRACKS = null;
function trackMesh() {
  if (TRACKS) return TRACKS;
  const cv = document.createElement('canvas'); cv.width = 32; cv.height = 64; const x = cv.getContext('2d');
  x.fillStyle = 'rgba(20,40,12,0.55)'; x.fillRect(4, 0, 24, 64);
  x.fillStyle = 'rgba(10,25,6,0.45)'; for (let y = 0; y < 64; y += 8) x.fillRect(6, y, 20, 3);          // tread pattern
  const tex = new THREE.CanvasTexture(cv);
  const geo = new THREE.PlaneGeometry(0.2, 0.42); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  TRACKS = new THREE.InstancedMesh(geo, mat, TRACK_MAX); TRACKS.count = 0; TRACKS.frustumCulled = false; TRACKS.renderOrder = 2; TRACKS.n = 0;
  scene.add(TRACKS); return TRACKS;
}
// ruts in the bunker sand: darker, wetter sand pushed up at the edges
let SAND_TRACKS = null;
function sandTrackMesh() {
  if (SAND_TRACKS) return SAND_TRACKS;
  const cv = document.createElement('canvas'); cv.width = 32; cv.height = 64; const x = cv.getContext('2d');
  x.fillStyle = 'rgba(120,98,60,0.55)'; x.fillRect(6, 0, 20, 64);                       // the rut
  x.fillStyle = 'rgba(255,244,214,0.45)'; x.fillRect(1, 0, 5, 64); x.fillRect(26, 0, 5, 64);   // sand pushed up at the sides
  x.fillStyle = 'rgba(90,70,40,0.4)'; for (let y = 0; y < 64; y += 8) x.fillRect(8, y, 16, 3);
  const tex = new THREE.CanvasTexture(cv);
  const geo = new THREE.PlaneGeometry(0.26, 0.42); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  SAND_TRACKS = new THREE.InstancedMesh(geo, mat, TRACK_MAX); SAND_TRACKS.count = 0; SAND_TRACKS.frustumCulled = false; SAND_TRACKS.renderOrder = 2; SAND_TRACKS.n = 0;
  scene.add(SAND_TRACKS); return SAND_TRACKS;
}
function clearTracks() { for (const T of [TRACKS, SAND_TRACKS]) if (T) { T.count = 0; T.n = 0; } }
const _tm = new THREE.Matrix4(), _tq = new THREE.Quaternion(), _te = new THREE.Euler(), _tp = new THREE.Vector3(), _ts = new THREE.Vector3(1, 1, 1);
function cartTracks(c, dist) {
  c.trackAcc += dist; if (c.trackAcc < 0.3) return; c.trackAcc = 0;
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = -fz, rz = fx, hb = c.WHEELBASE / 2, ht = c.TRACK / 2;
  c.lastTrack = c.lastTrack || [];
  [[-hb, -ht], [-hb, ht], [hb, -ht], [hb, ht]].forEach(([a, b], w) => {
    const x = c.x + fx * a + rx * b, z = c.z + fz * a + rz * b, sw = Sw(x, z), last = c.lastTrack[w];
    c.lastTrack[w] = { x, z };
    if (sw !== S_GREEN && sw !== S_TEE && sw !== S_FRINGE && sw !== S_BUNKER) return;
    const T = sw === S_BUNKER ? sandTrackMesh() : trackMesh();
    // one stretched tread patch from the wheel's previous spot to this one, so the track is continuous
    const L = last ? Math.hypot(x - last.x, z - last.z) : 0, seg = L > 0.05 && L < 1.6;
    const mx = seg ? (x + last.x) / 2 : x, mz = seg ? (z + last.z) / 2 : z, yaw = seg ? Math.atan2(-(x - last.x), -(z - last.z)) : c.yaw;
    _tp.set(mx, Hw(mx, mz) + 0.012, mz); _te.set(c.pitch, yaw, c.roll, 'YXZ'); _tq.setFromEuler(_te);
    _ts.set(1, 1, seg ? (L + 0.08) / 0.42 : 1);
    _tm.compose(_tp, _tq, _ts);
    T.setMatrixAt(T.n % TRACK_MAX, _tm); T.n++; T.count = Math.min(TRACK_MAX, T.n);
    T.instanceMatrix.needsUpdate = true;
    if (!c.onBunkerMsg && sw === S_BUNKER) { c.onBunkerMsg = true; showMsg('Through the bunker!<small>deep ruts – somebody will have to rake that</small>', 2.2); }
    if (!c.onGreenMsg && sw === S_GREEN) { c.onGreenMsg = true; showMsg('On the green!<small>the greenkeeper will not be pleased – the tracks stay</small>', 2.2); }
  });
}
