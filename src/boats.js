import * as THREE from 'three';
import { enhanceStandardMaterial } from './materials.js';
import { BOAT_ROUTES } from './boatRoutes.js';

const STRIPES = [
  new THREE.Color(0.04, 0.32, 0.5), // Andaman blue
  new THREE.Color(0.5, 0.09, 0.05), // vermilion
  new THREE.Color(0.05, 0.34, 0.16), // jade green
  new THREE.Color(0.55, 0.38, 0.06), // ochre gold
];

const CANOPY_COLORS = [
  new THREE.Color(0.04, 0.14, 0.32),
  new THREE.Color(0.38, 0.09, 0.05),
  new THREE.Color(0.07, 0.22, 0.1),
  new THREE.Color(0.36, 0.27, 0.15),
];

const SHIRTS = [
  new THREE.Color(0.12, 0.18, 0.32),
  new THREE.Color(0.42, 0.1, 0.08),
  new THREE.Color(0.42, 0.4, 0.35),
  new THREE.Color(0.36, 0.26, 0.08),
];

function buildHullGeometry(stripeColor) {
  const L = 10.8;
  const halfBeam = 1.02;
  const nS = 34;
  const nC = 12;
  const positions = [];
  const colors = [];
  const indices = [];

  const tar = new THREE.Color(0.05, 0.038, 0.028);
  const wood = new THREE.Color(0.24, 0.13, 0.065);
  const gunwaleWood = new THREE.Color(0.16, 0.085, 0.045);

  for (let i = 0; i <= nS; i++) {
    const t = i / nS;
    const x = (t - 0.5) * L;
    let w;
    if (t < 0.42) w = 0.5 + 0.5 * Math.sin((t / 0.42) * Math.PI * 0.5);
    else w = Math.pow(Math.max(0, Math.cos(Math.min(1, (t - 0.42) / 0.58) * Math.PI * 0.5)), 0.8);
    w = Math.max(w, 0.035) * halfBeam;

    const deckY = 0.72 + 0.26 * Math.pow(1 - t, 2) + 0.88 * Math.pow(t, 3.6);
    const keelY = -0.28 * Math.sin(Math.PI * Math.min(Math.max(t, 0.06), 0.94)) + 0.22 * Math.pow(t, 4);

    for (let j = 0; j <= nC; j++) {
      const a = (j / nC) * Math.PI;
      const z = Math.cos(a) * w;
      const y = deckY - (deckY - keelY) * Math.pow(Math.sin(a), 1.45);
      positions.push(x, y, z);

      const hFrac = (y - keelY) / Math.max(deckY - keelY, 1e-3);
      const col = new THREE.Color();
      if (hFrac > 0.8) col.copy(stripeColor);
      else if (hFrac > 0.28) col.copy(wood).multiplyScalar(0.85 + 0.3 * ((i % 3) / 3));
      else if (hFrac > 0.7) col.copy(gunwaleWood);
      else col.copy(tar);
      colors.push(col.r, col.g, col.b);
    }
  }

  const row = nC + 1;
  for (let i = 0; i < nS; i++) {
    for (let j = 0; j < nC; j++) {
      const a = i * row + j;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildCanopyRoofGeometry() {
  const nx = 12;
  const nz = 12;
  const positions = [];
  const indices = [];
  for (let i = 0; i <= nx; i++) {
    const x = -3.15 + (i / nx) * 5.65;
    for (let j = 0; j <= nz; j++) {
      const u = (j / nz) * 2 - 1; // -1..1 across width
      const z = u * 1.06;
      const y = 0.78 + 0.96 * Math.pow(Math.max(0, Math.cos(u * Math.PI * 0.5)), 0.85);
      positions.push(x, y, z);
    }
  }
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const a = i * (nz + 1) + j;
      const b = a + 1;
      const c = a + nz + 1;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function makeStdMat(params, sharedUniforms, side = THREE.FrontSide) {
  const m = new THREE.MeshStandardMaterial({ ...params, side });
  enhanceStandardMaterial(m, sharedUniforms);
  return m;
}

function buildRower(shirtColor, hatMat, sharedUniforms) {
  const g = new THREE.Group();
  const shirtMat = makeStdMat({ color: shirtColor, roughness: 0.9 }, sharedUniforms);
  const skinMat = makeStdMat({ color: 0x5a3c26, roughness: 0.8 }, sharedUniforms);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.54, 10), shirtMat);
  torso.position.set(0, 0.27, 0);
  torso.rotation.z = -0.12;
  g.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), skinMat);
  head.position.set(0.04, 0.66, 0);
  g.add(head);

  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.2, 16), hatMat);
  hat.position.set(0.04, 0.78, 0);
  hat.rotation.z = -0.08;
  g.add(hat);

  // Bent arms reaching forward to the oars
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.58, 8), skinMat);
    arm.position.set(0.22, 0.38, side * 0.22);
    arm.rotation.z = -1.05;
    arm.rotation.x = side * -0.25;
    g.add(arm);
  }

  // Folded legs on bench
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.36), shirtMat);
  legs.position.set(0.22, 0.08, 0);
  g.add(legs);

  return g;
}

