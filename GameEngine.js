import * as THREE from 'three';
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
    this.minimap = ui.minimapCanvas ? new Minimap(ui.minimapCanvas, ui.fullMapCanvas) : null;

    this.network = new NetworkManager();
    this.remotePlayers = null;

    this.wantedLevel = 0;
    this.wantedTimer = 0;
    this.wastedTimer = 0;
    this.toastTimer = 0;
    this.onOpenShop = null;

    this._raycaster = new THREE.Raycaster();
    this._lastTime = performance.now();
    this._fpsAccum = 0;
    this._fpsFrames = 0;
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

    onStage(35, 'Building Vice City sunset atmosphere & world border...');
    this.atmosphere = new SunsetAtmosphere(this.scene);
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
    this.remotePlayers = new RemotePlayerManager(this.scene);

    this._wireNetwork();

    this.vehicles.onPoliceDeploy = (policeCar) => {
      const cp = policeCar.getPosition();
      this.npcs.spawnCopAt(cp.x + 2.3, cp.z);
      this.npcs.spawnCopAt(cp.x - 2.3, cp.z);
    };

    this.npcs.onNpcShoot = (from, to) => {
      this.weapons.spawnTracer(from, to, '#ff2a55');
    };

    this.player.onMeleeHit = (origin, fwdDir, spec) => {
      const cause = spec.id === 'KATANA' ? 'katana' : 'punch';
      this.npcs.tryHit(origin, fwdDir, spec.range, spec.npcDmg, cause);

      // PvP melee hit — never triggers NPCs or Police
      const remoteHit = this.remotePlayers.tryHitRemote(origin, fwdDir, spec.range, spec.playerDmg);
      if (remoteHit && this.network.connected) {
        this.network.sendHit(remoteHit.id, remoteHit.damage, remoteHit.knockX, remoteHit.knockZ);
      }
    };

    this.player.onShootHit = (rayOrigin, rayDir, spec) => {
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
    this.atmosphere.update(this.player.position);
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
      this.player.takeDamage(msg.damage);
      this.player.applyKnockback(msg.knockX, msg.knockZ);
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
    this.weapons.toggleScope();
  }

  toggleCamera() {
    if (!this.player || this.paused) return;
    const mode = this.player.toggleCameraMode();
    if (this.ui.btnCam) this.ui.btnCam.textContent = mode;
    if (this.ui.btnDriveCam) this.ui.btnDriveCam.textContent = mode;
  }

  toggleVehicle() {
    if (!this.player || this.paused || this.wastedTimer > 0) return;
    if (this.player.inVehicle || this.player.ridingRemote) {
      this.player.exitVehicle();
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
      if (e.code === 'KeyJ') this.player.triggerAttack(this.weapons, this.camera);
      if (e.code === 'KeyR' && this.weapons.current === 'M4' && this.weapons.m4Ammo > 0) this.weapons.triggerReload();
      if (e.code === 'KeyV') this.toggleScope();
      if (e.code === 'KeyC') this.toggleCamera();
      if (e.code === 'Digit1') this.selectWeapon('FIST');
      if (e.code === 'Digit2') this.selectWeapon('PISTOL');
      if (e.code === 'Digit3') this.selectWeapon('M4');
      if (e.code === 'Digit4') this.selectWeapon('KATANA');
      if (e.code === 'Digit5') this.selectWeapon('CLAW');
      if (e.code === 'KeyP') this.ui.perfPanel.classList.toggle('hidden');
    });
  }

  _loop(now) {
    if (!this.running) return;
    requestAnimationFrame((t) => this._loop(t));

    const frameMs = now - this._lastTime;
    this._lastTime = now;
    const dt = Math.min(frameMs / 1000, 0.05);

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
        this.atmosphere.update(this.player.position);
        this.worldBorder.update(this.player.position, dt);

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
        this.minimap.renderMini(
          this.player.position,
          heading,
          this.vehicles.vehicles,
          this.npcs.npcs,
          this.remotePlayers.players,
          this.wantedLevel
        );
        this.minimap.renderFull(
          this.player.position,
          heading,
          this.vehicles.vehicles,
          this.npcs.npcs,
          this.remotePlayers.players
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

    const inCar = Boolean(this.player.inVehicle || this.player.ridingRemote);
    const isPassenger = Boolean(this.player.ridingRemote);
    this.ui.footControls.classList.toggle('hidden', inCar);
    this.ui.driveControls.classList.toggle('hidden', !inCar || isPassenger);
    if (this.ui.passengerBar) {
      this.ui.passengerBar.classList.toggle('hidden', !isPassenger);
    }

    const showCrosshair = !inCar && (spec.id === 'PISTOL' || spec.id === 'M4' || spec.id === 'CLAW');
    if (this.ui.crosshair) {
      this.ui.crosshair.classList.toggle('hidden', !showCrosshair);
      this.ui.crosshair.classList.toggle('scoped', this.weapons.scoped);
    }
    if (this.ui.scopeOverlay) {
      this.ui.scopeOverlay.classList.toggle('hidden', !(showCrosshair && this.weapons.scoped));
    }
    if (this.ui.btnScope) {
      this.ui.btnScope.classList.toggle('hidden', inCar || spec.id !== 'M4');
      this.ui.btnScope.classList.toggle('active', this.weapons.scoped);
    }

    if (inCar) {
      this.ui.hudMode.textContent = isPassenger ? 'PASSENGER' : this.player.inVehicle.type;
      this.ui.hudPrompt.classList.add('hidden');
      this.ui.speedometer.classList.remove('hidden');
      this.ui.statSpeed.textContent = `${this.player.horizSpeed}`;
    } else {
      this.ui.hudMode.textContent = 'ON FOOT';
      this.ui.speedometer.classList.add('hidden');
      const nearLocal = this.vehicles.findNearestVehicle(this.player.position);
      const nearRemote = this.remotePlayers.findNearestCar(this.player.position);
      const nearAny = Boolean(nearLocal || nearRemote);
      this.ui.hudPrompt.classList.toggle('hidden', !nearAny);
      this.ui.btnCar.classList.toggle('hidden', !nearAny);
    }
  }
}
