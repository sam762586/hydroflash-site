# Contrat d'API site ↔ logiciel

*Audit du 08/12/2026, action A38. Version du contrat : **1** (`HF_API_VERSION`, `public/api/lib/Garde.php`).*

Les scripts de `public/api/` (ce dépôt, hébergés chez OVH sur `https://hydroflash.fr/api/`) sont appelés par le
logiciel de devis (dépôt `sam762586/hydroflash-logiciel`, `https://hydroflash-devis.web.app` et l'appli PC).
Ce document décrit ce que chaque script reçoit et renvoie. Une copie de référence courte est dans
`docs/API.md` du dépôt du logiciel, qui renvoie ici.

Le test `scripts/test-contrat-api.py` vérifie ce contrat à chaque pull request (méthode, origine, CORS, refus sans
connexion, forme des réponses), sans réseau ni secret.

## Règles communes

| Point | Règle |
|---|---|
| Méthode | `POST` avec un corps JSON (`Content-Type: application/json`). `OPTIONS` (préflight) → `204`. Toute autre méthode → `405`. |
| Origine | Seules les origines de la configuration serveur sont acceptées (`origines` dans `config-mail.php`, `origines_logiciel` dans `config-ia.php`). Autre origine → `403`. Un appel sans en-tête `Origin` (appli PC) est accepté. |
| Connexion | En-tête `X-HF-Jeton` : preuve de connexion du compte (jeton Firebase à durée courte). Le script la présente à la base du logiciel, qui décide. Absente ou illisible → `401` ; compte non autorisé → `403` ; base injoignable → `503`. `accuse.php` n'en demande pas (voir plus bas). |
| Réponse | Toujours du JSON : `{ "ok": true, …, "version": 1 }` ou `{ "ok": false, "erreur": "<texte à afficher>", "version": 1 }`. Le texte d'`erreur` est rédigé pour l'utilisateur du logiciel. |
| Quotas | Dépassement → `429`. Plafonds dans la configuration serveur (jamais au-delà des plafonds écrits dans les scripts). |
| Configuration | Absente → `500` (envoi, demandes, accusé) ou `503` (IA). Les fichiers de configuration sont **hors du site** (au-dessus de `www/`). |
| Version | `version` augmente à chaque changement incompatible (champ retiré ou renommé, sens modifié). Un champ ajouté ne la change pas. Le logiciel doit ignorer les champs qu'il ne connaît pas. |

## `POST /api/envoi.php` : envoyer un e-mail

Appelé par `relais()` (`devis/index.src.html`) : devis, factures, bons, rappels de rendez-vous, récap du matin, accusé de rétractation de secours.

Requête :

| Champ | Type | Règle |
|---|---|---|
| `dest` | texte | adresse e-mail valide (obligatoire) |
| `copie` | texte | adresse e-mail valide (facultatif) |
| `sujet` | texte | 1 à 300 caractères, sans retour à la ligne |
| `corps` | texte | 1 à 20 000 caractères (texte brut) |
| `piece` | objet | facultatif : `{ "nom": "devis.pdf", "contenu": "<PDF en base64>" }`, PDF seulement, 8 Mo au plus |

En-têtes : `X-HF-Jeton` (obligatoire). `X-HF-Cle` : ancienne clé commune, tolérée jusqu'à la date `CLE_SEULE_JUSQUAU` du script.

Réponse `200` : `{ "ok": true, "dest": "<adresse>", "piece": "<nom du PDF>" | null, "version": 1 }`.
Erreurs : `400` (demande illisible, adresse, objet, message, pièce), `401`, `403`, `413` (pièce trop lourde), `429`, `500`, `502` (serveur de messagerie), `503`.

## `POST /api/demandes.php` : demandes reçues par le formulaire du site

Appelé par le logiciel (bandeau « Demandes reçues par le site ») toutes les 90 s environ ; URL déduite de celle d'`envoi.php`. Réservé aux comptes du bureau (les techniciens sont refusés, `403`).

| Requête | Réponse `200` |
|---|---|
| `{ "action": "lister" }` | `{ "ok": true, "demandes": [ { "id", "recue", "nom", "tel", "telE164", "cp", "type", "urgent", "message", "origine", "photo" } ] }` (50 au plus) |
| `{ "action": "photo", "id": "<id>" }` | `{ "ok": true, "photo": "data:image/jpeg;base64,…" }` ; `404` si absente |
| `{ "action": "acquitter", "ids": ["<id>", …] }` | `{ "ok": true, "effacees": <nombre> }` |

`id` a la forme `AAAAMMJJ-HHMMSS-<12 hexadécimaux>` (sinon `400`). Action inconnue → `400`.

## `POST /api/ia.php` : agents IA du logiciel

Appelé par `devis/ia.js`. Comptes du logiciel seulement. La clé de l'API d'IA reste sur le serveur (`config-ia.php`).

**`{ "action": "itv", "photo": "data:image/jpeg;base64,…", "codes": [["BAB", "Fissure", 2], …], "troncon": { "reseau", "ouvrage", "materiau", "diametre", "vertical" }, "dist": "12,5" }`**
→ `{ "ok": true, "observation": { "code", "grav" (0 à 4), "lib", "horloge", "dist", "comment", "confiance" ("haute" | "moyenne" | "basse") } }`.
Le code est toujours pris dans la liste envoyée (sinon vide). Photo : JPEG, PNG ou WebP, 3 Mo en base64 au plus (`413`). Liste de codes vide → `400`.

**`{ "action": "relance", "devis": { "numero", "date", "objet", "client", "typeClient", "montant", "lignes", "jours", "validite" } }`**
→ `{ "ok": true, "sujet": "<200 car. max>", "corps": "<4 000 car. max>" }` : brouillon que le bureau relit avant tout envoi.

Erreurs : `400`, `401`, `403`, `413`, `429` (limite d'utilisation), `502` (service d'IA), `503`.

## `POST /api/accuse.php` : accusé de réception d'une rétractation

Appelé par la page publique du devis signé (`devis/devis.src.html`), donc **sans compte** : le visiteur ne fournit que la référence du lien.

Requête : `{ "lien": "<référence du lien de devis, 6 à 80 caractères A-Z a-z 0-9 _ ->" }`.
Le script relit lui-même le lien dans la base, vérifie qu'une rétractation y est enregistrée et compose l'accusé à partir de la base, jamais de la demande.

Réponse `200` : `{ "ok": true }` (envoyé) ou `{ "ok": true, "deja": true }` (déjà envoyé pour cette rétractation).
Erreurs : `400` (référence illisible), `404` (devis introuvable), `409` (aucune rétractation enregistrée), `429`, `500`, `502`, `503`.

## Hors contrat logiciel

- `POST /envoi-demande.php` : formulaire du site (visiteurs). Réponse JSON si l'appel demande `Accept: application/json` : `{ "ok": true, "redirect": "/contact/merci/" }` ou `{ "ok": false, "message": "…" }` ; sinon redirection `303`. Les demandes sont mises de côté pour `demandes.php`.
- `POST /api/assistant.php` : assistant du site (visiteurs, origine du site seulement) : `{ "messages": [...], "page": "…" }` → `{ "ok": true, "reponse": "…", "transmis": true | false }`.

## Changer le contrat

1. Modifier le script **et** ce document dans la même pull request ; adapter `scripts/test-contrat-api.py`.
2. Changement incompatible : augmenter `HF_API_VERSION` et prévoir la transition côté logiciel (les postes ne se mettent pas tous à jour en même temps : le script doit accepter l'ancienne forme pendant un délai, comme l'a fait `X-HF-Cle`).
3. Mettre à jour la copie courte du dépôt du logiciel (`docs/API.md`).
