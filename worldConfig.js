export const WORLD_CONFIG = {
  // Deterministic 4 km x 4 km world (40 x 40 chunks of 100m x 100m)
  // City island sits in [-11, 10] (~2.2 km x 2.2 km), surrounded by Ocean on all 4 sides
  CHUNK_SIZE: 100,
  WORLD_GRID_RADIUS: 20,
  ISLAND_RADIUS: 11,
  BORDER_LIMIT: 1550, // World border wall distance from center
  WORLD_SEED: 19860515,

  // Streaming rings
  ACTIVE_RING_RADIUS: 1, // 3x3 active chunks around player
  HORIZON_RING_RADIUS: 3, // 7x7 dynamic streaming ring
  MAX_CHUNKS_PER_FRAME: 1,

  // Graphics Quality Presets: 'LOW' | 'MEDIUM' | 'HIGH'
  DEFAULT_QUALITY: 'MEDIUM',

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
  FOG_DENSITY: 0.0021,

  // Entity pools
  MAX_VEHICLES: 9,
  MAX_NPCS: 16
};
