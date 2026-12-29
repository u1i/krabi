import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import { createSky } from './sky.js';
import { createOcean, sampleWaveHeight } from './ocean.js';
import { createEnvironment, ISLAND_SPECS } from './islands.js';
import { createTour } from './tour.js';
import { createTraditionalBoats } from './boats.js';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.autoClear = true;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.6, 48000);
camera.position.set(0, 5.5, 0);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0, -8.94, -200);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.rotateSpeed = 0.42;
controls.zoomSpeed = 0.8;
controls.enablePan = false;
controls.minDistance = 10;
controls.maxDistance = 1400;
controls.minPolarAngle = 0.25;
controls.maxPolarAngle = Math.PI / 2 + 0.32; // allow looking slightly up; water clamp below
controls.update();

// Shared shader uniforms (ocean, sky, karsts all reference these exact objects)
const boatVec4Uniforms = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0));
const oarVec4Uniforms = Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, 0, 0));

const sharedUniforms = {
  uSunDir: { value: new THREE.Vector3(0.1, 0.08, -0.99).normalize() },
  uTime: { value: 12.0 },
  uNight: { value: 0.0 },
  uFogDensity: { value: 0.00019 },
  uBoats: { value: boatVec4Uniforms },
  uOars: { value: oarVec4Uniforms },
};

const sky = createSky(sharedUniforms);
scene.add(sky.mesh);

// Approximate island footprints with circles (multiple for elongated coasts/sandbars)
// so turquoise sandbar shelves and shore foam hug true shapes.
const islandUniformInfo = [];
for (const s of ISLAND_SPECS) {
  const mode = s.mode || 'monolith';
  const shelf = Boolean(s.beach || mode === 'sandbar' || mode === 'land');
  const falloff = shelf ? 0.032 : 0.085;
  const sx = s.sx ?? 1;
  const sz = s.sz ?? 1;
  const rot = s.rotY ?? 0;
  const baseR = s.r * (mode === 'sandbar' ? 0.9 : shelf ? 0.92 : 0.82);

  if (sx / sz > 1.3) {
    const count = sx / sz > 1.6 ? 3 : 2;
    for (let k = 0; k < count; k++) {
      const f = count === 1 ? 0 : (k / (count - 1) - 0.5) * 2;
      const offset = f * s.r * sx * 0.48;
      islandUniformInfo.push({
        shoreX: s.x + Math.cos(rot) * offset,
        shoreZ: s.z + Math.sin(rot) * offset,
        shoreRadius: baseR * Math.min(1, (sz / sx) * 1.25),
        falloff,
      });
    }
  } else {
    islandUniformInfo.push({
      shoreX: s.x,
      shoreZ: s.z,
      shoreRadius: baseR * ((sx + sz) * 0.5),
      falloff,
    });
  }
}
const ocean = createOcean(sharedUniforms, islandUniformInfo);
scene.add(ocean.mesh);

const env = createEnvironment(scene, sharedUniforms);
const tradBoats = createTraditionalBoats(scene, sharedUniforms, sampleWaveHeight);
const tour = createTour(camera, controls, canvas);

// Lighting for rock, wood & sails
const sunLight = new THREE.DirectionalLight(0xffd2a0, 3.2);
scene.add(sunLight);
scene.add(sunLight.target);

const MOON_DIR = new THREE.Vector3(-0.34, 0.36, -0.87).normalize();

const hemiLight = new THREE.HemisphereLight(0xcdb6d9, 0x0d3136, 1.0);
scene.add(hemiLight);

const moonLight = new THREE.DirectionalLight(0x5b84d9, 0.0);
moonLight.position.copy(MOON_DIR).multiplyScalar(3000);
scene.add(moonLight);

// Post-processing
const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
  type: THREE.HalfFloatType,
  samples: 4,
});
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.32,
  0.55,
  0.85
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

