// SwissGolf – Golf Les Bois: the club house area modelled after photos (Dec 2026) instead of plain OSM blocks.
// The club house: a two-storey white main block under a steep red tiled roof, the glazed restaurant in front of it
// (upper floor at terrace level, concrete ground floor with the entrance), the round raised terrace on a heather bank
// with big white parasols and the stairs from the entrance square, the long white wing on the course side, the low pro
// shop with its glass front, the old timber barn behind it, four flag poles. Around it: the car park with parked cars,
// the range shed with solar panels, a dark kiosk and a white pagoda tent, the glazed starter's pavilion, a beech hedge
// and a gravel walk along the access road (Les Murs), street lamps, and the farm of the horse foundation across the road.
// Frame: everything is laid out in (u, v) metres – u along the long walls of the club house (bearing ≈ 57°, ENE),
// v across (NNW) – with the origin at the south corner of the OSM footprint; the course frame is (x east, s north).
'use strict';

const LESBOIS = (() => {
  const ORG = [220, 315.5], ANG = Math.atan2(16.5, 25), CA = Math.cos(ANG), SA = Math.sin(ANG);
  const toXS = (u, v) => [ORG[0] + u * CA - v * SA, ORG[1] + u * SA + v * CA];
  const active = () => typeof SWISSGOLF !== 'undefined' && SWISSGOLF.current === 'LesBois';
  let H0 = 0;                                   // world height of the club house ground floor

  /* ---------------- textures (canvas, sized in metres via userData.mu / mv) ---------------- */
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const rng = seed => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
  function tex(c, mu, mv) {
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    t.userData.mu = mu; t.userData.mv = mv; return t;
  }
  function noise(g, w, h, r, amp, n = 4000, sz = 2) {
    for (let i = 0; i < n; i++) { const k = r() < 0.5 ? '255,255,255' : '0,0,0'; g.fillStyle = `rgba(${k},${r() * amp})`; g.fillRect(r() * w, r() * h, sz * (0.5 + r()), sz * (0.5 + r())); }
  }
  function stucco(base = '#ece8df') {
    const c = cv(256, 256), g = c.getContext('2d'), r = rng(3);
    g.fillStyle = base; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, r, 0.06, 6000, 1.5);
    for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(120,110,90,${0.02 + r() * 0.03})`; g.fillRect(0, r() * 256, 256, 10 + r() * 40); }   // faint weathering
    return tex(c, 3, 3);
  }
  // red-orange interlocking clay tiles, ~0.25 × 0.33 m (tile = 2 m)
  function clayTiles(hue = 0) {
    const c = cv(256, 256), g = c.getContext('2d'), r = rng(7 + hue);
    g.fillStyle = '#7a3420'; g.fillRect(0, 0, 256, 256);
    const cols = 8, rows = 6, w = 256 / cols, h = 256 / rows;
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const x = col * w, y = row * h, v = r() * 26 - 13, R = 170 + v + hue, G = 74 + v * 0.6 - hue * 0.3, B = 48 + v * 0.4;
      const gr = g.createLinearGradient(x, 0, x + w, 0);
      gr.addColorStop(0, `rgb(${R - 30},${G - 16},${B - 10})`); gr.addColorStop(0.45, `rgb(${R + 12},${G + 6},${B + 4})`); gr.addColorStop(1, `rgb(${R - 22},${G - 12},${B - 8})`);
      g.fillStyle = gr; g.fillRect(x + 1, y, w - 2, h - 3);
      g.fillStyle = 'rgba(40,14,8,0.55)'; g.fillRect(x, y + h - 4, w, 4);                 // shadow under the next row
      if (r() < 0.25) { g.fillStyle = `rgba(60,50,40,${0.15 + r() * 0.2})`; g.fillRect(x + 2, y + 2, w - 4, h - 8); }   // weathered / mossy tile
    }
    noise(g, 256, 256, r, 0.07, 2500, 1.5);
    return tex(c, 2, 2);
  }
  // old barn: vertical weathered boards, grey-brown (tile 2.4 × 2.4 m, boards ~0.15 m)
  function barnBoards() {
    const c = cv(256, 256), g = c.getContext('2d'), r = rng(11);
    for (let i = 0; i < 16; i++) {
      const v = r() * 22, x = i * 16;
      g.fillStyle = `rgb(${128 + v},${108 + v * 0.8},${90 + v * 0.6})`; g.fillRect(x, 0, 16, 256);
      for (let k = 0; k < 30; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '160,140,120' : '40,30,24'},0.18)`; g.fillRect(x + r() * 15, r() * 256, 1, 20 + r() * 60); }
      g.fillStyle = 'rgba(25,18,14,0.7)'; g.fillRect(x + 15, 0, 1.5, 256);
    }
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(50,40,30,0.25)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    return tex(c, 2.4, 2.4);
  }
  // range shed: horizontal dark-brown stained boards (tile 2 × 2 m)
  function brownBoards() {
    const c = cv(256, 256), g = c.getContext('2d'), r = rng(19);
    for (let i = 0; i < 12; i++) { const v = r() * 12, y = i * 256 / 12; g.fillStyle = `rgb(${104 + v},${74 + v * 0.7},${54 + v * 0.5})`; g.fillRect(0, y, 256, 21); g.fillStyle = 'rgba(20,12,8,0.6)'; g.fillRect(0, y + 19.5, 256, 2); }
    noise(g, 256, 256, r, 0.05, 2500, 2);
    return tex(c, 2, 2);
  }
  function solarPanels() {
    const c = cv(256, 256), g = c.getContext('2d');
    g.fillStyle = '#c9ccd0'; g.fillRect(0, 0, 256, 256);
    for (let px = 0; px < 2; px++) for (let py = 0; py < 1; py++) {
      const x0 = px * 128 + 3, y0 = 3; g.fillStyle = '#16233c'; g.fillRect(x0, y0, 122, 250);
      g.strokeStyle = 'rgba(120,140,170,0.45)'; g.lineWidth = 1;
      for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(x0 + i * 122 / 6, y0); g.lineTo(x0 + i * 122 / 6, y0 + 250); g.stroke(); }
      for (let j = 1; j < 10; j++) { g.beginPath(); g.moveTo(x0, y0 + j * 25); g.lineTo(x0 + 122, y0 + j * 25); g.stroke(); }
    }
    return tex(c, 2.04, 1.68);
  }
  function slate() {
    const c = cv(256, 256), g = c.getContext('2d'), r = rng(23);
    g.fillStyle = '#2f3134'; g.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 10; row++) for (let col = 0; col < 9; col++) {
      const x = col * 30 + (row % 2) * 15 - 15, y = row * 25.6, v = 52 + r() * 18; g.fillStyle = `rgb(${v},${v + 2},${v + 5})`; g.fillRect(x + 1, y + 1, 28, 22); g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(x, y + 22, 30, 3);
    }
    return tex(c, 1.5, 1.5);
  }
  function stones() {
    const c = cv(256, 256), g = c.getContext('2d'), r = rng(29);
    g.fillStyle = '#8f8c86'; g.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 6; row++) { let x = -r() * 40; while (x < 256) { const w = 34 + r() * 40, v = 150 + r() * 50; g.fillStyle = `rgb(${v},${v - 3},${v - 8})`; g.fillRect(x + 2, row * 42.7 + 2, w - 3, 39); x += w; } }
    noise(g, 256, 256, r, 0.12, 4000, 1.5);
    return tex(c, 1.8, 1.8);
  }
  // heather / low shrubs on the terrace bank: reddish brown with green and purple specks
  function heather() {
    const c = cv(256, 256), g = c.getContext('2d'), r = rng(31);
    g.fillStyle = '#7a5a40'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5200; i++) {
      const p = r(), col = p < 0.55 ? `hsl(${18 + r() * 12},${28 + r() * 14}%,${26 + r() * 16}%)` : p < 0.85 ? `hsl(${70 + r() * 25},${18 + r() * 14}%,${28 + r() * 12}%)` : `hsl(${330 + r() * 15},${14 + r() * 10}%,${36 + r() * 10}%)`;
      g.fillStyle = col; g.beginPath(); g.ellipse(r() * 256, r() * 256, 1 + r() * 2, 0.8 + r() * 1.4, r() * 3, 0, 7); g.fill();
    }
    return tex(c, 1.6, 1.6);
  }
  function beech() {
    const c = cv(256, 256), g = c.getContext('2d'), r = rng(37);
    g.fillStyle = '#56562c'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 40; i++) { const x = r() * 256, y = r() * 256, rad = 10 + r() * 22;          // soft clumps of light and shade
      for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad); gr.addColorStop(0, r() < 0.5 ? 'rgba(120,120,60,0.35)' : 'rgba(20,24,10,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2); } }
    for (let i = 0; i < 9000; i++) { const p = r(), x = r() * 256, y = r() * 256;
      g.fillStyle = p < 0.6 ? `hsla(${62 + r() * 18},${30 + r() * 12}%,${22 + r() * 14}%,0.85)` : `hsla(${24 + r() * 10},${38 + r() * 14}%,${28 + r() * 14}%,0.85)`;
      g.beginPath(); g.ellipse(x, y, 1.6 + r() * 1.6, 1 + r(), r() * 3, 0, 7); g.fill(); }
    return tex(c, 1.6, 1.6);
  }
  function deckTex() {
    const c = cv(256, 256), g = c.getContext('2d'), r = rng(41);
    for (let row = 0; row < 8; row++) for (let col = 0; col < 4; col++) { const v = r() * 16; g.fillStyle = `rgb(${168 + v},${160 + v},${150 + v})`; g.fillRect(col * 64 + 1, row * 32 + 1, 62, 30); }
    return tex(c, 2.4, 2.4);
  }
  function jura() {           // flag of the canton of Jura: white with a red crozier at the hoist, 7 red & white stripes in the fly
    const c = cv(192, 128), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 192, 128);
    for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#d8232a'; g.fillRect(96, i * 128 / 7, 96, 128 / 7 + 0.5); }
    g.strokeStyle = '#d8232a'; g.lineWidth = 9; g.beginPath(); g.moveTo(48, 112); g.lineTo(48, 44); g.arc(36, 44, 12, 0, Math.PI, true); g.stroke();
    g.fillStyle = '#d8232a'; g.fillRect(34, 66, 28, 8);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function clubFlag() {       // the club flag: white with a dark green "LES BOIS" and a little tree
    const c = cv(192, 128), g = c.getContext('2d');
    g.fillStyle = '#f6f6f4'; g.fillRect(0, 0, 192, 128);
    g.fillStyle = '#20603a'; g.beginPath(); g.moveTo(96, 18); g.lineTo(118, 62); g.lineTo(74, 62); g.fill(); g.fillRect(92, 60, 8, 10);
    g.font = '700 26px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.fillText('LES BOIS', 96, 100);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function swiss() {
    const c = cv(128, 128), g = c.getContext('2d'); g.fillStyle = '#da291c'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fff'; g.fillRect(52, 24, 24, 80); g.fillRect(24, 52, 80, 24);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function signTex(text, bg, fg, w = 512, h = 128, font = 64) {
    const c = cv(w, h), g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 ${font}px Arial, Helvetica, sans-serif`; g.fillText(text, w / 2, h / 2 + 2);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }

  let M = null;
  function mats() {
    if (M) return M;
    const std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.85, side: THREE.DoubleSide }, o));
    M = {
      stucco: std({ map: stucco(), roughness: 0.95 }),
      stuccoGrey: std({ map: stucco('#d9d6cf'), roughness: 0.95 }),
      farmWall: std({ map: stucco('#f1eee6'), roughness: 0.95 }),
      roof: std({ map: clayTiles(0), roughness: 0.88 }),
      roofOld: std({ map: clayTiles(14), roughness: 0.9 }),
      barnRoof: std({ color: 0x6b3a2c, map: clayTiles(-20), roughness: 0.9 }),
      barn: std({ map: barnBoards(), roughness: 0.95 }),
      boards: std({ map: brownBoards(), roughness: 0.9 }),
      kiosk: std({ color: 0x62666b, roughness: 0.8 }),
      solar: std({ map: solarPanels(), roughness: 0.25, metalness: 0.4 }),
      slate: std({ map: slate(), roughness: 0.8 }),
      stones: std({ map: stones(), roughness: 1 }),
      heather: std({ map: heather(), roughness: 1 }),
      hedge: std({ map: beech(), roughness: 1 }),
      deck: std({ map: deckTex(), roughness: 0.9 }),
      concrete: std({ color: 0xb9b6ae, roughness: 0.95 }),
      plinth: std({ color: 0xc8c4ba, roughness: 0.95 }),
      fascia: std({ color: 0x4a3426, roughness: 0.8 }),
      soffit: std({ color: 0x8a6a4c, roughness: 0.85 }),
      timber: std({ color: 0x9c7048, roughness: 0.8 }),
      frame: std({ color: 0x33363a, roughness: 0.5, metalness: 0.4 }),
      glass: std({ color: 0x2a3a46, roughness: 0.06, metalness: 0.75 }),
      glassRail: std({ color: 0xa8c4d0, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.3, depthWrite: false }),
      steel: std({ color: 0xdedfe0, roughness: 0.35, metalness: 0.6 }),
      darkSteel: std({ color: 0x2c2e31, roughness: 0.5, metalness: 0.5 }),
      redPanel: std({ color: 0xb3221c, roughness: 0.6 }),
      canvas: std({ color: 0xf3f2ee, roughness: 0.75 }),
      tent: std({ color: 0xf7f7f5, roughness: 0.7, emissive: 0x0b0b0b }),
      tentWin: std({ color: 0xcfd2d4, roughness: 0.4 }),
      chair: std({ color: 0x2a2826, roughness: 0.9 }),
      tableTop: std({ color: 0xd8d4cc, roughness: 0.5 }),
      gutter: std({ color: 0x8d8f91, roughness: 0.45, metalness: 0.5 }),
      lawn: std({ color: 0x5f8a3a, roughness: 1 }),
      pebbles: std({ color: 0xeeeeea, roughness: 0.9 }),
      mulch: std({ color: 0x4a3326, roughness: 1 }),
      shrub: std({ color: 0x3d5e2c, roughness: 1, flatShading: true }),
      flowers: std({ color: 0xd2386a, roughness: 0.9 }),
      flowersW: std({ color: 0xf2eef0, roughness: 0.9 }),
      pot: std({ color: 0x7d736a, roughness: 0.95 }),
      white: std({ color: 0xf2f2f0, roughness: 0.6 }),
      lampHead: std({ color: 0xf2efe6, roughness: 0.5, emissive: 0x302c22 }),
      clockFace: std({ map: signTex('', '#f4f2ea', '#111', 128, 128), roughness: 0.5 }),
      signGolf: std({ map: signTex('GOLF LES BOIS', '#f4f4f2', '#1d5a35', 512, 96, 54), roughness: 0.6 }),
      signRest: std({ map: signTex('RESTAURANT', '#2a2b2d', '#f0e6c8', 512, 96, 56), roughness: 0.6 }),
      flagJura: std({ map: jura(), roughness: 0.8 }),
      flagClub: std({ map: clubFlag(), roughness: 0.8 }),
      flagSwiss: std({ map: swiss(), roughness: 0.8 }),
      line: new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    };
    // a clock face: ticks and hands drawn on the canvas
    { const c = M.clockFace.map.image, g = c.getContext('2d'); g.strokeStyle = '#111'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.stroke();
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.lineWidth = 4; g.beginPath(); g.moveTo(64 + Math.sin(a) * 46, 64 - Math.cos(a) * 46); g.lineTo(64 + Math.sin(a) * 54, 64 - Math.cos(a) * 54); g.stroke(); }
      g.lineWidth = 5; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + 26, 64 - 12); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(64, 64); g.lineTo(60, 18); g.stroke(); M.clockFace.map.needsUpdate = true; }
    return M;
  }

  /* ---------------- geometry batch: (u, y, v) → three local (u, y, −v); one merged mesh per material ---------------- */
  class Batch {
    constructor() { this.parts = new Map(); this.solids = []; }
    add(mat, g) {
      g = g.index ? g.toNonIndexed() : g;
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!this.parts.has(mat)) this.parts.set(mat, []);
      this.parts.get(mat).push(g);
    }
    // planar polygon of [u, y, v] points (convex, ordered); UVs in metres on its own plane
    poly(mat, pts) {
      const P = pts.map(p => new THREE.Vector3(p[0], p[1], -p[2]));
      const e1 = P[1].clone().sub(P[0]); if (e1.lengthSq() < 1e-9) return; e1.normalize();
      const n = P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0])); if (n.lengthSq() < 1e-12) return; n.normalize();
      const e2 = n.clone().cross(e1), mu = mat.map ? mat.map.userData.mu || 1 : 1, mv = mat.map ? mat.map.userData.mv || 1 : 1;
      const pos = [], uv = [], put = p => { pos.push(p.x, p.y, p.z); const d = p.clone().sub(P[0]); uv.push(d.dot(e1) / mu, d.dot(e2) / mv); };
      for (let i = 1; i < P.length - 1; i++) { put(P[0]); put(P[i]); put(P[i + 1]); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
      this.add(mat, g);
    }
    // vertical wall quad from (u0, v0) to (u1, v1), y0 … y1; UV v measured upwards (texture rows stay horizontal)
    wall(mat, u0, v0, u1, v1, y0, y1) { this.poly(mat, [[u0, y0, v0], [u1, y0, v1], [u1, y1, v1], [u0, y1, v0]]); }
    box(mat, u0, u1, v0, v1, y0, y1, rot = 0, solid = null) {
      const W = Math.abs(u1 - u0), H = Math.abs(y1 - y0), D = Math.abs(v1 - v0), g = new THREE.BoxGeometry(W, H, D);
      if (mat.map) { const mu = mat.map.userData.mu || 1, mv = mat.map.userData.mv || 1, uv = g.attributes.uv, dims = [[D, H], [D, H], [W, D], [W, D], [W, H], [W, H]];
        for (let i = 0; i < uv.count; i++) { const [a, b] = dims[Math.floor(i / 4)]; uv.setXY(i, uv.getX(i) * a / mu, uv.getY(i) * b / mv); } }
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(rot).setPosition((u0 + u1) / 2, (y0 + y1) / 2, -(v0 + v1) / 2));
      this.add(mat, g);
      if (solid) this.solids.push([Math.min(u0, u1), Math.max(u0, u1), -Math.max(v0, v1), -Math.min(v0, v1), Math.min(y0, y1), Math.max(y0, y1), solid]);
    }
    cyl(mat, u, y0, v, r0, r1, h, seg = 10) { const g = new THREE.CylinderGeometry(r1, r0, h, seg); g.translate(u, y0 + h / 2, -v); this.add(mat, g); }
    geo(mat, g, u, y, v, rot = 0) { g.applyMatrix4(new THREE.Matrix4().makeRotationY(rot).setPosition(u, y, -v)); this.add(mat, g); }
    build(group) {
      for (const [mat, list] of this.parts) {
        let n = 0; for (const g of list) n += g.attributes.position.count;
        const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
        for (const g of list) { pos.set(g.attributes.position.array, o * 3); nrm.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; g.dispose(); }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.computeBoundingSphere();
        const m = new THREE.Mesh(geo, mat); m.castShadow = !mat.transparent; m.receiveShadow = true; group.add(m);
      }
    }
  }

  /* ---------------- building parts ---------------- */
  // gable roof over u0..u1 × v0..v1 with the eaves at yE; ridge along u (alongU) or v; overhang ov; gable walls in wallMat
  function gable(B, roofM, wallM, u0, u1, v0, v1, yE, rise, alongU, ov = 0.6, ends = [true, true]) {
    const P = (a, b, y) => alongU ? [a, y, b] : [b, y, a];        // a: along the ridge, b: across
    const a0 = alongU ? u0 : v0, a1 = alongU ? u1 : v1, b0 = alongU ? v0 : u0, b1 = alongU ? v1 : u1, bm = (b0 + b1) / 2, half = (b1 - b0) / 2;
    const drop = rise / half * ov, yR = yE + rise;
    for (const [bE, s] of [[b0 - ov, -1], [b1 + ov, 1]]) {
      B.poly(roofM, [P(a0 - ov, bE, yE - drop), P(a1 + ov, bE, yE - drop), P(a1 + ov, bm, yR), P(a0 - ov, bm, yR)]);
      // underside (soffit) a little lower, and the fascia board along the eaves
      B.poly(M.soffit, [P(a0 - ov, bE, yE - drop - 0.14), P(a1 + ov, bE, yE - drop - 0.14), P(a1 + ov, bm, yR - 0.14), P(a0 - ov, bm, yR - 0.14)]);
      B.poly(M.fascia, [P(a0 - ov, bE, yE - drop - 0.2), P(a1 + ov, bE, yE - drop - 0.2), P(a1 + ov, bE, yE - drop + 0.03), P(a0 - ov, bE, yE - drop + 0.03)]);
      for (const aE of [a0 - ov, a1 + ov]) B.poly(M.fascia, [P(aE, bE, yE - drop - 0.2), P(aE, bm, yR - 0.2), P(aE, bm, yR + 0.04), P(aE, bE, yE - drop + 0.04)]);   // verge boards
      // gutter
      const g = new THREE.CylinderGeometry(0.07, 0.07, a1 - a0 + 2 * ov, 6); g.rotateZ(Math.PI / 2); if (!alongU) g.rotateY(Math.PI / 2);
      const c = P((a0 + a1) / 2, bE + s * 0.05, yE - drop - 0.1); g.translate(c[0], c[1], -c[2]); B.add(M.gutter, g);
    }
    B.poly(roofM, [P(a0 - ov, bm - 0.15, yR + 0.08), P(a1 + ov, bm - 0.15, yR + 0.08), P(a1 + ov, bm + 0.15, yR + 0.08), P(a0 - ov, bm + 0.15, yR + 0.08)]);   // ridge tiles
    if (wallM) { if (ends[0]) B.poly(wallM, [P(a0, b0, yE), P(a0, b1, yE), P(a0, bm, yR)]); if (ends[1]) B.poly(wallM, [P(a1, b0, yE), P(a1, b1, yE), P(a1, bm, yR)]); }
  }
  // hip roof, ridge along the longer side
  function hip(B, roofM, u0, u1, v0, v1, yE, rise, ov = 0.6) {
    const U0 = u0 - ov, U1 = u1 + ov, V0 = v0 - ov, V1 = v1 + ov, du = U1 - U0, dv = V1 - V0, yR = yE + rise, yL = yE - rise / (Math.min(du, dv) / 2 - ov) * ov;
    if (du >= dv) { const h = dv / 2, r0 = U0 + h, r1 = U1 - h, vm = (V0 + V1) / 2;
      B.poly(roofM, [[U0, yL, V0], [U1, yL, V0], [r1, yR, vm], [r0, yR, vm]]); B.poly(roofM, [[U1, yL, V1], [U0, yL, V1], [r0, yR, vm], [r1, yR, vm]]);
      B.poly(roofM, [[U0, yL, V1], [U0, yL, V0], [r0, yR, vm]]); B.poly(roofM, [[U1, yL, V0], [U1, yL, V1], [r1, yR, vm]]);
    } else { const h = du / 2, r0 = V0 + h, r1 = V1 - h, um = (U0 + U1) / 2;
      B.poly(roofM, [[U0, yL, V0], [U0, yL, V1], [um, yR, r1], [um, yR, r0]]); B.poly(roofM, [[U1, yL, V1], [U1, yL, V0], [um, yR, r0], [um, yR, r1]]);
      B.poly(roofM, [[U1, yL, V0], [U0, yL, V0], [um, yR, r0]]); B.poly(roofM, [[U0, yL, V1], [U1, yL, V1], [um, yR, r1]]);
    }
    for (const [a, b] of [[[U0, V0], [U1, V0]], [[U1, V0], [U1, V1]], [[U1, V1], [U0, V1]], [[U0, V1], [U0, V0]]])
      B.poly(M.fascia, [[a[0], yL - 0.18, a[1]], [b[0], yL - 0.18, b[1]], [b[0], yL + 0.02, b[1]], [a[0], yL + 0.02, a[1]]]);
    B.poly(M.soffit, [[U0, yL - 0.15, V0], [U1, yL - 0.15, V0], [U1, yL - 0.15, V1], [U0, yL - 0.15, V1]]);
  }
  // a row of windows on a wall facing ±v (side) at v = vf, from u0 to u1: glass with frames and mullions every `pane` m
  function winU(B, u0, u1, vf, side, y0, y1, pane = 1.2, sill = true) {
    const o = side * 0.04;
    B.box(M.glass, u0, u1, vf + o - 0.03, vf + o + 0.03, y0, y1);
    const n = Math.max(1, Math.round((u1 - u0) / pane));
    for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n; B.box(M.frame, u - 0.05, u + 0.05, vf + o * 2 - 0.05, vf + o * 2 + 0.05, y0, y1); }
    B.box(M.frame, u0, u1, vf + o * 2 - 0.05, vf + o * 2 + 0.05, y1 - 0.06, y1 + 0.04); B.box(M.frame, u0, u1, vf + o * 2 - 0.05, vf + o * 2 + 0.05, y0 - 0.04, y0 + 0.06);
    if (sill) B.box(M.gutter, u0 - 0.05, u1 + 0.05, vf + side * 0.02, vf + side * 0.18, y0 - 0.08, y0 - 0.02);
  }
  function winV(B, v0, v1, uf, side, y0, y1, pane = 1.2, sill = true) {
    const o = side * 0.04;
    B.box(M.glass, uf + o - 0.03, uf + o + 0.03, v0, v1, y0, y1);
    const n = Math.max(1, Math.round((v1 - v0) / pane));
    for (let i = 0; i <= n; i++) { const v = v0 + (v1 - v0) * i / n; B.box(M.frame, uf + o * 2 - 0.05, uf + o * 2 + 0.05, v - 0.05, v + 0.05, y0, y1); }
    B.box(M.frame, uf + o * 2 - 0.05, uf + o * 2 + 0.05, v0, v1, y1 - 0.06, y1 + 0.04); B.box(M.frame, uf + o * 2 - 0.05, uf + o * 2 + 0.05, v0, v1, y0 - 0.04, y0 + 0.06);
    if (sill) B.box(M.gutter, uf + side * 0.02, uf + side * 0.18, v0 - 0.05, v1 + 0.05, y0 - 0.08, y0 - 0.02);
  }
  // a block of walls (box) with a plinth that runs down into the ground
  function block(B, wallM, u0, u1, v0, v1, y1, plinth = M.plinth) {
    B.box(wallM, u0, u1, v0, v1, 0.4, y1, 0, 'wall');
    B.box(plinth, u0 - 0.04, u1 + 0.04, v0 - 0.04, v1 + 0.04, -1.5, 0.4);
  }

  /* ---------------- the club house ---------------- */
  const F1 = 2.9;                                   // restaurant floor / terrace level above the entrance square
  function clubhouse(B) {
    // course-side wing (long, two storeys, white) with its east end turning north
    block(B, M.stucco, 0, 30.3, 0, 6.9, 5.6);
    block(B, M.stucco, 23.2, 30.3, 6.9, 25.4, 5.6);
    gable(B, M.roof, M.stucco, -0.4, 30.3, 0, 6.9, 5.6, 3.0, true, 0.7, [true, false]);
    gable(B, M.roof, M.stucco, 23.2, 30.3, 6.9, 25.4, 5.6, 3.0, false, 0.7, [false, true]);
    for (let u = 1.5; u < 22; u += 3.2) { winU(B, u, u + 1.4, 0, -1, 1.0, 2.4, 0.7); winU(B, u, u + 1.4, 0, -1, 3.6, 4.9, 0.7); winU(B, u, u + 1.4, 6.9, 1, 3.6, 4.9, 0.7); }
    for (let v = 1.5; v < 24; v += 3.4) { winV(B, v, v + 1.4, 30.3, 1, 1.0, 2.4, 0.7); winV(B, v, v + 1.4, 30.3, 1, 3.6, 4.9, 0.7); }
    winV(B, 1.5, 5.4, 0, -1, 3.6, 4.9, 1.0);
    // main block: two storeys, steep red roof with the ridge along u, glazed gable towards the terrace
    block(B, M.stucco, -0.9, 23.2, 15, 37.4, 6.2);
    gable(B, M.roof, M.stucco, -0.9, 23.2, 15, 37.4, 6.2, 6.6, true, 0.8);
    for (let u = 1.2; u < 22; u += 3.0) { winU(B, u, u + 1.5, 37.4, 1, 3.7, 5.3, 0.75); winU(B, u, u + 1.5, 15, -1, 3.7, 5.3, 0.75); }
    for (let u = 13; u < 22; u += 3.0) winU(B, u, u + 1.5, 15, -1, 1.0, 2.5, 0.75);
    // dormers with solar panels: a band of panels on the south-east slope (as seen from the air)
    { const half = (37.4 - 15) / 2, slope = Math.atan2(6.6, half);
      const pan = new THREE.PlaneGeometry(14, 4.6); const uv = pan.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 14 / 2.04, uv.getY(i) * 4.6 / 1.68);
      pan.rotateX(-Math.PI / 2); pan.rotateX(slope); B.geo(M.solar, pan, 11, 6.2 + 6.6 * 0.42 + 0.12, 15 + half * 0.42, 0); }
    // glazed gable triangle (towards the terrace, above the restaurant roof)
    { const vm = 26.2; B.poly(M.glass, [[-0.98, 7.9, 19.5], [-0.98, 7.9, 32.9], [-0.98, 11.6, vm]]);
      for (const dv of [-4.4, -2.2, 0, 2.2, 4.4]) { const h = 11.6 - Math.abs(dv) * (3.7 / 6.7); B.box(M.frame, -1.05, -0.95, vm + dv - 0.05, vm + dv + 0.05, 7.9, h); }
      B.box(M.frame, -1.05, -0.95, 19.5, 32.9, 7.85, 7.95); }
    // restaurant in front of the main block: concrete ground floor, glazed upper floor at terrace level, red gable roof
    B.box(M.concrete, -10.9, -0.9, 23.3, 36.8, -1.5, F1, 0, 'wall');
    B.box(M.stuccoGrey, -10.9, -0.9, 23.3, 36.8, F1, F1 + 0.35, 0, 'wall');
    B.box(M.frame, -10.7, -1, 23.5, 36.6, F1 + 0.35, F1 + 3.1, 0, 'wall');                 // inside of the glazing (dark)
    winV(B, 23.6, 36.5, -10.9, -1, F1 + 0.45, F1 + 3.0, 1.35, false);
    winU(B, -10.6, -1.2, 36.8, 1, F1 + 0.45, F1 + 3.0, 1.35, false);
    winU(B, -10.6, -1.2, 23.3, -1, F1 + 0.45, F1 + 3.0, 1.35, false);
    gable(B, M.roof, M.stucco, -11.6, -0.9, 23.3, 36.8, F1 + 3.15, 4.0, true, 0.9, [true, false]);
    { const vm = 30.05; B.poly(M.glass, [[-11.65, F1 + 3.25, 24.6], [-11.65, F1 + 3.25, 35.5], [-11.65, F1 + 6.5, vm]]);        // small glazed gable
      for (const dv of [-2.7, 0, 2.7]) B.box(M.frame, -11.7, -11.6, vm + dv - 0.05, vm + dv + 0.05, F1 + 3.2, F1 + 6.5 - Math.abs(dv) * (3.25 / 5.45)); }
    // ground floor of the restaurant: entrance (dark door, glass) facing the square, small windows
    B.box(M.glass, -9.6, -6.6, 36.8, 36.9, 0.05, 2.3); B.box(M.frame, -9.7, -6.5, 36.8, 37.0, 2.3, 2.45);
    B.box(M.frame, -8.15, -8.05, 36.8, 37.0, 0.05, 2.3);
    B.box(M.signRest, -9.6, -6.6, 36.85, 36.95, 2.5, 2.85);
    winU(B, -5.2, -1.6, 36.8, 1, 0.9, 2.2, 1.2);
    // flat glazed canopy over the terrace on the south side of the restaurant
    B.box(M.darkSteel, -10.9, -0.9, 18.6, 23.3, F1 + 3.0, F1 + 3.2);
    B.box(M.glassRail, -10.9, -0.9, 18.6, 23.3, F1 + 3.21, F1 + 3.25);
    for (const u of [-10.7, -5.9, -1.1]) B.box(M.darkSteel, u - 0.08, u + 0.08, 18.7, 18.86, F1, F1 + 3.0, 0, 'post');
    // annex: pro shop with a glass front and red panels (single storey, low red roof)
    block(B, M.stucco, 0.8, 10.3, 37.4, 58.2, 3.4);
    hip(B, M.roof, 0.8, 10.3, 37.4, 58.2, 3.4, 2.2, 0.9);
    for (let v = 38.8; v < 56; v += 4.3) { winV(B, v, v + 3.4, 0.8, -1, 0.3, 2.7, 1.15, false); B.box(M.redPanel, 0.62, 0.7, v + 0.25, v + 3.15, 0.35, 1.0); }
    B.box(M.signGolf, 0.66, 0.72, 41, 48, 2.8, 3.25);
    for (let v = 39; v < 57; v += 3.6) winV(B, v, v + 1.8, 10.3, 1, 1.0, 2.4, 0.9);
    // stores between the pro shop and the barn (lean-to under the barn eaves, OSM "roof")
    block(B, M.stuccoGrey, 14.7, 33.2, 43.0, 51.3, 3.2);
    { B.poly(M.roof, [[14.1, 3.0, 42.4], [33.8, 3.0, 42.4], [33.8, 5.1, 51.3], [14.1, 5.1, 51.3]]); B.poly(M.stuccoGrey, [[14.7, 3.2, 43], [14.7, 3.2, 51.3], [14.7, 5.1, 51.3]]); B.poly(M.stuccoGrey, [[33.2, 3.2, 43], [33.2, 3.2, 51.3], [33.2, 5.1, 51.3]]); }
    B.box(M.glass, 14.6, 14.66, 44.2, 50, 0.2, 2.6); for (let v = 44.2; v <= 50.1; v += 1.45) B.box(M.frame, 14.56, 14.64, v - 0.05, v + 0.05, 0.2, 2.6);
    // the old timber barn (tall, weathered vertical boards on a concrete plinth, dark red-brown tiled gable roof)
    B.box(M.barn, 14.7, 33.4, 51.3, 62.6, 1.3, 7.0, 0, 'wall');
    B.box(M.concrete, 14.66, 33.44, 51.26, 62.64, -1.5, 1.3);
    gable(B, M.barnRoof, M.barn, 14.7, 33.4, 51.3, 62.6, 7.0, 5.2, true, 0.9);
    B.box(M.redPanel, 14.62, 14.68, 55.6, 56.4, 4.6, 5.0);                                     // little red sign on the gable
    B.box(M.fascia, 14.62, 14.68, 54.6, 59.2, 1.3, 4.4);                                       // big barn door
    for (const dv of [55.0, 56.9, 58.8]) B.box(M.barn, 14.58, 14.64, dv - 0.05, dv + 0.05, 1.3, 4.4);
    B.box(M.glass, 14.62, 14.68, 56.4, 57.4, 8.4, 9.4);
    // the round terrace in front of the restaurant, at the level of the upper floor, on a heather bank
    terrace(B);
  }
  // terrace outline (u, v): a half ellipse west of the restaurant, plus the strip under the canopy
  function terraceOutline() {
    const P = [], cu = -10.9, cvv = 29.5, ru = 12.5, rv = 12.0;
    P.push([-0.9, 18.2], [-10.9, 18.2]);
    for (let k = 0; k <= 24; k++) { const a = -Math.PI / 2 + k / 24 * Math.PI; P.push([cu - Math.cos(a) * ru * (0.9 + 0.1 * Math.cos(a)), cvv + Math.sin(a) * rv]); }
    P.push([-10.9, 41.5], [-10.9, 36.8]);
    return P;
  }
  function terrace(B) {
    const O = terraceOutline(), y = F1, n = O.length;
    // deck (fan triangulation from a point inside – the outline is star-shaped about it)
    const c = [-12, 29.5];
    for (let i = 0; i < n; i++) { const a = O[i], b = O[(i + 1) % n]; B.poly(M.deck, [[c[0], y, c[1]], [a[0], y, a[1]], [b[0], y, b[1]]]); }
    // edge, glass railing, and the heather bank down to the ground
    // outward normal at each outline vertex (average of the two edges; clockwise outline → to the left)
    const ground = (u, v) => { const [x, s] = toXS(u, v); return heightAt(x, s) - H0 - 0.15; };
    const en = i => { const a = O[i], b = O[i + 1], du = b[0] - a[0], dv = b[1] - a[1], L = Math.hypot(du, dv) || 1; return [-dv / L, du / L]; };
    const vn = i => { const p = en(Math.max(1, i - 1)), q = en(Math.min(n - 3, i)); const x = p[0] + q[0], z = p[1] + q[1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
    const W = 4.6, ring = [];
    for (let i = 1; i <= n - 2; i++) { const [nu, nv] = vn(i), p = O[i], mid = [p[0] + nu * W * 0.5, p[1] + nv * W * 0.5], out = [p[0] + nu * W, p[1] + nv * W], gm = ground(...mid), go = ground(...out);
      ring.push({ p, top: [p[0] + nu * 0.05, p[1] + nv * 0.05], mid, out, ym: Math.max(gm, lerp(y - 0.18, gm, 0.55)), go }); }
    for (let k = 0; k < ring.length - 1; k++) {
      const A = ring[k], Bq = ring[k + 1], a = A.p, b = Bq.p;
      B.wall(M.concrete, a[0], a[1], b[0], b[1], y - 0.18, y);
      const nu = (A.top[0] - a[0] + Bq.top[0] - b[0]) * 2, nv = (A.top[1] - a[1] + Bq.top[1] - b[1]) * 2;   // ≈ 0.2 m outwards
      B.wall(M.glassRail, a[0] + nu * 0.5, a[1] + nv * 0.5, b[0] + nu * 0.5, b[1] + nv * 0.5, y, y + 1.05);
      B.box(M.steel, Math.min(a[0], b[0]) - 0.02, Math.max(a[0], b[0]) + 0.02, Math.min(a[1], b[1]) - 0.02, Math.max(a[1], b[1]) + 0.02, y + 1.03, y + 1.08);
      B.poly(M.heather, [[A.top[0], y - 0.18, A.top[1]], [Bq.top[0], y - 0.18, Bq.top[1]], [Bq.mid[0], Bq.ym, Bq.mid[1]], [A.mid[0], A.ym, A.mid[1]]]);
      B.poly(M.heather, [[A.mid[0], A.ym, A.mid[1]], [Bq.mid[0], Bq.ym, Bq.mid[1]], [Bq.out[0], Bq.go, Bq.out[1]], [A.out[0], A.go, A.out[1]]]);
      B.solids.push([Math.min(a[0], b[0]) - 0.1, Math.max(a[0], b[0]) + 0.1, -Math.max(a[1], b[1]) - 0.1, -Math.min(a[1], b[1]) + 0.1, y - 2, y + 1.05, 'wall']);
    }
    // the deck as a solid (people / balls stand on it)
    B.solids.push([-22.5, -10.9, -41, -18.2, -1, y, 'wall']);
    // stairs from the square up to the terrace on its north side (v 41.5 … 47), white steel railings
    const st = 10, run = 5.2, u0 = -9.9, u1 = -7.3, vTop = 41.5;
    for (let i = 0; i < st; i++) { const v0 = vTop + i * run / st, yT = y - (i + 1) * y / (st + 1) + y / (st + 1); B.box(M.concrete, u0, u1, v0, v0 + run / st, -0.5, yT); }
    for (const u of [u0 - 0.05, u1 + 0.05]) {
      const g = new THREE.CylinderGeometry(0.03, 0.03, Math.hypot(run, y), 6); g.rotateX(Math.atan2(run, y)); B.geo(M.steel, g, u, y / 2 + 1.0, vTop + run / 2, 0);
      for (let k = 0; k <= 3; k++) { const v = vTop + k * run / 3, yy = y - k * y / 3; B.box(M.steel, u - 0.025, u + 0.025, v - 0.025, v + 0.025, yy, yy + 1.0); }
    }
    // the bank also runs along the restaurant's north wall to the stairs
    // parasols (big square, white), tables and chairs
    const spots = [[-14.5, 22.5], [-14.8, 30], [-14.5, 37.2], [-20, 26], [-20, 33.5], [-5.5, 20.8]];
    spots.forEach(([u, v], k) => {
      if (k < 5) parasol(B, u, v, y, k % 2 ? 0.35 : 0.1);
      for (const [du, dv] of [[-1.4, 0], [1.4, 0]]) { table(B, u + du, v + dv, y); for (const s of [-1, 1]) chair(B, u + du, v + dv + s * 0.8, y, s); }
    });
  }
  function parasol(B, u, v, y, rot) {
    B.cyl(M.steel, u, y, v, 0.06, 0.05, 2.9, 8);
    B.cyl(M.steel, u, y, v, 0.4, 0.4, 0.08, 12);
    const s = 2.1, h = 0.55, top = y + 3.05;
    const c = [[-s, -s], [s, -s], [s, s], [-s, s]].map(([a, b]) => [a * Math.cos(rot) - b * Math.sin(rot), a * Math.sin(rot) + b * Math.cos(rot)]);
    for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; B.poly(M.canvas, [[u + a[0], top - h, v + a[1]], [u + b[0], top - h, v + b[1]], [u, top, v]]);
      B.poly(M.canvas, [[u + a[0], top - h, v + a[1]], [u + b[0], top - h, v + b[1]], [u + b[0], top - h - 0.22, v + b[1]], [u + a[0], top - h - 0.22, v + a[1]]]); }
  }
  function table(B, u, v, y) { B.box(M.tableTop, u - 0.4, u + 0.4, v - 0.4, v + 0.4, y + 0.72, y + 0.76); B.cyl(M.darkSteel, u, y, v, 0.04, 0.04, 0.72, 6); }
  function chair(B, u, v, y, s) {
    B.box(M.chair, u - 0.24, u + 0.24, v - 0.22, v + 0.22, y + 0.42, y + 0.47);
    B.box(M.chair, u - 0.24, u + 0.24, v + s * 0.2 - 0.03, v + s * 0.2 + 0.03, y + 0.45, y + 0.9);
    for (const [a, b] of [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]]) B.box(M.chair, u + a - 0.02, u + a + 0.02, v + b - 0.02, v + b + 0.02, y, y + 0.42);
  }

  /* ---------------- outbuildings ---------------- */
  function rangeMats() {
    const T = typeof rangeTextures === 'function' ? rangeTextures() : {}, std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.85 }, o));
    if (T.mat) T.mat.userData.mu = T.mat.userData.mv = 1.6;
    const mat = std(T.mat ? { map: T.mat, roughness: 1 } : { color: 0x3f8a4a, roughness: 1 });
    return { mat, tee: std({ color: 0x222222 }), machine: std({ color: 0xc62828, roughness: 0.5 }), dark: std({ color: 0x2a2c2e }), steel: std({ color: 0x5b5f63, roughness: 0.5, metalness: 0.5 }) };
  }

  // range shed (36 × 7 m): the covered hitting bays – dark brown boards, closed towards the road (q = 0), open towards the
  // range (q = W) between white posts, turf mats, solar panels on the roof
  const SHED = { u: -55.2, v: 116.1, a: -26.4 * Math.PI / 180, L: 36.3, W: 7.1 };
  const shedUV = (p, q) => [SHED.u + p * Math.cos(SHED.a) - q * Math.sin(SHED.a), SHED.v + p * Math.sin(SHED.a) + q * Math.cos(SHED.a)];
  const uvShed = (u, v) => { const du = u - SHED.u, dv = v - SHED.v; return [du * Math.cos(SHED.a) + dv * Math.sin(SHED.a), -du * Math.sin(SHED.a) + dv * Math.cos(SHED.a)]; };
  const xsUV = (x, s) => { const dx = x - ORG[0], ds = s - ORG[1]; return [dx * CA + ds * SA, -dx * SA + ds * CA]; };
  const STRIP = [-30.5, -0.6, 0.4, 5.6];           // outdoor tee line west of the shed (p0, p1, q0, q1)
  const BAY = 3.6, NBAY = 10, FLOOR = 0.06;
  function rangeShed(B) {
    const L = SHED.L, W = SHED.W, h = 3.0;
    B.box(M.boards, 0, L, 0, 0.2, 0, h, 0, 'wall');                             // back wall (road side)
    B.box(M.boards, 0, 0.2, 0, W, 0, h, 0, 'wall'); B.box(M.boards, L - 0.2, L, 0, W, 0, h, 0, 'wall');
    for (let k = 0; k <= NBAY; k++) { const p = 0.1 + k * BAY;
      if (k > 0 && k < NBAY) B.box(M.boards, p - 0.06, p + 0.06, 0.2, 3.2, 0, 2.4);     // low partitions at the back of each bay
      B.box(M.white, p - 0.1, p + 0.1, W - 0.2, W, FLOOR, h, 0, 'post'); }
    B.box(M.boards, 0, L, W - 0.25, W, h - 0.45, h);                             // lintel over the open front
    B.box(M.concrete, 0, L, 0, W, -1.2, FLOOR);
    B.box(M.frame, 0.2, L - 0.2, 0.2, W - 0.25, h - 0.02, h - 0.01);
    gable(B, M.roof, M.boards, 0, L, 0, W, h, 1.6, true, 0.6);
    const half = W / 2, sl = Math.atan2(1.6, half), pan = new THREE.PlaneGeometry(L - 1.2, 3.2), uv = pan.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (L - 1.2) / 2.04, uv.getY(i) * 3.2 / 1.68);
    pan.rotateX(-Math.PI / 2); pan.rotateX(sl); B.geo(M.solar, pan, L / 2, h + 0.8 + 0.1, half * 0.5, 0);
    // a bench and a club stand in each bay at the back
    for (let k = 0; k < NBAY; k++) { const p = 0.1 + k * BAY + BAY / 2; B.box(M.timber, p - 0.9, p + 0.9, 0.35, 0.75, 0.42, 0.47); B.box(M.darkSteel, p - 0.8, p - 0.75, 0.4, 0.7, FLOOR, 0.42); B.box(M.darkSteel, p + 0.75, p + 0.8, 0.4, 0.7, FLOOR, 0.42); }
    // the outdoor tee line: concrete strip running west along the edge of the range (ground graded to its level)
    B.box(M.concrete, STRIP[0], STRIP[1], STRIP[2], STRIP[3], -1.2, 0.02);
  }
  // driving range: mats with a ball on a rubber tee in every bay and on the outdoor strip, ball machine (10 balls),
  // target greens, distance boards, old balls in the field; uses the practice logic of js/range.js
  function drivingRange(sh, M2) {
    if (typeof setMatBall !== 'function' || typeof BR === 'undefined') return;
    const B = new Batch(), mats = [], matM = M2.mat, teeM = M2.tee;
    for (let k = 0; k < NBAY; k++) mats.push({ p: 0.1 + k * BAY + BAY / 2, q: SHED.W - 2.3, y0: FLOOR });
    for (let k = 0; k < 7; k++) mats.push({ p: -3 - k * 3.9, q: 2.8, y0: 0.02 });
    sh.updateMatrixWorld(true);
    const W = (p, y, q) => new THREE.Vector3(p, y, -q).applyMatrix4(sh.matrixWorld);
    for (const m of mats) {
      B.box(matM, m.p - 0.8, m.p + 0.8, m.q - 0.8, m.q + 0.8, m.y0, m.y0 + 0.025);
      B.cyl(teeM, m.p, m.y0 + 0.025, m.q + 0.35, 0.016, 0.012, 0.03, 8);
      const w = W(m.p, m.y0 + 0.025 + 0.03 + BR, m.q + 0.35); m.x = w.x; m.y = w.y; m.z = w.z;
      const R = BR * 1.35, base = m.y0 + 0.025 + R;
      m.pileAt = [[-1, 0, 0], [0, 0, 0], [1, 0, 0], [-1, 1, 0], [0, 1, 0], [1, 1, 0], [-0.5, 0.5, 1], [0.5, 0.5, 1], [0, 0.5, 2]]
        .map(([i, j, k]) => { const v = W(m.p + 0.75 + i * 2.05 * R, base + k * 1.6 * R, m.q - 0.5 - j * 2.05 * R); return [v.x, v.y, v.z]; });
      m.on = false; m.pile = 0;
    }
    // ball machine against the back (road-side) wall of the shed near its west end, its front towards the path (−q = local +z)
    const mach = makeBallMachine(M2, '10 BALLS'); mach.position.set(2.2, 0, 0.32); sh.add(mach); mach.updateMatrixWorld(true);
    if (typeof addSolidBox === 'function') addSolidBox(mach.matrixWorld, -0.43, 0.43, -0.3, 0.3, 0, 1.8, 'wall');
    const mp = W(2.2, 0, -1.3);
    B.build(sh);
    // balls (instanced, shared with the practice code)
    const ballGeo = new THREE.SphereGeometry(BR * 1.35, 12, 8), ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
    const matBalls = new THREE.InstancedMesh(ballGeo, ballMat, mats.length), piles = new THREE.InstancedMesh(ballGeo, ballMat, mats.length * 9), field = new THREE.InstancedMesh(ballGeo, ballMat, 900);
    for (const im of [matBalls, piles, field]) { im.frustumCulled = false; world.add(im); }
    matBalls.castShadow = piles.castShadow = true; field.count = 0;
    // range axis: from the middle of the bays towards the far middle of the range (it fans out to the west of the
    // shed's square), in course coordinates; F.course(lateral, distance)
    const c0 = shedUV(SHED.L / 2 - 8, SHED.W), far = [-15, 260], dl = Math.hypot(far[0] - c0[0], far[1] - c0[1]), du = (far[0] - c0[0]) / dl, dv = (far[1] - c0[1]) / dl;
    const [ax, as] = [du * CA - dv * SA, du * SA + dv * CA];
    const F = { rx: ax, rs: as, tx: as, ts: -ax, course: (lat, d) => toXS(c0[0] + du * d + dv * lat, c0[1] + dv * d - du * lat) };
    const r = rng(99), m4 = new THREE.Matrix4();
    for (let i = 0; i < 2000 && field.count < 350; i++) {
      const [x, s] = F.course(-70 + r() * 140, 25 + Math.pow(r(), 0.8) * 190), k = cell(x, s);
      if (k < 0 || CLS[k] !== S_RANGE) continue;
      m4.makeTranslation(x, heightAt(x, s) + BR * 0.6, -s); field.setMatrixAt(field.count++, m4);
    }
    field.instanceMatrix.needsUpdate = true;
    RANGE = { F, mats, matBalls, piles, field, group: sh, machine: { x: mp.x, z: mp.z } };
    for (let i = 0; i < mats.length; i++) { setMatBall(i, false); refreshPile(i); }
    // target greens with flags and distance boards down the range
    for (const [p, q, R, col] of [[8, 55, 5, 0xffd400], [-12, 100, 7, 0xd52b1e], [14, 145, 8, 0x1f6fd6], [-4, 190, 9, 0xffffff]]) {
      const [cx, cs] = F.course(p, q); if (cell(cx, cs) < 0 || CLS[cell(cx, cs)] !== S_RANGE) continue;
      const seg = 40, pos = [cx, heightAt(cx, cs) + 0.03, -cs], idx = [];
      for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, x = cx + Math.cos(t) * R, s = cs + Math.sin(t) * R; pos.push(x, heightAt(x, s) + 0.03, -s); }
      for (let i = 1; i <= seg; i++) idx.push(0, i + 1, i);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const gm = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x6fae45, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 })); gm.receiveShadow = true; world.add(gm);
      const h = heightAt(cx, cs), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.3, 6), M.white); pole.position.set(cx, h + 1.15, -cs); world.add(pole);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.35), new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide })); fl.position.set(cx + 0.25, h + 2.1, -cs); world.add(fl);
    }
    if (typeof boardTexture === 'function') for (const d of [50, 100, 150, 200]) {
      const [x, s] = F.course(0, d); if (cell(x, s) < 0 || CLS[cell(x, s)] !== S_RANGE) continue;
      const h = heightAt(x, s), face = new THREE.MeshStandardMaterial({ map: boardTexture(String(d)) });
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 0.05), [M.white, M.white, M.white, M.white, face, face]);
      board.position.set(x, h + 1.3, -s); board.rotation.y = Math.atan2(F.ts, F.tx) + Math.PI; board.castShadow = true; world.add(board);
      for (const o of [-0.55, 0.55]) { const pp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.3, 0.06), M.white); pp.position.set(x + F.tx * o, h + 0.65, -(s + F.ts * o)); world.add(pp); }
    }
  }
  // ground under the shed and the outdoor tee line is graded flat to the floor level (cut & fill, 4 m banks)
  let PADY = null;
  function padLevel() {
    if (PADY !== null) return PADY;
    const hs = []; for (let p = STRIP[0]; p <= SHED.L; p += 2) for (let q = 0.5; q <= SHED.W; q += 2) { const [x, s] = toXS(...shedUV(p, q)); hs.push(baseHeight(x, s)); }
    hs.sort((a, b) => a - b); return (PADY = hs[Math.floor(hs.length / 2)]);
  }
  function pad(x, s, h) {
    if (!active()) return h;
    const [p, q] = uvShed(...xsUV(x, s)); if (p < STRIP[0] - 6 || p > SHED.L + 6 || q < -6 || q > SHED.W + 6) return h;
    let d = 1e9; for (const [p0, p1, q0, q1] of [[0, SHED.L, 0, SHED.W], STRIP]) d = Math.min(d, Math.hypot(Math.max(p0 - p, p - p1, 0), Math.max(q0 - q, q - q1, 0)));
    if (d > 4) return h;
    return lerp(padLevel() - 0.02, h, smoothstep(0.2, 4, d));
  }
  // chain-link fence (2.2 m) around the range, and a tall ball-stop net along the car park side
  const FENCE = [[-77.7, 134.6], [-91.4, 146.6], [-102.1, 158.5], [-108.5, 166.9], [-110.5, 174.8], [-106.8, 183.1], [-92.6, 201.9], [48.3, 343.7], [74.6, 328.2], [-0.5, 162.7], [-17, 109.5]];
  function fenceTex() {
    const c = cv(128, 128), g = c.getContext('2d'); g.clearRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(40,70,45,0.95)'; g.lineWidth = 2.2;
    for (let i = -128; i <= 256; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke(); g.beginPath(); g.moveTo(i, 128); g.lineTo(i + 128, 0); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
  }
  function fences(group) {
    const B = new Batch(), mesh = new THREE.MeshStandardMaterial({ map: fenceTex(), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.8 });
    const net = new THREE.MeshStandardMaterial({ map: fenceTex(), transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, roughness: 1 });
    mesh.map.userData.mu = mesh.map.userData.mv = 0.9; net.map.userData.mu = net.map.userData.mv = 0.6;
    const yAt = (u, v) => { const [x, s] = toXS(u, v); return heightAt(x, s) - H0; };
    const run = (P, H, mat, postStep, kind, r0 = 0.04) => {
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / postStep));
        for (let k = 0; k < n; k++) {
          const t0 = k / n, t1 = (k + 1) / n, p = [lerp(a[0], b[0], t0), lerp(a[1], b[1], t0)], q = [lerp(a[0], b[0], t1), lerp(a[1], b[1], t1)], yp = yAt(...p), yq = yAt(...q);
          if (waterNear(p) || waterNear(q)) continue;
          B.poly(mat, [[p[0], yp + 0.05, p[1]], [q[0], yq + 0.05, q[1]], [q[0], yq + H, q[1]], [p[0], yp + H, p[1]]]);
          B.cyl(M.darkSteel, p[0], yp - 0.3, p[1], r0, r0, H + 0.35, 6);
          B.solids.push({ seg: [p, q], y0: Math.min(yp, yq) - 0.3, y1: Math.max(yp, yq) + H, kind, t: 0.3 });
        }
        const e = P[P.length - 1]; B.cyl(M.darkSteel, e[0], yAt(...e) - 0.3, e[1], r0, r0, H + 0.35, 6);
      }
    };
    const waterNear = ([u, v]) => { const [x, s] = toXS(u, v); return waterDist(x, s) < 1; };
    run(FENCE, 2.2, mesh, 3, 'net');
    run([[-17, 109.5], [-0.5, 162.7], [12, 190]], 10, net, 9, 'net', 0.09);         // tall net between the range and the car park
    run([[-77.7, 134.6], [-102.1, 158.5], [-108, 168]], 10, net, 9, 'net', 0.09);  // and on the west side by the road
    finish(B, group);
  }
  // dark grey kiosk with a flat roof
  function kiosk(B) {
    const L = 6.0, W = 5.6;
    B.box(M.kiosk, 0, L, 0, W, -0.5, 2.9, 0, 'wall'); B.box(M.darkSteel, -0.25, L + 0.25, -0.25, W + 0.25, 2.9, 3.15);
    B.box(M.glass, 1.2, 4.8, -0.05, 0.02, 0.9, 2.2); B.box(M.white, 1.0, 5.0, -0.08, -0.03, 2.3, 2.75);
    B.box(M.glass, L - 0.02, L + 0.05, 1.5, 2.5, 0, 2.2);
  }
  // white pagoda tent with arched windows
  function tent(B) {
    const s = 2.6, h = 2.4, top = 5.4;
    for (const [a, b] of [[[-s, -s], [s, -s]], [[s, -s], [s, s]], [[s, s], [-s, s]], [[-s, s], [-s, -s]]]) {
      B.wall(M.tent, a[0], a[1], b[0], b[1], 0, h);
      const mu = (a[0] + b[0]) / 2, mv = (a[1] + b[1]) / 2, du = (b[0] - a[0]) / (2 * s), dv = (b[1] - a[1]) / (2 * s), nu = dv, nv = -du;
      for (const off of [-1, 1]) { const cu = mu + du * off * 1.2 + nu * 0.03, cvv = mv + dv * off * 1.2 + nv * 0.03; B.wall(M.tentWin, cu - du * 0.5, cvv - dv * 0.5, cu + du * 0.5, cvv + dv * 0.5, 0.9, 1.9); }
      // concave roof: two bands per side
      const ex = 0.25, e = [a[0] * (s + ex) / s, a[1] * (s + ex) / s], f = [b[0] * (s + ex) / s, b[1] * (s + ex) / s], k = 0.45, m1 = [e[0] * k, e[1] * k], m2 = [f[0] * k, f[1] * k];
      B.poly(M.tent, [[e[0], h - 0.1, e[1]], [f[0], h - 0.1, f[1]], [m2[0], h + 1.1, m2[1]], [m1[0], h + 1.1, m1[1]]]);
      B.poly(M.tent, [[m1[0], h + 1.1, m1[1]], [m2[0], h + 1.1, m2[1]], [0, top, 0]]);
      B.cyl(M.white, a[0], 0, a[1], 0.05, 0.05, h, 6);
    }
    B.cyl(M.white, 0, top, 0, 0.03, 0.01, 0.6, 6);
    B.solids.push([-s, s, -s, s, 0, h, 'wall']);
  }
  // starter's pavilion: hexagon on a stone base, glazed with timber posts, dark slate pyramid roof
  function pavilion(B) {
    const r = 2.5, n = 6, c = [];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + Math.PI / 6; c.push([Math.cos(a) * r, Math.sin(a) * r]); }
    for (let i = 0; i < n; i++) {
      const a = c[i], b = c[(i + 1) % n];
      B.wall(M.stones, a[0], a[1], b[0], b[1], -0.5, 1.0);
      B.wall(M.glass, a[0] * 0.97, a[1] * 0.97, b[0] * 0.97, b[1] * 0.97, 1.0, 2.8);
      B.cyl(M.timber, a[0], 1.0, a[1], 0.09, 0.09, 1.8, 6);
      B.wall(M.timber, a[0], a[1], b[0], b[1], 2.8, 3.05);
      const A = [a[0] * 1.3, a[1] * 1.3], Bq = [b[0] * 1.3, b[1] * 1.3];
      B.poly(M.slate, [[A[0], 2.85, A[1]], [Bq[0], 2.85, Bq[1]], [0, 4.6, 0]]);
      B.poly(M.stones, [[a[0] * 1.04, 1.0, a[1] * 1.04], [b[0] * 1.04, 1.0, b[1] * 1.04], [b[0] * 1.04, 1.06, b[1] * 1.04], [a[0] * 1.04, 1.06, a[1] * 1.04]]);
    }
    B.poly(M.frame, c.map(p => [p[0], 2.9, p[1]]));
    B.solids.push([-r, r, -r * 0.87, r * 0.87, 0, 3.0, 'wall']);
  }
  // farm of the horse foundation across the road: white walls, huge low red roof (Jura farmhouse) and a wing
  function farm(B) {
    block(B, M.farmWall, 0, 27, 0, 26.5, 5.2);
    gable(B, M.roofOld, M.farmWall, 0, 27, 0, 26.5, 5.2, 6.4, true, 1.1);
    block(B, M.farmWall, 27, 39.7, 0, 9.9, 3.6);
    gable(B, M.roofOld, M.farmWall, 26.4, 39.7, 0, 9.9, 3.6, 2.6, true, 0.8, [false, true]);
    for (let p = 2; p < 25; p += 3.3) { winU(B, p, p + 1.1, 0, -1, 1.2, 2.4, 0.55); winU(B, p, p + 1.1, 0, -1, 3.4, 4.5, 0.55); }
    for (let q = 2.5; q < 24; q += 3.5) winV(B, q, q + 1.1, 0, -1, 1.2, 2.4, 0.55);
    B.box(M.fascia, 9, 12.5, 26.5, 26.6, 0, 4.4); B.box(M.fascia, 15, 18.5, 26.5, 26.6, 0, 4.4);            // barn doors (back)
    B.box(M.fascia, 30, 33, -0.08, 0.02, 0, 2.6); B.box(M.fascia, 34.5, 37.5, -0.08, 0.02, 0, 2.6);          // stable doors
  }

  /* ---------------- surroundings ---------------- */
  // parking: frame from the OSM polygon (origin at its south-east corner, p along the long side, q across)
  const PK = { o: [8.6, 63.8], a: Math.atan2(131.6 - 63.8, 29.3 - 8.6), L: 70.9, W: 35.6 };
  const pk = (p, q) => [PK.o[0] + p * Math.cos(PK.a) - q * Math.sin(PK.a), PK.o[1] + p * Math.sin(PK.a) + q * Math.cos(PK.a)];
  const ROWS = [[0.6, 1], [16.7, -1], [16.9, 1], [33.0, -1]];        // q of the kerb-side end of each row of stalls, direction into the stall
  function parking(group) {
    const B = new Batch();
    // painted stall lines
    for (const [q0, d] of ROWS) for (let p = 3; p <= 67.01; p += 2.55) {
      const a = pk(p, q0), b = pk(p, q0 + d * 4.9), [x0, s0] = toXS(...a), [x1, s1] = toXS(...b);
      const h0 = heightAt(x0, s0) - H0 + 0.035, h1 = heightAt(x1, s1) - H0 + 0.035, nu = (b[1] - a[1]) / 4.9 * 0.06, nv = -(b[0] - a[0]) / 4.9 * 0.06;
      B.poly(M.line, [[a[0] - nu, h0, a[1] - nv], [b[0] - nu, h1, b[1] - nv], [b[0] + nu, h1, b[1] + nv], [a[0] + nu, h0, a[1] + nv]]);
    }
    B.build(group);
    // parked cars (instanced: body in the car's colour, glass, wheels)
    const r = rng(2024), cols = [0xf2f2f0, 0xf2f2f0, 0x1b1c1e, 0x1b1c1e, 0x8a8d90, 0xb8bbbe, 0xb8bbbe, 0x23365e, 0x6c7378, 0x8f1d1d, 0x2f4f3a, 0xd9d4c6, 0x3e6fa8];
    const spots = [];
    for (const [q0, d] of ROWS) for (let p = 3 + 1.275; p < 67; p += 2.55) if (r() < 0.7) spots.push([p + (r() - 0.5) * 0.25, q0 + d * 2.5, d, r()]);
    carInstances(group, spots.map(([p, q, d, k]) => { const [u, v] = pk(p, q); return { u, v, yaw: PK.a + (d > 0 ? Math.PI / 2 : -Math.PI / 2) + (r() - 0.5) * 0.06, col: cols[Math.floor(r() * cols.length)], suv: k < 0.3, van: k > 0.95 }; }));
    // a few cars on the entrance square (as in the photos)
    carInstances(group, [{ u: 1.0, v: 61.5, yaw: 0.2, col: 0x2a4fa0 }, { u: -4, v: 64.5, yaw: 1.4, col: 0x6b6e70, suv: true }]);
  }
  function carInstances(group, list) {
    if (!list.length) return;
    const body = new THREE.BoxGeometry(4.3, 0.72, 1.78); body.translate(0, 0.66, 0);
    const cabin = new THREE.BoxGeometry(2.3, 0.56, 1.52);
    { const p = cabin.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * 0.78 - 0.15); p.setZ(i, p.getZ(i) * 0.9); } cabin.translate(-0.2, 1.3, 0); cabin.computeVertexNormals(); }
    const roof = new THREE.BoxGeometry(1.7, 0.06, 1.38); roof.translate(-0.35, 1.6, 0);
    const wheel = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 12); wheel.rotateX(Math.PI / 2);
    const mBody = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0.15 }), mGl = new THREE.MeshStandardMaterial({ color: 0x1a2128, roughness: 0.08, metalness: 0.8 }), mW = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 });
    const iB = new THREE.InstancedMesh(body, mBody, list.length), iR = new THREE.InstancedMesh(roof, mBody, list.length), iC = new THREE.InstancedMesh(cabin, mGl, list.length), iW = new THREE.InstancedMesh(wheel, mW, list.length * 4);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    list.forEach((o, i) => {
      const [x, s] = toXS(o.u, o.v), y = heightAt(x, s) - H0 - 0.02;
      q.setFromAxisAngle(Y, o.yaw); S.set(o.van ? 1.12 : 1, o.suv ? 1.17 : o.van ? 1.3 : 1, o.suv || o.van ? 1.04 : 1);
      P.set(o.u, y, -o.v); m.compose(P, q, S);
      iB.setMatrixAt(i, m); iC.setMatrixAt(i, m); iR.setMatrixAt(i, m); iB.setColorAt(i, c.setHex(o.col)); iR.setColorAt(i, c);
      let k = 0; for (const [a, b] of [[1.35, 0.78], [1.35, -0.78], [-1.35, 0.78], [-1.35, -0.78]]) {
        const w = new THREE.Vector3(a * S.x, 0.33, b).applyQuaternion(q); m.makeRotationY(o.yaw).setPosition(o.u + w.x, y + 0.33, -o.v + w.z); iW.setMatrixAt(i * 4 + k++, m); }
      if (typeof addSolidBox === 'function') { const mw = new THREE.Matrix4().compose(new THREE.Vector3(o.u, y, -o.v), q, new THREE.Vector3(1, 1, 1)); group.updateMatrixWorld(true); addSolidBox(new THREE.Matrix4().multiplyMatrices(group.matrixWorld, mw), -2.15, 2.15, -0.89, 0.89, 0, 1.5 * S.y, 'furniture'); }
    });
    for (const im of [iB, iR, iC, iW]) { im.castShadow = im.receiveShadow = true; im.instanceMatrix.needsUpdate = true; group.add(im); }
  }
  // the access road "Les Murs" (OSM, in u, v): hedge on the right, gravel walk with timber edging and lamps on the left
  const ROAD = [[-114.6, 152.8], [-70.7, 105.3], [-28, 62.8]];
  function alongRoad(d0, d1, off, step) {          // points at distance d along the road, offset to the right (+) / left (−)
    const out = []; let acc = 0;
    for (let i = 0; i < ROAD.length - 1; i++) {
      const a = ROAD[i], b = ROAD[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), tu = (b[0] - a[0]) / L, tv = (b[1] - a[1]) / L, nu = tv, nv = -tu;
      for (let d = Math.max(d0, acc); d <= Math.min(d1, acc + L); d += step) { const t = d - acc; out.push([a[0] + tu * t + nu * off, a[1] + tv * t + nv * off, Math.atan2(-tv, tu)]); }
      acc += L;
    }
    return out;
  }
  function roadside(B) {
    // beech hedge (≈ 2.1 m high, 1.1 m wide) along the right side, ending before the starter's pavilion
    const H = alongRoad(22, 70, 4.3, 1.5);
    for (let i = 0; i < H.length - 1; i++) {
      const a = H[i], b = H[i + 1], du = b[0] - a[0], dv = b[1] - a[1], L = Math.hypot(du, dv), nu = dv / L * 0.55, nv = -du / L * 0.55;
      const [xa, sa] = toXS(a[0], a[1]), [xb, sb] = toXS(b[0], b[1]), ya = heightAt(xa, sa) - H0 - 0.1, yb = heightAt(xb, sb) - H0 - 0.1, top = 2.1;
      B.poly(M.hedge, [[a[0] - nu, ya, a[1] - nv], [b[0] - nu, yb, b[1] - nv], [b[0] - nu * 0.8, yb + top, b[1] - nv * 0.8], [a[0] - nu * 0.8, ya + top, a[1] - nv * 0.8]]);
      B.poly(M.hedge, [[a[0] + nu, ya, a[1] + nv], [b[0] + nu, yb, b[1] + nv], [b[0] + nu * 0.8, yb + top, b[1] + nv * 0.8], [a[0] + nu * 0.8, ya + top, a[1] + nv * 0.8]]);
      B.poly(M.hedge, [[a[0] - nu * 0.8, ya + top, a[1] - nv * 0.8], [b[0] - nu * 0.8, yb + top, b[1] - nv * 0.8], [b[0] + nu * 0.8, yb + top, b[1] + nv * 0.8], [a[0] + nu * 0.8, ya + top, a[1] + nv * 0.8]]);
      if (i === 0 || i === H.length - 2) { const e = i === 0 ? a : b, ye = i === 0 ? ya : yb; B.poly(M.hedge, [[e[0] - nu, ye, e[1] - nv], [e[0] + nu, ye, e[1] + nv], [e[0] + nu * 0.8, ye + top, e[1] + nv * 0.8], [e[0] - nu * 0.8, ye + top, e[1] - nv * 0.8]]); }
      B.solids.push({ seg: [a, b], y0: Math.min(ya, yb), y1: Math.max(ya, yb) + top, kind: 'hedge' });
    }
    // timber edging along both sides of the gravel walk, lamp posts every ~24 m
    for (const off of [-4.0, -6.3]) {
      const E = alongRoad(8, 92, off, 2);
      for (let i = 0; i < E.length - 1; i++) { const a = E[i], b = E[i + 1], [x, s] = toXS(a[0], a[1]), y = heightAt(x, s) - H0;
        const du = b[0] - a[0], dv = b[1] - a[1], L = Math.hypot(du, dv) || 1, nu = dv / L * 0.06, nv = -du / L * 0.06;
        B.poly(M.timber, [[a[0] - nu, y + 0.1, a[1] - nv], [b[0] - nu, y + 0.1, b[1] - nv], [b[0] + nu, y + 0.1, b[1] + nv], [a[0] + nu, y + 0.1, a[1] + nv]]);
        B.poly(M.timber, [[a[0] + nu, y - 0.05, a[1] + nv], [b[0] + nu, y - 0.05, b[1] + nv], [b[0] + nu, y + 0.1, b[1] + nv], [a[0] + nu, y + 0.1, a[1] + nv]]); }
    }
    for (const [u, v] of alongRoad(14, 96, -7.0, 24).map(p => [p[0], p[1]]).concat([[-24, 66], [-2, 66], [20, 68], [-14, 120], [10, 112]])) lamp(B, u, v);
  }
  function lamp(B, u, v) {
    const [x, s] = toXS(u, v), y = heightAt(x, s) - H0;
    B.cyl(M.darkSteel, u, y - 0.3, v, 0.08, 0.055, 4.9, 8);
    B.cyl(M.darkSteel, u, y + 4.6, v, 0.17, 0.2, 0.32, 10); B.cyl(M.lampHead, u, y + 4.45, v, 0.15, 0.17, 0.15, 10);
    B.solids.push([u - 0.1, u + 0.1, -v - 0.1, -v + 0.1, y, y + 4.9, 'post']);
  }
  // in front of the club house: lawn island with the big ash, flower beds with white pebbles, flag poles, planters
  function frontage(B) {
    const yAt = (u, v) => { const [x, s] = toXS(u, v); return heightAt(x, s) - H0; };
    // round lawn island with a kerb
    { const cu = -8.5, cvv = 51, r = 4.6, y = yAt(cu, cvv); const g = new THREE.CylinderGeometry(r, r + 0.05, 0.3, 32); B.geo(M.lawn, g, cu, y - 0.05, cvv);
      const k = new THREE.CylinderGeometry(r + 0.18, r + 0.18, 0.18, 32, 1, true); B.geo(M.concrete, k, cu, y + 0.0, cvv); }
    // flower bed at the foot of the terrace bank, along the square: mulch, a white pebble border, small shrubs and roses
    const bed = [[-25, 42.5], [-12.5, 43.6], [-12, 46], [-24.5, 46.6]];
    { const y = yAt(-18, 44.5); B.poly(M.mulch, bed.map(([u, v]) => [u, y + 0.06, v])); }
    for (let i = 0; i < 4; i++) { const a = bed[i], b = bed[(i + 1) % 4]; for (let t = 0; t < 1; t += 0.08) { const u = lerp(a[0], b[0], t), v = lerp(a[1], b[1], t), y = yAt(u, v); B.geo(M.pebbles, new THREE.SphereGeometry(0.16, 6, 4), u, y + 0.05, v); } }
    const r = rng(77);
    for (let i = 0; i < 16; i++) { const u = lerp(-24, -13, r()), v = lerp(43.3, 45.9, r()), y = yAt(u, v), s = 0.3 + r() * 0.25; const g = new THREE.IcosahedronGeometry(s, 0); g.scale(1, 0.8, 1); B.geo(r() < 0.3 ? M.flowers : M.shrub, g, u, y + s * 0.7, v); }
    // a long low juniper at the corner of the bed (as in the photos)
    { const g = new THREE.SphereGeometry(1, 10, 6); g.scale(2.2, 0.55, 1.1); B.geo(M.shrub, g, -12.8, yAt(-12.8, 45) + 0.25, 45.2); }
    // four flag poles in the bed: club flag, two Jura flags, the Swiss flag
    FLAGS.length = 0;
    [[-14.5, 44.6, M.flagClub], [-17.5, 44.4, M.flagJura], [-20.5, 44.2, M.flagJura], [-23.5, 44.0, M.flagSwiss]].forEach(([u, v, fm]) => {
      const y = yAt(u, v); B.cyl(M.white, u, y - 0.3, v, 0.07, 0.045, 10.3, 8); B.cyl(M.white, u, y + 10, v, 0.08, 0.08, 0.12, 8);
      B.solids.push([u - 0.08, u + 0.08, -v - 0.08, -v + 0.08, y, y + 10, 'post']);
      FLAGS.push({ u, v, y: y + 9.9, mat: fm });
    });
    // planters with flowers along the pro shop and at the restaurant door
    for (const [u, v] of [[-0.6, 39.5], [-0.6, 46], [-0.6, 52.5], [-0.6, 57.4], [-10.6, 38], [-6.2, 37.7]]) { const y = yAt(u, v);
      B.box(M.pot, u - 0.5, u + 0.5, v - 0.5, v + 0.5, y - 0.1, y + 0.55, 0, 'furniture'); const g = new THREE.SphereGeometry(0.55, 8, 6); g.scale(1, 0.55, 1); B.geo(M.flowers, g, u, y + 0.62, v); }
    // the clock on a post and a bench next to the starter's pavilion
    { const u = -57.5, v = 90.5, y = yAt(u, v); B.cyl(M.darkSteel, u, y - 0.2, v, 0.06, 0.06, 3.0, 8); const g = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 24); g.rotateX(Math.PI / 2);
      B.geo(M.clockFace, g, u, y + 3.05, v, -0.79); B.solids.push([u - 0.08, u + 0.08, -v - 0.08, -v + 0.08, y, y + 3.3, 'post']); }
  }
  // flags (animated by update())
  const FLAGS = [];
  let FLAG_MESHES = [];
  function makeFlags(group) {
    FLAG_MESHES = FLAGS.map(f => {
      const g = new THREE.PlaneGeometry(1.8, 1.2, 12, 4); g.translate(0.9, -0.6, 0);
      const m = new THREE.Mesh(g, f.mat.clone()); m.material.side = THREE.DoubleSide; m.position.set(f.u + 0.08, f.y, -f.v); m.castShadow = true;
      m.userData.base = g.attributes.position.array.slice(); group.add(m); return m;
    });
  }

  /* ---------------- placement ---------------- */
  const sub = (root, u, v, deg, y = 0) => { const g = new THREE.Group(); g.position.set(u, y, -v); g.rotation.y = deg * Math.PI / 180; root.add(g); return g; };
  function finish(B, g) {
    B.build(g); g.updateMatrixWorld(true);
    if (typeof addSolidBox !== 'function') return;
    for (const s of B.solids) {
      if (s.seg) { const a = new THREE.Vector3(s.seg[0][0], 0, -s.seg[0][1]).applyMatrix4(g.matrixWorld), b = new THREE.Vector3(s.seg[1][0], 0, -s.seg[1][1]).applyMatrix4(g.matrixWorld);
        addSolidSegment(a.x, a.z, b.x, b.z, s.t || 1.1, s.y0 + H0, s.y1 + H0, s.kind); continue; }
      addSolidBox(g.matrixWorld, s[0], s[1], s[2], s[3], s[4], s[5], s[6]);
    }
  }
  let ROOT = null;
  function build() {
    if (!active()) return;
    mats();
    // ground floor level: median height under the main building
    const hs = []; for (let u = 0; u <= 30; u += 3) for (let v = 0; v <= 37; v += 3) { const [x, s] = toXS(u, v); hs.push(heightAt(x, s)); }
    hs.sort((a, b) => a - b); H0 = hs[Math.floor(hs.length / 2)];
    ROOT = new THREE.Group(); ROOT.position.set(ORG[0], H0, -ORG[1]); ROOT.rotation.y = ANG; world.add(ROOT); ROOT.updateMatrixWorld(true);
    const yAt = (u, v) => { const [x, s] = toXS(u, v); return heightAt(x, s) - H0; };
    let B = new Batch(); clubhouse(B); frontage(B); roadside(B); finish(B, ROOT);
    // outbuildings in their own frames (OSM footprints)
    const minY = (g, pts) => Math.min(...pts.map(([u, v]) => yAt(u, v)));
    const sh = sub(ROOT, SHED.u, SHED.v, SHED.a * 180 / Math.PI); sh.position.y = padLevel() - H0; B = new Batch(); rangeShed(B); finish(B, sh);
    for (let k = 0; k < NBAY; k++) { const p = 0.1 + k * BAY + BAY / 2;                 // the benches at the back of the bays: solid, two seats each
      BENCH.add(sh.matrixWorld, p, FLOOR - 0.02, -0.55, -1, 0.9, 0.2, true); addSolidBox(sh.matrixWorld, p - 0.9, p + 0.9, -0.75, -0.35, 0, 0.47, 'furniture'); }
    if (typeof makeBallMachine === 'function') drivingRange(sh, rangeMats());
    fences(ROOT);
    const ki = sub(ROOT, -37.9, 91.5, -28.7); ki.position.y = yAt(-35, 92.5) + 0.0; B = new Batch(); kiosk(B); finish(B, ki);
    const te = sub(ROOT, -44.5, 96.5, -26.4); te.position.y = yAt(-44.5, 96.5); B = new Batch(); tent(B); finish(B, te);
    const pv = sub(ROOT, -62.3, 85.6, 0); pv.position.y = yAt(-62.3, 85.6) - 0.1; B = new Batch(); pavilion(B); finish(B, pv);
    const fm = sub(ROOT, 5.8, -47.5, -7.27); fm.position.y = minY(fm, [[5.8, -47.5], [45, -52.5], [9.4, -21.2], [35.8, -24.8]]); B = new Batch(); farm(B); finish(B, fm);
    parking(ROOT);
    makeFlags(ROOT);
    ROOT.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  }
  function update(dt, t) {
    if (!FLAG_MESHES.length) return;
    const w = typeof wind !== 'undefined' ? wind : { x: 1, z: 0 }, sp = Math.min(1, Math.hypot(w.x, w.z) / 6 + 0.25);
    // wind direction in the root frame
    const yaw = Math.atan2(-w.z, w.x) - ANG;
    for (const m of FLAG_MESHES) {
      m.rotation.y = yaw;
      const p = m.geometry.attributes.position, b = m.userData.base;
      for (let i = 0; i < p.count; i++) { const x = b[i * 3], y = b[i * 3 + 1]; p.setZ(i, Math.sin(x * 2.6 - t * 7 * sp + y * 0.4) * 0.14 * x * sp); p.setY(i, y - (1 - sp) * x * 0.35); }
      p.needsUpdate = true; m.geometry.computeVertexNormals();
    }
  }

  /* ---------------- extra map features: asphalt square & terrace (hard ground), gravel walk ---------------- */
  function addFeatures() {
    if (!active()) return;
    const P = pts => { const q = pts.map(([u, v]) => toXS(u, v)); q.push(q[0].slice()); return q; };
    const add = (list, f) => { f.bb = bbox(f.pts, f.w || 0); list.push(f); };
    // entrance square between the car park, the pro shop and the terrace; service strip along the barn
    add(FEAT.parking, { t: { a: 'parking', lb: 'square' }, pts: P([[-33, 40.5], [0.7, 40.5], [0.7, 59], [14.6, 58.5], [14.6, 68], [-2, 70], [-30, 74]]) });
    add(FEAT.parking, { t: { a: 'parking', lb: 'terrace' }, pts: P(terraceOutline()) });
    // the range shed and the outdoor tee line: hard walkable ground (the OSM building would block walking into the bays)
    for (let i = FEAT.buildings.length - 1; i >= 0; i--) { const b = FEAT.buildings[i].bb; if (b[0] < 127 && b[2] > 127 && b[1] < 387 && b[3] > 387) FEAT.buildings.splice(i, 1); }
    const shedPts = q => P(q.map(([p, qq]) => shedUV(p, qq)));
    add(FEAT.parking, { t: { a: 'parking', lb: 'bays' }, pts: shedPts([[0, 0], [SHED.L, 0], [SHED.L, SHED.W], [0, SHED.W]]) });
    add(FEAT.parking, { t: { a: 'parking', lb: 'teeline' }, pts: shedPts([[STRIP[0], STRIP[2]], [STRIP[1], STRIP[2]], [STRIP[1], STRIP[3]], [STRIP[0], STRIP[3]]]) });
    // gravel walk along the access road (left side, opposite the hedge)
    const walk = alongRoad(6, 94, -5.15, 4).map(([u, v]) => toXS(u, v));
    add(FEAT.paths, { t: { hw: 'footway', lb: 'walk' }, pts: walk, w: 2.2 });
  }

  // the big ash on the lawn island in front of the entrance (its lidar trunk stands on the new asphalt, so it is re-added)
  function addTrees() {
    if (!active() || typeof addLidarTree !== 'function') return;
    for (const [u, v, h, r] of [[-8.5, 51, 19, 6.5]]) { const [x, s] = toXS(u, v); addLidarTree(x, s, h, r, false); }
  }
  return { build, update, addFeatures, addTrees, pad, toXS, get root() { return ROOT; } };
})();

// hook into the course build (no edits to the shared files beyond loading this script)
if (typeof loadFeatures === 'function') { const _lf = loadFeatures; loadFeatures = function loadFeatures(raw) { _lf(raw); LESBOIS.addFeatures(); }; }
if (typeof buildBuildings === 'function') { const _bb = buildBuildings; buildBuildings = function buildBuildings() { _bb(); LESBOIS.build(); }; }
if (typeof updateVegetation === 'function') { const _uv = updateVegetation; let _t = 0; updateVegetation = function updateVegetation(dt) { _uv(dt); _t += dt; LESBOIS.update(dt, _t); }; }
if (typeof buildTreeMeshes === 'function') { const _bt = buildTreeMeshes; buildTreeMeshes = function buildTreeMeshes() { LESBOIS.addTrees(); _bt(); }; }
if (typeof rangePad === 'function') { const _rp = rangePad; rangePad = function rangePad(x, s, h) { return LESBOIS.pad(x, s, _rp(x, s, h)); }; }
// the OSM blocks of the club house area are replaced by the model (buildings.js skips footprints that contain these points)
if (typeof CUSTOM_HOUSES_ALL !== 'undefined') CUSTOM_HOUSES_ALL.LesBois = [[215, 340], [208, 377], [214, 368], [127, 387], [140, 374], [121, 352], [262, 300]].map(at => ({ at, build: () => new THREE.Group() }));
