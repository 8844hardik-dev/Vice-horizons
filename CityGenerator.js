import * as THREE from 'three';
import { WORLD_CONFIG } from './worldConfig.js';
import { createPRNG, hash2D } from './prng.js';

const PASTEL_PALETTE = [
  '#f4a2b8',
  '#f7d694',
  '#8be0d6',
  '#e7c6ff',
  '#ffd1b3',
  '#d9e4ec'
];

const NEON_PALETTE = ['#ff2a85', '#2ce8f5', '#ffb703', '#ff5400'];
const NEON_SIGNS = ['VICE', 'CLUB', 'OCEAN', 'HOTEL', 'SUNSET', 'PALM'];

export const BAY_BRIDGES_CZ = [-4, 2, 7];

export function isBridgeChunk(cx, cz) {
  return cx >= -1 && cx <= 2 && BAY_BRIDGES_CZ.includes(cz);
}

export function isLandOrBridge(x, z) {
  const s = WORLD_CONFIG.CHUNK_SIZE;
  const cx = Math.floor((x + s * 0.5) / s);
  const cz = Math.floor((z + s * 0.5) / s);
  if (getDistrict(cx, cz) !== 'OCEAN') return true;
  if (isBridgeChunk(cx, cz)) {
    const bridgeZ = cz * s - 43;
    if (Math.abs(z - bridgeZ) <= 9) return true;
  }
  if (x >= 1045 && x <= 1430 && Math.abs(z - (-40)) <= 95) return true;
  return false;
}

export function getDistrict(cx, cz) {
  const r = WORLD_CONFIG.ISLAND_RADIUS;
  if (cx < -r || cx >= r || cz < -r || cz >= r) return 'OCEAN';

  // Ocean Bay (Central Channel separating Mainland & Vice Beach)
  if (cx >= -1 && cx <= 2) {
    if (cx >= 0 && cx <= 1 && cz >= -5 && cz <= -3) return 'PRAWN_ISLAND';
    if (cx >= 0 && cx <= 1 && cz >= 1 && cz <= 3) return 'STARFISH_ISLAND';
    return 'OCEAN';
  }

  // West Island: Vice City Mainland
  if (cx <= -2) {
    if (cx <= -10) return 'BEACH_STRIP';
    if (cz >= 7) return cx <= -7 ? 'AIRPORT' : 'VICEPORT';
    if (cz <= -5) return 'DOWNTOWN';
    if (cz <= 1) return 'LITTLE_HAITI';
    return 'LITTLE_HAVANA';
  }

  // East Island: Vice City Beach
  if (cx >= 9 || cz <= -10 || cz >= 9) return 'BEACH_STRIP';
  if (cz <= -4) return 'VICE_POINT';
  if (cx <= 6 && cz <= 1) return 'LEAF_LINKS';
  if (cz <= 3) return 'WASHINGTON_BEACH';
  return 'OCEAN_BEACH';
}

function markShared(resource) {
  resource.userData = resource.userData || {};
  resource.userData.shared = true;
  return resource;
}

export class CityGenerator {
  constructor() {
    this.palmTrunkGeo = markShared(new THREE.CylinderGeometry(0.18, 0.32, 6.5, 6));
    this.palmCrownGeo = markShared(new THREE.ConeGeometry(2.3, 1.4, 6));
    this.poleGeo = markShared(new THREE.CylinderGeometry(0.08, 0.12, 5.2, 5));
    this.lampGeo = markShared(new THREE.BoxGeometry(0.45, 0.18, 0.7));
    this.acGeo = markShared(new THREE.BoxGeometry(2.4, 1.3, 2.0));
    this.awningGeo = markShared(new THREE.BoxGeometry(5.6, 0.28, 2.2));
    this.sharedDetailMat = markShared(new THREE.MeshStandardMaterial({ color: '#262038', roughness: 0.75, metalness: 0.35 }));

    this.windowTex = markShared(this._createWindowTexture());
    this.roadTexX = markShared(this._createRoadTexture(false));
    this.roadTexZ = markShared(this._createRoadTexture(true));
    this.waterTex = markShared(this._createWaterTexture());

    this.sharedRoadMatX = markShared(
      new THREE.MeshStandardMaterial({ map: this.roadTexX, roughness: 0.85, metalness: 0.05 })
    );
    this.sharedRoadMatZ = markShared(
      new THREE.MeshStandardMaterial({ map: this.roadTexZ, roughness: 0.85, metalness: 0.05 })
    );
    this.sharedWaterMat = markShared(
      new THREE.MeshStandardMaterial({
        color: '#1b6b84',
        map: this.waterTex,
        emissive: '#3a1a3d',
        emissiveIntensity: 0.35,
        roughness: 0.16,
        metalness: 0.7
      })
    );

    this.neonSignMats = NEON_SIGNS.map((label, idx) =>
      markShared(
        new THREE.MeshBasicMaterial({
          map: markShared(this._createNeonSignTexture(label, NEON_PALETTE[idx % NEON_PALETTE.length]))
        })
      )
    );
  }

