import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { enhanceStandardMaterial } from './materials.js';
import { ISLAND_SPECS as KRABI_SPECS, buildKarstGeometry as buildKarstFromSpec } from './karsts.js';

export const ISLAND_SPECS = KRABI_SPECS;

/* Legacy karst builders superseded by ./karsts.js
export const ISLAND_SPECS = [
  // Central hero monolith & sea stacks
  { x: -131, z: -1080, h: 250, r: 80, taper: 0.26, sx: 1.05, sz: 0.88, rotY: 0.4, seed: 11, rough: 0.38 },
  { x: -156, z: -925, h: 23, r: 19, taper: 0.24, sx: 1.25, sz: 0.85, rotY: 0.2, seed: 23, rough: 0.38 },
  { x: -236, z: -1015, h: 148, r: 44, taper: 0.2, sx: 0.95, sz: 0.9, rotY: 0.5, seed: 137, rough: 0.38 },
  { x: -30, z: -1180, h: 172, r: 40, taper: 0.18, sx: 1.0, sz: 0.85, rotY: 0.1, seed: 139, rough: 0.38 },

  // Low reef point & sandbar anchoring the wooden pier
  { x: -190, z: -232, h: 11, r: 58, taper: 0.55, sx: 1.25, sz: 0.85, rotY: 0.4, seed: 53, rough: 0.34, beach: true },

  // Sheer Krabi coastline walls & buttress towers on the left (with beach coves)
  { x: -430, z: -560, h: 188, r: 148, taper: 0.17, sx: 1.35, sz: 1.0, rotY: 0.25, seed: 41, rough: 0.34, beach: true },
  { x: -425, z: -880, h: 208, r: 142, taper: 0.17, sx: 1.3, sz: 1.0, rotY: -0.2, seed: 31, rough: 0.34, beach: true },
  { x: -310, z: -740, h: 128, r: 50, taper: 0.2, sx: 1.05, sz: 0.9, rotY: 0.4, seed: 151, rough: 0.38 },
  { x: -380, z: -1190, h: 190, r: 112, taper: 0.19, sx: 1.25, sz: 0.95, rotY: 0.15, seed: 37, rough: 0.36, beach: true },

  // Right-hand karst islands framing the bay
  { x: 375, z: -790, h: 170, r: 92, taper: 0.19, sx: 1.15, sz: 1.0, rotY: 0.3, seed: 61, rough: 0.35, beach: true },
  { x: 235, z: -640, h: 92, r: 45, taper: 0.21, sx: 1.0, sz: 0.85, rotY: -0.4, seed: 63, rough: 0.36 },
  { x: 1250, z: -2600, h: 345, r: 255, taper: 0.2, sx: 1.5, sz: 1.0, rotY: 0.1, seed: 167, rough: 0.32 },
  { x: 2100, z: -3800, h: 450, r: 380, taper: 0.21, sx: 1.6, sz: 1.0, rotY: -0.2, seed: 169, rough: 0.32 },

  // Layered offshore karst islands across the bay
  { x: -760, z: -2150, h: 275, r: 130, taper: 0.2, sx: 1.3, sz: 1.0, rotY: 0.7, seed: 71, rough: 0.34 },
  { x: -540, z: -2600, h: 315, r: 140, taper: 0.18, sx: 1.15, sz: 1.0, rotY: 0.2, seed: 73, rough: 0.34 },
  { x: -25, z: -2150, h: 188, r: 78, taper: 0.18, sx: 1.0, sz: 0.9, rotY: 0.6, seed: 89, rough: 0.34 },
  { x: 620, z: -2900, h: 248, r: 120, taper: 0.2, sx: 1.2, sz: 1.0, rotY: 0.1, seed: 97, rough: 0.34 },
  { x: 1020, z: -3600, h: 285, r: 150, taper: 0.2, sx: 1.25, sz: 1.0, rotY: 0.4, seed: 101, rough: 0.34 },
  { x: -2500, z: -4800, h: 520, r: 340, taper: 0.22, sx: 1.4, sz: 1.0, rotY: 0.3, seed: 83, rough: 0.32 },
  { x: -3400, z: -6200, h: 620, r: 430, taper: 0.22, sx: 1.5, sz: 1.0, rotY: 0.0, seed: 103, rough: 0.3 },
  { x: -1150, z: -5200, h: 415, r: 220, taper: 0.2, sx: 1.2, sz: 1.0, rotY: 0.5, seed: 171, rough: 0.32 },
  { x: 3300, z: -6200, h: 565, r: 460, taper: 0.22, sx: 1.55, sz: 1.0, rotY: 0.3, seed: 107, rough: 0.3 },

  // Intriguing slender "leaning tower" sea stacks rising from open water
  { x: -8, z: -845, h: 96, r: 23, taper: 0.2, sx: 1.0, sz: 0.9, rotY: 0.7, seed: 191, rough: 0.34, waist: 0.22, lean: 0.14 },
  { x: 235, z: -520, h: 64, r: 19, taper: 0.22, sx: 1.0, sz: 0.9, rotY: 0.2, seed: 193, rough: 0.34, waist: 0.18, lean: -0.16 },
];

// Limestone sea arch (two legs, vaulted span) — camera can fly straight through it.
export const ARCH_SPEC = { x: 155, z: -560, rotY: 0.25, halfSpan: 58, archH: 60, seed: 211 };

export function buildArchGeometry(spec = ARCH_SPEC) {
  const noise = new Simplex(spec.seed * 7919);
  const nPhi = 88;
  const nTheta = 28;
  const positions = [];
  const aO = [];
  const indices = [];

  const center = (t) => {
    const phi = Math.PI * (0.004 + 0.992 * t);
    const sinP = Math.sin(phi);
    const x = -Math.cos(phi) * spec.halfSpan * (1 - 0.16 * sinP);
    const y = -16 + (spec.archH + 16) * Math.pow(sinP, 0.58);
    return new THREE.Vector3(x, y, 0);
  };

  for (let i = 0; i <= nPhi; i++) {
    const t = i / nPhi;
    const c = center(t);
    const cNext = center(Math.min(1, t + 0.005));
    const cPrev = center(Math.max(0, t - 0.005));
    const T = new THREE.Vector3().subVectors(cNext, cPrev).normalize();
    const Nxy = new THREE.Vector3(-T.y, T.x, 0).normalize();
    const Bz = new THREE.Vector3(0, 0, 1);

    // Legs thicker, arch vault robust, natural keystone taper
    const baseR = 16.5 + 6.5 * Math.pow(Math.abs(t - 0.5) * 2, 1.6);

    for (let j = 0; j < nTheta; j++) {
      const th = (j / nTheta) * Math.PI * 2;
      const ct = Math.cos(th);
      const st = Math.sin(th);
      const n1 = noise.fbm3(c.x * 0.035 + ct * 1.4, c.y * 0.035, c.z + st * 1.4, 3);
      const n2 = noise.ridged3(c.x * 0.07 + ct * 2.5, c.y * 0.05, st * 2.5, 3);
      const rad = baseR * (1 + n1 * 0.42 + (n2 - 0.45) * 0.28) * (st < -0.3 ? 1.04 : 1.0);
      // Slightly flattened underside vault
      const localX = Nxy.x * ct * rad;
      const localY = Nxy.y * ct * rad;
      const localZ = Bz.z * st * rad * 1.18; // wider in depth (z) for a chunky rock bridge

      positions.push(c.x + localX, c.y + localY, c.z + localZ);
      aO.push(Math.min(1, Math.max(0.2, 0.6 + (n2 - 0.4) * 0.8 + n1 * 0.4)));
    }
  }

  for (let i = 0; i < nPhi; i++) {
    const r0 = i * nTheta;
    const r1 = (i + 1) * nTheta;
    for (let j = 0; j < nTheta; j++) {
      const jn = (j + 1) % nTheta;
      indices.push(r0 + j, r0 + jn, r1 + j);
      indices.push(r0 + jn, r1 + jn, r1 + j);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aAO', new THREE.Float32BufferAttribute(aO, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.rotateY(spec.rotY);
  geo.translate(spec.x, 0, spec.z);
  return geo;
}

export function buildKarstGeometry(spec) {
  const noise = new Simplex(spec.seed * 7919);
  const nTheta = 88;
  const nV = 68;
  const yBottom = -24;
  const yTop = spec.h;

  const positions = [];
  const aO = [];
  const indices = [];

  const p1 = spec.seed * 1.13;
  const p2 = spec.seed * 2.71;
  const p3 = spec.seed * 0.47;
  const p4 = spec.seed * 4.13;
  const twist = 0.06 * (spec.seed % 2 === 0 ? 1 : -1);

  for (let iv = 0; iv <= nV; iv++) {
    const v = iv / nV;
    const yBase = yBottom + (yTop - yBottom) * (0.14 * v + 0.86 * Math.pow(v, 1.18));
    const hn = Math.max(yBase, 0) / spec.h;

    // Steep Krabi cliff profile: near-vertical walls that round off sharply at the crown
    const cosProf = Math.cos(Math.min(hn, 0.9995) * Math.PI * 0.5);
    const domeTaper = Math.pow(Math.max(cosProf, 1e-4), spec.taper ?? 0.2);
    const linearTaper = Math.max(0, 1.0 - hn);
    let prof = domeTaper * 0.8 + linearTaper * 0.2;
    if (yBase < 0) prof = 1.0 + (-yBase / 24) * 0.08;

    // Leaning-tower waist (narrow neck, broader craggy crown)
    if (spec.waist) {
      prof *= 1 - spec.waist * Math.exp(-Math.pow((hn - 0.42) / 0.2, 2)) + spec.waist * 0.55 * Math.exp(-Math.pow((hn - 0.88) / 0.14, 2));
    }

    // Gentle sandy apron at beach coves right around sea level
    if (spec.beach) {
      prof += 0.24 * Math.exp(-Math.pow((yBase - 0.6) / 2.4, 2)) + 0.08 * Math.exp(-Math.pow(yBase / 8.0, 2));
    }

    for (let s = 0; s < nTheta; s++) {
      const theta = (s / nTheta) * Math.PI * 2;
      const ct = Math.cos(theta);
      const st = Math.sin(theta);
      const ang = theta + hn * twist;

      const lobe =
        1 +
        0.14 * Math.sin(2 * ang + p1) +
        0.09 * Math.sin(3 * ang + p2) +
        0.055 * Math.sin(5 * ang + p3) +
        0.025 * Math.sin(9 * ang + p4);

      // Columnar fissures & sharp vertical ribs on limestone faces
      const n1 = noise.fbm3(ct * 2.4 + spec.seed, yBase * 0.003, st * 2.4 - spec.seed, 4);
      const n2 = noise.ridged3(ct * 5.8 - spec.seed, yBase * 0.0042, st * 5.8 + spec.seed, 4);
      const rough = spec.rough ?? 0.35;

      // Wave-cut undercut notch just above sea level
      const notch = 1 - 0.085 * Math.exp(-Math.pow((yBase - 1.8) / 3.4, 2));

      let R = spec.r * prof * lobe * (1 + n1 * rough * 1.7 + (n2 - 0.45) * rough * 0.85) * notch;
      R = Math.max(R, 0.6);

      const lx = ct * R * (spec.sx ?? 1);
      const lz = st * R * (spec.sz ?? 1);
      const rot = spec.rotY ?? 0;
      const leanX = spec.lean ? spec.h * spec.lean * hn * hn : 0;
      const leanZ = spec.lean ? -spec.h * spec.lean * 0.5 * hn * hn : 0;
      const wx = lx * Math.cos(rot) - lz * Math.sin(rot) + spec.x + leanX;
      const wz = lx * Math.sin(rot) + lz * Math.cos(rot) + spec.z + leanZ;

      const yJag = noise.noise3(ct * 2.5 + spec.seed, 0.7, st * 2.5) * spec.h * 0.042 * hn * (1 - Math.pow(hn, 4));
      const wy = yBase + yJag;

      positions.push(wx, wy, wz);
      const ao = Math.min(1.0, Math.max(0.18, 0.58 + (n2 - 0.42) * 0.85 + n1 * 0.6));
      aO.push(ao);
    }
  }

  // Apex vertex (follows crown lean)
  const apexIndex = positions.length / 3;
  positions.push(
    spec.x + (spec.lean ? spec.h * spec.lean : 0),
    yTop + spec.h * 0.006,
    spec.z + (spec.lean ? -spec.h * spec.lean * 0.5 : 0)
  );
  aO.push(0.95);

  for (let iv = 0; iv < nV; iv++) {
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

  const lastRing = nV * nTheta;
  for (let s = 0; s < nTheta; s++) {
    const sn = (s + 1) % nTheta;
    indices.push(lastRing + s, apexIndex, lastRing + sn);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aAO', new THREE.Float32BufferAttribute(aO, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
*/

