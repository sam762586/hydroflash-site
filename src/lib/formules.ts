/** Débouchage à l'hydrocureur en trois formules (Essentiel, Confort, Sérénité) : calcul des prix.
 *  Source unique : entreprise.tarifs (grille + tarifs.formules). Aucun total n'est écrit en dur.
 *  MÊME ARRONDI QUE LE LOGICIEL DE DEVIS : base HT cumulée par taux de TVA, TVA arrondie par taux, puis TTC.
 *  Le site doit afficher, au centime près, le total du devis que le client signera.
 *  Prix des particuliers, valables à toute heure (aucune majoration). */
import { entreprise as e } from '../data/entreprise';
import { tauxParticulier } from './prix';

export type Zone = 'a' | 'b';
type Ligne = { ht: number; taux: number };
export type Total = { ht: number; tva: number; ttc: number };

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Totaux d'un devis : une base par taux, la TVA arrondie sur chaque base. */
export function totaux(lignes: Ligne[]): Total {
  const bases = new Map<number, number>();
  for (const l of lignes) bases.set(l.taux, (bases.get(l.taux) ?? 0) + r2(l.ht));
  let ht = 0;
  let tva = 0;
  for (const [taux, brut] of bases) {
    const base = r2(brut);
    ht += base;
    tva += r2((base * taux) / 100);
  }
  ht = r2(ht);
  tva = r2(tva);
  return { ht, tva, ttc: r2(ht + tva) };
}

const t = e.tarifs;
/** Lignes de la grille dont dépendent les formules. */
const debouchage = t.prestations.find((p) => p.cat === 'Débouchage' && p.nom.includes('hydrocureur'));
const curageHeure = t.prestations.find((p) => p.cat === 'Curage' && p.unite === 'heure');
const inspection = t.prestations.find((p) => p.cat === 'Inspection caméra' && p.nom.includes('rapport'));
const trappe = t.prestationsPro.find((p) => p.cat === 'Fournitures');
const manuel = t.prestations.find((p) => p.cat === 'Débouchage' && p.nom.includes('manuel'));

export type PrixFormules = {
  essentiel: Total; confort: Total; serenite: Total;
  /** Sérénité, chaque prestation commandée seule au prix de la grille (curage compté 1 h, le minimum). */
  separement: Total;
  economie: number;
  /** Confort, débouchage + passage caméra sans rapport commandé seul ; null si ce prix n'est pas donné pour la zone. */
  separementConfort: Total | null;
  economieConfort: number;
  /** Option « trappe de visite » d'Essentiel et de Confort (offerte dans Sérénité si nécessaire). */
  trappe: Total | null;
  /** Débouchage manuel, hors formules (rappel du prix de la grille). */
  manuel: Total | null;
  taux: { debouchage: number; curage: number; camera: number };
};

/** Prix des trois formules dans une zone ; null si une ligne de la grille manque ou passe « sur devis ». */
export function prixFormules(zone: Zone): PrixFormules | null {
  if (!debouchage || !curageHeure || !inspection) return null;
  const deb = debouchage[zone];
  const curSeul = curageHeure[zone];
  const inspSeule = inspection[zone];
  if (deb === null || curSeul === null || inspSeule === null) return null;
  const f = t.formules;
  const taux = { debouchage: tauxParticulier(debouchage), curage: tauxParticulier(curageHeure), camera: tauxParticulier(inspection) };
  const lDeb = { ht: deb, taux: taux.debouchage };
  const serenite = totaux([lDeb, { ht: f.curageForfait[zone], taux: taux.curage }, { ht: f.inspectionRapport[zone], taux: taux.camera }]);
  const separement = totaux([lDeb, { ht: curSeul, taux: taux.curage }, { ht: inspSeule, taux: taux.camera }]);
  const camSeule = f.controleCameraSeul[zone];
  const separementConfort = camSeule === null ? null : totaux([lDeb, { ht: camSeule, taux: taux.camera }]);
  const confort = totaux([lDeb, { ht: f.controleCamera[zone], taux: taux.camera }]);
  const prixTrappe = trappe ? trappe[zone] : null;
  const prixManuel = manuel ? manuel[zone] : null;
  return {
    essentiel: totaux([lDeb]),
    confort,
    serenite,
    separement,
    economie: r2(separement.ttc - serenite.ttc),
    separementConfort,
    economieConfort: separementConfort ? Math.max(0, r2(separementConfort.ttc - confort.ttc)) : 0,
    /* La trappe suit le taux de TVA des travaux (celui du débouchage), comme dans le logiciel. */
    trappe: prixTrappe === null ? null : totaux([{ ht: prixTrappe, taux: taux.debouchage }]),
    manuel: prixManuel === null || !manuel ? null : totaux([{ ht: prixManuel, taux: tauxParticulier(manuel) }]),
    taux,
  };
}

/** Durée de la garantie Sérénité, en toutes lettres pour les textes (« 3 mois »). */
export const garantieSerenite = `${t.formules.garantieMois} mois`;
