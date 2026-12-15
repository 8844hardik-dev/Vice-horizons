import * as THREE from 'three';
import { WORLD_CONFIG } from './worldConfig.js';

export class SunsetAtmosphere {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.quality = WORLD_CONFIG.DEFAULT_QUALITY;
    this.inClub = false;
    this._time = 0;

    this.isMobile =
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      ('ontouchstart' in window && window.innerWidth < 1024);

    this.sunDir = new THREE.Vector3(
      WORLD_CONFIG.SUN_DIRECTION.x,
      WORLD_CONFIG.SUN_DIRECTION.y,
      WORLD_CONFIG.SUN_DIRECTION.z
    ).normalize();

    this.fogColor = new THREE.Color('#e36d82');
    this.clubBgColor = new THREE.Color('#090414');
    scene.fog = new THREE.FogExp2(this.fogColor, WORLD_CONFIG.FOG_DENSITY);

    this.hemiLight = new THREE.HemisphereLight('#ffc0a8', '#523b73', 1.45);
    scene.add(this.hemiLight);

    this.skyMatShader = this._createSkyShaderMat();
    this.skyMatBasic = new THREE.MeshBasicMaterial({
      color: '#b84b7a',
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1400, 28, 18), this.skyMatShader);
    this.skyMesh.frustumCulled = false;
    scene.add(this.skyMesh);

    this.sunLight = new THREE.DirectionalLight('#ffc987', 3.1);
    this.sunLight.castShadow = true;
    const ext = WORLD_CONFIG.PLAYER_SHADOW_EXTENT;
    const shadowSize = this.isMobile ? WORLD_CONFIG.PLAYER_SHADOW_MAP_SIZE : 1024;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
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

    // Procedural Sunset PMREM Environment Map (gives HDRI reflections on .glb cars & metal!)
    this.envTarget = null;
    if (renderer) {
      this._buildSunsetEnvMap();
    }

    // Live CubeCamera reflections on PC HIGH mode
    this.cubeRT = !this.isMobile ? new THREE.WebGLCubeRenderTarget(128, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) : null;
    this.cubeCam = this.cubeRT ? new THREE.CubeCamera(0.5, 450, this.cubeRT) : null;
    this._cubeFrame = 0;
  }

  _buildSunsetEnvMap() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 16, 12), this.skyMatShader);
    envScene.add(dome);
    this.envTarget = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
  }

  _createSkyShaderMat() {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uClouds: { value: 1 },
        uSunDir: { value: this.sunDir.clone() },
        uZenith: { value: new THREE.Color('#2a1654') },
        uMidSky: { value: new THREE.Color('#d15586') },
        uHorizon: { value: new THREE.Color('#ff9c6e') },
        uSunGlow: { value: new THREE.Color('#fff0b3') }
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
        float fbm(vec2 p) {
          float v = 0.0;
          v += 0.55 * noise(p);
          v += 0.30 * noise(p * 2.1);
          v += 0.15 * noise(p * 4.3);
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);

          vec3 col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.26, h));
          col = mix(col, uZenith, smoothstep(0.20, 0.80, h));

          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float halo = pow(sunDot, 9.0) * 0.65;
          float disc = smoothstep(0.9965, 0.9993, sunDot) * 2.5;
          col += uSunGlow * (halo + disc);

          if (uClouds > 0.5 && dir.y > 0.02) {
            vec2 uv = dir.xz / (dir.y + 0.16) * 1.3 + vec2(uTime * 0.01, uTime * 0.004);
            float n = fbm(uv);
            float cloudMask = smoothstep(0.48, 0.80, n) * smoothstep(0.02, 0.18, dir.y) * 0.55;
            vec3 cloudShadow = vec3(0.42, 0.18, 0.45);
            vec3 cloudLit = mix(vec3(0.98, 0.52, 0.56), vec3(1.0, 0.86, 0.66), pow(sunDot, 2.5));
            vec3 cloudCol = mix(cloudShadow, cloudLit, smoothstep(0.45, 0.78, n));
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
      this.scene.environment = null;
    } else {
      this.skyMesh.material = this.skyMatShader;
      this.skyMatShader.uniforms.uClouds.value = quality === 'HIGH' ? 1.0 : 0.4;
      this.sunLight.castShadow = !this.inClub;
      if (!this.inClub && this.envTarget) {
        this.scene.environment = this.envTarget.texture;
        this.scene.environmentIntensity = quality === 'HIGH' ? 0.9 : 0.45;
      }
    }
  }

  setClubMode(inClub) {
    this.inClub = inClub;
    if (inClub) {
      this.sunLight.intensity = 0;
      this.sunLight.castShadow = false;
      this.hemiLight.intensity = 0.28;
      this.skyMesh.visible = false;
      this.scene.background = this.clubBgColor;
      this.scene.environment = null;
      this.scene.fog.density = 0;
    } else {
      this.sunLight.intensity = 3.1;
      this.sunLight.castShadow = this.quality !== 'LOW';
      this.hemiLight.intensity = 1.45;
      this.skyMesh.visible = true;
      this.scene.background = null;
      this.scene.fog.density = WORLD_CONFIG.FOG_DENSITY;
      if (this.quality !== 'LOW' && this.envTarget) {
        this.scene.environment = this.envTarget.texture;
        this.scene.environmentIntensity = this.quality === 'HIGH' ? 0.9 : 0.45;
      }
    }
  }

  update(playerPos, dt = 0.016, drivenVehiclePos = null) {
    this._time += dt;
    this.skyMatShader.uniforms.uTime.value = this._time;
    this.skyMesh.position.set(playerPos.x, 0, playerPos.z);

    if (this.inClub) return;

    // On PC HIGH mode, periodically update live CubeCamera environment reflection around player/car
    if (!this.isMobile && this.quality === 'HIGH' && this.cubeCam && this.cubeRT) {
      this._cubeFrame++;
      if (this._cubeFrame % 6 === 0) {
        const p = drivenVehiclePos || playerPos;
        this.cubeCam.position.set(p.x, p.y + 1.6, p.z);
        this.cubeCam.update(this.renderer, this.scene);
        this.scene.environment = this.cubeRT.texture;
      }
    }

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
