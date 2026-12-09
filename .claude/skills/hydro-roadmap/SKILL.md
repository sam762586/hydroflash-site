---
name: hydro-roadmap
description: "Consulter et actualiser la feuille de route et le backlog HYDROFLASH avec le product manager (priorités, dépendances, prochain lot)."
argument-hint: "[consulter|actualiser] [précisions]"
---
Feuille de route : $ARGUMENTS (par défaut : consulter)

1. Lis `docs/ai-team/ROADMAP.md`, `BACKLOG.md`, `PROJECT_STATE.md`, `DECISIONS.md`.
2. « consulter » : résume (lots terminés, en cours, prochains, décisions attendues) en 30 lignes au plus.
3. « actualiser » : consulte `hydroflash-product` (priorités, dépendances, plus petite version utile) avec les changements depuis la dernière mise à jour (`git log` des deux dépôts), puis propose les modifications à Samuel ; après son accord, écris-les dans `ROADMAP.md` et `BACKLOG.md` (documentation de l'équipe seulement) et note la décision dans `DECISIONS.md`.
