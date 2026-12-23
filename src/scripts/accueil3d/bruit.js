// Texture de relief répétable, calculée sur place : aucune image à télécharger.
import * as T from './trois.js';
export function hasard(g) { return () => { g |= 0; g = g + 0x6D2B79F5 | 0; let t = Math.imul(g ^ g >>> 15, 1 | g); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const alea = hasard(76), perm = new Uint8Array(512), grad = [];
for (let i = 0; i < 256; i++) { perm[i] = i; const a = alea() * 6.2832; grad.push([Math.cos(a), Math.sin(a)]); }
for (let i = 255; i > 0; i--) { const j = Math.floor(alea() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
const f = (t) => t * t * t * (t * (t * 6 - 15) + 10);
export function bruit(x, y, per) {
  const x0 = Math.floor(x), y0 = Math.floor(y), dx = x - x0, dy = y - y0, m = (v) => ((v % per) + per) % per;
  const g = (i, j, a, b) => { const v = grad[perm[perm[m(i) & 255] + (m(j) & 255)]]; return v[0] * a + v[1] * b; };
  const u = f(dx), v = f(dy);
  const a = g(x0, y0, dx, dy), b = g(x0 + 1, y0, dx - 1, dy), c = g(x0, y0 + 1, dx, dy - 1), d = g(x0 + 1, y0 + 1, dx - 1, dy - 1);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}
export function fbm(x, y, per, oct) { let s = 0, a = .5, p = per; for (let i = 0; i < oct; i++) { s += a * bruit(x * p, y * p, p); p *= 2; a *= .5; } return Math.min(1, Math.max(0, .5 + s * 1.05)); }
let tex;
export function texRelief() {
  if (tex) return tex;
  const n = 256, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4, u = x / n, v = y / n;
    d[i] = 255 * fbm(u, v, 4, 5);
    d[i + 1] = 255 * (1 - Math.abs(fbm(u + .37, v + .11, 5, 5) * 2 - 1));
    d[i + 2] = 255 * fbm(u + .7, v + .4, 16, 3);
    d[i + 3] = 255;
  }
  tex = new T.DataTexture(d, n, n, T.RGBAFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.magFilter = T.LinearFilter; tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  return tex;
}
