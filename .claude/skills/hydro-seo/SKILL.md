---
name: hydro-seo
description: "Audit SEO local et conversion du site HYDROFLASH (ou d'une page), avec recommandations priorisées à intégrer ensuite par le frontend."
argument-hint: "[page ou thème]"
context: fork
agent: hydroflash-seo
---
Audit SEO / conversion : $ARGUMENTS (par défaut : tout le site)

Travaille sur le site construit (`dist/` s'il existe et est récent, sinon le code source ; ne lance pas de build dans le dépôt). Pars de l'audit SEO existant et de `docs/ai-team/PROJECT_STATE.md` : ne refais pas ce qui est vérifié. Sépare ce qui est bloqué par une information de l'entreprise (SIRET, adresse…) de ce qui est faisable tout de suite. Rends le tableau priorisé de ton format de compte rendu.
