---
name: hydro-bug
description: "Analyser un bug HYDROFLASH, trouver sa cause réelle, proposer la correction, puis la réaliser après validation de Samuel (circuit CTO → développeur → QA)."
argument-hint: "<description du bug, écran, étapes, appareil>"
disable-model-invocation: true
---
Bug signalé : $ARGUMENTS

Règles : CLAUDE.md (règles absolues), aucune modification de code applicatif, de base de données ou de production sans lot validé par Samuel ; aucun déploiement ; résultats exacts (réussi / échoué / non lancé).
Phase A–B (sans rien modifier) :
1. Reformule le bug, cherche-le dans `docs/ai-team/KNOWN_BUGS.md`.
2. Reproduis-le (émulateur, test Playwright, ou lecture du code) et trouve la **cause réelle** ; si le diagnostic est incertain, consulte `hydroflash-cto` (une seule consultation ciblée).
3. Présente à Samuel : cause (preuve), correction proposée, fichiers, risque de régression, test qui prouvera la correction, retour arrière. **Attends son accord.**
Phase D–F (après accord) :
4. Branche `claude/bug-<sujet>` ; confie la correction à `hydroflash-backend` ou `hydroflash-frontend` (ou fais-la si elle tient en quelques lignes).
5. `hydroflash-qa` vérifie indépendamment (test qui échouait avant et passe après + non-régression de la zone).
6. Commit, push de la branche, PR **brouillon** ; rapport final (fait, tests, risques, retour arrière). Jamais de fusion sans « oui » de Samuel.
7. Mets à jour `KNOWN_BUGS.md`, `CHANGELOG.md`, `PROJECT_STATE.md`.