const gradePass = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.3 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - vec2(0.5, 0.48);
      float v = 1.0 - dot(d, d) * uVignette * 1.7;
      c.rgb *= clamp(v, 0.0, 1.0);
      gl_FragColor = c;
    }
  `,
});
composer.addPass(gradePass);

// ---------------------------------------------------------------------------
// Presets & state
// ---------------------------------------------------------------------------
const PRESETS = {
  golden: {
    sunElev: 2.9,
    sunAz: 9.2,
    bio: 0.62,
    swell: 1.0,
    lagoon: 0.55,
    fog: 0.00011,
    exposure: 1.05,
    bloom: { strength: 0.28, radius: 0.5, threshold: 1.05 },
    deep: [0.006, 0.045, 0.1],
    shallow: [0.045, 0.5, 0.46],
    sss: [0.04, 0.45, 0.32],
    vignette: 0.28,
    view: { pos: [0, 5.5, 0], target: [0, -8.94, -200] },
  },
  sunset: {
    sunElev: 0.4,
    sunAz: 11.0,
    bio: 1.15,
    swell: 1.06,
    lagoon: 0.4,
    fog: 0.00012,
    exposure: 1.08,
    bloom: { strength: 0.34, radius: 0.6, threshold: 1.0 },
    deep: [0.012, 0.03, 0.08],
    shallow: [0.04, 0.32, 0.36],
    sss: [0.2, 0.28, 0.2],
    vignette: 0.34,
    view: { pos: [-8, 5.0, 10], target: [0, -4, -210] },
  },
  lagoon: {
    sunElev: 38.0,
    sunAz: 18.0,
    bio: 0.2,
    swell: 0.68,
    lagoon: 1.0,
    fog: 0.000075,
    exposure: 0.95,
    bloom: { strength: 0.18, radius: 0.5, threshold: 1.2 },
    deep: [0.005, 0.1, 0.19],
    shallow: [0.05, 0.58, 0.54],
    sss: [0.06, 0.65, 0.5],
    vignette: 0.22,
    view: { pos: [18, 26, 35], target: [-10, -12, -260] },
  },
  night: {
    sunElev: -10.5,
    sunAz: 7.8,
    bio: 1.6,
    swell: 1.12,
    lagoon: 0.5,
    fog: 0.00013,
    exposure: 1.18,
    bloom: { strength: 0.62, radius: 0.55, threshold: 0.78 },
    deep: [0.002, 0.008, 0.018],
    shallow: [0.004, 0.05, 0.08],
    sss: [0.0, 0.04, 0.06],
    vignette: 0.42,
    view: { pos: [0, 4.3, 12], target: [0, -8, -180] },
  },
};

const state = {
  sunElev: 4.4,
  sunAz: 7.8,
  bio: 0.55,
  swell: 1.0,
  speed: 1.0,
  autoDrift: true,
};

let camTransition = null;
let lastUserInteract = -10;

function applyPreset(name, moveCamera = true) {
  const p = PRESETS[name];
  if (!p) return;

  state.sunElev = p.sunElev;
  state.sunAz = p.sunAz;
  state.bio = p.bio;
  state.swell = p.swell;
  state.lagoon = p.lagoon;

  ocean.uniforms.uBiolum.value = p.bio;
  ocean.uniforms.uWaveHeight.value = p.swell;
  ocean.uniforms.uLagoon.value = p.lagoon;
  ocean.uniforms.uDeepColor.value.setRGB(...p.deep);
  ocean.uniforms.uShallowColor.value.setRGB(...p.shallow);
  ocean.uniforms.uSSSColor.value.setRGB(...p.sss);
  sharedUniforms.uFogDensity.value = p.fog;

  renderer.toneMappingExposure = p.exposure;
  bloomPass.strength = p.bloom.strength;
  bloomPass.radius = p.bloom.radius;
  bloomPass.threshold = p.bloom.threshold;
  gradePass.uniforms.uVignette.value = p.vignette;

  document.getElementById('sunElev').value = p.sunElev;
  document.getElementById('bio').value = p.bio;
  document.getElementById('swell').value = p.swell;

  document.querySelectorAll('.preset').forEach((b) => {
    b.classList.toggle('active', b.dataset.preset === name);
  });

  if (moveCamera && p.view) {
    startCameraTransition(p.view.pos, p.view.target);
  }
}

function startCameraTransition(pos, target) {
  tour.forceStop();
  camTransition = {
    t: 0,
    duration: 2.2,
    fromPos: camera.position.clone(),
    fromTarget: controls.target.clone(),
    toPos: new THREE.Vector3(...pos),
    toTarget: new THREE.Vector3(...target),
  };
}

controls.addEventListener('start', () => {
  camTransition = null;
  lastUserInteract = perfTime;
});
controls.addEventListener('end', () => {
  lastUserInteract = perfTime;
});

// UI bindings
document.querySelectorAll('.preset').forEach((btn) => {
  btn.addEventListener('click', () => applyPreset(btn.dataset.preset, true));
});

document.getElementById('sunElev').addEventListener('input', (e) => {
  state.sunElev = parseFloat(e.target.value);
  document.querySelectorAll('.preset').forEach((b) => b.classList.remove('active'));
});
document.getElementById('bio').addEventListener('input', (e) => {
  state.bio = parseFloat(e.target.value);
  ocean.uniforms.uBiolum.value = state.bio;
});
document.getElementById('swell').addEventListener('input', (e) => {
  state.swell = parseFloat(e.target.value);
  ocean.uniforms.uWaveHeight.value = state.swell;
});
document.getElementById('speed').addEventListener('input', (e) => {
  state.speed = parseFloat(e.target.value);
});

const orbitBtn = document.getElementById('orbitBtn');
orbitBtn.addEventListener('click', () => {
  state.autoDrift = !state.autoDrift;
  orbitBtn.classList.toggle('active', state.autoDrift);
});

const VIEWPOINTS = [
  { pos: [0, 5.5, 0], target: [0, -8.94, -200] },
  { pos: [-70, 7.5, -95], target: [-160, 55, -520] },
  { pos: [35, 16, -320], target: [128, 58, -540] },
  { pos: [45, 88, 105], target: [-25, 12, -650] },
];
let viewIndex = 0;
function nextViewpoint() {
  viewIndex = (viewIndex + 1) % VIEWPOINTS.length;
  const v = VIEWPOINTS[viewIndex];
  startCameraTransition(v.pos, v.target);
}
document.getElementById('viewBtn').addEventListener('click', nextViewpoint);

const tourBtn = document.getElementById('tourBtn');
tourBtn.addEventListener('click', () => tour.toggle());
tour.onChange((active) => {
  tourBtn.classList.toggle('active', active);
  tourBtn.textContent = active ? 'Stop tour' : 'Fly tour';
  tourBtn.setAttribute('aria-pressed', String(active));
});

const hud = document.getElementById('hud');
const showHudBtn = document.getElementById('showHud');
const panel = document.getElementById('panel');
const collapseBtn = document.getElementById('collapseBtn');

collapseBtn.addEventListener('click', () => {
  const collapsed = panel.classList.toggle('collapsed');
  collapseBtn.setAttribute('aria-expanded', String(!collapsed));
});

function toggleHud(force) {
  const hidden = typeof force === 'boolean' ? force : !hud.classList.contains('hidden');
  hud.classList.toggle('hidden', hidden);
  showHudBtn.classList.toggle('visible', hidden);
}
showHudBtn.addEventListener('click', () => toggleHud(false));

window.addEventListener('keydown', (e) => {
  if (e.key === 'h' || e.key === 'H') toggleHud();
  if (e.key === 'v' || e.key === 'V') nextViewpoint();
  if (e.key === 't' || e.key === 'T') tour.toggle();
  if (e.key === 'Escape') tour.stop();
  if (e.key === '1') applyPreset('golden');
  if (e.key === '2') applyPreset('sunset');
  if (e.key === '3') applyPreset('lagoon');
  if (e.key === '4') applyPreset('night');
});

// URL params for quick preset linking (?preset=night&hud=0)
const params = new URLSearchParams(window.location.search);
const initialPreset = PRESETS[params.get('preset')] ? params.get('preset') : 'golden';
applyPreset(initialPreset, false);
if (params.get('hud') === '0') toggleHud(true);

function snapCameraToPreset(name) {
  const p = PRESETS[name];
  if (!p) return;
  camTransition = null;
  camera.position.set(...p.view.pos);
  controls.target.set(...p.view.target);
  controls.update();
}
if (params.get('view')) snapCameraToPreset(params.get('view'));

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  ocean.setSize(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
});
ocean.setSize(window.innerWidth * renderer.getPixelRatio(), window.innerHeight * renderer.getPixelRatio());

function updateLighting() {
  const el = THREE.MathUtils.degToRad(state.sunElev);
  const az = THREE.MathUtils.degToRad(state.sunAz);
  const sunDir = sharedUniforms.uSunDir.value;
  sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();

  const e = sunDir.y;
  const nightF = 1.0 - THREE.MathUtils.smoothstep(e, -0.14, 0.02);
  sharedUniforms.uNight.value = nightF;

  // Directional key light: sun by day, moon by night
  {
    sunLight.position.copy(sunDir).multiplyScalar(3000);
    const dayF = THREE.MathUtils.smoothstep(e, 0.2, 0.55);
    const sunCol = new THREE.Color(0xffa857).lerp(new THREE.Color(0xfff2dc), dayF);
    sunLight.color.copy(sunCol);
    const intensity = THREE.MathUtils.smoothstep(e, -0.05, 0.18);
    sunLight.intensity = (0.4 + intensity * 3.4) * (1 - nightF);
  }
  moonLight.intensity = 0.55 * nightF;

  // Sky ambient fill (lilac sky / deep teal water bounce by day, moonlit blue at night)
  const dayF = THREE.MathUtils.smoothstep(e, 0.2, 0.55);
  const skyCol = new THREE.Color(0xdcd4e8).lerp(new THREE.Color(0xb4d4ff), dayF);
  const groundCol = new THREE.Color(0x163a3c).lerp(new THREE.Color(0x1b4c5e), dayF);
  hemiLight.color.copy(skyCol).lerp(new THREE.Color(0x243b63), nightF);
  hemiLight.groundColor.copy(groundCol).lerp(new THREE.Color(0x2f4c46), 0.45).lerp(new THREE.Color(0x051a24), nightF);
  hemiLight.intensity = THREE.MathUtils.lerp(1.55, 0.32, nightF);

  env.setLanternGlow(nightF, THREE.MathUtils.smoothstep(e, 0.02, 0.3));
}

let perfTime = 0;
let lastNow = performance.now();
let frameCount = 0;

function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.max(0, Math.min((now - lastNow) / 1000, 0.05));
  lastNow = now;
  perfTime += dt;

  sharedUniforms.uTime.value += dt * state.speed;
  const t = sharedUniforms.uTime.value;

  updateLighting();
  tour.update(dt);

  // Smooth viewpoint transitions
  if (tour.busy) {
    camTransition = null;
  } else if (camTransition) {
    camTransition.t += dt / camTransition.duration;
    const u = Math.min(camTransition.t, 1);
    const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    camera.position.lerpVectors(camTransition.fromPos, camTransition.toPos, ease);
    controls.target.lerpVectors(camTransition.fromTarget, camTransition.toTarget, ease);
    if (u >= 1) camTransition = null;
  } else if (state.autoDrift && perfTime - lastUserInteract > 3.0) {
    // Gentle pendulum sway around the pivot so the postcard composition endures
    const omega = 0.055;
    const dAngle = Math.cos(t * omega) * 0.045 * omega * dt * state.speed;
    const offset = camera.position.clone().sub(controls.target);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), dAngle);
    camera.position.copy(controls.target).add(offset);
  }

  if (!tour.busy) controls.update();
  // Never dip the camera into the water
  if (camera.position.y < 1.5) camera.position.y = 1.5;

  // Camera-centered world: snap ocean grid to whole metres (no vertex swimming)
  ocean.mesh.position.set(Math.round(camera.position.x), 0, Math.round(camera.position.z));
  sky.update(camera.position);

  env.update(t, state.swell, sampleWaveHeight);
  tradBoats.update(dt * state.speed, t, state.swell, boatVec4Uniforms, oarVec4Uniforms);

  ocean.updateReflection(renderer, scene, camera);
  composer.render();

  frameCount++;
  if (frameCount === 3) {
    document.getElementById('loader').classList.add('done');
    window.__bayReady = true;
  }
}

// Expose a tiny handle for automated inspection / debugging
window.__bay = {
  applyPreset,
  snapCameraToPreset,
  tour,
  state,
  renderer,
  scene,
  camera,
  controls,
};

requestAnimationFrame(tick);
