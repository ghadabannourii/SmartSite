import { motion } from 'framer-motion';
import { FolderKanban, Calendar, Users, DollarSign } from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import GlassCard from '@/components/shared/GlassCard';
import StatusBadge from '@/components/shared/StatusBadge';
import { sites } from '@/data/demo-data';

const projects = sites.map(s => ({
  ...s,
  phases: Math.ceil(s.progress / 25),
  totalPhases: 4,
}));

export default function ProjectsPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold mb-1">Projects</h1>
            <p className="text-muted-foreground text-sm">Track all construction projects and milestones</p>
          </div>
          <button className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors">
            + New Project
          </button>
        </div>

        {/* Table */}
        <GlassCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border/50">
                  {['Project', 'Location', 'Manager', 'Status', 'Progress', 'Budget', 'Team', 'Delay'].map(h => (
                    <th key={h} className="text-left px-5 py-3 text-xs font-medium text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {projects.map((p, i) => (
                  <motion.tr
                    key={p.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: i * 0.04 }}
                    className="border-b border-border/30 hover:bg-muted/20 transition-colors cursor-pointer"
                  >
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                          <FolderKanban className="w-4 h-4 text-primary" />
                        </div>
                        <span className="text-sm font-medium">{p.name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-sm text-muted-foreground">{p.location}</td>
                    <td className="px-5 py-3 text-sm">{p.manager}</td>
                    <td className="px-5 py-3"><StatusBadge status={p.status} /></td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 rounded-full bg-muted overflow-hidden">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${p.progress}%` }} />
                        </div>
                        <span className="text-xs font-medium">{p.progress}%</span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-sm">${(p.budget / 1000000).toFixed(1)}M</td>
                    <td className="px-5 py-3 text-sm">{p.teamSize}</td>
                    <td className="px-5 py-3">
                      <span className={`text-sm font-medium ${p.delay > 0 ? 'text-destructive' : 'text-smartsite-green'}`}>
                        {p.delay > 0 ? `+${p.delay}d` : `${p.delay}d`}
                      </span>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      </div>
    </DashboardLayout>
  );
}
