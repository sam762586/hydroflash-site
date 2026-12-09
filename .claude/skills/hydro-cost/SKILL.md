---
name: hydro-cost
description: "Rechercher des optimisations de coûts HYDROFLASH (Firebase, OVH, API IA, SMS, abonnements, consommation Claude Code) avec chiffres et hypothèses."
argument-hint: "[périmètre]"
context: fork
agent: hydroflash-devops
---
Optimisation des coûts : $ARGUMENTS (par défaut : tout)

Recense les coûts actuels et prévisibles (Firebase Spark/Blaze : lectures, écritures, stockage, Hosting ; OVH ; API Anthropic de l'assistant et de l'IA ITV ; SMS éventuels ; nom de domaine ; abonnements ; consommation de Claude Code par l'équipe d'agents), à partir du code (volumes d'écoutes, plafonds dans `config-ia`/`envoi.php`) et des documents existants. Pour chaque piste : économie estimée, hypothèses, risque, effort, alternative gratuite. Les prix publics doivent être datés et sourcés, sinon marqués « à reconfirmer ». Aucune souscription ni changement d'offre : recommandations seulement.
