import * as THREE from 'three';
import { WORLD_CONFIG } from '../config/worldConfig.js';

/**
 * Renders sun-opposite projected flat ground silhouette/blob shadows
 * for nearby cars, NPCs, and props in a single InstancedMesh draw call.
 */
export class BlobShadows {
  constructor(scene, sunDir) {
    this.sunDir = sunDir.clone().normalize();
    // Opposite horizontal direction of sun for sunset elongation
    const horizLen = Math.hypot(this.sunDir.x, this.sunDir.z) || 1;
    this.oppX = -this.sunDir.x / horizLen;
    this.oppZ = -this.sunDir.z / horizLen;
    this.yaw = Math.atan2(this.oppX, this.oppZ);

    this.texture = this._createSoftShadowTexture();
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });

    this.maxCount = WORLD_CONFIG.MAX_BLOB_SHADOWS;
    this.mesh = new THREE.InstancedMesh(geo, mat, this.maxCount);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);

    this._dummy = new THREE.Object3D();
    this._casters = [];
  }

  _createSoftShadowTexture() {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size * 0.5
    );
    grad.addColorStop(0, 'rgba(12, 5, 22, 0.92)');
    grad.addColorStop(0.55, 'rgba(12, 5, 22, 0.45)');
    grad.addColorStop(1, 'rgba(12, 5, 22, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  beginFrame() {
    this._casters.length = 0;
  }

  /**
   * Registers an entity/prop for a projected flat ground shadow if within radius.
   */
  addCaster(x, z, radiusX, radiusZ, sunStretch = 1.45) {
    if (this._casters.length >= this.maxCount) return;
    this._casters.push({ x, z, radiusX, radiusZ, sunStretch });
  }

  commit(playerPos) {
    const maxR2 = WORLD_CONFIG.BLOB_SHADOW_RADIUS * WORLD_CONFIG.BLOB_SHADOW_RADIUS;
    let idx = 0;

    for (let i = 0; i < this._casters.length && idx < this.maxCount; i++) {
      const c = this._casters[i];
      const dx = c.x - playerPos.x;
      const dz = c.z - playerPos.z;
      if (dx * dx + dz * dz > maxR2) continue;

      const offset = c.radiusZ * 0.35;
      this._dummy.position.set(
        c.x + this.oppX * offset,
        0.04,
        c.z + this.oppZ * offset
      );
      this._dummy.rotation.set(0, this.yaw, 0);
      this._dummy.scale.set(c.radiusX * 2.1, 1, c.radiusZ * 2.1 * c.sunStretch);
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(idx++, this._dummy.matrix);
    }

    this.mesh.count = idx;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.texture.dispose();
  }
}
