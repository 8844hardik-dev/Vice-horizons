import * as THREE from 'three';

export const WEAPONS = {
  FIST: {
    id: 'FIST',
    label: 'FIST',
    btnText: 'PUNCH',
    range: 2.6,
    npcDmg: 18,
    playerDmg: 10,
    cooldown: 0.36,
    unlimited: true
  },
  PISTOL: {
    id: 'PISTOL',
    label: 'PISTOL',
    btnText: 'FIRE',
    range: 70,
    npcDmg: 55,
    playerDmg: 25,
    cooldown: 0.3,
    unlimited: true
  },
  M4: {
    id: 'M4',
    label: 'VICE M4',
    btnText: 'FIRE',
    range: 135,
    npcDmg: 35,
    playerDmg: 20,
    cooldown: 0.13,
    unlimited: false,
    maxAmmo: 100
  },
  KATANA: {
    id: 'KATANA',
    label: 'KATANA',
    btnText: 'SLASH',
    range: 5.2,
    npcDmg: 150,
    playerDmg: 60,
    cooldown: 0.42,
    unlimited: true
  },
  CLAW: {
    id: 'CLAW',
    label: 'SPIDER CLAW',
    btnText: 'SHOOT',
    range: 110,
    npcDmg: 10,
    playerDmg: 15,
    cooldown: 0.24,
    unlimited: true
  }
};

export function buildWeaponPropMesh(weaponId) {
  const g = new THREE.Group();
  const gunmetal = new THREE.MeshStandardMaterial({ color: '#1e2430', metalness: 0.85, roughness: 0.25 });
  const mattePolymer = new THREE.MeshStandardMaterial({ color: '#111318', metalness: 0.2, roughness: 0.78 });
  const brushedSteel = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.9, roughness: 0.2 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.85, roughness: 0.25 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: '#2ce8f5',
    emissive: '#2ce8f5',
    emissiveIntensity: 0.55,
    roughness: 0.25
  });

  if (weaponId === 'PISTOL') {
    // Two-tone Vice 9mm / Desert Eagle silhouette
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.056, 0.27), brushedSteel);
    slide.position.set(0, 0.032, 0.08);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.03, 0.24), gunmetal);
    frame.position.set(0, -0.005, 0.068);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 8), mattePolymer);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.03, 0.22);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.135, 0.065), mattePolymer);
    grip.position.set(0, -0.072, -0.02);
    grip.rotation.x = 0.22;
    const magBase = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.016, 0.068), gunmetal);
    magBase.position.set(0, -0.14, -0.035);
    magBase.rotation.x = 0.22;
    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.014, 0.014), accentMat);
    frontSight.position.set(0, 0.064, 0.195);
    g.add(slide, frame, barrel, grip, magBase, frontSight);
  } else if (weaponId === 'M4') {
    // Detailed Tactical M4 Carbine
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.095, 0.26), gunmetal);
    receiver.position.set(0, 0.02, 0.06);
    const handguard = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.04, 0.24, 8), mattePolymer);
    handguard.rotation.x = Math.PI * 0.5;
    handguard.position.set(0, 0.032, 0.3);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.24, 8), brushedSteel);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.034, 0.51);
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.055, 8), gunmetal);
    muzzle.rotation.x = Math.PI * 0.5;
    muzzle.position.set(0, 0.034, 0.63);
    const stockTube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 6), gunmetal);
    stockTube.rotation.x = Math.PI * 0.5;
    stockTube.position.set(0, 0.022, -0.15);
    const stockPad = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.12, 0.09), mattePolymer);
    stockPad.position.set(0, 0.005, -0.23);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.12, 0.055), mattePolymer);
    grip.position.set(0, -0.07, -0.02);
    grip.rotation.x = 0.25;
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.18, 0.072), gunmetal);
    mag.position.set(0, -0.1, 0.11);
    mag.rotation.x = -0.22;
    // Holographic / ACOG Scope
    const scopeMount = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.028, 0.12), mattePolymer);
    scopeMount.position.set(0, 0.078, 0.06);
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.15, 10), gunmetal);
    scopeTube.rotation.x = Math.PI * 0.5;
    scopeTube.position.set(0, 0.105, 0.06);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.021, 10), accentMat);
    lens.position.set(0, 0.105, 0.137);
    g.add(receiver, handguard, barrel, muzzle, stockTube, stockPad, grip, mag, scopeMount, scopeTube, lens);
  } else if (weaponId === 'KATANA') {
    const hilt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.024, 0.28, 8),
      new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.65 })
    );
    hilt.rotation.x = Math.PI * 0.5;
    hilt.position.set(0, 0, -0.05);
    const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.025, 8), goldMat);
    pommel.rotation.x = Math.PI * 0.5;
    pommel.position.set(0, 0, -0.195);
    const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.018, 12), goldMat);
    tsuba.rotation.x = Math.PI * 0.5;
    tsuba.position.set(0, 0, 0.09);
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.046, 0.92),
      new THREE.MeshStandardMaterial({
        color: '#f1f5f9',
        emissive: '#38bdf8',
        emissiveIntensity: 0.22,
        metalness: 0.95,
        roughness: 0.1
      })
    );
    blade.position.set(0, 0.005, 0.55);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.12, 4), brushedSteel);
    tip.rotation.x = Math.PI * 0.5;
    tip.position.set(0, 0.005, 1.06);
    g.add(hilt, pommel, tsuba, blade, tip);
  } else if (weaponId === 'CLAW') {
    // Mechanical Spider-Claw Gauntlet
    const gauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.24, 10), gunmetal);
    gauntlet.rotation.x = Math.PI * 0.5;
    gauntlet.position.set(0, 0, 0.03);
    const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.09, 10), brushedSteel);
    spool.rotation.z = Math.PI * 0.5;
    spool.position.set(0, 0.055, 0.07);
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#ff2a85', emissive: '#ff2a85', emissiveIntensity: 0.85 })
    );
    core.position.set(0, 0.025, 0.16);
    g.add(gauntlet, spool, core);

    const offsets = [
      [-0.048, 0.035, -0.15],
      [0.048, 0.035, 0.15],
      [0, -0.048, 0]
    ];
    for (const [ox, oy, rz] of offsets) {
      const prong = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.18, 6), accentMat);
      prong.rotation.x = Math.PI * 0.5;
      prong.rotation.z = rz;
      prong.position.set(ox, oy, 0.24);
      g.add(prong);
    }
  }
  return g;
}

