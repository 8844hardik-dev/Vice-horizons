import * as THREE from 'three';

/**
 * Builds a sleek, low-poly articulated human rig (head, neck, shaped torso,
 * upper/lower arms, upper/lower legs, shoes, optional cap/backpack/collar).
 */
export function createHumanRig({
  shirtColor = '#1ec8c8',
  pantsColor = '#e6d7b9',
  skinColor = '#e0a988',
  hairColor = '#2b1d16',
  shoeColor = '#17171f',
  hasShades = false,
  hasCap = false,
  capColor = '#ff3e8a',
  hasBackpack = false,
  packColor = '#1f2937',
  hasCollar = false,
  isCop = false,
  castShadow = false
} = {}) {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  const shadow = (m) => {
    m.castShadow = castShadow;
    return m;
  };

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.62 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.85 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: shoeColor, roughness: 0.8 });

  // Pelvis / Waist
  const pelvis = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.16, 8), pantsMat));
  pelvis.scale.set(1.05, 1, 0.7);
  pelvis.position.y = 0.82;
  rig.add(pelvis);

  // Chest / Torso
  const torso = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.48, 8), shirtMat));
  torso.scale.set(1.08, 1, 0.68);
  torso.position.y = 1.14;
  rig.add(torso);

  if (hasCollar && !isCop) {
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.032, 6, 10),
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.7 })
    );
    collar.rotation.x = Math.PI * 0.5;
    collar.position.y = 1.38;
    rig.add(collar);
  }

  if (hasBackpack && !isCop) {
    const pack = shadow(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.36, 0.16),
        new THREE.MeshStandardMaterial({ color: packColor, roughness: 0.75 })
      )
    );
    pack.position.set(0, 1.14, -0.2);
    rig.add(pack);
  }

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.56;

  const neck = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.078, 0.12, 7), skinMat));
  neck.position.y = -0.1;

  const head = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8), skinMat));
  head.scale.set(0.9, 1.08, 0.96);
  head.position.y = 0.04;

  const hair = shadow(
    new THREE.Mesh(
      new THREE.SphereGeometry(0.162, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.54),
      hairMat
    )
  );
  hair.position.y = 0.06;
  headGroup.add(neck, head, hair);

  if (hasShades) {
    const shades = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 0.06, 0.07),
      new THREE.MeshStandardMaterial({ color: '#101016', metalness: 0.85, roughness: 0.15 })
    );
    shades.position.set(0, 0.05, 0.13);
    headGroup.add(shades);
  }

  if (isCop) {
    const cap = shadow(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.17, 0.175, 0.09, 8),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.55 })
      )
    );
    cap.position.y = 0.16;
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.025, 0.1),
      new THREE.MeshStandardMaterial({ color: '#090d16', roughness: 0.4 })
    );
    visor.position.set(0, 0.12, 0.14);
    headGroup.add(cap, visor);
  } else if (hasCap) {
    const cMat = new THREE.MeshStandardMaterial({ color: capColor, roughness: 0.65 });
    const capDome = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.166, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.52), cMat));
    capDome.position.y = 0.07;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.02, 0.11), cMat);
    brim.position.set(0, 0.09, 0.14);
    headGroup.add(capDome, brim);
  }

  rig.add(headGroup);

  // Articulated Arms (Shoulder -> Upper Arm -> Elbow -> Forearm)
  const buildArm = (xOff) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(xOff, 1.35, 0);

    const upper = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.058, 0.25, 7), shirtMat));
    upper.position.y = -0.11;

    const elbow = new THREE.Group();
    elbow.position.y = -0.24;

    const forearm = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.042, 0.25, 7), skinMat));
    forearm.position.y = -0.12;

    const fist = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 5), skinMat));
    fist.position.y = -0.25;

    elbow.add(forearm, fist);
    shoulder.add(upper, elbow);
    rig.add(shoulder);
    return { shoulder, elbow };
  };

  const leftArmObj = buildArm(-0.3);
  const rightArmObj = buildArm(0.3);

  // Articulated Legs (Hip -> Thigh -> Knee -> Shin -> Shoe)
  const buildLeg = (xOff) => {
    const hip = new THREE.Group();
    hip.position.set(xOff, 0.78, 0);

    const thigh = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.36, 7), pantsMat));
    thigh.position.y = -0.18;

    const knee = new THREE.Group();
    knee.position.y = -0.36;

    const shin = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.36, 7), pantsMat));
    shin.position.y = -0.18;

    const shoe = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.23), shoeMat));
    shoe.position.set(0, -0.38, 0.04);

    knee.add(shin, shoe);
    hip.add(thigh, knee);
    rig.add(hip);
    return { hip, knee };
  };

  const leftLegObj = buildLeg(-0.11);
  const rightLegObj = buildLeg(0.11);

  return {
    root,
    parts: {
      rig,
      torso,
      headGroup,
      leftArm: leftArmObj.shoulder,
      leftElbow: leftArmObj.elbow,
      rightArm: rightArmObj.shoulder,
      rightElbow: rightArmObj.elbow,
      leftLeg: leftLegObj.hip,
      leftKnee: leftLegObj.knee,
      rightLeg: rightLegObj.hip,
      rightKnee: rightLegObj.knee
    }
  };
}

