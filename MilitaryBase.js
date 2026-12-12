import * as THREE from 'three';
import { createHumanRig, animateHumanWalk } from './HumanRig.js';
import { buildWeaponPropMesh } from './WeaponSystem.js';

export const MILITARY_BASE = {
  id: 'military_base',
  name: 'FORT VICE MILITARY BASE',
  x: 1320,
  z: -40,
  gateX: 1225,
  gateZ: -40,
  hackBoxX: 1252,
  hackBoxZ: -18,
  helipadX: 1350,
  helipadZ: -40,
  medkitX: 1295,
  medkitZ: -68,
  radius: 95
};

// Curved ocean bridge waypoints from City Island edge (x=1050, z=-43) to Military Base Gate (x=1225, z=-40)
export const BRIDGE_POINTS = [
  { x: 1050, z: -43 },
  { x: 1085, z: -58 },
  { x: 1125, z: -72 },
  { x: 1165, z: -66 },
  { x: 1198, z: -50 },
  { x: 1225, z: -40 }
];

function createBaseSignTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1a0b0e';
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = '#ff2a55';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 88);
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.fillText(text, 256, 48);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the Curved Ocean Bridge and Fort Vice Military Base outside the 2.2km city island,
 * including fortified walls, watchtowers, cover crates, sniper-hackable alarm box (10s stun),
 * helipad, medkit crate, and armed military guards.
 */
export class MilitaryBase {
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.group = new THREE.Group();
    this.guards = [];
    this.hackTimer = 0;
    this.hackCooldown = 0;
    this.medkitTimer = 0;

    this.onGuardShoot = null;
    this.onHitPlayer = null;
    this.onGuardKilled = null;
    this.onHacked = null;

    this._buildBridge();
    this._buildBaseCompound();
    this._spawnGuards();

