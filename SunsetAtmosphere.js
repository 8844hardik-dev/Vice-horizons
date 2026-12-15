import * as THREE from 'three';
import { WORLD_CONFIG } from './worldConfig.js';

export class SunsetAtmosphere {
  constructor(scene) {
    this.scene = scene;
    this.quality = WORLD_CONFIG.DEFAULT_QUALITY;
    this.inClub = false;
    this._time = 0;

    this.sunDir = new THREE.Vector3(
      WORLD_CONFIG.SUN_DIRECTION.x,
      WORLD_CONFIG.SUN_DIRECTION.y,
      WORLD_CONFIG.SUN_DIRECTION.z
    ).normalize();

    // Warm Vice City sunset horizon fog
    this.fogColor = new THREE.Color('#e36d82');
    this.clubBgColor = new THREE.Color('#090414');
    scene.fog = new THREE.FogExp2(this.fogColor, WORLD_CONFIG.FOG_DENSITY);

    // Brighter ambient hemisphere fill for crisp roads and buildings
    this.hemiLight = new THREE.HemisphereLight('#ffc0a8', '#523b73', 1.4);
    scene.add(this.hemiLight);

    this.skyMatShader = this._createSkyShaderMat();
    this.skyMatBasic = new THREE.MeshBasicMaterial({
      color: '#b84b7a',
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 16), this.skyMatShader);
    this.skyMesh.frustumCulled = false;
    scene.add(this.skyMesh);

    // Tight directional sun light — ONLY casts real-time shadow around the player
    this.sunLight = new THREE.DirectionalLight('#ffc987', 3.0);
    this.sunLight.castShadow = true;
    const ext = WORLD_CONFIG.PLAYER_SHADOW_EXTENT;
    this.sunLight.shadow.mapSize.set(
      WORLD_CONFIG.PLAYER_SHADOW_MAP_SIZE,
      WORLD_CONFIG.PLAYER_SHADOW_MAP_SIZE
    );
    this.sunLight.shadow.camera.left = -ext;
    this.sunLight.shadow.camera.right = ext;
    this.sunLight.shadow.camera.top = ext;
    this.sunLight.shadow.camera.bottom = -ext;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 90;
    this.sunLight.shadow.bias = -0.0012;

    this.sunTarget = new THREE.Object3D();
    scene.add(this.sunTarget);
    this.sunLight.target = this.sunTarget;
    scene.add(this.sunLight);
  }

  _createSkyShaderMat() {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uClouds: { value: 0 },
        uSunDir: { value: this.sunDir.clone() },
        uZenith: { value: new THREE.Color('#1f0f44') },
        uMidSky: { value: new THREE.Color('#9c2c77') },
        uHorizon: { value: new THREE.Color('#ff8e62') },
        uSunGlow: { value: new THREE.Color('#ffe599') }
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uClouds;
        uniform vec3 uSunDir;
        uniform vec3 uZenith;
        uniform vec3 uMidSky;
        uniform vec3 uHorizon;
        uniform vec3 uSunGlow;
        varying vec3 vWorldDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);

          vec3 col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.28, h));
          col = mix(col, uZenith, smoothstep(0.22, 0.82, h));

          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float halo = pow(sunDot, 10.0) * 0.55;
          float disc = smoothstep(0.9965, 0.9992, sunDot) * 2.2;
          col += uSunGlow * (halo + disc);

          if (uClouds > 0.5 && dir.y > 0.03) {
            vec2 uv = dir.xz / (dir.y + 0.18) * 1.4 + vec2(uTime * 0.012, uTime * 0.005);
            float n = noise(uv) * 0.6 + noise(uv * 2.3) * 0.4;
            float cloudMask = smoothstep(0.54, 0.82, n) * smoothstep(0.03, 0.22, dir.y) * 0.42;
            vec3 cloudCol = mix(vec3(0.98, 0.48, 0.56), vec3(1.0, 0.82, 0.64), pow(sunDot, 3.0));
            col = mix(col, cloudCol, cloudMask);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
  }

  setQuality(quality) {
    this.quality = quality;
    if (quality === 'LOW') {
      this.skyMesh.material = this.skyMatBasic;
      this.sunLight.castShadow = false;
    } else {
      this.skyMesh.material = this.skyMatShader;
      this.skyMatShader.uniforms.uClouds.value = quality === 'HIGH' ? 1.0 : 0.0;
      this.sunLight.castShadow = !this.inClub;
    }
  }

  setClubMode(inClub) {
    this.inClub = inClub;
    if (inClub) {
      // Kill outdoor sun & sky reflections inside Club Malibu
      this.sunLight.intensity = 0;
      this.sunLight.castShadow = false;
      this.hemiLight.intensity = 0.28;
      this.skyMesh.visible = false;
      this.scene.background = this.clubBgColor;
      this.scene.fog.density = 0;
    } else {
      this.sunLight.intensity = 3.0;
      this.sunLight.castShadow = this.quality !== 'LOW';
      this.hemiLight.intensity = 1.4;
      this.skyMesh.visible = true;
      this.scene.background = null;
      this.scene.fog.density = WORLD_CONFIG.FOG_DENSITY;
    }
  }

  update(playerPos, dt = 0.016) {
    this._time += dt;
    this.skyMatShader.uniforms.uTime.value = this._time;
    this.skyMesh.position.set(playerPos.x, 0, playerPos.z);

    if (this.inClub) return;

    const snap = 0.5;
    const tx = Math.round(playerPos.x / snap) * snap;
    const tz = Math.round(playerPos.z / snap) * snap;

    this.sunTarget.position.set(tx, 0, tz);
    this.sunLight.position.set(
      tx + this.sunDir.x * 42,
      this.sunDir.y * 42,
      tz + this.sunDir.z * 42
    );
  }
}
