<?php
/**
 * HYDROFLASH — accusé de réception d'une rétractation faite en ligne
 * (articles L221-21 et D221-5 du Code de la consommation, en vigueur depuis le 19 juin 2026).
 *
 * La page du devis signé appelle ce script avec la seule référence du lien. Le script :
 *   1. relit lui-même le lien dans la base du logiciel (lecture publique d'un lien signé, comme le fait la page) ;
 *   2. vérifie qu'une rétractation y est enregistrée (l'heure est celle que la base a posée) ;
 *   3. compose l'accusé à partir de CE QUE LA BASE CONTIENT, jamais de la demande reçue ;
 *   4. l'envoie à l'adresse que le client a indiquée, avec une copie cachée à l'entreprise ;
 *   5. n'envoie qu'une fois par rétractation.
 * L'appelant ne fournit aucun secret et ne choisit ni le destinataire ni le texte : ce script ne peut pas servir à écrire à n'importe qui.
 * La configuration (messagerie, origines permises) est celle de envoi.php : ../../config-mail.php
 */
declare(strict_types=1);

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception as MailException;

require __DIR__ . '/lib/Exception.php';
require __DIR__ . '/lib/PHPMailer.php';
require __DIR__ . '/lib/SMTP.php';
require __DIR__ . '/lib/Garde.php';

const PROJET_LOGICIEL   = 'hydroflash-devis';
const MAX_ACCUSES_HEURE = 30;      // garde-fou : nombre d'accusés envoyés par heure, tous liens confondus
const MAX_ACCUSES_LIEN  = 3;       // et pour un même devis

function repond(int $code, array $data): never {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data + ['version' => HF_API_VERSION], JSON_UNESCAPED_UNICODE);
    exit;
}

/** Lit config-mail.php, uniquement HORS du site (comme envoi.php). */
function config(): array {
    $p = dirname(__DIR__, 2) . '/config-mail.php';
    if (is_file($p)) {
        $c = require $p;
        if (is_array($c)) return $c;
    }
    repond(500, ['ok' => false, 'erreur' => 'Configuration absente.']);
}

/** Lecture HTTPS sans identifiant. Renvoie [code HTTP (0 = injoignable), corps]. */
function lire(string $url): array {
    if (function_exists('curl_init')) {
        $c = curl_init($url);
        curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => ['Accept: application/json'], CURLOPT_TIMEOUT => 8, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_FOLLOWLOCATION => false]);
        $r = curl_exec($c);
        $code = (int)curl_getinfo($c, CURLINFO_RESPONSE_CODE);
        curl_close($c);
        return [$code, is_string($r) ? $r : ''];
    }
    $ctx = stream_context_create(['http' => ['method' => 'GET', 'header' => "Accept: application/json", 'timeout' => 8, 'ignore_errors' => true]]);
    $r = @file_get_contents($url, false, $ctx);
    if ($r === false || empty($http_response_header[0])) return [0, ''];
    return [preg_match('#^HTTP/\S+\s+(\d{3})#', $http_response_header[0], $m) ? (int)$m[1] : 0, $r];
}

/** Valeur d'un champ de la base (texte, booléen, heure, sous-fiche). */
function val(?array $v): mixed {
    if ($v === null) return null;
    if (array_key_exists('stringValue', $v)) return (string)$v['stringValue'];
    if (array_key_exists('booleanValue', $v)) return (bool)$v['booleanValue'];
    if (array_key_exists('timestampValue', $v)) return (string)$v['timestampValue'];
    if (array_key_exists('integerValue', $v)) return (int)$v['integerValue'];
    if (array_key_exists('doubleValue', $v)) return (float)$v['doubleValue'];
    if (array_key_exists('mapValue', $v)) { $o = []; foreach (($v['mapValue']['fields'] ?? []) as $k => $x) $o[$k] = val($x); return $o; }
    return null;
}

/** Texte sur une ligne, sans caractère de commande. */
function net(mixed $s, int $max = 160): string {
    $t = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', (string)($s ?? '')) ?? '';
    return mb_substr(trim($t), 0, $max);
}
function jourFr(string $iso): string { return preg_match('/^(\d{4})-(\d{2})-(\d{2})/', $iso, $m) ? $m[3] . '/' . $m[2] . '/' . $m[1] : ''; }
/** Heure posée par la base → date et heure de Paris. */
function paris(string $iso): ?DateTimeImmutable {
    try { return (new DateTimeImmutable($iso))->setTimezone(new DateTimeZone('Europe/Paris')); } catch (Throwable $e) { return null; }
}

$cfg = config();
$prive = hf_dossier($cfg);

