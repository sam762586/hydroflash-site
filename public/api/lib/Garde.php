<?php
/**
 * HYDROFLASH — garde-fous communs aux scripts de l'API (envoi.php, accuse.php).
 * Ce fichier ne fait que définir des fonctions ; il n'est jamais servi directement (voir api/.htaccess).
 *
 * - Dossier privé HORS du site (à côté de config-mail.php) : compteurs, marqueurs et journal n'y sont
 *   ni lisibles depuis le web ni effacés par un vidage de /tmp.
 * - Compteurs protégés par verrou et incrémentés AVANT l'envoi : des requêtes simultanées ne peuvent
 *   plus dépasser la limite.
 * - Journal quotidien, effacé au bout de 30 jours (il contient des adresses e-mail : durée limitée, RGPD).
 */
declare(strict_types=1);

const HF_JOURNAL_JOURS = 30;

/** Version du contrat d'API site ↔ logiciel (docs/API.md). Ajoutée à chaque réponse JSON (champ « version »).
    À augmenter à chaque changement incompatible (champ retiré ou renommé, sens modifié) ; un champ ajouté n'y oblige pas. */
const HF_API_VERSION = 1;

/** Dossier privé (créé en 0700). Par défaut : <dossier personnel>/hf-prive, à côté de config-mail.php. */
function hf_dossier(array $cfg): string {
    $d = (string)($cfg['dossier_prive'] ?? (dirname(__DIR__, 3) . '/hf-prive'));
    if (!is_dir($d)) @mkdir($d, 0700, true);
    if (!is_dir($d) || !is_writable($d)) {
        // Repli : /tmp du compte (moins bien, mais l'envoi reste possible). Signalé dans le journal PHP.
        error_log('HYDROFLASH : dossier privé indisponible (' . $d . '), repli sur le dossier temporaire.');
        $d = sys_get_temp_dir() . '/hf-prive-' . substr(sha1(__DIR__), 0, 12);
        if (!is_dir($d)) @mkdir($d, 0700, true);
    }
    return $d;
}

/**
 * Réserve une place dans une fenêtre d'une heure : renvoie true et compte l'envoi si la limite n'est pas atteinte,
 * false sinon. L'opération est atomique (verrou exclusif sur le fichier du compteur).
 */
function hf_quota(string $dossier, string $nom, int $max): bool {
    if ($max <= 0) return false;
    $f = $dossier . '/quota-' . preg_replace('/[^a-z0-9_-]/i', '_', $nom) . '-' . date('YmdH') . '.txt';
    $h = @fopen($f, 'c+');
    if ($h === false) return false;            // en cas de doute, on refuse
    try {
        if (!flock($h, LOCK_EX)) return false;
        $n = (int)stream_get_contents($h);
        if ($n >= $max) return false;
        ftruncate($h, 0); rewind($h); fwrite($h, (string)($n + 1)); fflush($h);
        return true;
    } finally {
        flock($h, LOCK_UN); fclose($h);
        @chmod($f, 0600);
        hf_menage($dossier, 'quota-', 2);
    }
}

/** Crée un marqueur de façon atomique : true la première fois, false s'il existait déjà. */
function hf_une_fois(string $dossier, string $cle): bool {
    $f = $dossier . '/marque-' . sha1($cle) . '.txt';
    $h = @fopen($f, 'x');
    if ($h === false) return false;
    fwrite($h, date('c')); fclose($h); @chmod($f, 0600);
    return true;
}

/** Retire un marqueur posé par hf_une_fois (par ex. si l'envoi a échoué, pour permettre un nouvel essai). */
function hf_retire(string $dossier, string $cle): void {
    @unlink($dossier . '/marque-' . sha1($cle) . '.txt');
}

/** Ajoute une ligne au journal du jour (0600) ; les journaux de plus de 30 jours sont effacés. */
function hf_journal(string $dossier, array $champs): void {
    $ligne = date('c') . "\t" . implode("\t", array_map(fn($c) => preg_replace('/[\x00-\x1F\x7F]+/u', ' ', (string)$c), $champs)) . "\n";
    $f = $dossier . '/journal-' . date('Y-m-d') . '.log';
    @file_put_contents($f, $ligne, FILE_APPEND | LOCK_EX);
    @chmod($f, 0600);
    hf_menage($dossier, 'journal-', HF_JOURNAL_JOURS * 24);
}

/** Efface les fichiers « préfixe* » plus vieux que $heures (une fois sur vingt environ, pour rester léger). */
function hf_menage(string $dossier, string $prefixe, int $heures): void {
    if (random_int(1, 20) !== 1) return;
    $limite = time() - $heures * 3600;
    foreach (glob($dossier . '/' . $prefixe . '*') ?: [] as $f) {
        if (is_file($f) && filemtime($f) < $limite) @unlink($f);
    }
}
