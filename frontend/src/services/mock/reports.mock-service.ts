// ============================================================
// SmartSite AI – Reports & analytics mock service
// Live aggregations over the demo entities + persisted
// artefacts (saved reports, client documents, client reports).
// ============================================================
import type { Client, Incident, Material, Project, PurchaseOrder, StockMovement, Task } from '@/types';
import { sleep, storageGet, storageSet, generateId } from './storage.service';
import { projectsMockService } from './projects.mock-service';
import { materialsMockService } from './materials.mock-service';
import { incidentsMockService } from './incidents.mock-service';
import { employeesMockService } from './employees.mock-service';
import { procurementMockService } from './procurement.mock-service';
import { planningMockService } from './planning.mock-service';
import { clientsMockService } from './clients.mock-service';

const DOC_KEY = 'portal_documents';
const CLIENT_REPORT_KEY = 'client_reports';
const SAVED_REPORT_KEY = 'saved_reports';
const DAY = 86_400_000;

// ─── Local artefact types (no Document entity in @/types) ──────
export type PortalDocumentKind = 'contrat' | 'technique' | 'qhse' | 'avancement' | 'facturation';

export interface PortalDocument {
  id: string;
  name: string;
  kind: PortalDocumentKind;
  folder: string;
  projectId?: string;
  projectName?: string;
  clientId: string;
  version: string;
  size: number;
  mime: string;
  extension: string;
  uploadedAt: string;
  approved: boolean;
  description: string;
  content: string;
}

export interface ClientProgressReport {
  id: string;
  reference: string;
  title: string;
  type: 'avancement' | 'mensuel' | 'trimestriel' | 'qhse' | 'financier';
  projectId: string;
  projectCode: string;
  projectName: string;
  clientId: string;
  periodStart: string;
  periodEnd: string;
  progress: number;
  plannedProgress: number;
  budget: number;
  spent: number;
  tasksDone: number;
  tasksTotal: number;
  incidentsReported: number;
  status: 'approved' | 'submitted';
  approvedBy: string;
  approvedAt?: string;
  createdAt: string;
  highlights: string[];
  downloads: number;
  lastDownloadedAt?: string;
}

export type ReportGroupBy = 'project' | 'client' | 'period';
export type ReportMetric =
  | 'progress' | 'plannedProgress' | 'budget' | 'spent' | 'burnRate'
  | 'tasks' | 'tasksDone' | 'tasksOverdue' | 'incidents' | 'incidentsCritical'
  | 'injuries' | 'orders' | 'ordersValue' | 'ordersLate' | 'riskScore';

export interface ReportRow {
  key: string;
  label: string;
  sublabel: string;
  projectId?: string;
  clientId?: string;
  progress: number;
  plannedProgress: number;
  budget: number;
  spent: number;
  burnRate: number;
  tasks: number;
  tasksDone: number;
  tasksOverdue: number;
  incidents: number;
  incidentsCritical: number;
  injuries: number;
  orders: number;
  ordersValue: number;
  ordersLate: number;
  riskScore: number;
}

export interface PeriodPoint {
  period: string;
  from: string;
  to: string;
  planned: number;
  actual: number;
  incidents: number;
  orders: number;
  ordersValue: number;
  tasksDone: number;
  tasksOverdue: number;
}

export interface SavedReport {
  id: string;
  name: string;
  createdAt: string;
  createdById: string;
  from: string;
  to: string;
  preset: string;
  groupBy: ReportGroupBy;
  metrics: ReportMetric[];
  rowCount: number;
  note?: string;
}

export interface IncidentCategoryPoint {
  period: string;
  safety: number;
  equipment: number;
  human: number;
  environmental: number;
  material: number;
}

export interface ReportDataset {
  rows: ReportRow[];
  periods: PeriodPoint[];
  granularity: 'day' | 'week' | 'month';
  statusDist: { name: string; value: number; color: string }[];
  materialsByProject: { project: string; ciment: number; acier: number; carrelage: number }[];
  incidentsByCategory: IncidentCategoryPoint[];
  incidentsByProject: { project: string; incidents: number; critical: number }[];
  kpis: ReportKpis;
}

export interface ReportKpis {
  projectsInScope: number;
  budget: number;
  spent: number;
  avgProgress: number;
  tasksInPeriod: number;
  tasksDoneInPeriod: number;
  tasksOverdueInPeriod: number;
  incidentsInPeriod: number;
  criticalIncidentsInPeriod: number;
  ordersInPeriod: number;
  ordersValueInPeriod: number;
  ordersLateInPeriod: number;
}

export const REPORT_METRIC_LABELS: Record<ReportMetric, string> = {
  progress: 'Avancement réel (%)',
  plannedProgress: 'Avancement attendu (%)',
  budget: 'Budget (DT)',
  spent: 'Dépensé (DT)',
  burnRate: 'Consommation budgétaire (%)',
  tasks: 'Tâches sur la période',
  tasksDone: 'Tâches terminées',
  tasksOverdue: 'Tâches en retard',
  incidents: 'Incidents',
  incidentsCritical: 'Incidents graves',
  injuries: 'Blessures',
  orders: 'Commandes',
  ordersValue: 'Montant commandes (DT)',
  ordersLate: 'Commandes en retard',
  riskScore: 'Score de risque IA',
};

export const REPORT_METRICS: ReportMetric[] = [
  'progress', 'plannedProgress', 'budget', 'spent', 'burnRate', 'tasks', 'tasksDone',
  'tasksOverdue', 'incidents', 'incidentsCritical', 'injuries', 'orders', 'ordersValue',
  'ordersLate', 'riskScore',
];

