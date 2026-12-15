import * as THREE from 'three';
import { WORLD_CONFIG } from './worldConfig.js';
import { isLandOrBridge } from './CityGenerator.js';
import { createHumanRig, animateHumanWalk } from './HumanRig.js';
import { modelLoader } from './ModelLoader.js';
import { buildWeaponPropMesh } from './WeaponSystem.js';

const SHIRT_COLORS = ['#ff6b9d', '#ffe066', '#72efdd', '#c77dff', '#ffffff', '#ff8c42'];

function snapToSidewalk(x, z) {
  const s = WORLD_CONFIG.CHUNK_SIZE;
  const maxIsland = (WORLD_CONFIG.ISLAND_RADIUS - 1) * s;
  const snap = (px, pz) => {
    const cx = THREE.MathUtils.clamp(Math.floor((px + s * 0.5) / s), -WORLD_CONFIG.ISLAND_RADIUS, WORLD_CONFIG.ISLAND_RADIUS - 1);
    const cz = THREE.MathUtils.clamp(Math.floor((pz + s * 0.5) / s), -WORLD_CONFIG.ISLAND_RADIUS, WORLD_CONFIG.ISLAND_RADIUS - 1);
    const lx = px - cx * s;
    const lz = pz - cz * s;

    const edgeX = lx < 0 ? -33 : 48;
    const edgeZ = lz < 0 ? -33 : 48;
    if (Math.abs(lx - edgeX) < Math.abs(lz - edgeZ)) {
      return {
        x: THREE.MathUtils.clamp(cx * s + edgeX, -maxIsland, maxIsland),
        z: THREE.MathUtils.clamp(Math.max(cz * s - 33, Math.min(cz * s + 48, pz)), -maxIsland, maxIsland)
      };
    }
    return {
      x: THREE.MathUtils.clamp(Math.max(cx * s - 33, Math.min(cx * s + 48, px)), -maxIsland, maxIsland),
      z: THREE.MathUtils.clamp(cz * s + edgeZ, -maxIsland, maxIsland)
    };
  };

  const p = snap(x, z);
  if (isLandOrBridge(p.x, p.z)) return p;
  for (let r = 60; r <= 240; r += 60) {
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      const cand = snap(x + Math.cos(ang) * r, z + Math.sin(ang) * r);
      if (isLandOrBridge(cand.x, cand.z)) return cand;
    }
  }
  return x >= 250 ? { x: 567, z: -433 } : { x: -333, z: -433 };
}

export class NPCManager {
  constructor(scene) {
    this.scene = scene;
    this.npcs = [];
    this.onKillNPC = null;
    this.onHitPlayer = null; // callback(damage)
    this.onNpcShoot = null;  // callback(fromVec3, toVec3)

    const capColors = ['#ff3e8a', '#2ce8f5', '#ffd166', '#1e293b', '#f8fafc'];
    for (let i = 0; i < WORLD_CONFIG.MAX_NPCS; i++) {
      const shirtColor = SHIRT_COLORS[i % SHIRT_COLORS.length];
      const hasPistol = i % 7 === 3; // ~14% rare armed NPCs
      const hairPalette = ['#2b1d16', '#111827', '#8b5a2b', '#ffd166', '#4a1d32'];
      const style = {
        gender: i % 2 === 0 ? 'male' : 'female',
        hairColor: hairPalette[i % hairPalette.length],
        hasShades: i % 3 === 0,
        hasCap: i % 4 === 1 && i % 2 === 0,
        capColor: capColors[i % capColors.length],
        hasBackpack: i % 5 === 2,
        hasCollar: i % 2 === 0
      };
      const npc = this._createNPC(shirtColor, false, hasPistol, style);

      const cx = (i % 3) - 4;
      const cz = (Math.floor(i / 3) % 3) - 5;
      const side = i % 2 === 0 ? -33 : 48;
      const along = -28 + ((i * 11) % 68);
      const sx = cx * 100 + (i % 4 < 2 ? side : along);
      const sz = cz * 100 + (i % 4 < 2 ? along : side);

      npc.mesh.position.set(sx, 0, sz);
      npc.dir.set(i % 4 < 2 ? 0 : 1, 0, i % 4 < 2 ? 1 : 0);
      this.npcs.push(npc);
    }
  }

