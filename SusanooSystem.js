import * as THREE from 'three';
import { createHumanRig, animateHumanWalk } from './HumanRig.js';
import { buildWeaponPropMesh } from './WeaponSystem.js';

export function buildSusanooMesh() {
  const group = new THREE.Group();

  const auraMat = new THREE.MeshBasicMaterial({
    color: '#9333ea',
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: '#c084fc',
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#fde047' });

  // Ground Chakra Ring
  const groundRing = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.35, 28), coreMat);
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = 0.08;
  group.add(groundRing);

  // Ribcage Arches (3 stacked translucent purple ribs)
  for (let i = 0; i < 3; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(1.18 - i * 0.1, 0.11, 6, 16), auraMat);
    rib.rotation.x = Math.PI * 0.5;
    rib.position.y = 1.05 + i * 0.48;
    group.add(rib);
  }

  // Spine + Armored Chest
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.2, 0.45), auraMat);
  spine.position.set(0, 1.85, -0.85);
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.85, 1.4, 8), auraMat);
  chest.position.set(0, 2.1, 0);
  group.add(spine, chest);

  // Broad Samurai Shoulders
  for (const sx of [-1.45, 1.45]) {
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.65, 1.1), coreMat);
    pauldron.position.set(sx, 2.65, 0);
    pauldron.rotation.z = sx > 0 ? -0.25 : 0.25;
    group.add(pauldron);
  }

  // Horned Tengu Head / Mask
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 8), auraMat);
  head.position.set(0, 3.25, 0.15);
  const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.75, 5), coreMat);
  hornL.position.set(-0.38, 3.85, 0.25);
  hornL.rotation.z = 0.35;
  const hornR = hornL.clone();
  hornR.position.x = 0.38;
  hornR.rotation.z = -0.35;
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.08), eyeMat);
  eyeL.position.set(-0.2, 3.3, 0.72);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.2;
  group.add(head, hornL, hornR, eyeL, eyeR);

  // Giant Right Susanoo Blade Arm Pivot (for authentic sweeping slash)
  const armPivot = new THREE.Group();
  armPivot.position.set(1.55, 2.55, 0);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.65, 0.45), auraMat);
  arm.position.set(0, -0.7, 0.4);
  arm.rotation.x = -0.6;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.35, 3.4), coreMat);
  blade.position.set(0, -1.0, 2.3);
  armPivot.add(arm, blade);
  group.add(armPivot);

  // Left Guard Arm
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.55, 0.45), auraMat);
  leftArm.position.set(-1.55, 1.9, 0.35);
  leftArm.rotation.x = -0.5;
  group.add(leftArm);

  return { group, groundRing, armPivot };
}

/**
 * Manages Sasuke's Susanoo Ultimate (30s duration, 90% dmg reduction,
 * 15m car destruction & launch, 50m crosshair slash, 20m purple shockwave)
 * + 3-Wave Syndicate Raid Mission (Susanoo stays active until wave ends).
 */
export class SusanooSystem {
  constructor(scene) {
    this.scene = scene;
    this.unlocked = false;
    this.active = false;
    this.activeTimer = 0;
    this.cooldownTimer = 0;
    this.baseCooldown = 35;
    this.shockwaveCooldown = 0;
    this.slashCooldown = 0;
    this._slashAnimTimer = 0;

    // Mission State
    this.missionActive = false;
    this.missionWave = 0;
    this.missionEnemies = [];

    this.effects = [];
    this.slashes = [];

    const built = buildSusanooMesh();
    this.mesh = built.group;
    this.groundRing = built.groundRing;
    this.armPivot = built.armPivot;
    this.mesh.visible = false;
    scene.add(this.mesh);

    this.onMissionComplete = null;
    this.onEnemyShoot = null;
    this.onHitPlayer = null;
  }

  activate(playerPos, vehicles, npcs, sound) {
    if (this.active) return false;
    if (!this.unlocked && !this.missionActive) return false;
    if (this.cooldownTimer > 0 && !this.missionActive) return false;

    this.active = true;
    this.activeTimer = 30.0;
    this.mesh.visible = true;
    if (sound) sound.playSusanooActivate();

    // 15m activation aura launch
    this._applyRadialBlast(playerPos, 15, vehicles, npcs);
    return true;
  }

  deactivate() {
    this.active = false;
    this.mesh.visible = false;
    this.cooldownTimer = this.baseCooldown;
  }

  startMission(playerPos, sound) {
    if (this.missionActive) return false;
    this.missionActive = true;
    this.missionWave = 1;
    this.cooldownTimer = 0;
    this.active = true;
    this.activeTimer = 30.0;
    this.mesh.visible = true;
    if (sound) sound.playSusanooActivate();
    this._spawnWave(playerPos, 5);
    return true;
  }

