import * as THREE from 'three';
import { WORLD_CONFIG } from './worldConfig.js';
import { createHumanRig, animateHumanWalk } from './HumanRig.js';

const SHIRT_COLORS = ['#ff6b9d', '#ffe066', '#72efdd', '#c77dff', '#ffffff', '#ff8c42'];

function snapToSidewalk(x, z) {
  const s = WORLD_CONFIG.CHUNK_SIZE;
  const maxIsland = (WORLD_CONFIG.ISLAND_RADIUS - 1) * s;
  const cx = THREE.MathUtils.clamp(Math.floor((x + s * 0.5) / s), -WORLD_CONFIG.ISLAND_RADIUS, WORLD_CONFIG.ISLAND_RADIUS - 1);
  const cz = THREE.MathUtils.clamp(Math.floor((z + s * 0.5) / s), -WORLD_CONFIG.ISLAND_RADIUS, WORLD_CONFIG.ISLAND_RADIUS - 1);
  const lx = x - cx * s;
  const lz = z - cz * s;

  const edgeX = lx < 0 ? -33 : 48;
  const edgeZ = lz < 0 ? -33 : 48;
  if (Math.abs(lx - edgeX) < Math.abs(lz - edgeZ)) {
    return {
      x: THREE.MathUtils.clamp(cx * s + edgeX, -maxIsland, maxIsland),
      z: THREE.MathUtils.clamp(Math.max(cz * s - 33, Math.min(cz * s + 48, z)), -maxIsland, maxIsland)
    };
  }
  return {
    x: THREE.MathUtils.clamp(Math.max(cx * s - 33, Math.min(cx * s + 48, x)), -maxIsland, maxIsland),
    z: THREE.MathUtils.clamp(cz * s + edgeZ, -maxIsland, maxIsland)
  };
}

export class NPCManager {
  constructor(scene) {
    this.scene = scene;
    this.npcs = [];
    this.onKillNPC = null;
    this.onHitPlayer = null; // callback(damage)

    for (let i = 0; i < WORLD_CONFIG.MAX_NPCS; i++) {
      const shirtColor = SHIRT_COLORS[i % SHIRT_COLORS.length];
      const npc = this._createNPC(shirtColor, false);

      const cx = (i % 3) - 1;
      const cz = (Math.floor(i / 3) % 3) - 1;
      const side = i % 2 === 0 ? -33 : 48;
      const along = -28 + ((i * 11) % 68);
      const sx = cx * 100 + (i % 4 < 2 ? side : along);
      const sz = cz * 100 + (i % 4 < 2 ? along : side);

      npc.mesh.position.set(sx, 0, sz);
      npc.dir.set(i % 4 < 2 ? 0 : 1, 0, i % 4 < 2 ? 1 : 0);
      this.npcs.push(npc);
    }
  }

  _createNPC(shirtColor, isCop = false) {
    const rigObj = createHumanRig({
      shirtColor: isCop ? '#1d4ed8' : shirtColor,
      pantsColor: isCop ? '#0f172a' : '#2b2d42',
      skinColor: '#d8a48f',
      isCop,
      castShadow: false
    });
    this.scene.add(rigObj.root);

    return {
      mesh: rigObj.root,
      parts: rigObj.parts,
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
      knockVel: new THREE.Vector3()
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

  spawnCopNear(playerPos) {
    const existingCops = this.npcs.filter((n) => n.isCop && !n.dead).length;
    if (existingCops >= 2) return;

    let cop = this.npcs.find((n) => n.isCop && n.dead);
    if (!cop) {
      cop = this._createNPC('#1d4ed8', true);
      this.npcs.push(cop);
    }
    const ang = Math.random() * Math.PI * 2;
    const pos = snapToSidewalk(playerPos.x + Math.cos(ang) * 28, playerPos.z + Math.sin(ang) * 28);
    cop.dead = false;
    cop.hp = 120;
    cop.hostile = true;
    cop.hitTimer = 0;
    cop.attackCooldown = 0.5;
    cop.parts.rig.rotation.set(0, 0, 0);
    cop.mesh.visible = true;
    cop.mesh.position.set(pos.x, 0, pos.z);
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

  /**
   * 18 dmg per punch -> 5 punches leaves NPC at 10 HP, >5 punches (6th) kills NPC.
   */
  tryHit(origin, fwdDir, range = 2.6) {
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
      const awayX = best.mesh.position.x - origin.x;
      const awayZ = best.mesh.position.z - origin.z;
      const len = Math.hypot(awayX, awayZ) || 1;
      best.knockVel.set((awayX / len) * 8.5, 0, (awayZ / len) * 8.5);
      best.hitTimer = 0.42;
      best.hp -= 18;
      best.hostile = true; // Fights back ONLY when punched

      if (best.hp <= 0) {
        best.dead = true;
        best.deadTimer = 4.0;
        if (this.onKillNPC) this.onKillNPC(best, 'punch');
      } else if (best.isCop && this.onKillNPC) {
        this.onKillNPC(best, 'cop_hit');
      }
      return true;
    }
    return false;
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

      if (npc.hitTimer > 0) {
        npc.hitTimer -= dt;
        npc.mesh.position.x += npc.knockVel.x * dt;
        npc.mesh.position.z += npc.knockVel.z * dt;
        npc.knockVel.multiplyScalar(Math.max(0, 1 - dt * 6));
        npc.parts.rig.rotation.x = -Math.sin((npc.hitTimer / 0.42) * Math.PI) * 0.42;
      } else if (npc.hostile) {
        const dx = playerPos.x - npc.mesh.position.x;
        const dz = playerPos.z - npc.mesh.position.z;
        const dist = Math.hypot(dx, dz) || 1;
        npc.dir.set(dx / dist, 0, dz / dist);
        npc.mesh.rotation.y = Math.atan2(npc.dir.x, npc.dir.z);

        if (dist > 1.7) {
          const chaseSpeed = npc.isCop ? 5.6 : 4.8;
          npc.mesh.position.x += npc.dir.x * chaseSpeed * dt;
          npc.mesh.position.z += npc.dir.z * chaseSpeed * dt;
          animateHumanWalk(npc.parts, dt, chaseSpeed, true, npc);
        } else {
          animateHumanWalk(npc.parts, dt, 0, false, npc);
          npc.punchTimer += dt * 7;
          npc.parts.rightArm.rotation.x = -Math.abs(Math.sin(npc.punchTimer)) * 1.65;
          if (npc.attackCooldown <= 0) {
            npc.attackCooldown = 0.85;
            if (this.onHitPlayer) this.onHitPlayer(20); // 5 NPC punches = 100 dmg (WASTED)
          }
        }
      } else {
        npc.turnTimer -= dt;
        if (npc.turnTimer <= 0) {
          npc.turnTimer = 5 + Math.random() * 6;
          const turn = Math.random() > 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5;
          npc.dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).normalize();
        }

        npc.mesh.position.x += npc.dir.x * npc.speed * dt;
        npc.mesh.position.z += npc.dir.z * npc.speed * dt;
        npc.mesh.rotation.y = Math.atan2(npc.dir.x, npc.dir.z);
        animateHumanWalk(npc.parts, dt, npc.speed, false, npc);
      }

      const dx = npc.mesh.position.x - playerPos.x;
      const dz = npc.mesh.position.z - playerPos.z;
      if (!npc.isCop && (Math.abs(dx) > maxDist || Math.abs(dz) > maxDist)) {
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
