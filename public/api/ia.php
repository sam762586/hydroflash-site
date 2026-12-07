<?php
/**
 * HYDROFLASH — agents IA du logiciel (hydroflash-devis.web.app et appli PC).
 *
 *  action « itv »     (agent 2) : une photo de caméra → proposition d'observation (code NF EN 13508-2, gravité,
 *                                 position horaire, commentaire). Le technicien valide ou corrige : rien n'est figé.
 *  action « relance » (agent 3) : un devis sans réponse → brouillon d'e-mail de relance, que le bureau relit avant envoi.
 *
 * Accès : uniquement un compte connecté au logiciel ET toujours inscrit dans sa liste d'accès (même contrôle que
 * envoi.php : c'est la base du logiciel qui vérifie le jeton). La clé de l'API reste sur le serveur (config-ia.php).
 */
declare(strict_types=1);

require __DIR__ . '/lib/Garde.php';
require __DIR__ . '/lib/Ia.php';

const MAX_REQUETE_IA = 3500000;   // une photo réduite (~1 Mo en base64) + le contexte

$cfg = hf_ia_config();
$prive = hf_dossier($cfg);
$origine = hf_cors((array)$cfg['origines_logiciel'], 'Content-Type, X-HF-Jeton');
if ($origine !== '' && !in_array($origine, (array)$cfg['origines_logiciel'], true)) hf_repond(403, ['ok' => false, 'erreur' => 'Origine non autorisée.']);

/* ---- Qui demande ? ---- */
$jeton = trim((string)($_SERVER['HTTP_X_HF_JETON'] ?? ''));
[$code, $compte] = hf_compte_autorise($jeton);
if ($code === 401) { usleep(300000); hf_repond(401, ['ok' => false, 'erreur' => 'Connexion au logiciel expirée : recharge puis réessaie.']); }
if ($code === 403) { usleep(300000); hf_repond(403, ['ok' => false, 'erreur' => 'Ce compte n’est pas autorisé.']); }
if ($code !== 200) hf_repond(503, ['ok' => false, 'erreur' => 'Vérification du compte impossible pour le moment.']);

if (!hf_quota($prive, 'ia-compte-' . substr(sha1($compte), 0, 16), (int)$cfg['max_logiciel_compte_heure'])
    || !hf_quota_jour($prive, 'ia-jour', (int)$cfg['max_logiciel_jour'])) {
    hf_repond(429, ['ok' => false, 'erreur' => 'Limite d’utilisation de l’IA atteinte pour le moment. Réessaie plus tard.']);
}

$d = hf_lire_json(MAX_REQUETE_IA);
$action = (string)($d['action'] ?? '');
$txt = fn($v, int $n) => mb_substr(trim(preg_replace('/[\x00-\x1F\x7F]+/u', ' ', (string)$v) ?? ''), 0, $n);