function buildPier(sharedUniforms) {
  const start = new THREE.Vector2(-138, -222);
  const end = new THREE.Vector2(-52, -148);
  const dir = new THREE.Vector2().subVectors(end, start);
  const length = dir.length();
  dir.normalize();
  const perp = new THREE.Vector2(-dir.y, dir.x);
  const angle = Math.atan2(dir.x, dir.y); // rotation around Y to align local +Z with dir

  const woodParts = [];
  const color = new THREE.Color();

  function addBox(w, h, d, lx, ly, lz, rotZ = 0, shade = 1) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rotZ) g.rotateZ(rotZ);
    // Convert local pier coords (x = lateral, z = along pier) into world
    const wx = start.x + perp.x * lx + dir.x * lz;
    const wz = start.y + perp.y * lx + dir.y * lz;
    g.rotateY(angle);
    g.translate(wx, ly, wz);
    color.setRGB(0.14 * shade, 0.105 * shade, 0.075 * shade);
    const count = g.attributes.position.count;
    const cols = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      cols[i * 3] = color.r;
      cols[i * 3 + 1] = color.g;
      cols[i * 3 + 2] = color.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    // Strip uv to match across merged geometries
    g.deleteAttribute('uv');
    woodParts.push(g);
  }

  const halfW = 2.9;
  const deckY = 5.0;
  const step = 4.0;

  for (let z = 0; z <= length; z += step) {
    for (const side of [-1, 1]) {
      const lx = side * (halfW - 0.3);
      // Pilings run deep below the surface
      const g = new THREE.CylinderGeometry(0.22, 0.28, deckY + 11.5, 8);
      const tiltX = (Math.sin(z * 3.1 + side) * 0.018);
      g.rotateX(tiltX);
      const wx = start.x + perp.x * lx + dir.x * z;
      const wz = start.y + perp.y * lx + dir.y * z;
      g.rotateY(angle);
      g.translate(wx, deckY - (deckY + 11.5) / 2 + 0.35, wz);
      color.setRGB(0.095, 0.07, 0.052);
      const count = g.attributes.position.count;
      const cols = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        cols[i * 3] = color.r;
        cols[i * 3 + 1] = color.g;
        cols[i * 3 + 2] = color.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      g.deleteAttribute('uv');
      woodParts.push(g);

      // Tall weathered mooring stakes above deck (classic fishing-pier stickwork)
      if (Math.round(z / step) % 2 === 0) {
        const stakeH = 2.2 + 1.4 * Math.abs(Math.sin(z * 5.7 + side * 2.1));
        const sg = new THREE.CylinderGeometry(0.12, 0.15, stakeH, 6);
        sg.rotateX(Math.sin(z * 1.7) * 0.05);
        const sx = start.x + perp.x * lx + dir.x * z;
        const sz = start.y + perp.y * lx + dir.y * z;
        sg.rotateY(angle);
        sg.translate(sx, deckY + stakeH / 2 - 0.2, sz);
        color.setRGB(0.085, 0.062, 0.046);
        const sc2 = sg.attributes.position.count;
        const cols2 = new Float32Array(sc2 * 3);
        for (let i = 0; i < sc2; i++) {
          cols2[i * 3] = color.r;
          cols2[i * 3 + 1] = color.g;
          cols2[i * 3 + 2] = color.b;
        }
        sg.setAttribute('color', new THREE.BufferAttribute(cols2, 3));
        sg.deleteAttribute('uv');
        woodParts.push(sg);
      }
    }
    // Cross beams under the planks
    addBox(halfW * 2 + 0.3, 0.32, 0.34, 0, deckY - 0.28, z, 0, 0.85);
  }

  // Longitudinal stringers
  for (const side of [-1, 1]) {
    addBox(0.24, 0.32, length, side * (halfW - 0.9), deckY - 0.12, length / 2, 0, 0.9);
  }

  // Planks
  for (let z = 0.2; z < length; z += 0.52) {
    const shade = 0.82 + 0.35 * Math.abs(Math.sin(z * 17.3));
    addBox(halfW * 2 + 0.5, 0.1, 0.45, 0, deckY + 0.05 + Math.sin(z * 9.1) * 0.015, z, 0, shade);
  }

  // Small wooden hut near the shore end
  addBox(5.2, 3.4, 6.2, -0.4, deckY + 1.75, 12, 0, 0.78);
  const roof = new THREE.ConeGeometry(4.7, 2.3, 4);
  roof.rotateY(Math.PI / 4);
  roof.scale(0.86, 1, 1.05);
  {
    const wx = start.x + perp.x * -0.4 + dir.x * 12;
    const wz = start.y + perp.y * -0.4 + dir.y * 12;
    roof.rotateY(angle);
    roof.translate(wx, deckY + 4.55, wz);
    color.setRGB(0.075, 0.06, 0.05);
    const count = roof.attributes.position.count;
    const cols = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      cols[i * 3] = color.r;
      cols[i * 3 + 1] = color.g;
      cols[i * 3 + 2] = color.b;
    }
    roof.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    roof.deleteAttribute('uv');
    woodParts.push(roof);
  }

  const merged = mergeGeometries(woodParts, false);
  merged.computeBoundingSphere();
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.0,
  });
  enhanceStandardMaterial(mat, sharedUniforms);
  const mesh = new THREE.Mesh(merged, mat);

  // Warm pier lanterns that glow at dusk / night
  const lanternMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.25, 0.45) });
  const lanterns = new THREE.Group();
  const lanternPositions = [18, length * 0.55, length - 3];
  const postMat = new THREE.MeshStandardMaterial({ color: 0x2c2118, roughness: 0.9 });
  enhanceStandardMaterial(postMat, sharedUniforms);
  for (const lz of lanternPositions) {
    const wx = start.x + perp.x * (halfW - 0.4) + dir.x * lz;
    const wz = start.y + perp.y * (halfW - 0.4) + dir.y * lz;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.4, 6), postMat);
    post.position.set(wx, deckY + 2.1, wz);
    lanterns.add(post);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), lanternMat);
    bulb.position.set(wx, deckY + 4.25, wz);
    lanterns.add(bulb);
  }

  const group = new THREE.Group();
  group.add(mesh, lanterns);

  return { group, lanternMat };
}

