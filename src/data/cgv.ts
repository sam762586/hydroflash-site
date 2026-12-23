/** CONDITIONS GÉNÉRALES DE VENTE (page /cgv/).
 *
 *  TEXTE REPRIS À L'IDENTIQUE DES CGV JOINTES AUX DEVIS PAR LE LOGICIEL (fonction `cgv` du logiciel de devis,
 *  version en ligne relevée le 07/12/2026) : articles, numéros et formulations sont les mêmes.
 *  LES DEUX TEXTES DOIVENT RESTER IDENTIQUES : une correction des CGV se fait dans le logiciel ET ici, le même jour.
 *
 *  Valeurs : source unique src/data/entreprise.ts (téléphone, e-mail, zones, tarif du diagnostic, durée de la
 *  garantie, médiateur, assurance, valeurs de `cgv`). Une valeur manquante s'écrit {{repère}} : la page l'affiche
 *  « à compléter » en préproduction, et la mise en ligne publique est refusée tant qu'il en reste
 *  (champsObligatoiresProduction).
 *  Mise en forme : **gras** ; l'espace insécable de la typographie française est posé par la page. */
import { entreprise as e } from './entreprise';
import { SITE_URL } from '../lib/env';
import { eur, ttc, TVA_NORMALE } from '../lib/prix';
import { livrableConfort } from './formules';

export type Bloc = { p?: string; cadre?: string; ul?: string[] };
export type Article = { n: number; titre: string; blocs: Bloc[] };

/** Valeur confirmée, ou repère « à compléter ». */
const ph = (v: string | null | undefined, repere: string) => (v && v.trim() ? v.trim() : `{{${repere}}}`);
const minuscule = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

const t = e.tarifs;
const mois = t.formules.garantieMois;
const diag = t.prestations.find((p) => p.nom.startsWith('Diagnostic'));
/** « 125 € HT (150 € TTC) » : le diagnostic est au taux normal. */
const prixDiag = (v: number | null | undefined) => (v == null ? '{{tarif du diagnostic}}' : `${eur(v)} HT (${eur(ttc(v, TVA_NORMALE))} TTC)`);
const site = new URL(e.siteUrl || SITE_URL).host;
const mediateur = e.mediateur ? `${e.mediateur.nom}, ${e.mediateur.adresse}, ${e.mediateur.site}` : null;

