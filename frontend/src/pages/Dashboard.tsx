import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Building2, Users, Package, AlertTriangle, TrendingUp, ShoppingCart, DollarSign, Brain, ArrowRight, CheckCircle2, Clock, XCircle } from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { StatCard } from '@/components/common/StatCard';
import { MapView, type MapPoint } from '@/components/common/MapView';
import { StatusBadge } from '@/components/common/StatusBadge';
import { PageSkeleton } from '@/components/common/LoadingSkeleton';
import { useAuthStore } from '@/stores/auth-store';
import { reportsMockService } from '@/services/mock/reports.mock-service';
import { projectsMockService } from '@/services/mock/projects.mock-service';
import { notificationsMockService } from '@/services/mock/notifications.mock-service';
import { incidentsMockService } from '@/services/mock/incidents.mock-service';
import { MOCK_PREDICTIONS } from '@/mocks/ai-data.mock';
import type { Project, Notification } from '@/types';

const CHART_COLORS = {
  primary: 'hsl(122, 39%, 49%)',
  blue: 'hsl(210, 79%, 51%)',
  orange: 'hsl(36, 100%, 50%)',
  red: 'hsl(0, 72%, 51%)',
};

const PIE_COLORS = ['#22c55e', '#f97316', '#ef4444', '#8b5cf6', '#06b6d4'];

export default function Dashboard() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<Awaited<ReturnType<typeof reportsMockService.getDashboardStats>> | null>(null);
  const [progressData, setProgressData] = useState<Array<{ month: string; planned: number; actual: number }>>([]);
  const [costData, setCostData] = useState<Array<{ month: string; budget: number; actual: number }>>([]);
  const [statusDist, setStatusDist] = useState<Array<{ name: string; value: number; color: string }>>([]);
  const [recentProjects, setRecentProjects] = useState<Project[]>([]);
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [recentNotifs, setRecentNotifs] = useState<Notification[]>([]);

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
    Promise.all([
      reportsMockService.getDashboardStats(),
      reportsMockService.getMonthlyProgressData(),
      reportsMockService.getMonthlyCostData(),
      reportsMockService.getProjectStatusDistribution(),
      projectsMockService.getAll(),
      user ? notificationsMockService.list(user.id) : Promise.resolve([]),
    ]).then(([s, prog, cost, dist, projects, notifs]) => {
      setStats(s);
      setProgressData(prog);
      setCostData(cost);
      setStatusDist(dist);
      setAllProjects(projects);
      setRecentProjects(projects.slice(0, 5));
      setRecentNotifs((notifs as Notification[]).filter(n => !n.read).slice(0, 4));
      setLoading(false);
    });
  }, [user]);

  if (loading) return <DashboardLayout><PageSkeleton /></DashboardLayout>;
  if (!stats) return null;

  const { projStats, matStats, incStats, empStats, poStats } = stats;

  return (
    <DashboardLayout>
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-xl font-bold">
          Bonjour, <span className="gradient-text">{user?.firstName}</span> 👋
        </h1>
        <p className="text-sm text-muted-foreground mt-1">Voici l'état de la plateforme SmartSite AI</p>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Projets actifs" value={projStats.active} icon={<Building2 className="w-5 h-5" />} change={8.3} color="primary" />
        <StatCard title="Employés" value={empStats.total} subtitle={`${empStats.assigned} assignés`} icon={<Users className="w-5 h-5" />} change={3.1} color="blue" />
        <StatCard title="Budget total" value={`${(projStats.totalBudget / 1_000_000).toFixed(1)} M DT`} icon={<DollarSign className="w-5 h-5" />} change={12.5} color="cyan" />
        <StatCard title="Incidents ouverts" value={incStats.open} subtitle={`${incStats.critical} critiques`} icon={<AlertTriangle className="w-5 h-5" />} change={-22} color="red" />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Stock matériaux" value={`${(matStats.totalValue / 1000).toFixed(0)} K DT`} subtitle={`${matStats.lowStockCount} en alerte`} icon={<Package className="w-5 h-5" />} color="orange" />
        <StatCard title="Commandes en cours" value={poStats.totalOrders} subtitle={`${poStats.pendingApproval} en approbation`} icon={<ShoppingCart className="w-5 h-5" />} color="purple" />
        <StatCard title="Projets terminés" value={projStats.completed} icon={<CheckCircle2 className="w-5 h-5" />} color="primary" />
        <StatCard title="Projets retardés" value={projStats.delayed} icon={<Clock className="w-5 h-5" />} color="red" />
      </div>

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

      {/* Bottom row */}
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 glass-card overflow-hidden">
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
        </div>

        {/* AI Insights + Notifications */}
        <div className="space-y-4">
          {/* AI Predictions */}
          <div className="glass-card overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div className="flex items-center gap-2">
                <Brain className="w-4 h-4 text-primary" />
                <h3 className="font-semibold text-sm">Prédictions IA</h3>
              </div>
              <Link to="/ai-predictions" className="text-xs text-primary hover:underline">Voir tout</Link>
            </div>
            <div className="divide-y divide-border/50">
              {MOCK_PREDICTIONS.slice(0, 3).map(pred => (
                <div key={pred.id} className="px-4 py-3">
                  <div className="flex items-start gap-2">
                    <div className={`mt-0.5 w-1.5 h-1.5 rounded-full flex-shrink-0 mt-1.5 ${pred.confidence > 85 ? 'bg-destructive' : pred.confidence > 75 ? 'bg-orange-400' : 'bg-yellow-400'}`} />
                    <div className="min-w-0">
                      <p className="text-xs font-medium leading-tight">{pred.title}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">Confiance : {pred.confidence}%</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Unread notifications */}
          <div className="glass-card overflow-hidden">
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
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
