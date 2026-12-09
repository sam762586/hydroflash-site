<?php
/**
 * HYDROFLASH — relevé des contacts venus du site.
 *
 * Page protégée par mot de passe (voir le .htaccess du dossier) : les chiffres
 * de l'entreprise n'ont pas à être publics.
 *
 * Sortie en texte brut : la politique de sécurité du site interdit les styles
 * en ligne, et un tableau de texte reste lisible sur téléphone.
 *
 * Paramètre facultatif : ?mois=AAAA-MM   (par défaut, les trois derniers mois)
 */

declare(strict_types=1);

/* Heure française : les journées doivent se compter sur le fuseau de l'entreprise,
   quel que soit le réglage du serveur. */
date_default_timezone_set('Europe/Paris');

header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');

require __DIR__ . '/releve.inc.php';

const HF_MOIS_PAR_DEFAUT = 3;
const HF_PAGES_AFFICHEES = 12;

$disponibles = hf_mois_disponibles();

echo "HYDROFLASH — contacts venus du site\n";
echo 'Relevé du ' . date('d/m/Y à H\hi') . "\n";
echo str_repeat('=', 46) . "\n\n";

if ($disponibles === []) {
    echo "Aucune mesure enregistrée pour l'instant.\n\n";
    echo "C'est normal tant que personne n'a visité le site depuis la mise\n";
    echo "en place du compteur. Les clics sur le numéro et les demandes\n";
    echo "envoyées apparaîtront ici, par jour et par page.\n";
    exit;
}

$demande = (string) ($_GET['mois'] ?? '');
if ($demande !== '' && preg_match('/^\d{4}-\d{2}$/', $demande)) {
    $choisis = in_array($demande, $disponibles, true) ? [$demande] : [];
} else {
    $choisis = array_slice($disponibles, 0, HF_MOIS_PAR_DEFAUT);
}

foreach ($choisis as $mois) {
    $r = hf_releve_mois($mois);
    if ($r === null) {
        continue;
    }
    $lignes_jour = [];
    foreach ($r['jours'] as $jour => [$a, $d]) {
        $jj = substr($jour, 8, 2) . '/' . substr($jour, 5, 2);
        $lignes_jour[] = sprintf('  %s   %3d appel%s   %3d demande%s', $jj, $a, $a > 1 ? 's' : ' ', $d, $d > 1 ? 's' : ' ');
    }

    echo strtoupper(hf_titre_mois($mois)) . "\n";
    echo str_repeat('-', 46) . "\n";
    echo sprintf("  Clics sur le numéro  : %d\n", $r['appels']);
    echo sprintf("  Demandes envoyées    : %d\n", $r['demandes']);
    echo "\n  Par jour\n";
    echo implode("\n", $lignes_jour) . "\n";

    if ($r['pages_appel'] !== []) {
        echo "\n  Pages d'où l'on appelle\n";
        foreach (array_slice($r['pages_appel'], 0, HF_PAGES_AFFICHEES, true) as $page => $n) {
            echo sprintf("  %4d  %s\n", $n, $page);
        }
    }
    if ($r['pages_demande'] !== []) {
        echo "\n  Pages d'où part une demande\n";
        foreach (array_slice($r['pages_demande'], 0, HF_PAGES_AFFICHEES, true) as $page => $n) {
            echo sprintf("  %4d  %s\n", $n, $page);
        }
    }
    echo "\n\n";
}

echo str_repeat('=', 46) . "\n";
echo "Mois disponibles : ";
echo implode(', ', $disponibles);
echo "\nPour en voir un en particulier : ajouter ?mois=AAAA-MM à l'adresse.\n";
echo "\nNe sont comptés ni cookie, ni adresse IP, ni visiteur : seulement\n";
echo "le nombre de clics sur le numéro et de demandes envoyées, par page.\n";
echo "Le nombre de visites, lui, est dans l'espace client OVH :\n";
echo "Hébergements > votre hébergement > Statistiques et logs.\n";
