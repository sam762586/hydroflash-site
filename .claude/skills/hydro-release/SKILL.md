---
name: hydro-release
description: "Préparer une nouvelle version HYDROFLASH : contrôles QA et sécurité, dossier DevOps de mise en production, avis CTO, puis demande d'autorisation à Samuel. Ne déploie jamais seul."
argument-hint: "<PR(s) ou branche(s) à publier>"
disable-model-invocation: true
---
Préparation de version : $ARGUMENTS

Règles : CLAUDE.md (règles absolues), aucune modification de code applicatif, de base de données ou de production sans lot validé par Samuel ; aucun déploiement ; résultats exacts (réussi / échoué / non lancé).
1. `hydroflash-qa` : tests pertinents sur la branche (série complète si devis, factures, bons ou règles sont touchés) — résultats exacts.
2. `hydroflash-security` si le lot touche règles, accès, API, pages publiques, données ou workflows.
3. `hydroflash-devops` : dossier de mise en production (CI verte sur le dernier commit, version montée, règles à publier à la main, migration, appareils sur l'ancienne version, procédure, vérifications après, retour arrière).
4. `hydroflash-cto` consolide en un avis.
5. Présente à Samuel : contenu de la version, résultats, risques résiduels, coûts, retour arrière, et demande explicitement : « Voulez-vous que je fusionne (mise en ligne automatique) ? ». **Ne fusionne qu'après un « oui » écrit de Samuel dans la conversation.**
6. Après fusion autorisée : suivre le workflow de mise en ligne jusqu'au résultat, puis mettre à jour `CHANGELOG.md`, `PROJECT_STATE.md`, `HANDOVER.md`.
