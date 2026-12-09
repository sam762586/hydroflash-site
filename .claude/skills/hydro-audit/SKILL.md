---
name: hydro-audit
description: "Audit technique ciblé d'un module ou du projet, en réutilisant les audits existants (docs/audits) et en ne mobilisant que les experts utiles."
argument-hint: "<module ou thème> [profondeur: rapide|complet]"
---
Audit technique de : $ARGUMENTS

Tu es le coordinateur (CTO). Règles : CLAUDE.md (règles absolues), aucune modification de code applicatif, de base de données ou de production sans lot validé par Samuel ; aucun déploiement ; résultats exacts (réussi / échoué / non lancé).
1. Lis `docs/ai-team/PROJECT_STATE.md`, `SECURITY_REGISTER.md`, `KNOWN_BUGS.md` et la partie des audits (`docs/audits/`) qui couvre ce périmètre. Liste ce qui est déjà établi : on ne le refait pas.
2. Choisis le minimum d'experts (voir `docs/ai-team/TEAM_GUIDE.md`, table de routage) : souvent `hydroflash-cto` seul ; ajoute `hydroflash-security` si authentification/règles/API/données ; `hydroflash-metier` si logique métier ; `hydroflash-ux-ui` si interface ; `hydroflash-qa` pour mesurer la couverture de tests. Lance-les **en parallèle** avec une consigne étroite (fichiers, questions, conclusions déjà connues à ne pas refaire).
3. Consolide : constats prouvés (`fichier:ligne`), sévérité, recommandation, effort, doublons fusionnés, contradictions arbitrées par le CTO.
4. Propose les mises à jour de `KNOWN_BUGS.md`, `SECURITY_REGISTER.md`, `BACKLOG.md` et applique-les seulement à la documentation de l'équipe (pas au code).
