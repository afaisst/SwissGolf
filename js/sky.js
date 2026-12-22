// SwissGolf – sky, sun, drifting clouds and a small weather model (cloud cover, haze, light)
'use strict';

// Weather settings. Change WEATHER.preset (or call setWeather) – the sky, clouds, fog and sunlight follow.
const WEATHER_PRESETS = {
  sunny:    { cover: 0.18, density: 0.8, haze: 0.35, sun: 1.0, label: 'Sunny' },
  fair:     { cover: 0.42, density: 0.9, haze: 0.5, sun: 0.9, label: 'Fair' },
  cloudy:   { cover: 0.68, density: 1.0, haze: 0.75, sun: 0.55, label: 'Cloudy' },
  overcast: { cover: 0.92, density: 1.1, haze: 1.0, sun: 0.3, dark: 0.25, label: 'Overcast' },
  // fog: the fog closes over the sky as well – no sky dome, no clouds, just the fog colour all around
  fog:      { cover: 0.85, density: 1.0, haze: 1.0, sun: 0.35, fog: [8, 190], fogCol: [0.74, 0.77, 0.80], hideSky: true, label: 'Fog' },
  // rain: dark, low cloud deck over a grey sky, dim light
  rain:     { cover: 1.0, density: 1.4, haze: 1.0, sun: 0.12, rain: 1, fog: [40, 700], fogCol: [0.36, 0.39, 0.42], dark: 0.75, hideSky: true, exposure: 0.78, label: 'Rain' },
};
// wind strength ranges (m/s); direction is random per hole, gusts ±25 %
const WIND_LEVELS = { calm: { range: [0, 0.8], label: 'No wind' }, medium: { range: [2.5, 5.5], label: 'Medium' }, strong: { range: [7, 11], label: 'Strong' } };
const WEATHER = { rain: 0, fog: null, wind: (() => { try { return localStorage.getItem('swissgolf.wind') || 'medium'; } catch (e) { return 'medium'; } })(),
  preset: (() => { try { return localStorage.getItem('swissgolf.weather') || 'fair'; } catch (e) { return 'fair'; } })(), cover: 0.42, density: 0.9, haze: 0.5, sun: 0.9, cloudOffset: new THREE.Vector2() };