/* ---- CORS : seules les origines déclarées (le logiciel et ses pages) peuvent appeler ce script ---- */
$origine = $_SERVER['HTTP_ORIGIN'] ?? '';
$permises = $cfg['origines'] ?? [];
if ($origine !== '' && in_array($origine, $permises, true)) {
    header('Access-Control-Allow-Origin: ' . $origine);
    header('Vary: Origin');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Allow-Methods: POST, OPTIONS');
    header('Access-Control-Max-Age: 86400');
}
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') { http_response_code(204); exit; }
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') repond(405, ['ok' => false, 'erreur' => 'Méthode non autorisée.']);
if ($origine !== '' && !in_array($origine, $permises, true)) repond(403, ['ok' => false, 'erreur' => 'Origine non autorisée.']);

/* ---- La demande : la référence du lien, et rien d'autre ---- */
$d = json_decode(file_get_contents('php://input') ?: '', true);
$lien = is_array($d) ? (string)($d['lien'] ?? '') : '';
if (!preg_match('/^[A-Za-z0-9_-]{6,80}$/', $lien)) { usleep(300000); repond(400, ['ok' => false, 'erreur' => 'Référence de devis illisible.']); }

/* ---- Garde-fou horaire par devis (le garde-fou global est compté juste avant l'envoi) ---- */
if (!hf_quota($prive, 'accuse-lien-' . substr(sha1($lien), 0, 16), MAX_ACCUSES_LIEN * 4)) {
    repond(429, ['ok' => false, 'erreur' => 'Trop de demandes cette heure-ci. Réessayez plus tard.']);
}

/* ---- Le lien, relu dans la base ---- */
$projet = (string)($cfg['projet_logiciel'] ?? PROJET_LOGICIEL);
$base = 'https://firestore.googleapis.com';
$champs = ['numero', 'date', 'accepteLe', 'accepteServeur', 'prot', 'revoque', 'choix', 'trappe', 'execImm', 'urgent', 'formules.urgent',
           'retractLe', 'retractServeur', 'retractNom', 'retractEmail', 'soc.nom', 'soc.tel', 'soc.email', 'cgv.nom', 'cgv.tel', 'cgv.email'];
$url = $base . '/v1/projects/' . rawurlencode($projet) . '/databases/(default)/documents/partages/' . rawurlencode($lien)
     . '?' . implode('&', array_map(fn($c) => 'mask.fieldPaths=' . rawurlencode($c), $champs));
[$code, $corps] = lire($url);
if ($code === 403 || $code === 404) { usleep(300000); repond(404, ['ok' => false, 'erreur' => 'Devis introuvable.']); }
if ($code !== 200) repond(503, ['ok' => false, 'erreur' => 'Vérification impossible pour le moment. Réessayez dans un instant.']);
$j = json_decode($corps, true);
$f = val(['mapValue' => ['fields' => (is_array($j) ? ($j['fields'] ?? []) : [])]]) ?? [];

$quand = paris((string)($f['retractServeur'] ?? ''));
$dest  = net($f['retractEmail'] ?? '', 160);
if (empty($f['accepteLe']) || ($f['prot'] ?? false) !== true || !$quand || !filter_var($dest, FILTER_VALIDATE_EMAIL)) {
    repond(409, ['ok' => false, 'erreur' => 'Aucune rétractation n’est enregistrée pour ce devis.']);
}

/* ---- Un seul envoi par rétractation (marqueur posé de façon atomique : deux appels simultanés n'envoient qu'une fois) ---- */
$marque = 'accuse|' . $lien . '|' . (string)$f['retractServeur'];
if (!hf_une_fois($prive, $marque)) repond(200, ['ok' => true, 'deja' => true]);
$maxTotal = min(MAX_ACCUSES_HEURE, max(1, (int)($cfg['max_accuses_heure'] ?? MAX_ACCUSES_HEURE)));
if (!hf_quota($prive, 'accuse-envoi-lien-' . substr(sha1($lien), 0, 16), MAX_ACCUSES_LIEN)
    || !hf_quota($prive, 'accuse-total', $maxTotal)) {
    hf_retire($prive, $marque);
    repond(429, ['ok' => false, 'erreur' => 'Trop de demandes cette heure-ci. Réessayez plus tard.']);
}

