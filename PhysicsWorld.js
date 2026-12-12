import RAPIER from '@dimforge/rapier3d-compat';

export class PhysicsWorld {
  constructor() {
    this.RAPIER = null;
    this.world = null;
    // Map<chunkKey, RAPIER.RigidBody[]>
    this.chunkBodies = new Map();
  }

  async init() {
    await RAPIER.init();
    this.RAPIER = RAPIER;
    this.world = new RAPIER.World({ x: 0.0, y: -22.0, z: 0.0 });
  }

  step(dt) {
    if (!this.world) return;
    // Cap timestep for stability on frame hiccups
    this.world.timestep = Math.min(dt, 1 / 30);
    this.world.step();
  }

  /**
   * Adds static ground + building colliders for an active chunk.
   */
  addChunkColliders(chunkKey, worldX, worldZ, chunkSize, buildingBoxes) {
    if (!this.world || this.chunkBodies.has(chunkKey)) return;
    const bodies = [];
    const half = chunkSize * 0.5;

    // Ground slab collider
    const groundDesc = this.RAPIER.RigidBodyDesc.fixed().setTranslation(worldX, -0.5, worldZ);
    const groundBody = this.world.createRigidBody(groundDesc);
    const groundCol = this.RAPIER.ColliderDesc.cuboid(half, 0.5, half)
      .setFriction(0.9)
      .setRestitution(0.0);
    this.world.createCollider(groundCol, groundBody);
    bodies.push(groundBody);

    // Building AABB colliders
    for (const b of buildingBoxes) {
      const rbDesc = this.RAPIER.RigidBodyDesc.fixed().setTranslation(b.x, b.h * 0.5, b.z);
      const rb = this.world.createRigidBody(rbDesc);
      const col = this.RAPIER.ColliderDesc.cuboid(b.w * 0.5, b.h * 0.5, b.d * 0.5)
        .setFriction(0.6)
        .setRestitution(0.05);
      this.world.createCollider(col, rb);
      bodies.push(rb);
    }

    this.chunkBodies.set(chunkKey, bodies);
  }

  /**
   * Removes all Rapier rigid bodies and colliders associated with an unloaded chunk.
   */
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
      .setFriction(0.2)
      .setRestitution(0.0);
    const collider = this.world.createCollider(colDesc, body);
    return { body, collider };
  }

  createVehicleBody(x, y, z, halfW = 1.05, halfH = 0.55, halfL = 2.25) {
    const rbDesc = this.RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setLinearDamping(0.45)
      .setAngularDamping(2.8);
    const body = this.world.createRigidBody(rbDesc);
    // Keep pitch/roll upright via rotation lock on X/Z axes
    body.setEnabledRotations(false, true, false, true);

    const colDesc = this.RAPIER.ColliderDesc.cuboid(halfW, halfH, halfL)
      .setMass(1200)
      .setFriction(0.15)
      .setRestitution(0.1);
    const collider = this.world.createCollider(colDesc, body);
    return { body, collider };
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
