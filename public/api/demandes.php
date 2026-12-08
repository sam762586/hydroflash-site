<?php
/**
 * HYDROFLASH — demandes reçues par le formulaire du site, mises à disposition du logiciel de devis.
 *
 * Le formulaire (envoi-demande.php) met chaque demande de côté dans hf-prive/file-logiciel (hors du site).
 * Le logiciel, ouvert sur un poste du bureau, vient les lire ici et les affiche dans un bandeau
 * « Demandes reçues par le site » ; « Traité » les efface du serveur.
 *
 * Accès : même preuve de connexion que l'envoi d'e-mails (en-tête X-HF-Jeton, jeton du logiciel). Le script la présente
 * à la base du logiciel : seuls les comptes que ses règles autorisent passent (e-mail validé et inscrit dans la liste
 * d'accès, ou compte propriétaire), et pas les techniciens (profil lu dans la liste d'accès).
 *
 * POST JSON :
 *   { "action": "lister" }                      → { ok, demandes: [ {id, recue, nom, tel, telE164, cp, type, urgent, message, origine, photo} ] }
 *   { "action": "photo", "id": "…" }            → { ok, photo: "data:image/jpeg;base64,…" }
 *   { "action": "acquitter", "ids": ["…", …] }  → { ok, effacees }
 */
declare(strict_types=1);

require __DIR__ . '/lib/Garde.php';

const PROJET_LOGICIEL   = 'hydroflash-devis';
const MAX_APPELS_HEURE  = 240;   // le logiciel interroge toutes les 90 s environ, sur quelques postes
const MAX_LISTE         = 50;

