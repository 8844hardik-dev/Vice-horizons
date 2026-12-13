import * as THREE from 'three';
import { createHumanRig, animateHumanWalk } from './HumanRig.js';
import { buildVehicleMesh } from './VehicleModels.js';
import { buildHelicopterMesh } from './Helicopter.js';
import { buildSusanooMesh } from './SusanooSystem.js';

const REMOTE_SHIRTS = ['#ff3e8a', '#ffd166', '#2ce8f5', '#c77dff', '#ff8c42'];

function createNametagSprite(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(13, 6, 24, 0.78)';
  ctx.beginPath();
  ctx.roundRect(16, 10, 224, 42, 12);
  ctx.fill();

  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(name.slice(0, 14), 128, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.2, 0.55, 1);
  sprite.position.set(0, 2.25, 0);
  sprite.renderOrder = 10;
  return { sprite, tex, mat };
}

/**
 * Manages remote multiplayer players (max 4 others in a 5-player room):
 * smooth interpolation, HumanRig animations, floating Nametags, shared-car passenger seating, and PvP hits.
 */
export class RemotePlayerManager {
  constructor(scene) {
    this.scene = scene;
    this.players = new Map();
    this._colorIdx = 0;
  }

  addPlayer(id, name, initialState = null) {
    if (this.players.has(id)) return;
    const shirtColor = REMOTE_SHIRTS[this._colorIdx++ % REMOTE_SHIRTS.length];

    const rigObj = createHumanRig({
      shirtColor,
      pantsColor: '#1f2937',
      skinColor: '#e0a988',
      hasShades: true,
      castShadow: false
    });
    const tag = createNametagSprite(name || 'Player');
    rigObj.root.add(tag.sprite);
    this.scene.add(rigObj.root);

    const entry = {
      id,
      name: name || 'Player',
      humanMesh: rigObj.root,
      parts: rigObj.parts,
      tag,
      carMesh: null,
      carType: null,
      heliBuilt: null,
      inHeli: false,
      susanooMesh: null,
      susanooActive: false,
      carColor: '#2ce8f5',
      carWheels: [],
      targetPos: new THREE.Vector3(initialState?.x || -43, initialState?.y || 0, initialState?.z || -43),
      targetYaw: initialState?.yaw || 0,
      pos: new THREE.Vector3(initialState?.x || -43, initialState?.y || 0, initialState?.z || -43),
      yaw: initialState?.yaw || 0,
      speed: 0,
      sprinting: false,
      punchTimer: 0,
      walkPhase: 0,
      inCar: false,
      isPassenger: false,
      ridingHostId: null
    };

    rigObj.root.position.copy(entry.pos);
    this.players.set(id, entry);
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.scene.remove(p.humanMesh);
    p.tag.tex.dispose();
    p.tag.mat.dispose();
    if (p.carMesh) this.scene.remove(p.carMesh);
    if (p.heliBuilt) this.scene.remove(p.heliBuilt.group);
    this.players.delete(id);
  }

  applyState(id, state) {
    const p = this.players.get(id);
    if (!p || !state) return;

    p.targetPos.set(state.x, state.y, state.z);
    p.targetYaw = state.yaw || 0;
    p.speed = state.speed || 0;
    p.sprinting = Boolean(state.sprinting);
    if (state.punching && p.punchTimer <= 0) {
      p.punchTimer = 0.3;
    }

    p.inHeli = Boolean(state.inHeli);
    p.susanooActive = Boolean(state.susanooActive);
    if (p.susanooActive && !p.susanooMesh) {
      p.susanooMesh = buildSusanooMesh().group;
      p.humanMesh.add(p.susanooMesh);
    }
    if (p.susanooMesh) {
      p.susanooMesh.visible = p.susanooActive && !p.inCar && !p.inHeli;
    }
    p.inCar = Boolean(state.inCar);
    p.isPassenger = Boolean(state.isPassenger);
    p.ridingHostId = state.ridingHostId || null;
    if (state.carColor) p.carColor = state.carColor;

    if (p.inHeli) {
      if (!p.heliBuilt) {
        p.heliBuilt = buildHelicopterMesh();
        this.scene.add(p.heliBuilt.group);
      }
      if (p.carMesh) p.carMesh.visible = false;
      p.humanMesh.visible = false;
      p.heliBuilt.group.visible = true;
      if (p.tag.sprite.parent !== p.heliBuilt.group) {
        p.heliBuilt.group.add(p.tag.sprite);
        p.tag.sprite.position.set(0, 3.0, 0);
      }
    } else if (p.inCar && !p.isPassenger) {
      if (p.heliBuilt) p.heliBuilt.group.visible = false;
      const cType = state.carType || 'CHEETAH';
      if (!p.carMesh || p.carType !== cType) {
        if (p.carMesh) this.scene.remove(p.carMesh);
        const built = buildVehicleMesh(cType, p.carColor);
        p.carMesh = built.group;
        p.carWheels = built.wheels;
        p.carType = cType;
        p.carMesh.add(p.tag.sprite);
        p.tag.sprite.position.set(0, 2.0, 0);
        this.scene.add(p.carMesh);
      }
      p.humanMesh.visible = false;
      p.carMesh.visible = true;
    } else if (p.inCar && p.isPassenger) {
      if (p.heliBuilt) p.heliBuilt.group.visible = false;
      if (p.carMesh) p.carMesh.visible = false;
      if (p.tag.sprite.parent !== p.humanMesh) {
        p.humanMesh.add(p.tag.sprite);
        p.tag.sprite.position.set(0, 2.1, 0);
      }
      p.humanMesh.visible = true;
    } else {
      if (p.heliBuilt) p.heliBuilt.group.visible = false;
      if (p.carMesh) p.carMesh.visible = false;
      if (p.tag.sprite.parent !== p.humanMesh) {
        p.humanMesh.add(p.tag.sprite);
        p.tag.sprite.position.set(0, 2.25, 0);
      }
      p.humanMesh.visible = true;
    }
  }

