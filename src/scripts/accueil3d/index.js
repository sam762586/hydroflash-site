/* ACCUEIL — parcours 3D dans la conduite et coupe avant/après curage.
   Principe : la page est complète SANS ce script (images fixes). Il n'active la 3D que si l'appareil s'y prête, et il ne
   télécharge Three.js qu'après l'affichage de la page : le titre et le bouton d'appel passent toujours en premier. */
const borne = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ecranPetit = matchMedia('(max-width: 700px)'), petit = ecranPetit.matches, eco = navigator.connection?.saveData === true;
const tactile = matchMedia('(pointer: coarse)').matches;
const webgl = () => {
  try { const g = document.createElement('canvas').getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; }
};
const capable = !(navigator.deviceMemory <= 2) && webgl();

/* ---------- Parcours dans la conduite ---------- */
const parcours = document.querySelector('[data-p3]');
if (parcours && capable && !calme && !eco) {
  const $ = (s) => parcours.querySelector(s), hero = $('.p3-hero'), cadre = $('.p3-cadre'), toile = $('canvas');
  const etapes = [...parcours.querySelectorAll('.p3-etape')].map((el) => ({ el, bornes: el.dataset.p.split(',').map(Number) }));
  const viseur = $('.p3-viseur'), orange = $('.p3-orange'), voile = $('.p3-voile'), jauge = $('.p3-jauge i'), outils = $('.p3-outils');
  const HERO = .16; // part de l'animation jouée pendant que le texte d'accueil défile
  let scene = null, cible = 0, p = 0, visible = true, haut = 0;
  parcours.classList.add('p3-actif');
  // Le parcours allonge la page : on se replace sur l'ancre, sauf au retour arrière ou au rechargement (position rendue par le navigateur).
  if (location.hash.length > 1 && performance.getEntriesByType('navigation')[0]?.type === 'navigate') addEventListener('load', () => document.getElementById(location.hash.slice(1))?.scrollIntoView(), { once: true });

  const lire = () => {
    const r = parcours.getBoundingClientRect(), y = Math.max(0, haut - r.top), h = hero.offsetHeight, total = r.height - cadre.offsetHeight;
    visible = r.bottom > 0 && r.top < innerHeight; reveiller();
    cible = y < h ? HERO * y / h : HERO + (1 - HERO) * borne((y - h) / (total - h));
  };
  const montrer = (q) => {
    for (const { el, bornes: [a, b, c, d] } of etapes) {
      const o = Math.min(borne((q - a) / (b - a)), c === d ? 1 : 1 - borne((q - c) / (d - c)));
      el.style.opacity = o; el.style.pointerEvents = o < .5 ? 'none' : ''; // jamais « hidden » : le texte reste lu par les lecteurs d'écran
      el.lastElementChild.style.transform = `translate3d(0,${(q < b ? 1 - o : o - 1) * 26}px,0)`;
    }
    viseur.style.opacity = Math.min(borne((q - .7) / .03), 1 - borne((q - .87) / .03));
    orange.style.opacity = borne((q - .9) / .055);
    voile.style.opacity = ecranPetit.matches ? 1 - .9 * borne((q - .08) / .08) : 1;
    const o = Math.min(borne((q - .15) / .02), 1 - borne((q - .87) / .03)); outils.style.opacity = o; outils.style.pointerEvents = o < .5 ? 'none' : '';
    jauge.style.transform = `scaleY(${borne((q - HERO) / (1 - HERO))})`;
  };

  const dprMax = Math.min(devicePixelRatio || 1, petit || tactile ? 1.6 : 1.5);
  let dpr = dprMax, largeur = 0, essais = 0, affiner = false;
  const tailler = (force) => { // sur téléphone, la barre d'adresse change la hauteur au défilement : on ne retaille que si la largeur change
    haut = parseFloat(getComputedStyle(cadre).top) || 0;
    if (!scene || (!force && tactile && largeur === innerWidth)) return;
    largeur = innerWidth; scene.tailler(toile.clientWidth, toile.clientHeight, dpr);
  };
  const souris = { x: 0, y: 0 }, vers = { x: 0, y: 0 };
  if (!tactile) addEventListener('pointermove', (e) => { vers.x = e.clientX / innerWidth * 2 - 1; vers.y = e.clientY / innerHeight * 2 - 1; reveiller(); }, { passive: true });
  // Lien d'une étape atteint au clavier alors qu'elle n'est pas affichée : on y amène la page.
  $('.p3-fin').addEventListener('focusin', (e) => { if (cible < .97) scrollTo({ top: scrollY + parcours.getBoundingClientRect().bottom - haut - cadre.offsetHeight, behavior: 'instant' }); e.target.focus({ preventScroll: true }); });

  /** Appareil trop juste, même à la finesse minimale : les images fixes prennent le relais, au même endroit du défilement. */
  const renoncer = () => { scene = null; parcours.classList.add('p3-images'); parcours.classList.remove('p3-pret'); };
  let avant = 0, somme = 0, n = 0, tourne = false, eveil = 0;
  /** L'animation ne tourne que si la section est à l'écran, et se repose après 30 s sans geste (batterie). */
  const reveiller = () => { eveil = performance.now(); if (!tourne && visible) { tourne = true; avant = 0; requestAnimationFrame(boucle); } };
  const boucle = (ms) => {
    if (!visible || ms - eveil > 30000) { tourne = false; return; }
    if (document.hidden) avant = 0;
    else {
      const dt = avant ? ms - avant : 16; avant = ms;
      p += (cible - p) * (1 - Math.exp(-dt / 130)); if (Math.abs(cible - p) < 1e-4) p = cible;
      souris.x += (vers.x - souris.x) * .04; souris.y += (vers.y - souris.y) * .04;
      montrer(p);
      if (scene && p < .97) {
        if (affiner) { affiner = false; tailler(true); } // juste avant de dessiner : redimensionner vide la toile
        scene.dessiner(p, ms / 1000, souris); parcours.classList.add('p3-pret');
        somme += Math.min(dt, 400);
        if (++n === 45) {
          const moyenne = somme / n; somme = n = 0;
          if (moyenne > 25 && dpr > .7) { dpr = Math.max(.7, dpr * .8); if (dpr < 1) scene.sansEclat(); affiner = true; }
          else if (moyenne > 70 && ++essais > 1) renoncer();
        }
      }
    }
    requestAnimationFrame(boucle);
  };
  tailler(); lire(); p = cible; montrer(p); reveiller();
  addEventListener('scroll', lire, { passive: true });
  addEventListener('resize', () => { tailler(); lire(); });
  toile.addEventListener('webglcontextlost', (e) => { e.preventDefault(); renoncer(); });

  let lance = false;
  const lancer = () => {
    if (lance) return; lance = true;
    import('./tunnel.js').then(({ creerTunnel }) => { scene = creerTunnel(toile, { mobile: petit || tactile }); tailler(true); reveiller(); }).catch(renoncer);
  };
  const plusTard = () => ('requestIdleCallback' in window ? requestIdleCallback(lancer, { timeout: 2500 }) : setTimeout(lancer, 600));
  if (document.readyState === 'complete') plusTard(); else addEventListener('load', plusTard, { once: true });
  addEventListener('scroll', lancer, { passive: true, once: true });
}

