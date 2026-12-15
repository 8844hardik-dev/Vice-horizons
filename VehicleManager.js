import * as THREE from 'three';
import { WORLD_CONFIG } from './worldConfig.js';
import { isLandOrBridge } from './CityGenerator.js';
import { buildVehicleMesh } from './VehicleModels.js';
import { modelLoader } from './ModelLoader.js';

const CAR_COLORS = ['#ff2a85', '#2ce8f5', '#ffd166', '#ff6b35', '#f8f9fa'];

class Vehicle {
  constructor(scene, physicsWorld, x, z, yaw, colorHex, type = 'CHEETAH') {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.driver = null;
    this.isPolice = type === 'POLICE';
    this.hasTrafficDriver = !this.isPolice;
    this.type = type;
    this.colorHex = colorHex;
    this.speedKmh = 0;
    this.copDeployed = false;

    const built = modelLoader.instantiateVehicle(type, colorHex) || buildVehicleMesh(type, colorHex);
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

  update(dt, keys, driveInput, playerPos, wantedLevel, onPoliceDeploy) {
    const rot = this.body.rotation();
    const q = new THREE.Quaternion(rot.x, rot.y, rot.z, rot.w);
    const euler = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    this.yaw = euler.y;

    const fwdDir = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const vel = this.body.linvel();
    const forwardSpeed = vel.x * fwdDir.x + vel.z * fwdDir.z;
    this.speedKmh = Math.round(Math.abs(forwardSpeed) * 3.6);

    if (wantedLevel === 0) {
      this.copDeployed = false;
    }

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
      const nitroActive = driveInput.nitro || keys.has('ShiftLeft') || keys.has('ShiftRight');
      steerVal = THREE.MathUtils.clamp(
        keySteer + (driveInput.left ? 1 : 0) - (driveInput.right ? 1 : 0),
        -1,
        1
      );
      const boost = nitroActive ? 1.55 : 1.0;

      // Nitro accelerates forward even without holding GAS
      let throttle = nitroActive ? Math.max(accelInput, 1.0) : accelInput;
      if (brakeInput) {
        braking = true;
        if (forwardSpeed > 1.5) {
          throttle = -1.35;
        } else {
          throttle = -0.65;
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

      const maxSpd = 38 * boost;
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
      const dist = Math.hypot(dx, dz);

      if (dist > 15) {
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;

        const chaseSpeed = 20 + wantedLevel * 3;
        this.body.setLinvel(
          {
            x: THREE.MathUtils.lerp(vel.x, fwdDir.x * chaseSpeed, Math.min(1, dt * 3.8)),
            y: vel.y,
            z: THREE.MathUtils.lerp(vel.z, fwdDir.z * chaseSpeed, Math.min(1, dt * 3.8))
          },
          true
        );
        this.body.setAngvel({ x: 0, y: THREE.MathUtils.clamp(diff * 2.8, -2.6, 2.6), z: 0 }, true);
      } else {
        // Stop police car and deploy officers on foot
        braking = true;
        this.body.setLinvel({ x: vel.x * 0.78, y: vel.y, z: vel.z * 0.78 }, true);
        this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        if (!this.copDeployed && onPoliceDeploy) {
          this.copDeployed = true;
          onPoliceDeploy(this);
        }
      }
    } else if (this.hasTrafficDriver) {
      const posNow = this.body.translation();
      const aheadX = posNow.x + fwdDir.x * 14;
      const aheadZ = posNow.z + fwdDir.z * 14;
      if (!isLandOrBridge(aheadX, aheadZ)) {
        this._setYaw(this.yaw + Math.PI);
        this.body.setLinvel({ x: -fwdDir.x * 8, y: vel.y, z: -fwdDir.z * 8 }, true);
        this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      } else {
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
      }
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
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this._setYaw(yaw);
    this.copDeployed = false;
  }
}

export class VehicleManager {
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.vehicles = [];
    this.onPoliceDeploy = null;

    // Spread initial cars cleanly on distinct roads without stacking
    const initialSpots = [
      { x: -343, z: -500, yaw: 0 },
      { x: 457, z: -443, yaw: Math.PI * 0.5 },
      { x: -343, z: -420, yaw: Math.PI * 0.5 },
      { x: -443, z: -443, yaw: 0 },
      { x: -243, z: -443, yaw: Math.PI * 0.5 },
      { x: -343, z: -543, yaw: 0 },
      { x: -543, z: -343, yaw: 0 },
      { x: 557, z: -443, yaw: Math.PI * 0.5 },
      { x: 657, z: 557, yaw: 0 }
    ];

    for (let i = 0; i < WORLD_CONFIG.MAX_VEHICLES; i++) {
      const isPolice = i >= WORLD_CONFIG.MAX_VEHICLES - 2;
      const types = ['CHEETAH', 'STINGER', 'FERRARI'];
      const type = isPolice ? 'POLICE' : types[i % types.length];
      const color = CAR_COLORS[i % CAR_COLORS.length];
      const spot = initialSpots[i % initialSpots.length];
      const v = new Vehicle(scene, physicsWorld, spot.x, spot.z, spot.yaw, color, type);
      if (i === 0) v.hasTrafficDriver = false;
      this.vehicles.push(v);
    }
  }

  _isSpotClear(x, z, excludeIdx) {
    for (let j = 0; j < this.vehicles.length; j++) {
      if (j === excludeIdx) continue;
      const vp = this.vehicles[j].getPosition();
      const dx = vp.x - x;
      const dz = vp.z - z;
      if (dx * dx + dz * dz < 144) return false; // Min 12m separation
    }
    return true;
  }

  raycastVehicle(origin, rayDir, maxRange = 110) {
    let best = null;
    let bestT = maxRange;
    const hitPos = new THREE.Vector3();

    for (const v of this.vehicles) {
      if (v.driver) continue;
      const vp = v.getPosition();
      const tx = vp.x - origin.x;
      const ty = vp.y + 0.3 - origin.y;
      const tz = vp.z - origin.z;

      const proj = tx * rayDir.x + ty * rayDir.y + tz * rayDir.z;
      if (proj < 1.0 || proj > bestT) continue;

      const cx = origin.x + rayDir.x * proj - vp.x;
      const cy = origin.y + rayDir.y * proj - (vp.y + 0.3);
      const cz = origin.z + rayDir.z * proj - vp.z;
      if (cx * cx + cz * cz < 2.6 * 2.6 && Math.abs(cy) < 1.6) {
        bestT = proj;
        best = v;
      }
    }
    if (!best) return null;
    hitPos.copy(origin).addScaledVector(rayDir, bestT);
    return { vehicle: best, dist: bestT, hitPos };
  }

  pullVehicleByClaw(vehicle, playerPos) {
    const vp = vehicle.getPosition();
    const dx = playerPos.x - vp.x;
    const dz = playerPos.z - vp.z;
    const dist = Math.hypot(dx, dz) || 1;
    const speed = Math.min(30, Math.max(15, dist * 1.15));
    vehicle.body.setLinvel(
      { x: (dx / dist) * speed, y: 9.5, z: (dz / dist) * speed },
      true
    );
  }

  findNearestVehicle(pos, maxDist = 4.8) {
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
    const recycleR = WORLD_CONFIG.CHUNK_SIZE * 1.65;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      v.update(dt, keys, driveInput, playerPos, wantedLevel, this.onPoliceDeploy);
      const vp = v.getPosition();

      const inWater = !isLandOrBridge(vp.x, vp.z);
      if (!v.driver && (inWater || Math.abs(vp.x - playerPos.x) > recycleR || Math.abs(vp.z - playerPos.z) > recycleR)) {
        const baseCx = Math.round(playerPos.x / WORLD_CONFIG.CHUNK_SIZE);
        const baseCz = Math.round(playerPos.z / WORLD_CONFIG.CHUNK_SIZE);
        const vertical = i % 2 === 0;
        const laneShift = ((i * 19) % 52) - 20;

        for (let tryIdx = 0; tryIdx < 9; tryIdx++) {
          const offsetX = ((i + tryIdx) % 3) - 1;
          const offsetZ = (Math.floor((i + tryIdx) / 3) % 3) - 1;
          const snapCx = THREE.MathUtils.clamp(
            baseCx + offsetX,
            -WORLD_CONFIG.ISLAND_RADIUS + 1,
            WORLD_CONFIG.ISLAND_RADIUS - 2
          );
          const snapCz = THREE.MathUtils.clamp(
            baseCz + offsetZ,
            -WORLD_CONFIG.ISLAND_RADIUS + 1,
            WORLD_CONFIG.ISLAND_RADIUS - 2
          );

          const rx = snapCx * WORLD_CONFIG.CHUNK_SIZE - 43 + (vertical ? 0 : laneShift);
          const rz = snapCz * WORLD_CONFIG.CHUNK_SIZE - 43 + (vertical ? laneShift : 0);
          if (isLandOrBridge(rx, rz) && this._isSpotClear(rx, rz, i)) {
            v.teleport(rx, rz, vertical ? 0 : Math.PI * 0.5);
            break;
          }
        }
      }

      blobShadows.addCaster(vp.x, vp.z, 1.35, 2.35, 1.35);
    }
  }
}