/**
 * Manages weapon inventory, 1st-person viewmodel & reload animation,
 * bullet tracers, katana fading slash flair, spider-claw rope beams, and glowing ammo pickups.
 */
export class WeaponSystem {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;

    this.unlocked = {
      FIST: true,
      PISTOL: true,
      M4: false,
      KATANA: false,
      CLAW: false
    };
    this.current = 'FIST';
    this.m4Ammo = 0;
    this.scoped = false;
    this.reloadTimer = 0;

    this.effects = [];
    this.pickups = [];

    this._pickupMat = new THREE.MeshStandardMaterial({
      color: '#2ce8f5',
      emissive: '#2ce8f5',
      emissiveIntensity: 1.2,
      roughness: 0.25
    });
    this._pickupRingMat = new THREE.MeshBasicMaterial({
      color: '#ffd166',
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide
    });

    this.fpGroup = new THREE.Group();
    this.fpGroup.position.set(0.28, -0.24, -0.45);
    this.fpWeapons = {
      PISTOL: buildWeaponPropMesh('PISTOL'),
      M4: buildWeaponPropMesh('M4'),
      KATANA: buildWeaponPropMesh('KATANA'),
      CLAW: buildWeaponPropMesh('CLAW')
    };
    for (const mesh of Object.values(this.fpWeapons)) {
      mesh.rotation.y = Math.PI;
      mesh.visible = false;
      this.fpGroup.add(mesh);
    }
    this.camera.add(this.fpGroup);

