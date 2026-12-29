import * as THREE from 'three';
import { ISLAND_SPECS, buildKarstGeometry } from '../src/karsts.js';
import { createTourCurve } from '../src/tour.js';

const geos = ISLAND_SPECS.map((s, i) => ({ name: `island-${i}-${s.mode}`, geo: buildKarstGeometry(s) }));

const CELL = 40;
const grid = new Map();
const triangles = [];

function key(ix, iy, iz) {
  return `${ix},${iy},${iz}`;
}

for (const { name, geo } of geos) {
  const pos = geo.attributes.position;
  const idx = geo.index.array;
  for (let i = 0; i < idx.length; i += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(pos, idx[i]);
    const b = new THREE.Vector3().fromBufferAttribute(pos, idx[i + 1]);
    const c = new THREE.Vector3().fromBufferAttribute(pos, idx[i + 2]);
    const triIndex = triangles.length;
    const tri = new THREE.Triangle(a, b, c);
    triangles.push({ tri, name });

    const minX = Math.floor(Math.min(a.x, b.x, c.x) / CELL);
    const maxX = Math.floor(Math.max(a.x, b.x, c.x) / CELL);
    const minY = Math.floor(Math.min(a.y, b.y, c.y) / CELL);
    const maxY = Math.floor(Math.max(a.y, b.y, c.y) / CELL);
    const minZ = Math.floor(Math.min(a.z, b.z, c.z) / CELL);
    const maxZ = Math.floor(Math.max(a.z, b.z, c.z) / CELL);
    for (let ix = minX; ix <= maxX; ix++) {
      for (let iy = minY; iy <= maxY; iy++) {
        for (let iz = minZ; iz <= maxZ; iz++) {
          const k = key(ix, iy, iz);
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(triIndex);
        }
      }
    }
  }
}

const curve = createTourCurve();

// Mirror of tour.js soft push-out so we verify what the camera actually flies
function applySafety(p) {
  if (p.y < 4.5) p.y = 4.5;
  for (const s of ISLAND_SPECS) {
    if (p.y > s.h + 25) continue;
    const dx = p.x - s.x;
    const dz = p.z - s.z;
    const d = Math.hypot(dx, dz);
    const maxScale = Math.max(s.sx ?? 1, s.sz ?? 1);
    const safeR = s.r * maxScale * 1.12 + 30;
    if (d < safeR && d > 1e-4) {
      const push = safeR - d;
      p.x += (dx / d) * push;
      p.z += (dz / d) * push;
    }
  }
}

let maxPush = 0;
for (let s = 0; s < 2200; s++) {
  const raw = curve.getPointAt(s / 2200);
  const p = raw.clone();
  applySafety(p);
  maxPush = Math.max(maxPush, p.distanceTo(raw));
}
console.log('Max safety push on path (m):', maxPush.toFixed(2));

const length = curve.getLength();
const SAMPLES = 2200;
const closestOut = new THREE.Vector3();

const hits = [];
let minDist = Infinity;

for (let s = 0; s < SAMPLES; s++) {
  const u = s / SAMPLES;
  const p = curve.getPointAt(u);
  applySafety(p);
  let localMin = Infinity;
  let localName = '';
  const rCells = 3; // 120m search radius
  const cx = Math.floor(p.x / CELL);
  const cy = Math.floor(p.y / CELL);
  const cz = Math.floor(p.z / CELL);
  const seen = new Set();
  for (let dx = -rCells; dx <= rCells; dx++) {
    for (let dy = -rCells; dy <= rCells; dy++) {
      for (let dz = -rCells; dz <= rCells; dz++) {
        const bucket = grid.get(key(cx + dx, cy + dy, cz + dz));
        if (!bucket) continue;
        for (const ti of bucket) {
          if (seen.has(ti)) continue;
          seen.add(ti);
          const { tri, name } = triangles[ti];
          tri.closestPointToPoint(p, closestOut);
          const d = closestOut.distanceTo(p);
          if (d < localMin) {
            localMin = d;
            localName = name;
          }
        }
      }
    }
  }
  if (localMin < minDist) minDist = localMin;
  hits.push({ u: +u.toFixed(4), p: [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)], dist: +localMin.toFixed(1), nearest: localName });
}

hits.sort((a, b) => a.dist - b.dist);
console.log(`Path length: ${length.toFixed(0)} m; avg speed for 92s: ${(length / 92).toFixed(1)} m/s`);
console.log('10 closest approaches (m from rock surface):');
console.table(hits.slice(0, 10));

// Pier & boat checks
const obstacles = [
  { name: 'sailboat-1', c: new THREE.Vector3(16, 10, -210), r: 12 },
  { name: 'sailboat-2', c: new THREE.Vector3(78, 10, -1240), r: 12 },
];
for (const ob of obstacles) {
  let best = Infinity;
  for (let s = 0; s < SAMPLES; s++) {
    const p = curve.getPointAt(s / SAMPLES);
    const d = Math.hypot(p.x - ob.c.x, p.z - ob.c.z);
    if (p.y < ob.c.y + 25) best = Math.min(best, d);
  }
  console.log(`${ob.name} min horizontal clearance: ${best.toFixed(1)} m`);
}
