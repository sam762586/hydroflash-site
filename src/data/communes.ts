/* Communes couvertes par une page dédiée.
   Populations : INSEE, populations légales — reprises telles quelles des pages
   départementales (src/pages/zones-intervention/seine-maritime-76.astro et eure-27.astro).
   `zone` renvoie à la grille tarifaire (entreprise.tarifs.zones) :
     'A'  → Rouen et 20 km autour
     'B'  → au-delà de 20 km
     'AB' → à la limite des deux : la zone est confirmée au téléphone selon l'adresse.

   INDEXATION (audit du 07/12/2026). Les 41 pages de communes partagent 58 à 83 % de leur texte : publiées toutes
   indexées, elles risquent d'être vues comme des pages satellites (« doorway pages ») et de pénaliser le site.
   Audit du 08/12/2026 (action A35) : seules Rouen, Le Havre et Évreux sont indexées (`indexee: true`), une par
   grand bassin. Les autres (dont Dieppe, Vernon, Elbeuf, Sotteville-lès-Rouen, Le Grand-Quevilly, Louviers et
   Fécamp, indexées jusque-là) restent en ligne et liées, en « noindex, follow ».
   RÉINDEXER UNE COMMUNE, quand sa page a un contenu qui lui est propre (photos réelles d'interventions sur place,
   particularités vérifiées du réseau de la commune, questions réellement posées par ses habitants…) :
     1. passer `indexee` à true ici : la page passe en « index, follow », entre dans le sitemap (filtre de
        astro.config.mjs) et nomme la ville dans areaServed (src/lib/schema.ts), sans autre modification ;
     2. vérifier que son texte diffère nettement de celui des autres pages de communes ;
     3. `npm run build:prod`, mettre en ligne, puis demander l'indexation de l'URL dans Google Search Console. */

export type Commune = {
  nom: string;
  slug: string;
  cp: string;
  dep: '76' | '27';
  /** Population INSEE. Absente quand nous n'avons pas le chiffre : la page
      n'affiche alors aucun nombre plutôt qu'une estimation. */
  population?: number;
  bassin: string;
  zone: 'A' | 'B' | 'AB';
  /** Dominante de l'habitat, qui oriente le type d'intervention. */
  tissu: 'urbain' | 'periurbain' | 'bourg';
  /** Secteur géographique, utilisé pour varier le texte d'une page à l'autre. */
  secteur?: 'cailly' | 'plateau-est' | 'boucle-seine' | 'rive-gauche';
  /** Page proposée aux moteurs de recherche (voir « INDEXATION » ci-dessus). false : la page reste en ligne et
      liée (pages département, page des zones, communes voisines) mais porte « noindex, follow », sort du sitemap
      et ne nomme pas la ville dans les données structurées (areaServed). */
  indexee: boolean;
};