/**
 * Shared procedural human locomotion animation (walk, sprint, knee bend, elbow swing).
 */
export function animateHumanWalk(parts, dt, speed, sprinting, phaseObj) {
  if (speed > 0.35) {
    const freq = sprinting ? 13.5 : 9.2;
    phaseObj.walkPhase += dt * freq;
    const amp = sprinting ? 0.8 : 0.52;
    const s = Math.sin(phaseObj.walkPhase);

    parts.leftLeg.rotation.x = s * amp;
    parts.rightLeg.rotation.x = -s * amp;
    parts.leftKnee.rotation.x = Math.max(0, -s) * amp * 0.85;
    parts.rightKnee.rotation.x = Math.max(0, s) * amp * 0.85;

    parts.leftArm.rotation.x = -s * amp * 0.85;
    parts.leftElbow.rotation.x = -0.35 - Math.max(0, s) * 0.35;

    if (!phaseObj.punchTimer || phaseObj.punchTimer <= 0) {
      parts.rightArm.rotation.x = s * amp * 0.85;
      parts.rightElbow.rotation.x = -0.35 - Math.max(0, -s) * 0.35;
    }

    parts.rig.position.y = Math.abs(Math.cos(phaseObj.walkPhase)) * 0.055;
    parts.rig.rotation.x = THREE.MathUtils.lerp(parts.rig.rotation.x, sprinting ? 0.13 : 0.04, Math.min(1, dt * 10));
  } else {
    const damp = Math.min(1, dt * 12);
    parts.leftLeg.rotation.x = THREE.MathUtils.lerp(parts.leftLeg.rotation.x, 0, damp);
    parts.rightLeg.rotation.x = THREE.MathUtils.lerp(parts.rightLeg.rotation.x, 0, damp);
    parts.leftKnee.rotation.x = THREE.MathUtils.lerp(parts.leftKnee.rotation.x, 0, damp);
    parts.rightKnee.rotation.x = THREE.MathUtils.lerp(parts.rightKnee.rotation.x, 0, damp);
    parts.leftArm.rotation.x = THREE.MathUtils.lerp(parts.leftArm.rotation.x, 0, damp);
    parts.leftElbow.rotation.x = THREE.MathUtils.lerp(parts.leftElbow.rotation.x, -0.12, damp);
    if (!phaseObj.punchTimer || phaseObj.punchTimer <= 0) {
      parts.rightArm.rotation.x = THREE.MathUtils.lerp(parts.rightArm.rotation.x, 0, damp);
      parts.rightElbow.rotation.x = THREE.MathUtils.lerp(parts.rightElbow.rotation.x, -0.12, damp);
    }
    parts.rig.position.y = THREE.MathUtils.lerp(parts.rig.position.y, 0, damp);
    parts.rig.rotation.x = THREE.MathUtils.lerp(parts.rig.rotation.x, 0, damp);
  }
}
