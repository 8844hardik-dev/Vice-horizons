import * as THREE from 'three';
import { WORLD_CONFIG } from './worldConfig.js';
import { createPRNG, hash2D } from './prng.js';

const PASTEL_PALETTE = [
  '#f4a2b8',
  '#f7d694',
  '#8be0d6',
  '#e7c6ff',
  '#ffd1b3',
  '#d9e4ec',
  '#f2b5d4',
  '#c4f1be'
];

const NEON_PALETTE = ['#ff2a85', '#2ce8f5', '#ffb703', '#ff5400', '#b5179e'];
const NEON_SIGNS = ['VICE', 'CLUB', 'OCEAN', 'HOTEL', 'SUNSET', 'PALM', 'CAFE', 'ARCADE'];

export const BAY_BRIDGES_CZ = [-4, 2, 7];

export function isBridgeChunk(cx, cz) {
  return cx >= -1 && cx <= 2 && BAY_BRIDGES_CZ.includes(cz);
}

export function isLandOrBridge(x, z) {
  const s = WORLD_CONFIG.CHUNK_SIZE;
  const cx = Math.floor((x + s * 0.5) / s);
  const cz = Math.floor((z + s * 0.5) / s);
  if (getDistrict(cx, cz) !== 'OCEAN') return true;
  if (isBridgeChunk(cx, cz)) {
    const bridgeZ = cz * s - 43;
    if (Math.abs(z - bridgeZ) <= 9) return true;
  }
  if (x >= 1045 && x <= 1430 && Math.abs(z - (-40)) <= 95) return true;
  return false;
}

export function getDistrict(cx, cz) {
  const r = WORLD_CONFIG.ISLAND_RADIUS;
  if (cx < -r || cx >= r || cz < -r || cz >= r) return 'OCEAN';

  // Ocean Bay (Central Channel separating Mainland & Vice Beach)
  if (cx >= -1 && cx <= 2) {
    if (cx >= 0 && cx <= 1 && cz >= -5 && cz <= -3) return 'PRAWN_ISLAND';
    if (cx >= 0 && cx <= 1 && cz >= 1 && cz <= 3) return 'STARFISH_ISLAND';
    return 'OCEAN';
  }

  // West Island: Vice City Mainland
  if (cx <= -2) {
    if (cx <= -10) return 'BEACH_STRIP';
    if (cz >= 7) return cx <= -7 ? 'AIRPORT' : 'VICEPORT';
    if (cz <= -5) return 'DOWNTOWN';
    if (cz <= 1) return 'LITTLE_HAITI';
    return 'LITTLE_HAVANA';
  }

  // East Island: Vice City Beach
  if (cx >= 9 || cz <= -10 || cz >= 9) return 'BEACH_STRIP';
  if (cz <= -4) return 'VICE_POINT';
  if (cx <= 6 && cz <= 1) return 'LEAF_LINKS';
  if (cz <= 3) return 'WASHINGTON_BEACH';
  return 'OCEAN_BEACH';
}

function markShared(resource) {
  resource.userData = resource.userData || {};
  resource.userData.shared = true;
  return resource;
}

// Self-contained BufferGeometry merger (no external addon dependency risk)
function mergeSimpleGeometries(geos) {
  let totalVerts = 0;
  let totalIdx = 0;
  const nonIndexed = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of nonIndexed) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const g of nonIndexed) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position.array;
    const norm = g.attributes.normal.array;
    positions.set(pos, offset * 3);
    normals.set(norm, offset * 3);
    offset += g.attributes.position.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

function createCurvedPalmTrunkGeo() {
  const segs = 5;
  const parts = [];
  let x = 0;
  let y = 0;
  const totalH = 6.6;
  const segH = totalH / segs;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const rBot = 0.34 - t0 * 0.16;
    const rTop = 0.34 - t1 * 0.16;
    const g = new THREE.CylinderGeometry(rTop, rBot, segH + 0.08, 6);
    const lean = Math.sin(t1 * Math.PI * 0.55) * 0.16;
    g.rotateZ(-lean);
    g.translate(x + lean * 0.45, y + segH * 0.5, 0);
    x += lean * 0.72;
    y += segH;
    parts.push(g);
  }
  return mergeSimpleGeometries(parts);
}