/* ---------- Conduite en coupe, avant / après curage ---------- */
const bloc = document.querySelector('[data-coupe]');
if (bloc && capable && !eco) { // en « animations réduites », elle reste proposée : rien n'y bouge sans un geste du visiteur
  const $ = (s) => bloc.querySelector(s), zone = $('canvas'), curseur = $('input'), etat = $('.cp3-etat');
  let coupe = null, k = 1, kv = 1, ry = -1, rx = .3, vy = -1, touche = false, vu = false, prise = null, anime = false, eveil = 0;
  const dire = () => {
    kv = 1 - curseur.value / 100; curseur.style.setProperty('--v', curseur.value + '%');
    const t = kv > .66 ? 'Avant : la section utile est réduite' : kv > .08 ? 'Pendant : les dépôts se décollent' : 'Après : la conduite retrouve son diamètre';
    if (etat.textContent !== t) etat.textContent = t;
  };
  curseur.addEventListener('input', () => { touche = true; dire(); });
  bloc.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { touche = true; curseur.value = b.dataset.k; dire(); }));
  zone.addEventListener('pointerdown', (e) => { prise = [e.clientX, e.clientY, ry, rx]; touche = true; zone.setPointerCapture(e.pointerId); });
  zone.addEventListener('pointermove', (e) => { if (prise) { ry = prise[2] + (e.clientX - prise[0]) * .009; rx = borne(prise[3] + (e.clientY - prise[1]) * .006, -.5, .9); } });
  for (const x of ['pointerup', 'pointercancel']) zone.addEventListener(x, () => { prise = null; });
  zone.addEventListener('keydown', (e) => { const d = { ArrowLeft: -.15, ArrowRight: .15 }[e.key]; if (d) { ry += d; touche = true; e.preventDefault(); } });
  const tailler = () => coupe?.tailler(zone.clientWidth, zone.clientHeight, Math.min(devicePixelRatio || 1, 2));
  const boucle = (ms) => {
    if (!vu || !coupe || ms - eveil > 30000) { anime = false; return; } // repos après 30 s sans geste (batterie)
    k += (kv - k) * .09; if (Math.abs(kv - k) < .002) k = kv;
    if (!touche && !calme) ry = -1 + Math.sin(ms / 2600) * .22;
    vy += (ry - vy) * .14; coupe.groupe.rotation.set(rx, vy, 0); coupe.dessiner(k, calme ? 0 : ms / 1000);
    requestAnimationFrame(boucle);
  };
  const reprendre = () => { eveil = performance.now(); if (coupe && vu && !anime) { anime = true; requestAnimationFrame(boucle); } };
  for (const x of ['pointerdown', 'pointermove', 'input', 'click', 'keydown']) bloc.addEventListener(x, reprendre);
  addEventListener('scroll', reprendre, { passive: true });
  let charge = null;
  new IntersectionObserver(([e]) => {
    vu = e.isIntersecting; reprendre();
    if (vu) charge ??= import('./coupe.js').then(({ creerCoupe }) => { coupe = creerCoupe(zone); tailler(); dire(); bloc.classList.add('cp3-ok'); reprendre(); }).catch(() => {});
  }, { rootMargin: '300px' }).observe(bloc);
  addEventListener('resize', () => { tailler(); reprendre(); });
  zone.addEventListener('webglcontextlost', () => { coupe = null; bloc.classList.remove('cp3-ok'); }); // retour à l'image fixe
}
