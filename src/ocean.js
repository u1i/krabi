import * as THREE from 'three';
import { GLSL_NOISE, GLSL_ATMOS } from './atmosphere.js';

// Primary Gerstner spectrum: [dirX, dirZ, wavelength (m), amplitude at swell=1]
const WAVE_DEFS = [
  [0.18, 1.0, 96.0, 1.25],
  [-0.32, 1.0, 63.0, 0.88],
  [0.48, 1.0, 41.0, 0.58],
  [-0.62, 1.0, 27.0, 0.36],
  [0.05, 1.0, 17.5, 0.23],
  [-0.85, 0.8, 11.4, 0.135],
  [0.9, 0.7, 7.6, 0.082],
  [-0.45, 1.0, 5.1, 0.048],
  [1.0, 0.25, 3.6, 0.029],
  [-1.0, 0.35, 2.6, 0.018],
].map(([dx, dz, L, a]) => {
  const len = Math.hypot(dx, dz);
  const k = (2 * Math.PI) / L;
  const omega = Math.sqrt(9.81 * k);
  return { dx: dx / len, dz: dz / len, k, a, omega };
});

const G = 9.81;

// CPU mirror of the long-wavelength swell for floating boats & pier bobbing.
export function sampleWaveHeight(x, z, time, swell = 1.0) {
  let y = 0;
  for (let i = 0; i < 6; i++) {
    const w = WAVE_DEFS[i];
    const phase = w.k * (w.dx * x + w.dz * z) - w.omega * time;
    y += w.a * swell * Math.sin(phase);
  }
  return y;
}

export const NUM_ISLAND_UNIFORMS = 32;

