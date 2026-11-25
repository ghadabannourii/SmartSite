// ============================================================
// SmartSite AI – Portail client
// Every tab is live data scoped on the connected client:
// approved reports, contractual document library and messaging.
// ============================================================
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, Link as RouterLink } from 'react-router-dom';
import {
  TrendingUp, Flag, FileText, MessageSquare, Building2,
  ChevronRight, CheckCircle2, Clock, AlertCircle, Download, Search, Eye, Paperclip, Send,
  Loader2, FolderOpen, Plus, X, ChevronDown, UserCog, ShieldAlert,
} from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { StatusBadge } from '@/components/common/StatusBadge';
import { DataTable, type Column } from '@/components/common/DataTable';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Field, TextInput, TextArea, SelectInput } from '@/components/common/FormFields';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuthStore } from '@/stores/auth-store';
import { isApiMode } from '@/lib/auth-config';
import {
  resolveApiPortalContext,
  getApiPortalProgress,
  getApiPortalReports,
  getApiPortalDocuments,
  downloadApiFile,
} from '@/services/api/portal.api-service';
import { projectsMockService } from '@/services/mock/projects.mock-service';
import { resolveClientContext } from '@/services/mock/clients.mock-service';
import { usersMockService } from '@/services/mock/users.mock-service';
import { reportsMockService, type ClientProgressReport, type PortalDocument } from '@/services/mock/reports.mock-service';
import { notificationsMockService, type PortalMessage, type PortalThread } from '@/services/mock/notifications.mock-service';
import type { Client, Project, User } from '@/types';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const DAY = 86_400_000;

// ─── Shared helpers ───────────────────────────────────────────
function fmtDate(value: string | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('fr-FR');
}

