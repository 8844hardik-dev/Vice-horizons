# VICE HORIZON

A browser-based Vice City sunset-inspired open-world game built with **Three.js**, **Rapier3D WASM**, and **Vite**, engineered for low-memory devices (4GB RAM / integrated graphics) and ready for static deployment on **Render** via **GitHub**.

## Architecture
- **Deterministic 4km × 4km World (`src/world/`)**: 100m × 100m chunks generated from a fixed seed (`19860515`) with Downtown, Boulevard, Suburbs, Beach Strip, and Ocean districts.
- **Chunk Streaming (`ChunkStreamer.js`)**: Active 3×3 chunk ring with full geometry, instanced palms/streetlights, and Rapier colliders; outer Distant Horizons ring rendered as lightweight fog-blended silhouettes. Unloaded chunks strictly dispose geometries, materials, textures, and Rapier rigid bodies.
- **Hybrid Shadows (`SunsetAtmosphere.js`, `BlobShadows.js`)**: Tight `512×512` real-time directional shadow map following only the player, paired with a single-draw-call `InstancedMesh` of sun-opposite flat ground blob shadows for nearby cars, NPCs, and props.
- **Auto Dynamic Resolution (`DynamicResolution.js`)**: Targets 16.6ms frame time and scales internal render resolution between `55%` and `100%` automatically.
- **Post-Processing (`PostProcessing.js`)**: `ACESFilmicToneMapping` + subtle `UnrealBloomPass` for neon trims, headlights, and sunset highlights.

## Local Development
```bash
npm install
npm run dev
```

## Build & Deploy to Render (Static Site)
1. Push this folder to a new GitHub repository:
   ```bash
   git init
   git add .
   git commit -m "Initial Vice Horizon commit"
   git branch -M main
   git remote add origin https://github.com/<YOUR_USER>/vice-horizon.git
   git push -u origin main
   ```
2. On **Render**, create a **Static Site** connected to your repo (or use `render.yaml` Blueprint):
   - **Build Command**: `npm install && npm run build`
   - **Publish Directory**: `dist`
