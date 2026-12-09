---
name: hydro-review
description: "Revue de code indépendante d'une branche ou d'une PR HYDROFLASH par le CTO (architecture, régressions, cohérence site ↔ logiciel, tests), sans rien modifier."
argument-hint: "<branche ou numéro de PR>"
context: fork
agent: hydroflash-cto
---
Revue indépendante de : $ARGUMENTS

1. `git fetch origin` (lecture du distant, permis), puis `git diff main...<branche>` (ou la branche de la PR, trouvée avec `gh api repos/sam762586/<dépôt>/pulls/<n> --jq .head.ref`).
2. Lis chaque fichier modifié et son voisinage ; cherche : bugs de logique, cas limites (TVA, arrondis, hors connexion, versions mixtes d'appareils), miroirs `firestore.rules` ↔ listes figées, insertions HTML sans `esc`, textes inventés, régressions sur les écrans voisins, tests manquants, documentation non mise à jour, version non montée.
3. Rends « Avis CTO » avec une liste de constats classés (bloquant / à corriger / suggestion), chacun avec `fichier:ligne`. Recommande `hydroflash-security` si le lot touche la sécurité.
