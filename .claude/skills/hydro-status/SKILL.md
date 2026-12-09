---
name: hydro-status
description: "État complet du projet HYDROFLASH (site + logiciel) : versions en ligne, branches et PR ouvertes, dernier lot validé, prochain lot, bugs et risques connus."
argument-hint: "[site|logiciel|tout]"
context: fork
agent: general-purpose
model: haiku
allowed-tools: Read Grep Glob Bash(git status *) Bash(git log *) Bash(git branch *) Bash(git diff --stat *)
---
Produis l'état du projet HYDROFLASH ($ARGUMENTS, par défaut « tout »), **en lecture seule**, en français et en moins de 60 lignes.

1. Lis `docs/ai-team/PROJECT_STATE.md`, `BACKLOG.md` (lignes « En cours » et « Prochain »), `KNOWN_BUGS.md`, `SECURITY_REGISTER.md` (statuts seulement, jamais les détails dans un dépôt public).
2. Vérifie la réalité dans Git pour chaque dépôt présent (logiciel : ce dépôt ou `../hydroflash-logiciel` ; site : `../hydroflash-site` ou `../HYDROFLASH/site`) : `git status --short`, `git branch --show-current`, `git log --oneline -5`, version `hf-devis-vNN` dans `hfcloud/public/sw.js`. PR ouvertes : `gh pr list` n'est pas disponible ; utilise `gh api repos/sam762586/<dépôt>/pulls?state=open --jq '.[]|[.number,.draft,.title]|@tsv'` (lecture seule).
3. Signale tout écart entre `PROJECT_STATE.md` et Git (document en retard).

Format : Résumé (3 lignes) · En ligne · En cours (branches/PR) · Bloquants et décisions attendues de Samuel · Bugs/risques ouverts (nombre par gravité) · Prochain lot recommandé · Écarts documentation/réalité.
