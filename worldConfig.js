export const WORLD_CONFIG = {
  // Deterministic 4 km x 4 km open world (40 x 40 chunks of 100m x 100m)
  CHUNK_SIZE: 100,
  WORLD_GRID_RADIUS: 20, // cx, cz in [-20, 19] => 4000m x 4000m
  WORLD_SEED: 19860515,

  // Streaming rings
  ACTIVE_RING_RADIUS: 1, // 3x3 active chunks around player
  HORIZON_RING_RADIUS: 5, // 11x11 distant horizon ring (550m radius)
  MAX_CHUNKS_PER_FRAME: 2, // Spread chunk builds across frames to prevent hitches

  // Memory & performance budget (4GB RAM / iGPU friendly)
  MAX_PIXEL_RATIO: 1.5,
  MIN_RES_SCALE: 0.55,
  MAX_RES_SCALE: 1.0,
  TARGET_FRAME_MS: 16.6,
  SCALE_DOWN_MS: 18.8,
  SCALE_UP_MS: 13.5,

  // Hybrid shadows
  PLAYER_SHADOW_MAP_SIZE: 512,
  PLAYER_SHADOW_EXTENT: 16,
  BLOB_SHADOW_RADIUS: 65,
  MAX_BLOB_SHADOWS: 96,

  // Sunset atmosphere & fog
  SUN_DIRECTION: { x: -0.68, y: 0.24, z: -0.69 },
  FOG_DENSITY: 0.0024,

  // Entity pools
  MAX_VEHICLES: 8,
  MAX_NPCS: 16
};