function buildSailboatGeometry() {
  // Lofted yacht hull with sheer line, transom and deck
  const L = 12.5;
  const halfBeam = 2.05;
  const nS = 26;
  const nC = 14;
  const positions = [];
  const indices = [];

  for (let i = 0; i <= nS; i++) {
    const t = i / nS;
    const x = (t - 0.5) * L;
    let w;
    if (t < 0.72) {
      w = halfBeam * (0.68 + 0.32 * Math.sin((t / 0.72) * Math.PI * 0.5));
    } else {
      w = halfBeam * Math.cos(((t - 0.72) / 0.28) * Math.PI * 0.49);
    }
    w = Math.max(w, 0.03);
    const deckY = 1.35 + 0.55 * Math.pow(t, 2.5) + 0.15 * Math.pow(1 - t, 3);
    const draft = 1.55 * Math.sin(Math.PI * (0.12 + t * 0.82));

    for (let j = 0; j <= nC; j++) {
      const a = (j / nC) * Math.PI;
      const z = Math.cos(a) * w;
      const y = deckY - (deckY + draft) * Math.pow(Math.sin(a), 1.25);
      positions.push(x, y, z);
    }
  }

  const rowLen = nC + 1;
  for (let i = 0; i < nS; i++) {
    for (let j = 0; j < nC; j++) {
      const a = i * rowLen + j;
      const b = a + 1;
      const c = a + rowLen;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  // Deck strip
  const deckStart = positions.length / 3;
  for (let i = 0; i <= nS; i++) {
    const t = i / nS;
    const x = (t - 0.5) * L;
    let w;
    if (t < 0.72) w = halfBeam * (0.68 + 0.32 * Math.sin((t / 0.72) * Math.PI * 0.5));
    else w = halfBeam * Math.cos(((t - 0.72) / 0.28) * Math.PI * 0.49);
    w = Math.max(w, 0.03);
    const deckY = 1.35 + 0.55 * Math.pow(t, 2.5) + 0.15 * Math.pow(1 - t, 3);
    positions.push(x, deckY - 0.04, -w * 0.98, x, deckY - 0.04, w * 0.98);
  }
  for (let i = 0; i < nS; i++) {
    const a = deckStart + i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  hull.setIndex(indices);
  hull.computeVertexNormals();
  return hull;
}

function makeCurvedSail(width, height, belly) {
  // Right triangle sail: luff along local Y from (0,0) to (0,height), foot along X
  const nx = 12;
  const ny = 20;
  const pos = [];
  const idx = [];
  for (let j = 0; j <= ny; j++) {
    const v = j / ny;
    const wAtV = width * (1 - v);
    for (let i = 0; i <= nx; i++) {
      const u = i / nx;
      const x = u * wAtV;
      const y = v * height;
      const z = Math.sin(u * Math.PI) * belly * (1 - v * 0.7);
      pos.push(x, y, z);
    }
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const b = a + 1;
      const c = a + nx + 1;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function buildSailboat(sharedUniforms, scale = 1) {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({ color: 0xd8cdb8, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide });
  enhanceStandardMaterial(hullMat, sharedUniforms);

  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2b2a28, roughness: 0.5 });
  enhanceStandardMaterial(darkMat, sharedUniforms);

  const sailMat = new THREE.MeshStandardMaterial({
    color: 0xe9dcc0,
    roughness: 0.8,
    side: THREE.DoubleSide,
    emissive: 0x3a2714,
    emissiveIntensity: 0.15,
  });
  enhanceStandardMaterial(sailMat, sharedUniforms);

  const hull = new THREE.Mesh(buildSailboatGeometry(), hullMat);
  group.add(hull);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.05, 2.7), hullMat);
  cabin.position.set(-0.6, 1.95, 0);
  group.add(cabin);

  const mastH = 21.5;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, mastH, 8), darkMat);
  mast.position.set(1.7, 1.6 + mastH / 2, 0);
  group.add(mast);

  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 7.6, 8), darkMat);
  boom.rotation.z = Math.PI / 2;
  boom.position.set(1.7 - 3.8, 3.5, 0);
  group.add(boom);

  // Mainsail (curved, billowing softly, slightly lowered boom)
  const mainSail = new THREE.Mesh(makeCurvedSail(7.1, 18.4, 0.95), sailMat);
  mainSail.position.set(1.62, 3.6, 0);
  mainSail.scale.x = -1; // extends aft (-X)
  group.add(mainSail);

  // Small forward jib extending toward the bow (+X)
  const jib = new THREE.Mesh(makeCurvedSail(3.8, 16.0, 0.65), sailMat);
  jib.position.set(1.85, 3.5, 0);
  group.add(jib);

  group.scale.setScalar(scale);
  return group;
}

