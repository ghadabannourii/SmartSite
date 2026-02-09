import DashboardLayout from '@/components/dashboard/DashboardLayout';
import GlassCard from '@/components/shared/GlassCard';
import KPICard from '@/components/shared/KPICard';
import StatusBadge from '@/components/shared/StatusBadge';
import { motion } from 'framer-motion';
import { ShieldCheck, AlertTriangle, Eye, FileCheck, TrendingDown } from 'lucide-react';

const safetyIncidents = [
  { id: 1, type: 'critical' as const, description: 'Missing safety barrier detected - Zone B', site: 'Hudson Yards Phase III', date: '2026-02-09', status: 'open' },
  { id: 2, type: 'warning' as const, description: 'PPE compliance below threshold', site: 'Tokyo Central Plaza', date: '2026-02-08', status: 'investigating' },
  { id: 3, type: 'info' as const, description: 'Weekly safety drill completed', site: 'Marina Bay Tower', date: '2026-02-08', status: 'resolved' },
  { id: 4, type: 'warning' as const, description: 'Crane operation near power lines', site: 'Paris La Défense II', date: '2026-02-07', status: 'open' },
  { id: 5, type: 'success' as const, description: 'Fire safety inspection passed', site: 'London Bridge Complex', date: '2026-02-07', status: 'resolved' },
  { id: 6, type: 'critical' as const, description: 'Structural stress exceeding limits', site: 'Paris La Défense II', date: '2026-02-06', status: 'open' },
];

export default function SafetyPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold mb-1">Safety & QHSE</h1>
          <p className="text-muted-foreground text-sm">Quality, Health, Safety & Environment monitoring</p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KPICard label="Safety Score" value="87%" change={4.2} icon="ShieldCheck" delay={0} />
          <KPICard label="Open Incidents" value={8} change={-18} icon="AlertTriangle" delay={0.08} />
          <KPICard label="CV Detections" value={156} change={12} icon="Building2" delay={0.16} />
          <KPICard label="Compliance" value="94%" change={2.1} icon="Shield" delay={0.24} />
        </div>

        <GlassCard className="overflow-hidden">
          <div className="px-5 py-3 border-b border-border/50 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-smartsite-warning" />
            <h3 className="text-sm font-semibold">Recent Safety Events</h3>
          </div>
          <div className="divide-y divide-border/30">
            {safetyIncidents.map((incident, i) => (
              <motion.div
                key={incident.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: i * 0.06 }}
                className="px-5 py-3 flex items-center gap-4 hover:bg-muted/20 transition-colors cursor-pointer"
              >
                <StatusBadge status={incident.type} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">{incident.description}</p>
                  <p className="text-xs text-muted-foreground">{incident.site} · {incident.date}</p>
                </div>
                <span className={`text-xs font-medium px-2.5 py-1 rounded-full capitalize ${
                  incident.status === 'open' ? 'bg-destructive/15 text-destructive' :
                  incident.status === 'investigating' ? 'bg-smartsite-warning/15 text-smartsite-warning' :
                  'bg-smartsite-green/15 text-smartsite-green'
                }`}>{incident.status}</span>
              </motion.div>
            ))}
          </div>
        </GlassCard>
      </div>
    </DashboardLayout>
  );
}
