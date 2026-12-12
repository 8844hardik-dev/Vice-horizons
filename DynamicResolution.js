import { WORLD_CONFIG } from '../config/worldConfig.js';

/**
 * Monitors rolling frame time and automatically scales render resolution
 * to keep integrated GPUs near 60 FPS (16.6ms).
 */
export class DynamicResolution {
  constructor(onScaleChange) {
    this.onScaleChange = onScaleChange;
    this.scale = 1.0;
    this.avgMs = 16.6;
    this.cooldown = 0;
  }

  getEffectivePixelRatio() {
    const base = Math.min(window.devicePixelRatio || 1, WORLD_CONFIG.MAX_PIXEL_RATIO);
    return Math.max(0.5, base * this.scale);
  }

  update(frameMs, dt) {
    // Exponential moving average for smooth frame-time tracking
    this.avgMs = this.avgMs * 0.92 + frameMs * 0.08;
    this.cooldown -= dt;
    if (this.cooldown > 0) return false;

    let nextScale = this.scale;
    if (this.avgMs > WORLD_CONFIG.SCALE_DOWN_MS && this.scale > WORLD_CONFIG.MIN_RES_SCALE) {
      nextScale = Math.max(WORLD_CONFIG.MIN_RES_SCALE, +(this.scale - 0.1).toFixed(2));
    } else if (this.avgMs < WORLD_CONFIG.SCALE_UP_MS && this.scale < WORLD_CONFIG.MAX_RES_SCALE) {
      nextScale = Math.min(WORLD_CONFIG.MAX_RES_SCALE, +(this.scale + 0.05).toFixed(2));
    }

    if (nextScale !== this.scale) {
      this.scale = nextScale;
      this.cooldown = 1.5; // Wait 1.5s before next adjustment
      this.onScaleChange(this.getEffectivePixelRatio(), this.scale);
      return true;
    }
    return false;
  }
}
