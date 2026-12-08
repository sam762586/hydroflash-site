<?php
/**
 * HYDROFLASH — fonctions communes aux agents IA (assistant.php pour le site, ia.php pour le logiciel).
 * Ce fichier ne fait que définir des fonctions ; il n'est jamais servi directement (voir api/.htaccess).
 *
 * Configuration HORS du site, dans le dossier personnel de l'hébergement (à côté de config-mail.php) :
 *   config-ia.php   → clé de l'API Anthropic, modèles, plafonds de dépense (modèle : server/config-ia.exemple.php)
 *   config-mail.php → SMTP (déjà en place pour le relais d'e-mails, réutilisé pour transmettre les demandes)
 * Un fichier du même nom déposé dans le site n'est jamais pris en compte.
 */
declare(strict_types=1);

const HF_IA_API = 'https://api.anthropic.com/v1/messages';
const HF_IA_VERSION = '2023-06-01';
const HF_PROJET_LOGICIEL = 'hydroflash-devis';

function hf_repond(int $code, array $data): never {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data + ['version' => HF_API_VERSION], JSON_UNESCAPED_UNICODE);
    exit;
}

/** Lit un fichier de configuration HORS du site (dossier parent de www/). */
function hf_config_hors_site(string $nom, bool $obligatoire = true): array {
    $p = dirname(__DIR__, 3) . '/' . $nom;
    if (is_file($p)) {
        $c = require $p;
        if (is_array($c)) return $c;
    }
    if ($obligatoire) hf_repond(503, ['ok' => false, 'erreur' => 'Service pas encore configuré.']);
    return [];
}

/** Configuration IA, avec des valeurs par défaut prudentes. */
function hf_ia_config(): array {
    $c = hf_config_hors_site('config-ia.php');
    $cle = (string)($c['anthropic_cle'] ?? '');
    if ($cle === '' || !str_starts_with($cle, 'sk-ant-')) hf_repond(503, ['ok' => false, 'erreur' => 'Service pas encore configuré.']);
    return $c + [
        'modele_assistant' => 'claude-haiku-5-5',
        'modele_logiciel'  => 'claude-sonnet-5-5',
        'assistant_actif'  => true,
        'origines'         => ['https://hydroflash.fr', 'https://www.hydroflash.fr'],
        'origines_logiciel'=> ['https://hydroflash-devis.web.app', 'https://hydroflash-devis.firebaseapp.com'],
        'max_assistant_ip_heure' => 40,    // messages par visiteur et par heure
        'max_assistant_heure'    => 300,   // messages tous visiteurs, par heure
        'max_assistant_jour'     => 1500,  // messages tous visiteurs, par jour (plafond de dépense)
        'max_demandes_ip_jour'   => 3,     // demandes transmises par visiteur et par jour
        'max_logiciel_compte_heure' => 120,
        'max_logiciel_jour'      => 800,
        'destinataire'           => 'contact@hydroflash.fr',
    ];
}

/** Compteur quotidien atomique (même principe que hf_quota de Garde.php, fenêtre d'une journée). */
function hf_quota_jour(string $dossier, string $nom, int $max): bool {
    if ($max <= 0) return false;
    $f = $dossier . '/quotaj-' . preg_replace('/[^a-z0-9_-]/i', '_', $nom) . '-' . date('Ymd') . '.txt';
    $h = @fopen($f, 'c+');
    if ($h === false) return false;
    try {
        if (!flock($h, LOCK_EX)) return false;
        $n = (int)stream_get_contents($h);
        if ($n >= $max) return false;
        ftruncate($h, 0); rewind($h); fwrite($h, (string)($n + 1)); fflush($h);
        return true;
    } finally {
        flock($h, LOCK_UN); fclose($h);
        @chmod($f, 0600);
        hf_menage($dossier, 'quotaj-', 72);
    }
}

/** Empreinte de l'adresse IP (jamais l'adresse en clair : RGPD). */
function hf_ip_empreinte(array $cfg): string {
    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? '');
    if (str_contains($ip, ':')) $ip = implode(':', array_slice(explode(':', $ip), 0, 4)); // bloc IPv6 /64
    return substr(hash_hmac('sha256', $ip, (string)($cfg['secret'] ?? 'hydroflash')), 0, 20);
}