export function createOcean(sharedUniforms, islandList) {
  const geometry = buildRadialGrid(256, 300, 20500);

  // vec4(dirX, dirZ, k, amplitude0) — dispersion omega = sqrt(g*k) is evaluated in-shader.
  const waveVec4 = WAVE_DEFS.map((w) => new THREE.Vector4(w.dx, w.dz, w.k, w.a));

  const islandUniforms = [];
  for (let i = 0; i < NUM_ISLAND_UNIFORMS; i++) {
    const isl = islandList[i];
    if (isl) {
      islandUniforms.push(
        new THREE.Vector4(isl.shoreX, isl.shoreZ, isl.shoreRadius, isl.falloff || 0.03)
      );
    } else {
      islandUniforms.push(new THREE.Vector4(1e6, 1e6, 0, 0.03));
    }
  }

  // Planar reflection target
  const reflectionRT = new THREE.WebGLRenderTarget(1024, 512, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: false,
  });
  reflectionRT.texture.colorSpace = THREE.NoColorSpace;

  const uniforms = {
    ...sharedUniforms,
    tReflection: { value: reflectionRT.texture },
    uTextureMatrix: { value: new THREE.Matrix4() },
    uWaves: { value: waveVec4 },
    uWaveHeight: { value: 1.0 },
    uBiolum: { value: 0.55 },
    uLagoon: { value: 0.25 },
    uDeepColor: { value: new THREE.Color(0.012, 0.05, 0.07) },
    uShallowColor: { value: new THREE.Color(0.035, 0.28, 0.22) },
    uSSSColor: { value: new THREE.Color(0.06, 0.5, 0.34) },
    uIslands: { value: islandUniforms },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      #define NUM_WAVES 10
      uniform vec4 uWaves[NUM_WAVES]; // dirX, dirZ, k, amplitude0
      uniform float uWaveHeight;
      uniform float uTime;
      uniform mat4 uTextureMatrix;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vCrest;
      varying vec4 vReflectCoord;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec2 xz = wp.xz;

        vec3 disp = vec3(0.0);
        vec3 tangent = vec3(1.0, 0.0, 0.0);
        vec3 binorm = vec3(0.0, 0.0, 1.0);
        float crest = 0.0;

        float qScale = 0.62 / max(uWaveHeight, 0.05);

        for (int i = 0; i < NUM_WAVES; i++) {
          vec2 d = uWaves[i].xy;
          float k = uWaves[i].z;
          float a = uWaves[i].w * uWaveHeight;
          float w = sqrt(${G.toFixed(2)} * k);
          float phase = k * dot(d, xz) - w * uTime;
          float s = sin(phase);
          float c = cos(phase);

          // Gentle radial fade far out so horizon triangles don't over-displace
          float fade = 1.0;
          disp.x += qScale * a * d.x * c * fade;
          disp.y += a * s;
          disp.z += qScale * a * d.y * c * fade;

          float ka = k * a;
          tangent.x -= qScale * ka * d.x * d.x * s;
          tangent.y += ka * d.x * c;
          tangent.z -= qScale * ka * d.x * d.y * s;

          binorm.x -= qScale * ka * d.x * d.y * s;
          binorm.y += ka * d.y * c;
          binorm.z -= qScale * ka * d.y * d.y * s;

          crest += ka * s;
        }

        vec3 worldPos = wp.xyz + disp;
        vec3 n = normalize(cross(binorm, tangent));

        vWorldPos = worldPos;
        vNormal = n;
        vCrest = crest + disp.y * 0.09;
        vReflectCoord = uTextureMatrix * vec4(worldPos, 1.0);

        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE}
      ${GLSL_ATMOS}

      uniform sampler2D tReflection;
      uniform float uWaveHeight;
      uniform float uBiolum;
      uniform float uLagoon;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSSSColor;
      uniform vec4 uIslands[${NUM_ISLAND_UNIFORMS}];
      uniform vec4 uBoats[8]; // xy = position xz, zw = velocity direction * speed factor
      uniform vec4 uOars[16]; // xy = blade xz, z = dip strength (0..1), w = phase seed

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vCrest;
      varying vec4 vReflectCoord;

      void main() {
        vec3 toCam = cameraPosition - vWorldPos;
        float dist = length(toCam);
        vec3 V = toCam / max(dist, 1e-4);
        vec2 p = vWorldPos.xz;
        float t = uTime;

        // --- Detail ripple normals (analytic derivatives, distance-filtered) ---
        float detailFade = exp(-dist * 0.0045);
        float midFade = exp(-dist * 0.00045);
        vec2 grad = vec2(0.0);
        grad += noised(p * 0.42 + vec2(t * 0.36, t * 0.24)).yz * 0.17 * midFade;
        grad += noised(p * 1.1 - vec2(t * 0.5, -t * 0.34) + 13.1).yz * 0.15 * mix(0.4, 1.0, detailFade);
        grad += noised(p * 2.7 + vec2(-t * 0.72, t * 0.48) + 41.7).yz * 0.11 * detailFade;
        grad += noised(p * 6.1 + vec2(t * 1.05, -t * 0.85) + 7.3).yz * 0.075 * detailFade;
        grad += noised(p * 13.0 - vec2(t * 1.4, t * 1.1) + 91.2).yz * 0.05 * detailFade;
        grad += noised(p * 26.0 + vec2(t * 1.9, -t * 1.6) + 23.4).yz * 0.028 * detailFade;
        grad *= mix(0.6, 1.2, clamp(uWaveHeight * 0.6, 0.0, 1.0));

        // --- Traditional boat wakes: V-shaped ripples, wash foam & glowing night trails ---
        float wakeFoam = 0.0;
        float wakeBio = 0.0;
        for (int i = 0; i < 8; i++) {
          vec4 b = uBoats[i];
          vec2 vel = b.zw;
          float spd = length(vel);
          if (spd < 0.05) continue;
          vec2 f = vel / spd;
          vec2 rel = p - b.xy;
          float along = dot(rel, f);
          float lat = dot(rel, vec2(-f.y, f.x));
          float back = max(-along, 0.0);
          float behind = smoothstep(2.0, -4.5, along) * exp(-back * 0.032);
          float armD = abs(abs(lat) - back * 0.31);
          float arm = exp(-armD * armD / (0.28 + back * 0.055)) * behind;
          float wash = exp(-lat * lat / (0.85 + back * 0.18)) * behind;

          // Concentric ripples along wake arms perturb the surface normal
          float ripple = sin(armD * 7.0 + back * 0.9 - t * 7.5) * arm * 0.11;
          vec2 perpDir = normalize(vec2(-f.y * sign(lat), f.x * sign(lat)) + 1e-4);
          grad += perpDir * ripple;

          wakeFoam += (arm * 0.34 + wash * 0.18) * (0.45 + 0.55 * vnoise(p * 2.2 + t * 0.4));
          wakeBio += arm * 0.8 + wash * 1.2;
        }

        vec3 N = normalize(vec3(vNormal.x - grad.x, vNormal.y, vNormal.z - grad.y));

        // --- Distance to shorelines & per-island sandbar shelf shallows ---
        float shoreD = 1e5;
        float shallow = 0.0;
        for (int i = 0; i < ${NUM_ISLAND_UNIFORMS}; i++) {
          vec4 isl = uIslands[i];
          float d = max(length(p - isl.xy) - isl.z, 0.0);
          shoreD = min(shoreD, d);
          shallow = max(shallow, exp(-d * isl.w));
        }
        shoreD = max(shoreD, 0.0);

        // --- Reflection (planar render target + analytic sky fallback) ---
        float ndv = max(dot(N, V), 0.0);
        float F = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);

        vec2 ruv = vReflectCoord.xy / max(vReflectCoord.w, 1e-4);
        float distortScale = clamp(30.0 / (dist + 25.0), 0.25, 1.2);
        vec2 offset = vec2(N.x * 0.075, N.z * 0.16) * distortScale;
        ruv += offset;

        vec2 ruvC = clamp(ruv, vec2(0.002), vec2(0.998));
        vec3 reflTex = texture2D(tReflection, ruvC).rgb;

        vec3 R = reflect(-V, N);
        R.y = abs(R.y) + 0.015;
        vec3 reflSky = skyRadiance(R, 1.0);

        vec2 edge2 = min(ruv, 1.0 - ruv);
        float border = 1.0 - smoothstep(0.0, 0.045, min(edge2.x, edge2.y));
        // If reflection ray points steeply downward (cliffs), keep texture; sky fallback on borders
        vec3 reflCol = mix(reflTex, reflSky, border);

        // --- Water body (deep cobalt channels vs bright turquoise sand shelves) ---
        float reefNoise = fbm(p * 0.0055 + vec2(3.7, 1.2));
        float reef = smoothstep(0.38, 0.78, reefNoise) * uLagoon;
        float bodyMix = clamp(shallow * 0.95 + reef * 0.8, 0.0, 1.0);

        float e = uSunDir.y;
        float dayF = smoothstep(0.2, 0.55, e);
        float nightF = 1.0 - smoothstep(-0.14, 0.02, e);
        float sunUp = smoothstep(-0.08, 0.35, e);

        vec3 lightTint = mix(vec3(1.0, 0.8, 0.6), vec3(1.1, 1.16, 1.2), dayF);
        lightTint = mix(lightTint, vec3(0.1, 0.16, 0.3), nightF);
        float ambientLvl = mix(0.42, 1.0, sunUp);

        vec3 body = mix(uDeepColor, uShallowColor, bodyMix) * lightTint * ambientLvl;

        // Sunlit caustic webbing shimmering over pale sand in clear shallows
        vec2 cp2 = p * 0.5;
        float c1 = vnoise(cp2 + vec2(t * 0.42, t * 0.28));
        float c2 = vnoise(cp2 * 1.23 - vec2(t * 0.35, -t * 0.4) + 5.2);
        float caustic = clamp(1.0 - abs(c1 - c2) * 4.5, 0.0, 1.0);
        caustic = caustic * caustic * caustic;
        body += uShallowColor * caustic * smoothstep(0.25, 0.85, shallow) * sunUp * (1.0 - nightF) * 0.32;

        // Backlit crest translucency toward the sun (only on raised wave crests)
        vec3 L = normalize(uSunDir);
        vec3 Lflat = normalize(vec3(L.x, 0.0, L.z));
        float towardSun = max(dot(-V, Lflat), 0.0);
        float backLight = pow(towardSun, 3.0) * sunUp * (1.0 - nightF);
        float crestPos = smoothstep(-0.05, 0.95, vCrest) * clamp(vCrest * 1.4, 0.0, 1.6);
        vec3 sss = uSSSColor * (backLight * 1.35 + 0.1 * sunUp) * crestPos * lightTint;

        // --- Specular sun glitter (multi-lobe Blinn-Phong, bounded & sparkly) ---
        vec3 H = normalize(L + V);
        float ndh = max(dot(N, H), 0.0);
        float ndl = max(dot(N, L), 0.0);
        float specTight = pow(ndh, 1800.0) * 14.0;
        float specMid = pow(ndh, 160.0) * 0.95;
        float specBroad = pow(ndh, 24.0) * 0.09;
        float specF = 0.02 + 0.98 * pow(1.0 - max(dot(H, V), 0.0), 5.0);
        vec3 sunRad = mix(vec3(2.3, 1.02, 0.3), vec3(3.6, 3.4, 2.9), dayF) * (1.0 - nightF);
        vec3 spec = sunRad * (specTight + specMid + specBroad) * (0.18 + 0.82 * specF) * ndl;

        // Moonlight shimmer at night (subtle cool silver-blue path)
        vec3 Hm = normalize(MOON_DIR + V);
        float ndhm = max(dot(N, Hm), 0.0);
        float moonS = pow(ndhm, 700.0) * 2.4 + pow(ndhm, 90.0) * 0.22 + pow(ndhm, 18.0) * 0.035;
        vec3 moonSpec = vec3(0.25, 0.42, 0.72) * moonS * (0.25 + 0.75 * specF) * nightF;

        // Combine reflection + refraction body
        vec3 col = mix(body + sss, reflCol, clamp(F * 1.04, 0.0, 1.0));
        col += spec + moonSpec;

        // --- Foam: lacy whitecaps & shoreline wash ---
        float foamTex = fbm(p * 0.85 + vec2(t * 0.12, -t * 0.09));
        float fineFoam = vnoise(p * 4.5 - vec2(t * 0.4, t * 0.3));
        float crestFoam = smoothstep(0.62, 1.08, vCrest + foamTex * 0.55) * smoothstep(0.35, 0.75, foamTex);
        crestFoam *= smoothstep(0.75, 1.65, uWaveHeight) * 0.85;

        float lap = 0.5 + 0.5 * sin(shoreD * 1.3 - t * 2.1 + foamTex * 5.0);
        float shoreFoam = exp(-shoreD * 0.22) * smoothstep(0.48, 0.82, lap * 0.65 + fineFoam * 0.5) * 0.75;

        float foam = clamp(crestFoam + shoreFoam + wakeFoam, 0.0, 1.0);
        vec3 foamLit = mix(vec3(0.72, 0.66, 0.62), vec3(0.95, 0.94, 0.92), dayF) * ambientLvl;
        foamLit = mix(foamLit, vec3(0.03, 0.06, 0.11), nightF * 0.85);
        col = mix(col, foamLit, foam * 0.78);

        // --- Bioluminescence (Maldives dinoflagellates) ---
        // Luminous filaments tracing crests, eddies & foam lines, with dark water between.
        float veinN = fbm(p * 0.34 + vec2(t * 0.035, -t * 0.025));
        float veins = smoothstep(0.54, 0.73, veinN + vCrest * 0.22 + crestFoam * 0.4);
        float patchNoise = fbm(p * 0.02 + vec2(t * 0.012, -t * 0.009));
        float bioPatch = smoothstep(0.34, 0.75, patchNoise);

        // Sparkling individual plankton near the camera
        vec2 sp = p * 6.5;
        vec2 cell = floor(sp);
        vec2 fpos = fract(sp) - 0.5;
        float rnd = hash12(cell);
        vec2 jitter = (hash22(cell) - 0.5) * 0.55;
        float dDot = length(fpos - jitter);
        float tw = pow(0.5 + 0.5 * sin(t * (2.2 + rnd * 3.5) + rnd * 62.8), 6.0);
        float dots = smoothstep(0.15, 0.01, dDot) * tw * step(0.66, rnd) * exp(-dist * 0.02);

        float rippleEnergy = clamp((grad.x * grad.x + grad.y * grad.y) * 1.8, 0.0, 1.4);
        float disturb = crestPos * 0.9 + crestFoam * 2.4 + shoreFoam * 1.6 + rippleEnergy * 0.75 + foam * 1.0;

        vec3 bioCyan = vec3(0.02, 0.68, 1.0);
        vec3 bioBlue = vec3(0.03, 0.26, 1.0);
        vec3 bioCol = mix(bioBlue, bioCyan, smoothstep(0.3, 0.7, fbm(p * 0.04 + 7.0)));

        float bioField = disturb * (0.16 + veins * 1.15) * (0.22 + 0.78 * bioPatch) * (0.5 + 0.7 * rippleEnergy);
        float glowVis = mix(1.2, 1.35, nightF);
        vec3 dotCol = mix(bioBlue, bioCyan, 0.3 + 0.7 * rnd);
        vec3 bioGlow = bioCol * (bioField + veins * bioPatch * 0.09) + dotCol * dots * (2.0 + disturb * 1.6);
        bioGlow += bioBlue * shoreFoam * 1.4; // glowing wash right along shorelines

        // Oar blades stirring up glowing plankton rings & bubble trails
        float oarFoam = 0.0;
        vec3 oarGlow = vec3(0.0);
        for (int i = 0; i < 16; i++) {
          vec4 o = uOars[i];
          if (o.z < 0.01) continue;
          float d = length(p - o.xy);
          float ring = exp(-pow((d - 0.55) * 3.2, 2.0));
          float core = exp(-d * d * 3.5);
          oarFoam += (ring * 0.18 + core * 0.08) * o.z;
          oarGlow += mix(bioBlue, bioCyan, 0.6) * (core * 2.8 + ring * 1.8) * o.z;
        }
        col = mix(col, foamLit * 1.05, clamp(oarFoam, 0.0, 0.4));
        bioGlow += oarGlow * mix(1.0, 2.6, nightF) + bioCyan * wakeBio * mix(0.2, 0.65, nightF);
        col += bioGlow * uBiolum * glowVis;

        // Aerial perspective to blend into horizon mist
        col = applyHaze(col, vWorldPos, cameraPosition);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;

  // Planar reflection helpers (Three.js Reflector math for a plane at y = 0)
  const virtualCamera = new THREE.PerspectiveCamera();
  const reflectorPlane = new THREE.Plane();
  const normal = new THREE.Vector3(0, 1, 0);
  const reflectorWorldPosition = new THREE.Vector3(0, 0, 0);
  const cameraWorldPosition = new THREE.Vector3();
  const rotationMatrix = new THREE.Matrix4();
  const lookAtPosition = new THREE.Vector3();
  const clipPlane = new THREE.Vector4();
  const view = new THREE.Vector3();
  const target = new THREE.Vector3();
  const q = new THREE.Vector4();

  function updateReflection(renderer, scene, camera) {
    mesh.updateMatrixWorld();
    camera.updateMatrixWorld();
    cameraWorldPosition.setFromMatrixPosition(camera.matrixWorld);

    view.subVectors(reflectorWorldPosition, cameraWorldPosition);
    if (view.dot(normal) > 0) return; // camera under water

    view.reflect(normal).negate();
    view.add(reflectorWorldPosition);

    rotationMatrix.extractRotation(camera.matrixWorld);
    lookAtPosition.set(0, 0, -1).applyMatrix4(rotationMatrix).add(cameraWorldPosition);
    target.subVectors(reflectorWorldPosition, lookAtPosition);
    target.reflect(normal).negate();
    target.add(reflectorWorldPosition);

    virtualCamera.position.copy(view);
    virtualCamera.up.set(0, 1, 0).applyMatrix4(rotationMatrix).reflect(normal);
    virtualCamera.lookAt(target);
    virtualCamera.near = camera.near;
    virtualCamera.far = camera.far;
    virtualCamera.updateMatrixWorld();
    virtualCamera.projectionMatrix.copy(camera.projectionMatrix);

    const textureMatrix = uniforms.uTextureMatrix.value;
    textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    textureMatrix.multiply(virtualCamera.projectionMatrix);
    textureMatrix.multiply(virtualCamera.matrixWorldInverse);

    reflectorPlane.setFromNormalAndCoplanarPoint(normal, reflectorWorldPosition);
    reflectorPlane.applyMatrix4(virtualCamera.matrixWorldInverse);
    clipPlane.set(
      reflectorPlane.normal.x,
      reflectorPlane.normal.y,
      reflectorPlane.normal.z,
      reflectorPlane.constant
    );

    const pm = virtualCamera.projectionMatrix;
    q.x = (Math.sign(clipPlane.x) + pm.elements[8]) / pm.elements[0];
    q.y = (Math.sign(clipPlane.y) + pm.elements[9]) / pm.elements[5];
    q.z = -1.0;
    q.w = (1.0 + pm.elements[10]) / pm.elements[14];

    clipPlane.multiplyScalar(2.0 / clipPlane.dot(q));
    pm.elements[2] = clipPlane.x;
    pm.elements[6] = clipPlane.y;
    pm.elements[10] = clipPlane.z + 1.0 - 0.003;
    pm.elements[14] = clipPlane.w;

    mesh.visible = false;
    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(reflectionRT);
    renderer.clear();
    renderer.render(scene, virtualCamera);
    renderer.setRenderTarget(prevTarget);
    mesh.visible = true;
  }

  function setSize(width, height) {
    const scale = 0.6;
    reflectionRT.setSize(
      Math.max(256, Math.floor(width * scale)),
      Math.max(128, Math.floor(height * scale))
    );
  }

  return { mesh, uniforms, updateReflection, setSize };
}

