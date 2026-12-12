import * as THREE from 'three';
import { WORLD_CONFIG } from '../config/worldConfig.js';

export class SunsetAtmosphere {
  constructor(scene) {
    this.scene = scene;
    this.sunDir = new THREE.Vector3(
      WORLD_CONFIG.SUN_DIRECTION.x,
      WORLD_CONFIG.SUN_DIRECTION.y,
      WORLD_CONFIG.SUN_DIRECTION.z
    ).normalize();

    // Warm Vice City sunset horizon fog
    this.fogColor = new THREE.Color('#d95b72');
    scene.fog = new THREE.FogExp2(this.fogColor, WORLD_CONFIG.FOG_DENSITY);

    this.skyMesh = this._createSkyDome();
    scene.add(this.skyMesh);

    // Ambient hemisphere fill: warm magenta-pink sky, deep purple-indigo ground bounce
    this.hemiLight = new THREE.HemisphereLight('#ff9a76', '#25143b', 0.85);
    scene.add(this.hemiLight);

    // Tight directional sun light — ONLY casts real-time shadow around the player
    this.sunLight = new THREE.DirectionalLight('#ffb56b', 2.4);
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

  _createSkyDome() {
    const geo = new THREE.SphereGeometry(1400, 24, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uSunDir: { value: this.sunDir.clone() },
        uZenith: { value: new THREE.Color('#190d35') },
        uMidSky: { value: new THREE.Color('#7a2267') },
        uHorizon: { value: new THREE.Color('#ff7b54') },
        uSunGlow: { value: new THREE.Color('#ffe08a') }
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
        uniform vec3 uSunDir;
        uniform vec3 uZenith;
        uniform vec3 uMidSky;
        uniform vec3 uHorizon;
        uniform vec3 uSunGlow;
        varying vec3 vWorldDir;

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);

          vec3 col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.28, h));
          col = mix(col, uZenith, smoothstep(0.22, 0.82, h));

          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float halo = pow(sunDot, 10.0) * 0.55;
          float disc = smoothstep(0.9965, 0.9992, sunDot) * 2.2;
          col += uSunGlow * (halo + disc);

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return mesh;
  }

  /**
   * Moves sky dome and tight player-only directional shadow frustum to follow player.
   */
  update(playerPos) {
    this.skyMesh.position.set(playerPos.x, 0, playerPos.z);

    // Snap shadow camera to texel-friendly increments to reduce shimmer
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
