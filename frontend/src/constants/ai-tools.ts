// ============================================================
// SmartSite AI – AI tool registry
// Every tool below is executed by the /tool-calling screen. `run`
// only reads demo data through the mock services: no real backend.
// ============================================================
import type {
  IncidentSeverity,
  IncidentStatus,
  MaterialCategory,
  Project,
  ProjectStatus,
  PurchaseOrderStatus,
  TaskStatus,
} from '@/types';
import { MOCK_CLIENTS } from '@/mocks/clients.mock';
import { MOCK_PROJECTS } from '@/mocks/projects.mock';
import { MOCK_SUPPLIERS } from '@/mocks/suppliers.mock';
import { MOCK_WAREHOUSES } from '@/mocks/warehouses.mock';
import { clientsMockService } from '@/services/mock/clients.mock-service';
import { incidentsMockService } from '@/services/mock/incidents.mock-service';
import { materialsMockService } from '@/services/mock/materials.mock-service';
import { planningMockService } from '@/services/mock/planning.mock-service';
import { procurementMockService } from '@/services/mock/procurement.mock-service';
import { projectsMockService } from '@/services/mock/projects.mock-service';
import { reportsMockService } from '@/services/mock/reports.mock-service';
import { suppliersMockService } from '@/services/mock/suppliers.mock-service';

export type ToolRisk = 'read' | 'write';

export interface ToolField {
  name: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'boolean';
  options?: Array<{ value: string; label: string }>;
  required?: boolean;
  placeholder?: string;
  help?: string;
  default?: string | number | boolean;
}

export interface ToolRunResult {
  summary: string;
  rowCount: number;
  columns: Array<{ key: string; label: string }>;
  rows: Array<Record<string, string | number>>;
  highlights?: Array<{ label: string; value: string; tone?: 'success' | 'warning' | 'destructive' }>;
}

export interface AiTool {
  name: string;
  label: string;
  description: string;
  icon: string;
  risk: ToolRisk;
  category: 'Chantiers' | 'Stock' | 'Planning' | 'QHSE' | 'Achats' | 'Analytique';
  fields: ToolField[];
  // Generic form payload: each tool normalises the values it consumes.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  run: (params: Record<string, any>) => Promise<ToolRunResult>;
}

type Highlight = NonNullable<ToolRunResult['highlights']>[number];

// ─── Labels ────────────────────────────────────────────────────
const PROJECT_LABEL: Record<ProjectStatus, string> = {
  planning: 'Planification',
  active: 'Actif',
  'on-track': 'En cours',
  'at-risk': 'À risque',
  delayed: 'En retard',
  completed: 'Terminé',
  archived: 'Archivé',
};

const TASK_LABEL: Record<TaskStatus, string> = {
  TODO: 'À faire',
  IN_PROGRESS: 'En cours',
  REVIEW: 'En revue',
  DONE: 'Terminé',
  BLOCKED: 'Bloqué',
  CANCELLED: 'Annulée',
};

const SEVERITY_LABEL: Record<IncidentSeverity, string> = {
  low: 'Faible',
  medium: 'Moyen',
  high: 'Élevé',
  critical: 'Critique',
};

const INCIDENT_LABEL: Record<IncidentStatus, string> = {
  open: 'Ouvert',
  investigating: 'Investigation',
  resolved: 'Résolu',
  closed: 'Clôturé',
};

const PO_LABEL: Record<PurchaseOrderStatus, string> = {
  DRAFT: 'Brouillon',
  PENDING_APPROVAL: 'En approbation',
  APPROVED: 'Approuvé',
  SENT: 'Envoyé',
  PARTIALLY_DELIVERED: 'Livraison partielle',
  DELIVERED: 'Livré',
  CANCELLED: 'Annulé',
};

const MATERIAL_CATEGORY_LABEL: Record<MaterialCategory, string> = {
  concrete: 'Béton',
  steel: 'Acier',
  wood: 'Bois',
  electrical: 'Électricité',
  plumbing: 'Plomberie',
  finishing: 'Finitions',
  equipment: 'Matériel',
  safety: 'Sécurité',
  chemicals: 'Chimie',
};

const YES_NO_OPTIONS = [{ value: 'true', label: 'Oui' }, { value: 'false', label: 'Non' }];

const optionsOf = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

// ─── Entity pickers (static demo catalogue) ────────────────────
const projectOptions = MOCK_PROJECTS
  .filter(p => p.status !== 'archived')
  .map(p => ({ value: p.id, label: `${p.code} · ${p.name}` }));

const clientOptions = MOCK_CLIENTS.map(c => ({ value: c.id, label: c.companyName }));

const supplierOptions = MOCK_SUPPLIERS.map(s => ({ value: s.id, label: s.name }));

const warehouseOptions = MOCK_WAREHOUSES.map(w => ({ value: w.id, label: w.name }));

const ALL_PROJECTS_OPTION = { value: '', label: 'Tous les chantiers' };
const ALL_CLIENTS_OPTION = { value: '', label: 'Tous les clients' };
const ALL_SUPPLIERS_OPTION = { value: '', label: 'Tous les fournisseurs' };
const ALL_WAREHOUSES_OPTION = { value: '', label: 'Tous les entrepôts' };

// ─── Param readers (tools must tolerate missing values) ────────
const text = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';

