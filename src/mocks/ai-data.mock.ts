import type { AIPrediction, Conversation, RagDocument, CVAnalysis } from '@/types';

// ─── AI Predictions ───────────────────────────────────────────
export const MOCK_PREDICTIONS: AIPrediction[] = [
  {
    id: 'pred1',
    type: 'budget_overrun',
    title: 'Dépassement budget prédit – Medina Mall',
    description: 'Basé sur le taux de dépense actuel et les engagements en cours, le modèle prédit un dépassement du budget de 8% dans les 30 prochains jours.',
    confidence: 84,
    prediction: '+8% soit ~1.2 M DT supplémentaires',
    factors: ['Taux de dépense mensuel +15% vs planifié', 'Retards livraisons entraînant surcoûts logistiques', '3 commandes urgentes non budgétées', 'Main d\'œuvre supplémentaire weekend'],
    recommendation: 'Réviser le budget prévisionnel et identifier des postes de réduction. Négocier des avances fournisseurs. Planifier une réunion de pilotage budgétaire.',
    resourceId: 'p2',
    resourceType: 'Project',
    predictedAt: '2026-11-05T08:00:00Z',
    modelVersion: 'SmartSite-ML v2.3.1',
    trend: 'up',
  },
  {
    id: 'pred2',
    type: 'stockout',
    title: 'Rupture stock prédite – Acier HA Ø16',
    description: 'Au rythme de consommation actuel sur les projets Les Pins et Medina Mall, l\'acier HA Fe500D Ø16 atteindra son stock minimum dans 12 jours.',
    confidence: 91,
    prediction: 'Rupture estimée : 18 novembre 2026',
    factors: ['Consommation mensuelle +22% vs baseline', 'Délai fournisseur TUNISACIER : 5 jours', 'Stock actuel : 28 tonnes / Min : 8 tonnes', 'Demande DM-2026-0401 approuvée (5 tonnes)'],
    recommendation: 'Lancer immédiatement une commande auprès de TUNISACIER pour 30 tonnes. Délai de livraison estimé J+5. En parallèle, vérifier la disponibilité chez Cementa Tunisie.',
    resourceId: 'm5',
    resourceType: 'Material',
    predictedAt: '2026-11-05T08:00:00Z',
    modelVersion: 'SmartSite-ML v2.3.1',
    trend: 'down',
  },
  {
    id: 'pred3',
    type: 'delay',
    title: 'Risque retard – Finitions Medina Mall',
    description: 'L\'analyse des dépendances de tâches et du rythme d\'avancement actuel prédit un retard de 6 à 8 semaines sur la livraison des finitions zone commerce.',
    confidence: 76,
    prediction: 'Retard estimé : 6-8 semaines (livraison ~Février 2027)',
    factors: ['Tâche "Finitions zone commerce R" planifiée Juillet 2026 non encore démarrée', 'Tâche structure à 75% vs 90% planifié', 'Ressources humaines finitions non allouées', 'Délais approvisionnement carrelage 10-15 jours'],
    recommendation: 'Préparer le planning de mobilisation des équipes finitions dès Juillet. Pré-commander le carrelage pour éviter les ruptures. Envisager du travail le samedi pour rattraper le retard.',
    resourceId: 'p2',
    resourceType: 'Project',
    predictedAt: '2026-11-05T08:00:00Z',
    modelVersion: 'SmartSite-ML v2.3.1',
    trend: 'up',
  },
  {
    id: 'pred4',
    type: 'risk_score',
    title: 'Score de risque global – Projet Les Pins',
    description: 'L\'indice de risque composite du projet Les Pins a augmenté suite à l\'incident béton non-conforme niveau 6 et les résultats de l\'enquête en cours.',
    confidence: 88,
    prediction: 'Indice de risque : 52/100 (Modéré-Élevé)',
    factors: ['Incident béton non-conforme toujours en investigation', 'Potentielle reprise partielle dalle niveau 6', 'Délais cumulés +8 jours vs planifié', 'Équipe structure à 95% de capacité'],
    recommendation: 'Accélérer l\'investigation béton et disposer d\'un plan de confortement de la dalle. Prévoir une provision budgétaire pour éventuelle reprise.',
    resourceId: 'p1',
    resourceType: 'Project',
    predictedAt: '2026-11-04T08:00:00Z',
    modelVersion: 'SmartSite-ML v2.3.1',
    trend: 'up',
  },
  {
    id: 'pred5',
    type: 'supplier_performance',
    title: 'Performance fournisseur en baisse – IET Étanchéité',
    description: 'Les indicateurs de performance d\'Imperméabilisation & Étanchéité Tunisie ont subi une dégradation significative au Q3 2026.',
    confidence: 79,
    prediction: 'Score fiabilité prédit Q4 : 55/100 (Dégradé)',
    factors: ['2 livraisons retardées en Q3', 'Score qualité Q3 : 72 vs 84 Q2', 'Réclamations SAV non résolues', 'Changement interlocuteur commercial'],
    recommendation: 'Diversifier les fournisseurs d\'étanchéité. Qualifier Cementa Tunisie ou un autre fournisseur alternatif. Mettre en attente les nouvelles commandes IET jusqu\'à clarification.',
    resourceId: 'sup12',
    resourceType: 'Supplier',
    predictedAt: '2026-11-03T08:00:00Z',
    modelVersion: 'SmartSite-ML v2.3.1',
    trend: 'down',
  },
  {
    id: 'pred6',
    type: 'material_forecast',
    title: 'Prévision consommation ciment – Nov-Dec 2026',
    description: 'Prévision consommation ciment Portland CEM I 42.5 basée sur le planning de coulage des deux prochains mois.',
    confidence: 82,
    prediction: 'Consommation prévue : 1800 sacs (2 mois)',
    factors: ['Dalles niveaux 7-9 Les Pins : ~900 sacs', 'Voiles Medina Mall : ~600 sacs', 'Travaux lycée Sfax niveau 2 : ~300 sacs', 'Marge sécurité 10%'],
    recommendation: 'Commander 2000 sacs d\'ici le 15 novembre pour couvrir les 2 prochains mois avec marge. Stock actuel (1200) ne couvrira que 6 semaines.',
    resourceId: 'm1',
    resourceType: 'Material',
    predictedAt: '2026-11-05T08:00:00Z',
    modelVersion: 'SmartSite-ML v2.3.1',
    trend: 'stable',
  },
  {
    id: 'pred7',
    type: 'anomaly',
    title: 'Anomalie détectée – Consommation acier excessive',
    description: 'La consommation d\'acier sur le projet Medina Mall est 35% supérieure aux prévisions du BIM. Une investigation est recommandée pour identifier les causes.',
    confidence: 73,
    prediction: 'Écart : +35% vs prévisions BIM (8.2 tonnes vs 6.1 prévues)',
    factors: ['Modifications de plans post-exécution non documentées', 'Pertes de coupe estimées à 12% vs standard 6%', 'Renforcement non prévu zone restaurant', 'Données BIM potentiellement non mises à jour'],
    recommendation: 'Auditer les carnets de bétonnage et comparer avec le modèle BIM. Vérifier si des modifications de plans ont été émises sans mise à jour du budget matériaux.',
    resourceId: 'p2',
    resourceType: 'Project',
    predictedAt: '2026-11-04T08:00:00Z',
    modelVersion: 'SmartSite-ML v2.3.1',
    trend: 'up',
  },
];