    const spots = [
      [-331, -410], [-431, -520], [-231, -345], [-531, 352],
      [569, -430], [669, 570], [469, -130], [569, 140]
    ];
    for (const [x, z] of spots) {
      this.spawnAmmoPickup(x, z, 25);
    }
  }

  getSpec() {
    return WEAPONS[this.current];
  }

  select(id) {
    if (!this.unlocked[id]) return false;
    this.current = id;
    if (id !== 'M4') this.scoped = false;
    this._syncFpMesh();
    return true;
  }

  resetPurchased() {
    this.unlocked.M4 = false;
    this.unlocked.KATANA = false;
    this.unlocked.CLAW = false;
    this.m4Ammo = 0;
    this.scoped = false;
    if (!this.unlocked[this.current]) {
      this.current = 'FIST';
    }
    this._syncFpMesh();
  }

  grantLoot(loot) {
    if (!loot) return;
    const w = loot.weapons || {};
    if (w.M4) this.unlocked.M4 = true;
    if (w.KATANA) this.unlocked.KATANA = true;
    if (w.CLAW) this.unlocked.CLAW = true;
    if (loot.m4Ammo > 0) {
      this.m4Ammo = Math.min(WEAPONS.M4.maxAmmo * 2, this.m4Ammo + loot.m4Ammo);
    }
  }

  toggleScope() {
    if (this.current !== 'M4') {
      this.scoped = false;
      return false;
    }
    this.scoped = !this.scoped;
    return this.scoped;
  }

  unlockM4(bullets = 100) {
    this.unlocked.M4 = true;
    this.m4Ammo = Math.min(WEAPONS.M4.maxAmmo, this.m4Ammo + bullets);
    this.triggerReload();
  }

  addM4Ammo(amount = 25) {
    const prev = this.m4Ammo;
    this.m4Ammo = Math.min(WEAPONS.M4.maxAmmo, this.m4Ammo + amount);
    if (this.unlocked.M4 && this.m4Ammo > prev) {
      this.triggerReload();
    }
    return this.m4Ammo - prev;
  }

  unlockKatana() {
    this.unlocked.KATANA = true;
  }

  unlockClaw() {
    this.unlocked.CLAW = true;
  }

  triggerReload() {
    this.reloadTimer = 0.85;
  }

  canAttack() {
    if (this.reloadTimer > 0) return false;
    if (this.current === 'M4' && this.m4Ammo <= 0) return false;
    return true;
  }

  consumeAmmo() {
    if (this.current === 'M4' && this.m4Ammo > 0) {
      this.m4Ammo--;
    }
  }

  _syncFpMesh() {
    for (const [id, mesh] of Object.entries(this.fpWeapons)) {
      mesh.visible = id === this.current;
    }
  }

  spawnAmmoPickup(x, z, amount = 25) {
    const group = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.32, 0.3), this._pickupMat);
    box.position.y = 0.42;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.65, 16), this._pickupRingMat);
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.05;
    group.add(box, ring);
    group.position.set(x, 0, z);
    this.scene.add(group);
    this.pickups.push({ group, box, amount, x, z, phase: Math.random() * 6 });
  }

  spawnTracer(start, end, color = '#ffd166', thickness = 0.025, duration = 0.14) {
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    if (len < 0.1) return;
    const geo = new THREE.CylinderGeometry(thickness, thickness, len, 5);
    geo.rotateX(Math.PI * 0.5);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.effects.push({ mesh, mat, geo, life: duration, maxLife: duration, type: 'tracer' });
  }

  spawnKatanaFlair(origin, yaw) {
    const geo = new THREE.RingGeometry(1.1, 2.35, 18, 1, -Math.PI * 0.45, Math.PI * 0.9);
    geo.rotateX(-Math.PI * 0.5);
    const mat = new THREE.MeshBasicMaterial({
      color: '#ff2a85',
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(origin.x, origin.y + 1.15, origin.z);
    mesh.rotation.y = yaw + Math.PI * 0.5;
    this.scene.add(mesh);
    this.effects.push({ mesh, mat, geo, life: 0.34, maxLife: 0.34, type: 'katana' });
  }

  update(dt, playerPos, isFirstPerson, inVehicle, onPickupAmmo) {
    const showFp = isFirstPerson && !inVehicle && this.current !== 'FIST';
    this.fpGroup.visible = showFp;
    if (showFp) {
      this._syncFpMesh();
    }

    if (this.reloadTimer > 0) {
      this.reloadTimer = Math.max(0, this.reloadTimer - dt);
      const p = 1 - this.reloadTimer / 0.85;
      const dip = Math.sin(p * Math.PI);
      this.fpGroup.position.set(0.28 - dip * 0.06, -0.24 - dip * 0.14, -0.45 + dip * 0.08);
      this.fpGroup.rotation.set(-dip * 0.65, dip * 0.35, dip * 0.45);
    } else if (this.scoped && showFp) {
      this.fpGroup.position.lerp(new THREE.Vector3(0.0, -0.15, -0.35), Math.min(1, dt * 15));
      this.fpGroup.rotation.set(0, 0, 0);
    } else {
      this.fpGroup.position.lerp(new THREE.Vector3(0.28, -0.24, -0.45), Math.min(1, dt * 12));
      this.fpGroup.rotation.set(0, 0, 0);
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.scene.remove(fx.mesh);
        fx.geo.dispose();
        fx.mat.dispose();
        this.effects.splice(i, 1);
        continue;
      }
      const frac = fx.life / fx.maxLife;
      fx.mat.opacity = frac;
      if (fx.type === 'katana') {
        const s = 1 + (1 - frac) * 0.75;
        fx.mesh.scale.set(s, 1, s);
      }
    }

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.phase += dt * 3;
      pk.box.rotation.y += dt * 2.2;
      pk.box.position.y = 0.42 + Math.sin(pk.phase) * 0.1;

      if (!inVehicle) {
        const dx = playerPos.x - pk.x;
        const dz = playerPos.z - pk.z;
        if (dx * dx + dz * dz < 4.8) {
          this.scene.remove(pk.group);
          this.pickups.splice(i, 1);
          const added = this.addM4Ammo(pk.amount);
          if (onPickupAmmo) onPickupAmmo(pk.amount, added);
        }
      }
    }
  }
}
