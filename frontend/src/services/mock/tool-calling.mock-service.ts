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
    agoInHours: 1, ms: 160, tool: 'getProjectDetails', toolLabel: 'Fiche projet',
    parameters: { projectId: 'p2' }, status: 'success', rowCount: 7,
    resultSummary: 'Fiche de Medina Mall — avancement 55 %.',
    userId: 'u3', userName: 'Karim Mansour', role: 'PROJECT_MANAGER',
  },
  {
    agoInHours: 3, ms: 180, tool: 'getProjectProgress', toolLabel: 'Avancement des chantiers',
    parameters: { projectId: '', onlyLate: true }, status: 'success', rowCount: 3,
    resultSummary: '3 chantier(s) analysé(s) — écart moyen -7 points.',
    userId: 'u2', userName: 'Nadia Trabelsi', role: 'DIRECTOR',
  },
  {
    agoInHours: 6, ms: 150, tool: 'getLowStockMaterials', toolLabel: 'Matériaux en rupture',
    parameters: { search: '', maxLevel: 'low' }, status: 'success', rowCount: 6,
    resultSummary: '6 matériau(x) sous surveillance sur 24 références.',
    userId: 'u8', userName: 'Ines Belhadj', role: 'PROJECT_MANAGER',
  },
  {
    agoInHours: 9, ms: 200, tool: 'getSupplierPerformance', toolLabel: 'Performance fournisseurs',
    parameters: { minScore: 60, category: '' }, status: 'success', rowCount: 8,
    resultSummary: 'Classement local de 8 fournisseur(s) actif(s).',
    userId: 'u5', userName: 'Youssef Boughanmi', role: 'PROCUREMENT_MANAGER',
  },
  {
    agoInHours: 12, ms: 170, tool: 'getPendingOrders', toolLabel: 'Commandes en attente',
    parameters: { supplierId: '', minAmount: 0 }, status: 'success', rowCount: 5,
    resultSummary: '5 commande(s) en attente d\'approbation.',
    userId: 'u5', userName: 'Youssef Boughanmi', role: 'PROCUREMENT_MANAGER',
  },
  {
    agoInHours: 18, ms: 210, tool: 'getBudgetConsumption', toolLabel: 'Consommation budgétaire',
    parameters: { minGap: 10, projectId: '' }, status: 'success', rowCount: 4,
    resultSummary: '4 chantier(s) — 18 445 000 DT engagés.',
    userId: 'u2', userName: 'Nadia Trabelsi', role: 'DIRECTOR',
  },
  {
    agoInHours: 24, ms: 0, tool: 'createMaterialRequest', toolLabel: 'Créer une demande matériau',
    parameters: { projectId: 'p1', materialId: 'm1', quantity: 10 }, status: 'blocked', rowCount: 0,
    resultSummary: 'Exécution annulée par l\'utilisateur avant confirmation — aucune écriture effectuée.',
    userId: 'u4', userName: 'Salma Hamdi', role: 'SITE_MANAGER',
  },
  {
    agoInHours: 30, ms: 260, tool: 'createIncident', toolLabel: 'Déclarer un incident',
    parameters: { projectId: 'p1', severity: 'high', category: 'safety' }, status: 'success', rowCount: 3,
    resultSummary: 'Incident INC-2026-0013 créé et notifié — écriture réelle dans la démo.',
    userId: 'u6', userName: 'Amira Rekik', role: 'QHSE_MANAGER',
  },
  {
    agoInHours: 36, ms: 190, tool: 'assignTask', toolLabel: 'Assigner une tâche',
    parameters: { taskId: 't7', assigneeId: 'u3' }, status: 'success', rowCount: 3,
    resultSummary: 'Tâche « Coffrage niveau 4 » assignée à Karim Mansour — écriture réelle.',
    userId: 'u3', userName: 'Karim Mansour', role: 'PROJECT_MANAGER',
  },
  {
    agoInHours: 42, ms: 300, tool: 'generateProjectReport', toolLabel: 'Générer un rapport projet',
    parameters: { projectId: 'p2', from: '2026-08-22', to: '2026-11-20' }, status: 'success', rowCount: 6,
    resultSummary: 'Rapport enregistré sur 6 ligne(s) — rapport disponible dans la bibliothèque.',
    userId: 'u1', userName: 'Mohamed Ben Salah', role: 'SUPER_ADMIN',
  },
  {
    agoInHours: 48, ms: 300, tool: 'generateProjectReport', toolLabel: 'Générer un rapport projet',
    parameters: { projectId: 'p9', from: '2026-11-01', to: '2026-10-01' }, status: 'error', rowCount: 0,
    resultSummary: 'Génération interrompue : la plage de dates est invalide.',
    error: 'Plage de dates invalide : la date de début doit précéder la date de fin.',
    userId: 'u1', userName: 'Mohamed Ben Salah', role: 'SUPER_ADMIN',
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
