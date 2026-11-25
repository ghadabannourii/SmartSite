import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, Download, TrendingUp, Package, ShoppingCart, ShieldCheck, Users, RefreshCw } from 'lucide-react';
import { BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, AreaChart, Area } from 'recharts';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePermission } from '@/hooks/usePermission';
import { isApiMode } from '@/lib/auth-config';
import { projectsService } from '@/services/projects.service';
import {
  REPORT_METRICS,
  REPORT_METRIC_LABELS,
  reportsService,
  type ReportDataset,
  type ReportGroupBy,
  type ReportMetric,
} from '@/services/reports.service';
import type { Project } from '@/types';
import { toast } from 'sonner';

const DAY = 86_400_000;
const COLORS = ['hsl(122,39%,49%)', 'hsl(210,79%,51%)', 'hsl(36,100%,50%)', 'hsl(0,72%,51%)', 'hsl(280,65%,60%)'];
const GROUP_LABELS: Record<ReportGroupBy, string> = { project: 'Projet', client: 'Client', period: 'Période' };
const DEFAULT_METRICS: ReportMetric[] = [
  'progress', 'plannedProgress', 'budget', 'spent', 'burnRate',
  'tasks', 'tasksDone', 'tasksOverdue', 'incidents', 'incidentsCritical',
  'orders', 'ordersValue', 'ordersLate', 'riskScore',
];
const PERCENT_METRICS = new Set<ReportMetric>(['progress', 'plannedProgress', 'burnRate', 'riskScore']);
const MONEY_METRICS = new Set<ReportMetric>(['budget', 'spent', 'ordersValue']);
const numberFormatter = new Intl.NumberFormat('fr-FR');

type ProcurementSeries = Awaited<ReturnType<typeof reportsService.getProcurementSeries>>;
type IncidentSeries = Awaited<ReturnType<typeof reportsService.getIncidentsByCategorySeries>>;

const isoDate = (date: Date) => date.toISOString().slice(0, 10);

function count(value: number): string {
  return Number.isFinite(value) ? numberFormatter.format(Math.round(value)) : '—';
}

function percent(value: number): string {
  return Number.isFinite(value) ? `${value.toFixed(1).replace('.', ',')} %` : '—';
}

