import type {
  Conversation, Message, AIPrediction, RagDocument, CVAnalysis,
  Project, Task, Material, StockMovement, Incident, PurchaseOrder,
} from '@/types';
import { MOCK_CONVERSATIONS, MOCK_RAG_DOCUMENTS, MOCK_CV_ANALYSES } from '@/mocks/ai-data.mock';
import { sleep, storageGet, storageSet, generateId } from './storage.service';
import { projectsMockService } from './projects.mock-service';
import { planningMockService } from './planning.mock-service';
import { materialsMockService } from './materials.mock-service';
import { incidentsMockService } from './incidents.mock-service';
import { procurementMockService } from './procurement.mock-service';
import {
  ragSearch, synthesizeAnswer, ragCorpusStats, RAG_CATEGORY_LABELS, RAG_CORPUS,
  type RagSearchResult, type RagFilters,
} from './rag.mock';

const CONV_KEY = 'ai_conversations';
const DOC_KEY = 'rag_documents';
const CV_KEY = 'cv_analyses';
const CV_REVIEW_KEY = 'cv_reviews';
const RAG_HISTORY_KEY = 'rag_history';
const PRED_ACTION_KEY = 'prediction_actions';

function getConversations(): Conversation[] { return storageGet<Conversation[]>(CONV_KEY, MOCK_CONVERSATIONS); }
function saveConversations(d: Conversation[]): void { storageSet(CONV_KEY, d); }
function getRagDocs(): RagDocument[] { return storageGet<RagDocument[]>(DOC_KEY, MOCK_RAG_DOCUMENTS); }
function saveRagDocs(d: RagDocument[]): void { storageSet(DOC_KEY, d); }
function getCVAnalyses(): CVAnalysis[] { return storageGet<CVAnalysis[]>(CV_KEY, MOCK_CV_ANALYSES); }
function saveCVAnalyses(d: CVAnalysis[]): void { storageSet(CV_KEY, d); }

// ── Human-in-the-loop review of a detection ───────────────────
export interface DetectionReview {
  analysisId: string;
  detectionIndex: number;
  label: string;
  status: 'accepted' | 'rejected';
  reviewedById: string;
  reviewedAt: string;
  note?: string;
  incidentId?: string;
  incidentReference?: string;
}

function getDetectionReviews(): DetectionReview[] { return storageGet<DetectionReview[]>(CV_REVIEW_KEY, []); }
function saveDetectionReviews(d: DetectionReview[]): void { storageSet(CV_REVIEW_KEY, d); }
const reviewKey = (analysisId: string, index: number) => `${analysisId}#${index}`;

// ── RAG search history ────────────────────────────────────────
export interface RagHistoryEntry {
  id: string;
  userId: string;
  query: string;
  results: number;
  topScore: number;
  topPassageIds: string[];
  filters: { categories: string[]; sourceTypes: string[]; projectIds: string[] };
  createdAt: string;
}

function getRagHistory(): RagHistoryEntry[] { return storageGet<RagHistoryEntry[]>(RAG_HISTORY_KEY, []); }
function saveRagHistory(d: RagHistoryEntry[]): void { storageSet(RAG_HISTORY_KEY, d); }

// ── Preventive-task actions ───────────────────────────────────
export interface PredictionAction {
  id: string;
  predictionId: string;
  taskId: string;
  taskTitle: string;
  projectId: string;
  createdById: string;
  createdAt: string;
}

function getPredictionActions(): PredictionAction[] { return storageGet<PredictionAction[]>(PRED_ACTION_KEY, []); }
function savePredictionActions(d: PredictionAction[]): void { storageSet(PRED_ACTION_KEY, d); }

// ── Mock AI response scenarios ─────────────────────────────────
const SUGGESTED_PROMPTS = [
  'Analyse l\'état de mes projets en cours',
  'Quels matériaux risquent d\'être en rupture de stock ?',
  'Compare les fournisseurs disponibles pour l\'acier',
  'Identifie les tâches en retard',
  'Analyse les dépassements de budget',
  'Génère un rapport hebdomadaire de chantier',
  'Analyse les incidents de sécurité récents',
  'Recommande des actions d\'approvisionnement urgentes',
];

const AI_RESPONSE_TEMPLATES: Record<string, string> = {
  default: `Je suis **SmartSite AI Copilot**, votre assistant intelligent pour la gestion de chantier.

Je peux vous aider à :
- 📊 **Analyser** l'état de vos projets et anticiper les risques
- 📦 **Optimiser** votre gestion des stocks et approvisionnements  
- 🔧 **Coordonner** vos équipes et planifier vos tâches
- 🛡️ **Prévenir** les incidents et améliorer la sécurité
- 📈 **Prédire** les tendances grâce au machine learning

**Posez-moi une question sur vos projets pour commencer.**`,

  analyse_projets: `## Analyse des projets en cours

J'ai analysé vos **8 projets actifs** sur la base des données disponibles.

### Résumé exécutif

| Statut | Nombre | Budget |
|--------|--------|--------|
| ✅ On-Track | 3 | 35.5 M DT |
| ⚠️ At-Risk | 2 | 23.5 M DT |
| 🔴 Delayed | 1 | 6.2 M DT |
| 📋 Planning | 1 | 5.5 M DT |
| ✅ Completed | 1 | 3.2 M DT |

### Points critiques nécessitant une attention immédiate

**1. Medina Mall (PRJ-2024-002)** – *At-Risk* ⚠️
- Avancement : 55% vs 68% planifié → retard de 13%
- Incident béton non-conforme en investigation
- Prédiction dépassement budget : +8%

**2. Charguia III (PRJ-2024-004)** – *Delayed* 🔴
- Avancement : 88% mais délai contractuel dépassé
- Ressources insuffisantes pour clôture rapide

### Recommandations
1. Planifier une réunion de crise Medina Mall cette semaine
2. Mobiliser ressources supplémentaires Charguia III
3. Revoir le planning détaillé Les Pins Niveaux 6-9`,

  rupture_stock: `## Analyse des risques de rupture de stock

### 🔴 Rupture imminente (< 2 semaines)

**Acier HA Fe500D Ø16** *(MAT-ACI-002)*
- Stock actuel : **28 tonnes** / Minimum : 8 tonnes
- Consommation hebdomadaire : ~5 tonnes
- **Date rupture estimée : 18 novembre 2026**
- ⚡ Action : Commander 30 tonnes chez TUNISACIER (délai 5j)

### ⚠️ Risque modéré (2-4 semaines)

**Ciment Portland CEM I 42.5** *(MAT-BET-001)*
- Stock : 1200 sacs / Consommation : ~200 sacs/sem
- Rupture estimée fin novembre
- Action : Commander 2000 sacs avant le 15/11

### ✅ Stock correct
Les 23 autres matériaux du catalogue ont des niveaux satisfaisants.

*Analyse effectuée par SmartSite-ML v2.3.1 – Confiance 91%*`,
};

