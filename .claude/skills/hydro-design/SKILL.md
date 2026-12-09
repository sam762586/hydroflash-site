---
name: hydro-design
description: "Améliorer une interface HYDROFLASH (site, écran bureau, écran technicien, page client) : revue UX/UI, maquette textuelle, puis intégration par le frontend après validation, et QA."
argument-hint: "<écran ou parcours> [objectif]"
disable-model-invocation: true
---
Interface : $ARGUMENTS

Règles : CLAUDE.md (règles absolues), aucune modification de code applicatif, de base de données ou de production sans lot validé par Samuel ; aucun déploiement ; résultats exacts (réussi / échoué / non lancé).
1. `hydroflash-ux-ui` : parcours actuel (captures 390 px et 1280 px, nombre de gestes), problèmes classés, proposition précise.
2. Présente la proposition à Samuel (avant/après, gain, effort). **Attends son accord.**
3. `hydroflash-frontend` réalise sur `claude/design-<sujet>` ; identité visuelle stricte (logo officiel, palette, texte noir sur orange).
4. `hydroflash-qa` : rendu sur 2 largeurs, non-régression, accessibilité ; `hydroflash-ux-ui` relit le résultat.
5. PR brouillon, rapport, mise à jour des documents de l'équipe.
