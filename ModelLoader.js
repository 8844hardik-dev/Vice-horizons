import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const MODEL_FILES = {
  player: './player.glb',
  npc_male: './npc_male.glb',
  npc_female: './npc_female.glb',
  police_npc: './police_npc.glb',
  cheetah: './cheetah.glb',
  stinger: './stinger.glb',
  police: './police.glb',
  ferrari: './ferrari.glb'
};

class ModelLoaderService {
  constructor() {
    this.loader = new GLTFLoader();
    this.cache = new Map(); // key -> { scene, animations }
    this.loaded = false;
  }

  async preloadAll() {
    if (this.loaded) return;
    this.loaded = true;
    const entries = Object.entries(MODEL_FILES);
    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const res = await fetch(url, { method: 'HEAD' });
          if (!res.ok) return;
          const gltf = await this.loader.loadAsync(url);
          if (gltf && gltf.scene) {
            this.cache.set(key, {
              scene: gltf.scene,
              animations: gltf.animations || []
            });
          }
        } catch {
          // Silently skip missing or invalid .glb; procedural fallback stays active
        }
      })
    );
  }

  has(key) {
    return this.cache.has(key);
  }

  instantiateVehicle(type, colorHex) {
    const keyMap = {
      CHEETAH: this.has('cheetah') ? 'cheetah' : this.has('ferrari') ? 'ferrari' : null,
      STINGER: this.has('stinger') ? 'stinger' : this.has('ferrari') ? 'ferrari' : null,
      FERRARI: this.has('ferrari') ? 'ferrari' : this.has('cheetah') ? 'cheetah' : null,
      POLICE: this.has('police') ? 'police' : null
    };
    const key = keyMap[type];
    if (!key) return null;

    const entry = this.cache.get(key);
    const clone = entry.scene.clone(true);

    // Normalize scale to ~4.4m length and align wheels to y = 0
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.x, size.z, 0.01);
    const scale = 4.4 / maxDim;
    clone.scale.multiplyScalar(scale);

    // If model is oriented sideways (width > length), rotate 90 deg so forward is +Z
    if (size.x > size.z * 1.15) {
      clone.rotation.y = Math.PI * 0.5;
    }

    clone.updateMatrixWorld(true);
    const box2 = new THREE.Box3().setFromObject(clone);
    const center = new THREE.Vector3();
    box2.getCenter(center);
    clone.position.x -= center.x;
    clone.position.z -= center.z;
    clone.position.y -= box2.min.y;

    clone.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = false;
      obj.receiveShadow = true;
      if (obj.material) {
        obj.material = obj.material.clone();
        if (type !== 'POLICE' && !obj.material.map && obj.material.color) {
          const c = obj.material.color;
          const isNeutral = Math.abs(c.r - c.g) < 0.08 && Math.abs(c.g - c.b) < 0.08 && c.r > 0.35;
          if (isNeutral) {
            obj.material.color.set(colorHex);
          }
        }
        if ('roughness' in obj.material) obj.material.roughness = Math.min(obj.material.roughness, 0.25);
        if ('metalness' in obj.material) obj.material.metalness = Math.max(obj.material.metalness, 0.55);
      }
    });

    const group = new THREE.Group();
    group.add(clone);
    return {
      group,
      wheels: [],
      tailMat: null,
      sirenRed: null,
      sirenBlue: null
    };
  }

  instantiateCharacter(key, castShadow = false) {
    if (!this.has(key)) return null;
    const entry = this.cache.get(key);
    const clone = SkeletonUtils.clone(entry.scene);

    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);
    const scale = 1.78 / Math.max(size.y, 0.01);
    clone.scale.multiplyScalar(scale);

    clone.updateMatrixWorld(true);
    const box2 = new THREE.Box3().setFromObject(clone);
    const center = new THREE.Vector3();
    box2.getCenter(center);
    clone.position.x -= center.x;
    clone.position.z -= center.z;
    clone.position.y -= box2.min.y;

    const bones = {};
    clone.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = castShadow;
        obj.receiveShadow = true;
      }
      if (obj.isBone) {
        const n = obj.name.toLowerCase();
        if (!bones.leftLeg && (n.includes('leftupleg') || n.includes('thigh_l') || n.includes('l_thigh'))) bones.leftLeg = obj;
        if (!bones.rightLeg && (n.includes('rightupleg') || n.includes('thigh_r') || n.includes('r_thigh'))) bones.rightLeg = obj;
        if (!bones.leftArm && (n.includes('leftarm') || n.includes('upperarm_l') || n.includes('l_upperarm'))) bones.leftArm = obj;
        if (!bones.rightArm && (n.includes('rightarm') || n.includes('upperarm_r') || n.includes('r_upperarm'))) bones.rightArm = obj;
      }
    });

    let mixer = null;
    let idleAction = null;
    let walkAction = null;
    let runAction = null;

    if (entry.animations.length > 0) {
      mixer = new THREE.AnimationMixer(clone);
      for (const clip of entry.animations) {
        const name = clip.name.toLowerCase();
        const act = mixer.clipAction(clip);
        if (!walkAction && name.includes('walk')) walkAction = act;
        else if (!runAction && name.includes('run')) runAction = act;
        else if (!idleAction && name.includes('idle')) idleAction = act;
      }
      if (!walkAction && entry.animations[0]) walkAction = mixer.clipAction(entry.animations[0]);
      if (idleAction) idleAction.play();
      else if (walkAction) walkAction.play();
    }

    const root = new THREE.Group();
    root.add(clone);

    return {
      root,
      glbCtrl: {
        mixer,
        idleAction,
        walkAction,
        runAction,
        bones,
        phase: Math.random() * Math.PI * 2,
        activeClip: idleAction || walkAction || null
      }
    };
  }

  updateCharacter(glbCtrl, dt, speed, sprinting, inWater = false) {
    if (!glbCtrl) return;
    const modelChild = glbCtrl.mixer ? glbCtrl.mixer.getRoot() : null;
    if (modelChild) {
      modelChild.rotation.x = THREE.MathUtils.lerp(modelChild.rotation.x, inWater ? (speed > 0.3 ? 1.05 : 0.25) : 0, Math.min(1, dt * 8));
    }
    if (glbCtrl.mixer) {
      let target = glbCtrl.idleAction || glbCtrl.walkAction;
      if (speed > 0.35) {
        target = sprinting && glbCtrl.runAction ? glbCtrl.runAction : glbCtrl.walkAction || target;
      }
      if (target && target !== glbCtrl.activeClip) {
        if (glbCtrl.activeClip) glbCtrl.activeClip.fadeOut(0.15);
        target.reset().fadeIn(0.15).play();
        glbCtrl.activeClip = target;
      }
      const timeScale = speed > 0.35 ? (sprinting ? 1.35 : 1.0) : glbCtrl.idleAction ? 1.0 : 0.0;
      glbCtrl.mixer.update(dt * timeScale);
      return;
    }

    // Procedural bone fallback for rigged .glb without embedded animation clips
    const { bones } = glbCtrl;
    if (inWater) {
      glbCtrl.phase += dt * (speed > 0.35 ? 8.5 : 3.2);
      const s = Math.sin(glbCtrl.phase);
      if (bones.leftLeg) bones.leftLeg.rotation.x = s * 0.45;
      if (bones.rightLeg) bones.rightLeg.rotation.x = -s * 0.45;
      if (bones.leftArm) bones.leftArm.rotation.x = -1.6 + s * 0.95;
      if (bones.rightArm) bones.rightArm.rotation.x = -1.6 - s * 0.95;
      return;
    }
    if (speed > 0.35) {
      glbCtrl.phase += dt * (sprinting ? 12 : 8.5);
      const s = Math.sin(glbCtrl.phase) * (sprinting ? 0.65 : 0.45);
      if (bones.leftLeg) bones.leftLeg.rotation.x = s;
      if (bones.rightLeg) bones.rightLeg.rotation.x = -s;
      if (bones.leftArm) bones.leftArm.rotation.x = -s * 0.75;
      if (bones.rightArm) bones.rightArm.rotation.x = s * 0.75;
    } else {
      const damp = Math.min(1, dt * 10);
      if (bones.leftLeg) bones.leftLeg.rotation.x = THREE.MathUtils.lerp(bones.leftLeg.rotation.x, 0, damp);
      if (bones.rightLeg) bones.rightLeg.rotation.x = THREE.MathUtils.lerp(bones.rightLeg.rotation.x, 0, damp);
      if (bones.leftArm) bones.leftArm.rotation.x = THREE.MathUtils.lerp(bones.leftArm.rotation.x, 0, damp);
      if (bones.rightArm) bones.rightArm.rotation.x = THREE.MathUtils.lerp(bones.rightArm.rotation.x, 0, damp);
    }
  }
}

export const modelLoader = new ModelLoaderService();
