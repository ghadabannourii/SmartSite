import DashboardLayout from '@/components/dashboard/DashboardLayout';
import GlassCard from '@/components/shared/GlassCard';
import { motion } from 'framer-motion';
import { CalendarDays, ChevronRight } from 'lucide-react';

const phases = [
  { name: 'Foundation', start: 0, duration: 20, progress: 100, color: '#4CAF50' },
  { name: 'Structure', start: 15, duration: 35, progress: 80, color: '#1E88E5' },
  { name: 'Electrical', start: 35, duration: 20, progress: 45, color: '#4FC3F7' },
  { name: 'Plumbing', start: 40, duration: 18, progress: 35, color: '#7ED957' },
  { name: 'Interior', start: 50, duration: 25, progress: 10, color: '#FF9800' },
  { name: 'Finishing', start: 70, duration: 15, progress: 0, color: '#9C27B0' },
  { name: 'Inspection', start: 82, duration: 8, progress: 0, color: '#F44336' },
];

const totalWidth = 100;

export default function PlanningPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold mb-1">Planning & Gantt</h1>
          <p className="text-muted-foreground text-sm">Project schedule and milestone tracking</p>
        </div>

        <GlassCard className="p-5">
          <div className="flex items-center gap-2 mb-6">
            <CalendarDays className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-semibold">Marina Bay Tower — Schedule Overview</h3>
          </div>

          <div className="space-y-3">
            {phases.map((phase, i) => (
              <motion.div
                key={phase.name}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.08 }}
                className="flex items-center gap-4"
              >
                <span className="text-xs font-medium w-20 text-right text-muted-foreground">{phase.name}</span>
                <div className="flex-1 relative h-7">
                  <div
                    className="absolute h-full rounded-lg opacity-20"
                    style={{
                      left: `${phase.start}%`,
                      width: `${phase.duration}%`,
                      backgroundColor: phase.color,
                    }}
                  />
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${(phase.duration * phase.progress) / 100}%` }}
                    transition={{ duration: 1, delay: i * 0.1 }}
                    className="absolute h-full rounded-lg"
                    style={{
                      left: `${phase.start}%`,
                      backgroundColor: phase.color,
                    }}
                  />
                  <span className="absolute text-[10px] font-medium top-1/2 -translate-y-1/2 text-foreground"
                    style={{ left: `${phase.start + 1}%` }}>
                    {phase.progress}%
                  </span>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Timeline labels */}
          <div className="flex items-center justify-between mt-4 ml-24">
            {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug'].map(m => (
              <span key={m} className="text-[10px] text-muted-foreground">{m}</span>
            ))}
          </div>
        </GlassCard>
      </div>
    </DashboardLayout>
  );
}