function generateMockResponse(userMessage: string): string {
  const msg = userMessage.toLowerCase();
  if (msg.includes('projet') || msg.includes('analyse') || msg.includes('état')) {
    return AI_RESPONSE_TEMPLATES['analyse_projets'];
  }
  if (msg.includes('stock') || msg.includes('rupture') || msg.includes('matér')) {
    return AI_RESPONSE_TEMPLATES['rupture_stock'];
  }
  return AI_RESPONSE_TEMPLATES['default'];
}

// ============================================================
// Deterministic prediction models over the live demo data
// ============================================================
const DAY = 86_400_000;
const MODEL_VERSION = 'SmartSite-Rules v2.4 (démo)';
const clampPct = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

function expectedProgressAt(project: Project, at: number): number {
  const start = new Date(project.startDate).getTime();
  const end = new Date(project.expectedEndDate).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 100;
  return clampPct(((at - start) / (end - start)) * 100);
}

function fmtDate(ts: number): string {
  return new Date(ts).toLocaleDateString('fr-FR');
}

function fmtMoney(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)} M DT`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)} K DT`;
  return `${value.toFixed(0)} DT`;
}

function isTrackProject(p: Project): boolean {
  return !['completed', 'archived', 'planning'].includes(p.status);
}

interface Dataset {
  projects: Project[];
  tasks: Task[];
  materials: Material[];
  movements: StockMovement[];
  incidents: Incident[];
  orders: PurchaseOrder[];
  now: number;
}

async function loadDataset(): Promise<Dataset> {
  const [projects, tasks, materials, movements, incPage, orders] = await Promise.all([
    projectsMockService.getAll(),
    planningMockService.getAll(),
    materialsMockService.getAll(),
    materialsMockService.getMovements(),
    incidentsMockService.list({ pageSize: 500 }),
    procurementMockService.getAllPOs(),
  ]);
  return { projects, tasks, materials, movements, incidents: incPage.data, orders, now: Date.now() };
}

function delayPredictions(d: Dataset): AIPrediction[] {
  const out: AIPrediction[] = [];
  d.projects.filter(isTrackProject).forEach(project => {
    const start = new Date(project.startDate).getTime();
    const end = new Date(project.expectedEndDate).getTime();
    const expected = expectedProgressAt(project, d.now);
    const gap = expected - project.progress;
    if (gap <= 2) return;

    const elapsed = Math.max(1, (d.now - start) / DAY);
    const realisedRate = project.progress / elapsed;
    const plannedRate = 100 / Math.max(1, (end - start) / DAY);
    const remainingWork = Math.max(0, 100 - project.progress);
    const projectedDays = remainingWork / Math.max(0.0001, realisedRate);
    const remainingPlannedDays = Math.max(0, (end - d.now) / DAY);
    const delayDays = Math.max(1, Math.round(projectedDays - remainingPlannedDays));

    const projectTasks = d.tasks.filter(t => t.projectId === project.id);
    const overdue = projectTasks.filter(t => t.status !== 'DONE' && t.status !== 'CANCELLED' && new Date(t.dueDate).getTime() < d.now);
    const blocked = projectTasks.filter(t => t.status === 'BLOCKED');
    const projectIncidents = d.incidents.filter(i => i.projectId === project.id && i.status !== 'closed');

    out.push({
      id: `pred_delay_${project.id}`,
      type: 'delay',
      title: `Risque retard – ${project.name}`,
      description: `Modèle deterministic : ${project.progress} % réalisé contre ${expected} % attendu au ${fmtDate(d.now)}. Au rythme observé de ${realisedRate.toFixed(2)} %/jour, la fin réelle est projetée à ${delayDays} jour(s) après le délai contractuel du ${fmtDate(end)}.`,
      confidence: clampPct(58 + overdue.length * 4 + blocked.length * 3 + projectIncidents.length * 2),
      prediction: `Retard estimé : ${delayDays} jours (fin projetée ${fmtDate(d.now + projectedDays * DAY)})`,
      factors: [
        `Écart avancement : ${gap.toFixed(1)} points sous la courbe contractuelle`,
        `${overdue.length} tâche(s) en dépassement d'échéance sur ${projectTasks.length}`,
        `${blocked.length} tâche(s) bloquée(s)`,
        `${projectIncidents.length} incident(s) non clôturé(s) sur le projet`,
        `Réalisation ${realisedRate.toFixed(2)} %/jour vs planifié ${plannedRate.toFixed(2)} %/jour`,
      ],
      recommendation: `Sécuriser le chemin critique : réallouer les équipes sur les ${overdue.length || 'tâches'} en retard et rejouer le planning détaillé avant la prochaine réunion de pilotage.`,
      resourceId: project.id,
      resourceType: 'Project',
      predictedAt: new Date(d.now).toISOString(),
      modelVersion: MODEL_VERSION,
      trend: 'up',
    });
  });
  return out.sort((a, b) => b.confidence - a.confidence).slice(0, 4);
}

