/**
 * Recursively disposes Three.js geometries, materials, and textures
 * on an unloaded chunk or entity group to prevent GPU/RAM leaks.
 */
const TEXTURE_KEYS = [
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'emissiveMap',
  'envMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap'
];

export function disposeMaterial(material) {
  if (!material) return;
  for (const key of TEXTURE_KEYS) {
    const tex = material[key];
    if (tex && typeof tex.dispose === 'function') {
      tex.dispose();
    }
  }
  if (typeof material.dispose === 'function') {
    material.dispose();
  }
}

export function disposeObject3D(root) {
  if (!root) return;

  root.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      obj.geometry.dispose();
    }
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        for (const mat of obj.material) {
          disposeMaterial(mat);
        }
      } else {
        disposeMaterial(obj.material);
      }
    }
  });

  if (root.parent) {
    root.parent.remove(root);
  }
}
