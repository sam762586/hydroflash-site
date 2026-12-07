<?php
/**
 * HYDROFLASH — récapitulatif mensuel des contacts, envoyé par e-mail à l'entreprise.
 *
 * Appelé le 1er de chaque mois par GitHub Actions (.github/workflows/recap-mensuel.yml),
 * il envoie les chiffres du mois écoulé : clics sur le numéro, demandes envoyées,
 * pages d'origine, comparaison avec le mois d'avant.
 *
 * Sans mot de passe, et sans risque :
 *  - il n'envoie QUE le mois écoulé, et une seule fois (marqueur posé avant l'envoi) ;
 *  - le destinataire vient de la configuration du serveur, jamais de la demande ;
 *  - il ne renvoie aucun chiffre à l'appelant ;
 *  - au plus 5 tentatives par heure (en cas d'échec d'envoi, une nouvelle tentative reste possible).
 *
 * Destinataire : « recap_destinataire » dans config-mail.php (hors du site), à défaut la boîte d'envoi.
 */

declare(strict_types=1);

date_default_timezone_set('Europe/Paris');

use PHPMailer\PHPMailer\PHPMailer;

require __DIR__ . '/releve.inc.php';
require __DIR__ . '/../api/lib/Exception.php';
require __DIR__ . '/../api/lib/PHPMailer.php';
require __DIR__ . '/../api/lib/SMTP.php';
require __DIR__ . '/../api/lib/Garde.php';

const HF_PAGES_RECAP = 5;

function hf_repond(int $code, array $data): never
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Robots-Tag: noindex, nofollow');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    hf_repond(405, ['ok' => false]);
}

$chemin = dirname(__DIR__, 2) . '/config-mail.php';
$cfg = is_file($chemin) ? require $chemin : null;
if (!is_array($cfg) || empty($cfg['smtp_user']) || empty($cfg['smtp_pass'])) {
    hf_repond(500, ['ok' => false, 'erreur' => 'configuration absente']);
}
$prive = hf_dossier($cfg);
if (!hf_quota($prive, 'recap-tentatives', 5)) {
    hf_repond(429, ['ok' => false]);
}

$mois    = date('Y-m', strtotime('first day of last month'));
$avant   = date('Y-m', strtotime('first day of -2 months'));
$marque  = 'recap-mensuel|' . $mois;
if (!hf_une_fois($prive, $marque)) {
    hf_repond(200, ['ok' => true, 'deja' => true, 'mois' => $mois]);
}

$r = hf_releve_mois($mois) ?? ['appels' => 0, 'demandes' => 0, 'jours' => [], 'pages_appel' => [], 'pages_demande' => []];
$p = hf_releve_mois($avant);

/** « 12 (contre 8 en octobre) ». */
$compare = static function (int $n, ?int $ancien) use ($avant): string {
    if ($ancien === null) {
        return (string) $n;
    }
    return $n . ' (contre ' . $ancien . ' en ' . explode(' ', hf_titre_mois($avant))[0] . ')';
};

$titre = hf_titre_mois($mois);
$l = [];
$l[] = 'Bonjour,';
$l[] = '';
$l[] = 'Voici les contacts venus du site hydroflash.fr en ' . $titre . '.';
$l[] = '';
$l[] = '  Clics sur le numéro de téléphone : ' . $compare($r['appels'], $p['appels'] ?? null);
$l[] = '  Demandes envoyées par formulaire : ' . $compare($r['demandes'], $p['demandes'] ?? null);

if ($r['appels'] + $r['demandes'] === 0) {
    $l[] = '';
    $l[] = 'Aucun contact mesuré ce mois-ci.';
    $l[] = 'Tant que le site est en préparation (protégé par mot de passe), c\'est normal.';
} else {
    $meilleur = '';
    $max = 0;
    foreach ($r['jours'] as $jour => [$a, $d]) {
        if ($a + $d > $max) {
            $max = $a + $d;
            $meilleur = $jour;
        }
    }
    if ($meilleur !== '') {
        $l[] = '';
        $l[] = 'Journée la plus active : le ' . (int) substr($meilleur, 8, 2) . ' ' . explode(' ', $titre)[0]
            . ' (' . $max . ' contact' . ($max > 1 ? 's' : '') . ').';
    }
    foreach (['pages_appel' => 'Pages d\'où l\'on vous appelle', 'pages_demande' => 'Pages d\'où partent les demandes'] as $cle => $intitule) {
        if ($r[$cle] === []) {
            continue;
        }
        $l[] = '';
        $l[] = $intitule . ' :';
        foreach (array_slice($r[$cle], 0, HF_PAGES_RECAP, true) as $page => $n) {
            $l[] = sprintf('  %4d  https://hydroflash.fr%s', $n, $page);
        }
    }
}

$l[] = '';
$l[] = 'Détail jour par jour : https://hydroflash.fr/mesure/rapport.php?mois=' . $mois;
$l[] = '(même identifiant et mot de passe que le site en préparation)';
$l[] = '';
$l[] = 'Ce relevé ne compte ni visiteur, ni cookie, ni adresse IP : seulement les clics sur le numéro';
$l[] = 'et les demandes envoyées. Un clic sur le numéro ne garantit pas que l\'appel a abouti.';
$l[] = 'Le nombre de visites est dans l\'espace client OVH : Hébergements > Statistiques et logs.';
$l[] = '';
$l[] = '-- ';
$l[] = 'Message automatique du site hydroflash.fr, envoyé le 1er de chaque mois.';

$dest = (string) ($cfg['recap_destinataire'] ?? $cfg['smtp_user']);
if (!filter_var($dest, FILTER_VALIDATE_EMAIL)) {
    hf_retire($prive, $marque);
    hf_repond(500, ['ok' => false, 'erreur' => 'destinataire invalide']);
}

$m = new PHPMailer(true);
try {
    $m->isSMTP();
    $m->Host       = (string) ($cfg['smtp_host'] ?? 'smtp.mail.ovh.net');
    $m->Port       = (int) ($cfg['smtp_port'] ?? 465);
    $m->SMTPAuth   = true;
    $m->Username   = (string) $cfg['smtp_user'];
    $m->Password   = (string) $cfg['smtp_pass'];
    $m->SMTPSecure = $m->Port === 587 ? PHPMailer::ENCRYPTION_STARTTLS : PHPMailer::ENCRYPTION_SMTPS;
    $m->CharSet    = 'UTF-8';
    $m->Timeout    = 20;
    $m->setFrom((string) $cfg['smtp_user'], 'Site HYDROFLASH');
    $m->addAddress($dest);
    $m->Subject = 'Contacts du site : ' . $titre . ' — ' . $r['appels'] . ' appel' . ($r['appels'] > 1 ? 's' : '')
        . ', ' . $r['demandes'] . ' demande' . ($r['demandes'] > 1 ? 's' : '');
    $m->isHTML(false);
    $m->Body = implode("\n", $l) . "\n";
    $m->send();
} catch (Throwable $e) {
    hf_retire($prive, $marque);
    hf_journal($prive, ['RECAP-ECHEC', $mois, $dest, $m->ErrorInfo]);
    hf_repond(502, ['ok' => false, 'erreur' => 'envoi impossible']);
}

hf_journal($prive, ['RECAP-OK', $mois, $dest]);
hf_repond(200, ['ok' => true, 'mois' => $mois]);