function money(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace('.', ',')} M DT`;
  if (Math.abs(value) >= 1_000) return `${Math.round(value / 1_000)} K DT`;
  return `${Math.round(value)} DT`;
}

function delta(current: number, previous: number): number | null {
  if (!Number.isFinite(previous) || previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

function compare(current: number, previous: number): string {
  const value = delta(current, previous);
  if (value === null) return 'nouveau';
  return `${value > 0 ? '+' : ''}${value.toFixed(1).replace('.', ',')} %`;
}

function formatMetric(metric: ReportMetric, value: string | number): string {
  if (typeof value !== 'number') return value;
  if (PERCENT_METRICS.has(metric)) return percent(value);
  if (MONEY_METRICS.has(metric)) return money(value);
  return count(value);
}

export default function Reports() {
  const canExport = usePermission('reports.export');
  const [from, setFrom] = useState(() => isoDate(new Date(Date.now() - 179 * DAY)));
  const [to, setTo] = useState(() => isoDate(new Date()));
  const [preset, setPreset] = useState('6m');
  const [groupBy, setGroupBy] = useState<ReportGroupBy>('project');
  const [projectId, setProjectId] = useState('');
  const [metrics, setMetrics] = useState<ReportMetric[]>(DEFAULT_METRICS);
  const [projects, setProjects] = useState<Project[]>([]);
  const [dataset, setDataset] = useState<ReportDataset | null>(null);
  const [previous, setPrevious] = useState<ReportDataset | null>(null);
  const [procurement, setProcurement] = useState<ProcurementSeries | null>(null);
  const [incidents, setIncidents] = useState<IncidentSeries | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const visibleMetrics = useMemo(() => metrics.length > 0 ? metrics : REPORT_METRICS, [metrics]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const days = Math.max(1, Math.round((new Date(to).getTime() - new Date(from).getTime()) / DAY) + 1);
    const previousTo = new Date(new Date(from).getTime() - DAY);
    const previousFrom = new Date(previousTo.getTime() - (days - 1) * DAY);
    const projectIds = projectId ? [projectId] : undefined;

    try {
      const [current, prior, procurementSeries, incidentSeries] = await Promise.all([
        reportsService.getReportDataset({ from, to, groupBy, preset, projectIds }),
        reportsService.getReportDataset({
          from: isoDate(previousFrom), to: isoDate(previousTo), groupBy, preset: 'comparaison', projectIds,
        }),
        reportsService.getProcurementSeries(from, to),
        reportsService.getIncidentsByCategorySeries(from, to),
      ]);
      setDataset(current);
      setPrevious(prior);
      setProcurement(procurementSeries);
      setIncidents(incidentSeries);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger les rapports.');
    } finally {
      setLoading(false);
    }
  }, [from, to, groupBy, projectId, preset]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void projectsService.getAll().then(setProjects); }, []);

  const applyPreset = (value: string) => {
    setPreset(value);
    if (value === 'custom') return;
    const days = value === '1m' ? 30 : value === '3m' ? 90 : value === '12m' ? 365 : 180;
    const end = new Date();
    setFrom(isoDate(new Date(end.getTime() - (days - 1) * DAY)));
    setTo(isoDate(end));
  };

  const toggleMetric = (metric: ReportMetric) => {
    setMetrics(current => {
      if (current.includes(metric)) {
        return current.length === 1 ? current : current.filter(item => item !== metric);
      }
      return REPORT_METRICS.filter(item => item === metric || current.includes(item));
    });
  };

  const exportCsv = () => {
    if (!dataset || !canExport) return;
    const csv = reportsService.toCsv(dataset.rows, visibleMetrics, GROUP_LABELS[groupBy]);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `smartsite-rapport-${groupBy}-${from}-${to}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success(`Export CSV téléchargé · ${dataset.rows.length} ligne(s)`);
  };

  const kpis = dataset?.kpis;
  const priorKpis = previous?.kpis;

  const comparisonRows = dataset && previous ? [
    { label: 'Avancement moyen', current: kpis!.avgProgress, previous: priorKpis!.avgProgress, unit: '%' as const },
    { label: 'Tâches terminées', current: kpis!.tasksDoneInPeriod, previous: priorKpis!.tasksDoneInPeriod, unit: '' as const },
    { label: 'Incidents', current: kpis!.incidentsInPeriod, previous: priorKpis!.incidentsInPeriod, unit: '' as const },
    { label: 'Commandes', current: kpis!.ordersInPeriod, previous: priorKpis!.ordersInPeriod, unit: '' as const },
    { label: 'Montant commandes', current: kpis!.ordersValueInPeriod, previous: priorKpis!.ordersValueInPeriod, unit: 'DT' as const },
  ] : [];

  const renderComparisonValue = (value: number, unit: '' | '%' | 'DT') => {
    if (unit === '%') return percent(value);
    if (unit === 'DT') return money(value);
    return count(value);
  };

  return (
    <DashboardLayout>
      <PageHeader
        title="Analytiques & Rapports"
        subtitle={isApiMode()
          ? 'Agrégations calculées sur les données réelles · comparaison avec la période précédente'
          : 'Agrégations calculées sur les données de la démo · comparaison avec la période précédente'}
        icon={<BarChart3 className="w-5 h-5" />}
        actions={
          <button
            onClick={exportCsv}
            disabled={!dataset || loading || !canExport}
            title={canExport ? 'Télécharger un fichier CSV réel' : 'Permission reports.export requise'}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-border text-sm hover:bg-muted/50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="w-4 h-4" /> Exporter CSV
          </button>
        }
      />

      <div className="glass-card p-4 mb-5 space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Période
            <select
              value={preset}
              onChange={e => applyPreset(e.target.value)}
              className="h-9 px-2 rounded-xl bg-muted/40 border border-border text-xs text-foreground min-w-[130px]"
            >
              <option value="1m">30 jours</option>
              <option value="3m">3 mois</option>
              <option value="6m">6 mois</option>
              <option value="12m">12 mois</option>
              <option value="custom">Personnalisée</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Du
            <input
              type="date"
              value={from}
              onChange={e => { setFrom(e.target.value); setPreset('custom'); }}
              className="h-9 px-2 rounded-xl bg-muted/40 border border-border text-xs text-foreground"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Au
            <input
              type="date"
              value={to}
              onChange={e => { setTo(e.target.value); setPreset('custom'); }}
              className="h-9 px-2 rounded-xl bg-muted/40 border border-border text-xs text-foreground"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Regroupement
            <select
              value={groupBy}
              onChange={e => setGroupBy(e.target.value as ReportGroupBy)}
              className="h-9 px-2 rounded-xl bg-muted/40 border border-border text-xs text-foreground min-w-[130px]"
            >
              <option value="project">Par projet</option>
              <option value="client">Par client</option>
              <option value="period">Par période</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Chantier
            <select
              value={projectId}
              onChange={e => setProjectId(e.target.value)}
              className="h-9 px-2 rounded-xl bg-muted/40 border border-border text-xs text-foreground min-w-[180px] max-w-[260px]"
            >
              <option value="">Tous les chantiers</option>
              {projects.map(project => <option key={project.id} value={project.id}>{project.code} · {project.name}</option>)}
            </select>
          </label>
          <button
            onClick={() => void load()}
            className="h-9 px-3 rounded-xl border border-border text-xs flex items-center gap-1.5 hover:bg-muted/50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Actualiser
          </button>
          {loading && <span className="text-[11px] text-muted-foreground pb-2">Calcul en cours…</span>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 border-t border-border/50 pt-3">
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground mr-1">Colonnes :</span>
          {REPORT_METRICS.map(metric => (
            <label
              key={metric}
              className={`flex items-center gap-1 px-2 py-1 rounded-full border text-[10px] cursor-pointer ${
                metrics.includes(metric) ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border text-muted-foreground'
              }`}
            >
              <input
                type="checkbox"
                checked={metrics.includes(metric)}
                onChange={() => toggleMetric(metric)}
                className="h-3 w-3"
              />
              {REPORT_METRIC_LABELS[metric]}
            </label>
          ))}
        </div>
      </div>

      {error && (
        <div className="glass-card p-4 mb-5 text-xs text-destructive border border-destructive/30">{error}</div>
      )}

      {loading && !dataset && (
        <div className="glass-card p-8 text-center text-sm text-muted-foreground">Chargement des agrégations…</div>
      )}

      {dataset && kpis && (
        <Tabs defaultValue="projects">
          <TabsList className="glass-card p-1 mb-5 flex-wrap h-auto">
            <TabsTrigger value="projects" className="text-xs"><TrendingUp className="w-3.5 h-3.5 mr-1" />Projets</TabsTrigger>
            <TabsTrigger value="materials" className="text-xs"><Package className="w-3.5 h-3.5 mr-1" />Matériaux</TabsTrigger>
            <TabsTrigger value="procurement" className="text-xs"><ShoppingCart className="w-3.5 h-3.5 mr-1" />Achats</TabsTrigger>
            <TabsTrigger value="incidents" className="text-xs"><ShieldCheck className="w-3.5 h-3.5 mr-1" />QHSE</TabsTrigger>
          </TabsList>

          <TabsContent value="projects" className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                title="Avancement moyen"
                value={percent(kpis.avgProgress)}
                subtitle={`Variation : ${compare(kpis.avgProgress, priorKpis?.avgProgress ?? 0)}`}
                icon={<TrendingUp className="w-5 h-5" />}
                color="primary"
              />
              <StatCard
                title="Consommation budget"
                value={percent(kpis.budget > 0 ? (kpis.spent / kpis.budget) * 100 : 0)}
                subtitle={`${money(kpis.spent)} sur ${money(kpis.budget)}`}
                icon={<BarChart3 className="w-5 h-5" />}
                color="blue"
              />
              <StatCard
                title="Tâches terminées"
                value={`${count(kpis.tasksDoneInPeriod)}/${count(kpis.tasksInPeriod)}`}
                subtitle={`${count(kpis.tasksOverdueInPeriod)} en retard`}
                icon={<Users className="w-5 h-5" />}
                color="cyan"
              />
              <StatCard
                title="Incidents graves"
                value={count(kpis.criticalIncidentsInPeriod)}
                subtitle={`${count(kpis.incidentsInPeriod)} incidents au total`}
                icon={<ShieldCheck className="w-5 h-5" />}
                color="red"
              />
              <StatCard
                title="Projets dans la portée"
                value={count(kpis.projectsInScope)}
                subtitle={`Regroupement : ${GROUP_LABELS[groupBy].toLowerCase()}`}
                icon={<BarChart3 className="w-5 h-5" />}
                color="purple"
              />
              <StatCard
                title="Commandes"
                value={count(kpis.ordersInPeriod)}
                subtitle={`${count(kpis.ordersLateInPeriod)} en retard`}
                icon={<ShoppingCart className="w-5 h-5" />}
                color="orange"
              />
              <StatCard
                title="Montant commandes"
                value={money(kpis.ordersValueInPeriod)}
                subtitle={`Variation : ${compare(kpis.ordersValueInPeriod, priorKpis?.ordersValueInPeriod ?? 0)}`}
                icon={<ShoppingCart className="w-5 h-5" />}
                color="blue"
              />
              <StatCard
                title="Tâches sur la période"
                value={count(kpis.tasksInPeriod)}
                subtitle={`Variation : ${compare(kpis.tasksInPeriod, priorKpis?.tasksInPeriod ?? 0)}`}
                icon={<Users className="w-5 h-5" />}
                color="primary"
              />
            </div>

            <div className="grid lg:grid-cols-2 gap-5">
              <div className="glass-card p-5">
                <h3 className="font-semibold text-sm mb-4">Avancement réel / attendu par période</h3>
                {dataset.periods.length > 0 ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <AreaChart data={dataset.periods} margin={{ left: -20 }}>
                      <defs>
                        <linearGradient id="reportProgress" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="hsl(122,39%,49%)" stopOpacity={0.2} />
                          <stop offset="95%" stopColor="hsl(122,39%,49%)" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,30%,18%)" vertical={false} />
                      <XAxis dataKey="period" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ background: 'hsl(220,40%,10%)', border: '1px solid hsl(220,30%,18%)', borderRadius: 12, fontSize: 11 }} />
                      <Area type="monotone" dataKey="planned" stroke="hsl(210,79%,51%)" strokeWidth={2} fill="transparent" name="Attendu %" />
                      <Area type="monotone" dataKey="actual" stroke="hsl(122,39%,49%)" strokeWidth={2} fill="url(#reportProgress)" name="Réel %" />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : <p className="text-xs text-muted-foreground">Aucune période dans la plage sélectionnée.</p>}
              </div>

              <div className="glass-card p-5 flex flex-col sm:flex-row gap-5 items-center">
                <div className="flex-shrink-0">
                  <h3 className="font-semibold text-sm mb-4">Statut des projets</h3>
                  <ResponsiveContainer width={200} height={170}>
                    <PieChart>
                      <Pie data={dataset.statusDist} cx="50%" cy="50%" innerRadius={45} outerRadius={70} paddingAngle={3} dataKey="value">
                        {dataset.statusDist.map((entry, i) => <Cell key={i} fill={entry.color} stroke="transparent" />)}
                      </Pie>
                      <Tooltip contentStyle={{ background: 'hsl(220,40%,10%)', border: '1px solid hsl(220,30%,18%)', borderRadius: 12, fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2 flex-1 w-full">
                  {dataset.statusDist.length > 0 ? dataset.statusDist.map(entry => (
                    <div key={entry.name} className="flex items-center gap-3">
                      <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: entry.color }} />
                      <span className="text-sm text-muted-foreground flex-1">{entry.name}</span>
                      <span className="text-sm font-bold">{entry.value}</span>
                    </div>
                  )) : <p className="text-xs text-muted-foreground">Aucun projet.</p>}
                </div>
              </div>
            </div>

            <div className="glass-card p-5 overflow-x-auto">
              <h3 className="font-semibold text-sm mb-4">Détail par {GROUP_LABELS[groupBy].toLowerCase()} · {dataset.rows.length} ligne(s)</h3>
              <table className="w-full text-xs min-w-[720px]">
                <thead>
                  <tr className="text-left text-muted-foreground border-b border-border">
                    <th className="py-2 pr-4 font-medium">{GROUP_LABELS[groupBy]}</th>
                    {visibleMetrics.map(metric => <th key={metric} className="py-2 px-2 font-medium whitespace-nowrap">{REPORT_METRIC_LABELS[metric]}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {dataset.rows.map(row => (
                    <tr key={row.key} className="hover:bg-muted/20">
                      <td className="py-2 pr-4">
                        <p className="font-medium">{row.label}</p>
                        <p className="text-[10px] text-muted-foreground">{row.sublabel}</p>
                      </td>
                      {visibleMetrics.map(metric => (
                        <td key={metric} className="py-2 px-2 whitespace-nowrap">{formatMetric(metric, row[metric])}</td>
                      ))}
                    </tr>
                  ))}
                  {dataset.rows.length === 0 && (
                    <tr><td colSpan={visibleMetrics.length + 1} className="py-4 text-center text-muted-foreground">Aucune donnée sur cette période.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            {comparisonRows.length > 0 && (
              <div className="glass-card p-5 overflow-x-auto">
                <h3 className="font-semibold text-sm mb-4">Comparaison avec la période précédente</h3>
                <table className="w-full text-xs min-w-[480px]">
                  <thead>
                    <tr className="text-left text-muted-foreground border-b border-border">
                      <th className="py-2 pr-4 font-medium">Indicateur</th>
                      <th className="py-2 px-2 font-medium">Période sélectionnée</th>
                      <th className="py-2 px-2 font-medium">Période précédente</th>
                      <th className="py-2 px-2 font-medium">Variation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {comparisonRows.map(row => {
                      const d = delta(row.current, row.previous);
                      return (
                        <tr key={row.label}>
                          <td className="py-2 pr-4 font-medium">{row.label}</td>
                          <td className="py-2 px-2">{renderComparisonValue(row.current, row.unit)}</td>
                          <td className="py-2 px-2 text-muted-foreground">{renderComparisonValue(row.previous, row.unit)}</td>
                          <td className={`py-2 px-2 ${d === null ? 'text-muted-foreground' : d > 0 ? 'text-green-400' : d < 0 ? 'text-red-400' : ''}`}>
                            {compare(row.current, row.previous)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>

          <TabsContent value="materials" className="space-y-5">
            <div className="glass-card p-5">
              <h3 className="font-semibold text-sm mb-4">Consommation matériaux par chantier</h3>
              {dataset.materialsByProject.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={dataset.materialsByProject} margin={{ left: -20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,30%,18%)" vertical={false} />
                    <XAxis dataKey="project" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: 'hsl(220,40%,10%)', border: '1px solid hsl(220,30%,18%)', borderRadius: 12, fontSize: 11 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="ciment" fill="hsl(122,39%,49%)" radius={[3,3,0,0]} name="Ciment (sacs)" />
                    <Bar dataKey="acier" fill="hsl(210,79%,51%)" radius={[3,3,0,0]} name="Acier (tonnes)" />
                    <Bar dataKey="carrelage" fill="hsl(36,100%,50%)" radius={[3,3,0,0]} name="Carrelage (m²)" />
                  </BarChart>
                </ResponsiveContainer>
              ) : <p className="text-xs text-muted-foreground">Aucune consommation enregistrée sur cette période.</p>}
            </div>
            <div className="glass-card p-5 overflow-x-auto">
              <table className="w-full text-xs min-w-[420px]">
                <thead>
                  <tr className="text-left text-muted-foreground border-b border-border">
                    <th className="py-2 pr-4 font-medium">Chantier</th>
                    <th className="py-2 px-2 font-medium">Ciment (sacs)</th>
                    <th className="py-2 px-2 font-medium">Acier (t)</th>
                    <th className="py-2 px-2 font-medium">Carrelage (m²)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {dataset.materialsByProject.map(row => (
                    <tr key={row.project} className="hover:bg-muted/20">
                      <td className="py-2 pr-4 font-medium">{row.project}</td>
                      <td className="py-2 px-2">{count(row.ciment)}</td>
                      <td className="py-2 px-2">{count(row.acier)}</td>
                      <td className="py-2 px-2">{count(row.carrelage)}</td>
                    </tr>
                  ))}
                  {dataset.materialsByProject.length === 0 && (
                    <tr><td colSpan={4} className="py-4 text-center text-muted-foreground">Aucune donnée.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </TabsContent>

          <TabsContent value="procurement" className="space-y-5">
            <div className="glass-card p-5">
              <h3 className="font-semibold text-sm mb-4">Commandes et montants par période</h3>
              {dataset.periods.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={dataset.periods} margin={{ left: -20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,30%,18%)" vertical={false} />
                    <XAxis dataKey="period" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: 'hsl(220,40%,10%)', border: '1px solid hsl(220,30%,18%)', borderRadius: 12, fontSize: 11 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar yAxisId="left" dataKey="orders" fill="hsl(122,39%,49%)" radius={[3,3,0,0]} name="Commandes" />
                    <Bar yAxisId="right" dataKey="ordersValue" fill="hsl(210,79%,51%)" radius={[3,3,0,0]} name="Montant (DT)" />
                  </BarChart>
                </ResponsiveContainer>
              ) : <p className="text-xs text-muted-foreground">Aucune commande sur cette période.</p>}
            </div>
            <div className="grid lg:grid-cols-2 gap-5">
              <div className="glass-card p-5 overflow-x-auto">
                <h3 className="font-semibold text-sm mb-4">Fournisseurs (vue globale)</h3>
                <table className="w-full text-xs min-w-[360px]">
                  <thead>
                    <tr className="text-left text-muted-foreground border-b border-border">
                      <th className="py-2 pr-4 font-medium">Fournisseur</th>
                      <th className="py-2 px-2 font-medium">Commandes</th>
                      <th className="py-2 px-2 font-medium">Montant</th>
                      <th className="py-2 px-2 font-medium">Retards</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {(procurement?.bySupplier ?? []).map(row => (
                      <tr key={row.supplierId}>
                        <td className="py-2 pr-4 font-medium">{row.supplier}</td>
                        <td className="py-2 px-2">{count(row.orders)}</td>
                        <td className="py-2 px-2">{money(row.amount)}</td>
                        <td className="py-2 px-2">{count(row.late)}</td>
                      </tr>
                    ))}
                    {(procurement?.bySupplier ?? []).length === 0 && (
                      <tr><td colSpan={4} className="py-4 text-center text-muted-foreground">Aucun fournisseur.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="glass-card p-5 overflow-x-auto">
                <h3 className="font-semibold text-sm mb-4">Montant par chantier</h3>
                <table className="w-full text-xs min-w-[300px]">
                  <thead>
                    <tr className="text-left text-muted-foreground border-b border-border">
                      <th className="py-2 pr-4 font-medium">Chantier</th>
                      <th className="py-2 px-2 font-medium">Montant</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {(procurement?.byProject ?? []).map(row => (
                      <tr key={row.project}>
                        <td className="py-2 pr-4 font-medium">{row.project}</td>
                        <td className="py-2 px-2">{money(row.amount)}</td>
                      </tr>
                    ))}
                    {(procurement?.byProject ?? []).length === 0 && (
                      <tr><td colSpan={2} className="py-4 text-center text-muted-foreground">Aucun montant.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="incidents" className="space-y-5">
            <div className="glass-card p-5">
              <h3 className="font-semibold text-sm mb-4">Incidents par catégorie et période</h3>
              {dataset.incidentsByCategory.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={dataset.incidentsByCategory} margin={{ left: -20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,30%,18%)" vertical={false} />
                    <XAxis dataKey="period" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: 'hsl(220,40%,10%)', border: '1px solid hsl(220,30%,18%)', borderRadius: 12, fontSize: 11 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="safety" stackId="a" fill={COLORS[3]} name="Sécurité" />
                    <Bar dataKey="equipment" stackId="a" fill={COLORS[2]} name="Équipement" />
                    <Bar dataKey="human" stackId="a" fill={COLORS[1]} name="Humain" />
                    <Bar dataKey="environmental" stackId="a" fill={COLORS[0]} name="Environnemental" />
                    <Bar dataKey="material" stackId="a" fill={COLORS[4]} name="Matériel" />
                  </BarChart>
                </ResponsiveContainer>
              ) : <p className="text-xs text-muted-foreground">Aucun incident sur cette période.</p>}
            </div>
            <div className="glass-card p-5 overflow-x-auto">
              <h3 className="font-semibold text-sm mb-4">Incidents par chantier (vue globale)</h3>
              <table className="w-full text-xs min-w-[420px]">
                <thead>
                  <tr className="text-left text-muted-foreground border-b border-border">
                    <th className="py-2 pr-4 font-medium">Chantier</th>
                    <th className="py-2 px-2 font-medium">Incidents</th>
                    <th className="py-2 px-2 font-medium">Graves</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {(incidents?.byProject ?? []).map(row => (
                    <tr key={row.project}>
                      <td className="py-2 pr-4 font-medium">{row.project}</td>
                      <td className="py-2 px-2">{count(row.incidents)}</td>
                      <td className="py-2 px-2">{count(row.critical)}</td>
                    </tr>
                  ))}
                  {(incidents?.byProject ?? []).length === 0 && (
                    <tr><td colSpan={3} className="py-4 text-center text-muted-foreground">Aucun incident.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </TabsContent>
        </Tabs>
      )}
    </DashboardLayout>
  );
}
