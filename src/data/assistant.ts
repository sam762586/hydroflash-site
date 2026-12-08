/** INTERRUPTEUR DE L'ASSISTANT DU SITE (bulle « Une question ? Un prix ? »).
 *
 *  false = assistant SUSPENDU (décision du 08/12/2026, audit action A05) :
 *    - la bulle et ses fichiers ne sont plus chargés sur aucune page ;
 *    - api/assistant.php refuse toute conversation (aucun appel à l'IA, aucune donnée transmise).
 *
 *  Avant de repasser à true, il faut :
 *    1. une politique de confidentialité qui mentionne l'assistant et son prestataire (Anthropic, États-Unis),
 *       validée par l'avocat ;
 *    2. le contrat de sous-traitance (DPA) du prestataire, conservé ;
 *    3. une case d'accord cochée par la personne elle-même avant toute transmission de ses coordonnées ;
 *    4. un plafond de dépense réglé dans la console du prestataire.
 *  L'IA du logiciel (api/ia.php, réservée aux comptes connectés) n'est pas concernée par cet interrupteur. */
export const assistantActif = false;