const optional = (value: unknown): string | undefined => text(value) || undefined;

const num = (value: unknown, fallback: number): number => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  const raw = typeof value === 'string' ? value.trim() : '';
  if (raw === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const flag = (value: unknown, fallback: boolean): boolean => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return value === 'true';
  return fallback;
};

// ─── Display helpers ───────────────────────────────────────────
const money = (value: number) => `${Math.round(value).toLocaleString('fr-FR')} DT`;
const percent = (value: number) => `${Math.round(value)} %`;
const dateOf = (value: string) => new Date(value).toLocaleDateString('fr-FR');

const expectedProgress = (project: Project, now = Date.now()): number => {
  if (project.status === 'completed' || project.status === 'archived') return 100;
  const start = new Date(project.startDate).getTime();
  const end = new Date(project.expectedEndDate).getTime();
  if (now <= start) return 0;
  if (now >= end) return 100;
  return Math.round(((now - start) / (end - start)) * 100);
};

const isOverdue = (dueDate: string, status: TaskStatus) =>
  status !== 'DONE' && status !== 'CANCELLED' && new Date(dueDate).getTime() < Date.now();

const stockLevel = (current: number, minimum: number): string => {
  if (current === 0) return 'Rupture';
  if (current <= minimum) return 'Critique';
  if (current <= minimum * 1.2) return 'Faible';
  return 'Correct';
};

const result = (
  summary: string,
  columns: ToolRunResult['columns'],
  rows: ToolRunResult['rows'],
  highlights?: Highlight[],
): ToolRunResult => ({ summary, rowCount: rows.length, columns, rows, highlights });

const failed = (label: string, error: unknown): ToolRunResult => {
  const reason = error instanceof Error ? error.message : 'service indisponible';
  return result(`« ${label} » n'a pas pu interroger les données de démonstration : ${reason}.`, [], []);
};

/** Wraps a tool so a thrown service error becomes an explicit empty result. */
const toGuardedTool = (tool: AiTool): AiTool => ({
  ...tool,
  run: async params => {
    try {
      return await tool.run(params);
    } catch (error) {
      return failed(tool.label, error);
    }
  },
});