  _spawnWave(playerPos, count) {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const sx = playerPos.x + Math.cos(ang) * 26;
      const sz = playerPos.z + Math.sin(ang) * 26;
      const rig = createHumanRig({ shirtColor: '#7f1d1d', pantsColor: '#111827', hasShades: true });
      const gun = buildWeaponPropMesh('M4');
      gun.position.set(0, -0.26, 0.04);
      gun.rotation.x = Math.PI * 0.5;
      rig.parts.rightElbow.add(gun);
      rig.root.position.set(sx, 0, sz);
      this.scene.add(rig.root);
      this.missionEnemies.push({
        mesh: rig.root,
        parts: rig.parts,
        hp: 100,
        dead: false,
        walkPhase: 0,
        shootCooldown: 1.0 + Math.random()
      });
    }
  }

  _applyRadialBlast(center, radius, vehicles, npcs) {
    const r2 = radius * radius;
    if (vehicles) {
      for (const v of vehicles) {
        if (v.driver) continue;
        const vp = v.getPosition();
        const dx = vp.x - center.x;
        const dz = vp.z - center.z;
        const d2 = dx * dx + dz * dz;
        if (d2 <= r2) {
          const d = Math.sqrt(d2) || 1;
          v.body.setLinvel({ x: (dx / d) * 26, y: 15, z: (dz / d) * 26 }, true);
          v.hasTrafficDriver = false;
        }
      }
    }
    if (npcs) {
      for (const npc of npcs) {
        if (npc.dead) continue;
        const dx = npc.mesh.position.x - center.x;
        const dz = npc.mesh.position.z - center.z;
        const d2 = dx * dx + dz * dz;
        if (d2 <= r2) {
          const d = Math.sqrt(d2) || 1;
          npc.knockVel.set((dx / d) * 24, 0, (dz / d) * 24);
          npc.vy = 11;
          npc.hp = 0;
          npc.dead = true;
          npc.deadTimer = 4.5;
        }
      }
    }
    for (const e of this.missionEnemies) {
      if (e.dead) continue;
      const dx = e.mesh.position.x - center.x;
      const dz = e.mesh.position.z - center.z;
      if (dx * dx + dz * dz <= r2) {
        e.hp = 0;
        e.dead = true;
        this.scene.remove(e.mesh);
      }
    }
  }

  performSlash(origin, rayDir, vehicles, npcs, remotePlayers, network, sound) {
    if (!this.active || this.slashCooldown > 0) return false;
    this.slashCooldown = 0.45;
    this._slashAnimTimer = 0.4;
    if (sound) sound.playSusanooSlash();

    // 15m nearby launch around player
    this._applyRadialBlast(origin, 15, vehicles, npcs);

    // 50m Crosshair Crescent Wave
    const geo = new THREE.TorusGeometry(2.4, 0.25, 6, 16, Math.PI * 0.85);
    const mat = new THREE.MeshBasicMaterial({
      color: '#c084fc',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending
    });
    const mesh = new THREE.Mesh(geo, mat);
    const start = origin.clone().add(new THREE.Vector3(0, 1.5, 0)).addScaledVector(rayDir, 2.5);
    mesh.position.copy(start);
    mesh.lookAt(start.clone().add(rayDir));
    this.scene.add(mesh);

    this.slashes.push({
      mesh,
      geo,
      mat,
      pos: start,
      dir: rayDir.clone().normalize(),
      distTraveled: 0,
      maxDist: 50
    });

    // Immediate 50m line-of-sight damage along crosshair
    const checkLine = (tx, ty, tz, rad) => {
      const rx = tx - origin.x;
      const ry = ty - (origin.y + 1.4);
      const rz = tz - origin.z;
      const proj = rx * rayDir.x + ry * rayDir.y + rz * rayDir.z;
      if (proj < 0 || proj > 50) return false;
      const cx = origin.x + rayDir.x * proj - tx;
      const cz = origin.z + rayDir.z * proj - tz;
      return cx * cx + cz * cz <= rad * rad;
    };

    if (vehicles) {
      for (const v of vehicles) {
        if (v.driver) continue;
        const vp = v.getPosition();
        if (checkLine(vp.x, vp.y, vp.z, 4.5)) {
          v.body.setLinvel({ x: rayDir.x * 28, y: 16, z: rayDir.z * 28 }, true);
          v.hasTrafficDriver = false;
        }
      }
    }
    if (npcs) {
      for (const npc of npcs) {
        if (npc.dead) continue;
        if (checkLine(npc.mesh.position.x, npc.mesh.position.y + 1, npc.mesh.position.z, 3.2)) {
          npc.hp = 0;
          npc.dead = true;
          npc.deadTimer = 4.5;
        }
      }
    }
    for (const e of this.missionEnemies) {
      if (e.dead) continue;
      if (checkLine(e.mesh.position.x, e.mesh.position.y + 1, e.mesh.position.z, 3.4)) {
        e.hp = 0;
        e.dead = true;
        this.scene.remove(e.mesh);
      }
    }
    if (network?.connected && remotePlayers) {
      for (const rp of remotePlayers.values()) {
        if (checkLine(rp.pos.x, rp.pos.y + 1, rp.pos.z, 3.5)) {
          network.sendHit(rp.id, 55, rayDir.x * 16, rayDir.z * 16, rp.inHeli);
        }
      }
    }
    return true;
  }

  performShockwave(playerPos, vehicles, npcs, remotePlayers, network, sound) {
    if (!this.active || this.shockwaveCooldown > 0) return false;
    this.shockwaveCooldown = 8.0;
    if (sound) sound.playExplosion();

    // 20m Purple Shockwave Sphere
    const geo = new THREE.SphereGeometry(1, 16, 12);
    const mat = new THREE.MeshBasicMaterial({
      color: '#9333ea',
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(playerPos.x, playerPos.y + 1.2, playerPos.z);
    this.scene.add(mesh);
    this.effects.push({ mesh, geo, mat, life: 0.55, maxLife: 0.55, maxR: 20 });

    this._applyRadialBlast(playerPos, 20, vehicles, npcs);

    if (network?.connected && remotePlayers) {
      for (const rp of remotePlayers.values()) {
        const dx = rp.pos.x - playerPos.x;
        const dz = rp.pos.z - playerPos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 <= 400) {
          const d = Math.sqrt(d2) || 1;
          network.sendHit(rp.id, 65, (dx / d) * 18, (dz / d) * 18, rp.inHeli);
        }
      }
    }
    return true;
  }

  update(dt, playerPos, playerYaw) {
    if (this.cooldownTimer > 0) this.cooldownTimer = Math.max(0, this.cooldownTimer - dt);
    if (this.shockwaveCooldown > 0) this.shockwaveCooldown = Math.max(0, this.shockwaveCooldown - dt);
    if (this.slashCooldown > 0) this.slashCooldown = Math.max(0, this.slashCooldown - dt);

    if (this.active) {
      if (!this.missionActive) {
        this.activeTimer -= dt;
        if (this.activeTimer <= 0) {
          this.deactivate();
        }
      } else {
        // Keep Susanoo continuously active during mission waves!
        this.activeTimer = 30.0;
      }

      this.mesh.position.set(playerPos.x, playerPos.y, playerPos.z);
      this.mesh.rotation.y = playerYaw;
      this.groundRing.rotation.z += dt * 1.8;

      if (this._slashAnimTimer > 0) {
        this._slashAnimTimer -= dt;
        const p = 1 - this._slashAnimTimer / 0.4;
        this.armPivot.rotation.x = -0.8 + p * 1.8;
        this.armPivot.rotation.y = 0.7 - p * 1.6;
      } else {
        this.armPivot.rotation.x = THREE.MathUtils.lerp(this.armPivot.rotation.x, 0, dt * 8);
        this.armPivot.rotation.y = THREE.MathUtils.lerp(this.armPivot.rotation.y, 0, dt * 8);
      }
    }

    // Update 50m Slash Waves
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      const step = 95 * dt;
      s.pos.addScaledVector(s.dir, step);
      s.distTraveled += step;
      s.mesh.position.copy(s.pos);
      s.mat.opacity = Math.max(0, 0.9 * (1 - s.distTraveled / s.maxDist));
      if (s.distTraveled >= s.maxDist) {
        this.scene.remove(s.mesh);
        s.geo.dispose();
        s.mat.dispose();
        this.slashes.splice(i, 1);
      }
    }

    // Update 20m Shockwave Spheres
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const ef = this.effects[i];
      ef.life -= dt;
      if (ef.life <= 0) {
        this.scene.remove(ef.mesh);
        ef.geo.dispose();
        ef.mat.dispose();
        this.effects.splice(i, 1);
        continue;
      }
      const p = 1 - ef.life / ef.maxLife;
      ef.mesh.scale.setScalar(1 + p * (ef.maxR - 1));
      ef.mat.opacity = 0.78 * (1 - p);
    }

    // Update Mission Enemies & Wave Progression
    if (this.missionActive) {
      let alive = 0;
      for (const e of this.missionEnemies) {
        if (e.dead) continue;
        alive++;
        const dx = playerPos.x - e.mesh.position.x;
        const dz = playerPos.z - e.mesh.position.z;
        const dist = Math.hypot(dx, dz) || 1;
        e.mesh.rotation.y = Math.atan2(dx, dz);
        if (dist > 7) {
          e.mesh.position.x += (dx / dist) * 4.5 * dt;
          e.mesh.position.z += (dz / dist) * 4.5 * dt;
          animateHumanWalk(e.parts, dt, 4.5, false, e);
        } else {
          animateHumanWalk(e.parts, dt, 0, false, e);
        }
        e.shootCooldown -= dt;
        if (e.shootCooldown <= 0 && dist < 35) {
          e.shootCooldown = 1.1;
          if (this.onEnemyShoot) {
            this.onEnemyShoot(
              new THREE.Vector3(e.mesh.position.x, 1.4, e.mesh.position.z),
              new THREE.Vector3(playerPos.x, playerPos.y + 1.1, playerPos.z)
            );
          }
          if (this.onHitPlayer) this.onHitPlayer(12);
        }
      }

      if (alive === 0) {
        if (this.missionWave < 3) {
          this.missionWave++;
          this._spawnWave(playerPos, 5 + this.missionWave * 2);
        } else {
          this.missionActive = false;
          this.missionWave = 0;
          this.baseCooldown = 20;
          if (this.onMissionComplete) this.onMissionComplete();
        }
      }
    }
  }
}