  _createNPC(shirtColor, isCop = false, hasPistol = false, style = {}) {
    const glbKey = isCop ? 'police_npc' : style.gender === 'female' ? 'npc_female' : 'npc_male';
    const glbObj = modelLoader.instantiateCharacter(glbKey, false);
    const rigObj = glbObj ? null : createHumanRig({
      gender: style.gender || 'male',
      hairColor: style.hairColor || '#2b1d16',
      shirtColor: isCop ? '#1d4ed8' : shirtColor,
      pantsColor: isCop ? '#0f172a' : '#2b2d42',
      skinColor: '#d8a48f',
      hasShades: Boolean(style.hasShades),
      hasCap: Boolean(style.hasCap),
      capColor: style.capColor || '#ff3e8a',
      hasBackpack: Boolean(style.hasBackpack),
      hasCollar: Boolean(style.hasCollar),
      isCop,
      castShadow: false
    });

    if ((hasPistol || isCop) && rigObj) {
      const gun = buildWeaponPropMesh('PISTOL');
      gun.position.set(0, -0.26, 0.04);
      gun.rotation.x = Math.PI * 0.5;
      rigObj.parts.rightElbow.add(gun);
    }

    const rootMesh = glbObj ? glbObj.root : rigObj.root;
    this.scene.add(rootMesh);

    return {
      mesh: rootMesh,
      glbCtrl: glbObj ? glbObj.glbCtrl : null,
      parts: rigObj ? rigObj.parts : { rig: rootMesh, rightArm: rootMesh },
      dir: new THREE.Vector3(1, 0, 0),
      speed: isCop ? 5.6 : 1.65 + Math.random() * 0.35,
      turnTimer: 4 + Math.random() * 5,
      walkPhase: Math.random() * Math.PI * 2,
      hp: 100,
      dead: false,
      deadTimer: 0,
      hitTimer: 0,
      punchTimer: 0,
      attackCooldown: 0,
      hostile: isCop,
      isCop,
      hasPistol: hasPistol || isCop,
      knockVel: new THREE.Vector3(),
      vy: 0
    };
  }

  spawnAngryDriver(x, z) {
    let target = this.npcs.find((n) => !n.isCop && n.dead);
    if (!target) {
      target = this.npcs.find((n) => !n.isCop && !n.hostile) || this.npcs[0];
    }
    target.dead = false;
    target.hp = 100;
    target.hostile = true;
    target.hitTimer = 0;
    target.punchTimer = 0;
    target.attackCooldown = 0.6;
    target.parts.rig.rotation.set(0, 0, 0);
    target.mesh.visible = true;
    target.mesh.position.set(x, 0, z);
  }

  spawnCopAt(x, z) {
    const existingCops = this.npcs.filter((n) => n.isCop && !n.dead).length;
    if (existingCops >= 4) return;

    let cop = this.npcs.find((n) => n.isCop && n.dead);
    if (!cop) {
      cop = this._createNPC('#1d4ed8', true, true);
      this.npcs.push(cop);
    }
    cop.dead = false;
    cop.hp = 120;
    cop.hostile = true;
    cop.hitTimer = 0;
    cop.attackCooldown = 0.4;
    cop.parts.rig.rotation.set(0, 0, 0);
    cop.mesh.visible = true;
    const safePos = isLandOrBridge(x, z) ? { x, z } : snapToSidewalk(x, z);
    cop.mesh.position.set(safePos.x, 0, safePos.z);
  }

  spawnCopNear(playerPos) {
    const ang = Math.random() * Math.PI * 2;
    const pos = snapToSidewalk(playerPos.x + Math.cos(ang) * 28, playerPos.z + Math.sin(ang) * 28);
    this.spawnCopAt(pos.x, pos.z);
  }

