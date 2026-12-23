// Scène principale : la descente dans la canalisation, pilotée par le défilement (p de 0 à 1).
import * as T from './trois.js';
import { texRelief, hasard } from './bruit.js';

const LONG = 62, BOUCHON = 30, ORANGE = '#F26A1B';
const borne = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const doux = (x) => x * x * (3 - 2 * x);
/** Valeur interpolée entre des repères [progression, valeur]. */
const cle = (p, k) => {
  if (p <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (p <= k[i][0]) { const [a, va] = k[i - 1], [b, vb] = k[i]; return va + (vb - va) * doux((p - a) / (b - a)); }
  return k[k.length - 1][1];
};

export function creerTunnel(toile, { mobile }) {
  const rendu = new T.WebGLRenderer({ canvas: toile, antialias: mobile, powerPreference: 'high-performance' });
  rendu.toneMapping = T.NeutralToneMapping; rendu.toneMappingExposure = 1.15;
  const scene = new T.Scene(); scene.background = new T.Color('#050506'); scene.fog = new T.FogExp2('#050506', .045);
  const pm = new T.PMREMGenerator(rendu); scene.environment = pm.fromScene(new T.RoomEnvironment(), .04).texture; scene.environmentIntensity = .1;
  const env = scene.environment, cam = new T.PerspectiveCamera(62, 1, .05, 90);
  const relief = texRelief();
  const u = { uTex: { value: relief }, uFront: { value: 0 }, uOr: { value: new T.Color(ORANGE) }, uT: { value: 0 }, uVague: { value: 60 }, uNiv: { value: -.7 }, uClair: { value: 0 }, uMousse: { value: 0 } };

  /* ---- Tracé de la conduite et repère local ---- */
  const courbe = new T.CatmullRomCurve3([[0, 0, 0], [0, 0, -10], [.6, 0, -20], [.9, -.1, -31], [-.8, -.3, -41], [-3, -.4, -51], [-4.4, -.4, -63]].map((v) => new T.Vector3(...v)), false, 'centripetal');
  const N = 520, reperes = [], Y = new T.Vector3(0, 1, 0);
  courbe.arcLengthDivisions = 800;
  for (let i = 0; i <= N; i++) {
    const c = courbe.getPointAt(i / N), t = courbe.getTangentAt(i / N), x = new T.Vector3().crossVectors(t, Y).normalize(), y = new T.Vector3().crossVectors(x, t);
    reperes.push({ c, t, x, y });
  }
  const tmp = { c: new T.Vector3(), t: new T.Vector3(), x: new T.Vector3(), y: new T.Vector3() };
  const repere = (s, r = tmp) => {
    const f = borne(s / LONG, 0, .99999) * N, i = Math.floor(f), a = reperes[i], b = reperes[i + 1];
    for (const k of ['c', 't', 'x', 'y']) r[k].lerpVectors(a[k], b[k], f - i);
    return r;
  };
  const place = (s, lat, haut, v) => { const r = repere(s); return v.copy(r.c).addScaledVector(r.x, lat).addScaledVector(r.y, haut); };

  const grille = (nu, nv, remplir) => { // nappe indexée
    const g = new T.BufferGeometry(), idx = [];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    g.setIndex(idx); remplir(g, (nu + 1) * (nv + 1)); return g;
  };
  const inject = (m, sommet, frag) => { m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); for (const [a, b] of sommet) sh.vertexShader = sh.vertexShader.replace(a, b); for (const [a, b] of frag) sh.fragmentShader = sh.fragmentShader.replace(a, b); }; return m; };

  /* ---- Paroi : encrassée devant le front de nettoyage, orange derrière ---- */
  const nv = mobile ? 64 : 96, nu = mobile ? 420 : N;
  const paroiG = grille(nu, nv, (g, n) => {
    const p = new Float32Array(n * 3), no = new Float32Array(n * 3), q = new Float32Array(n * 2); let k = 0;
    for (let i = 0; i <= nu; i++) { const s = i / nu * LONG, r = repere(s); for (let j = 0; j <= nv; j++, k++) {
      const a = j / nv * Math.PI * 2 - Math.PI / 2, c = Math.cos(a), d = Math.sin(a);
      for (let m = 0; m < 3; m++) { const w = ['x', 'y', 'z'][m], dir = r.x[w] * c + r.y[w] * d; p[k * 3 + m] = r.c[w] + dir; no[k * 3 + m] = -dir; }
      q[k * 2] = s; q[k * 2 + 1] = j / nv;
    } }
    g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(no, 3)); g.setAttribute('aS', new T.BufferAttribute(q, 2));
  });
  const COMMUN = `
    uniform sampler2D uTex; uniform float uFront; uniform vec3 uOr; varying vec2 vS;
    float sale(vec2 q){ float n=texture2D(uTex,vec2(q.x*.16,q.y*2.)).r; return smoothstep(-.45,.45,q.x-uFront+(n-.5)*3.4); }
    float bosses(vec2 q){ return texture2D(uTex,vec2(q.x/6.283,q.y)).r*.75+texture2D(uTex,vec2(q.x/3.1415,q.y*2.)).r*.25; }
    float joint(vec2 q){ return smoothstep(.075,.03,abs(fract(q.x/4.)-.5)*4.); }`;
  const paroi = new T.Mesh(paroiG, inject(new T.MeshStandardMaterial({ side: T.DoubleSide }), [
    ['#include <common>', '#include <common>\nattribute vec2 aS;' + COMMUN],
    ['#include <begin_vertex>', `vec3 transformed=position; vS=aS; { float bas=smoothstep(.3,-1.,-cos(aS.y*6.2832)); float b=bosses(aS);
      transformed+=normal*sale(aS)*(.02+.42*b*b*(.75+.6*bas)); }`],
  ], [
    ['#include <common>', '#include <common>' + COMMUN + `
      float haut(vec2 q){ float d=sale(q), g=texture2D(uTex,vec2(q.x/1.0472,q.y*6.)).b, h=texture2D(uTex,vec2(q.x/.5236,q.y*12.)).g;
        return d*(.55*pow(bosses(q),2.)+.026*g+.006*h)+(1.-d)*(.0025*g-.035*joint(q)); }`],
    ['#include <map_fragment>', `float D=sale(vS), B=bosses(vS), G=texture2D(uTex,vec2(vS.x/1.0472,vS.y*6.)).b, F=texture2D(uTex,vec2(vS.x/2.0944,vS.y*3.)).g;
      vec3 crasse=mix(vec3(.03,.021,.014),vec3(.19,.125,.07),smoothstep(.32,.7,B)); crasse=mix(crasse,vec3(.42,.33,.2),smoothstep(.55,.75,B)*smoothstep(.35,.7,G)*.7);
      vec3 propre=uOr*(.86+.2*G)*(1.-.75*joint(vS));
      diffuseColor.rgb=mix(propre,crasse,D);`],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.26+.14*G,.24+.4*G,D);'],
    ['#include <emissivemap_fragment>', 'totalEmissiveRadiance+=uOr*(1.-D)*(1.-.85*joint(vS))*(.2+.1*G);'],
    ['#include <normal_fragment_maps>', `{ vec2 dx=dFdx(vS),dy=dFdy(vS); float h0=haut(vS); vec2 dh=vec2(haut(vS+dx)-h0,haut(vS+dy)-h0);
      vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx); float det=dot(sx,r1);
      normal=normalize(abs(det)*normal-sign(det)*(dh.x*r1+dh.y*r2)); }`],
  ]));
  paroi.frustumCulled = false; scene.add(paroi);

  /* ---- Eau : filet en aval, retenue derrière le bouchon, puis l'écoulement repart ---- */
  const wu = mobile ? 260 : 420, wv = 14;
  const eauG = grille(wu, wv, (g, n) => {
    const A = { position: 3, normal: 3, aCote: 3, aS: 2 }, t = {}; for (const k in A) t[k] = new Float32Array(n * A[k]); let k = 0;
    for (let i = 0; i <= wu; i++) { const s = i / wu * LONG, r = repere(s); for (let j = 0; j <= wv; j++, k++) { r.c.toArray(t.position, k * 3); r.y.toArray(t.normal, k * 3); r.x.toArray(t.aCote, k * 3); t.aS[k * 2] = s; t.aS[k * 2 + 1] = j / wv * 2 - 1; } }
    for (const k in A) g.setAttribute(k, new T.BufferAttribute(t[k], A[k]));
  });
  const eau = new T.Mesh(eauG, inject(new T.MeshStandardMaterial({ transparent: true, side: T.DoubleSide, roughness: .2, envMap: env, envMapIntensity: .1, depthWrite: false }), [
    ['#include <common>', `#include <common>
      attribute vec2 aS; attribute vec3 aCote; uniform float uVague,uNiv,uT; uniform sampler2D uTex; varying vec2 vW; varying vec3 vCo,vTa; varying float vPasse;`],
    ['#include <begin_vertex>', `float s=aS.x, l0=mix(-.9,-.12,smoothstep(${BOUCHON - .4},${BOUCHON + .4},s)); vPasse=smoothstep(uVague-1.6,uVague+.6,s);
      float onde=(texture2D(uTex,vec2(s*.09+uT*.22,aS.y*.12)).r-.5)*.16; float niv=mix(l0,uNiv+onde,vPasse)+.16*exp(-pow((s-uVague)*.8,2.));
      float lar=sqrt(max(.0,1.-niv*niv))*.995; vec3 transformed=position+normal*niv+aCote*aS.y*lar; vW=vec2(s,aS.y*lar);
      vCo=normalize(normalMatrix*aCote); vTa=normalize(normalMatrix*cross(normal,aCote));`],
  ], [
    ['#include <common>', `#include <common>
      uniform sampler2D uTex; uniform float uT,uClair,uMousse; varying vec2 vW; varying vec3 vCo,vTa; varying float vPasse;
      float vagues(vec2 q){ return texture2D(uTex,vec2(q.x*.14+uT*.55,q.y*.35)).r*.6+texture2D(uTex,vec2(q.x*.37+uT*.9,q.y*.8+.3)).b*.4; }`],
    ['#include <map_fragment>', `float mo=texture2D(uTex,vec2(vW.x*.3+uT*.8,vW.y*.55)).g*texture2D(uTex,vec2(vW.x*.8+uT*1.1,vW.y*1.3)).b*2.;
      mo=smoothstep(.72,1.15,mo)*.75*uMousse*vPasse; diffuseColor.rgb=mix(mix(vec3(.075,.05,.03),vec3(.03,.2,.27),uClair),vec3(.8,.86,.9),mo); diffuseColor.a=mix(mix(.93,.5,uClair),.95,mo);`],
    ['#include <normal_fragment_maps>', `{ float e=.03,h0=vagues(vW),hx=vagues(vW+vec2(e,0.))-h0,hy=vagues(vW+vec2(0.,e))-h0; float a=mix(.7,mix(1.1,.55,uClair),vPasse);
      normal=normalize(normal+a*(hx*vTa+hy*vCo)*2.); }`],
  ]));
  eau.frustumCulled = false; eau.renderOrder = 2; scene.add(eau);

  /* ---- Lumière au bout du réseau ---- */
  const halo = (couleur, taille, force) => new T.Mesh(new T.PlaneGeometry(taille, taille), new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { c: { value: new T.Color(couleur) }, f: { value: force } },
    vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 v; uniform vec3 c; uniform float f; void main(){ float d=max(0.,1.-length(v)); gl_FragColor=vec4(c*f*d*d*d,1.); }' }));
  const sortie = new T.Mesh(new T.CircleGeometry(1.3, 48), new T.MeshBasicMaterial({ color: '#ffb27a', fog: false })); scene.add(sortie);
  const lueur = halo('#ff7a26', 5.5, 0); scene.add(lueur);
  const lFond = new T.PointLight('#ff8a3c', 0, 0, 1.25), lampe = new T.PointLight('#ffedd2', 0, 0, 1.1), lJet = new T.PointLight('#cfe6ff', 0, 9, 1.4);
  scene.add(lFond, lampe, lJet);

  /* ---- Bouchon : amas de graisse et de lingettes ---- */
  const al = hasard(27), nb = mobile ? 150 : 230;
  const motte = new T.SphereGeometry(1, mobile ? 20 : 30, mobile ? 14 : 20), mp = motte.attributes.position, v3 = new T.Vector3();
  for (let i = 0; i < mp.count; i++) { v3.fromBufferAttribute(mp, i); const n = Math.sin(v3.x * 4.1 + 1) * Math.sin(v3.y * 5.3) * Math.sin(v3.z * 4.7 + 2) * .17 + Math.sin(v3.x * 11 + v3.y * 9) * Math.sin(v3.z * 12) * .08; v3.multiplyScalar(1 + n); mp.setXYZ(i, v3.x, v3.y, v3.z); }
  motte.computeVertexNormals();
  const amas = new T.InstancedMesh(motte, new T.MeshStandardMaterial({ roughness: .58, bumpMap: relief, bumpScale: 9 }), nb);
  const lingG = new T.PlaneGeometry(1, 1, 16, 16), lp = lingG.attributes.position;
  for (let i = 0; i < lp.count; i++) { const x = lp.getX(i), y = lp.getY(i); lp.setXYZ(i, x + .09 * Math.sin(y * 9), y * .62 + .07 * Math.sin(x * 11), .16 * Math.sin(x * 8 + y * 5) + .1 * Math.sin(y * 13 - x * 4)); }
  lingG.computeVertexNormals();
  const nl = 11, linges = new T.InstancedMesh(lingG, new T.MeshStandardMaterial({ color: '#6f6350', roughness: .6, side: T.DoubleSide }), nl);
  amas.frustumCulled = linges.frustumCulled = false; scene.add(amas, linges);
  const mottes = [], teintes = ['#3d3024', '#574731', '#75634a', '#968467', '#b8a98a', '#2a2119'];
  for (let i = 0; i < nb + nl; i++) {
    const linge = i >= nb, a = al() * 6.283, r = Math.sqrt(al()) * .93, t = linge ? .3 + al() * .22 : .13 + al() * .2;
    mottes.push({ lat: Math.cos(a) * r, h: Math.sin(a) * r, s: (al() - .5) * 1.5 - (linge ? .62 : 0), t, r, ax: new T.Vector3(al() - .5, al() - .5, al() - .5).normalize(), rot: al() * 6.28, v: 9 + al() * 12, ret: al() * .3, tour: 4 + al() * 9 });
    if (!linge) amas.setColorAt(i, new T.Color(teintes[Math.floor(al() * teintes.length)]));
  }
  const O = new T.Object3D();
  const poserBouchon = (b) => {
    amas.visible = linges.visible = b < 1;
    if (b >= 1) return;
    mottes.forEach((m, i) => {
      const k = borne((b - m.ret - m.r * .18) / .52), e = k * k * .35 + k * .65;
      const lat = m.lat * (1 - .15 * k) + Math.sign(m.lat || 1) * .1 * Math.sin(k * 3.14), h = m.h + (-.78 - m.h) * doux(borne(k * 1.5));
      place(BOUCHON + m.s - m.v * e, lat, h, O.position);
      O.quaternion.setFromAxisAngle(m.ax, m.rot + m.tour * k); O.scale.setScalar(Math.max(.0001, m.t * (1 - .5 * doux(borne(k * 3))) * (1 - doux(borne((k - .28) / .42)))));
      O.updateMatrix(); if (i < nb) amas.setMatrixAt(i, O.matrix); else linges.setMatrixAt(i - nb, O.matrix);
    });
    amas.instanceMatrix.needsUpdate = linges.instanceMatrix.needsUpdate = true;
  };

  /* ---- Buse haute pression, flexible et jets ---- */
  const buse = new T.Group(), tete = new T.Group(); buse.add(tete); scene.add(buse);
  const acier = new T.MeshStandardMaterial({ color: '#c9ced6', metalness: 1, roughness: .22, envMap: env, envMapIntensity: 1.3 });
  const corps = new T.Mesh(new T.LatheGeometry([[0, .34], [.045, .335], [.085, .3], [.125, .22], [.15, .12], [.155, .02], [.14, 0], [.14, -.04], [.16, -.06], [.16, -.2], [.13, -.24], [.1, -.27], [.1, -.4], [.075, -.42]].map((v) => new T.Vector2(...v)), 48), acier);
  corps.rotation.x = -Math.PI / 2; tete.add(corps); // axe de la buse = -z, le sens d'avancement
  const bague = new T.Mesh(new T.TorusGeometry(.15, .016, 12, 48), new T.MeshStandardMaterial({ color: ORANGE, roughness: .3, envMap: env, envMapIntensity: .5 })); bague.position.z = .02; tete.add(bague);
  const jetM = (coul, force) => new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uT: u.uT, uTex: u.uTex, c: { value: new T.Color(coul) }, f: { value: force } },
    vertexShader: 'varying vec2 v; varying float b; void main(){ v=uv; vec4 m=modelViewMatrix*vec4(position,1.); b=abs(dot(normalize(normalMatrix*normal),normalize(-m.xyz))); gl_Position=projectionMatrix*m; }',
    fragmentShader: 'varying vec2 v; varying float b; uniform sampler2D uTex; uniform float uT,f; uniform vec3 c; void main(){ float l=1.-v.y; float n=texture2D(uTex,vec2(v.x*2.,l*.7-uT*3.2)).b*.7+texture2D(uTex,vec2(v.x*4.,l*1.6-uT*5.)).g*.5; float a=f*pow(b,1.4)*smoothstep(.1,.85,n)*mix(1.6,.25,l)*smoothstep(.95,.45,l); gl_FragColor=vec4(c*a,1.); }' });
  const jets = new T.Group(); tete.add(jets);
  const jG = new T.CylinderGeometry(.01, .062, 1.35, 14, 1, true); jG.translate(0, -.675, 0);
  const jMat = jetM('#cfe8ff', 1.25);
  for (let i = 0; i < 8; i++) { const j = new T.Mesh(jG, jMat), a = i / 8 * 6.283, d = new T.Vector3(Math.cos(a) * .6, Math.sin(a) * .6, .8).normalize(); j.position.set(Math.cos(a) * .12, Math.sin(a) * .12, .2); j.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), d); jets.add(j); }
  const avG = new T.CylinderGeometry(.015, .3, 1.5, 24, 1, true); avG.translate(0, -.75, 0);
  const avant = new T.Mesh(avG, jetM('#e6f3ff', 1.1)); avant.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), new T.Vector3(0, 0, -1)); avant.position.z = -.32; tete.add(avant);
  const eclat = halo('#bfe0ff', 1.5, 0); scene.add(eclat);

  const np = mobile ? 700 : 2200, gp = new T.BufferGeometry(), graine = new Float32Array(np * 4); for (let i = 0; i < np * 4; i++) graine[i] = al();
  gp.setAttribute('position', new T.BufferAttribute(new Float32Array(np * 3), 3)); gp.setAttribute('g', new T.BufferAttribute(graine, 4));
  const embruns = new T.Points(gp, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uT: u.uT, f: { value: 0 }, px: { value: 1 }, av: { value: 0 } },
    vertexShader: `attribute vec4 g; uniform float uT,px,av; varying float a; void main(){ float l=fract(uT*(.9+g.y*.9)+g.x), an=g.z*6.2832; vec3 p;
      if(g.w<av){ float r=.25+g.y*.6; p=vec3(cos(an)*r*(.3+l),sin(an)*r*(.3+l),-1.5+l*(3.+3.*g.x)); p.y-=l*l*.7; }
      else { float k=min(1.,l*3.), r=mix(.14,.9,k); p=vec3(cos(an)*r,sin(an)*r,.2+k*1.05+max(0.,l-.33)*(1.2+2.*g.w)); float c=max(0.,l-.33); p.xy*=1.-c*.55*g.y; p.y-=c*c*1.2; }
      vec4 m=modelViewMatrix*vec4(p,1.); float d=-m.z; a=(1.-l)*smoothstep(.35,1.1,d); gl_PointSize=min(px*(.008+.02*g.y*g.y)/max(.1,d),px*.03); gl_Position=projectionMatrix*m; }`,
    fragmentShader: 'varying float a; uniform float f; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(.8,.92,1.)*f*a*max(0.,1.-d*d),1.); }' }));
  embruns.frustumCulled = false; buse.add(embruns);

  const hs = 70, hr = 10, flexG = grille(hs, hr, (g, n) => { for (const k of ['position', 'normal']) g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage)); });
  const flexible = new T.Mesh(flexG, new T.MeshStandardMaterial({ color: '#17191d', roughness: .38, side: T.DoubleSide, envMap: env, envMapIntensity: .5 })); flexible.frustumCulled = false; scene.add(flexible);
  const hBuse = -.3, c3 = new T.Vector3(), n3 = new T.Vector3();
  const poserFlexible = (sf) => {
    const P = flexG.attributes.position, Q = flexG.attributes.normal; let k = 0;
    for (let i = 0; i <= hs; i++) { const d = (1 - i / hs) ** 1.6 * 12, s = Math.max(0, sf - .38 - d), h = hBuse + (-.82 - hBuse) * doux(borne(d / 2.6)), lat = .1 * Math.sin(s * .7) * borne(d / 3), r = repere(s); c3.copy(r.c).addScaledVector(r.x, lat).addScaledVector(r.y, h);
      for (let j = 0; j <= hr; j++, k++) { const a = j / hr * 6.2832; n3.set(0, 0, 0).addScaledVector(r.x, Math.cos(a)).addScaledVector(r.y, Math.sin(a)); Q.setXYZ(k, n3.x, n3.y, n3.z); P.setXYZ(k, c3.x + n3.x * .06, c3.y + n3.y * .06, c3.z + n3.z * .06); } }
    P.needsUpdate = Q.needsUpdate = true;
  };

  /* ---- Rendu ---- */
  let compo = null, L = 1, H = 1, dpr = 1;
  if (!mobile) {
    compo = new T.EffectComposer(rendu, new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 4 }));
    compo.addPass(new T.RenderPass(scene, cam)); compo.addPass(new T.UnrealBloomPass(new T.Vector2(1, 1), .34, .7, .9)); compo.addPass(new T.OutputPass());
  }
  const tailler = (l, h, d = dpr) => {
    L = l; H = h; dpr = d; rendu.setPixelRatio(d); rendu.setSize(l, h, false); if (compo) { compo.setPixelRatio(d); compo.setSize(l, h); }
    cam.aspect = l / h; cam.fov = l < h ? 78 : 62; embruns.material.uniforms.px.value = h * d / Math.tan(cam.fov * Math.PI / 360) / 2;
  };
  const vise = new T.Vector3();
  const dessiner = (p, t, souris = { x: 0, y: 0 }) => {
    const sc = cle(p, [[0, 21.2], [.17, 24.2], [.3, 25], [.56, 24.6], [.64, 25.6], [.86, 45], [1, 58.5]]);
    const sb = cle(p, [[.27, 22], [.37, 27.2], [.5, 28.4], [.58, 30.5], [.7, 54], [.74, 76]]);
    const actif = borne((p - .3) / .05) * (1 - borne((p - .7) / .04)), b = borne((p - .455) / .17);
    u.uT.value = t; u.uFront.value = p < .27 ? 10 : sb - .55; u.uVague.value = cle(p, [[.46, BOUCHON], [.6, 8]]) - (p > .6 ? 20 : 0);
    u.uNiv.value = cle(p, [[.46, -.5], [.6, -.52], [.74, -.74]]); u.uClair.value = cle(p, [[.56, 0], [.72, 1]]); u.uMousse.value = cle(p, [[.46, 1], [.6, .9], [.76, .12]]);
    poserBouchon(b);

    const vivant = Math.sin(t * .5) * .012, r = repere(sc); // caméra : léger flottement et suivi de la souris
    const hc = cle(p, [[0, .12], [.3, .16], [.7, .02]]);
    cam.position.copy(r.c).addScaledVector(r.x, souris.x * .12 + vivant).addScaledVector(r.y, hc - souris.y * .08 + Math.sin(t * .8) * .01);
    lampe.position.copy(cam.position).addScaledVector(r.x, .35).addScaledVector(r.y, .4).addScaledVector(r.t, .3);
    cam.up.copy(r.y);
    place(sc + cle(p, [[0, 7], [.3, 4.4], [.6, 5], [.8, 6]]), souris.x * .25, cle(p, [[0, 0], [.3, -.08], [.6, -.05], [.75, 0]]) - souris.y * .15, vise); cam.lookAt(vise);
    const pt = L < H, cx = pt ? .5 : cle(p, [[0, .69], [.7, .66], [.9, .6]]), cy = pt ? cle(p, [[0, .76], [.14, .74], [.22, .34]]) : .5;
    cam.setViewOffset(L, H, (.5 - cx) * L, (.5 - cy) * H, L, H); cam.updateProjectionMatrix();

    const ouvert = cle(p, [[.46, 0], [.6, 1]]), fin = cle(p, [[.8, 0], [1, 1]]);
    const so = Math.max(BOUCHON + 3.5, Math.min(LONG - .2, ouvert * 34 + BOUCHON + 3.5)); // la lumière recule jusqu'au bout du réseau
    place(so, 0, 0, sortie.position); repere(so); sortie.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), tmp.t.clone().negate());
    sortie.material.color.set('#ffb14e').multiplyScalar(1.15 + ouvert * .35 + fin * 1.2);
    lueur.position.copy(sortie.position).addScaledVector(tmp.t, -.6); lueur.quaternion.copy(cam.quaternion); lueur.material.uniforms.f.value = .5 * ouvert + fin * .9; lueur.scale.setScalar(1 + fin);
    place(so - 1.4, 0, .15, lFond.position); lFond.intensity = 16 + ouvert * 26 + fin * 30;
    lampe.intensity = cle(p, [[0, 13], [.2, 11.5], [.4, 13], [.6, 14], [.75, 19], [1, 12]]);
    scene.fog.color.set('#050506').lerp(new T.Color('#c8500c'), ouvert * .1 + fin * .6); scene.fog.density = .04 - ouvert * .016; scene.background.copy(scene.fog.color);

    buse.visible = flexible.visible = p > .265 && p < .72; eclat.visible = buse.visible;
    if (buse.visible) {
      place(sb, .02 * Math.sin(t * 7), hBuse + .015 * Math.sin(t * 9), buse.position); repere(sb);
      buse.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(tmp.x, tmp.y, tmp.t.clone().negate()));
      jets.rotation.z = t * 1.4; jets.visible = avant.visible = actif > .01; jMat.uniforms.f.value = 1.25 * actif;
      avant.material.uniforms.f.value = 1.2 * actif * (1 - borne((p - .56) / .05));
      embruns.material.uniforms.f.value = .5 * actif; embruns.material.uniforms.av.value = p < .6 ? .38 : 0;
      place(sb + .5, 0, hBuse + .1, lJet.position); lJet.intensity = 2 * actif;
      place(Math.min(sb + 1.2, BOUCHON - .9), 0, hBuse * .7, eclat.position); eclat.quaternion.copy(cam.quaternion); eclat.material.uniforms.f.value = .4 * actif * (1 - borne((p - .54) / .05));
      poserFlexible(sb);
    } else lJet.intensity = 0;
    if (compo) compo.render(); else rendu.render(scene, cam);
  };
  return { tailler, dessiner, get dpr() { return dpr; }, sansEclat() { compo = null; } };
}
