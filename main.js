import './style.css';
import { GameEngine } from './GameEngine.js';

const canvas = document.getElementById('game-canvas');
const loadingOverlay = document.getElementById('loading-overlay');
const loadingBar = document.getElementById('loading-bar');
const loadingStage = document.getElementById('loading-stage');
const enterBtn = document.getElementById('enter-btn');
const createRoomBtn = document.getElementById('create-room-btn');
const joinRoomBtn = document.getElementById('join-room-btn');
const playerNameInput = document.getElementById('player-name-input');
const roomCodeInput = document.getElementById('room-code-input');
const lobbyError = document.getElementById('lobby-error');
const hud = document.getElementById('hud');

const rotateOverlay = document.getElementById('rotate-overlay');
const rotateBypassBtn = document.getElementById('rotate-bypass-btn');

const minimapCanvas = document.getElementById('minimap-canvas');
const mapModal = document.getElementById('map-modal');
const fullMapCanvas = document.getElementById('full-map-canvas');
const mapZoomIn = document.getElementById('map-zoom-in');
const mapZoomOut = document.getElementById('map-zoom-out');
const mapCenter = document.getElementById('map-center');
const mapClearGps = document.getElementById('map-clear-gps');
const mapClose = document.getElementById('map-close');

const weaponHudBtn = document.getElementById('weapon-hud-btn');
const weaponDrawer = document.getElementById('weapon-drawer');
const slotM4Info = document.getElementById('slot-m4-info');
const slotKatanaInfo = document.getElementById('slot-katana-info');
const slotClawInfo = document.getElementById('slot-claw-info');

const joystickZone = document.getElementById('joystick-zone');
const joystickKnob = document.getElementById('joystick-knob');
const btnPunch = document.getElementById('btn-punch');
const btnJump = document.getElementById('btn-jump');
const btnSprint = document.getElementById('btn-sprint');
const btnCar = document.getElementById('btn-car');
const btnCam = document.getElementById('btn-cam');
const gfxBtn = document.getElementById('gfx-btn');
if (gfxBtn) gfxBtn.addEventListener('click', () => engine.cycleQuality());
const btnScope = document.getElementById('btn-scope');
const btnDrink = document.getElementById('btn-drink');
const btnSusanoo = document.getElementById('btn-susanoo');
const btnMission = document.getElementById('btn-mission');

const btnBrake = document.getElementById('btn-brake');
const btnAccel = document.getElementById('btn-accel');
const btnNitro = document.getElementById('btn-nitro');
const btnSteerLeft = document.getElementById('btn-steer-left');
const btnSteerRight = document.getElementById('btn-steer-right');
const btnExitCar = document.getElementById('btn-exit-car');
const btnDriveCam = document.getElementById('btn-drive-cam');
const btnPassCam = document.getElementById('btn-pass-cam');
const btnPassExit = document.getElementById('btn-pass-exit');

const ui = {
  minimapCanvas,
  gfxBtn: document.getElementById('gfx-btn'),
  fullMapCanvas,
  wastedOverlay: document.getElementById('wasted-overlay'),
  hpFill: document.getElementById('hp-fill'),
  cashDisplay: document.getElementById('cash-display'),
  hudMode: document.getElementById('hud-mode'),
  roomBadge: document.getElementById('room-badge'),
  hudPrompt: document.getElementById('hud-prompt'),
  wantedStars: document.getElementById('wanted-stars'),
  weaponHudLabel: document.getElementById('weapon-hud-label'),
  crosshair: document.getElementById('crosshair'),
  scopeOverlay: document.getElementById('scope-overlay'),
  toast: document.getElementById('hud-toast'),
  perfPanel: document.getElementById('perf-panel'),
  statFps: document.getElementById('stat-fps'),
  statRes: document.getElementById('stat-res'),
  statChunk: document.getElementById('stat-chunk'),
  statMem: document.getElementById('stat-mem'),
  statCalls: document.getElementById('stat-calls'),
  speedometer: document.getElementById('speedometer'),
  statSpeed: document.getElementById('stat-speed'),
  footControls: document.getElementById('foot-controls'),
  driveControls: document.getElementById('drive-controls'),
  heliControls: document.getElementById('heli-controls'),
  heliDespawnBadge: document.getElementById('heli-despawn-badge'),
  passengerBar: document.getElementById('passenger-bar'),
  btnCar,
  btnDrink,
  btnSusanoo,
  btnMission,
  btnCam,
  btnDriveCam,
  btnScope,
  btnPunch
};

