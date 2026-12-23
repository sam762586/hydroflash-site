# Site HYDROFLASH

Site vitrine statique (Astro 7, sortie statique) — design validé le 18/11/2026 :
**style C « Next » ≥ 701 px (ordinateur/tablette)**, **style A « Impact » ≤ 700 px (smartphone)**.
Références de design : `../03_CONCEPTS/concept-final/` (prototype) et `../04_MAQUETTES/concept-final/` (captures).

## Commandes

```bash
npm install          # dépendances (versions figées)
npm run dev          # développement (http://localhost:4321)
npm run build        # PRÉPRODUCTION : étiquettes « à confirmer » visibles, noindex, robots.txt bloquant
npm run build:prod   # PRODUCTION : HF_ENV=production SITE_URL=https://… ; échoue s'il manque une information obligatoire
```

## Règles du projet (rappel de `../CLAUDE.md`)

- **Aucune information inventée.** Toute donnée d'entreprise vient de `src/data/entreprise.ts` (source unique).
  `null` = non confirmé → `<Tbc />` (visible en préproduction, rien en production) et bloc masqué en production.
- Logo : fichiers officiels de `public/img/logo/` uniquement, jamais modifiés.
- Téléphone toujours en texte cliquable (`entreprise.telephone.lien`), jamais en image.
- Statut des images affiché (photo réelle / photo libre / illustration). Aucune image présentée comme une intervention réelle.

## Architecture