function createPalmCrownGeo() {
  const parts = [];
  const frondCount = 8;
  for (let i = 0; i < frondCount; i++) {
    const ang = (i / frondCount) * Math.PI * 2;
    // Inner rising frond segment
    const inner = new THREE.BoxGeometry(0.46, 0.08, 1.8);
    inner.translate(0, 0, 0.9);
    inner.rotateX(-0.26);
    inner.rotateY(ang);
    parts.push(inner);

    // Outer drooping frond tip
    const outer = new THREE.BoxGeometry(0.34, 0.06, 1.75);
    outer.translate(0, 0, 0.85);
    outer.rotateX(0.32);
    outer.translate(0, 0.42, 1.65);
    outer.rotateY(ang);
    parts.push(outer);
  }
  // Coconuts cluster at crown base
  for (let c = 0; c < 3; c++) {
    const a = (c / 3) * Math.PI * 2;
    const nut = new THREE.OctahedronGeometry(0.18, 0);
    nut.translate(Math.cos(a) * 0.22, -0.14, Math.sin(a) * 0.22);
    parts.push(nut);
  }
  return mergeSimpleGeometries(parts);
}

export class CityGenerator {
  constructor() {
    this.quality = WORLD_CONFIG.DEFAULT_QUALITY;
    this._time = 0;

    this.palmTrunkGeo = markShared(createCurvedPalmTrunkGeo());
    this.palmCrownGeo = markShared(createPalmCrownGeo());
    this.poleGeo = markShared(new THREE.CylinderGeometry(0.08, 0.12, 5.2, 5));
    this.lampGeo = markShared(new THREE.BoxGeometry(0.45, 0.18, 0.7));
    this.acGeo = markShared(new THREE.BoxGeometry(2.4, 1.3, 2.0));
    this.awningGeo = markShared(new THREE.BoxGeometry(5.6, 0.28, 2.2));
    this.sharedDetailMat = markShared(new THREE.MeshStandardMaterial({ color: '#262038', roughness: 0.75, metalness: 0.35 }));
    this.sharedGlassMat = markShared(new THREE.MeshStandardMaterial({ color: '#1b3554', roughness: 0.15, metalness: 0.8 }));

    this.windowTex = markShared(this._createWindowTexture());
    this.roadTexX = markShared(this._createRoadTexture(false));
    this.roadTexZ = markShared(this._createRoadTexture(true));
    this.waterTex = markShared(this._createWaterTexture());

    // Standard/Basic Materials (LOW & MEDIUM water)
    this.roadMatXBasic = markShared(new THREE.MeshStandardMaterial({ map: this.roadTexX, roughness: 0.85, metalness: 0.05 }));
    this.roadMatZBasic = markShared(new THREE.MeshStandardMaterial({ map: this.roadTexZ, roughness: 0.85, metalness: 0.05 }));
    this.waterMatMed = markShared(
      new THREE.MeshStandardMaterial({
        color: '#1b6b84',
        map: this.waterTex,
        emissive: '#3a1a3d',
        emissiveIntensity: 0.35,
        roughness: 0.16,
        metalness: 0.72
      })
    );
    this.waterMatLow = markShared(new THREE.MeshLambertMaterial({ color: '#1b6b84' }));

    // Shader Materials (MEDIUM/HIGH wet road, HIGH animated ocean)
    this.roadShaderX = markShared(this._createWetRoadShaderMat(false));
    this.roadShaderZ = markShared(this._createWetRoadShaderMat(true));
    this.waterShaderHigh = markShared(this._createOceanShaderMat());

    this.sharedRoadMatX = this.roadShaderX;
    this.sharedRoadMatZ = this.roadShaderZ;
    this.sharedWaterMat = this.waterMatMed;

    this.neonSignMats = NEON_SIGNS.map((label, idx) =>
      markShared(
        new THREE.MeshBasicMaterial({
          map: markShared(this._createNeonSignTexture(label, NEON_PALETTE[idx % NEON_PALETTE.length]))
        })
      )
    );

    this.setQuality(this.quality);
  }