function requestFullscreenAndLandscape() {
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
  if (req && !document.fullscreenElement && !document.webkitFullscreenElement) {
    try {
      const p = req.call(el);
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (screen.orientation && screen.orientation.lock) {
            screen.orientation.lock('landscape').catch(() => {});
          }
        }).catch(() => {});
      }
    } catch {
      // Ignore if blocked
    }
  } else if (screen.orientation && screen.orientation.lock) {
    screen.orientation.lock('landscape').catch(() => {});
  }
}

let portraitBypassed = false;
function checkOrientation() {
  const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const isPortrait = window.innerHeight > window.innerWidth;
  rotateOverlay.classList.toggle('hidden', !isTouchDevice || !isPortrait || portraitBypassed);
}

rotateBypassBtn.addEventListener('click', () => {
  portraitBypassed = true;
  rotateOverlay.classList.add('hidden');
  requestFullscreenAndLandscape();
});
window.addEventListener('resize', () => {
  checkOrientation();
  if (engine.minimap && engine.minimap.isExpanded) {
    fullMapCanvas.width = fullMapCanvas.clientWidth;
    fullMapCanvas.height = fullMapCanvas.clientHeight;
  }
});
window.addEventListener('orientationchange', checkOrientation);
checkOrientation();

const engine = new GameEngine(canvas, ui);

engine
  .boot((pct, text) => {
    loadingBar.style.width = `${pct}%`;
    loadingStage.textContent = text;
  })
  .then(() => {
    enterBtn.disabled = false;
    createRoomBtn.disabled = false;
    joinRoomBtn.disabled = false;
  })
  .catch((err) => {
    loadingStage.textContent = `Boot error: ${err.message}`;
    console.error(err);
  });

function launchGame() {
  loadingOverlay.classList.add('fade-out');
  hud.classList.remove('hidden');
  engine.start();
  setTimeout(() => {
    loadingOverlay.classList.add('hidden');
  }, 460);
}

enterBtn.addEventListener('click', () => {
  engine.sound.unlock();
  requestFullscreenAndLandscape();
  launchGame();
});

async function handleMultiplayer(mode) {
  engine.sound.unlock();
  requestFullscreenAndLandscape();
  lobbyError.classList.add('hidden');
  const name = playerNameInput.value.trim() || 'Tommy';
  const code = roomCodeInput.value.trim().toUpperCase();

  if (mode === 'join' && !code) {
    lobbyError.textContent = 'Enter a Room Code (e.g. VH-4821) to join.';
    lobbyError.classList.remove('hidden');
    return;
  }

  loadingStage.textContent = mode === 'create' ? 'Creating room...' : `Joining ${code}...`;
  createRoomBtn.disabled = true;
  joinRoomBtn.disabled = true;

  try {
    await engine.network.connectAndJoin(mode, name, code);
    launchGame();
  } catch (err) {
    lobbyError.textContent = err.message;
    lobbyError.classList.remove('hidden');
    loadingStage.textContent = 'Ready! Choose Solo or Multiplayer Room.';
    createRoomBtn.disabled = false;
    joinRoomBtn.disabled = false;
  }
}

createRoomBtn.addEventListener('click', () => handleMultiplayer('create'));
joinRoomBtn.addEventListener('click', () => handleMultiplayer('join'));

// Top-Right GTA Weapon Drawer
function refreshWeaponDrawer() {
  if (!engine.weapons) return;
  slotM4Info.textContent = engine.weapons.unlocked.M4 ? `${engine.weapons.m4Ammo}/100` : 'SHOP $450';
  slotKatanaInfo.textContent = engine.weapons.unlocked.KATANA ? 'OWNED' : 'SHOP $300';
  slotClawInfo.textContent = engine.weapons.unlocked.CLAW ? 'OWNED' : 'SHOP $350';

  weaponDrawer.querySelectorAll('.weapon-slot').forEach((btn) => {
    const id = btn.dataset.weapon;
    const unlocked = engine.weapons.unlocked[id];
    btn.classList.toggle('active', engine.weapons.current === id);
    btn.classList.toggle('locked', !unlocked);
  });
}

weaponHudBtn.addEventListener('click', () => {
  refreshWeaponDrawer();
  weaponDrawer.classList.toggle('hidden');
});

weaponDrawer.querySelectorAll('.weapon-slot').forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.dataset.weapon;
    if (engine.selectWeapon(id)) {
      weaponDrawer.classList.add('hidden');
      refreshWeaponDrawer();
    } else {
      engine.showToast(`Buy ${id} at AMMU-VICE Shop!`);
    }
  });
});