  findNearestCar(pos, maxDist = 5.0) {
    let best = null;
    let bestD2 = maxDist * maxDist;
    for (const p of this.players.values()) {
      if (!p.inCar || p.isPassenger) continue;
      const dx = p.pos.x - pos.x;
      const dz = p.pos.z - pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = p;
      }
    }
    return best;
  }

  tryHitRemote(origin, fwdDir, range = 2.6, damage = 18) {
    let best = null;
    let bestD2 = range * range;
    for (const p of this.players.values()) {
      if (p.inCar) continue;
      const dx = p.pos.x - origin.x;
      const dz = p.pos.z - origin.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > bestD2) continue;
      const dot = (dx * fwdDir.x + dz * fwdDir.z) / (Math.sqrt(d2) || 1);
      if (dot > 0.1) {
        bestD2 = d2;
        best = p;
      }
    }
    if (!best) return null;
    const len = Math.hypot(best.pos.x - origin.x, best.pos.z - origin.z) || 1;
    return {
      id: best.id,
      damage,
      knockX: ((best.pos.x - origin.x) / len) * 8.5,
      knockZ: ((best.pos.z - origin.z) / len) * 8.5
    };
  }

  tryShootRemote(origin, rayDir, maxRange = 70, damage = 25) {
    let best = null;
    let bestT = maxRange;
    const hitPos = new THREE.Vector3();

    for (const p of this.players.values()) {
      if (p.inCar && !p.isPassenger) continue;
      const tx = p.pos.x - origin.x;
      const ty = p.pos.y + 1.1 - origin.y;
      const tz = p.pos.z - origin.z;

      const proj = tx * rayDir.x + ty * rayDir.y + tz * rayDir.z;
      if (proj < 0.5 || proj > bestT) continue;

      const cx = origin.x + rayDir.x * proj - p.pos.x;
      const cy = origin.y + rayDir.y * proj - (p.pos.y + 1.1);
      const cz = origin.z + rayDir.z * proj - p.pos.z;
      if (cx * cx + cz * cz < 0.85 * 0.85 && Math.abs(cy) < 1.1) {
        bestT = proj;
        best = p;
      }
    }

    if (!best) return null;
    hitPos.copy(origin).addScaledVector(rayDir, bestT);
    return {
      id: best.id,
      damage,
      hitPos,
      knockX: rayDir.x * 6,
      knockZ: rayDir.z * 6
    };
  }

  update(dt, blobShadows) {
    const lerpT = Math.min(1, dt * 12);
    for (const p of this.players.values()) {
      p.pos.lerp(p.targetPos, lerpT);

      let diff = p.targetYaw - p.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.yaw += diff * lerpT;

      if (p.inHeli && p.heliBuilt) {
        p.heliBuilt.group.position.set(p.pos.x, p.pos.y - 1.0, p.pos.z);
        p.heliBuilt.group.rotation.y = p.yaw;
        p.heliBuilt.mainRotor.rotation.y += dt * 26;
        p.heliBuilt.tailRotor.rotation.x += dt * 32;
      } else if (p.inCar && !p.isPassenger && p.carMesh) {
        p.carMesh.position.set(p.pos.x, p.pos.y - 0.52, p.pos.z);
        p.carMesh.rotation.y = p.yaw;
        for (const w of p.carWheels) w.rotation.x += p.speed * dt * 0.8;
        blobShadows.addCaster(p.pos.x, p.pos.z, 1.35, 2.35, 1.35);
      } else if (p.inCar && p.isPassenger) {
        // Seated beside host car driver
        const rightX = Math.cos(p.yaw) * 0.52;
        const rightZ = -Math.sin(p.yaw) * 0.52;
        p.humanMesh.position.set(p.pos.x + rightX, p.pos.y - 0.45, p.pos.z + rightZ);
        p.humanMesh.rotation.y = p.yaw;
        animateHumanWalk(p.parts, dt, 0, false, p);
      } else {
        p.humanMesh.position.copy(p.pos);
        p.humanMesh.rotation.y = p.yaw;
        animateHumanWalk(p.parts, dt, p.speed, p.sprinting, p);
        if (p.punchTimer > 0) {
          p.punchTimer -= dt;
          const prog = 1 - Math.max(0, p.punchTimer) / 0.3;
          p.parts.rightArm.rotation.x = -Math.sin(prog * Math.PI) * 1.85;
        }
        blobShadows.addCaster(p.pos.x, p.pos.z, 0.42, 0.42, 1.4);
      }
    }
  }
}