    scene.add(this.group);
  }

  _addStaticBox(x, y, z, w, h, d, mat, addCollider = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    this.group.add(mesh);

    if (addCollider && this.physicsWorld?.world) {
      const R = this.physicsWorld.RAPIER;
      const rb = this.physicsWorld.world.createRigidBody(
        R.RigidBodyDesc.fixed().setTranslation(x, y, z)
      );
      const col = R.ColliderDesc.cuboid(w * 0.5, h * 0.5, d * 0.5).setFriction(0.2);
      this.physicsWorld.world.createCollider(col, rb);
    }
    return mesh;
  }

  _buildBridge() {
    const deckMat = new THREE.MeshStandardMaterial({ color: '#3b374f', roughness: 0.85 });
    const railMat = new THREE.MeshBasicMaterial({ color: '#ffd166' });
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#272236', roughness: 0.9 });

    for (let i = 0; i < BRIDGE_POINTS.length - 1; i++) {
      const a = BRIDGE_POINTS[i];
      const b = BRIDGE_POINTS[i + 1];
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const len = Math.hypot(b.x - a.x, b.z - a.z) + 3.0;
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);

      const segGroup = new THREE.Group();
      segGroup.position.set(mx, 0, mz);
      segGroup.rotation.y = yaw;

      const deck = new THREE.Mesh(new THREE.BoxGeometry(14, 0.45, len), deckMat);
      deck.position.y = 0.08;
      deck.receiveShadow = true;
      const railL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.75, len), railMat);
      railL.position.set(-6.8, 0.6, 0);
      const railR = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.75, len), railMat);
      railR.position.set(6.8, 0.6, 0);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 3.5, 8), pillarMat);
      pillar.position.y = -1.8;

      segGroup.add(deck, railL, railR, pillar);
      this.group.add(segGroup);

      // Bridge side-rail colliders so cars don't fall off into deep ocean
      if (this.physicsWorld?.world) {
        const R = this.physicsWorld.RAPIER;
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
        const makeRailCol = (offsetX) => {
          const wx = mx + Math.cos(yaw) * offsetX;
          const wz = mz - Math.sin(yaw) * offsetX;
          const rb = this.physicsWorld.world.createRigidBody(
            R.RigidBodyDesc.fixed()
              .setTranslation(wx, 0.7, wz)
              .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
          );
          this.physicsWorld.world.createCollider(R.ColliderDesc.cuboid(0.25, 0.8, len * 0.5), rb);
        };
        makeRailCol(-6.9);
        makeRailCol(6.9);
      }
    }
  }

  _buildBaseCompound() {
    const { x: bx, z: bz } = MILITARY_BASE;
    const groundMat = new THREE.MeshStandardMaterial({ color: '#4d4a44', roughness: 0.92 });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#393f37', roughness: 0.85 });
    const towerMat = new THREE.MeshStandardMaterial({ color: '#2b302a', roughness: 0.8 });
    const crateMat = new THREE.MeshStandardMaterial({ color: '#5c5338', roughness: 0.85 });

    // Base island pad (196m x 176m)
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(196, 176), groundMat);
    pad.rotation.x = -Math.PI * 0.5;
    pad.position.set(bx, 0.04, bz);
    pad.receiveShadow = true;
    this.group.add(pad);

    // Perimeter Walls (West side split for Front Gate at z = -40)
    this._addStaticBox(bx, 2.8, bz - 86, 194, 5.6, 3.2, wallMat); // North
    this._addStaticBox(bx, 2.8, bz + 86, 194, 5.6, 3.2, wallMat); // South
    this._addStaticBox(bx + 96, 2.8, bz, 3.2, 5.6, 174, wallMat); // East
    this._addStaticBox(bx - 96, 2.8, bz - 48, 3.2, 5.6, 76, wallMat); // West-North
    this._addStaticBox(bx - 96, 2.8, bz + 48, 3.2, 5.6, 76, wallMat); // West-South

    // Gate Arch & Sign
    this._addStaticBox(MILITARY_BASE.gateX, 6.2, MILITARY_BASE.gateZ, 3.6, 1.4, 22, wallMat, false);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 3.0),
      new THREE.MeshBasicMaterial({ map: createBaseSignTexture('FORT VICE • RESTRICTED'), side: THREE.DoubleSide })
    );
    sign.position.set(MILITARY_BASE.gateX - 1.9, 6.2, MILITARY_BASE.gateZ);
    sign.rotation.y = -Math.PI * 0.5;
    this.group.add(sign);

    // 4 Corner Watchtowers
    const corners = [
      [bx - 88, bz - 78],
      [bx + 88, bz - 78],
      [bx - 88, bz + 78],
      [bx + 88, bz + 78]
    ];
    for (const [tx, tz] of corners) {
      this._addStaticBox(tx, 6, tz, 7, 12, 7, towerMat);
    }

    // Military Hangar & Barracks (solid roof!)
    this._addStaticBox(bx + 5, 4.5, bz - 46, 34, 9, 22, wallMat);
    this._addStaticBox(bx - 12, 3.5, bz + 44, 28, 7, 18, wallMat);

    // Tactical Cover Crates between Gate and Helipad
    const crates = [
      [bx - 55, bz - 12, 5, 2.4, 5],
      [bx - 42, bz + 12, 6, 2.4, 4],
      [bx - 20, bz - 8, 5, 2.6, 6],
      [bx + 5, bz + 14, 6, 2.4, 5],
      [bx - 62, bz - 35, 4, 2.2, 4]
    ];
    for (const [cx, cz, cw, ch, cd] of crates) {
      this._addStaticBox(cx, ch * 0.5, cz, cw, ch, cd, crateMat);
    }

    // Helipad Circle + "H" Marking
    const padCircle = new THREE.Mesh(
      new THREE.CircleGeometry(10, 28),
      new THREE.MeshBasicMaterial({ color: '#1e293b' })
    );
    padCircle.rotation.x = -Math.PI * 0.5;
    padCircle.position.set(MILITARY_BASE.helipadX, 0.08, MILITARY_BASE.helipadZ);
    const padRing = new THREE.Mesh(
      new THREE.RingGeometry(8.8, 9.8, 28),
      new THREE.MeshBasicMaterial({ color: '#ffd166', side: THREE.DoubleSide })
    );
    padRing.rotation.x = -Math.PI * 0.5;
    padRing.position.set(MILITARY_BASE.helipadX, 0.09, MILITARY_BASE.helipadZ);
    this.group.add(padCircle, padRing);

    const hBarMat = new THREE.MeshBasicMaterial({ color: '#ffd166' });
    const hLeft = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 7.5), hBarMat);
    hLeft.rotation.x = -Math.PI * 0.5;
    hLeft.position.set(MILITARY_BASE.helipadX - 2.4, 0.1, MILITARY_BASE.helipadZ);
    const hRight = hLeft.clone();
    hRight.position.x = MILITARY_BASE.helipadX + 2.4;
    const hMid = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 1.4), hBarMat);
    hMid.rotation.x = -Math.PI * 0.5;
    hMid.position.set(MILITARY_BASE.helipadX, 0.1, MILITARY_BASE.helipadZ);
    this.group.add(hLeft, hRight, hMid);

    // Sniper Hack Box (glowing orange/cyan security terminal)
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 2.2, 6),
      new THREE.MeshStandardMaterial({ color: '#1e293b' })
    );
    post.position.set(MILITARY_BASE.hackBoxX, 1.1, MILITARY_BASE.hackBoxZ);
    this.hackBoxMat = new THREE.MeshStandardMaterial({
      color: '#ff5400',
      emissive: '#ff5400',
      emissiveIntensity: 1.4
    });
    this.hackBoxMesh = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), this.hackBoxMat);
    this.hackBoxMesh.position.set(MILITARY_BASE.hackBoxX, 2.6, MILITARY_BASE.hackBoxZ);
    this.group.add(post, this.hackBoxMesh);

    // Medkit Pickup Crate inside base
    this.medkitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.65, 0.9),
      new THREE.MeshStandardMaterial({ color: '#4ade80', emissive: '#4ade80', emissiveIntensity: 0.9 })
    );
    this.medkitMesh.position.set(MILITARY_BASE.medkitX, 0.55, MILITARY_BASE.medkitZ);
    this.group.add(this.medkitMesh);
  }

  _spawnGuards() {
    const spots = [
      [MILITARY_BASE.gateX + 14, MILITARY_BASE.gateZ - 12],
      [MILITARY_BASE.gateX + 16, MILITARY_BASE.gateZ + 12],
      [MILITARY_BASE.x - 10, MILITARY_BASE.z - 20],
      [MILITARY_BASE.x + 15, MILITARY_BASE.z + 15],
      [MILITARY_BASE.helipadX - 18, MILITARY_BASE.helipadZ]
    ];
    for (const [gx, gz] of spots) {
      const rigObj = createHumanRig({
        shirtColor: '#3f6212',
        pantsColor: '#1a2e05',
        skinColor: '#d8a48f',
        isCop: true,
        castShadow: false
      });
      const gun = buildWeaponPropMesh('M4');
      gun.position.set(0, -0.26, 0.04);
      gun.rotation.x = Math.PI * 0.5;
      rigObj.parts.rightElbow.add(gun);

      rigObj.root.position.set(gx, 0, gz);
      this.scene.add(rigObj.root);
      this.guards.push({
        mesh: rigObj.root,
        parts: rigObj.parts,
        homeX: gx,
        homeZ: gz,
        hp: 110,
        dead: false,
        deadTimer: 0,
        attackCooldown: 0.8 + Math.random() * 0.8,
        walkPhase: Math.random() * 6
      });
    }
  }

  isPlayerInside(pos) {
    return (
      Math.abs(pos.x - MILITARY_BASE.x) < 96 &&
      Math.abs(pos.z - MILITARY_BASE.z) < 86
    );
  }

  triggerHack() {
    if (this.hackTimer > 0 || this.hackCooldown > 0) return false;
    this.hackTimer = 10.0;
    this.hackCooldown = 14.0;
    this.hackBoxMat.color.setHex(0x2ce8f5);
    this.hackBoxMat.emissive.setHex(0x2ce8f5);
    if (this.onHacked) this.onHacked();
    return true;
  }

  tryShootHackBox(origin, rayDir, maxRange) {
    if (this.hackTimer > 0 || this.hackCooldown > 0) return null;
    const tx = MILITARY_BASE.hackBoxX - origin.x;
    const ty = 2.6 - origin.y;
    const tz = MILITARY_BASE.hackBoxZ - origin.z;
    const proj = tx * rayDir.x + ty * rayDir.y + tz * rayDir.z;
    if (proj < 0.5 || proj > maxRange) return null;
    const cx = origin.x + rayDir.x * proj - MILITARY_BASE.hackBoxX;
    const cy = origin.y + rayDir.y * proj - 2.6;
    const cz = origin.z + rayDir.z * proj - MILITARY_BASE.hackBoxZ;
    if (cx * cx + cy * cy + cz * cz < 1.35 * 1.35) {
      this.triggerHack();
      return origin.clone().addScaledVector(rayDir, proj);
    }
    return null;
  }

  tryShootGuard(origin, rayDir, maxRange, damage) {
    let best = null;
    let bestT = maxRange;
    for (const g of this.guards) {
      if (g.dead) continue;
      const tx = g.mesh.position.x - origin.x;
      const ty = 1.1 - origin.y;
      const tz = g.mesh.position.z - origin.z;
      const proj = tx * rayDir.x + ty * rayDir.y + tz * rayDir.z;
      if (proj < 0.5 || proj > bestT) continue;
      const cx = origin.x + rayDir.x * proj - g.mesh.position.x;
      const cy = origin.y + rayDir.y * proj - 1.1;
      const cz = origin.z + rayDir.z * proj - g.mesh.position.z;
      if (cx * cx + cz * cz < 0.9 * 0.9 && Math.abs(cy) < 1.15) {
        bestT = proj;
        best = g;
      }
    }
    if (!best) return null;
    best.hp -= damage;
    if (best.hp <= 0) {
      best.dead = true;
      best.deadTimer = 25;
      if (this.onGuardKilled) this.onGuardKilled(best);
    }
    return { guard: best, hitPos: origin.clone().addScaledVector(rayDir, bestT) };
  }

  tryMeleeGuard(origin, fwdDir, range, damage) {
    for (const g of this.guards) {
      if (g.dead) continue;
      const dx = g.mesh.position.x - origin.x;
      const dz = g.mesh.position.z - origin.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > range * range) continue;
      const dot = (dx * fwdDir.x + dz * fwdDir.z) / (Math.sqrt(d2) || 1);
      if (dot > 0.1) {
        g.hp -= damage;
        if (g.hp <= 0) {
          g.dead = true;
          g.deadTimer = 25;
          if (this.onGuardKilled) this.onGuardKilled(g);
        }
        return true;
      }
    }
    return false;
  }

  explodeAt(center, radius = 10) {
    const r2 = radius * radius;
    for (const g of this.guards) {
      if (g.dead) continue;
      const dx = g.mesh.position.x - center.x;
      const dz = g.mesh.position.z - center.z;
      if (dx * dx + dz * dz <= r2) {
        g.hp = 0;
        g.dead = true;
        g.deadTimer = 25;
        if (this.onGuardKilled) this.onGuardKilled(g);
      }
    }
  }

  update(dt, playerPos, playerObj) {
    if (this.hackTimer > 0) {
      this.hackTimer = Math.max(0, this.hackTimer - dt);
      if (this.hackTimer === 0) {
        this.hackBoxMat.color.setHex(0xff5400);
        this.hackBoxMat.emissive.setHex(0xff5400);
      }
    }
    if (this.hackCooldown > 0) this.hackCooldown = Math.max(0, this.hackCooldown - dt);

    this.hackBoxMesh.rotation.y += dt * 1.5;

    // Medkit pickup inside base
    if (this.medkitTimer > 0) {
      this.medkitTimer -= dt;
      this.medkitMesh.visible = false;
    } else {
      this.medkitMesh.visible = true;
      this.medkitMesh.rotation.y += dt * 2;
      if (
        playerObj &&
        playerObj.hp < 100 &&
        Math.hypot(playerPos.x - MILITARY_BASE.medkitX, playerPos.z - MILITARY_BASE.medkitZ) < 2.4
      ) {
        playerObj.hp = Math.min(100, playerObj.hp + 60);
        this.medkitTimer = 20;
      }
    }

    // Proximity trigger on Hack Box if player walks up to it
    if (
      this.hackTimer <= 0 &&
      this.hackCooldown <= 0 &&
      Math.hypot(playerPos.x - MILITARY_BASE.hackBoxX, playerPos.z - MILITARY_BASE.hackBoxZ) < 2.6
    ) {
      this.triggerHack();
    }

    const inside = this.isPlayerInside(playerPos);
    const stunned = this.hackTimer > 0;

    for (const g of this.guards) {
      if (g.dead) {
        g.deadTimer -= dt;
        g.parts.rig.rotation.x = THREE.MathUtils.lerp(g.parts.rig.rotation.x, -Math.PI * 0.48, Math.min(1, dt * 10));
        if (g.deadTimer <= 0) {
          g.dead = false;
          g.hp = 110;
          g.mesh.position.set(g.homeX, 0, g.homeZ);
          g.parts.rig.rotation.set(0, 0, 0);
        }
        continue;
      }

      if (stunned) {
        // Guards stunned for 10s when Hack Box is sniped
        g.parts.rig.rotation.x = 0.25;
        animateHumanWalk(g.parts, dt, 0, false, g);
        continue;
      }
      g.parts.rig.rotation.x = 0;

      if (inside) {
        const dx = playerPos.x - g.mesh.position.x;
        const dz = playerPos.z - g.mesh.position.z;
        const dist = Math.hypot(dx, dz) || 1;
        g.mesh.rotation.y = Math.atan2(dx, dz);

        if (dist > 14) {
          g.mesh.position.x += (dx / dist) * 4.2 * dt;
          g.mesh.position.z += (dz / dist) * 4.2 * dt;
          animateHumanWalk(g.parts, dt, 4.2, false, g);
        } else {
          animateHumanWalk(g.parts, dt, 0, false, g);
        }

        g.parts.rightArm.rotation.x = -1.45;
        g.attackCooldown -= dt;
        if (g.attackCooldown <= 0 && dist < 48) {
          g.attackCooldown = 1.65;
          if (this.onGuardShoot) {
            this.onGuardShoot(
              new THREE.Vector3(g.mesh.position.x, 1.35, g.mesh.position.z),
              new THREE.Vector3(playerPos.x, playerPos.y + 1.1, playerPos.z)
            );
          }
          if (this.onHitPlayer) this.onHitPlayer(8);
        }
      } else {
        animateHumanWalk(g.parts, dt, 0, false, g);
      }
    }
  }
}
