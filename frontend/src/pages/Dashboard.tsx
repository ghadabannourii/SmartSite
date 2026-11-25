import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AreaChart, Area, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Building2, Users, Package, AlertTriangle, ClipboardList, Bell, ShoppingCart, DollarSign, Brain, ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { StatCard } from '@/components/common/StatCard';
import { MapView, type MapPoint } from '@/components/common/MapView';
import { StatusBadge } from '@/components/common/StatusBadge';
import { PageSkeleton } from '@/components/common/LoadingSkeleton';
import { useAuthStore } from '@/stores/auth-store';
import { usePermission } from '@/hooks/usePermission';
import { isApiMode } from '@/lib/auth-config';
import { reportsService } from '@/services/reports.service';
import { projectsService } from '@/services/projects.service';
import { notificationsService } from '@/services/notifications.service';
import { planningService } from '@/services/planning.service';
import { auditService } from '@/services/audit.service';
import { aiMockService } from '@/services/mock/ai.mock-service';
import type { AIPrediction, Project, Notification } from '@/types';

const CHART_COLORS = {
  primary: 'hsl(122, 39%, 49%)',
  blue: 'hsl(210, 79%, 51%)',
  orange: 'hsl(36, 100%, 50%)',
  red: 'hsl(0, 72%, 51%)',
};

const PIE_COLORS = ['#22c55e', '#f97316', '#ef4444', '#8b5cf6', '#06b6d4'];

/** Safe fallback for one module: a permission denial must not zero the others. */
function emptyDashboardStats(): Awaited<ReturnType<typeof reportsService.getDashboardStats>> {
  return {
    projStats: {
      total: 0, active: 0, planning: 0, completed: 0, onHold: 0,
      avgProgress: 0, totalBudget: 0, totalSpent: 0,
      statusCounts: {
        planning: 0, active: 0, 'on-track': 0, 'at-risk': 0,
        delayed: 0, completed: 0, archived: 0,
      },
    },
    matStats: {
      totalItems: 0, totalValue: 0, availableValue: 0,
      lowStockCount: 0, criticalCount: 0, outOfStockCount: 0,
    },
    incStats: {
      total: 0, open: 0, critical: 0, investigating: 0,
      resolved: 0, totalInjuries: 0, overdue: 0,
    },
    empStats: { total: 0, available: 0, assigned: 0, onLeave: 0, teams: 0 },
    poStats: {
      totalOrders: 0, pendingApproval: 0, totalValue: 0,
      delivered: 0, partiallyDelivered: 0,
    },
  };
}

interface RoleKpi {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: ReactNode;
  color: 'primary' | 'blue' | 'orange' | 'red' | 'purple' | 'cyan';
}