/* =================== Agent 2 : observation ITV à partir d'une photo =================== */
if ($action === 'itv') {
    $img = (string)($d['photo'] ?? '');
    if (!preg_match('#^data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$#', $img, $m)) hf_repond(400, ['ok' => false, 'erreur' => 'Photo illisible.']);
    if (strlen($m[2]) > 3000000) hf_repond(413, ['ok' => false, 'erreur' => 'Photo trop lourde.']);
    $t = (array)($d['troncon'] ?? []);
    $codes = [];
    foreach (array_slice((array)($d['codes'] ?? []), 0, 80) as $c) {
        if (is_array($c) && preg_match('/^B[A-D][A-Z]$/', (string)($c[0] ?? ''))) $codes[] = [(string)$c[0], $txt($c[1] ?? '', 80), (int)($c[2] ?? 0)];
    }
    if (!$codes) hf_repond(400, ['ok' => false, 'erreur' => 'Liste des codes absente.']);
    $listeCodes = implode("\n", array_map(fn($c) => "{$c[0]} – {$c[1]} (gravité indicative {$c[2]})", $codes));
    $graves = "0 Information (sans désordre) · 1 Mineur (à surveiller) · 2 Moyen (à traiter à moyen terme) · 3 Grave (à traiter rapidement) · 4 Très grave (intervention urgente)";
    $infos = 'Réseau : ' . ($txt($t['reseau'] ?? '', 60) ?: 'non précisé') . ' · Ouvrage : ' . ($txt($t['ouvrage'] ?? '', 60) ?: 'non précisé')
        . ' · Matériau : ' . ($txt($t['materiau'] ?? '', 40) ?: 'non précisé') . ' · Diamètre : ' . ($txt($t['diametre'] ?? '', 10) ?: '?') . ' mm'
        . (!empty($t['vertical']) ? ' · Colonne verticale' : '') . ' · Distance affichée : ' . ($txt($d['dist'] ?? '', 12) ?: 'non saisie');

    $systeme = "Tu es un inspecteur ITV (inspection télévisée de canalisations d'assainissement) expérimenté. "
        . "Tu analyses UNE image issue d'une caméra d'inspection et tu proposes l'observation à porter au rapport, selon NF EN 13508-2. "
        . "Tu ne choisis un code QUE dans la liste fournie. Si l'image ne montre aucun désordre, utilise un code d'inventaire ou BDA (photographie générale) avec la gravité 0. "
        . "Si l'image est floue, sombre, noyée ou ininterprétable, dis-le (confiance basse) plutôt que d'inventer. "
        . "La distance éventuellement incrustée dans l'image (ex. « 12.4m ») peut être relevée. "
        . "Commentaire : une ou deux phrases factuelles, en français, comme dans un rapport remis à un bailleur (étendue, position, cause probable si évidente). "
        . "Ta proposition sera relue et validée par le technicien.";
    $outil = [
        'name' => 'observation',
        'description' => 'Observation proposée pour cette photo.',
        'input_schema' => ['type' => 'object', 'properties' => [
            'code' => ['type' => 'string', 'enum' => array_column($codes, 0)],
            'gravite' => ['type' => 'integer', 'minimum' => 0, 'maximum' => 4],
            'designation' => ['type' => 'string', 'description' => 'Libellé court du constat'],
            'position_horaire' => ['type' => 'string', 'description' => 'Ex. « 6 h », « 3 h à 9 h », vide si sans objet'],
            'distance_lue' => ['type' => 'string', 'description' => 'Distance lue dans l’incrustation de l’image, vide si absente'],
            'commentaire' => ['type' => 'string'],
            'confiance' => ['type' => 'string', 'enum' => ['haute', 'moyenne', 'basse']],
        ], 'required' => ['code', 'gravite', 'designation', 'commentaire', 'confiance']],
    ];
    $requete = [
        'model' => (string)$cfg['modele_logiciel'],
        'max_tokens' => 2000,
        'system' => $systeme,
        'tools' => [$outil],
        'tool_choice' => ['type' => 'tool', 'name' => 'observation'],
        'messages' => [['role' => 'user', 'content' => [
            ['type' => 'image', 'source' => ['type' => 'base64', 'media_type' => 'image/' . $m[1], 'data' => $m[2]]],
            ['type' => 'text', 'text' => "Contexte du tronçon : {$infos}\n\nÉchelle de gravité : {$graves}\n\nCodes autorisés :\n{$listeCodes}\n\nRéponds uniquement en appelant l'outil « observation »."],
        ]]],
    ];
    /* Trois essais au plus : outil imposé ; outil au choix du modèle (certains modèles refusent l'outil imposé) ;
       enfin le modèle de l'assistant, si le modèle principal n'est pas accessible avec cette clé. */
    $rep = hf_claude($cfg, $requete, $prive, 60);
    $o = $rep ? hf_claude_outil($rep) : null;
    if (!$o) {
        $requete['tool_choice'] = ['type' => 'auto'];
        $rep = hf_claude($cfg, $requete, $prive, 60);
        $o = $rep ? hf_claude_outil($rep) : null;
    }
    if (!$o && (string)$cfg['modele_assistant'] !== (string)$cfg['modele_logiciel']) {
        $requete['model'] = (string)$cfg['modele_assistant'];
        $requete['tool_choice'] = ['type' => 'tool', 'name' => 'observation'];
        $rep = hf_claude($cfg, $requete, $prive, 60);
        $o = $rep ? hf_claude_outil($rep) : null;
    }
    /* Le détail de l'erreur ne s'affiche qu'aux comptes du logiciel (vérifiés plus haut) : il sert au dépannage. */
    if (!$o) hf_repond(502, ['ok' => false, 'erreur' => 'Analyse impossible pour le moment (' . ($GLOBALS['hf_ia_erreur'] ?? 'réponse sans observation') . ').']);
    $v = $o[1];
    hf_journal($prive, ['IA-ITV', $compte, (string)($v['code'] ?? ''), (string)($rep['usage']['input_tokens'] ?? ''), (string)($rep['usage']['output_tokens'] ?? '')]);
    hf_repond(200, ['ok' => true, 'observation' => [
        'code' => in_array($v['code'] ?? '', array_column($codes, 0), true) ? $v['code'] : '',
        'grav' => max(0, min(4, (int)($v['gravite'] ?? 0))),
        'lib' => $txt($v['designation'] ?? '', 120),
        'horloge' => $txt($v['position_horaire'] ?? '', 30),
        'dist' => $txt($v['distance_lue'] ?? '', 12),
        'comment' => $txt($v['commentaire'] ?? '', 600),
        'confiance' => in_array($v['confiance'] ?? '', ['haute', 'moyenne', 'basse'], true) ? $v['confiance'] : 'basse',
    ]]);
}

