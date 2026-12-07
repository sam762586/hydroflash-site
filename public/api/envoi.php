<?php
/**
 * HYDROFLASH — envoi d'e-mails depuis le logiciel.
 * Reçoit un message (et éventuellement un PDF) et l'envoie par le SMTP OVH.
 * La configuration et le mot de passe sont hors du site : ../../config-mail.php
 */
declare(strict_types=1);

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\SMTP;
use PHPMailer\PHPMailer\Exception as MailException;

require __DIR__ . '/lib/Exception.php';
require __DIR__ . '/lib/PHPMailer.php';
require __DIR__ . '/lib/SMTP.php';
require __DIR__ . '/lib/Garde.php';

const MAX_PJ    = 8388608;   // 8 Mo de pièce jointe
const MAX_CORPS = 20000;     // 20 000 caractères de message

/* Qui a le droit d'envoyer : toute personne connectée au logiciel ET toujours inscrite dans sa liste d'accès.
   Le logiciel joint à chaque demande la preuve de connexion du compte (jeton à durée courte) ; ce script la présente
   à la base du logiciel, qui répond oui ou non. Retirer une adresse dans le logiciel coupe donc aussi l'envoi d'e-mails. */
const PROJET_LOGICIEL = 'hydroflash-devis';
/* Avant cette date, les postes pas encore mis à jour (qui n'envoient que l'ancienne clé commune) restent acceptés.
   Ensuite, la clé seule ne suffit plus. La configuration peut avancer cette date, jamais la repousser
   (la clé figure dans le code du logiciel : elle ne doit plus suffire à envoyer après la transition). */
const CLE_SEULE_JUSQUAU = '2026-12-15';
/* Envois par heure : au total, et par compte. */
const MAX_HEURE_TOTAL  = 60;
const MAX_HEURE_COMPTE = 20;

function repond(int $code, array $data): never {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

/** Lit config-mail.php, uniquement HORS du site (dossier personnel de l'hébergement, au-dessus de www/).
    Un fichier du même nom déposé dans le site n'est jamais pris en compte. */
function config(): array {
    $p = dirname(__DIR__, 2) . '/config-mail.php';
    if (is_file($p)) {
        $c = require $p;
        if (is_array($c)) return $c;
    }
    repond(500, ['ok' => false, 'erreur' => 'Configuration absente : dépose config-mail.php hors du site.']);
}

/** Décode la partie lisible d'un jeton (sans rien conclure de sa validité : c'est la base qui tranche). */
function contenuJeton(string $jeton): ?array {
    $p = explode('.', $jeton);
    if (count($p) !== 3) return null;
    $j = base64_decode(strtr($p[1], '-_', '+/') . str_repeat('=', (4 - strlen($p[1]) % 4) % 4), true);
    $d = $j === false ? null : json_decode($j, true);
    return is_array($d) ? $d : null;
}

/** Appel HTTPS simple (cURL si disponible, sinon flux PHP). Renvoie [code HTTP, corps] ; code 0 si la base est injoignable. */
function appelHttp(string $url, string $jeton): array {
    $entetes = ['Authorization: Bearer ' . $jeton, 'Accept: application/json'];
    if (function_exists('curl_init')) {
        $c = curl_init($url);
        curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => $entetes, CURLOPT_TIMEOUT => 8, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_FOLLOWLOCATION => false]);
        $corps = curl_exec($c);
        $code = (int)curl_getinfo($c, CURLINFO_RESPONSE_CODE);
        curl_close($c);
        return [$code, is_string($corps) ? $corps : ''];
    }
    $ctx = stream_context_create(['http' => ['method' => 'GET', 'header' => implode("\r\n", $entetes), 'timeout' => 8, 'ignore_errors' => true]]);
    $r = @file_get_contents($url, false, $ctx);
    if ($r === false || empty($http_response_header[0])) return [0, ''];
    return [preg_match('#^HTTP/\S+\s+(\d{3})#', $http_response_header[0], $m) ? (int)$m[1] : 0, $r];
}

/** Adresses de la liste d'accès, lues dans la réponse de la base (tableau ou table d'adresses). null si format inconnu. */
function adressesListe(string $corps): ?array {
    $d = json_decode($corps, true);
    $champ = is_array($d) ? ($d['fields']['emails'] ?? null) : null;
    if (!is_array($champ)) return null;
    $out = [];
    if (isset($champ['arrayValue'])) {
        foreach (($champ['arrayValue']['values'] ?? []) as $v) {
            if (isset($v['stringValue'])) $out[] = strtolower(trim((string)$v['stringValue']));
        }
        return $out;
    }
    if (isset($champ['mapValue'])) {
        foreach (($champ['mapValue']['fields'] ?? []) as $cle => $v) $out[] = strtolower(trim((string)$cle));
        return $out;
    }
    return null;
}