// ─── Tool declarations ─────────────────────────────────────────
const TOOLS: AiTool[] = [
  {
    name: 'search_projects',
    label: 'Rechercher des chantiers',
    description: 'Filtre le portefeuille de chantiers par texte libre, statut et client.',
    icon: 'Search',
    risk: 'read',
    category: 'Chantiers',
    fields: [
      { name: 'search', label: 'Nom, code ou ville', type: 'text', placeholder: 'ex. Les Pins · PRJ-2024-001 · Sfax' },
      { name: 'status', label: 'Statut', type: 'select', options: [{ value: '', label: 'Tous les statuts' }, ...optionsOf(PROJECT_LABEL)], default: '' },
      { name: 'clientId', label: 'Client', type: 'select', options: [ALL_CLIENTS_OPTION, ...clientOptions], default: '' },
    ],
    run: async params => {
      const columns = [
        { key: 'code', label: 'Code' },
        { key: 'name', label: 'Chantier' },
        { key: 'client', label: 'Client' },
        { key: 'status', label: 'Statut' },
        { key: 'location', label: 'Zone' },
        { key: 'progress', label: 'Avancement' },
        { key: 'budget', label: 'Budget' },
      ];
      const [listed, clients] = await Promise.all([
        projectsMockService.list({
          search: text(params.search),
          status: optional(params.status),
          clientId: optional(params.clientId),
          pageSize: 25,
        }),
        clientsMockService.getAll(),
      ]);

      if (listed.data.length === 0) {
        return result('Aucun chantier ne correspond à ces critères de recherche.', columns, [], [
          { label: 'Suggestion', value: 'Retirez un filtre ou élargissez le texte recherché', tone: 'warning' },
        ]);
      }

      const clientName = new Map(clients.map(c => [c.id, c.companyName]));
      const rows = listed.data.map(p => ({
        code: p.code,
        name: p.name,
        client: clientName.get(p.clientId) ?? '—',
        status: PROJECT_LABEL[p.status],
        location: p.location,
        progress: percent(p.progress),
        budget: money(p.budget),
      }));
      const atRisk = listed.data.filter(p => p.status === 'at-risk').length;
      const delayed = listed.data.filter(p => p.status === 'delayed').length;

      return result(
        `${listed.total} chantier(s) correspondent à la requête — ${money(listed.data.reduce((s, p) => s + p.budget, 0))} de budget cumulé.`,
        columns,
        rows,
        [
          { label: 'À risque', value: String(atRisk), tone: atRisk > 0 ? 'warning' : 'success' },
          { label: 'En retard', value: String(delayed), tone: delayed > 0 ? 'destructive' : 'success' },
          { label: 'Avancement moyen', value: percent(listed.data.reduce((s, p) => s + p.progress, 0) / listed.data.length) },
        ],
      );
    },
  },
  {
    name: 'get_project_status',
    label: 'Consulter la fiche d\'un chantier',
    description: 'Synthétise statut, avancement, tâches et incidents d\'un chantier donné.',
    icon: 'Building2',
    risk: 'read',
    category: 'Chantiers',
    fields: [
      { name: 'projectId', label: 'Chantier', type: 'select', options: projectOptions, required: true, default: projectOptions[0].value },
      { name: 'includeFinancials', label: 'Inclure les indicateurs financiers', type: 'boolean', options: YES_NO_OPTIONS, default: true },
    ],
    run: async params => {
      const projects = await projectsMockService.getAll();
      const project = projects.find(p => p.id === text(params.projectId)) ?? projects[0];
      if (!project) {
        return result('Aucun chantier disponible dans les données de démonstration.', [], []);
      }

      const [client, taskStats, incidents] = await Promise.all([
        clientsMockService.getById(project.clientId),
        planningMockService.getStats(project.id),
        incidentsMockService.list({ projectId: project.id, pageSize: 50 }),
      ]);

      const rows: ToolRunResult['rows'] = [
        { indicator: 'Client', value: client?.companyName ?? '—' },
        { indicator: 'Statut', value: PROJECT_LABEL[project.status] },
        { indicator: 'Localisation', value: project.location },
        { indicator: 'Début des travaux', value: dateOf(project.startDate) },
        { indicator: 'Fin contractuelle', value: dateOf(project.expectedEndDate) },
        { indicator: 'Avancement réel', value: percent(project.progress) },
        { indicator: 'Avancement théorique', value: percent(expectedProgress(project)) },
        { indicator: 'Tâches', value: `${taskStats.total} (${taskStats.overdue} en retard, ${taskStats.blocked} bloquées)` },
        { indicator: 'Incidents ouverts', value: incidents.data.filter(i => i.status === 'open' || i.status === 'investigating').length },
        { indicator: 'Score de risque IA', value: `${project.aiRiskScore}/100` },
      ];

      if (flag(params.includeFinancials, true)) {
        rows.splice(7, 0,
          { indicator: 'Budget autorisé', value: money(project.budget) },
          { indicator: 'Engagé', value: money(project.spent) },
          { indicator: 'Consommation budgétaire', value: percent((project.spent / project.budget) * 100) },
        );
      }

      const gap = expectedProgress(project) - project.progress;
      const tone: Highlight['tone'] = project.status === 'delayed' ? 'destructive' : project.status === 'at-risk' ? 'warning' : 'success';

      return result(
        `${project.code} — ${project.name} est ${PROJECT_LABEL[project.status].toLowerCase()} à ${percent(project.progress)} d'avancement.`,
        [{ key: 'indicator', label: 'Indicateur' }, { key: 'value', label: 'Valeur' }],
        rows,
        [
          { label: 'Statut', value: PROJECT_LABEL[project.status], tone },
          { label: 'Écart vs planning', value: `${gap > 0 ? '+' : ''}${gap} pts`, tone: gap > 10 ? 'destructive' : gap > 0 ? 'warning' : 'success' },
          { label: 'Tâches en retard', value: String(taskStats.overdue), tone: taskStats.overdue > 0 ? 'warning' : 'success' },
        ],
      );
    },
  },
  {
    name: 'check_material_stock',
    label: 'Contrôler les stocks matériaux',
    description: 'Liste les matériaux sous le seuil de réapprovisionnement, par catégorie ou entrepôt.',
    icon: 'Package',
    risk: 'read',
    category: 'Stock',
    fields: [
      { name: 'search', label: 'Matériau ou code', type: 'text', placeholder: 'ex. acier, MAT-ACI-002' },
      { name: 'category', label: 'Catégorie', type: 'select', options: [{ value: '', label: 'Toutes les catégories' }, ...optionsOf(MATERIAL_CATEGORY_LABEL)], default: '' },
      { name: 'warehouseId', label: 'Entrepôt', type: 'select', options: [ALL_WAREHOUSES_OPTION, ...warehouseOptions], default: '' },
      { name: 'lowStockOnly', label: 'Alertes de seuil uniquement', type: 'boolean', options: YES_NO_OPTIONS, default: true, help: 'Conserve les matériaux proches ou sous leur stock minimum.' },
    ],
    run: async params => {
      const columns = [
        { key: 'code', label: 'Code' },
        { key: 'name', label: 'Matériau' },
        { key: 'stock', label: 'Stock actuel' },
        { key: 'minimum', label: 'Seuil bas' },
        { key: 'level', label: 'Niveau' },
        { key: 'supplier', label: 'Fournisseur' },
        { key: 'value', label: 'Valeur stock' },
      ];
      const [listed, suppliers] = await Promise.all([
        materialsMockService.list({
          search: text(params.search),
          category: optional(params.category),
          warehouseId: optional(params.warehouseId),
          lowStock: flag(params.lowStockOnly, true),
          pageSize: 30,
        }),
        suppliersMockService.getAll(),
      ]);

      if (listed.data.length === 0) {
        return result('Aucun matériau ne déclenche d\'alerte de stock pour ces paramètres.', columns, [], [
          { label: 'Stock', value: 'Aucune alerte', tone: 'success' },
        ]);
      }

      const supplierName = new Map(suppliers.map(s => [s.id, s.name]));
      const rows = listed.data.map(m => ({
        code: m.code,
        name: m.name,
        stock: `${m.currentStock.toLocaleString('fr-FR')} ${m.unit}`,
        minimum: `${m.minimumStock.toLocaleString('fr-FR')} ${m.unit}`,
        level: stockLevel(m.currentStock, m.minimumStock),
        supplier: supplierName.get(m.supplierId) ?? '—',
        value: money(m.currentStock * m.unitPrice),
      }));
      const outOfStock = listed.data.filter(m => m.currentStock === 0).length;
      const critical = listed.data.filter(m => m.currentStock > 0 && m.currentStock <= m.minimumStock).length;

      return result(
        `${listed.total} matériau(x) à surveiller — ${money(listed.data.reduce((s, m) => s + m.currentStock * m.unitPrice, 0))} immobilisés dans les dépôts concernés.`,
        columns,
        rows,
        [
          { label: 'Ruptures', value: String(outOfStock), tone: outOfStock > 0 ? 'destructive' : 'success' },
          { label: 'Sous le seuil', value: String(critical), tone: critical > 0 ? 'warning' : 'success' },
          { label: 'Catégorie dominante', value: MATERIAL_CATEGORY_LABEL[listed.data[0].category] },
        ],
      );
    },
  },
  {
    name: 'list_open_incidents',
    label: 'Lister les incidents ouverts',
    description: 'Retourne les incidents QHSE non clôturés, filtrables par chantier et gravité.',
    icon: 'ShieldAlert',
    risk: 'read',
    category: 'QHSE',
    fields: [
      { name: 'projectId', label: 'Chantier', type: 'select', options: [ALL_PROJECTS_OPTION, ...projectOptions], default: '' },
      { name: 'severity', label: 'Gravité', type: 'select', options: [{ value: '', label: 'Toutes gravités' }, ...optionsOf(SEVERITY_LABEL)], default: '' },
      { name: 'includeInvestigating', label: 'Inclure les investigations', type: 'boolean', options: YES_NO_OPTIONS, default: true },
    ],
    run: async params => {
      const columns = [
        { key: 'reference', label: 'Référence' },
        { key: 'title', label: 'Incident' },
        { key: 'project', label: 'Chantier' },
        { key: 'severity', label: 'Gravité' },
        { key: 'status', label: 'Statut' },
        { key: 'location', label: 'Lieu' },
        { key: 'reportedAt', label: 'Déclaré le' },
      ];
      const [listed, projects] = await Promise.all([
        incidentsMockService.list({
          projectId: optional(params.projectId),
          severity: optional(params.severity),
          pageSize: 50,
        }),
        projectsMockService.getAll(),
      ]);
      const includeInvestigating = flag(params.includeInvestigating, true);
      const projectCode = new Map(projects.map(p => [p.id, p.code]));
      const incidents = listed.data.filter(i =>
        i.status === 'open' || (includeInvestigating && i.status === 'investigating'));

      if (incidents.length === 0) {
        return result('Aucun incident ouvert : le périmètre contrôlé est neutre.', columns, [], [
          { label: 'Sécurité', value: 'Aucun incident actif', tone: 'success' },
        ]);
      }

      const rows = incidents.map(i => ({
        reference: i.reference,
        title: i.title,
        project: projectCode.get(i.projectId) ?? '—',
        severity: SEVERITY_LABEL[i.severity],
        status: INCIDENT_LABEL[i.status],
        location: i.location,
        reportedAt: dateOf(i.reportedAt),
      }));
      const criticalCount = incidents.filter(i => i.severity === 'critical').length;
      const injuries = incidents.reduce((s, i) => s + i.injuryCount, 0);
      const damages = incidents.reduce((s, i) => s + (i.damageEstimate ?? 0), 0);

      return result(
        `${incidents.length} incident(s) encore ouverts sur ${listed.total} déclarés toutes périodes confondues.`,
        columns,
        rows,
        [
          { label: 'Gravité critique', value: String(criticalCount), tone: criticalCount > 0 ? 'destructive' : 'success' },
          { label: 'Blessures', value: String(injuries), tone: injuries > 0 ? 'destructive' : 'success' },
          { label: 'Dommages estimés', value: money(damages), tone: damages > 0 ? 'warning' : 'success' },
        ],
      );
    },
  },
  {
    name: 'project_delay_risk',
    label: 'Évaluer le risque de retard',
    description: 'Compare l\'avancement réel à l\'avancement théorique et croise avec les tâches en retard.',
    icon: 'CalendarDays',
    risk: 'read',
    category: 'Planning',
    fields: [
      { name: 'threshold', label: 'Écart minimal à signaler (%)', type: 'number', default: 5, help: 'Points d\'avancement sous la trajectoire contractuelle.' },
      { name: 'minRiskScore', label: 'Score de risque minimal', type: 'number', default: 0, help: 'Score IA de 0 à 100.' },
    ],
    run: async params => {
      const columns = [
        { key: 'project', label: 'Chantier' },
        { key: 'deadline', label: 'Fin prévue' },
        { key: 'expected', label: 'Avancement attendu' },
        { key: 'actual', label: 'Avancement réel' },
        { key: 'gap', label: 'Écart (pts)' },
        { key: 'lateTasks', label: 'Tâches en retard' },
        { key: 'risk', label: 'Score de risque' },
      ];
      const threshold = num(params.threshold, 5);
      const minRiskScore = num(params.minRiskScore, 0);
      const [projects, tasks] = await Promise.all([
        projectsMockService.getAll(),
        planningMockService.getAll(),
      ]);

      const lateByProject = new Map<string, number>();
      tasks.forEach(t => {
        if (isOverdue(t.dueDate, t.status)) lateByProject.set(t.projectId, (lateByProject.get(t.projectId) ?? 0) + 1);
      });

      const flagged = projects
        .filter(p => p.status !== 'completed' && p.status !== 'archived')
        .map(p => {
          const gap = expectedProgress(p) - p.progress;
          return { project: p, gap, late: lateByProject.get(p.id) ?? 0 };
        })
        .filter(entry => entry.gap >= threshold && entry.project.aiRiskScore >= minRiskScore)
        .sort((a, b) => b.gap - a.gap);

      if (flagged.length === 0) {
        return result(`Aucun chantier ne dépasse un retard de ${threshold} points d'avancement.`, columns, [], [
          { label: 'Trajectoire', value: 'Portefeuille dans les temps', tone: 'success' },
        ]);
      }

      const rows = flagged.map(({ project, gap, late }) => ({
        project: `${project.code} · ${project.name}`,
        deadline: dateOf(project.expectedEndDate),
        expected: percent(expectedProgress(project)),
        actual: percent(project.progress),
        gap,
        lateTasks: late,
        risk: `${project.aiRiskScore}/100`,
      }));
      const worst = flagged[0];

      return result(
        `${flagged.length} chantier(s) en décalage d'avancement supérieur ou égal à ${threshold} points.`,
        columns,
        rows,
        [
          { label: 'Cas le plus critique', value: `${worst.project.code} (-${worst.gap} pts)`, tone: 'destructive' },
          { label: 'Retard moyen', value: `${Math.round(flagged.reduce((s, e) => s + e.gap, 0) / flagged.length)} pts`, tone: 'warning' },
          { label: 'Budget exposé', value: money(flagged.reduce((s, e) => s + e.project.budget, 0)) },
        ],
      );
    },
  },
  {
    name: 'list_tasks_by_status',
    label: 'Lister les tâches par statut',
    description: 'Planning des tâches filtré par statut, chantier et priorité.',
    icon: 'ClipboardList',
    risk: 'read',
    category: 'Planning',
    fields: [
      { name: 'status', label: 'Statut', type: 'select', options: optionsOf(TASK_LABEL), default: 'IN_PROGRESS' },
      { name: 'projectId', label: 'Chantier', type: 'select', options: [ALL_PROJECTS_OPTION, ...projectOptions], default: '' },
      { name: 'priority', label: 'Priorité', type: 'select', options: [{ value: '', label: 'Toutes priorités' }, { value: 'LOW', label: 'Basse' }, { value: 'MEDIUM', label: 'Moyenne' }, { value: 'HIGH', label: 'Haute' }, { value: 'CRITICAL', label: 'Critique' }], default: '' },
    ],
    run: async params => {
      const columns = [
        { key: 'title', label: 'Tâche' },
        { key: 'project', label: 'Chantier' },
        { key: 'status', label: 'Statut' },
        { key: 'priority', label: 'Priorité' },
        { key: 'dueDate', label: 'Échéance' },
        { key: 'progress', label: 'Avancement' },
        { key: 'overdue', label: 'En retard' },
      ];
      const [listed, projects] = await Promise.all([
        planningMockService.list({
          status: optional(params.status),
          projectId: optional(params.projectId),
          priority: optional(params.priority),
          pageSize: 30,
        }),
        projectsMockService.getAll(),
      ]);

      if (listed.data.length === 0) {
        return result('Aucune tâche ne correspond à ce filtre de statut.', columns, [], [
          { label: 'Planning', value: 'Aucune tâche sélectionnée', tone: 'success' },
        ]);
      }

      const projectCode = new Map(projects.map(p => [p.id, p.code]));
      const rows = listed.data.map(t => ({
        title: t.title,
        project: projectCode.get(t.projectId) ?? '—',
        status: TASK_LABEL[t.status],
        priority: t.priority,
        dueDate: dateOf(t.dueDate),
        progress: percent(t.progress),
        overdue: isOverdue(t.dueDate, t.status) ? 'Oui' : 'Non',
      }));
      const late = listed.data.filter(t => isOverdue(t.dueDate, t.status)).length;
      const blocked = listed.data.filter(t => t.status === 'BLOCKED').length;

      return result(
        `${listed.total} tâche(s) au statut ${TASK_LABEL[(optional(params.status) ?? 'IN_PROGRESS') as TaskStatus]} — ${listed.data.length} affichée(s).`,
        columns,
        rows,
        [
          { label: 'En retard', value: String(late), tone: late > 0 ? 'destructive' : 'success' },
          { label: 'Bloquées', value: String(blocked), tone: blocked > 0 ? 'warning' : 'success' },
          { label: 'Avancement moyen', value: percent(listed.data.reduce((s, t) => s + t.progress, 0) / listed.data.length) },
        ],
      );
    },
  },
  {
    name: 'purchase_order_summary',
    label: 'Synthétiser les bons de commande',
    description: 'Agrège les achats par statut, fournisseur ou chantier avec montants engagés.',
    icon: 'ShoppingCart',
    risk: 'read',
    category: 'Achats',
    fields: [
      { name: 'groupBy', label: 'Agrégation', type: 'select', options: [{ value: 'status', label: 'Par statut' }, { value: 'supplier', label: 'Par fournisseur' }, { value: 'project', label: 'Par chantier' }], default: 'status' },
      { name: 'status', label: 'Statut de commande', type: 'select', options: [{ value: '', label: 'Tous les statuts' }, ...optionsOf(PO_LABEL)], default: '' },
      { name: 'supplierId', label: 'Fournisseur', type: 'select', options: [ALL_SUPPLIERS_OPTION, ...supplierOptions], default: '' },
    ],
    run: async params => {
      const groupBy = optional(params.groupBy) ?? 'status';
      const groupLabel = groupBy === 'supplier' ? 'Fournisseur' : groupBy === 'project' ? 'Chantier' : 'Statut';
      const columns = [
        { key: 'group', label: groupLabel },
        { key: 'orders', label: 'Commandes' },
        { key: 'amount', label: 'Montant TTC' },
        { key: 'pending', label: 'En attente' },
        { key: 'delivered', label: 'Livrées' },
      ];
      const [orders, suppliers, projects] = await Promise.all([
        procurementMockService.getAllPOs(),
        suppliersMockService.getAll(),
        projectsMockService.getAll(),
      ]);
      const supplierName = new Map(suppliers.map(s => [s.id, s.name.split('–')[0].trim()]));
      const projectCode = new Map(projects.map(p => [p.id, p.code]));

      const selected = optional(params.status);
      const supplierFilter = optional(params.supplierId);
      const filtered = orders.filter(po =>
        (!selected || po.status === selected) && (!supplierFilter || po.supplierId === supplierFilter));

      if (filtered.length === 0) {
        return result('Aucun bon de commande ne correspond à ces filtres d\'achat.', columns, [], [
          { label: 'Achats', value: '0 commande analysée', tone: 'warning' },
        ]);
      }

      const keyOf = (po: (typeof filtered)[number]): string =>
        groupBy === 'supplier'
          ? supplierName.get(po.supplierId) ?? 'Fournisseur inconnu'
          : groupBy === 'project'
            ? projectCode.get(po.projectId ?? '') ?? 'Sans chantier'
            : PO_LABEL[po.status];

      const groups = new Map<string, { orders: number; amount: number; pending: number; delivered: number }>();
      filtered.forEach(po => {
        const key = keyOf(po);
        const current = groups.get(key) ?? { orders: 0, amount: 0, pending: 0, delivered: 0 };
        groups.set(key, {
          orders: current.orders + 1,
          amount: current.amount + po.totalAmount,
          pending: current.pending + (po.status === 'PENDING_APPROVAL' ? 1 : 0),
          delivered: current.delivered + (po.status === 'DELIVERED' ? 1 : 0),
        });
      });

      const rows = Array.from(groups.entries())
        .sort((a, b) => b[1].amount - a[1].amount)
        .map(([group, agg]) => ({
          group,
          orders: agg.orders,
          amount: money(agg.amount),
          pending: agg.pending,
          delivered: agg.delivered,
        }));
      const pendingTotal = filtered.filter(po => po.status === 'PENDING_APPROVAL').length;
      const cancelled = filtered.filter(po => po.status === 'CANCELLED').length;

      return result(
        `${filtered.length} bon(s) de commande agrégés par ${groupLabel.toLowerCase()} — ${money(filtered.reduce((s, po) => s + po.totalAmount, 0))} engagés.`,
        columns,
        rows,
        [
          { label: 'En attente d\'approbation', value: String(pendingTotal), tone: pendingTotal > 0 ? 'warning' : 'success' },
          { label: 'Lignes livrées', value: String(filtered.filter(po => po.status === 'DELIVERED').length), tone: 'success' },
          { label: 'Annulées', value: String(cancelled), tone: cancelled > 0 ? 'destructive' : 'success' },
        ],
      );
    },
  },
  {
    name: 'budget_consumption',
    label: 'Analyser la consommation budgétaire',
    description: 'Croise budget autorisé, dépenses engagées et avancement réel de chaque chantier.',
    icon: 'TrendingUp',
    risk: 'read',
    category: 'Analytique',
    fields: [
      { name: 'minRate', label: 'Consommation minimale (%)', type: 'number', default: 0 },
      { name: 'onlyAlerts', label: 'Dépassements uniquement', type: 'boolean', options: YES_NO_OPTIONS, default: false, help: 'Ne conserve les chantiers dont la dépense avance plus vite que l\'ouvrage.' },
    ],
    run: async params => {
      const columns = [
        { key: 'project', label: 'Chantier' },
        { key: 'budget', label: 'Budget' },
        { key: 'spent', label: 'Engagé' },
        { key: 'rate', label: 'Consommation' },
        { key: 'progress', label: 'Avancement' },
        { key: 'gap', label: 'Écart (pts)' },
        { key: 'remaining', label: 'Reste' },
      ];
      const minRate = num(params.minRate, 0);
      const [projects, monthlyCost] = await Promise.all([
        projectsMockService.getAll(),
        reportsMockService.getMonthlyCostData(),
      ]);

      const enriched = projects
        .filter(p => p.status !== 'archived')
        .map(p => {
          const rate = (p.spent / p.budget) * 100;
          return { project: p, rate, gap: Math.round(rate - p.progress) };
        })
        .filter(entry => entry.rate >= minRate)
        .filter(entry => !flag(params.onlyAlerts, false) || entry.gap > 10 || entry.rate >= 100)
        .sort((a, b) => b.rate - a.rate);

      if (enriched.length === 0) {
        return result('Aucun chantier ne atteint le seuil de consommation demandé.', columns, [], [
          { label: 'Budget', value: 'Aucun dépassement', tone: 'success' },
        ]);
      }

      const rows = enriched.map(({ project, rate, gap }) => ({
        project: `${project.code} · ${project.name}`,
        budget: money(project.budget),
        spent: money(project.spent),
        rate: percent(rate),
        progress: percent(project.progress),
        gap,
        remaining: money(Math.max(0, project.budget - project.spent)),
      }));
      const alerts = enriched.filter(entry => entry.gap > 10 || entry.rate >= 100);
      const lastMonth = monthlyCost[monthlyCost.length - 1];

      return result(
        `${enriched.length} chantier(s) analysés — ${money(enriched.reduce((s, e) => s + e.project.spent, 0))} engagés sur ${money(enriched.reduce((s, e) => s + e.project.budget, 0))} autorisés.`,
        columns,
        rows,
        [
          { label: 'Alertes budgétaires', value: String(alerts.length), tone: alerts.length > 0 ? 'destructive' : 'success' },
          { label: 'Reste disponible', value: money(enriched.reduce((s, e) => s + Math.max(0, e.project.budget - e.project.spent), 0)), tone: 'success' },
          {
            label: `Dépenses ${lastMonth.month}`,
            value: `${lastMonth.actual} M / ${lastMonth.budget} M DT`,
            tone: lastMonth.actual > lastMonth.budget ? 'warning' : 'success',
          },
        ],
      );
    },
  },
  {
    name: 'warehouse_occupancy',
    label: 'Occupation des entrepôts',
    description: 'Calcule le taux d\'occupation des dépôts et recense les matériaux qui y sont stockés.',
    icon: 'Warehouse',
    risk: 'read',
    category: 'Stock',
    fields: [
      { name: 'minOccupancy', label: 'Occupation minimale (%)', type: 'number', default: 0 },
      { name: 'warehouseId', label: 'Entrepôt', type: 'select', options: [ALL_WAREHOUSES_OPTION, ...warehouseOptions], default: '' },
    ],
    run: async params => {
      const columns = [
        { key: 'name', label: 'Entrepôt' },
        { key: 'location', label: 'Localisation' },
        { key: 'capacity', label: 'Capacité' },
        { key: 'usage', label: 'Occupé' },
        { key: 'rate', label: 'Taux' },
        { key: 'state', label: 'État' },
        { key: 'materials', label: 'Matériaux stockés' },
      ];
      const minOccupancy = num(params.minOccupancy, 0);
      const warehouseFilter = optional(params.warehouseId);
      const [materials, projects] = await Promise.all([
        materialsMockService.list({ pageSize: 100 }),
        projectsMockService.getAll(),
      ]);

      const countByWarehouse = new Map<string, number>();
      materials.data.forEach(m => countByWarehouse.set(m.warehouseId, (countByWarehouse.get(m.warehouseId) ?? 0) + 1));
      const projectLabel = new Map(projects.map(p => [p.id, p.code]));

      const warehouses = MOCK_WAREHOUSES
        .filter(w => !warehouseFilter || w.id === warehouseFilter)
        .map(w => {
          const rate = w.capacity === 0 ? 0 : Math.round((w.currentUsage / w.capacity) * 100);
          return { warehouse: w, rate, label: w.status === 'full' || rate >= 90 ? 'Saturé' : rate >= 75 ? 'Élevé' : 'Normal' };
        })
        .filter(entry => entry.rate >= minOccupancy)
        .sort((a, b) => b.rate - a.rate);

      if (warehouses.length === 0) {
        return result('Aucun entrepôt au-dessus du seuil d\'occupation demandé.', columns, [], [
          { label: 'Place disponible', value: 'Tous les dépôts sont disponibles', tone: 'success' },
        ]);
      }

      const rows = warehouses.map(({ warehouse, rate, label }) => ({
        name: `${warehouse.name}${warehouse.projectId ? ` (${projectLabel.get(warehouse.projectId) ?? 'chantier'})` : ''}`,
        location: warehouse.location,
        capacity: warehouse.capacity.toLocaleString('fr-FR'),
        usage: warehouse.currentUsage.toLocaleString('fr-FR'),
        rate: percent(rate),
        state: label,
        materials: countByWarehouse.get(warehouse.id) ?? 0,
      }));
      const saturated = warehouses.filter(entry => entry.label !== 'Normal').length;
      const freeCapacity = warehouses.reduce((s, e) => s + Math.max(0, e.warehouse.capacity - e.warehouse.currentUsage), 0);

      return result(
        `${warehouses.length} entrepôt(s) analysés — ${freeCapacity.toLocaleString('fr-FR')} unités de capacité encore disponibles.`,
        columns,
        rows,
        [
          { label: 'Dépôts sous tension', value: String(saturated), tone: saturated > 0 ? 'warning' : 'success' },
          { label: 'Capacité libre', value: freeCapacity.toLocaleString('fr-FR') },
        ],
      );
    },
  },
  {
    name: 'generate_risk_report',
    label: 'Générer un rapport de risque',
    description: 'Compile retards, stocks, incidents et budget en un rapport d\'alerte horodaté.',
    icon: 'FileBarChart',
    risk: 'write',
    category: 'Analytique',
    fields: [
      { name: 'scope', label: 'Périmètre', type: 'select', options: [{ value: 'portfolio', label: 'Portefeuille complet' }, { value: 'project', label: 'Chantier précis' }], default: 'portfolio' },
      { name: 'projectId', label: 'Chantier', type: 'select', options: projectOptions, default: projectOptions[0].value, help: 'Utilisé uniquement si le périmètre est « chantier précis ».' },
      { name: 'notify', label: 'Notifier les responsables', type: 'boolean', options: YES_NO_OPTIONS, default: false, help: 'Simulée : aucun email n\'est envoyé en démonstration.' },
    ],
    run: async params => {
      const columns = [
        { key: 'domain', label: 'Domaine' },
        { key: 'finding', label: 'Constat' },
        { key: 'level', label: 'Niveau' },
        { key: 'action', label: 'Action recommandée' },
      ];
      const isProjectScope = optional(params.scope) === 'project';
      const projectId = text(params.projectId);
      const [stats, projects, lowStock, incidents, tasks] = await Promise.all([
        reportsMockService.getDashboardStats(),
        projectsMockService.getAll(),
        materialsMockService.list({ lowStock: true, pageSize: 50 }),
        incidentsMockService.list({ projectId: isProjectScope ? projectId : undefined, pageSize: 50 }),
        planningMockService.getStats(isProjectScope ? projectId : undefined),
      ]);

      const perimeter = isProjectScope
        ? projects.filter(p => p.id === projectId)
        : projects.filter(p => p.status !== 'archived' && p.status !== 'completed');

      if (perimeter.length === 0) {
        return result('Aucun chantier dans ce périmètre : le rapport de risque est vide.', columns, [], [
          { label: 'Rapport', value: 'Périmètre sans chantier actif', tone: 'warning' },
        ]);
      }

      const delayedCount = perimeter.filter(p => p.status === 'delayed').length;
      const atRiskCount = perimeter.filter(p => p.status === 'at-risk').length;
      const openIncidents = incidents.data.filter(i => i.status === 'open' || i.status === 'investigating');
      const overBudget = perimeter.filter(p => (p.spent / p.budget) * 100 - p.progress > 10).length;
      const avgRisk = Math.round(perimeter.reduce((s, p) => s + p.aiRiskScore, 0) / perimeter.length);

      const rows: ToolRunResult['rows'] = [
        {
          domain: 'Planning',
          finding: `${delayedCount} chantier(s) en retard, ${atRiskCount} à risque, ${tasks.overdue} tâche(s) au-delà de l'échéance`,
          level: delayedCount + tasks.overdue > 3 ? 'Élevé' : delayedCount + tasks.overdue > 0 ? 'Moyen' : 'Faible',
          action: 'Replanifier les chemins critiques et arbitrer les ressources',
        },
        {
          domain: 'Stock',
          finding: `${lowStock.total} référence(s) sous le seuil de réapprovisionnement`,
          level: lowStock.total > 4 ? 'Élevé' : lowStock.total > 0 ? 'Moyen' : 'Faible',
          action: 'Lancer les commandes auprès des fournisseurs référencés',
        },
        {
          domain: 'QHSE',
          finding: `${openIncidents.length} incident(s) ouvert(s), ${openIncidents.reduce((s, i) => s + i.injuryCount, 0)} blessure(s)`,
          level: openIncidents.some(i => i.severity === 'critical') ? 'Élevé' : openIncidents.length > 0 ? 'Moyen' : 'Faible',
          action: 'Vérifier les actions correctives en attente de clôture',
        },
        {
          domain: 'Budget',
          finding: `${overBudget} chantier(s) dont la dépense devance l'avancement, ${money(stats.projStats.totalSpent)} engagés`,
          level: overBudget > 1 ? 'Élevé' : overBudget === 1 ? 'Moyen' : 'Faible',
          action: 'Bloquer les engagements hors avenant validé',
        },
      ];

      const highLevel = rows.filter(r => r.level === 'Élevé').length;
      const notify = flag(params.notify, false);

      return result(
        `Rapport de risque simulé sur ${perimeter.length} chantier(s) : ${highLevel} domaine(s) en niveau élevé, score moyen ${avgRisk}/100.`,
        columns,
        rows,
        [
          { label: 'Niveau global', value: highLevel >= 2 ? 'Critique' : highLevel === 1 ? 'À surveiller' : 'Maîtrisé', tone: highLevel >= 2 ? 'destructive' : highLevel === 1 ? 'warning' : 'success' },
          { label: 'Destinataires', value: notify ? 'Responsables notifieront (simulé)' : 'Notification désactivée', tone: notify ? 'warning' : 'success' },
          { label: 'Portefeuille', value: `${stats.projStats.total} chantiers, ${stats.incStats.open} incidents ouverts` },
        ],
      );
    },
  },
];

export const AI_TOOLS: AiTool[] = TOOLS.map(toGuardedTool);

export const TOOL_CATEGORIES: Array<AiTool['category']> = [
  'Chantiers',
  'Stock',
  'Planning',
  'QHSE',
  'Achats',
  'Analytique',
];

export function getTool(name: string): AiTool | undefined {
  return AI_TOOLS.find(tool => tool.name === name);
}
