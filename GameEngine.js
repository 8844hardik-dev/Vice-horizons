import * as THREE from 'three';
import { PhysicsWorld } from './PhysicsWorld.js';
import { SunsetAtmosphere } from './SunsetAtmosphere.js';
import { BlobShadows } from './BlobShadows.js';
import { PostProcessing } from './PostProcessing.js';
import { DynamicResolution } from './DynamicResolution.js';
import { ChunkStreamer } from './ChunkStreamer.js';
import { PlayerController } from './PlayerController.js';
import { VehicleManager } from './VehicleManager.js';
import { NPCManager } from './NPCManager.js';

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
    this.player = null;
    this.vehicles = null;
    this.npcs = null;

    this._lastTime = performance.now();
    this._fpsAccum = 0;
    this._fpsFrames = 0;
  }

  async boot(onStage) {
    onStage(12, 'Initializing Rapier WASM physics...');
    await this.physicsWorld.init();

    onStage(35, 'Building Vice City sunset atmosphere & bloom...');
    this.atmosphere = new SunsetAtmosphere(this.scene);
    this.blobShadows = new BlobShadows(this.scene, this.atmosphere.sunDir);
    this.chunkStreamer = new ChunkStreamer(this.scene, this.physicsWorld);

    onStage(55, 'Streaming starting 3x3 active & horizon chunks...');
    this.player = new PlayerController(this.scene, this.physicsWorld);
    this.player.bindInput(this.canvas);
    this.chunkStreamer.preloadAround(this.player.position.x, this.player.position.z, (frac) => {
      onStage(55 + Math.round(frac * 30), 'Streaming starting 3x3 active & horizon chunks...');
    });

    onStage(90, 'Spawning traffic & pedestrians...');
    this.vehicles = new VehicleManager(this.scene, this.physicsWorld);
    this.npcs = new NPCManager(this.scene);

    this.player.onPunchHit = (origin, fwdDir) => {
      this.npcs.tryHit(origin, fwdDir);
    };

    this._bindEvents();
    this.atmosphere.update(this.player.position);
    this.post.render();

    onStage(100, 'Ready to enter Vice Horizon.');
  }

  start() {
    this.paused = false;
    if (!this.running) {
      this.running = true;
      this._lastTime = performance.now();
      requestAnimationFrame((t) => this._loop(t));
    }
  }

  toggleVehicle() {
    if (!this.player || this.paused) return;
    if (this.player.inVehicle) {
      this.player.exitVehicle();
    } else {
      const car = this.vehicles.findNearestVehicle(this.player.position);
      if (car) {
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
      this.physicsWorld.step(dt);
      this.player.update(dt, this.camera);
      this.chunkStreamer.update(this.player.position, dt);
      this.atmosphere.update(this.player.position);

      this.blobShadows.beginFrame();
      this.chunkStreamer.collectPropShadows(this.blobShadows);
      this.vehicles.update(
        dt,
        this.player.position,
        this.player.keys,
        this.player.joy,
        this.player.touchSprint,
        this.player.touchJump,
        this.blobShadows
      );
      this.npcs.update(dt, this.player.position, this.blobShadows);
      this.blobShadows.commit(this.player.position);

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

    if (this.player.inVehicle) {
      this.ui.hudMode.textContent = 'DRIVING';
      this.ui.hudPrompt.classList.add('hidden');
      this.ui.speedometer.classList.remove('hidden');
      this.ui.statSpeed.textContent = `${this.player.inVehicle.speedKmh}`;
      this.ui.btnCar.classList.remove('hidden');
      this.ui.btnCar.textContent = 'EXIT';
      this.ui.btnJump.textContent = 'BRAKE';
      this.ui.btnSprint.textContent = 'NITRO';
      this.ui.btnPunch.classList.add('hidden');
    } else {
      this.ui.hudMode.textContent = 'ON FOOT';
      this.ui.speedometer.classList.add('hidden');
      this.ui.btnJump.textContent = 'JUMP';
      this.ui.btnSprint.textContent = 'RUN';
      this.ui.btnPunch.classList.remove('hidden');

      const nearCar = this.vehicles.findNearestVehicle(this.player.position);
      this.ui.hudPrompt.classList.toggle('hidden', !nearCar);
      this.ui.btnCar.classList.toggle('hidden', !nearCar);
      this.ui.btnCar.textContent = 'CAR';
    }
  }
}
