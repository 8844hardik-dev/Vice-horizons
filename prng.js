/**
 * Fast deterministic 32-bit PRNG (Mulberry32) and 2D coordinate hash
 * so every 100m x 100m chunk generates identically without storing a 4km map.
 */
export function hash2D(cx, cz, seed) {
  let h = (cx * 374761393 + cz * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

export function createPRNG(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function valueNoise2D(x, z, seed) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;

  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);

  const n00 = (hash2D(xi, zi, seed) & 0xffff) / 65535;
  const n10 = (hash2D(xi + 1, zi, seed) & 0xffff) / 65535;
  const n01 = (hash2D(xi, zi + 1, seed) & 0xffff) / 65535;
  const n11 = (hash2D(xi + 1, zi + 1, seed) & 0xffff) / 65535;

  const nx0 = n00 + u * (n10 - n00);
  const nx1 = n01 + u * (n11 - n01);
  return nx0 + v * (nx1 - nx0);
}