const STATUS_META: Record<string, { label: string; color: string }> = {
  planning: { label: 'Planification', color: '#8b5cf6' },
  active: { label: 'En cours', color: '#22c55e' },
  'on-track': { label: 'Conforme', color: '#06b6d4' },
  'at-risk': { label: 'À risque', color: '#f97316' },
  delayed: { label: 'En retard', color: '#ef4444' },
  completed: { label: 'Terminé', color: '#14b8a6' },
  archived: { label: 'Archivé', color: '#64748b' },
};

const iso = (d: Date) => d.toISOString().slice(0, 10);

function bucketLabel(start: Date, granularity: 'day' | 'week' | 'month'): string {
  if (granularity === 'day') return start.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
  if (granularity === 'week') return `S${Math.ceil((((start.getTime() - new Date(start.getFullYear(), 0, 1).getTime()) / DAY) + start.getDay() + 1) / 7)} ${start.getFullYear()}`;
  return start.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' });
}

function buildBuckets(from: number, to: number) {
  const spanDays = Math.max(1, Math.round((to - from) / DAY));
  const granularity: 'day' | 'week' | 'month' = spanDays <= 14 ? 'day' : spanDays <= 100 ? 'week' : 'month';
  const buckets: { key: string; label: string; from: number; to: number }[] = [];
  let cursor = new Date(from);
  if (granularity === 'month') cursor = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  if (granularity === 'week') cursor = new Date(cursor.getTime() - ((cursor.getDay() + 6) % 7) * DAY);

  let guard = 0;
  while (cursor.getTime() <= to && guard < 400) {
    guard += 1;
    const next = new Date(cursor);
    if (granularity === 'day') next.setDate(next.getDate() + 1);
    else if (granularity === 'week') next.setDate(next.getDate() + 7);
    else next.setMonth(next.getMonth() + 1);

    buckets.push({
      key: `${iso(cursor)}_${iso(new Date(next.getTime() - 1))}`,
      label: bucketLabel(cursor, granularity),
      from: cursor.getTime(),
      to: Math.min(next.getTime(), to + 1),
    });
    cursor = next;
  }
  return { granularity, buckets };
}

const inRange = (value: string | undefined, from: number, to: number) => {
  if (!value) return false;
  const t = new Date(value).getTime();
  return Number.isFinite(t) && t >= from && t <= to;
};

function completionTime(task: Task): string | undefined {
  return task.completedAt ?? (task.status === 'DONE' ? task.dueDate : undefined);
}

/** Deterministic keyword mapping of a material onto the report columns. */
function materialBucket(material: Material): 'ciment' | 'acier' | 'carrelage' | null {
  const hay = `${material.name} ${material.code} ${material.category}`.toLowerCase();
  if (hay.includes('ciment') || hay.includes('béton') || hay.includes('beton') || hay.includes('mortier')) return 'ciment';
  if (hay.includes('acier') || hay.includes('fe500') || hay.includes('ha ') || hay.includes('armature')) return 'acier';
  if (hay.includes('carrelage') || hay.includes('grès') || hay.includes('gres') || hay.includes('faïence')) return 'carrelage';
  return null;
}

async function loadEntities(from: number, to: number) {
  const [projects, tasks, incidentsPage, orders, materials, movements, clients] = await Promise.all([
    projectsMockService.getAll(),
    planningMockService.getAll(),
    incidentsMockService.list({ pageSize: 500 }),
    procurementMockService.getAllPOs(),
    materialsMockService.getAll(),
    materialsMockService.getMovements(),
    clientsMockService.getAll(),
  ]);
  const incidents = incidentsPage.data;
  return { projects, tasks, incidents, orders, materials, movements, clients, from, to };
}

// ============================================================
// Portal documents – seeded once, then persisted
// ============================================================
interface DocTemplate {
  kind: PortalDocumentKind;
  folder: string;
  name: (p: Project) => string;
  ext: 'pdf' | 'docx' | 'xlsx';
  description: string;
  body: (p: Project, month: string) => string;
}

