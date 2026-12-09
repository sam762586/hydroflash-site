---
name: hydro-handover
description: "Préparer la reprise du travail HYDROFLASH dans une nouvelle session : mise à jour de PROJECT_STATE, HANDOVER, BACKLOG, CHANGELOG et DECISIONS, sans secret ni donnée client."
argument-hint: "[notes éventuelles]"
disable-model-invocation: true
---
Préparation de la reprise. Notes : $ARGUMENTS

1. Rassemble les faits de la session : `git log` et `git status` des dépôts présents, PR ouvertes (`gh api …/pulls?state=open`), tâches en cours, décisions prises par Samuel (citer ses mots), résultats de tests exacts.
2. Mets à jour dans `docs/ai-team/` (dépôt du logiciel) : `PROJECT_STATE.md` (dernier lot validé, prochain lot, en cours), `HANDOVER.md` (ce que la prochaine session doit savoir en premier : branches, PR, travaux interrompus, commandes à relancer, attentes de Samuel), `BACKLOG.md`, `CHANGELOG.md`, `DECISIONS.md`, `KNOWN_BUGS.md`.
3. Contrôle : aucune valeur secrète, aucun e-mail personnel, aucune donnée client dans ces fichiers.
4. Ces fichiers sont de la documentation : commit sur la branche de travail en cours (ou `claude/handover-<date>`), push, PR brouillon si nécessaire. Pas de fusion sans accord.
