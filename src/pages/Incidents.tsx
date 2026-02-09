import DashboardLayout from '@/components/dashboard/DashboardLayout';
import GlassCard from '@/components/shared/GlassCard';
import StatusBadge from '@/components/shared/StatusBadge';
import { motion } from 'framer-motion';
import { AlertTriangle, MapPin, Calendar, ChevronRight } from 'lucide-react';

const incidents = [
  { id: 1, title: 'Worker fall from scaffolding', severity: 'critical' as const, site: 'Paris La Défense II', date: '2026-02-08', injuries: 1, status: 'investigating' },
  { id: 2, title: 'Equipment malfunction - Crane #3', severity: 'warning' as const, site: 'Tokyo Central Plaza', date: '2026-02-07', injuries: 0, status: 'resolved' },
  { id: 3, title: 'Chemical spill in storage area', severity: 'warning' as const, site: 'Hudson Yards Phase III', date: '2026-02-06', injuries: 0, status: 'resolved' },
  { id: 4, title: 'Electrical short circuit Level 4', severity: 'critical' as const, site: 'São Paulo Metro Hub', date: '2026-02-05', injuries: 0, status: 'open' },
  { id: 5, title: 'Near-miss: falling debris', severity: 'info' as const, site: 'Sydney Harbor Walk', date: '2026-02-04', injuries: 0, status: 'closed' },
  { id: 6, title: 'Unauthorized access Zone C', severity: 'warning' as const, site: 'Berlin Tech Campus', date: '2026-02-03', injuries: 0, status: 'resolved' },
];

export default function IncidentsPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold mb-1">Incidents</h1>
            <p className="text-muted-foreground text-sm">Track and manage safety incidents</p>
          </div>
          <button className="px-4 py-2.5 rounded-xl bg-destructive text-destructive-foreground text-sm font-medium hover:bg-destructive/90 transition-colors">
            + Report Incident
          </button>
        </div>

        <div className="space-y-3">
          {incidents.map((inc, i) => (
            <motion.div key={inc.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }}>
              <GlassCard className="p-4 flex items-center gap-4 cursor-pointer" hover>
                <StatusBadge status={inc.severity} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">{inc.title}</p>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="w-3 h-3" />{inc.site}</span>
                    <span className="flex items-center gap-1 text-xs text-muted-foreground"><Calendar className="w-3 h-3" />{inc.date}</span>
                    {inc.injuries > 0 && <span className="text-xs text-destructive font-medium">{inc.injuries} injury</span>}
                  </div>
                </div>
                <span className={`text-xs font-medium px-2.5 py-1 rounded-full capitalize ${
                  inc.status === 'open' || inc.status === 'investigating' ? 'bg-smartsite-warning/15 text-smartsite-warning' : 'bg-smartsite-green/15 text-smartsite-green'
                }`}>{inc.status}</span>
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
              </GlassCard>
            </motion.div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
