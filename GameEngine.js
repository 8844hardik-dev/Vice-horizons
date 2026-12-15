import * as THREE from 'three';
import { WORLD_CONFIG } from './worldConfig.js';
import { PhysicsWorld } from './PhysicsWorld.js';
import { SunsetAtmosphere } from './SunsetAtmosphere.js';
import { BlobShadows } from './BlobShadows.js';
import { PostProcessing } from './PostProcessing.js';
import { DynamicResolution } from './DynamicResolution.js';
import { ChunkStreamer } from './ChunkStreamer.js';
import { WorldBorder } from './WorldBorder.js';
import { PlayerController } from './PlayerController.js';
import { VehicleManager } from './VehicleManager.js';
import { NPCManager } from './NPCManager.js';
import { Minimap } from './Minimap.js';
import { NetworkManager } from './NetworkManager.js';
import { RemotePlayerManager } from './RemotePlayerManager.js';
import { WeaponSystem } from './WeaponSystem.js';
import { ShopManager } from './ShopManager.js';
import { MilitaryBase } from './MilitaryBase.js';
import { Helicopter } from './Helicopter.js';
import { SoundManager } from './SoundManager.js';
import { ClubInterior } from './ClubInterior.js';
import { SusanooSystem } from './SusanooSystem.js';
import { modelLoader } from './ModelLoader.js';

