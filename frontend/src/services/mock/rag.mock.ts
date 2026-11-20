// ============================================================
// SmartSite AI – Demo RAG engine
// Local, deterministic lexical retriever (TF-IDF lite + term
// coverage + freshness bonus). No model, no network call.
// ============================================================

export type RagCategory =
  | 'qhse'
  | 'materiaux'
  | 'contrat'
  | 'note_chantier'
  | 'norme'
  | 'approvisionnement'
  | 'planning';

export type RagSourceType = 'Procédure QHSE' | 'Spécification matériau' | 'Clause contractuelle' | 'Note de chantier' | 'Norme' | 'Rapport';

export interface RagPassage {
  id: string;
  title: string;
  category: RagCategory;
  sourceType: RagSourceType;
  docName: string;
  projectId?: string;
  page: number;
  date: string;
  content: string;
}

export interface RagSearchResult {
  passage: RagPassage;
  score: number;
  relevance: number;
  matchedTerms: string[];
  coverage: number;
  excerpt: string;
  rank: number;
}

export interface RagFilters {
  categories?: RagCategory[];
  sourceTypes?: RagSourceType[];
  projectIds?: string[];
  from?: string;
  to?: string;
}

export const RAG_CATEGORY_LABELS: Record<RagCategory, string> = {
  qhse: 'Procédure QHSE',
  materiaux: 'Spécification matériau',
  contrat: 'Clause contractuelle',
  note_chantier: 'Note de chantier',
  norme: 'Norme / réglementation',
  approvisionnement: 'Approvisionnement',
  planning: 'Planning',
};

