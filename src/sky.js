import * as THREE from 'three';
import { GLSL_NOISE, GLSL_ATMOS } from './atmosphere.js';

export function createSky(sharedUniforms) {
  const geometry = new THREE.SphereGeometry(22000, 64, 40);

  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: sharedUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE}
      ${GLSL_ATMOS}
      varying vec3 vWorldPos;

      vec3 cloudLayer(vec3 rd, vec3 baseSky) {
        if (rd.y < -0.02) return baseSky;

        float dayF = smoothstep(0.20, 0.55, uSunDir.y);
        float nightF = 1.0 - smoothstep(-0.14, 0.02, uSunDir.y);
        float sunsetF = (1.0 - smoothstep(0.0, 0.088, uSunDir.y)) * (1.0 - nightF);
        float mu = max(dot(rd, uSunDir), 0.0);

        // Project direction onto a curved cloud deck
        vec2 cp = rd.xz / (max(rd.y, 0.0) + 0.11) * 0.85;
        cp += vec2(uTime * 0.0045, uTime * 0.0018);

        vec2 q = vec2(fbm(cp * 0.75), fbm(cp * 0.75 + vec2(5.2, 1.3)));
        vec2 wp = cp * 0.95 + (q - 0.5) * 2.8;
        float f = fbm(wp);

        // Distinct billowing cumulus with open lilac/gold sky between them
        float coverBias = 0.045 * exp(-max(rd.y, 0.0) * 4.5);
        float density = smoothstep(0.52, 0.76, f + coverBias);

        vec2 sunStep = normalize(uSunDir.xz + vec2(1e-4)) * 0.3;
        float fSun = fbm(wp + sunStep * 0.95);
        float lit = clamp(0.5 + (f - fSun) * 5.0, 0.0, 1.0);

        vec3 litCol = mix(mix(mix(vec3(0.95, 0.74, 0.50), vec3(1.15, 0.42, 0.2), sunsetF), vec3(1.05, 1.06, 1.08), dayF), vec3(0.022, 0.032, 0.06), nightF);
        vec3 shadowCol = mix(mix(mix(vec3(0.24, 0.18, 0.33), vec3(0.24, 0.09, 0.2), sunsetF), vec3(0.28, 0.35, 0.52), dayF), vec3(0.006, 0.01, 0.022), nightF);

        // Warm sunset tint on sun-facing cloud bellies
        float warmSide = pow(mu, 4.0) * (1.0 - dayF) * (1.0 - nightF);
        litCol = mix(litCol, vec3(1.15, 0.44, 0.16), warmSide * 0.5);

        vec3 cCol = mix(shadowCol, litCol, lit);

        // Silver / gold lining on thin edges near the sun
        float edge = clamp(density * (1.0 - density) * 4.0, 0.0, 1.0);
        float rim = pow(edge, 2.5) * pow(mu, 14.0) * (1.0 - nightF);
        cCol += mix(vec3(1.2, 0.62, 0.22), vec3(1.1, 1.05, 0.95), dayF) * rim;

        // Subtle moonlit lining at night
        float mMu = max(dot(rd, MOON_DIR), 0.0);
        cCol += vec3(0.12, 0.17, 0.26) * pow(edge, 2.0) * pow(mMu, 6.0) * nightF;

        float horizonFade = smoothstep(0.004, 0.05, rd.y);
        return mix(baseSky, cCol, density * horizonFade * 0.94);
      }

      vec3 stars(vec3 rd) {
        if (uNight < 0.01 || rd.y < 0.0) return vec3(0.0);
        vec3 p = rd * 420.0;
        vec3 ip = floor(p);
        float h = hash12(ip.xy + ip.z * 71.7);
        if (h < 0.984) return vec3(0.0);
        vec3 fp = fract(p) - 0.5;
        float d = length(fp);
        float star = smoothstep(0.24, 0.02, d);
        float tw = 0.65 + 0.35 * sin(uTime * 2.5 + h * 800.0);
        float fade = smoothstep(0.0, 0.25, rd.y);
        return vec3(0.85, 0.92, 1.1) * star * tw * fade * uNight * 1.4;
      }

      void main() {
        vec3 rd = normalize(vWorldPos - cameraPosition);
        vec3 col = skyRadiance(rd, 1.0);
        col = cloudLayer(rd, col);
        col += stars(rd);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;

  return {
    mesh,
    update(camPos) {
      mesh.position.copy(camPos);
    },
  };
}