const DOC_TEMPLATES: DocTemplate[] = [
  {
    kind: 'contrat', folder: 'Contrats / Marché principal', name: p => `CCTP_${p.code}_Lot1.pdf`, ext: 'pdf',
    description: 'Cahier des clauses techniques particulières du lot structure, signé avec le maître d\'ouvrage.',
    body: p => `CONTRAT DE TRAVAUX – ${p.name} (${p.code})\nObjet : ${p.description}\nBudget contractuel : ${p.budget.toLocaleString('fr-FR')} DT\nDébut : ${p.startDate} — Fin prévisionnelle : ${p.expectedEndDate}\n\nArticles extraits :\nArt. 5  Pénalités de retard : 0,5 % du montant par jour calendaire, plafond 10 %.\nArt. 8  Révision trimestrielle des prix sur la base des indices matériaux.\nArt. 12 Réception provisoire après levée des réserves (30 jours).\n`,
  },
  {
    kind: 'contrat', folder: 'Contrats / Avenants', name: p => `Avenant_01_${p.code}.pdf`, ext: 'pdf',
    description: 'Avenant portant sur les travaux supplémentaires validés en réunion de chantier.',
    body: p => `AVENANT N°1 – ${p.name}\nProjet : ${p.code} — Client : ${p.clientId}\nObjet : travaux supplémentaires en sous-sel et reprise des voiles périphériques.\nIncidence budgétaire : +${Math.round(p.budget * 0.03).toLocaleString('fr-FR')} DT\nIncidence délai : +21 jours calendaires\nSignature client : en attente de contreseing.\n`,
  },
  {
    kind: 'avancement', folder: 'Avancement / Rapports mensuels', name: p => `Rapport_Mensuel_${p.code}.pdf`, ext: 'pdf',
    description: 'Synthèse mensuelle d\'avancement validée par le chef de projet et le bureau de contrôle.',
    body: (p, month) => `RAPPORT D'AVANCEMENT ${month} – ${p.name}\nAvancement réalisé : ${p.progress} %\nAvancement contractuel attendu : voir courbe en S jointe.\nBudget consommé : ${p.spent.toLocaleString('fr-FR')} DT sur ${p.budget.toLocaleString('fr-FR')} DT\nIndice de risque : ${p.aiRiskScore}/100\nFait à ${p.location}, le ${month}.\n`,
  },
  {
    kind: 'technique', folder: 'Technique / Plans d\'exécution', name: p => `Plans_Execution_${p.code}_T3.pdf`, ext: 'pdf',
    description: 'Plans d\'exécution niveau 3 approuvés (index, réservations, trappes de visite).',
    body: p => `PLANS D'EXECUTION – Niveau 3 – ${p.name}\nSite : ${p.address}\nIndex de plan : T3.2 (approuvé bureau de contrôle)\nContenu : coffrage, réservations VC et CVC, trappes, garde-corps intégrés.\nNote : toute modification après index T3.2 fait l'objet d'un avenant.\n`,
  },
  {
    kind: 'technique', folder: 'Technique / Notes de calcul', name: p => `Note_Calcul_Structure_${p.code}.docx`, ext: 'docx',
    description: 'Note de calcul structure transmise pour information contractuelle.',
    body: p => `NOTE DE CALCUL STRUCTURE – ${p.name}\nHypothèses : Eurocode 2 / Eurocode 1, exposition XC3.\nDescente de charges voiles et poteaux, vérification ELS/ELU.\nConclusion : dimensionnement conforme, réserves sur la reprise de la dalle non conforme en cours d'expertise.\n`,
  },
  {
    kind: 'qhse', folder: 'QHSE / Prévention', name: p => `Plan_General_Prevention_${p.code}.pdf`, ext: 'pdf',
    description: 'Plan général de prévention signé avec les entreprises intervenantes.',
    body: p => `PLAN GENERAL DE PREVENTION – ${p.name}\nCoordination SSO hebdomadaire. Permis de feu journalier.\nEPI obligatoires : casque, chaussures, gilet, harnais au-delà de 2 m.\nZones à risque recensées : levage grue, périphérie dalles, fouilles.\nSite : ${p.location}\n`,
  },
  {
    kind: 'facturation', folder: 'Facturation / Situations de travaux', name: p => `Situation_Travaux_${p.code}.xlsx`, ext: 'xlsx',
    description: 'Situation de travaux mensuelle avec décompte et retenues de garantie.',
    body: (p, month) => `SITUATION DE TRAVAUX ${month} – ${p.name}\nMontant des travaux réalisés : ${p.spent.toLocaleString('fr-FR')} DT\nAccompte : ${(p.spent * 0.1).toLocaleString('fr-FR')} DT\nRetenue de garantie 5 % : ${(p.spent * 0.05).toLocaleString('fr-FR')} DT\nNet à payer : ${Math.round(p.spent * 0.85).toLocaleString('fr-FR')} DT\n`,
  },
];

function seedDocuments(projects: Project[], reportsSeed: ClientProgressReport[]): PortalDocument[] {
  const docs: PortalDocument[] = [];
  projects.forEach((project, pi) => {
    DOC_TEMPLATES.forEach((tpl, ti) => {
      const month = new Date(Date.now() - (ti + 1) * 30 * DAY).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
      const extension = tpl.ext;
      const version = `v${(pi % 3) + 1}.${ti}`;
      const uploadedAt = new Date(Date.now() - (45 + ti * 26 + pi * 7) * DAY).toISOString();
      const approved = ti !== 1;
      docs.push({
        id: `pdoc_${project.id}_${ti}`,
        name: tpl.name(project),
        kind: tpl.kind,
        folder: tpl.folder,
        projectId: project.id,
        projectName: project.name,
        clientId: project.clientId,
        version,
        size: 180_000 + ti * 240_000 + pi * 96_000,
        mime: extension === 'pdf' ? 'application/pdf' : extension === 'docx'
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        extension,
        uploadedAt,
        approved,
        description: tpl.description,
        content: tpl.body(project, month),
      });
    });
  });

  reportsSeed.forEach((report, i) => {
    docs.push({
      id: `pdoc_report_${report.id}`,
      name: `${report.reference}_${report.projectCode}.pdf`,
      kind: 'avancement',
      folder: 'Avancement / Rapports approuvés',
      projectId: report.projectId,
      projectName: report.projectName,
      clientId: report.clientId,
      version: `v1.${i % 4}`,
      size: 620_000 + (i % 5) * 130_000,
      mime: 'application/pdf',
      extension: 'pdf',
      uploadedAt: report.createdAt,
      approved: report.status === 'approved',
      description: `Rapport ${report.type} ${report.reference} approuvé par ${report.approvedBy}.`,
      content: `RAPPORT ${report.reference} – ${report.title}\nPériode : ${report.periodStart} → ${report.periodEnd}\nAvancement : ${report.progress} % (attendu ${report.plannedProgress} %)\nBudget : ${report.spent.toLocaleString('fr-FR')} DT / ${report.budget.toLocaleString('fr-FR')} DT\nTâches : ${report.tasksDone}/${report.tasksTotal} — Incidents déclarés : ${report.incidentsReported}\nStatut : ${report.status === 'approved' ? 'Approuvé' : 'Soumis'}\n\nPoints clés :\n${report.highlights.map(h => `- ${h}`).join('\n')}\n`,
    });
  });

  return docs;
}

async function ensureDocuments(): Promise<PortalDocument[]> {
  const stored = storageGet<PortalDocument[] | null>(DOC_KEY, null);
  if (stored && stored.length > 0) return stored;
  const projects = await projectsMockService.getAll();
  const seed = await ensureClientReports(projects);
  const docs = seedDocuments(projects, seed);
  storageSet(DOC_KEY, docs);
  return docs;
}