export default function Dashboard() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const canProjects = usePermission('projects.read');
  const canEmployees = usePermission('employees.read');
  const canMaterials = usePermission('materials.read');
  const canOrders = usePermission('orders.read');
  const canIncidents = usePermission('incidents.read');
  const canAI = usePermission('ai.read');
  const canTasks = usePermission('tasks.read');
  const canAudit = usePermission('audit.read');
  const canNotifications = usePermission('notifications.read');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<Awaited<ReturnType<typeof reportsService.getDashboardStats>> | null>(null);
  const [progressData, setProgressData] = useState<Array<{ month: string; planned: number; actual: number }>>([]);
  const [statusDist, setStatusDist] = useState<Array<{ name: string; value: number; color: string }>>([]);
  const [recentProjects, setRecentProjects] = useState<Project[]>([]);
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [recentNotifs, setRecentNotifs] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [taskStats, setTaskStats] = useState<Awaited<ReturnType<typeof planningService.getStats>> | null>(null);
  const [auditEvents, setAuditEvents] = useState(0);
  const [predictions, setPredictions] = useState<AIPrediction[]>([]);

  const mapPoints = useMemo<MapPoint[]>(() => allProjects.map(p => ({
    id: p.id,
    name: p.name,
    latitude: p.latitude,
    longitude: p.longitude,
    address: p.location,
    subtitle: `${p.progress}% réalisé`,
    tone: p.status === 'completed' ? 'success' : p.status === 'delayed' ? 'destructive' : p.status === 'at-risk' ? 'warning' : 'primary',
    meta: [
      { label: 'Budget', value: `${(p.budget / 1000).toFixed(0)} K DT` },
      { label: 'Dépensé', value: `${Math.round((p.spent / p.budget) * 100)} %` },
    ],
    onSelect: () => navigate(`/projects/${p.id}`),
  })), [allProjects, navigate]);

  useEffect(() => {
    const lastWeek = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
    // Each widget owns its failure: `/audit-logs` is 403 for roles without
    // audit.read, but projects/tasks/notifications must still render real data.
    Promise.all([
      reportsService.getDashboardStats().catch(emptyDashboardStats),
      reportsService.getMonthlyProgressData().catch(() => [] as Array<{ month: string; planned: number; actual: number }>),
      reportsService.getProjectStatusDistribution().catch(() => [] as Array<{ name: string; value: number; color: string }>),
      projectsService.getAll().catch(() => [] as Project[]),
      user ? notificationsService.list(user.id).catch(() => [] as Notification[]) : Promise.resolve([] as Notification[]),
      planningService.getStats().catch(() => null),
      auditService.list({ from: lastWeek, pageSize: 1 }).catch(() => ({ total: 0 })),
      isApiMode() ? Promise.resolve([] as AIPrediction[]) : aiMockService.getPredictions(),
    ]).then(([s, prog, dist, projects, notifs, tasks, audit, preds]) => {
      setStats(s);
      setProgressData(prog);
      setStatusDist(dist);
      setAllProjects(projects);
      setRecentProjects(projects.slice(0, 5));
      const unread = notifs.filter(n => !n.read);
      setUnreadCount(unread.length);
      setRecentNotifs(unread.slice(0, 4));
      setTaskStats(tasks);
      setAuditEvents(audit.total);
      setPredictions(preds);
      setLoading(false);
    }).catch(() => {
      // Defensive: only reached if a catch handler itself throws.
      setStats(emptyDashboardStats());
      setLoading(false);
    });
  }, [user]);

  if (loading) return <DashboardLayout><PageSkeleton /></DashboardLayout>;
  if (!stats) return null;

  const { projStats, matStats, incStats, empStats, poStats } = stats;

  const moduleKpis: RoleKpi[] = [];
  if (canProjects) {
    moduleKpis.push(
      { title: 'Projets actifs', value: projStats.active, icon: <Building2 className="w-5 h-5" />, color: 'primary' },
      { title: 'Budget total', value: `${(projStats.totalBudget / 1_000_000).toFixed(1)} M DT`, icon: <DollarSign className="w-5 h-5" />, color: 'cyan' },
      { title: 'Projets terminés', value: projStats.completed, icon: <CheckCircle2 className="w-5 h-5" />, color: 'primary' },
      { title: 'Projets retardés', value: projStats.statusCounts.delayed, icon: <Clock className="w-5 h-5" />, color: 'red' },
    );
  }
  if (canEmployees) {
    moduleKpis.push({ title: 'Employés', value: empStats.total, subtitle: `${empStats.assigned} assignés`, icon: <Users className="w-5 h-5" />, color: 'blue' });
  }
  if (canIncidents) {
    moduleKpis.push({ title: 'Incidents ouverts', value: incStats.open, subtitle: `${incStats.critical} critiques`, icon: <AlertTriangle className="w-5 h-5" />, color: 'red' });
  }
  if (canMaterials) {
    moduleKpis.push({ title: 'Stock matériaux', value: `${(matStats.totalValue / 1000).toFixed(0)} K DT`, subtitle: `${matStats.lowStockCount} en alerte`, icon: <Package className="w-5 h-5" />, color: 'orange' });
  }
  if (canOrders) {
    moduleKpis.push({ title: 'Commandes en cours', value: poStats.totalOrders, subtitle: `${poStats.pendingApproval} en approbation`, icon: <ShoppingCart className="w-5 h-5" />, color: 'purple' });
  }

  const roleKpis: RoleKpi[] = [];
  if (canTasks && taskStats) {
    roleKpis.push(
      {
        title: 'Tâches en retard',
        value: taskStats.overdue,
        subtitle: `${taskStats.inProgress} en cours · ${taskStats.blocked} bloquées`,
        icon: <Clock className="w-5 h-5" />,
        color: 'orange',
      },
      {
        title: 'Tâches terminées',
        value: taskStats.done,
        subtitle: `${taskStats.total} tâches au total`,
        icon: <CheckCircle2 className="w-5 h-5" />,
        color: 'primary',
      },
    );
  }
  if (canAudit) {
    roleKpis.push({
      title: 'Événements audit (7 j)',
      value: auditEvents,
      subtitle: isApiMode() ? 'Journal d’audit réel' : 'Journal local de démonstration',
      icon: <ClipboardList className="w-5 h-5" />,
      color: 'purple',
    });
  }
  if (canNotifications) {
    roleKpis.push({
      title: 'Alertes non lues',
      value: unreadCount,
      subtitle: 'Notifications vous concernant',
      icon: <Bell className="w-5 h-5" />,
      color: 'red',
    });
  }

  return (
    <DashboardLayout>
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-xl font-bold">
          Bonjour, <span className="gradient-text">{user?.firstName}</span> 👋
        </h1>
        <p className="text-sm text-muted-foreground mt-1">Voici l'état de la plateforme SmartSite AI</p>
      </div>

      {/* KPI Row – only modules the user is allowed to read */}
      {moduleKpis.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {moduleKpis.map(kpi => <StatCard key={kpi.title} {...kpi} />)}
        </div>
      )}

      {roleKpis.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold">Selon vos accès</h2>
            <span className="text-xs text-muted-foreground">
              {isApiMode()
                ? 'Valeurs calculées sur les données réelles de l’API'
                : 'Valeurs calculées sur les données de la démo'}
            </span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {roleKpis.map(kpi => <StatCard key={kpi.title} {...kpi} />)}
          </div>
        </div>
      )}

      {/* Charts Row */}
      <div className="grid lg:grid-cols-3 gap-4 mb-6">
        {/* Progress Chart */}
        <div className="lg:col-span-2 glass-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-sm">Avancement global des projets</h3>
            <span className="text-xs text-muted-foreground">6 derniers mois</span>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={progressData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="gradPlanned" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={CHART_COLORS.blue} stopOpacity={0.15} />
                  <stop offset="95%" stopColor={CHART_COLORS.blue} stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gradActual" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={CHART_COLORS.primary} stopOpacity={0.2} />
                  <stop offset="95%" stopColor={CHART_COLORS.primary} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,30%,18%)" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: 'hsl(220,40%,10%)', border: '1px solid hsl(220,30%,18%)', borderRadius: 12, fontSize: 12 }} />
              <Area type="monotone" dataKey="planned" stroke={CHART_COLORS.blue} strokeWidth={2} fill="url(#gradPlanned)" name="Planifié %" dot={false} />
              <Area type="monotone" dataKey="actual" stroke={CHART_COLORS.primary} strokeWidth={2} fill="url(#gradActual)" name="Réel %" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
          <div className="flex gap-4 mt-2">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className="w-3 h-0.5 rounded bg-blue-500 inline-block" />Planifié</div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className="w-3 h-0.5 rounded bg-primary inline-block" />Réel</div>
          </div>
        </div>

        {/* Status distribution */}
        <div className="glass-card p-5">
          <h3 className="font-semibold text-sm mb-4">Statut des projets</h3>
          <ResponsiveContainer width="100%" height={160}>
            <PieChart>
              <Pie data={statusDist} cx="50%" cy="50%" innerRadius={45} outerRadius={70} paddingAngle={3} dataKey="value">
                {statusDist.map((entry, i) => (
                  <Cell key={i} fill={entry.color} stroke="transparent" />
                ))}
              </Pie>
              <Tooltip contentStyle={{ background: 'hsl(220,40%,10%)', border: '1px solid hsl(220,30%,18%)', borderRadius: 12, fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
          <div className="space-y-1.5 mt-2">
            {statusDist.map((s, i) => (
              <div key={i} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full" style={{ background: s.color }} />
                  <span className="text-muted-foreground">{s.name}</span>
                </div>
                <span className="font-medium">{s.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Geolocation */}
      <div className="glass-card p-5 mb-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-semibold text-sm">Chantiers géolocalisés</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Position réelle des sites suivis par la plateforme · Leaflet + OpenStreetMap
            </p>
          </div>
          <Link to="/projects" className="text-xs text-primary hover:underline flex items-center gap-1">
            Carte complète <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
        <MapView points={mapPoints} height="300px" />
      </div>

      {/* Bottom row – permission-scoped panels */}
      <div className="grid lg:grid-cols-3 gap-4">
        {canProjects && <div className="lg:col-span-2 glass-card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <h3 className="font-semibold text-sm">Projets récents</h3>
            <Link to="/projects" className="text-xs text-primary hover:underline flex items-center gap-1">
              Voir tout <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="divide-y divide-border/50">
            {recentProjects.map(project => (
              <Link to={`/projects/${project.id}`} key={project.id} className="flex items-center gap-3 px-5 py-3 hover:bg-muted/20 transition-colors">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Building2 className="w-4 h-4 text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{project.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{project.location}</p>
                </div>
                <div className="flex items-center gap-3 flex-shrink-0">
                  <div className="hidden sm:block w-20">
                    <div className="flex justify-between text-[10px] text-muted-foreground mb-0.5">
                      <span>{project.progress}%</span>
                    </div>
                    <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                      <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${project.progress}%` }} />
                    </div>
                  </div>
                  <StatusBadge status={project.status} size="sm" />
                </div>
              </Link>
            ))}
          </div>
        </div>}

        {/* AI Insights + Notifications */}
        <div className="space-y-4">
          {/* AI Predictions */}
          {canAI && <div className="glass-card overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div className="flex items-center gap-2">
                <Brain className="w-4 h-4 text-primary" />
                <h3 className="font-semibold text-sm">Prédictions IA</h3>
              </div>
              <Link to="/ai-predictions" className="text-xs text-primary hover:underline">Voir tout</Link>
            </div>
            <p className="px-5 pt-3 text-[10px] text-muted-foreground">
              {isApiMode()
                ? 'Aucune prédiction simulée en mode API : le service IA doit fournir les données réelles.'
                : 'Simulation locale · SmartSite-Rules v2.4 (démo) · calculée sur les données de la plateforme'}
            </p>
            <div className="divide-y divide-border/50">
              {predictions.slice(0, 3).map(pred => (
                <div key={pred.id} className="px-4 py-3">
                  <div className="flex items-start gap-2">
                    <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 mt-1.5 ${pred.confidence > 85 ? 'bg-destructive' : pred.confidence > 75 ? 'bg-orange-400' : 'bg-yellow-400'}`} />
                    <div className="min-w-0">
                      <p className="text-xs font-medium leading-tight">{pred.title}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">Confiance : {pred.confidence}%</p>
                    </div>
                  </div>
                </div>
              ))}
              {predictions.length === 0 && (
                <div className="px-4 py-4 text-xs text-muted-foreground text-center">Aucune prédiction disponible</div>
              )}
            </div>
          </div>}

          {/* Unread notifications */}
          {canNotifications && <div className="glass-card overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <h3 className="font-semibold text-sm">Alertes récentes</h3>
              <Link to="/notifications" className="text-xs text-primary hover:underline">Voir tout</Link>
            </div>
            <div className="divide-y divide-border/50">
              {recentNotifs.slice(0, 3).map(n => (
                <div key={n.id} className="flex items-start gap-2.5 px-4 py-3">
                  <div className={`mt-1.5 w-1.5 h-1.5 rounded-full flex-shrink-0 ${n.priority === 'urgent' ? 'bg-destructive' : n.priority === 'high' ? 'bg-orange-400' : 'bg-yellow-400'}`} />
                  <div className="min-w-0">
                    <p className="text-xs font-medium leading-tight line-clamp-2">{n.title}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{new Date(n.createdAt).toLocaleDateString('fr-FR')}</p>
                  </div>
                </div>
              ))}
              {recentNotifs.length === 0 && (
                <div className="px-4 py-4 text-xs text-muted-foreground text-center">Aucune alerte non lue</div>
              )}
            </div>
          </div>}
        </div>
      </div>
    </DashboardLayout>
  );
}