function budgetPredictions(d: Dataset): AIPrediction[] {
  const out: AIPrediction[] = [];
  d.projects.filter(isTrackProject).forEach(project => {
    const committed = d.orders
      .filter(o => o.projectId === project.id && ['PENDING_APPROVAL', 'APPROVED', 'SENT', 'PARTIALLY_DELIVERED'].includes(o.status))
      .reduce((s, o) => s + o.totalAmount, 0);
    const engaged = project.spent + committed;
    const burnPct = (engaged / Math.max(1, project.budget)) * 100;
    const expected = expectedProgressAt(project, d.now);
    if (project.progress < 3) return;
    const forecastFinal = engaged / (project.progress / 100);
    const overrunPct = (forecastFinal / Math.max(1, project.budget) - 1) * 100;
    if (overrunPct < 2) return;

    const incidentCost = d.incidents
      .filter(i => i.projectId === project.id)
      .reduce((s, i) => s + (i.damageEstimate ?? 0), 0);
    const projectPos = d.orders.filter(o => o.projectId === project.id).length;

    out.push({
      id: `pred_budget_${project.id}`,
      type: 'budget_overrun',
      title: `Dépassement budget prédit – ${project.name}`,
      description: `Engagé ${fmtMoney(engaged)} (dont ${fmtMoney(committed)} de commandes non soldées) pour ${project.progress} % d'avancement. Projection à l'achèvement : ${fmtMoney(forecastFinal)} sur un budget de ${fmtMoney(project.budget)}.`,
      confidence: clampPct(55 + Math.min(30, overrunPct) + Math.min(10, projectPos)),
      prediction: `+${overrunPct.toFixed(1)} % soit ~${fmtMoney(Math.max(0, forecastFinal - project.budget))} supplémentaires`,
      factors: [
        `Consommation budgétaire ${burnPct.toFixed(1)} % contre ${expected} % d'avancement attendu`,
        `${fmtMoney(committed)} engagés sur ${projectPos} bon(s) de commande non soldés`,
        `${fmtMoney(incidentCost)} de dommages estimés cumulés sur les incidents`,
        `Reste contractuel : ${fmtMoney(Math.max(0, project.budget - engaged))}`,
      ],
      recommendation: 'Réviser le budget prévisionnel, arbitrer les commandes non essentielles et négocier les avances fournisseurs avant le prochain engagement.',
      resourceId: project.id,
      resourceType: 'Project',
      predictedAt: new Date(d.now).toISOString(),
      modelVersion: MODEL_VERSION,
      trend: overrunPct > 0 ? 'up' : 'stable',
    });
  });
  return out.sort((a, b) => b.confidence - a.confidence).slice(0, 3);
}

function consumptionFor(materialId: string, movements: StockMovement[], from: number, to: number): number {
  return movements
    .filter(m => m.materialId === materialId && ['OUT', 'DAMAGE', 'TRANSFER'].includes(m.movementType))
    .filter(m => {
      const t = new Date(m.createdAt).getTime();
      return t >= from && t < to;
    })
    .reduce((s, m) => s + m.quantity, 0);
}

function stockoutPredictions(d: Dataset): AIPrediction[] {
  const from60 = d.now - 60 * DAY;
  const out: AIPrediction[] = [];
  d.materials.forEach(material => {
    if (material.minimumStock <= 0) return;
    const consumed = consumptionFor(material.id, d.movements, from60, d.now);
    const dailyRate = consumed / 60;
    const available = material.currentStock - material.reservedStock;
    if (dailyRate <= 0) {
      if (available > material.minimumStock) return;
      out.push({
        id: `pred_stock_${material.id}`,
        type: 'stockout',
        title: `Stock sous le minimum – ${material.name}`,
        description: `Aucune sortie enregistrée sur 60 jours mais le stock disponible (${available} ${material.unit}) est sous le seuil minimum (${material.minimumStock} ${material.unit}).`,
        confidence: 62,
        prediction: 'Rupture non imputable à la consommation : réapprovisionnement au premier besoin',
        factors: [
          `Stock actuel : ${material.currentStock} ${material.unit}`,
          `Stock réservé : ${material.reservedStock} ${material.unit}`,
          `Seuil minimum : ${material.minimumStock} ${material.unit}`,
          '0 sortie de stock sur les 60 derniers jours',
        ],
        recommendation: `Vérifier l'inventaire physique puis déclencher une demande de réapprovisionnement avant la prochaine affectation de chantier.`,
        resourceId: material.id,
        resourceType: 'Material',
        predictedAt: new Date(d.now).toISOString(),
        modelVersion: MODEL_VERSION,
        trend: 'down',
      });
      return;
    }

    const daysToMin = (available - material.minimumStock) / dailyRate;
    const daysToZero = available / dailyRate;
    if (daysToMin > 45) return;
    const weekly = dailyRate * 7;
    const reorderQty = Math.max(material.minimumStock * 2, Math.ceil(weekly * 4));

    out.push({
      id: `pred_stock_${material.id}`,
      type: 'stockout',
      title: `Rupture stock prédite – ${material.name}`,
      description: `${consumed.toFixed(1)} ${material.unit} consommés sur 60 jours, soit ${weekly.toFixed(1)} ${material.unit} par semaine. Le seuil minimum est atteint dans ${Math.max(0, Math.round(daysToMin))} jour(s).`,
      confidence: clampPct(60 + Math.min(25, 45 - daysToMin) + Math.min(10, d.movements.filter(m => m.materialId === material.id).length)),
      prediction: daysToMin <= 0
        ? `Seuil déjà franchi – stock épuisé dans ${Math.max(1, Math.round(daysToZero))} jour(s)`
        : `Seuil minimum atteint le ${fmtDate(d.now + daysToMin * DAY)}`,
      factors: [
        `Stock disponible : ${available} ${material.unit} (réservé ${material.reservedStock})`,
        `Consommation 60 j : ${consumed.toFixed(1)} ${material.unit}`,
        `Cadence hebdomadaire : ${weekly.toFixed(1)} ${material.unit}`,
        `Seuil minimum : ${material.minimumStock} ${material.unit}`,
        `Mouvements récents : ${d.movements.filter(m => m.materialId === material.id).length}`,
      ],
      recommendation: `Commander ${reorderQty} ${material.unit} pour couvrir quatre semaines de cadence et sécuriser le seuil minimum.`,
      resourceId: material.id,
      resourceType: 'Material',
      predictedAt: new Date(d.now).toISOString(),
      modelVersion: MODEL_VERSION,
      trend: 'down',
    });
  });
  return out.sort((a, b) => b.confidence - a.confidence).slice(0, 4);
}