// Ammu-Vice Weapon Shop Modal (Lazy-loaded ONLY when stepping inside a shop circle)
engine.onOpenShop = async (shop) => {
  const { openShopModal } = await import('./ShopUI.js');
  openShopModal(shop, engine, refreshWeaponDrawer);
};

// Fullscreen Interactive Map (Tap Minimap or Press M) + Tap-to-GPS
function toggleFullMap(forceState) {
  if (!engine.minimap || engine.paused) return;
  const next = typeof forceState === 'boolean' ? forceState : !engine.minimap.isExpanded;
  engine.minimap.isExpanded = next;
  mapModal.classList.toggle('hidden', !next);
  if (next) {
    fullMapCanvas.width = fullMapCanvas.clientWidth || window.innerWidth;
    fullMapCanvas.height = fullMapCanvas.clientHeight || window.innerHeight - 48;
    engine.minimap.resetPan(engine.player.position);
    mapClearGps.classList.toggle('hidden', !engine.minimap.gpsTarget);
  }
}

minimapCanvas.addEventListener('click', () => toggleFullMap(true));
minimapCanvas.addEventListener('touchstart', (e) => {
  e.preventDefault();
  toggleFullMap(true);
}, { passive: false });
mapClose.addEventListener('click', () => toggleFullMap(false));
mapZoomIn.addEventListener('click', () => engine.minimap?.zoomBy(1.35));
mapZoomOut.addEventListener('click', () => engine.minimap?.zoomBy(0.74));
mapCenter.addEventListener('click', () => engine.minimap?.resetPan(engine.player.position));
mapClearGps.addEventListener('click', () => {
  engine.minimap?.clearGps();
  mapClearGps.classList.add('hidden');
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && document.activeElement.tagName !== 'INPUT') toggleFullMap();
});

let mapDrag = false;
let mapDownPos = { x: 0, y: 0 };
let mapLast = { x: 0, y: 0 };
fullMapCanvas.addEventListener('mousedown', (e) => {
  mapDrag = true;
  mapDownPos = { x: e.clientX, y: e.clientY };
  mapLast = { x: e.clientX, y: e.clientY };
});
window.addEventListener('mousemove', (e) => {
  if (!mapDrag || !engine.minimap?.isExpanded) return;
  const dx = e.clientX - mapLast.x;
  const dy = e.clientY - mapLast.y;
  mapLast = { x: e.clientX, y: e.clientY };
  engine.minimap.panX -= dx / engine.minimap.fullZoom;
  engine.minimap.panZ -= dy / engine.minimap.fullZoom;
});
window.addEventListener('mouseup', (e) => {
  if (mapDrag && engine.minimap?.isExpanded) {
    const moved = Math.hypot(e.clientX - mapDownPos.x, e.clientY - mapDownPos.y);
    if (moved < 8) {
      const res = engine.minimap.handleMapTap(e.clientX, e.clientY, engine.remotePlayers?.players);
      if (res) {
        mapClearGps.classList.remove('hidden');
        engine.showToast(`GPS SET: ${res.type === 'shop' ? res.shop.name : res.type === 'base' ? res.base.name : res.name}`);
      }
    }
  }
  mapDrag = false;
});
fullMapCanvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    engine.minimap?.zoomBy(e.deltaY < 0 ? 1.15 : 0.87);
  },
  { passive: false }
);

let mapTouchStart = null;
let mapTouchLast = null;
fullMapCanvas.addEventListener(
  'touchstart',
  (e) => {
    if (e.touches.length === 1) {
      mapTouchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      mapTouchLast = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
  },
  { passive: true }
);
fullMapCanvas.addEventListener(
  'touchmove',
  (e) => {
    if (e.touches.length === 1 && mapTouchLast && engine.minimap?.isExpanded) {
      const dx = e.touches[0].clientX - mapTouchLast.x;
      const dy = e.touches[0].clientY - mapTouchLast.y;
      mapTouchLast = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      engine.minimap.panX -= dx / engine.minimap.fullZoom;
      engine.minimap.panZ -= dy / engine.minimap.fullZoom;
    }
  },
  { passive: true }
);
fullMapCanvas.addEventListener(
  'touchend',
  (e) => {
    if (mapTouchStart && e.changedTouches.length === 1 && engine.minimap?.isExpanded) {
      const t = e.changedTouches[0];
      if (Math.hypot(t.clientX - mapTouchStart.x, t.clientY - mapTouchStart.y) < 12) {
        const res = engine.minimap.handleMapTap(t.clientX, t.clientY, engine.remotePlayers?.players);
        if (res) {
          mapClearGps.classList.remove('hidden');
          engine.showToast(`GPS SET: ${res.type === 'shop' ? res.shop.name : res.type === 'base' ? res.base.name : res.name}`);
        }
      }
    }
    mapTouchStart = null;
    mapTouchLast = null;
  },
  { passive: true }
);

// Virtual Analog Joystick (On Foot)
let joyTouchId = null;
const maxRadius = 54;

function updateJoystick(clientX, clientY) {
  const rect = joystickZone.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let dx = clientX - cx;
  let dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > maxRadius) {
    dx = (dx / dist) * maxRadius;
    dy = (dy / dist) * maxRadius;
  }
  joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  if (engine.player) {
    engine.player.joy.x = dx / maxRadius;
    engine.player.joy.y = dy / maxRadius;
  }
}

