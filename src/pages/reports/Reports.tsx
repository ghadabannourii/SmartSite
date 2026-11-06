import { useState, useEffect } from 'react';
import { BarChart3, Download, TrendingUp, Package, ShoppingCart, ShieldCheck, Users } from 'lucide-react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, AreaChart, Area } from 'recharts';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { reportsMockService } from '@/services/mock/reports.mock-service';
import { toast } from 'sonner';

const COLORS = ['hsl(122,39%,49%)', 'hsl(210,79%,51%)', 'hsl(36,100%,50%)', 'hsl(0,72%,51%)', 'hsl(280,65%,60%)'];

export default function Reports() {
  const [progressData, setProgressData] = useState<unknown[]>([]);
  const [costData, setCostData] = useState<unknown[]>([]);
  const [statusDist, setStatusDist] = useState<unknown[]>([]);
  const [incidentTrend, setIncidentTrend] = useState<unknown[]>([]);
  const [materialData, setMaterialData] = useState<unknown[]>([]);
  const [procData, setProcData] = useState<unknown[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      reportsMockService.getMonthlyProgressData(),
      reportsMockService.getMonthlyCostData(),
      reportsMockService.getProjectStatusDistribution(),
      reportsMockService.getIncidentTrend(),
      reportsMockService.getMaterialConsumptionByProject(),
      reportsMockService.getProcurementByMonth(),
    ]).then(([prog, cost, dist, inc, mat, proc]) => {
      setProgressData(prog); setCostData(cost); setStatusDist(dist);
      setIncidentTrend(inc); setMaterialData(mat); setProcData(proc);
      setLoading(false);
    });
  }, []);



  return (
    <DashboardLayout>
      <PageHeader
        title="Analytiques & Rapports"
        subtitle="Tableaux de bord et indicateurs de performance"
        icon={<BarChart3 className="w-5 h-5" />}
        actions={
          <button onClick={() => toast.info('Export PDF – fonctionnalité simulée')} className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-border text-sm hover:bg-muted/50">
            <Download className="w-4 h-4" /> Exporter
          </button>
        }
      />

      <Tabs defaultValue="projects">
        <TabsList className="glass-card p-1 mb-5 flex-wrap h-auto">
          <TabsTrigger value="projects" className="text-xs"><TrendingUp className="w-3.5 h-3.5 mr-1" />Projets</TabsTrigger>
          <TabsTrigger value="materials" className="text-xs"><Package className="w-3.5 h-3.5 mr-1" />Matériaux</TabsTrigger>
          <TabsTrigger value="procurement" className="text-xs"><ShoppingCart className="w-3.5 h-3.5 mr-1" />Achats</TabsTrigger>
          <TabsTrigger value="incidents" className="text-xs"><ShieldCheck className="w-3.5 h-3.5 mr-1" />QHSE</TabsTrigger>
        </TabsList>

        <TabsContent value="projects" className="space-y-6">
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="glass-card p-5">
              <h3 className="font-semibold text-sm mb-4">Avancement mensuel</h3>
              {!loading && (
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={progressData as Array<{month:string;planned:number;actual:number}>} margin={{ left: -20 }}>
                    <defs>
                      <linearGradient id="rg1" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="hsl(122,39%,49%)" stopOpacity={0.2}/><stop offset="95%" stopColor="hsl(122,39%,49%)" stopOpacity={0}/></linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,30%,18%)" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: 'hsl(220,40%,10%)', border: '1px solid hsl(220,30%,18%)', borderRadius: 12, fontSize: 11 }} />
                    <Area type="monotone" dataKey="planned" stroke="hsl(210,79%,51%)" strokeWidth={2} fill="transparent" name="Planifié %" />
                    <Area type="monotone" dataKey="actual" stroke="hsl(122,39%,49%)" strokeWidth={2} fill="url(#rg1)" name="Réel %" />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className="glass-card p-5">
              <h3 className="font-semibold text-sm mb-4">Dépenses mensuelles (M DT)</h3>
              {!loading && (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={costData as Array<{month:string;budget:number;actual:number}>} margin={{ left: -20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,30%,18%)" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: 'hsl(220,40%,10%)', border: '1px solid hsl(220,30%,18%)', borderRadius: 12, fontSize: 11 }} />
                    <Bar dataKey="budget" fill="hsl(210,79%,51%)" radius={[3,3,0,0]} name="Budget" />
                    <Bar dataKey="actual" fill="hsl(122,39%,49%)" radius={[3,3,0,0]} name="Réel" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
          <div className="glass-card p-5 flex flex-col lg:flex-row gap-6 items-center">
            <div className="flex-shrink-0">
              <h3 className="font-semibold text-sm mb-4">Statut des projets</h3>
              {!loading && (
                <ResponsiveContainer width={200} height={160}>
                  <PieChart>
                    <Pie data={statusDist as Array<{name:string;value:number;color:string}>} cx="50%" cy="50%" innerRadius={45} outerRadius={70} paddingAngle={3} dataKey="value">
                      {(statusDist as Array<{color:string}>).map((e, i) => <Cell key={i} fill={e.color} stroke="transparent" />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: 'hsl(220,40%,10%)', border: '1px solid hsl(220,30%,18%)', borderRadius: 12, fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className="space-y-2 flex-1">
              {(statusDist as Array<{name:string;value:number;color:string}>).map((s, i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: s.color }} />
                  <span className="text-sm text-muted-foreground flex-1">{s.name}</span>
                  <span className="text-sm font-bold">{s.value}</span>
                </div>
              ))}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="materials">
          <div className="glass-card p-5">
            <h3 className="font-semibold text-sm mb-4">Consommation matériaux par projet</h3>
            {!loading && (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={materialData as unknown[]} margin={{ left: -20 }}>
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
            )}
          </div>
        </TabsContent>

        <TabsContent value="procurement">
          <div className="glass-card p-5">
            <h3 className="font-semibold text-sm mb-4">Commandes par mois</h3>
            {!loading && (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={procData as unknown[]} margin={{ left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,30%,18%)" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: 'hsl(220,40%,10%)', border: '1px solid hsl(220,30%,18%)', borderRadius: 12, fontSize: 11 }} />
                  <Bar yAxisId="left" dataKey="commandes" fill="hsl(122,39%,49%)" radius={[3,3,0,0]} name="Nb commandes" />
                  <Bar yAxisId="right" dataKey="montant" fill="hsl(210,79%,51%)" radius={[3,3,0,0]} name="Montant (DT)" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </TabsContent>

        <TabsContent value="incidents">
          <div className="glass-card p-5">
            <h3 className="font-semibold text-sm mb-4">Incidents par catégorie et mois</h3>
            {!loading && (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={incidentTrend as unknown[]} margin={{ left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,30%,18%)" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: 'hsl(220,40%,10%)', border: '1px solid hsl(220,30%,18%)', borderRadius: 12, fontSize: 11 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="safety" stackId="a" fill="hsl(0,72%,51%)" name="Sécurité" />
                  <Bar dataKey="equipment" stackId="a" fill="hsl(36,100%,50%)" name="Équipement" />
                  <Bar dataKey="human" stackId="a" fill="hsl(210,79%,51%)" name="Humain" />
                  <Bar dataKey="environmental" stackId="a" fill="hsl(122,39%,49%)" name="Environnemental" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </DashboardLayout>
  );
}
