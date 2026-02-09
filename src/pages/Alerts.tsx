import DashboardLayout from '@/components/dashboard/DashboardLayout';
import GlassCard from '@/components/shared/GlassCard';
import StatusBadge from '@/components/shared/StatusBadge';
import { motion } from 'framer-motion';
import { Bell, Check, Trash2 } from 'lucide-react';
import { alerts } from '@/data/demo-data';

export default function AlertsPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold mb-1">Alerts Center</h1>
            <p className="text-muted-foreground text-sm">{alerts.length} active alerts</p>
          </div>
          <button className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-border text-sm hover:bg-muted/50 transition-colors text-muted-foreground">
            <Check className="w-4 h-4" /> Mark all read
          </button>
        </div>

        <div className="space-y-3">
          {alerts.map((alert, i) => (
            <motion.div key={alert.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }}>
              <GlassCard className="p-4 flex items-center gap-4" hover>
                <StatusBadge status={alert.type} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm">{alert.message}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{alert.site} · {alert.time}</p>
                </div>
                <button className="text-muted-foreground hover:text-destructive transition-colors">
                  <Trash2 className="w-4 h-4" />
                </button>
              </GlassCard>
            </motion.div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
