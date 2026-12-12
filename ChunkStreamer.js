import { WORLD_CONFIG } from '../config/worldConfig.js';
import { disposeObject3D } from '../utils/dispose.js';
import { CityGenerator } from './CityGenerator.js';

export class ChunkStreamer {
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.generator = new CityGenerator();

    // Map<key, { cx, cz, group, propShadows, district }>
    this.activeChunks = new Map();
    // Map<key, THREE.Group>
    this.horizonChunks = new Map();

    this.currentChunkX = null;
    this.currentChunkZ = null;
    this.buildQueue = [];
  }

  static worldToChunk(x, z) {
    return {
      cx: Math.floor((x + WORLD_CONFIG.CHUNK_SIZE * 0.5) / WORLD_CONFIG.CHUNK_SIZE),
      cz: Math.floor((z + WORLD_CONFIG.CHUNK_SIZE * 0.5) / WORLD_CONFIG.CHUNK_SIZE)
    };
  }

  _inWorldBounds(cx, cz) {
    const r = WORLD_CONFIG.WORLD_GRID_RADIUS;
    return cx >= -r && cx < r && cz >= -r && cz < r;
  }

  _key(cx, cz) {
    return `${cx},${cz}`;
  }

  /**
   * Synchronously builds the starting 3x3 active ring + horizon ring during loading screen.
   */
  preloadAround(x, z, onProgress) {
    const { cx, cz } = ChunkStreamer.worldToChunk(x, z);
    this.currentChunkX = cx;
    this.currentChunkZ = cz;
    this._reconcileRings(cx, cz);

    const total = this.buildQueue.length || 1;
    let done = 0;
    while (this.buildQueue.length > 0) {
      const task = this.buildQueue.shift();
      this._executeTask(task);
      done++;
      if (onProgress) onProgress(done / total);
    }
  }

  update(playerPos) {
    const { cx, cz } = ChunkStreamer.worldToChunk(playerPos.x, playerPos.z);
    if (cx !== this.currentChunkX || cz !== this.currentChunkZ) {
      this.currentChunkX = cx;
      this.currentChunkZ = cz;
      this._reconcileRings(cx, cz);
    }

    // Time-slice chunk builds so streaming never causes frame spikes
    let built = 0;
    while (this.buildQueue.length > 0 && built < WORLD_CONFIG.MAX_CHUNKS_PER_FRAME) {
      const task = this.buildQueue.shift();
      this._executeTask(task);
      built++;
    }
  }

  _reconcileRings(centerX, centerZ) {
    const activeR = WORLD_CONFIG.ACTIVE_RING_RADIUS;
    const horizonR = WORLD_CONFIG.HORIZON_RING_RADIUS;

    const desiredActive = new Set();
    const desiredHorizon = new Set();

    for (let dz = -horizonR; dz <= horizonR; dz++) {
      for (let dx = -horizonR; dx <= horizonR; dx++) {
        const cx = centerX + dx;
        const cz = centerZ + dz;
        if (!this._inWorldBounds(cx, cz)) continue;
        const key = this._key(cx, cz);

        if (Math.abs(dx) <= activeR && Math.abs(dz) <= activeR) {
          desiredActive.add(key);
        } else {
          desiredHorizon.add(key);
        }
      }
    }

    // Unload active chunks that left the 3x3 ring (dispose GPU + Rapier bodies)
    for (const [key, data] of this.activeChunks.entries()) {
      if (!desiredActive.has(key)) {
        disposeObject3D(data.group);
        this.physicsWorld.removeChunkColliders(key);
        this.activeChunks.delete(key);
      }
    }

    // Unload horizon chunks that left the outer ring or entered active ring
    for (const [key, group] of this.horizonChunks.entries()) {
      if (!desiredHorizon.has(key)) {
        disposeObject3D(group);
        this.horizonChunks.delete(key);
      }
    }

    // Rebuild queue prioritizing active chunks closest to player
    this.buildQueue.length = 0;
    for (const key of desiredActive) {
      if (!this.activeChunks.has(key)) {
        const [cx, cz] = key.split(',').map(Number);
        const dist = Math.hypot(cx - centerX, cz - centerZ);
        this.buildQueue.push({ type: 'active', cx, cz, key, dist });
      }
    }
    for (const key of desiredHorizon) {
      if (!this.horizonChunks.has(key)) {
        const [cx, cz] = key.split(',').map(Number);
        const dist = Math.hypot(cx - centerX, cz - centerZ) + 10;
        this.buildQueue.push({ type: 'horizon', cx, cz, key, dist });
      }
    }
    this.buildQueue.sort((a, b) => a.dist - b.dist);
  }

  _executeTask(task) {
    if (task.type === 'active') {
      if (this.activeChunks.has(task.key)) return;
      const built = this.generator.buildActiveChunk(task.cx, task.cz);
      this.scene.add(built.group);
      this.physicsWorld.addChunkColliders(
        task.key,
        task.cx * WORLD_CONFIG.CHUNK_SIZE,
        task.cz * WORLD_CONFIG.CHUNK_SIZE,
        WORLD_CONFIG.CHUNK_SIZE,
        built.buildingBoxes
      );
      this.activeChunks.set(task.key, {
        cx: task.cx,
        cz: task.cz,
        group: built.group,
        propShadows: built.propShadows,
        district: built.district
      });
    } else {
      if (this.horizonChunks.has(task.key) || this.activeChunks.has(task.key)) return;
      const group = this.generator.buildHorizonChunk(task.cx, task.cz);
      this.scene.add(group);
      this.horizonChunks.set(task.key, group);
    }
  }

  /**
   * Feeds nearby static prop shadow casters (palm trees) into BlobShadows.
   */
  collectPropShadows(blobShadows) {
    for (const chunk of this.activeChunks.values()) {
      for (const p of chunk.propShadows) {
        blobShadows.addCaster(p.x, p.z, p.r, p.r, 1.5);
      }
    }
  }

  dispose() {
    for (const [key, data] of this.activeChunks.entries()) {
      disposeObject3D(data.group);
      this.physicsWorld.removeChunkColliders(key);
    }
    for (const group of this.horizonChunks.values()) {
      disposeObject3D(group);
    }
    this.activeChunks.clear();
    this.horizonChunks.clear();
    this.generator.dispose();
  }
}
