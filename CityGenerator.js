import * as THREE from 'three';
import { WORLD_CONFIG } from '../config/worldConfig.js';
import { createPRNG, hash2D } from '../utils/prng.js';

const PASTEL_PALETTE = [
  '#f4a2b8', // Art-deco flamingo pink
  '#f7d694', // Warm Miami sand
  '#8be0d6', // Retro mint
  '#e7c6ff', // Sunset lavender
  '#ffd1b3', // Coral peach
  '#d9e4ec'  // Stucco off-white
];

const NEON_PALETTE = ['#ff2a85', '#2ce8f5', '#ffb703', '#ff5400'];

export function getDistrict(cx, cz) {
  if (cx >= 12) return 'OCEAN';
  if (cx >= 9) return 'BEACH_STRIP';
  const distFromCenter = Math.hypot(cx, cz);
  if (distFromCenter <= 5) return 'DOWNTOWN';
  if (cx % 3 === 0 || cz % 3 === 0) return 'BOULEVARD';
  return 'SUBURBS';
}

/**
 * Generates deterministic 100m x 100m Vice City chunks for either:
 * - Active 3x3 ring (detailed geometry, instanced palms/lights, neon, road markings, physics AABBs)
 * - Distant horizon ring (ultra-lightweight silhouette blocks, zero props/physics)
 */
export class CityGenerator {
  constructor() {
    // Shared unit geometries cloned/merged or instanced per chunk
    this.palmTrunkGeo = new THREE.CylinderGeometry(0.18, 0.32, 6.5, 6);
    this.palmCrownGeo = new THREE.ConeGeometry(2.3, 1.4, 6);
    this.poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 5.2, 5);
    this.lampGeo = new THREE.BoxGeometry(0.45, 0.18, 0.7);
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
      const waterMat = new THREE.MeshStandardMaterial({
        color: '#184e68',
        roughness: 0.18,
        metalness: 0.65
      });
      const water = new THREE.Mesh(waterGeo, waterMat);
      water.position.y = -0.25;
      water.receiveShadow = true;
      group.add(water);
      return { group, buildingBoxes, propShadows, district };
    }

    // Ground / Asphalt base
    const groundGeo = new THREE.PlaneGeometry(size, size);
    groundGeo.rotateX(-Math.PI / 2);
    const groundColor = district === 'BEACH_STRIP' ? '#d9b88f' : '#262133';
    const groundMat = new THREE.MeshStandardMaterial({
      color: groundColor,
      roughness: 0.92,
      metalness: 0.05
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    group.add(ground);

    // Cross-roads (14m wide roads along chunk edges)
    const roadMat = new THREE.MeshStandardMaterial({
      color: '#1e1b29',
      roughness: 0.88
    });
    const roadW = 14;
    const roadXGeo = new THREE.PlaneGeometry(size, roadW);
    roadXGeo.rotateX(-Math.PI / 2);
    const roadX = new THREE.Mesh(roadXGeo, roadMat);
    roadX.position.set(0, 0.015, -size * 0.5 + roadW * 0.5);
    roadX.receiveShadow = true;
    group.add(roadX);

    const roadZGeo = new THREE.PlaneGeometry(roadW, size);
    roadZGeo.rotateX(-Math.PI / 2);
    const roadZ = new THREE.Mesh(roadZGeo, roadMat);
    roadZ.position.set(-size * 0.5 + roadW * 0.5, 0.016, 0);
    roadZ.receiveShadow = true;
    group.add(roadZ);

    // Sidewalk block inside the road loop
    const padSize = size - roadW - 4;
    const padGeo = new THREE.BoxGeometry(padSize, 0.18, padSize);
    const padMat = new THREE.MeshStandardMaterial({
      color: district === 'BEACH_STRIP' ? '#cbb292' : '#4a4259',
      roughness: 0.9
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(roadW * 0.5, 0.09, roadW * 0.5);
    pad.receiveShadow = true;
    group.add(pad);

    // Buildings inside the city block
    const bCount = district === 'DOWNTOWN' ? 4 : district === 'BEACH_STRIP' ? 2 : 3;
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
        district === 'DOWNTOWN' ? 48 : district === 'BOULEVARD' ? 24 : district === 'BEACH_STRIP' ? 18 : 12;
      const minH = district === 'DOWNTOWN' ? 18 : 6;
      const h = minH + rand() * (maxH - minH);

      const bx = slot.ox + roadW * 0.5;
      const bz = slot.oz + roadW * 0.5;

      const colorHex = PASTEL_PALETTE[Math.floor(rand() * PASTEL_PALETTE.length)];
      const bGeo = new THREE.BoxGeometry(w, h, d);
      const bMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.72,
        metalness: 0.1
      });
      const bMesh = new THREE.Mesh(bGeo, bMat);
      bMesh.position.set(bx, h * 0.5 + 0.18, bz);
      bMesh.receiveShadow = true;
      group.add(bMesh);

      // Rooftop / facade neon accent strip for Vice City sunset glow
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

      buildingBoxes.push({
        x: worldX + bx,
        z: worldZ + bz,
        w,
        d,
        h: h + 0.18
      });
    }

    // Instanced Palm Trees along sidewalk perimeter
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

    // Instanced Streetlights along road edge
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

  /**
   * Distant Horizons-style lightweight silhouette chunk (no physics, no props, fog-blended).
   */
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
      return group;
    }

    const baseGeo = new THREE.PlaneGeometry(size, size);
    baseGeo.rotateX(-Math.PI / 2);
    const baseMat = new THREE.MeshBasicMaterial({
      color: district === 'BEACH_STRIP' ? '#9e7d6c' : '#251934'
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
  }
}
