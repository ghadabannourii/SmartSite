import DashboardLayout from '@/components/dashboard/DashboardLayout';
import GlassCard from '@/components/shared/GlassCard';
import StatusBadge from '@/components/shared/StatusBadge';
import KPICard from '@/components/shared/KPICard';
import { motion } from 'framer-motion';
import { FolderKanban, CheckSquare, Calendar, ChevronRight } from 'lucide-react';
import { sites } from '@/data/demo-data';

const tasks = [
  { id: 1, title: 'Pour concrete for foundation Block D', project: 'Marina Bay Tower', due: '2026-02-12', status: 'in-progress', priority: 'high' },
  { id: 2, title: 'Install rebar grid Section 3', project: 'Marina Bay Tower', due: '2026-02-14', status: 'pending', priority: 'medium' },
  { id: 3, title: 'Safety inspection Zone A', project: 'Hudson Yards', due: '2026-02-10', status: 'overdue', priority: 'critical' },
  { id: 4, title: 'Electrical conduit routing Floor 5', project: 'London Bridge', due: '2026-02-18', status: 'pending', priority: 'low' },
  { id: 5, title: 'Submit progress photos', project: 'Tokyo Central', due: '2026-02-11', status: 'in-progress', priority: 'medium' },
];

export default function SubcontractorPortal() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold mb-1">My Projects</h1>
          <p className="text-muted-foreground text-sm">Your assigned projects and tasks</p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KPICard label="Active Projects" value={3} change={0} icon="FolderKanban" />
          <KPICard label="Pending Tasks" value={5} change={-12} icon="Building2" delay={0.08} />
          <KPICard label="Completed" value={18} change={8} icon="TrendingUp" delay={0.16} />
          <KPICard label="Overdue" value={1} change={-50} icon="AlertTriangle" delay={0.24} />
        </div>

        {/* Tasks */}
        <GlassCard className="overflow-hidden">
          <div className="px-5 py-3 border-b border-border/50 flex items-center gap-2">
            <CheckSquare className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-semibold">My Tasks</h3>
          </div>
          <div className="divide-y divide-border/30">
            {tasks.map((task, i) => (
              <motion.div
                key={task.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: i * 0.06 }}
                className="px-5 py-3.5 flex items-center gap-4 hover:bg-muted/20 transition-colors cursor-pointer"
              >
                <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
                  task.priority === 'critical' ? 'bg-destructive' :
                  task.priority === 'high' ? 'bg-smartsite-warning' :
                  task.priority === 'medium' ? 'bg-smartsite-blue' :
                  'bg-muted-foreground'
                }`} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">{task.title}</p>
                  <p className="text-xs text-muted-foreground">{task.project} · Due {task.due}</p>
                </div>
                <span className={`text-xs font-medium px-2.5 py-1 rounded-full capitalize ${
                  task.status === 'overdue' ? 'bg-destructive/15 text-destructive' :
                  task.status === 'in-progress' ? 'bg-smartsite-blue/15 text-smartsite-blue' :
                  'bg-muted text-muted-foreground'
                }`}>{task.status}</span>
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
              </motion.div>
            ))}
          </div>
        </GlassCard>
      </div>
    </DashboardLayout>
  );
}
