// ============================================================
// SmartSite AI – Tool calling history
// Persists every AI tool execution in localStorage (`ai_tool_calls`);
// no backend is involved, records only feed the demo analytics.
// ============================================================
import type { PaginatedResult, UserRole } from '@/types';
import { sleep, storageGet, storageSet, generateId } from './storage.service';

const KEY = 'ai_tool_calls';
const MAX_RECORDS = 200;

export type ToolCallRecordStatus = 'success' | 'error' | 'blocked';

export interface ToolCallRecord {
  id: string;
  tool: string;
  toolLabel: string;
  parameters: Record<string, string | number | boolean>;
  status: ToolCallRecordStatus;
  resultSummary: string;
  rowCount: number;
  executionTimeMs: number;
  error?: string;
  userId: string;
  userName: string;
  role: UserRole;
  createdAt: string;
}

export type NewToolCallRecord = Omit<ToolCallRecord, 'id' | 'createdAt'>;

export interface ToolCallQuery {
  tool?: string;
  status?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface ToolCallStats {
  total: number;
  success: number;
  errors: number;
  blocked: number;
  successRate: number;
  avgExecutionTimeMs: number;
  topTools: Array<{ tool: string; label: string; count: number }>;
}

function getRecords(): ToolCallRecord[] {
  return storageGet<ToolCallRecord[]>(KEY, []);
}

function save(records: ToolCallRecord[]): void {
  storageSet(KEY, records.slice(0, MAX_RECORDS));
}

function sortDesc(records: ToolCallRecord[]): ToolCallRecord[] {
  return [...records].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

function matches(record: ToolCallRecord, q: ToolCallQuery): boolean {
  if (q.tool && record.tool !== q.tool) return false;
  if (q.status && record.status !== q.status) return false;
  if (q.search) {
    const needle = q.search.toLowerCase();
    const haystack = `${record.toolLabel} ${record.tool} ${record.userName} ${record.resultSummary}`.toLowerCase();
    if (!haystack.includes(needle)) return false;
  }
  return true;
}

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

type SeedEntry = Omit<ToolCallRecord, 'id' | 'createdAt' | 'executionTimeMs'> & { agoInHours: number; ms: number };

const SEED: SeedEntry[] = [
  {
    agoInHours: 1, ms: 412, tool: 'search_projects', toolLabel: 'Rechercher des chantiers',
    parameters: { search: '', status: 'at-risk', clientId: '' }, status: 'success', rowCount: 2,
    resultSummary: '2 chantier(s) correspondent à la requête — 19 800 000 DT de budget cumulé.',
    userId: 'u3', userName: 'Karim Mansour', role: 'PROJECT_MANAGER',
  },
  {
    agoInHours: 3, ms: 386, tool: 'list_open_incidents', toolLabel: 'Lister les incidents ouverts',
    parameters: { projectId: '', severity: '', includeInvestigating: true }, status: 'success', rowCount: 5,
    resultSummary: '5 incident(s) encore ouverts sur 12 déclarés toutes périodes confondues.',
    userId: 'u6', userName: 'Amira Rekik', role: 'QHSE_MANAGER',
  },
  {
    agoInHours: 6, ms: 507, tool: 'budget_consumption', toolLabel: 'Analyser la consommation budgétaire',
    parameters: { minRate: 60, onlyAlerts: false }, status: 'success', rowCount: 4,
    resultSummary: '4 chantier(s) analysés — 18 445 000 DT engagés sur 29 500 000 DT autorisés.',
    userId: 'u2', userName: 'Nadia Trabelsi', role: 'DIRECTOR',
  },
  {
    agoInHours: 9, ms: 618, tool: 'purchase_order_summary', toolLabel: 'Synthétiser les bons de commande',
    parameters: { groupBy: 'supplier', status: '', supplierId: '' }, status: 'success', rowCount: 7,
    resultSummary: '14 bon(s) de commande agrégés par fournisseur — 742 300 DT engagés.',
    userId: 'u5', userName: 'Youssef Boughanmi', role: 'PROCUREMENT_MANAGER',
  },
  {
    agoInHours: 12, ms: 0, tool: 'generate_risk_report', toolLabel: 'Générer un rapport de risque',
    parameters: { scope: 'portfolio', projectId: 'p1', notify: false }, status: 'blocked', rowCount: 0,
    resultSummary: 'Exécution annulée par l\'utilisateur avant confirmation.',
    userId: 'u4', userName: 'Salma Hamdi', role: 'SITE_MANAGER',
  },
  {
    agoInHours: 20, ms: 451, tool: 'check_material_stock', toolLabel: 'Contrôler les stocks matériaux',
    parameters: { search: '', category: '', warehouseId: '', lowStockOnly: true }, status: 'success', rowCount: 6,
    resultSummary: '6 matériau(x) à surveiller — 96 420 DT immobilisés dans les dépôts concernés.',
    userId: 'u8', userName: 'Ines Belhadj', role: 'PROJECT_MANAGER',
  },
  {
    agoInHours: 26, ms: 733, tool: 'project_delay_risk', toolLabel: 'Évaluer le risque de retard',
    parameters: { threshold: 5, minRiskScore: 0 }, status: 'success', rowCount: 3,
    resultSummary: '3 chantier(s) en décalage d\'avancement supérieur ou égal à 5 points.',
    userId: 'u3', userName: 'Karim Mansour', role: 'PROJECT_MANAGER',
  },
  {
    agoInHours: 30, ms: 178, tool: 'get_project_status', toolLabel: 'Consulter la fiche d\'un chantier',
    parameters: { projectId: 'p9', includeFinancials: true }, status: 'error', rowCount: 0,
    resultSummary: 'Exécution interrompue : service de données indisponible.',
    error: 'Timeout simulé sur projectsMockService.getAll',
    userId: 'u1', userName: 'Mohamed Ben Salah', role: 'SUPER_ADMIN',
  },
  {
    agoInHours: 34, ms: 294, tool: 'list_tasks_by_status', toolLabel: 'Lister les tâches par statut',
    parameters: { status: 'BLOCKED', projectId: '', priority: 'CRITICAL' }, status: 'success', rowCount: 3,
    resultSummary: '3 tâche(s) au statut Bloqué — 2 affichée(s).',
    userId: 'u9', userName: 'Walid Jebali', role: 'SITE_MANAGER',
  },
  {
    agoInHours: 40, ms: 352, tool: 'warehouse_occupancy', toolLabel: 'Occupation des entrepôts',
    parameters: { minOccupancy: 50, warehouseId: '' }, status: 'success', rowCount: 4,
    resultSummary: '4 entrepôt(s) analysés — 4 180 unités de capacité encore disponibles.',
    userId: 'u2', userName: 'Nadia Trabelsi', role: 'DIRECTOR',
  },
  {
    agoInHours: 46, ms: 892, tool: 'generate_risk_report', toolLabel: 'Générer un rapport de risque',
    parameters: { scope: 'project', projectId: 'p2', notify: true }, status: 'success', rowCount: 4,
    resultSummary: 'Rapport de risque simulé sur 1 chantier : 2 domaine(s) en niveau élevé, score moyen 62/100.',
    userId: 'u5', userName: 'Youssef Boughanmi', role: 'PROCUREMENT_MANAGER',
  },
];

function seedRecords(): ToolCallRecord[] {
  return SEED.map(entry => ({
    id: generateId('tc'),
    tool: entry.tool,
    toolLabel: entry.toolLabel,
    parameters: entry.parameters,
    status: entry.status,
    resultSummary: entry.resultSummary,
    rowCount: entry.rowCount,
    executionTimeMs: entry.ms,
    ...(entry.error === undefined ? {} : { error: entry.error }),
    userId: entry.userId,
    userName: entry.userName,
    role: entry.role,
    createdAt: hoursAgo(entry.agoInHours),
  }));
}

export const toolCallingMockService = {
  /** Non-pending read for widgets that cannot await. */
  peek(count = 5): ToolCallRecord[] {
    return sortDesc(getRecords()).slice(0, count);
  },

  async list(q: ToolCallQuery = {}): Promise<PaginatedResult<ToolCallRecord>> {
    await sleep(200);
    const filtered = sortDesc(getRecords().filter(record => matches(record, q)));
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 10;
    return {
      data: filtered.slice((page - 1) * pageSize, page * pageSize),
      total: filtered.length,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(filtered.length / pageSize)),
    };
  },

  async getAll(): Promise<ToolCallRecord[]> {
    await sleep(200);
    return sortDesc(getRecords());
  },

  async record(input: NewToolCallRecord): Promise<ToolCallRecord> {
    await sleep(120);
    const entry: ToolCallRecord = { ...input, id: generateId('tc'), createdAt: new Date().toISOString() };
    save([entry, ...getRecords()]);
    return entry;
  },

  async getStats(): Promise<ToolCallStats> {
    await sleep(120);
    const records = getRecords();
    const measured = records.filter(r => r.executionTimeMs > 0);
    const counts = new Map<string, { label: string; count: number }>();
    records.forEach(r => {
      const current = counts.get(r.tool) ?? { label: r.toolLabel, count: 0 };
      counts.set(r.tool, { label: r.toolLabel, count: current.count + 1 });
    });

    return {
      total: records.length,
      success: records.filter(r => r.status === 'success').length,
      errors: records.filter(r => r.status === 'error').length,
      blocked: records.filter(r => r.status === 'blocked').length,
      successRate: records.length === 0 ? 0 : Math.round((records.filter(r => r.status === 'success').length / records.length) * 100),
      avgExecutionTimeMs: measured.length === 0 ? 0 : Math.round(measured.reduce((s, r) => s + r.executionTimeMs, 0) / measured.length),
      topTools: Array.from(counts.entries())
        .map(([tool, agg]) => ({ tool, label: agg.label, count: agg.count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 3),
    };
  },

  /** Seeds a plausible history the first time the screen is opened; safe to call repeatedly. */
  async reseed(): Promise<number> {
    if (getRecords().length > 0) return 0;
    await sleep(250);
    const seeded = seedRecords();
    save(seeded);
    return seeded.length;
  },

  resetToDefaults(): void {
    save(seedRecords());
  },
};
