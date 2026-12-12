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
    this.minimap = ui.minimapCanvas ? new Minimap(ui.minimapCanvas, ui.fullMapCanvas) : null;

    this.network = new NetworkManager();
    this.remotePlayers = null;

    this.wantedLevel = 0;
    this.wantedTimer = 0;
    this.wastedTimer = 0;

    this._lastTime = performance.now();
    this._fpsAccum = 0;
    this._fpsFrames = 0;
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

    onStage(90, 'Spawning traffic, pedestrians & multiplayer sync...');
    this.vehicles = new VehicleManager(this.scene, this.physicsWorld);
    this.npcs = new NPCManager(this.scene);
    this.remotePlayers = new RemotePlayerManager(this.scene);

    this._wireNetwork();

    this.player.onPunchHit = (origin, fwdDir) => {
      this.npcs.tryHit(origin, fwdDir);
      // Phase 2 PvP punch against remote players
      const remoteHit = this.remotePlayers.tryHitRemote(origin, fwdDir);
      if (remoteHit && this.network.connected) {
        this.network.sendHit(remoteHit.id, 20, remoteHit.knockX, remoteHit.knockZ);
        this._setWantedLevel(Math.max(this.wantedLevel, 1));
      }
    };

    this.npcs.onHitPlayer = (dmg) => {
      this.player.takeDamage(dmg);
    };

    this.player.onWasted = () => {
      this.wastedTimer = 2.2;
      this.wantedLevel = 0;
      this.npcs.clearCops();
      if (this.ui.wastedOverlay) this.ui.wastedOverlay.classList.remove('hidden');
    };

    this.npcs.onKillNPC = (npc, cause) => {
      if (npc.isCop || cause === 'cop_hit') {
        this._setWantedLevel(3);
      } else if (cause === 'car') {
        this._setWantedLevel(Math.max(this.wantedLevel, 2));
      } else if (cause === 'punch') {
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
    this.wantedTimer = 14.0;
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

  toggleCamera() {
    if (!this.player || this.paused) return;
    const mode = this.player.toggleCameraMode();
    if (this.ui.btnCam) this.ui.btnCam.textContent = mode;
    if (this.ui.btnDriveCam) this.ui.btnDriveCam.textContent = mode;
  }

  toggleVehicle() {
    if (!this.player || this.paused || this.wastedTimer > 0) return;
    if (this.player.inVehicle) {
      this.player.exitVehicle();
    } else {
      const car = this.vehicles.findNearestVehicle(this.player.position);
      if (car) {
        if (car.isPolice) {
          this._setWantedLevel(3);
        } else if (car.hasTrafficDriver) {
          car.hasTrafficDriver = false;
          const cp = car.getPosition();
          this.npcs.spawnAngryDriver(cp.x - 2.2, cp.z);
          this._setWantedLevel(Math.max(this.wantedLevel, 1));
        }
        car.driver = this.player;
        this.player.enterVehicle(car);
      }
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

      if (e.code === 'KeyE' || e.code === 'KeyF') {
        this.toggleVehicle();
      }
      if (e.code === 'KeyJ' || e.code === 'KeyR') {
        this.player.triggerPunch();
      }
      if (e.code === 'KeyC') {
        this.toggleCamera();
      }
      if (e.code === 'KeyP') {
        this.ui.perfPanel.classList.toggle('hidden');
      }
    });
  }

  _loop(now) {
    if (!this.running) return;
    requestAnimationFrame((t) => this._loop(t));

    const frameMs = now - this._lastTime;
    this._lastTime = now;
    const dt = Math.min(frameMs / 1000, 0.05);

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
          this.player.inVehicle.speedKmh > 25;
        const targetFov = boosting ? 72 : 62;
        if (Math.abs(this.camera.fov - targetFov) > 0.1) {
          this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6));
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

        // Broadcast local state at 20 Hz if connected to a room
        if (this.network.connected) {
          this.network.sendState(dt, {
            x: +this.player.position.x.toFixed(2),
            y: +this.player.position.y.toFixed(2),
            z: +this.player.position.z.toFixed(2),
            yaw: +this.player.yaw.toFixed(3),
            speed: +this.player.horizSpeed.toFixed(2),
            sprinting: this.player.isSprinting,
            punching: this.player.punchTimer > 0.15,
            inCar: Boolean(this.player.inVehicle),
            carType: this.player.inVehicle?.type || null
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

    if (this.ui.wantedStars) {
      if (this.wantedLevel > 0) {
        this.ui.wantedStars.classList.remove('hidden');
        this.ui.wantedStars.textContent = '\u2605'.repeat(this.wantedLevel);
      } else {
        this.ui.wantedStars.classList.add('hidden');
      }
    }

    const driving = Boolean(this.player.inVehicle);
    this.ui.footControls.classList.toggle('hidden', driving);
    this.ui.driveControls.classList.toggle('hidden', !driving);

    if (driving) {
      this.ui.hudMode.textContent = this.player.inVehicle.type;
      this.ui.hudPrompt.classList.add('hidden');
      this.ui.speedometer.classList.remove('hidden');
      this.ui.statSpeed.textContent = `${this.player.inVehicle.speedKmh}`;
    } else {
      this.ui.hudMode.textContent = 'ON FOOT';
      this.ui.speedometer.classList.add('hidden');
      const nearCar = this.vehicles.findNearestVehicle(this.player.position);
      this.ui.hudPrompt.classList.toggle('hidden', !nearCar);
      this.ui.btnCar.classList.toggle('hidden', !nearCar);
    }
  }
}
