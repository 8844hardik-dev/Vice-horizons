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
  ctx.fillText('BAR  •  VIP LOUNGE  •  2ND FLOOR', 256, 94);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Walkable 2-Floor Nightclub & Bar Interior ("CLUB MALIBU"):
 * - Exterior building in Vice Point with glowing Entry Circle
 * - Bright, richly decorated 2-floor interior:
 *   Ground floor: Dance floor, DJ booth + speaker stacks, Bar + stools + shelves,
 *   VIP stage, Lounge booths, Stairs to 2nd Floor Mezzanine.
 *   2nd floor: Mezzanine balcony overlooking dance floor, neon railings, VIP lounge sofas & tables.
 * - Mix of dancing NPCs and seated NPCs (on bar stools & sofas).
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
    this.eqBars = [];
    this.spotBeams = [];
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

  _addSofaBooth(x, y, z, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const velvetMat = new THREE.MeshStandardMaterial({ color: '#7a1248', roughness: 0.6 });
    const baseMat = new THREE.MeshStandardMaterial({ color: '#181024', roughness: 0.5 });
    const tableMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.25, metalness: 0.5 });
    const neonTrim = new THREE.MeshBasicMaterial({ color: '#2ce8f5' });

    const seat = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.5, 1.2), velvetMat);
    seat.position.set(0, 0.25, -0.75);
    const back = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.0, 0.3), velvetMat);
    back.position.set(0, 0.75, -1.25);

    const table = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.65, 1.0), tableMat);
    table.position.set(0, 0.325, 0.55);
    const tableRim = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.06, 1.08), neonTrim);
    tableRim.position.set(0, 0.66, 0.55);

    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.26, 8), new THREE.MeshBasicMaterial({ color: '#ffd166' }));
    lamp.position.set(0, 0.82, 0.55);

    g.add(seat, back, table, tableRim, lamp);
    this.intGroup.add(g);
  }

  _buildInterior() {
    const cx = CLUB_ROOM.x;
    const cy = CLUB_ROOM.y;
    const cz = CLUB_ROOM.z;

    // Static Rapier floor & outer walls (32m x 28m, 9.6m tall for 2 floors)
    this.physicsWorld.createStaticBox(cx, cy - 0.5, cz, 34, 1, 30);
    this.physicsWorld.createStaticBox(cx, cy + 4.8, cz - 14.5, 34, 9.6, 1);
    this.physicsWorld.createStaticBox(cx, cy + 4.8, cz + 14.5, 34, 9.6, 1);
    this.physicsWorld.createStaticBox(cx - 16.5, cy + 4.8, cz, 1, 9.6, 30);
    this.physicsWorld.createStaticBox(cx + 16.5, cy + 4.8, cz, 1, 9.6, 30);

    // Interior Lighting (Bright, vibrant, zero sun bleed)
    const danceLight = new THREE.PointLight('#ff2a85', 45, 32, 1.4);
    danceLight.position.set(cx, cy + 7.2, cz);
    const barLight = new THREE.PointLight('#ffd166', 32, 22, 1.5);
    barLight.position.set(CLUB_ROOM.barX - 1.0, cy + 3.6, CLUB_ROOM.barZ);
    const vipLight = new THREE.PointLight('#2ce8f5', 32, 22, 1.5);
    vipLight.position.set(CLUB_ROOM.vipX + 1.5, cy + 3.6, CLUB_ROOM.vipZ);
    const upperLight = new THREE.PointLight('#c77dff', 38, 28, 1.4);
    upperLight.position.set(cx - 2, cy + 8.4, cz - 8);
    this.intGroup.add(danceLight, barLight, vipLight, upperLight);

    const floorMat = new THREE.MeshStandardMaterial({ color: '#1b1130', roughness: 0.62, metalness: 0.18 });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#261442', roughness: 0.72, metalness: 0.1 });
    const mezzMat = new THREE.MeshStandardMaterial({ color: '#22143a', roughness: 0.55, metalness: 0.2 });
    const pinkMat = new THREE.MeshBasicMaterial({ color: '#ff2a85' });
    const cyanMat = new THREE.MeshBasicMaterial({ color: '#2ce8f5' });
    const goldMat = new THREE.MeshBasicMaterial({ color: '#ffd166' });
    const purpleMat = new THREE.MeshBasicMaterial({ color: '#c77dff' });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(32, 28), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, cy + 0.01, cz);
    this.intGroup.add(floor);

    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(32, 28), wallMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(cx, cy + 9.4, cz);
    this.intGroup.add(ceil);

    // 4 Interior Walls + Double-Height Neon Strips
    const backW = new THREE.Mesh(new THREE.BoxGeometry(32, 9.6, 0.5), wallMat);
    backW.position.set(cx, cy + 4.8, cz - 14);
    const frontW = backW.clone();
    frontW.position.set(cx, cy + 4.8, cz + 14);
    const leftW = new THREE.Mesh(new THREE.BoxGeometry(0.5, 9.6, 28), wallMat);
    leftW.position.set(cx - 16, cy + 4.8, cz);
    const rightW = leftW.clone();
    rightW.position.set(cx + 16, cy + 4.8, cz);
    this.intGroup.add(backW, frontW, leftW, rightW);

    const neonN = new THREE.Mesh(new THREE.BoxGeometry(30, 0.22, 0.2), pinkMat);
    neonN.position.set(cx, cy + 7.6, cz - 13.65);
    const neonW = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 26), cyanMat);
    neonW.position.set(cx - 15.65, cy + 7.6, cz);
    const neonE = neonW.clone();
    neonE.position.set(cx + 15.65, cy + 7.6, cz);
    this.intGroup.add(neonN, neonW, neonE);

    // Animated Neon Dance Floor (4x4 tiles)
    const tileColors = ['#ff2a85', '#2ce8f5', '#ffd166', '#a855f7'];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const mat = new THREE.MeshBasicMaterial({
          color: tileColors[(r + c) % tileColors.length],
          transparent: true,
          opacity: 0.62
        });
        const tile = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), mat);
        tile.rotation.x = -Math.PI / 2;
        tile.position.set(cx - 3.3 + c * 2.2, cy + 0.03, cz - 3.3 + r * 2.2);
        this.intGroup.add(tile);
        this.danceTiles.push(tile);
      }
    }

    // Overhead Disco Truss & Rotating Spotlight Cones
    const truss = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.25, 9.5), new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.7 }));
    truss.position.set(cx, cy + 8.6, cz);
    this.intGroup.add(truss);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(2.4, 7.6, 14, 1, true),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#ff2a85' : '#2ce8f5',
          transparent: true,
          opacity: 0.14,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      cone.position.set(cx + Math.cos(a) * 2.6, cy + 4.7, cz + Math.sin(a) * 2.6);
      cone.rotation.z = Math.cos(a) * 0.22;
      cone.rotation.x = Math.sin(a) * 0.22;
      this.intGroup.add(cone);
      this.spotBeams.push(cone);
    }

    // DJ Booth + Turntables + Speaker Stacks + Equalizer Bars (North end)
    const djBooth = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.35, 2.0), new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3 }));
    djBooth.position.set(cx, cy + 0.675, cz - 10.5);
    const djTrim = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.16, 2.1), cyanMat);
    djTrim.position.set(cx, cy + 1.38, cz - 10.5);
    this.intGroup.add(djBooth, djTrim);

    for (const sx of [-1.2, 1.2]) {
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 12), new THREE.MeshStandardMaterial({ color: '#111827' }));
      deck.position.set(cx + sx, cy + 1.48, cz - 10.5);
      this.intGroup.add(deck);
    }
    for (const spx of [-4.4, 4.4]) {
      const spk = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.2, 1.5), new THREE.MeshStandardMaterial({ color: '#090d16', roughness: 0.5 }));
      spk.position.set(cx + spx, cy + 1.6, cz - 10.6);
      const woofer = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.52, 16), pinkMat);
      woofer.position.set(cx + spx, cy + 2.1, cz - 9.83);
      this.intGroup.add(spk, woofer);
    }
    for (let e = 0; e < 7; e++) {
      const eq = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.4, 0.12), e % 2 === 0 ? pinkMat : cyanMat);
      eq.position.set(cx - 2.1 + e * 0.7, cy + 2.3, cz - 11.4);
      this.intGroup.add(eq);
      this.eqBars.push(eq);
    }

    // Bar Counter (East side) + Neon Bottle Shelves + Bar Stools + Bartender
    const barCounter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 8.5), new THREE.MeshStandardMaterial({ color: '#2b1438', roughness: 0.4 }));
    barCounter.position.set(CLUB_ROOM.barX + 1.4, cy + 0.6, CLUB_ROOM.barZ);
    const barTop = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, 8.8), goldMat);
    barTop.position.set(CLUB_ROOM.barX + 1.4, cy + 1.24, CLUB_ROOM.barZ);
    const backShelf = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3.4, 7.6), new THREE.MeshStandardMaterial({ color: '#190b28', roughness: 0.5 }));
    backShelf.position.set(CLUB_ROOM.barX + 4.4, cy + 1.7, CLUB_ROOM.barZ);
    this.intGroup.add(barCounter, barTop, backShelf);

    for (let i = 0; i < 6; i++) {
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.09, 0.38, 6),
        i % 2 === 0 ? cyanMat : pinkMat
      );
      bottle.position.set(CLUB_ROOM.barX + 1.6, cy + 1.48, CLUB_ROOM.barZ - 3 + i * 1.1);
      this.intGroup.add(bottle);

      const shelfBottle = bottle.clone();
      shelfBottle.position.set(CLUB_ROOM.barX + 4.1, cy + 2.1 + (i % 2) * 0.85, CLUB_ROOM.barZ - 2.8 + i * 1.05);
      this.intGroup.add(shelfBottle);
    }

    // 4 Bar Stools
    const stoolMat = new THREE.MeshStandardMaterial({ color: '#ff2a85', roughness: 0.45 });
    const legMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.25 });
    for (let s = 0; s < 4; s++) {
      const sz = CLUB_ROOM.barZ - 2.7 + s * 1.8;
      const sx = CLUB_ROOM.barX - 0.35;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.72, 8), legMat);
      stem.position.set(sx, cy + 0.36, sz);
      const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.14, 12), stoolMat);
      cushion.position.set(sx, cy + 0.75, sz);
      this.intGroup.add(stem, cushion);
    }

    this.bartender = createHumanRig({ shirtColor: '#ffffff', pantsColor: '#0f172a', hasCollar: true });
    this.bartender.root.position.set(CLUB_ROOM.barX + 3.1, cy, CLUB_ROOM.barZ);
    this.bartender.root.rotation.y = -Math.PI * 0.5;
    this.intGroup.add(this.bartender.root);

    // VIP Lounge Stage (West side)
    const vipStage = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.45, 7.5), new THREE.MeshStandardMaterial({ color: '#240b36', roughness: 0.35 }));
    vipStage.position.set(CLUB_ROOM.vipX, cy + 0.225, CLUB_ROOM.vipZ);
    const vipRing = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.08, 8, 24), pinkMat);
    vipRing.rotation.x = Math.PI / 2;
    vipRing.position.set(CLUB_ROOM.vipX, cy + 0.48, CLUB_ROOM.vipZ);
    const vipPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.0, 8), goldMat);
    vipPole.position.set(CLUB_ROOM.vipX, cy + 2.4, CLUB_ROOM.vipZ);
    this.intGroup.add(vipStage, vipRing, vipPole);

    this.vipDancer = createHumanRig({
      shirtColor: '#ff2a85',
      pantsColor: '#1e1b2e',
      hairColor: '#ffd166',
      hasShades: true
    });
    this.vipDancer.root.position.set(CLUB_ROOM.vipX, cy + 0.45, CLUB_ROOM.vipZ + 0.8);
    this.intGroup.add(this.vipDancer.root);

    // Ground-floor Lounge Booths
    this._addSofaBooth(cx - 10.5, cy, cz + 7.5, Math.PI * 0.5);
    this._addSofaBooth(cx - 10.5, cy, cz + 11.2, Math.PI * 0.5);

    // ==================== 2ND FLOOR MEZZANINE & STAIRS ====================
    const y2 = cy + 4.2;
    // West Balcony (10m x 16m) + North Overlook (22m x 7m)
    this.physicsWorld.createStaticBox(cx - 11, y2 - 0.25, cz - 2, 10, 0.5, 16);
    this.physicsWorld.createStaticBox(cx, y2 - 0.25, cz - 10.5, 22, 0.5, 7);
    // East Landing at top of stairs
    this.physicsWorld.createStaticBox(cx + 12.2, y2 - 0.25, cz - 8.5, 7.6, 0.5, 11);

    const westDeck = new THREE.Mesh(new THREE.BoxGeometry(10, 0.4, 16), mezzMat);
    westDeck.position.set(cx - 11, y2 - 0.2, cz - 2);
    const northDeck = new THREE.Mesh(new THREE.BoxGeometry(22, 0.4, 7), mezzMat);
    northDeck.position.set(cx, y2 - 0.2, cz - 10.5);
    const eastLanding = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.4, 11), mezzMat);
    eastLanding.position.set(cx + 12.2, y2 - 0.2, cz - 8.5);
    this.intGroup.add(westDeck, northDeck, eastLanding);

    // Glass & Neon Railings along 2nd floor inner edges
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#2ce8f5',
      transparent: true,
      opacity: 0.28,
      roughness: 0.1
    });
    const addRail = (rx, rz, rw, rd) => {
      const glass = new THREE.Mesh(new THREE.BoxGeometry(rw, 1.0, rd), glassMat);
      glass.position.set(rx, y2 + 0.5, rz);
      const railTop = new THREE.Mesh(new THREE.BoxGeometry(rw + 0.06, 0.08, rd + 0.06), pinkMat);
      railTop.position.set(rx, y2 + 1.02, rz);
      this.intGroup.add(glass, railTop);
      this.physicsWorld.createStaticBox(rx, y2 + 0.5, rz, rw, 1.0, rd);
    };
    addRail(cx - 6.0, cz + 0.5, 0.15, 11);
    addRail(cx, cz - 7.0, 12, 0.15);
    addRail(cx + 8.5, cz - 8.5, 0.15, 11);

    // Smooth Walkable Staircase Ramp on East-South side (z: cz+7 -> cz-3)
    const stairX = cx + 12.5;
    const stairZ0 = cz + 7.0;
    const stairZ1 = cz - 3.0;
    const stairLen = Math.hypot(stairZ0 - stairZ1, 4.2);
    const stairPitch = Math.atan2(4.2, stairZ0 - stairZ1); // positive tilt upward toward -Z
    this.physicsWorld.createStaticRamp(stairX, cy + 2.0, (stairZ0 + stairZ1) * 0.5, 3.6, 0.35, stairLen, stairPitch);

    // Visual glowing steps
    const stepCount = 14;
    for (let i = 0; i < stepCount; i++) {
      const t = (i + 0.5) / stepCount;
      const sy = cy + t * 4.2;
      const sz = THREE.MathUtils.lerp(stairZ0, stairZ1, t);
      const step = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 0.72), mezzMat);
      step.position.set(stairX, sy - 0.1, sz);
      const stepTrim = new THREE.Mesh(new THREE.BoxGeometry(3.42, 0.05, 0.08), i % 2 === 0 ? cyanMat : pinkMat);
      stepTrim.position.set(stairX, sy + 0.02, sz + 0.34);
      this.intGroup.add(step, stepTrim);
    }

    // 2nd Floor VIP Lounge Booths & Neon Sign
    this._addSofaBooth(cx - 11.2, y2, cz - 4.5, Math.PI * 0.5);
    this._addSofaBooth(cx - 11.2, y2, cz + 1.5, Math.PI * 0.5);
    this._addSofaBooth(cx, y2, cz - 11.5, 0);
    const upperSign = new THREE.Mesh(new THREE.BoxGeometry(8, 0.9, 0.2), purpleMat);
    upperSign.position.set(cx, y2 + 2.8, cz - 13.6);
    this.intGroup.add(upperSign);

    // ==================== CLUB NPCs: DANCING & SITTING ====================
    // 5 Dancing Patrons (ground dance floor + 2nd floor)
    const danceCoords = [
      [cx - 2.2, cy, cz - 1.5, '#2ce8f5'],
      [cx + 2.4, cy, cz + 1.2, '#ffd166'],
      [cx - 1.2, cy, cz + 2.8, '#c77dff'],
      [cx + 1.8, cy, cz - 2.6, '#ff6b9d'],
      [cx - 8.5, y2, cz - 9.2, '#72efdd']
    ];
    for (const [px, py, pz, col] of danceCoords) {
      const rig = createHumanRig({ shirtColor: col, pantsColor: '#1f2937', hasShades: true });
      rig.root.position.set(px, py, pz);
      this.intGroup.add(rig.root);
      this.clubNpcs.push({
        mesh: rig.root,
        parts: rig.parts,
        mode: 'dance',
        phase: Math.random() * 6,
        hp: 80,
        dead: false
      });
    }

    // 4 Sitting Patrons (2 on Bar Stools, 2 on Lounge Sofas)
    const sitCoords = [
      [CLUB_ROOM.barX - 0.35, cy + 0.36, CLUB_ROOM.barZ - 2.7, Math.PI * 0.5, '#ff8c42'],
      [CLUB_ROOM.barX - 0.35, cy + 0.36, CLUB_ROOM.barZ + 0.9, Math.PI * 0.5, '#ffffff'],
      [cx - 11.2, cy + 0.18, cz + 7.5, Math.PI * 0.5, '#2ce8f5'],
      [cx - 11.9, y2 + 0.18, cz - 4.5, Math.PI * 0.5, '#ff2a85']
    ];
    for (const [px, py, pz, ry, col] of sitCoords) {
      const rig = createHumanRig({ shirtColor: col, pantsColor: '#0f172a', hasShades: true });
      rig.root.position.set(px, py, pz);
      rig.root.rotation.y = ry;
      // Seated leg pose
      rig.parts.leftLeg.rotation.x = -Math.PI * 0.46;
      rig.parts.rightLeg.rotation.x = -Math.PI * 0.46;
      rig.parts.leftArm.rotation.x = -0.35;
      rig.parts.rightArm.rotation.x = -0.55;
      this.intGroup.add(rig.root);
      this.clubNpcs.push({
        mesh: rig.root,
        parts: rig.parts,
        mode: 'sit',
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
    return Math.hypot(playerPos.x - CLUB_ROOM.barX, playerPos.z - CLUB_ROOM.barZ) < 4.5;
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

    const t = performance.now() * 0.004;
    for (let i = 0; i < this.eqBars.length; i++) {
      this.eqBars[i].scale.y = 0.4 + Math.abs(Math.sin(t * 2.2 + i * 0.8)) * 1.1;
    }
    for (let i = 0; i < this.spotBeams.length; i++) {
      this.spotBeams[i].rotation.y = t * 0.5 + i * 1.5;
    }

    if (this.vipDancer) {
      this.vipDancer.root.rotation.y = Math.sin(t * 0.7) * 0.9;
      this.vipDancer.parts.rig.position.y = Math.abs(Math.sin(t * 2)) * 0.08;
      this.vipDancer.parts.leftArm.rotation.z = 0.6 + Math.sin(t * 2) * 0.35;
      this.vipDancer.parts.rightArm.rotation.z = -0.6 - Math.sin(t * 2) * 0.35;
    }

    for (const n of this.clubNpcs) {
      if (n.dead) continue;
      n.phase += dt * 4.5;
      if (n.mode === 'dance') {
        n.parts.rig.position.y = Math.abs(Math.sin(n.phase)) * 0.07;
        n.parts.leftArm.rotation.z = 0.45 + Math.sin(n.phase) * 0.35;
        n.parts.rightArm.rotation.z = -0.45 - Math.cos(n.phase) * 0.35;
        n.parts.torso.rotation.y = Math.sin(n.phase * 0.5) * 0.25;
        n.mesh.rotation.y += dt * 0.5;
      } else {
        // Seated groove (subtle head/arm nod)
        n.parts.torso.rotation.x = Math.sin(n.phase * 0.4) * 0.06;
        n.parts.rightArm.rotation.x = -0.55 + Math.sin(n.phase * 0.6) * 0.1;
      }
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
      if (dExit < 2.1 && Math.abs(player.position.y - CLUB_ROOM.y) < 2.5) {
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