/* ---- Le texte : contenu de la déclaration, date et heure (art. D221-5) ---- */
$soc    = is_array($f['soc'] ?? null) ? $f['soc'] : [];
$cgv    = is_array($f['cgv'] ?? null) ? $f['cgv'] : [];
$nomSoc = net($soc['nom'] ?? ($cgv['nom'] ?? ''), 80) ?: 'HYDROFLASH';
$telSoc = net($soc['tel'] ?? ($cgv['tel'] ?? ''), 40);
$malSoc = net($soc['email'] ?? ($cgv['email'] ?? ''), 120);
$numero = net($f['numero'] ?? '', 60);
$nom    = net($f['retractNom'] ?? '', 120);
$signe  = paris((string)($f['accepteServeur'] ?? ''));
$noms   = ['essentiel' => 'Essentiel', 'confort' => 'Confort', 'serenite' => 'Sérénité'];
$formules = is_array($f['formules'] ?? null);
$choix  = (string)($f['choix'] ?? '');
/* Sur quoi porte la rétractation : même règle que la page (formules.js, retractPortee). */
if ($formules) {
    $portee = (($f['formules']['urgent'] ?? true) === false) ? 'tout' : (($choix === 'confort' || $choix === 'serenite' || !empty($f['trappe'])) ? 'ajouts' : '');
} else {
    $portee = !empty($f['urgent']) ? 'hors-urgence' : 'tout';
}
$textePortee = [
    'ajouts' => 'Elle porte sur ce qui s’ajoute au débouchage (caméra, curage, rapport, option) : le débouchage d’urgence que vous avez demandé n’ouvre pas droit à rétractation (art. L221-28, 8°).',
    'hors-urgence' => 'Elle ne porte pas sur les travaux urgents que vous avez expressément demandés, dans la limite de ce qui était strictement nécessaire pour répondre à l’urgence (art. L221-28, 8°).',
    'tout' => 'Elle porte sur l’ensemble des prestations de ce devis.',
][$portee] ?? '';

$lignes = array_filter([
    'Bonjour,',
    '',
    $nomSoc . ' a bien reçu votre déclaration de rétractation, transmise en ligne le ' . $quand->format('d/m/Y') . ' à ' . $quand->format('H:i:s') . ' (heure de Paris).',
    '',
    'Contenu de votre déclaration :',
    '• Nom et prénom : ' . $nom,
    '• Contrat : devis n° ' . $numero . (jourFr((string)($f['date'] ?? '')) ? ' du ' . jourFr((string)$f['date']) : '') . ($signe ? ', accepté en ligne le ' . $signe->format('d/m/Y') : '')
        . ($formules ? ' (formule ' . ($noms[$choix] ?? 'Essentiel') . ')' : ''),
    '• Adresse électronique indiquée pour cet accusé de réception : ' . $dest,
    '',
    $textePortee,
    !empty($f['execImm']) ? 'Vous aviez demandé que les prestations commencent avant la fin du délai : la part déjà réalisée au moment de votre rétractation reste due ; des prestations entièrement réalisées ne peuvent plus faire l’objet d’une rétractation (art. L221-25 et L221-28, 1°).' : null,
    '',
    'Conservez ce message : il prouve la date et l’heure de votre rétractation.',
    '',
    $nomSoc . ($telSoc !== '' ? ' — ' . $telSoc : '') . ($malSoc !== '' ? ' — ' . $malSoc : ''),
], fn($x) => $x !== null);
$sujet = 'Accusé de réception de votre rétractation — devis n° ' . $numero;

/* ---- Envoi ---- */
$m = new PHPMailer(true);
try {
    $m->isSMTP();
    $m->Host       = (string)($cfg['smtp_host'] ?? 'smtp.mail.ovh.net');
    $m->Port       = (int)($cfg['smtp_port'] ?? 465);
    $m->SMTPAuth   = true;
    $m->Username   = (string)$cfg['smtp_user'];
    $m->Password   = (string)$cfg['smtp_pass'];
    $m->SMTPSecure = $m->Port === 587 ? PHPMailer::ENCRYPTION_STARTTLS : PHPMailer::ENCRYPTION_SMTPS;
    $m->CharSet    = 'UTF-8';
    $m->Timeout    = 20;

    // L'expéditeur vient TOUJOURS de la configuration ; l'entreprise reçoit une copie cachée (elle est ainsi prévenue aussitôt).
    $m->setFrom((string)$cfg['smtp_user'], (string)($cfg['from_nom'] ?? 'HYDROFLASH'));
    $m->addReplyTo((string)$cfg['smtp_user'], (string)($cfg['from_nom'] ?? 'HYDROFLASH'));
    $m->addAddress($dest);
    $m->addBCC((string)$cfg['smtp_user']);

    $m->Subject = $sujet;
    $m->isHTML(false);
    $m->Body = implode("\n", $lignes);

    $m->send();
} catch (MailException|Throwable $e) {
    hf_retire($prive, $marque);   // un nouvel essai reste possible
    hf_journal($prive, ['ACCUSE-ECHEC', $lien, $dest, $m->ErrorInfo]);
    repond(502, ['ok' => false, 'erreur' => 'L’envoi a échoué côté serveur de messagerie.']);
}

hf_journal($prive, ['ACCUSE-OK', $lien, $dest, $sujet]);

repond(200, ['ok' => true]);
