---
name: hydro-feature
description: "Préparer puis développer une nouvelle fonctionnalité HYDROFLASH : cadrage produit et métier, avis CTO, validation de Samuel, développement, QA (circuit complet)."
argument-hint: "<besoin exprimé>"
disable-model-invocation: true
---
Nouvelle fonctionnalité : $ARGUMENTS

Règles : CLAUDE.md (règles absolues), aucune modification de code applicatif, de base de données ou de production sans lot validé par Samuel ; aucun déploiement ; résultats exacts (réussi / échoué / non lancé).
1. Cadrage (en parallèle) : `hydroflash-product` (user story, plus petite version utile, priorité, dépendances) et `hydroflash-metier` (besoin réel, contraintes terrain, hypothèses à confirmer).
2. `hydroflash-cto` : solution technique, fichiers, impacts, tests, retour arrière (avec les deux cadrages en entrée, sans les refaire). Ajoute `hydroflash-ux-ui` si l'interface change de façon notable, `hydroflash-security` si données/accès changent.
3. Présente à Samuel la proposition (solution, alternatives, coût éventuel, risques, lots). **Attends sa validation.** Note la décision dans `DECISIONS.md`.
4. Développement sur `claude/<sujet>` par le(s) développeur(s) concerné(s) ; si deux développeurs travaillent en parallèle sur des fichiers différents, isole-les (`isolation: worktree`) ; jamais deux agents sur le même fichier.
5. `hydroflash-qa` (indépendant) ; `hydroflash-ux-ui` revoit l'écran ; `hydroflash-metier` vérifie la pertinence si utile ; le CTO consolide.
6. PR brouillon, rapport final, mise à jour de `BACKLOG.md`, `CHANGELOG.md`, `PROJECT_STATE.md`. Jamais de fusion sans « oui » de Samuel.
