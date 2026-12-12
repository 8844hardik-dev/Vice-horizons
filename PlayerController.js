import * as THREE from 'three';
import { WORLD_CONFIG } from './worldConfig.js';
import { createHumanRig, animateHumanWalk } from './HumanRig.js';

export class PlayerController {
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;

    const rigObj = createHumanRig({
      shirtColor: '#1ec8c8',
      pantsColor: '#e6d7b9',
      skinColor: '#e0a988',
      hairColor: '#2b1d16',
      hasShades: true,
      castShadow: true
    });
    this.mesh = rigObj.root;
    this.parts = rigObj.parts;
    scene.add(this.mesh);

    const startX = -43;
    const startZ = -43;
    const { body } = physicsWorld.createDynamicCapsule(startX, 1.5, startZ, 0.55, 0.35, 75);
    this.body = body;
    this.position = new THREE.Vector3(startX, 1.5, startZ);

    this.hp = 100;
    this.maxHp = 100;
    this.onWasted = null;

    this.yaw = 0;
    this.cameraYaw = 0;
    this.cameraPitch = 0.28;
    this.cameraDist = 7.0;
    this.cameraMode = '3RD';

    this.inVehicle = null;
    this.keys = new Set();

    // Foot touch controls
    this.joy = { x: 0, y: 0 };
    this.touchSprint = false;
    this.touchJump = false;

    // Dedicated Driving touch controls
    this.driveInput = { accel: false, brake: false, nitro: false, left: false, right: false };

    this.horizSpeed = 0;
    this.isSprinting = false;
    this.walkPhase = 0;
    this.punchTimer = 0;
    this.punchCooldown = 0;
    this._punchHitPending = false;
    this.onPunchHit = null;

