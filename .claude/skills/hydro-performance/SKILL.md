---
name: hydro-performance
description: "Analyser les performances HYDROFLASH (site : poids, chargement ; logiciel : volume Firestore par appareil, ouverture, hors connexion, coûts) et proposer des optimisations mesurées."
argument-hint: "[site|logiciel|zone]"
---
Performances : $ARGUMENTS

Règles : CLAUDE.md (règles absolues), aucune modification de code applicatif, de base de données ou de production sans lot validé par Samuel ; aucun déploiement ; résultats exacts (réussi / échoué / non lancé).
1. Pars des mesures existantes (`docs/ARCHITECTURE.md` du logiciel : banc de charge du 08/12/2026 ; audit de performances dans `docs/audits/`). Ne remesure que ce qui a changé.
2. Site : `hydroflash-frontend` mesure `dist/` servi localement (poids, requêtes, polices, images) — sans build dans le dépôt si un `dist/` récent existe.
3. Logiciel : `hydroflash-cto` analyse les écoutes de `hfcloud/public/cloud.js`, la taille des documents (photos/signatures), les quotas Firestore ; `hydroflash-devops` chiffre l'effet sur les coûts.
4. Rends : mesures (avec méthode), goulots, optimisations classées gain/effort/risque, coûts éventuels (accord de Samuel requis).
