// ============================================================
// SmartSite AI – Prédictions
// Modèle de règles déterministe sur les données de démonstration,
// avec boucle d'action : création réelle d'une tâche préventive.
// ============================================================
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, ArrowUpDown, Brain, Building2, CheckCircle2, ClipboardList, DollarSign,
  ExternalLink, Loader2, Minus, Package, RefreshCw, ShieldCheck, TrendingDown, TrendingUp, Truck,
} from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { StatusBadge } from '@/components/common/StatusBadge';
import { aiMockService, type PredictionAction } from '@/services/mock/ai.mock-service';
import { projectsMockService } from '@/services/mock/projects.mock-service';
import { aiApiService, aiErrorMessage } from '@/services/api/ai.api-service';
import { isApiMode } from '@/lib/auth-config';
import { useAuthStore } from '@/stores/auth-store';
import type { AIPrediction, Project } from '@/types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const ENGINE = 'SmartSite-Rules v2.4';
const API_MODE = isApiMode();

const TYPE_ORDER = ['delay', 'budget_overrun', 'stockout', 'risk_score', 'supplier_performance', 'material_forecast', 'anomaly'];

const TYPE_LABELS: Record<string, string> = {
  stockout: 'Rupture de stock', delay: 'Retard projet', budget_overrun: 'Dépassement budget',
  material_forecast: 'Prévision matériaux', supplier_performance: 'Performance fournisseur',
  risk_score: 'Score de risque', anomaly: 'Anomalie détectée',
};

const TYPE_ICONS: Record<string, React.ReactNode> = {
  stockout: <Package className="w-5 h-5" />, delay: <Building2 className="w-5 h-5" />,
  budget_overrun: <DollarSign className="w-5 h-5" />, material_forecast: <TrendingUp className="w-5 h-5" />,
  supplier_performance: <Truck className="w-5 h-5" />, risk_score: <ShieldCheck className="w-5 h-5" />,
  anomaly: <AlertTriangle className="w-5 h-5" />,
};

const TYPE_COLORS: Record<string, string> = {
  stockout: 'bg-red-500/10 text-red-400 border-red-500/20',
  delay: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  budget_overrun: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  material_forecast: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  supplier_performance: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  risk_score: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
  anomaly: 'bg-red-500/10 text-red-400 border-red-500/20',
};

type SortKey = 'confidence' | 'type' | 'date';

const SORT_LABELS: Record<SortKey, string> = { confidence: 'Confiance', type: 'Type', date: 'Date' };

/** Type filter chips always keep the whole list visible. */
const SORT_KEYS: SortKey[] = ['confidence', 'type', 'date'];

const CRITICAL_TYPES = ['stockout', 'anomaly'];

const confidenceVariant = (value: number) => (value >= 85 ? 'high' : value >= 70 ? 'medium' : 'low');

/** Deep link to the record the prediction was computed from. */
function sourceLinkOf(pred: AIPrediction): string | null {
  if (!pred.resourceId) return null;
  if (pred.resourceType === 'Project') return `/projects/${pred.resourceId}`;
  if (pred.resourceType === 'Material') return '/materials';
  if (pred.resourceType === 'Supplier') return '/suppliers';
  return null;
}

function ConfidenceBar({ value }: { value: number }) {
  const color = value >= 85 ? 'bg-green-400' : value >= 70 ? 'bg-yellow-400' : 'bg-orange-400';
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
        <div className={cn('h-full rounded-full', color)} style={{ width: `${value}%` }} />
      </div>
      <span className="text-xs font-bold w-8 text-right">{value}%</span>
    </div>
  );
}

interface PredictionCardProps {
  pred: AIPrediction;
  action?: PredictionAction;
  canCreate: boolean;
  createHint: string;
  onCreate: (pred: AIPrediction) => void;
}