// ─── Simulated knowledge base (24 passages) ───────────────────
export const RAG_CORPUS: RagPassage[] = [
  {
    id: 'pg1', category: 'qhse', sourceType: 'Procédure QHSE', docName: 'Reglement_QHSE_SmartSite_v3.docx', page: 12, date: '2025-01-15',
    title: 'Port obligatoire des EPI sur zone de levage',
    projectId: 'p1',
    content: 'Le port du casque, des chaussures de sécurité et du gilet haute visibilité est obligatoire dans toute zone de levage. Le harnais anti-chute avec double longe est exigé au-delà de 2 mètres de hauteur. Tout collaborateur situé sous une charge suspendue est mis à pied immédiate de la zone. Le chef de chantier vérifie l\'équipement au pointage et note les non-conformités sur la fiche QHSE-04.',
  },
  {
    id: 'pg2', category: 'qhse', sourceType: 'Procédure QHSE', docName: 'Plan_Securite_Sante_Medina_Mall.pdf', page: 31, date: '2024-01-25',
    title: 'Travaux en hauteur : échafaudage et garde-corps',
    projectId: 'p2',
    content: 'Avant toute mise en service, l\'échafaudage doit être contrôlé par une personne compétente et muni de la carte verte d\'autorisation. Les garde-corps sont obligatoires à chaque niveau travaillé, y compris provisoires, à 1 mètre et 0,45 mètre. L\'absence de garde-corps sur une dalle est un arrêt immédiat du lot concerné jusqu\'à remise en conformité.',
  },
  {
    id: 'pg3', category: 'qhse', sourceType: 'Procédure QHSE', docName: 'ISO_45001_2018_Management_SST.pdf', page: 22, date: '2023-09-15',
    title: 'Déclaration et traitement des incidents',
    content: 'Tout incident, y compris un presque-accident, doit être déclaré sous 24 heures au responsable QHSE. La fiche d\'investigation comprend l\'arbre des causes, les mesures conservatoires et les actions correctives avec responsable et échéance. Une action corrective non soldée à son échéance est escaladée à la direction de projet.',
  },
  {
    id: 'pg4', category: 'qhse', sourceType: 'Procédure QHSE', docName: 'Reglement_QHSE_SmartSite_v3.docx', page: 27, date: '2025-01-15',
    title: 'Permis de feu et travaux à chaud',
    projectId: 'p4',
    content: 'Le permis de feu est délivré par le chef de chantier pour une journée et renouvelé chaque matin. Il impose un extincteur à proximité, la présence d\'un surveillant de feu pendant deux heures après l\'arrêt du soudage et le dégagement des matériaux combustibles dans un rayon de 5 mètres. Aucun travail à chaud n\'est autorisé en présence d\'hydrocarbures ou de membranes bitumineuses sans dérogation écrite.',
  },
  {
    id: 'pg5', category: 'norme', sourceType: 'Norme', docName: 'Norme_NF_EN_206_Beton.pdf', page: 45, date: '2023-06-01',
    title: 'Classes d\'exposition du béton XC2 et resistance',
    content: 'La classe d\'exposition XC2 correspond à un environnement humide rarément sec. Pour les éléments verticaux courants, la classe de résistance minimale est C25/30 avec un rapport eau/ciment maximal de 0,60 et un dosage minimal en ciment de 280 kg par mètre cube. En XC3, la valeur e/c est ramenée à 0,55 et la résistance minimale à C30/37.',
  },
  {
    id: 'pg6', category: 'norme', sourceType: 'Norme', docName: 'Norme_NF_EN_206_Beton.pdf', page: 61, date: '2023-06-01',
    title: 'Carnet de bétonnage et éprouvettes',
    content: 'Le carnet de bétonnage est rempli à chaque toupie : heure, volume, classe de résistance, dosage en adjuvant et température. Trois éprouvettes sont prélevées pour 75 mètres cubes coulés et une série complémentaire par niveau. La résistance est réputée conforme si la moyenne des éprouvettes à 28 jours atteint la classe visée sans valeur isolée inférieure de plus de 3 MPa.',
  },
  {
    id: 'pg7', category: 'materiaux', sourceType: 'Spécification matériau', docName: 'CCTP_Lot1_Les_Pins_2024.pdf', page: 18, date: '2024-03-05',
    title: 'Acier HA Fe500D : acceptance et stockage',
    projectId: 'p1',
    content: 'Les aciers pour béton armé sont de nuance Fe500D, livrés avec certificat de conformité et marquage nominal. Le stockage se fait sur calfeurs bois, à l\'abri du sol, séparé par diamètre, avec bâchage contre l\'oxydation. Une barre corrodée piqûre ou pliée est rebutée avant mise en œuvre. Le pliage à froid ne dépasse pas les rayons minimaux du DSTU.',
  },
  {
    id: 'pg8', category: 'materiaux', sourceType: 'Spécification matériau', docName: 'Notice_Technique_Adjuvants_SOTUBEMA.pdf', page: 7, date: '2023-07-10',
    title: 'Superplastifiant HRWR : dosage et incorporation',
    content: 'Le superplastifiant à haut pouvoir réducteur d\'eau est incorporé après au moins 50 pour cent de l\'eau de gâchage. Le dosage usuel est de 0,8 litre pour 100 kilogrammes de ciment, jamais cumulé avec un entraîneur d\'air sans essai préalable en laboratoire. Un surdosage provoque une ségrégation et un retard de prise supérieur à six heures.',
  },
  {
    id: 'pg9', category: 'materiaux', sourceType: 'Spécification matériau', docName: 'Cahier_Charges_Rivage_Bleu_Finitions.pdf', page: 44, date: '2024-07-01',
    title: 'Carrelage grand format : pose et tolérances',
    projectId: 'p3',
    content: 'Le grès cérame 60x60 et 80x80 est posé double encollage avec mortier colle C2 S1 et croix de 2 millimètres. La planéité est contrôlée à la règle de 2 mètres avec un défaut maximal de 2 millimètres. La jointoiement intervient après 24 heures et les pièces sont interdites de circulation lourde pendant 72 heures.',
  },
  {
    id: 'pg10', category: 'materiaux', sourceType: 'Spécification matériau', docName: 'Rapport_Geotechnique_Les_Pins_Final.pdf', page: 96, date: '2024-02-15',
    title: 'Fondations profondes : pieux et essai de charge',
    projectId: 'p1',
    content: 'Les fondations profondes sont réalisées conformément au rapport géotechnique GEO-2024-042 : pieux forçés de 60 centimètres de diamètre, ancrage 18 mètres dans le sable dense. Un essai de charge à la rupture est exigé sur deux pieux sur cinquante. Tout écart de plus de 10 pour cent entre le fût calculé et le fût exécuté déclenche une reprise par micro-pieux.',
  },
  {
    id: 'pg11', category: 'contrat', sourceType: 'Clause contractuelle', docName: 'CCTP_Lot1_Les_Pins_2024.pdf', page: 4, date: '2024-03-05',
    title: 'Pénalités de retard et prolongations de délai',
    projectId: 'p1',
    content: 'Une pénalité de 0,5 pour cent du montant du marché par jour calendaire de retard est applicable après une mise en demeure de quinze jours, plafonnée à 10 pour cent du montant contractuel. Le titulaire peut obtenir une prolongation pour intempérie constatée, cas de force majeure ou retard imputable au maître d\'ouvrage, sur demande motivée déposée dans les huit jours.',
  },
  {
    id: 'pg12', category: 'contrat', sourceType: 'Clause contractuelle', docName: 'Contrat_GIC_Les_Pins_Confidentiel.pdf', page: 12, date: '2026-11-05',
    title: 'Révision des prix et avenants',
    projectId: 'p1',
    content: 'La révision des prix est trimestrielle sur la base des indices officiels des matériaux de construction. Tout avenant supérieur à 15 pour cent du montant initial nécessite l\'accord écrit du maître d\'ouvrage et du bureau de contrôle. Les travaux supplémentaires exécutés sans ordre de service signé ne sont pas facturables.',
  },
  {
    id: 'pg13', category: 'contrat', sourceType: 'Clause contractuelle', docName: 'Cahier_Charges_Rivage_Bleu_Finitions.pdf', page: 9, date: '2024-07-01',
    title: 'Réception provisoire et levée des réserves',
    projectId: 'p3',
    content: 'La réception provisoire est prononcée après levée de toutes les réserves mentionnées au procès-verbal. Le délai de levée des réserves est de trente jours à compter de la visite commune. Passé ce délai sans réserve levée, le maître d\'ouvrage peut faire exécuter les reprises aux frais de l\'entreprise sur devis contradictoire.',
  },
  {
    id: 'pg14', category: 'contrat', sourceType: 'Clause contractuelle', docName: 'Plan_Prevention_Charguia_III.pdf', page: 3, date: '2026-09-01',
    title: 'Coordination SSO et plan général de prévention',
    projectId: 'p4',
    content: 'Le plan général de prévention est signé avant l\'intervention de toute entreprise extérieure. Une réunion de coordination SSO hebdomadaire réunit les cocontractants et le coordonnateur. Chaque entreprise remet ses attestations d\'assurance, son registre d\'examen médical et la liste du personnel habilité avant le premier jour de présence.',
  },
  {
    id: 'pg15', category: 'note_chantier', sourceType: 'Note de chantier', docName: 'Note_Chantier_Les_Pins_N46.md', page: 1, date: '2026-11-04',
    title: 'Note de chantier 46 – dalle niveau 6 non conforme',
    projectId: 'p1',
    content: 'Suite au carottage de la dalle du niveau 6, la résistance obtenue est de C18/22 pour une classe visée C30/37. Le bureau de contrôle exige une contre-expertise structurelle avant tout coulage du niveau supérieur. La zone est condamnée au stockage et l\'approvisionnement de la toupie est suspendu jusqu\'à la réunion de crise.',
  },
  {
    id: 'pg16', category: 'note_chantier', sourceType: 'Note de chantier', docName: 'Note_Chantier_Medina_Mall_N38.md', page: 1, date: '2026-10-28',
    title: 'Note de chantier 38 – approvisionnement béton retardé',
    projectId: 'p2',
    content: 'Deux livraisons de béton prêt à l\'emploi ont été refusées pour affaissement insuffisant et rebutées à la pompe. Le central à béton change de formulation pour les voiles. Les voiles du niveau R+2 sont reprogrammés du 12 au 18 novembre avec une rotation de deux toupies toutes les heures.',
  },
  {
    id: 'pg17', category: 'note_chantier', sourceType: 'Note de chantier', docName: 'Note_Chantier_Charguia_N22.md', page: 1, date: '2026-11-02',
    title: 'Note de chantier 22 – avancement et main d\'oeuvre',
    projectId: 'p4',
    content: 'L\'avancement cumulé est de 88 pour cent contre 96 pour cent planifié. Le lot peinture manque de six ouvriers et le lot électricité d\'un chef d\'équipe. Le planning de rattrapage prévoit le travail du samedi sur quatre semaines avec une augmentation du budget main d\'oeuvre de 62 000 DT.',
  },
  {
    id: 'pg18', category: 'note_chantier', sourceType: 'Note de chantier', docName: 'Note_Chantier_Lycee_Sfax_N15.md', page: 1, date: '2026-11-03',
    title: 'Note de chantier 15 – absence de garde-corps bâtiment B',
    projectId: 'p5',
    content: 'La tournée QHSE a constaté l\'absence de garde-corps en rive nord du niveau 1 du bâtiment B et deux ouvriers sans harnais en périphérie. Une mise en demeure a été notifiée au sous-traitant maçonnerie. Le travail en périphérie est suspendu jusqu\'à la pose de garde-corps provisoires et à la tenue d\'une causerie sécurité.',
  },
  {
    id: 'pg19', category: 'approvisionnement', sourceType: 'Procédure QHSE', docName: 'Procedure_Achats_SmartSite_v2.docx', page: 6, date: '2025-06-10',
    title: 'Circuit de la demande de matériaux',
    content: 'La demande de matériaux est saisie par le responsable de lot avec quantitatifs et date de besoin impérative. Elle est validée par le chef de projet puis instruite par le service achats qui consulte trois fournisseurs qualifiés. Une demande dont le stock disponible couvre le besoin est rejetée avec justification, sans engagement budgétaire.',
  },
  {
    id: 'pg20', category: 'approvisionnement', sourceType: 'Spécification matériau', docName: 'Procedure_Reception_Marchandises.docx', page: 11, date: '2025-06-10',
    title: 'Réception et contrôle qualité à l\'entrepôt',
    content: 'À l\'arrivée, le magasinier vérifie la référence bon de commande, le bon de livraison, les quantités et l\'état des colis. Le béton prêt à l\'emploi et les adjuvants nécessitent un contrôle documentaire avec certificat de livraison. Toute marchandise non conforme est mise en zone quarantaine et le paiement est bloqué jusqu\'à régularisation.',
  },
  {
    id: 'pg21', category: 'approvisionnement', sourceType: 'Rapport', docName: 'Benchmark_Fournisseurs_Acier_2026.pdf', page: 14, date: '2026-08-20',
    title: 'Comparatif fournisseurs acier et délais',
    content: 'Le délai moyen de livraison d\'acier HA est de cinq jours chez TUNISACIER, sept jours chez Cementa Tunisie et onze jours chez le dernier fournisseur référencé. La qualité est notée 92 sur 100 pour TUNISACIER avec zéro rebut sur les douze derniers lots. Aucun fournisseur unique ne doit représenter plus de 60 pour cent des tonnes commandées sur une année.',
  },
  {
    id: 'pg22', category: 'planning', sourceType: 'Procédure QHSE', docName: 'Procedure_Planning_SiteVision.docx', page: 8, date: '2025-03-01',
    title: 'Chemin critique et mise à jour du planning',
    content: 'Le planning est mis à jour chaque semaine avec l\'avancement réel des tâches et la date de fin glissante du chemin critique. Une tâche en retard de plus de cinq jours sur le chemin critique déclenche un arbitrage de ressources. Les dépendances finissement-démarrage ne peuvent pas excéder trois liaisons sans validation du bureau d\'études.',
  },
  {
    id: 'pg23', category: 'planning', sourceType: 'Rapport', docName: 'Rapport_Productivité_Q3_2026.pdf', page: 19, date: '2026-10-10',
    title: 'Rendements cadence coffrage et voiles',
    content: 'Le rendement constaté est de 28 mètres carrés de coffrage de voile par équipe et par jour, contre 34 en période nominale. La rotation des banches est limitée par l\'approvisionnement en acier d\'attente. La cadence réelle observée sur Les Pins donne trois niveaux par cycle de dix-huit jours au lieu de deux niveaux par cycle de douze jours prévus.',
  },
  {
    id: 'pg24', category: 'norme', sourceType: 'Norme', docName: 'Eurocode_2_Regles_Beton_Arme.pdf', page: 72, date: '2023-04-18',
    title: 'Reprise de bétonnage et enrobage',
    content: 'Les reprises de bétonnage sont situées à faible effort tranchant et traitées par hydrodétage avant reprise. L\'enrobage nominal des armatures est de 3 centimètres en milieu agressif et de 2 centimètres en milieu intérieur sec. Le bétonnage par température supérieure à 32 degrés impose un prérefroidissement des granulats et une cure immédiate.',
  },
  {
    id: 'pg25', category: 'qhse', sourceType: 'Procédure QHSE', docName: 'Reglement_QHSE_SmartSite_v3.docx', page: 33, date: '2025-01-15',
    title: 'Causerie sécurité et accueil des nouveaux arrivants',
    projectId: 'p1',
    content: 'Une causerie sécurité de dix minutes ouvre chaque journée de travail sur le poste concerné. Tout nouvel arrivant reçoit un accueil sécurité d\'une heure avec remise de l\'équipement de protection individuelle et visite des zones à risque. Le registre des causeries est signé par l\'équipe et archivé à la salle de chantier.',
  },
  {
    id: 'pg26', category: 'materiaux', sourceType: 'Spécification matériau', docName: 'CCTP_Lot2_Medina_Mall.pdf', page: 26, date: '2024-05-14',
    title: 'Béton allégé et étanchéité des terrasses',
    projectId: 'p2',
    content: 'Les terrasses techniques reçoivent un béton allégé de pente 1 pour cent puis une membrane bitumineuse bicouche soudée au chalumeau. La remontée en relevé d\'acrotère est de 20 centimètres minimum avec test d\'étanchéité à la mise en eau de 48 heures avant protection.',
  },
];

