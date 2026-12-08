import type { APIRoute } from 'astro';
import { entreprise as e } from '../../data/entreprise';
import { communes } from '../../data/communes';
import { formules, textesFormules } from '../../data/formules';
import { prixFormules, garantieSerenite } from '../../lib/formules';
import { assistantActif } from '../../data/assistant';
import { tauxParticulier, ttc, regleTva, supplements } from '../../lib/prix';

/** DONNÉES DE L'ASSISTANT DU SITE (public/api/assistant.php).
 *  Construit à chaque mise en ligne depuis les mêmes sources que les pages (entreprise.ts, formules.ts) :
 *  l'assistant ne connaît que les prix publiés sur le site, jamais un prix écrit à la main ailleurs.
 *  Particuliers uniquement : aucun prix pro (décision du 24/11/2026, les pros passent par un devis). */
const t = e.tarifs;

const prestations = t.prestations.map((p) => {
  const taux = tauxParticulier(p);
  return {
    nom: p.nom,
    unite: p.unite,
    detail: p.detail,
    tva: taux,
    zoneA_TTC: p.a === null ? 'sur devis' : ttc(p.a, taux),
    zoneB_TTC: p.b === null ? 'sur devis' : ttc(p.b, taux),
  };
});

const zoneDesFormules = (z: 'a' | 'b') => {
  const p = prixFormules(z);
  return p ? { essentiel_TTC: p.essentiel.ttc, confort_TTC: p.confort.ttc, serenite_TTC: p.serenite.ttc,
    ...(p.separementConfort ? { confort_separement_TTC: p.separementConfort.ttc, confort_economie_TTC: p.economieConfort } : {}) } : null;
};

/** Code postal → zone (A, B, ou AB si les communes du même code postal sont dans des zones différentes). */
const zonesCp: Record<string, string> = {};
for (const c of communes) zonesCp[c.cp] = zonesCp[c.cp] && zonesCp[c.cp] !== c.zone ? 'AB' : c.zone;

export const GET: APIRoute = () => {
  const data = {
    // Lu par api/assistant.php : false = assistant suspendu (src/data/assistant.ts).
    assistantActif,
    entreprise: { nom: 'HYDROFLASH', telephone: e.telephone.affiche, zone: e.zone.libelle, delai: e.delaiIntervention },
    zones: t.zones,
    zonesParCodePostal: zonesCp,
    prestations,
    formulesDebouchage: {
      regle: textesFormules.distance,
      fermes: textesFormules.fermes,
      nonCouvert: textesFormules.nonCouvert,
      garantieSerenite,
      detail: formules.map((f) => ({
        nom: f.nom, accroche: f.accroche,
        points: f.points.map((p) => (typeof p === 'string' ? p : p.texte)),
        garantie: f.garantie ? `${f.garantie.titre} : ${f.garantie.texte}` : null,
        signableSurPlace: f.surPlace,
      })),
      zoneA: zoneDesFormules('a'),
      zoneB: zoneDesFormules('b'),
    },
    tva: regleTva,
    supplements: { demiHeure: supplements.demiHeure, diagnostic: supplements.diagnostic() },
    professionnels: t.tarifsPro,
  };
  return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