function PredictionCard({ pred, action, canCreate, createHint, onCreate }: PredictionCardProps) {
  const [expanded, setExpanded] = useState(false);
  const TrendIcon = pred.trend === 'up' ? TrendingUp : pred.trend === 'down' ? TrendingDown : Minus;
  const trendColor = pred.type === 'stockout' || pred.type === 'budget_overrun' || pred.type === 'delay' || pred.type === 'anomaly'
    ? (pred.trend === 'up' ? 'text-destructive' : pred.trend === 'down' ? 'text-green-400' : 'text-muted-foreground')
    : (pred.trend === 'up' ? 'text-green-400' : pred.trend === 'down' ? 'text-destructive' : 'text-muted-foreground');
  const source = sourceLinkOf(pred);

  return (
    <div className="glass-card overflow-hidden hover:shadow-lg transition-all flex flex-col">
      <div className="p-5 flex-1">
        <div className="flex items-start gap-3 mb-3">
          <div className={cn('w-10 h-10 rounded-xl border flex items-center justify-center flex-shrink-0', TYPE_COLORS[pred.type])}>
            {TYPE_ICONS[pred.type]}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full border', TYPE_COLORS[pred.type])}>
                {TYPE_LABELS[pred.type]}
              </span>
              <TrendIcon className={cn('w-3.5 h-3.5', trendColor)} />
            </div>
            <h3 className="text-sm font-semibold leading-tight">{pred.title}</h3>
          </div>
        </div>

        <div className="mb-3">
          <p className="text-xs text-muted-foreground mb-1">Prédiction</p>
          <p className="text-sm font-medium text-foreground">{pred.prediction}</p>
        </div>

        <div className="mb-3">
          <div className="flex justify-between text-xs text-muted-foreground mb-1">
            <span>Indice de confiance</span>
          </div>
          <ConfidenceBar value={pred.confidence} />
        </div>

        <p className="text-xs text-muted-foreground line-clamp-2">{pred.description}</p>

        <button
          onClick={() => setExpanded(!expanded)}
          className="mt-3 text-xs text-primary hover:underline flex items-center gap-1"
        >
          {expanded ? 'Voir moins' : 'Voir détails'}
        </button>
      </div>

      {expanded && (
        <div className="px-5 pb-5 pt-0 border-t border-border space-y-4">
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Facteurs influents</p>
            <ul className="space-y-1">
              {pred.factors.map((f, i) => (
                <li key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                  <span className="text-primary mt-0.5">•</span>
                  {f}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Recommandation</p>
            <p className="text-xs text-foreground bg-primary/5 border border-primary/10 rounded-lg p-3 leading-relaxed">{pred.recommendation}</p>
          </div>
          <div className="flex items-center justify-between text-[10px] text-muted-foreground">
            <span>Modèle : {pred.modelVersion}</span>
            <span>Prédit le {new Date(pred.predictedAt).toLocaleDateString('fr-FR')}</span>
          </div>
        </div>
      )}

      <div className="px-5 py-4 mt-auto border-t border-border space-y-2">
        {action ? (
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-green-400 mt-0.5 flex-shrink-0" />
            <Link
              to={`/projects/${action.projectId}`}
              className="text-xs text-green-400 hover:underline leading-snug"
            >
              Tâche créée : {action.taskTitle}
            </Link>
          </div>
        ) : (
          <button
            onClick={() => onCreate(pred)}
            disabled={!canCreate}
            title={canCreate ? 'Crée une tâche réelle dans le module Planning' : createHint}
            className={cn(
              'w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-colors',
              canCreate
                ? 'border-primary/30 bg-primary/5 text-primary hover:bg-primary/10'
                : 'border-border text-muted-foreground opacity-60 cursor-not-allowed',
            )}
          >
            <ClipboardList className="w-3.5 h-3.5" /> Créer une tâche préventive
          </button>
        )}

        {source && (
          <Link
            to={source}
            className="flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
          >
            <ExternalLink className="w-3 h-3" /> Ouvrir la donnée source
          </Link>
        )}
      </div>
    </div>
  );
}

interface ActionsPanelProps {
  actions: PredictionAction[];
  predictions: AIPrediction[];
}

function PreventiveActionsPanel({ actions, predictions }: ActionsPanelProps) {
  const byPrediction = useMemo(() => new Map(predictions.map(p => [p.id, p])), [predictions]);

  return (
    <div className="glass-card p-4 mb-6">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <ClipboardList className="w-4 h-4 text-primary" />
          <h2 className="text-sm font-semibold">Plan d'actions préventives</h2>
        </div>
        <span className="text-[11px] text-muted-foreground">{actions.length} tâche(s) créée(s)</span>
      </div>

      {actions.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="w-8 h-8" />}
          title="Aucune action préventive"
          description={API_MODE
            ? 'Aucune tâche préventive n’est disponible en mode API : FastAPI ne expose pas d’endpoint de création de tâches.'
            : 'Depuis une prédiction, « Créer une tâche préventive » inscrit une tâche réelle dans le planning du projet concerné.'}
          className="py-8"
        />
      ) : (
        <ul className="space-y-2">
          {actions.map(action => {
            const pred = byPrediction.get(action.predictionId);
            return (
              <li key={action.id} className="rounded-xl border border-border p-3 flex flex-wrap items-start gap-3">
                <span className={cn(
                  'w-8 h-8 rounded-lg border flex items-center justify-center flex-shrink-0',
                  pred ? TYPE_COLORS[pred.type] : 'bg-muted/40 text-muted-foreground border-border',
                )}>
                  {pred ? TYPE_ICONS[pred.type] : <ClipboardList className="w-4 h-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold truncate">{action.taskTitle}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {pred ? `${TYPE_LABELS[pred.type]} · ${pred.prediction}` : `Prédiction ${action.predictionId} non conservée au dernier recalcul`}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    {pred && <StatusBadge status={confidenceVariant(pred.confidence)} label={`Confiance ${pred.confidence} %`} size="sm" />}
                    <span className="text-[10px] text-muted-foreground">
                      Créée le {new Date(action.createdAt).toLocaleString('fr-FR')}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <Link to={`/projects/${action.projectId}`} className="text-[11px] text-primary hover:underline">
                    Projet
                  </Link>
                  <Link to="/planning" className="text-[11px] text-primary hover:underline">
                    Planning
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function AIPredictions() {
  const { user } = useAuthStore();
  const [predictions, setPredictions] = useState<AIPrediction[]>([]);
  const [actions, setActions] = useState<PredictionAction[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [computedAt, setComputedAt] = useState<number | null>(null);
  const [apiMeta, setApiMeta] = useState<{ mode: string; simulated: boolean } | null>(null);
  const [typeFilter, setTypeFilter] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('confidence');
  const [pending, setPending] = useState<AIPrediction | null>(null);
  const [creating, setCreating] = useState(false);
  const creatingRef = useRef(false);

  const load = useCallback(async ({ refresh = false }: { refresh?: boolean } = {}) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    try {
      if (API_MODE) {
        // Instantané réel (NestJS) → POST FastAPI. Aucune donnée de démo ici.
        const result = await aiApiService.recomputePredictions();
        setPredictions(result.predictions);
        setActions([]);
        setProjects(result.projects);
        setComputedAt(result.generatedAt);
        setApiMeta({ mode: result.mode, simulated: result.simulated });
        return;
      }
      // L'ensemble complet est toujours chargé : le filtre de type est appliqué ici.
      const [data, listed, projectList] = await Promise.all([
        aiMockService.getPredictions(),
        aiMockService.listPredictionActions(),
        projectsMockService.getAll(),
      ]);
      setPredictions(data);
      setActions(listed);
      setProjects(projectList);
      setComputedAt(Date.now());
    } catch (error) {
      if (!API_MODE) throw error;
      // Pas de repli mock : une erreur 401/403 est explicitement signalée.
      toast.error(aiErrorMessage(error, 'Recalcul des prédictions impossible.'));
      setPredictions([]);
      setActions([]);
      setProjects([]);
      setComputedAt(null);
      setApiMeta(null);
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const busy = loading || refreshing;
  const canCreate = !API_MODE && !!user && projects.length > 0;
  const createHint = API_MODE
    ? 'Création indisponible en mode API (aucun endpoint FastAPI dédié).'
    : !user
      ? 'Session utilisateur requise.'
      : 'Aucun projet disponible pour rattacher la tâche préventive.';

  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    predictions.forEach(p => { counts[p.type] = (counts[p.type] ?? 0) + 1; });
    return counts;
  }, [predictions]);

  const actionByPrediction = useMemo(() => {
    const map = new Map<string, PredictionAction>();
    actions.forEach(a => { if (!map.has(a.predictionId)) map.set(a.predictionId, a); });
    return map;
  }, [actions]);

  const visible = useMemo(() => {
    const filtered = typeFilter ? predictions.filter(p => p.type === typeFilter) : [...predictions];
    return filtered.sort((a, b) => {
      if (sortBy === 'confidence') return b.confidence - a.confidence;
      if (sortBy === 'type') {
        return (TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type)) || b.confidence - a.confidence;
      }
      return new Date(b.predictedAt).getTime() - new Date(a.predictedAt).getTime();
    });
  }, [predictions, typeFilter, sortBy]);

  const handleCreate = async () => {
    if (API_MODE) {
      toast.info('Création de tâche préventive indisponible en mode API.');
      setPending(null);
      return;
    }
    if (!pending || !user || creatingRef.current) return;
    creatingRef.current = true;
    setCreating(true);
    try {
      const action = await aiMockService.createPreventiveTask(pending, user.id);
      toast.success(`Tâche préventive créée : ${action.taskTitle}`);
      setActions(await aiMockService.listPredictionActions());
      setPending(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'La tâche préventive n\'a pas pu être créée.');
      setPending(null);
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  };

  const highConf = predictions.filter(p => p.confidence >= 85).length;
  const criticalPreds = predictions.filter(p => CRITICAL_TYPES.includes(p.type)).length;

  return (
    <DashboardLayout>
      <PageHeader
        title="Prédictions ML"
        subtitle={API_MODE
          ? 'Scores recalculés par le service FastAPI à partir des données NestJS'
          : 'Modèles de risque recalculés sur les données du site de démonstration'}
        icon={<Brain className="w-5 h-5" />}
        actions={
          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Dernier recalcul</p>
              <p className="text-xs font-mono text-foreground">
                {computedAt ? new Date(computedAt).toLocaleString('fr-FR') : '—'}
              </p>
            </div>
            <button
              onClick={() => load({ refresh: true })}
              disabled={busy}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-border text-sm hover:bg-muted/50 disabled:opacity-60"
            >
              {refreshing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              {refreshing ? 'Recalcul…' : 'Actualiser'}
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Total prédictions" value={predictions.length} icon={<Brain className="w-5 h-5" />} color="primary" />
        <StatCard title="Haute confiance" value={highConf} subtitle="≥ 85%" icon={<TrendingUp className="w-5 h-5" />} color="blue" />
        <StatCard title="Alertes critiques" value={criticalPreds} subtitle="Rupture · anomalie" icon={<AlertTriangle className="w-5 h-5" />} color="red" />
        <StatCard title="Actions préventives" value={actions.length} subtitle="Tâches réelles créées" icon={<ClipboardList className="w-5 h-5" />} color="purple" />
      </div>

      {/* Disclaimer banner */}
      <div className="flex items-center gap-3 p-3 mb-3 rounded-xl bg-yellow-500/5 border border-yellow-500/20">
        <AlertTriangle className="w-4 h-4 text-yellow-400 flex-shrink-0" />
        <p className="text-xs text-muted-foreground">
          {API_MODE ? (
            <>
              <strong className="text-yellow-400">Mode API</strong> — Les scores proviennent du service FastAPI
              {' '}(<strong className="text-foreground">{apiMeta?.mode ?? 'regles-explicables'}</strong>){apiMeta?.simulated ? ', en simulation déterministe' : ''} :
              aucun modèle entraîné n'est exécuté, les règles portent sur les projets et matériaux réels transmis.
            </>
          ) : (
            <>
              <strong className="text-yellow-400">Mode démonstration</strong> — Le moteur <strong className="text-foreground">{ENGINE}</strong> est un
              jeu de règles déterministes appliqué aux données de démonstration, pas un modèle ML entraîné. En production, ces scores
              seraient produits par des modèles entraînés sur vos données réelles.
            </>
          )}
        </p>
      </div>
      <p className="text-[11px] text-muted-foreground mb-5">
        {API_MODE
          ? `Chaque actualisation envoie un instantané réel au service FastAPI (${predictions.length} prédictions issues de ${projects.length} projet(s)). La création de tâches préventives n'est pas disponible via cet endpoint.`
          : `Chaque actualisation relance les modèles (${predictions.length} prédictions issues de ${projects.length} projet(s)) puis rafraîchit le plan d'actions. « Créer une tâche préventive » écrit une tâche réelle dans le module Planning.`}
      </p>

      <PreventiveActionsPanel actions={actions} predictions={predictions} />

      {/* Filter + sort */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <button
          onClick={() => setTypeFilter('')}
          className={cn('px-3 py-1.5 rounded-xl text-xs border transition-colors', !typeFilter ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground hover:border-primary/30')}
        >
          Toutes ({predictions.length})
        </button>
        {TYPE_ORDER.map(v => {
          const count = typeCounts[v] ?? 0;
          if (count === 0) return null;
          return (
            <button
              key={v}
              onClick={() => setTypeFilter(v)}
              className={cn('px-3 py-1.5 rounded-xl text-xs border transition-colors', typeFilter === v ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground hover:border-primary/30')}
            >
              {TYPE_LABELS[v]} ({count})
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-5">
        <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">
          <ArrowUpDown className="w-3.5 h-3.5" /> Trier par
        </span>
        {SORT_KEYS.map(key => (
          <button
            key={key}
            onClick={() => setSortBy(key)}
            className={cn('px-2.5 py-1 rounded-lg text-[11px] border transition-colors', sortBy === key ? 'bg-primary/15 text-primary border-primary/30' : 'border-border text-muted-foreground hover:border-primary/30')}
          >
            {SORT_LABELS[key]}
          </button>
        ))}
        <span className="ml-auto text-[11px] text-muted-foreground">
          {visible.length} prédictions affichée(s){typeFilter ? ` · filtre ${TYPE_LABELS[typeFilter]}` : ''}
        </span>
      </div>

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="glass-card h-72 animate-pulse" />)}
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Brain className="w-8 h-8" />}
          title="Aucune prédiction pour ce filtre"
          description="Les modèles n'ont déclenché aucune alerte sur cette catégorie pour les données actuelles."
          action={<button onClick={() => setTypeFilter('')} className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm">Toutes les prédictions</button>}
        />
      ) : (
        <div className={cn('grid sm:grid-cols-2 lg:grid-cols-3 gap-4 transition-opacity', refreshing && 'opacity-60 pointer-events-none')}>
          {visible.map(pred => (
            <PredictionCard
              key={pred.id}
              pred={pred}
              action={actionByPrediction.get(pred.id)}
              canCreate={canCreate}
              createHint={createHint}
              onCreate={setPending}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!pending}
        onOpenChange={open => { if (!open && !creatingRef.current) setPending(null); }}
        title="Créer une tâche préventive"
        description={`Cette action inscrit une tâche réelle « [Préventif IA] ${pending?.title ?? ''} » dans le planning du projet concerné, avec une échéance à 7 jours et une priorité déduite de l'indice de confiance (${pending?.confidence ?? 0} %).`}
        confirmLabel={creating ? 'Création…' : 'Créer la tâche'}
        cancelLabel="Annuler"
        onConfirm={handleCreate}
      />
    </DashboardLayout>
  );
}