// ─── Lexical pipeline ─────────────────────────────────────────
const STOPWORDS = new Set([
  'le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'au', 'aux', 'et', 'en', 'pour', 'sur', 'par',
  'dans', 'avec', 'sans', 'est', 'sont', 'et/ou', 'que', 'qui', 'quoi', 'dont', 'ou', 'où', 'a',
  'à', 'ce', 'cette', 'ces', 'son', 'ses', 'leur', 'leurs', 'plus', 'moins', 'tres', 'tre', 'tout',
  'toute', 'tous', 'toutes', 'ne', 'pas', 'se', 'sa', 'ses', 'il', 'elle', 'ils', 'elles', 'on',
  'the', 'of', 'and', 'or', 'is', 'are', 'for', 'with', 'deux', 'trois',
]);

export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function tokenize(value: string): string[] {
  return normalizeText(value).split(' ').filter(t => t.length > 1);
}

/** Query terms: stopword-free, deduplicated, falls back to raw tokens. */
export function queryTerms(query: string): string[] {
  const tokens = tokenize(query);
  const meaningful = tokens.filter(t => !STOPWORDS.has(t));
  const list = meaningful.length > 0 ? meaningful : tokens;
  return Array.from(new Set(list));
}

interface IndexedPassage {
  passage: RagPassage;
  terms: string[];
  tf: Map<string, number>;
  norm: string;
  length: number;
}