function buildOarPivot(rowlockX, side, woodMat, sharedUniforms) {
  const pivot = new THREE.Group();
  pivot.position.set(rowlockX, 0.75, side * 0.98);
  pivot.rotation.order = 'YXZ';

  const inner = new THREE.Group();
  inner.rotation.x = side * 0.45; // shaft angles down & outboard into water

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 3.4, 8), woodMat);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.set(0, 0, 0.85 * side); // local Z axis after X rotation maps +Y to +Z
  // Cylinder after rotation.x=PI/2: original +Y maps to +Z, so length runs along Z
  inner.add(shaft);

  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.78, 0.15), woodMat);
  blade.rotation.x = -Math.PI / 2;
  blade.position.set(0, 0, 2.22 * side);
  inner.add(blade);

  pivot.add(inner);
  return { pivot, inner, side };
}

export function createTraditionalBoats(scene, sharedUniforms, sampleWaveHeight) {
  const group = new THREE.Group();
  scene.add(group);

  const darkWood = makeStdMat({ color: 0x2e1e12, roughness: 0.85 }, sharedUniforms);
  const benchWood = makeStdMat({ color: 0x5c3b20, roughness: 0.85 }, sharedUniforms);
  const poleWood = makeStdMat({ color: 0x4b321d, roughness: 0.8 }, sharedUniforms);
  const hatMat = makeStdMat({ color: 0xc8a86b, roughness: 0.9 }, sharedUniforms);
  const oarMat = makeStdMat({ color: 0x6b4a2b, roughness: 0.8 }, sharedUniforms);
  const ribbonColors = [0xd63a2f, 0xf2b62b, 0xe3488e, 0x2bb673, 0x2ea8e6].map(
    (c) => makeStdMat({ color: c, roughness: 0.7 }, sharedUniforms, THREE.DoubleSide)
  );

  const boats = [];
  const canopyRoofGeo = buildCanopyRoofGeometry();
  const ribbonGeo = new THREE.PlaneGeometry(0.1, 0.72);
  ribbonGeo.translate(0, -0.36, 0); // pivot at ribbon top

  BOAT_ROUTES.forEach((route, i) => {
    const curve = new THREE.CatmullRomCurve3(
      route.points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      true,
      'centripetal',
      0.5
    );

    const boatGroup = new THREE.Group();
    const hullMat = makeStdMat(
      { vertexColors: true, roughness: 0.78, metalness: 0.0 },
      sharedUniforms,
      THREE.DoubleSide
    );
    const hull = new THREE.Mesh(buildHullGeometry(STRIPES[i % STRIPES.length]), hullMat);
    boatGroup.add(hull);

    // Interior floor & thwart benches
    const floor = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.06, 1.35), benchWood);
    floor.position.set(-0.4, 0.08, 0);
    boatGroup.add(floor);

    for (const bx of [-3.4, -1.6, 0.4, 2.4]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 1.72), benchWood);
      bench.position.set(bx, 0.46, 0);
      boatGroup.add(bench);
    }

    // High curved Thai prow post with fluttering colored sashes
    const prowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(4.85, 1.3, 0),
      new THREE.Vector3(5.45, 2.0, 0),
      new THREE.Vector3(5.78, 2.68, 0),
    ]);
    const prow = new THREE.Mesh(new THREE.TubeGeometry(prowCurve, 12, 0.055, 6, false), darkWood);
    boatGroup.add(prow);

    const ribbons = [];
    ribbonColors.forEach((rm, k) => {
      const r = new THREE.Mesh(ribbonGeo, rm);
      r.position.set(5.74, 2.66, (k - 2) * 0.035);
      r.rotation.y = (k - 2) * 0.28;
      boatGroup.add(r);
      ribbons.push(r);
    });

    // Traditional long-tail motor shaft resting at the stern (iconic silhouette)
    const engineBox = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.42), darkWood);
    engineBox.position.set(-4.9, 1.15, 0);
    boatGroup.add(engineBox);
    const tailShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 3.68, 6), poleWood);
    tailShaft.position.set(-6.6, 0.45, 0);
    tailShaft.rotation.z = Math.PI / 2 + Math.atan2(1.4, 3.4);
    boatGroup.add(tailShaft);

    // Canopy on 4 of the 6 boats; open rowing hulls on the rest
    const hasCanopy = i !== 0 && i !== 4;
    if (hasCanopy) {
      const roofMat = makeStdMat(
        { color: CANOPY_COLORS[i % CANOPY_COLORS.length], roughness: 0.88 },
        sharedUniforms,
        THREE.DoubleSide
      );
      const roof = new THREE.Mesh(canopyRoofGeo, roofMat);
      boatGroup.add(roof);
      for (let k = 0; k < 5; k++) {
        const rx = -2.85 + k * 1.35;
        const arch = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(rx, 0.76, -0.98),
          new THREE.Vector3(rx, 1.82, 0),
          new THREE.Vector3(rx, 0.76, 0.98)
        );
        const rib = new THREE.Mesh(new THREE.TubeGeometry(arch, 10, 0.025, 5, false), poleWood);
        boatGroup.add(rib);
      }
    }

    // Rower with conical straw hat & two oars (seated forward, pushing stroke)
    const rowerX = -1.2;
    const rower = buildRower(SHIRTS[i % SHIRTS.length], hatMat, sharedUniforms);
    rower.position.set(rowerX, 0.49, 0);
    boatGroup.add(rower);

    // Extra passenger on a couple of canopy boats
    if (i === 2 || i === 3) {
      const pax = buildRower(SHIRTS[(i + 2) % SHIRTS.length], hatMat, sharedUniforms);
      pax.position.set(0.9, 0.49, 0.25);
      pax.scale.setScalar(0.92);
      boatGroup.add(pax);
    }

    const oarL = buildOarPivot(rowerX + 0.45, -1, oarMat, sharedUniforms);
    const oarR = buildOarPivot(rowerX + 0.45, 1, oarMat, sharedUniforms);
    boatGroup.add(oarL.pivot, oarR.pivot);

    boats.push({
      group: boatGroup,
      curve,
      length: curve.getLength(),
      u: route.startU,
      speed: route.speed,
      strokePhase: i * 1.37,
      rower,
      oars: [oarL, oarR],
      ribbons,
      pos: new THREE.Vector3(),
      dir: new THREE.Vector2(1, 0),
      sepOffset: new THREE.Vector2(0, 0),
    });
    group.add(boatGroup);
  });

  const tmpP = new THREE.Vector3();
  const tmpT = new THREE.Vector3();
  const sep = new THREE.Vector2();
  const oarLocal = new THREE.Vector3();
  const oarWorld = new THREE.Vector3();

  function update(dt, time, swell, boatVec4Uniforms, oarVec4Uniforms) {
    // Smooth soft separation between boats so passing routes never overlap hulls
    for (let i = 0; i < boats.length; i++) {
      for (let j = i + 1; j < boats.length; j++) {
        const a = boats[i];
        const b = boats[j];
        const dx = a.pos.x - b.pos.x;
        const dz = a.pos.z - b.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 26 && d > 0.01) {
          const push = (26 - d) * 0.5 * dt * 0.8;
          sep.set(dx / d, dz / d);
          a.sepOffset.x += sep.x * push;
          a.sepOffset.y += sep.y * push;
          b.sepOffset.x -= sep.x * push;
          b.sepOffset.y -= sep.y * push;
        }
      }
    }

    boats.forEach((b, i) => {
      const ph = time * 1.65 + b.strokePhase;
      const drive = Math.max(Math.cos(ph), 0);
      // Subtle rhythmic rowing surge
      const speedNow = b.speed * (0.82 + 0.36 * drive);
      b.u = (((b.u + (dt * speedNow) / b.length) % 1) + 1) % 1;

      b.curve.getPointAt(b.u, tmpP);
      b.curve.getTangentAt(b.u, tmpT);

      b.dir.set(tmpT.x, tmpT.z).normalize();
      b.pos.set(tmpP.x + b.sepOffset.x, 0, tmpP.z + b.sepOffset.y);

      // Relax separation offset gently
      b.sepOffset.multiplyScalar(Math.exp(-dt * 0.25));

      const yaw = Math.atan2(-b.dir.y, b.dir.x);
      const fx = b.dir.x;
      const fz = b.dir.y;

      const hBow = sampleWaveHeight(b.pos.x + fx * 4.2, b.pos.z + fz * 4.2, time, swell);
      const hStern = sampleWaveHeight(b.pos.x - fx * 4.2, b.pos.z - fz * 4.2, time, swell);
      const hC = (hBow + hStern) * 0.5;

      b.group.position.set(b.pos.x, hC * 0.78 - 0.04, b.pos.z);
      const pitch = Math.atan2(hBow - hStern, 8.4) * 0.7;
      const roll = Math.sin(time * 1.25 + b.strokePhase) * 0.03 + Math.sin(ph) * 0.025;
      b.group.rotation.set(roll, yaw, pitch, 'YXZ');

      // Rower leans into each pull
      b.rower.rotation.z = -0.08 + Math.cos(ph) * 0.14;

      // Oars: sweep fore-aft and lift cleanly out of the water on recovery
      const sweep = Math.sin(ph) * 0.46;
      const dip = THREE.MathUtils.smoothstep(Math.cos(ph), -0.35, 0.35); // 1 submerged, 0 lifted
      for (const o of b.oars) {
        o.pivot.rotation.y = sweep * o.side;
        o.pivot.rotation.x = THREE.MathUtils.lerp(-0.29, 0.02, dip);
      }
      b._oarDip = dip;

      // Ribbons flutter gently in the sea breeze
      b.ribbons.forEach((r, k) => {
        r.rotation.x = Math.sin(time * 3.1 + k * 1.4 + i) * 0.28 + 0.2;
        r.rotation.z = Math.sin(time * 2.3 + k * 0.9) * 0.22;
      });

      // Update wake uniform for this boat (velocity dir * speed factor)
      boatVec4Uniforms[i].set(b.pos.x, b.pos.z, b.dir.x * 0.9, b.dir.y * 0.9);
    });

    // Ensure world matrices are fresh before sampling oar blade positions
    group.updateMatrixWorld(true);
    boats.forEach((b, i) => {
      b.oars.forEach((o, k) => {
        const idx = i * 2 + k;
        if (idx < 16) {
          oarLocal.set(0, -2.2 * Math.sin(0.45), o.side * 2.2 * Math.cos(0.45));
          oarWorld.copy(oarLocal).applyMatrix4(o.pivot.matrixWorld);
          oarVec4Uniforms[idx].set(oarWorld.x, oarWorld.z, b._oarDip, b.strokePhase + k * 1.7);
        }
      });
    });
  }

  return { group, boats, update };
}