function resetJoystick() {
  joyTouchId = null;
  joystickKnob.style.transform = 'translate(0px, 0px)';
  if (engine.player) {
    engine.player.joy.x = 0;
    engine.player.joy.y = 0;
  }
}

joystickZone.addEventListener(
  'touchstart',
  (e) => {
    e.preventDefault();
    if (joyTouchId !== null) return;
    const t = e.changedTouches[0];
    joyTouchId = t.identifier;
    updateJoystick(t.clientX, t.clientY);
  },
  { passive: false }
);
joystickZone.addEventListener(
  'touchmove',
  (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) updateJoystick(t.clientX, t.clientY);
    }
  },
  { passive: false }
);
joystickZone.addEventListener('touchend', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === joyTouchId) resetJoystick();
  }
});
joystickZone.addEventListener('touchcancel', resetJoystick);

let mouseJoy = false;
joystickZone.addEventListener('mousedown', (e) => {
  mouseJoy = true;
  updateJoystick(e.clientX, e.clientY);
});
window.addEventListener('mousemove', (e) => {
  if (mouseJoy) updateJoystick(e.clientX, e.clientY);
});
window.addEventListener('mouseup', () => {
  if (mouseJoy) {
    mouseJoy = false;
    resetJoystick();
  }
});

function bindHoldButton(el, onDown, onUp) {
  el.addEventListener(
    'touchstart',
    (e) => {
      e.preventDefault();
      el.classList.add('active');
      onDown();
    },
    { passive: false }
  );
  const end = (e) => {
    e.preventDefault();
    el.classList.remove('active');
    onUp();
  };
  el.addEventListener('touchend', end, { passive: false });
  el.addEventListener('touchcancel', end, { passive: false });
  el.addEventListener('mousedown', () => {
    el.classList.add('active');
    onDown();
  });
  el.addEventListener('mouseup', () => {
    el.classList.remove('active');
    onUp();
  });
  el.addEventListener('mouseleave', () => {
    el.classList.remove('active');
    onUp();
  });
}

bindHoldButton(btnPunch, () => engine.performPlayerAttack(), () => {});
bindHoldButton(
  btnJump,
  () => { if (engine.player) engine.player.touchJump = true; },
  () => { if (engine.player) engine.player.touchJump = false; }
);
bindHoldButton(
  btnSprint,
  () => { if (engine.player) engine.player.touchSprint = true; },
  () => { if (engine.player) engine.player.touchSprint = false; }
);

bindHoldButton(
  btnBrake,
  () => { if (engine.player) engine.player.driveInput.brake = true; },
  () => { if (engine.player) engine.player.driveInput.brake = false; }
);
bindHoldButton(
  btnAccel,
  () => { if (engine.player) engine.player.driveInput.accel = true; },
  () => { if (engine.player) engine.player.driveInput.accel = false; }
);
bindHoldButton(
  btnNitro,
  () => { if (engine.player) engine.player.driveInput.nitro = true; },
  () => { if (engine.player) engine.player.driveInput.nitro = false; }
);
bindHoldButton(
  btnSteerLeft,
  () => { if (engine.player) engine.player.driveInput.left = true; },
  () => { if (engine.player) engine.player.driveInput.left = false; }
);
bindHoldButton(
  btnSteerRight,
  () => { if (engine.player) engine.player.driveInput.right = true; },
  () => { if (engine.player) engine.player.driveInput.right = false; }
);

const bindTap = (el, fn) => {
  el.addEventListener('touchstart', (e) => { e.preventDefault(); fn(); }, { passive: false });
  el.addEventListener('click', fn);
};
bindTap(btnCar, () => engine.toggleVehicle());
bindTap(btnExitCar, () => engine.toggleVehicle());
bindTap(btnCam, () => engine.toggleCamera());
bindTap(btnDriveCam, () => engine.toggleCamera());
bindTap(btnScope, () => engine.toggleScope());
bindTap(btnDrink, () => engine.orderClubDrink());
bindTap(btnSusanoo, () => engine.activateSusanoo());
bindTap(btnMission, () => engine.startSusanooMission());
bindTap(btnPassCam, () => engine.toggleCamera());
bindTap(btnPassExit, () => engine.toggleVehicle());