/* =================== Agent 3 : brouillon de relance d'un devis =================== */
if ($action === 'relance') {
    $dv = (array)($d['devis'] ?? []);
    $lignes = implode("\n", array_map(fn($l) => '- ' . $txt($l, 160), array_slice((array)($dv['lignes'] ?? []), 0, 15)));
    $fiche = "Client : " . $txt($dv['client'] ?? '', 120) . ' (' . ($txt($dv['typeClient'] ?? '', 30) ?: 'type non précisé') . ")\n"
        . "Devis n° " . $txt($dv['numero'] ?? '', 40) . ' du ' . $txt($dv['date'] ?? '', 20) . ', envoyé il y a ' . (int)($dv['jours'] ?? 0) . " jours\n"
        . "Objet : " . $txt($dv['objet'] ?? '', 400) . "\n"
        . "Montant : " . $txt($dv['montant'] ?? '', 40) . " TTC\n"
        . "Validité : " . $txt($dv['validite'] ?? '', 40) . "\n"
        . "Adresse d'intervention : " . $txt($dv['site'] ?? '', 200) . "\n"
        . "Relances déjà faites : " . (int)($dv['relances'] ?? 0) . "\n"
        . "Prestations :\n" . $lignes . "\n"
        . "Signataire : " . $txt($dv['auteur'] ?? '', 80) . ", HYDROFLASH, " . $txt($dv['telephone'] ?? '07 62 88 28 39', 30);
    $systeme = "Tu rédiges, pour l'entreprise d'assainissement HYDROFLASH (Rouen), un e-mail de relance d'un devis resté sans réponse. "
        . "Ton : professionnel, chaleureux, bref (5 à 8 lignes), jamais insistant ni culpabilisant. Vouvoiement. "
        . "Rappelle le devis (numéro, objet, en une phrase), propose de répondre à une question ou d'ajuster, rappelle la date de fin de validité si elle est connue, "
        . "et indique comment accepter (en répondant à l'e-mail, par téléphone, ou par le lien de signature déjà reçu). "
        . "Pour un syndic ou une agence, ton plus formel et mention possible de la planification avec les occupants. "
        . "N'invente AUCUNE remise, promotion, disponibilité ou date d'intervention. Pas de markdown. Signe avec le signataire fourni.";
    $outil = ['name' => 'relance', 'description' => 'E-mail de relance.', 'input_schema' => ['type' => 'object', 'properties' => [
        'sujet' => ['type' => 'string'], 'corps' => ['type' => 'string'],
    ], 'required' => ['sujet', 'corps']]];
    $rep = hf_claude($cfg, [
        'model' => (string)$cfg['modele_assistant'],
        'max_tokens' => 700,
        'system' => $systeme,
        'tools' => [$outil],
        'tool_choice' => ['type' => 'tool', 'name' => 'relance'],
        'messages' => [['role' => 'user', 'content' => $fiche]],
    ], $prive, 40);
    $o = $rep ? hf_claude_outil($rep) : null;
    if (!$o) hf_repond(502, ['ok' => false, 'erreur' => 'Rédaction impossible pour le moment (' . ($GLOBALS['hf_ia_erreur'] ?? 'réponse vide') . ').']);
    hf_journal($prive, ['IA-RELANCE', $compte, $txt($dv['numero'] ?? '', 40)]);
    hf_repond(200, ['ok' => true, 'sujet' => $txt($o[1]['sujet'] ?? '', 200), 'corps' => mb_substr((string)($o[1]['corps'] ?? ''), 0, 4000)]);
}

hf_repond(400, ['ok' => false, 'erreur' => 'Action inconnue.']);
