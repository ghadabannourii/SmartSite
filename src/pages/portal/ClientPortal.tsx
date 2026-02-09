import DashboardLayout from '@/components/dashboard/DashboardLayout';
import GlassCard from '@/components/shared/GlassCard';
import KPICard from '@/components/shared/KPICard';
import { motion } from 'framer-motion';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Eye, Calendar, Camera, FileText, CheckCircle } from 'lucide-react';
import { progressData } from '@/data/demo-data';

const milestones = [
  { name: 'Foundation Complete', date: '2025-04-15', status: 'completed' },
  { name: 'Structure Frame', date: '2025-08-20', status: 'completed' },
  { name: 'Roof Installation', date: '2025-12-10', status: 'completed' },
  { name: 'Interior Rough-in', date: '2026-02-15', status: 'in-progress' },
  { name: 'Final Inspection', date: '2026-06-30', status: 'upcoming' },
  { name: 'Handover', date: '2026-08-30', status: 'upcoming' },
];

export default function ClientPortal() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold mb-1">Project Overview</h1>
          <p className="text-muted-foreground text-sm">Marina Bay Tower — Real-time project status</p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KPICard label="Overall Progress" value="72%" change={5.2} icon="TrendingUp" />
          <KPICard label="On Schedule" value="Yes" change={0} icon="CalendarDays" delay={0.08} />
          <KPICard label="Quality Score" value="96%" change={1.5} icon="Shield" delay={0.16} />
          <KPICard label="Next Milestone" value="Feb 15" change={0} icon="Building2" delay={0.24} />
        </div>

        {/* Progress chart */}
        <GlassCard className="p-5">
          <h3 className="text-sm font-semibold mb-4">Construction Progress</h3>
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={progressData}>
              <defs>
                <linearGradient id="clientGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#4CAF50" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#4CAF50" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 30% 18%)" />
              <XAxis dataKey="month" stroke="hsl(215 20% 55%)" fontSize={12} />
              <YAxis stroke="hsl(215 20% 55%)" fontSize={12} />
              <Tooltip contentStyle={{ background: 'hsl(220 40% 10%)', border: '1px solid hsl(220 30% 18%)', borderRadius: '12px', fontSize: '12px' }} />
              <Area type="monotone" dataKey="planned" stroke="hsl(215 20% 55%)" strokeDasharray="5 5" fill="none" />
              <Area type="monotone" dataKey="actual" stroke="#4CAF50" fill="url(#clientGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </GlassCard>

        {/* Milestones */}
        <GlassCard className="p-5">
          <div className="flex items-center gap-2 mb-4">
            <Calendar className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-semibold">Milestones</h3>
          </div>
          <div className="space-y-3">
            {milestones.map((ms, i) => (
              <motion.div
                key={ms.name}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.08 }}
                className="flex items-center gap-3"
              >
                <div className={`w-3 h-3 rounded-full flex-shrink-0 ${
                  ms.status === 'completed' ? 'bg-smartsite-green' :
                  ms.status === 'in-progress' ? 'bg-smartsite-blue' :
                  'bg-muted'
                }`} />
                {i < milestones.length - 1 && (
                  <div className="absolute ml-1.5 mt-6 w-px h-4 bg-border/50" />
                )}
                <div className="flex-1">
                  <p className="text-sm font-medium">{ms.name}</p>
                  <p className="text-xs text-muted-foreground">{ms.date}</p>
                </div>
                <span className={`text-xs font-medium px-2.5 py-1 rounded-full capitalize ${
                  ms.status === 'completed' ? 'bg-smartsite-green/15 text-smartsite-green' :
                  ms.status === 'in-progress' ? 'bg-smartsite-blue/15 text-smartsite-blue' :
                  'bg-muted text-muted-foreground'
                }`}>{ms.status.replace('-', ' ')}</span>
              </motion.div>
            ))}
          </div>
        </GlassCard>
      </div>
    </DashboardLayout>
  );
}
