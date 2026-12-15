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
  exitZ: -513.5,
  barX: 583.5,
  barZ: -535,
  vipX: 554.5,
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
 * Spacious 2-Floor Walkable Nightclub & Bar Interior ("CLUB MALIBU", 46m x 38m):
 * - Ground floor: Huge Dance floor, DJ stage + equalizer wall + speaker towers,
 *   Bar + 6 stools + neon shelves, VIP stage, Lounge booths, Grand East Staircase.
 * - 2nd floor: Unobstructed U-shaped Mezzanine Balcony overlooking the dance floor,
 *   2nd-floor Skybar, VIP sofas, pool table & neon art.
 * - Mix of dancing & sitting male/female NPCs + hostile Club Guards if provoked.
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

    const velvetMat = new THREE.MeshStandardMaterial({ color: '#7a1248', roughness: 0.58 });
    const tableMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.25, metalness: 0.5 });
    const neonTrim = new THREE.MeshBasicMaterial({ color: '#2ce8f5' });

    const seat = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.5, 1.25), velvetMat);
    seat.position.set(0, 0.25, -0.75);
    const back = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.05, 0.32), velvetMat);
    back.position.set(0, 0.78, -1.28);

    const table = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.65, 1.05), tableMat);
    table.position.set(0, 0.325, 0.6);
    const tableRim = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.06, 1.12), neonTrim);
    tableRim.position.set(0, 0.66, 0.6);

    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.26, 8), new THREE.MeshBasicMaterial({ color: '#ffd166' }));
    lamp.position.set(0, 0.82, 0.6);

    g.add(seat, back, table, tableRim, lamp);
    this.intGroup.add(g);
  }

  _buildInterior() {
    const cx = CLUB_ROOM.x;
    const cy = CLUB_ROOM.y;
    const cz = CLUB_ROOM.z;

    // Spacious 46m x 38m interior (11.2m tall)
    this.physicsWorld.createStaticBox(cx, cy - 0.5, cz, 48, 1, 40);
    this.physicsWorld.createStaticBox(cx, cy + 5.6, cz - 19.5, 48, 11.2, 1);
    this.physicsWorld.createStaticBox(cx, cy + 5.6, cz + 19.5, 48, 11.2, 1);
    this.physicsWorld.createStaticBox(cx - 23.5, cy + 5.6, cz, 1, 11.2, 40);
    this.physicsWorld.createStaticBox(cx + 23.5, cy + 5.6, cz, 1, 11.2, 40);

    // Rich Interior Point Lights (zero sun reflection)
    const danceLight = new THREE.PointLight('#ff2a85', 55, 42, 1.3);
    danceLight.position.set(cx, cy + 8.5, cz);
    const barLight = new THREE.PointLight('#ffd166', 38, 26, 1.4);
    barLight.position.set(CLUB_ROOM.barX - 1.5, cy + 3.8, CLUB_ROOM.barZ);
    const vipLight = new THREE.PointLight('#2ce8f5', 38, 26, 1.4);
    vipLight.position.set(CLUB_ROOM.vipX + 1.5, cy + 3.8, CLUB_ROOM.vipZ);
    const upperLight1 = new THREE.PointLight('#c77dff', 42, 34, 1.3);
    upperLight1.position.set(cx - 12, cy + 9.2, cz - 6);
    const upperLight2 = new THREE.PointLight('#2ce8f5', 42, 34, 1.3);
    upperLight2.position.set(cx + 6, cy + 9.2, cz - 13);
    this.intGroup.add(danceLight, barLight, vipLight, upperLight1, upperLight2);

    const floorMat = new THREE.MeshStandardMaterial({ color: '#1b1130', roughness: 0.62, metalness: 0.18 });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#261442', roughness: 0.72, metalness: 0.1 });
    const mezzMat = new THREE.MeshStandardMaterial({ color: '#22143a', roughness: 0.55, metalness: 0.2 });
    const pinkMat = new THREE.MeshBasicMaterial({ color: '#ff2a85' });
    const cyanMat = new THREE.MeshBasicMaterial({ color: '#2ce8f5' });
    const goldMat = new THREE.MeshBasicMaterial({ color: '#ffd166' });
    const purpleMat = new THREE.MeshBasicMaterial({ color: '#c77dff' });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 38), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, cy + 0.01, cz);
    this.intGroup.add(floor);

    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(46, 38), wallMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(cx, cy + 11.0, cz);
    this.intGroup.add(ceil);

    // 4 Outer Walls + Double-Height Neon Strips
    const backW = new THREE.Mesh(new THREE.BoxGeometry(46, 11.2, 0.5), wallMat);
    backW.position.set(cx, cy + 5.6, cz - 19);
    const frontW = backW.clone();
    frontW.position.set(cx, cy + 5.6, cz + 19);
    const leftW = new THREE.Mesh(new THREE.BoxGeometry(0.5, 11.2, 38), wallMat);
    leftW.position.set(cx - 23, cy + 5.6, cz);
    const rightW = leftW.clone();
    rightW.position.set(cx + 23, cy + 5.6, cz);
    this.intGroup.add(backW, frontW, leftW, rightW);

    const neonN = new THREE.Mesh(new THREE.BoxGeometry(44, 0.24, 0.2), pinkMat);
    neonN.position.set(cx, cy + 8.8, cz - 18.65);
    const neonW = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 36), cyanMat);
    neonW.position.set(cx - 22.65, cy + 8.8, cz);
    const neonE = neonW.clone();
    neonE.position.set(cx + 22.65, cy + 8.8, cz);
    this.intGroup.add(neonN, neonW, neonE);

    // Spacious Animated Neon Dance Floor (5x5 tiles)
    const tileColors = ['#ff2a85', '#2ce8f5', '#ffd166', '#a855f7'];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const mat = new THREE.MeshBasicMaterial({
          color: tileColors[(r + c) % tileColors.length],
          transparent: true,
          opacity: 0.64
        });
        const tile = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), mat);
        tile.rotation.x = -Math.PI / 2;
        tile.position.set(cx - 4.8 + c * 2.4, cy + 0.03, cz - 4.8 + r * 2.4);
        this.intGroup.add(tile);
        this.danceTiles.push(tile);
      }
    }

    // Overhead Disco Truss & Rotating Spotlight Cones
    const truss = new THREE.Mesh(new THREE.BoxGeometry(12, 0.28, 12), new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.7 }));
    truss.position.set(cx, cy + 10.2, cz);
    this.intGroup.add(truss);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(2.8, 9.2, 14, 1, true),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#ff2a85' : '#2ce8f5',
          transparent: true,
          opacity: 0.14,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      cone.position.set(cx + Math.cos(a) * 3.2, cy + 5.5, cz + Math.sin(a) * 3.2);
      cone.rotation.z = Math.cos(a) * 0.22;
      cone.rotation.x = Math.sin(a) * 0.22;
      this.intGroup.add(cone);
      this.spotBeams.push(cone);
    }

    // DJ Booth + Turntables + Speaker Stacks + Equalizer Wall
    const djBooth = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.4, 2.2), new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3 }));
    djBooth.position.set(cx, cy + 0.7, cz - 12.2);
    const djTrim = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.16, 2.3), cyanMat);
    djTrim.position.set(cx, cy + 1.44, cz - 12.2);
    this.intGroup.add(djBooth, djTrim);

    for (const sx of [-1.4, 1.4]) {
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 12), new THREE.MeshStandardMaterial({ color: '#111827' }));
      deck.position.set(cx + sx, cy + 1.54, cz - 12.2);
      this.intGroup.add(deck);
    }
    for (const spx of [-5.2, 5.2]) {
      const spk = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.6, 1.6), new THREE.MeshStandardMaterial({ color: '#090d16', roughness: 0.5 }));
      spk.position.set(cx + spx, cy + 1.8, cz - 12.4);
      const woofer = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.56, 16), pinkMat);
      woofer.position.set(cx + spx, cy + 2.3, cz - 11.58);
      this.intGroup.add(spk, woofer);
    }
    for (let e = 0; e < 9; e++) {
      const eq = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.6, 0.12), e % 2 === 0 ? pinkMat : cyanMat);
      eq.position.set(cx - 2.8 + e * 0.7, cy + 2.5, cz - 13.2);
      this.intGroup.add(eq);
      this.eqBars.push(eq);
    }

    // Bar Counter (East side) + Neon Bottle Shelves + 6 Bar Stools + Bartender
    const barCounter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 10.5), new THREE.MeshStandardMaterial({ color: '#2b1438', roughness: 0.4 }));
    barCounter.position.set(CLUB_ROOM.barX + 1.4, cy + 0.6, CLUB_ROOM.barZ);
    const barTop = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.14, 10.8), goldMat);
    barTop.position.set(CLUB_ROOM.barX + 1.4, cy + 1.24, CLUB_ROOM.barZ);
    const backShelf = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3.6, 9.6), new THREE.MeshStandardMaterial({ color: '#190b28', roughness: 0.5 }));
    backShelf.position.set(CLUB_ROOM.barX + 4.4, cy + 1.8, CLUB_ROOM.barZ);
    this.intGroup.add(barCounter, barTop, backShelf);

    for (let i = 0; i < 8; i++) {
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.09, 0.38, 6),
        i % 2 === 0 ? cyanMat : pinkMat
      );
      bottle.position.set(CLUB_ROOM.barX + 1.6, cy + 1.48, CLUB_ROOM.barZ - 4 + i * 1.1);
      this.intGroup.add(bottle);

      const shelfBottle = bottle.clone();
      shelfBottle.position.set(CLUB_ROOM.barX + 4.1, cy + 2.1 + (i % 2) * 0.9, CLUB_ROOM.barZ - 3.8 + i * 1.05);
      this.intGroup.add(shelfBottle);
    }

    const stoolMat = new THREE.MeshStandardMaterial({ color: '#ff2a85', roughness: 0.45 });
    const legMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.25 });
    for (let s = 0; s < 6; s++) {
      const sz = CLUB_ROOM.barZ - 4.0 + s * 1.6;
      const sx = CLUB_ROOM.barX - 0.45;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.72, 8), legMat);
      stem.position.set(sx, cy + 0.36, sz);
      const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.14, 12), stoolMat);
      cushion.position.set(sx, cy + 0.75, sz);
      this.intGroup.add(stem, cushion);
    }

    this.bartender = createHumanRig({ gender: 'male', shirtColor: '#ffffff', pantsColor: '#0f172a', hasCollar: true });
    this.bartender.root.position.set(CLUB_ROOM.barX + 3.1, cy, CLUB_ROOM.barZ);
    this.bartender.root.rotation.y = -Math.PI * 0.5;
    this.intGroup.add(this.bartender.root);

    // VIP Lounge Stage (West side)
    const vipStage = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.45, 8.2), new THREE.MeshStandardMaterial({ color: '#240b36', roughness: 0.35 }));
    vipStage.position.set(CLUB_ROOM.vipX, cy + 0.225, CLUB_ROOM.vipZ);
    const vipRing = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.08, 8, 24), pinkMat);
    vipRing.rotation.x = Math.PI / 2;
    vipRing.position.set(CLUB_ROOM.vipX, cy + 0.48, CLUB_ROOM.vipZ);
    const vipPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.1, 8), goldMat);
    vipPole.position.set(CLUB_ROOM.vipX, cy + 2.45, CLUB_ROOM.vipZ);
    this.intGroup.add(vipStage, vipRing, vipPole);

    this.vipDancer = createHumanRig({
      gender: 'female',
      shirtColor: '#ff2a85',
      pantsColor: '#1e1b2e',
      hairColor: '#ffd166',
      hasShades: true
    });
    this.vipDancer.root.position.set(CLUB_ROOM.vipX, cy + 0.45, CLUB_ROOM.vipZ + 0.8);
    this.intGroup.add(this.vipDancer.root);

    // Ground-floor Lounge Booths
    this._addSofaBooth(cx - 16.5, cy, cz + 8.5, Math.PI * 0.5);
    this._addSofaBooth(cx - 16.5, cy, cz + 13.5, Math.PI * 0.5);
    this._addSofaBooth(cx + 10.5, cy, cz + 13.5, -Math.PI * 0.5);

    // ==================== 2ND FLOOR MEZZANINE (UNOBSTRUCTED WALKWAYS) ====================
    const y2 = cy + 4.4;
    // West Balcony: x [cx-23, cx-9] (w=14, center cx-16), z [cz-19, cz+9] (d=28, center cz-5)
    this.physicsWorld.createStaticBox(cx - 16, y2 - 0.25, cz - 5, 14, 0.5, 28);
    // North Balcony: x [cx-9, cx+23] (w=32, center cx+7), z [cz-19, cz-9] (d=10, center cz-14)
    this.physicsWorld.createStaticBox(cx + 7, y2 - 0.25, cz - 14, 32, 0.5, 10);

    const westDeck = new THREE.Mesh(new THREE.BoxGeometry(14, 0.4, 28), mezzMat);
    westDeck.position.set(cx - 16, y2 - 0.2, cz - 5);
    const northDeck = new THREE.Mesh(new THREE.BoxGeometry(32, 0.4, 10), mezzMat);
    northDeck.position.set(cx + 7, y2 - 0.2, cz - 14);
    this.intGroup.add(westDeck, northDeck);

    // Glass & Neon Railings ONLY along the inner void edge (NEVER blocking stairs or walkway!)
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#2ce8f5',
      transparent: true,
      opacity: 0.26,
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
    // West balcony inner edge facing dancefloor
    addRail(cx - 9.08, cz, 0.16, 18);
    // North balcony inner edge facing dancefloor (stops at cx + 15 so stairs at cx + 18.5 are 100% open!)
    addRail(cx + 3.0, cz - 9.08, 24, 0.16);

    // Grand Walkable Staircase on East side: climbs z from cz+7 (ground) -> cz-9 (2nd floor North Balcony)
    const stairX = cx + 18.5;
    const stairZ0 = cz + 7.0;
    const stairZ1 = cz - 9.0;
    const stairLen = Math.hypot(stairZ0 - stairZ1, 4.4);
    const stairPitch = Math.atan2(4.4, stairZ0 - stairZ1);
    this.physicsWorld.createStaticRamp(stairX, cy + 2.15, (stairZ0 + stairZ1) * 0.5, 4.6, 0.35, stairLen, stairPitch);

    const stepCount = 18;
    for (let i = 0; i < stepCount; i++) {
      const t = (i + 0.5) / stepCount;
      const sy = cy + t * 4.4;
      const sz = THREE.MathUtils.lerp(stairZ0, stairZ1, t);
      const step = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.24, 0.9), mezzMat);
      step.position.set(stairX, sy - 0.1, sz);
      const stepTrim = new THREE.Mesh(new THREE.BoxGeometry(4.42, 0.05, 0.08), i % 2 === 0 ? cyanMat : pinkMat);
      stepTrim.position.set(stairX, sy + 0.03, sz + 0.42);
      this.intGroup.add(step, stepTrim);
    }

    // 2nd Floor VIP Skybar, Pool Table & Lounge Booths
    this._addSofaBooth(cx - 17.5, y2, cz - 12.0, Math.PI * 0.5);
    this._addSofaBooth(cx - 17.5, y2, cz - 4.0, Math.PI * 0.5);
    this._addSofaBooth(cx - 17.5, y2, cz + 4.0, Math.PI * 0.5);
    this._addSofaBooth(cx + 2.0, y2, cz - 15.5, 0);

    // 2nd Floor Pool Table
    const poolBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.85, 1.8), new THREE.MeshStandardMaterial({ color: '#3b1d12', roughness: 0.6 }));
    poolBase.position.set(cx - 7.5, y2 + 0.425, cz - 14.5);
    const poolFelt = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.08, 1.5), new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.85 }));
    poolFelt.position.set(cx - 7.5, y2 + 0.88, cz - 14.5);
    this.intGroup.add(poolBase, poolFelt);

    const upperSign = new THREE.Mesh(new THREE.BoxGeometry(10, 1.0, 0.22), purpleMat);
    upperSign.position.set(cx, y2 + 3.2, cz - 18.6);
    this.intGroup.add(upperSign);

    // ==================== CLUB NPCs: MALE & FEMALE DANCING & SITTING ====================
    const danceCoords = [
      [cx - 2.4, cy, cz - 1.8, 'female', '#2ce8f5', '#ffd166'],
      [cx + 2.6, cy, cz + 1.4, 'male', '#ffd166', '#2b1d16'],
      [cx - 1.4, cy, cz + 3.2, 'female', '#c77dff', '#111827'],
      [cx + 2.0, cy, cz - 2.8, 'male', '#ff6b9d', '#4a2c18'],
      [cx - 13.0, y2, cz - 13.5, 'female', '#72efdd', '#ffd166'],
      [cx + 8.0, y2, cz - 13.5, 'male', '#ff2a85', '#111827']
    ];
    for (const [px, py, pz, gnd, col, hcol] of danceCoords) {
      const rig = createHumanRig({ gender: gnd, shirtColor: col, pantsColor: '#1f2937', hairColor: hcol, hasShades: true });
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

    const sitCoords = [
      [CLUB_ROOM.barX - 0.45, cy + 0.36, CLUB_ROOM.barZ - 4.0, Math.PI * 0.5, 'male', '#ff8c42'],
      [CLUB_ROOM.barX - 0.45, cy + 0.36, CLUB_ROOM.barZ - 0.8, Math.PI * 0.5, 'female', '#ffffff'],
      [CLUB_ROOM.barX - 0.45, cy + 0.36, CLUB_ROOM.barZ + 2.4, Math.PI * 0.5, 'female', '#ff2a85'],
      [cx - 17.2, cy + 0.18, cz + 8.5, Math.PI * 0.5, 'male', '#2ce8f5'],
      [cx - 18.2, y2 + 0.18, cz - 12.0, Math.PI * 0.5, 'female', '#ff2a85'],
      [cx + 2.0, y2 + 0.18, cz - 16.2, 0, 'male', '#ffd166']
    ];
    for (const [px, py, pz, ry, gnd, col] of sitCoords) {
      const rig = createHumanRig({ gender: gnd, shirtColor: col, pantsColor: '#0f172a', hasShades: true });
      rig.root.position.set(px, py, pz);
      rig.root.rotation.y = ry;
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
      [CLUB_ROOM.x - 6, CLUB_ROOM.z + 10],
      [CLUB_ROOM.x + 6, CLUB_ROOM.z + 10]
    ];
    for (const [gx, gz] of spots) {
      const rig = createHumanRig({ gender: 'male', shirtColor: '#111827', pantsColor: '#090d16', hasShades: true, hasCollar: true });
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
          player.body.setTranslation({ x: CLUB_ROOM.x, y: CLUB_ROOM.y + 1.5, z: CLUB_ROOM.z + 10.5 }, true);
          player.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
          if (this.onEnterClub) this.onEnterClub();
        }
      }
      return;
    }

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
        n.parts.torso.rotation.x = Math.sin(n.phase * 0.4) * 0.06;
        n.parts.rightArm.rotation.x = -0.55 + Math.sin(n.phase * 0.6) * 0.1;
      }
    }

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