const INDEX: IndexedPassage[] = RAG_CORPUS.map(passage => {
  const haystack = `${passage.title} ${passage.title} ${passage.content}`;
  const terms = tokenize(haystack);
  const tf = new Map<string, number>();
  terms.forEach(t => tf.set(t, (tf.get(t) ?? 0) + 1));
  return { passage, terms, tf, norm: normalizeText(haystack), length: terms.length };
});

const DOC_FREQ = (() => {
  const df = new Map<string, number>();
  INDEX.forEach(doc => {
    new Set(doc.terms).forEach(t => df.set(t, (df.get(t) ?? 0) + 1));
  });
  return df;
})();

const MAX_DF = INDEX.length;

function idf(term: string): number {
  const df = DOC_FREQ.get(term) ?? 0;
  // Robertson-Sparck Jones smoothing – never returns 0 for an unseen term.
  return Math.log(1 + (MAX_DF - df + 0.5) / (df + 0.5));
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map(s => s.trim())
    .filter(s => s.length > 20);
}

function ageDays(date: string): number {
  return Math.max(0, (Date.now() - new Date(date).getTime()) / 86_400_000);
}

/** Freshness bonus in [0 ; 1] – 2 years half-life. */
function freshness(date: string): number {
  return Math.pow(0.5, ageDays(date) / 730);
}

