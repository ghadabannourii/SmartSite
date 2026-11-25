// ============================================================
// SmartSite AI – adaptateur FastAPI (mode API uniquement)
// ============================================================
// Ce module parle au service FastAPI /api/v1 avec le JWT NestJS
// conservé en mémoire (getAccessToken). Il ne lit jamais les mock
// et ne persiste ni le token ni les réponses. Les endpoints qui
// n'existent pas côté FastAPI (conversations Copilot, outils,
// validations de détections, tâches préventives) ne sont pas
// simulés ici : les pages les désactivent explicitement en mode API.
// ============================================================
import { ApiError, apiRequest, refreshAccessToken } from '@/lib/api';
import { isApiMode } from '@/lib/auth-config';
import { getAccessToken } from '@/lib/auth-token';
import { projectsService } from '@/services/projects.service';
import type {
  RagHistoryEntry,
  RagKnowledgeResponse,
} from '@/services/mock/ai.mock-service';
import type { RagCategory, RagSearchResult } from '@/services/mock/rag.mock';
import type {
  AIPrediction,
  CVAnalysis,
  Project,
  RagDocument,
} from '@/types';

const DEFAULT_AI_API_URL = 'http://127.0.0.1:8001/api/v1';
const DAY_MS = 86_400_000;

export function aiApiBaseUrl(): string {
  const configured = String(import.meta.env.VITE_AI_API_URL ?? '').trim();
  return (configured || DEFAULT_AI_API_URL).replace(/\/+$/, '');
}

export class AiApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'AiApiError';
    this.status = status;
  }
}

/** Message utilisateur unique pour les erreurs FastAPI et NestJS. */
export function aiErrorMessage(error: unknown, fallback = 'Le service IA est indisponible.'): string {
  if (error instanceof AiApiError || error instanceof ApiError) return error.message;
  return error instanceof Error && error.message ? error.message : fallback;
}

function ensureApiMode(): void {
  if (!isApiMode()) throw new AiApiError('Activez le mode API pour utiliser ce service.', 0);
}

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value)
    ? value.filter((row): row is Record<string, unknown> => asObject(row) !== null)
    : [];
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function asDate(value: unknown, fallback = new Date().toISOString()): string {
  if (typeof value !== 'string' || !value) return fallback;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed.toISOString();
}

function asStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

function errorFromResponse(response: Response, detail: unknown): AiApiError {
  const box = asObject(detail);
  const validationDetail = Array.isArray(detail)
    ? detail.map(row => asString(asObject(row)?.msg)).filter(Boolean).join(' · ')
    : '';
  const backend =
    asString(box?.message) ||
    (typeof detail === 'string' ? detail : '') ||
    validationDetail ||
    asString(asObject(asObject(box?.errors) ?? null)?.message);
  const base =
    response.status === 401
      ? 'Session expirée ou absente : reconnectez-vous pour utiliser les fonctions IA.'
      : response.status === 403
        ? 'Accès refusé : votre profil ne dispose pas des permissions IA requises.'
        : response.status === 429
          ? 'Trop de requêtes : réessayez dans quelques instants.'
          : response.status >= 500
            ? 'Le service FastAPI est momentanément indisponible.'
            : `Requête refusée par le service FastAPI (HTTP ${response.status}).`;
  return new AiApiError(backend ? `${base} Détail : ${backend}` : base, response.status);
}

