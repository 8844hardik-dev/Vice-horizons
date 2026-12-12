# VICE HORIZON

A browser-based Vice City sunset-inspired open-world multiplayer game built with **Three.js**, **Rapier3D WASM**, **Vite**, and **WebSockets (`ws`)**, engineered for low-memory devices (4GB RAM / integrated graphics) and deployed as a **Node Web Service** on **Render** via **GitHub**.

## File Map (Flat Repository Structure)
- `server.js` — Node.js HTTP + `ws` WebSocket server serving `dist/` and managing max-5-player multiplayer rooms (state sync & PvP hit relay).
- `NetworkManager.js` — WebSocket client handling Create/Join room, 20 Hz state sync, and PvP hit events.
- `RemotePlayerManager.js` — Interpolates remote players (`HumanRig`), floating Nametag sprites, remote cars (`VehicleModels`), and melee PvP target detection.
- `index.html` & `style.css` — Staged loading screen & 5-player room lobby, portrait-to-landscape prompt, Wasted overlay, HUD (HP bar, Wanted Stars, Room Badge, Minimap, Speedometer), Fullscreen Interactive Map modal, On-Foot joystick/buttons, and Driving controls (Left: `BRK`/`GAS`/`NOS`, Right: `◀`/`▶` steering).
- `main.js` — DOM bindings, fullscreen + landscape lock, Solo/Create/Join lobby actions, virtual joystick, driving pedals/steering, and interactive map pan/zoom handlers.
- `GameEngine.js` — Main game loop, Rapier + Three.js + Multiplayer orchestration, Wanted Level & Police rules, Nitro FOV, and HUD updates.
- `worldConfig.js` — Deterministic 4km × 4km world constants, island radius, world border limit, memory/FPS scaling thresholds, and shadow/entity limits.
- `prng.js` & `dispose.js` — Deterministic Mulberry32 PRNG/hash and strict Three.js geometry/material/texture disposal (preserving `userData.shared` assets).
- `PhysicsWorld.js` — Rapier3D WASM wrapper with a single seamless global ground slab (preventing crossroad snags), building colliders, player capsule, and vehicle bodies.
- `CityGenerator.js` — Procedural 100m × 100m Vice City island districts (`DOWNTOWN`, `BOULEVARD`, `SUBURBS`, `BEACH_STRIP`, and 4-sided `OCEAN`), shared window-grid textures, road markings, glowing neon signs, and instanced palms/streetlights.
- `ChunkStreamer.js` — Minecraft + Distant Horizons streaming: 3×3 active ring with full geometry/physics + outer horizon silhouette ring.
- `WorldBorder.js` — Minecraft-style proximity-fading neon diagonal-stripe world border around the ocean perimeter.
- `SunsetAtmosphere.js`, `BlobShadows.js`, `PostProcessing.js`, `DynamicResolution.js` — Sunset sky dome, fog, player-only tight shadow map + instanced ground blob shadows, ACESFilmic + UnrealBloomPass, and auto resolution scaling targeting 16.6ms.
- `HumanRig.js` — Shared sculpted low-poly articulated human rig and walk/sprint animations.
- `PlayerController.js` — Player movement, auto-aligning car chase camera, 1st/3rd person toggle, melee punch, HP (`100`), knockback, and world border clamping.
- `NPCManager.js` — Sidewalk-only NPC spawning, 5+ punch KO rule, counter-punching (`20` dmg), carjack driver retaliation, and Police officer spawns.
- `VehicleModels.js` & `VehicleManager.js` — 3 sculpted car types (`CHEETAH` GT, `STINGER` Convertible, `POLICE` Cruiser), spinning/turning wheels, brake lights, and Police pursuit AI.
- `Minimap.js` — Real GTA-style 2D radar + Fullscreen Zoom/Pan island map showing roads, ocean, cars, police, NPCs, and remote players.
- `package.json`, `vite.config.js`, `render.yaml`, `.gitignore` — Vite build & Render Web Service deployment config.

## Deploy on Render (Web Service)
1. On **Render**, click **New + → Web Service** (not Static Site) and connect `8844hardik-dev/Vice-horizons`.
2. Set:
   - **Runtime**: `Node`
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `node server.js`