// ─── AI Conversations ────────────────────────────────────────
export const MOCK_CONVERSATIONS: Conversation[] = [
  {
    id: 'conv1',
    title: 'Analyse état des projets',
    userId: 'u2',
    createdAt: '2026-11-05T10:00:00Z',
    updatedAt: '2026-11-05T10:15:00Z',
    messages: [
      {
        id: 'msg1',
        role: 'user',
        content: 'Analyse l\'état de tous mes projets en cours et identifie les risques principaux.',
        createdAt: '2026-11-05T10:00:00Z',
      },
      {
        id: 'msg2',
        role: 'assistant',
        content: `## Analyse des projets en cours

Je vais analyser vos **8 projets actifs** sur la base des données disponibles.

### Résumé exécutif

| Statut | Nombre |
|--------|--------|
| ✅ On-Track | 3 projets |
| ⚠️ At-Risk | 2 projets |
| 🔴 Delayed | 1 projet |
| 📋 Planning | 1 projet |
| ✅ Completed | 1 projet |

### Projets nécessitant une attention immédiate

**1. Medina Mall (PRJ-2024-002) – AT-RISK 🔴**
- Avancement : 55% vs 68% planifié → **retard 13%**
- Budget consommé : 65% du budget total
- Problème principal : incident béton non-conforme en investigation
- **Action recommandée** : Réunion de crise avec chef de projet et bureau de contrôle

**2. Zone Industrielle Charguia III (PRJ-2024-004) – DELAYED ⚠️**
- Avancement : 88% mais date de fin dépassée
- Engagement final non réalisé
- **Action recommandée** : Mobiliser ressources supplémentaires pour clôture rapide

### Points positifs
- Rivage Bleu et Sousse Port sont on-track avec de bons scores de risque IA
- Le Pont de Ghar El Melh a été livré avec succès en octobre 2026`,
        toolCalls: [
          { id: 'tc1', name: 'get_project_progress', parameters: { all: true }, status: 'success', result: { projectsAnalyzed: 8 }, executionTime: 120 },
        ],
        createdAt: '2026-11-05T10:01:00Z',
      },
    ],
  },
  {
    id: 'conv2',
    title: 'Risques de rupture de stock',
    userId: 'u5',
    createdAt: '2026-11-04T14:00:00Z',
    updatedAt: '2026-11-04T14:10:00Z',
    messages: [
      {
        id: 'msg3',
        role: 'user',
        content: 'Quels matériaux risquent d\'être en rupture de stock dans les 30 prochains jours ?',
        createdAt: '2026-11-04T14:00:00Z',
      },
      {
        id: 'msg4',
        role: 'assistant',
        content: `## Analyse des risques de rupture de stock

Basé sur les niveaux de stock actuels et les prévisions de consommation :

### 🔴 Rupture imminente (< 2 semaines)

**Acier HA Fe500D Ø16**
- Stock actuel : 28 tonnes | Minimum : 8 tonnes
- Consommation prévue : ~5 tonnes/semaine
- **Rupture estimée : 18 novembre 2026**
- Délai fournisseur TUNISACIER : 5 jours
- **→ Commande urgente recommandée : 30 tonnes**

### ⚠️ Risque modéré (2-4 semaines)

**Ciment Portland CEM I 42.5**
- Stock actuel : 1200 sacs | Consommation : ~200 sacs/semaine
- Rupture estimée : fin novembre
- **→ Commander 2000 sacs avant le 15 novembre**

### ✅ Niveaux corrects

Les 23 autres matériaux ont des niveaux de stock acceptables.`,
        toolCalls: [
          { id: 'tc2', name: 'get_material_stock', parameters: { riskOnly: true }, status: 'success', result: { materialsAtRisk: 2, criticalMaterials: 1 }, executionTime: 85 },
          { id: 'tc3', name: 'predict_stockout', parameters: { horizon: 30 }, status: 'success', result: { predictions: 7 }, executionTime: 210 },
        ],
        createdAt: '2026-11-04T14:02:00Z',
      },
    ],
  },
];

