import * as THREE from 'three';
import { WORLD_CONFIG } from './worldConfig.js';

/**
 * Minecraft-style proximity world border around the 4km x 4km ocean perimeter.
 * Invisible from afar; fades in with scrolling diagonal neon stripes when within 95m.
 */
export class WorldBorder {
  constructor(scene) {
    this.limit = WORLD_CONFIG.BORDER_LIMIT;
    this.group = new THREE.Group();

    const tex = this._createStripeTexture();
    this.texture = tex;

    const span = this.limit * 2;
    const height = 140;
    const wallGeo = new THREE.PlaneGeometry(span, height);

    this.materials = [];
    const configs = [
      { pos: [0, height * 0.5 - 5, -this.limit], rotY: 0, axis: 'z', sign: -1 },
      { pos: [0, height * 0.5 - 5, this.limit], rotY: Math.PI, axis: 'z', sign: 1 },
      { pos: [-this.limit, height * 0.5 - 5, 0], rotY: Math.PI * 0.5, axis: 'x', sign: -1 },
      { pos: [this.limit, height * 0.5 - 5, 0], rotY: -Math.PI * 0.5, axis: 'x', sign: 1 }
    ];

    for (const cfg of configs) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        color: '#ff2a85',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(wallGeo, mat);
      mesh.position.set(...cfg.pos);
      mesh.rotation.y = cfg.rotY;
      this.group.add(mesh);
      this.materials.push({ mat, axis: cfg.axis, sign: cfg.sign });
    }

    scene.add(this.group);
  }

  _createStripeTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 18;
    for (let i = -128; i < 256; i += 44) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 128, 128);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(90, 6);
    return tex;
  }

  update(playerPos, dt) {
    this.texture.offset.x = (this.texture.offset.x + dt * 0.18) % 1;
    this.texture.offset.y = (this.texture.offset.y + dt * 0.12) % 1;

    const fadeDist = 95;
    for (const item of this.materials) {
      const coord = item.axis === 'x' ? playerPos.x : playerPos.z;
      const distToWall = this.limit - coord * item.sign;
      const alpha = THREE.MathUtils.clamp(1 - distToWall / fadeDist, 0, 0.72);
      item.mat.opacity = alpha;
    }
  }
}