export const communes: Commune[] = [
  // ---- Agglomération de Rouen : zone A ----
  { nom: 'Rouen',                    slug: 'rouen',                    cp: '76000', dep: '76', population: 117662, bassin: 'Agglomération de Rouen', zone: 'A',  tissu: 'urbain', indexee: true },
  { nom: 'Saint-Étienne-du-Rouvray', slug: 'saint-etienne-du-rouvray', cp: '76800', dep: '76', population: 29518,  bassin: 'Agglomération de Rouen', zone: 'A',  tissu: 'urbain', indexee: false },
  { nom: 'Sotteville-lès-Rouen',     slug: 'sotteville-les-rouen',     cp: '76300', dep: '76', population: 29003,  bassin: 'Agglomération de Rouen', zone: 'A',  tissu: 'urbain', indexee: false },
  { nom: 'Le Grand-Quevilly',        slug: 'le-grand-quevilly',        cp: '76120', dep: '76', population: 25789,  bassin: 'Agglomération de Rouen', zone: 'A',  tissu: 'urbain', indexee: false },
  { nom: 'Le Petit-Quevilly',        slug: 'le-petit-quevilly',        cp: '76140', dep: '76', population: 22208,  bassin: 'Agglomération de Rouen', zone: 'A',  tissu: 'urbain', indexee: false },
  { nom: 'Mont-Saint-Aignan',        slug: 'mont-saint-aignan',        cp: '76130', dep: '76', population: 20165,  bassin: 'Agglomération de Rouen', zone: 'A',  tissu: 'periurbain', indexee: false },
  { nom: 'Barentin',                 slug: 'barentin',                 cp: '76360', dep: '76', population: 12022,  bassin: 'Pays de Caux intérieur', zone: 'A',  tissu: 'periurbain', indexee: false },

  // ---- Boucle d'Elbeuf et Pont-de-l'Arche : zone A (confirmé par Samuel le 19/11/2026) ----
  { nom: 'Elbeuf',                   slug: 'elbeuf',                   cp: '76500', dep: '76', population: 15474,  bassin: "Boucle d'Elbeuf",        zone: 'A',  tissu: 'urbain', indexee: false },
  { nom: 'Caudebec-lès-Elbeuf',      slug: 'caudebec-les-elbeuf',      cp: '76320', dep: '76', population: 10476,  bassin: "Boucle d'Elbeuf",        zone: 'A',  tissu: 'periurbain', indexee: false },
  { nom: 'Saint-Aubin-lès-Elbeuf',   slug: 'saint-aubin-les-elbeuf',   cp: '76410', dep: '76', population: 8443,   bassin: "Boucle d'Elbeuf",        zone: 'A',  tissu: 'periurbain', indexee: false },
  { nom: "Pont-de-l'Arche",          slug: 'pont-de-l-arche',          cp: '27340', dep: '27', population: 4133,   bassin: 'Vallée de Seine',        zone: 'A',  tissu: 'bourg', indexee: false },

  // ---- Vallée du Cailly et nord-ouest rouennais : zone A ----
  { nom: 'Canteleu',                 slug: 'canteleu',                 cp: '76380', dep: '76', bassin: 'Agglomération de Rouen', zone: 'A', tissu: 'periurbain', secteur: 'cailly', indexee: false },
  { nom: 'Maromme',                  slug: 'maromme',                  cp: '76150', dep: '76', bassin: 'Agglomération de Rouen', zone: 'A', tissu: 'periurbain', secteur: 'cailly', indexee: false },
  { nom: 'Déville-lès-Rouen',        slug: 'deville-les-rouen',        cp: '76250', dep: '76', bassin: 'Agglomération de Rouen', zone: 'A', tissu: 'periurbain', secteur: 'cailly', indexee: false },
  { nom: 'Notre-Dame-de-Bondeville', slug: 'notre-dame-de-bondeville', cp: '76960', dep: '76', bassin: 'Agglomération de Rouen', zone: 'A', tissu: 'periurbain', secteur: 'cailly', indexee: false },
  { nom: 'Malaunay',                 slug: 'malaunay',                 cp: '76770', dep: '76', bassin: 'Agglomération de Rouen', zone: 'A', tissu: 'bourg',      secteur: 'cailly', indexee: false },

  // ---- Plateau est et nord : zone A ----
  { nom: 'Darnétal',                 slug: 'darnetal',                 cp: '76160', dep: '76', bassin: 'Agglomération de Rouen', zone: 'A', tissu: 'periurbain', secteur: 'plateau-est', indexee: false },
  { nom: 'Bois-Guillaume',           slug: 'bois-guillaume',           cp: '76230', dep: '76', bassin: 'Agglomération de Rouen', zone: 'A', tissu: 'periurbain', secteur: 'plateau-est', indexee: false },
  { nom: 'Isneauville',              slug: 'isneauville',              cp: '76230', dep: '76', bassin: 'Agglomération de Rouen', zone: 'A', tissu: 'bourg',      secteur: 'plateau-est', indexee: false },
  { nom: 'Bonsecours',               slug: 'bonsecours',               cp: '76240', dep: '76', bassin: 'Agglomération de Rouen', zone: 'A', tissu: 'periurbain', secteur: 'plateau-est', indexee: false },
  { nom: 'Le Mesnil-Esnard',         slug: 'le-mesnil-esnard',         cp: '76240', dep: '76', bassin: 'Agglomération de Rouen', zone: 'A', tissu: 'periurbain', secteur: 'plateau-est', indexee: false },
  { nom: 'Franqueville-Saint-Pierre',slug: 'franqueville-saint-pierre',cp: '76520', dep: '76', bassin: 'Agglomération de Rouen', zone: 'A', tissu: 'periurbain', secteur: 'plateau-est', indexee: false },

  // ---- Boucle de Seine, rive gauche : zone A ----
  { nom: 'Oissel',                   slug: 'oissel',                   cp: '76350', dep: '76', bassin: 'Agglomération de Rouen', zone: 'A', tissu: 'periurbain', secteur: 'boucle-seine', indexee: false },
  { nom: 'Grand-Couronne',           slug: 'grand-couronne',           cp: '76530', dep: '76', bassin: 'Agglomération de Rouen', zone: 'A', tissu: 'periurbain', secteur: 'boucle-seine', indexee: false },
  { nom: 'Petit-Couronne',           slug: 'petit-couronne',           cp: '76650', dep: '76', bassin: 'Agglomération de Rouen', zone: 'A', tissu: 'periurbain', secteur: 'boucle-seine', indexee: false },
  { nom: 'Saint-Pierre-lès-Elbeuf',  slug: 'saint-pierre-les-elbeuf',  cp: '76320', dep: '76', bassin: "Boucle d'Elbeuf",        zone: 'A', tissu: 'periurbain', secteur: 'boucle-seine', indexee: false },

  // ---- Seine-Maritime, zone B ----
  { nom: 'Le Havre',                 slug: 'le-havre',                 cp: '76600', dep: '76', population: 166687, bassin: 'Agglomération du Havre', zone: 'B',  tissu: 'urbain', indexee: true },
  { nom: 'Dieppe',                   slug: 'dieppe',                   cp: '76200', dep: '76', population: 28496,  bassin: "Côte d'Albâtre",         zone: 'B',  tissu: 'urbain', indexee: false },
  { nom: 'Fécamp',                   slug: 'fecamp',                   cp: '76400', dep: '76', population: 17313,  bassin: "Côte d'Albâtre",         zone: 'B',  tissu: 'urbain', indexee: false },
  { nom: 'Montivilliers',            slug: 'montivilliers',            cp: '76290', dep: '76', population: 15478,  bassin: 'Agglomération du Havre', zone: 'B',  tissu: 'periurbain', indexee: false },
  { nom: 'Bolbec',                   slug: 'bolbec',                   cp: '76210', dep: '76', population: 11590,  bassin: 'Estuaire et vallée du Commerce', zone: 'B', tissu: 'bourg', indexee: false },
  { nom: 'Yvetot',                   slug: 'yvetot',                   cp: '76190', dep: '76', population: 11438,  bassin: 'Pays de Caux intérieur', zone: 'B',  tissu: 'bourg', indexee: false },
  { nom: 'Lillebonne',               slug: 'lillebonne',               cp: '76170', dep: '76', population: 8541,   bassin: 'Estuaire et vallée du Commerce', zone: 'B', tissu: 'bourg', indexee: false },

  // ---- Eure, zone B ----
  { nom: 'Évreux',                   slug: 'evreux',                   cp: '27000', dep: '27', population: 49360,  bassin: "Agglomération d'Évreux", zone: 'B',  tissu: 'urbain', indexee: true },
  { nom: 'Vernon',                   slug: 'vernon',                   cp: '27200', dep: '27', population: 25290,  bassin: 'Vallée de Seine',        zone: 'B',  tissu: 'urbain', indexee: false },
  { nom: 'Louviers',                 slug: 'louviers',                 cp: '27400', dep: '27', population: 18705,  bassin: 'Vallée de Seine',        zone: 'B',  tissu: 'urbain', indexee: false },
  { nom: 'Val-de-Reuil',             slug: 'val-de-reuil',             cp: '27100', dep: '27', population: 13245,  bassin: 'Vallée de Seine',        zone: 'B',  tissu: 'periurbain', indexee: false },
  { nom: 'Gisors',                   slug: 'gisors',                   cp: '27140', dep: '27', population: 12410,  bassin: 'Vexin normand',          zone: 'B',  tissu: 'bourg', indexee: false },
  { nom: 'Pont-Audemer',             slug: 'pont-audemer',             cp: '27500', dep: '27', population: 10023,  bassin: "Ouest de l'Eure",        zone: 'B',  tissu: 'bourg', indexee: false },
  { nom: 'Bernay',                   slug: 'bernay',                   cp: '27300', dep: '27', population: 9765,   bassin: "Ouest de l'Eure",        zone: 'B',  tissu: 'bourg', indexee: false },
  { nom: 'Les Andelys',              slug: 'les-andelys',              cp: '27700', dep: '27', population: 7706,   bassin: 'Vallée de Seine',        zone: 'B',  tissu: 'bourg', indexee: false },
];

/** Les autres communes de la même intercommunalité, pour le maillage interne. */
export const voisines = (c: Commune) =>
  communes.filter((x) => x.slug !== c.slug && x.bassin === c.bassin);

/** À défaut de voisines dans le même bassin, les plus proches du même département. */
export const memeDepartement = (c: Commune) =>
  communes.filter((x) => x.slug !== c.slug && x.dep === c.dep).slice(0, 6);