/** CORS : n'ouvre la réponse qu'aux origines déclarées ; répond aux requêtes OPTIONS. */
function hf_cors(array $permises, string $entetes = 'Content-Type'): string {
    $origine = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
    if ($origine !== '' && in_array($origine, $permises, true)) {
        header('Access-Control-Allow-Origin: ' . $origine);
        header('Vary: Origin');
        header('Access-Control-Allow-Headers: ' . $entetes);
        header('Access-Control-Allow-Methods: POST, OPTIONS');
        header('Access-Control-Max-Age: 86400');
    }
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') { http_response_code(204); exit; }
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') hf_repond(405, ['ok' => false, 'erreur' => 'Méthode non autorisée.']);
    return $origine;
}

/** Corps JSON de la requête (taille bornée). */
function hf_lire_json(int $max): array {
    $brut = file_get_contents('php://input', false, null, 0, $max + 1) ?: '';
    if (strlen($brut) > $max) hf_repond(413, ['ok' => false, 'erreur' => 'Demande trop volumineuse.']);
    $d = json_decode($brut, true);
    if (!is_array($d)) hf_repond(400, ['ok' => false, 'erreur' => 'Demande illisible.']);
    return $d;
}

/**
 * Appel de l'API Anthropic (Messages). Renvoie le corps décodé, ou null en cas d'échec (journalisé).
 * La clé ne quitte jamais le serveur.
 */
function hf_claude(array $cfg, array $corps, string $dossier, int $delai = 45): ?array {
    $c = curl_init((string)($cfg['api_url'] ?? HF_IA_API)); // api_url : uniquement pour les essais locaux
    curl_setopt_array($c, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => [
            'content-type: application/json',
            'x-api-key: ' . (string)$cfg['anthropic_cle'],
            'anthropic-version: ' . HF_IA_VERSION,
        ],
        CURLOPT_POSTFIELDS => json_encode($corps, JSON_UNESCAPED_UNICODE),
        CURLOPT_TIMEOUT => $delai,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_FOLLOWLOCATION => false,
    ]);
    $rep = curl_exec($c);
    $code = (int)curl_getinfo($c, CURLINFO_RESPONSE_CODE);
    curl_close($c);
    $j = is_string($rep) ? json_decode($rep, true) : null;
    if ($code !== 200 || !is_array($j)) {
        $msg = is_array($j) ? (string)($j['error']['message'] ?? '') : '';
        hf_journal($dossier, ['IA-ECHEC', (string)($corps['model'] ?? ''), (string)$code, mb_substr($msg, 0, 200)]);
        $GLOBALS['hf_ia_erreur'] = 'HTTP ' . $code . ($msg !== '' ? ' : ' . mb_substr($msg, 0, 200) : '');
        return null;
    }
    return $j;
}

/** Texte de la réponse (blocs « text » concaténés). */
function hf_claude_texte(array $rep): string {
    $t = '';
    foreach (($rep['content'] ?? []) as $b) if (($b['type'] ?? '') === 'text') $t .= (string)$b['text'];
    return trim($t);
}

/** Premier appel d'outil de la réponse : [nom, entrée] ou null. */
function hf_claude_outil(array $rep): ?array {
    foreach (($rep['content'] ?? []) as $b) if (($b['type'] ?? '') === 'tool_use') return [(string)$b['name'], (array)($b['input'] ?? [])];
    return null;
}

/* ---------- Compte du logiciel (même vérification que envoi.php) ---------- */

function hf_jeton_contenu(string $jeton): ?array {
    $p = explode('.', $jeton);
    if (count($p) !== 3) return null;
    $j = base64_decode(strtr($p[1], '-_', '+/') . str_repeat('=', (4 - strlen($p[1]) % 4) % 4), true);
    $d = $j === false ? null : json_decode($j, true);
    return is_array($d) ? $d : null;
}

/**
 * Le compte qui présente ce jeton est-il autorisé dans le logiciel ? [code, adresse]
 * 200 = oui ; 401 = jeton illisible, périmé ou falsifié ; 403 = compte plus autorisé ; 503 = base injoignable.
 * C'est la base Firestore qui vérifie la signature du jeton : elle n'accepte de servir la liste d'accès qu'à un compte
 * inscrit (ou au propriétaire). Retirer une adresse dans le logiciel coupe donc aussi l'accès aux agents IA.
 */
