// ============================================================
// SmartSite AI – Registre d'outils (10 outils exacts)
// Chaque outil lit/écrit le jeu de démonstration via les services
// mock. Durées, validations et permissions sont déterministes.
// ============================================================
import type {
  IncidentCategory, IncidentSeverity, Permission, User,
} from '@/types';
import { MOCK_MATERIALS } from '@/mocks/materials.mock';
import { MOCK_PROJECTS } from '@/mocks/projects.mock';
import { MOCK_SUPPLIERS } from '@/mocks/suppliers.mock';
import { MOCK_TASKS } from '@/mocks/tasks.mock';
import { MOCK_USERS } from '@/mocks/users.mock';
import { auditMockService } from '@/services/mock/audit.mock-service';
import { clientsMockService } from '@/services/mock/clients.mock-service';
import { currentUser } from '@/services/mock/current-user';
import { incidentsMockService } from '@/services/mock/incidents.mock-service';
import { materialsMockService, availableStock } from '@/services/mock/materials.mock-service';
import { notificationsMockService } from '@/services/mock/notifications.mock-service';
import { planningMockService } from '@/services/mock/planning.mock-service';
import { procurementMockService } from '@/services/mock/procurement.mock-service';
import { projectsMockService } from '@/services/mock/projects.mock-service';
import { reportsMockService, type ReportMetric } from '@/services/mock/reports.mock-service';
import { sleep } from '@/services/mock/storage.service';
import { suppliersMockService } from '@/services/mock/suppliers.mock-service';

export type ToolRisk = 'read' | 'write';
export type ParamValue = string | number | boolean;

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

export interface ToolRunContext {
  user?: User | null;
  permissions: Permission[];
}

export interface AiTool {
  name: string;
  label: string;
  description: string;
  icon: string;
  risk: ToolRisk;
  category: 'Chantiers' | 'Stock' | 'Planning' | 'QHSE' | 'Achats' | 'Analytique';
  fields: ToolField[];
  permission: Permission;
  simulatedDurationMs: number;
  run: (params: Record<string, ParamValue>, context: ToolRunContext) => Promise<ToolRunResult>;
}

type Highlight = NonNullable<ToolRunResult['highlights']>[number];

const YES_NO = [{ value: 'true', label: 'Oui' }, { value: 'false', label: 'Non' }];
const DAY = 86_400_000;
const TODAY = new Date().toISOString().slice(0, 10);
const PAST = new Date(Date.now() - 90 * DAY).toISOString().slice(0, 10);

const projectOptions = MOCK_PROJECTS.filter(p => p.status !== 'archived')
  .map(p => ({ value: p.id, label: `${p.code} · ${p.name}` }));
const materialOptions = MOCK_MATERIALS.map(m => ({ value: m.id, label: `${m.code} · ${m.name}` }));
const supplierOptions = MOCK_SUPPLIERS.map(s => ({ value: s.id, label: s.name }));
const userOptions = MOCK_USERS.map(u => ({ value: u.id, label: `${u.firstName} ${u.lastName}` }));
const taskOptions = MOCK_TASKS.map(t => ({ value: t.id, label: `${t.title.slice(0, 46)} · ${t.id}` }));

const optionsOf = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

const STATUS_LABEL: Record<string, string> = {
  planning: 'Planification', active: 'Actif', 'on-track': 'En cours', 'at-risk': 'À risque',
  delayed: 'En retard', completed: 'Terminé', archived: 'Archivé',
};
const TASK_STATUS_LABEL: Record<string, string> = {
  TODO: 'À faire', IN_PROGRESS: 'En cours', REVIEW: 'En revue', DONE: 'Terminé', BLOCKED: 'Bloqué', CANCELLED: 'Annulée',
};
const SEVERITY_LABEL: Record<IncidentSeverity, string> = { low: 'Faible', medium: 'Moyen', high: 'Élevé', critical: 'Critique' };
const CATEGORY_LABEL: Record<IncidentCategory, string> = {
  safety: 'Sécurité', equipment: 'Équipement', human: 'Humain', environmental: 'Environnement', material: 'Matériau',
};
const PO_LABEL: Record<string, string> = {
  DRAFT: 'Brouillon', PENDING_APPROVAL: 'En approbation', APPROVED: 'Approuvé', SENT: 'Envoyé',
  PARTIALLY_DELIVERED: 'Partiellement livré', DELIVERED: 'Livré', CANCELLED: 'Annulé',
};