export const cgv = {
  titre: 'Conditions générales de vente',
  objet: 'Prestations d’assainissement, de débouchage, de curage et d’inspection caméra',
  /** « version en vigueur au … » : date à arrêter (entreprise.cgv.dateVersion). */
  version: ph(e.cgv.dateVersion, 'date de la version'),
  articles: [
    { n: 1, titre: 'Champ d’application', blocs: [
      { p: `Les présentes conditions s’appliquent aux prestations de ${e.nom} (débouchage, curage, détartrage, inspection caméra, pompage, entretien de pompes de relevage), pour les particuliers comme pour les professionnels, en Seine-Maritime et dans l’Eure. Elles sont remises avec chaque devis. **Les conditions particulières du devis (contenu de la formule, prix, garantie) prévalent sur les présentes conditions.**` },
    ] },
    { n: 2, titre: 'Devis et commande', blocs: [
      { p: '2.1 Toute intervention fait l’objet d’un devis détaillé et gratuit, remis avant le début des travaux, y compris en urgence. Sauf mention contraire, il est valable 30 jours.' },
      { p: '2.2 La signature du devis, sur papier ou à l’écran, vaut commande. Toute prestation non prévue au devis fait l’objet d’un nouveau devis, signé avant d’être réalisée.' },
      { p: `2.3 Si l’intervention s’avère impossible, le diagnostic et le déplacement sont facturés au tarif « diagnostic ou déplacement seul » : ${prixDiag(diag?.a)} en zone A, ${prixDiag(diag?.b)} en zone B, une heure et le trajet compris. 30 % de ce montant sont déduits de la facture si une intervention est réalisée dans les 30 jours.` },
      { p: '2.4 Pour un débouchage, nous proposons trois formules : Essentiel, Confort et Sérénité. Les formules Confort et Sérénité se souscrivent uniquement à distance, avant l’arrivée du technicien, par signature en ligne du devis. Une fois le technicien sur place, seule la formule Essentiel peut être commandée.' },
    ] },
    { n: 3, titre: 'Prix', blocs: [
      { p: `3.1 Les prix sont ceux de notre grille tarifaire en vigueur au jour du devis. Zone A : ${t.zones[0].libelle} ; zone B : ${minuscule(t.zones[1].libelle)}.` },
      { p: '3.2 Particuliers : prix TTC, identiques à toute heure, sans majoration la nuit, le week-end ni les jours fériés.' },
      { p: '3.3 Les forfaits comprennent le déplacement et la première heure d’intervention. Au-delà, toute demi-heure entamée est facturée 50 % du prix de la prestation, sauf si le devis fixe un prix ferme.' },
      { p: '3.4 Professionnels : prix HT de la grille professionnelle, valables en semaine, du lundi au vendredi de 8 h à 18 h. En dehors de ces horaires (soir, nuit, samedi, dimanche et jours fériés), une majoration s’applique selon le créneau : elle est annoncée avant l’intervention et figure sur le devis.' },
      { p: '3.5 TVA : 10 % pour le débouchage, le curage, le détartrage et l’entretien des réseaux et des pompes de relevage dans des locaux d’habitation achevés depuis plus de deux ans, sur certification du client portée sur le devis ou la facture ; 20 % dans les autres cas, notamment pour l’inspection caméra, le diagnostic, le pompage et les locaux professionnels.' },
    ] },
    { n: 4, titre: 'Déroulement de l’intervention', blocs: [
      { p: '4.1 Le client donne accès aux lieux, aux regards et aux appareils concernés, et nous indique ce qu’il sait du réseau : plans, travaux récents, problèmes connus.' },
      { p: '4.2 Avant un curage haute pression, nous vous demandons de fermer les abattants des WC ; nous protégeons les appareils sanitaires situés en contrebas, qui peuvent projeter de l’eau.' },
      { p: '4.3 Si une canalisation ou un regard est susceptible de contenir de l’amiante (amiante-ciment), l’intervention peut être suspendue ou adaptée, et nous pouvons vous demander le résultat d’un repérage avant de poursuivre.' },
      { p: '4.4 Nos techniciens peuvent refuser ou interrompre une intervention qui présente un danger pour les personnes (espace confiné non sécurisé, risque d’effondrement, présence de gaz).' },
      { p: '4.5 En fin d’intervention, l’écoulement est vérifié avec vous et un bon d’intervention est établi. Les vidéos, photos et rapports prévus par la formule vous sont transmis par e-mail.' },
      { p: '4.6 Après un pompage, les documents de suivi des déchets vous sont remis : conservez-les.' },
    ] },
    { n: 5, titre: 'Paiement', blocs: [
      { p: `5.1 Particuliers : carte bancaire ou espèces ; les chèques ne sont pas acceptés. Pour les prestations payables à distance (art. 5.2) : ${ph(e.cgv.paiementDistance, 'moyen de paiement à distance, à choisir')}.` },
      { p: '5.2 Contrat signé à votre domicile : les travaux urgents que vous avez demandés sont payables en fin d’intervention ; les autres prestations sont payables à partir du 8e jour suivant la signature (art. L221-10 du Code de la consommation). Contrat conclu à distance, avant notre venue (téléphone, e-mail, signature en ligne) : payable en fin d’intervention.' },
      { p: `5.3 Professionnels : paiement par carte, espèces ou virement, à ${ph(e.cgv.delaiPaiementPro, 'délai de paiement des professionnels')} date de facture. Pas d’escompte pour paiement anticipé. Tout retard entraîne, sans rappel, des pénalités au taux de trois fois le taux d’intérêt légal et une indemnité forfaitaire de 40 € pour frais de recouvrement (art. L441-10 et D441-5 du Code de commerce).` },
    ] },
    { n: 6, titre: 'Droit de rétractation', blocs: [
      { p: '6.1 Pour un contrat signé à votre domicile ou conclu à distance, vous disposez de 14 jours à compter de sa conclusion pour vous rétracter, sans motif, au moyen du formulaire joint ou de toute déclaration dénuée d’ambiguïté (art. L221-18). Si vous avez signé votre devis en ligne, vous pouvez aussi vous rétracter en ligne : ouvrez le lien de votre devis et utilisez le bouton « Renoncer au contrat ici ». Nous vous envoyons alors, sans délai, un accusé de réception par e-mail, avec le contenu de votre déclaration, sa date et son heure (art. L221-21).' },
      { p: '6.2 Ce droit ne s’applique pas aux travaux d’entretien ou de réparation urgents que vous avez expressément demandés, dans la limite des travaux strictement nécessaires pour répondre à l’urgence (art. L221-28, 8°).' },
      { p: '6.3 Exécution avant la fin du délai. Une prestation ne commence avant la fin du délai de rétractation que si vous en faites la demande expresse, recueillie par écrit, sur papier ou à l’écran. Si vous vous rétractez ensuite, vous payez un montant proportionnel à ce qui a été réalisé jusqu’à la communication de votre décision (art. L221-25).' },
      { p: '6.4 Prestation entièrement exécutée. Vous ne pouvez plus vous rétracter lorsque la prestation a été entièrement exécutée avant la fin du délai, si vous avez donné votre accord préalable exprès à cette exécution et renoncé expressément à votre droit de rétractation (art. L221-28, 1°).' },
      { p: '6.5 Les professionnels employant cinq salariés au plus bénéficient de ces règles lorsque la prestation n’entre pas dans le champ de leur activité principale (art. L221-3).' },
    ] },
    { n: 7, titre: 'Garanties', blocs: [
      { p: '**7.1 Notre responsabilité.** Nous sommes responsables de la bonne exécution de nos prestations. Aucune disposition des présentes conditions ne limite votre droit à réparation en cas de manquement de notre part. Les garanties légales applicables aux pièces fournies restent dues.' },
      { p: `**7.2 Pas de réintervention gratuite, sauf formule Sérénité.** Les formules Essentiel et Confort, comme toutes nos autres prestations (curage, détartrage, pompage, inspection caméra, entretien de pompes de relevage), ne comprennent pas de réintervention gratuite, sauf mention contraire sur le devis : un nouveau bouchon ou une nouvelle intervention après notre départ est facturé selon la grille en vigueur. L’écoulement est vérifié avec vous avant notre départ ; avec la formule Confort, ${livrableConfort.cgv} montrent aussi l’état du tronçon à notre départ. Un problème qui réapparaît à cause d’un défaut de notre intervention relève toutefois de notre responsabilité (art. 7.1) : nous revenons sans frais.` },
      { cadre: `**7.3 Formule Sérénité : réintervention gratuite pendant ${mois} mois.**`, ul: [
        `**Durée :** ${mois} mois à compter de la date de l’intervention.`,
        '**Périmètre :** le tronçon curé et inspecté, tel que décrit dans le rapport d’inspection remis avec la formule.',
        '**Ce qui est gratuit :** le déplacement et le débouchage ou le curage de ce tronçon, à chaque nouveau bouchon pendant la durée de la garantie.',
        `**Comment en bénéficier :** appelez le ${e.telephone.affiche} en indiquant le numéro du devis ; nous intervenons dans les mêmes délais qu’une intervention ordinaire.`,
      ] },
      { p: '**7.4 Exclusions.** La réintervention gratuite ne s’applique pas lorsque le nouveau bouchon est causé par :', ul: [
        'des corps étrangers : lingettes, même dites biodégradables, protections hygiéniques, couches, cotons-tiges, essuie-tout, litière, objets ;',
        'des déversements anormaux : huiles de friture ou graisses de cuisson versées dans les évacuations, déchets alimentaires en quantité, produits de chantier (plâtre, ciment, colle, peinture, gravats) ;',
        'un défaut de l’ouvrage signalé dans notre rapport (racines, contre-pente, écrasement, casse, déboîtement), tant que les travaux préconisés n’ont pas été réalisés ;',
        'une cause extérieure : mise en charge ou refoulement du réseau public, inondation, gel, mouvement de terrain, travaux d’un tiers ;',
        'l’intervention d’un tiers sur le tronçon traité, ou un dommage causé par des produits déboucheurs chimiques ;',
        'une partie du réseau non traitée : autres tronçons, appareils sanitaires et leurs siphons, broyeurs, pompes de relevage, bacs à graisse, réseau public au-delà du regard de branchement.',
      ] },
      { p: 'Un défaut présent sur le tronçon inspecté mais non signalé dans notre rapport reste couvert par la garantie.' },
      { p: '**7.5 Si la cause relève d’une exclusion.** Il nous appartient de l’établir : nous vous montrons sur place, images de la caméra à l’appui, la cause du nouveau bouchon. Si elle relève d’une exclusion, le déplacement et le diagnostic sont facturés au tarif « diagnostic ou déplacement seul » (art. 2.3), et toute intervention fait l’objet d’un nouveau devis signé avant d’être réalisée. En cas de désaccord, vous pouvez saisir le médiateur de la consommation (art. 10).' },
    ] },
    { n: 8, titre: 'Responsabilité et assurance', blocs: [
      { p: `Les désordres préexistants du réseau qui ne résultent pas de notre intervention (canalisation déjà fissurée, joints non étanches, racines) ne nous sont pas imputables ; nous vous signalons ceux que nous constatons. Assurance responsabilité civile professionnelle : ${ph(e.assuranceRcPro, 'assureur, n° de contrat, zone couverte')}.` },
    ] },
    { n: 9, titre: 'Données personnelles', blocs: [
      { p: `Vos données servent à traiter votre demande, réaliser l’intervention et établir les factures. Leur durée de conservation et vos droits (accès, rectification, effacement, opposition) sont décrits dans notre politique de confidentialité, sur ${site}.` },
    ] },
    { n: 10, titre: 'Réclamations, médiation et litiges', blocs: [
      { p: `Adressez toute réclamation par écrit à ${e.email}. À défaut d’accord, le consommateur peut recourir gratuitement au médiateur de la consommation : ${ph(mediateur, 'médiateur : nom, adresse, site')}. Le droit français s’applique. Pour les litiges entre commerçants, le tribunal de commerce de Rouen est seul compétent.` },
    ] },
  ] as Article[],
};

