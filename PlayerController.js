import * as THREE from 'three';
import { WORLD_CONFIG } from './worldConfig.js';
import { createHumanRig, animateHumanWalk, animateHumanSwim } from './HumanRig.js';
import { isLandOrBridge } from './CityGenerator.js';
import { modelLoader } from './ModelLoader.js';
import { buildWeaponPropMesh } from './WeaponSystem.js';

export class PlayerController {
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;

    const glbPlayer = modelLoader.instantiateCharacter('player', true);
    const rigObj = glbPlayer ? null : createHumanRig({
      gender: 'male',
      shirtColor: '#1ec8c8',
      pantsColor: '#e6d7b9',
      skinColor: '#e0a988',
      hairColor: '#2b1d16',
      hasShades: true,
      castShadow: true
    });
    this.glbCtrl = glbPlayer ? glbPlayer.glbCtrl : null;
    this.mesh = glbPlayer ? glbPlayer.root : rigObj.root;
    this.parts = rigObj ? rigObj.parts : {
      rig: this.mesh,
      torso: this.mesh,
      rightArm: this.mesh,
      rightElbow: this.mesh,
      leftArm: this.mesh,
      leftElbow: this.mesh
    };
    scene.add(this.mesh);

    // 3rd-person held weapon props on right hand
    this.heldProps = {
      PISTOL: buildWeaponPropMesh('PISTOL'),
      M4: buildWeaponPropMesh('M4'),
      KATANA: buildWeaponPropMesh('KATANA'),
      CLAW: buildWeaponPropMesh('CLAW')
    };
    for (const prop of Object.values(this.heldProps)) {
      prop.position.set(0, -0.26, 0.04);
      prop.rotation.x = Math.PI * 0.5;
      prop.visible = false;
      this.parts.rightElbow.add(prop);
    }
    this.drinkGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.04, 0.14, 8),
      new THREE.MeshBasicMaterial({ color: '#2ce8f5', transparent: true, opacity: 0.85 })
    );
    this.drinkGlass.position.set(0, -0.26, 0.05);
    this.drinkGlass.visible = false;
    this.parts.rightElbow.add(this.drinkGlass);

    const startX = -343;
    const startZ = -443;
    const { body } = physicsWorld.createDynamicCapsule(startX, 1.5, startZ, 0.55, 0.35, 75);
    this.body = body;
    this.position = new THREE.Vector3(startX, 1.5, startZ);

    this.hp = 100;
    this.maxHp = 100;
    this.cash = 0;
    this.damageMultiplier = 1.0;
    this.susanooActive = false;
    this.speedBoostTimer = 0;
    this.drinkTimer = 0;
    this._onDrinkDone = null;
    this.onWasted = null;

    this.inInterior = false;
    this.inWater = false;
    this._swimRipple = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.72, 24),
      new THREE.MeshBasicMaterial({ color: '#bae6fd', transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    this._swimRipple.rotation.x = -Math.PI / 2;
    this._swimRipple.visible = false;
    scene.add(this._swimRipple);
    this.yaw = 0;
    this.cameraYaw = 0;
    this.cameraPitch = 0.24;
    this.cameraDist = 7.0;
    this.cameraMode = '3RD';
    this.isAimWeapon = false;

    this.inVehicle = null;
    this.inHelicopter = null;
    this.ridingRemote = null;
    this.keys = new Set();

    // Foot touch controls
    this.joy = { x: 0, y: 0 };
    this.touchSprint = false;
    this.touchJump = false;

    // Dedicated Driving touch controls
    this.driveInput = { accel: false, brake: false, nitro: false, left: false, right: false };
    this.heliInput = { throttle: 0, moveX: 0, moveY: 0 };

    this.horizSpeed = 0;
    this.isSprinting = false;
    this.walkPhase = 0;
    this.punchTimer = 0;
    this.attackCooldown = 0;
    this.shootPoseTimer = 0;
    this._meleeHitPending = false;
    this._pendingWeaponSpec = null;

    this.onMeleeHit = null; // (origin, fwdDir, spec)
    this.onShootHit = null; // (rayOrigin, rayDir, spec)
    this.onClawShoot = null; // (rayOrigin, rayDir, spec)

    this.grapple = null;
    const ropeGeo = new THREE.CylinderGeometry(0.03, 0.03, 1, 5);
    ropeGeo.rotateX(Math.PI * 0.5);
    const ropeMat = new THREE.MeshBasicMaterial({ color: '#2ce8f5' });
    this._ropeMesh = new THREE.Mesh(ropeGeo, ropeMat);
    this._ropeMesh.visible = false;
    scene.add(this._ropeMesh);

    this._jumpCooldown = 0;
    this._isDragging = false;
    this._lastMouse = { x: 0, y: 0 };
    this._camTouchId = null;
    this._lastTouch = { x: 0, y: 0 };
  }

  setEquippedWeapon(weaponId) {
    for (const [id, prop] of Object.entries(this.heldProps)) {
      prop.visible = id === weaponId;
    }
    this.isAimWeapon = weaponId === 'PISTOL' || weaponId === 'M4' || weaponId === 'CLAW';
  }

  addCash(amount) {
    this.cash += Math.max(0, Math.round(amount));
  }

  spendCash(amount) {
    if (this.cash < amount) return false;
    this.cash -= amount;
    return true;
  }

  startDrinkAnimation(onDone) {
    if (this.drinkTimer > 0) return false;
    this.drinkTimer = 2.2;
    this._onDrinkDone = onDone;
    this.drinkGlass.visible = true;
    return true;
  }

  takeDamage(amount, bypassVehicle = false) {
    if (!bypassVehicle && (this.inVehicle || this.inHelicopter || this.ridingRemote)) return;
    const finalDmg = amount >= 900 ? amount : amount * this.damageMultiplier;
    this.hp = Math.max(0, this.hp - finalDmg);
    if (this.hp <= 0 && this.onWasted) {
      this.onWasted();
    }
  }

  applyKnockback(kx, kz) {
    if (this.inVehicle || this.ridingRemote) return;
    const vel = this.body.linvel();
    this.body.setLinvel({ x: kx, y: Math.max(vel.y, 2.5), z: kz }, true);
  }

  respawn() {
    this.hp = this.maxHp;
    if (this.inVehicle || this.inHelicopter || this.ridingRemote) this.exitVehicle();
    this.body.setTranslation({ x: -343, y: 1.5, z: -443 }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }

  toggleCameraMode() {
    this.cameraMode = this.cameraMode === '3RD' ? '1ST' : '3RD';
    this.parts.headGroup.visible = this.cameraMode === '3RD';
    return this.cameraMode;
  }

  triggerAttack(weaponSystem, camera) {
    if (this.inVehicle || this.ridingRemote || this.attackCooldown > 0) return;
    const spec = weaponSystem.getSpec();
    if (!weaponSystem.canAttack()) return;

    this.attackCooldown = spec.cooldown;

    if (spec.id === 'FIST' || spec.id === 'KATANA') {
      this.punchTimer = 0.3;
      this._meleeHitPending = true;
      this._pendingWeaponSpec = spec;
      if (spec.id === 'KATANA') {
        weaponSystem.spawnKatanaFlair(this.position, this.yaw);
      }
    } else {
      // Ranged gun fire (PISTOL or M4)
      weaponSystem.consumeAmmo();
      this.shootPoseTimer = 0.25;
      const rayDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
      // Face aim direction horizontally
      this.yaw = Math.atan2(rayDir.x, rayDir.z);
      const rayOrigin =
        this.cameraMode === '1ST'
          ? camera.position.clone()
          : new THREE.Vector3(this.position.x, this.position.y + 1.45, this.position.z);

      if (spec.id === 'CLAW') {
        if (this.onClawShoot) this.onClawShoot(rayOrigin, rayDir, spec);
      } else if (this.onShootHit) {
        this.onShootHit(rayOrigin, rayDir, spec);
      }
    }
  }

  startGrapple(targetPoint) {
    this.grapple = { target: targetPoint.clone(), timer: 2.8 };
  }

  stopGrapple() {
    this.grapple = null;
    if (this._ropeMesh) this._ropeMesh.visible = false;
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
        const minP = this.isAimWeapon ? -1.35 : -0.35;
        const maxP = this.isAimWeapon ? 1.35 : 1.1;
        this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + e.movementY * 0.002, minP, maxP);
      } else if (this._isDragging) {
        const dx = e.clientX - this._lastMouse.x;
        const dy = e.clientY - this._lastMouse.y;
        this._lastMouse.x = e.clientX;
        this._lastMouse.y = e.clientY;
        this.cameraYaw -= dx * 0.005;
        const minP = this.isAimWeapon ? -1.35 : -0.35;
        const maxP = this.isAimWeapon ? 1.35 : 1.1;
        this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.004, minP, maxP);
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
            const minP = this.isAimWeapon ? -1.35 : -0.35;
            const maxP = this.isAimWeapon ? 1.35 : 1.1;
            this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.005, minP, maxP);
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

  enterHelicopter(heli) {
    this.stopGrapple();
    this.inVehicle = null;
    this.ridingRemote = null;
    this.inHelicopter = heli;
    heli.driver = this;
    this.mesh.visible = false;
    this.body.setEnabled(false);
    this.cameraYaw = heli.yaw + Math.PI;
  }

  enterVehicle(vehicle) {
    this.stopGrapple();
    this.ridingRemote = null;
    this.inVehicle = vehicle;
    this.mesh.visible = false;
    this.body.setEnabled(false);
    this.cameraYaw = vehicle.yaw + Math.PI;
  }

  enterRemotePassenger(remoteEntry) {
    this.inVehicle = null;
    this.ridingRemote = remoteEntry;
    this.mesh.visible = false;
    this.body.setEnabled(false);
    this.cameraYaw = remoteEntry.yaw + Math.PI;
  }

  exitVehicle() {
    if (this.inHelicopter) {
      const hp = this.inHelicopter.getPosition();
      this.inHelicopter.onDriverExit();
      this.inHelicopter = null;
      this.body.setEnabled(true);
      this.body.setTranslation({ x: hp.x + 2.6, y: hp.y + 0.4, z: hp.z }, true);
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.mesh.visible = true;
      return;
    }
    if (this.ridingRemote) {
      const rp = this.ridingRemote.pos;
      this.ridingRemote = null;
      this.body.setEnabled(true);
      this.body.setTranslation({ x: rp.x + 2.4, y: 1.5, z: rp.z }, true);
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.mesh.visible = true;
      return;
    }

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
    if (this.speedBoostTimer > 0) this.speedBoostTimer = Math.max(0, this.speedBoostTimer - dt);
    if (this.drinkTimer > 0) {
      this.drinkTimer -= dt;
      const p = 1 - Math.max(0, this.drinkTimer) / 2.2;
      const lift = p < 0.35 ? p / 0.35 : p < 0.72 ? 1 : (1 - p) / 0.28;
      this.parts.rightArm.rotation.x = -1.4 * lift;
      this.parts.rightElbow.rotation.x = -1.35 * lift;
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      const pos = this.body.translation();
      this.position.set(pos.x, pos.y - 0.9, pos.z);
      this.mesh.position.copy(this.position);
      this._updateFootCamera(camera);
      if (this.drinkTimer <= 0) {
        this.drinkGlass.visible = false;
        this.hp = this.maxHp;
        this.speedBoostTimer = 15.0;
        if (this._onDrinkDone) this._onDrinkDone();
        this._onDrinkDone = null;
      }
      return;
    }
    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.shootPoseTimer > 0) this.shootPoseTimer -= dt;

    if (this.ridingRemote) {
      if (!this.ridingRemote.inCar) {
        this.exitVehicle();
      } else {
        this.position.copy(this.ridingRemote.pos);
        this.yaw = this.ridingRemote.yaw;
        this.horizSpeed = Math.round(this.ridingRemote.speed || 0);
        this._updateChaseCamera(dt, camera, this.ridingRemote.pos, this.ridingRemote.yaw, this.horizSpeed);
        return;
      }
    }

    if (this.inHelicopter) {
      const hPos = this.inHelicopter.getPosition();
      this.position.copy(hPos);
      this.yaw = this.inHelicopter.yaw;
      this.horizSpeed = this.inHelicopter.speedKmh;
      this._updateChaseCamera(dt, camera, hPos, this.inHelicopter.yaw, this.inHelicopter.speedKmh, 13.5);
      return;
    }

    if (this.inVehicle) {
      const vPos = this.inVehicle.getPosition();
      this.position.copy(vPos);
      this.yaw = this.inVehicle.yaw;
      this.horizSpeed = this.inVehicle.speedKmh;
      this._updateChaseCamera(dt, camera, vPos, this.inVehicle.yaw, this.inVehicle.speedKmh);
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
    this.inWater = !this.inInterior && !this.inVehicle && !this.inHelicopter && !isLandOrBridge(this.position.x, this.position.z);
    const baseSpd = this.inWater ? (sprinting ? 6.8 : 4.8) : (sprinting ? 11.5 : 6.4);
    const maxSpeed = baseSpd * (this.speedBoostTimer > 0 ? 1.35 : 1.0);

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

    if (this.grapple) {
      this.grapple.timer -= dt;
      const handOrigin = new THREE.Vector3(pos.x, pos.y + 0.35, pos.z);
      const toTarget = new THREE.Vector3().subVectors(this.grapple.target, handOrigin);
      const dist = toTarget.length();
      if (dist < 3.4 || this.grapple.timer <= 0 || wantJump) {
        this.stopGrapple();
        if (wantJump) {
          this.body.setLinvel({ x: vx, y: 8.5, z: vz }, true);
          this._jumpCooldown = 0.45;
        }
      } else {
        const dir = toTarget.divideScalar(dist);
        const pullSpeed = 28;
        this.body.setLinvel(
          { x: dir.x * pullSpeed, y: dir.y * pullSpeed + 2.4, z: dir.z * pullSpeed },
          true
        );
        this.yaw = Math.atan2(dir.x, dir.z);
        this.shootPoseTimer = 0.12;
        this._ropeMesh.visible = true;
        this._ropeMesh.position.copy(handOrigin).lerp(this.grapple.target, 0.5);
        this._ropeMesh.scale.set(1, 1, dist);
        this._ropeMesh.lookAt(this.grapple.target);
      }
    } else {
      if (wantJump && this._jumpCooldown <= 0 && Math.abs(this.body.linvel().y) < 0.75 && (this.inInterior ? pos.y < 266.0 : pos.y < 1.25)) {
        vy = 8.2;
        this._jumpCooldown = 0.45;
      }
      this.body.setLinvel({ x: vx, y: vy, z: vz }, true);
    }

    if (!this.inInterior) {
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
    }

    const synced = this.body.translation();
    this.position.set(synced.x, synced.y - 0.9, synced.z);
    this.mesh.position.set(
      this.position.x,
      this.inWater ? this.position.y - 0.78 : this.position.y,
      this.position.z
    );
    this.mesh.rotation.y = this.yaw;

    if (this._swimRipple) {
      this._swimRipple.visible = this.inWater;
      if (this.inWater) {
        const pulse = 1.0 + Math.sin(performance.now() * 0.008) * 0.18;
        this._swimRipple.position.set(this.position.x, -0.16, this.position.z);
        this._swimRipple.scale.set(pulse, pulse, 1);
      }
    }

    this.horizSpeed = Math.hypot(vx, vz);
    if (this.inWater) {
      if (this.glbCtrl) modelLoader.updateCharacter(this.glbCtrl, dt, this.horizSpeed, sprinting, true);
      else animateHumanSwim(this.parts, dt, this.horizSpeed, sprinting, this);
    } else {
      if (this.glbCtrl) modelLoader.updateCharacter(this.glbCtrl, dt, this.horizSpeed, sprinting, false);
      else animateHumanWalk(this.parts, dt, this.horizSpeed, sprinting, this);
    }

    if (this.punchTimer > 0) {
      this.punchTimer -= dt;
      const progress = 1 - Math.max(0, this.punchTimer) / 0.3;
      const swing = Math.sin(progress * Math.PI);
      this.parts.rightArm.rotation.x = -swing * 1.85;
      this.parts.rightElbow.rotation.x = -0.35;
      this.parts.torso.rotation.y = swing * 0.42;

      if (this._meleeHitPending && progress >= 0.35) {
        this._meleeHitPending = false;
        if (this.onMeleeHit && this._pendingWeaponSpec) {
          const fwdDir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
          this.onMeleeHit(this.position, fwdDir, this._pendingWeaponSpec);
        }
      }
    } else if (this.shootPoseTimer > 0) {
      this.parts.rightArm.rotation.x = -1.5;
      this.parts.rightElbow.rotation.x = -0.08;
    } else {
      this.parts.torso.rotation.y = THREE.MathUtils.lerp(this.parts.torso.rotation.y, 0, Math.min(1, dt * 14));
    }

    this._updateFootCamera(camera);
  }

  _updateFootCamera(camera) {
    if (this.drinkTimer > 0) {
      const sideX = Math.cos(this.yaw) * 2.6;
      const sideZ = -Math.sin(this.yaw) * 2.6;
      camera.position.lerp(new THREE.Vector3(this.position.x + sideX, this.position.y + 1.5, this.position.z + sideZ), 0.2);
      camera.lookAt(this.position.x, this.position.y + 1.25, this.position.z);
      return;
    }

    const lookDir = new THREE.Vector3(
      -Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch),
      -Math.sin(this.cameraPitch),
      -Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch)
    );

    if (this.cameraMode === '1ST') {
      const eye = new THREE.Vector3(this.position.x, this.position.y + 1.62, this.position.z);
      camera.position.copy(eye);
      camera.lookAt(eye.clone().add(lookDir.multiplyScalar(12)));
      return;
    }

    if (this.isAimWeapon || this.susanooActive) {
      // Over-the-right-shoulder GTA aim camera: crosshair stays clear of the player body
      const rightX = Math.cos(this.cameraYaw);
      const rightZ = -Math.sin(this.cameraYaw);
      const shoulder = 0.88;
      const dist = 4.6;
      const pivotX = this.position.x + rightX * shoulder;
      const pivotY = this.position.y + 1.68;
      const pivotZ = this.position.z + rightZ * shoulder;

      const desiredAim = new THREE.Vector3(
        pivotX - lookDir.x * dist,
        Math.max(0.65, pivotY - lookDir.y * dist),
        pivotZ - lookDir.z * dist
      );
      const aimPivot = new THREE.Vector3(pivotX, pivotY, pivotZ);
      const aimRayDir = desiredAim.clone().sub(aimPivot);
      const aimLen = aimRayDir.length() || 1;
      aimRayDir.divideScalar(aimLen);
      const safeAimDist = this.physicsWorld.raycastDistance(aimPivot, aimRayDir, aimLen, this.body);
      const finalAim = aimPivot.addScaledVector(aimRayDir, safeAimDist);

      camera.position.lerp(finalAim, safeAimDist < aimLen ? 0.55 : 0.24);
      camera.lookAt(pivotX + lookDir.x * 26, pivotY + lookDir.y * 26, pivotZ + lookDir.z * 26);

      // Keep character facing aim direction when idle
      if (this.horizSpeed < 0.2 && !this.grapple) {
        const aimYaw = Math.atan2(lookDir.x, lookDir.z);
        let diff = aimYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * 0.2;
        this.mesh.rotation.y = this.yaw;
      }
      return;
    }

    const pitch = Math.max(0.05, this.cameraPitch);
    const horiz = Math.cos(pitch) * this.cameraDist;
    const vert = Math.sin(pitch) * this.cameraDist;
    const camPivot = new THREE.Vector3(this.position.x, this.position.y + 1.55, this.position.z);
    const desiredCam = new THREE.Vector3(
      this.position.x + Math.sin(this.cameraYaw) * horiz,
      Math.max(0.8, this.position.y + 1.8 + vert),
      this.position.z + Math.cos(this.cameraYaw) * horiz
    );
    const camRayDir = desiredCam.clone().sub(camPivot);
    const camLen = camRayDir.length() || 1;
    camRayDir.divideScalar(camLen);
    const safeCamDist = this.physicsWorld.raycastDistance(camPivot, camRayDir, camLen, this.body);
    const finalCam = camPivot.addScaledVector(camRayDir, safeCamDist);

    camera.position.lerp(finalCam, safeCamDist < camLen ? 0.55 : 0.18);
    camera.lookAt(this.position.x, this.position.y + 1.25, this.position.z);
  }

  _updateChaseCamera(dt, camera, vPos, vYaw, speedKmh, dist = 9.0) {
    if (this.cameraMode === '1ST') {
      const fwd = new THREE.Vector3(Math.sin(vYaw), 0, Math.cos(vYaw));
      const eye = new THREE.Vector3(vPos.x, vPos.y + 0.58, vPos.z).addScaledVector(fwd, 0.35);
      camera.position.copy(eye);
      camera.lookAt(eye.x + fwd.x * 16, eye.y - 0.14, eye.z + fwd.z * 16);
      return;
    }

    if (!this._isDragging && this._camTouchId === null && speedKmh > 4) {
      const targetCamYaw = vYaw + Math.PI;
      let diff = targetCamYaw - this.cameraYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.cameraYaw += diff * Math.min(1, dt * 3.2);
    }

    const pitch = Math.max(0.12, this.cameraPitch);
    const horiz = Math.cos(pitch) * dist;
    const vert = Math.sin(pitch) * dist;
    const chasePivot = new THREE.Vector3(vPos.x, vPos.y + 1.35, vPos.z);
    const desiredChase = new THREE.Vector3(
      vPos.x + Math.sin(this.cameraYaw) * horiz,
      Math.max(1.2, vPos.y + 2.3 + vert),
      vPos.z + Math.cos(this.cameraYaw) * horiz
    );
    const chaseDir = desiredChase.clone().sub(chasePivot);
    const chaseLen = chaseDir.length() || 1;
    chaseDir.divideScalar(chaseLen);
    const excludeVehicleBody = this.inVehicle ? this.inVehicle.body : this.body;
    const safeChaseDist = this.physicsWorld.raycastDistance(chasePivot, chaseDir, chaseLen, excludeVehicleBody);
    const finalChase = chasePivot.addScaledVector(chaseDir, safeChaseDist);

    camera.position.lerp(finalChase, safeChaseDist < chaseLen ? 0.55 : 0.22);
    camera.lookAt(vPos.x, vPos.y + 1.05, vPos.z);
  }

  dispose() {
    this.physicsWorld.removeBody(this.body);
  }
}
