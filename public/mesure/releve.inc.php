<?php
/**
 * HYDROFLASH — lecture des compteurs de contacts, commune au relevé (rapport.php)
 * et au récapitulatif mensuel envoyé par e-mail (recap.php).
 * Ce fichier ne fait que définir des fonctions ; il n'est jamais servi (voir le .htaccess du dossier).
 */

declare(strict_types=1);

const HF_MOIS_FR = [
    1 => 'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
    'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];

/** Dossier des compteurs, hors du site (www est remplacé à chaque mise en ligne). */
function hf_dossier_mesures(): string
{
    return dirname(__DIR__, 2) . '/mesures-hydroflash';
}

/** Intitulé « novembre 2026 » à partir de « 2026-11 ». */
function hf_titre_mois(string $cle): string
{
    [$a, $m] = array_pad(explode('-', $cle, 2), 2, '');
    return (HF_MOIS_FR[(int) $m] ?? $cle) . ' ' . $a;
}

/**
 * Totaux d'un mois (« 2026-11 »). Renvoie null si le mois n'a aucune mesure.
 * jours : [« 2026-11-30 » => [appels, demandes]], du plus récent au plus ancien.
 * pages_appel / pages_demande : [page => nombre], du plus fréquent au moins fréquent.
 */
function hf_releve_mois(string $mois): ?array
{
    $fichier = hf_dossier_mesures() . '/' . $mois . '.json';
    if (!preg_match('/^\d{4}-\d{2}$/', $mois) || !is_file($fichier)) {
        return null;
    }
    $donnees = json_decode((string) @file_get_contents($fichier), true);
    if (!is_array($donnees)) {
        return null;
    }
    krsort($donnees);

    $r = ['appels' => 0, 'demandes' => 0, 'jours' => [], 'pages_appel' => [], 'pages_demande' => []];
    foreach ($donnees as $jour => $parEvenement) {
        if (!is_array($parEvenement)) {
            continue;
        }
        $a = array_sum(array_map('intval', (array) ($parEvenement['appel'] ?? [])));
        $d = array_sum(array_map('intval', (array) ($parEvenement['demande'] ?? [])));
        $r['appels'] += $a;
        $r['demandes'] += $d;
        $r['jours'][(string) $jour] = [$a, $d];
        foreach ((array) ($parEvenement['appel'] ?? []) as $page => $n) {
            $r['pages_appel'][$page] = ($r['pages_appel'][$page] ?? 0) + (int) $n;
        }
        foreach ((array) ($parEvenement['demande'] ?? []) as $page => $n) {
            $r['pages_demande'][$page] = ($r['pages_demande'][$page] ?? 0) + (int) $n;
        }
    }
    arsort($r['pages_appel']);
    arsort($r['pages_demande']);
    return $r;
}

/** Mois disponibles (« 2026-11 »…), du plus récent au plus ancien. */
function hf_mois_disponibles(): array
{
    $d = hf_dossier_mesures();
    $f = is_dir($d) ? glob($d . '/*.json') : [];
    $mois = array_map(static fn (string $x): string => basename($x, '.json'), is_array($f) ? $f : []);
    rsort($mois);
    return $mois;
}