export function createEnvironment(scene, sharedUniforms) {
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.0,
  });
  enhanceStandardMaterial(rockMat, sharedUniforms, { rock: true });

  const islandGroup = new THREE.Group();
  for (const spec of KRABI_SPECS) {
    const geo = buildKarstFromSpec(spec);
    const mesh = new THREE.Mesh(geo, rockMat);
    islandGroup.add(mesh);
  }
  scene.add(islandGroup);

  const pier = buildPier(sharedUniforms);
  scene.add(pier.group);

  const boat1 = buildSailboat(sharedUniforms, 1.0);
  boat1.position.set(16, 0, -210);
  boat1.rotation.y = -0.35;
  scene.add(boat1);

  const boat2 = buildSailboat(sharedUniforms, 0.95);
  boat2.position.set(78, 0, -1240);
  boat2.rotation.y = 0.5;
  scene.add(boat2);

  const boats = [
    { group: boat1, x: 16, z: -210, phase: 0.0 },
    { group: boat2, x: 78, z: -1240, phase: 2.1 },
  ];

  function update(time, swell, sampleHeight) {
    for (const b of boats) {
      const hC = sampleHeight(b.x, b.z, time, swell);
      const hF = sampleHeight(b.x + 4, b.z, time, swell);
      const hS = sampleHeight(b.x, b.z + 3, time, swell);
      b.group.position.y = hC * 0.55 - 0.15;
      b.group.rotation.z = (hF - hC) * 0.08 + Math.sin(time * 0.55 + b.phase) * 0.03;
      b.group.rotation.x = (hS - hC) * 0.1 + Math.cos(time * 0.45 + b.phase) * 0.02;
    }
  }

  function setLanternGlow(nightF, sunUp) {
    const strength = nightF * nightF;
    pier.lanternMat.color.setRGB(2.4 * strength + 0.04, 1.25 * strength + 0.028, 0.35 * strength + 0.016);
  }

  return { islandGroup, update, setLanternGlow };
}