function fmtDateTime(value: string): string {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1_048_576) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / 1_048_576).toFixed(1)} Mo`;
}

function timeAgo(value: string): string {
  const diff = Date.now() - new Date(value).getTime();
  if (diff < 60_000) return 'à l\'instant';
  if (diff < 3_600_000) return `il y a ${Math.floor(diff / 60_000)} min`;
  if (diff < DAY) return `il y a ${Math.floor(diff / 3_600_000)} h`;
  return fmtDate(value);
}

/** Triggers a real browser download from generated text – no dependency. */
function downloadBlob(filename: string, mime: string, content: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function tooltipStyle() {
  return { background: 'hsl(220,40%,10%)', border: '1px solid hsl(220,30%,18%)', borderRadius: 12, fontSize: 12 };
}

const KIND_LABELS: Record<PortalDocument['kind'], string> = {
  contrat: 'Contrat', technique: 'Technique', qhse: 'QHSE', avancement: 'Avancement', facturation: 'Facturation',
};

const REPORT_TYPE_LABELS: Record<ClientProgressReport['type'], string> = {
  avancement: 'Avancement', mensuel: 'Mensuel', trimestriel: 'Trimestriel', qhse: 'QHSE', financier: 'Financier',
};

// ─── Portal context: everything is scoped on the connected client ──
interface PortalContext {
  loading: boolean;
  client: Client | null;
  clientId: string | null;
  projectIds: string[];
  projects: Project[];
  error: string | null;
}

function usePortalContext(apiClientId?: string | null): PortalContext {
  const [state, setState] = useState<PortalContext>({
    loading: true, client: null, clientId: null, projectIds: [], projects: [], error: null,
  });
  // Demo mode resolves the context from localStorage once, as before; only
  // API mode re-resolves when the authenticated client id becomes available.
  const contextKey = isApiMode() ? apiClientId : null;

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (isApiMode()) {
          const context = await resolveApiPortalContext(contextKey);
          if (!alive) return;
          if (!context) {
            setState({
              loading: false, client: null, clientId: null, projectIds: [], projects: [],
              error: 'Accès au portail indisponible',
            });
            return;
          }
          setState({
            loading: false,
            client: context.client,
            clientId: context.clientId,
            projectIds: context.projectIds,
            projects: context.projects,
            error: null,
          });
          return;
        }
        const context = resolveClientContext();
        if (!context) {
          if (alive) setState({
            loading: false,
            client: null,
            clientId: null,
            projectIds: [],
            projects: [],
            error: 'Votre compte client n\'est rattaché à aucun projet valide. Veuillez contacter la direction de projet.',
          });
          return;
        }
        const projects = (await projectsMockService.getAll()).filter(p => context.projectIds.includes(p.id));
        if (!alive) return;
        setState({
          loading: false,
          client: context.client,
          clientId: context.clientId,
          projectIds: context.projectIds,
          projects,
          error: null,
        });
      } catch (error) {
        if (!alive) return;
        setState({
          loading: false, client: null, clientId: null, projectIds: [], projects: [],
          error: isApiMode()
            ? 'Accès au portail indisponible'
            : error instanceof Error ? error.message : 'Chargement impossible.',
        });
      }
    })();
    return () => { alive = false; };
  }, [contextKey]);

  return state;
}

function PortalNotice({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 p-3 rounded-xl bg-muted/30 border border-border/60 text-[11px] text-muted-foreground">
      <ShieldAlert className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
      <p>{children}</p>
    </div>
  );
}

// ─── Vue d'ensemble ───────────────────────────────────────────
function ClientOverview({ client, projects, pendingDocs, unreadMessages }:
  { client: Client | null; projects: Project[]; pendingDocs: number; unreadMessages: number }) {
  const { user } = useAuthStore();
  const mainProject = projects[0];
  const totalBudget = projects.reduce((s, p) => s + p.budget, 0);
  const totalSpent = projects.reduce((s, p) => s + p.spent, 0);
  const avgProgress = projects.length ? Math.round(projects.reduce((s, p) => s + p.progress, 0) / projects.length) : 0;
  const teamSize = new Set(projects.flatMap(p => p.employeeIds)).size;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold mb-1">Bonjour, {user?.firstName} 👋</h1>
        <p className="text-sm text-muted-foreground">
          {client ? `${client.companyName} · ${projects.length} projet(s) suivi(s)` : 'Suivi de vos projets de construction'}
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card p-4 text-center">
          <div className="text-2xl font-bold gradient-text">{projects.length}</div>
          <div className="text-xs text-muted-foreground mt-0.5">Projets suivis</div>
        </div>
        <div className="glass-card p-4 text-center">
          <div className="text-2xl font-bold">{avgProgress}%</div>
          <div className="text-xs text-muted-foreground mt-0.5">Avancement moyen</div>
        </div>
        <div className="glass-card p-4 text-center">
          <div className="text-2xl font-bold text-orange-400">{pendingDocs}</div>
          <div className="text-xs text-muted-foreground mt-0.5">Docs à valider</div>
        </div>
        <div className="glass-card p-4 text-center">
          <div className={cn('text-2xl font-bold', unreadMessages > 0 ? 'text-primary' : 'text-green-400')}>{unreadMessages}</div>
          <div className="text-xs text-muted-foreground mt-0.5">Messages non lus</div>
        </div>
      </div>

      {projects.length === 0 && (
        <EmptyState icon={<Building2 className="w-8 h-8" />} title="Aucun projet rattaché"
          description="Votre compte n'est rattaché à aucun chantier pour le moment." />
      )}

      {projects.map(p => (
        <div key={p.id} className="glass-card p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
                <Building2 className="w-4 h-4 text-primary" />
              </div>
              <div>
                <h3 className="font-semibold">{p.name}</h3>
                <p className="text-xs text-muted-foreground">{p.location} · Fin prévue {fmtDate(p.expectedEndDate)}</p>
              </div>
            </div>
            <StatusBadge status={p.status} />
          </div>
          <div className="mb-2">
            <div className="flex justify-between text-xs text-muted-foreground mb-1">
              <span>Avancement global</span><span>{p.progress}%</span>
            </div>
            <div className="h-2 bg-muted rounded-full overflow-hidden">
              <div className="h-full bg-primary rounded-full" style={{ width: `${p.progress}%` }} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs text-center mt-3">
            <div className="bg-muted/20 rounded-lg p-2">
              <div className="font-bold">{(p.budget / 1_000_000).toFixed(1)} M DT</div>
              <div className="text-muted-foreground">Budget</div>
            </div>
            <div className="bg-muted/20 rounded-lg p-2">
              <div className="font-bold">{Math.round((p.spent / Math.max(1, p.budget)) * 100)}%</div>
              <div className="text-muted-foreground">Consommé</div>
            </div>
            <div className="bg-muted/20 rounded-lg p-2">
              <div className={cn('font-bold', p.aiRiskScore > 50 ? 'text-orange-400' : 'text-green-400')}>{p.aiRiskScore}/100</div>
              <div className="text-muted-foreground">Risque IA</div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 mt-3">
            <PortalShortcut to="/client/reports" label="Rapports approuvés" />
            <PortalShortcut to="/client/documents" label="Documents" />
            <PortalShortcut to="/client/messages" label="Écrire à la direction de projet" />
          </div>
        </div>
      ))}

      <div className="glass-card p-5">
        <h3 className="font-semibold text-sm mb-3">Vue d'ensemble contractuelle</h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="bg-muted/20 rounded-xl p-3">
            <p className="text-muted-foreground">Engagement total</p>
            <p className="text-lg font-bold">{(totalBudget / 1_000_000).toFixed(1)} M DT</p>
          </div>
          <div className="bg-muted/20 rounded-xl p-3">
            <p className="text-muted-foreground">Travaux décomptés</p>
            <p className="text-lg font-bold">{(totalSpent / 1_000_000).toFixed(1)} M DT</p>
          </div>
          <div className="bg-muted/20 rounded-xl p-3">
            <p className="text-muted-foreground">Équipe mobilisée</p>
            <p className="text-lg font-bold">{teamSize}</p>
          </div>
          <div className="bg-muted/20 rounded-xl p-3">
            <p className="text-muted-foreground">Interlocuteur</p>
            <p className="text-sm font-semibold leading-tight mt-1">{client?.contactPerson ?? '—'}</p>
            <p className="text-[10px] text-muted-foreground">{mainProject ? `Chef de projet ${mainProject.code}` : '—'}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function PortalShortcut({ to, label }: { to: string; label: string }) {
  return (
    <RouterLink to={to} className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline">
      {label}
      <ChevronRight className="w-3 h-3" />
    </RouterLink>
  );
}

// ─── Avancement détaillé (données réelles) ────────────────────
function ClientProgress({ projects, clientId }: { projects: Project[]; clientId: string }) {
  const [series, setSeries] = useState<{ period: string; planned: number; actual: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState(90);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    (async () => {
      if (isApiMode()) {
        const data = await getApiPortalProgress(projects, range, clientId);
        if (!alive) return;
        setSeries(data.series);
        setError(null);
        return;
      }
      const dataset = await reportsMockService.getReportDataset({
        from: new Date(Date.now() - range * DAY).toISOString().slice(0, 10),
        to: new Date().toISOString().slice(0, 10),
        groupBy: 'period',
        projectIds: projects.map(p => p.id),
      });
      if (!alive) return;
      setSeries(dataset.periods.map(p => ({ period: p.period, planned: p.planned, actual: p.actual })));
      setError(null);
    })().catch(e => {
      if (!alive) return;
      setError(e instanceof Error ? e.message : 'Calcul impossible.');
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [range, clientId, projects.map(p => p.id).join(',')]);

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-bold">Avancement détaillé</h2>
      <div className="flex flex-wrap items-center gap-2">
        {[30, 90, 180, 365].map(d => (
          <button key={d} onClick={() => setRange(d)}
            className={cn('px-3 py-1.5 rounded-xl text-xs border transition-colors',
              range === d ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground hover:border-primary/30')}>
            {d === 30 ? '30 derniers jours' : d === 90 ? 'Trimestre' : d === 180 ? '6 mois' : '12 mois'}
          </button>
        ))}
      </div>

      <div className="glass-card p-5">
        <h3 className="font-semibold text-sm mb-1">Courbe en S – réalisé vs contractuel</h3>
        <p className="text-[11px] text-muted-foreground mb-4">
          Courbe recalculée à partir des tâches et pointages du planning, sur {projects.length} projet(s).
        </p>
        {loading ? (
          <div className="h-[200px] skeleton-shimmer rounded-xl" />
        ) : error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : series.length === 0 ? (
          <EmptyState icon={<TrendingUp className="w-8 h-8" />} title="Aucun pointage sur la période"
            description="Élargissez la période pour visualiser la courbe d'avancement." />
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={series} margin={{ left: -20 }}>
              <defs>
                <linearGradient id="cg1" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(122,39%,49%)" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="hsl(122,39%,49%)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,30%,18%)" vertical={false} />
              <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} unit="%" />
              <Tooltip contentStyle={tooltipStyle()} />
              <Area type="monotone" dataKey="planned" stroke="hsl(210,79%,51%)" strokeWidth={2} fill="transparent" name="Contractuel %" />
              <Area type="monotone" dataKey="actual" stroke="hsl(122,39%,49%)" strokeWidth={2} fill="url(#cg1)" name="Réalisé %" />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      <DataTable
        rowKey={p => p.id}
        loading={loading}
        data={projects}
        columns={[
          { key: 'name', label: 'Projet' },
          { key: 'code', label: 'Référence' },
          { key: 'progress', label: 'Avancement', render: p => <span className="font-semibold">{p.progress} %</span> },
          { key: 'budget', label: 'Budget', render: p => `${(p.budget / 1_000_000).toFixed(1)} M DT` },
          { key: 'spent', label: 'Dépensé', render: p => `${(p.spent / 1_000_000).toFixed(1)} M DT` },
          { key: 'expectedEndDate', label: 'Fin prévue', render: p => fmtDate(p.expectedEndDate) },
          { key: 'status', label: 'Statut', render: p => <StatusBadge status={p.status} size="sm" /> },
        ] as Column<Project>[]}
      />
      <PortalNotice>
        {isApiMode()
          ? 'Les valeurs proviennent des rapports réels de vos projets (avancement et dates contractuelles) servis par l’API.'
          : 'Les valeurs proviennent des entités de démonstration stockées dans le navigateur : rien n\'est chiffré ni transmis à un serveur.'}
      </PortalNotice>
    </div>
  );
}

// ─── Jalons contractuels (déduits des projets) ────────────────
interface Milestone {
  label: string;
  date: string;
  done: boolean;
  active: boolean;
}

function buildMilestones(project: Project): Milestone[] {
  const start = new Date(project.startDate).getTime();
  const end = new Date(project.expectedEndDate).getTime();
  const phases = ['Terrassement & fondations', 'Structure béton armé', 'Enveloppe & clos couvert', 'Second œuvre & finitions', 'Réception provisoire'];
  return phases.map((label, i) => {
    const share = (i + 1) / (phases.length + 1);
    const date = new Date(start + (end - start) * share);
    const phaseProgress = (i + 1) / phases.length * 100;
    return {
      label,
      date: date.toISOString(),
      done: project.progress >= phaseProgress,
      active: project.progress < phaseProgress && phases.findIndex((_, j) => project.progress >= ((j + 1) / phases.length) * 100) === i,
    };
  });
}

function ClientMilestones({ projects }: { projects: Project[] }) {
  const [selected, setSelected] = useState(projects[0]?.id ?? '');
  useEffect(() => {
    if (!projects.some(p => p.id === selected) && projects[0]) setSelected(projects[0].id);
  }, [projects, selected]);

  const project = projects.find(p => p.id === selected);
  const milestones = project ? buildMilestones(project) : [];

  if (!project) {
    return <EmptyState icon={<Flag className="w-8 h-8" />} title="Aucun jalon disponible"
      description="Aucun projet n'est rattaché à votre compte." />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Jalons contractuels</h2>
          <p className="text-xs text-muted-foreground">Datés par division linéaire entre le début et la fin prévisionnelle du marché.</p>
        </div>
        <div className="w-64">
          <SelectInput
            aria-label="Sélectionner un projet"
            value={selected}
            onChange={e => setSelected(e.target.value)}
            options={projects.map(p => ({ value: p.id, label: p.name }))}
          />
        </div>
      </div>

      <div className="glass-card p-5">
        <div className="relative">
          <div className="absolute left-[18px] top-0 bottom-0 w-px bg-border" />
          <div className="space-y-5">
            {milestones.map((m, i) => (
              <div key={m.label} className="flex items-start gap-4 relative">
                <div className={cn(
                  'w-9 h-9 rounded-full border-2 flex items-center justify-center flex-shrink-0 z-10 bg-card',
                  m.done ? 'border-green-400 bg-green-500/10' : m.active ? 'border-primary bg-primary/10' : 'border-border',
                )}>
                  {m.done ? <CheckCircle2 className="w-4 h-4 text-green-400" />
                    : m.active ? <Clock className="w-4 h-4 text-primary" />
                      : <AlertCircle className="w-4 h-4 text-muted-foreground" />}
                </div>
                <div className="flex-1 pt-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <p className={cn('text-sm font-medium', m.done ? 'line-through text-muted-foreground' : m.active ? 'text-primary' : '')}>{m.label}</p>
                    <span className={cn('text-xs', m.done ? 'text-green-400' : 'text-muted-foreground')}>{fmtDate(m.date)}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    {m.done && <span className="text-[11px] text-green-400/80">Complété</span>}
                    {m.active && <span className="text-[11px] text-primary/80">En cours · avancement {project.progress} %</span>}
                    {!m.done && !m.active && <span className="text-[11px] text-muted-foreground">À venir</span>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <PortalNotice>
        {isApiMode()
          ? `Jalons estimés pour ${project.code} à partir des dates réelles du marché : ils restent à valider par le maître d'œuvre.`
          : `Jalons de démonstration (${project.code}) : en production, ils seront issus du marché signé et validés par le maître d'œuvre.`}
      </PortalNotice>
    </div>
  );
}