  _createWetRoadShaderMat(vertical) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uTex: { value: vertical ? this.roadTexZ : this.roadTexX },
        uSunDir: { value: new THREE.Vector3(WORLD_CONFIG.SUN_DIRECTION.x, WORLD_CONFIG.SUN_DIRECTION.y, WORLD_CONFIG.SUN_DIRECTION.z).normalize() }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uTex;
        uniform vec3 uSunDir;
        varying vec2 vUv;
        varying vec3 vWorldPos;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          vec3 base = texture2D(uTex, vUv * ${vertical ? 'vec2(1.0, 6.0)' : 'vec2(6.0, 1.0)'}).rgb;
          // Darker rain-soaked asphalt
          base *= 0.72;
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(viewDir, vec3(0.0, 1.0, 0.0)), 0.0), 2.6);

          // Multi-scale after-rain puddles
          float n1 = noise(vWorldPos.xz * 0.08);
          float n2 = noise(vWorldPos.xz * 0.24);
          float puddle = smoothstep(0.42, 0.66, n1 * 0.7 + n2 * 0.3);

          // Sunset sky + neon pink/cyan puddle reflection
          float neonWave = sin(vWorldPos.x * 0.14 + vWorldPos.z * 0.11);
          vec3 neonCol = mix(vec3(1.0, 0.18, 0.55), vec3(0.17, 0.91, 0.96), smoothstep(-0.6, 0.6, neonWave));
          vec3 skyRefl = mix(vec3(0.35, 0.16, 0.42), vec3(1.0, 0.56, 0.42), fresnel);
          vec3 puddleRefl = mix(skyRefl, neonCol, 0.32 * puddle);

          // Sun & streetlamp specular sheen
          vec3 halfVec = normalize(uSunDir + viewDir);
          float spec = pow(max(dot(vec3(0.0, 1.0, 0.0), halfVec), 0.0), 48.0) * (0.45 + puddle * 1.15);

          vec3 col = mix(base, puddleRefl, clamp(fresnel * 0.45 + puddle * (0.28 + fresnel * 0.45), 0.0, 0.88));
          col += vec3(1.0, 0.80, 0.58) * spec * 0.65;

          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-pow(dist * 0.0021, 2.0));
          col = mix(col, vec3(0.89, 0.427, 0.51), clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
  }

  _createOceanShaderMat() {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(WORLD_CONFIG.SUN_DIRECTION.x, WORLD_CONFIG.SUN_DIRECTION.y, WORLD_CONFIG.SUN_DIRECTION.z).normalize() }
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float w1 = sin(wp.x * 0.14 + uTime * 1.9) * 0.12;
          float w2 = cos(wp.z * 0.18 + uTime * 1.5) * 0.10;
          wp.y += w1 + w2;
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        varying vec3 vWorldPos;

        void main() {
          vec2 p = vWorldPos.xz * 0.12;
          float n1 = sin(p.x * 2.1 + uTime * 2.2) * cos(p.y * 1.7 - uTime * 1.6);
          float n2 = sin((p.x + p.y) * 3.4 - uTime * 2.7);
          vec3 normal = normalize(vec3((n1 + n2) * 0.14, 1.0, (n1 - n2) * 0.14));

          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.2);

          vec3 deepCol = vec3(0.05, 0.24, 0.36);
          vec3 shallowCol = vec3(0.11, 0.52, 0.62);
          vec3 skyCol = mix(vec3(0.58, 0.20, 0.48), vec3(1.0, 0.56, 0.40), fresnel);

          vec3 col = mix(deepCol, shallowCol, 0.45 + n1 * 0.25);
          col = mix(col, skyCol, fresnel * 0.72);

          vec3 halfVec = normalize(uSunDir + viewDir);
          float spec = pow(max(dot(normal, halfVec), 0.0), 56.0);
          float sunPath = pow(max(dot(normal, halfVec), 0.0), 12.0) * 0.45;
          col += vec3(1.0, 0.88, 0.68) * (spec * 1.65 + sunPath);

          float foam = smoothstep(0.68, 0.92, abs(n1 + n2) * 0.55);
          col += vec3(0.75, 0.92, 0.96) * foam * 0.28;

          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-pow(dist * 0.0021, 2.0));
          col = mix(col, vec3(0.89, 0.427, 0.51), clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
  }

  setQuality(quality) {
    this.quality = quality;
    if (quality === 'HIGH') {
      this.sharedWaterMat = this.waterShaderHigh;
      this.sharedRoadMatX = this.roadShaderX;
      this.sharedRoadMatZ = this.roadShaderZ;
    } else if (quality === 'MEDIUM') {
      this.sharedWaterMat = this.waterMatMed;
      this.sharedRoadMatX = this.roadShaderX;
      this.sharedRoadMatZ = this.roadShaderZ;
    } else {
      this.sharedWaterMat = this.waterMatLow;
      this.sharedRoadMatX = this.roadMatXBasic;
      this.sharedRoadMatZ = this.roadMatZBasic;
    }
  }

  applyQualityToChunk(group) {
    group.traverse((obj) => {
      if (!obj.isMesh) return;
      if (obj.userData.matRole === 'water') obj.material = this.sharedWaterMat;
      else if (obj.userData.matRole === 'roadX') obj.material = this.sharedRoadMatX;
      else if (obj.userData.matRole === 'roadZ') obj.material = this.sharedRoadMatZ;
    });
  }

  _createWindowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);

    const cols = 8;
    const rows = 10;
    const cw = 256 / cols;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lit = (r * 7 + c * 13) % 4 === 0;
        ctx.fillStyle = lit ? '#ffe6a3' : '#261e38';
        ctx.fillRect(c * cw + 5, r * rh + 5, cw - 10, rh - 10);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createRoadTexture(vertical) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#312d42';
    ctx.fillRect(0, 0, 256, 256);

    if (!vertical) {
      ctx.fillStyle = '#ffd166';
      for (let x = 8; x < 256; x += 48) ctx.fillRect(x, 124, 26, 8);
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fillRect(0, 10, 256, 4);
      ctx.fillRect(0, 242, 256, 4);
    } else {
      ctx.fillStyle = '#ffd166';
      for (let y = 8; y < 256; y += 48) ctx.fillRect(124, y, 8, 26);
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fillRect(10, 0, 4, 256);
      ctx.fillRect(242, 0, 4, 256);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (!vertical) tex.repeat.set(6, 1);
    else tex.repeat.set(1, 6);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createWaterTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1d6f8a';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(255, 165, 120, 0.22)';
    for (let y = 0; y < 128; y += 16) ctx.fillRect((y * 3) % 40, y, 64, 4);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createNeonSignTexture(text, colorHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#120720';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 248, 56);
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colorHex;
    ctx.fillText(text, 128, 34);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  updateOcean(dt) {
    this._time += dt;
    this.waterTex.offset.x = (this.waterTex.offset.x + dt * 0.04) % 1;
    this.waterTex.offset.y = (this.waterTex.offset.y + dt * 0.025) % 1;
    this.waterShaderHigh.uniforms.uTime.value = this._time;
    this.roadShaderX.uniforms.uTime.value = this._time;
    this.roadShaderZ.uniforms.uTime.value = this._time;
  }

  buildActiveChunk(cx, cz) {
    const size = WORLD_CONFIG.CHUNK_SIZE;
    const worldX = cx * size;
    const worldZ = cz * size;
    const seed = hash2D(cx, cz, WORLD_CONFIG.WORLD_SEED);
    const rand = createPRNG(seed);
    const district = getDistrict(cx, cz);

    const group = new THREE.Group();
    group.name = `active_${cx}_${cz}`;
    group.position.set(worldX, 0, worldZ);

    const buildingBoxes = [];
    const propShadows = [];

    if (district === 'OCEAN') {
      const segs = this.quality === 'HIGH' ? 12 : 1;
      const waterGeo = new THREE.PlaneGeometry(size, size, segs, segs);
      waterGeo.rotateX(-Math.PI / 2);
      const water = new THREE.Mesh(waterGeo, this.sharedWaterMat);
      water.userData.matRole = 'water';
      water.position.y = -0.25;
      water.receiveShadow = true;
      group.add(water);

      if (isBridgeChunk(cx, cz)) {
        const roadW = 14;
        const bz = -size * 0.5 + roadW * 0.5;
        const woodMat = new THREE.MeshStandardMaterial({ color: '#6b4c35', roughness: 0.85 });
        const railMat = new THREE.MeshStandardMaterial({ color: '#4a3323', roughness: 0.8 });

        const deck = new THREE.Mesh(new THREE.BoxGeometry(size, 0.38, roadW + 3.2), woodMat);
        deck.position.set(0, -0.1, bz);
        const roadXGeo = new THREE.PlaneGeometry(size, roadW - 2.0);
        roadXGeo.rotateX(-Math.PI / 2);
        const roadX = new THREE.Mesh(roadXGeo, this.sharedRoadMatX);
        roadX.userData.matRole = 'roadX';
        roadX.position.set(0, 0.1, bz);
        group.add(deck, roadX);

        // Wooden Pier Side Railings & Pilings
        for (const side of [-1, 1]) {
          const rz = bz + side * (roadW * 0.5 + 1.15);
          const rail = new THREE.Mesh(new THREE.BoxGeometry(size, 0.12, 0.16), railMat);
          rail.position.set(0, 0.95, rz);
          group.add(rail);
          for (let px = -45; px <= 45; px += 15) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.2, 6), railMat);
            post.position.set(px, 0.05, rz);
            group.add(post);
          }
        }
      }
      return { group, buildingBoxes, propShadows, district };
    }

    const groundGeo = new THREE.PlaneGeometry(size, size);
    groundGeo.rotateX(-Math.PI / 2);
    const groundColor =
      district === 'BEACH_STRIP' || district === 'OCEAN_BEACH' || district === 'WASHINGTON_BEACH'
        ? '#e8c499'
        : district === 'LEAF_LINKS'
          ? '#2e6f40'
          : district === 'AIRPORT'
            ? '#2c303c'
            : '#3a334d';
    const groundMat = new THREE.MeshStandardMaterial({
      color: groundColor,
      roughness: 0.92,
      metalness: 0.05
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    group.add(ground);

    // Non-square GTA road layout: avenues on even chunks, varied blocks/boulevards on odd chunks
    const roadW = 14;
    const isEvenX = Math.abs(cx) % 2 === 0;
    const isEvenZ = Math.abs(cz) % 2 === 0;
    const blockRoll = rand();
    const hasRoadX = isEvenZ || blockRoll > 0.35;
    const hasRoadZ = isEvenX || blockRoll < 0.68;

    if (hasRoadX) {
      const roadXGeo = new THREE.PlaneGeometry(size, roadW);
      roadXGeo.rotateX(-Math.PI / 2);
      const roadX = new THREE.Mesh(roadXGeo, this.sharedRoadMatX);
      roadX.userData.matRole = 'roadX';
      roadX.position.set(0, 0.015, -size * 0.5 + roadW * 0.5);
      roadX.receiveShadow = true;
      group.add(roadX);
    }

    if (hasRoadZ) {
      const roadZGeo = new THREE.PlaneGeometry(roadW, size);
      roadZGeo.rotateX(-Math.PI / 2);
      const roadZ = new THREE.Mesh(roadZGeo, this.sharedRoadMatZ);
      roadZ.userData.matRole = 'roadZ';
      roadZ.position.set(-size * 0.5 + roadW * 0.5, 0.016, 0);
      roadZ.receiveShadow = true;
      group.add(roadZ);
    }

    // Sidewalk Pad tailored to whether X or Z road is omitted (creates longer non-square blocks!)
    const padW = hasRoadZ ? size - roadW - 4 : size - 4;
    const padD = hasRoadX ? size - roadW - 4 : size - 4;
    const padOx = hasRoadZ ? roadW * 0.5 : 0;
    const padOz = hasRoadX ? roadW * 0.5 : 0;
    const padGeo = new THREE.BoxGeometry(padW, 0.18, padD);
    const padMat = new THREE.MeshStandardMaterial({
      color: (district === 'BEACH_STRIP' || district === 'OCEAN_BEACH' || district === 'WASHINGTON_BEACH') ? '#c98b7c' : '#695f82',
      roughness: 0.9
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(padOx, 0.09, padOz);
    pad.receiveShadow = true;
    group.add(pad);

    const bCount =
      district === 'DOWNTOWN' || district === 'VICE_POINT'
        ? 4
        : district === 'AIRPORT' || district === 'LEAF_LINKS'
          ? 1
          : district === 'BEACH_STRIP'
            ? 2
            : 3;

    // Varied slot offsets so buildings don't line up in rigid squares
    const slots = [
      { ox: -18 + (rand() - 0.5) * 6, oz: -17 + (rand() - 0.5) * 6 },
      { ox: 21 + (rand() - 0.5) * 6, oz: -16 + (rand() - 0.5) * 6 },
      { ox: -16 + (rand() - 0.5) * 6, oz: 22 + (rand() - 0.5) * 6 },
      { ox: 22 + (rand() - 0.5) * 6, oz: 21 + (rand() - 0.5) * 6 }
    ];

    const neonMatCache = new Map();
    for (let i = 0; i < bCount; i++) {
      const slot = slots[i];
      const w = 16 + rand() * 15;
      const d = 16 + rand() * 15;
      const maxH =
        district === 'DOWNTOWN'
          ? 52
          : district === 'VICE_POINT' || district === 'OCEAN_BEACH'
            ? 28
            : district === 'STARFISH_ISLAND'
              ? 16
              : 15;
      const minH = district === 'DOWNTOWN' ? 18 : 6;
      const h = minH + rand() * (maxH - minH);

      const bx = slot.ox + padOx * 0.7;
      const bz = slot.oz + padOz * 0.7;

      const colorHex = PASTEL_PALETTE[Math.floor(rand() * PASTEL_PALETTE.length)];
      const bMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        map: this.windowTex,
        roughness: 0.66,
        metalness: 0.14
      });

      const styleRoll = rand();
      if (h > 20 && styleRoll > 0.45) {
        // Stepped Art Deco Tower (Podium + Narrower Upper Shaft + Crown)
        const baseH = h * 0.35;
        const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(w, baseH, d), bMat);
        baseMesh.position.set(bx, baseH * 0.5 + 0.18, bz);
        baseMesh.receiveShadow = true;
        group.add(baseMesh);

        const topW = w * 0.72;
        const topD = d * 0.72;
        const topH = h * 0.65;
        const topMesh = new THREE.Mesh(new THREE.BoxGeometry(topW, topH, topD), bMat);
        topMesh.position.set(bx, baseH + topH * 0.5 + 0.18, bz);
        topMesh.receiveShadow = true;
        group.add(topMesh);

        // Glass curtain band or spire
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.38, 4.5, 6), this.sharedDetailMat);
        spire.position.set(bx, h + 2.4, bz);
        group.add(spire);
      } else if (styleRoll < 0.3 && w > 20) {
        // L-Shaped Complex
        const wing1 = new THREE.Mesh(new THREE.BoxGeometry(w, h, d * 0.58), bMat);
        wing1.position.set(bx, h * 0.5 + 0.18, bz - d * 0.2);
        wing1.receiveShadow = true;
        const wing2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, h * 0.8, d * 0.5), bMat);
        wing2.position.set(bx - w * 0.22, h * 0.4 + 0.18, bz + d * 0.24);
        wing2.receiveShadow = true;
        group.add(wing1, wing2);
      } else {
        const bMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bMat);
        bMesh.position.set(bx, h * 0.5 + 0.18, bz);
        bMesh.receiveShadow = true;
        group.add(bMesh);
      }

      if (rand() > 0.25) {
        const neonHex = NEON_PALETTE[Math.floor(rand() * NEON_PALETTE.length)];
        let nMat = neonMatCache.get(neonHex);
        if (!nMat) {
          nMat = new THREE.MeshBasicMaterial({ color: neonHex });
          neonMatCache.set(neonHex, nMat);
        }
        const trimW = h > 20 && styleRoll > 0.45 ? w * 0.72 + 0.3 : w + 0.3;
        const trimD = h > 20 && styleRoll > 0.45 ? d * 0.72 + 0.3 : d + 0.3;
        const trim = new THREE.Mesh(new THREE.BoxGeometry(trimW, 0.45, trimD), nMat);
        trim.position.set(bx, h - 0.5, bz);
        group.add(trim);
      }

      if ((district === 'DOWNTOWN' || district === 'BEACH_STRIP' || district === 'VICE_POINT') && rand() > 0.35) {
        const signMat = this.neonSignMats[Math.floor(rand() * this.neonSignMats.length)];
        const signGeo = new THREE.PlaneGeometry(Math.min(w * 0.65, 11), 2.8);
        const sign = new THREE.Mesh(signGeo, signMat);
        sign.position.set(bx, Math.min(h * 0.72, 16), bz - d * 0.5 - 0.12);
        sign.rotation.y = Math.PI;
        group.add(sign);
      }

      if (h > 13 && rand() > 0.3) {
        const ac = new THREE.Mesh(this.acGeo, this.sharedDetailMat);
        ac.position.set(bx + (rand() - 0.5) * (w * 0.3), h + 0.82, bz + (rand() - 0.5) * (d * 0.3));
        group.add(ac);
      }

      if (rand() > 0.3) {
        const awning = new THREE.Mesh(this.awningGeo, this.sharedDetailMat);
        awning.position.set(bx, 3.2, bz - d * 0.5 - 1.0);
        group.add(awning);
      }

      buildingBoxes.push({
        x: worldX + bx,
        z: worldZ + bz,
        w,
        d,
        h: h + 0.18
      });
    }

    // Same palm tree count, but upgraded curved trunk + 8-frond arched crown
    const palmCount = district === 'BEACH_STRIP' ? 8 : 5;
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4a35', roughness: 0.9 });
    const crownMat = new THREE.MeshStandardMaterial({ color: '#2b8a4e', roughness: 0.75 });
    const trunks = new THREE.InstancedMesh(this.palmTrunkGeo, trunkMat, palmCount);
    const crowns = new THREE.InstancedMesh(this.palmCrownGeo, crownMat, palmCount);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < palmCount; i++) {
      const px = -30 + i * (65 / palmCount) + (rand() - 0.5) * 3;
      const pz = -33 + (rand() > 0.5 ? 0 : 72);
      const scale = 0.88 + rand() * 0.42;
      const yaw = rand() * Math.PI * 2;
      const tilt = (rand() - 0.5) * 0.08;

      dummy.position.set(px, 0.1, pz);
      dummy.rotation.set(tilt, yaw, tilt);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      // Crown sits at tip of curved trunk
      const tipOffset = 0.55 * scale;
      dummy.position.set(
        px + Math.cos(yaw) * tipOffset,
        6.55 * scale,
        pz - Math.sin(yaw) * tipOffset
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(scale * 1.05, scale, scale * 1.05);
      dummy.updateMatrix();
      crowns.setMatrixAt(i, dummy.matrix);

      propShadows.push({ x: worldX + px, z: worldZ + pz, r: 1.7 * scale });
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    group.add(trunks, crowns);

    const lightCount = 4;
    const poleMat = new THREE.MeshStandardMaterial({ color: '#2f293d', metalness: 0.5, roughness: 0.5 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffd996' });
    const poles = new THREE.InstancedMesh(this.poleGeo, poleMat, lightCount);
    const bulbs = new THREE.InstancedMesh(this.lampGeo, bulbMat, lightCount);

    for (let i = 0; i < lightCount; i++) {
      const lx = -34 + i * 24;
      const lz = -size * 0.5 + roadW + 0.8;
      dummy.position.set(lx, 2.6, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, 5.2, lz - 0.35);
      dummy.updateMatrix();
      bulbs.setMatrixAt(i, dummy.matrix);
    }
    poles.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    group.add(poles, bulbs);

    return { group, buildingBoxes, propShadows, district };
  }

  buildHorizonChunk(cx, cz) {
    const size = WORLD_CONFIG.CHUNK_SIZE;
    const worldX = cx * size;
    const worldZ = cz * size;
    const seed = hash2D(cx, cz, WORLD_CONFIG.WORLD_SEED);
    const rand = createPRNG(seed);
    const district = getDistrict(cx, cz);

    const group = new THREE.Group();
    group.name = `horizon_${cx}_${cz}`;
    group.position.set(worldX, 0, worldZ);

    if (district === 'OCEAN') {
      const seaGeo = new THREE.PlaneGeometry(size, size);
      seaGeo.rotateX(-Math.PI / 2);
      const seaMat = new THREE.MeshBasicMaterial({ color: '#1b3f57' });
      const sea = new THREE.Mesh(seaGeo, seaMat);
      sea.position.y = -0.3;
      group.add(sea);
      if (isBridgeChunk(cx, cz)) {
        const bGeo = new THREE.BoxGeometry(size, 0.4, 16);
        const bMesh = new THREE.Mesh(bGeo, new THREE.MeshBasicMaterial({ color: '#475569' }));
        bMesh.position.set(0, 0.05, -size * 0.5 + 7);
        group.add(bMesh);
      }
      return group;
    }

    const baseGeo = new THREE.PlaneGeometry(size, size);
    baseGeo.rotateX(-Math.PI / 2);
    const baseMat = new THREE.MeshBasicMaterial({
      color:
        district === 'BEACH_STRIP' || district === 'OCEAN_BEACH' || district === 'WASHINGTON_BEACH'
          ? '#9e7d6c'
          : district === 'LEAF_LINKS'
            ? '#1f4d2e'
            : '#251934'
    });
    group.add(new THREE.Mesh(baseGeo, baseMat));

    const bCount = district === 'DOWNTOWN' ? 3 : 2;
    const silMat = new THREE.MeshLambertMaterial({
      color: district === 'DOWNTOWN' ? '#5e3561' : '#4a2e52'
    });

    for (let i = 0; i < bCount; i++) {
      const w = 22 + rand() * 14;
      const d = 22 + rand() * 14;
      const h = (district === 'DOWNTOWN' ? 24 : 10) + rand() * (district === 'DOWNTOWN' ? 34 : 14);
      const geo = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, silMat);
      mesh.position.set((rand() - 0.5) * 44, h * 0.5, (rand() - 0.5) * 44);
      group.add(mesh);
    }

    return group;
  }

  dispose() {
    this.palmTrunkGeo.dispose();
    this.palmCrownGeo.dispose();
    this.poleGeo.dispose();
    this.lampGeo.dispose();
    this.windowTex.dispose();
    this.roadTexX.dispose();
    this.roadTexZ.dispose();
    this.waterTex.dispose();
    this.sharedDetailMat.dispose();
    this.sharedGlassMat.dispose();
    this.roadMatXBasic.dispose();
    this.roadMatZBasic.dispose();
    this.waterMatMed.dispose();
    this.waterMatLow.dispose();
    this.roadShaderX.dispose();
    this.roadShaderZ.dispose();
    this.waterShaderHigh.dispose();
    for (const m of this.neonSignMats) {
      if (m.map) m.map.dispose();
      m.dispose();
    }
  }
}
