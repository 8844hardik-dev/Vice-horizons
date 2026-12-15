import * as THREE from 'three';

let _carbonTex = null;
let _metallicTex = null;

function getCarbonTexture() {
  if (_carbonTex) return _carbonTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#14151c';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#222430';
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      if (((x + y) / 8) % 2 === 0) ctx.fillRect(x, y, 4, 4);
    }
  }
  _carbonTex = new THREE.CanvasTexture(c);
  _carbonTex.wrapS = THREE.RepeatWrapping;
  _carbonTex.wrapT = THREE.RepeatWrapping;
  _carbonTex.repeat.set(4, 4);
  return _carbonTex;
}

function getMetallicFlakeTexture() {
  if (_metallicTex) return _metallicTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 128);
  // Subtle racing stripe & metallic sheen variation
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let i = 0; i < 400; i++) {
    ctx.fillRect((i * 37) % 128, (i * 53) % 128, 1, 1);
  }
  _metallicTex = new THREE.CanvasTexture(c);
  _metallicTex.colorSpace = THREE.SRGBColorSpace;
  return _metallicTex;
}

/**
 * Builds Asphalt-style sculpted 3D sports-car & Vice PD cruiser meshes
 * with beveled aerodynamic profiles, carbon-fiber trim, mirrors, LED bars & 5-spoke alloy wheels.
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
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 3
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(width * 0.5, 0, 0);
  return new THREE.Mesh(geo, material);
}

export function buildVehicleMesh(type, colorHex) {
  const group = new THREE.Group();
  const wheels = [];
  let sirenRed = null;
  let sirenBlue = null;

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: type === 'POLICE' ? '#131620' : colorHex,
    map: getMetallicFlakeTexture(),
    roughness: 0.14,
    metalness: 0.78,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0e1628',
    roughness: 0.06,
    metalness: 0.92,
    clearcoat: 1.0
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#1b1d26',
    map: getCarbonTexture(),
    roughness: 0.45,
    metalness: 0.45
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.15,
    metalness: 0.94
  });

  if (type === 'CHEETAH') {
    const profile = [
      [-2.18, 0.24],
      [2.16, 0.21],
      [2.26, 0.38],
      [1.75, 0.56],
      [1.18, 0.68],
      [0.42, 1.04],
      [-0.86, 1.04],
      [-1.78, 0.75],
      [-2.22, 0.68]
    ];
    group.add(createBodyFromProfile(profile, 1.88, paintMat));

    const glassProfile = [
      [1.14, 0.7],
      [0.42, 1.06],
      [-0.78, 1.06],
      [-1.38, 0.79]
    ];
    group.add(createBodyFromProfile(glassProfile, 1.54, glassMat));

    const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.06, 0.36), trimMat);
    splitter.position.set(0, 0.19, 2.16);
    const skirtL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 2.15), trimMat);
    skirtL.position.set(-0.98, 0.21, 0);
    const skirtR = skirtL.clone();
    skirtR.position.x = 0.98;

    // Sculpted side intakes + racing mirrors
    const intakeL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.6), trimMat);
    intakeL.position.set(-0.98, 0.52, -0.58);
    const intakeR = intakeL.clone();
    intakeR.position.x = 0.98;

    const mirrorL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.12), paintMat);
    mirrorL.position.set(-1.02, 0.74, 0.72);
    const mirrorR = mirrorL.clone();
    mirrorR.position.x = 1.02;

    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.06, 0.38), trimMat);
    wing.position.set(0, 0.99, -1.98);
    const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.18), trimMat);
    strutL.position.set(-0.62, 0.85, -1.98);
    const strutR = strutL.clone();
    strutR.position.x = 0.62;
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.15, 0.18), trimMat);
    diffuser.position.set(0, 0.26, -2.2);

    group.add(splitter, skirtL, skirtR, intakeL, intakeR, mirrorL, mirrorR, wing, strutL, strutR, diffuser);
  } else if (type === 'STINGER') {
    const profile = [
      [-2.08, 0.24],
      [2.12, 0.21],
      [2.2, 0.44],
      [1.12, 0.68],
      [0.65, 0.98],
      [0.42, 0.98],
      [0.32, 0.68],
      [-0.95, 0.68],
      [-1.38, 0.76],
      [-2.1, 0.7]
    ];
    group.add(createBodyFromProfile(profile, 1.82, paintMat));

    const lip = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.06, 0.3), trimMat);
    lip.position.set(0, 0.2, 2.08);
    const ventL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.46), trimMat);
    ventL.position.set(-0.94, 0.52, 0.45);
    const ventR = ventL.clone();
    ventR.position.x = 0.94;

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.34, 0.08), glassMat);
    windshield.position.set(0, 0.84, 0.75);
    windshield.rotation.x = -0.62;
    const seats = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.26, 0.95), trimMat);
    seats.position.set(0, 0.64, -0.3);
    const hoopL = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 8, 12, Math.PI), chromeMat);
    hoopL.position.set(-0.42, 0.76, -0.78);
    const hoopR = hoopL.clone();
    hoopR.position.x = 0.42;

    group.add(lip, ventL, ventR, windshield, seats, hoopL, hoopR);
  } else {
    const profile = [
      [-2.18, 0.26],
      [2.18, 0.26],
      [2.24, 0.56],
      [1.15, 0.72],
      [0.65, 1.18],
      [-0.85, 1.18],
      [-1.48, 0.78],
      [-2.2, 0.72]
    ];
    group.add(createBodyFromProfile(profile, 1.9, paintMat));

    const whiteMat = new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.2, metalness: 0.25, clearcoat: 0.7 });
    const doors = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.44, 1.55), whiteMat);
    doors.position.set(0, 0.58, -0.08);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 1.38), whiteMat);
    roof.position.set(0, 1.2, -0.1);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.36, 1.48), glassMat);
    glass.position.set(0, 0.96, -0.1);
    const pushBar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, 0.14), chromeMat);
    pushBar.position.set(0, 0.42, 2.28);
    group.add(doors, roof, glass, pushBar);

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

  // Headlights, Full-Width LED Taillights & Quad Sports Exhausts
  const headMat = new THREE.MeshBasicMaterial({ color: type === 'POLICE' ? '#fff3cc' : '#e0f7ff' });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#e11d48' });
  const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.06), headMat);
  hl.position.set(-0.64, 0.46, 2.22);
  const hr = hl.clone();
  hr.position.x = 0.64;

  const tailLights = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.1, 0.06), tailMat);
  tailLights.position.set(0, 0.56, -2.2);
  group.add(hl, hr, tailLights);

  if (type !== 'POLICE') {
    const exGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.16, 10);
    exGeo.rotateX(Math.PI * 0.5);
    for (const ex of [-0.52, -0.36, 0.36, 0.52]) {
      const tip = new THREE.Mesh(exGeo, chromeMat);
      tip.position.set(ex, 0.26, -2.24);
      group.add(tip);
    }
  }

  // 5-Spoke Alloy Wheels + Brake Calipers
  const tireGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.27, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.28, 0.38, 0.055);
  const caliperGeo = new THREE.BoxGeometry(0.1, 0.14, 0.12);

  const tireMat = new THREE.MeshStandardMaterial({ color: '#111218', roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.92, roughness: 0.14 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: '#ff2a55', roughness: 0.35, metalness: 0.4 });

  const offsets = [
    [-0.94, 0.34, 1.34],
    [0.94, 0.34, 1.34],
    [-0.94, 0.34, -1.34],
    [0.94, 0.34, -1.34]
  ];
  for (const [wx, wy, wz] of offsets) {
    const wPivot = new THREE.Group();
    wPivot.position.set(wx, wy, wz);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    const s1 = new THREE.Mesh(spokeGeo, rimMat);
    const s2 = new THREE.Mesh(spokeGeo, rimMat);
    s2.rotation.x = Math.PI / 3;
    const s3 = new THREE.Mesh(spokeGeo, rimMat);
    s3.rotation.x = -Math.PI / 3;
    const cal = new THREE.Mesh(caliperGeo, caliperMat);
    cal.position.set(wx < 0 ? -0.04 : 0.04, 0.06, -0.06);
    wPivot.add(tire, rim, s1, s2, s3, cal);
    group.add(wPivot);
    wheels.push(wPivot);
  }

  return { group, wheels, tailMat, sirenRed, sirenBlue };
}
