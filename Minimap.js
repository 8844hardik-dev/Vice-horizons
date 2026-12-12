import { WORLD_CONFIG } from './worldConfig.js';
import { getDistrict } from './CityGenerator.js';

const DISTRICT_COLORS = {
  OCEAN: '#14445c',
  BEACH_STRIP: '#b89468',
  DOWNTOWN: '#462c57',
  BOULEVARD: '#312344',
  SUBURBS: '#271e38'
};

/**
 * Real GTA-style 2D Minimap Radar + Fullscreen Interactive Zoom/Pan World Map.
 * Shows roads, ocean, cars, police, NPCs, and multiplayer remote players.
 */
export class Minimap {
  constructor(miniCanvas, fullCanvas) {
    this.miniCanvas = miniCanvas;
    this.miniCtx = miniCanvas.getContext('2d');
    this.fullCanvas = fullCanvas;
    this.fullCtx = fullCanvas ? fullCanvas.getContext('2d') : null;

    this.isExpanded = false;
    this.fullZoom = 0.16;
    this.panX = 0;
    this.panZ = 0;
  }

  resetPan(playerPos) {
    this.panX = playerPos.x;
    this.panZ = playerPos.z;
  }

  zoomBy(factor) {
    this.fullZoom = Math.max(0.05, Math.min(1.2, this.fullZoom * factor));
  }