interface RawScore {
  raw: number;
  coverage: number;
  matchedTerms: string[];
  freshness: number;
  phraseBoost: number;
}

function scorePassage(terms: string[], doc: IndexedPassage): RawScore {
  let tfidfSum = 0;
  const matchedTerms: string[] = [];
  terms.forEach(t => {
    const tf = doc.tf.get(t) ?? 0;
    if (tf > 0) {
      matchedTerms.push(t);
      tfidfSum += (1 + Math.log(tf)) * idf(t);
    }
  });
  const coverage = terms.length === 0 ? 0 : matchedTerms.length / terms.length;
  const phrase = normalizeText(terms.join(' '));
  const phraseBoost = terms.length > 1 && doc.norm.includes(phrase) ? 3 : 0;
  const fresh = freshness(doc.passage.date);
  const raw = 6 * coverage + tfidfSum + phraseBoost + 1.5 * fresh;
  return { raw, coverage, matchedTerms, freshness: fresh, phraseBoost };
}

export interface RagSearchOptions extends RagFilters {
  topK?: number;
}

export interface RagSearchResponse {
  results: RagSearchResult[];
  terms: string[];
  corpusSize: number;
  indexedSize: number;
  filteredOut: number;
  tookMs: number;
  maxRaw: number;
}

export function filterPassages(filters: RagFilters): RagPassage[] {
  return RAG_CORPUS.filter(p => {
    if (filters.categories?.length && !filters.categories.includes(p.category)) return false;
    if (filters.sourceTypes?.length && !filters.sourceTypes.includes(p.sourceType)) return false;
    if (filters.projectIds?.length) {
      if (!p.projectId || !filters.projectIds.includes(p.projectId)) return false;
    }
    if (filters.from && p.date < filters.from.slice(0, 10)) return false;
    if (filters.to && p.date > filters.to.slice(0, 10)) return false;
    return true;
  });
}

