import * as THREE from 'three';

export const SHOPS = [
  { id: 'shop_downtown', name: 'AMMU-VICE DOWNTOWN', x: -30, z: -30 },
  { id: 'shop_east', name: 'AMMU-VICE EASTSIDE', x: 170, z: -30 },
  { id: 'shop_south', name: 'AMMU-VICE SUNSET', x: -30, z: 170 }
];

function createShopSignTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#120720';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#2ce8f5';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('AMMU-VICE', 128, 33);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Manages Ammu-Vice Weapon Shops (3D neon kiosks + entry rings on sidewalk corners).
 */
export class ShopManager {
  constructor(scene) {
    this.scene = scene;
    this.rings = [];
    this._insideShopId = null;

    const boothMat = new THREE.MeshStandardMaterial({ color: '#26143a', roughness: 0.65 });
    const neonMat = new THREE.MeshBasicMaterial({ map: createShopSignTexture() });
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#2ce8f5',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide
    });

    for (const shop of SHOPS) {
      const group = new THREE.Group();
      group.position.set(shop.x, 0, shop.z);

      // Kiosk slightly offset toward corner so entry circle sits in front
      const kiosk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 2.0), boothMat);
      kiosk.position.set(1.8, 1.4, 1.8);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), neonMat);
      sign.position.set(1.8, 2.95, 0.76);
      sign.rotation.y = Math.PI;
      const signFront = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), neonMat);
      signFront.position.set(0.45, 2.95, 1.8);
      signFront.rotation.y = -Math.PI * 0.5;

      const ring = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.2, 28), ringMat);
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.set(0, 0.22, 0);

      group.add(kiosk, sign, signFront, ring);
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