const text = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';
const optional = (value: unknown): string | undefined => text(value) || undefined;
const num = (value: unknown, fallback: number): number => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  const parsed = Number(text(value));
  return text(value) !== '' && Number.isFinite(parsed) ? parsed : fallback;
};
const flag = (value: unknown, fallback = false): boolean =>
  typeof value === 'boolean' ? value : typeof value === 'string' ? value === 'true' : fallback;

const money = (value: number) => `${Math.round(value).toLocaleString('fr-FR')} DT`;
const pct = (value: number) => `${Math.round(value)} %`;
const dateOf = (value: string) => new Date(value).toLocaleDateString('fr-FR');

const result = (
  summary: string,
  columns: ToolRunResult['columns'],
  rows: ToolRunResult['rows'],
  highlights?: Highlight[],
): ToolRunResult => ({ summary, rowCount: rows.length, columns, rows, highlights });

/** Writes are real demo writes, always traced in audit and notifications. */
async function traceWrite(
  context: ToolRunContext,
  input: {
    action: 'CREATE' | 'UPDATE' | 'EXPORT';
    module: string;
    resourceId: string;
    resourceType: string;
    description: string;
    notification: {
      title: string; message: string; category: 'material' | 'incident' | 'task' | 'system' | 'ai';
      priority: 'low' | 'medium' | 'high'; link?: string;
    };
  },
): Promise<void> {
  const user = context.user ?? currentUser();
  if (!user) throw new Error('Utilisateur introuvable : écriture refusée.');
  auditMockService.logSync({
    userId: user.id,
    action: input.action,
    module: input.module,
    resourceId: input.resourceId,
    resourceType: input.resourceType,
    description: input.description,
    severity: 'info',
  });
  await notificationsMockService.push({ ...input.notification, userId: user.id });
}

/** Permissions, required fields, deterministic timing, and honest errors. */
const toGuardedTool = (tool: AiTool): AiTool => ({
  ...tool,
  run: async (params, context) => {
    if (!context.permissions.includes(tool.permission)) {
      throw new Error(`Permission « ${tool.permission} » refusée pour cet outil.`);
    }
    const missing = tool.fields.filter(f => f.required && text(params[f.name]) === '');
    if (missing.length > 0) {
      throw new Error(`Champ(s) requis manquant(s) : ${missing.map(f => f.label).join(', ')}.`);
    }
    await sleep(tool.simulatedDurationMs);
    return tool.run(params, context);
  },
});

