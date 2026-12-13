import * as THREE from 'three';

export const SHOPS = [
  { id: 'shop_downtown', name: 'AMMU-VICE DOWNTOWN', x: -330, z: -530 },
  { id: 'shop_beach', name: 'AMMU-VICE OCEAN BEACH', x: 670, z: 570 },
  { id: 'shop_havana', name: 'AMMU-VICE HAVANA', x: -530, z: 370 }
];

function createShopSignTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#120720';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#ff2a85';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.strokeStyle = '#2ce8f5';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, 484, 100);
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('AMMU-VICE', 256, 52);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = '#2ce8f5';
  ctx.fillText('GUNS  •  KATANA  •  CLAW', 256, 95);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGateTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  // Outer neon frame
  ctx.fillStyle = '#140b24';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#2ce8f5';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 244);

  // Double glass doors
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(22, 46, 100, 202);
  ctx.fillRect(134, 46, 100, 202);

  // Glass reflection streaks
  ctx.fillStyle = 'rgba(44, 232, 245, 0.16)';
  ctx.fillRect(32, 58, 80, 120);
  ctx.fillRect(144, 58, 80, 120);

  // Gold door handles
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(108, 128, 8, 36);
  ctx.fillRect(140, 128, 8, 36);

  // Top "ENTER / OPEN" marquee above gate
  ctx.fillStyle = '#ff2a85';
  ctx.fillRect(48, 14, 160, 24);
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('OPEN • STEP IN', 128, 26);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Manages Ammu-Vice Weapon Shop buildings (roof sign + gate graphics + glowing entry circle).
 * Interior UI & scene are lazy-loaded separately in ShopUI.js only when entering the circle.
 */
export class ShopManager {
  constructor(scene) {
    this.scene = scene;
    this.rings = [];
    this._insideShopId = null;

    const wallMat = new THREE.MeshStandardMaterial({ color: '#241538', roughness: 0.72 });
    const trimMat = new THREE.MeshBasicMaterial({ color: '#ff2a85' });
    const signMat = new THREE.MeshBasicMaterial({ map: createShopSignTexture() });
    const gateMat = new THREE.MeshBasicMaterial({ map: createGateTexture() });
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#2ce8f5',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide
    });
    const innerPadMat = new THREE.MeshBasicMaterial({
      color: '#ffd166',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide
    });

    for (const shop of SHOPS) {
      const group = new THREE.Group();
      group.position.set(shop.x, 0, shop.z);

      // Shop Building positioned cleanly behind the entry circle
      const bx = 3.2;
      const bz = 3.2;
      const building = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.2, 4.4), wallMat);
      building.position.set(bx, 2.1, bz);

      const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(5.45, 0.25, 4.65), trimMat);
      roofTrim.position.set(bx, 4.25, bz);

      // Big Neon Shop Name Sign mounted ON TOP of the building
      const signFrontZ = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), signMat);
      signFrontZ.position.set(bx, 4.95, bz - 2.22);
      signFrontZ.rotation.y = Math.PI;

      const signFrontX = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 1.1), signMat);
      signFrontX.position.set(bx - 2.62, 4.95, bz);
      signFrontX.rotation.y = -Math.PI * 0.5;

      // Exterior Gate Graphics on front facade facing the entry circle
      const gateZ = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.9), gateMat);
      gateZ.position.set(bx, 1.55, bz - 2.22);
      gateZ.rotation.y = Math.PI;

      const gateX = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.9), gateMat);
      gateX.position.set(bx - 2.62, 1.55, bz);
      gateX.rotation.y = -Math.PI * 0.5;

      // Glowing Entry Circle outside the gate
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.25, 32), ringMat);
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.set(0, 0.22, 0);

      const pad = new THREE.Mesh(new THREE.CircleGeometry(1.75, 32), innerPadMat);
      pad.rotation.x = -Math.PI * 0.5;
      pad.position.set(0, 0.21, 0);

      group.add(building, roofTrim, signFrontZ, signFrontX, gateZ, gateX, ring, pad);
      this.scene.add(group);
      this.rings.push({ shop, ring, phase: Math.random() * 4 });
    }
  }

  update(dt, playerPos, inVehicle, onEnterShop) {
    let activeShop = null;
    for (const item of this.rings) {
      item.phase += dt * 4;
      const s = 1 + Math.sin(item.phase) * 0.08;
      item.ring.scale.set(s, s, 1);

      if (!inVehicle) {
        const dx = playerPos.x - item.shop.x;
        const dz = playerPos.z - item.shop.z;
        if (dx * dx + dz * dz < 6.25) {
          activeShop = item.shop;
        }
      }
    }

    if (activeShop) {
      if (this._insideShopId !== activeShop.id) {
        this._insideShopId = activeShop.id;
        if (onEnterShop) onEnterShop(activeShop);
      }
    } else {
      this._insideShopId = null;
    }
  }
}