export class GameEngine {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ui = ui;
    this.running = false;
    this.paused = true;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      62,
      window.innerWidth / window.innerHeight,
      0.2,
      1600
    );
    this.scene.add(this.camera);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance'
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.dynamicRes = new DynamicResolution((pixelRatio, scale) => {
      this.post.setSize(window.innerWidth, window.innerHeight, pixelRatio);
      this.ui.statRes.textContent = `${Math.round(scale * 100)}%`;
    });

    this.post = new PostProcessing(this.renderer, this.scene, this.camera);
    this.post.setSize(
      window.innerWidth,
      window.innerHeight,
      this.dynamicRes.getEffectivePixelRatio()
    );

    this.physicsWorld = new PhysicsWorld();
    this.atmosphere = null;
    this.blobShadows = null;
    this.chunkStreamer = null;
    this.worldBorder = null;
    this.player = null;
    this.vehicles = null;
    this.npcs = null;
    this.weapons = null;
    this.shops = null;
    this.militaryBase = null;
    this.helicopter = null;
    this.sound = new SoundManager();
    this.club = null;
    this.susanoo = null;
    this.minimap = ui.minimapCanvas ? new Minimap(ui.minimapCanvas, ui.fullMapCanvas) : null;

    this.network = new NetworkManager();
    this.remotePlayers = null;

    this.wantedLevel = 0;
    this.wantedTimer = 0;
    this.wastedTimer = 0;
    this.toastTimer = 0;
    this.lastAttackerId = null;
    this.lastAttackerTimer = 0;
    this.onOpenShop = null;

    this._raycaster = new THREE.Raycaster();
    this._lastTime = performance.now();
    this._fpsAccum = 0;
    this._fpsFrames = 0;
    this.quality = localStorage.getItem('vh_quality') || WORLD_CONFIG.DEFAULT_QUALITY;
  }

  cycleQuality() {
    const order = ['LOW', 'MEDIUM', 'HIGH'];
    const next = order[(order.indexOf(this.quality) + 1) % order.length];
    this.setQuality(next);
  }

  setQuality(quality, silent = false) {
    this.quality = quality;
    localStorage.setItem('vh_quality', quality);
    if (this.post) this.post.setQuality(quality);
    if (this.atmosphere) this.atmosphere.setQuality(quality);
    if (this.chunkStreamer) this.chunkStreamer.setQuality(quality);

    if (quality === 'LOW') {
      WORLD_CONFIG.MIN_RES_SCALE = 0.5;
      WORLD_CONFIG.MAX_RES_SCALE = 0.72;
      this.dynamicRes.scale = 0.72;
    } else if (quality === 'MEDIUM') {
      WORLD_CONFIG.MIN_RES_SCALE = 0.6;
      WORLD_CONFIG.MAX_RES_SCALE = 0.9;
      this.dynamicRes.scale = 0.85;
    } else {
      WORLD_CONFIG.MIN_RES_SCALE = 0.75;
      WORLD_CONFIG.MAX_RES_SCALE = 1.0;
      this.dynamicRes.scale = 1.0;
    }
    this.post.setSize(window.innerWidth, window.innerHeight, this.dynamicRes.getEffectivePixelRatio());

    if (this.ui.gfxBtn) {
      const label = quality === 'MEDIUM' ? 'MED' : quality;
      this.ui.gfxBtn.textContent = `GFX: ${label}`;
    }
    if (!silent) {
      this.showToast(`GRAPHICS: ${quality}`, 1.8);
    }
  }

  showToast(text, duration = 2.4) {
    if (!this.ui.toast) return;
    this.ui.toast.textContent = text;
    this.ui.toast.classList.remove('hidden');
    this.toastTimer = duration;
  }

  async boot(onStage) {
    onStage(12, 'Initializing Rapier WASM physics...');
    await this.physicsWorld.init();

    onStage(25, 'Loading 3D models & textures...');
    await modelLoader.preloadAll();

    onStage(35, 'Building Vice City sunset atmosphere & world border...');
    this.atmosphere = new SunsetAtmosphere(this.scene, this.renderer);
    this.blobShadows = new BlobShadows(this.scene, this.atmosphere.sunDir);
    this.chunkStreamer = new ChunkStreamer(this.scene, this.physicsWorld);
    this.worldBorder = new WorldBorder(this.scene);

    onStage(55, 'Streaming starting 3x3 active & horizon chunks...');
    this.player = new PlayerController(this.scene, this.physicsWorld);
    this.player.bindInput(this.canvas);
    this.chunkStreamer.preloadAround(this.player.position.x, this.player.position.z, (frac) => {
      onStage(55 + Math.round(frac * 30), 'Streaming starting 3x3 active & horizon chunks...');
    });

    onStage(90, 'Spawning traffic, weapons, shops & multiplayer...');
    this.vehicles = new VehicleManager(this.scene, this.physicsWorld);
    this.npcs = new NPCManager(this.scene);
    this.weapons = new WeaponSystem(this.scene, this.camera);
    this.shops = new ShopManager(this.scene);
    this.militaryBase = new MilitaryBase(this.scene, this.physicsWorld);
    this.helicopter = new Helicopter(this.scene, this.physicsWorld);
    this.club = new ClubInterior(this.scene, this.physicsWorld);
    this.susanoo = new SusanooSystem(this.scene);
    this.remotePlayers = new RemotePlayerManager(this.scene);
    this.setQuality(this.quality, true);

    this.club.onEnterClub = () => {
      this.chunkStreamer.paused = true;
      this.worldBorder.group.visible = false;
      this.atmosphere.setClubMode(true);
      this.showToast('WELCOME TO CLUB MALIBU (2 FLOORS)!', 2.4);
    };
    this.club.onExitClub = () => {
      this.chunkStreamer.paused = false;
      this.worldBorder.group.visible = true;
      this.atmosphere.setClubMode(false);
      this.showToast('EXITED CLUB • GUARDS CLEARED', 2.2);
    };
    this.club.onGuardShoot = (from, to) => {
      this.weapons.spawnTracer(from, to, '#ff2a85');
      this.sound.playShot('PISTOL');
    };
    this.club.onHitPlayer = (dmg) => {
      this.player.takeDamage(dmg);
    };

    this.susanoo.onEnemyShoot = (from, to) => {
      this.weapons.spawnTracer(from, to, '#ff2a55');
      this.sound.playShot('M4');
    };
    this.susanoo.onHitPlayer = (dmg) => {
      this.player.takeDamage(dmg);
    };
    this.susanoo.onMissionComplete = () => {
      this.player.addCash(1000);
      this.showToast('SYNDICATE RAID COMPLETE! +$1000 & FASTER COOLDOWN!', 3.6);
    };

    this._wireNetwork();

    this.militaryBase.onGuardShoot = (from, to) => {
      this.weapons.spawnTracer(from, to, '#ffd166');
    };
    this.militaryBase.onHitPlayer = (dmg) => {
      this.player.takeDamage(dmg);
    };
    this.militaryBase.onGuardKilled = (g) => {
      this.player.addCash(150);
      this.weapons.spawnAmmoPickup(g.mesh.position.x, g.mesh.position.z, 25);
    };
    this.militaryBase.onHacked = () => {
      this.showToast('SECURITY HACKED! GUARDS STUNNED 10s', 3.0);
    };

    this.helicopter.onHitPlayer = (dmg) => {
      this.player.takeDamage(dmg, true);
    };
    this.helicopter.onExplode = (pos, radius) => {
      this.sound.playExplosion();
      this.militaryBase.explodeAt(pos, radius);
      const r2 = radius * radius;
      for (const npc of this.npcs.npcs) {
        if (npc.dead) continue;
        const dx = npc.mesh.position.x - pos.x;
        const dz = npc.mesh.position.z - pos.z;
        if (dx * dx + dz * dz <= r2) {
          npc.hp = 0;
          npc.dead = true;
          npc.deadTimer = 4.5;
          if (this.npcs.onKillNPC) this.npcs.onKillNPC(npc, 'car');
        }
      }
      for (const v of this.vehicles.vehicles) {
        if (v.driver) continue;
        const vp = v.getPosition();
        const dx = vp.x - pos.x;
        const dz = vp.z - pos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 <= r2) {
          const d = Math.sqrt(d2) || 1;
          v.body.setLinvel({ x: (dx / d) * 22, y: 11, z: (dz / d) * 22 }, true);
        }
      }
      if (this.network.connected) {
        const heliR2 = (radius + 3.5) * (radius + 3.5);
        for (const rp of this.remotePlayers.players.values()) {
          const dx = rp.pos.x - pos.x;
          const dy = rp.pos.y - pos.y;
          const dz = rp.pos.z - pos.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (rp.inHeli && d2 <= heliR2) {
            this.network.sendHit(rp.id, 0, 0, 0, true);
          } else if (!rp.inHeli && d2 <= r2) {
            const d = Math.hypot(dx, dz) || 1;
            this.network.sendHit(rp.id, 45, (dx / d) * 14, (dz / d) * 14, false);
          }
        }
      }
    };

    this.vehicles.onPoliceDeploy = (policeCar) => {
      const cp = policeCar.getPosition();
      this.npcs.spawnCopAt(cp.x + 2.3, cp.z);
      this.npcs.spawnCopAt(cp.x - 2.3, cp.z);
    };

    this.npcs.onNpcShoot = (from, to) => {
      this.weapons.spawnTracer(from, to, '#ff2a55');
    };

    this.player.onMeleeHit = (origin, fwdDir, spec) => {
      this.sound.playShot(spec.id);
      if (this.club.inClub) {
        this.club.tryAttackInside(origin, fwdDir, spec.range, spec.npcDmg);
      }
      const cause = spec.id === 'KATANA' ? 'katana' : 'punch';
      this.npcs.tryHit(origin, fwdDir, spec.range, spec.npcDmg, cause);
      this.militaryBase.tryMeleeGuard(origin, fwdDir, spec.range, spec.npcDmg);

      // PvP melee hit — never triggers NPCs or Police
      const remoteHit = this.remotePlayers.tryHitRemote(origin, fwdDir, spec.range, spec.playerDmg);
      if (remoteHit && this.network.connected) {
        this.network.sendHit(remoteHit.id, remoteHit.damage, remoteHit.knockX, remoteHit.knockZ);
      }
    };

    this.player.onShootHit = (rayOrigin, rayDir, spec) => {
      this.sound.playShot(spec.id);
      if (this.club.inClub) {
        this.club.tryAttackInside(rayOrigin, rayDir, spec.range, spec.npcDmg);
      }
      const hackHit = this.militaryBase.tryShootHackBox(rayOrigin, rayDir, spec.range);
      const guardRes = this.militaryBase.tryShootGuard(rayOrigin, rayDir, spec.range, spec.npcDmg);
      const npcRes = this.npcs.tryShootHit(rayOrigin, rayDir, spec.range, spec.npcDmg, 'gun');
      const remoteRes = this.remotePlayers.tryShootRemote(rayOrigin, rayDir, spec.range, spec.playerDmg);

      let endPos = rayOrigin.clone().addScaledVector(rayDir, spec.range);
      if (npcRes && remoteRes) {
        const dNpc = rayOrigin.distanceToSquared(npcRes.hitPos);
        const dRem = rayOrigin.distanceToSquared(remoteRes.hitPos);
        endPos = dNpc <= dRem ? npcRes.hitPos : remoteRes.hitPos;
      } else if (npcRes) {
        endPos = npcRes.hitPos;
      } else if (remoteRes) {
        endPos = remoteRes.hitPos;
      } else if (hackHit) {
        endPos = hackHit;
      } else if (guardRes) {
        endPos = guardRes.hitPos;
      }

      const muzzleStart = new THREE.Vector3(
        this.player.position.x,
        this.player.position.y + 1.38,
        this.player.position.z
      ).addScaledVector(rayDir, 0.55);
      this.weapons.spawnTracer(muzzleStart, endPos, spec.id === 'M4' ? '#2ce8f5' : '#ffd166');

      if (remoteRes && this.network.connected) {
        this.network.sendHit(remoteRes.id, remoteRes.damage, remoteRes.knockX, remoteRes.knockZ);
      }
    };

    this.player.onClawShoot = (rayOrigin, rayDir, spec) => {
      const npcHit = this.npcs.raycastNPC(rayOrigin, rayDir, spec.range);
      const carHit = this.vehicles.raycastVehicle(rayOrigin, rayDir, spec.range);

      this._raycaster.set(rayOrigin, rayDir);
      this._raycaster.far = spec.range;
      const chunkGroups = [];
      for (const c of this.chunkStreamer.activeChunks.values()) chunkGroups.push(c.group);
      const hits = this._raycaster.intersectObjects(chunkGroups, true);
      const bHit = hits.find((h) => h.point.y >= 1.2) || null;

      let bestType = null;
      let bestDist = spec.range + 1;
      if (npcHit && npcHit.dist < bestDist) {
        bestType = 'npc';
        bestDist = npcHit.dist;
      }
      if (carHit && carHit.dist < bestDist) {
        bestType = 'car';
        bestDist = carHit.dist;
      }
      if (bHit && bHit.distance < bestDist) {
        bestType = 'building';
        bestDist = bHit.distance;
      }

      const muzzle = new THREE.Vector3(
        this.player.position.x,
        this.player.position.y + 1.38,
        this.player.position.z
      ).addScaledVector(rayDir, 0.55);

      if (bestType === 'npc') {
        this.player.stopGrapple();
        this.npcs.pullByClaw(npcHit.npc, this.player.position);
        this.weapons.spawnTracer(muzzle, npcHit.hitPos, '#2ce8f5', 0.035, 0.36);
      } else if (bestType === 'car') {
        this.player.stopGrapple();
        this.vehicles.pullVehicleByClaw(carHit.vehicle, this.player.position);
        this.weapons.spawnTracer(muzzle, carHit.hitPos, '#2ce8f5', 0.04, 0.38);
      } else if (bestType === 'building') {
        this.player.startGrapple(bHit.point);
      } else {
        this.weapons.spawnTracer(
          muzzle,
          rayOrigin.clone().addScaledVector(rayDir, spec.range * 0.55),
          '#ff2a85',
          0.025,
          0.14
        );
      }
    };

    this.npcs.onHitPlayer = (dmg) => {
      this.player.takeDamage(dmg);
    };

    this.player.onWasted = () => {
      this.wastedTimer = 2.2;
      this.wantedLevel = 0;
      this.weapons.scoped = false;
      this.npcs.clearCops();
      if (this.player.inHelicopter) {
        this.helicopter.respawnAtBase();
      }
      if (
        this.network.connected &&
        this.lastAttackerId &&
        this.lastAttackerTimer > 0 &&
        this.remotePlayers.players.has(this.lastAttackerId)
      ) {
        this.network.sendLoot(
          this.lastAttackerId,
          this.player.cash,
          {
            M4: this.weapons.unlocked.M4,
            KATANA: this.weapons.unlocked.KATANA,
            CLAW: this.weapons.unlocked.CLAW
          },
          this.weapons.m4Ammo
        );
        this.player.cash = 0;
        this.weapons.resetPurchased();
        this.player.setEquippedWeapon(this.weapons.current);
      }
      this.lastAttackerId = null;
      this.lastAttackerTimer = 0;
      if (this.ui.wastedOverlay) this.ui.wastedOverlay.classList.remove('hidden');
    };

    this.npcs.onKillNPC = (npc, cause) => {
      if (cause !== 'cop_hit') {
        const reward = npc.isCop ? 150 : 75;
        this.player.addCash(reward);
        if (npc.isCop) {
          this.weapons.spawnAmmoPickup(npc.mesh.position.x, npc.mesh.position.z, 25);
        }
      }

      if (npc.isCop || cause === 'cop_hit') {
        this._setWantedLevel(3);
      } else if (cause === 'car') {
        this._setWantedLevel(Math.max(this.wantedLevel, 2));
      } else {
        this._setWantedLevel(Math.max(this.wantedLevel, 1));
      }
    };

    this._bindEvents();
    this.atmosphere.update(this.player.position, 0.016);
    this.post.render();

    onStage(100, 'Ready! Choose Solo or Multiplayer Room.');
  }

  _wireNetwork() {
    this.network.onJoined = (msg) => {
      for (const p of msg.players) {
        this.remotePlayers.addPlayer(p.id, p.name, p.state);
      }
      this._updateRoomBadge();
    };
    this.network.onPlayerJoined = (msg) => {
      this.remotePlayers.addPlayer(msg.id, msg.name);
      this._updateRoomBadge();
    };
    this.network.onPlayerLeft = (msg) => {
      this.remotePlayers.removePlayer(msg.id);
      this._updateRoomBadge();
    };
    this.network.onRemoteState = (msg) => {
      this.remotePlayers.applyState(msg.id, msg.state);
    };
    this.network.onHit = (msg) => {
      this.lastAttackerId = msg.fromId;
      this.lastAttackerTimer = 10.0;
      if (msg.isHeliHit && this.player.inHelicopter) {
        const destroyed = this.helicopter.takeMissileHit();
        if (this.helicopter.hp === 2) {
          this.showToast('CHOPPER DAMAGED! LOSING ALTITUDE!', 2.6);
        }
        if (destroyed) {
          this.helicopter.respawnAtBase();
          this.player.takeDamage(999, true);
        }
      } else if (!msg.isHeliHit) {
        this.player.takeDamage(msg.damage);
        this.player.applyKnockback(msg.knockX, msg.knockZ);
      }
    };
    this.network.onLoot = (msg) => {
      this.player.addCash(msg.cash || 0);
      this.weapons.grantLoot(msg);
      this.showToast(`PVP LOOT! +$${msg.cash || 0} & WEAPONS!`, 3.2);
    };
  }

  _updateRoomBadge() {
    if (!this.ui.roomBadge) return;
    if (this.network.connected && this.network.roomCode) {
      const count = 1 + (this.remotePlayers ? this.remotePlayers.players.size : 0);
      this.ui.roomBadge.textContent = `ROOM ${this.network.roomCode} (${count}/5)`;
      this.ui.roomBadge.classList.remove('hidden');
    } else {
      this.ui.roomBadge.classList.add('hidden');
    }
  }

  _setWantedLevel(level) {
    this.wantedLevel = Math.min(3, level);
    this.wantedTimer = 15.0;
    if (this.wantedLevel >= 1 && this.npcs) {
      this.npcs.spawnCopNear(this.player.position);
    }
  }

  start() {
    this.paused = false;
    this._updateRoomBadge();
    if (!this.running) {
      this.running = true;
      this._lastTime = performance.now();
      requestAnimationFrame((t) => this._loop(t));
    }
  }

  selectWeapon(id) {
    if (!this.weapons || !this.player) return false;
    if (!this.weapons.select(id)) return false;
    this.player.setEquippedWeapon(id);
    if (id === 'M4' && this.weapons.m4Ammo > 0) {
      this.weapons.triggerReload();
    }
    return true;
  }

  toggleScope() {
    if (!this.weapons || this.paused) return;
    if (this.susanoo && this.susanoo.active) {
      this.triggerSusanooShockwave();
      return;
    }
    this.weapons.toggleScope();
  }

  orderClubDrink() {
    if (!this.club || !this.club.isNearBar(this.player.position)) return;
    if (!this.player.spendCash(40)) {
      this.showToast('NEED $40 FOR A VICE DRINK!');
      return;
    }
    this.player.startDrinkAnimation(() => {
      this.showToast('REFRESHED! +100 HP & SPEED BOOST!', 2.6);
    });
  }

  activateSusanoo() {
    if (!this.susanoo || this.paused) return;
    if (!this.susanoo.unlocked && !this.susanoo.missionActive) {
      this.showToast('BUY SASUKE SUSANOO ($1500) AT AMMU-VICE!');
      return;
    }
    if (this.susanoo.activate(this.player.position, this.vehicles.vehicles, this.npcs.npcs, this.sound)) {
      this.showToast('SUSANOO AWAKENED! (30s • 90% ARMOR)', 2.8);
    } else if (this.susanoo.cooldownTimer > 0) {
      this.showToast(`SUSANOO COOLDOWN: ${Math.ceil(this.susanoo.cooldownTimer)}s`);
    }
  }

  triggerSusanooShockwave() {
    if (!this.susanoo || !this.susanoo.active) return;
    if (this.susanoo.performShockwave(this.player.position, this.vehicles.vehicles, this.npcs.npcs, this.remotePlayers.players, this.network, this.sound)) {
      this.showToast('20M PURPLE SHOCKWAVE!', 1.8);
    }
  }

  startSusanooMission() {
    if (!this.susanoo || this.paused || this.club.inClub) return;
    if (this.susanoo.startMission(this.player.position, this.sound)) {
      this.showToast('SYNDICATE RAID STARTED! CLEAR 3 WAVES!', 3.2);
    }
  }

  performPlayerAttack() {
    if (!this.player || this.paused) return;
    if (this.susanoo && this.susanoo.active) {
      const rayDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      this.player.yaw = Math.atan2(rayDir.x, rayDir.z);
      this.susanoo.performSlash(
        this.player.position,
        rayDir,
        this.vehicles.vehicles,
        this.npcs.npcs,
        this.remotePlayers.players,
        this.network,
        this.sound
      );
      return;
    }
    this.player.triggerAttack(this.weapons, this.camera);
  }

  toggleCamera() {
    if (!this.player || this.paused) return;
    const mode = this.player.toggleCameraMode();
    if (this.ui.btnCam) this.ui.btnCam.textContent = mode;
    if (this.ui.btnDriveCam) this.ui.btnDriveCam.textContent = mode;
  }

  toggleVehicle() {
    if (!this.player || this.paused || this.wastedTimer > 0) return;
    if (this.player.inVehicle || this.player.inHelicopter || this.player.ridingRemote) {
      this.player.exitVehicle();
      return;
    }

    const heliPos = this.helicopter.getPosition();
    const heliDist = Math.hypot(heliPos.x - this.player.position.x, heliPos.z - this.player.position.z);
    if (heliDist < 5.4 && Math.abs(heliPos.y - this.player.position.y) < 3.5 && !this.helicopter.driver) {
      this.weapons.scoped = false;
      this.player.enterHelicopter(this.helicopter);
      this.wantedLevel = 3;
      this.wantedTimer = 12.0; // Survive 12s to clear 3-Star Bazooka cops
      this.showToast('CHOPPER HIJACKED! SURVIVE 12s!', 3.0);
      return;
    }

    const localCar = this.vehicles.findNearestVehicle(this.player.position);
    const remoteCar = this.remotePlayers.findNearestCar(this.player.position);

    if (remoteCar && (!localCar || remoteCar.pos.distanceToSquared(this.player.position) <= localCar.getPosition().distanceToSquared(this.player.position))) {
      this.weapons.scoped = false;
      this.player.enterRemotePassenger(remoteCar);
      this.showToast(`Riding with ${remoteCar.name}`);
      return;
    }

    if (localCar) {
      this.weapons.scoped = false;
      if (localCar.isPolice) {
        this._setWantedLevel(3);
      } else if (localCar.hasTrafficDriver) {
        localCar.hasTrafficDriver = false;
        const cp = localCar.getPosition();
        this.npcs.spawnAngryDriver(cp.x - 2.2, cp.z);
        this._setWantedLevel(Math.max(this.wantedLevel, 1));
      }
      localCar.driver = this.player;
      this.player.enterVehicle(localCar);
    }
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.post.setSize(
        window.innerWidth,
        window.innerHeight,
        this.dynamicRes.getEffectivePixelRatio()
      );
    });

    window.addEventListener('keydown', (e) => {
      if (this.paused) return;
      if (e.code === 'KeyE' || e.code === 'KeyF') this.toggleVehicle();
      if (e.code === 'KeyJ') {
        if (this.player.inHelicopter) {
          this.helicopter.fireMissile(this.camera);
          this.sound.playMissile();
        } else {
          this.performPlayerAttack();
        }
      }
      if (e.code === 'KeyU') this.activateSusanoo();
      if (e.code === 'KeyN') this.startSusanooMission();
      if (e.code === 'KeyR' && this.weapons.current === 'M4' && this.weapons.m4Ammo > 0) this.weapons.triggerReload();
      if (e.code === 'KeyV') this.toggleScope();
      if (e.code === 'KeyC') this.toggleCamera();
      if (e.code === 'Digit1') this.selectWeapon('FIST');
      if (e.code === 'Digit2') this.selectWeapon('PISTOL');
      if (e.code === 'Digit3') this.selectWeapon('M4');
      if (e.code === 'Digit4') this.selectWeapon('KATANA');
      if (e.code === 'Digit5') this.selectWeapon('CLAW');
      if (e.code === 'KeyP') this.ui.perfPanel.classList.toggle('hidden');
      if (e.code === 'KeyG') this.cycleQuality();
    });
  }

  _loop(now) {
    if (!this.running) return;
    requestAnimationFrame((t) => this._loop(t));

    const frameMs = now - this._lastTime;
    this._lastTime = now;
    const dt = Math.min(frameMs / 1000, 0.05);

    if (this.lastAttackerTimer > 0) {
      this.lastAttackerTimer -= dt;
      if (this.lastAttackerTimer <= 0) this.lastAttackerId = null;
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0 && this.ui.toast) {
        this.ui.toast.classList.add('hidden');
      }
    }

    if (!this.paused) {
      if (this.wastedTimer > 0) {
        this.wastedTimer -= dt;
        if (this.wastedTimer <= 0) {
          this.player.respawn();
          if (this.ui.wastedOverlay) this.ui.wastedOverlay.classList.add('hidden');
        }
      } else {
        this.physicsWorld.step(dt);
        this.player.update(dt, this.camera);
        this.chunkStreamer.update(this.player.position, dt);
        this.atmosphere.update(this.player.position, dt, this.player.inVehicle ? this.player.inVehicle.getPosition() : null);
        if (!this.club.inClub) this.worldBorder.update(this.player.position, dt);

        this.weapons.update(
          dt,
          this.player.position,
          this.player.cameraMode === '1ST',
          Boolean(this.player.inVehicle || this.player.ridingRemote),
          (picked) => {
            if (this.weapons.unlocked.M4) {
              this.showToast(`M4 AMMO +${picked} (RELOADING)`);
            } else {
              this.showToast(`M4 AMMO +${picked} (BUY VICE M4 AT SHOP)`);
            }
          }
        );

        this.shops.update(
          dt,
          this.player.position,
          Boolean(this.player.inVehicle || this.player.ridingRemote),
          (shop) => {
            if (this.onOpenShop) this.onOpenShop(shop);
          }
        );

        if (this.wantedLevel > 0) {
          this.wantedTimer -= dt;
          if (this.wantedTimer <= 0) {
            this.wantedLevel = 0;
            this.npcs.clearCops();
          }
        }

        const boosting =
          this.player.inVehicle &&
          (this.player.driveInput.nitro ||
            this.player.keys.has('ShiftLeft') ||
            this.player.keys.has('ShiftRight')) &&
          this.player.inVehicle.speedKmh > 20;

        let targetFov = 62;
        if (this.weapons.scoped && !this.player.inVehicle && !this.player.ridingRemote) {
          targetFov = 28;
        } else if (boosting) {
          targetFov = 72;
        }
        if (Math.abs(this.camera.fov - targetFov) > 0.1) {
          this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 8));
          this.camera.updateProjectionMatrix();
        }

        this.blobShadows.beginFrame();
        this.chunkStreamer.collectPropShadows(this.blobShadows);
        this.club.update(dt, this.player, Boolean(this.player.inVehicle || this.player.inHelicopter));
        this.susanoo.update(dt, this.player.position, this.player.yaw);
        this.player.susanooActive = this.susanoo.active;
        this.player.damageMultiplier = this.susanoo.active ? 0.1 : 1.0;

        this.sound.updateVehicleAudio(
          Boolean(this.player.inVehicle),
          this.player.inVehicle?.type,
          this.player.inVehicle?.speedKmh || 0,
          boosting,
          Boolean(this.player.inHelicopter),
          this.helicopter.rotorSpin
        );

        this.militaryBase.update(dt, this.player.position, this.player);
        this.helicopter.update(dt, this.player.keys, this.player.heliInput, this.wantedLevel, this.chunkStreamer);
        this.vehicles.update(
          dt,
          this.player.position,
          this.player.keys,
          this.player.driveInput,
          this.wantedLevel,
          this.blobShadows
        );
        this.npcs.update(dt, this.player.position, this.vehicles.vehicles, this.blobShadows);
        this.remotePlayers.update(dt, this.blobShadows);
        this.blobShadows.commit(this.player.position);

        if (this.network.connected) {
          const inAnyCar = Boolean(this.player.inVehicle || this.player.ridingRemote);
          this.network.sendState(dt, {
            x: +this.player.position.x.toFixed(2),
            y: +this.player.position.y.toFixed(2),
            z: +this.player.position.z.toFixed(2),
            yaw: +this.player.yaw.toFixed(3),
            speed: +this.player.horizSpeed.toFixed(2),
            sprinting: this.player.isSprinting,
            punching: this.player.punchTimer > 0.15,
            inHeli: Boolean(this.player.inHelicopter),
            susanooActive: Boolean(this.susanoo.active),
            inCar: inAnyCar,
            isPassenger: Boolean(this.player.ridingRemote),
            ridingHostId: this.player.ridingRemote?.id || null,
            carType: this.player.inVehicle?.type || null,
            carColor: this.player.inVehicle?.colorHex || null
          });
        }
      }

      if (this.minimap) {
        const heading =
          this.player.inVehicle && this.player.cameraMode === '1ST'
            ? -this.player.inVehicle.yaw
            : this.player.cameraYaw;
        const heliPos = this.helicopter ? this.helicopter.getPosition() : null;
        this.minimap.renderMini(
          this.player.position,
          heading,
          this.vehicles.vehicles,
          this.npcs.npcs,
          this.remotePlayers.players,
          this.wantedLevel,
          heliPos
        );
        this.minimap.renderFull(
          this.player.position,
          heading,
          this.vehicles.vehicles,
          this.npcs.npcs,
          this.remotePlayers.players,
          heliPos
        );
      }

      this.dynamicRes.update(frameMs, dt);
      this._updateHUD(frameMs, dt);
    }

    this.post.render();
  }

  _updateHUD(frameMs, dt) {
    this._fpsAccum += dt;
    this._fpsFrames++;
    if (this._fpsAccum >= 0.4) {
      const fps = Math.round(this._fpsFrames / this._fpsAccum);
      this.ui.statFps.textContent = `${fps}`;
      const info = this.renderer.info;
      this.ui.statMem.textContent = `${info.memory.geometries} / ${info.memory.textures}`;
      this.ui.statCalls.textContent = `${info.render.calls}`;
      this._fpsAccum = 0;
      this._fpsFrames = 0;
    }

    const { cx, cz } = ChunkStreamer.worldToChunk(this.player.position.x, this.player.position.z);
    this.ui.statChunk.textContent = `${cx}, ${cz}`;

    if (this.ui.hpFill) {
      this.ui.hpFill.style.width = `${Math.max(0, this.player.hp)}%`;
    }
    if (this.ui.cashDisplay) {
      this.ui.cashDisplay.textContent = `$${this.player.cash}`;
    }

    if (this.ui.wantedStars) {
      if (this.wantedLevel > 0) {
        this.ui.wantedStars.classList.remove('hidden');
        this.ui.wantedStars.textContent = '\u2605'.repeat(this.wantedLevel);
      } else {
        this.ui.wantedStars.classList.add('hidden');
      }
    }

    const spec = this.weapons.getSpec();
    if (this.ui.weaponHudLabel) {
      const ammoStr = spec.id === 'M4' ? ` ${this.weapons.m4Ammo}` : spec.id === 'PISTOL' ? ' \u221E' : '';
      this.ui.weaponHudLabel.textContent = `${spec.label}${ammoStr}`;
    }
    if (this.ui.btnPunch) {
      this.ui.btnPunch.textContent = spec.btnText;
    }

    const inHeli = Boolean(this.player.inHelicopter);
    const inCar = Boolean(this.player.inVehicle || this.player.ridingRemote);
    const isPassenger = Boolean(this.player.ridingRemote);
    this.ui.footControls.classList.toggle('hidden', inCar || inHeli);
    this.ui.driveControls.classList.toggle('hidden', !inCar || isPassenger || inHeli);
    if (this.ui.heliControls) {
      this.ui.heliControls.classList.toggle('hidden', !inHeli);
    }
    if (this.ui.heliDespawnBadge) {
      if (!this.helicopter.driver && this.helicopter.despawnTimer > 0) {
        const secs = Math.ceil(this.helicopter.despawnTimer);
        const m = Math.floor(secs / 60);
        const s = String(secs % 60).padStart(2, '0');
        this.ui.heliDespawnBadge.textContent = `HELI DESPAWN ${m}:${s}`;
        this.ui.heliDespawnBadge.classList.remove('hidden');
      } else {
        this.ui.heliDespawnBadge.classList.add('hidden');
      }
    }
    if (this.ui.passengerBar) {
      this.ui.passengerBar.classList.toggle('hidden', !isPassenger);
    }

    const showCrosshair = inHeli || this.susanoo.active || (!inCar && (spec.id === 'PISTOL' || spec.id === 'M4' || spec.id === 'CLAW'));
    if (this.ui.crosshair) {
      this.ui.crosshair.classList.toggle('hidden', !showCrosshair);
      this.ui.crosshair.classList.toggle('scoped', !inHeli && this.weapons.scoped);
    }
    if (this.ui.scopeOverlay) {
      this.ui.scopeOverlay.classList.toggle('hidden', !(!inHeli && showCrosshair && this.weapons.scoped));
    }
    if (this.ui.btnScope) {
      const showSpecial = this.susanoo.active || (!inCar && spec.id === 'M4');
      this.ui.btnScope.classList.toggle('hidden', !showSpecial);
      this.ui.btnScope.textContent = this.susanoo.active ? 'SHOCK' : 'SCOPE';
      this.ui.btnScope.classList.toggle('active', this.weapons.scoped || this.susanoo.active);
    }
    if (this.ui.btnDrink) {
      this.ui.btnDrink.classList.toggle('hidden', !this.club.isNearBar(this.player.position));
    }
    if (this.ui.btnSusanoo) {
      this.ui.btnSusanoo.classList.toggle('hidden', inCar || inHeli || (!this.susanoo.unlocked && !this.susanoo.active));
      if (this.susanoo.active) {
        this.ui.btnSusanoo.textContent = this.susanoo.missionActive ? `WAVE ${this.susanoo.missionWave}` : `${Math.ceil(this.susanoo.activeTimer)}s`;
      } else if (this.susanoo.cooldownTimer > 0) {
        this.ui.btnSusanoo.textContent = `CD ${Math.ceil(this.susanoo.cooldownTimer)}s`;
      } else {
        this.ui.btnSusanoo.textContent = 'SUSANOO';
      }
      this.ui.btnSusanoo.classList.toggle('active', this.susanoo.active);
    }
    if (this.ui.btnMission) {
      this.ui.btnMission.classList.toggle('hidden', inCar || inHeli || this.club.inClub);
      this.ui.btnMission.textContent = this.susanoo.missionActive ? `WAVE ${this.susanoo.missionWave}/3` : 'MISSION';
      this.ui.btnMission.classList.toggle('active', this.susanoo.missionActive);
    }

    if (inHeli) {
      this.ui.hudMode.textContent = 'ATTACK HELI';
      this.ui.hudPrompt.classList.add('hidden');
      this.ui.speedometer.classList.remove('hidden');
      this.ui.statSpeed.textContent = `${this.player.horizSpeed}`;
    } else if (inCar) {
      this.ui.hudMode.textContent = isPassenger ? 'PASSENGER' : this.player.inVehicle.type;
      this.ui.hudPrompt.classList.add('hidden');
      this.ui.speedometer.classList.remove('hidden');
      this.ui.statSpeed.textContent = `${this.player.horizSpeed}`;
    } else {
      this.ui.hudMode.textContent = this.player.inWater ? 'SWIMMING' : 'ON FOOT';
      this.ui.speedometer.classList.add('hidden');
      const hp = this.helicopter.getPosition();
      const nearHeli = !this.helicopter.driver && Math.hypot(hp.x - this.player.position.x, hp.z - this.player.position.z) < 5.4;
      const nearLocal = this.vehicles.findNearestVehicle(this.player.position);
      const nearRemote = this.remotePlayers.findNearestCar(this.player.position);
      const nearAny = Boolean(nearHeli || nearLocal || nearRemote);
      this.ui.hudPrompt.classList.toggle('hidden', !nearAny);
      this.ui.btnCar.classList.toggle('hidden', !nearAny);
      this.ui.btnCar.textContent = nearHeli ? 'HELI' : 'CAR';
    }
  }
}
