// ============================================================
// SmartSite AI – Tool calling
// Runs the registry AI tools against the demo data, shows their
// payload and keeps a persisted history of every call.
// ============================================================
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, BarChart3, CheckCircle2, ChevronDown, ChevronRight, Clock, Command,
  History, Loader2, Lock, Play, Search, ShieldAlert, Sparkles, Wrench,
} from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { DataTable, type Column } from '@/components/common/DataTable';
import { SearchFilter } from '@/components/common/SearchFilter';
import { Field, FieldGrid, SelectInput, TextInput } from '@/components/common/FormFields';
import { Can } from '@/components/common/PermissionGate';
import NavIcon from '@/components/common/NavIcon';
import { AI_TOOLS, TOOL_CATEGORIES, getTool, type AiTool, type ToolRunResult } from '@/constants/ai-tools';
import { toolCallingMockService, type ToolCallRecord, type ToolCallRecordStatus, type ToolCallStats } from '@/services/mock/tool-calling.mock-service';
import { useEffectivePermissions, useModulePermissions } from '@/hooks/usePermission';
import { useAuthStore } from '@/stores/auth-store';
import { ROLE_LABELS } from '@/constants/permissions';
import { isApiMode } from '@/lib/auth-config';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

type ParamValue = string | number | boolean;

interface Execution {
  tool: AiTool;
  parameters: Record<string, ParamValue>;
  result: ToolRunResult;
  executionTimeMs: number;
}

const HISTORY_PAGE_SIZE = 8;
// FastAPI exposes predictions/RAG/vision but no tool-calling endpoint: in API
// mode the mock registry and its local history must never run.
const API_MODE = isApiMode();

const BOOL_OPTIONS = [{ value: 'true', label: 'Oui' }, { value: 'false', label: 'Non' }];

