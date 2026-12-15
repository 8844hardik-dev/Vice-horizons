import * as THREE from 'three';
import { createHumanRig, animateHumanWalk } from './HumanRig.js';
import { buildWeaponPropMesh } from './WeaponSystem.js';

export const CLUB_EXTERIOR = {
  id: 'club_malibu',
  name: 'CLUB MALIBU',
  x: 570,
  z: -530,
  entryX: 570,
  entryZ: -521.8,
  exitReturnX: 570,
  exitReturnZ: -517.5
};

export const CLUB_ROOM = {
  x: 570,
  y: 260,
  z: -530,
  exitX: 570,
  exitZ: -517.5,
  barX: 579.5,
  barZ: -534,
  vipX: 558.5,
  vipZ: -532
};

function createClubSignTex() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#120720';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#ff2a85';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ff2a85';
  ctx.fillText('CLUB MALIBU', 256, 50);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = '#2ce8f5';
  ctx.fillText('BAR  •  VIP LOUNGE  •  DANCE', 256, 94);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Walkable Nightclub & Bar Interior ("CLUB MALIBU"):
 * - Exterior building in Vice Point with glowing Entry Circle
 * - Isolated walkable interior room (dance floor, DJ booth, Bar counter + Bartender,
 *   Premium VIP Lounge stage, Club NPCs, and hostile Club Guards if you attack inside).
 */
export class ClubInterior {
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.inClub = false;
    this._cooldown = 0;

    this.extGroup = new THREE.Group();
    this.intGroup = new THREE.Group();
    this.intGroup.visible = false;

    this.danceTiles = [];
    this.clubNpcs = [];
    this.guards = [];
    this.vipDancer = null;
    this.bartender = null;
    this._tileTimer = 0;

    this.onGuardShoot = null;
    this.onHitPlayer = null;
    this.onEnterClub = null;
    this.onExitClub = null;

    this._buildExterior();
    this._buildInterior();