// ─── RAG Documents ────────────────────────────────────────────
export const MOCK_RAG_DOCUMENTS: RagDocument[] = [
  { id: 'doc1', name: 'CCTP_Lot1_Les_Pins_2024.pdf', type: 'application/pdf', size: 4500000, status: 'INDEXED', chunks: 124, tokens: 48200, projectId: 'p1', uploadedById: 'u3', uploadedAt: '2024-03-05T09:00:00Z', indexedAt: '2024-03-05T09:12:00Z' },
  { id: 'doc2', name: 'Plan_Securite_Sante_Medina_Mall.pdf', type: 'application/pdf', size: 2800000, status: 'INDEXED', chunks: 87, tokens: 32400, projectId: 'p2', uploadedById: 'u6', uploadedAt: '2024-01-25T10:00:00Z', indexedAt: '2024-01-25T10:08:00Z' },
  { id: 'doc3', name: 'Notice_Technique_Adjuvants_SOTUBEMA.pdf', type: 'application/pdf', size: 1200000, status: 'INDEXED', chunks: 42, tokens: 15800, uploadedById: 'u5', uploadedAt: '2023-07-10T11:00:00Z', indexedAt: '2023-07-10T11:04:00Z' },
  { id: 'doc4', name: 'Rapport_Geotechnique_Les_Pins_Final.pdf', type: 'application/pdf', size: 8900000, status: 'INDEXED', chunks: 203, tokens: 76500, projectId: 'p1', uploadedById: 'u3', uploadedAt: '2024-02-15T14:00:00Z', indexedAt: '2024-02-15T14:22:00Z' },
  { id: 'doc5', name: 'Norme_NF_EN_206_Beton.pdf', type: 'application/pdf', size: 3400000, status: 'INDEXED', chunks: 156, tokens: 62100, uploadedById: 'u1', uploadedAt: '2023-06-01T08:00:00Z', indexedAt: '2023-06-01T08:11:00Z' },
  { id: 'doc6', name: 'Reglement_QHSE_SmartSite_v3.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: 890000, status: 'INDEXED', chunks: 68, tokens: 24300, uploadedById: 'u6', uploadedAt: '2025-01-15T09:00:00Z', indexedAt: '2025-01-15T09:06:00Z' },
  { id: 'doc7', name: 'Contrat_GIC_Les_Pins_Confidentiel.pdf', type: 'application/pdf', size: 1800000, status: 'PROCESSING', projectId: 'p1', uploadedById: 'u3', uploadedAt: '2026-11-05T14:30:00Z' },
  { id: 'doc8', name: 'Cahier_Charges_Rivage_Bleu_Finitions.pdf', type: 'application/pdf', size: 5600000, status: 'INDEXED', chunks: 178, tokens: 67800, projectId: 'p3', uploadedById: 'u8', uploadedAt: '2024-07-01T10:00:00Z', indexedAt: '2024-07-01T10:18:00Z' },
  { id: 'doc9', name: 'Plan_Prevention_Charguia_III.pdf', type: 'application/pdf', size: 760000, status: 'FAILED', projectId: 'p4', uploadedById: 'u6', uploadedAt: '2026-09-01T08:00:00Z', error: 'Fichier PDF corrompu – impossible d\'extraire le texte' },
  { id: 'doc10', name: 'ISO_45001_2018_Management_SST.pdf', type: 'application/pdf', size: 2200000, status: 'INDEXED', chunks: 98, tokens: 38700, uploadedById: 'u6', uploadedAt: '2023-09-15T11:00:00Z', indexedAt: '2023-09-15T11:09:00Z' },
];

// ─── Computer Vision ──────────────────────────────────────────
// Aucune photo réelle : `imageUrl` est un identifiant de scène schématique
// rendu en SVG par l'écran Vision. Les boîtes `bbox` sont en pourcentage de
// la scène [x, y, largeur, hauteur]. Détections simulées, sans modèle.
export const MOCK_CV_ANALYSES: CVAnalysis[] = [
  {
    id: 'cv1',
    imageUrl: 'demo://scene/ppe-cran',
    imageName: 'chantier_les_pins_niveau7_051126.jpg',
    projectId: 'p1',
    status: 'completed',
    detections: [
      { label: 'Casque de sécurité', confidence: 0.96, bbox: [14, 26, 9, 10] },
      { label: 'Gilet haute visibilité', confidence: 0.94, bbox: [13, 36, 11, 19] },
      { label: 'Sans casque détecté', confidence: 0.87, bbox: [62, 24, 9, 10] },
      { label: 'Harnais anti-chute', confidence: 0.91, bbox: [36, 30, 10, 14] },
      { label: 'Ouvrier en zone de risque', confidence: 0.83, bbox: [60, 34, 14, 26] },
    ],
    safetyScore: 72,
    analysisType: 'ppe',
    uploadedById: 'u6',
    uploadedAt: '2026-11-05T08:30:00Z',
    analyzedAt: '2026-11-05T08:31:20Z',
    notes: '2 ouvriers sans casque détectés. Alerte envoyée au chef de chantier.',
  },
  {
    id: 'cv2',
    imageUrl: 'demo://scene/grue',
    imageName: 'chantier_medina_mall_grue_oct2026.jpg',
    projectId: 'p2',
    status: 'completed',
    detections: [
      { label: 'Grue tour', confidence: 0.99, bbox: [52, 8, 22, 52] },
      { label: 'Zone de sécurité délimitée', confidence: 0.92, bbox: [44, 58, 40, 30] },
      { label: 'Personnel équipé EPI', confidence: 0.88, bbox: [20, 44, 10, 26] },
      { label: 'Signalétique de sécurité', confidence: 0.95, bbox: [8, 40, 9, 13] },
    ],
    safetyScore: 91,
    analysisType: 'site_safety',
    uploadedById: 'u9',
    uploadedAt: '2026-10-20T14:00:00Z',
    analyzedAt: '2026-10-20T14:01:45Z',
    notes: 'Bonne conformité EPI. Zone de sécurité grue correctement délimitée.',
  },
  {
    id: 'cv3',
    imageUrl: 'demo://scene/structure',
    imageName: 'avancement_rivage_bleu_nov2026.jpg',
    projectId: 'p3',
    status: 'completed',
    detections: [
      { label: 'Structure béton niveau 3', confidence: 0.97, bbox: [8, 18, 58, 62] },
      { label: 'Coffrage en place', confidence: 0.94, bbox: [24, 36, 26, 20] },
      { label: 'Avancement estimé : 40%', confidence: 0.78 },
    ],
    safetyScore: 85,
    analysisType: 'progress',
    uploadedById: 'u4',
    uploadedAt: '2026-11-02T09:00:00Z',
    analyzedAt: '2026-11-02T09:01:10Z',
    notes: 'Analyse avancement automatique : structure niveau 3 en cours, conforme au planning.',
  },
  {
    id: 'cv4',
    imageUrl: 'demo://scene/dalle',
    imageName: 'dalle_niveau6_les_pins_non_conforme.jpg',
    projectId: 'p1',
    status: 'completed',
    detections: [
      { label: 'Fissure surfacique détectée', confidence: 0.89, bbox: [28, 44, 24, 9] },
      { label: 'Zone de délaminage', confidence: 0.76, bbox: [56, 56, 18, 11] },
      { label: 'Surface béton anormale', confidence: 0.91, bbox: [22, 38, 56, 30] },
    ],
    safetyScore: 48,
    analysisType: 'defect',
    uploadedById: 'u6',
    uploadedAt: '2026-10-22T15:00:00Z',
    analyzedAt: '2026-10-22T15:01:35Z',
    notes: 'Défauts de surface détectés sur la dalle niveau 6. Corrélé avec l\'incident béton INC-2026-0425.',
  },
  {
    id: 'cv5',
    imageUrl: 'demo://scene/maconnerie',
    imageName: 'chantier_lycee_sfax_batimentB.jpg',
    projectId: 'p5',
    status: 'completed',
    detections: [
      { label: 'Maçonnerie parpaing', confidence: 0.98, bbox: [10, 40, 46, 40] },
      { label: 'Personnel sans équipement complet', confidence: 0.82, bbox: [64, 42, 10, 24] },
      { label: 'Absence garde-corps', confidence: 0.88, bbox: [58, 30, 34, 12] },
    ],
    safetyScore: 62,
    analysisType: 'ppe',
    uploadedById: 'u6',
    uploadedAt: '2026-11-03T12:00:00Z',
    analyzedAt: '2026-11-03T12:01:20Z',
    notes: 'Absence de garde-corps au niveau 1. Personnel sans équipement complet. Corrélé avec incident INC-2026-0430.',
  },
  {
    id: 'cv6',
    imageUrl: 'demo://scene/coffrage',
    imageName: 'coffrage_voiles_medina_mall_R2.jpg',
    projectId: 'p2',
    status: 'completed',
    detections: [
      { label: 'Banches de coffrage', confidence: 0.95, bbox: [18, 34, 30, 34] },
      { label: 'Attente d\'acier non conforme', confidence: 0.71, bbox: [52, 48, 18, 16] },
      { label: 'Zone de stockage encombrée', confidence: 0.68, bbox: [70, 62, 22, 22] },
    ],
    safetyScore: 74,
    analysisType: 'site_safety',
    uploadedById: 'u9',
    uploadedAt: '2026-11-05T07:20:00Z',
    analyzedAt: '2026-11-05T07:21:30Z',
    notes: 'Coffrage voiles R+2 conforme, gêne de circulation en zone de stockage à traiter.',
  },
  {
    id: 'cv7',
    imageUrl: 'demo://scene/grue',
    imageName: 'controle_harnais_charguia_III.jpg',
    projectId: 'p4',
    status: 'processing',
    detections: [],
    safetyScore: 0,
    analysisType: 'ppe',
    uploadedById: 'u6',
    uploadedAt: '2026-11-06T08:05:00Z',
    notes: 'File d\'attente de démonstration : analyse planifiée, aucun résultat disponible.',
  },
  {
    id: 'cv8',
    imageUrl: 'demo://scene/dalle',
    imageName: 'reprise_dalle_niveau6_sous_face.jpg',
    projectId: 'p1',
    status: 'failed',
    detections: [],
    safetyScore: 0,
    analysisType: 'defect',
    uploadedById: 'u4',
    uploadedAt: '2026-11-01T16:40:00Z',
    notes: 'Échec simulé du pré-traitement (image sous-exposée) – relance possible depuis l\'écran.',
  },
];
