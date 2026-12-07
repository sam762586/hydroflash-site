#!/usr/bin/env node
/**
 * HYDROFLASH — surveillance quotidienne (agent 4, .github/workflows/surveillance.yml).
 * Vérifie, sans rien envoyer à personne et sans toucher aux données :
 *   - le site répond (200, ou 401 tant qu'il est protégé par mot de passe en préproduction) ;
 *   - le certificat HTTPS est valable encore au moins 21 jours ;
 *   - www.hydroflash.fr et http:// redirigent vers https://hydroflash.fr ;
 *   - les scripts PHP sont en vie (envoi.php, envoi-demande.php, assistant.php, ia.php : 405 à un GET) ;
 *   - les données de l'assistant sont publiées et lisibles ;
 *   - le logiciel (hydroflash-devis.web.app) répond ;
 *   - les e-mails du domaine sont bien configurés (MX, SPF, DMARC).
 * Code de sortie 1 s'il y a au moins une ALERTE : GitHub envoie alors un e-mail au propriétaire du dépôt.
 * Le rapport est écrit dans surveillance.md (repris par le workflow dans le résumé et dans une issue).
 */
import tls from 'node:tls';
import fs from 'node:fs';

const SITE = 'https://hydroflash.fr';
const LOGICIEL = 'https://hydroflash-devis.web.app';
const alertes = [];
const avertissements = [];
const ok = [];

const essai = async (nom, fn) => {
  try { const r = await fn(); if (r === true || r === undefined) ok.push(nom); else avertissements.push(`${nom} : ${r}`); }
  catch (e) { alertes.push(`${nom} : ${e.message}`); }
};
const get = (url, opts = {}) => fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'hydroflash-surveillance' }, ...opts });

await essai('Site en ligne', async () => {
  const r = await get(`${SITE}/`);
  if (r.status === 200) return true;
  if (r.status === 401) return 'protégé par mot de passe (préproduction) — normal avant le SIRET';
  throw new Error(`HTTP ${r.status}`);
});

await essai('Certificat HTTPS', () => new Promise((resolve, reject) => {
  const s = tls.connect({ host: 'hydroflash.fr', port: 443, servername: 'hydroflash.fr', timeout: 15000 }, () => {
    const fin = new Date(s.getPeerCertificate().valid_to);
    s.end();
    const jours = Math.floor((fin - Date.now()) / 86400000);
    if (!s.authorized) return reject(new Error(`certificat refusé (${s.authorizationError})`));
    if (jours < 21) return reject(new Error(`expire dans ${jours} jours (${fin.toISOString().slice(0, 10)})`));
    resolve(true);
  });
  s.on('error', reject);
  s.on('timeout', () => { s.destroy(); reject(new Error('délai dépassé')); });
}));

await essai('Redirection www → hydroflash.fr', async () => {
  const r = await get('https://www.hydroflash.fr/');
  const loc = r.headers.get('location') || '';
  if (r.status >= 300 && r.status < 400 && loc.startsWith(SITE)) return true;
  return `HTTP ${r.status}${loc ? ' vers ' + loc : ''}`;
});

await essai('Redirection http → https', async () => {
  const r = await get('http://hydroflash.fr/');
  const loc = r.headers.get('location') || '';
  if (r.status >= 300 && r.status < 400 && loc.startsWith('https://')) return true;
  throw new Error(`HTTP ${r.status}, pas de redirection vers https`);
});

for (const [nom, chemin, critique] of [
  ['Relais d’e-mails du logiciel', '/api/envoi.php', true],
  ['Formulaire de devis du site', '/envoi-demande.php', true],
  ['Assistant du site', '/api/assistant.php', false],
  ['IA du logiciel', '/api/ia.php', false],
]) {
  await essai(nom, async () => {
    const r = await get(SITE + chemin);
    if (r.status === 405) return true;                       // script en vie : il refuse simplement un GET
    if (r.status === 503 && !critique) return 'pas encore configuré (config-ia.php absent)';
    if (r.status === 401 && chemin === '/envoi-demande.php') return 'derrière le mot de passe de préproduction';
    if ((r.status === 404 || r.status === 403) && !critique) return 'pas encore mis en ligne';
    throw new Error(`HTTP ${r.status} (attendu : 405)`);
  });
}

await essai('Données de l’assistant (prix)', async () => {
  const r = await get(`${SITE}/api/assistant-contexte.json`);
  if (r.status === 404) return 'pas encore mis en ligne';
  if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  if (!Array.isArray(j.prestations) || !j.prestations.length) throw new Error('grille de prix vide');
  return true;
});

await essai('Logiciel en ligne', async () => {
  const r = await get(`${LOGICIEL}/`);
  if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
  return true;
});

/* DNS lu par DNS-over-HTTPS (dns.google) : même réponse que n'importe quel serveur de messagerie, quel que soit
   le résolveur de la machine qui fait le contrôle. */
const doh = async (nom, type) => {
  const r = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(nom)}&type=${type}`, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`résolution DNS impossible (HTTP ${r.status})`);
  const j = await r.json();
  return (j.Answer || []).map((x) => String(x.data).replace(/^"|"$/g, '').replace(/" "/g, ''));
};
await essai('E-mails : serveurs MX', async () => {
  if (!(await doh('hydroflash.fr', 'MX')).length) throw new Error('aucun serveur MX : les e-mails ne sont plus reçus');
  return true;
});
await essai('E-mails : SPF', async () => {
  if (!(await doh('hydroflash.fr', 'TXT')).some((t) => t.startsWith('v=spf1'))) return 'pas d’enregistrement SPF : les e-mails envoyés risquent le spam';
  return true;
});
await essai('E-mails : DMARC', async () => {
  if (!(await doh('_dmarc.hydroflash.fr', 'TXT')).some((t) => t.startsWith('v=DMARC1'))) return 'pas d’enregistrement DMARC : conseillé pour la délivrabilité';
  return true;
});

const date = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' });
const md = [
  `## Surveillance HYDROFLASH — ${date}`,
  '',
  alertes.length ? `### ❌ ${alertes.length} alerte(s)\n${alertes.map((a) => `- ${a}`).join('\n')}\n` : '### ✅ Aucune alerte\n',
  avertissements.length ? `### ⚠️ À surveiller\n${avertissements.map((a) => `- ${a}`).join('\n')}\n` : '',
  `### Contrôles réussis (${ok.length})\n${ok.map((a) => `- ${a}`).join('\n')}`,
].join('\n');
fs.writeFileSync('surveillance.md', md + '\n');
console.log(md);
process.exit(alertes.length ? 1 : 0);
