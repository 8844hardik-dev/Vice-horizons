import * as THREE from 'three';
import { WORLD_CONFIG } from './worldConfig.js';

const SHIRT_COLORS = ['#ff6b9d', '#ffe066', '#72efdd', '#c77dff', '#ffffff'];

/**
 * Articulated sidewalk NPCs with walking limb animation, punch knockback/flee reaction,
 * and blob shadows. Recycles seamlessly within the active 3x3 chunk ring.
 */
export class NPCManager {
  constructor(scene) {
    this.scene = scene;
    this.npcs = [];

    const legGeo = new THREE.BoxGeometry(0.18, 0.72, 0.2);
    const armGeo = new THREE.BoxGeometry(0.15, 0.54, 0.16);
    const torsoGeo = new THREE.BoxGeometry(0.46, 0.6, 0.28);
    const headGeo = new THREE.BoxGeometry(0.3, 0.3, 0.3);

    const legMat = new THREE.MeshStandardMaterial({ color: '#2b2d42', roughness: 0.9 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#d8a48f', roughness: 0.8 });

    for (let i = 0; i < WORLD_CONFIG.MAX_NPCS; i++) {
      const group = new THREE.Group();
      const rig = new THREE.Group();
      group.add(rig);

      const torso = new THREE.Mesh(
        torsoGeo,
        new THREE.MeshStandardMaterial({
          color: SHIRT_COLORS[i % SHIRT_COLORS.length],
          roughness: 0.75
        })
      );
      torso.position.y = 1.04;
      rig.add(torso);

      const head = new THREE.Mesh(headGeo, skinMat);
      head.position.y = 1.53;
      rig.add(head);

      const leftArm = new THREE.Group();
      leftArm.position.set(-0.31, 1.3, 0);
      const laMesh = new THREE.Mesh(armGeo, skinMat);
      laMesh.position.y = -0.25;
      leftArm.add(laMesh);
      rig.add(leftArm);

      const rightArm = new THREE.Group();
      rightArm.position.set(0.31, 1.3, 0);
      const raMesh = new THREE.Mesh(armGeo, skinMat);
      raMesh.position.y = -0.25;
      rightArm.add(raMesh);
      rig.add(rightArm);

      const leftLeg = new THREE.Group();
      leftLeg.position.set(-0.12, 0.72, 0);
      const llMesh = new THREE.Mesh(legGeo, legMat);
      llMesh.position.y = -0.36;
      leftLeg.add(llMesh);
      rig.add(leftLeg);

      const rightLeg = new THREE.Group();
      rightLeg.position.set(0.12, 0.72, 0);
      const rlMesh = new THREE.Mesh(legGeo, legMat);
      rlMesh.position.y = -0.36;
      rightLeg.add(rlMesh);
      rig.add(rightLeg);

      const angle = (i / WORLD_CONFIG.MAX_NPCS) * Math.PI * 2;
      const dist = 16 + (i % 4) * 12;
      group.position.set(Math.cos(angle) * dist - 40, 0, Math.sin(angle) * dist - 40);
      scene.add(group);

      this.npcs.push({
        mesh: group,
        rig,
        leftLeg,
        rightLeg,
        leftArm,
        rightArm,
        dir: i % 2 === 0 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1),
        speed: 1.55 + (i % 3) * 0.35,
        turnTimer: 3 + (i % 5) * 2,
        walkPhase: Math.random() * Math.PI * 2,
        hitTimer: 0,
        fleeTimer: 0,
        knockVel: new THREE.Vector3()
      });
    }
  }

  /**
   * Checks if a player punch connects with any nearby NPC in front of the player.
   */
  tryHit(origin, fwdDir, range = 2.6) {
    let best = null;
    let bestD2 = range * range;
    for (const npc of this.npcs) {
      const dx = npc.mesh.position.x - origin.x;
      const dz = npc.mesh.position.z - origin.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > bestD2) continue;

      const dot = (dx * fwdDir.x + dz * fwdDir.z) / (Math.sqrt(d2) || 1);
      if (dot > 0.15) {
        bestD2 = d2;
        best = npc;
      }
    }

    if (best) {
      const awayX = best.mesh.position.x - origin.x;
      const awayZ = best.mesh.position.z - origin.z;
      const len = Math.hypot(awayX, awayZ) || 1;
      best.knockVel.set((awayX / len) * 9.5, 0, (awayZ / len) * 9.5);
      best.hitTimer = 0.55;
      best.fleeTimer = 5.0;
      best.dir.set(awayX / len, 0, awayZ / len);
      return true;
    }
    return false;
  }

  update(dt, playerPos, blobShadows) {
    const maxDist = WORLD_CONFIG.CHUNK_SIZE * 1.3;

    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];

      if (npc.hitTimer > 0) {
        npc.hitTimer -= dt;
        npc.mesh.position.x += npc.knockVel.x * dt;
        npc.mesh.position.z += npc.knockVel.z * dt;
        npc.knockVel.multiplyScalar(Math.max(0, 1 - dt * 6));
        npc.rig.rotation.x = -Math.sin((npc.hitTimer / 0.55) * Math.PI) * 0.55;
      } else {
        npc.rig.rotation.x = THREE.MathUtils.lerp(npc.rig.rotation.x, 0, Math.min(1, dt * 10));

        if (npc.fleeTimer > 0) {
          npc.fleeTimer -= dt;
        } else {
          npc.turnTimer -= dt;
          if (npc.turnTimer <= 0) {
            npc.turnTimer = 4 + Math.random() * 5;
            const turn = Math.random() > 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5;
            npc.dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).normalize();
          }
        }

        const curSpeed = npc.fleeTimer > 0 ? npc.speed * 2.4 : npc.speed;
        npc.mesh.position.x += npc.dir.x * curSpeed * dt;
        npc.mesh.position.z += npc.dir.z * curSpeed * dt;
        npc.mesh.rotation.y = Math.atan2(npc.dir.x, npc.dir.z);

        // Articulated walk/flee leg & arm swing
        npc.walkPhase += dt * curSpeed * 3.8;
        const s = Math.sin(npc.walkPhase);
        const amp = npc.fleeTimer > 0 ? 0.72 : 0.45;
        npc.leftLeg.rotation.x = s * amp;
        npc.rightLeg.rotation.x = -s * amp;
        npc.leftArm.rotation.x = -s * amp * 0.8;
        npc.rightArm.rotation.x = s * amp * 0.8;
      }

      // Recycle NPC outside active 3x3 ring
      const dx = npc.mesh.position.x - playerPos.x;
      const dz = npc.mesh.position.z - playerPos.z;
      if (Math.abs(dx) > maxDist || Math.abs(dz) > maxDist) {
        const ang = Math.random() * Math.PI * 2;
        const r = 32 + Math.random() * 45;
        npc.mesh.position.set(playerPos.x + Math.cos(ang) * r, 0, playerPos.z + Math.sin(ang) * r);
        npc.fleeTimer = 0;
        npc.hitTimer = 0;
      }

      blobShadows.addCaster(npc.mesh.position.x, npc.mesh.position.z, 0.45, 0.45, 1.4);
    }
  }
}
