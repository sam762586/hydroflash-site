#!/usr/bin/env python3
"""Garde-fous de l'équipe d'agents HYDROFLASH (hook PreToolUse de Claude Code).

INACTIF tant que Samuel n'a pas validé `.claude/settings.proposed.json` et ne l'a pas copié en `.claude/settings.json`.

Usage (appelé par Claude Code, JSON de l'outil sur l'entrée standard) :
  garde.py bash      -> commandes shell : mise en ligne, fusion, push sur main, suppressions massives, secrets au commit
  garde.py fichiers  -> écritures : logo officiel, fichiers de secrets (refus) ; règles et workflows (confirmation)

Réponse : JSON `hookSpecificOutput.permissionDecision` = deny | ask, ou rien (laisser les règles normales décider).
Le script ne modifie rien, n'appelle aucun réseau et ne lit que l'index Git lors d'un commit.
"""
import json, re, subprocess, sys

def decide(decision, raison):
    print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse",
                                             "permissionDecision": decision,
                                             "permissionDecisionReason": "[garde HYDROFLASH] " + raison}},
                     ensure_ascii=False))
    sys.exit(0)

# --- Commandes shell -------------------------------------------------------------------------------
REFUS_BASH = [
    (r"\bfirebase\b[^|;&]*\bdeploy\b", "mise en ligne Firebase (hébergement ou règles) : réservée à Samuel"),
    (r"\$\{?\w+\}?\s+deploy\b|\bdeploy\b[^|;&]*--only\s+(hosting|firestore)", "mise en ligne Firebase (forme indirecte)"),
    (r"\bgh\s+workflow\s+run\b|/actions/workflows/[^ ]*/dispatches", "lancement manuel d'un workflow de mise en ligne"),
    (r"\bgh\s+api\b(?=[^|;&]*(-X\s*|--method\s+)(PUT|DELETE))(?=[^|;&]*/contents/)", "écriture directe d'un fichier sur GitHub (contourne les PR)"),
    (r"(^|[\s/'\"=<>])(\.env(\.[\w-]+)?|config-(mail|ia)\.php|[\w.-]+\.pem|id_[a-z0-9]+)(\s|$|['\"])", "lecture ou écriture d'un fichier de secrets"),
    (r"\bgit\s+push\b[^|;&]*(\s|:|\+)(main|master)\b", "push sur main = mise en ligne"),
    (r"\bgit\s+push\b[^|;&]*(--force\b|-f\b|--mirror\b|--delete\b)", "push forcé, miroir ou suppression de branche distante"),
    (r"\b(lftp|sftp|scp|rsync)\b[^|;&]*(ovh|hydroflash\.fr)", "envoi direct vers le serveur de production"),
    (r"\brm\s+(-[a-zA-Z]*[rf][a-zA-Z]*\s+)+(/|~|\$HOME|\.\.?/?)(\s|$)", "suppression récursive d'un dossier racine"),
    (r"\bgit\s+(clean\s+-[a-zA-Z]*f[a-zA-Z]*d|reset\s+--hard\s+origin)", "destruction de travail local non sauvegardé"),
    (r"--dangerously-skip-permissions|bypassPermissions", "contournement des permissions"),
    (r"\b(curl|wget)\b[^|;&]*\|\s*(sudo\s+)?(ba|z)?sh\b", "exécution d'un script distant non vérifié"),
]
CONFIRMER_BASH = [
    (r"\bgh\s+pr\s+merge\b|/pulls/\d+/merge\b",
     "FUSION SUR MAIN = MISE EN LIGNE. N'acceptez que si vous avez écrit « oui » pour CETTE PR dans la conversation"),
    (r"\bgit\s+push\b", "push d'une branche de travail (jamais main)"),
    (r"\bgh\s+api\b[^|;&]*(-X\s*(POST|PUT|PATCH|DELETE)|--method\s+(POST|PUT|PATCH|DELETE))", "écriture sur GitHub par l'API"),
    (r"\bgh\s+pr\s+(create|edit|close|ready)\b", "action sur une pull request"),
    (r"\b(npm|pip3?|pipx)\s+(install|i|add)\b[^|;&]*\s[a-z@]", "installation d'un nouveau paquet (vérifier la source)"),
]

# Motifs de secrets. La clé web Firebase (« AIza… ») est publique par conception : tolérée dans hfcloud/ et devis/.
SECRETS = [
    (r"-----BEGIN (RSA |EC |OPENSSH |)PRIVATE KEY-----", "clé privée"),
    (r"sk-ant-[A-Za-z0-9_-]{10,}", "clé API Anthropic"),
    (r"\bgh[pousr]_[A-Za-z0-9]{30,}", "jeton GitHub"),
    (r"\"private_key\"\s*:", "compte de service Google"),
    (r"\$2[aby]\$\d\d\$[./A-Za-z0-9]{50,}", "empreinte de mot de passe bcrypt"),
    (r"(?i)(password|mot_?de_?passe|passwd|smtp_pass|secret)\s*[=:]\s*['\"][^'\"\s]{8,}['\"]", "mot de passe en clair"),
]

