import * as THREE from 'three';

/**
 * Builds a sculpted 3D articulated human rig (male or female) with smooth capsule limbs,
 * styled hair, facial features, outfits, and multi-joint locomotion animation.
 */
export function createHumanRig({
  gender = 'male',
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

  const isFemale = gender === 'female' && !isCop;
  const shadow = (m) => {
    m.castShadow = castShadow;
    return m;
  };

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.65 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.56 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.8 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.78 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: shoeColor, roughness: 0.7 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#111827' });

  // Pelvis / Hips (slightly wider & flared skirt option for female)
  const pelvis = shadow(
    new THREE.Mesh(
      isFemale
        ? new THREE.CylinderGeometry(0.15, 0.21, 0.2, 12)
        : new THREE.CylinderGeometry(0.175, 0.16, 0.17, 12),
      pantsMat
    )
  );
  pelvis.scale.set(1.06, 1, 0.72);
  pelvis.position.y = 0.82;
  rig.add(pelvis);

  // Belt / Waist trim
  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(isFemale ? 0.155 : 0.178, isFemale ? 0.155 : 0.178, 0.04, 12),
    new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.45, metalness: 0.3 })
  );
  belt.scale.set(1.06, 1, 0.72);
  belt.position.y = 0.9;
  rig.add(belt);

  // Sculpted Torso (broad athletic for male, tapered waist for female)
  const torso = shadow(
    new THREE.Mesh(
      isFemale
        ? new THREE.CylinderGeometry(0.19, 0.14, 0.46, 12)
        : new THREE.CylinderGeometry(0.245, 0.18, 0.48, 12),
      shirtMat
    )
  );
  torso.scale.set(1.08, 1, 0.68);
  torso.position.y = 1.14;
  rig.add(torso);

  // Rounded Shoulders
  const shoulderW = isFemale ? 0.23 : 0.285;
  for (const sx of [-shoulderW, shoulderW]) {
    const shBall = shadow(new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.068 : 0.08, 10, 8), shirtMat));
    shBall.position.set(sx, 1.35, 0);
    rig.add(shBall);
  }

  if (hasCollar && !isCop) {
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.105, 0.028, 8, 14),
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.65 })
    );
    collar.rotation.x = Math.PI * 0.5;
    collar.position.y = 1.38;
    rig.add(collar);
  }

  if (hasBackpack && !isCop) {
    const pack = shadow(
      new THREE.Mesh(
        new THREE.CapsuleGeometry(0.11, 0.18, 6, 10),
        new THREE.MeshStandardMaterial({ color: packColor, roughness: 0.75 })
      )
    );
    pack.scale.set(1.2, 1, 0.7);
    pack.position.set(0, 1.14, -0.19);
    rig.add(pack);
  }

  // Sculpted Head + Facial Features + Male/Female Hair
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.56;

  const neck = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.075, 0.12, 10), skinMat));
  neck.position.y = -0.1;

  const head = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.152, 14, 12), skinMat));
  head.scale.set(0.88, 1.08, 0.95);
  head.position.y = 0.04;
  headGroup.add(neck, head);

  // Subtle eyes & nose
  for (const ex of [-0.048, 0.048]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), eyeMat);
    eye.position.set(ex, 0.06, 0.132);
    headGroup.add(eye);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.045, 6), skinMat);
  nose.rotation.x = Math.PI * 0.45;
  nose.position.set(0, 0.03, 0.148);
  headGroup.add(nose);

  if (isFemale) {
    // Styled Female Hair: fuller crown + back waves/ponytail
    const hairTop = shadow(
      new THREE.Mesh(new THREE.SphereGeometry(0.164, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat)
    );
    hairTop.position.set(0, 0.055, -0.01);
    const hairBack = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.18, 6, 10), hairMat));
    hairBack.scale.set(1.25, 1, 0.75);
    hairBack.position.set(0, -0.05, -0.11);
    headGroup.add(hairTop, hairBack);
  } else {
    const hair = shadow(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.54),
        hairMat
      )
    );
    hair.position.y = 0.06;
    headGroup.add(hair);
  }

  if (hasShades) {
    const shades = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.055, 0.065),
      new THREE.MeshStandardMaterial({ color: '#101016', metalness: 0.85, roughness: 0.15 })
    );
    shades.position.set(0, 0.055, 0.132);
    headGroup.add(shades);
  }

  if (isCop) {
    const cap = shadow(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.17, 0.175, 0.09, 10),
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
    const capDome = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.166, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.52), cMat));
    capDome.position.y = 0.07;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.02, 0.11), cMat);
    brim.position.set(0, 0.09, 0.14);
    headGroup.add(capDome, brim);
  }

  rig.add(headGroup);

  // Articulated Capsule Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Hand)
  const armThick = isFemale ? 0.048 : 0.06;
  const buildArm = (xOff) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(xOff, 1.35, 0);

    const upper = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(armThick, 0.15, 6, 10), shirtMat));
    upper.position.y = -0.11;

    const elbow = new THREE.Group();
    elbow.position.y = -0.24;

    const forearm = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(armThick * 0.82, 0.15, 6, 10), skinMat));
    forearm.position.y = -0.12;

    const fist = shadow(new THREE.Mesh(new THREE.SphereGeometry(armThick * 0.85, 8, 6), skinMat));
    fist.position.y = -0.24;

    elbow.add(forearm, fist);
    shoulder.add(upper, elbow);
    rig.add(shoulder);
    return { shoulder, elbow };
  };

  const leftArmObj = buildArm(-shoulderW);
  const rightArmObj = buildArm(shoulderW);

  // Articulated Capsule Legs (Hip -> Thigh -> Knee -> Shin -> Shoe)
  const legThick = isFemale ? 0.068 : 0.08;
  const buildLeg = (xOff) => {
    const hip = new THREE.Group();
    hip.position.set(xOff, 0.78, 0);

    const thigh = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(legThick, 0.22, 6, 10), isFemale ? skinMat : pantsMat));
    thigh.position.y = -0.18;

    const knee = new THREE.Group();
    knee.position.y = -0.36;

    const shin = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(legThick * 0.8, 0.22, 6, 10), isFemale ? skinMat : pantsMat));
    shin.position.y = -0.18;

    const shoe = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.11, 6, 8), shoeMat));
    shoe.rotation.x = Math.PI * 0.5;
    shoe.position.set(0, -0.38, 0.04);

    knee.add(shin, shoe);
    hip.add(thigh, knee);
    rig.add(hip);
    return { hip, knee };
  };

  const legSpread = isFemale ? 0.095 : 0.11;
  const leftLegObj = buildLeg(-legSpread);
  const rightLegObj = buildLeg(legSpread);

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
 * Shared procedural human locomotion animation (walk, sprint, hip sway, knee bend, elbow swing).
 */
