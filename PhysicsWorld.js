import RAPIER from '@dimforge/rapier3d-compat';

export class PhysicsWorld {
  constructor() {
    this.RAPIER = null;
    this.world = null;
    // Map<chunkKey, RAPIER.RigidBody[]>
    this.chunkBodies = new Map();
    this.globalGroundBody = null;
  }

  async init() {
    await RAPIER.init();
    this.RAPIER = RAPIER;
    this.world = new RAPIER.World({ x: 0.0, y: -22.0, z: 0.0 });

    // Single seamless 4.4km x 4.4km ground slab so vehicles NEVER snag on chunk seams at crossroads
    const groundDesc = this.RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0);
    this.globalGroundBody = this.world.createRigidBody(groundDesc);
    const groundCol = this.RAPIER.ColliderDesc.cuboid(2200, 0.5, 2200)
      .setFriction(0.02)
      .setRestitution(0.0);
    this.world.createCollider(groundCol, this.globalGroundBody);
  }

  step(dt) {
    if (!this.world) return;
    this.world.timestep = Math.min(dt, 1 / 30);
    this.world.step();
  }

  /**
   * Adds static building colliders for an active chunk (ground is seamless global slab).
   */
  addChunkColliders(chunkKey, _worldX, _worldZ, _chunkSize, buildingBoxes) {
    if (!this.world || this.chunkBodies.has(chunkKey)) return;
    const bodies = [];

    for (const b of buildingBoxes) {
      const rbDesc = this.RAPIER.RigidBodyDesc.fixed().setTranslation(b.x, b.h * 0.5, b.z);
      const rb = this.world.createRigidBody(rbDesc);
      const col = this.RAPIER.ColliderDesc.cuboid(b.w * 0.5, b.h * 0.5, b.d * 0.5)
        .setFriction(0.2)
        .setRestitution(0.05);
      this.world.createCollider(col, rb);
      bodies.push(rb);
    }

    this.chunkBodies.set(chunkKey, bodies);
  }

  removeChunkColliders(chunkKey) {
    const bodies = this.chunkBodies.get(chunkKey);
    if (!bodies || !this.world) return;
    for (const body of bodies) {
      this.world.removeRigidBody(body);
    }
    this.chunkBodies.delete(chunkKey);
  }

  createDynamicCapsule(x, y, z, halfHeight, radius, mass = 75) {
    const rbDesc = this.RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .lockRotations()
      .setLinearDamping(0.35);
    const body = this.world.createRigidBody(rbDesc);
    const colDesc = this.RAPIER.ColliderDesc.capsule(halfHeight, radius)
      .setMass(mass)
      .setFriction(0.05)
      .setRestitution(0.0);
    const collider = this.world.createCollider(colDesc, body);
    return { body, collider };
  }

  createVehicleBody(x, y, z, halfW = 1.0, halfH = 0.52, halfL = 2.15) {
    const rbDesc = this.RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setLinearDamping(0.35)
      .setAngularDamping(2.4);
    const body = this.world.createRigidBody(rbDesc);
    body.setEnabledRotations(false, true, false, true);

    // Zero ground friction so arcade velocity controller glides smoothly across all roads
    const colDesc = this.RAPIER.ColliderDesc.cuboid(halfW, halfH, halfL)
      .setMass(1200)
      .setFriction(0.0)
      .setRestitution(0.12);
    const collider = this.world.createCollider(colDesc, body);
    return { body, collider };
  }

  createStaticBox(x, y, z, w, h, d) {
    if (!this.world) return null;
    const rbDesc = this.RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z);
    const body = this.world.createRigidBody(rbDesc);
    const col = this.RAPIER.ColliderDesc.cuboid(w * 0.5, h * 0.5, d * 0.5)
      .setFriction(0.2)
      .setRestitution(0.05);
    this.world.createCollider(col, body);
    return body;
  }

  createStaticRamp(x, y, z, w, h, d, rotX = 0) {
    if (!this.world) return null;
    const half = rotX * 0.5;
    const rbDesc = this.RAPIER.RigidBodyDesc.fixed()
      .setTranslation(x, y, z)
      .setRotation({ x: Math.sin(half), y: 0, z: 0, w: Math.cos(half) });
    const body = this.world.createRigidBody(rbDesc);
    const col = this.RAPIER.ColliderDesc.cuboid(w * 0.5, h * 0.5, d * 0.5)
      .setFriction(0.15)
      .setRestitution(0.0);
    this.world.createCollider(col, body);
    return body;
  }

  raycastDistance(origin, dir, maxDist, excludeBody = null) {
    if (!this.world || !this.RAPIER) return maxDist;
    const ray = new this.RAPIER.Ray(
      { x: origin.x, y: origin.y, z: origin.z },
      { x: dir.x, y: dir.y, z: dir.z }
    );
    const hit = this.world.castRay(
      ray,
      maxDist,
      true,
      undefined,
      undefined,
      undefined,
      excludeBody || undefined
    );
    if (hit) {
      const toi = hit.timeOfImpact ?? hit.toi;
      if (typeof toi === 'number' && toi > 0.05) {
        return Math.max(0.45, toi - 0.32);
      }
    }
    return maxDist;
  }

  removeBody(body) {
    if (body && this.world) {
      this.world.removeRigidBody(body);
    }
  }

  dispose() {
    this.chunkBodies.clear();
    if (this.world) {
      this.world.free();
      this.world = null;
    }
  }
}