function repond(int $code, array $data): never {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data + ['version' => HF_API_VERSION], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/** config-mail.php, uniquement hors du site (comme envoi.php). */
function config(): array {
    $p = dirname(__DIR__, 2) . '/config-mail.php';
    if (is_file($p)) {
        $c = require $p;
        if (is_array($c)) return $c;
    }
    repond(500, ['ok' => false, 'erreur' => 'Configuration absente.']);
}

/** Partie lisible du jeton (la base vérifie sa signature : voir plus bas). */
function contenuJeton(string $jeton): ?array {
    $p = explode('.', $jeton);
    if (count($p) !== 3) return null;
    $j = base64_decode(strtr($p[1], '-_', '+/') . str_repeat('=', (4 - strlen($p[1]) % 4) % 4), true);
    $d = $j === false ? null : json_decode($j, true);
    return is_array($d) ? $d : null;
}

/** GET HTTPS avec le jeton. Renvoie [code HTTP (0 = injoignable), corps]. */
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

/**
 * Le compte qui présente ce jeton peut-il voir les demandes ? Renvoie [code, adresse].
 * 200 = oui ; 401 = jeton illisible ou périmé ; 403 = compte non autorisé ou technicien ; 503 = base injoignable.
 */
function compteBureau(string $jeton): array {
    if ($jeton === '' || strlen($jeton) > 4096 || !preg_match('/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/', $jeton)) return [401, ''];
    $d = contenuJeton($jeton);
    if (!$d || ($d['aud'] ?? '') !== PROJET_LOGICIEL || ($d['iss'] ?? '') !== 'https://securetoken.google.com/' . PROJET_LOGICIEL
        || (int)($d['exp'] ?? 0) < time() - 60) return [401, ''];
    $email = strtolower((string)($d['email'] ?? ''));
    if ($email === '') return [403, ''];
    /* La base vérifie la signature du jeton et n'ouvre la liste d'accès qu'aux comptes autorisés
       (dépôt hydroflash-logiciel, hfcloud/firestore.rules : match /acces/liste { allow get: if autorise(); }). */
    [$code, $corps] = appelHttp('https://firestore.googleapis.com/v1/projects/' . PROJET_LOGICIEL
        . '/databases/(default)/documents/acces/liste?mask.fieldPaths=roles', $jeton);
    if ($code === 401 || $code === 403) return [$code, $email];
    if ($code !== 200) return [503, $email];
    /* Profil : comme dans les règles, « bureau » par défaut ; un technicien ne voit pas les demandes. */
    $j = json_decode($corps, true);
    $roles = is_array($j) ? ($j['fields']['roles']['mapValue']['fields'] ?? []) : [];
    $profil = 'bureau';
    foreach (is_array($roles) ? $roles : [] as $adresse => $v) {
        if (strtolower((string)$adresse) === $email) $profil = (string)($v['stringValue'] ?? 'bureau');
    }
    return $profil === 'technicien' ? [403, $email] : [200, $email];
}

$cfg = config();
$prive = hf_dossier($cfg);
$file = dirname(__DIR__, 2) . '/hf-prive/file-logiciel';

/* ---- CORS : les origines déclarées dans la configuration (le logiciel) ---- */
$origine = $_SERVER['HTTP_ORIGIN'] ?? '';
$permises = $cfg['origines'] ?? [];
if ($origine !== '' && in_array($origine, $permises, true)) {
    header('Access-Control-Allow-Origin: ' . $origine);
    header('Vary: Origin');
    header('Access-Control-Allow-Headers: Content-Type, X-HF-Jeton');
    header('Access-Control-Allow-Methods: POST, OPTIONS');
    header('Access-Control-Max-Age: 86400');
}
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') { http_response_code(204); exit; }
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') repond(405, ['ok' => false, 'erreur' => 'Méthode non autorisée.']);
if ($origine !== '' && !in_array($origine, $permises, true)) repond(403, ['ok' => false, 'erreur' => 'Origine non autorisée.']);

/* ---- Qui demande ? ---- */
$jeton = trim((string)($_SERVER['HTTP_X_HF_JETON'] ?? ''));
[$code, $email] = compteBureau($jeton);
if ($code === 401) { usleep(300000); repond(401, ['ok' => false, 'erreur' => 'Connexion au logiciel expirée.']); }
if ($code === 403) { usleep(300000); repond(403, ['ok' => false, 'erreur' => 'Ce compte ne peut pas voir les demandes du site.']); }
if ($code !== 200) repond(503, ['ok' => false, 'erreur' => 'Vérification du compte impossible pour le moment.']);
if (!hf_quota($prive, 'demandes-' . substr(sha1($email), 0, 16), MAX_APPELS_HEURE)) {
    repond(429, ['ok' => false, 'erreur' => 'Trop de demandes cette heure-ci.']);
}

/* ---- Ce qui est demandé ---- */
$d = json_decode(file_get_contents('php://input') ?: '', true);
$action = is_array($d) ? (string)($d['action'] ?? '') : '';
$idOk = static fn ($id): bool => is_string($id) && preg_match('/^\d{8}-\d{6}-[0-9a-f]{12}$/', $id) === 1;

if ($action === 'lister') {
    $liste = [];
    $fichiers = glob($file . '/*.json') ?: [];
    sort($fichiers);
    foreach (array_slice($fichiers, -MAX_LISTE) as $f) {
        $x = json_decode((string)@file_get_contents($f), true);
        if (is_array($x) && $idOk($x['id'] ?? null)) $liste[] = $x;
    }
    repond(200, ['ok' => true, 'demandes' => $liste]);
}

if ($action === 'photo') {
    $id = $d['id'] ?? null;
    if (!$idOk($id)) repond(400, ['ok' => false, 'erreur' => 'Référence illisible.']);
    $f = $file . '/' . $id . '.jpg';
    if (!is_file($f)) repond(404, ['ok' => false, 'erreur' => 'Photo introuvable.']);
    repond(200, ['ok' => true, 'photo' => 'data:image/jpeg;base64,' . base64_encode((string)file_get_contents($f))]);
}

if ($action === 'acquitter') {
    $ids = is_array($d['ids'] ?? null) ? array_slice($d['ids'], 0, MAX_LISTE) : [];
    $n = 0;
    foreach ($ids as $id) {
        if (!$idOk($id)) continue;
        if (@unlink($file . '/' . $id . '.json')) $n++;
        @unlink($file . '/' . $id . '.jpg');
        hf_journal($prive, ['DEMANDE-TRAITEE', $id, $email]);
    }
    repond(200, ['ok' => true, 'effacees' => $n]);
}

repond(400, ['ok' => false, 'erreur' => 'Action inconnue.']);