const TOOLS: AiTool[] = [
  {
    name: 'getProjectDetails',
    label: 'Fiche projet',
    description: 'Retourne la fiche d\'un chantier : client, budget, avancement et responsable.',
    icon: 'Building2', risk: 'read', category: 'Chantiers', permission: 'projects.read', simulatedDurationMs: 160,
    fields: [
      { name: 'projectId', label: 'Chantier', type: 'select', options: projectOptions, default: projectOptions[0]?.value ?? '', required: true },
    ],
    run: async params => {
      const [projects, clients] = await Promise.all([projectsMockService.getAll(), clientsMockService.getAll()]);
      const project = projects.find(p => p.id === text(params.projectId));
      if (!project) throw new Error('Chantier introuvable.');
      const clientName = clients.find(c => c.id === project.clientId)?.companyName ?? 'Client inconnu';
      const columns = [
        { key: 'field', label: 'Information' }, { key: 'value', label: 'Valeur' },
      ];
      return result(
        `Fiche de ${project.name} (${project.code}) — avancement ${project.progress} %.`,
        columns,
        [
          { field: 'Statut', value: STATUS_LABEL[project.status] ?? project.status },
          { field: 'Client', value: clientName },
          { field: 'Localisation', value: project.location },
          { field: 'Budget', value: money(project.budget) },
          { field: 'Engagé', value: `${money(project.spent)} (${pct(project.budget ? (project.spent / project.budget) * 100 : 0)})` },
          { field: 'Début / fin prévue', value: `${dateOf(project.startDate)} → ${dateOf(project.expectedEndDate)}` },
          { field: 'Score de risque', value: `${project.aiRiskScore}/100` },
        ],
        [{ label: 'Avancement', value: pct(project.progress), tone: project.progress >= 80 ? 'success' : 'warning' }],
      );
    },
  },
  {
    name: 'getProjectProgress',
    label: 'Avancement des chantiers',
    description: 'Compare avancement réel et avancement attendu, avec filtre optionnel sur un chantier.',
    icon: 'TrendingUp', risk: 'read', category: 'Chantiers', permission: 'tasks.read', simulatedDurationMs: 180,
    fields: [
      { name: 'projectId', label: 'Chantier', type: 'select', options: [{ value: '', label: 'Tous les chantiers' }, ...projectOptions], default: '' },
      { name: 'onlyLate', label: 'Retards uniquement', type: 'boolean', options: YES_NO, default: false },
    ],
    run: async params => {
      const projects = (await projectsMockService.getAll())
        .filter(p => !optional(params.projectId) || p.id === text(params.projectId))
        .filter(p => p.status !== 'archived');
      const rows = projects.map(p => {
        const expected = Math.max(0, Math.min(100, Math.round(((Date.now() - new Date(p.startDate).getTime()) /
          Math.max(1, new Date(p.expectedEndDate).getTime() - new Date(p.startDate).getTime())) * 100)));
        return {
          project: `${p.code} · ${p.name}`,
          status: STATUS_LABEL[p.status] ?? p.status,
          expected: pct(expected),
          actual: pct(p.progress),
          gap: Math.round(p.progress - expected),
        };
      }).filter(row => !flag(params.onlyLate) || row.gap < 0).sort((a, b) => a.gap - b.gap);
      return result(
        `${rows.length} chantier(s) analysé(s) — écart moyen ${rows.length ? Math.round(rows.reduce((s, r) => s + r.gap, 0) / rows.length) : 0} point(s).`,
        [
          { key: 'project', label: 'Chantier' }, { key: 'status', label: 'Statut' },
          { key: 'expected', label: 'Attendu' }, { key: 'actual', label: 'Réel' }, { key: 'gap', label: 'Écart (pts)' },
        ],
        rows,
        [{ label: 'Retards', value: String(rows.filter(r => r.gap < 0).length), tone: rows.some(r => r.gap < -10) ? 'destructive' : 'warning' }],
      );
    },
  },
  {
    name: 'getLowStockMaterials',
    label: 'Matériaux en rupture',
    description: 'Liste les références dont le stock disponible est au plus proche du seuil minimal.',
    icon: 'Package', risk: 'read', category: 'Stock', permission: 'materials.read', simulatedDurationMs: 150,
    fields: [
      { name: 'search', label: 'Nom ou code', type: 'text', placeholder: 'ex. Acier, Ciment…' },
      { name: 'maxLevel', label: 'Niveau maximum', type: 'select', options: [{ value: 'critical', label: 'Rupture / critique' }, { value: 'low', label: 'Jusqu\'à faible' }], default: 'low' },
    ],
    run: async params => {
      const materials = await materialsMockService.getAll();
      const rows = materials.map(m => ({ m, available: availableStock(m) }))
        .filter(({ m, available }) => {
          if (m.minimumStock <= 0) return false;
          if (text(params.maxLevel) === 'critical') return available <= m.minimumStock;
          return available <= m.minimumStock * 1.2;
        })
        .filter(({ m }) => !text(params.search) ||
          `${m.name} ${m.code}`.toLocaleLowerCase('fr-FR').includes(text(params.search).toLocaleLowerCase('fr-FR')))
        .sort((a, b) => a.available - b.available)
        .map(({ m, available }) => ({
          material: `${m.code} · ${m.name}`,
          available,
          minimum: m.minimumStock,
          level: available === 0 ? 'Rupture' : available <= m.minimumStock ? 'Critique' : 'Faible',
          supplier: MOCK_SUPPLIERS.find(s => s.id === m.supplierId)?.name ?? '—',
        }));
      return result(
        `${rows.length} matériau(x) sous surveillance sur ${materials.length} références.`,
        [
          { key: 'material', label: 'Matériau' }, { key: 'available', label: 'Disponible' },
          { key: 'minimum', label: 'Seuil' }, { key: 'level', label: 'Niveau' }, { key: 'supplier', label: 'Fournisseur' },
        ],
        rows,
        [{ label: 'Ruptures', value: String(rows.filter(r => r.level === 'Rupture').length), tone: 'destructive' }],
      );
    },
  },
  {
    name: 'getSupplierPerformance',
    label: 'Performance fournisseurs',
    description: 'Classe les fournisseurs actifs avec une note locale deterministe.',
    icon: 'Truck', risk: 'read', category: 'Achats', permission: 'suppliers.read', simulatedDurationMs: 200,
    fields: [
      { name: 'minScore', label: 'Note minimale', type: 'number', default: 0 },
      { name: 'category', label: 'Catégorie', type: 'select', options: [{ value: '', label: 'Toutes' }, ...optionsOf({
        concrete: 'Béton', steel: 'Acier', wood: 'Bois', electrical: 'Électricité', plumbing: 'Plomberie',
        finishing: 'Finitions', equipment: 'Matériel', safety: 'Sécurité', chemicals: 'Chimie',
      })], default: '' },
    ],
    run: async params => {
      const suppliers = await suppliersMockService.getAll();
      const rows = suppliers.filter(s => s.status === 'active')
        .map(s => ({ s, score: Math.round((s.reliabilityScore + s.qualityScore + (100 - s.deliveryTime)) / 3) }))
        .filter(({ s, score }) => score >= num(params.minScore, 0) && (!optional(params.category) || s.category === text(params.category)))
        .sort((a, b) => b.score - a.score)
        .map(({ s, score }) => ({
          supplier: s.name,
          score,
          reliability: s.reliabilityScore,
          quality: s.qualityScore,
          deliveryDays: s.deliveryTime,
          rating: s.rating,
        }));
      return result(
        `Classement local de ${rows.length} fournisseur(s) actif(s).`,
        [
          { key: 'supplier', label: 'Fournisseur' }, { key: 'score', label: 'Note /100' },
          { key: 'reliability', label: 'Fiabilité' }, { key: 'quality', label: 'Qualité' },
          { key: 'deliveryDays', label: 'Délai (j)' }, { key: 'rating', label: 'Évaluation' },
        ],
        rows,
        [{ label: 'Meilleure note', value: rows.length ? `${rows[0].score}/100` : '—', tone: 'success' }],
      );
    },
  },
  {
    name: 'getPendingOrders',
    label: 'Commandes en attente',
    description: 'Liste les bons de commande en attente d\'approbation, avec leurs montants.',
    icon: 'ShoppingCart', risk: 'read', category: 'Achats', permission: 'orders.read', simulatedDurationMs: 170,
    fields: [
      { name: 'supplierId', label: 'Fournisseur', type: 'select', options: [{ value: '', label: 'Tous' }, ...supplierOptions], default: '' },
      { name: 'minAmount', label: 'Montant minimal (DT)', type: 'number', default: 0 },
    ],
    run: async params => {
      const orders = await procurementMockService.getAllPOs();
      const rows = orders
        .filter(o => o.status === 'PENDING_APPROVAL')
        .filter(o => !optional(params.supplierId) || o.supplierId === text(params.supplierId))
        .filter(o => o.totalAmount >= num(params.minAmount, 0))
        .sort((a, b) => b.totalAmount - a.totalAmount)
        .map(o => ({
          reference: o.reference,
          supplier: supplierOptions.find(s => s.value === o.supplierId)?.label ?? o.supplierId,
          project: projectOptions.find(p => p.value === o.projectId)?.label ?? 'Sans chantier',
          amount: money(o.totalAmount),
          expected: dateOf(o.expectedDeliveryDate),
        }));
      return result(
        `${rows.length} commande(s) en attente — ${money(rows.reduce((s, r) => s + Number(r.amount.replace(/[^\d]/g, '')), 0))}.`,
        [
          { key: 'reference', label: 'Référence' }, { key: 'supplier', label: 'Fournisseur' },
          { key: 'project', label: 'Chantier' }, { key: 'amount', label: 'Montant' }, { key: 'expected', label: 'Livraison prévue' },
        ],
        rows,
        [{ label: 'À approuver', value: String(rows.length), tone: rows.length > 0 ? 'warning' : 'success' }],
      );
    },
  },
  {
    name: 'getBudgetConsumption',
    label: 'Consommation budgétaire',
    description: 'Croise budget, dépenses et avancement pour détecter les dépassements.',
    icon: 'DollarSign', risk: 'read', category: 'Analytique', permission: 'reports.read', simulatedDurationMs: 210,
    fields: [
      { name: 'minGap', label: 'Écart minimal (points)', type: 'number', default: 0 },
      { name: 'projectId', label: 'Chantier', type: 'select', options: [{ value: '', label: 'Tous' }, ...projectOptions], default: '' },
    ],
    run: async params => {
      const projects = (await projectsMockService.getAll())
        .filter(p => p.status !== 'archived' && (!optional(params.projectId) || p.id === text(params.projectId)));
      const totalSpent = projects.reduce((sum, p) => sum + p.spent, 0);
      const rows = projects.map(p => {
        const rate = p.budget > 0 ? (p.spent / p.budget) * 100 : 0;
        return {
          project: `${p.code} · ${p.name}`, budget: money(p.budget), spent: money(p.spent),
          rate: pct(rate), progress: pct(p.progress), gap: Math.round(rate - p.progress),
          remaining: money(Math.max(0, p.budget - p.spent)),
        };
      }).filter(r => r.gap >= num(params.minGap, 0)).sort((a, b) => b.gap - a.gap);
      return result(
        `${rows.length} chantier(s) — ${money(totalSpent)} engagés.`,
        [
          { key: 'project', label: 'Chantier' }, { key: 'budget', label: 'Budget' }, { key: 'spent', label: 'Engagé' },
          { key: 'rate', label: 'Consommation' }, { key: 'progress', label: 'Avancement' },
          { key: 'gap', label: 'Écart' }, { key: 'remaining', label: 'Reste' },
        ],
        rows,
        [{ label: 'Alertes > 10 pts', value: String(rows.filter(r => r.gap > 10).length), tone: 'destructive' }],
      );
    },
  },
  {
    name: 'createMaterialRequest',
    label: 'Créer une demande matériau',
    description: 'Écrit une vraie demande matériau dans le jeu de démonstration et la trace.',
    icon: 'ClipboardList', risk: 'write', category: 'Stock', permission: 'materials.create', simulatedDurationMs: 240,
    fields: [
      { name: 'projectId', label: 'Chantier', type: 'select', options: projectOptions, default: projectOptions[0]?.value ?? '', required: true },
      { name: 'materialId', label: 'Matériau', type: 'select', options: materialOptions, default: materialOptions[0]?.value ?? '', required: true },
      { name: 'quantity', label: 'Quantité', type: 'number', default: 10, required: true, help: 'Nombre d\'unités du catalogue.' },
      { name: 'requiredDate', label: 'Date de besoin', type: 'text', default: TODAY, required: true, placeholder: 'AAAA-MM-JJ' },
      { name: 'justification', label: 'Justification', type: 'text', placeholder: 'Motif de la demande', required: true },
    ],
    run: async (params, context) => {
      const quantity = num(params.quantity, 0);
      if (quantity <= 0) throw new Error('La quantité doit être supérieure à zéro.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(text(params.requiredDate))) throw new Error('Date de besoin invalide (AAAA-MM-JJ).');
      const [materials, requests] = await Promise.all([
        materialsMockService.getAll(),
        materialsMockService.listRequests({ pageSize: 500 }),
      ]);
      const material = materials.find(m => m.id === text(params.materialId));
      if (!material) throw new Error('Matériau introuvable.');
      const project = projectOptions.find(p => p.value === text(params.projectId));
      if (!project) throw new Error('Chantier introuvable.');
      const created = await materialsMockService.createRequest({
        reference: `MR-${new Date().getFullYear()}-${String(requests.total + 1).padStart(4, '0')}`,
        projectId: text(params.projectId),
        requestedById: context.user?.id ?? currentUser()?.id ?? 'system',
        status: 'DRAFT',
        items: [{ materialId: material.id, quantity, notes: `Demande via outil IA (simulation)` }],
        requiredDate: text(params.requiredDate),
        justification: text(params.justification),
      });
      await traceWrite(context, {
        action: 'CREATE', module: 'materials', resourceId: created.id, resourceType: 'MaterialRequest',
        description: `Demande matériau ${created.reference} créée depuis l'outil IA « createMaterialRequest ».`,
        notification: {
          title: 'Demande matériau créée', message: `${created.reference} · ${material.name} (${quantity}) pour ${project.label}.`,
          category: 'material', priority: 'medium', link: '/materials',
        },
      });
      return result(
        `Demande ${created.reference} créée (${quantity} × ${material.name}) — écriture réelle dans la démo.`,
        [{ key: 'field', label: 'Information' }, { key: 'value', label: 'Valeur' }],
        [
          { field: 'Référence', value: created.reference },
          { field: 'Chantier', value: project.label },
          { field: 'Statut', value: created.status },
        ],
        [{ label: 'Écriture', value: 'Demo réelle + audit + notification', tone: 'success' }],
      );
    },
  },
  {
    name: 'createIncident',
    label: 'Déclarer un incident',
    description: 'Crée une fiche incident réelle dans la démo avec catégorie et gravité.',
    icon: 'ShieldAlert', risk: 'write', category: 'QHSE', permission: 'incidents.create', simulatedDurationMs: 260,
    fields: [
      { name: 'projectId', label: 'Chantier', type: 'select', options: projectOptions, default: projectOptions[0]?.value ?? '', required: true },
      { name: 'title', label: 'Titre', type: 'text', placeholder: 'ex. Chute de matériaux', required: true },
      { name: 'description', label: 'Description', type: 'text', placeholder: 'Faits observés', required: true },
      { name: 'category', label: 'Catégorie', type: 'select', options: optionsOf(CATEGORY_LABEL), default: 'safety', required: true },
      { name: 'severity', label: 'Gravité', type: 'select', options: optionsOf(SEVERITY_LABEL), default: 'medium', required: true },
      { name: 'location', label: 'Localisation', type: 'text', placeholder: 'Zone du chantier', required: true },
      { name: 'injuryCount', label: 'Nombre de blessés', type: 'number', default: 0 },
    ],
    run: async (params, context) => {
      const project = projectOptions.find(p => p.value === text(params.projectId));
      if (!project) throw new Error('Chantier introuvable.');
      const category = text(params.category) as IncidentCategory;
      const severity = text(params.severity) as IncidentSeverity;
      if (!(category in CATEGORY_LABEL)) throw new Error('Catégorie d\'incident invalide.');
      if (!(severity in SEVERITY_LABEL)) throw new Error('Gravité invalide.');
      const injuries = Math.max(0, num(params.injuryCount, 0));
      const page = await incidentsMockService.list({ pageSize: 500 });
      const created = await incidentsMockService.create({
        reference: `INC-${new Date().getFullYear()}-${String(page.total + 1).padStart(4, '0')}`,
        title: text(params.title),
        description: text(params.description),
        category,
        severity,
        status: 'open',
        projectId: text(params.projectId),
        location: text(params.location),
        reportedById: context.user?.id ?? currentUser()?.id ?? 'system',
        reportedAt: new Date().toISOString(),
        injuryCount: injuries,
        correctiveActions: [],
        photos: [],
      });
      await traceWrite(context, {
        action: 'CREATE', module: 'incidents', resourceId: created.id, resourceType: 'Incident',
        description: `Incident ${created.reference} déclaré depuis l'outil IA « createIncident ».`,
        notification: {
          title: 'Incident déclaré', message: `${created.reference} · ${created.title} (${SEVERITY_LABEL[severity]}) — ${project.label}`,
          category: 'incident', priority: severity === 'critical' ? 'high' : 'medium', link: '/incidents',
        },
      });
      return result(
        `Incident ${created.reference} créé et notifié — écriture réelle dans la démo.`,
        [{ key: 'field', label: 'Information' }, { key: 'value', label: 'Valeur' }],
        [
          { field: 'Référence', value: created.reference },
          { field: 'Gravité', value: SEVERITY_LABEL[severity] },
          { field: 'Statut', value: created.status },
        ],
        [{ label: 'Écriture', value: 'Demo réelle + audit + notification', tone: severity === 'critical' ? 'destructive' : 'success' }],
      );
    },
  },
  {
    name: 'assignTask',
    label: 'Assigner une tâche',
    description: 'Met à jour réellement l\'assigné d\'une tâche existante du planning.',
    icon: 'Users', risk: 'write', category: 'Planning', permission: 'tasks.update', simulatedDurationMs: 190,
    fields: [
      { name: 'taskId', label: 'Tâche', type: 'select', options: taskOptions, default: taskOptions[0]?.value ?? '', required: true },
      { name: 'assigneeId', label: 'Responsable', type: 'select', options: userOptions, default: userOptions[0]?.value ?? '', required: true },
    ],
    run: async (params, context) => {
      const taskId = text(params.taskId);
      const assignee = userOptions.find(u => u.value === text(params.assigneeId));
      if (!assignee) throw new Error('Responsable introuvable.');
      const task = await planningMockService.getById(taskId);
      if (!task) throw new Error('Tâche introuvable.');
      const updated = await planningMockService.update(taskId, { assigneeIds: [text(params.assigneeId)] });
      await traceWrite(context, {
        action: 'UPDATE', module: 'planning', resourceId: taskId, resourceType: 'Task',
        description: `Tâche « ${task.title} » assignée à ${assignee.label} depuis l'outil IA « assignTask ».`,
        notification: {
          title: 'Tâche assignée', message: `${updated.title} → ${assignee.label}.`,
          category: 'task', priority: 'medium', link: '/planning',
        },
      });
      return result(
        `Tâche « ${updated.title} » assignée à ${assignee.label} — écriture réelle dans la démo.`,
        [{ key: 'field', label: 'Information' }, { key: 'value', label: 'Valeur' }],
        [
          { field: 'Tâche', value: updated.title },
          { field: 'Responsable', value: assignee.label },
          { field: 'Statut', value: TASK_STATUS_LABEL[updated.status] ?? updated.status },
        ],
        [{ label: 'Écriture', value: 'Demo réelle + audit + notification', tone: 'success' }],
      );
    },
  },
  {
    name: 'generateProjectReport',
    label: 'Générer un rapport projet',
    description: 'Calcule un rapport sur une période, l\'enregistre et notifie sa disponibilité.',
    icon: 'FileBarChart', risk: 'write', category: 'Analytique', permission: 'reports.export', simulatedDurationMs: 300,
    fields: [
      { name: 'projectId', label: 'Chantier', type: 'select', options: [{ value: '', label: 'Portefeuille complet' }, ...projectOptions], default: '' },
      { name: 'from', label: 'Du', type: 'text', default: PAST, required: true, placeholder: 'AAAA-MM-JJ' },
      { name: 'to', label: 'Au', type: 'text', default: TODAY, required: true, placeholder: 'AAAA-MM-JJ' },
    ],
    run: async (params, context) => {
      const projectId = optional(params.projectId);
      const project = projectOptions.find(p => p.value === projectId);
      if (projectId && !project) throw new Error('Chantier introuvable.');
      const metrics: ReportMetric[] = ['progress', 'budget', 'spent', 'tasks', 'incidents', 'orders'];
      const dataset = await reportsMockService.getReportDataset({
        from: text(params.from), to: text(params.to), groupBy: 'project', projectIds: projectId ? [projectId] : undefined,
      });
      const saved = await reportsMockService.saveReport({
        name: `Rapport IA — ${project?.label ?? 'portefeuille'} (${text(params.from)} → ${text(params.to)})`,
        createdById: context.user?.id ?? currentUser()?.id ?? 'system',
        from: text(params.from), to: text(params.to),
        preset: 'ai-tool', groupBy: 'project', metrics, rowCount: dataset.rows.length,
        note: 'Généré par l\'outil IA « generateProjectReport » (simulation déterministe).',
      });
      await traceWrite(context, {
        action: 'EXPORT', module: 'reports', resourceId: saved.id, resourceType: 'SavedReport',
        description: `Rapport ${saved.name} enregistré depuis l'outil IA « generateProjectReport ».`,
        notification: {
          title: 'Rapport disponible', message: `${saved.name} — ${dataset.rows.length} ligne(s).`,
          category: 'system', priority: 'low', link: '/reports',
        },
      });
      return result(
        `Rapport enregistré sur ${dataset.rows.length} ligne(s) — ${money(dataset.kpis.spent)} engagés, ${dataset.kpis.incidentsInPeriod} incident(s).`,
        [
          { key: 'metric', label: 'Indicateur' }, { key: 'value', label: 'Valeur' },
        ],
        [
          { metric: 'Chantiers', value: dataset.kpis.projectsInScope },
          { metric: 'Avancement moyen', value: pct(dataset.kpis.avgProgress) },
          { metric: 'Tâches terminées', value: `${dataset.kpis.tasksDoneInPeriod}/${dataset.kpis.tasksInPeriod}` },
          { metric: 'Incidents', value: dataset.kpis.incidentsInPeriod },
          { metric: 'Commandes', value: dataset.kpis.ordersInPeriod },
        ],
        [{ label: 'Écriture', value: 'Rapport sauvegardé + audit + notification', tone: 'success' }],
      );
    },
  },
];

export const AI_TOOLS: AiTool[] = TOOLS.map(toGuardedTool);

export const TOOL_CATEGORIES: Array<AiTool['category']> = [
  'Chantiers', 'Stock', 'Planning', 'QHSE', 'Achats', 'Analytique',
];

export function getTool(name: string): AiTool | undefined {
  return AI_TOOLS.find(tool => tool.name === name);
}
