import './style.css';
import { GameEngine } from './GameEngine.js';

const canvas = document.getElementById('game-canvas');
const loadingOverlay = document.getElementById('loading-overlay');
const loadingBar = document.getElementById('loading-bar');
const loadingStage = document.getElementById('loading-stage');
const enterBtn = document.getElementById('enter-btn');
const hud = document.getElementById('hud');

const rotateOverlay = document.getElementById('rotate-overlay');
const rotateBypassBtn = document.getElementById('rotate-bypass-btn');

const joystickZone = document.getElementById('joystick-zone');
const joystickKnob = document.getElementById('joystick-knob');
const btnPunch = document.getElementById('btn-punch');
const btnJump = document.getElementById('btn-jump');
const btnSprint = document.getElementById('btn-sprint');
const btnCar = document.getElementById('btn-car');

const ui = {
  hudMode: document.getElementById('hud-mode'),
  hudPrompt: document.getElementById('hud-prompt'),
  perfPanel: document.getElementById('perf-panel'),
  statFps: document.getElementById('stat-fps'),
  statRes: document.getElementById('stat-res'),
  statChunk: document.getElementById('stat-chunk'),
  statMem: document.getElementById('stat-mem'),
  statCalls: document.getElementById('stat-calls'),
  speedometer: document.getElementById('speedometer'),
  statSpeed: document.getElementById('stat-speed'),
  btnCar,
  btnJump,
  btnSprint,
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
      // Ignore if browser blocks fullscreen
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
window.addEventListener('resize', checkOrientation);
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
    enterBtn.textContent = 'ENTER VICE HORIZON';
  })
  .catch((err) => {
    loadingStage.textContent = `Boot error: ${err.message}`;
    console.error(err);
  });

enterBtn.addEventListener('click', () => {
  // Call synchronously inside user gesture so mobile/desktop browsers grant fullscreen immediately
  requestFullscreenAndLandscape();

  loadingOverlay.classList.add('fade-out');
  hud.classList.remove('hidden');
  engine.start();
  setTimeout(() => {
    loadingOverlay.classList.add('hidden');
  }, 460);
});

// Virtual Analog Joystick
let joyTouchId = null;
const maxRadius = 42;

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
      if (t.identifier === joyTouchId) {
        updateJoystick(t.clientX, t.clientY);
      }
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

// Mouse fallback for testing joystick on desktop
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

// Action Buttons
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

bindHoldButton(
  btnPunch,
  () => engine.player && engine.player.triggerPunch(),
  () => {}
);
bindHoldButton(
  btnJump,
  () => {
    if (engine.player) engine.player.touchJump = true;
  },
  () => {
    if (engine.player) engine.player.touchJump = false;
  }
);
bindHoldButton(
  btnSprint,
  () => {
    if (engine.player) engine.player.touchSprint = true;
  },
  () => {
    if (engine.player) engine.player.touchSprint = false;
  }
);

btnCar.addEventListener(
  'touchstart',
  (e) => {
    e.preventDefault();
    engine.toggleVehicle();
  },
  { passive: false }
);
btnCar.addEventListener('click', () => engine.toggleVehicle());