export function animateHumanWalk(parts, dt, speed, sprinting, phaseObj) {
  if (speed > 0.35) {
    const freq = sprinting ? 13.5 : 9.2;
    phaseObj.walkPhase += dt * freq;
    const amp = sprinting ? 0.82 : 0.54;
    const s = Math.sin(phaseObj.walkPhase);

    parts.leftLeg.rotation.x = s * amp;
    parts.rightLeg.rotation.x = -s * amp;
    parts.leftKnee.rotation.x = Math.max(0, -s) * amp * 0.88;
    parts.rightKnee.rotation.x = Math.max(0, s) * amp * 0.88;

    parts.leftArm.rotation.x = -s * amp * 0.85;
    parts.leftElbow.rotation.x = -0.35 - Math.max(0, s) * 0.35;

    if (!phaseObj.punchTimer || phaseObj.punchTimer <= 0) {
      parts.rightArm.rotation.x = s * amp * 0.85;
      parts.rightElbow.rotation.x = -0.35 - Math.max(0, -s) * 0.35;
    }

    parts.rig.position.y = Math.abs(Math.cos(phaseObj.walkPhase)) * 0.055;
    parts.rig.rotation.x = THREE.MathUtils.lerp(parts.rig.rotation.x, sprinting ? 0.13 : 0.04, Math.min(1, dt * 10));
    parts.rig.rotation.z = Math.sin(phaseObj.walkPhase) * 0.035;
    parts.torso.rotation.y = -s * 0.09;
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
    parts.rig.rotation.z = THREE.MathUtils.lerp(parts.rig.rotation.z, 0, damp);
    parts.torso.rotation.y = THREE.MathUtils.lerp(parts.torso.rotation.y, 0, damp);
  }
}

export function animateHumanSwim(parts, dt, speed, sprinting, phaseObj) {
  const active = speed > 0.35;
  const freq = active ? (sprinting ? 10.5 : 7.5) : 3.0;
  phaseObj.walkPhase += dt * freq;
  const s = Math.sin(phaseObj.walkPhase);

  parts.rig.rotation.x = THREE.MathUtils.lerp(parts.rig.rotation.x, active ? 1.15 : 0.22, Math.min(1, dt * 8));
  parts.rig.position.y = Math.sin(phaseObj.walkPhase * 0.8) * 0.05;

  if (active) {
    parts.leftArm.rotation.x = -1.8 + s * 1.1;
    parts.rightArm.rotation.x = -1.8 - s * 1.1;
    parts.leftElbow.rotation.x = -0.35;
    parts.rightElbow.rotation.x = -0.35;
    parts.leftLeg.rotation.x = s * 0.55;
    parts.rightLeg.rotation.x = -s * 0.55;
    parts.leftKnee.rotation.x = 0.25;
    parts.rightKnee.rotation.x = 0.25;
  } else {
    parts.leftArm.rotation.x = -0.8 + s * 0.25;
    parts.rightArm.rotation.x = -0.8 - s * 0.25;
    parts.leftLeg.rotation.x = s * 0.28;
    parts.rightLeg.rotation.x = -s * 0.28;
  }
}
