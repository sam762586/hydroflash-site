#!/usr/bin/env python3
"""Rejoue les cas de cas_de_test.txt contre garde.py (mode bash). Sans réseau, sans écriture.
Le cas « git push » sans destination dépend de la branche courante : testé à part dans VALIDATION_INSTALLATION.md."""
import json, os, subprocess, sys
ici = os.path.dirname(os.path.abspath(__file__))
ok = ko = 0
for ligne in open(os.path.join(ici, "cas_de_test.txt"), encoding="utf-8"):
    if not ligne.strip() or ligne.startswith("#"):
        continue
    attendu, cmd = ligne.rstrip("\n").split("\t", 1)
    r = subprocess.run([sys.executable, os.path.join(ici, "garde.py"), "bash"],
                       input=json.dumps({"tool_input": {"command": cmd}}), capture_output=True, text=True)
    obtenu = json.loads(r.stdout)["hookSpecificOutput"]["permissionDecision"] if r.stdout.strip() else "none"
    bon = obtenu == attendu
    ok += bon; ko += not bon
    print(("OK  " if bon else "ÉCHEC") + f" attendu={attendu:5} obtenu={obtenu:5} {cmd}")
print(f"\n{ok} réussis, {ko} échoués")
sys.exit(1 if ko else 0)
