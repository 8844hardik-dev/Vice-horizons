import * as THREE from 'three';
import { WORLD_CONFIG } from '../config/worldConfig.js';

const SHIRT_COLORS = ['#ff6b9d', '#ffe066', '#72efdd', '#c77dff', '#ffffff'];

/**
 * Lightweight pooled sidewalk NPCs with simple patrol steering and blob shadows.
 * Recycles seamlessly around the player within the active 3x3 chunk ring.
 */
export class NPCManager {
  constructor(scene) {
    this.scene = scene;
    this.npcs = [];

    const legGeo = new THREE.BoxGeometry(0.38, 0.75, 0.25);
    const torsoGeo = new THREE.BoxGeometry(0.46, 0.6, 0.28);
    const headGeo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
    const legMat = new THREE.MeshStandardMaterial({ color: '#2b2d42', roughness: 0.9 });
    const headMat = new THREE.MeshStandardMaterial({ color: '#d8a48f', roughness: 0.8 });

    for (let i = 0; i < WORLD_CONFIG.MAX_NPCS; i++) {
      const group = new THREE.Group();
      const legs = new THREE.Mesh(legGeo, legMat);
      legs.position.y = 0.375;
      const torso = new THREE.Mesh(
        torsoGeo,
        new THREE.MeshStandardMaterial({
          color: SHIRT_COLORS[i % SHIRT_COLORS.length],
          roughness: 0.75
        })
      );
      torso.position.y = 1.05;
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.y = 1.54;
      group.add(legs, torso, head);

      const angle = (i / WORLD_CONFIG.MAX_NPCS) * Math.PI * 2;
      const dist = 18 + (i % 4) * 14;
      group.position.set(Math.cos(angle) * dist - 40, 0, Math.sin(angle) * dist - 40);
      scene.add(group);

      this.npcs.push({
        mesh: group,
        dir: i % 2 === 0 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1),
        speed: 1.5 + (i % 3) * 0.35,
        turnTimer: 3 + (i % 5) * 2
      });
    }
  }

  update(dt, playerPos, blobShadows) {
    const maxDist = WORLD_CONFIG.CHUNK_SIZE * 1.3;

    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      npc.turnTimer -= dt;
      if (npc.turnTimer <= 0) {
        npc.turnTimer = 4 + Math.random() * 5;
        const turn = Math.random() > 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5;
        npc.dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).normalize();
      }

      npc.mesh.position.x += npc.dir.x * npc.speed * dt;
      npc.mesh.position.z += npc.dir.z * npc.speed * dt;
      npc.mesh.rotation.y = Math.atan2(npc.dir.x, npc.dir.z);

      // Recycle NPC if it falls outside active 3x3 ring
      const dx = npc.mesh.position.x - playerPos.x;
      const dz = npc.mesh.position.z - playerPos.z;
      if (Math.abs(dx) > maxDist || Math.abs(dz) > maxDist) {
        const ang = Math.random() * Math.PI * 2;
        const r = 32 + Math.random() * 45;
        npc.mesh.position.set(playerPos.x + Math.cos(ang) * r, 0, playerPos.z + Math.sin(ang) * r);
      }

      blobShadows.addCaster(npc.mesh.position.x, npc.mesh.position.z, 0.45, 0.45, 1.4);
    }
  }
}