  clearCops() {
    for (const npc of this.npcs) {
      if (npc.isCop) {
        npc.dead = true;
        npc.mesh.visible = false;
      } else {
        npc.hostile = false;
      }
    }
  }

  _applyDamageToNPC(npc, origin, damage, cause) {
    const awayX = npc.mesh.position.x - origin.x;
    const awayZ = npc.mesh.position.z - origin.z;
    const len = Math.hypot(awayX, awayZ) || 1;
    npc.knockVel.set((awayX / len) * 8.5, 0, (awayZ / len) * 8.5);
    npc.hitTimer = 0.36;
    npc.hp -= damage;
    npc.hostile = true;

    if (npc.hp <= 0) {
      npc.dead = true;
      npc.deadTimer = 4.0;
      if (this.onKillNPC) this.onKillNPC(npc, cause);
    } else if (npc.isCop && this.onKillNPC) {
      this.onKillNPC(npc, 'cop_hit');
    }
  }

  tryHit(origin, fwdDir, range = 2.6, damage = 18, cause = 'punch') {
    let best = null;
    let bestD2 = range * range;
    for (const npc of this.npcs) {
      if (npc.dead) continue;
      const dx = npc.mesh.position.x - origin.x;
      const dz = npc.mesh.position.z - origin.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > bestD2) continue;

      const dot = (dx * fwdDir.x + dz * fwdDir.z) / (Math.sqrt(d2) || 1);
      if (dot > 0.1) {
        bestD2 = d2;
        best = npc;
      }
    }