/**
 * Le compte qui présente ce jeton est-il autorisé dans le logiciel ?
 * Renvoie [code, adresse] : 200 = oui ; 401 = jeton illisible ou périmé ; 403 = compte plus autorisé ; 503 = base injoignable.
 */
function compteAutorise(string $jeton, array $cfg): array {
    if ($jeton === '' || strlen($jeton) > 4096 || !preg_match('/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/', $jeton)) return [401, ''];
    $d = contenuJeton($jeton);
    $projet = (string)($cfg['projet_logiciel'] ?? PROJET_LOGICIEL);
    if (!$d || ($d['aud'] ?? '') !== $projet || ($d['iss'] ?? '') !== 'https://securetoken.google.com/' . $projet
        || (int)($d['exp'] ?? 0) < time() - 60) return [401, ''];
    $email = strtolower((string)($d['email'] ?? ''));
    if ($email === '') return [403, ''];
    if (!empty($cfg['exiger_email_verifie']) && ($d['email_verified'] ?? false) !== true) return [403, $email];
    /* La base vérifie elle-même la signature du jeton : elle refuse (401) un jeton falsifié ou périmé. */
    [$code, $corps] = appelHttp('https://firestore.googleapis.com/v1/projects/' . rawurlencode($projet)
        . '/databases/(default)/documents/acces/liste?mask.fieldPaths=emails', $jeton);
    if ($code === 200) {
        /* Contrôle supplémentaire, indépendant des règles de la base : l'adresse du compte doit figurer dans la liste.
           (Sans lui, si la base laissait lire la liste à n'importe quel compte, une simple inscription suffirait.) */
        $liste = adressesListe($corps);
        if ($liste === null) {
            error_log('HYDROFLASH envoi.php : format de la liste d\'accès non reconnu, contrôle d\'adresse non appliqué.');
            return [200, $email];
        }
        return in_array($email, $liste, true) ? [200, $email] : [403, $email];
    }
    if ($code === 401) return [401, $email];
    if ($code === 403) return [403, $email];
    return [503, $email];
}

$cfg = config();
$prive = hf_dossier($cfg);

/* ---- CORS : seules les origines déclarées peuvent appeler ce script ---- */
$origine = $_SERVER['HTTP_ORIGIN'] ?? '';
$permises = $cfg['origines'] ?? [];
if ($origine !== '' && in_array($origine, $permises, true)) {
    header('Access-Control-Allow-Origin: ' . $origine);
    header('Vary: Origin');
    header('Access-Control-Allow-Headers: Content-Type, X-HF-Cle, X-HF-Jeton, Authorization');
    header('Access-Control-Allow-Methods: POST, OPTIONS');
    header('Access-Control-Max-Age: 86400');
}
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') { http_response_code(204); exit; }
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') repond(405, ['ok' => false, 'erreur' => 'Méthode non autorisée.']);
if ($origine !== '' && !in_array($origine, $permises, true)) repond(403, ['ok' => false, 'erreur' => 'Origine non autorisée.']);

/* ---- Qui envoie ? ---- */
/* La preuve de connexion arrive dans l'en-tête X-HF-Jeton (l'en-tête « Authorization » est souvent retiré par l'hébergeur
   avant d'atteindre le script ; il est lu en secours s'il arrive). */