function hf_compte_autorise(string $jeton): array {
    if ($jeton === '' || strlen($jeton) > 4096 || !preg_match('/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/', $jeton)) return [401, ''];
    $d = hf_jeton_contenu($jeton);
    if (!$d || ($d['aud'] ?? '') !== HF_PROJET_LOGICIEL || ($d['iss'] ?? '') !== 'https://securetoken.google.com/' . HF_PROJET_LOGICIEL
        || (int)($d['exp'] ?? 0) < time() - 60) return [401, ''];
    $email = strtolower((string)($d['email'] ?? ''));
    if ($email === '' || ($d['email_verified'] ?? false) !== true) return [403, $email];
    $c = curl_init('https://firestore.googleapis.com/v1/projects/' . HF_PROJET_LOGICIEL . '/databases/(default)/documents/acces/liste?mask.fieldPaths=emails');
    curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $jeton, 'Accept: application/json'],
        CURLOPT_TIMEOUT => 8, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_FOLLOWLOCATION => false]);
    curl_exec($c);
    $code = (int)curl_getinfo($c, CURLINFO_RESPONSE_CODE);
    curl_close($c);
    if ($code === 200) return [200, $email];
    if ($code === 401 || $code === 403) return [$code, $email];
    return [503, $email];
}

/* ---------- Envoi d'un e-mail par le SMTP déjà configuré pour le relais (config-mail.php) ---------- */

function hf_envoyer(array $mail, string $dest, string $sujet, string $corps, string $repondreA = ''): bool {
    require_once __DIR__ . '/Exception.php';
    require_once __DIR__ . '/PHPMailer.php';
    require_once __DIR__ . '/SMTP.php';
    $m = new \PHPMailer\PHPMailer\PHPMailer(true);
    try {
        $m->isSMTP();
        $m->Host       = (string)($mail['smtp_host'] ?? 'smtp.mail.ovh.net');
        $m->Port       = (int)($mail['smtp_port'] ?? 465);
        $m->SMTPAuth   = true;
        $m->Username   = (string)$mail['smtp_user'];
        $m->Password   = (string)$mail['smtp_pass'];
        $m->SMTPSecure = $m->Port === 587 ? \PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_STARTTLS : \PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_SMTPS;
        $m->CharSet    = 'UTF-8';
        $m->Timeout    = 20;
        $m->setFrom((string)$mail['smtp_user'], 'Assistant HYDROFLASH');
        if ($repondreA !== '' && filter_var($repondreA, FILTER_VALIDATE_EMAIL)) $m->addReplyTo($repondreA);
        $m->addAddress($dest);
        $m->Subject = preg_replace('/[\r\n]+/', ' ', $sujet);
        $m->isHTML(false);
        $m->Body = $corps;
        $m->send();
        return true;
    } catch (\Throwable $e) {
        return false;
    }
}

/* ---------- File d'attente du logiciel (même dossier et même format que envoi-demande.php) ---------- */

/**
 * Met une demande de l'assistant de côté pour le logiciel : elle apparaît au bureau dans le bandeau
 * « Demandes reçues par le site » (api/demandes.php), comme une demande du formulaire.
 * Même règle que le formulaire (envoi-demande.php) : activée par défaut, coupée seulement par
 * 'file_logiciel' => false dans config-hydroflash.php. Auparavant, l'absence de la clé (fichier écrit avant
 * l'arrivée de la file, le 03/12/2026) coupait la file pour l'assistant alors qu'elle restait active pour le formulaire.
 * Ne bloque jamais.
 */
function hf_ia_file_logiciel(array $fiche): void {
    $cfg = hf_config_hors_site('config-hydroflash.php', false);
    if (($cfg['file_logiciel'] ?? true) === false) return;
    try {
        $dossier = dirname(__DIR__, 3) . '/hf-prive/file-logiciel';
        if (!is_dir($dossier)) @mkdir($dossier, 0700, true);
        if (!is_dir($dossier) || !is_writable($dossier)) return;
        $id = date('Ymd-His') . '-' . bin2hex(random_bytes(6));
        $ancien = umask(0077);
        file_put_contents($dossier . '/' . $id . '.json', json_encode(['id' => $id, 'recue' => date(DATE_ATOM)] + $fiche + ['photo' => false],
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX);
        umask($ancien);
    } catch (\Throwable $e) {
        error_log('[hydroflash] assistant : file d\'attente du logiciel indisponible : ' . $e->getMessage());
    }
}
