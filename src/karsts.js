import * as THREE from 'three';
import { Simplex } from './noise.js';

// Krabi / Andaman limestone formations modeled after reference photos:
//  - Phra Nang / Railay fused monoliths: steep blocky slabs, angular fracture faces,
//    jungle crowns, pale grey limestone with rust streaks and clinging green tufts
//  - Ko Tapu "leaning stack": slender inverted column, narrow wave-cut waist, craggy top
//  - Escarpment cliff ranges: long sheer pale grey walls with jagged multi-peak ridges
//  - White-sand bars & low sandy headlands fringed by bright turquoise shallows
export const ISLAND_SPECS = [
  // Hero Phra Nang-style fused twin karst standing in open water
  { x: -95, z: -760, h: 206, r: 62, sx: 1.2, sz: 0.9, squareness: 0.54, mode: 'monolith', taper: 0.34, wallExp: 4.6, rotY: 0.35, seed: 11, rough: 0.3 },
  { x: -22, z: -725, h: 116, r: 26, sx: 1.05, sz: 0.9, squareness: 0.56, mode: 'monolith', taper: 0.26, wallExp: 4.0, rotY: 0.6, seed: 17, rough: 0.32 },

  // Isolated leaning "Ko Tapu" sea stack
  { x: 128, z: -540, h: 122, r: 22, squareness: 0.62, mode: 'stack', lean: 0.13, rotY: 0.5, seed: 191, rough: 0.28 },

  // Compact rock islet (Koh Poda style) + curved white sandbar
  { x: -265, z: -460, h: 92, r: 33, sx: 1.15, sz: 0.95, squareness: 0.58, mode: 'monolith', taper: 0.28, wallExp: 5.0, rotY: 0.2, seed: 211, rough: 0.3, beach: true },
  { x: -324, z: -478, h: 3.6, r: 48, sx: 1.65, sz: 0.72, mode: 'sandbar', rotY: -0.35, seed: 213, rough: 0.12 },

  // Low sandy peninsula point anchoring the wooden pier + sheer coastal cliff ranges
  { x: -205, z: -248, h: 15, r: 66, sx: 1.35, sz: 0.85, mode: 'land', beach: true, rotY: 0.3, seed: 53, rough: 0.2 },
  { x: -470, z: -690, h: 208, r: 102, sx: 1.7, sz: 0.85, squareness: 0.5, mode: 'escarpment', taper: 0.2, wallExp: 7.0, rotY: 0.25, seed: 31, rough: 0.26, beach: true },
  { x: -485, z: -1230, h: 248, r: 88, sx: 1.35, sz: 0.85, squareness: 0.52, mode: 'monolith', taper: 0.28, wallExp: 5.2, rotY: -0.1, seed: 37, rough: 0.3, beach: true },
  { x: -740, z: -2120, h: 315, r: 148, sx: 1.8, sz: 0.85, squareness: 0.48, mode: 'escarpment', taper: 0.2, wallExp: 7.0, seed: 71, rough: 0.28 },

  // Sparse misty limestone ranges far out across the bay (wide open water between)
  { x: -1900, z: -3800, h: 430, r: 240, sx: 2.2, sz: 0.85, squareness: 0.46, mode: 'escarpment', taper: 0.2, wallExp: 7.0, rotY: 0.3, seed: 83, rough: 0.26 },
  { x: 820, z: -3500, h: 350, r: 180, sx: 1.7, sz: 0.9, squareness: 0.48, mode: 'escarpment', taper: 0.2, wallExp: 7.0, rotY: -0.2, seed: 97, rough: 0.26 },
  { x: 2000, z: -4000, h: 470, r: 270, sx: 1.8, sz: 0.9, squareness: 0.46, mode: 'escarpment', taper: 0.2, wallExp: 7.0, rotY: 0.1, seed: 61, rough: 0.26 },
];

