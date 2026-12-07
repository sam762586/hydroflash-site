<?php
/**
 * HYDROFLASH — configuration des agents IA (public/api/assistant.php et public/api/ia.php).
 *
 * MISE EN PLACE AUTOMATIQUE (conseillée) : créer le secret GitHub ANTHROPIC_API_KEY du dépôt ; chaque mise en ligne
 *   écrit alors config-ia.php sur OVH (étape « Configuration des agents IA » de deploy.yml). Rien à copier à la main.
 *
 * MISE EN PLACE À LA MAIN (une seule fois)
 * 1. Créer une clé sur https://console.anthropic.com (Settings > API keys), et fixer une LIMITE DE DÉPENSE
 *    mensuelle dans Settings > Limits (ex. 30 €) : c'est le vrai plafond, quoi qu'il arrive.
 * 2. Copier ce fichier HORS du site, à côté de config-mail.php, sous le nom « config-ia.php » :
 *      OVH : /home/<identifiant>/config-ia.php   (le site est dans /home/<identifiant>/www)
 * 3. Y coller la clé. Droits : 600. Ne JAMAIS mettre la copie renseignée dans GitHub.
 * Sans ce fichier, les deux scripts répondent « Service pas encore configuré » et le site fonctionne normalement.
 */
return [
    // Clé de l'API Anthropic (commence par sk-ant-). À RENSEIGNER dans la copie hors site uniquement.
    'anthropic_cle' => '',

    // Secret aléatoire pour rendre les adresses IP illisibles dans les compteurs (64 caractères hexadécimaux).
    // Générer : php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"
    'secret' => '',

    // Modèles : rapide et économique pour l'assistant et les relances ; plus fin pour lire les photos ITV.
    'modele_assistant' => 'claude-haiku-5-5',
    'modele_logiciel'  => 'claude-sonnet-5-5',

    // Interrupteur de l'assistant du site (false = la bulle affiche seulement le numéro de téléphone).
    'assistant_actif' => true,

    // Garde-fous de dépense (comptés sur le serveur, avant chaque appel).
    'max_assistant_ip_heure'    => 40,
    'max_assistant_heure'       => 300,
    'max_assistant_jour'        => 1500,
    'max_demandes_ip_jour'      => 3,
    'max_logiciel_compte_heure' => 120,
    'max_logiciel_jour'         => 800,

    // Adresse qui reçoit les demandes de l'assistant.
    'destinataire' => 'contact@hydroflash.fr',
];
