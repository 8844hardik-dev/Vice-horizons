import './style.css';
import { GameEngine } from './core/GameEngine.js';

const canvas = document.getElementById('game-canvas');
const loadingOverlay = document.getElementById('loading-overlay');
const loadingBar = document.getElementById('loading-bar');
const loadingStage = document.getElementById('loading-stage');
const enterBtn = document.getElementById('enter-btn');
const hud = document.getElementById('hud');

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
  statSpeed: document.getElementById('stat-speed')
};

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
  loadingOverlay.classList.add('fade-out');
  hud.classList.remove('hidden');
  engine.start();
  setTimeout(() => {
    loadingOverlay.classList.add('hidden');
  }, 460);
});
