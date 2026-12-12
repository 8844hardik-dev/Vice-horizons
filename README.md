# VICE HORIZON

A browser-based Vice City sunset-inspired open-world game built with **Three.js**, **Rapier3D WASM**, and **Vite**, engineered for low-memory devices (4GB RAM / integrated graphics) and deployed as a Static Site on **Render** via **GitHub**.

## File Map (Flat Repository Structure)
- `index.html` & `style.css` — Staged loading screen, portrait-to-landscape prompt, Wasted overlay, HUD (HP bar, Wanted Stars, Minimap, Speedometer), Fullscreen Interactive Map modal, On-Foot joystick/buttons, and Driving controls (Left: `BRK`/`GAS`/`NOS`, Right: `◀`/`▶` steering).
- `main.js` — DOM bindings, fullscreen + landscape lock, virtual joystick, driving pedals/steering, and interactive map pan/zoom handlers.
- `GameEngine.js` — Main game loop, Rapier + Three.js orchestration, Wanted Level & Police rules, Nitro FOV, and HUD updates.
- `worldConfig.js` — Deterministic 4km × 4km world constants, island radius, world border limit, memory/FPS scaling thresholds, and shadow/entity limits.
- `prng.js` & `dispose.js` — Deterministic Mulberry32 PRNG/hash and strict Three.js geometry/material/texture disposal (preserving `userData.shared` assets).
- `PhysicsWorld.js` — Rapier3D WASM wrapper with a single seamless global ground slab (preventing crossroad snags), building colliders, player capsule, and vehicle bodies.
- `CityGenerator.js` — Procedural 100m × 100m Vice City island districts (`DOWNTOWN`, `BOULEVARD`, `SUBURBS`, `BEACH_STRIP`, and 4-sided `OCEAN`), shared window-grid textures, road markings, glowing neon signs, and instanced palms/streetlights.
- `ChunkStreamer.js` — Minecraft + Distant Horizons streaming: 3×3 active ring with full geometry/physics + outer horizon silhouette ring.
- `WorldBorder.js` — Minecraft-style proximity-fading neon diagonal-stripe world border around the ocean perimeter.
- `SunsetAtmosphere.js`, `BlobShadows.js`, `PostProcessing.js`, `DynamicResolution.js` — Sunset sky dome, fog, player-only tight shadow map + instanced ground blob shadows, ACESFilmic + UnrealBloomPass, and auto resolution scaling targeting 16.6ms.
- `HumanRig.js` — Shared sculpted low-poly articulated human rig (neck, torso, pelvis, upper/lower arms, thighs/knees/shins/shoes) and walk/sprint animations.
- `PlayerController.js` — Player movement, 1st/3rd person camera toggle, melee punch, HP (`100`), and world border clamping.
- `NPCManager.js` — Sidewalk-only NPC spawning, 5+ punch KO rule, counter-punching (`20` dmg), carjack driver retaliation, and Police officer spawns.
- `VehicleModels.js` & `VehicleManager.js` — 3 sculpted car types (`CHEETAH` GT, `STINGER` Convertible, `POLICE` Cruiser), spinning/turning wheels, brake lights, and Police pursuit AI.
- `Minimap.js` — Real GTA-style 2D radar + Fullscreen Zoom/Pan island map.
- `package.json`, `vite.config.js`, `render.yaml`, `.gitignore` — Vite build & Render Static Site deployment config.

## Build & Deploy to Render
- **Build Command**: `npm install && npm run build`
- **Publish Directory**: `dist`