/** Deterministic retrieval: TF-IDF lite + coverage + phrase + freshness. */
export function ragSearch(query: string, options: RagSearchOptions = {}): RagSearchResponse {
  const started = performance.now();
  const terms = queryTerms(query);
  const topK = Math.min(10, Math.max(1, options.topK ?? 5));
  const candidates = filterPassages(options);
  const candidateIds = new Set(candidates.map(c => c.id));
  const indexed = INDEX.filter(doc => candidateIds.has(doc.passage.id));

  const scored = terms.length === 0
    ? []
    : indexed
        .map(doc => ({ doc, s: scorePassage(terms, doc) }))
        .filter(x => x.s.raw > 0)
        .sort((a, b) =>
          b.s.raw - a.s.raw ||
          (a.doc.passage.date < b.doc.passage.date ? 1 : a.doc.passage.date > b.doc.passage.date ? -1 : 0)
        )
        .slice(0, topK);

  const maxRaw = scored.length > 0 ? scored[0].s.raw : 0;
  const results: RagSearchResult[] = scored.map((x, i) => ({
    passage: x.doc.passage,
    score: Math.round(x.s.raw * 100) / 100,
    relevance: maxRaw > 0 ? Math.round((x.s.raw / maxRaw) * 100) / 100 : 0,
    matchedTerms: x.s.matchedTerms,
    coverage: x.s.coverage,
    excerpt: pickExcerpt(x.doc.passage.content, terms),
    rank: i + 1,
  }));

  return {
    results,
    terms,
    corpusSize: RAG_CORPUS.length,
    indexedSize: candidates.length,
    filteredOut: RAG_CORPUS.length - candidates.length,
    tookMs: Math.round(performance.now() - started),
    maxRaw,
  };
}