    if (best) {
      this._applyDamageToNPC(best, origin, damage, cause);
      return best;
    }
    return null;
  }

  raycastNPC(origin, rayDir, maxRange = 110) {
    let best = null;
    let bestT = maxRange;
    const hitPos = new THREE.Vector3();

    for (const npc of this.npcs) {
      if (npc.dead) continue;
      const tx = npc.mesh.position.x - origin.x;
      const ty = npc.mesh.position.y + 1.1 - origin.y;
      const tz = npc.mesh.position.z - origin.z;

      const proj = tx * rayDir.x + ty * rayDir.y + tz * rayDir.z;
      if (proj < 0.5 || proj > bestT) continue;

      const cx = origin.x + rayDir.x * proj - npc.mesh.position.x;
      const cy = origin.y + rayDir.y * proj - (npc.mesh.position.y + 1.1);
      const cz = origin.z + rayDir.z * proj - npc.mesh.position.z;
      if (cx * cx + cz * cz < 0.95 * 0.95 && Math.abs(cy) < 1.15) {
        bestT = proj;
        best = npc;
      }
    }
    if (!best) return null;
    hitPos.copy(origin).addScaledVector(rayDir, bestT);
    return { npc: best, dist: bestT, hitPos };
  }

  pullByClaw(npc, playerPos) {
    const dx = playerPos.x - npc.mesh.position.x;
    const dz = playerPos.z - npc.mesh.position.z;
    const dist = Math.hypot(dx, dz) || 1;
    const speed = Math.min(28, Math.max(12, dist * 1.45));
    npc.knockVel.set((dx / dist) * speed, 0, (dz / dist) * speed);
    npc.vy = 9.2;
    npc.mesh.position.y = Math.max(npc.mesh.position.y, 0.25);
    npc.hitTimer = 0.78;
    npc.hostile = true;
  }

  tryShootHit(origin, rayDir, maxRange, damage, cause = 'gun') {
    let best = null;
    let bestT = maxRange;
    const hitPos = new THREE.Vector3();

    for (const npc of this.npcs) {
      if (npc.dead) continue;
      // Target torso center at y + 1.1
      const tx = npc.mesh.position.x - origin.x;
      const ty = npc.mesh.position.y + 1.1 - origin.y;
      const tz = npc.mesh.position.z - origin.z;

      const proj = tx * rayDir.x + ty * rayDir.y + tz * rayDir.z;
      if (proj < 0.5 || proj > bestT) continue;

      const cx = origin.x + rayDir.x * proj - npc.mesh.position.x;
      const cy = origin.y + rayDir.y * proj - (npc.mesh.position.y + 1.1);
      const cz = origin.z + rayDir.z * proj - npc.mesh.position.z;
      // Capsule-like tolerance radius ~0.85m horizontal, 1.05m vertical
      if (cx * cx + cz * cz < 0.85 * 0.85 && Math.abs(cy) < 1.1) {
        bestT = proj;
        best = npc;
      }
    }

    if (best) {
      hitPos.copy(origin).addScaledVector(rayDir, bestT);
      this._applyDamageToNPC(best, origin, damage, cause);
      return { npc: best, hitPos };
    }
    return null;
  }

  update(dt, playerPos, vehicles, blobShadows) {
    const maxDist = WORLD_CONFIG.CHUNK_SIZE * 1.3;

    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];

      if (npc.dead) {
        npc.deadTimer -= dt;
        npc.parts.rig.rotation.x = THREE.MathUtils.lerp(
          npc.parts.rig.rotation.x,
          -Math.PI * 0.48,
          Math.min(1, dt * 10)
        );
        if (npc.deadTimer <= 0) {
          if (npc.isCop) {
            npc.mesh.visible = false;
            continue;
          }
          const ang = Math.random() * Math.PI * 2;
          const p = snapToSidewalk(playerPos.x + Math.cos(ang) * 45, playerPos.z + Math.sin(ang) * 45);
          npc.mesh.position.set(p.x, 0, p.z);
          npc.hp = 100;
          npc.dead = false;
          npc.hostile = false;
          npc.parts.rig.rotation.set(0, 0, 0);
        }
        continue;
      }

      // Vehicle collision
      for (const v of vehicles) {
        if (v.speedKmh < 16) continue;
        const vp = v.getPosition();
        const dx = npc.mesh.position.x - vp.x;
        const dz = npc.mesh.position.z - vp.z;
        if (dx * dx + dz * dz < 4.2) {
          npc.dead = true;
          npc.deadTimer = 4.5;
          npc.knockVel.set(dx * 4, 0, dz * 4);
          if (v.driver && this.onKillNPC) {
            this.onKillNPC(npc, 'car');
          }
          break;
        }
      }
      if (npc.dead) continue;

      if (npc.attackCooldown > 0) npc.attackCooldown -= dt;

      if (npc.mesh.position.y > 0 || npc.vy > 0) {
        npc.vy -= 22 * dt;
        npc.mesh.position.y += npc.vy * dt;
        if (npc.mesh.position.y <= 0) {
          npc.mesh.position.y = 0;
          npc.vy = 0;
        }
      }

      if (npc.hitTimer > 0) {
        npc.hitTimer -= dt;
        npc.mesh.position.x += npc.knockVel.x * dt;
        npc.mesh.position.z += npc.knockVel.z * dt;
        npc.knockVel.multiplyScalar(Math.max(0, 1 - dt * 3.5));
        npc.parts.rig.rotation.x = -Math.sin(Math.min(1, npc.hitTimer / 0.36) * Math.PI) * 0.42;
      } else if (npc.hostile) {
        const dx = playerPos.x - npc.mesh.position.x;
        const dz = playerPos.z - npc.mesh.position.z;
        const dist = Math.hypot(dx, dz) || 1;
        npc.dir.set(dx / dist, 0, dz / dist);
        npc.mesh.rotation.y = Math.atan2(npc.dir.x, npc.dir.z);

        // Armed NPCs or Cops can shoot at medium range if not in melee range
        if (npc.hasPistol && dist > 3.5 && dist < 24) {
          const chaseSpeed = npc.isCop ? 4.4 : 3.2;
          const nx = npc.mesh.position.x + npc.dir.x * chaseSpeed * dt;
          const nz = npc.mesh.position.z + npc.dir.z * chaseSpeed * dt;
          if (isLandOrBridge(nx, nz)) {
            npc.mesh.position.x = nx;
            npc.mesh.position.z = nz;
          }
          if (npc.glbCtrl) modelLoader.updateCharacter(npc.glbCtrl, dt, chaseSpeed, false); else animateHumanWalk(npc.parts, dt, chaseSpeed, false, npc);
          npc.parts.rightArm.rotation.x = -1.45;
          if (npc.attackCooldown <= 0) {
            npc.attackCooldown = npc.isCop ? 1.15 : 1.45;
            if (this.onNpcShoot) {
              const from = new THREE.Vector3(npc.mesh.position.x, 1.35, npc.mesh.position.z);
              const to = new THREE.Vector3(playerPos.x, playerPos.y + 1.1, playerPos.z);
              this.onNpcShoot(from, to);
            }
            if (this.onHitPlayer) this.onHitPlayer(10); // 10 hits = 100 dmg
          }
        } else if (dist > 1.7) {
          const chaseSpeed = npc.isCop ? 5.6 : 4.8;
          const nx = npc.mesh.position.x + npc.dir.x * chaseSpeed * dt;
          const nz = npc.mesh.position.z + npc.dir.z * chaseSpeed * dt;
          if (isLandOrBridge(nx, nz)) {
            npc.mesh.position.x = nx;
            npc.mesh.position.z = nz;
          }
          if (npc.glbCtrl) modelLoader.updateCharacter(npc.glbCtrl, dt, chaseSpeed, true); else animateHumanWalk(npc.parts, dt, chaseSpeed, true, npc);
        } else {
          if (npc.glbCtrl) modelLoader.updateCharacter(npc.glbCtrl, dt, 0, false); else animateHumanWalk(npc.parts, dt, 0, false, npc);
          npc.punchTimer += dt * 7;
          npc.parts.rightArm.rotation.x = -Math.abs(Math.sin(npc.punchTimer)) * 1.65;
          if (npc.attackCooldown <= 0) {
            npc.attackCooldown = 0.85;
            if (this.onHitPlayer) this.onHitPlayer(10); // 10 hits = 100 dmg (WASTED)
          }
        }
      } else {
        npc.turnTimer -= dt;
        if (npc.turnTimer <= 0) {
          npc.turnTimer = 5 + Math.random() * 6;
          const turn = Math.random() > 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5;
          npc.dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).normalize();
        }

        const nx = npc.mesh.position.x + npc.dir.x * npc.speed * dt;
        const nz = npc.mesh.position.z + npc.dir.z * npc.speed * dt;
        if (isLandOrBridge(nx, nz)) {
          npc.mesh.position.x = nx;
          npc.mesh.position.z = nz;
        } else {
          npc.dir.negate();
          npc.turnTimer = 2 + Math.random() * 2;
        }
        npc.mesh.rotation.y = Math.atan2(npc.dir.x, npc.dir.z);
        if (npc.glbCtrl) modelLoader.updateCharacter(npc.glbCtrl, dt, npc.speed, false); else animateHumanWalk(npc.parts, dt, npc.speed, false, npc);
      }

      const dx = npc.mesh.position.x - playerPos.x;
      const dz = npc.mesh.position.z - playerPos.z;
      if (!npc.isCop && (!isLandOrBridge(npc.mesh.position.x, npc.mesh.position.z) || Math.abs(dx) > maxDist || Math.abs(dz) > maxDist)) {
        const ang = Math.random() * Math.PI * 2;
        const p = snapToSidewalk(playerPos.x + Math.cos(ang) * 48, playerPos.z + Math.sin(ang) * 48);
        npc.mesh.position.set(p.x, 0, p.z);
        npc.hostile = false;
        npc.hp = 100;
      }

      blobShadows.addCaster(npc.mesh.position.x, npc.mesh.position.z, 0.42, 0.42, 1.4);
    }
  }
}