let skyMesh = null, cloudMesh = null, rainMesh = null, envSky = null, envScene = null, pmremGen = null;
// Time of day. The game clock (WEATHER.clock, minutes after midnight, Swiss summer time) starts at the tee time
// chosen on the front page and then runs in real time. The sun's position comes from the real solar geometry for a
// mid-July day in Switzerland (sunrise ≈ 05:50, sunset ≈ 21:20); light colour, strength, haze and exposure follow
// the sun's elevation, with a warm low sun in the morning and a redder one in the evening, and a dim, blue moonlight at night.
const DAYCFG = { lat: 47.4, lon: 8.5, doy: 196, utc: 2 };
// light presets by sun elevation (compass azimuth 0 = north, 90 = east)
const TOD_PRESETS = {
  morning: { col: [1.0, 0.74, 0.5], light: 0.82, fog: [1.02, 0.93, 0.86], hemi: [0.86, 0.86, 0.92], exp: 0.94, amb: 1, cloud: 1 },
  midday:  { col: [1.0, 0.95, 0.86], light: 1.0,  fog: [1, 1, 1],          hemi: [0.81, 0.90, 1.0],  exp: 1.0,  amb: 1, cloud: 1 },
  evening: { col: [1.0, 0.5, 0.25], light: 0.72, fog: [1.06, 0.86, 0.72], hemi: [0.92, 0.80, 0.80], exp: 0.9,  amb: 1, cloud: 1 },
  dusk:    { col: [0.95, 0.45, 0.35], light: 0.25, fog: [0.62, 0.55, 0.62], hemi: [0.70, 0.66, 0.85], exp: 0.86, amb: 0.6, cloud: 0.55 },
  night:   { col: [0.62, 0.72, 1.0], light: 0.14, fog: [0.16, 0.2, 0.3],   hemi: [0.45, 0.55, 0.95], exp: 0.8,  amb: 0.28, cloud: 0.1 },
};
const D2R = Math.PI / 180;
function sunPosition(min) {
  const { lat, lon, doy, utc } = DAYCFG, g = 2 * Math.PI / 365 * (doy - 1 + (min / 60 - utc - 12) / 24);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = ((min - 60 * utc + 4 * lon + eqt) / 4 - 180) * D2R, la = lat * D2R;
  const el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha)) / D2R;
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) / D2R + 180;
  return { az, el };
}
const lerpP = (a, b, w) => { const o = {}; for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => v + (b[k][i] - v) * w) : a[k] + (b[k] - a[k]) * w; return o; };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// light parameters for a sun elevation; am = before noon (morning colours) or after (evening colours)
function todParams(el, am) {
  const low = am ? TOD_PRESETS.morning : TOD_PRESETS.evening;
  if (el >= 6) return lerpP(low, TOD_PRESETS.midday, smooth(6, 40, el));
  if (el >= -3) return lerpP(TOD_PRESETS.dusk, low, smooth(-3, 6, el));
  return lerpP(TOD_PRESETS.night, TOD_PRESETS.dusk, smooth(-12, -3, el));
}
const skySunDir = new THREE.Vector3();
const TEE_DEFAULT = 600;                               // 10:00
WEATHER.clock = (() => { try {
  const v = localStorage.getItem('swissgolf.teetime'); if (v !== null && isFinite(+v)) return +v;
  return { morning: 480, midday: 720, evening: 1140 }[localStorage.getItem('swissgolf.tod')] || TEE_DEFAULT;
} catch (e) { return TEE_DEFAULT; } })();
WEATHER.sunEl = 40; WEATHER.am = true;
function placeSun(min) {
  const { az, el } = sunPosition(min), am = min < 13 * 60 + 30;    // solar noon ≈ 13:30 in summer time
  WEATHER.sunEl = el; WEATHER.am = am;
  // world: +X = east, -Z = north; three's spherical theta 0 = +Z (south), 90° = +X (east) → theta = 180° - azimuth
  skySunDir.setFromSphericalCoords(1, (90 - el) * D2R, (180 - az) * D2R);
  // the light: the sun (kept a little above the horizon for the shadows), or the moon opposite it once the sun is down
  if (el > -2) sunDir.setFromSphericalCoords(1, (90 - Math.max(el, 3)) * D2R, (180 - az) * D2R);
  else sunDir.setFromSphericalCoords(1, (90 - 32) * D2R, (180 - (az + 180)) * D2R);
  const t = todParams(el, am);
  t.dip = el > -2 ? smooth(-2, 3, el) : smooth(-2, -7, el);       // light fades out at sunset before the moon takes over
  return t;
}
let TOD = placeSun(WEATHER.clock), envSunAt = null;
// set the clock (minutes after midnight) – lighting follows at once
function setClock(min) {
  WEATHER.clock = ((min % 1440) + 1440) % 1440;
  applyTimeOfDay(true);
  updateClockHUD();
}
function setTeeTime(min) { try { localStorage.setItem('swissgolf.teetime', String(min)); } catch (e) { } setClock(min); }
function applyTimeOfDay(force) {
  TOD = placeSun(WEATHER.clock);
  if (!skyMesh) return;
  skyMesh.material.uniforms.sunPosition.value.copy(skySunDir);
  cloudMesh.material.uniforms.uSun.value.copy(skySunDir);
  // re-light the reflections (environment map) from the new sky – only when the sun has moved noticeably (≈ every 2 min)
  if (force || !envSunAt || envSunAt.angleTo(skySunDir) > 0.009) {
    envSky.material.uniforms.sunPosition.value.copy(skySunDir);
    const old = scene.environment; scene.environment = pmremGen.fromScene(envScene).texture; if (old) old.dispose();
    envSunAt = (envSunAt || new THREE.Vector3()).copy(skySunDir);
  }
  applyWeather();
}
// clock + sun / moon symbol in the HUD
const CLOCK_ICONS = {
  morning: '<path d="M2 21h28" stroke="#ffd9a0" stroke-width="2" stroke-linecap="round"/><path d="M8 21a8 8 0 0 1 16 0z" fill="#ffb347"/><g stroke="#ffb347" stroke-width="2" stroke-linecap="round"><path d="M16 6v3M6 11l2 2M26 11l-2 2"/></g><path d="M16 29v-5M13 26l3-3 3 3" stroke="#ffd9a0" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
  day: '<circle cx="16" cy="16" r="6.5" fill="#ffd84a"/><g stroke="#ffd84a" stroke-width="2.2" stroke-linecap="round"><path d="M16 2.5v4M16 25.5v4M2.5 16h4M25.5 16h4M6.5 6.5l2.8 2.8M22.7 22.7l2.8 2.8M6.5 25.5l2.8-2.8M22.7 9.3l2.8-2.8"/></g>',
  evening: '<path d="M2 21h28" stroke="#ffb08a" stroke-width="2" stroke-linecap="round"/><path d="M8 21a8 8 0 0 1 16 0z" fill="#ff7a3c"/><g stroke="#ff7a3c" stroke-width="2" stroke-linecap="round"><path d="M16 6v3M6 11l2 2M26 11l-2 2"/></g><path d="M16 23v5M13 25l3 3 3-3" stroke="#ffb08a" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
  night: '<path d="M20 4a12 12 0 1 0 8 19A10 10 0 0 1 20 4z" fill="#dfe6ff"/><circle cx="25" cy="7" r="1.1" fill="#fff"/><circle cx="28" cy="13" r=".8" fill="#fff"/>',
};
function clockPhase() { const el = WEATHER.sunEl; return el < -4 ? 'night' : el >= 22 ? 'day' : WEATHER.am ? 'morning' : 'evening'; }
function fmtClock(min) { min = Math.floor(min); return String(Math.floor(min / 60) % 24).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); }
let clockShown = '', clockPh = '';
function updateClockHUD() {
  const tEl = document.getElementById('clockTime'); if (!tEl) return;
  const s = fmtClock(WEATHER.clock); if (s !== clockShown) { tEl.textContent = clockShown = s; }
  const ph = clockPhase(); if (ph !== clockPh) { document.getElementById('clockIco').innerHTML = CLOCK_ICONS[clockPh = ph]; document.getElementById('clockBox').dataset.phase = ph; }
  const sel = document.getElementById('todSel2');           // in-game settings: show the current time (10-minute steps)
  if (sel && document.activeElement !== sel) { const v = String(Math.floor(WEATHER.clock / 10) * 10); if (sel.value !== v && [...sel.options].some(o => o.value === v)) sel.value = v; }
}
// the clock runs in real time while a round is being played (not on the front page, not while paused)
let clockAcc = 0, clockLast = 0;
function clockRunning() {
  if (typeof game === 'undefined' || game.mode === 'intro') return false;
  const hid = id => { const e = document.getElementById(id); return !e || e.classList.contains('hidden'); };
  return hid('pause') && hid('setOverlay') && hid('clockPop') && !document.hidden;
}
function updateClock(dt) {
  // wall-clock time, not the frame dt (which is capped at 50 ms and would make the clock lag on slow machines)
  const now = performance.now(), real = clockLast ? Math.min(2, (now - clockLast) / 1000) : 0; clockLast = now;
  if (clockRunning()) WEATHER.clock = (WEATHER.clock + real / 60) % 1440;
  clockAcc += dt; if (clockAcc < 1) return; clockAcc = 0;     // lighting: once a second is plenty (the sun moves 0.25° a minute)
  applyTimeOfDay(false); updateClockHUD();
}
// stars: a dome of points that fades in when the sun is well below the horizon
let starMesh = null;
function buildStars() {
  const N = 1600, pos = new Float32Array(N * 3), r = mulberry32(4242);
  for (let i = 0; i < N; i++) {
    const y = 0.04 + 0.96 * r(), a = r() * Math.PI * 2, s = Math.sqrt(1 - y * y);
    pos.set([Math.cos(a) * s * 8500, y * 8500, Math.sin(a) * s * 8500], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  starMesh = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  starMesh.renderOrder = -9.5; starMesh.frustumCulled = false; scene.add(starMesh);
}

function makeSkyMesh(scale) {
  const sky = new THREE.Sky(); sky.scale.setScalar(scale);
  const u = sky.material.uniforms;
  u.turbidity.value = 3.2; u.rayleigh.value = 1.05; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.86;
  u.sunPosition.value.copy(skySunDir);
  return sky;
}

const CLOUD_VS = `
  varying vec3 vDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vDir = wp.xyz - cameraPosition;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const CLOUD_FS = `
  uniform float uTime, uCover, uDensity, uDark, uBright;
  uniform vec2 uOffset;
  uniform vec3 uSun, uSunCol, uSkyCol, uTint;
  varying vec3 vDir;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
  float cloud(vec2 p) {
    float n = fbm(p) * 0.75 + fbm(p * 3.1 + 5.0 + vec2(uTime * 0.012, -uTime * 0.008)) * 0.25;
    return smoothstep(1.0 - uCover, 1.0 - uCover + 0.32, n);
  }
  void main() {
    vec3 d = normalize(vDir);
    if (d.y < 0.005) discard;
    vec2 p = d.xz / (d.y + 0.12) * 3.2 + uOffset;          // a flat cloud layer seen from below
    float c = cloud(p);
    if (c < 0.01) discard;
    // light: march a little towards the sun – thick parts are darker underneath
    vec2 toSun = normalize(uSun.xz + 1e-4) * 0.16;
    float sh = cloud(p + toSun) * 0.6 + cloud(p + toSun * 2.3) * 0.4;
    float lit = clamp(1.0 - sh * 0.75 * uDensity, 0.0, 1.0);
    float mu = max(dot(d, uSun), 0.0);
    vec3 col = mix(vec3(0.55, 0.58, 0.64) * (1.15 - 0.4 * uCover), vec3(1.0, 0.99, 0.96) * uTint, lit);
    col += uSunCol * pow(mu, 12.0) * 0.6 * (1.0 - c * 0.6) * (1.0 - uDark);   // silver lining near the sun
    col *= 1.0 - 0.62 * uDark * (1.0 - 0.35 * lit);                     // rain clouds: dark grey, darkest where thick
    col *= uBright;                                                     // dusk / night: dim clouds
    float fade = smoothstep(0.03, 0.3, d.y);                            // thin out towards the horizon
    col = mix(uSkyCol, col, 0.55 + 0.45 * fade);
    gl_FragColor = vec4(col, c * fade * fade * min(1.0, uDensity));
    #include <colorspace_fragment>
  }`;

function initSky() {
  skyMesh = makeSkyMesh(30000); skyMesh.renderOrder = -10; scene.add(skyMesh);
  pmremGen = new THREE.PMREMGenerator(renderer);
  envScene = new THREE.Scene(); envSky = makeSkyMesh(1000); envScene.add(envSky);
  scene.environment = pmremGen.fromScene(envScene).texture;
  cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(9000, 48, 24), new THREE.ShaderMaterial({
    vertexShader: CLOUD_VS, fragmentShader: CLOUD_FS, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
    uniforms: {
      uTime: { value: 0 }, uDark: { value: 0 }, uBright: { value: 1 }, uCover: { value: WEATHER.cover }, uDensity: { value: WEATHER.density }, uOffset: { value: WEATHER.cloudOffset },
      uSun: { value: skySunDir.clone() }, uSunCol: { value: new THREE.Color(1.0, 0.92, 0.78) }, uSkyCol: { value: new THREE.Color(0.72, 0.8, 0.88) }, uTint: { value: new THREE.Color(1, 1, 1) },
    }
  }));
  cloudMesh.renderOrder = -9; cloudMesh.frustumCulled = false;
  scene.add(cloudMesh);
  buildStars();
  setWeather(WEATHER.preset);
  setClock(WEATHER.clock);
}
function setWeather(name) {
  const p = WEATHER_PRESETS[name] || WEATHER_PRESETS.fair;
  Object.assign(WEATHER, { rain: 0, fog: null }, p, { preset: name });
  if (!cloudMesh) return;
  applyWeather();
  if (typeof sfx !== 'undefined') sfx.rain(p.rain ? 1 : 0);
  try { localStorage.setItem('swissgolf.weather', name); } catch (e) { }
}
// sky, light and fog from the weather and the time of day (called by setWeather and, once a second, by the clock)
function applyWeather() {
  const p = WEATHER_PRESETS[WEATHER.preset] || WEATHER_PRESETS.fair;
  const u = cloudMesh.material.uniforms; u.uCover.value = p.cover; u.uDensity.value = p.density;
  const su = skyMesh.material.uniforms; su.turbidity.value = 2.5 + 6 * p.haze; su.rayleigh.value = 1.1 - 0.5 * p.haze;
  const t = TOD;
  const k = Math.min(1, p.sun * 1.1);                       // how much of the time-of-day colour survives the cloud cover
  const mixc = (a, w) => a.map(v => 1 + (v - 1) * w);
  sunLight.intensity = 2.7 * p.sun * t.light * t.dip;
  sunLight.color.setRGB(...mixc(t.col, k)).multiply(new THREE.Color(1.0, 0.97, 0.92));
  hemiLight.intensity = (p.rain ? 0.55 : 0.32 + 0.53 * (1 - p.sun)) * (0.85 + 0.15 * t.light) * t.amb;   // less fill light in sunshine → darker, crisper shadows
  hemiLight.color.setRGB(...mixc(t.hemi.map((v, i) => v / [0.81, 0.90, 1.0][i]), k)).multiply(new THREE.Color(0xcfe6ff));
  const ft = mixc(t.fog, 0.4 + 0.6 * k);
  scene.fog.color.setRGB((0.70 + 0.05 * p.haze) * ft[0], 0.78 * ft[1], (0.85 - 0.05 * p.haze) * ft[2]);
  scene.fog.near = 350 - 200 * p.haze; scene.fog.far = 5200 - 2800 * p.haze;
  if (p.fog) { scene.fog.near = p.fog[0]; scene.fog.far = p.fog[1]; scene.fog.color.setRGB(...p.fogCol.map((v, i) => v * ft[i])); }
  u.uSkyCol.value.copy(scene.fog.color); u.uDark.value = p.dark || 0;
  u.uSunCol.value.setRGB(...mixc(t.col, k)); u.uTint.value.setRGB(...mixc(t.col, 0.55 * k)); u.uBright.value = t.cloud;
  // thick fog / rain: the sky dome is replaced by the fog colour, so looking up you are inside the weather too
  skyMesh.visible = !p.hideSky;
  cloudMesh.visible = !(p.hideSky && !p.rain);
  if (starMesh) { starMesh.visible = !p.hideSky; starMesh.material.opacity = smooth(-4, -12, WEATHER.sunEl) * (1 - 0.95 * p.cover); }
  scene.background = p.hideSky ? scene.fog.color : null;
  renderer.toneMappingExposure = 0.62 * (0.8 + 0.2 * p.sun) * (p.exposure || 1) * t.exp;
  if (!rainMesh) buildRain();
  rainMesh.visible = !!p.rain;
}
function updateSky(dt) {
  if (!cloudMesh) return;
  cloudMesh.position.copy(camera.position); if (starMesh) starMesh.position.copy(camera.position);
  updateClock(dt);
  // clouds drift with the (upper) wind
  // the cloud pattern moves the same way as the wind (offset is subtracted in the shader's frame)
  WEATHER.cloudOffset.x -= (wind.base.x * 0.6 + 1.2) * dt * 0.006;
  WEATHER.cloudOffset.y -= (wind.base.z * 0.6 + 0.6) * dt * 0.006;
  cloudMesh.material.uniforms.uTime.value += dt;
  if (rainMesh && rainMesh.visible) {
    const u = rainMesh.material.uniforms, v = u.uVel.value;
    v.set(wind.x * 0.95, -8.5, wind.z * 0.95);                 // drops fall at ~8.5 m/s and drift with the wind
    u.uOff.value.addScaledVector(v, dt);
    const B = u.uBox.value; u.uOff.value.set(((u.uOff.value.x % B.x) + B.x) % B.x, ((u.uOff.value.y % B.y) + B.y) % B.y, ((u.uOff.value.z % B.z) + B.z) % B.z);
    u.uCam.value.copy(camera.position);
  }
}
// Rain: streaks in a box that travels with the camera, wrapped with mod() in the vertex shader
function buildRain() {
  const N = 9000, seed = new Float32Array(N * 2 * 3), end = new Float32Array(N * 2), r = mulberry32(77);
  for (let i = 0; i < N; i++) { const a = r(), b = r(), c = r(); for (let k = 0; k < 2; k++) { seed.set([a, b, c], (i * 2 + k) * 3); end[i * 2 + k] = k; } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  rainMesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uBox: { value: new THREE.Vector3(50, 28, 50) }, uOff: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3(0, -8.5, 0) }, uCam: { value: new THREE.Vector3() } },
    vertexShader: `attribute vec3 seed; attribute float aEnd; uniform vec3 uBox, uOff, uVel, uCam; varying float vA;
      void main() {
        vec3 p = mod(seed * uBox + uOff, uBox) - uBox * 0.5;
        p.y += 8.0;
        p += uCam - aEnd * uVel * 0.04;               // streak = 40 ms of motion
        vA = (1.0 - aEnd) * (1.0 - smoothstep(10.0, 25.0, length(p.xz - uCam.xz)));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `varying float vA; void main() { gl_FragColor = vec4(0.78, 0.84, 0.92, 0.42 * vA); }`,
  }));
  rainMesh.frustumCulled = false; rainMesh.renderOrder = 10; rainMesh.visible = false;
  scene.add(rainMesh);
}
// Settings: applies at once, also during a round – a new strength from the same direction
function setWindLevel(name) {
  WEATHER.wind = WIND_LEVELS[name] ? name : 'medium'; try { localStorage.setItem('swissgolf.wind', WEATHER.wind); } catch (e) { }
  blow(Math.atan2(wind.base.x, wind.base.z));
}
function randomWind() { blow(Math.random() * Math.PI * 2); }          // new hole: new direction and strength
function blow(ang) {
  const [a, b] = WIND_LEVELS[WEATHER.wind].range, spd = a + Math.random() * (b - a);
  wind.base.x = Math.sin(ang) * spd; wind.base.z = Math.cos(ang) * spd; wind.x = wind.base.x; wind.z = wind.base.z;
}