// ============================================================
// Client progress reports – derived from real project entities
// ============================================================
function buildReportForProject(project: Project, tasks: Task[], incidents: Incident[], index: number): ClientProgressReport {
  const projectTasks = tasks.filter(t => t.projectId === project.id);
  const done = projectTasks.filter(t => t.status === 'DONE').length;
  const overdue = projectTasks.filter(t => t.status !== 'DONE' && t.status !== 'CANCELLED' && new Date(t.dueDate).getTime() < Date.now()).length;
  const projectIncidents = incidents.filter(i => i.projectId === project.id);
  const start = new Date(project.startDate).getTime();
  const end = new Date(project.expectedEndDate).getTime();
  const planned = Math.max(0, Math.min(100, Math.round(((Date.now() - start) / Math.max(1, end - start)) * 100)));
  const periodEnd = new Date();
  const periodStart = new Date(periodEnd.getTime() - 30 * DAY);

  const types: ClientProgressReport['type'][] = ['avancement', 'financier', 'qhse'];
  const type = types[index % types.length];

  return {
    id: `crep_${project.id}_${index}`,
    reference: `RPT-${periodEnd.getFullYear()}-${String(400 + index * 7 + 12).padStart(4, '0')}`,
    title: type === 'financier'
      ? `Décompte financier – ${project.name}`
      : type === 'qhse'
        ? `Bilan sécurité – ${project.name}`
        : `Avancement mensuel – ${project.name}`,
    type,
    projectId: project.id,
    projectCode: project.code,
    projectName: project.name,
    clientId: project.clientId,
    periodStart: iso(periodStart),
    periodEnd: iso(periodEnd),
    progress: project.progress,
    plannedProgress: planned,
    budget: project.budget,
    spent: project.spent,
    tasksDone: done,
    tasksTotal: projectTasks.length,
    incidentsReported: projectIncidents.length,
    status: index % 4 === 3 ? 'submitted' : 'approved',
    approvedBy: 'Direction de projet',
    approvedAt: index % 4 === 3 ? undefined : new Date(periodEnd.getTime() - 3 * DAY).toISOString(),
    createdAt: new Date(periodEnd.getTime() - (index + 1) * 2 * DAY).toISOString(),
    highlights: [
      `${project.progress} % d'avancement réalisé contre ${planned} % attendus au contrat.`,
      `${done} tâche(s) soldée(s) sur ${projectTasks.length} planifiée(s), ${overdue} en dépassement d'échéance.`,
      `Budget consommé : ${Math.round((project.spent / Math.max(1, project.budget)) * 100)} % de l'enveloppe contractuelle.`,
      `${projectIncidents.length} incident(s) enregistré(s) sur le projet, indice de risque ${project.aiRiskScore}/100.`,
    ],
    downloads: 0,
  };
}

async function ensureClientReports(projects?: Project[]): Promise<ClientProgressReport[]> {
  const stored = storageGet<ClientProgressReport[] | null>(CLIENT_REPORT_KEY, null);
  if (stored && stored.length > 0) return stored;

  const allProjects = projects ?? await projectsMockService.getAll();
  const [tasks, incidentsPage] = await Promise.all([
    planningMockService.getAll(),
    incidentsMockService.list({ pageSize: 500 }),
  ]);

  const seed: ClientProgressReport[] = [];
  allProjects
    .filter(p => p.status !== 'archived')
    .forEach((project, pi) => {
      // Two reporting cycles per project so the list is not a single row.
      for (let cycle = 0; cycle < 2; cycle += 1) {
        const report = buildReportForProject(project, tasks, incidentsPage.data, pi * 2 + cycle);
        if (cycle === 1) {
          const shift = 60 * DAY;
          report.id = `${report.id}_c1`;
          report.reference = `${report.reference.slice(0, -3)}${String(Number(report.reference.slice(-3)) + 1).padStart(4, '0')}`;
          report.periodStart = iso(new Date(new Date(report.periodStart).getTime() - shift));
          report.periodEnd = iso(new Date(new Date(report.periodEnd).getTime() - shift));
          report.createdAt = new Date(new Date(report.createdAt).getTime() - shift).toISOString();
          report.progress = Math.max(0, report.progress - 12);
          report.plannedProgress = Math.max(0, report.plannedProgress - 8);
          report.title = `${report.title} (période précédente)`;
        }
        seed.push(report);
      }
    });

  storageSet(CLIENT_REPORT_KEY, seed);
  return seed;
}

