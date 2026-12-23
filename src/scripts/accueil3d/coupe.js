// Tronçon de conduite en coupe, à faire tourner : k = 1 encrassé, k = 0 après curage.
import * as T from './trois.js';
import { fbm, texRelief } from './bruit.js';
export function creerCoupe(toile) {
  const rendu = new T.WebGLRenderer({ canvas: toile, antialias: true, alpha: true });
  rendu.toneMapping = T.NeutralToneMapping; rendu.toneMappingExposure = 1.05;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 50); cam.position.set(0, 1.1, 8.2); cam.lookAt(0, 0, 0);
  scene.environment = new T.PMREMGenerator(rendu).fromScene(new T.RoomEnvironment(), .04).texture; scene.environmentIntensity = .42;
  const cle = new T.DirectionalLight('#fff4ea', 1.7); cle.position.set(2, 6, 5); const contre = new T.DirectionalLight('#dfe9ff', .7); contre.position.set(-5, 1, 3);
  scene.add(cle, contre);
  const g = new T.Group(); g.rotation.set(.12, -1, 0); scene.add(g);
  const LG = 4.2, A0 = Math.PI * .52, A1 = Math.PI * 1.96, NA = 150, NZ = 110; // secteur conservé ; l'ouverture est devant, en haut

  /** Solide entre deux rayons sur le secteur : faces interne, externe, deux bouts et deux tranches. */
  const solide = (rayonInt, rayonExt, matiere, avecExterne) => {
    const geo = new T.BufferGeometry(), blocs = [], idx = []; let n = 0;
    const bloc = (nu, nv, pt) => { blocs.push({ nu, nv, pt, d: n }); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = n + i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } n += (nu + 1) * (nv + 1); };
    const ang = (i, m) => A0 + (A1 - A0) * i / m, zed = (j, m) => (j / m - .5) * LG;
    const pol = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
    bloc(NA, NZ, (i, j, k) => pol(ang(i, NA), rayonInt(ang(i, NA), zed(j, NZ), k), zed(j, NZ)));
    if (avecExterne) bloc(NA, 2, (i, j, k) => pol(ang(i, NA), rayonExt(), zed(j, 2)));
    for (const z of [-LG / 2, LG / 2]) bloc(NA, 5, (i, j, k) => { const a = ang(i, NA), r = rayonInt(a, z, k); return pol(a, r + (rayonExt() - r) * j / 5, z); });
    for (const a of [A0, A1]) bloc(NZ, 5, (i, j, k) => { const z = zed(i, NZ), r = rayonInt(a, z, k); return pol(a, r + (rayonExt() - r) * j / 5, z); });
    geo.setIndex(idx); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2), 2));
    const uv = geo.attributes.uv; for (const b of blocs) for (let i = 0; i <= b.nu; i++) for (let j = 0; j <= b.nv; j++) uv.setXY(b.d + i * (b.nv + 1) + j, i / b.nu * 3 * (b.nu === NA ? 1 : .8), j / b.nv * (b.nv > 5 ? 2.4 : .3));
    const maj = (k) => { const P = geo.attributes.position; for (const b of blocs) for (let i = 0; i <= b.nu; i++) for (let j = 0; j <= b.nv; j++) P.setXYZ(b.d + i * (b.nv + 1) + j, ...b.pt(i, j, k)); P.needsUpdate = true; geo.computeVertexNormals(); };
    maj(1); const m = new T.Mesh(geo, matiere); m.userData.maj = maj; g.add(m); return m;
  };
  const tuyau = solide(() => 1, () => 1.13, new T.MeshStandardMaterial({ color: '#F26A1B', roughness: .36, side: T.DoubleSide }), true);
  const mem = new Map(), epais = (a, z) => { const c = Math.round(a * 1e3) + '/' + Math.round(z * 1e3); let v = mem.get(c); if (v === undefined) { const n = fbm(a / 6.2832, z / LG + .5, 5, 5), bas = Math.max(0, -Math.sin(a)); v = .07 + .62 * n * n * (1 + .75 * bas) + .12 * bas; mem.set(c, v); } return v; };
  const relief = texRelief();
  const depot = solide((a, z, k) => 1.004 - Math.max(0, epais(a, z) * k - .09 * (1 - k)), () => 1.004, new T.MeshStandardMaterial({ color: '#4a3827', roughness: .5, bumpMap: relief, bumpScale: 4, side: T.DoubleSide }), false);
  const eauG = new T.PlaneGeometry(1.36, LG - .02, 1, 1); eauG.rotateX(-Math.PI / 2);
  const eau = new T.Mesh(eauG, new T.MeshStandardMaterial({ color: '#2f97c2', transparent: true, opacity: .6, roughness: .05, envMapIntensity: 1.8, bumpMap: relief.clone(), bumpScale: 1.6, side: T.DoubleSide })); eau.position.y = -.72; g.add(eau);
  eau.material.bumpMap.repeat.set(1, 2.4); eau.material.bumpMap.needsUpdate = true;
  let kk = -1;
  return {
    groupe: g,
    tailler(l, h, d) { rendu.setPixelRatio(d); rendu.setSize(l, h, false); cam.aspect = l / h; cam.position.setLength(l / h < 1.25 ? 9.6 : 8.4); cam.updateProjectionMatrix(); },
    dessiner(k, t) {
      if (Math.abs(k - kk) > .002) { depot.visible = k > .01; if (depot.visible) depot.userData.maj(k); kk = k; }
      eau.material.opacity = .8 * Math.min(1, Math.max(0, (.75 - k) * 2)); eau.visible = eau.material.opacity > .01; eau.material.bumpMap.offset.y = t * .22;
      rendu.render(scene, cam);
    },
  };
}
