import * as THREE from 'three';
import { WORLD_CONFIG } from './worldConfig.js';
import { buildVehicleMesh } from './VehicleModels.js';

const CAR_COLORS = ['#ff2a85', '#2ce8f5', '#ffd166', '#ff6b35', '#f8f9fa'];

class Vehicle {
  constructor(scene, physicsWorld, x, z, yaw, colorHex, type = 'CHEETAH') {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.driver = null;
    this.isPolice = type === 'POLICE';
    this.hasTrafficDriver = !this.isPolice;
    this.type = type;
    this.speedKmh = 0;

    const built = buildVehicleMesh(type, colorHex);
    this.mesh = built.group;
    this.wheels = built.wheels;
    this.tailMat = built.tailMat;
    this.sirenRed = built.sirenRed;
    this.sirenBlue = built.sirenBlue;
    scene.add(this.mesh);

    const { body } = physicsWorld.createVehicleBody(x, 0.65, z);
    this.body = body;
    this._setYaw(yaw);
    this.yaw = yaw;
  }

  _setYaw(yaw) {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    this.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
  }

  getPosition() {
    const p = this.body.translation();
    return new THREE.Vector3(p.x, p.y, p.z);
  }

  update(dt, keys, driveInput, playerPos, wantedLevel) {
    const rot = this.body.rotation();
    const q = new THREE.Quaternion(rot.x, rot.y, rot.z, rot.w);
    const euler = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    this.yaw = euler.y;

    const fwdDir = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const vel = this.body.linvel();
    const forwardSpeed = vel.x * fwdDir.x + vel.z * fwdDir.z;
    this.speedKmh = Math.round(Math.abs(forwardSpeed) * 3.6);

    if (this.isPolice && this.sirenRed && this.sirenBlue) {
      const flash = Math.floor(performance.now() / 160) % 2 === 0;
      this.sirenRed.visible = wantedLevel > 0 ? flash : false;
      this.sirenBlue.visible = wantedLevel > 0 ? !flash : false;
    }

    let braking = false;
    let steerVal = 0;

    if (this.driver) {
      const keyAccel = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0;
      const keyBrake = keys.has('KeyS') || keys.has('ArrowDown') || keys.has('Space') ? 1 : 0;
      const keySteer =
        (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) -
        (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);

      const accelInput = driveInput.accel ? 1 : keyAccel;
      const brakeInput = driveInput.brake ? 1 : keyBrake;
      steerVal = THREE.MathUtils.clamp(
        keySteer + (driveInput.left ? 1 : 0) - (driveInput.right ? 1 : 0),
        -1,
        1
      );
      const boost = driveInput.nitro || keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1.5 : 1.0;

      let throttle = accelInput;
      if (brakeInput) {
        braking = true;
        if (forwardSpeed > 1.5) {
          throttle = -1.3; // Strong brake
        } else {
          throttle = -0.65; // Smooth reverse
        }
      }

      const accel = throttle * 32 * boost;
      let nextVx = vel.x + fwdDir.x * accel * dt;
      let nextVz = vel.z + fwdDir.z * accel * dt;

      const rightDir = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
      const latSpeed = nextVx * rightDir.x + nextVz * rightDir.z;
      const grip = 0.84;
      nextVx -= rightDir.x * latSpeed * grip;
      nextVz -= rightDir.z * latSpeed * grip;

      const maxSpd = 36 * boost;
      const hSpd = Math.hypot(nextVx, nextVz);
      if (hSpd > maxSpd) {
        nextVx = (nextVx / hSpd) * maxSpd;
        nextVz = (nextVz / hSpd) * maxSpd;
      }

      this.body.setLinvel({ x: nextVx, y: vel.y, z: nextVz }, true);

      const speedFactor = THREE.MathUtils.clamp(Math.abs(forwardSpeed) / 7, 0.3, 1.0);
      const turnDir = forwardSpeed >= -0.5 ? 1 : -1;
      this.body.setAngvel({ x: 0, y: steerVal * 2.6 * speedFactor * turnDir, z: 0 }, true);
    } else if (this.isPolice && wantedLevel > 0) {
      const pos = this.body.translation();
      const dx = playerPos.x - pos.x;
      const dz = playerPos.z - pos.z;
      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      const chaseSpeed = 18 + wantedLevel * 3;
      this.body.setLinvel(
        {
          x: THREE.MathUtils.lerp(vel.x, fwdDir.x * chaseSpeed, Math.min(1, dt * 3.5)),
          y: vel.y,
          z: THREE.MathUtils.lerp(vel.z, fwdDir.z * chaseSpeed, Math.min(1, dt * 3.5))
        },
        true
      );
      this.body.setAngvel({ x: 0, y: THREE.MathUtils.clamp(diff * 2.8, -2.6, 2.6), z: 0 }, true);
    } else if (this.hasTrafficDriver) {
      const targetSpeed = 10.5;
      const diff = targetSpeed - forwardSpeed;
      this.body.setLinvel(
        {
          x: vel.x + fwdDir.x * diff * dt * 2.5,
          y: vel.y,
          z: vel.z + fwdDir.z * diff * dt * 2.5
        },
        true
      );
      this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    } else {
      this.body.setLinvel({ x: vel.x * 0.92, y: vel.y, z: vel.z * 0.92 }, true);
      this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }

    if (this.tailMat) {
      this.tailMat.color.setHex(braking ? 0xff245b : 0x9e1836);
    }
    const spin = forwardSpeed * dt * 2.9;
    for (let i = 0; i < this.wheels.length; i++) {
      this.wheels[i].rotation.x += spin;
      if (i < 2) {
        this.wheels[i].rotation.y = steerVal * 0.35;
      }
    }

    const pos = this.body.translation();
    const lim = WORLD_CONFIG.BORDER_LIMIT - 3;
    if (Math.abs(pos.x) > lim || Math.abs(pos.z) > lim) {
      this.body.setTranslation(
        {
          x: THREE.MathUtils.clamp(pos.x, -lim, lim),
          y: pos.y,
          z: THREE.MathUtils.clamp(pos.z, -lim, lim)
        },
        true
      );
    }

    const synced = this.body.translation();
    this.mesh.position.set(synced.x, synced.y - 0.52, synced.z);
    this.mesh.quaternion.copy(q);
  }