// ============================================================
// Public service
// ============================================================
export const reportsMockService = {
  // ── Legacy dashboard series (kept for the Dashboard screen) ─
  async getDashboardStats() {
    await sleep(400);
    const [projStats, matStats, incStats, empStats, poStats] = await Promise.all([
      projectsMockService.getStats(),
      materialsMockService.getInventoryStats(),
      incidentsMockService.getStats(),
      employeesMockService.getStats(),
      procurementMockService.getPOStats(),
    ]);

    return { projStats, matStats, incStats, empStats, poStats };
  },

  async getMonthlyProgressData() {
    await sleep(200);
    const { periods } = await this.getReportDataset({
      from: iso(new Date(Date.now() - 180 * DAY)),
      to: iso(new Date()),
      groupBy: 'period',
      preset: '6m',
    });
    return periods.slice(-6).map(p => ({ month: p.period, planned: p.planned, actual: p.actual }));
  },

  async getMonthlyCostData() {
    await sleep(200);
    return [
      { month: 'Juin', budget: 2.8, actual: 2.6 },
      { month: 'Juil', budget: 3.2, actual: 3.0 },
      { month: 'Août', budget: 2.5, actual: 2.4 },
      { month: 'Sep', budget: 3.8, actual: 4.1 },
      { month: 'Oct', budget: 4.2, actual: 4.5 },
      { month: 'Nov', budget: 3.5, actual: 3.8 },
    ];
  },

  async getProjectStatusDistribution(projectIds?: string[]) {
    await sleep(200);
    const allowed = projectIds ? new Set(projectIds) : null;
    const projects = (await projectsMockService.getAll()).filter(p => !allowed || allowed.has(p.id));
    const dist = projects.reduce<Record<string, number>>((acc, p) => {
      acc[p.status] = (acc[p.status] ?? 0) + 1;
      return acc;
    }, {});
    return Object.entries(dist).map(([status, value]) => ({
      name: STATUS_META[status]?.label ?? status,
      value,
      color: STATUS_META[status]?.color ?? '#64748b',
    }));
  },

  async getIncidentTrend() {
    await sleep(200);
    return [
      { month: 'Juin', safety: 1, equipment: 0, human: 1, environmental: 0 },
      { month: 'Juil', safety: 2, equipment: 1, human: 0, environmental: 1 },
      { month: 'Août', safety: 0, equipment: 1, human: 1, environmental: 0 },
      { month: 'Sep', safety: 1, equipment: 1, human: 0, environmental: 1 },
      { month: 'Oct', safety: 2, equipment: 1, human: 1, environmental: 0 },
      { month: 'Nov', safety: 1, equipment: 1, human: 0, environmental: 0 },
    ];
  },

  async getMaterialConsumptionByProject() {
    await sleep(200);
    return [
      { project: 'Les Pins', ciment: 1200, acier: 45, carrelage: 600 },
      { project: 'Medina Mall', ciment: 800, acier: 120, carrelage: 200 },
      { project: 'Rivage Bleu', ciment: 400, acier: 28, carrelage: 180 },
      { project: 'Lycée Sfax', ciment: 300, acier: 18, carrelage: 120 },
      { project: 'Sousse Port', ciment: 150, acier: 15, carrelage: 0 },
    ];
  },

  async getProcurementByMonth() {
    await sleep(200);
    return [
      { month: 'Juin', commandes: 3, montant: 45000 },
      { month: 'Juil', commandes: 2, montant: 32000 },
      { month: 'Août', commandes: 4, montant: 68000 },
      { month: 'Sep', commandes: 3, montant: 41000 },
      { month: 'Oct', commandes: 5, montant: 89000 },
      { month: 'Nov', commandes: 3, montant: 51000 },
    ];
  },

  // ── Range-driven analytics ─────────────────────────────────
  async getReportDataset(params: {
    from: string; to: string; groupBy: ReportGroupBy; preset?: string;
    projectIds?: string[];
  }): Promise<ReportDataset> {
    await sleep(500);
    const from = new Date(params.from).getTime();
    const to = new Date(params.to).getTime();
    if (!Number.isFinite(from) || !Number.isFinite(to) || from > to) {
      throw new Error('Plage de dates invalide : la date de début doit précéder la date de fin.');
    }

    const loaded = await loadEntities(from, to);
    // Optional scope (client portal) – restricts every series and row.
    const scope = params.projectIds?.length ? new Set(params.projectIds) : null;
    const projects = scope ? loaded.projects.filter(p => scope.has(p.id)) : loaded.projects;
    const tasks = scope ? loaded.tasks.filter(t => scope.has(t.projectId)) : loaded.tasks;
    const incidents = scope ? loaded.incidents.filter(i => scope.has(i.projectId)) : loaded.incidents;
    const orders = scope ? loaded.orders.filter(o => !o.projectId || scope.has(o.projectId)) : loaded.orders;
    const movements = scope ? loaded.movements.filter(m => !m.projectId || scope.has(m.projectId)) : loaded.movements;
    const { materials, clients } = loaded;
    const { granularity, buckets } = buildBuckets(from, to);
    const clientName = (id: string) => clients.find(c => c.id === id)?.companyName ?? 'Client inconnu';
    const materialById = new Map<string, Material>(materials.map(m => [m.id, m]));

    // ── Grouped rows
    const groups = new Map<string, { label: string; sublabel: string; projectId?: string; clientId?: string; projects: Project[] }>();
    if (params.groupBy === 'client') {
      projects.forEach(p => {
        const key = `client_${p.clientId}`;
        const entry = groups.get(key) ?? { label: clientName(p.clientId), sublabel: 'Client', clientId: p.clientId, projects: [] as Project[] };
        entry.projects.push(p);
        groups.set(key, entry);
      });
    } else if (params.groupBy === 'period') {
      buckets.forEach(b => {
        groups.set(`period_${b.key}`, { label: b.label, sublabel: `${iso(new Date(b.from))} → ${iso(new Date(b.to - 1))}`, projects });
      });
    } else {
      projects.forEach(p => groups.set(`project_${p.id}`, { label: p.name, sublabel: `${p.code} · ${p.location}`, projectId: p.id, clientId: p.clientId, projects: [p] }));
    }

    const rows: ReportRow[] = Array.from(groups.entries()).map(([key, g]) => {
      const scoped = g.projects;
      const ids = new Set(scoped.map(p => p.id));
      const groupTasks = tasks.filter(t => ids.has(t.projectId)).filter(t =>
        inRange(t.dueDate, from, to) ||
        inRange(t.createdAt, from, to) ||
        inRange(completionTime(t), from, to));
      const groupIncidents = incidents.filter(i => ids.has(i.projectId) && inRange(i.reportedAt, from, to));
      const groupOrders = orders.filter(o => (o.projectId ? ids.has(o.projectId) : true) && inRange(o.createdAt, from, to));
      const budget = scoped.reduce((s, p) => s + p.budget, 0);
      const spent = scoped.reduce((s, p) => s + p.spent, 0);
      const start = Math.min(...scoped.map(p => new Date(p.startDate).getTime()));
      const end = Math.max(...scoped.map(p => new Date(p.expectedEndDate).getTime()));
      const planned = Number.isFinite(start) && end > start
        ? Math.max(0, Math.min(100, Math.round(((Math.min(to, end) - start) / (end - start)) * 100)))
        : 0;

      return {
        key,
        label: g.label,
        sublabel: g.sublabel,
        projectId: g.projectId,
        clientId: g.clientId,
        progress: scoped.length ? Math.round(scoped.reduce((s, p) => s + p.progress, 0) / scoped.length) : 0,
        plannedProgress: planned,
        budget,
        spent,
        burnRate: budget > 0 ? Math.round((spent / budget) * 1000) / 10 : 0,
        tasks: groupTasks.length,
        tasksDone: groupTasks.filter(t => t.status === 'DONE').length,
        tasksOverdue: groupTasks.filter(t =>
          t.status !== 'DONE' && t.status !== 'CANCELLED' && new Date(t.dueDate).getTime() < Math.min(to, Date.now())
        ).length,
        incidents: groupIncidents.length,
        incidentsCritical: groupIncidents.filter(i => i.severity === 'critical' || i.severity === 'high').length,
        injuries: groupIncidents.reduce((s, i) => s + i.injuryCount, 0),
        orders: groupOrders.length,
        ordersValue: groupOrders.reduce((s, o) => s + o.totalAmount, 0),
        ordersLate: groupOrders.filter(o =>
          o.actualDeliveryDate
            ? new Date(o.actualDeliveryDate).getTime() > new Date(o.expectedDeliveryDate).getTime()
            : new Date(o.expectedDeliveryDate).getTime() < Date.now() && !['DELIVERED', 'CANCELLED'].includes(o.status)).length,
        riskScore: scoped.length ? Math.round(scoped.reduce((s, p) => s + p.aiRiskScore, 0) / scoped.length) : 0,
      };
    });

    // ── Time series: cumulative planned/actual share over tasks due or created in the window.
    const timelineTasks = tasks.filter(t => {
      const due = new Date(t.dueDate).getTime();
      const created = new Date(t.createdAt).getTime();
      return (Number.isFinite(due) && due <= to) || (Number.isFinite(created) && created <= to);
    });
    const periods: PeriodPoint[] = buckets.map(b => {
      const dueByBucket = timelineTasks.filter(t => {
        const due = new Date(t.dueDate).getTime();
        return Number.isFinite(due) && due <= b.to;
      });
      const doneByBucket = timelineTasks.filter(t => {
        const completed = completionTime(t);
        return !!completed && new Date(completed).getTime() <= b.to;
      });
      const bucketIncidents = incidents.filter(i => inRange(i.reportedAt, b.from, b.to));
      const bucketOrders = orders.filter(o => inRange(o.createdAt, b.from, b.to));
      const overdueCutoff = Math.min(b.to, Date.now());

      return {
        period: b.label,
        from: iso(new Date(b.from)),
        to: iso(new Date(b.to - 1)),
        planned: timelineTasks.length ? Math.round((dueByBucket.length / timelineTasks.length) * 100) : 0,
        actual: timelineTasks.length ? Math.round((doneByBucket.length / timelineTasks.length) * 100) : 0,
        incidents: bucketIncidents.length,
        orders: bucketOrders.length,
        ordersValue: bucketOrders.reduce((s, o) => s + o.totalAmount, 0),
        tasksDone: timelineTasks.filter(t => inRange(completionTime(t), b.from, b.to)).length,
        tasksOverdue: timelineTasks.filter(t => {
          const due = new Date(t.dueDate).getTime();
          return t.status !== 'DONE' && t.status !== 'CANCELLED' &&
            Number.isFinite(due) && due >= b.from && due < overdueCutoff;
        }).length,
      };
    });

    // ── Materials consumption inside the window
    const consumption = new Map<string, { ciment: number; acier: number; carrelage: number }>();
    movements.filter(mv => inRange(mv.createdAt, from, to) && ['OUT', 'DAMAGE', 'TRANSFER'].includes(mv.movementType)).forEach(mv => {
      const material = materialById.get(mv.materialId);
      if (!material) return;
      const bucket = materialBucket(material);
      if (!bucket) return;
      const key = mv.projectId ?? 'hors_projet';
      const project = projects.find(p => p.id === key);
      const label = project?.name.replace(/^.*[–-]\s*/, '') ?? (key === 'hors_projet' ? 'Non affecté' : key);
      const row = consumption.get(label) ?? { ciment: 0, acier: 0, carrelage: 0 };
      row[bucket] += mv.quantity;
      consumption.set(label, row);
    });

    const materialsByProject = Array.from(concentrationEntries(consumption));

    const kpis: ReportKpis = {
      projectsInScope: projects.length,
      budget: projects.reduce((s, p) => s + p.budget, 0),
      spent: projects.reduce((s, p) => s + p.spent, 0),
      avgProgress: projects.length ? Math.round(projects.reduce((s, p) => s + p.progress, 0) / projects.length) : 0,
      tasksInPeriod: rows.reduce((s, r) => s + r.tasks, 0),
      tasksDoneInPeriod: rows.reduce((s, r) => s + r.tasksDone, 0),
      tasksOverdueInPeriod: rows.reduce((s, r) => s + r.tasksOverdue, 0),
      incidentsInPeriod: incidents.filter(i => inRange(i.reportedAt, from, to)).length,
      criticalIncidentsInPeriod: incidents.filter(i => inRange(i.reportedAt, from, to) && (i.severity === 'critical' || i.severity === 'high')).length,
      ordersInPeriod: orders.filter(o => inRange(o.createdAt, from, to)).length,
      ordersValueInPeriod: orders.filter(o => inRange(o.createdAt, from, to)).reduce((s, o) => s + o.totalAmount, 0),
      ordersLateInPeriod: rows.reduce((s, r) => s + r.ordersLate, 0),
    };

    const statusDist = await this.getProjectStatusDistribution(projects.map(p => p.id));

    const incidentsByCategory: IncidentCategoryPoint[] = buckets.map(b => ({
      period: b.label,
      safety: incidents.filter(i => i.category === 'safety' && inRange(i.reportedAt, b.from, b.to)).length,
      equipment: incidents.filter(i => i.category === 'equipment' && inRange(i.reportedAt, b.from, b.to)).length,
      human: incidents.filter(i => i.category === 'human' && inRange(i.reportedAt, b.from, b.to)).length,
      environmental: incidents.filter(i => i.category === 'environmental' && inRange(i.reportedAt, b.from, b.to)).length,
      material: incidents.filter(i => i.category === 'material' && inRange(i.reportedAt, b.from, b.to)).length,
    }));

    const incidentsByProject = projects.map(p => ({
      project: p.name.replace(/^.*[–-]\s*/, ''),
      incidents: incidents.filter(i => i.projectId === p.id && inRange(i.reportedAt, from, to)).length,
      critical: incidents.filter(i =>
        i.projectId === p.id && inRange(i.reportedAt, from, to) && (i.severity === 'critical' || i.severity === 'high')).length,
    })).filter(r => r.incidents > 0);

    return {
      rows: rows.sort((a, b) => b.budget - a.budget),
      periods,
      granularity,
      statusDist,
      materialsByProject,
      incidentsByCategory,
      incidentsByProject,
      kpis,
    };
  },

  /** Incidents grouped by category and period, inside the selected window. */
  async getIncidentsByCategorySeries(from: string, to: string) {
    await sleep(250);
    const fromTs = new Date(from).getTime();
    const toTs = new Date(to).getTime();
    const [incidents, projects] = await Promise.all([
      incidentsMockService.list({ pageSize: 500 }).then(r => r.data),
      projectsMockService.getAll(),
    ]);
    const { buckets } = buildBuckets(fromTs, toTs);
    const rows = buckets.map(b => ({
      period: b.label,
      safety: incidents.filter(i => i.category === 'safety' && inRange(i.reportedAt, b.from, b.to)).length,
      equipment: incidents.filter(i => i.category === 'equipment' && inRange(i.reportedAt, b.from, b.to)).length,
      human: incidents.filter(i => i.category === 'human' && inRange(i.reportedAt, b.from, b.to)).length,
      environmental: incidents.filter(i => i.category === 'environmental' && inRange(i.reportedAt, b.from, b.to)).length,
      material: incidents.filter(i => i.category === 'material' && inRange(i.reportedAt, b.from, b.to)).length,
    }));
    const byProject = projects.map(p => ({
      project: p.name.replace(/^.*[–-]\s*/, ''),
      incidents: incidents.filter(i => i.projectId === p.id && inRange(i.reportedAt, fromTs, toTs)).length,
      critical: incidents.filter(i => i.projectId === p.id && inRange(i.reportedAt, fromTs, toTs) && (i.severity === 'critical' || i.severity === 'high')).length,
    })).filter(r => r.incidents > 0);
    return { rows, byProject };
  },

  /** Purchase orders + deliveries inside the window, for the procurement tab. */
  async getProcurementSeries(from: string, to: string) {
    await sleep(250);
    const fromTs = new Date(from).getTime();
    const toTs = new Date(to).getTime();
    const [orders, projects] = await Promise.all([
      procurementMockService.getAllPOs(),
      projectsMockService.getAll(),
    ]);
    const { buckets } = buildBuckets(fromTs, toTs);
    const rows = buckets.map(b => {
      const inBucket = orders.filter(o => inRange(o.createdAt, b.from, b.to));
      return {
        period: b.label,
        orders: inBucket.length,
        amount: inBucket.reduce((s, o) => s + o.totalAmount, 0),
        pending: inBucket.filter(o => o.status === 'PENDING_APPROVAL').length,
        delivered: inBucket.filter(o => o.status === 'DELIVERED').length,
      };
    });
    const bySupplier = supplierTotals(orders, fromTs, toTs);
    const byProject = projects.map(p => ({
      project: p.name.replace(/^.*[–-]\s*/, ''),
      amount: orders.filter(o => o.projectId === p.id && inRange(o.createdAt, fromTs, toTs)).reduce((s, o) => s + o.totalAmount, 0),
    })).filter(r => r.amount > 0);
    return { rows, bySupplier, byProject };
  },

  // ── Portal: client reports ────────────────────────────────
  async listClientReports(clientId: string): Promise<ClientProgressReport[]> {
    await sleep(300);
    const all = await ensureClientReports();
    return all
      .filter(r => r.clientId === clientId)
      .sort((a, b) => new Date(b.periodEnd).getTime() - new Date(a.periodEnd).getTime());
  },

  async registerReportDownload(reportId: string): Promise<ClientProgressReport | null> {
    await sleep(200);
    const all = await ensureClientReports();
    const idx = all.findIndex(r => r.id === reportId);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], downloads: all[idx].downloads + 1, lastDownloadedAt: new Date().toISOString() };
    storageSet(CLIENT_REPORT_KEY, all);
    return all[idx];
  },

  async reportCsv(reportId: string): Promise<string> {
    const all = await ensureClientReports();
    const report = all.find(r => r.id === reportId);
    if (!report) throw new Error('Rapport introuvable.');
    const [tasks, incidents] = await Promise.all([
      planningMockService.getAll(report.projectId),
      incidentsMockService.list({ projectId: report.projectId, pageSize: 200 }).then(r => r.data),
    ]);
    const lines = [
      'Champ,Valeur',
      csvLine(['Référence', report.reference]),
      csvLine(['Titre', report.title]),
      csvLine(['Projet', `${report.projectCode} - ${report.projectName}`]),
      csvLine(['Période', `${report.periodStart} → ${report.periodEnd}`]),
      csvLine(['Avancement %', report.progress]),
      csvLine(['Avancement attendu %', report.plannedProgress]),
      csvLine(['Budget DT', report.budget]),
      csvLine(['Dépensé DT', report.spent]),
      csvLine(['Statut', report.status === 'approved' ? 'Approuvé' : 'Soumis']),
      '',
      'Tache,Statut,Priorite,Echeance,Avancement %',
      ...tasks.map(t => csvLine([t.title, t.status, t.priority, t.dueDate, t.progress])),
      '',
      'Incident,Severite,Statut,Declaré le,Blessures',
      ...incidents.map(i => csvLine([i.title, i.severity, i.status, i.reportedAt, i.injuryCount])),
    ];
    return lines.join('\n');
  },

  // ── Portal: documents ─────────────────────────────────────
  async listPortalDocuments(clientId: string): Promise<PortalDocument[]> {
    await sleep(350);
    const docs = await ensureDocuments();
    return docs
      .filter(d => d.clientId === clientId)
      .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
  },

  documentCsv(docs: PortalDocument[]): string {
    return [
      csvLine(['Document', 'Dossier', 'Projet', 'Version', 'Taille (Octets)', 'Déposé le', 'Approuvé']),
      ...docs.map(d => csvLine([d.name, d.folder, d.projectName ?? '—', d.version, d.size, iso(new Date(d.uploadedAt)), d.approved ? 'oui' : 'non'])),
    ].join('\n');
  },

  // ── Saved reports ─────────────────────────────────────────
  async listSavedReports(): Promise<SavedReport[]> {
    await sleep(200);
    return storageGet<SavedReport[]>(SAVED_REPORT_KEY, [])
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async saveReport(payload: Omit<SavedReport, 'id' | 'createdAt'>): Promise<SavedReport> {
    await sleep(400);
    const saved: SavedReport = { ...payload, id: generateId('srep'), createdAt: new Date().toISOString() };
    storageSet(SAVED_REPORT_KEY, [saved, ...storageGet<SavedReport[]>(SAVED_REPORT_KEY, [])]);
    return saved;
  },

  async deleteSavedReport(id: string): Promise<void> {
    await sleep(300);
    storageSet(SAVED_REPORT_KEY, storageGet<SavedReport[]>(SAVED_REPORT_KEY, []).filter(r => r.id !== id));
  },

  /** Generic CSV export helper used by the export buttons. */
  toCsv(rows: ReportRow[], metrics: ReportMetric[], groupLabel: string): string {
    const header = csvLine(['Regroupement', 'Libellé', 'Détail', ...metrics.map(m => REPORT_METRIC_LABELS[m])]);
    const body = rows.map(r => csvLine([
      groupLabel,
      r.label,
      r.sublabel,
      ...metrics.map(m => r[m as keyof ReportRow] as string | number),
    ]));
    return [header, ...body].join('\n');
  },

  datasetJson(dataset: ReportDataset, meta: Record<string, string>): string {
    return JSON.stringify({
      generatedAt: new Date().toISOString(),
      engine: 'agrégations localStorage (démo)',
      meta,
      kpis: dataset.kpis,
      rows: dataset.rows,
      periods: dataset.periods,
      incidentsByCategory: dataset.incidentsByCategory,
      materialsByProject: dataset.materialsByProject,
      statusDistribution: dataset.statusDist,
    }, null, 2);
  },

  resetPortalArtefacts(): void {
    storageSet(DOC_KEY, []);
    storageSet(CLIENT_REPORT_KEY, []);
    storageSet(SAVED_REPORT_KEY, []);
  },
};