    scene.add(this.extGroup);
    scene.add(this.intGroup);
  }

  _buildExterior() {
    const wallMat = new THREE.MeshStandardMaterial({ color: '#1b102b', roughness: 0.7 });
    const neonPink = new THREE.MeshBasicMaterial({ color: '#ff2a85' });
    const neonCyan = new THREE.MeshBasicMaterial({ color: '#2ce8f5' });

    const { x, z } = CLUB_EXTERIOR;
    const building = new THREE.Mesh(new THREE.BoxGeometry(16, 8.5, 13), wallMat);
    building.position.set(x, 4.25, z);
    building.receiveShadow = true;

    const trim = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.4, 13.4), neonPink);
    trim.position.set(x, 8.4, z);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 3),
      new THREE.MeshBasicMaterial({ map: createClubSignTex() })
    );
    sign.position.set(x, 10.2, z + 6.6);

    // Entrance awning & double doors
    const awning = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.3, 2.4), neonCyan);
    awning.position.set(x, 3.6, z + 7.4);
    const door = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.2, 0.2), new THREE.MeshBasicMaterial({ color: '#2b123f' }));
    door.position.set(x, 1.6, z + 6.55);

    this.extRing = new THREE.Mesh(
      new THREE.RingGeometry(1.7, 2.15, 28),
      new THREE.MeshBasicMaterial({ color: '#ff2a85', transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    this.extRing.rotation.x = -Math.PI / 2;
    this.extRing.position.set(CLUB_EXTERIOR.entryX, 0.08, CLUB_EXTERIOR.entryZ);

    this.extGroup.add(building, trim, sign, awning, door, this.extRing);
  }

  _buildInterior() {
    const cx = CLUB_ROOM.x;
    const cy = CLUB_ROOM.y;
    const cz = CLUB_ROOM.z;

    // Static Rapier floor & walls for isolated interior room (32m x 28m) at y=260
    this.physicsWorld.createStaticBox(cx, cy - 0.5, cz, 34, 1, 30);
    this.physicsWorld.createStaticBox(cx, cy + 3.5, cz - 14.5, 34, 7, 1);
    this.physicsWorld.createStaticBox(cx, cy + 3.5, cz + 14.5, 34, 7, 1);
    this.physicsWorld.createStaticBox(cx - 16.5, cy + 3.5, cz, 1, 7, 30);
    this.physicsWorld.createStaticBox(cx + 16.5, cy + 3.5, cz, 1, 7, 30);

    const floorMat = new THREE.MeshStandardMaterial({ color: '#140c24', roughness: 0.4, metalness: 0.4 });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#1e1033', roughness: 0.75 });
    const pinkMat = new THREE.MeshBasicMaterial({ color: '#ff2a85' });
    const cyanMat = new THREE.MeshBasicMaterial({ color: '#2ce8f5' });
    const goldMat = new THREE.MeshBasicMaterial({ color: '#ffd166' });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(32, 28), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, cy + 0.01, cz);
    this.intGroup.add(floor);

    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(32, 28), wallMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(cx, cy + 6.8, cz);
    this.intGroup.add(ceil);

    // 4 Interior Walls + Neon strips
    const backW = new THREE.Mesh(new THREE.BoxGeometry(32, 7, 0.5), wallMat);
    backW.position.set(cx, cy + 3.5, cz - 14);
    const frontW = backW.clone();
    frontW.position.set(cx, cy + 3.5, cz + 14);
    const leftW = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 28), wallMat);
    leftW.position.set(cx - 16, cy + 3.5, cz);
    const rightW = leftW.clone();
    rightW.position.set(cx + 16, cy + 3.5, cz);
    this.intGroup.add(backW, frontW, leftW, rightW);

    const neonStrip = new THREE.Mesh(new THREE.BoxGeometry(31, 0.25, 0.25), pinkMat);
    neonStrip.position.set(cx, cy + 5.8, cz - 13.6);
    this.intGroup.add(neonStrip);

    // Animated Neon Dance Floor (4x4 tiles)
    const tileColors = ['#ff2a85', '#2ce8f5', '#ffd166', '#a855f7'];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const mat = new THREE.MeshBasicMaterial({
          color: tileColors[(r + c) % tileColors.length],
          transparent: true,
          opacity: 0.45
        });
        const tile = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), mat);
        tile.rotation.x = -Math.PI / 2;
        tile.position.set(cx - 3.3 + c * 2.2, cy + 0.03, cz - 3.3 + r * 2.2);
        this.intGroup.add(tile);
        this.danceTiles.push(tile);
      }
    }

    // DJ Booth at North end
    const djBooth = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.3, 1.8), new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3 }));
    djBooth.position.set(cx, cy + 0.65, cz - 10.5);
    const djTrim = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.15, 1.9), cyanMat);
    djTrim.position.set(cx, cy + 1.32, cz - 10.5);
    this.intGroup.add(djBooth, djTrim);

    // Bar Counter (East side) + Neon Bottles + Bartender
    const barCounter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 8.5), new THREE.MeshStandardMaterial({ color: '#2b1438', roughness: 0.4 }));
    barCounter.position.set(CLUB_ROOM.barX + 1.4, cy + 0.6, CLUB_ROOM.barZ);
    const barTop = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, 8.8), goldMat);
    barTop.position.set(CLUB_ROOM.barX + 1.4, cy + 1.24, CLUB_ROOM.barZ);
    this.intGroup.add(barCounter, barTop);

    for (let i = 0; i < 6; i++) {
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.09, 0.36, 6),
        i % 2 === 0 ? cyanMat : pinkMat
      );
      bottle.position.set(CLUB_ROOM.barX + 1.6, cy + 1.48, CLUB_ROOM.barZ - 3 + i * 1.1);
      this.intGroup.add(bottle);
    }

    this.bartender = createHumanRig({ shirtColor: '#ffffff', pantsColor: '#0f172a', hasCollar: true });
    this.bartender.root.position.set(CLUB_ROOM.barX + 3.1, cy, CLUB_ROOM.barZ);
    this.bartender.root.rotation.y = -Math.PI * 0.5;
    this.intGroup.add(this.bartender.root);

    // Premium VIP Lounge (West side: stage + velvet rope + clothed VIP dancer)
    const vipStage = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.45, 7.5), new THREE.MeshStandardMaterial({ color: '#240b36', roughness: 0.35 }));
    vipStage.position.set(CLUB_ROOM.vipX, cy + 0.225, CLUB_ROOM.vipZ);
    const vipRing = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.08, 8, 24), pinkMat);
    vipRing.rotation.x = Math.PI / 2;
    vipRing.position.set(CLUB_ROOM.vipX, cy + 0.48, CLUB_ROOM.vipZ);
    const vipPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 6.2, 8), goldMat);
    vipPole.position.set(CLUB_ROOM.vipX, cy + 3.3, CLUB_ROOM.vipZ);
    this.intGroup.add(vipStage, vipRing, vipPole);

    this.vipDancer = createHumanRig({
      shirtColor: '#ff2a85',
      pantsColor: '#1e1b2e',
      hairColor: '#ffd166',
      hasShades: true
    });
    this.vipDancer.root.position.set(CLUB_ROOM.vipX, cy + 0.45, CLUB_ROOM.vipZ + 0.8);
    this.intGroup.add(this.vipDancer.root);

    // 3 Club Patrons on dance floor
    const patronCoords = [
      [cx - 2.2, cz - 1.5, '#2ce8f5'],
      [cx + 2.4, cz + 1.2, '#ffd166'],
      [cx - 1.2, cz + 2.8, '#c77dff']
    ];
    for (const [px, pz, col] of patronCoords) {
      const rig = createHumanRig({ shirtColor: col, pantsColor: '#1f2937', hasShades: true });
      rig.root.position.set(px, cy, pz);
      this.intGroup.add(rig.root);
      this.clubNpcs.push({
        mesh: rig.root,
        parts: rig.parts,
        phase: Math.random() * 6,
        hp: 80,
        dead: false
      });
    }

    // Glowing Exit Circle at South door
    this.exitRing = new THREE.Mesh(
      new THREE.RingGeometry(1.5, 1.95, 24),
      new THREE.MeshBasicMaterial({ color: '#2ce8f5', transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    this.exitRing.rotation.x = -Math.PI / 2;
    this.exitRing.position.set(CLUB_ROOM.exitX, cy + 0.08, CLUB_ROOM.exitZ);
    this.intGroup.add(this.exitRing);
  }

  isNearBar(playerPos) {
    if (!this.inClub) return false;
    return Math.hypot(playerPos.x - CLUB_ROOM.barX, playerPos.z - CLUB_ROOM.barZ) < 4.2;
  }

  _spawnClubGuards() {
    if (this.guards.length >= 2) return;
    const spots = [
      [CLUB_ROOM.x - 6, CLUB_ROOM.z + 8],
      [CLUB_ROOM.x + 6, CLUB_ROOM.z + 8]
    ];
    for (const [gx, gz] of spots) {
      const rig = createHumanRig({ shirtColor: '#111827', pantsColor: '#090d16', hasShades: true, hasCollar: true });
      const gun = buildWeaponPropMesh('PISTOL');
      gun.position.set(0, -0.26, 0.04);
      gun.rotation.x = Math.PI * 0.5;
      rig.parts.rightElbow.add(gun);
      rig.root.position.set(gx, CLUB_ROOM.y, gz);
      this.intGroup.add(rig.root);
      this.guards.push({
        mesh: rig.root,
        parts: rig.parts,
        hp: 100,
        dead: false,
        walkPhase: 0,
        shootCooldown: 0.8
      });
    }
  }

  clearGuards() {
    for (const g of this.guards) {
      this.intGroup.remove(g.mesh);
    }
    this.guards.length = 0;
    for (const n of this.clubNpcs) {
      n.dead = false;
      n.hp = 80;
      n.mesh.visible = true;
    }
  }

  tryAttackInside(origin, fwdDir, range = 4.0, damage = 35) {
    if (!this.inClub) return false;
    let hit = false;
    for (const g of this.guards) {
      if (g.dead) continue;
      const d = Math.hypot(g.mesh.position.x - origin.x, g.mesh.position.z - origin.z);
      if (d <= range) {
        g.hp -= damage;
        hit = true;
        if (g.hp <= 0) {
          g.dead = true;
          g.mesh.visible = false;
        }
      }
    }
    for (const n of this.clubNpcs) {
      if (n.dead) continue;
      const d = Math.hypot(n.mesh.position.x - origin.x, n.mesh.position.z - origin.z);
      if (d <= range) {
        n.hp -= damage;
        hit = true;
        if (n.hp <= 0) {
          n.dead = true;
          n.mesh.visible = false;
        }
        this._spawnClubGuards();
      }
    }
    return hit;
  }

  update(dt, player, inVehicle) {
    if (this._cooldown > 0) this._cooldown -= dt;
    this.extRing.rotation.z += dt * 1.4;

    if (!this.inClub) {
      if (!inVehicle && this._cooldown <= 0) {
        const d = Math.hypot(player.position.x - CLUB_EXTERIOR.entryX, player.position.z - CLUB_EXTERIOR.entryZ);
        if (d < 2.2) {
          this.inClub = true;
          this._cooldown = 1.6;
          this.intGroup.visible = true;
          player.inInterior = true;
          player.body.setTranslation({ x: CLUB_ROOM.x, y: CLUB_ROOM.y + 1.5, z: CLUB_ROOM.z + 7.5 }, true);
          player.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
          if (this.onEnterClub) this.onEnterClub();
        }
      }
      return;
    }

    // Inside Club Malibu
    this.exitRing.rotation.z -= dt * 1.6;
    this._tileTimer += dt;
    if (this._tileTimer > 0.35) {
      this._tileTimer = 0;
      const cols = ['#ff2a85', '#2ce8f5', '#ffd166', '#a855f7'];
      for (let i = 0; i < this.danceTiles.length; i++) {
        this.danceTiles[i].material.color.set(cols[(i + Math.floor(performance.now() / 350)) % cols.length]);
      }
    }

    // Animate VIP Stage Dancer & Club Patrons
    const t = performance.now() * 0.004;
    if (this.vipDancer) {
      this.vipDancer.root.rotation.y = Math.sin(t * 0.7) * 0.9;
      this.vipDancer.parts.rig.position.y = Math.abs(Math.sin(t * 2)) * 0.08;
      this.vipDancer.parts.leftArm.rotation.z = 0.6 + Math.sin(t * 2) * 0.35;
      this.vipDancer.parts.rightArm.rotation.z = -0.6 - Math.sin(t * 2) * 0.35;
    }
    for (const n of this.clubNpcs) {
      if (n.dead) continue;
      n.phase += dt * 4.5;
      n.parts.rig.position.y = Math.abs(Math.sin(n.phase)) * 0.06;
      n.mesh.rotation.y += dt * 0.6;
    }

    // Update Hostile Club Guards
    for (const g of this.guards) {
      if (g.dead) continue;
      const dx = player.position.x - g.mesh.position.x;
      const dz = player.position.z - g.mesh.position.z;
      const dist = Math.hypot(dx, dz) || 1;
      g.mesh.rotation.y = Math.atan2(dx, dz);

      if (dist > 5.0) {
        g.mesh.position.x += (dx / dist) * 4.2 * dt;
        g.mesh.position.z += (dz / dist) * 4.2 * dt;
        animateHumanWalk(g.parts, dt, 4.2, false, g);
      } else {
        animateHumanWalk(g.parts, dt, 0, false, g);
      }

      g.shootCooldown -= dt;
      if (g.shootCooldown <= 0 && dist < 24) {
        g.shootCooldown = 1.1;
        g.parts.rightArm.rotation.x = -1.45;
        if (this.onGuardShoot) {
          this.onGuardShoot(
            new THREE.Vector3(g.mesh.position.x, CLUB_ROOM.y + 1.4, g.mesh.position.z),
            new THREE.Vector3(player.position.x, player.position.y + 1.1, player.position.z)
          );
        }
        if (this.onHitPlayer) this.onHitPlayer(10);
      }
    }

    // Check Exit Circle -> leave club & clear all guards
    if (this._cooldown <= 0) {
      const dExit = Math.hypot(player.position.x - CLUB_ROOM.exitX, player.position.z - CLUB_ROOM.exitZ);
      if (dExit < 2.1) {
        this.inClub = false;
        this._cooldown = 1.6;
        this.intGroup.visible = false;
        this.clearGuards();
        player.inInterior = false;
        player.body.setTranslation({ x: CLUB_EXTERIOR.exitReturnX, y: 1.5, z: CLUB_EXTERIOR.exitReturnZ }, true);
        player.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        if (this.onExitClub) this.onExitClub();
      }
    }
  }
}