/** Un seul refresh via NestJS, puis une seule tentative : jamais de repli mock. */
async function fastApiRequest<T>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown } = {},
  allowRefresh = true,
): Promise<T> {
  ensureApiMode();
  const token = getAccessToken();
  if (!token) {
    throw new AiApiError('Session absente : reconnectez-vous pour utiliser les fonctions IA.', 401);
  }

  let response: Response;
  try {
    response = await fetch(`${aiApiBaseUrl()}${path}`, {
      method: options.method ?? 'GET',
      // FastAPI n'utilise que le Bearer : aucun cookie NestJS n'est envoyé ici.
      credentials: 'omit',
      headers: {
        Accept: 'application/json',
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        Authorization: `Bearer ${token}`,
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new AiApiError('Le service FastAPI est injoignable (vérifiez VITE_AI_API_URL).', 0);
  }

  if (response.status === 401 && allowRefresh) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return fastApiRequest<T>(path, options, false);
    throw new AiApiError('Session expirée : reconnectez-vous pour utiliser les fonctions IA.', 401);
  }

  if (!response.ok) {
    let detail: unknown = null;
    try {
      const payload: unknown = await response.json();
      detail = asObject(payload)?.detail ?? payload;
    } catch {
      // Le message générique suffit si FastAPI ne renvoie pas de JSON.
    }
    throw errorFromResponse(response, detail);
  }

  if (response.status === 204) return undefined as T;
  try {
    return (await response.json()) as T;
  } catch {
    throw new AiApiError('Réponse FastAPI invalide (JSON attendu).', response.status);
  }
}

// ── Prédictions ───────────────────────────────────────────────

export interface ProjectSnapshot {
  id: string;
  name: string;
  progress: number;
  plannedProgress: number;
  budget: number;
  spent: number;
  openIncidents: number;
  dueInDays: number;
}

export interface MaterialSnapshot {
  id: string;
  name: string;
  currentStock: number;
  reservedStock: number;
  minimumStock: number;
  consumption30d: number;
  leadTimeDays: number;
  supplierReliability: number;
}

export interface RecomputeInput {
  projects: ProjectSnapshot[];
  materials: MaterialSnapshot[];
}

export interface FastApiPrediction {
  entityId: string;
  entityType: 'project' | 'material';
  type: 'delay' | 'budget_overrun' | 'stockout' | 'qhse';
  score: number;
  risk: 'low' | 'medium' | 'high' | 'critical';
  explanation: string;
  factors: string[];
  recommendation: string;
  calculatedAt: string;
  status: 'computed';
}

export interface PredictionBatch {
  mode: string;
  simulated: boolean;
  generatedAt: string;
  predictions: FastApiPrediction[];
}

export interface RecomputeResult {
  predictions: AIPrediction[];
  projects: Project[];
  generatedAt: number;
  simulated: boolean;
  mode: string;
  projectCount: number;
  materialCount: number;
}

function plannedProgressOf(project: Project, now: number): number {
  const start = new Date(project.startDate).getTime();
  const end = new Date(project.expectedEndDate).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return clamp(Math.round(project.progress), 0, 100);
  }
  return clamp(Math.round(((now - start) / (end - start)) * 100), 0, 100);
}

function dueInDaysOf(project: Project, now: number): number {
  const end = new Date(project.expectedEndDate).getTime();
  return Number.isFinite(end) ? Math.round((end - now) / DAY_MS) : 0;
}

/**
 * Les champs optionnels absents des DTO NestJS reçoivent une valeur neutre
 * (aucune donnée de démonstration n'est consultée) : l'API FastAPI valide
 * ces bornes et calcule ses règles à partir des snapshots réels transmis.
 */
function toProjectSnapshot(project: Project, now: number): ProjectSnapshot | null {
  const id = asString(project.id);
  const name = asString(project.name);
  if (!id || !name) return null;
  const budget = asNumber(project.budget, 0);
  return {
    id,
    name,
    progress: clamp(asNumber(project.progress, 0), 0, 100),
    plannedProgress: plannedProgressOf(project, now),
    // Pydantic exige budget > 0 : les projets sans budget sont ignorés.
    budget: budget > 0 ? budget : 0,
    spent: Math.max(0, asNumber(project.spent, 0)),
    // Aucun champ "incidents ouverts" n'est exposé par GET /projects/all.
    openIncidents: 0,
    dueInDays: dueInDaysOf(project, now),
  };
}

function toMaterialSnapshot(raw: Record<string, unknown>): MaterialSnapshot | null {
  const id = asString(raw.id ?? raw._id);
  const name = asString(raw.name);
  if (!id || !name) return null;
  return {
    id,
    name,
    currentStock: Math.max(0, asNumber(raw.currentStock ?? 0, 0)),
    reservedStock: Math.max(0, asNumber(raw.reservedStock ?? 0, 0)),
    minimumStock: Math.max(0, asNumber(raw.minimumStock ?? 0, 0)),
    consumption30d: Math.max(0, asNumber(raw.consumption30d ?? 0, 0)),
    leadTimeDays: Math.max(0, Math.round(asNumber(raw.leadTimeDays ?? 7, 7))),
    supplierReliability: clamp(asNumber(raw.supplierReliability ?? 0.8, 0.8), 0, 1),
  };
}

const API_PREDICTION_LABELS: Record<FastApiPrediction['type'], string> = {
  delay: 'Retard projet',
  budget_overrun: 'Dépassement budget',
  stockout: 'Rupture de stock',
  qhse: 'Risque QHSE',
};

function toUiPrediction(
  raw: Record<string, unknown>,
  names: Map<string, string>,
): AIPrediction | null {
  const entityId = asString(raw.entityId);
  const type = asString(raw.type);
  if (!entityId || !['delay', 'budget_overrun', 'stockout', 'qhse'].includes(type)) return null;
  const entityType = raw.entityType === 'project' ? 'project' : raw.entityType === 'material' ? 'material' : null;
  if (!entityType) return null;
  const score = clamp(asNumber(raw.score, Number.NaN), 0, 100);
  if (!Number.isFinite(score)) return null;

  const castType = type as FastApiPrediction['type'];
  const risk = ['low', 'medium', 'high', 'critical'].includes(asString(raw.risk))
    ? (raw.risk as FastApiPrediction['risk'])
    : 'low';
  const label = API_PREDICTION_LABELS[castType];
  const entityName = names.get(entityId) ?? entityId;
  const trend = risk === 'high' || risk === 'critical' ? 'up' : risk === 'low' ? 'down' : 'stable';

  return {
    // L'identifiant métier est repris tel quel pour garder le lien source.
    id: `${castType}:${entityId}`,
    type: castType === 'qhse' ? 'risk_score' : castType,
    title: `${label} — ${entityName}`,
    description: asString(raw.explanation, 'Analyse renvoyée par le service FastAPI.'),
    confidence: Math.round(score),
    prediction: `${label} : risque ${risk} (score ${Math.round(score)}/100)`,
    factors: asStringList(raw.factors),
    recommendation: asString(raw.recommendation, 'Aucune recommandation renvoyée par le service.'),
    resourceId: entityId,
    resourceType: entityType === 'project' ? 'Project' : 'Material',
    predictedAt: asDate(raw.calculatedAt),
    modelVersion: `FastAPI · ${asString(raw.status, 'computed')}`,
    trend,
  };
}

// ── RAG ───────────────────────────────────────────────────────

export interface RagDocumentInput {
  title: string;
  content: string;
  category?: string;
  projectId?: string;
  status?: 'indexed' | 'draft';
}

export interface RagStats {
  documents: number;
  chunks: number;
  searches: number;
  mode: string;
  simulated: boolean;
}

function toRagDocument(raw: Record<string, unknown>): RagDocument | null {
  const id = asString(raw.id);
  const title = asString(raw.title);
  if (!id || !title) return null;
  const content = asString(raw.content);
  const indexedAt = asDate(raw.indexedAt, new Date().toISOString());
  const status = raw.status === 'draft' ? 'UPLOADED' : 'INDEXED';
  return {
    id,
    name: title,
    type: asString(raw.category, 'general'),
    size: typeof TextEncoder === 'undefined' ? content.length : new TextEncoder().encode(content).length,
    status,
    chunks: Math.max(0, Math.round(asNumber(raw.chunks, 0))),
    ...(raw.projectId ? { projectId: asString(raw.projectId) } : {}),
    // FastAPI n'expose pas d'auteur : on n'invente pas d'utilisateur de démo.
    uploadedById: '',
    uploadedAt: indexedAt,
    ...(status === 'INDEXED' ? { indexedAt } : {}),
  };
}

function toRagSearchResult(raw: Record<string, unknown>, index: number, searchedAt: string): RagSearchResult | null {
  const documentId = asString(raw.documentId);
  const title = asString(raw.title);
  if (!documentId || !title) return null;
  const chunkIndex = Math.max(0, Math.round(asNumber(raw.chunkIndex, index)));
  const excerpt = asString(raw.excerpt);
  const score = clamp(asNumber(raw.score, 0), 0, 1);
  const category = asString(raw.category, 'general');
  return {
    passage: {
      id: `${documentId}#${chunkIndex}`,
      title,
      category: category as RagCategory,
      sourceType: 'Rapport',
      docName: title,
      ...(raw.projectId ? { projectId: asString(raw.projectId) } : {}),
      page: chunkIndex + 1,
      date: searchedAt,
      content: excerpt,
    },
    score,
    relevance: score,
    matchedTerms: [],
    coverage: 0,
    excerpt,
    rank: index + 1,
  };
}

// ── Vision par ordinateur ─────────────────────────────────────

export type AiVisionAnalysisType =
  | 'helmet'
  | 'safety_vest'
  | 'ppe_check'
  | 'hazard'
  | 'defect'
  | 'progress_comparison';

export type VisionDisplayType = CVAnalysis['analysisType'] | AiVisionAnalysisType;

/** Type local partagé avec la page : les types FastAPI sont conservés tels quels. */
export type VisionAnalysisLike = Omit<CVAnalysis, 'analysisType'> & {
  analysisType: VisionDisplayType;
};

export interface VisionRequest {
  filename: string;
  contentType: string;
  sizeBytes: number;
  analysisType: AiVisionAnalysisType;
}

export interface AiDetection {
  label: string;
  confidence: number;
  bbox: [number, number, number, number];
}

export interface VisionAnalysisResult {
  simulated: boolean;
  disclaimer: string;
  analysisType: AiVisionAnalysisType;
  filename: string;
  detections: AiDetection[];
  confidence: number;
  recommendations: string[];
  analyzedAt: string;
}

const AI_VISION_TYPES: AiVisionAnalysisType[] = [
  'helmet', 'safety_vest', 'ppe_check', 'hazard', 'defect', 'progress_comparison',
];

/** Convertit le type d'une page (démo ou API) vers le type accepté par FastAPI. */
export function toVisionApiType(type: VisionDisplayType): AiVisionAnalysisType {
  if ((AI_VISION_TYPES as string[]).includes(type)) return type as AiVisionAnalysisType;
  if (type === 'site_safety') return 'hazard';
  if (type === 'progress') return 'progress_comparison';
  if (type === 'ppe') return 'ppe_check';
  return 'defect';
}

function toDetection(raw: Record<string, unknown>): AiDetection | null {
  const label = asString(raw.label);
  if (!label) return null;
  const confidence = clamp(asNumber(raw.confidence, Number.NaN), 0, 1);
  if (!Number.isFinite(confidence)) return null;
  const box = Array.isArray(raw.bbox) ? raw.bbox : [];
  const values = box.slice(0, 4).map((v) => asNumber(v, Number.NaN));
  if (values.length !== 4 || values.some((v) => !Number.isFinite(v))) return null;
  // FastAPI renvoie des fractions (0..1), l'UI affiche des pourcentages.
  const normalized = values.every((v) => v >= 0 && v <= 1);
  return {
    label,
    confidence,
    bbox: values.map((v) => Math.round(clamp(normalized ? v * 100 : v, 0, 100))) as [number, number, number, number],
  };
}

function toVisionResult(raw: Record<string, unknown>, fallback: VisionRequest): VisionAnalysisResult | null {
  const filename = asString(raw.filename, fallback.filename);
  const type = asString(raw.analysisType, fallback.analysisType);
  if (!filename || !(AI_VISION_TYPES as string[]).includes(type)) return null;
  return {
    simulated: raw.simulated !== false,
    disclaimer: asString(
      raw.disclaimer,
      "Aucun modèle de vision n'est exécuté : résultats déterministes de démonstration.",
    ),
    analysisType: type as AiVisionAnalysisType,
    filename,
    detections: asArray(raw.detections).map(toDetection).filter((d): d is AiDetection => d !== null),
    confidence: clamp(asNumber(raw.confidence, 0), 0, 1),
    recommendations: asStringList(raw.recommendations),
    analyzedAt: asDate(raw.analyzedAt),
  };
}

/** Convertit une réponse FastAPI en carte analysable, sans aucune donnée mock. */
export function toVisionAnalysis(
  result: VisionAnalysisResult,
  context: { imageUrl: string; projectId?: string; uploadedById: string },
): VisionAnalysisLike {
  const notes = [
    result.disclaimer,
    result.recommendations.length > 0
      ? `Recommandations : ${result.recommendations.join(' · ')}`
      : '',
  ].filter(Boolean).join('\n');
  return {
    id: `vision:${result.analysisType}:${result.filename}:${result.analyzedAt}`,
    imageUrl: context.imageUrl,
    imageName: result.filename,
    ...(context.projectId ? { projectId: context.projectId } : {}),
    status: 'completed',
    detections: result.detections,
    // L'UI attend un score /100 : on dérive celui-ci de la confiance renvoyée.
    safetyScore: Math.round(clamp(result.confidence, 0, 1) * 100),
    analysisType: result.analysisType,
    uploadedById: context.uploadedById,
    uploadedAt: result.analyzedAt,
    analyzedAt: result.analyzedAt,
    notes,
  };
}

export const aiApiService = {
  async recomputePredictions(): Promise<RecomputeResult> {
    ensureApiMode();
    const now = Date.now();
    // projectsService bascule déjà sur GET /projects/all en mode API.
    const [projects, materialRows] = await Promise.all([
      projectsService.getAll(),
      apiRequest<Array<Record<string, unknown>>>('/materials/all'),
    ]);
    const projectSnapshots = projects
      .map((project) => toProjectSnapshot(project, now))
      .filter((project): project is ProjectSnapshot => project !== null && project.budget > 0);
    const materialSnapshots = asArray(materialRows)
      .map(toMaterialSnapshot)
      .filter((material): material is MaterialSnapshot => material !== null);

    const batch = asObject(
      await fastApiRequest<unknown>('/predictions/recompute', {
        method: 'POST',
        body: { projects: projectSnapshots, materials: materialSnapshots } satisfies RecomputeInput,
      }),
    );
    const names = new Map<string, string>([
      ...projects.map((p) => [p.id, p.name] as const),
      ...materialSnapshots.map((m) => [m.id, m.name] as const),
    ]);
    const predictions = asArray(batch?.predictions)
      .map((raw) => toUiPrediction(raw, names))
      .filter((pred): pred is AIPrediction => pred !== null);

    return {
      predictions,
      projects,
      generatedAt: Date.parse(asString(batch?.generatedAt)) || now,
      simulated: batch?.simulated !== false,
      mode: asString(batch?.mode, 'regles-explicables'),
      projectCount: projectSnapshots.length,
      materialCount: materialSnapshots.length,
    };
  },

  async listRagDocuments(): Promise<RagDocument[]> {
    const rows = await fastApiRequest<unknown>('/rag/documents');
    return asArray(rows).map(toRagDocument).filter((doc): doc is RagDocument => doc !== null);
  },

  async addRagDocument(input: RagDocumentInput): Promise<RagDocument> {
    const body = {
      title: input.title,
      category: input.category || 'general',
      content: input.content,
      status: input.status ?? 'indexed',
      ...(input.projectId ? { projectId: input.projectId } : {}),
    };
    const raw = await fastApiRequest<unknown>('/rag/documents', { method: 'POST', body });
    const doc = asObject(raw) ? toRagDocument(raw as Record<string, unknown>) : null;
    if (!doc) throw new AiApiError('Le document renvoyé par FastAPI est invalide.', 0);
    return doc;
  },

  async deleteRagDocument(id: string): Promise<void> {
    await fastApiRequest<void>(`/rag/documents/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async searchRag(params: { query: string; topK: number; projectId?: string }): Promise<RagKnowledgeResponse> {
    const started = Date.now();
    const raw = asObject(await fastApiRequest<unknown>('/rag/search', {
      method: 'POST',
      body: {
        query: params.query,
        topK: params.topK,
        ...(params.projectId ? { projectId: params.projectId } : {}),
      },
    }));
    const searchedAt = asDate(raw?.searchedAt);
    return {
      answer: asString(raw?.answer, 'Aucune réponse renvoyée par le service FastAPI.'),
      results: asArray(raw?.results)
        .map((row, index) => toRagSearchResult(row, index, searchedAt))
        .filter((row): row is RagSearchResult => row !== null),
      terms: [],
      meta: {
        corpusSize: 0,
        indexedSize: 0,
        filteredOut: 0,
        topK: params.topK,
        tookMs: Date.now() - started,
        engine: `FastAPI · ${asString(raw?.mode, 'simulation-lexicale')}`,
      },
    };
  },

  async listRagHistory(limit = 20): Promise<RagHistoryEntry[]> {
    const rows = await fastApiRequest<unknown>(`/rag/history?limit=${limit}`);
    return asArray(rows).map((raw, index) => {
      const at = asDate(raw.at);
      const resultIds = asStringList(raw.resultIds);
      return {
        id: `${at}#${index}`,
        userId: '',
        query: asString(raw.query),
        results: resultIds.length,
        topScore: 0,
        topPassageIds: resultIds.slice(0, 3),
        filters: { categories: [], sourceTypes: [], projectIds: [] },
        createdAt: at,
      } satisfies RagHistoryEntry;
    });
  },

  async ragStats(): Promise<RagStats> {
    const raw = asObject(await fastApiRequest<unknown>('/rag/stats'));
    return {
      documents: Math.max(0, Math.round(asNumber(raw?.documents, 0))),
      chunks: Math.max(0, Math.round(asNumber(raw?.chunks, 0))),
      searches: Math.max(0, Math.round(asNumber(raw?.searches, 0))),
      mode: asString(raw?.mode, 'simulation-lexicale'),
      simulated: raw?.simulated !== false,
    };
  },

  async analyzeImage(request: VisionRequest): Promise<VisionAnalysisResult> {
    const raw = await fastApiRequest<unknown>('/vision/analyze', { method: 'POST', body: request });
    const result = asObject(raw) ? toVisionResult(raw as Record<string, unknown>, request) : null;
    if (!result) throw new AiApiError('Le résultat d\'analyse renvoyé par FastAPI est invalide.', 0);
    return result;
  },

  async listVisionAnalysisTypes(): Promise<AiVisionAnalysisType[]> {
    const raw = asObject(await fastApiRequest<unknown>('/vision/analysis-types'));
    const types = asStringList(raw?.types);
    const allowed = types.filter((type): type is AiVisionAnalysisType =>
      (AI_VISION_TYPES as string[]).includes(type));
    // La liste de types est un contrat local, jamais un jeu de données de démo.
    return allowed.length > 0 ? allowed : [...AI_VISION_TYPES];
  },
};