function buildRadialGrid(nTheta, nRings, maxRadius) {
  const positions = [];
  const indices = [];

  // Center vertex
  positions.push(0, 0, 0);

  const a = 110.0;
  const c = 7.2;
  const b = (maxRadius - a) / (Math.exp(c) - 1);

  for (let r = 1; r <= nRings; r++) {
    const t = r / nRings;
    const rad = a * t + b * (Math.exp(c * t) - 1);
    for (let s = 0; s < nTheta; s++) {
      const theta = (s / nTheta) * Math.PI * 2;
      positions.push(Math.cos(theta) * rad, 0, Math.sin(theta) * rad);
    }
  }

  // Inner fan
  for (let s = 0; s < nTheta; s++) {
    const a0 = 1 + s;
    const a1 = 1 + ((s + 1) % nTheta);
    indices.push(0, a1, a0);
  }

  // Rings
  for (let r = 0; r < nRings - 1; r++) {
    const ring0 = 1 + r * nTheta;
    const ring1 = 1 + (r + 1) * nTheta;
    for (let s = 0; s < nTheta; s++) {
      const sn = (s + 1) % nTheta;
      const i00 = ring0 + s;
      const i01 = ring0 + sn;
      const i10 = ring1 + s;
      const i11 = ring1 + sn;
      indices.push(i00, i01, i10);
      indices.push(i01, i11, i10);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.Uint32BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();
  return geometry;
}
