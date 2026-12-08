#!/usr/bin/env python3
"""Test du contrat d'API site ↔ logiciel (docs/API.md, audit A38).

Monte les scripts de public/api dans un dossier temporaire, avec une configuration FACTICE posée à côté
(comme sur OVH : au-dessus du dossier du site), lance le serveur PHP intégré et vérifie, pour chaque script :
méthode, origine, préflight CORS, refus sans preuve de connexion, demande illisible, et la forme des réponses
({ ok, erreur | … , version }). Aucun réseau, aucun secret, aucun e-mail : tous les cas testés s'arrêtent avant.

Usage : python3 scripts/test-contrat-api.py   (PHP 8.1+ dans le PATH)
"""
import json, os, shutil, socket, subprocess, sys, tempfile, time, urllib.error, urllib.request

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOGICIEL = 'https://hydroflash-devis.web.app'
SITE = 'https://hydroflash.fr'
VERSION = 1  # HF_API_VERSION (public/api/lib/Garde.php)

def port_libre():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p

def monter(tmp):
    www = os.path.join(tmp, 'www'); prive = os.path.join(tmp, 'hf-prive')
    shutil.copytree(os.path.join(RACINE, 'public', 'api'), os.path.join(www, 'api'))
    os.makedirs(prive)
    with open(os.path.join(tmp, 'config-mail.php'), 'w') as f:
        f.write("<?php return ['origines' => ['%s'], 'dossier_prive' => '%s', 'cle' => '', 'smtp_user' => 'essai@invalid', 'smtp_pass' => 'x'];\n" % (LOGICIEL, prive))
    with open(os.path.join(tmp, 'config-ia.php'), 'w') as f:
        f.write("<?php return ['anthropic_cle' => 'sk-ant-factice-pour-essai', 'dossier_prive' => '%s', 'origines' => ['%s'], 'origines_logiciel' => ['%s']];\n" % (prive, SITE, LOGICIEL))
    return www

def appel(base, chemin, methode='POST', corps=None, origine=None, entetes=None):
    h = {'Content-Type': 'application/json'}
    if origine: h['Origin'] = origine
    h.update(entetes or {})
    donnees = None if corps is None else (corps if isinstance(corps, bytes) else json.dumps(corps).encode())
    req = urllib.request.Request(base + chemin, data=donnees, method=methode, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=15) as r: code, texte, hd = r.status, r.read().decode(), dict(r.headers)
    except urllib.error.HTTPError as e: code, texte, hd = e.code, e.read().decode(), dict(e.headers)
    try: j = json.loads(texte) if texte else None
    except ValueError: j = None
    return code, j, {k.lower(): v for k, v in hd.items()}

def main():
    ok, ko = 0, []
    def v(libelle, condition, detail=''):
        nonlocal ok
        if condition: ok += 1; print('  ok    ', libelle)
        else: ko.append(libelle); print('  ÉCHEC ', libelle, '→', str(detail)[:300])
    def refus(libelle, r, code):
        c, j, _ = r
        v(libelle + ' → %d { ok:false, erreur, version }' % code,
          c == code and isinstance(j, dict) and j.get('ok') is False and isinstance(j.get('erreur'), str) and j['erreur'] and j.get('version') == VERSION, (c, j))

    tmp = tempfile.mkdtemp(prefix='hf-api-')
    www = monter(tmp); port = port_libre(); base = 'http://127.0.0.1:%d' % port
    srv = subprocess.Popen(['php', '-S', '127.0.0.1:%d' % port, '-t', www], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try: socket.create_connection(('127.0.0.1', port), 0.2).close(); break
            except OSError: time.sleep(0.1)
        JETON_FAUX = {'X-HF-Jeton': 'pas-un-jeton'}
        for script, entetes_cors in (('/api/envoi.php', 'X-HF-Jeton'), ('/api/demandes.php', 'X-HF-Jeton'), ('/api/ia.php', 'X-HF-Jeton'), ('/api/accuse.php', None)):
            print(script)
            refus('GET refusé', appel(base, script, 'GET', origine=LOGICIEL), 405)
            c, _, h = appel(base, script, 'OPTIONS', origine=LOGICIEL)
            v('préflight depuis le logiciel → 204 + Access-Control-Allow-Origin', c == 204 and h.get('access-control-allow-origin') == LOGICIEL, (c, h))
            if entetes_cors: v('… l’en-tête X-HF-Jeton est permis', entetes_cors.lower() in h.get('access-control-allow-headers', '').lower(), h.get('access-control-allow-headers'))
            c, _, h = appel(base, script, 'OPTIONS', origine='https://autre-site.example')
            v('préflight depuis une autre origine → pas d’Access-Control-Allow-Origin', 'access-control-allow-origin' not in h, h)
            refus('POST depuis une autre origine', appel(base, script, corps={}, origine='https://autre-site.example'), 403)
            if script != '/api/accuse.php':
                refus('POST sans preuve de connexion', appel(base, script, corps={'action': 'lister'}, origine=LOGICIEL), 401)
                refus('POST avec un jeton illisible', appel(base, script, corps={'action': 'lister'}, origine=LOGICIEL, entetes=JETON_FAUX), 401)
        refus('accuse.php : référence de lien illisible', appel(base, '/api/accuse.php', corps={'lien': '../x'}, origine=LOGICIEL), 400)
        refus('accuse.php : demande sans référence', appel(base, '/api/accuse.php', corps=b'pas du json', origine=LOGICIEL), 400)
    finally:
        srv.terminate(); srv.wait(5); shutil.rmtree(tmp, ignore_errors=True)
    print('%d vérifications conformes, %d en échec' % (ok, len(ko)))
    return 0 if not ko else 1

if __name__ == '__main__':
    sys.exit(main())