// ─── Rapports approuvés ───────────────────────────────────────
function ClientReports({ projects, clientId, projectIds }: { projects: Project[]; clientId: string; projectIds: string[] }) {
  const [reports, setReports] = useState<ClientProgressReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [selected, setSelected] = useState<ClientProgressReport | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = isApiMode()
        ? await getApiPortalReports(projects, clientId)
        : await reportsMockService.listClientReports(clientId);
      setReports(data.filter(r => projectIds.includes(r.projectId)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement des rapports impossible.');
    } finally {
      setLoading(false);
    }
  }, [clientId, projectIds.join(','), projects]);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => reports.filter(r => {
    if (typeFilter && r.type !== typeFilter) return false;
    if (statusFilter && r.status !== statusFilter) return false;
    if (projectFilter && r.projectId !== projectFilter) return false;
    if (search && !`${r.title} ${r.reference} ${r.projectName}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }), [reports, typeFilter, statusFilter, projectFilter, search]);

  const approvedCount = reports.filter(r => r.status === 'approved').length;

  const reportText = (r: ClientProgressReport) => [
    'SMARTSITE AI – RAPPORT APPROUVÉ',
    '================================',
    `Référence   : ${r.reference}`,
    `Rapport     : ${r.title}`,
    `Projet      : ${r.projectCode} – ${r.projectName}`,
    `Période     : ${fmtDate(r.periodStart)} → ${fmtDate(r.periodEnd)}`,
    `Statut      : ${r.status === 'approved' ? `Approuvé par ${r.approvedBy} le ${fmtDate(r.approvedAt)}` : 'Soumis – en attente d\'approbation'}`,
    '',
    `Avancement réalisé   : ${r.progress} %`,
    `Avancement attendu   : ${r.plannedProgress} %`,
    `Budget contractuel   : ${r.budget.toLocaleString('fr-FR')} DT`,
    `Dépensé              : ${r.spent.toLocaleString('fr-FR')} DT`,
    `Tâches soldées       : ${r.tasksDone}/${r.tasksTotal}`,
    `Incidents déclarés   : ${r.incidentsReported}`,
    '',
    'Points clés',
    '-----------',
    ...r.highlights.map(h => `- ${h}`),
    '',
    `Généré le ${new Date().toLocaleString('fr-FR')} depuis le portail client ${isApiMode() ? '(données API)' : '(démo)'}.`,
  ].join('\n');

  /** CSV export for API reports: no mock artefact is created or looked up. */
  const apiReportCsv = (r: ClientProgressReport) => {
    const cell = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    return [
      ['Champ', 'Valeur'].map(cell).join(','),
      ['Référence', r.reference].map(cell).join(','),
      ['Rapport', r.title].map(cell).join(','),
      ['Projet', `${r.projectCode} - ${r.projectName}`].map(cell).join(','),
      ['Période', `${r.periodStart} → ${r.periodEnd}`].map(cell).join(','),
      ['Avancement %', r.progress].map(cell).join(','),
      ['Avancement attendu %', r.plannedProgress].map(cell).join(','),
      ['Budget DT', r.budget].map(cell).join(','),
      ['Dépensé DT', r.spent].map(cell).join(','),
      ['Tâches soldées', `${r.tasksDone}/${r.tasksTotal}`].map(cell).join(','),
      ['Incidents déclarés', r.incidentsReported].map(cell).join(','),
      ['Statut', r.status === 'approved' ? 'Approuvé' : 'Soumis'].map(cell).join(','),
      '',
      ['Point clé'].map(cell).join(','),
      ...r.highlights.map(h => [h].map(cell).join(',')),
    ].join('\n');
  };

  const handleDownload = async (r: ClientProgressReport, format: 'txt' | 'csv') => {
    setBusyId(r.id);
    try {
      const content = format === 'csv'
        ? isApiMode() ? apiReportCsv(r) : await reportsMockService.reportCsv(r.id)
        : reportText(r);
      downloadBlob(
        `${r.reference}_${r.projectCode}.${format}`,
        format === 'csv' ? 'text/csv' : 'text/plain',
        content,
      );
      if (!isApiMode()) {
        const updated = await reportsMockService.registerReportDownload(r.id);
        if (updated) {
          setReports(prev => prev.map(x => x.id === r.id ? { ...x, downloads: updated.downloads, lastDownloadedAt: updated.lastDownloadedAt } : x));
        }
      }
      toast.success(`Rapport ${r.reference} téléchargé (${format.toUpperCase()})`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Téléchargement impossible.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Rapports approuvés</h2>
          <p className="text-xs text-muted-foreground">
            {approvedCount} rapport(s) approuvé(s) sur {reports.length} — téléchargement au format texte ou CSV.
          </p>
          {isApiMode() && (
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Données réelles : projets, avancement, tâches et incidents servis par l'API.
            </p>
          )}
        </div>
        <button
          onClick={() => {
            if (filtered.length === 0) { toast.error('Aucun rapport à exporter'); return; }
            downloadBlob('rapports_client.csv', 'text/csv', [
              'Reference,Titre,Projet,Periode,Avancement %,Attendu %,Statut,Telechargements',
              ...filtered.map(r => [r.reference, r.title, r.projectName, `${r.periodStart}→${r.periodEnd}`, r.progress, r.plannedProgress, r.status, r.downloads].join(',')),
            ].join('\n'));
            toast.success(`${filtered.length} rapport(s) exportés en CSV`);
          }}
          className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-border text-sm hover:bg-muted/50"
        >
          <Download className="w-4 h-4" /> Exporter la liste
        </button>
      </div>

      <div className="glass-card p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <TextInput value={search} onChange={e => setSearch(e.target.value)} placeholder="Référence, titre, projet…" className="pl-9" aria-label="Rechercher un rapport" />
        </div>
        <SelectInput value={typeFilter} onChange={e => setTypeFilter(e.target.value)} placeholder="Tous les types"
          options={Object.entries(REPORT_TYPE_LABELS).filter(([v]) => reports.some(r => r.type === v)).map(([v, l]) => ({ value: v, label: l }))}
          aria-label="Filtrer par type" />
        <SelectInput value={statusFilter} onChange={e => setStatusFilter(e.target.value)} placeholder="Tous les statuts"
          options={[{ value: 'approved', label: 'Approuvé' }, { value: 'submitted', label: 'Soumis' }]}
          aria-label="Filtrer par statut" />
        <SelectInput value={projectFilter} onChange={e => setProjectFilter(e.target.value)} placeholder="Tous les projets"
          options={projects.map(p => ({ value: p.id, label: p.name }))} aria-label="Filtrer par projet" />
      </div>

      {error && <PortalNotice>{error}</PortalNotice>}

      <DataTable
        rowKey={r => r.id}
        loading={loading}
        data={filtered}
        emptyMessage="Aucun rapport approuvé pour ces filtres."
        columns={[
          { key: 'reference', label: 'Référence', render: r => <button onClick={() => setSelected(r)} className="text-primary hover:underline font-medium text-xs">{r.reference}</button> },
          { key: 'title', label: 'Rapport', render: r => <div className="min-w-[180px]"><p className="text-sm">{r.title}</p><p className="text-[11px] text-muted-foreground">{r.projectName}</p></div> },
          { key: 'period', label: 'Période', render: r => <span className="text-xs whitespace-nowrap">{fmtDate(r.periodStart)} → {fmtDate(r.periodEnd)}</span> },
          { key: 'progress', label: 'Avancement', render: r => (
            <div className="min-w-[110px]">
              <div className="flex justify-between text-[10px] text-muted-foreground"><span>{r.progress} %</span><span>attendu {r.plannedProgress} %</span></div>
              <div className="h-1.5 bg-muted rounded-full overflow-hidden mt-1">
                <div className={cn('h-full rounded-full', r.progress >= r.plannedProgress ? 'bg-green-400' : 'bg-orange-400')} style={{ width: `${Math.min(100, r.progress)}%` }} />
              </div>
            </div>
          ) },
          { key: 'status', label: 'Statut', render: r => <StatusBadge status={r.status === 'approved' ? 'APPROVED' : 'SUBMITTED'} size="sm" /> },
          { key: 'downloads', label: 'Téléchargé', render: r => (
            <span className="text-[11px] text-muted-foreground whitespace-nowrap">
              {r.downloads > 0 ? `${r.downloads}× · ${fmtDate(r.lastDownloadedAt)}` : 'jamais'}
            </span>
          ) },
          { key: 'actions', label: 'Actions', render: r => (
            <div className="flex items-center gap-1.5">
              <button onClick={() => handleDownload(r, 'txt')} disabled={busyId === r.id}
                className="p-1.5 rounded-lg border border-border hover:bg-muted/50 disabled:opacity-50" title="Télécharger le rapport (texte)">
                {busyId === r.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
              </button>
              <button onClick={() => handleDownload(r, 'csv')} disabled={busyId === r.id}
                className="p-1.5 rounded-lg border border-border hover:bg-muted/50 disabled:opacity-50 text-xs font-medium" title="Télécharger en CSV">
                CSV
              </button>
              <button onClick={() => setSelected(r)} className="p-1.5 rounded-lg border border-border hover:bg-muted/50" title="Prévisualiser">
                <Eye className="w-3.5 h-3.5" />
              </button>
            </div>
          ) },
        ] as Column<ClientProgressReport>[]}
      />

      <Dialog open={selected !== null} onOpenChange={open => { if (!open) setSelected(null); }}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base">{selected.title}</DialogTitle>
                <DialogDescription>
                  {selected.reference} · {selected.projectName} · {fmtDate(selected.periodStart)} → {fmtDate(selected.periodEnd)}
                </DialogDescription>
              </DialogHeader>
              <div className="grid sm:grid-cols-2 gap-3 text-xs my-2">
                <div className="bg-muted/20 rounded-xl p-3">
                  <p className="text-muted-foreground">Avancement</p>
                  <p className="text-lg font-bold">{selected.progress} %<span className="text-xs font-normal text-muted-foreground"> / attendu {selected.plannedProgress} %</span></p>
                </div>
                <div className="bg-muted/20 rounded-xl p-3">
                  <p className="text-muted-foreground">Consommation budgétaire</p>
                  <p className="text-lg font-bold">{Math.round((selected.spent / Math.max(1, selected.budget)) * 100)} %</p>
                  <p className="text-[10px] text-muted-foreground">{selected.spent.toLocaleString('fr-FR')} DT / {selected.budget.toLocaleString('fr-FR')} DT</p>
                </div>
                <div className="bg-muted/20 rounded-xl p-3">
                  <p className="text-muted-foreground">Tâches</p>
                  <p className="text-lg font-bold">{selected.tasksDone}/{selected.tasksTotal} soldées</p>
                </div>
                <div className="bg-muted/20 rounded-xl p-3">
                  <p className="text-muted-foreground">Incidents déclarés</p>
                  <p className="text-lg font-bold">{selected.incidentsReported}</p>
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Points clés</p>
                {selected.highlights.map(h => (
                  <p key={h} className="text-xs text-muted-foreground flex gap-2"><span className="text-primary">•</span>{h}</p>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground">
                {selected.status === 'approved'
                  ? `Approuvé par ${selected.approvedBy} le ${fmtDate(selected.approvedAt)}.`
                  : `Soumis, en attente d'approbation par ${selected.approvedBy}.`}
              </p>
              <DialogFooter className="gap-2">
                <button onClick={() => handleDownload(selected, 'txt')} disabled={busyId === selected.id}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60">
                  <Download className="w-4 h-4" /> Télécharger (texte)
                </button>
                <button onClick={() => handleDownload(selected, 'csv')} disabled={busyId === selected.id}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl border border-border text-sm hover:bg-muted/50 disabled:opacity-60">
                  <Download className="w-4 h-4" /> CSV
                </button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Documents contractuels ───────────────────────────────────
function ClientDocuments({ clientId, projectIds, projects }: { clientId: string; projectIds: string[]; projects: Project[] }) {
  const [docs, setDocs] = useState<PortalDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [approvedOnly, setApprovedOnly] = useState(false);
  const [sort, setSort] = useState<'date' | 'name' | 'size'>('date');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState<PortalDocument | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const scoped = isApiMode()
        ? await getApiPortalDocuments(projects, clientId)
        : await reportsMockService.listPortalDocuments(clientId);
      if (!alive) return;
      setDocs(scoped.filter(d => !d.projectId || projectIds.includes(d.projectId)));
      setLoading(false);
    })().catch(e => {
      if (!alive) return;
      setError(e instanceof Error ? e.message : 'Chargement impossible.');
      setLoading(false);
    });
    return () => { alive = false; };
  }, [clientId, projectIds.join(','), projects]);

  const filtered = useMemo(() => docs.filter(d => {
    if (kind && d.kind !== kind) return false;
    if (approvedOnly && !d.approved) return false;
    if (projectFilter && d.projectId !== projectFilter) return false;
    if (search && !`${d.name} ${d.description} ${d.folder}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }).sort((a, b) => {
    if (sort === 'name') return a.name.localeCompare(b.name);
    if (sort === 'size') return b.size - a.size;
    return new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime();
  }), [docs, kind, approvedOnly, projectFilter, search, sort]);

  const folders = useMemo(() => {
    const map = new Map<string, PortalDocument[]>();
    filtered.forEach(d => map.set(d.folder, [...(map.get(d.folder) ?? []), d]));
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filtered]);

  const projectOptions = useMemo(() => Array.from(new Map(docs.map(d => [d.projectId ?? '—', d.projectName ?? 'Document société'])))
    .map(([value, label]) => ({ value, label })), [docs]);

  const download = async (d: PortalDocument) => {
    if (isApiMode()) {
      setDownloading(d.id);
      try {
        await downloadApiFile(d.id, d.name);
        toast.success(`${d.name} téléchargé`);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Téléchargement impossible.');
      } finally {
        setDownloading(null);
      }
      return;
    }
    setDownloading(d.id);
    const content = [
      `SMARTSITE AI – DOCUMENT CONTRACTUEL`,
      `===================================`,
      `Fichier   : ${d.name} (${d.extension.toUpperCase()} – ${fmtSize(d.size)})`,
      `Dossier   : ${d.folder}`,
      `Projet    : ${d.projectName ?? 'Transverse'}`,
      `Version   : ${d.version}`,
      `Déposé le : ${fmtDate(d.uploadedAt)}`,
      `Statut    : ${d.approved ? 'Approuvé' : 'En attente de validation'}`,
      '',
      d.description,
      '',
      '--- Contenu (extrait de démonstration) ---',
      d.content,
    ].join('\n');
    setTimeout(() => {
      downloadBlob(`${d.name.replace(/\.(pdf|docx|xlsx)$/i, '')}_demo.txt`, 'text/plain', content);
      setDownloading(null);
      toast.success(`${d.name} téléchargé (aperçu texte)`);
    }, 400);
  };

  if (loading) {
    return <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="glass-card h-14 animate-pulse" />)}</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Documents contractuels</h2>
          <p className="text-xs text-muted-foreground">
            {filtered.length} document(s) sur {docs.length} · arborescence par dossier contractuel.
          </p>
        </div>
        <button
          onClick={() => {
            if (filtered.length === 0) { toast.error('Aucun document à exporter'); return; }
            downloadBlob('bibliotheque_documents.csv', 'text/csv', reportsMockService.documentCsv(filtered));
            toast.success(`${filtered.length} document(s) exportés`);
          }}
          className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-border text-sm hover:bg-muted/50"
        >
          <Download className="w-4 h-4" /> Exporter l'index
        </button>
      </div>

      <div className="glass-card p-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <TextInput value={search} onChange={e => setSearch(e.target.value)} placeholder="Nom, description, dossier…" className="pl-9" aria-label="Rechercher un document" />
          </div>
          <SelectInput value={projectFilter} onChange={e => setProjectFilter(e.target.value)} placeholder="Tous les projets" options={projectOptions} aria-label="Filtrer par projet" />
          <SelectInput value={sort} onChange={e => setSort(e.target.value as 'date' | 'name' | 'size')}
            options={[{ value: 'date', label: 'Tri : plus récent' }, { value: 'name', label: 'Tri : nom A→Z' }, { value: 'size', label: 'Tri : taille' }]}
            aria-label="Trier" />
          <label className="flex items-center gap-2 text-xs text-muted-foreground px-1">
            <input type="checkbox" checked={approvedOnly} onChange={e => setApprovedOnly(e.target.checked)} className="accent-primary" />
            Approuvés uniquement
          </label>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button onClick={() => setKind('')}
            className={cn('px-2.5 py-1 rounded-lg text-[11px] border', !kind ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground hover:border-primary/30')}>
            Tous types ({docs.length})
          </button>
          {Object.entries(KIND_LABELS).map(([v, l]) => {
            const count = docs.filter(d => d.kind === v).length;
            return (
              <button key={v} onClick={() => setKind(kind === v ? '' : v)}
                className={cn('px-2.5 py-1 rounded-lg text-[11px] border', kind === v ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground hover:border-primary/30')}>
                {l} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {error && <PortalNotice>{error}</PortalNotice>}

      {filtered.length === 0 ? (
        <EmptyState icon={<FolderOpen className="w-8 h-8" />} title="Aucun document"
          description={isApiMode()
            ? 'Aucun fichier réel n’est déposé pour vos projets, ou aucun ne correspond aux filtres appliqués.'
            : 'Aucun document ne correspond aux filtres appliqués.'}
          action={<button onClick={() => { setSearch(''); setKind(''); setProjectFilter(''); setApprovedOnly(false); }}
            className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm">Réinitialiser les filtres</button>} />
      ) : (
        <div className="space-y-3">
          {folders.map(([folder, items]) => {
            const isCollapsed = collapsed.has(folder);
            return (
              <div key={folder} className="glass-card overflow-hidden">
                <button onClick={() => setCollapsed(prev => {
                  const next = new Set(prev);
                  if (next.has(folder)) next.delete(folder); else next.add(folder);
                  return next;
                })} className="w-full flex items-center gap-2 px-4 py-3 hover:bg-muted/30 text-left">
                  <ChevronDown className={cn('w-4 h-4 text-muted-foreground transition-transform', isCollapsed && '-rotate-90')} />
                  <FolderOpen className="w-4 h-4 text-primary" />
                  <span className="text-sm font-medium flex-1">{folder}</span>
                  <span className="text-[11px] text-muted-foreground">{items.length} doc(s) · {fmtSize(items.reduce((s, d) => s + d.size, 0))}</span>
                </button>
                {!isCollapsed && (
                  <div className="divide-y divide-border/50 border-t border-border">
                    {items.map(d => (
                      <div key={d.id} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/20">
                        <FileText className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium truncate">{d.name}</p>
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full border border-border text-muted-foreground">{d.version}</span>
                            {d.approved ? <StatusBadge status="APPROVED" size="sm" label={isApiMode() ? 'Disponible' : 'Approuvé'} />
                              : <StatusBadge status="SUBMITTED" size="sm" label="À valider" />}
                          </div>
                          <p className="text-[11px] text-muted-foreground truncate mt-0.5">{d.description}</p>
                          <div className="flex items-center gap-3 mt-1 text-[10px] text-muted-foreground">
                            <span>{d.projectName ?? 'Transverse'}</span>
                            <span>{fmtDate(d.uploadedAt)}</span>
                            <span>{fmtSize(d.size)}</span>
                            <span className="uppercase">{d.extension}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <button onClick={() => setPreview(d)} className="p-1.5 rounded-lg border border-border hover:bg-muted/50" title="Prévisualiser">
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => download(d)} disabled={downloading === d.id}
                            className="p-1.5 rounded-lg border border-border hover:bg-muted/50 disabled:opacity-50"
                            title={isApiMode() ? 'Télécharger le fichier réel' : 'Télécharger (aperçu texte)'}>
                            {downloading === d.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <PortalNotice>
        {isApiMode()
          ? `Fichiers réels issus de la GED (${docs.length} document(s) dans votre périmètre), limités à vos projets. Le téléchargement récupère le fichier d'origine.`
          : 'Bibliothèque de démonstration : les fichiers sont reconstitués à partir des entités du chantier et téléchargés en aperçu texte. Aucun document réel n\'est stocké sur ce poste et aucune donnée ne quitte le navigateur.'}
      </PortalNotice>

      <Dialog open={preview !== null} onOpenChange={open => { if (!open) setPreview(null); }}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {preview && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base break-all">{preview.name}</DialogTitle>
                <DialogDescription>
                  {preview.folder} · {preview.version} · {fmtSize(preview.size)} · déposé le {fmtDate(preview.uploadedAt)}
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-wrap gap-2 text-[11px] my-1">
                <span className="px-2 py-0.5 rounded-full border border-border text-muted-foreground">{KIND_LABELS[preview.kind]}</span>
                <span className="px-2 py-0.5 rounded-full border border-border text-muted-foreground">{preview.projectName ?? 'Transverse'}</span>
                {preview.approved
                  ? <StatusBadge status="APPROVED" size="sm" label={isApiMode() ? 'Disponible' : 'Approuvé'} />
                  : <StatusBadge status="SUBMITTED" size="sm" label="En attente de validation" />}
              </div>
              <p className="text-xs text-muted-foreground mb-2">{preview.description}</p>
              {isApiMode() ? (
                <div className="text-[11px] leading-relaxed bg-muted/30 border border-border rounded-xl p-4 max-h-[40vh] overflow-y-auto space-y-1">
                  <p><span className="font-semibold">Type MIME :</span> {preview.mime}</p>
                  <p><span className="font-semibold">Taille :</span> {fmtSize(preview.size)}</p>
                  <p>Aperçu texte indisponible pour un fichier réel. Téléchargez-le pour le consulter.</p>
                </div>
              ) : (
                <pre className="text-[11px] leading-relaxed whitespace-pre-wrap bg-muted/30 border border-border rounded-xl p-4 max-h-[40vh] overflow-y-auto">
{preview.content}
                </pre>
              )}
              <p className="text-[11px] text-muted-foreground mt-1">
                {isApiMode()
                  ? `Fichier réel au format ${preview.extension.toUpperCase()}, servi par la GED.`
                  : `Rendu texte simplifié — le format d'origine (${preview.extension.toUpperCase()}) sera servi par la GED en production.`}
              </p>
              <DialogFooter>
                <button onClick={() => download(preview)} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">
                  <Download className="w-4 h-4" /> Télécharger
                </button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Messagerie ───────────────────────────────────────────────
const THREAD_CATEGORY: Record<PortalThread['category'], string> = {
  question: 'Question', suivi: 'Suivi de chantier', document: 'Document', facturation: 'Facturation',
};

type ClientMessagesProps = {
  projects: Project[];
  clientId: string;
  projectIds: string[];
  viewer: User | null;
};

/** The API has no messaging resource: show a real empty state, never demo threads. */
function ClientMessages(props: ClientMessagesProps) {
  if (isApiMode()) {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-lg font-bold">Messagerie</h2>
          <p className="text-xs text-muted-foreground">
            Aucune conversation n'est disponible depuis l'API pour le moment.
          </p>
        </div>
        <EmptyState icon={<MessageSquare className="w-8 h-8" />} title="Aucune conversation"
          description="Le backend ne propose pas encore de fil de messagerie pour le portail client. Aucun message de démonstration n'est affiché." />
        <PortalNotice>
          La messagerie n'est pas branchée sur l'API : les échanges restent vides et aucun fil simulé n'est créé.
        </PortalNotice>
      </div>
    );
  }
  return <DemoClientMessages {...props} />;
}

function DemoClientMessages({ projects, clientId, projectIds, viewer }: ClientMessagesProps) {
  const [threads, setThreads] = useState<Awaited<ReturnType<typeof notificationsMockService.listThreads>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [attachment, setAttachment] = useState<{ name: string; size: number; kind: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [composeOpen, setComposeOpen] = useState(false);
  const [draft, setDraft] = useState({ subject: '', body: '', projectId: projects[0]?.id ?? '', category: 'question' as PortalThread['category'] });
  const [confirmClose, setConfirmClose] = useState<PortalThread | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (selectFirst = false) => {
    setLoading(true);
    try {
      const data = await notificationsMockService.listThreads(clientId, viewer?.id ?? '');
      setThreads(data);
      if (selectFirst && data.length > 0) setActiveId(prev => prev ?? data[0].thread.id);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement des messages impossible.');
    } finally {
      setLoading(false);
    }
  }, [clientId, viewer?.id]);

  useEffect(() => { load(true); }, [load]);

  const visible = useMemo(() => threads.filter(({ thread }) => {
    if (thread.projectId && !projectIds.includes(thread.projectId)) return false;
    if (unreadOnly && thread.closed) return false;
    if (unreadOnly && threads.find(t => t.thread.id === thread.id)?.unreadCount === 0) return false;
    if (categoryFilter && thread.category !== categoryFilter) return false;
    return true;
  }), [threads, unreadOnly, categoryFilter, projectIds.join(',')]);

  const active = threads.find(t => t.thread.id === activeId) ?? null;

  useEffect(() => {
    if (!active) return;
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [active?.messages.length]);

  useEffect(() => {
    if (!active || active.unreadCount === 0) return;
    const timer = setTimeout(() => {
      notificationsMockService.markThreadRead(active.thread.id, viewer?.id ?? '').then(() =>
        setThreads(prev => prev.map(t => t.thread.id === active.thread.id ? { ...t, unreadCount: 0 } : t)),
      );
    }, 1200);
    return () => clearTimeout(timer);
  }, [active?.thread.id, active?.unreadCount]);

  const send = async () => {
    if (!active || !body.trim()) return;
    setSending(true);
    try {
      const message = await notificationsMockService.sendPortalMessage({
        threadId: active.thread.id,
        body,
        authorRole: 'client',
        authorId: viewer?.id ?? '',
        authorName: viewer ? `${viewer.firstName} ${viewer.lastName}` : 'Client',
        authorJobTitle: viewer?.jobTitle,
        attachment: attachment ?? undefined,
      });
      const reply = await notificationsMockService.scheduleManagerReply(active.thread.id, body);
      setThreads(prev => prev.map(t => t.thread.id === active.thread.id
        ? { ...t, messages: [...t.messages, message, ...(reply ? [reply] : [])], unreadCount: 1 }
        : t));
      setBody('');
      setAttachment(null);
      if (fileRef.current) fileRef.current.value = '';
      toast.success('Message envoyé à la direction de projet');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Envoi impossible.');
    } finally {
      setSending(false);
    }
  };

  const createThread = async () => {
    if (!draft.subject.trim() || !draft.body.trim()) {
      toast.error('Renseignez l\'objet et le message');
      return;
    }
    setBusy(true);
    try {
      const project = projects.find(p => p.id === draft.projectId);
      const created = await notificationsMockService.createThread({
        clientId,
        subject: draft.subject,
        body: draft.body,
        projectId: project?.id,
        projectName: project?.name,
        category: draft.category,
        authorId: viewer?.id ?? '',
        authorName: viewer ? `${viewer.firstName} ${viewer.lastName}` : 'Client',
        authorJobTitle: viewer?.jobTitle,
      });
      await notificationsMockService.scheduleManagerReply(created.thread.id, draft.body);
      setComposeOpen(false);
      setDraft({ subject: '', body: '', projectId: projects[0]?.id ?? '', category: 'question' });
      await load();
      setActiveId(created.thread.id);
      toast.success('Conversation ouverte');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Création impossible.');
    } finally {
      setBusy(false);
    }
  };

  const doCloseThread = async () => {
    if (!confirmClose) return;
    await notificationsMockService.closeThread(confirmClose.id);
    setConfirmClose(null);
    await load();
    toast.success('Conversation clôturée');
  };

  const exportThread = () => {
    if (!active) return;
    downloadBlob(`fil_${active.thread.id}.csv`, 'text/csv', notificationsMockService.messageCsv(active.messages));
    toast.success('Fil exporté en CSV');
  };

  if (loading && threads.length === 0) {
    return <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="glass-card h-20 animate-pulse" />)}</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Messagerie</h2>
          <p className="text-xs text-muted-foreground">
            Échanges conservés sur ce poste avec accusé de réception généré par le moteur de démonstration.
          </p>
        </div>
        <button onClick={() => setComposeOpen(true)}
          className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">
          <Plus className="w-4 h-4" /> Nouveau message
        </button>
      </div>

      {error && <PortalNotice>{error}</PortalNotice>}

      <div className="grid lg:grid-cols-[280px_1fr] gap-4">
        <div className="glass-card p-3 space-y-2 h-fit">
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => setUnreadOnly(v => !v)}
              className={cn('px-2.5 py-1 rounded-lg text-[11px] border', unreadOnly ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground')}>
              Non lus
            </button>
            <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}
              className="h-7 px-2 rounded-lg bg-muted/40 border border-border text-[11px] focus:outline-none">
              <option value="">Toutes catégories</option>
              {Object.entries(THREAD_CATEGORY).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          {visible.length === 0 ? (
            <p className="text-xs text-muted-foreground px-1 py-6 text-center">Aucune conversation pour ce filtre.</p>
          ) : visible.map(({ thread, messages, unreadCount }) => (
            <button key={thread.id} onClick={() => setActiveId(thread.id)}
              className={cn('w-full text-left rounded-xl p-3 border transition-colors',
                activeId === thread.id ? 'bg-primary/10 border-primary/30' : 'border-border/60 hover:bg-muted/30')}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold truncate">{thread.subject}</p>
                {unreadCount > 0 && (
                  <span className="flex-shrink-0 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-muted-foreground truncate mt-0.5">{thread.projectName ?? 'Sans projet'}</p>
              <div className="flex items-center justify-between mt-1.5">
                <span className="text-[10px] px-1.5 py-0.5 rounded-full border border-border text-muted-foreground">{THREAD_CATEGORY[thread.category]}</span>
                <span className="text-[10px] text-muted-foreground">{messages.length} msg · {timeAgo(thread.lastActivityAt)}</span>
              </div>
              {thread.closed && <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1"><X className="w-2.5 h-2.5" /> Clôturé</p>}
            </button>
          ))}
        </div>

        <div className="glass-card flex flex-col min-h-[460px]">
          {!active ? (
            <EmptyState icon={<MessageSquare className="w-8 h-8" />} title="Sélectionnez une conversation"
              description="Choisissez un fil à gauche ou ouvrez une nouvelle demande." />
          ) : (
            <>
              <div className="flex items-start justify-between gap-3 p-4 border-b border-border">
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{active.thread.subject}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {active.thread.projectName ?? 'Sans projet'} · ouvert le {fmtDate(active.thread.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button onClick={exportThread} className="p-1.5 rounded-lg border border-border hover:bg-muted/50" title="Exporter ce fil en CSV">
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  {!active.thread.closed && (
                    <button onClick={() => setConfirmClose(active.thread)}
                      className="px-2 py-1.5 rounded-lg border border-border text-[11px] text-muted-foreground hover:bg-muted/50">
                      Clôturer
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[420px]">
                {active.messages.map(m => {
                  const mine = m.authorRole === 'client';
                  return (
                    <div key={m.id} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
                      <div className={cn('max-w-[85%] rounded-2xl px-4 py-3 text-sm border',
                        mine ? 'bg-primary/10 border-primary/25' : 'bg-muted/30 border-border')}>
                        <div className="flex items-center gap-2 mb-1">
                          <span className={cn('text-[11px] font-semibold', mine ? 'text-primary' : 'text-foreground')}>{m.authorName}</span>
                          <span className="text-[10px] text-muted-foreground">{m.authorJobTitle ?? (mine ? 'Client' : 'Direction de projet')}</span>
                          {!m.readBy.includes(viewer?.id ?? '') && !mine && (
                            <span className="text-[9px] px-1.5 rounded-full bg-primary text-primary-foreground">nouveau</span>
                          )}
                        </div>
                        <p className="text-[13px] leading-relaxed whitespace-pre-wrap">{m.body}</p>
                        {m.attachment && (
                          <div className="mt-2 flex items-center gap-2 rounded-xl border border-border bg-card/60 px-3 py-2">
                            <Paperclip className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                            <span className="text-[11px] truncate flex-1">{m.attachment.name}</span>
                            <span className="text-[10px] text-muted-foreground">{fmtSize(m.attachment.size)}</span>
                          </div>
                        )}
                        {m.attachmentSimulated && (
                          <p className="text-[10px] text-muted-foreground mt-1 italic">Pièce jointe simulée — aucun fichier n'est transmis.</p>
                        )}
                        <p className="text-[10px] text-muted-foreground mt-1">{fmtDateTime(m.createdAt)} · {timeAgo(m.createdAt)}</p>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              <div className="p-4 border-t border-border">
                {active.thread.closed ? (
                  <p className="text-xs text-muted-foreground flex items-center gap-2">
                    <X className="w-3.5 h-3.5" /> Conversation clôturée — ouvrez un nouveau message pour continuer.
                  </p>
                ) : (
                  <>
                    <div className="flex items-end gap-2">
                      <div className="flex-1">
                        <TextArea value={body} onChange={e => setBody(e.target.value)} rows={2}
                          placeholder="Votre message à la direction de projet…" aria-label="Rédiger un message" />
                      </div>
                      <button onClick={send} disabled={sending || !body.trim()}
                        className="h-9 px-4 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60 flex items-center gap-2">
                        {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                        Envoyer
                      </button>
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      <input ref={fileRef} type="file" className="hidden" onChange={e => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setAttachment({ name: f.name, size: f.size, kind: f.type || 'fichier' });
                        toast.info('Pièce jointe simulée : seul le nom du fichier est enregistré');
                      }} />
                      <button onClick={() => fileRef.current?.click()}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border text-[11px] text-muted-foreground hover:bg-muted/50">
                        <Paperclip className="w-3.5 h-3.5" /> Joindre un fichier
                      </button>
                      {attachment && (
                        <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                          {attachment.name} ({fmtSize(attachment.size)})
                          <button onClick={() => { setAttachment(null); if (fileRef.current) fileRef.current.value = ''; }}
                            className="hover:text-foreground" aria-label="Retirer la pièce jointe"><X className="w-3 h-3" /></button>
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <PortalNotice>
        Aucun serveur de messagerie n'est branché : vos messages et les accusés de réception sont persistés localement
        (clé <code>portal_messages</code>) et une notification interne est émise pour chaque réception.
      </PortalNotice>

      <Dialog open={composeOpen} onOpenChange={setComposeOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">Nouveau message</DialogTitle>
            <DialogDescription>Adressez une demande à la direction de projet.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 my-2">
            <Field label="Objet" required>
              <TextInput value={draft.subject} onChange={e => setDraft(d => ({ ...d, subject: e.target.value }))} placeholder="Ex. Demande de planning de réception" />
            </Field>
            <FieldGrid2>
              <Field label="Projet concerné">
                <SelectInput value={draft.projectId} onChange={e => setDraft(d => ({ ...d, projectId: e.target.value }))}
                  options={projects.map(p => ({ value: p.id, label: p.name }))} placeholder="Aucun projet" />
              </Field>
              <Field label="Catégorie">
                <SelectInput value={draft.category} onChange={e => setDraft(d => ({ ...d, category: e.target.value as PortalThread['category'] }))}
                  options={Object.entries(THREAD_CATEGORY).map(([value, label]) => ({ value, label }))} />
              </Field>
            </FieldGrid2>
            <Field label="Message" required>
              <TextArea rows={4} value={draft.body} onChange={e => setDraft(d => ({ ...d, body: e.target.value }))} />
            </Field>
          </div>
          <DialogFooter className="gap-2">
            <button onClick={() => setComposeOpen(false)} className="px-3 py-2 rounded-xl border border-border text-sm hover:bg-muted/50">Annuler</button>
            <button onClick={createThread} disabled={busy}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Envoyer
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog open={confirmClose !== null} onOpenChange={() => setConfirmClose(null)}
        title="Clôturer la conversation ?"
        description="Le fil restera consultable mais les réponses seront bloquées. Vous pourrez ouvrir une nouvelle conversation."
        confirmLabel="Clôturer" cancelLabel="Continuer" variant="destructive" onConfirm={doCloseThread} />
    </div>
  );
}

function FieldGrid2({ children }: { children: React.ReactNode }) {
  return <div className="grid sm:grid-cols-2 gap-3">{children}</div>;
}

// ─── Profil client ────────────────────────────────────────────
function ClientProfile({ client, projects, viewerId }: { client: Client | null; projects: Project[]; viewerId: string }) {
  const { user, updateUser } = useAuthStore();
  const [form, setForm] = useState({ phone: user?.phone ?? '', jobTitle: user?.jobTitle ?? '', address: user?.address ?? '' });
  const [saving, setSaving] = useState(false);
  const [manager, setManager] = useState<User | null>(null);

  useEffect(() => {
    const pmId = projects[0]?.projectManagerId;
    if (!pmId) return;
    if (isApiMode()) {
      // CLIENT has no users.read permission: fail closed instead of reading
      // the demo directory or calling an endpoint the backend would reject.
      return;
    }
    usersMockService.getById(pmId).then(setManager);
  }, [projects[0]?.projectManagerId]);

  const save = async () => {
    setSaving(true);
    try {
      await updateUser(form);
      toast.success('Profil mis à jour');
    } catch (e) {
      if (isApiMode()) toast.error(e instanceof Error ? e.message : 'Mise à jour impossible.');
      else throw e;
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-bold">Mon profil</h2>
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="glass-card p-5 space-y-3">
          <h3 className="font-semibold text-sm flex items-center gap-2"><UserCog className="w-4 h-4 text-primary" />Mes coordonnées</h3>
          <Field label="Email de connexion" hint="L\'email du compte client est géré par la direction de projet.">
            <TextInput value={user?.email ?? ''} readOnly disabled />
          </Field>
          <Field label="Téléphone"><TextInput value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="+216 …" /></Field>
          <Field label="Fonction"><TextInput value={form.jobTitle} onChange={e => setForm(f => ({ ...f, jobTitle: e.target.value }))} /></Field>
          <Field label="Adresse de facturation"><TextInput value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} placeholder="Adresse complète" /></Field>
          <button onClick={save} disabled={saving}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Enregistrer
          </button>
        </div>

        <div className="glass-card p-5 space-y-3">
          <h3 className="font-semibold text-sm">Informations contractuelles</h3>
          <dl className="text-xs space-y-2">
            <Row label="Société" value={client?.companyName ?? '—'} />
            <Row label="Contact légal" value={client?.contactPerson ?? '—'} />
            <Row label="Identifiant fiscal" value={client?.taxId ?? '—'} />
            <Row label="Adresse" value={client ? `${client.address}, ${client.city} ${client.country}` : '—'} />
            <Row label="Compte client" value={client?.id ?? '—'} />
            <Row label="Identifiant utilisateur" value={viewerId} />
            <Row label="Projets rattachés" value={projects.map(p => p.code).join(', ') || '—'} />
          </dl>
          <div className="pt-3 border-t border-border">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">Votre interlocuteur</p>
            {manager ? (
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
                  {manager.firstName[0]}{manager.lastName[0]}
                </div>
                <div>
                  <p className="text-sm font-medium">{manager.firstName} {manager.lastName}</p>
                  <p className="text-[11px] text-muted-foreground">{manager.jobTitle ?? 'Direction de projet'} · {manager.phone}</p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                {isApiMode() && client?.contactPerson
                  ? `Interlocuteur référencé : ${client.contactPerson}.`
                  : 'Aucun chef de projet rattaché.'}
              </p>
            )}
          </div>
        </div>
      </div>
      <PortalNotice>
        {isApiMode()
          ? 'Les informations contractuelles proviennent de l’API ; la mise à jour des coordonnées est soumise aux permissions de votre compte.'
          : 'Modifications enregistrées dans le référentiel utilisateurs de démonstration ; vos identifiants de connexion ne changent pas.'}
      </PortalNotice>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium text-right break-words">{value}</dd>
    </div>
  );
}

// ── Router ────────────────────────────────────────────────────
export default function ClientPortal() {
  const { user } = useAuthStore();
  const location = useLocation();
  const path = location.pathname;
  const ctx = usePortalContext(user?.clientId);
  const [docCount, setDocCount] = useState<{ pending: number; unread: number }>({ pending: 0, unread: 0 });

  useEffect(() => {
    if (ctx.loading || !ctx.clientId) return;
    if (isApiMode()) {
      // No approval workflow and no messaging resource in the API: never
      // count demo documents or demo threads here.
      setDocCount({ pending: 0, unread: 0 });
      return;
    }
    let alive = true;
    (async () => {
      const [docs, threads] = await Promise.all([
        reportsMockService.listPortalDocuments(ctx.clientId!),
        notificationsMockService.listThreads(ctx.clientId!, user?.id ?? ''),
      ]);
      if (!alive) return;
      setDocCount({
        pending: docs.filter(d => !d.approved && (!d.projectId || ctx.projectIds.includes(d.projectId))).length,
        unread: threads.filter(t => !t.thread.projectId || ctx.projectIds.includes(t.thread.projectId))
          .reduce((s, t) => s + t.unreadCount, 0),
      });
    })();
    return () => { alive = false; };
  }, [ctx.loading, ctx.clientId, ctx.projectIds.join(','), user?.id]);

  if (ctx.loading) {
    return (
      <DashboardLayout>
        <div className="space-y-4">
          <div className="glass-card h-8 w-64 animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => <div key={i} className="glass-card h-20 animate-pulse" />)}
          </div>
          <div className="glass-card h-64 animate-pulse" />
        </div>
      </DashboardLayout>
    );
  }

  if (!ctx.client || !ctx.clientId) {
    return (
      <DashboardLayout>
        <div className="glass-card p-8 max-w-2xl mx-auto text-center space-y-3">
          <AlertCircle className="w-10 h-10 mx-auto text-orange-400" />
          <h1 className="text-lg font-bold">Accès au portail indisponible</h1>
          <p className="text-sm text-muted-foreground">{ctx.error ?? 'Impossible de déterminer votre périmètre client.'}</p>
          <PortalNotice>Aucune donnée d\'un autre client n\'est affichée tant que le rattachement n\'est pas valide.</PortalNotice>
        </div>
      </DashboardLayout>
    );
  }

  const clientId = ctx.clientId;

  const renderContent = () => {
    if (path.endsWith('/progress')) return <ClientProgress projects={ctx.projects} clientId={clientId} />;
    if (path.endsWith('/milestones')) return <ClientMilestones projects={ctx.projects} />;
    if (path.endsWith('/reports')) return <ClientReports projects={ctx.projects} clientId={clientId} projectIds={ctx.projectIds} />;
    if (path.endsWith('/documents')) return <ClientDocuments clientId={clientId} projectIds={ctx.projectIds} projects={ctx.projects} />;
    if (path.endsWith('/messages')) return <ClientMessages projects={ctx.projects} clientId={clientId} projectIds={ctx.projectIds} viewer={user} />;
    if (path.endsWith('/profile')) return <ClientProfile client={ctx.client} projects={ctx.projects} viewerId={user?.id ?? ''} />;
    return <ClientOverview client={ctx.client} projects={ctx.projects} pendingDocs={docCount.pending} unreadMessages={docCount.unread} />;
  };

  return <DashboardLayout>{renderContent()}</DashboardLayout>;
}