/** Best matching sentence window – the excerpt actually cited. */
function pickExcerpt(content: string, terms: string[]): string {
  const sentences = splitSentences(content);
  if (sentences.length === 0) return content.slice(0, 260);
  let best = 0;
  let bestHits = -1;
  sentences.forEach((sentence, i) => {
    const hits = terms.filter(t => normalizeText(sentence).includes(t)).length;
    if (hits > bestHits) {
      bestHits = hits;
      best = i;
    }
  });
  const window = [sentences[best], sentences[best + 1]].filter(Boolean).join(' ');
  return window.length > 320 ? `${window.slice(0, 317).trimEnd()}…` : window;
}

/**
 * Extractive answer: sentences assembled from the retrieved passages only.
 * `[n]` markers are numbered citations matching the source list order.
 */
export function synthesizeAnswer(query: string, response: RagSearchResponse): string {
  const { results, terms, indexedSize, filteredOut } = response;
  if (results.length === 0) {
    return [
      `Aucun passage de la base ne correspond à « ${query} » avec les filtres actifs.`,
      '',
      `**Pistes**`,
      `- ${terms.length === 0 ? 'La requête ne contient aucun terme exploitable après retrait des mots vides.' : `Termes cherchés : ${terms.join(', ')}.`}`,
      `- Base interrogée : ${indexedSize} passage(s) sur ${RAG_CORPUS.length}${filteredOut > 0 ? `, ${filteredOut} écarté(s) par les filtres` : ''}.`,
      `- Élargissez les filtres ou reformulez avec le vocabulaire du chantier (ex. « garde-corps », « enrobage », « pénalité de retard »).`,
    ].join('\n');
  }

  const head = results[0];
  const lines: string[] = [];
  lines.push(`**Réponse construite à partir de ${results.length} passage(s) retenu(s)** — moteur lexical local, aucune génération de texte.`);
  lines.push('');
  lines.push(`${head.excerpt} [1]`);
  results.slice(1, 3).forEach((r, i) => {
    lines.push('');
    lines.push(`${r.excerpt} [${i + 2}]`);
  });

  const shared = terms.filter(t => results.every(r => r.matchedTerms.includes(t)));
  const coverage = Math.round(
    (new Set(results.flatMap(r => r.matchedTerms)).size / Math.max(1, terms.length)) * 100,
  );

  lines.push('');
  lines.push('**Éléments transverses**');
  if (shared.length > 0) {
    lines.push(`- Termes communs aux sources retenues : ${shared.join(', ')}.`);
  }
  lines.push(`- Couverture de la requête par la base : ${coverage} %.`);
  const oldest = results.reduce((a, b) => (a.passage.date < b.passage.date ? a : b));
  const newest = results.reduce((a, b) => (a.passage.date > b.passage.date ? a : b));
  lines.push(`- Fraîcheur des sources : du ${formatDate(oldest.passage.date)} au ${formatDate(newest.passage.date)}.`);
  if (coverage < 60) {
    lines.push('- Alerte : une partie de la requête n\'est couverte par aucun document indexé, vérifiez la couverture documentaire.');
  }
  return lines.join('\n');
}

export function formatDate(date: string): string {
  const d = new Date(date.length === 10 ? `${date}T00:00:00` : date);
  return Number.isNaN(d.getTime()) ? date : d.toLocaleDateString('fr-FR');
}

export function ragCorpusStats() {
  const byCategory = RAG_CORPUS.reduce<Record<string, number>>((acc, p) => {
    acc[p.category] = (acc[p.category] ?? 0) + 1;
    return acc;
  }, {});
  return {
    passages: RAG_CORPUS.length,
    documents: new Set(RAG_CORPUS.map(p => p.docName)).size,
    words: RAG_CORPUS.reduce((s, p) => s + tokenize(p.content).length, 0),
    byCategory,
    categories: Object.keys(byCategory) as RagCategory[],
    sourceTypes: Array.from(new Set(RAG_CORPUS.map(p => p.sourceType))) as RagSourceType[],
    projectIds: Array.from(new Set(RAG_CORPUS.map(p => p.projectId).filter(Boolean))) as string[],
  };
}