    this._jumpCooldown = 0;
    this._isDragging = false;
    this._lastMouse = { x: 0, y: 0 };
    this._camTouchId = null;
    this._lastTouch = { x: 0, y: 0 };
  }

  takeDamage(amount) {
    if (this.inVehicle) return;
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp <= 0 && this.onWasted) {
      this.onWasted();
    }
  }

  applyKnockback(kx, kz) {
    if (this.inVehicle) return;
    const vel = this.body.linvel();
    this.body.setLinvel({ x: kx, y: Math.max(vel.y, 2.5), z: kz }, true);
  }

  respawn() {
    this.hp = this.maxHp;
    if (this.inVehicle) this.exitVehicle();
    this.body.setTranslation({ x: -43, y: 1.5, z: -43 }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }

  toggleCameraMode() {
    this.cameraMode = this.cameraMode === '3RD' ? '1ST' : '3RD';
    this.parts.headGroup.visible = this.cameraMode === '3RD';
    return this.cameraMode;
  }

  triggerPunch() {
    if (this.inVehicle || this.punchCooldown > 0) return;
    this.punchTimer = 0.3;
    this.punchCooldown = 0.36;
    this._punchHitPending = true;
  }

  bindInput(domElement) {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    domElement.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this._isDragging = true;
        this._lastMouse.x = e.clientX;
        this._lastMouse.y = e.clientY;
      }
    });
    window.addEventListener('mouseup', () => {
      this._isDragging = false;
    });
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === domElement) {
        this.cameraYaw -= e.movementX * 0.0025;
        this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + e.movementY * 0.002, -0.35, 1.1);
      } else if (this._isDragging) {
        const dx = e.clientX - this._lastMouse.x;
        const dy = e.clientY - this._lastMouse.y;
        this._lastMouse.x = e.clientX;
        this._lastMouse.y = e.clientY;
        this.cameraYaw -= dx * 0.005;
        this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.004, -0.35, 1.1);
      }
    });

    domElement.addEventListener(
      'touchstart',
      (e) => {
        if (this._camTouchId !== null) return;
        const t = e.changedTouches[0];
        this._camTouchId = t.identifier;
        this._lastTouch.x = t.clientX;
        this._lastTouch.y = t.clientY;
      },
      { passive: true }
    );

    domElement.addEventListener(
      'touchmove',
      (e) => {
        for (const t of e.changedTouches) {
          if (t.identifier === this._camTouchId) {
            const dx = t.clientX - this._lastTouch.x;
            const dy = t.clientY - this._lastTouch.y;
            this._lastTouch.x = t.clientX;
            this._lastTouch.y = t.clientY;
            this.cameraYaw -= dx * 0.006;
            this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.005, -0.35, 1.1);
          }
        }
      },
      { passive: true }
    );

    const endTouch = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this._camTouchId) {
          this._camTouchId = null;
        }
      }
    };
    domElement.addEventListener('touchend', endTouch, { passive: true });
    domElement.addEventListener('touchcancel', endTouch, { passive: true });
  }

  enterVehicle(vehicle) {
    this.inVehicle = vehicle;
    this.mesh.visible = false;
    this.body.setEnabled(false);
    // Align chase camera directly behind the car's rear
    this.cameraYaw = vehicle.yaw + Math.PI;
  }

  exitVehicle() {
    if (!this.inVehicle) return;
    const vPos = this.inVehicle.getPosition();
    this.inVehicle.driver = null;
    this.inVehicle = null;

    this.body.setEnabled(true);
    this.body.setTranslation({ x: vPos.x + 2.2, y: 1.5, z: vPos.z }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.mesh.visible = true;
  }

  update(dt, camera) {
    if (this._jumpCooldown > 0) this._jumpCooldown -= dt;
    if (this.punchCooldown > 0) this.punchCooldown -= dt;

    if (this.inVehicle) {
      const vPos = this.inVehicle.getPosition();
      this.position.copy(vPos);
      this.yaw = this.inVehicle.yaw;
      this.horizSpeed = this.inVehicle.speedKmh;
      this._updateVehicleCamera(dt, camera, this.inVehicle);
      return;
    }

    const keyFwd =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const keyStrafe =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);

    const fwd = THREE.MathUtils.clamp(keyFwd - this.joy.y, -1, 1);
    const strafe = THREE.MathUtils.clamp(keyStrafe + this.joy.x, -1, 1);

    const sprinting = this.touchSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    this.isSprinting = sprinting;
    const maxSpeed = sprinting ? 11.5 : 6.4;

    const sin = Math.sin(this.cameraYaw);
    const cos = Math.cos(this.cameraYaw);
    let vx = -sin * fwd + cos * strafe;
    let vz = -cos * fwd - sin * strafe;
    const inputMag = Math.min(1, Math.hypot(fwd, strafe));
    const len = Math.hypot(vx, vz);

    const curVel = this.body.linvel();
    let vy = curVel.y;

    if (len > 0.05) {
      const moveSpeed = maxSpeed * inputMag;
      vx = (vx / len) * moveSpeed;
      vz = (vz / len) * moveSpeed;
      const targetYaw = Math.atan2(vx, vz);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 12);
    } else {
      vx = 0;
      vz = 0;
    }

    const pos = this.body.translation();
    const wantJump = this.touchJump || this.keys.has('Space');
    if (wantJump && this._jumpCooldown <= 0 && pos.y < 1.25) {
      vy = 8.2;
      this._jumpCooldown = 0.45;
    }

    this.body.setLinvel({ x: vx, y: vy, z: vz }, true);

    const lim = WORLD_CONFIG.BORDER_LIMIT - 2;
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
    this.position.set(synced.x, synced.y - 0.9, synced.z);
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.yaw;

    this.horizSpeed = Math.hypot(vx, vz);
    animateHumanWalk(this.parts, dt, this.horizSpeed, sprinting, this);

    if (this.punchTimer > 0) {
      this.punchTimer -= dt;
      const progress = 1 - Math.max(0, this.punchTimer) / 0.3;
      const swing = Math.sin(progress * Math.PI);
      this.parts.rightArm.rotation.x = -swing * 1.85;
      this.parts.rightElbow.rotation.x = -0.35;
      this.parts.torso.rotation.y = swing * 0.42;

      if (this._punchHitPending && progress >= 0.35) {
        this._punchHitPending = false;
        if (this.onPunchHit) {
          const fwdDir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
          this.onPunchHit(this.position, fwdDir);
        }
      }
    } else {
      this.parts.torso.rotation.y = THREE.MathUtils.lerp(this.parts.torso.rotation.y, 0, Math.min(1, dt * 14));
    }

    this._updateFootCamera(camera);
  }

  _updateFootCamera(camera) {
    if (this.cameraMode === '1ST') {
      const eye = new THREE.Vector3(this.position.x, this.position.y + 1.62, this.position.z);
      camera.position.copy(eye);
      const lookDir = new THREE.Vector3(
        -Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch),
        -Math.sin(this.cameraPitch),
        -Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch)
      );
      camera.lookAt(eye.clone().add(lookDir.multiplyScalar(10)));
      return;
    }

    const pitch = Math.max(0.05, this.cameraPitch);
    const horiz = Math.cos(pitch) * this.cameraDist;
    const vert = Math.sin(pitch) * this.cameraDist;
    const cx = this.position.x + Math.sin(this.cameraYaw) * horiz;
    const cz = this.position.z + Math.cos(this.cameraYaw) * horiz;
    const cy = Math.max(0.8, this.position.y + 1.8 + vert);

    camera.position.lerp(new THREE.Vector3(cx, cy, cz), 0.18);
    camera.lookAt(this.position.x, this.position.y + 1.25, this.position.z);
  }

  _updateVehicleCamera(dt, camera, vehicle) {
    const vPos = vehicle.getPosition();
    if (this.cameraMode === '1ST') {
      const fwd = new THREE.Vector3(Math.sin(vehicle.yaw), 0, Math.cos(vehicle.yaw));
      const eye = new THREE.Vector3(vPos.x, vPos.y + 0.58, vPos.z).addScaledVector(fwd, 0.35);
      camera.position.copy(eye);
      camera.lookAt(eye.x + fwd.x * 16, eye.y - 0.14, eye.z + fwd.z * 16);
      return;
    }

    // Gently follow behind the car when driving and not dragging camera manually
    if (!this._isDragging && this._camTouchId === null && vehicle.speedKmh > 4) {
      const targetCamYaw = vehicle.yaw + Math.PI;
      let diff = targetCamYaw - this.cameraYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.cameraYaw += diff * Math.min(1, dt * 3.2);
    }

    const pitch = Math.max(0.12, this.cameraPitch);
    const dist = 9.0;
    const horiz = Math.cos(pitch) * dist;
    const vert = Math.sin(pitch) * dist;
    const cx = vPos.x + Math.sin(this.cameraYaw) * horiz;
    const cz = vPos.z + Math.cos(this.cameraYaw) * horiz;
    const cy = Math.max(1.2, vPos.y + 2.3 + vert);

    camera.position.lerp(new THREE.Vector3(cx, cy, cz), 0.22);
    camera.lookAt(vPos.x, vPos.y + 1.05, vPos.z);
  }

  dispose() {
    this.physicsWorld.removeBody(this.body);
  }
}
