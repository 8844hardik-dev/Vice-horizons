import { WORLD_CONFIG } from './worldConfig.js';
import { getDistrict } from './CityGenerator.js';
import { SHOPS } from './ShopManager.js';
import { MILITARY_BASE, BRIDGE_POINTS } from './MilitaryBase.js';

const DISTRICT_COLORS = {
  OCEAN: '#14445c',
  BEACH_STRIP: '#b89468',
  DOWNTOWN: '#462c57',
  BOULEVARD: '#312344',
  SUBURBS: '#271e38'
};

/**
 * Real GTA-style 2D Minimap Radar + Fullscreen Interactive Zoom/Pan World Map
 * with Ammu-Vice Shop icons, Remote Player markers, and Live Shortest-Road GPS Routing.
 */
export class Minimap {
  constructor(miniCanvas, fullCanvas) {
    this.miniCanvas = miniCanvas;
    this.miniCtx = miniCanvas.getContext('2d');
    this.fullCanvas = fullCanvas;
    this.fullCtx = fullCanvas ? fullCanvas.getContext('2d') : null;

    this.isExpanded = false;
    this.fullZoom = 0.18;
    this.panX = 0;
    this.panZ = 0;
    this.gpsTarget = null;
    this.lastHeliPos = null;
  }

  resetPan(playerPos) {
    this.panX = playerPos.x;
    this.panZ = playerPos.z;
  }

  zoomBy(factor) {
    this.fullZoom = Math.max(0.05, Math.min(1.2, this.fullZoom * factor));
  }

  clearGps() {
    this.gpsTarget = null;
  }