  _createWindowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);

    const cols = 8;
    const rows = 10;
    const cw = 256 / cols;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lit = (r * 7 + c * 13) % 5 === 0;
        ctx.fillStyle = lit ? '#ffe6a3' : '#261e38';
        ctx.fillRect(c * cw + 5, r * rh + 5, cw - 10, rh - 10);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createRoadTexture(vertical) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#38344a';
    ctx.fillRect(0, 0, 256, 256);

    if (!vertical) {
      ctx.fillStyle = '#ffd166';
      for (let x = 8; x < 256; x += 48) ctx.fillRect(x, 124, 26, 8);
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fillRect(0, 10, 256, 4);
      ctx.fillRect(0, 242, 256, 4);
    } else {
      ctx.fillStyle = '#ffd166';
      for (let y = 8; y < 256; y += 48) ctx.fillRect(124, y, 8, 26);
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fillRect(10, 0, 4, 256);
      ctx.fillRect(242, 0, 4, 256);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (!vertical) tex.repeat.set(6, 1);
    else tex.repeat.set(1, 6);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createWaterTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1d6f8a';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(255, 165, 120, 0.22)';
    for (let y = 0; y < 128; y += 16) ctx.fillRect((y * 3) % 40, y, 64, 4);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createNeonSignTexture(text, colorHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#120720';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 248, 56);
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colorHex;
    ctx.fillText(text, 128, 34);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  updateOcean(dt) {
    this.waterTex.offset.x = (this.waterTex.offset.x + dt * 0.04) % 1;
    this.waterTex.offset.y = (this.waterTex.offset.y + dt * 0.025) % 1;
  }

  buildActiveChunk(cx, cz) {
    const size = WORLD_CONFIG.CHUNK_SIZE;
    const worldX = cx * size;
    const worldZ = cz * size;
    const seed = hash2D(cx, cz, WORLD_CONFIG.WORLD_SEED);
    const rand = createPRNG(seed);
    const district = getDistrict(cx, cz);

    const group = new THREE.Group();
    group.name = `active_${cx}_${cz}`;
    group.position.set(worldX, 0, worldZ);

    const buildingBoxes = [];
    const propShadows = [];

    if (district === 'OCEAN') {
      const waterGeo = new THREE.PlaneGeometry(size, size);
      waterGeo.rotateX(-Math.PI / 2);
      const water = new THREE.Mesh(waterGeo, this.sharedWaterMat);
      water.position.y = -0.25;
      water.receiveShadow = true;
      group.add(water);

      if (isBridgeChunk(cx, cz)) {
        const roadW = 14;
        const deckGeo = new THREE.BoxGeometry(size, 0.35, roadW + 2);
        const deck = new THREE.Mesh(deckGeo, this.sharedDetailMat);
        deck.position.set(0, -0.1, -size * 0.5 + roadW * 0.5);
        const roadXGeo = new THREE.PlaneGeometry(size, roadW);
        roadXGeo.rotateX(-Math.PI / 2);
        const roadX = new THREE.Mesh(roadXGeo, this.sharedRoadMatX);
        roadX.position.set(0, 0.09, -size * 0.5 + roadW * 0.5);
        group.add(deck, roadX);
      }
      return { group, buildingBoxes, propShadows, district };
    }

    const groundGeo = new THREE.PlaneGeometry(size, size);
    groundGeo.rotateX(-Math.PI / 2);
    const groundColor =
      district === 'BEACH_STRIP' || district === 'OCEAN_BEACH' || district === 'WASHINGTON_BEACH'
        ? '#e8c499'
        : district === 'LEAF_LINKS'
          ? '#2e6f40'
          : district === 'AIRPORT'
            ? '#2c303c'
            : '#3a334d';
    const groundMat = new THREE.MeshStandardMaterial({
      color: groundColor,
      roughness: 0.92,
      metalness: 0.05
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    group.add(ground);

    const roadW = 14;
    const roadXGeo = new THREE.PlaneGeometry(size, roadW);
    roadXGeo.rotateX(-Math.PI / 2);
    const roadX = new THREE.Mesh(roadXGeo, this.sharedRoadMatX);
    roadX.position.set(0, 0.015, -size * 0.5 + roadW * 0.5);
    roadX.receiveShadow = true;
    group.add(roadX);

    const roadZGeo = new THREE.PlaneGeometry(roadW, size);
    roadZGeo.rotateX(-Math.PI / 2);
    const roadZ = new THREE.Mesh(roadZGeo, this.sharedRoadMatZ);
    roadZ.position.set(-size * 0.5 + roadW * 0.5, 0.016, 0);
    roadZ.receiveShadow = true;
    group.add(roadZ);

    const padSize = size - roadW - 4;
    const padGeo = new THREE.BoxGeometry(padSize, 0.18, padSize);
    const padMat = new THREE.MeshStandardMaterial({
      color: district === 'BEACH_STRIP' ? '#dfc3a0' : '#695f82',
      roughness: 0.9
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(roadW * 0.5, 0.09, roadW * 0.5);
    pad.receiveShadow = true;
    group.add(pad);

    const bCount =
      district === 'DOWNTOWN' || district === 'VICE_POINT'
        ? 4
        : district === 'AIRPORT' || district === 'LEAF_LINKS'
          ? 1
          : district === 'BEACH_STRIP'
            ? 2
            : 3;
    const slots = [
      { ox: -16, oz: -16 },
      { ox: 22, oz: -16 },
      { ox: -16, oz: 22 },
      { ox: 22, oz: 22 }
    ];

    const neonMatCache = new Map();
    for (let i = 0; i < bCount; i++) {
      const slot = slots[i];
      const w = 18 + rand() * 14;
      const d = 18 + rand() * 14;
      const maxH =
        district === 'DOWNTOWN'
          ? 48
          : district === 'VICE_POINT' || district === 'OCEAN_BEACH'
            ? 26
            : district === 'STARFISH_ISLAND'
              ? 16
              : 14;
      const minH = district === 'DOWNTOWN' ? 18 : 6;
      const h = minH + rand() * (maxH - minH);

      const bx = slot.ox + roadW * 0.5;
      const bz = slot.oz + roadW * 0.5;

      const colorHex = PASTEL_PALETTE[Math.floor(rand() * PASTEL_PALETTE.length)];
      const bGeo = new THREE.BoxGeometry(w, h, d);
      const bMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        map: this.windowTex,
        roughness: 0.68,
        metalness: 0.12
      });
      const bMesh = new THREE.Mesh(bGeo, bMat);
      bMesh.position.set(bx, h * 0.5 + 0.18, bz);
      bMesh.receiveShadow = true;
      group.add(bMesh);

      if (rand() > 0.25) {
        const neonHex = NEON_PALETTE[Math.floor(rand() * NEON_PALETTE.length)];
        let nMat = neonMatCache.get(neonHex);
        if (!nMat) {
          nMat = new THREE.MeshBasicMaterial({ color: neonHex });
          neonMatCache.set(neonHex, nMat);
        }
        const trimGeo = new THREE.BoxGeometry(w + 0.3, 0.45, d + 0.3);
        const trim = new THREE.Mesh(trimGeo, nMat);
        trim.position.set(bx, h - 0.6, bz);
        group.add(trim);
      }

      if ((district === 'DOWNTOWN' || district === 'BEACH_STRIP') && rand() > 0.35) {
        const signMat = this.neonSignMats[Math.floor(rand() * this.neonSignMats.length)];
        const signGeo = new THREE.PlaneGeometry(Math.min(w * 0.65, 11), 2.8);
        const sign = new THREE.Mesh(signGeo, signMat);
        sign.position.set(bx, Math.min(h * 0.72, 16), bz - d * 0.5 - 0.12);
        sign.rotation.y = Math.PI;
        group.add(sign);
      }

      // Subtle rooftop AC unit / penthouse ledge
      if (h > 13 && rand() > 0.3) {
        const ac = new THREE.Mesh(this.acGeo, this.sharedDetailMat);
        ac.position.set(bx + (rand() - 0.5) * (w * 0.35), h + 0.82, bz + (rand() - 0.5) * (d * 0.35));
        group.add(ac);
      }

      // Ground-floor entrance awning
      if (district !== 'SUBURBS' && rand() > 0.35) {
        const awning = new THREE.Mesh(this.awningGeo, this.sharedDetailMat);
        awning.position.set(bx, 3.2, bz - d * 0.5 - 1.0);
        group.add(awning);
      }

      buildingBoxes.push({
        x: worldX + bx,
        z: worldZ + bz,
        w,
        d,
        h: h + 0.18
      });
    }

    const palmCount = district === 'BEACH_STRIP' ? 8 : 5;
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.9 });
    const crownMat = new THREE.MeshStandardMaterial({ color: '#2b7a4b', roughness: 0.8 });
    const trunks = new THREE.InstancedMesh(this.palmTrunkGeo, trunkMat, palmCount);
    const crowns = new THREE.InstancedMesh(this.palmCrownGeo, crownMat, palmCount);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < palmCount; i++) {
      const px = -30 + i * (65 / palmCount) + (rand() - 0.5) * 3;
      const pz = -33 + (rand() > 0.5 ? 0 : 72);
      const scale = 0.85 + rand() * 0.45;
      const tilt = (rand() - 0.5) * 0.12;

      dummy.position.set(px, 3.25 * scale, pz);
      dummy.rotation.set(tilt, rand() * Math.PI * 2, tilt);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px + tilt * 2.5, 6.6 * scale, pz + tilt * 2.5);
      dummy.scale.set(scale * 1.05, scale, scale * 1.05);
      dummy.updateMatrix();
      crowns.setMatrixAt(i, dummy.matrix);

      propShadows.push({ x: worldX + px, z: worldZ + pz, r: 1.7 * scale });
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    group.add(trunks, crowns);

    const lightCount = 4;
    const poleMat = new THREE.MeshStandardMaterial({ color: '#2f293d', metalness: 0.5, roughness: 0.5 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffd996' });
    const poles = new THREE.InstancedMesh(this.poleGeo, poleMat, lightCount);
    const bulbs = new THREE.InstancedMesh(this.lampGeo, bulbMat, lightCount);

    for (let i = 0; i < lightCount; i++) {
      const lx = -34 + i * 24;
      const lz = -size * 0.5 + roadW + 0.8;
      dummy.position.set(lx, 2.6, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, 5.2, lz - 0.35);
      dummy.updateMatrix();
      bulbs.setMatrixAt(i, dummy.matrix);
    }
    poles.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    group.add(poles, bulbs);

    return { group, buildingBoxes, propShadows, district };
  }

  buildHorizonChunk(cx, cz) {
    const size = WORLD_CONFIG.CHUNK_SIZE;
    const worldX = cx * size;
    const worldZ = cz * size;
    const seed = hash2D(cx, cz, WORLD_CONFIG.WORLD_SEED);
    const rand = createPRNG(seed);
    const district = getDistrict(cx, cz);

    const group = new THREE.Group();
    group.name = `horizon_${cx}_${cz}`;
    group.position.set(worldX, 0, worldZ);

    if (district === 'OCEAN') {
      const seaGeo = new THREE.PlaneGeometry(size, size);
      seaGeo.rotateX(-Math.PI / 2);
      const seaMat = new THREE.MeshBasicMaterial({ color: '#1b3f57' });
      const sea = new THREE.Mesh(seaGeo, seaMat);
      sea.position.y = -0.3;
      group.add(sea);
      if (isBridgeChunk(cx, cz)) {
        const bGeo = new THREE.BoxGeometry(size, 0.4, 16);
        const bMesh = new THREE.Mesh(bGeo, new THREE.MeshBasicMaterial({ color: '#475569' }));
        bMesh.position.set(0, 0.05, -size * 0.5 + 7);
        group.add(bMesh);
      }
      return group;
    }

    const baseGeo = new THREE.PlaneGeometry(size, size);
    baseGeo.rotateX(-Math.PI / 2);
    const baseMat = new THREE.MeshBasicMaterial({
      color:
        district === 'BEACH_STRIP' || district === 'OCEAN_BEACH' || district === 'WASHINGTON_BEACH'
          ? '#9e7d6c'
          : district === 'LEAF_LINKS'
            ? '#1f4d2e'
            : '#251934'
    });
    group.add(new THREE.Mesh(baseGeo, baseMat));

    const bCount = district === 'DOWNTOWN' ? 3 : 2;
    const silMat = new THREE.MeshLambertMaterial({
      color: district === 'DOWNTOWN' ? '#5e3561' : '#4a2e52'
    });

    for (let i = 0; i < bCount; i++) {
      const w = 24 + rand() * 14;
      const d = 24 + rand() * 14;
      const h = (district === 'DOWNTOWN' ? 24 : 10) + rand() * (district === 'DOWNTOWN' ? 34 : 14);
      const geo = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, silMat);
      mesh.position.set((rand() - 0.5) * 44, h * 0.5, (rand() - 0.5) * 44);
      group.add(mesh);
    }

    return group;
  }

  dispose() {
    this.palmTrunkGeo.dispose();
    this.palmCrownGeo.dispose();
    this.poleGeo.dispose();
    this.lampGeo.dispose();
    this.windowTex.dispose();
    this.roadTexX.dispose();
    this.roadTexZ.dispose();
    this.waterTex.dispose();
    this.sharedRoadMatX.dispose();
    this.sharedRoadMatZ.dispose();
    this.sharedWaterMat.dispose();
    for (const m of this.neonSignMats) {
      m.map.dispose();
      m.dispose();
    }
  }
}
