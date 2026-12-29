import * as THREE from 'three';
import { ISLAND_SPECS } from './islands.js';

// First-person aerial tour through the Krabi bay (no aircraft model is rendered —
// the camera itself flies the route like an onboard camera).
export const TOUR_WAYPOINTS = [
  [10, 24, 110], // lift off over open bay
  [62, 16, -80], // skim out toward the islands
  [56, 20, -340], // approach the leaning sea stack
  [46, 26, -550], // glide close beside Ko Tapu stack (on the right of the lens)
  [85, 36, -790], // cross open water north-east of the hero monolith
  [105, 66, -1090], // climb into the wide turquoise bay
  [-30, 88, -1370], // high sweep behind the Phra Nang monolith
  [-235, 74, -1250], // curve west behind its shoulder
  [-215, 44, -980], // descend into open channel
  [-215, 30, -715], // glide between hero karst and coastal cliffs
  [-158, 22, -505], // pass the sandbar & compact rock islet
  [-68, 16, -350], // swing seaward toward the wooden pier
  [-42, 15, -285], // line up along the pier
  [-34, 14, -182], // low pass beside the pier & sailboat
  [0, 18, -40], // arc back over glittering water to the start
];

export function createTourCurve() {
  const pts = TOUR_WAYPOINTS.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  return new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
}