function incidentPredictions(d: Dataset): AIPrediction[] {
  const out: AIPrediction[] = [];
  d.projects.filter(isTrackProject).forEach(project => {
    const rel = d.incidents.filter(i => i.projectId === project.id);
    const last90 = rel.filter(i => new Date(i.reportedAt).getTime() > d.now - 90 * DAY);
    const open = rel.filter(i => i.status === 'open' || i.status === 'investigating');
    const severe = rel.filter(i => i.severity === 'critical' || i.severity === 'high');
    const injuries = rel.reduce((s, i) => s + i.injuryCount, 0);

    const probability = clampPct(
      8 + last90.length * 11 + open.length * 9 + severe.length * 7 + injuries * 4 + (project.aiRiskScore / 5),
    );
    if (probability < 35) return;

    out.push({
      id: `pred_incident_${project.id}`,
      type: 'risk_score',
      title: `Risque incident – ${project.name}`,
      description: `${last90.length} incident(s) déclaré(s) sur 90 jours dont ${open.length} en cours de traitement. Indice de risque projet ${project.aiRiskScore}/100.`,
      confidence: clampPct(50 + last90.length * 6 + open.length * 4),
      prediction: `Probabilité d'un nouvel incident dans les 30 jours : ${probability} %`,
      factors: [
        `${last90.length} incident(s) sur les 90 derniers jours`,
        `${open.length} incident(s) ouvert(s) ou en investigation`,
        `${severe.length} incident(s) de gravité haute ou critique`,
        `${injuries} blessure(s) cumulée(s)`,
        `Score de risque IA du projet : ${project.aiRiskScore}/100`,
      ],
      recommendation: 'Renforcer la causerie sécurité quotidienne et contrôler les EPI et garde-corps sur les zones à risque identifiées par la vision par ordinateur.',
      resourceId: project.id,
      resourceType: 'Project',
      predictedAt: new Date(d.now).toISOString(),
      modelVersion: MODEL_VERSION,
      trend: probability > 60 ? 'up' : 'stable',
    });
  });
  return out.sort((a, b) => b.confidence - a.confidence).slice(0, 3);
}

function supplierPredictions(d: Dataset): AIPrediction[] {
  const bySupplier = new Map<string, PurchaseOrder[]>();
  d.orders.forEach(po => {
    const list = bySupplier.get(po.supplierId) ?? [];
    list.push(po);
    bySupplier.set(po.supplierId, list);
  });

  const out: AIPrediction[] = [];
  bySupplier.forEach((pos, supplierId) => {
    if (pos.length < 2) return;
    const delivered = pos.filter(p => p.actualDeliveryDate);
    if (delivered.length === 0) return;
    const late = delivered.filter(p => new Date(p.actualDeliveryDate!).getTime() > new Date(p.expectedDeliveryDate).getTime());
    const onTimeRate = (delivered.length - late.length) / delivered.length;
    const avgDelayDays = late.length
      ? late.reduce((s, p) => s + (new Date(p.actualDeliveryDate!).getTime() - new Date(p.expectedDeliveryDate).getTime()) / DAY, 0) / late.length
      : 0;
    const reliability = clampPct(35 + onTimeRate * 60 - avgDelayDays * 2);
    if (reliability > 78) return;

    out.push({
      id: `pred_supplier_${supplierId}`,
      type: 'supplier_performance',
      title: `Performance fournisseur en baisse – ${supplierId}`,
      description: `Sur ${pos.length} commande(s) enregistrée(s), ${late.length} livraison(s) sont arrivées après la date annoncée, avec un retard moyen de ${avgDelayDays.toFixed(1)} jour(s).`,
      confidence: clampPct(50 + pos.length * 6),
      prediction: `Score de fiabilité recalculé : ${reliability}/100`,
      factors: [
        `Taux de livraison à l'heure : ${(onTimeRate * 100).toFixed(0)} %`,
        `${late.length} bon(s) de commande en retard de livraison`,
        `Retard moyen : ${avgDelayDays.toFixed(1)} jour(s)`,
        `Montant total commandé : ${fmtMoney(pos.reduce((s, p) => s + p.totalAmount, 0))}`,
      ],
      recommendation: 'Diversifier la source d\'approvisionnement et qualifier un fournisseur alternatif avant les prochaines commandes sensibles.',
      resourceId: supplierId,
      resourceType: 'Supplier',
      predictedAt: new Date(d.now).toISOString(),
      modelVersion: MODEL_VERSION,
      trend: 'down',
    });
  });
  return out.sort((a, b) => a.confidence - b.confidence).slice(0, 2);
}

