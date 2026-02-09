import { motion } from 'framer-motion';
import { LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Brain, TrendingUp, AlertTriangle } from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import KPICard from '@/components/shared/KPICard';
import GlassCard from '@/components/shared/GlassCard';
import StatusBadge from '@/components/shared/StatusBadge';
import { dashboardKPIs, alerts, aiInsights, progressData, costData, sites } from '@/data/demo-data';

export default function DashboardPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold mb-1">Command Center</h1>
          <p className="text-muted-foreground text-sm">Real-time overview of all construction operations</p>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {dashboardKPIs.map((kpi, i) => (
            <KPICard key={kpi.label} {...kpi} delay={i * 0.08} />
          ))}
        </div>

        {/* Charts row */}
        <div className="grid lg:grid-cols-2 gap-6">
          <GlassCard className="p-5" delay={0.3}>
            <h3 className="text-sm font-semibold mb-4">Progress vs Planned</h3>
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={progressData}>
                <defs>
                  <linearGradient id="gradGreen" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4CAF50" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#4CAF50" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 30% 18%)" />
                <XAxis dataKey="month" stroke="hsl(215 20% 55%)" fontSize={12} />
                <YAxis stroke="hsl(215 20% 55%)" fontSize={12} />
                <Tooltip contentStyle={{ background: 'hsl(220 40% 10%)', border: '1px solid hsl(220 30% 18%)', borderRadius: '12px', fontSize: '12px' }} />
                <Area type="monotone" dataKey="planned" stroke="hsl(215 20% 55%)" strokeDasharray="5 5" fill="none" />
                <Area type="monotone" dataKey="actual" stroke="#4CAF50" fill="url(#gradGreen)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </GlassCard>

          <GlassCard className="p-5" delay={0.4}>
            <h3 className="text-sm font-semibold mb-4">Budget vs Actual ($M)</h3>
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={costData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 30% 18%)" />
                <XAxis dataKey="month" stroke="hsl(215 20% 55%)" fontSize={12} />
                <YAxis stroke="hsl(215 20% 55%)" fontSize={12} />
                <Tooltip contentStyle={{ background: 'hsl(220 40% 10%)', border: '1px solid hsl(220 30% 18%)', borderRadius: '12px', fontSize: '12px' }} />
                <Line type="monotone" dataKey="budget" stroke="hsl(215 20% 55%)" strokeDasharray="5 5" dot={false} />
                <Line type="monotone" dataKey="actual" stroke="#1E88E5" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </GlassCard>
        </div>

        {/* Bottom row: AI Insights + Alerts + Top Sites */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* AI Insights */}
          <GlassCard className="p-5" glow="green" delay={0.5}>
            <div className="flex items-center gap-2 mb-4">
              <Brain className="w-4 h-4 text-primary" />
              <h3 className="text-sm font-semibold">AI Insights</h3>
              <span className="ml-auto text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium ai-pulse">Live</span>
            </div>
            <div className="space-y-3">
              {aiInsights.slice(0, 3).map(insight => (
                <div key={insight.id} className="p-3 rounded-xl bg-muted/30 border border-border/50">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                      insight.impact === 'high' ? 'bg-destructive/15 text-destructive' :
                      insight.impact === 'medium' ? 'bg-smartsite-warning/15 text-smartsite-warning' :
                      'bg-smartsite-blue/15 text-smartsite-blue'
                    }`}>{insight.impact}</span>
                    <span className="text-[10px] text-muted-foreground">{insight.confidence}% confidence</span>
                  </div>
                  <p className="text-xs font-medium mb-0.5">{insight.title}</p>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">{insight.description}</p>
                </div>
              ))}
            </div>
          </GlassCard>

          {/* Alerts */}
          <GlassCard className="p-5" delay={0.6}>
            <div className="flex items-center gap-2 mb-4">
              <AlertTriangle className="w-4 h-4 text-smartsite-warning" />
              <h3 className="text-sm font-semibold">Recent Alerts</h3>
              <span className="ml-auto text-xs text-muted-foreground">{alerts.length}</span>
            </div>
            <div className="space-y-2">
              {alerts.slice(0, 5).map(alert => (
                <div key={alert.id} className="flex items-start gap-2 p-2.5 rounded-lg hover:bg-muted/30 transition-colors">
                  <StatusBadge status={alert.type} className="mt-0.5 flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs leading-relaxed">{alert.message}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{alert.site} · {alert.time}</p>
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>

          {/* Top Sites */}
          <GlassCard className="p-5" delay={0.7}>
            <div className="flex items-center gap-2 mb-4">
              <TrendingUp className="w-4 h-4 text-accent" />
              <h3 className="text-sm font-semibold">Site Overview</h3>
            </div>
            <div className="space-y-2.5">
              {sites.slice(0, 5).map(site => (
                <div key={site.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/30 transition-colors">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium truncate">{site.name}</p>
                    <p className="text-[10px] text-muted-foreground">{site.location}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-16 h-1.5 rounded-full bg-muted overflow-hidden">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${site.progress}%` }} />
                    </div>
                    <span className="text-xs font-medium w-8 text-right">{site.progress}%</span>
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      </div>
    </DashboardLayout>
  );
}