  teleport(x, z, yaw) {
    this.body.setTranslation({ x, y: 0.65, z }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this._setYaw(yaw);
  }
}

export class VehicleManager {
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.vehicles = [];

    for (let i = 0; i < WORLD_CONFIG.MAX_VEHICLES; i++) {
      const isPolice = i >= WORLD_CONFIG.MAX_VEHICLES - 2;
      const type = isPolice ? 'POLICE' : i % 2 === 0 ? 'CHEETAH' : 'STINGER';
      const color = CAR_COLORS[i % CAR_COLORS.length];
      const x = i === 0 ? -43 : ((i % 3) - 1) * 100 - 43;
      const z = i === 0 ? -34 : (Math.floor(i / 3) - 1) * 100 - 43;
      const yaw = i % 2 === 0 ? 0 : Math.PI * 0.5;
      const v = new Vehicle(scene, physicsWorld, x, z, yaw, color, type);
      if (i === 0) v.hasTrafficDriver = false;
      this.vehicles.push(v);
    }
  }

  findNearestVehicle(pos, maxDist = 4.6) {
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

  update(dt, playerPos, keys, driveInput, wantedLevel, blobShadows) {
    const recycleR = WORLD_CONFIG.CHUNK_SIZE * 1.45;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      v.update(dt, keys, driveInput, playerPos, wantedLevel);
      const vp = v.getPosition();

      if (!v.driver && (Math.abs(vp.x - playerPos.x) > recycleR || Math.abs(vp.z - playerPos.z) > recycleR)) {
        const snapCx = THREE.MathUtils.clamp(
          Math.round(playerPos.x / WORLD_CONFIG.CHUNK_SIZE) + (i % 2 === 0 ? -1 : 1),
          -WORLD_CONFIG.ISLAND_RADIUS + 1,
          WORLD_CONFIG.ISLAND_RADIUS - 2
        );
        const snapCz = THREE.MathUtils.clamp(
          Math.round(playerPos.z / WORLD_CONFIG.CHUNK_SIZE),
          -WORLD_CONFIG.ISLAND_RADIUS + 1,
          WORLD_CONFIG.ISLAND_RADIUS - 2
        );
        const rx = snapCx * WORLD_CONFIG.CHUNK_SIZE - 43;
        const rz = snapCz * WORLD_CONFIG.CHUNK_SIZE - 43;
        v.teleport(rx, rz, i % 2 === 0 ? 0 : Math.PI * 0.5);
      }

      blobShadows.addCaster(vp.x, vp.z, 1.35, 2.35, 1.35);
    }
  }
}
