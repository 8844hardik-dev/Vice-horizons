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
    npcDmg: 55, // 2 shots kill 100 HP NPC
    playerDmg: 25, // 4 shots kill 100 HP player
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
    range: 5.2, // 2x Fist range
    npcDmg: 150, // 1-shot kill NPC
    playerDmg: 60,
    cooldown: 0.42,
    unlimited: true
  }
};

export function buildWeaponPropMesh(weaponId) {
  const g = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.8, roughness: 0.25 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: '#2ce8f5',
    emissive: '#2ce8f5',
    emissiveIntensity: 0.5,
    roughness: 0.3
  });

  if (weaponId === 'PISTOL') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.26), darkMetal);
    slide.position.set(0, 0.02, 0.08);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.07), darkMetal);
    grip.position.set(0, -0.06, -0.02);
    grip.rotation.x = 0.2;
    g.add(slide, grip);
  } else if (weaponId === 'M4') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.48), darkMetal);
    body.position.set(0, 0.02, 0.14);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 6), darkMetal);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.04, 0.48);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.08), darkMetal);
    mag.position.set(0, -0.1, 0.16);
    mag.rotation.x = -0.18;
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.16, 8), accentMat);
    scope.rotation.x = Math.PI * 0.5;
    scope.position.set(0, 0.1, 0.12);
    g.add(body, barrel, mag, scope);
  } else if (weaponId === 'KATANA') {
    const hilt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.26, 6),
      new THREE.MeshStandardMaterial({ color: '#ff2a85', roughness: 0.5 })
    );
    hilt.rotation.x = Math.PI * 0.5;
    hilt.position.set(0, 0, -0.04);
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.02, 8), darkMetal);
    guard.rotation.x = Math.PI * 0.5;
    guard.position.set(0, 0, 0.09);
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.055, 0.98),
      new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        emissive: '#2ce8f5',
        emissiveIntensity: 0.35,
        metalness: 0.9,
        roughness: 0.15
      })
    );
    blade.position.set(0, 0, 0.58);
    g.add(hilt, guard, blade);
  }
  return g;
}

/**
 * Manages weapon inventory, 1st-person viewmodel & reload animation,
 * bullet tracers, katana fading slash flair, and glowing ammo pickups.
 */
export class WeaponSystem {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;

    this.unlocked = {
      FIST: true,
      PISTOL: true,
      M4: false,
      KATANA: false
    };
    this.current = 'FIST';
    this.m4Ammo = 0;
    this.scoped = false;
    this.reloadTimer = 0;

    // Active tracers & katana slash flairs
    this.effects = [];

    // World ammo pickups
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

    // 1st-person viewmodel attached to camera
    this.fpGroup = new THREE.Group();
    this.fpGroup.position.set(0.28, -0.24, -0.45);
    this.fpWeapons = {
      PISTOL: buildWeaponPropMesh('PISTOL'),
      M4: buildWeaponPropMesh('M4'),
      KATANA: buildWeaponPropMesh('KATANA')
    };
    for (const [id, mesh] of Object.entries(this.fpWeapons)) {
      mesh.rotation.y = Math.PI;
      mesh.visible = false;
      this.fpGroup.add(mesh);
    }
    this.camera.add(this.fpGroup);

    // Seed initial glowing ammo pickups on sidewalks
    const spots = [
      [-31, -10], [46, -20], [-31, 45], [52, 52],
      [-131, -30], [146, -30], [-31, -130], [46, 140]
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

  spawnTracer(start, end, color = '#ffd166') {
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    if (len < 0.1) return;
    const geo = new THREE.CylinderGeometry(0.025, 0.025, len, 4);
    geo.rotateX(Math.PI * 0.5);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.effects.push({ mesh, mat, geo, life: 0.14, maxLife: 0.14, type: 'tracer' });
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
    // 1st-person viewmodel visibility & reload animation
    const showFp = isFirstPerson && !inVehicle && this.current !== 'FIST';
    this.fpGroup.visible = showFp;
    if (showFp) {
      this._syncFpMesh();
    }

    if (this.reloadTimer > 0) {
      this.reloadTimer = Math.max(0, this.reloadTimer - dt);
      const p = 1 - this.reloadTimer / 0.85;
      // Dip down, tilt & rack forward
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

    // Update effects (tracers & katana flair)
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

    // Update glowing ammo pickups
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
