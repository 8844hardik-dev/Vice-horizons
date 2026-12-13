import * as THREE from 'three';
import { WORLD_CONFIG } from './worldConfig.js';
import { MILITARY_BASE } from './MilitaryBase.js';

export function buildHelicopterMesh() {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#2e3a2f', metalness: 0.45, roughness: 0.5 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.7, roughness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0c4a6e',
    emissiveIntensity: 0.35,
    metalness: 0.9,
    roughness: 0.12
  });
  const podMat = new THREE.MeshStandardMaterial({ color: '#ff2a55', metalness: 0.5, roughness: 0.4 });

  const visual = new THREE.Group();
  group.add(visual);

  // Main armored fuselage
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.35, 3.8), bodyMat);
  hull.position.set(0, 1.15, 0);
  hull.castShadow = true;
  visual.add(hull);

  // Sloped cockpit canopy
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 1.65), glassMat);
  canopy.position.set(0, 1.32, 1.65);
  canopy.rotation.x = 0.32;
  visual.add(canopy);

  // Nose cone
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.1, 6), trimMat);
  nose.rotation.x = Math.PI * 0.5;
  nose.position.set(0, 0.95, 2.45);
  visual.add(nose);

  // Tail boom & vertical fin
  const tailBoom = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 3.4), bodyMat);
  tailBoom.position.set(0, 1.25, -3.4);
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.25, 0.9), trimMat);
  tailFin.position.set(0, 1.78, -4.85);
  tailFin.rotation.x = -0.22;
  visual.add(tailBoom, tailFin);

  // Landing skids
  for (const sx of [-0.95, 0.95]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 6), trimMat);
    skid.rotation.x = Math.PI * 0.5;
    skid.position.set(sx, 0.08, 0.2);
    const strutF = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.75, 5), trimMat);
    strutF.position.set(sx * 0.82, 0.42, 1.0);
    strutF.rotation.z = sx > 0 ? 0.32 : -0.32;
    const strutB = strutF.clone();
    strutB.position.z = -0.8;
    visual.add(skid, strutF, strutB);
  }

  // Twin side Missile Pods
  for (const sx of [-1.22, 1.22]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.14, 0.75), trimMat);
    wing.position.set(sx * 0.85, 1.05, 0.1);
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.35, 8), podMat);
    pod.rotation.x = Math.PI * 0.5;
    pod.position.set(sx, 0.95, 0.2);
    visual.add(wing, pod);
  }

  // Main Rotor Hub + 4 Blades
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 2.05, 0);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.45, 8), trimMat);
  mainRotor.add(mast);
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.04, 0.28), trimMat);
  blade1.position.y = 0.2;
  const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 7.2), trimMat);
  blade2.position.y = 0.2;
  mainRotor.add(blade1, blade2);
  visual.add(mainRotor);

  // Tail Rotor
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.24, 1.85, -4.95);
  const tBlade1 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.15, 0.14), trimMat);
  const tBlade2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 1.15), trimMat);
  tailRotor.add(tBlade1, tBlade2);
  visual.add(tailRotor);

  return { group, visual, mainRotor, tailRotor };
}

/**
 * 1-Seater Attack Helicopter spawning at Fort Vice Military Base Helipad.
 * Features rotor spin-up, pitch/roll tilt, rooftop landing, 3-min despawn,
 * 10m-radius missiles, and Bazooka cop rockets.
 */
export class Helicopter {
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.driver = null;
    this.yaw = -Math.PI * 0.5; // Facing West toward bridge/city
    this.rotorSpin = 0;
    this.speedKmh = 0;
    this.missileCooldown = 0;
    this.despawnTimer = 0;
    this.bazookaCooldown = 2.2;

    this.hp = 4;
    this.maxHp = 4;
    this.smokeTimer = 0;
    this.smokes = [];
    this.missiles = [];
    this.bazookas = [];
    this.explosions = [];
    this.onExplode = null; // (pos, radius)
    this.onHitPlayer = null; // (damage)

    const built = buildHelicopterMesh();
    this.mesh = built.group;
    this.visual = built.visual;
    this.mainRotor = built.mainRotor;
    this.tailRotor = built.tailRotor;
    scene.add(this.mesh);