$jeton = trim((string)($_SERVER['HTTP_X_HF_JETON'] ?? ''));
if ($jeton === '') {
    $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? ($_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    $jeton = is_string($auth) && stripos($auth, 'Bearer ') === 0 ? trim(substr($auth, 7)) : '';
}
/* Ancienne méthode (clé commune) : tolérée jusqu'à la date limite, le temps que tous les postes soient à jour. */
$cle = $_SERVER['HTTP_X_HF_CLE'] ?? '';
$attendue = (string)($cfg['cle'] ?? '');
$limiteCle = min(CLE_SEULE_JUSQUAU, (string)($cfg['cle_seule_jusquau'] ?? CLE_SEULE_JUSQUAU));
$cleValable = $attendue !== '' && strlen($attendue) >= 20 && !str_contains($attendue, 'REMPLACE-MOI') && is_string($cle) && hash_equals($attendue, $cle)
    && date('Y-m-d') <= $limiteCle;
$expediteur = '';
if ($jeton !== '') {
    [$code, $expediteur] = compteAutorise($jeton, $cfg);
    if ($code === 401) { usleep(300000); repond(401, ['ok' => false, 'erreur' => 'Connexion au logiciel expirée : recharge le logiciel puis réessaie.']); }
    if ($code === 403) { usleep(300000); repond(403, ['ok' => false, 'erreur' => 'Ce compte n’est plus autorisé à envoyer des e-mails.']); }
    if ($code !== 200) {
        /* La base du logiciel ne répond pas : pendant la transition seulement, l'ancienne clé dépanne. */
        if (!$cleValable) repond(503, ['ok' => false, 'erreur' => 'Vérification du compte impossible pour le moment. Réessaie dans un instant.']);
        $expediteur = 'cle-commune (' . $expediteur . ', non vérifié)';
    }
} else {
    if (!$cleValable) {
        usleep(300000);
        repond(401, ['ok' => false, 'erreur' => 'Envoi refusé : mets le logiciel à jour (recharge la page), puis réessaie.']);
    }
    $expediteur = 'cle-commune';
}

/* ---- Garde-fou : nombre d'envois par heure, au total et par compte (compté avant l'envoi, sous verrou) ---- */
$maxTotal  = min(MAX_HEURE_TOTAL,  max(1, (int)($cfg['max_heure'] ?? MAX_HEURE_TOTAL)));
$maxCompte = min(MAX_HEURE_COMPTE, max(1, (int)($cfg['max_heure_compte'] ?? MAX_HEURE_COMPTE)));
if (!hf_quota($prive, 'envoi-compte-' . substr(sha1($expediteur), 0, 16), $maxCompte)
    || !hf_quota($prive, 'envoi-total', $maxTotal)) {
    repond(429, ['ok' => false, 'erreur' => 'Trop d’envois cette heure-ci. Réessaie plus tard.']);
}

/* ---- Lecture de la demande ---- */
$brut = file_get_contents('php://input') ?: '';
$d = json_decode($brut, true);
if (!is_array($d)) repond(400, ['ok' => false, 'erreur' => 'Demande illisible.']);

$dest   = trim((string)($d['dest'] ?? ''));
$sujet  = trim((string)($d['sujet'] ?? ''));
$corps  = (string)($d['corps'] ?? '');
$copie  = trim((string)($d['copie'] ?? ''));

if (!filter_var($dest, FILTER_VALIDATE_EMAIL)) repond(400, ['ok' => false, 'erreur' => 'Adresse du destinataire invalide.']);
if ($copie !== '' && !filter_var($copie, FILTER_VALIDATE_EMAIL)) repond(400, ['ok' => false, 'erreur' => 'Adresse en copie invalide.']);
if ($sujet === '' || mb_strlen($sujet) > 300) repond(400, ['ok' => false, 'erreur' => 'Objet manquant ou trop long.']);
if ($corps === '' || mb_strlen($corps) > MAX_CORPS) repond(400, ['ok' => false, 'erreur' => 'Message manquant ou trop long.']);
// pas d'injection d'en-têtes
if (preg_match('/[\r\n]/', $sujet . $dest . $copie)) repond(400, ['ok' => false, 'erreur' => 'Caractères interdits.']);

/* ---- Pièce jointe : un PDF, et rien d'autre ---- */
$pj = null;
if (!empty($d['piece']) && is_array($d['piece'])) {
    $nom = (string)($d['piece']['nom'] ?? 'document.pdf');
    $nom = preg_replace('/[^A-Za-z0-9._ -]/', '_', $nom) ?: 'document.pdf';
    if (!preg_match('/\.pdf$/i', $nom)) $nom .= '.pdf';
    $b64 = (string)($d['piece']['contenu'] ?? '');
    $bin = base64_decode($b64, true);
    if ($bin === false) repond(400, ['ok' => false, 'erreur' => 'Pièce jointe illisible.']);
    if (strlen($bin) > MAX_PJ) repond(413, ['ok' => false, 'erreur' => 'Pièce jointe trop lourde (8 Mo maximum).']);
    if (substr($bin, 0, 4) !== '%PDF') repond(400, ['ok' => false, 'erreur' => 'Seuls les PDF sont acceptés.']);
    $pj = ['nom' => $nom, 'bin' => $bin];
}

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

    // L'expéditeur vient TOUJOURS de la configuration, jamais de la demande.
    $m->setFrom((string)$cfg['smtp_user'], (string)($cfg['from_nom'] ?? 'HYDROFLASH'));
    $m->addReplyTo((string)$cfg['smtp_user'], (string)($cfg['from_nom'] ?? 'HYDROFLASH'));
    $m->addAddress($dest);
    if ($copie !== '') $m->addCC($copie);

    $m->Subject = $sujet;
    $m->isHTML(false);
    $m->Body = $corps;
    if ($pj) $m->addStringAttachment($pj['bin'], $pj['nom'], PHPMailer::ENCODING_BASE64, 'application/pdf');

    $m->send();
} catch (MailException|Throwable $e) {
    hf_journal($prive, ['ENVOI-ECHEC', $expediteur, $dest, $m->ErrorInfo]);
    repond(502, ['ok' => false, 'erreur' => 'L’envoi a échoué côté serveur de messagerie.']);
}

hf_journal($prive, ['ENVOI-OK', $expediteur, $dest, $sujet, $pj ? $pj['nom'] : '']);

repond(200, ['ok' => true, 'dest' => $dest, 'piece' => $pj ? $pj['nom'] : null]);