function smoothstep(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function superellipse(theta, p) {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return [
    Math.sign(c) * Math.pow(Math.abs(c), p),
    Math.sign(s) * Math.pow(Math.abs(s), p),
  ];
}

export function buildKarstGeometry(spec) {
  const mode = spec.mode || 'monolith';
  const noise = new Simplex(spec.seed * 7919);
  const nTheta = 104;
  const nV = 76;
  const isLow = mode === 'sandbar' || mode === 'land';
  const yBottom = isLow ? -6 : -12;
  const yTop = spec.h;

  const positions = [];
  const aO = [];
  const aSand = [];
  const aHf = [];
  const indices = [];

  const p1 = spec.seed * 1.13;
  const p2 = spec.seed * 2.71;
  const p3 = spec.seed * 0.47;
  const p4 = spec.seed * 4.13;
  const sq = spec.squareness ?? 0.58;
  const rough = spec.rough ?? 0.3;

  // Vertical planar joint fractures (horizontal normals -> crisp flat cliff facets, no vertical shear)
  const fracturePlanes = [];
  for (let k = 0; k < 3; k++) {
    const a = spec.seed * 1.7 + k * 2.15;
    const n = new THREE.Vector2(Math.cos(a), Math.sin(a));
    const d = spec.r * (1.05 + 0.14 * k) * ((spec.sx + spec.sz) * 0.5);
    fracturePlanes.push({ n, d });
  }

  const roofExtra = mode === 'escarpment' ? 5 : 0;
  const nRings = nV + roofExtra;

  for (let iv = 0; iv <= nRings; iv++) {
    const v = Math.min(iv / nV, 1);
    let yBase = yBottom + (yTop - yBottom) * v;
    const isRoof = iv > nV;
    const roofScale = isRoof ? Math.pow(Math.max(0, 1 - (iv - nV) / roofExtra), 1.4) : 1;
    const hn = isRoof ? 1 : Math.max(yBase, 0) / Math.max(spec.h, 1);

    let prof = 1.0;
    if (mode === 'sandbar') {
      const hFrac = Math.min(Math.max(yBase / (spec.h + 0.4), 0), 0.9995);
      prof = Math.sqrt(Math.max(0.0004, 1 - hFrac * hFrac));
      if (yBase < 0) prof = 1 + (-yBase / 6) * 0.14;
    } else if (mode === 'land') {
      const hFrac = Math.min(Math.max(yBase / (spec.h + 0.6), 0), 0.9995);
      prof = Math.pow(Math.max(0.0004, 1 - hFrac * hFrac), 0.55) * (1 - 0.18 * hn);
      if (yBase < 0) prof = 1.1 + (-yBase / 6) * 0.1;
      if (spec.beach) prof += 0.09 * Math.exp(-Math.pow(yBase / 1.4, 2));
    } else if (mode === 'stack') {
      // Inverted Ko Tapu column: narrow wave-cut waist widening into a craggy crown
      prof = 0.56 + 0.52 * Math.pow(Math.min(hn / 0.88, 1), 1.25);
      if (hn > 0.88) {
        const t = (hn - 0.88) / 0.12;
        prof = 1.08 * Math.sqrt(Math.max(0.0006, 1 - t * t * 0.99));
      }
      if (yBase < 0) prof = 0.62 + (-yBase / 12) * 0.1;
    } else {
      // Monolith & sheer cliff escarpment: near-vertical walls + rugged rounded/flat crown
      const wallExp = spec.wallExp ?? 5.0;
      const wallShape = Math.pow(Math.max(0, 1 - Math.pow(Math.min(hn, 0.9998), wallExp)), spec.taper ?? 0.3);
      prof = wallShape * 0.88 + Math.max(0, 1 - hn) * 0.12;
      if (mode === 'escarpment') {
        prof = Math.max(prof, 0.3);
      }
      if (yBase < 0) prof = 1.0 + (-yBase / 12) * 0.06;
      if (spec.beach) prof += 0.22 * Math.exp(-Math.pow((yBase - 0.7) / 1.9, 2));
    }
    prof *= roofScale;

    for (let s = 0; s < nTheta; s++) {
      const theta = (s / nTheta) * Math.PI * 2;
      const ct = Math.cos(theta);
      const st = Math.sin(theta);
      const [sex, sez] = superellipse(theta, sq);

      // Asymmetric planform lobes
      const lobe =
        1 +
        0.11 * Math.sin(2 * theta + p1) +
        0.075 * Math.sin(3 * theta + p2) +
        0.04 * Math.sin(5 * theta + p3) +
        0.02 * Math.sin(8 * theta + p4);

      // Multi-scale blocky crag noise: large rock masses (~70m), vertical ribs, mid-size ledges (~15m)
      const n1 = noise.fbm3(ct * 2.6 + spec.seed, yBase * 0.009, st * 2.6 - spec.seed, 4);
      const n2 = noise.ridged3(ct * 6.0 - spec.seed, yBase * 0.022, st * 6.0 + spec.seed, 4);
      const n3 = noise.ridged3(ct * 14.0 + spec.seed, yBase * 0.055, st * 14.0 - spec.seed, 3);
      const fine = noise.noise3(ct * 20 + yBase * 0.03, yBase * 0.09, st * 20);
      const crownDamp = 1 - 0.45 * smoothstep(0.93, 1.0, hn);

      // Wave-cut undercut notch just above sea level (reduced on sand beaches)
      const notchDepth = spec.beach || isLow ? 0.035 : 0.09;
      const notch = 1 - notchDepth * Math.exp(-Math.pow((yBase - 2.0) / 3.2, 2));

      let R =
        spec.r *
        prof *
        lobe *
        (1 + (n1 * 0.8 + (n2 - 0.45) * 0.26 + (n3 - 0.45) * 0.12) * rough * 1.9 * crownDamp + fine * 0.015) *
        notch;
      R = Math.max(R, isRoof && roofScale === 0 ? 0.2 : (mode === 'sandbar' ? 0.15 : 0.5));

      let lx = sex * R * (spec.sx ?? 1);
      let lz = sez * R * (spec.sz ?? 1);

      // Planar vertical joint facets (faded out on crown so no top shards form)
      if (mode === 'monolith' || mode === 'stack' || mode === 'escarpment') {
        const cutFade = 1 - smoothstep(0.8, 0.96, hn);
        for (const { n, d } of fracturePlanes) {
          const dist = lx * n.x + lz * n.y - d;
          if (dist > 0) {
            lx -= n.x * dist * 0.72 * cutFade;
            lz -= n.y * dist * 0.72 * cutFade;
          }
        }
      }

      const rot = spec.rotY ?? 0;
      const leanX = spec.lean ? spec.h * spec.lean * Math.pow(hn, 1.5) : 0;
      const leanZ = spec.lean ? -spec.h * spec.lean * 0.45 * Math.pow(hn, 1.5) : 0;
      const wx = lx * Math.cos(rot) - lz * Math.sin(rot) + spec.x + leanX;
      const wz = lx * Math.sin(rot) + lz * Math.cos(rot) + spec.z + leanZ;

      const yJag =
        noise.noise3(ct * 2.4 + spec.seed, 0.7, st * 2.4) *
        spec.h *
        (mode === 'escarpment' ? 0.055 : 0.035) *
        hn *
        (1 - Math.pow(hn, 5));
      const wy = isRoof
        ? yTop + Math.sin(lx * 0.07 + p1) * spec.h * 0.022 + Math.cos(lx * 0.035 - p2) * spec.h * 0.02
        : yBase + yJag + (isLow ? noise.noise2(wx * 0.03, wz * 0.03) * 0.35 : 0);

      positions.push(wx, wy, wz);
      const ao = Math.min(1, Math.max(0.25, 0.62 + (n2 - 0.42) * 0.65 + n1 * 0.5 + fine * 0.1));
      aO.push(ao);

      // Full-sand flag only on pure sandbars (beach rings computed smoothly in fragment shader)
      aSand.push(mode === 'sandbar' ? 1 : 0);
      aHf.push(hn);
    }
  }

  for (let iv = 0; iv < nRings; iv++) {
    const r0 = iv * nTheta;
    const r1 = (iv + 1) * nTheta;
    for (let s = 0; s < nTheta; s++) {
      const sn = (s + 1) % nTheta;
      const i00 = r0 + s;
      const i01 = r0 + sn;
      const i10 = r1 + s;
      const i11 = r1 + sn;
      indices.push(i00, i10, i01);
      indices.push(i01, i10, i11);
    }
  }

  {
    const leanX = spec.lean ? spec.h * spec.lean : 0;
    const leanZ = spec.lean ? -spec.h * spec.lean * 0.45 : 0;
    const apexIndex = positions.length / 3;
    const topY = mode === 'escarpment' ? yTop + spec.h * 0.015 : yTop + spec.h * 0.012;
    positions.push(spec.x + leanX, topY, spec.z + leanZ);
    aO.push(0.9);
    aSand.push(mode === 'sandbar' ? 1 : 0);
    aHf.push(1.0);

    const lastRing = nRings * nTheta;
    for (let s = 0; s < nTheta; s++) {
      const sn = (s + 1) % nTheta;
      indices.push(lastRing + s, apexIndex, lastRing + sn);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aAO', new THREE.Float32BufferAttribute(aO, 1));
  geo.setAttribute('aSand', new THREE.Float32BufferAttribute(aSand, 1));
  geo.setAttribute('aHf', new THREE.Float32BufferAttribute(aHf, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
