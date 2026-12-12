import * as THREE from 'three';

export class PlayerController {
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;

    this.parts = {};
    this.mesh = this._createPlayerMesh();
    scene.add(this.mesh);

    const startX = -43;
    const startZ = -43;
    const { body } = physicsWorld.createDynamicCapsule(startX, 1.5, startZ, 0.55, 0.35, 75);
    this.body = body;
    this.position = new THREE.Vector3(startX, 1.5, startZ);

    this.yaw = 0;
    this.cameraYaw = 0;
    this.cameraPitch = 0.34;
    this.cameraDist = 7.2;

    this.inVehicle = null;
    this.keys = new Set();

    // Virtual joystick & touch buttons state
    this.joy = { x: 0, y: 0 };
    this.touchSprint = false;
    this.touchJump = false;

    // Animation state
    this.walkPhase = 0;
    this.punchTimer = 0;
    this.punchCooldown = 0;
    this._punchHitPending = false;
    this.onPunchHit = null; // callback(origin, forwardDir)

    this._jumpCooldown = 0;
    this._isDragging = false;
    this._lastMouse = { x: 0, y: 0 };
    this._camTouchId = null;
    this._lastTouch = { x: 0, y: 0 };
  }

  _createPlayerMesh() {
    const root = new THREE.Group();
    const rig = new THREE.Group();
    root.add(rig);
    this.parts.rig = rig;

    const cast = (m) => {
      m.castShadow = true; // Player ONLY casts real-time directional shadow
      return m;
    };

    const skinMat = new THREE.MeshStandardMaterial({ color: '#e0a988', roughness: 0.75 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: '#1ec8c8', roughness: 0.7 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#e6d7b9', roughness: 0.85 });

    // Torso
    const torso = cast(new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.66, 0.32), shirtMat));
    torso.position.y = 1.12;
    rig.add(torso);
    this.parts.torso = torso;

    // Head + Sunglasses
    const head = cast(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), skinMat));
    head.position.y = 1.66;
    rig.add(head);
    this.parts.head = head;

    const shades = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.09, 0.08),
      new THREE.MeshStandardMaterial({ color: '#111118', metalness: 0.8, roughness: 0.2 })
    );
    shades.position.set(0, 1.69, 0.16);
    rig.add(shades);

    // Articulated Arms (pivoting at shoulders)
    const armGeo = new THREE.BoxGeometry(0.18, 0.58, 0.18);
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.36, 1.4, 0);
    const leftArm = cast(new THREE.Mesh(armGeo, skinMat));
    leftArm.position.y = -0.26;
    leftArmPivot.add(leftArm);
    rig.add(leftArmPivot);
    this.parts.leftArm = leftArmPivot;

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.36, 1.4, 0);
    const rightArm = cast(new THREE.Mesh(armGeo, skinMat));
    rightArm.position.y = -0.26;
    rightArmPivot.add(rightArm);
    rig.add(rightArmPivot);
    this.parts.rightArm = rightArmPivot;

    // Articulated Legs (pivoting at hips)
    const legGeo = new THREE.BoxGeometry(0.21, 0.78, 0.24);
    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.14, 0.78, 0);
    const leftLeg = cast(new THREE.Mesh(legGeo, pantsMat));
    leftLeg.position.y = -0.39;
    leftLegPivot.add(leftLeg);
    rig.add(leftLegPivot);
    this.parts.leftLeg = leftLegPivot;

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.14, 0.78, 0);
    const rightLeg = cast(new THREE.Mesh(legGeo, pantsMat));
    rightLeg.position.y = -0.39;
    rightLegPivot.add(rightLeg);
    rig.add(rightLegPivot);
    this.parts.rightLeg = rightLegPivot;

    return root;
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

    // Mouse camera drag & left-click punch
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
        this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + e.movementY * 0.002, 0.12, 1.1);
      } else if (this._isDragging) {
        const dx = e.clientX - this._lastMouse.x;
        const dy = e.clientY - this._lastMouse.y;
        this._lastMouse.x = e.clientX;
        this._lastMouse.y = e.clientY;
        this.cameraYaw -= dx * 0.005;
        this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.004, 0.12, 1.1);
      }
    });

    // Touch camera orbit on canvas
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
            this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.005, 0.12, 1.1);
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
      this._updateChaseCamera(camera, vPos, 9.2, 2.8);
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

    this.position.set(pos.x, pos.y - 0.9, pos.z);
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.yaw;

    this._animateCharacter(dt, Math.hypot(vx, vz), sprinting);
    this._updateChaseCamera(camera, this.position, this.cameraDist, 1.8);
  }

  _animateCharacter(dt, horizSpeed, sprinting) {
    const { leftLeg, rightLeg, leftArm, rightArm, torso, rig } = this.parts;

    if (horizSpeed > 0.35) {
      const freq = sprinting ? 13.5 : 9.5;
      this.walkPhase += dt * freq;
      const amp = sprinting ? 0.78 : 0.54;
      const s = Math.sin(this.walkPhase);

      leftLeg.rotation.x = s * amp;
      rightLeg.rotation.x = -s * amp;
      leftArm.rotation.x = -s * amp * 0.85;
      if (this.punchTimer <= 0) {
        rightArm.rotation.x = s * amp * 0.85;
      }
      rig.position.y = Math.abs(Math.cos(this.walkPhase)) * 0.06;
    } else {
      const damp = Math.min(1, dt * 12);
      leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, 0, damp);
      rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0, damp);
      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, 0, damp);
      if (this.punchTimer <= 0) {
        rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, 0, damp);
      }
      rig.position.y = THREE.MathUtils.lerp(rig.position.y, 0, damp);
    }

    // Punch swing animation + hit detection at peak
    if (this.punchTimer > 0) {
      this.punchTimer -= dt;
      const progress = 1 - Math.max(0, this.punchTimer) / 0.3;
      const swing = Math.sin(progress * Math.PI);
      rightArm.rotation.x = -swing * 1.75;
      torso.rotation.y = swing * 0.38;

      if (this._punchHitPending && progress >= 0.35) {
        this._punchHitPending = false;
        if (this.onPunchHit) {
          const fwdDir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
          this.onPunchHit(this.position, fwdDir);
        }
      }
    } else {
      torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, 0, Math.min(1, dt * 14));
    }
  }

  _updateChaseCamera(camera, targetPos, dist, heightOffset) {
    const horiz = Math.cos(this.cameraPitch) * dist;
    const vert = Math.sin(this.cameraPitch) * dist;
    const cx = targetPos.x + Math.sin(this.cameraYaw) * horiz;
    const cz = targetPos.z + Math.cos(this.cameraYaw) * horiz;
    const cy = Math.max(0.8, targetPos.y + heightOffset + vert);

    camera.position.lerp(new THREE.Vector3(cx, cy, cz), 0.18);
    camera.lookAt(targetPos.x, targetPos.y + heightOffset * 0.7, targetPos.z);
  }

  dispose() {
    this.physicsWorld.removeBody(this.body);
  }
}
