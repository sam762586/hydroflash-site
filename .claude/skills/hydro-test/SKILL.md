---
name: hydro-test
description: "Lancer les tests pertinents HYDROFLASH (scénarios Playwright sur émulateur, règles Firestore, contrat d'API, appli PC) pour un lot ou une branche, avec résultats exacts."
argument-hint: "<lot, branche ou zone> [rapide|complet]"
context: fork
agent: hydroflash-qa
---
Tests demandés : $ARGUMENTS

1. Identifie la zone touchée (`git diff --stat main...HEAD` si une branche est en cours) et choisis les tests pertinents (voir `docs/ai-team/TEST_STRATEGY.md`) ; « complet » = `audit/serie.sh` (~70 min) : annonce la durée avant de lancer.
2. Lance-les (émulateur : `cd audit && ./emu.sh > /tmp/emu.log 2>&1`), relève les résultats exacts ; après la série, remets `audit/pdf_ouv/registre.csv` à l'identique (`git checkout -- audit/pdf_ouv/registre.csv`).
3. Pour chaque échec : code ou test en cause, preuve. Ne modifie jamais un test pour le faire passer sans décision validée citée.
4. Rends ton rapport QA (VALIDÉ / NON VALIDÉ / VALIDÉ AVEC RÉSERVES) et le bloc « À consigner ».