function materialForecast(d: Dataset): AIPrediction[] {
  const last30 = d.now - 30 * DAY;
  const last60 = d.now - 60 * DAY;
  const rows = d.materials
    .map(m => ({ m, recent: consumptionFor(m.id, d.movements, last30, d.now), previous: consumptionFor(m.id, d.movements, last60, last30) }))
    .filter(r => r.recent > 0)
    .sort((a, b) => b.recent - a.recent)
    .slice(0, 4);

  if (rows.length === 0) return [];
  const totalRecent = rows.reduce((s, r) => s + r.recent, 0);
  const trend = rows.reduce((s, r) => s + r.previous, 0);
  const growth = trend > 0 ? ((totalRecent - trend) / trend) * 100 : 0;

  return [{
    id: 'pred_material_forecast',
    type: 'material_forecast',
    title: 'Prévision consommation matériaux – 60 prochains jours',
    description: `Projection linéaire des sorties de stock observées : ${rows.map(r => `${r.m.name} ${r.recent.toFixed(1)} ${r.m.unit}`).join(', ')}.`,
    confidence: clampPct(58 + Math.min(20, rows.length * 5) + Math.min(15, d.movements.length / 4)),
    prediction: `Consommation à 60 jours estimée : ${(totalRecent * 2 * (growth > 0 ? 1.1 : 1)).toFixed(1)} unités cumulées sur ${rows.length} référence(s)`,
    factors: [
      ...rows.map(r => `${r.m.name} : ${r.recent.toFixed(1)} ${r.m.unit} sur 30 j (${(r.recent / 4).toFixed(2)} ${r.m.unit}/semaine)`),
      growth === 0 ? 'Historique 30-60 j insuffisant pour établir une tendance' : `Tendance vs période précédente : ${growth.toFixed(1)} %`,
    ],
    recommendation: 'Ajuster les seuils minimums des références les plus consommées et anticiper les commandes sur la base de la cadence hebdomadaire réelle.',
    resourceId: rows[0].m.id,
    resourceType: 'Material',
    predictedAt: new Date(d.now).toISOString(),
    modelVersion: MODEL_VERSION,
    trend: growth > 5 ? 'up' : growth < -5 ? 'down' : 'stable',
  }];
}

function anomalies(d: Dataset): AIPrediction[] {
  const last30 = d.now - 30 * DAY;
  const previous = d.now - 60 * DAY;
  const out: AIPrediction[] = [];

  d.materials.forEach(m => {
    if (m.minimumStock <= 0) return;
    const recent = consumptionFor(m.id, d.movements, last30, d.now);
    const before = consumptionFor(m.id, d.movements, previous, last30);
    if (recent <= 0 || before <= 0) return;
    const ratio = recent / before;
    if (ratio < 1.8) return;
    out.push({
      id: `pred_anomaly_${m.id}`,
      type: 'anomaly',
      title: `Anomalie détectée – consommation ${m.name}`,
      description: `La consommation relevée sur 30 jours (${recent.toFixed(1)} ${m.unit}) représente ${(ratio * 100).toFixed(0)} % de la période précédente (${before.toFixed(1)} ${m.unit}) : écart supérieur au seuil de 180 %.`,
      confidence: clampPct(55 + Math.min(30, (ratio - 1) * 20)),
      prediction: `Écart : +${((ratio - 1) * 100).toFixed(0)} % vs moyenne mobile précédente`,
      factors: [
        `${recent.toFixed(1)} ${m.unit} sortis sur 30 jours`,
        `${before.toFixed(1)} ${m.unit} sur les 30 jours précédents`,
        `Stock restant : ${m.currentStock} ${m.unit}`,
        `${d.movements.filter(x => x.materialId === m.id).length} mouvements enregistrés`,
      ],
      recommendation: 'Auditer les bons de sortie et les affectations de tâches associées pour valider ou corriger la consommation enregistrée.',
      resourceId: m.id,
      resourceType: 'Material',
      predictedAt: new Date(d.now).toISOString(),
      modelVersion: MODEL_VERSION,
      trend: 'up',
    });
  });

  if (out.length === 0) {
    out.push({
      id: 'pred_anomaly_none',
      type: 'anomaly',
      title: 'Aucune anomalie de consommation détectée',
      description: `Contrôle effectué sur ${d.materials.length} références et ${d.movements.length} mouvements : aucun écart de consommation supérieur à 180 % entre les deux dernières périodes de 30 jours.`,
      confidence: clampPct(45 + Math.min(45, d.movements.length / 2)),
      prediction: '0 anomalie sur la fenêtre analysée',
      factors: [
        `${d.movements.length} mouvements de stock analysés`,
        `${d.materials.length} références suivies`,
        'Seuil de déclenchement : conso 30 j ≥ 1,8 × conso 30-60 j',
      ],
      recommendation: 'Rien à traiter : maintenir la cadence de pointage des sorties de stock pour conserver la fiabilité du contrôle.',
      predictedAt: new Date(d.now).toISOString(),
      modelVersion: MODEL_VERSION,
      trend: 'stable',
    });
  }
  return out.sort((a, b) => b.confidence - a.confidence).slice(0, 2);
}