// ─── Internal helpers ─────────────────────────────────────────
function csvLine(cells: (string | number)[]): string {
  return cells.map(c => {
    const value = String(c ?? '');
    return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
  }).join(',');
}

function concentrationEntries(map: Map<string, { ciment: number; acier: number; carrelage: number }>) {
  return Array.from(map.entries())
    .filter(([, v]) => v.ciment > 0 || v.acier > 0 || v.carrelage > 0)
    .map(([project, v]) => ({
      project,
      ciment: Math.round(v.ciment),
      acier: Math.round(v.acier),
      carrelage: Math.round(v.carrelage),
    }))
    .sort((a, b) => (b.ciment + b.acier + b.carrelage) - (a.ciment + a.acier + a.carrelage))
    .slice(0, 8);
}

function supplierTotals(orders: PurchaseOrder[], from: number, to: number) {
  const map = new Map<string, { supplierId: string; orders: number; amount: number; late: number }>();
  orders.filter(o => inRange(o.createdAt, from, to)).forEach(o => {
    const late = o.actualDeliveryDate
      ? new Date(o.actualDeliveryDate).getTime() > new Date(o.expectedDeliveryDate).getTime()
      : false;
    const entry = map.get(o.supplierId) ?? { supplierId: o.supplierId, orders: 0, amount: 0, late: 0 };
    entry.orders += 1;
    entry.amount += o.totalAmount;
    entry.late += late ? 1 : 0;
    map.set(o.supplierId, entry);
  });
  return Array.from(map.values())
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 6)
    .map(e => ({ ...e, supplier: e.supplierId.replace('sup', 'FRS-') }));
}

export type { Client };