| Élément | Rôle |
|---|---|
| `src/layouts/Base.astro` | `<head>` SEO, robots selon l'environnement, en-tête, menu, pied de page, barre d'appel mobile |
| `src/styles/socle.css` | jetons communs (couleurs, `--orange` unique, axes typographiques), global |
| `src/styles/ordinateur.css` / `mobile.css` | rendu C (≥ 701 px) / rendu A (≤ 700 px) : en-tête, pied, accueil, FAQ, contact… |
| `src/styles/contenu-*.css` | pages intérieures (`FEUILLE_CONTENU`) : `.shero`, `.prose`, `.cards`, `.callout`, `.steps-c`, `.kv`, `.chips`… |
| `src/styles/urgence-*.css` | page urgence (`FEUILLE_URGENCE`) |
| `src/styles/blocs-*.css` | blocs partagés (`FEUILLE_BLOCS`) : calculateur de prix (particuliers), « Vérifiez-nous », « Ce qu’on a trouvé », formules de débouchage (`.fm-`) |
| `src/components/` | `SousHero`, `Breadcrumb` (+ JSON-LD), `Faq`, `ContactCta`, `FormulaireDemande`, `Tbc`, `JsonLd`, `CalculateurPrix`, `Preuves`, `Trouvailles`, `Formules` (les trois formules du débouchage à l’hydrocureur : pages Débouchage, Urgence, Tarifs)… |
| `public/img/pictos/` | 19 pictogrammes × 3 fonds (`-noir`, `-blanc`, `-sur-orange`), grille 48, trait 3, bouts et angles ronds, une seule idée par pictogramme, orange pour l'élément qui compte |
| `public/img/illus/` | schémas et cartes (illustrations). Carte 76/27 : 1 unité = 1 km, contours IGN ADMIN EXPRESS COG 2018 (Licence Ouverte, source à citer), Seine Natural Earth, cercle de 20 km autour de Rouen ; un seul fichier, recadré en hauteur par le CSS sur téléphone. Le véhicule des schémas est tracé d'après la photo du véhicule réel, avec l'emblème officiel sur la portière |
| `src/assets/scenes3d/` | images fixes de la conduite en 3D : `etape-*` et `coupe` (accueil), `detartrage`, `pompage`, `entretien`, `relevage` (hauts de page des prestations, propriété `scene` de `SousHero`), `buse`, `vue-camera`, `avant-apres` (blocs « Notre méthode » et cartes de l'accueil). Illustrations calculées avec Three.js, toujours légendées « Illustration 3D », jamais présentées comme une intervention réelle |
| `src/scripts/accueil3d/` | parcours 3D de l'accueil (`index.js` pilote, `tunnel.js` scène, `coupe.js` avant/après curage, `bruit.js` relief, `trois.js` pièces de Three.js, licence MIT). Chargé après l'affichage de la page ; images fixes (`src/assets/scenes3d/`, tirées de la scène) sans JavaScript, sans WebGL 2, en économie de données ou sur un appareil trop juste ; en « animations réduites », parcours en images fixes et coupe sans mouvement automatique. Licence : `public/licences/three.txt`. Composants `Parcours3D` et `Coupe3D`, styles `src/styles/pages/accueil3d.css` |
| `src/data/` | `entreprise.ts` (source unique), `services.ts`, `navigation.ts`, `trouvailles.ts` (photos réelles d'interventions, 3 minimum pour publier), `formules.ts` (textes des formules Essentiel / Confort / Sérénité) et `cgv.ts` (conditions générales de vente + formulaire de rétractation) : **mêmes textes que le logiciel de devis, à modifier aux deux endroits** |
| `src/lib/prix.ts` | TTC, taux de TVA par prestation (10 % seulement si `tarifs.tvaReduiteConfirmee === true`, validée le 24/11/2026), format des prix, texte de la règle TVA affiché sur le site (`regleTva`) |
| `src/lib/formules.ts` | prix des trois formules (zone A / zone B), calculés depuis `entreprise.tarifs` et `tarifs.formules` avec l'arrondi du logiciel de devis (TVA arrondie par taux) : le site affiche le total du devis au centime près |
| `src/content/` | Markdown éditable : `prestations/`, `conseils/` (schémas : `src/content.config.ts`) |
| `public/js/hf.js` | menu, barre d'appel, « Être rappelé », vérificateur de code postal, envoi des formulaires, présélection `?prestation=` |
| `public/js/calculateur.js` | calculateur de prix des particuliers (zone depuis le code postal, TVA ; même prix à toute heure). Aucun prix pro sur le site : tarifs pros sur devis ; données passées par `data-calc` |
| `public/data/communes-76-27.json` | codes postaux → communes (INSEE / La Poste via @etalab/decoupage-administratif 6.0.0, Licence Ouverte) |
| `public/envoi-demande.php` | traitement du formulaire (hébergement PHP) |

### Conventions de page
- Une page = `Base` + (`SousHero` pour les pages intérieures) + sections `<section class="sec sec-sm">` + `ContactCta`.
- Une seule source HTML par page ; éléments propres à un rendu : `.d-only` (ordinateur) / `.m-only` (smartphone).
- Feuilles propres à une page : `src/styles/pages/<page>-ordinateur.css` et `-mobile.css`, importées avec `?url`
  et passées à `Base` via `feuilles={[FEUILLE_CONTENU, { ordi, mobile }]}`.
- À la construction, `astro.config.mjs` (`regrouperFeuilles`) met bout à bout, dans le même ordre, les feuilles d'un même
  rendu : chaque page publiée ne cite plus qu'une feuille ordinateur et une feuille smartphone (`/assets/rendu-*.css`).
  Écrire les feuilles comme avant : le regroupement est automatique (il ne joue pas en `npm run dev`).
- Pictogrammes du menu : écrits dans la page par `src/components/PictoInline.astro` (dessin repris tel quel du fichier
  de `public/img/pictos/`), sans requête d'image. Police à chasse fixe : un seul fichier variable (400 à 600).
- Titres : un seul `h1` par page, puis `h2` / `h3` sans saut de niveau.
- Liens internes avec barre oblique finale (`/contact/`).

## Scripts appelés par le logiciel (contrat d'API)

`public/api/envoi.php`, `demandes.php`, `ia.php` et `accuse.php` sont appelés par le logiciel de devis. Ce qu'ils
reçoivent et renvoient est décrit dans `docs/API.md` (chaque réponse porte `version`) ; `python3 scripts/test-contrat-api.py`
le vérifie, aussi à chaque pull request.

## URL (décision D1 : prestations à la racine)

`/` · `/urgence-debouchage-24h/` · `/services/` · `/debouchage-canalisation/` · `/curage-canalisation/` ·
`/detartrage-canalisation/` · `/inspection-camera-canalisation/` (« Passage caméra ») · `/pompage-vidange/` ·
`/entretien-reseaux-assainissement/` · `/professionnels/` · `/zones-intervention/` (+ `/seine-maritime-76/`, `/eure-27/`) ·
`/a-propos/` · `/conseils/` · `/contact/` (+ `/contact/merci/`, noindex) · pages légales (dont `/cgv/`, conditions générales de vente) · `/plan-du-site/` · 404.

## Pages de communes : indexation

Les pages `/zones-intervention/<commune>-<cp>/` partagent l'essentiel de leur texte. Pour éviter qu'elles soient
traitées comme des pages satellites, seules trois communes sont indexées (`indexee: true` dans `src/data/communes.ts` :
Rouen, Le Havre et Évreux, audit du 08/12/2026, action A35).
Les autres restent en ligne et liées depuis les pages département, en `noindex, follow`, hors sitemap et sans ville
dans `areaServed`. Pour en réindexer une : lui donner un contenu propre (photos réelles sur place, particularités
vérifiées du réseau…), passer `indexee` à `true`, relancer `npm run build:prod`, puis demander l'indexation dans
Google Search Console. La marche à suivre est détaillée en tête de `src/data/communes.ts`.

## Mise en ligne (hébergement mutualisé PHP : o2switch ou OVHcloud, choix en cours)

Prérequis : informations obligatoires renseignées dans `src/data/entreprise.ts` (raison sociale, forme juridique,
SIRET, RCS/RM, adresse, directeur de publication, hébergeur, médiateur, durée de conservation des demandes,
assurance RC pro et valeurs des CGV : date de version, paiement à distance, délai de paiement des professionnels),
accord du client pour l'hébergement (service payant), accès au domaine `hydroflash.fr`.

1. `npm run build:prod` — construit en production **et** lance `scripts/verifier-production.mjs` :
   la commande échoue s'il manque une information obligatoire, s'il reste une valeur provisoire
   (« à confirmer », `data-tbc`…), un lien interne cassé, un robots.txt bloquant ou le bandeau de préproduction.
   Vérifier un autre dossier : `node scripts/verifier-production.mjs <dossier>`.
2. Envoyer **tout** le contenu de `dist/` (fichiers cachés compris : `.htaccess`, `.user.ini`, `.well-known/`)
   dans la racine web (`public_html/` chez o2switch, `www/` chez OVHcloud).
3. Copier `server/config.exemple.php` **hors de la racine web** sous le nom `config-hydroflash.php`
   (ou chemin indiqué par `SetEnv HF_CONFIG …`), `chmod 600`, puis renseigner `expediteur`, `secret`,
   `dossier_donnees` (et le bloc SMTP si une boîte au nom du domaine est créée). PHP 8.1+ avec GD.
4. HTTPS : certificat Let's Encrypt du panneau d'hébergement, puis contrôler les en-têtes et redirections
   (le `.htaccess` n'a pas encore été testé sur l'Apache de l'hébergeur) :
   ```bash
   curl -sI http://hydroflash.fr/ | head -5        # 301 vers https://hydroflash.fr/
   curl -sI https://www.hydroflash.fr/ | head -5   # 301 vers https://hydroflash.fr/
   curl -sI https://hydroflash.fr/ | grep -i "content-security\|strict-transport\|x-content-type"
   curl -s -o /dev/null -w "%{http_code}\n" https://hydroflash.fr/.user.ini   # 404 attendu
   ```
5. Envoyer une vraie demande depuis `/contact/` et depuis « Être rappelé » : réception sur contact@hydroflash.fr,
   pièce jointe photo, page `/contact/merci/`.
6. Déclarer `https://hydroflash.fr/sitemap-index.xml` dans Google Search Console ; relier la fiche Google
   (même nom, même numéro 07 62 88 28 39) dès qu'elle existe.
7. Délivrabilité conseillée : boîte e-mail au nom du domaine + enregistrements SPF, DKIM et DMARC, envoi en SMTP.

### Mise en ligne automatique (GitHub Actions → OVH)

Chaque fusion sur `main` (pull request obligatoire depuis le 08/12/2026) lance `.github/workflows/deploy.yml`.
Secrets GitHub **obligatoires** (Settings → Secrets and variables → Actions) ; s'il en manque un, la mise en ligne
s'arrête avant tout envoi et le site en ligne reste inchangé :

| Secret | Contenu |
|---|---|
| `OVH_FTP_PASSWORD` | mot de passe SFTP de l'hébergement |
| `MOT_DE_PASSE_PREPRODUCTION` | mot de passe du site en préparation et du relevé des contacts (ou `HTPASSWD_LIGNE`, ligne `htpasswd -nbB` toute prête) |
| `SFTP_KNOWN_HOSTS` | résultat de `ssh-keyscan ftp.cluster129.hosting.ovh.net`, obtenu sur un poste de confiance |
| `ANTHROPIC_API_KEY` | facultatif : clé des agents IA (`config-ia.php`) |

L'assistant du site s'allume ou s'éteint dans `src/data/assistant.ts` (suspendu depuis le 08/12/2026, audit A05).

### Relais d'e-mails du logiciel : plafond d'envois (`public/api/envoi.php`)

Par défaut : 60 e-mails par heure au total et 20 par compte. Quand l'équipe grandit, monter ces valeurs dans
`config-mail.php` (hors du site) : `'max_heure' => 150, 'max_heure_compte' => 50`. Le code refuse tout réglage
au-delà de 200 par heure au total et 100 par compte (plafond de sécurité en cas de compte volé). Avant de monter,
vérifier la limite d'envoi de la boîte OVH utilisée : elle s'applique en plus.

## Contrôles qualité (18/11/2026, préproduction)

| Contrôle | Outil | Résultat |
|---|---|---|
| Accessibilité automatique WCAG 2.2 A/AA | axe-core, 26 pages × 1440 / 390 px (`../_outils/site_a11y.cjs`) | 0 défaut |
| Liens, images, polices, scripts | parcours Playwright de toutes les pages | 0 erreur |
| Performance mobile (médiane de 3, gzip comme le `.htaccess`) | Lighthouse 13.6 | accueil 98, urgence 96, débouchage 100, contact 100 |
| Performance ordinateur | Lighthouse 13.6 | 100 sur les 4 pages |
| Accessibilité / bonnes pratiques / SEO (build production) | Lighthouse 13.6 | 100 / 100 / 100 |
| LCP mobile simulé (4G lente) | Lighthouse 13.6 | accueil 2,5 s, urgence 2,6 s (objectif < 2,5 s) ; autres pages 0,9 s |

Mesures de laboratoire : les valeurs réelles (terrain) se suivent après la mise en ligne (Search Console).
Un audit manuel RGAA reste à faire (la déclaration d'accessibilité indique « non conforme » d'ici là).
Aperçu cliquable relatif : `python3 ../_outils/apercu_relatif.py dist <sortie>`.

## Agents IA (décembre 2026)

| Agent | Fichiers | Rôle |
|---|---|---|
| 1. Assistant du site | `public/js/assistant.js`, `public/css/assistant.css`, `public/api/assistant.php`, `src/pages/api/assistant-contexte.json.ts` | Bulle de discussion : comprend le problème, donne le prix **publié** (grille construite avec les pages), transmet la demande à contact@ avec l'accord du visiteur. |
| 2 et 3. IA du logiciel | `public/api/ia.php` | Proposition d'observation ITV à partir d'une photo ; brouillon de relance d'un devis. Réservé aux comptes du logiciel (même contrôle que `envoi.php`). |
| 4. Agent technique | `.github/workflows/claude.yml`, `.github/workflows/surveillance.yml`, `scripts/surveillance.mjs` | « @claude » dans une issue → modification proposée en pull request ; contrôle quotidien du site, du logiciel et des e-mails. |

Commun : `public/api/lib/Ia.php`. Clé et plafonds : `config-ia.php` **hors du site** (modèle : `server/config-ia.exemple.php`).
Sans ce fichier, l'assistant répond « indisponible » et renvoie vers le téléphone : le reste du site n'est pas touché.