// Helicopter Right-Side Up/Down Lever, Flight Joystick & Missile Fire
const heliLeverZone = document.getElementById('heli-lever-zone');
const heliLeverThumb = document.getElementById('heli-lever-thumb');
const heliJoyZone = document.getElementById('heli-joy-zone');
const heliJoyKnob = document.getElementById('heli-joy-knob');
const btnHeliFire = document.getElementById('btn-heli-fire');
const btnHeliCam = document.getElementById('btn-heli-cam');
const btnHeliExit = document.getElementById('btn-heli-exit');

let leverTouchId = null;
function updateHeliLever(clientY) {
  const rect = heliLeverZone.getBoundingClientRect();
  const cy = rect.top + rect.height / 2;
  const maxD = 42;
  const dy = Math.max(-maxD, Math.min(maxD, clientY - cy));
  heliLeverThumb.style.transform = `translate(-50%, calc(-50% + ${dy}px))`;
  if (engine.player) engine.player.heliInput.throttle = -dy / maxD;
}
function resetHeliLever() {
  leverTouchId = null;
  heliLeverThumb.style.transform = 'translate(-50%, -50%)';
  if (engine.player) engine.player.heliInput.throttle = 0;
}
heliLeverZone.addEventListener('touchstart', (e) => {
  e.preventDefault();
  if (leverTouchId !== null) return;
  leverTouchId = e.changedTouches[0].identifier;
  updateHeliLever(e.changedTouches[0].clientY);
}, { passive: false });
heliLeverZone.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === leverTouchId) updateHeliLever(t.clientY);
  }
}, { passive: false });
heliLeverZone.addEventListener('touchend', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === leverTouchId) resetHeliLever();
  }
});
heliLeverZone.addEventListener('touchcancel', resetHeliLever);

let leverMouse = false;
heliLeverZone.addEventListener('mousedown', (e) => { leverMouse = true; updateHeliLever(e.clientY); });
window.addEventListener('mousemove', (e) => { if (leverMouse) updateHeliLever(e.clientY); });
window.addEventListener('mouseup', () => { if (leverMouse) { leverMouse = false; resetHeliLever(); } });

let heliJoyTouchId = null;
const heliMaxR = 44;
function updateHeliJoy(clientX, clientY) {
  const rect = heliJoyZone.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let dx = clientX - cx;
  let dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > heliMaxR) {
    dx = (dx / dist) * heliMaxR;
    dy = (dy / dist) * heliMaxR;
  }
  heliJoyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  if (engine.player) {
    engine.player.heliInput.moveX = dx / heliMaxR;
    engine.player.heliInput.moveY = dy / heliMaxR;
  }
}
function resetHeliJoy() {
  heliJoyTouchId = null;
  heliJoyKnob.style.transform = 'translate(0px, 0px)';
  if (engine.player) {
    engine.player.heliInput.moveX = 0;
    engine.player.heliInput.moveY = 0;
  }
}
heliJoyZone.addEventListener('touchstart', (e) => {
  e.preventDefault();
  if (heliJoyTouchId !== null) return;
  heliJoyTouchId = e.changedTouches[0].identifier;
  updateHeliJoy(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
}, { passive: false });
heliJoyZone.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === heliJoyTouchId) updateHeliJoy(t.clientX, t.clientY);
  }
}, { passive: false });
heliJoyZone.addEventListener('touchend', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === heliJoyTouchId) resetHeliJoy();
  }
});
heliJoyZone.addEventListener('touchcancel', resetHeliJoy);

let heliJoyMouse = false;
heliJoyZone.addEventListener('mousedown', (e) => { heliJoyMouse = true; updateHeliJoy(e.clientX, e.clientY); });
window.addEventListener('mousemove', (e) => { if (heliJoyMouse) updateHeliJoy(e.clientX, e.clientY); });
window.addEventListener('mouseup', () => { if (heliJoyMouse) { heliJoyMouse = false; resetHeliJoy(); } });

bindTap(btnHeliFire, () => { engine.helicopter?.fireMissile(engine.camera); engine.sound.playMissile(); });
bindTap(btnHeliCam, () => engine.toggleCamera());
bindTap(btnHeliExit, () => engine.toggleVehicle());
