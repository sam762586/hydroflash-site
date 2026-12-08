// @ts-check
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { communes } from './src/data/communes.ts';

/** Pages de communes en « noindex, follow » : elles sortent aussi du sitemap (voir « INDEXATION » dans communes.ts). */
const communesNonIndexees = communes.filter((c) => !c.indexee).map((c) => `/zones-intervention/${c.slug}-${c.cp}/`);

/**
 * Garde-fou : une entité HTML écrite dans une PROPRIÉTÉ de composant (titre="…&nbsp;?")
 * s'affiche telle quelle à l'écran, parce que la propriété reçoit du texte et non du
 * HTML. Le piège est invisible dans le code source et n'a été repéré que par des
 * relecteurs, deux fois. Ce contrôle arrête la construction si une page contient
 * « &amp;nbsp; » ou toute autre entité doublement échappée.
 * Dans une propriété, écrire l'espace insécable en toutes lettres : {'…\u00a0?'}.
 */
const entitesVisibles = {
  name: 'hydroflash-entites-visibles',
  hooks: {
    'astro:build:done': ({ dir, logger }) => {
      const racine = fileURLToPath(dir);
      const motif = /&amp;(?:[a-zA-Z][a-zA-Z0-9]{1,8}|#\d{2,5}|#x[0-9a-fA-F]{2,5});/;
      const fautes = [];
      const parcourir = (d) => {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          const p = path.join(d, e.name);
          if (e.isDirectory()) parcourir(p);
          else if (e.name.endsWith('.html')) {
            const t = fs.readFileSync(p, 'utf8');
            const m = motif.exec(t);
            if (m) {
              const extrait = t.slice(Math.max(0, m.index - 60), m.index + 30).replace(/\s+/g, ' ');
              fautes.push(`${path.relative(racine, p)} : ${m[0]} — « …${extrait}… »`);
            }
          }
        }
      };
      parcourir(racine);
      if (fautes.length) {
        logger.error('Entité HTML affichée en clair (propriété de composant recevant du texte) :');
        for (const f of fautes) logger.error('  ' + f);
        throw new Error(`${fautes.length} entité(s) HTML visible(s) à l'écran — corriger avant mise en ligne.`);
      }
    },
  },
};

/**
 * Une seule feuille par rendu (audit A41, PERF-S-04). Chaque page reçoit le rendu ordinateur (≥ 701 px) et le
 * rendu smartphone (≤ 700 px) en plusieurs feuilles : celle du rendu, puis celles de la page (contenu, blocs…).
 * Après la construction, les feuilles d'un même média sont mises bout à bout, dans le même ordre, en un fichier
 * au nom haché : la cascade est identique, mais il n'y a plus que deux feuilles à télécharger au lieu de quatre à huit.
 */
const regrouperFeuilles = {
  name: 'hydroflash-une-feuille-par-rendu',
  hooks: {
    'astro:build:done': ({ dir, logger }) => {
      const racine = fileURLToPath(dir);
      const lien = /<link rel="?stylesheet"? href="?(\/assets\/[^"\s>]+\.css)"? media="?\((min-width: 701px|max-width: 700px)\)"?>/g;
      const sources = new Set(), crees = new Map();
      let pages = 0;
      const regrouper = (fichiers, media) => {
        const contenu = fichiers.map((f) => fs.readFileSync(path.join(racine, f), 'utf8').trim()).join('\n');
        const empreinte = crypto.createHash('sha256').update(contenu).digest('base64url').slice(0, 10);
        const nom = `/assets/rendu-${media.startsWith('min') ? 'ordinateur' : 'mobile'}.${empreinte}.css`;
        if (!crees.has(nom)) { fs.writeFileSync(path.join(racine, nom), contenu); crees.set(nom, fichiers); }
        return nom;
      };
      const parcourir = (d) => {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          const p = path.join(d, e.name);
          if (e.isDirectory()) { parcourir(p); continue; }
          if (!e.name.endsWith('.html')) continue;
          const html = fs.readFileSync(p, 'utf8');
          const parMedia = {};
          for (const m of html.matchAll(lien)) (parMedia[m[2]] ||= []).push(m[1]);
          if (!Object.values(parMedia).some((l) => l.length > 1)) continue;
          const nouveau = Object.fromEntries(Object.entries(parMedia).map(([media, l]) => [media, l.length > 1 ? regrouper(l, media) : l[0]]));
          const vu = new Set();
          const sortie = html.replace(lien, (tout, href, media) => {
            if (parMedia[media].length < 2) return tout;
            sources.add(href);
            if (vu.has(media)) return '';
            vu.add(media);
            return `<link rel="stylesheet" href="${nouveau[media]}" media="(${media})">`;
          });
          fs.writeFileSync(p, sortie); pages++;
        }
      };
      parcourir(racine);
      // Feuilles d'origine que plus aucune page ne cite : retirées du dossier publié.
      const restantes = new Set();
      const relire = (d) => {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          const p = path.join(d, e.name);
          if (e.isDirectory()) relire(p);
          else if (e.name.endsWith('.html')) for (const m of fs.readFileSync(p, 'utf8').matchAll(/href="?(\/assets\/[^"\s>]+\.css)/g)) restantes.add(m[1]);
        }
      };
      relire(racine);
      let retirees = 0;
      for (const f of sources) if (!restantes.has(f)) { fs.rmSync(path.join(racine, f), { force: true }); retirees++; }
      logger.info(`${pages} pages : ${crees.size} feuilles regroupées par rendu, ${retirees} feuilles d'origine retirées.`);
    },
  },
};

// Domaine confirmé : hydroflash.fr (version canonique sans www ; www → redirection 301 dans .htaccess).
const SITE = process.env.SITE_URL || 'https://hydroflash.fr';

export default defineConfig({
  site: SITE,
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'never', assets: 'assets' },
  compressHTML: true,
  devToolbar: { enabled: false },
  server: { host: '127.0.0.1', port: 4321 },
  integrations: [
    regrouperFeuilles,
    entitesVisibles,
    sitemap({
      // Hors sitemap : remerciement, 404, et pages de communes non indexées (src/data/communes.ts, `indexee: false`).
      filter: (page) => !/\/(contact\/merci|404)\/?$/.test(page)
        && !communesNonIndexees.some((chemin) => page.endsWith(chemin)),
      // lastmod : Google s'en sert pour decider quoi recrawler en priorite.
      // Sans date, il repasse au hasard et une page corrigee peut rester
      // desindexee des semaines.
      lastmod: new Date(),
      // L'accueil, l'urgence et les tarifs sont les pages qui doivent etre
      // explorees le plus souvent ; les mentions legales, le moins.
      serialize: (item) => {
        const u = item.url;
        if (/\/(mentions-legales|cgv|confidentialite|cookies|accessibilite|plan-du-site)\//.test(u)) {
          return { ...item, changefreq: 'yearly', priority: 0.2 };
        }
        if (/\/(urgence-debouchage-24h|tarifs|contact)\//.test(u)) {
          return { ...item, changefreq: 'weekly', priority: 0.9 };
        }
        if (/\/conseils\//.test(u)) return { ...item, changefreq: 'monthly', priority: 0.5 };
        if (/\/zones-intervention\/[a-z-]+-\d{5}\//.test(u)) {
          return { ...item, changefreq: 'monthly', priority: 0.7 };
        }
        // Accueil
        if (/^https?:\/\/[^/]+\/$/.test(u)) return { ...item, changefreq: 'weekly', priority: 1.0 };
        return { ...item, changefreq: 'monthly', priority: 0.6 };
      },
    }),
  ],
  vite: { build: { assetsInlineLimit: 0 } },
});