  handleMapTap(clientX, clientY, remotePlayers) {
    if (!this.fullCanvas || !this.isExpanded) return null;
    const rect = this.fullCanvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cx = this.fullCanvas.width * 0.5;
    const cy = this.fullCanvas.height * 0.5;
    const hitRadius = 24;

    // Check Remote Players first
    if (heliPos) {
      const hx = (heliPos.x - originX) * scale;
      const hz = (heliPos.z - originZ) * scale;
      if (Math.abs(hx) <= clipR && Math.abs(hz) <= clipR) {
        ctx.save();
        ctx.fillStyle = '#0d0618';
        ctx.strokeStyle = '#2ce8f5';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(hx, hz, showLabels ? 9 : 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffd166';
        ctx.font = `bold ${showLabels ? 11 : 9}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('H', hx, hz + 0.5);
        ctx.restore();
      }
    }

    if (remotePlayers) {
      for (const rp of remotePlayers.values()) {
        const px = cx + (rp.pos.x - this.panX) * this.fullZoom;
        const pz = cy + (rp.pos.z - this.panZ) * this.fullZoom;
        if (Math.hypot(sx - px, sy - pz) <= hitRadius) {
          this.gpsTarget = { type: 'player', id: rp.id, name: rp.name };
          return this.gpsTarget;
        }
      }
    }

    // Check Shops
    for (const shop of SHOPS) {
      const px = cx + (shop.x - this.panX) * this.fullZoom;
      const pz = cy + (shop.z - this.panZ) * this.fullZoom;
      if (Math.hypot(sx - px, sy - pz) <= hitRadius) {
        this.gpsTarget = { type: 'shop', shop };
        return this.gpsTarget;
      }
    }

    // Check Live Helicopter
    if (this.lastHeliPos) {
      const hx = cx + (this.lastHeliPos.x - this.panX) * this.fullZoom;
      const hz = cy + (this.lastHeliPos.z - this.panZ) * this.fullZoom;
      if (Math.hypot(sx - hx, sy - hz) <= 26) {
        this.gpsTarget = { type: 'heli', name: 'ATTACK HELI' };
        return this.gpsTarget;
      }
    }

    // Check Military Base
    const bx = cx + (MILITARY_BASE.helipadX - this.panX) * this.fullZoom;
    const bz = cy + (MILITARY_BASE.helipadZ - this.panZ) * this.fullZoom;
    if (Math.hypot(sx - bx, sy - bz) <= 32) {
      this.gpsTarget = { type: 'base', base: MILITARY_BASE };
      return this.gpsTarget;
    }

    return null;
  }

  _getTargetPos(remotePlayers) {
    if (!this.gpsTarget) return null;
    if (this.gpsTarget.type === 'heli' && this.lastHeliPos) {
      return { x: this.lastHeliPos.x, z: this.lastHeliPos.z, label: 'ATTACK HELI' };
    }
    if (this.gpsTarget.type === 'base') {
      return { x: MILITARY_BASE.helipadX, z: MILITARY_BASE.helipadZ, label: MILITARY_BASE.name };
    }
    if (this.gpsTarget.type === 'shop') {
      return { x: this.gpsTarget.shop.x, z: this.gpsTarget.shop.z, label: this.gpsTarget.shop.name };
    }
    if (this.gpsTarget.type === 'player' && remotePlayers) {
      const rp = remotePlayers.get(this.gpsTarget.id);
      if (!rp) {
        this.gpsTarget = null;
        return null;
      }
      return { x: rp.pos.x, z: rp.pos.z, label: rp.name };
    }
    return null;
  }

  _nearestRoadCoord(val) {
    const s = WORLD_CONFIG.CHUNK_SIZE;
    return Math.round((val + 43) / s) * s - 43;
  }

  _computeRoadPath(px, pz, tx, tz) {
    if (px <= 1060 && tx >= 1180) {
      const pts = this._computeRoadPath(px, pz, BRIDGE_POINTS[0].x, BRIDGE_POINTS[0].z);
      for (const bp of BRIDGE_POINTS) pts.push(bp);
      pts.push({ x: tx, z: tz });
      return pts;
    }
    const dist = Math.hypot(tx - px, tz - pz);
    if (dist < 28) {
      return [{ x: px, z: pz }, { x: tx, z: tz }];
    }
    const rx1 = this._nearestRoadCoord(px);
    const rz1 = this._nearestRoadCoord(pz);
    const rx2 = this._nearestRoadCoord(tx);
    const rz2 = this._nearestRoadCoord(tz);

    // Choose nearest entry road axis from player
    const pts = [{ x: px, z: pz }];
    if (Math.abs(px - rx1) < Math.abs(pz - rz1)) {
      pts.push({ x: rx1, z: pz });
      pts.push({ x: rx1, z: rz2 });
      pts.push({ x: rx2, z: rz2 });
    } else {
      pts.push({ x: px, z: rz1 });
      pts.push({ x: rx2, z: rz1 });
      pts.push({ x: rx2, z: rz2 });
    }
    pts.push({ x: tx, z: tz });
    return pts;
  }

  _drawGpsRoute(ctx, originX, originZ, scale, playerPos, remotePlayers) {
    const target = this._getTargetPos(remotePlayers);
    if (!target) return;

    const pts = this._computeRoadPath(playerPos.x, playerPos.z, target.x, target.z);
    ctx.save();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = Math.max(2.5, 4.5 * Math.min(1, scale * 3));
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const sx = (pts[i].x - originX) * scale;
      const sz = (pts[i].z - originZ) * scale;
      if (i === 0) ctx.moveTo(sx, sz);
      else ctx.lineTo(sx, sz);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Pulsing target ring
    const tx = (target.x - originX) * scale;
    const tz = (target.z - originZ) * scale;
    const pulse = 6 + Math.sin(performance.now() * 0.008) * 2.5;
    ctx.strokeStyle = '#2ce8f5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tx, tz, pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  renderMini(playerPos, headingYaw, vehicles, npcs, remotePlayers, wantedLevel, heliPos = null) {
    this.lastHeliPos = heliPos;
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
    this._drawGpsRoute(ctx, playerPos.x, playerPos.z, scale, playerPos, remotePlayers);
    this._drawShops(ctx, playerPos.x, playerPos.z, scale, half, false);
    this._drawEntities(ctx, playerPos.x, playerPos.z, scale, half, vehicles, npcs, remotePlayers, false, heliPos);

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

  renderFull(playerPos, headingYaw, vehicles, npcs, remotePlayers, heliPos = null) {
    this.lastHeliPos = heliPos;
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

    this._drawGpsRoute(ctx, this.panX, this.panZ, this.fullZoom, playerPos, remotePlayers);
    this._drawShops(ctx, this.panX, this.panZ, this.fullZoom, Math.max(w, h), true);
    this._drawEntities(ctx, this.panX, this.panZ, this.fullZoom, Math.max(w, h), vehicles, npcs, remotePlayers, true, heliPos);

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
    ctx.fillStyle = '#241e33';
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

    // Curved Ocean Bridge
    ctx.save();
    ctx.strokeStyle = '#3b374f';
    ctx.lineWidth = Math.max(2, 14 * scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < BRIDGE_POINTS.length; i++) {
      const bx = (BRIDGE_POINTS[i].x - originX) * scale;
      const bz = (BRIDGE_POINTS[i].z - originZ) * scale;
      if (i === 0) ctx.moveTo(bx, bz);
      else ctx.lineTo(bx, bz);
    }
    ctx.stroke();

    // Military Base Island (Red Restricted Zone)
    const mbX = (MILITARY_BASE.x - 98 - originX) * scale;
    const mbZ = (MILITARY_BASE.z - 88 - originZ) * scale;
    ctx.fillStyle = '#4a3d36';
    ctx.fillRect(mbX, mbZ, 196 * scale, 176 * scale);
    ctx.strokeStyle = '#ff2a55';
    ctx.lineWidth = 2;
    ctx.strokeRect(mbX, mbZ, 196 * scale, 176 * scale);

    // Helipad H icon
    const hx = (MILITARY_BASE.helipadX - originX) * scale;
    const hz = (MILITARY_BASE.helipadZ - originZ) * scale;
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold ${Math.max(9, Math.round(12 * Math.min(1, scale * 3)))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('H', hx, hz);
    ctx.restore();

    if (showLabels && scale >= 0.08) {
      ctx.fillStyle = 'rgba(255, 209, 102, 0.72)';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DOWNTOWN', (0 - originX) * scale, (0 - originZ) * scale);
      ctx.fillText('BEACH STRIP', ((ir - 1) * chunk - originX) * scale, (0 - originZ) * scale);
      ctx.fillStyle = '#ff2a55';
      ctx.fillText('MILITARY BASE', (MILITARY_BASE.x - originX) * scale, (MILITARY_BASE.z - 102 - originZ) * scale);
    }
  }

  _drawShops(ctx, originX, originZ, scale, clipR, showLabels) {
    for (const shop of SHOPS) {
      const sx = (shop.x - originX) * scale;
      const sz = (shop.z - originZ) * scale;
      if (Math.abs(sx) > clipR || Math.abs(sz) > clipR) continue;

      ctx.fillStyle = '#0d0618';
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.fillRect(sx - 6, sz - 6, 12, 12);
      ctx.strokeRect(sx - 6, sz - 6, 12, 12);

      ctx.fillStyle = '#2ce8f5';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', sx, sz + 0.5);

      if (showLabels) {
        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText('SHOP', sx, sz - 12);
      }
    }
  }

  _drawEntities(ctx, originX, originZ, scale, clipR, vehicles, npcs, remotePlayers, showLabels, heliPos = null) {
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
        ctx.strokeStyle = '#0d0618';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(dx, dz, showLabels ? 5.5 : 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (showLabels) {
          ctx.fillStyle = '#4ade80';
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(rp.name, dx, dz - 10);
        }
      }
    }
  }
}