  renderMini(playerPos, headingYaw, vehicles, npcs, remotePlayers, wantedLevel) {
    const ctx = this.miniCtx;
    const s = this.miniCanvas.width;
    const half = s / 2;
    const range = 160;
    const scale = half / range;

    ctx.clearRect(0, 0, s, s);
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = DISTRICT_COLORS.OCEAN;
    ctx.fillRect(0, 0, s, s);

    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(headingYaw);

    this._drawWorldGrid(ctx, playerPos.x, playerPos.z, range, scale, false);
    this._drawEntities(ctx, playerPos.x, playerPos.z, scale, half, vehicles, npcs, remotePlayers);

    ctx.restore();

    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(half, half - 6);
    ctx.lineTo(half + 4.5, half + 5);
    ctx.lineTo(half, half + 2.5);
    ctx.lineTo(half - 4.5, half + 5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    ctx.strokeStyle =
      wantedLevel > 0
        ? Math.floor(performance.now() / 220) % 2 === 0
          ? '#ff2a55'
          : '#38bdf8'
        : 'rgba(255, 209, 102, 0.72)';
    ctx.lineWidth = wantedLevel > 0 ? 3 : 2;
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.stroke();
  }

  renderFull(playerPos, headingYaw, vehicles, npcs, remotePlayers) {
    if (!this.fullCanvas || !this.fullCtx || !this.isExpanded) return;
    const ctx = this.fullCtx;
    const w = this.fullCanvas.width;
    const h = this.fullCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const range = Math.max(w, h) / (2 * this.fullZoom) + 120;

    ctx.fillStyle = DISTRICT_COLORS.OCEAN;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(cx, cy);

    this._drawWorldGrid(ctx, this.panX, this.panZ, range, this.fullZoom, true);

    const bl = WORLD_CONFIG.BORDER_LIMIT;
    ctx.strokeStyle = '#ff2a85';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(
      (-bl - this.panX) * this.fullZoom,
      (-bl - this.panZ) * this.fullZoom,
      bl * 2 * this.fullZoom,
      bl * 2 * this.fullZoom
    );
    ctx.setLineDash([]);

    this._drawEntities(ctx, this.panX, this.panZ, this.fullZoom, Math.max(w, h), vehicles, npcs, remotePlayers);

    const px = (playerPos.x - this.panX) * this.fullZoom;
    const pz = (playerPos.z - this.panZ) * this.fullZoom;
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-headingYaw);
    ctx.fillStyle = '#ffd166';
    ctx.strokeStyle = '#0d0618';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  _drawWorldGrid(ctx, originX, originZ, range, scale, showLabels) {
    const chunk = WORLD_CONFIG.CHUNK_SIZE;
    const startCx = Math.max(-WORLD_CONFIG.WORLD_GRID_RADIUS, Math.floor((originX - range) / chunk) - 1);
    const endCx = Math.min(WORLD_CONFIG.WORLD_GRID_RADIUS - 1, Math.floor((originX + range) / chunk) + 1);
    const startCz = Math.max(-WORLD_CONFIG.WORLD_GRID_RADIUS, Math.floor((originZ - range) / chunk) - 1);
    const endCz = Math.min(WORLD_CONFIG.WORLD_GRID_RADIUS - 1, Math.floor((originZ + range) / chunk) + 1);

    const blockPx = chunk * scale;
    for (let cz = startCz; cz <= endCz; cz++) {
      for (let cx = startCx; cx <= endCx; cx++) {
        const dist = getDistrict(cx, cz);
        if (dist === 'OCEAN') continue;
        const bx = (cx * chunk - chunk * 0.5 - originX) * scale;
        const bz = (cz * chunk - chunk * 0.5 - originZ) * scale;
        ctx.fillStyle = DISTRICT_COLORS[dist];
        ctx.fillRect(bx, bz, blockPx + 0.6, blockPx + 0.6);
      }
    }

    const ir = WORLD_CONFIG.ISLAND_RADIUS;
    const roadW = Math.max(1.5, 14 * scale);
    ctx.fillStyle = '#181421';
    const minIslandCoord = -ir * chunk - chunk * 0.5;
    const maxIslandCoord = ir * chunk - chunk * 0.5;
    const spanPx = (maxIslandCoord - minIslandCoord) * scale;

    for (let cx = Math.max(-ir, startCx); cx <= Math.min(ir - 1, endCx); cx++) {
      const rx = (cx * chunk - 43 - originX) * scale;
      const startY = (minIslandCoord - originZ) * scale;
      ctx.fillRect(rx - roadW * 0.5, startY, roadW, spanPx);
    }
    for (let cz = Math.max(-ir, startCz); cz <= Math.min(ir - 1, endCz); cz++) {
      const rz = (cz * chunk - 43 - originZ) * scale;
      const startX = (minIslandCoord - originX) * scale;
      ctx.fillRect(startX, rz - roadW * 0.5, spanPx, roadW);
    }

    if (showLabels && scale >= 0.08) {
      ctx.fillStyle = 'rgba(255, 209, 102, 0.72)';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DOWNTOWN', (0 - originX) * scale, (0 - originZ) * scale);
      ctx.fillText('BEACH STRIP', ((ir - 1) * chunk - originX) * scale, (0 - originZ) * scale);
    }
  }

  _drawEntities(ctx, originX, originZ, scale, clipR, vehicles, npcs, remotePlayers) {
    for (const npc of npcs) {
      if (npc.dead) continue;
      const dx = (npc.mesh.position.x - originX) * scale;
      const dz = (npc.mesh.position.z - originZ) * scale;
      if (Math.abs(dx) > clipR || Math.abs(dz) > clipR) continue;
      ctx.fillStyle = npc.isCop ? '#3b82f6' : npc.hostile ? '#ff5400' : 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(dx, dz, npc.isCop ? 3 : 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    const flash = Math.floor(performance.now() / 180) % 2 === 0;
    for (const v of vehicles) {
      const vp = v.getPosition();
      const dx = (vp.x - originX) * scale;
      const dz = (vp.z - originZ) * scale;
      if (Math.abs(dx) > clipR || Math.abs(dz) > clipR) continue;
      ctx.fillStyle = v.isPolice ? (flash ? '#ff2a55' : '#38bdf8') : '#2ce8f5';
      ctx.fillRect(dx - 2.5, dz - 2.5, 5, 5);
    }

    if (remotePlayers) {
      for (const rp of remotePlayers.values()) {
        const dx = (rp.pos.x - originX) * scale;
        const dz = (rp.pos.z - originZ) * scale;
        if (Math.abs(dx) > clipR || Math.abs(dz) > clipR) continue;
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.arc(dx, dz, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
