---
name: hydro-security
description: "Audit de cybersécurité et RGPD d'un lot, d'une branche ou d'un module HYDROFLASH par l'expert sécurité (lecture seule), avec verdict de mise en production."
argument-hint: "<branche, PR, module ou fichier>"
context: fork
agent: hydroflash-security
---
Revue de sécurité de : $ARGUMENTS

Si c'est une branche ou une PR : `git diff main...<branche>` d'abord, puis le code voisin touché.
Suis ta méthode (modèle de menace, preuves `fichier:ligne`, sévérité, confiance). Vérifie en particulier : règles Firestore et miroirs `TERRAIN_CLES`/`BON_FIGE_CLES`/`DEVIS_FIGE_CLES`, insertions HTML sans `esc`, pages publiques (signature, espace client), API PHP (authentification, plafonds, injection d'en-têtes), workflows GitHub, secrets, Electron, données personnelles et durées de conservation.
Termine par le verdict (OK / OK avec réserves / MISE EN PRODUCTION DÉCONSEILLÉE) et le bloc « À consigner (SECURITY_REGISTER.md) ».
