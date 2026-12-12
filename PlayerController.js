import * as THREE from 'three';

export class PlayerController {
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;

    this.mesh = this._createPlayerMesh();
    scene.add(this.mesh);

    // Spawn on road intersection near downtown/beach transition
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
    this._jumpCooldown = 0;
    this._isDragging = false;
    this._lastMouse = { x: 0, y: 0 };
  }

  _createPlayerMesh() {
    const group = new THREE.Group();

    const castAll = (m) => {
      m.castShadow = true; // Player ONLY casts real-time directional shadow
      return m;
    };

    // Vice City protagonist: teal Hawaiian shirt, cream chinos, sunglasses
    const legs = castAll(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.8, 0.3),
        new THREE.MeshStandardMaterial({ color: '#e6d7b9', roughness: 0.85 })
      )
    );
    legs.position.y = 0.4;
    group.add(legs);

    const torso = castAll(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.54, 0.68, 0.34),
        new THREE.MeshStandardMaterial({ color: '#1ec8c8', roughness: 0.7 })
      )
    );
    torso.position.y = 1.14;
    group.add(torso);

    const head = castAll(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.34, 0.34),
        new THREE.MeshStandardMaterial({ color: '#e0a988', roughness: 0.75 })
      )
    );
    head.position.y = 1.68;
    group.add(head);

    const shades = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.09, 0.08),
      new THREE.MeshStandardMaterial({ color: '#111118', metalness: 0.8, roughness: 0.2 })
    );
    shades.position.set(0, 1.71, 0.16);
    group.add(shades);

    return group;
  }

  bindInput(domElement) {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    domElement.addEventListener('mousedown', (e) => {
      this._isDragging = true;
      this._lastMouse.x = e.clientX;
      this._lastMouse.y = e.clientY;
    });
    window.addEventListener('mouseup', () => {
      this._isDragging = false;
    });
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === domElement) {
        this.cameraYaw -= e.movementX * 0.0025;
        this.cameraPitch = THREE.MathUtils.clamp(
          this.cameraPitch + e.movementY * 0.002,
          0.12,
          1.1
        );
      } else if (this._isDragging) {
        const dx = e.clientX - this._lastMouse.x;
        const dy = e.clientY - this._lastMouse.y;
        this._lastMouse.x = e.clientX;
        this._lastMouse.y = e.clientY;
        this.cameraYaw -= dx * 0.005;
        this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.004, 0.12, 1.1);
      }
    });
  }

  enterVehicle(vehicle) {
    this.inVehicle = vehicle;
    this.mesh.visible = false;
    // Park player rigid body far below or disable collision while seated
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

    if (this.inVehicle) {
      const vPos = this.inVehicle.getPosition();
      this.position.copy(vPos);
      this._updateChaseCamera(camera, vPos, 9.2, 2.8);
      return;
    }

    const fwd =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const strafe =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);

    const speed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 11.5 : 6.4;

    const sin = Math.sin(this.cameraYaw);
    const cos = Math.cos(this.cameraYaw);
    let vx = (-sin * fwd + cos * strafe);
    let vz = (-cos * fwd - sin * strafe);
    const len = Math.hypot(vx, vz);

    const curVel = this.body.linvel();
    let vy = curVel.y;

    if (len > 0.01) {
      vx = (vx / len) * speed;
      vz = (vz / len) * speed;
      const targetYaw = Math.atan2(vx, vz);
      // Smoothly turn character toward movement direction
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 12);
    } else {
      vx = 0;
      vz = 0;
    }

    const pos = this.body.translation();
    if (this.keys.has('Space') && this._jumpCooldown <= 0 && pos.y < 1.25) {
      vy = 8.2;
      this._jumpCooldown = 0.45;
    }

    this.body.setLinvel({ x: vx, y: vy, z: vz }, true);

    // Sync mesh to Rapier capsule center (capsule center is ~0.9m above feet)
    this.position.set(pos.x, pos.y - 0.9, pos.z);
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.yaw;

    this._updateChaseCamera(camera, this.position, this.cameraDist, 1.8);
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