/** FORMULAIRE DE RÉTRACTATION : modèle joint aux devis par le logiciel (annexe de l'article R221-1 du Code de la
 *  consommation), repris à l'identique. `lignes` : nombre de lignes à remplir sous chaque mention. */
const siege = e.adresse ? `${e.adresse.rue}, ${e.adresse.cp} ${e.adresse.ville}` : null;
export const formulaireRetractation = {
  titre: 'Formulaire de rétractation',
  intro: '(Veuillez compléter et renvoyer le présent formulaire uniquement si vous souhaitez vous rétracter du contrat.)',
  mentions: [
    { texte: `À l’attention de ${e.nom}, ${ph(siege, 'adresse du siège')}, ${e.email} :`, lignes: 0 },
    { texte: 'Je/nous (*) vous notifie/notifions (*) par la présente ma/notre (*) rétractation du contrat portant sur la vente du bien (*)/pour la prestation de services (*) ci-dessous :', lignes: 2 },
    { texte: 'Commandé le (*)/reçu le (*) :', lignes: 1 },
    { texte: 'Nom du (des) consommateur(s) :', lignes: 1 },
    { texte: 'Adresse du (des) consommateur(s) :', lignes: 2 },
    { texte: 'Signature du (des) consommateur(s) (uniquement en cas de notification du présent formulaire sur papier) :', lignes: 1 },
    { texte: 'Date :', lignes: 1 },
  ],
  note: '(*) Rayez la mention inutile.',
  savoirTitre: 'À savoir',
  savoir: [
    'Délai : 14 jours à compter de la signature du devis.',
    `Envoi par courrier (lettre recommandée conseillée) ou par e-mail à ${e.email}.`,
    'Devis signé en ligne : vous pouvez aussi vous rétracter sur la page de votre devis, avec le bouton « Renoncer au contrat ici » ; un accusé de réception vous est envoyé par e-mail.',
    'Si vous avez demandé expressément que ces prestations soient réalisées tout de suite, vous payez la part déjà réalisée au moment de votre rétractation ; une fois la prestation entièrement réalisée, avec votre renonciation expresse, vous ne pouvez plus vous rétracter.',
  ],
};
