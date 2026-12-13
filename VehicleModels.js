import * as THREE from 'three';

/**
 * Builds sculpted sports-car & Vice PD cruiser meshes using ExtrudeGeometry
 * side-profiles (sloped hoods, windshields, rear wings, wheel arches, splitters, exhausts).
 */
function createBodyFromProfile(points, width, material) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2
  });
  // Rotate so profile X -> +Z (car forward) and extrude depth -> X (car width)
  geo.rotateY(-Math.PI / 2);
  geo.translate(width * 0.5, 0, 0);
  return new THREE.Mesh(geo, material);
}

export function buildVehicleMesh(type, colorHex) {
  const group = new THREE.Group();
  const wheels = [];
  let sirenRed = null;
  let sirenBlue = null;

  const paintMat = new THREE.MeshStandardMaterial({
    color: type === 'POLICE' ? '#131620' : colorHex,
    roughness: 0.18,
    metalness: 0.7
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#111625',
    roughness: 0.1,
    metalness: 0.9
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#181820',
    roughness: 0.72,
    metalness: 0.25
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.18,
    metalness: 0.92
  });

  if (type === 'CHEETAH') {
    // Low-slung Vice City wedge supercar with rear wing, splitter & side intakes
    const profile = [
      [-2.15, 0.24],
      [2.15, 0.22],
      [2.22, 0.42],
      [1.25, 0.66],
      [0.45, 1.04],
      [-0.85, 1.04],
      [-1.75, 0.74],
      [-2.2, 0.68]
    ];
    group.add(createBodyFromProfile(profile, 1.88, paintMat));

    // Sloped tinted windshield & side windows
    const glassProfile = [
      [1.15, 0.68],
      [0.45, 1.06],
      [-0.75, 1.06],
      [-1.35, 0.78]
    ];
    group.add(createBodyFromProfile(glassProfile, 1.54, glassMat));

    // Front carbon splitter & side skirts
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.06, 0.34), trimMat);
    splitter.position.set(0, 0.2, 2.12);
    const skirtL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.1), trimMat);
    skirtL.position.set(-0.96, 0.22, 0);
    const skirtR = skirtL.clone();
    skirtR.position.x = 0.96;

    // Side air intakes
    const intakeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.56), trimMat);
    intakeL.position.set(-0.96, 0.52, -0.58);
    const intakeR = intakeL.clone();
    intakeR.position.x = 0.96;

    // Rear GT Spoiler + Diffuser
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.06, 0.36), paintMat);
    wing.position.set(0, 0.98, -1.96);
    const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.18), trimMat);
    strutL.position.set(-0.62, 0.84, -1.96);
    const strutR = strutL.clone();
    strutR.position.x = 0.62;
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 0.16), trimMat);
    diffuser.position.set(0, 0.26, -2.18);

    group.add(splitter, skirtL, skirtR, intakeL, intakeR, wing, strutL, strutR, diffuser);
  } else if (type === 'STINGER') {
    // Sleek retro convertible roadster with front lip & roll hoops
    const profile = [
      [-2.05, 0.24],
      [2.1, 0.22],
      [2.15, 0.46],
      [1.1, 0.68],
      [0.65, 0.98],
      [0.42, 0.98],
      [0.32, 0.68],
      [-0.95, 0.68],
      [-1.35, 0.76],
      [-2.08, 0.7]
    ];
    group.add(createBodyFromProfile(profile, 1.82, paintMat));

    // Front lip + side vents
    const lip = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.06, 0.28), trimMat);
    lip.position.set(0, 0.21, 2.06);
    const ventL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.45), trimMat);
    ventL.position.set(-0.92, 0.52, 0.45);
    const ventR = ventL.clone();
    ventR.position.x = 0.92;

    // Windshield + dark interior + twin chrome roll hoops
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.34, 0.08), glassMat);
    windshield.position.set(0, 0.84, 0.75);
    windshield.rotation.x = -0.62;
    const seats = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.26, 0.95), trimMat);
    seats.position.set(0, 0.64, -0.3);
    const hoopL = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 6, 10, Math.PI), chromeMat);
    hoopL.position.set(-0.42, 0.76, -0.78);
    const hoopR = hoopL.clone();
    hoopR.position.x = 0.42;

    group.add(lip, ventL, ventR, windshield, seats, hoopL, hoopR);
  } else {
    // POLICE Interceptor Sedan
    const profile = [
      [-2.18, 0.26],
      [2.18, 0.26],
      [2.22, 0.56],
      [1.15, 0.72],
      [0.65, 1.18],
      [-0.85, 1.18],
      [-1.48, 0.78],
      [-2.2, 0.72]
    ];
    group.add(createBodyFromProfile(profile, 1.9, paintMat));

    // White police doors / roof contrast
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.28, metalness: 0.2 });
    const doors = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.44, 1.55), whiteMat);
    doors.position.set(0, 0.58, -0.08);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 1.38), whiteMat);
    roof.position.set(0, 1.2, -0.1);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.36, 1.48), glassMat);
    glass.position.set(0, 0.96, -0.1);
    group.add(doors, roof, glass);

    // Flashing red/blue lightbar
    sirenRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.14, 0.26),
      new THREE.MeshBasicMaterial({ color: '#ff1e42' })
    );
    sirenRed.position.set(-0.32, 1.3, -0.1);
    sirenBlue = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.14, 0.26),
      new THREE.MeshBasicMaterial({ color: '#2563eb' })
    );
    sirenBlue.position.set(0.32, 1.3, -0.1);
    group.add(sirenRed, sirenBlue);
  }

  // Headlights, Taillights & Dual Sports Exhausts
  const headMat = new THREE.MeshBasicMaterial({ color: type === 'POLICE' ? '#fff3cc' : '#e0f7ff' });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#c81e45' });
  const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.06), headMat);
  hl.position.set(-0.64, 0.46, 2.2);
  const hr = hl.clone();
  hr.position.x = 0.64;

  const tailLights = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.11, 0.06), tailMat);
  tailLights.position.set(0, 0.56, -2.18);
  group.add(hl, hr, tailLights);

  if (type !== 'POLICE') {
    const exGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.16, 8);
    exGeo.rotateX(Math.PI * 0.5);
    for (const ex of [-0.52, -0.36, 0.36, 0.52]) {
      const tip = new THREE.Mesh(exGeo, chromeMat);
      tip.position.set(ex, 0.26, -2.22);
      group.add(tip);
    }
  }

  // Sculpted Wheels + Alloy Rims + Center Caps
  const tireGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.25, 12);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.27, 8);
  rimGeo.rotateZ(Math.PI / 2);
  const capGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.29, 6);
  capGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: '#14121a', roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#d4d4d8', metalness: 0.88, roughness: 0.18 });

  const offsets = [
    [-0.94, 0.34, 1.34],
    [0.94, 0.34, 1.34],
    [-0.94, 0.34, -1.34],
    [0.94, 0.34, -1.34]
  ];
  for (const [wx, wy, wz] of offsets) {
    const wPivot = new THREE.Group();
    wPivot.position.set(wx, wy, wz);
    wPivot.add(new THREE.Mesh(tireGeo, tireMat), new THREE.Mesh(rimGeo, rimMat), new THREE.Mesh(capGeo, trimMat));
    group.add(wPivot);
    wheels.push(wPivot);
  }

  return { group, wheels, tailMat, sirenRed, sirenBlue };
}
