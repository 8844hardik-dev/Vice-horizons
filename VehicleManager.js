import * as THREE from 'three';
import { WORLD_CONFIG } from '../config/worldConfig.js';

const CAR_COLORS = ['#ff2a85', '#2ce8f5', '#ffd166', '#ff6b35', '#f8f9fa'];

class Vehicle {
  constructor(scene, physicsWorld, x, z, yaw, colorHex) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.driver = null;
    this.speedKmh = 0;

    this.mesh = this._buildCarMesh(colorHex);
    scene.add(this.mesh);

    const { body } = physicsWorld.createVehicleBody(x, 0.7, z);
    this.body = body;
    this._setYaw(yaw);
    this.yaw = yaw;
  }

  _buildCarMesh(colorHex) {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.25,
      metalness: 0.55
    });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.65, 4.3), bodyMat);
    chassis.position.y = 0.52;
    group.add(chassis);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 0.48, 2.0),
      new THREE.MeshStandardMaterial({ color: '#1b1626', roughness: 0.15, metalness: 0.8 })
    );
    cabin.position.set(0, 1.02, -0.15);
    group.add(cabin);

    // Emissive headlights + Vice City neon taillights (trigger subtle bloom)
    const headMat = new THREE.MeshBasicMaterial({ color: '#fff3cc' });
    const tailMat = new THREE.MeshBasicMaterial({ color: '#ff245b' });
    const headLights = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 0.08), headMat);
    headLights.position.set(0, 0.52, 2.15);
    const tailLights = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 0.08), tailMat);
    tailLights.position.set(0, 0.54, -2.15);
    group.add(headLights, tailLights);

    // Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#14121a', roughness: 0.9 });
    const offsets = [
      [-0.95, 0.34, 1.35],
      [0.95, 0.34, 1.35],
      [-0.95, 0.34, -1.35],
      [0.95, 0.34, -1.35]
    ];
    for (const [wx, wy, wz] of offsets) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, wy, wz);
      group.add(w);
    }

    return group;
  }

  _setYaw(yaw) {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    this.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
  }

  getPosition() {
    const p = this.body.translation();
    return new THREE.Vector3(p.x, p.y, p.z);
  }

  update(dt, keys) {
    const rot = this.body.rotation();
    const q = new THREE.Quaternion(rot.x, rot.y, rot.z, rot.w);
    const euler = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    this.yaw = euler.y;

    const fwdDir = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const vel = this.body.linvel();
    const forwardSpeed = vel.x * fwdDir.x + vel.z * fwdDir.z;
    this.speedKmh = Math.round(Math.abs(forwardSpeed) * 3.6);

    if (this.driver) {
      const throttle =
        (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
        (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const steer =
        (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) -
        (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
      const boost = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1.45 : 1.0;
      const handbrake = keys.has('Space');

      const accel = throttle * 28 * boost;
      let nextVx = vel.x + fwdDir.x * accel * dt;
      let nextVz = vel.z + fwdDir.z * accel * dt;

      // Lateral grip damping
      const rightDir = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
      const latSpeed = nextVx * rightDir.x + nextVz * rightDir.z;
      const grip = handbrake ? 0.92 : 0.78;
      nextVx -= rightDir.x * latSpeed * grip;
      nextVz -= rightDir.z * latSpeed * grip;

      if (handbrake) {
        nextVx *= 0.94;
        nextVz *= 0.94;
      }

      this.body.setLinvel({ x: nextVx, y: vel.y, z: nextVz }, true);

      const speedFactor = THREE.MathUtils.clamp(Math.abs(forwardSpeed) / 10, 0.2, 1.0);
      const turnDir = forwardSpeed >= -0.5 ? 1 : -1;
      this.body.setAngvel({ x: 0, y: steer * 2.4 * speedFactor * turnDir, z: 0 }, true);
    } else {
      // Simple AI cruise along straight road axes when unoccupied
      const targetSpeed = 9.5;
      const diff = targetSpeed - forwardSpeed;
      this.body.setLinvel(
        {
          x: vel.x + fwdDir.x * diff * dt * 2.0,
          y: vel.y,
          z: vel.z + fwdDir.z * diff * dt * 2.0
        },
        true
      );
      this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }

    const pos = this.body.translation();
    this.mesh.position.set(pos.x, pos.y - 0.55, pos.z);
    this.mesh.quaternion.copy(q);
  }

  teleport(x, z, yaw) {
    this.body.setTranslation({ x, y: 0.7, z }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this._setYaw(yaw);
  }
}

export class VehicleManager {
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.vehicles = [];

    // Spawn a pooled fleet on nearby roads (including one right next to player start)
    for (let i = 0; i < WORLD_CONFIG.MAX_VEHICLES; i++) {
      const color = CAR_COLORS[i % CAR_COLORS.length];
      const x = i === 0 ? -43 : ((i % 3) - 1) * 100 - 43;
      const z = i === 0 ? -34 : (Math.floor(i / 3) - 1) * 100 - 43;
      const yaw = i % 2 === 0 ? 0 : Math.PI * 0.5;
      this.vehicles.push(new Vehicle(scene, physicsWorld, x, z, yaw, color));
    }
  }

  findNearestVehicle(pos, maxDist = 4.2) {
    let best = null;
    let bestD2 = maxDist * maxDist;
    for (const v of this.vehicles) {
      const vp = v.getPosition();
      const d2 = (vp.x - pos.x) ** 2 + (vp.z - pos.z) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = v;
      }
    }
    return best;
  }

  update(dt, playerPos, keys, blobShadows) {
    const recycleR = WORLD_CONFIG.CHUNK_SIZE * 1.45;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      v.update(dt, keys);
      const vp = v.getPosition();

      // Recycle AI vehicles that drift outside the active 3x3 ring
      if (!v.driver && (Math.abs(vp.x - playerPos.x) > recycleR || Math.abs(vp.z - playerPos.z) > recycleR)) {
        const snapCx = Math.round(playerPos.x / WORLD_CONFIG.CHUNK_SIZE) + (i % 2 === 0 ? -1 : 1);
        const snapCz = Math.round(playerPos.z / WORLD_CONFIG.CHUNK_SIZE);
        const rx = snapCx * WORLD_CONFIG.CHUNK_SIZE - 43;
        const rz = snapCz * WORLD_CONFIG.CHUNK_SIZE - 43;
        v.teleport(rx, rz, i % 2 === 0 ? 0 : Math.PI * 0.5);
      }

      blobShadows.addCaster(vp.x, vp.z, 1.35, 2.35, 1.35);
    }
  }
}