def scan_commit():
    try:
        diff = subprocess.run(["git", "diff", "--cached", "-U0", "--no-color"], capture_output=True, text=True, timeout=20).stdout
    except Exception:
        return
    fichier = ""
    for ligne in diff.splitlines():
        if ligne.startswith("+++ "):
            fichier = ligne[6:] if ligne.startswith("+++ b/") else ligne[4:]
            continue
        if not ligne.startswith("+") or ligne.startswith("+++"):
            continue
        if fichier in (".claude/hooks/garde.py", ".claude/hooks/cas_de_test.txt"):
            continue  # ces fichiers contiennent les motifs eux-mêmes
        for motif, nom in SECRETS:
            if re.search(motif, ligne):
                decide("deny", f"commit refusé : {nom} probable dans {fichier}. Retirez la valeur (jamais de secret dans Git).")

GARDE = r"\.claude/(settings(\.local)?\.json|hooks/)"
ECRITURE = r"sed\s+-i|\bcp\b|\bmv\b|\btee\b|>|\brm\b|\bchmod\b|\bln\b|\btruncate\b|\bpatch\b|\bperl\b|\bpython3?\s+-c|\bnode\s+-e"

def sans_texte_cite(cmd):
    """Pour git, grep, rg, echo : retire le texte entre guillemets (message de commit, motif cherché)."""
    if re.match(r"\s*(git|grep|rg|echo|printf)\b", cmd):
        return re.sub(r"'[^']*'|\"[^\"]*\"", "''", cmd)
    return cmd

def branche_courante():
    try:
        return subprocess.run(["git", "branch", "--show-current"], capture_output=True, text=True, timeout=10).stdout.strip()
    except Exception:
        return ""

def bash(entree):
    cmd_brute = (entree.get("tool_input") or {}).get("command", "") or ""
    cmd = sans_texte_cite(cmd_brute)
    for motif, raison in REFUS_BASH:
        if re.search(motif, cmd):
            decide("deny", raison)
    if re.search(GARDE, cmd) and re.search(ECRITURE, cmd):
        decide("deny", "modification des garde-fous par le shell : soumise à Samuel")
    if re.search(r"\bgit\s+push\b", cmd) and branche_courante() in ("main", "master") and "claude/" not in cmd:
        decide("deny", "push depuis la branche main = mise en ligne")
    if re.search(r"\bgit\s+commit\b", cmd_brute):
        scan_commit()
    for motif, raison in CONFIRMER_BASH:
        if re.search(motif, cmd):
            decide("ask", raison)

# --- Écritures de fichiers --------------------------------------------------------------------------
REFUS_FICHIERS = [
    (r"(^|/)(02_IDENTITE/logo-officiel|public/img/logo)/", "logo officiel : fichiers intouchables"),
    (r"(^|/)\.env(\.|$)|(^|/)config-(mail|ia)\.php$|(^|/)(credentials|service-account)[^/]*\.json$|\.(pem|key|p12)$",
     "fichier de secrets : jamais écrit par un agent"),
    (r"(^|/)\.claude/settings(\.local)?\.json$", "permissions et hooks : modification soumise à Samuel"),
    (r"(^|/)\.claude/hooks/", "garde-fous : modification soumise à Samuel"),
]
CONFIRMER_FICHIERS = [
    (r"(^|/)hfcloud/firestore\.rules$", "règles de sécurité de la base (lot validé ? listes miroirs mises à jour ?)"),
    (r"(^|/)\.github/workflows/", "workflow GitHub (mise en ligne, secrets)"),
    (r"(^|/)(src/data/cgv\.ts|devis/cgv\.src\.html)$", "texte juridique (validation de l'avocat)"),
    (r"(^|/)src/data/entreprise\.ts$", "données de l'entreprise : rien d'inventé, valeurs provisoires balisées"),
]

def fichiers(entree):
    ti = entree.get("tool_input") or {}
    chemin = ti.get("file_path") or ti.get("notebook_path") or ti.get("path") or ""
    for motif, raison in REFUS_FICHIERS:
        if re.search(motif, chemin):
            decide("deny", raison)
    for motif, raison in CONFIRMER_FICHIERS:
        if re.search(motif, chemin):
            decide("ask", raison)

if __name__ == "__main__":
    try:
        entree = json.load(sys.stdin)
    except Exception:
        sys.exit(0)  # entrée illisible : on laisse les règles de permissions normales décider
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    if mode == "bash":
        bash(entree)
    elif mode == "fichiers":
        fichiers(entree)
    sys.exit(0)
