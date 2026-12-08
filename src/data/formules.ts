/** DÉBOUCHAGE À L'HYDROCUREUR : LES TROIS FORMULES (décision du 04/12/2026).
 *
 *  TEXTES REPRIS DU DEVIS À TROIS FORMULES DU LOGICIEL (version 3 des textes, 04/12/2026) : le site annonce,
 *  mot pour mot, ce que le client lira sur le devis qu'il signe. Une modification se fait aux deux endroits.
 *  Prix : entreprise.tarifs.formules (calcul dans src/lib/formules.ts). Garanties : CGV, art. 7 (src/data/cgv.ts).
 *
 *  Règle (CGV, art. 2.4) : Confort et Sérénité se choisissent uniquement à distance, avant l'arrivée du
 *  technicien ; sur place, seule Essentiel peut être signée. */
import { entreprise as e } from './entreprise';

const mois = e.tarifs.formules.garantieMois;

/** LIVRABLE DU CONTRÔLE CAMÉRA DE LA FORMULE CONFORT : source unique (liste de la formule, CGV art. 7.2).
 *  Audit du 07/12/2026 : la page annonçait « photos envoyées dès le lendemain », les CGV « la vidéo transmise ».
 *  Le format (photos ou vidéo) et le délai d'envoi ne sont pas tranchés : le texte s'en tient à ce qui est vrai
 *  dans les deux cas (des images, envoyées par e-mail, comme le dit l'art. 4.5 des CGV) et `aConfirmer` affiche
 *  l'étiquette « à confirmer » en préproduction. Une fois tranché : préciser `texte` et `cgv`, mettre
 *  `aConfirmer` à null, et reporter la formulation dans le logiciel de devis. */
export const livrableConfort = {
  /** Ligne de la formule (page, devis). */
  texte: 'Images du contrôle caméra transmises par e‑mail',
  /** Groupe nominal repris dans les CGV (art. 7.2). */
  cgv: 'les images du contrôle caméra transmises par e-mail',
  aConfirmer: 'photos ou vidéo, et délai d’envoi : à confirmer' as string | null,
};

export type CleFormule = 'essentiel' | 'confort' | 'serenite';
/** Un point de la formule : texte seul, ou texte accompagné d'une étiquette « à confirmer » (préproduction). */
export type Point = string | { texte: string; aConfirmer: string | null };
export type Formule = {
  cle: CleFormule; nom: string; accroche: string; points: Point[];
  /** true : se signe aussi sur place ; false : uniquement à distance, avant l'arrivée du technicien. */
  surPlace: boolean;
  /** Garantie de réintervention gratuite (Sérénité) ; sinon la mention « non couvert ». */
  garantie: { titre: string; texte: string } | null;
};

export const formules: Formule[] = [
  {
    cle: 'essentiel', nom: 'Essentiel', accroche: 'On débouche.', surPlace: true, garantie: null,
    points: [
      'Débouchage à l’hydrocureur haute pression',
      'Déplacement et 1 h d’intervention inclus',
      'Contrôle de l’écoulement avant de partir',
    ],
  },
  {
    cle: 'confort', nom: 'Confort', accroche: 'On débouche et on vérifie.', surPlace: false, garantie: null,
    points: [
      'Tout l’Essentiel',
      'Passage caméra sur le tronçon débouché (jusqu’à 30 m)',
      { texte: livrableConfort.texte, aConfirmer: livrableConfort.aConfirmer },
      'Vous voyez l’état du tronçon, et nous vous signalons les défauts visibles',
    ],
  },
  {
    cle: 'serenite', nom: 'Sérénité', accroche: 'On traite la cause, pas seulement le bouchon.', surPlace: false,
    garantie: { titre: `Garantie ${mois} mois`, texte: 'Réintervention gratuite sur le tronçon traité, hors exclusions.' },
    points: [
      'Débouchage à l’hydrocureur',
      'Curage du collecteur jusqu’au regard de branchement',
      'Inspection caméra et rapport PDF',
      'Schéma de principe et localisation de toutes les anomalies constatées',
      'Trappe de visite offerte si nécessaire',
    ],
  },
];

export const textesFormules = {
  /** Mention des formules sans garantie de réintervention (CGV, art. 7.2). */
  nonCouvert: 'Nouveau bouchon après notre départ : non couvert.',
  /** Règle « à distance » (CGV, art. 2.4). */
  distanceTitre: 'Confort et Sérénité : uniquement à distance.',
  distance: 'Elles se choisissent avant l’arrivée du technicien, par signature en ligne du devis envoyé par e‑mail ou SMS. Une fois le technicien sur place, seule la formule Essentiel peut être signée.',
  distanceCourt: 'Uniquement à distance, avant notre arrivée',
  surPlaceCourt: 'À distance ou sur place',
  /** Sens du prix « Séparément » de la Sérénité. */
  separement: 'total des prix de notre grille pour chaque prestation commandée seule (curage compté au minimum de la grille, 1 h) ; garantie non comptée.',
  /** Sens du prix « Séparément » de Confort (passage caméra sans rapport commandé seul, hors grille). */
  separementConfort: 'débouchage et passage caméra sans rapport commandés chacun seul',
  /** Prix fermes : la règle de la demi-heure supplémentaire ne s'applique pas à une formule. */
  fermes: 'Prix fermes pour les prestations décrites, identiques à toute heure pour les particuliers. Toute prestation supplémentaire fait l’objet d’un nouveau devis.',
};