    const { body } = physicsWorld.createVehicleBody(
      MILITARY_BASE.helipadX,
      1.3,
      MILITARY_BASE.helipadZ,
      1.55,
      1.0,
      2.6
    );
    body.lockRotations();
    this.body = body;
  }

  getPosition() {
    const p = this.body.translation();
    return new THREE.Vector3(p.x, p.y, p.z);
  }

  respawnAtBase() {
    this.driver = null;
    this.hp = this.maxHp;
    this.despawnTimer = 0;
    this.rotorSpin = 0;
    this.yaw = -Math.PI * 0.5;
    this.body.setGravityScale(1, true);
    this.body.setTranslation({ x: MILITARY_BASE.helipadX, y: 1.3, z: MILITARY_BASE.helipadZ }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.visual.rotation.set(0, 0, 0);
  }

  takeMissileHit() {
    this.hp = Math.max(0, this.hp - 1);
    const p = this.getPosition();
    this._spawnExplosion(p, this.hp <= 0 ? 11 : 4.5);
    return this.hp <= 0;
  }

  _spawnSmoke(pos) {
    const geo = new THREE.SphereGeometry(0.45, 7, 6);
    const mat = new THREE.MeshBasicMaterial({ color: '#1f2937', transparent: true, opacity: 0.72 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x + (Math.random() - 0.5) * 0.6, pos.y + 1.1, pos.z + (Math.random() - 0.5) * 0.6);
    this.scene.add(mesh);
    this.smokes.push({ mesh, geo, mat, life: 0.9, maxLife: 0.9 });
  }

  onDriverExit() {
    this.driver = null;
    const p = this.getPosition();
    const distFromPad = Math.hypot(p.x - MILITARY_BASE.helipadX, p.z - MILITARY_BASE.helipadZ);
    if (distFromPad > 22) {
      this.despawnTimer = 180; // 3 minutes despawn timer
    }
  }

  fireMissile(camera) {
    if (!this.driver || this.missileCooldown > 0) return;
    this.missileCooldown = 0.55;

    const pos = this.getPosition();
    const fwd = new THREE.Vector3(Math.sin(this.yaw), -0.18, Math.cos(this.yaw)).normalize();
    if (camera) {
      const camDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
      fwd.lerp(camDir, 0.55).normalize();
    }

    const start = pos.clone().addScaledVector(fwd, 3.0);
    start.y += 0.2;

    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.9, 6),
      new THREE.MeshBasicMaterial({ color: '#ffd166' })
    );
    mesh.geometry.rotateX(Math.PI * 0.5);
    mesh.position.copy(start);
    mesh.lookAt(start.clone().add(fwd));
    this.scene.add(mesh);

    this.missiles.push({ mesh, pos: start, vel: fwd.multiplyScalar(68), life: 2.2 });
  }

  _spawnExplosion(pos, radius = 10) {
    const geo = new THREE.SphereGeometry(1, 14, 10);
    const mat = new THREE.MeshBasicMaterial({
      color: '#ff5400',
      transparent: true,
      opacity: 0.92
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.explosions.push({ mesh, geo, mat, life: 0.45, maxLife: 0.45, maxR: radius });

    if (this.onExplode) this.onExplode(pos, radius);
  }

  spawnBazookaAtHeli(heliPos) {
    const ang = Math.random() * Math.PI * 2;
    const from = new THREE.Vector3(
      heliPos.x + Math.cos(ang) * 36,
      1.6,
      heliPos.z + Math.sin(ang) * 36
    );
    const dir = new THREE.Vector3().subVectors(heliPos, from).normalize();
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 8, 6),
      new THREE.MeshBasicMaterial({ color: '#ff2a55' })
    );
    mesh.position.copy(from);
    this.scene.add(mesh);
    this.bazookas.push({ mesh, pos: from, vel: dir.multiplyScalar(30), life: 2.6 });
  }

  update(dt, keys, heliInput, wantedLevel, chunkStreamer) {
    if (this.missileCooldown > 0) this.missileCooldown -= dt;

    // 3-minute despawn countdown when abandoned away from base
    if (!this.driver && this.despawnTimer > 0) {
      this.despawnTimer -= dt;
      if (this.despawnTimer <= 0) {
        this.respawnAtBase();
      }
    }

    const vel = this.body.linvel();
    const pos = this.body.translation();

    if (this.driver) {
      this.despawnTimer = 0;
      this.rotorSpin = Math.min(1, this.rotorSpin + dt * 1.6);

      const keyUp = (keys.has('Space') ? 1 : 0) - (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0);
      const keyFwd = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const keyTurn = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);

      const throttle = THREE.MathUtils.clamp(heliInput.throttle + keyUp, -1, 1);
      const fwdInput = THREE.MathUtils.clamp(-heliInput.moveY + keyFwd, -1, 1);
      const turnInput = THREE.MathUtils.clamp(-heliInput.moveX + keyTurn, -1, 1);

      this.yaw += turnInput * 2.1 * dt;
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);

      const airborne = this.rotorSpin > 0.4;
      this.body.setGravityScale(airborne ? 0 : 1, true);

      const targetVx = fwdX * fwdInput * 30;
      const targetVz = fwdZ * fwdInput * 30;
      let targetVy = airborne ? throttle * 16 : vel.y;
      // After 2 missile hits (hp <= 2), damaged chopper slowly loses altitude
      if (airborne && this.hp <= 2 && throttle <= 0) {
        targetVy = Math.min(targetVy, -3.5);
      }

      const nvx = THREE.MathUtils.lerp(vel.x, targetVx, Math.min(1, dt * 4.5));
      const nvz = THREE.MathUtils.lerp(vel.z, targetVz, Math.min(1, dt * 4.5));
      const nvy = airborne ? THREE.MathUtils.lerp(vel.y, targetVy, Math.min(1, dt * 8)) : vel.y;

      this.body.setLinvel({ x: nvx, y: nvy, z: nvz }, true);
      this.speedKmh = Math.round(Math.hypot(nvx, nvz) * 3.6);

      // Realistic fuselage pitch & roll tilt
      this.visual.rotation.x = THREE.MathUtils.lerp(this.visual.rotation.x, fwdInput * 0.24, Math.min(1, dt * 6));
      this.visual.rotation.z = THREE.MathUtils.lerp(this.visual.rotation.z, -turnInput * 0.28, Math.min(1, dt * 6));

      // Bazooka Cops shoot rockets when wantedLevel > 0
      if (wantedLevel > 0) {
        this.bazookaCooldown -= dt;
        if (this.bazookaCooldown <= 0) {
          this.bazookaCooldown = 2.6;
          this.spawnBazookaAtHeli(new THREE.Vector3(pos.x, pos.y, pos.z));
        }
      }
    } else {
      this.body.setGravityScale(1, true);
      this.rotorSpin = Math.max(0, this.rotorSpin - dt * 0.7);
      this.speedKmh = 0;
      this.body.setLinvel({ x: vel.x * 0.85, y: vel.y, z: vel.z * 0.85 }, true);
      this.visual.rotation.x = THREE.MathUtils.lerp(this.visual.rotation.x, 0, Math.min(1, dt * 6));
      this.visual.rotation.z = THREE.MathUtils.lerp(this.visual.rotation.z, 0, Math.min(1, dt * 6));
    }

    // Clamp altitude & world border
    const lim = WORLD_CONFIG.BORDER_LIMIT - 6;
    if (Math.abs(pos.x) > lim || Math.abs(pos.z) > lim || pos.y > 160) {
      this.body.setTranslation(
        {
          x: THREE.MathUtils.clamp(pos.x, -lim, lim),
          y: Math.min(pos.y, 160),
          z: THREE.MathUtils.clamp(pos.z, -lim, lim)
        },
        true
      );
    }

    const synced = this.body.translation();
    this.mesh.position.set(synced.x, synced.y - 1.0, synced.z);
    this.mesh.rotation.y = this.yaw;

    this.mainRotor.rotation.y += dt * 26 * this.rotorSpin;
    this.tailRotor.rotation.x += dt * 32 * this.rotorSpin;

    // Update Player Missiles (10m blast radius)
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.life -= dt;
      m.pos.addScaledVector(m.vel, dt);
      m.mesh.position.copy(m.pos);

      let hitBuilding = false;
      if (chunkStreamer) {
        for (const chunk of chunkStreamer.activeChunks.values()) {
          for (const b of chunk.buildingBoxes || []) {
            if (
              m.pos.y <= b.h &&
              Math.abs(m.pos.x - b.x) <= b.w * 0.5 &&
              Math.abs(m.pos.z - b.z) <= b.d * 0.5
            ) {
              hitBuilding = true;
              break;
            }
          }
          if (hitBuilding) break;
        }
      }

      if (m.pos.y <= 0.5 || m.life <= 0 || hitBuilding) {
        const expPos = m.pos.clone();
        expPos.y = Math.max(0.5, expPos.y);
        this.scene.remove(m.mesh);
        m.mesh.geometry.dispose();
        m.mesh.material.dispose();
        this.missiles.splice(i, 1);
        this._spawnExplosion(expPos, 10);
      }
    }

    // Update Bazooka Cop Rockets
    for (let i = this.bazookas.length - 1; i >= 0; i--) {
      const b = this.bazookas[i];
      b.life -= dt;
      b.pos.addScaledVector(b.vel, dt);
      b.mesh.position.copy(b.pos);

      const distToHeli = Math.hypot(b.pos.x - synced.x, b.pos.y - synced.y, b.pos.z - synced.z);
      if (distToHeli < 3.0) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mesh.material.dispose();
        this.bazookas.splice(i, 1);
        this._spawnExplosion(b.pos.clone(), 4);
        if (this.driver && this.onHitPlayer) this.onHitPlayer(18);
      } else if (b.pos.y <= 0.4 || b.life <= 0) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mesh.material.dispose();
        this.bazookas.splice(i, 1);
      }
    }

    // Damaged smoke trail when hp <= 2
    if (this.hp <= 2 && this.hp > 0) {
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = 0.16;
        this._spawnSmoke(synced);
      }
    }
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const sm = this.smokes[i];
      sm.life -= dt;
      if (sm.life <= 0) {
        this.scene.remove(sm.mesh);
        sm.geo.dispose();
        sm.mat.dispose();
        this.smokes.splice(i, 1);
        continue;
      }
      const p = 1 - sm.life / sm.maxLife;
      sm.mesh.position.y += dt * 3.2;
      sm.mesh.scale.setScalar(1 + p * 2.2);
      sm.mat.opacity = 0.72 * (1 - p);
    }

    // Update Explosions
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.life -= dt;
      if (ex.life <= 0) {
        this.scene.remove(ex.mesh);
        ex.geo.dispose();
        ex.mat.dispose();
        this.explosions.splice(i, 1);
        continue;
      }
      const p = 1 - ex.life / ex.maxLife;
      const s = 1 + p * (ex.maxR - 1);
      ex.mesh.scale.set(s, s, s);
      ex.mat.opacity = 1 - p;
    }
  }
}