export function createTour(camera, controls, canvas) {
  const curve = createTourCurve();
  const totalLength = curve.getLength();
  const duration = 92; // seconds per full loop

  let active = false;
  let u = 0;
  const lookTarget = new THREE.Vector3();
  let bank = 0;
  let entryBlend = null;
  let exitBlend = null;

  const listeners = new Set();
  const notify = () => listeners.forEach((fn) => fn(active));

  const tmpP = new THREE.Vector3();
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const qRoll = new THREE.Quaternion();
  const rotMat = new THREE.Matrix4();
  const targetQuat = new THREE.Quaternion();

  // Conservative soft push-out so spline curvature can never graze a cliff face.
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

  function computePose(uParam, outPos, outTarget) {
    const uu = ((uParam % 1) + 1) % 1;
    curve.getPointAt(uu, outPos);
    applySafety(outPos);

    const aheadDist = 130;
    curve.getPointAt((uParam + aheadDist / totalLength) % 1, tmpA);
    applySafety(tmpA);

    // Keep gaze lifted toward cliffs & horizon rather than straight down into water
    outTarget.copy(tmpA);
    outTarget.y = THREE.MathUtils.clamp(tmpA.y * 0.55 + outPos.y * 0.25 + 14, 10, 95);

    // Gaze briefly toward the iconic leaning stack while passing it
    const stackFocus = Math.exp(-Math.pow((uParam - 0.21) / 0.03, 2));
    tmpB.set(128, 56, -540); // Ko Tapu stack mid-crown
    outTarget.lerp(tmpB, stackFocus * 0.55);
  }

  function computeBank(uParam) {
    const eps = 8 / totalLength;
    curve.getTangentAt(((uParam + eps) % 1 + 1) % 1, tmpA);
    curve.getTangentAt(((uParam - eps) % 1 + 1) % 1, tmpB);
    tmpA.sub(tmpB);
    tmpB.crossVectors(worldUp, tmpB).normalize();
    const turn = tmpA.dot(tmpB) / (2 * eps * totalLength);
    return THREE.MathUtils.clamp(turn * 2.0, -0.15, 0.15);
  }

  function desiredQuaternion(pos, target, rollAngle) {
    forward.subVectors(target, pos).normalize();
    right.crossVectors(forward, worldUp).normalize();
    up.crossVectors(right, forward).normalize();
    qRoll.setFromAxisAngle(forward, rollAngle);
    up.applyQuaternion(qRoll);
    rotMat.lookAt(pos, target, up);
    return targetQuat.setFromRotationMatrix(rotMat);
  }

  function start() {
    if (active) return;
    active = true;
    exitBlend = null;
    controls.enabled = false;

    u = 0;
    computePose(u, tmpP, lookTarget);
    bank = computeBank(u);

    entryBlend = {
      t: 0,
      duration: 2.0,
      fromPos: camera.position.clone(),
      fromQuat: camera.quaternion.clone(),
    };
    notify();
  }

  function stop() {
    if (!active) return;
    active = false;
    entryBlend = null;

    camera.getWorldDirection(forward);
    const target = camera.position.clone().addScaledVector(forward, 140);
    target.y = Math.max(target.y, 1.5);
    controls.target.copy(target);

    rotMat.lookAt(camera.position, target, worldUp);
    const toQuat = new THREE.Quaternion().setFromRotationMatrix(rotMat);

    camera.up.set(0, 1, 0);
    exitBlend = {
      t: 0,
      duration: 0.7,
      fromQuat: camera.quaternion.clone(),
      toQuat,
    };
    controls.enabled = false;
    notify();
  }

  // Dragging the canvas mid-tour hands control straight back to the user
  canvas.addEventListener('pointerdown', () => {
    if (active) stop();
  });

  function update(dt) {
    if (active) {
      u = (u + dt / duration) % 1;

      const desiredPos = new THREE.Vector3();
      const desiredTarget = new THREE.Vector3();
      computePose(u, desiredPos, desiredTarget);

      const targetBank = computeBank(u);
      bank = THREE.MathUtils.lerp(bank, targetBank, 1 - Math.exp(-dt * 1.8));

      if (entryBlend) {
        entryBlend.t += dt / entryBlend.duration;
        const k = Math.min(1, entryBlend.t);
        const ease = k * k * (3 - 2 * k);
        camera.position.lerpVectors(entryBlend.fromPos, desiredPos, ease);
        desiredQuaternion(camera.position, desiredTarget, bank * ease);
        camera.quaternion.slerpQuaternions(entryBlend.fromQuat, targetQuat, ease);
        lookTarget.copy(desiredTarget);
        if (k >= 1) entryBlend = null;
      } else {
        camera.position.copy(desiredPos);
        lookTarget.lerp(desiredTarget, 1 - Math.exp(-dt * 2.6));
        camera.quaternion.copy(desiredQuaternion(camera.position, lookTarget, bank));
        camera.up.set(0, 1, 0);
      }
    } else if (exitBlend) {
      exitBlend.t += dt / exitBlend.duration;
      const k = Math.min(1, exitBlend.t);
      const ease = k * k * (3 - 2 * k);
      camera.quaternion.slerpQuaternions(exitBlend.fromQuat, exitBlend.toQuat, ease);
      if (k >= 1) {
        const finalQuat = exitBlend.toQuat;
        exitBlend = null;
        camera.quaternion.copy(finalQuat);
        controls.enabled = true;
        controls.update();
      }
    }
  }

  function forceStop() {
    if (!active && !exitBlend) return;
    active = false;
    entryBlend = null;
    exitBlend = null;
    camera.up.set(0, 1, 0);
    controls.enabled = true;
    controls.update();
    notify();
  }

  return {
    start,
    stop,
    forceStop,
    seek(uParam) {
      active = true;
      entryBlend = null;
      exitBlend = null;
      controls.enabled = false;
      u = ((uParam % 1) + 1) % 1;
      computePose(u, camera.position, lookTarget);
      bank = computeBank(u);
      camera.up.set(0, 1, 0);
      camera.quaternion.copy(desiredQuaternion(camera.position, lookTarget, bank));
      notify();
    },
    toggle() {
      if (active) stop();
      else start();
    },
    update,
    get active() {
      return active;
    },
    get busy() {
      return active || entryBlend !== null || exitBlend !== null;
    },
    onChange(fn) {
      listeners.add(fn);
    },
    curve,
    totalLength,
  };
}
