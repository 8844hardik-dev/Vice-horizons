# VICE HORIZON

Low-memory Vice City sunset open-world multiplayer browser game built with **Three.js**, **Rapier3D WASM**, **Vite**, and **WebSockets (`ws`)** (flat root structure for easy GitHub Web UI upload & Render Web Service deployment).

## Key Features
- **Original GTA Vice City 2-Island Map + Tap-Anywhere GPS**: West Mainland (Downtown, Little Haiti, Little Havana, Viceport, Escobar Int'l Airport) + East Beach Island (Vice Point, Leaf Links Golf, Washington Beach, Ocean Beach) + Ocean Bay (Prawn Island, Starfish Island) connected by 3 bridges, with landmark markers and tap-anywhere custom GPS waypoints.
- **Club Malibu (Walkable Bar & VIP Lounge)**: Enter the glowing circle in Vice Point (`C`) for an isolated neon nightclub with DJ booth, dance floor, Bartender side-view drink animation (`$40` full heal + speed boost), Club Guards when attacking inside, and a PG-13 VIP Lounge stage.
- **Sasuke's Susanoo & Syndicate Raid Mission**: Buy at Ammu-Vice (`$1500`) for 30s Samurai Susanoo (`90%` damage reduction, `15m` car launch/destruction, `50m` crosshair blade wave, `20m` Purple Shockwave), or start the 3-Wave Syndicate Raid Mission where Susanoo stays active continuously until each wave is cleared.
- **Web Audio Sound Effects**: Cheetah supercar V12 roar vs normal car engine, helicopter rotor & missiles, gunshots, explosions, and Susanoo audio.
- **GTA Weapon Inventory (Top-Right)**:
  - **Fist**: Melee (18 dmg, 6 hits KO NPC).
  - **Pistol**: Unlimited ammo, 70m range, 2 shots kill NPC, 4 shots kill player, crosshair.
  - **Vice M4**: 100 max bullets, 135m range, tactical **Scope**, crosshair, 1st-person **reload animation** when equipping/picking up glowing ammo boxes (dropped by cops or found on sidewalks).
  - **Katana**: Bought from Ammu-Vice Shop (`$300`), 2× Fist range, 1-shot kill NPC, glowing fading slash flair.
  - **Spider Claw**: Bought from Ammu-Vice Shop (`$350`), crosshair + rope beam — pulls NPCs & Cars in an arc toward you, or grapples & swings Spider-Man style from building to building (supports mid-air re-grappling).
- **Ammu-Vice Weapon Shops & Live GPS Routing**: 3 neon shops marked on the 2D Map (`$`). Tap any Shop or moving Remote Player on the Fullscreen Map to highlight a live shortest-road GPS route. Step into the glowing shop circle to buy weapons, ammo, or medkits with Cash earned from NPCs/Cops.
- **Multiplayer (5-Player Cap)**: Create/Join room codes, floating Nametags, synced `HumanRig` animations & sculpted cars, **shared-car passenger seating**, Heli-vs-Heli dogfights, and **PvP Kill Loot** (killing another player transfers their Cash + unlocked weapons).
- **Fort Vice Military Base & Attack Helicopter**: Curved ocean bridge leads outside the city island to Fort Vice (walls, watchtowers, cover crates, sniper-hackable alarm box for 10s guard stun, medkit, and Helipad). Hijack the 1-seater Attack Helicopter (crosshair aim, left-side altitude-hold Up/Down lever, 0-calibrated right flight joystick, 10m-radius missiles, live `H` map tracking, multi-player respawn, and 4-hit Heli-vs-Heli dogfights with 2-hit smoke/descent).
- **Vehicles & Police**: 3 sculpted car types (`CHEETAH`, `STINGER`, `POLICE`), **NITRO** works with or without GAS, police cars stop near the player and deploy cops on foot, 10-hit player durability, and rare armed NPCs with pistols.

## File Structure
- `server.js` — Node HTTP static server (`dist/`) + WebSocket room server (5-player cap, state & PvP relay).
- `NetworkManager.js` — Browser WebSocket client for room creation/joining and 20 Hz state sync.
- `RemotePlayerManager.js` — Remote player interpolation, Nametags, passenger seating, and PvP hit detection.
- `WeaponSystem.js` — Weapon specs (`FIST`, `PISTOL`, `M4`, `KATANA`), 1st-person viewmodel & reload animation, tracers, katana flair, and glowing ammo pickups.
- `ShopManager.js` — 3 Ammu-Vice 3D shop buildings with rooftop neon signs, exterior gate graphics, and glowing entry circles.
- `MilitaryBase.js` — Curved ocean bridge, fortified Military Base island, sniper hack box (10s stun), and armed guards.
- `Helicopter.js` — 1-seater Attack Helicopter with rotor/tilt animation, 10m missiles, Bazooka cop rockets, rooftop landing, and 3-min despawn.
- `ShopUI.js` — Lazy-loaded Ammu-Vice Shop interior scene (weapon rack, clerk, counter) loaded via `import('./ShopUI.js')` only when entering the circle.
- `GameEngine.js` — Main loop, combat/wanted logic, shop/ammo integration, dynamic resolution, and HUD updates.
- `PlayerController.js` — Articulated player physics, Cash, over-the-shoulder crosshair aim, 360° free aim swipe for guns/claw, Spider-Man grapple, and passenger mode.
- `VehicleManager.js` — Vehicle physics, collision-free spawning, NITRO boost, and police dismount behavior.
- `VehicleModels.js` — Sculpted low-poly 3D car models (`CHEETAH`, `STINGER`, `POLICE`).
- `NPCManager.js` — Sidewalk-snapped pedestrians, rare armed NPCs, cops, and 10-hit player combat.
- `HumanRig.js` — Articulated human rig & procedural locomotion animations.
- `Minimap.js` — Tappable GTA 2D radar + fullscreen zoom/pan map with Shop icons, Player dots, and live GPS routing.
- `CityGenerator.js` — Deterministic city chunks, brightened asphalt roads, windows, neon signs, palms, and ocean.
- `SunsetAtmosphere.js` — Brightened Vice City sunset sky dome, hemisphere fill, and player-only shadow frustum.
- `PostProcessing.js` — ACES Filmic tone mapping + UnrealBloomPass.
- `WorldBorder.js` — Proximity-fading red/magenta world border grid.
- `PhysicsWorld.js` — Rapier3D WASM world & seamless 4.4km ground slab.
- `ChunkStreamer.js` — 3×3 active + 11×11 horizon chunk streaming with strict disposal.
- `BlobShadows.js`, `DynamicResolution.js`, `dispose.js`, `prng.js`, `worldConfig.js` — Memory, shadows, PRNG, and config utilities.
- `index.html`, `style.css`, `main.js` — Lobby, HUD, weapon drawer, shop modal, and dual-thumb touch/keyboard bindings.
- `package.json`, `vite.config.js`, `render.yaml` — Build and Render Node Web Service configuration.
