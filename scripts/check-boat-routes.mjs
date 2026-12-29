import * as THREE from 'three';
import { ISLAND_SPECS, buildKarstGeometry } from '../src/karsts.js';
import { BOAT_ROUTES } from '../src/boatRoutes.js';

// Waterline rock vertices (y < 8m) for 2D shoreline clearance
const rockPts = [];
ISLAND_SPECS.forEach((spec, i) => {
  const g = buildKarstGeometry(spec);
  const pos = g.attributes.position.array;
  const pts = [];
  for (let k = 0; k < pos.length; k += 3) {
    if (pos[k + 1] < 8) pts.push([pos[k], pos[k + 2]]);
  }
  rockPts.push({ name: `island-${i}-${spec.mode}`, pts });
});

const pierA = new THREE.Vector2(-138, -222);
const pierB = new THREE.Vector2(-52, -148);
const seg = new THREE.Line3(new THREE.Vector3(pierA.x, 0, pierA.y), new THREE.Vector3(pierB.x, 0, pierB.y));
const boats = [
  { name: 'sailboat-1', x: 16, z: -210 },
  { name: 'sailboat-2', x: 78, z: -1240 },
];

BOAT_ROUTES.forEach((r, idx) => {
  const pts3 = r.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(pts3, true, 'centripetal', 0.5);
  let minRock = Infinity, rockName = '';
  let minPier = Infinity;
  for (let s = 0; s < 900; s++) {
    const p = curve.getPointAt(s / 900);
    for (const { name, pts } of rockPts) {
      // coarse bounding skip
      for (let k = 0; k < pts.length; k += 3) {
        const d = Math.hypot(p.x - pts[k][0], p.z - pts[k][1]);
        if (d < minRock) { minRock = d; rockName = name; }
      }
    }
    const cp = new THREE.Vector3();
    seg.closestPointToPoint(p, true, cp);
    minPier = Math.min(minPier, cp.distanceTo(p));
  }
  let minBoat = Infinity;
  for (const b of boats) {
    for (let s = 0; s < 900; s++) {
      const p = curve.getPointAt(s / 900);
      minBoat = Math.min(minBoat, Math.hypot(p.x - b.x, p.z - b.z));
    }
  }
  console.log(`route ${idx}: len=${curve.getLength().toFixed(0)}m, minRock=${minRock.toFixed(1)}m (${rockName}), minPier=${minPier.toFixed(1)}m, minSailboat=${minBoat.toFixed(1)}m`);
});
