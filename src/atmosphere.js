// Shared GLSL noise + atmospheric scattering palette & aerial perspective.
// Sky dome, ocean shader and karst rock shader all sample the same functions so
// reflections and horizon haze blend seamlessly.

export const GLSL_NOISE = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

// Value noise returning (value, d/dx, d/dy) for analytic normals.
vec3 noised(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  float k0 = a;
  float k1 = b - a;
  float k2 = c - a;
  float k3 = a - b - c + d;
  float v = k0 + k1 * u.x + k2 * u.y + k3 * u.x * u.y;
  vec2 g = vec2(k1 + k3 * u.y, k2 + k3 * u.x) * du;
  return vec3(v, g);
}

float vnoise(vec2 p) {
  return noised(p).x;
}

float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = m * p;
    a *= 0.5;
  }
  return s;
}
`;

export const GLSL_ATMOS = /* glsl */ `
uniform vec3 uSunDir;
uniform float uTime;
uniform float uNight;
uniform float uFogDensity;

const vec3 MOON_DIR = normalize(vec3(-0.34, 0.36, -0.87));

vec3 skyRadiance(vec3 dir, float diskStrength) {
  dir = normalize(dir);
  float up = abs(dir.y);
  float e = uSunDir.y;

  float dayF = smoothstep(0.20, 0.55, e);
  float nightF = 1.0 - smoothstep(-0.14, 0.02, e);
  float sunsetF = (1.0 - smoothstep(0.0, 0.088, e)) * (1.0 - nightF);

  // Golden hour palette (lilac zenith, dusty rose mid, amber-peach horizon)
  vec3 gZen = mix(vec3(0.145, 0.12, 0.255), vec3(0.12, 0.075, 0.24), sunsetF);
  vec3 gMid = mix(vec3(0.40, 0.25, 0.34), vec3(0.52, 0.15, 0.22), sunsetF);
  vec3 gHor = mix(vec3(0.88, 0.50, 0.24), vec3(0.96, 0.26, 0.075), sunsetF);

  vec3 dZen = vec3(0.045, 0.15, 0.46);
  vec3 dMid = vec3(0.17, 0.36, 0.72);
  vec3 dHor = vec3(0.48, 0.64, 0.86);

  vec3 nZen = vec3(0.002, 0.005, 0.016);
  vec3 nMid = vec3(0.004, 0.011, 0.026);
  vec3 nHor = vec3(0.010, 0.024, 0.044);

  vec3 zen = mix(mix(gZen, dZen, dayF), nZen, nightF);
  vec3 mid = mix(mix(gMid, dMid, dayF), nMid, nightF);
  vec3 hor = mix(mix(gHor, dHor, dayF), nHor, nightF);

  vec3 col = mix(hor, mid, smoothstep(0.0, 0.17, up));
  col = mix(col, zen, pow(smoothstep(0.0, 0.8, up), 0.85));

  // Extra warm glow toward the sun along the horizon (kept saturated, not washed out)
  float mu = max(dot(dir, uSunDir), 0.0);
  vec3 glowCol = mix(mix(vec3(1.05, 0.42, 0.11), vec3(1.2, 0.22, 0.04), sunsetF), vec3(0.9, 0.85, 0.75), dayF) * (1.0 - nightF);
  float horizonMask = smoothstep(-0.1, 0.03, dir.y + 0.04);
  col += glowCol * (0.14 * pow(mu, 8.0) + 0.38 * pow(mu, 64.0) + 0.9 * pow(mu, 450.0)) * horizonMask;

  // Sun disk (soft-edged, veiled in warm haze)
  float sunDisk = smoothstep(0.99935, 0.99993, mu);
  vec3 diskCol = mix(vec3(1.0, 0.45, 0.13), vec3(1.0, 0.94, 0.82), dayF);
  col += diskCol * sunDisk * 4.2 * diskStrength * (1.0 - nightF);

  // Moon & its halo at night
  if (nightF > 0.001) {
    float mMu = max(dot(dir, MOON_DIR), 0.0);
    col += vec3(0.08, 0.13, 0.22) * pow(mMu, 24.0) * nightF;
    float moonDisk = smoothstep(0.99986, 0.99993, mMu);
    col += vec3(1.5, 1.85, 2.3) * moonDisk * 2.4 * diskStrength * nightF;
  }

  return col;
}

// Aerial perspective with sun-forward inscattering.
vec3 applyHaze(vec3 color, vec3 worldPos, vec3 camPos) {
  vec3 ray = worldPos - camPos;
  float dist = length(ray);
  vec3 rd = ray / max(dist, 1e-4);
  vec3 hazeDir = normalize(vec3(rd.x, max(rd.y * 0.35, 0.02), rd.z));
  vec3 hazeCol = skyRadiance(hazeDir, 0.0);

  float od = max(dist * uFogDensity, 0.0);
  float lowMist = 1.0 + 0.4 * exp(-max(worldPos.y, 0.0) * 0.02);
  float fogAmt = 1.0 - exp(-od * lowMist);
  fogAmt = clamp(fogAmt, 0.0, 0.92);
  return mix(color, hazeCol, fogAmt);
}
`;