const CALL_STATUS: Record<ToolCallRecordStatus, { label: string; className: string }> = {
  success: { label: 'Succès', className: 'bg-green-500/10 text-green-400 border-green-500/20' },
  error: { label: 'Erreur', className: 'bg-red-500/10 text-red-400 border-red-500/20' },
  blocked: { label: 'Bloqué', className: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20' },
};

const TONE_CLASS = {
  success: 'bg-green-500/10 text-green-400 border-green-500/20',
  warning: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  destructive: 'bg-destructive/10 text-destructive border-destructive/20',
};

const defaultValues = (tool: AiTool): Record<string, string> =>
  Object.fromEntries(tool.fields.map(f => [f.name, f.default === undefined ? '' : String(f.default)]));

/** Turns raw field strings into typed params, dropping empty numbers so the tool default applies. */
const toParameters = (tool: AiTool, values: Record<string, string>): Record<string, ParamValue> => {
  const out: Record<string, ParamValue> = {};
  tool.fields.forEach(field => {
    const raw = (values[field.name] ?? '').trim();
    if (field.type === 'number') {
      if (raw !== '') out[field.name] = Number(raw);
    } else if (field.type === 'boolean') {
      out[field.name] = raw === 'true';
    } else {
      out[field.name] = raw;
    }
  });
  return out;
};

const initials = (name: string) => name.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase();

export function ToolCalling() {
  const { user } = useAuthStore();
  const { can } = useModulePermissions('ai');
  const permissions = useEffectivePermissions();
  const [tab, setTab] = useState<'tools' | 'history'>('tools');
  const [tool, setTool] = useState<AiTool>(AI_TOOLS[0]);
  const [values, setValues] = useState<Record<string, string>>(() => defaultValues(AI_TOOLS[0]));
  const [panelOpen, setPanelOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [execution, setExecution] = useState<Execution | null>(null);
  const [payloadOpen, setPayloadOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [stats, setStats] = useState<ToolCallStats | null>(null);
  const [records, setRecords] = useState<ToolCallRecord[]>([]);
  const [recordsTotal, setRecordsTotal] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ tool: '', status: '', search: '' });
  const confirmedRef = useRef(false);
  // The mock services resolve through simulated latency; never update state
  // after the screen has been unmounted (avoids post-teardown React/window errors).
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const loadStats = useCallback(async () => {
    if (API_MODE) return;
    const next = await toolCallingMockService.getStats();
    if (mountedRef.current) setStats(next);
  }, []);

  const loadHistory = useCallback(async () => {
    if (API_MODE) return;
    if (mountedRef.current) setHistoryLoading(true);
    const listed = await toolCallingMockService.list({ ...filters, page, pageSize: HISTORY_PAGE_SIZE });
    if (!mountedRef.current) return;
    setRecords(listed.data);
    setRecordsTotal(listed.total);
    setHistoryLoading(false);
  }, [filters, page]);

  useEffect(() => {
    if (!can.read || API_MODE) return;
    const bootstrap = async () => {
      await toolCallingMockService.reseed();
      await loadStats();
    };
    bootstrap();
  }, [can.read, loadStats]);

  useEffect(() => {
    if (!can.read) return;
    loadHistory();
  }, [can.read, loadHistory]);

  const groupedTools = TOOL_CATEGORIES
    .map(category => ({ category, items: AI_TOOLS.filter(t => t.category === category) }))
    .filter(group => group.items.length > 0);

  const selectTool = (next: AiTool) => {
    setTool(next);
    setValues(defaultValues(next));
    setExecution(null);
    setPayloadOpen(false);
    setPanelOpen(true);
  };

  const saveRecord = async (
    parameters: Record<string, ParamValue>,
    status: ToolCallRecordStatus,
    resultSummary: string,
    rowCount: number,
    executionTimeMs: number,
    error?: string,
  ) => {
    if (!user) return;
    await toolCallingMockService.record({
      tool: tool.name,
      toolLabel: tool.label,
      parameters,
      status,
      resultSummary,
      rowCount,
      executionTimeMs,
      error,
      userId: user.id,
      userName: `${user.firstName} ${user.lastName}`,
      role: user.role,
    });
  };

  const runTool = async () => {
    if (API_MODE) { toast.info('Exécution d’outils indisponible en mode API : le service IA ne expose pas cet endpoint.'); return; }
    if (!user) return;
    const parameters = toParameters(tool, values);
    setRunning(true);
    try {
      const result = await tool.run(parameters, { user, permissions });
      const executionTimeMs = tool.simulatedDurationMs;
      setExecution({ tool, parameters, result, executionTimeMs });
      setPayloadOpen(false);
      await saveRecord(parameters, 'success', result.summary, result.rowCount, executionTimeMs);
      toast.success(`${tool.label} exécuté en ${executionTimeMs} ms`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'L\'outil n\'a pas pu être exécuté.';
      const executionTimeMs = tool.simulatedDurationMs;
      setExecution(null);
      await saveRecord(parameters, 'error', message, 0, executionTimeMs, message);
      toast.error(message);
    } finally {
      setRunning(false);
      await Promise.all([loadStats(), loadHistory()]);
    }
  };

  const handleExecute = () => {
    if (API_MODE) { toast.info('Exécution d’outils indisponible en mode API : le service IA ne expose pas cet endpoint.'); return; }
    if (!permissions.includes(tool.permission)) {
      saveRecord(
        toParameters(tool, values), 'blocked',
        `Permission « ${tool.permission} » refusée : exécution bloquée avant confirmation.`,
        0, 0, `Permission ${tool.permission} manquante`,
      ).then(() => loadStats());
      toast.error(`Permission « ${tool.permission} » refusée pour cet outil.`);
      return;
    }
    if (tool.risk === 'write') {
      confirmedRef.current = false;
      setConfirmOpen(true);
      return;
    }
    runTool();
  };

  const handleConfirm = () => {
    confirmedRef.current = true;
    setConfirmOpen(false);
    runTool();
  };

  const handleConfirmDismiss = (open: boolean) => {
    if (!open && !confirmedRef.current) {
      saveRecord(toParameters(tool, values), 'blocked', 'Exécution annulée par l\'utilisateur avant confirmation.', 0, 0);
      toast('Exécution annulée : l\'appel est tracé comme bloqué.');
    }
    setConfirmOpen(open);
  };

  const replay = (record: ToolCallRecord) => {
    const target = getTool(record.tool);
    if (!target) {
      toast.error('Cet outil n\'est plus disponible dans le registre.');
      return;
    }
    setTool(target);
    setValues(Object.fromEntries(target.fields.map(field => {
      const stored = record.parameters[field.name];
      return [field.name, stored === undefined ? defaultValues(target)[field.name] : String(stored)];
    })));
    setExecution(null);
    setTab('tools');
    setPanelOpen(true);
    toast.success(`Paramètres de « ${target.label} » restaurés`);
  };

  const historyColumns: Column<ToolCallRecord>[] = [
    {
      key: 'toolLabel',
      label: 'Outil',
      render: r => (
        <div className="min-w-0">
          <p className="text-xs font-medium truncate">{r.toolLabel}</p>
          <p className="text-[10px] font-mono text-muted-foreground truncate">{r.tool}</p>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Statut',
      render: r => <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full border whitespace-nowrap', CALL_STATUS[r.status].className)}>{CALL_STATUS[r.status].label}</span>,
    },
    {
      key: 'resultSummary',
      label: 'Résultat',
      render: r => (
        <span className="text-xs text-muted-foreground block max-w-[320px] truncate" title={r.error ?? r.resultSummary}>
          {r.error ? `${r.resultSummary} — ${r.error}` : r.resultSummary}
        </span>
      ),
    },
    { key: 'rowCount', label: 'Lignes', render: r => <span className="text-xs font-mono">{r.rowCount}</span> },
    { key: 'executionTimeMs', label: 'Durée simulée', render: r => <span className="text-xs font-mono text-muted-foreground">{r.executionTimeMs} ms</span> },
    {
      key: 'userName',
      label: 'Exécuté par',
      render: r => (
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-[9px] font-bold flex-shrink-0">
            {initials(r.userName)}
          </div>
          <div className="min-w-0">
            <p className="text-xs truncate">{r.userName}</p>
            <p className="text-[10px] text-muted-foreground truncate">{ROLE_LABELS[r.role]}</p>
          </div>
        </div>
      ),
    },
    { key: 'createdAt', label: 'Date', render: r => <span className="text-xs text-muted-foreground whitespace-nowrap">{new Date(r.createdAt).toLocaleString('fr-FR')}</span> },
    {
      key: 'replay',
      label: '',
      render: r => (
        <button
          onClick={() => replay(r)}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border text-[11px] hover:border-primary/40 hover:bg-primary/5 transition-colors"
        >
          <Play className="w-3 h-3" /> Rejouer
        </button>
      ),
    },
  ];

  const topTool = stats?.topTools[0];

  if (!can.read) {
    return (
      <DashboardLayout>
        <PageHeader
          title="Exécution d'outils IA"
          subtitle="Outils pilotés par l'assistant sur les données de démonstration"
          icon={<Command className="w-5 h-5" />}
        />
        <EmptyState
          icon={<Lock className="w-8 h-8" />}
          title="Consultation non autorisée"
          description="Votre rôle ne dispose pas de la permission ai.read : le registre d'outils et l'historique des appels restent invisibles."
        />
      </DashboardLayout>
    );
  }

  if (API_MODE) {
    return (
      <DashboardLayout>
        <PageHeader
          title="Exécution d'outils IA"
          subtitle="Registre d'outils de démonstration — non disponible en mode API"
          icon={<Command className="w-5 h-5" />}
        />
        <EmptyState
          icon={<Wrench className="w-8 h-8" />}
          title="Registre d'outils indisponible en mode API"
          description="Le service IA expose les prédictions, la recherche RAG et la vision par ordinateur, mais aucun endpoint d'exécution d'outils ni d'historique d'appels. Les pages correspondantes donnent accès aux données réelles."
        />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <PageHeader
        title="Exécution d'outils IA"
        subtitle="Les outils interrogent les données de démonstration — aucune exécution réelle côté serveur"
        icon={<Command className="w-5 h-5" />}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          title="Appels enregistrés"
          value={stats ? stats.total : '—'}
          subtitle={`${stats?.blocked ?? 0} exécution(s) bloquée(s)`}
          icon={<Command className="w-5 h-5" />}
          color="primary"
        />
        <StatCard
          title="Taux de succès"
          value={stats ? `${stats.successRate} %` : '—'}
          subtitle={stats ? `${stats.success} succès · ${stats.errors} erreurs` : undefined}
          icon={<CheckCircle2 className="w-5 h-5" />}
          color="blue"
        />
        <StatCard
          title="Temps moyen"
          value={stats ? `${stats.avgExecutionTimeMs} ms` : '—'}
          subtitle="durée simulée (fixe) déterministe"
          icon={<Clock className="w-5 h-5" />}
          color="purple"
        />
        <StatCard
          title="Outil le plus utilisé"
          value={topTool ? topTool.label : '—'}
          subtitle={topTool ? `${topTool.count} appel(s)` : 'Aucun appel pour l\'instant'}
          icon={<BarChart3 className="w-5 h-5" />}
          color="cyan"
        />
      </div>

      <div className="flex items-center gap-1 mb-5 glass-card p-1 w-fit rounded-xl">
        {([
          { key: 'tools' as const, label: `Outils (${AI_TOOLS.length})`, icon: <Wrench className="w-3.5 h-3.5" /> },
          { key: 'history' as const, label: `Historique (${stats?.total ?? 0})`, icon: <History className="w-3.5 h-3.5" /> },
        ]).map(item => (
          <button
            key={item.key}
            onClick={() => setTab(item.key)}
            className={cn(
              'flex items-center gap-1.5 px-4 py-2 text-xs rounded-lg transition-colors',
              tab === item.key ? 'bg-primary text-primary-foreground font-medium' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'tools' ? (
        <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
          {/* Tool picker – the only visible card on mobile once one is selected */}
          <div className={cn('space-y-3', panelOpen ? 'hidden lg:block' : 'block')}>
            {groupedTools.map(group => (
              <div key={group.category} className="glass-card p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">{group.category}</p>
                <div className="space-y-1">
                  {group.items.map(item => {
                    const selected = item.name === tool.name;
                    return (
                      <button
                        key={item.name}
                        onClick={() => selectTool(item)}
                        className={cn(
                          'w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left border transition-colors',
                          selected ? 'bg-primary/10 border-primary/30' : 'border-transparent hover:bg-muted/30',
                        )}
                      >
                        <span className={cn(
                          'w-7 h-7 rounded-lg border flex items-center justify-center flex-shrink-0',
                          selected ? 'bg-primary/15 text-primary border-primary/20' : 'bg-muted/40 text-muted-foreground border-border',
                        )}>
                          <NavIcon name={item.icon} className="w-3.5 h-3.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="text-xs font-medium truncate">{item.label}</span>
                            {item.risk === 'write' && <ShieldAlert className="w-3 h-3 text-orange-400 flex-shrink-0" />}
                          </span>
                          <span className="block text-[10px] font-mono text-muted-foreground truncate">{item.name}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Execution panel */}
          <div className={cn('space-y-4 min-w-0', panelOpen ? 'block' : 'hidden lg:block')}>
            <button
              onClick={() => setPanelOpen(false)}
              className="lg:hidden flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Tous les outils
            </button>

            <div className="glass-card p-4 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center flex-shrink-0">
                    <NavIcon name={tool.icon} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold truncate">{tool.label}</h2>
                    <p className="text-[10px] font-mono text-muted-foreground">{tool.name}</p>
                    <p className="text-xs text-muted-foreground mt-1">{tool.description}</p>
                  </div>
                </div>
                <span className={cn(
                  'flex items-center gap-1 text-[10px] px-2 py-1 rounded-full border whitespace-nowrap flex-shrink-0',
                  tool.risk === 'write' ? 'bg-orange-500/10 text-orange-400 border-orange-500/20' : 'bg-muted/50 text-muted-foreground border-border',
                )}>
                  {tool.risk === 'write' ? 'Action sensible' : 'Lecture seule'}
                </span>
              </div>

              <div className="space-y-3 border-t border-border pt-4">
                <FieldGrid cols={2}>
                  {tool.fields.map(field => (
                    <Field key={field.name} label={field.label} required={field.required} hint={field.help}>
                      {field.type === 'text' || field.type === 'number' ? (
                        <TextInput
                          type={field.type === 'number' ? 'number' : 'text'}
                          value={values[field.name] ?? ''}
                          placeholder={field.placeholder}
                          onChange={e => setValues(prev => ({ ...prev, [field.name]: e.target.value }))}
                        />
                      ) : (
                        <SelectInput
                          value={values[field.name] ?? ''}
                          options={field.options ?? (field.type === 'boolean' ? BOOL_OPTIONS : [])}
                          onChange={e => setValues(prev => ({ ...prev, [field.name]: e.target.value }))}
                        />
                      )}
                    </Field>
                  ))}
                </FieldGrid>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Can permission="ai.use" disabledHint="Exécution réservée aux rôles disposant de ai.use">
                    <button
                      onClick={handleExecute}
                      disabled={running}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60 transition-colors"
                    >
                      {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                      Exécuter
                    </button>
                  </Can>
                  <button
                    onClick={() => { setValues(defaultValues(tool)); setExecution(null); }}
                    className="px-3 py-2 rounded-xl border border-border text-xs text-muted-foreground hover:bg-muted/50 transition-colors"
                  >
                    Réinitialiser les paramètres
                  </button>
                  {tool.risk === 'write' && (
                    <span className="ml-auto text-[11px] text-muted-foreground">Une confirmation est demandée avant exécution.</span>
                  )}
                </div>
              </div>
            </div>

            {execution ? (
              <div className="glass-card p-4 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0" />
                    <p className="text-sm font-semibold truncate">Résultat renvoyé par l'assistant</p>
                  </div>
                  <span className="text-[10px] font-mono text-muted-foreground flex-shrink-0">{execution.executionTimeMs} ms</span>
                </div>

                <p className="text-sm text-foreground">{execution.result.summary}</p>

                {execution.result.highlights && execution.result.highlights.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {execution.result.highlights.map(h => (
                      <span key={h.label} className={cn(
                        'rounded-full border px-2.5 py-1 text-[10px]',
                        h.tone ? TONE_CLASS[h.tone] : 'bg-muted/50 text-muted-foreground border-border',
                      )}>
                        <span className="uppercase tracking-wide opacity-70">{h.label} · </span>
                        <span className="font-semibold">{h.value}</span>
                      </span>
                    ))}
                  </div>
                )}

                {execution.result.rows.length > 0 ? (
                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border bg-muted/20">
                          {execution.result.columns.map(col => (
                            <th key={col.key} className="text-left px-3 py-2 font-semibold uppercase tracking-wide text-muted-foreground whitespace-nowrap">
                              {col.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {execution.result.rows.map((row, index) => (
                          <tr key={index} className="border-b border-border/50 last:border-0 hover:bg-muted/20">
                            {execution.result.columns.map(col => (
                              <td key={col.key} className="px-3 py-2 whitespace-nowrap">{row[col.key]}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState
                    icon={<Search className="w-8 h-8" />}
                    title="Aucune ligne renvoyée"
                    description="Les paramètres transmis ne correspondent à aucune donnée du jeu de démonstration."
                  />
                )}

                <div className="border-t border-border pt-3">
                  <button
                    onClick={() => setPayloadOpen(open => !open)}
                    className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {payloadOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    Payload JSON brut ({JSON.stringify({ tool: execution.tool.name, parameters: execution.parameters, result: execution.result }).length.toLocaleString('fr-FR')} caractères)
                  </button>
                  {payloadOpen && (
                    <pre className="mt-2 p-3 rounded-xl bg-muted/30 border border-border text-[11px] font-mono text-muted-foreground overflow-x-auto max-h-80">
                      {JSON.stringify({ tool: execution.tool.name, parameters: execution.parameters, result: execution.result }, null, 2)}
                    </pre>
                  )}
                </div>
              </div>
            ) : (
              <div className="glass-card p-6 text-center">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto mb-3 text-primary">
                  <Sparkles className="w-5 h-5" />
                </div>
                <p className="text-sm font-medium">Aucun résultat pour l'instant</p>
                <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                  Ajustez les paramètres ci-dessus puis lancez l'exécution. Les services appelés appartiennent au jeu de démonstration : les données restent en local.
                </p>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <SearchFilter
            value={filters.search}
            onChange={v => { setFilters(prev => ({ ...prev, search: v })); setPage(1); }}
            placeholder="Rechercher un outil, un utilisateur, un résultat…"
            filters={[
              {
                key: 'tool',
                label: 'Outil',
                value: filters.tool,
                onChange: v => { setFilters(prev => ({ ...prev, tool: v })); setPage(1); },
                options: AI_TOOLS.map(t => ({ value: t.name, label: t.label })),
              },
              {
                key: 'status',
                label: 'Statut',
                value: filters.status,
                onChange: v => { setFilters(prev => ({ ...prev, status: v })); setPage(1); },
                options: Object.entries(CALL_STATUS).map(([value, meta]) => ({ value, label: meta.label })),
              },
            ]}
          />

          <DataTable
            columns={historyColumns}
            data={records}
            loading={historyLoading}
            rowKey={r => r.id}
            page={page}
            pageSize={HISTORY_PAGE_SIZE}
            total={recordsTotal}
            onPageChange={setPage}
            emptyMessage="Aucun appel d'outil enregistré pour ces filtres"
          />
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={handleConfirmDismiss}
        title={`Confirmer « ${tool.label} »`}
        description={`Cet outil est classé comme une action sensible. Après confirmation, il écrira réellement dans le jeu de démonstration (${tool.name}), consignera l'action dans le journal d'audit et enverra une notification locale. Aucun serveur n'est contacté.`}
        confirmLabel="Confirmer l'écriture"
        cancelLabel="Annuler"
        onConfirm={handleConfirm}
      />
    </DashboardLayout>
  );
}

export default ToolCalling;