/** Projects referenced by a prediction, resolved from the live demo data. */
function resolveProjectId(prediction: AIPrediction, d: Dataset): string | undefined {
  if (prediction.resourceType === 'Project') {
    return d.projects.find(p => p.id === prediction.resourceId)?.id ?? d.projects[0]?.id;
  }
  if (prediction.resourceType === 'Material') {
    const movement = d.movements
      .filter(m => m.materialId === prediction.resourceId && m.projectId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
    return movement?.projectId ?? d.projects[0]?.id;
  }
  if (prediction.resourceType === 'Supplier') {
    const order = d.orders
      .filter(o => o.supplierId === prediction.resourceId && o.projectId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
    return order?.projectId ?? d.projects[0]?.id;
  }
  return d.projects[0]?.id;
}

export interface RagKnowledgeParams {
  query: string;
  topK?: number;
  filters?: RagFilters;
  userId?: string;
}

export interface RagKnowledgeResponse {
  answer: string;
  results: RagSearchResult[];
  terms: string[];
  meta: {
    corpusSize: number;
    indexedSize: number;
    filteredOut: number;
    topK: number;
    tookMs: number;
    engine: string;
  };
}

export const aiMockService = {
  getSuggestedPrompts(): string[] {
    return SUGGESTED_PROMPTS;
  },

  // ── Conversations ──────────────────────────────────────────
  async listConversations(userId: string): Promise<Conversation[]> {
    await sleep(200);
    return getConversations()
      .filter(c => c.userId === userId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  },

  async getConversation(id: string): Promise<Conversation | null> {
    await sleep();
    return getConversations().find(c => c.id === id) ?? null;
  },

  async createConversation(userId: string, title = 'Nouvelle conversation'): Promise<Conversation> {
    await sleep(200);
    const conv: Conversation = {
      id: generateId('conv'),
      title,
      messages: [],
      userId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    saveConversations([conv, ...getConversations()]);
    return conv;
  },

  async deleteConversation(id: string): Promise<void> {
    await sleep(300);
    saveConversations(getConversations().filter(c => c.id !== id));
  },

  async sendMessage(conversationId: string, content: string): Promise<{ userMsg: Message; assistantMsg: Message }> {
    await sleep(200);
    const conversations = getConversations();
    const idx = conversations.findIndex(c => c.id === conversationId);
    if (idx === -1) throw new Error('Conversation introuvable.');

    const userMsg: Message = {
      id: generateId('msg'),
      role: 'user',
      content,
      createdAt: new Date().toISOString(),
    };

    const hasTool = content.toLowerCase().includes('stock') || content.toLowerCase().includes('projet');
    const toolCalls = hasTool ? [{
      id: generateId('tc'),
      name: content.toLowerCase().includes('stock') ? 'get_material_stock' : 'get_project_progress',
      parameters: { all: true },
      status: 'success' as const,
      result: { success: true },
      executionTime: Math.floor(Math.random() * 300) + 80,
    }] : undefined;

    const assistantMsg: Message = {
      id: generateId('msg'),
      role: 'assistant',
      content: generateMockResponse(content),
      toolCalls,
      createdAt: new Date(Date.now() + 1500).toISOString(),
    };

    const updated = {
      ...conversations[idx],
      messages: [...conversations[idx].messages, userMsg, assistantMsg],
      title: conversations[idx].messages.length === 0
        ? content.slice(0, 50) + (content.length > 50 ? '...' : '')
        : conversations[idx].title,
      updatedAt: new Date().toISOString(),
    };
    conversations[idx] = updated;
    saveConversations(conversations);

    return { userMsg, assistantMsg };
  },

  // ── Predictions : modèles recalculés sur les données de démo ─
  async getPredictions(type?: string): Promise<AIPrediction[]> {
    await sleep(450);
    const d = await loadDataset();
    const all: AIPrediction[] = [
      ...delayPredictions(d),
      ...budgetPredictions(d),
      ...stockoutPredictions(d),
      ...incidentPredictions(d),
      ...supplierPredictions(d),
      ...materialForecast(d),
      ...anomalies(d),
    ];
    return type ? all.filter(p => p.type === type) : all;
  },

  async listPredictionActions(): Promise<PredictionAction[]> {
    await sleep(120);
    return getPredictionActions().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  /** Creates a real preventive task through the planning service. */
  async createPreventiveTask(prediction: AIPrediction, userId: string): Promise<PredictionAction> {
    await sleep(500);
    const d = await loadDataset();
    const projectId = resolveProjectId(prediction, d);
    if (!projectId) throw new Error('Aucun projet disponible pour rattacher la tâche préventive.');
    const project = d.projects.find(p => p.id === projectId);
    const existing = getPredictionActions().find(a => a.predictionId === prediction.id);
    if (existing) return existing;

    const target = new Date(d.now + 7 * DAY).toISOString().slice(0, 10);
    const task = await planningMockService.create({
      title: `[Préventif IA] ${prediction.title}`.slice(0, 90),
      description: [
        `Créée depuis la prédiction ${prediction.id} (${prediction.type}, confiance ${prediction.confidence} %).`,
        `Projection : ${prediction.prediction}`,
        '',
        'Facteurs détectés :',
        ...prediction.factors.map(f => `- ${f}`),
        '',
        `Recommandation : ${prediction.recommendation}`,
      ].join('\n'),
      projectId,
      status: 'TODO',
      priority: prediction.confidence >= 85 ? 'HIGH' : 'MEDIUM',
      assigneeIds: project ? [project.projectManagerId] : [],
      startDate: new Date(d.now).toISOString().slice(0, 10),
      dueDate: target,
      progress: 0,
      dependencies: [],
      tags: ['preventif-ia', prediction.type],
      comments: [],
    });

    const action: PredictionAction = {
      id: generateId('pa'),
      predictionId: prediction.id,
      taskId: task.id,
      taskTitle: task.title,
      projectId,
      createdById: userId,
      createdAt: new Date().toISOString(),
    };
    savePredictionActions([action, ...getPredictionActions()]);
    return action;
  },

  // ── RAG : base documentaire + recherche pilotée par la requête ─
  ragStats() {
    return { ...ragCorpusStats(), categoryLabels: RAG_CATEGORY_LABELS };
  },

  ragPassages() {
    return RAG_CORPUS.map(p => ({
      id: p.id,
      title: p.title,
      category: p.category,
      sourceType: p.sourceType,
      docName: p.docName,
      projectId: p.projectId,
      page: p.page,
      date: p.date,
      content: p.content,
    }));
  },

  async searchKnowledge({ query, topK = 5, filters, userId }: RagKnowledgeParams): Promise<RagKnowledgeResponse> {
    await sleep(600);
    if (!query.trim()) throw new Error('La requête est vide.');
    const response = ragSearch(query, { topK, ...filters });
    const answer = synthesizeAnswer(query, response);

    if (userId) {
      const entry: RagHistoryEntry = {
        id: generateId('rh'),
        userId,
        query,
        results: response.results.length,
        topScore: response.results[0]?.score ?? 0,
        topPassageIds: response.results.slice(0, 3).map(r => r.passage.id),
        filters: {
          categories: filters?.categories ?? [],
          sourceTypes: filters?.sourceTypes ?? [],
          projectIds: filters?.projectIds ?? [],
        },
        createdAt: new Date().toISOString(),
      };
      saveRagHistory([entry, ...getRagHistory()].slice(0, 40));
    }

    return {
      answer,
      results: response.results,
      terms: response.terms,
      meta: {
        corpusSize: response.corpusSize,
        indexedSize: response.indexedSize,
        filteredOut: response.filteredOut,
        topK,
        tookMs: response.tookMs,
        engine: 'scoring lexical local (TF-IDF + couverture + fraîcheur)',
      },
    };
  },

  async listSearchHistory(userId: string): Promise<RagHistoryEntry[]> {
    await sleep(150);
    return getRagHistory()
      .filter(h => h.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async clearSearchHistory(userId: string): Promise<void> {
    await sleep(150);
    saveRagHistory(getRagHistory().filter(h => h.userId !== userId));
  },

  // ── RAG Documents ──────────────────────────────────────────
  async listDocuments(projectId?: string): Promise<RagDocument[]> {
    await sleep();
    const docs = getRagDocs();
    return projectId ? docs.filter(d => d.projectId === projectId) : docs;
  },

  async uploadDocument(payload: Omit<RagDocument, 'id' | 'status' | 'uploadedAt'>): Promise<RagDocument> {
    await sleep(800);
    const newDoc: RagDocument = {
      ...payload,
      id: generateId('doc'),
      status: 'UPLOADED',
      uploadedAt: new Date().toISOString(),
    };
    saveRagDocs([newDoc, ...getRagDocs()]);

    // Simulate processing pipeline
    setTimeout(() => {
      const docs = getRagDocs();
      const idx = docs.findIndex(d => d.id === newDoc.id);
      if (idx !== -1) {
        docs[idx] = { ...docs[idx], status: 'PROCESSING' };
        saveRagDocs(docs);
      }
    }, 2000);

    setTimeout(() => {
      const docs = getRagDocs();
      const idx = docs.findIndex(d => d.id === newDoc.id);
      if (idx !== -1) {
        docs[idx] = { ...docs[idx], status: 'CHUNKING' };
        saveRagDocs(docs);
      }
    }, 5000);

    setTimeout(() => {
      const docs = getRagDocs();
      const idx = docs.findIndex(d => d.id === newDoc.id);
      if (idx !== -1) {
        docs[idx] = { ...docs[idx], status: 'EMBEDDING' };
        saveRagDocs(docs);
      }
    }, 8000);

    setTimeout(() => {
      const docs = getRagDocs();
      const idx = docs.findIndex(d => d.id === newDoc.id);
      if (idx !== -1) {
        docs[idx] = {
          ...docs[idx],
          status: 'INDEXED',
          chunks: Math.floor(Math.random() * 100) + 20,
          tokens: Math.floor(Math.random() * 40000) + 5000,
          indexedAt: new Date().toISOString(),
        };
        saveRagDocs(docs);
      }
    }, 12000);

    return newDoc;
  },

  async deleteDocument(id: string): Promise<void> {
    await sleep(300);
    saveRagDocs(getRagDocs().filter(d => d.id !== id));
  },

  // ── Computer Vision ────────────────────────────────────────
  async listAnalyses(projectId?: string): Promise<CVAnalysis[]> {
    await sleep();
    const analyses = getCVAnalyses();
    return (projectId ? analyses.filter(a => a.projectId === projectId) : analyses)
      .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
  },

  async analyzeImage(payload: Omit<CVAnalysis, 'id' | 'status' | 'detections' | 'safetyScore' | 'uploadedAt' | 'analyzedAt'>): Promise<CVAnalysis> {
    await sleep(1200);
    // Detection set per analysis type – boxes are expressed in % of the scene.
    const detectionsByType: Record<CVAnalysis['analysisType'], CVAnalysis['detections']> = {
      ppe: [
        { label: 'Casque de sécurité', confidence: 0.92, bbox: [12, 28, 9, 10] },
        { label: 'Gilet haute visibilité', confidence: 0.88, bbox: [11, 38, 11, 20] },
        { label: 'Chaussures de sécurité', confidence: 0.85, bbox: [14, 72, 8, 8] },
        { label: 'Sans casque détecté', confidence: 0.79, bbox: [61, 26, 9, 10] },
      ],
      site_safety: [
        { label: 'Zone de travail délimitée', confidence: 0.90, bbox: [8, 55, 42, 32] },
        { label: 'Signalétique de sécurité', confidence: 0.93, bbox: [70, 40, 12, 16] },
        { label: 'Zone de levage active', confidence: 0.81, bbox: [45, 12, 30, 30] },
      ],
      progress: [
        { label: 'Structure béton', confidence: 0.95, bbox: [6, 20, 60, 60] },
        { label: 'Coffrage en place', confidence: 0.87, bbox: [24, 38, 26, 18] },
        { label: 'Avancement estimé 45%', confidence: 0.75 },
      ],
      defect: [
        { label: 'Fissure surfacique', confidence: 0.86, bbox: [30, 46, 22, 8] },
        { label: 'Zone de délaminage', confidence: 0.72, bbox: [58, 58, 16, 10] },
        { label: 'Surface analysée', confidence: 0.98 },
      ],
    };

    const completed = Math.random() > 0.12;
    const analysis: CVAnalysis = {
      ...payload,
      id: generateId('cv'),
      status: completed ? 'completed' : 'failed',
      detections: completed ? detectionsByType[payload.analysisType] : [],
      safetyScore: completed ? Math.floor(Math.random() * 30) + 70 : 0,
      uploadedAt: new Date().toISOString(),
      analyzedAt: completed ? new Date(Date.now() + 1000).toISOString() : undefined,
      notes: completed
        ? 'Détections simulées par le moteur de démonstration – aucune inférence réelle sur le fichier image.'
        : 'Analyse échouée (file de démonstration saturée) – relancez l\'analyse.',
    };
    saveCVAnalyses([analysis, ...getCVAnalyses()]);
    return analysis;
  },

  async reanalyze(analysisId: string): Promise<CVAnalysis | null> {
    await sleep(900);
    const analyses = getCVAnalyses();
    const idx = analyses.findIndex(a => a.id === analysisId);
    if (idx === -1) return null;
    analyses[idx] = {
      ...analyses[idx],
      status: 'completed',
      safetyScore: analyses[idx].safetyScore > 0 ? analyses[idx].safetyScore : Math.floor(Math.random() * 30) + 70,
      analyzedAt: new Date().toISOString(),
      notes: 'Analyse relancée – résultat simulé par le moteur de démonstration.',
    };
    if (analyses[idx].detections.length === 0) {
      analyses[idx].detections = [
        { label: 'Casque de sécurité', confidence: 0.9, bbox: [18, 30, 10, 11] },
        { label: 'Zone sans protection collective', confidence: 0.76, bbox: [55, 48, 22, 18] },
      ];
    }
    saveCVAnalyses(analyses);
    return analyses[idx];
  },

  async listDetectionReviews(): Promise<DetectionReview[]> {
    await sleep(150);
    return getDetectionReviews();
  },

  async setDetectionReview(input: {
    analysisId: string;
    detectionIndex: number;
    label: string;
    status: 'accepted' | 'rejected';
    reviewedById: string;
    note?: string;
  }): Promise<DetectionReview> {
    await sleep(200);
    const reviews = getDetectionReviews();
    const key = reviewKey(input.analysisId, input.detectionIndex);
    const review: DetectionReview = {
      analysisId: input.analysisId,
      detectionIndex: input.detectionIndex,
      label: input.label,
      status: input.status,
      reviewedById: input.reviewedById,
      reviewedAt: new Date().toISOString(),
      note: input.note,
      ...(reviews.find(r => reviewKey(r.analysisId, r.detectionIndex) === key)
        ? {
            incidentId: reviews.find(r => reviewKey(r.analysisId, r.detectionIndex) === key)!.incidentId,
            incidentReference: reviews.find(r => reviewKey(r.analysisId, r.detectionIndex) === key)!.incidentReference,
          }
        : {}),
    };
    saveDetectionReviews([
      ...reviews.filter(r => reviewKey(r.analysisId, r.detectionIndex) !== key),
      review,
    ]);
    return review;
  },

  /** Declares a real incident through the incidents service from a risky detection. */
  async createIncidentFromDetection(input: {
    analysisId: string;
    detectionIndex: number;
    label: string;
    projectId: string;
    location: string;
    reportedById: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    confidence: number;
  }): Promise<{ incidentId: string; reference: string }> {
    await sleep(600);
    const page = await incidentsMockService.list({ pageSize: 500 });
    const reference = `INC-${new Date().getFullYear()}-${String(page.total + 1).padStart(4, '0')}`;
    const incident = await incidentsMockService.create({
      reference,
      title: `Détection vision – ${input.label}`,
      description: [
        `Incident déclaré depuis l'analyse d'image ${input.analysisId} après validation humaine de la détection « ${input.label} » (confiance ${(input.confidence * 100).toFixed(0)} %).`,
        'Cette fiche a été créée par le flux de démonstration Vision → Incident ; le rattachement est persisté localement.',
      ].join(' '),
      category: 'safety',
      severity: input.severity,
      status: 'open',
      projectId: input.projectId,
      location: input.location,
      reportedById: input.reportedById,
      reportedAt: new Date().toISOString(),
      injuryCount: 0,
      correctiveActions: [{
        id: generateId('ca'),
        description: `Faire cesser l'exposition détectée (${input.label}) et contrôler la zone avant réouverture.`,
        assignedToId: input.reportedById,
        dueDate: new Date(Date.now() + 3 * DAY).toISOString().slice(0, 10),
        status: 'pending',
      }],
      photos: [],
    });

    const reviews = getDetectionReviews();
    const key = reviewKey(input.analysisId, input.detectionIndex);
    const base = reviews.find(r => reviewKey(r.analysisId, r.detectionIndex) === key);
    const review: DetectionReview = {
      analysisId: input.analysisId,
      detectionIndex: input.detectionIndex,
      label: input.label,
      status: 'accepted',
      reviewedById: input.reportedById,
      reviewedAt: new Date().toISOString(),
      note: base?.note,
      incidentId: incident.id,
      incidentReference: incident.reference,
    };
    saveDetectionReviews([...reviews.filter(r => reviewKey(r.analysisId, r.detectionIndex) !== key), review]);

    return { incidentId: incident.id, reference: incident.reference };
  },

  resetToDefaults(): void {
    storageSet(CONV_KEY, MOCK_CONVERSATIONS);
    storageSet(DOC_KEY, MOCK_RAG_DOCUMENTS);
    storageSet(CV_KEY, MOCK_CV_ANALYSES);
    storageSet(CV_REVIEW_KEY, []);
    storageSet(RAG_HISTORY_KEY, []);
    storageSet(PRED_ACTION_KEY, []);
  },
};
