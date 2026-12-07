/** Calculs de prix communs (grille tarifaire, calculateur). Source unique : entreprise.tarifs. */
import { entreprise as e } from '../data/entreprise';

export type Prestation = (typeof e.tarifs.prestations)[number];

/** Taux normal (20 %). */
export const TVA_NORMALE = e.tarifs.tvaPct;

/** Le taux réduit n'est appliqué que s'il a été confirmé par le comptable (tvaReduiteConfirmee === true). */
export const tvaReduiteActive = e.tarifs.tvaReduiteConfirmee === true;

/** Prestation éligible au taux réduit (liste BOFiP), indépendamment de la confirmation. */
export const eligibleTvaReduite = (p: Prestation) => 'tvaReduite' in p && p.tvaReduite === true;

/** Taux appliqué à un particulier dont le logement est achevé depuis plus de deux ans. */
export const tauxParticulier = (p: Prestation) => (tvaReduiteActive && eligibleTvaReduite(p) ? e.tarifs.tvaReduitePct : TVA_NORMALE);

/** Montant TTC arrondi au centime. */
export const ttc = (ht: number, taux: number) => Math.round(ht * (1 + taux / 100) * 100) / 100;

/** 1 234,50 € — espace insécable avant l'euro, virgule décimale. */
export const eur = (v: number) =>
  v.toLocaleString('fr-FR', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' €';

/** Règle d'application de la TVA à 10 %, telle qu'elle est affichée sur le site (calculateur, tarifs, communes).
 *  Sources : CGI art. 279-0 bis ; BOFiP BOI-ANNX-000210 ; loi de finances pour 2025 (mention du client sur le
 *  devis ou la facture, en vigueur depuis le 16/02/2025). Le taux dépend du local, pas de la qualité du client. */
const R = e.tarifs.tvaReduitePct;
const N = e.tarifs.tvaPct;
export const regleTva = {
  /** Étiquette courte, après un prix. */
  court: `TVA à ${R} % pour un logement achevé depuis plus de 2 ans`,
  /** Conditions, en une phrase. */
  conditions: `La TVA est à ${R} % pour le débouchage, le curage, le détartrage et l'entretien des pompes de relevage dans un logement achevé depuis plus de deux ans, que vous en soyez propriétaire, locataire, bailleur ou syndic.`,
  /** Justificatif demandé au client. */
  justificatif: `Vous le certifiez par une simple mention sur le devis ou la facture.`,
  /** Cas facturés au taux normal. */
  sinon: `Logement de moins de deux ans, local professionnel, pompage, inspection caméra ou diagnostic seuls : TVA à ${N} %.`,
};

/** LES DEUX SUPPLÉMENTS POSSIBLES d'un prix affiché (information sur les prix, arrêté du 24 janvier 2017),
 *  rappelés partout où un prix, « aucun frais caché » ou « votre prix exact » apparaît (composant MentionPrix).
 *  Règles et montants : entreprise.tarifs (regleDemiHeure, ligne « Diagnostic ou déplacement seul »), comme les
 *  CGV art. 2.3 et 3.3. Aucun montant écrit ici. Prix TTC des particuliers (taux de la ligne : 20 % pour le diagnostic).
 *  Formules de débouchage : prix fermes (textesFormules.fermes), la demi-heure ne s'y ajoute pas. */
const diagnostic = e.tarifs.prestations.find((p) => p.nom.startsWith('Diagnostic'));
const prixDiag = (zone: 'a' | 'b') => {
  const v = diagnostic?.[zone];
  return diagnostic && v != null ? `${eur(ttc(v, tauxParticulier(diagnostic)))} TTC` : null;
};
export const supplements = {
  /** « Au-delà de la première heure incluse, toute demi-heure entamée est facturée 50 % du prix de la prestation. » */
  demiHeure: e.tarifs.regleDemiHeure,
  /** Diagnostic facturé si l'intervention est impossible. zone : 'a', 'b', ou les deux montants si absente. */
  diagnostic(zone?: 'a' | 'b'): string | null {
    const a = prixDiag('a');
    const b = prixDiag('b');
    if (!a || !b) return null;
    const montant = zone === 'a' ? a : zone === 'b' ? b : `${a} en zone A, ${b} en zone B`;
    return `Si l’intervention s’avère impossible, le diagnostic et le déplacement sont facturés ${montant} ; 30 % de ce montant sont déduits si nous intervenons dans les 30 jours.`;
  },
};
/** Mention complète, une phrase par supplément. `formules` : variante des formules à prix ferme. */
export const mentionPrix = (opts: { zone?: 'a' | 'b'; formules?: boolean } = {}) =>
  [opts.formules ? 'Formules à prix ferme : pas de demi-heure supplémentaire.' : supplements.demiHeure, supplements.diagnostic(opts.zone)]
    .filter(Boolean).join(' ');
/** Mention courte (encarts, listes) : « Au-delà de la 1re heure : +50 % par demi-heure entamée. Intervention
 *  impossible : diagnostic facturé 150 € TTC (zone A) ou 174 € TTC (zone B). » */
export const mentionPrixCourte = (opts: { zone?: 'a' | 'b'; formules?: boolean } = {}) => {
  const a = prixDiag('a');
  const b = prixDiag('b');
  const diag = !a || !b ? null
    : `Intervention impossible : diagnostic facturé ${opts.zone === 'a' ? a : opts.zone === 'b' ? b : `${a} (zone A) ou ${b} (zone B)`}.`;
  const demi = opts.formules ? 'Formules à prix ferme : pas de demi-heure supplémentaire.'
    : `Au-delà de la 1re heure : +${e.tarifs.demiHeurePct} % par demi-heure entamée.`;
  return [demi, diag].filter(Boolean).join(' ');
};

/** Détartrage « sur devis, après passage caméra » : ce passage préalable est-il facturé ?
 *  entreprise.cameraAvantDetartrageFacturee ; null = non confirmé → la page affiche une étiquette en préproduction. */
const inspection = e.tarifs.prestations.find((p) => p.cat === 'Inspection caméra' && p.a !== null);
export const cameraAvantDetartrage: string | null = e.cameraAvantDetartrageFacturee === true && inspection
  ? `Le passage caméra préalable est facturé au prix de la grille (${eur(ttc(inspection.a!, tauxParticulier(inspection)))} TTC en zone A).`
  : e.cameraAvantDetartrageFacturee === false
    ? 'Le passage caméra préalable est compris dans le devis de détartrage.'
    : null;
