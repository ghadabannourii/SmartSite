import DashboardLayout from '@/components/dashboard/DashboardLayout';
import GlassCard from '@/components/shared/GlassCard';
import KPICard from '@/components/shared/KPICard';
import { motion } from 'framer-motion';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { FileBarChart, Download } from 'lucide-react';

const reportData = [
  { name: 'Marina Bay', progress: 72, budget: 85 },
  { name: 'Hudson Yards', progress: 85, budget: 95 },
  { name: 'Dubai Creek', progress: 15, budget: 15 },
  { name: 'London Bridge', progress: 95, budget: 92 },
  { name: 'Tokyo Central', progress: 48, budget: 65 },
  { name: 'Sydney Harbor', progress: 65, budget: 72 },
];

const statusBreakdown = [
  { name: 'On Track', value: 6, color: '#4CAF50' },
  { name: 'At Risk', value: 4, color: '#FF9800' },
  { name: 'Delayed', value: 2, color: '#F44336' },
];

export default function ReportsPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold mb-1">Reports</h1>
            <p className="text-muted-foreground text-sm">Analytics and performance reports</p>
          </div>
          <button className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors">
            <Download className="w-4 h-4" /> Export
          </button>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <GlassCard className="p-5">
            <h3 className="text-sm font-semibold mb-4">Progress vs Budget Utilization</h3>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={reportData} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 30% 18%)" />
                <XAxis dataKey="name" stroke="hsl(215 20% 55%)" fontSize={11} angle={-20} textAnchor="end" height={60} />
                <YAxis stroke="hsl(215 20% 55%)" fontSize={11} />
                <Tooltip contentStyle={{ background: 'hsl(220 40% 10%)', border: '1px solid hsl(220 30% 18%)', borderRadius: '12px', fontSize: '12px' }} />
                <Bar dataKey="progress" fill="#4CAF50" radius={[4, 4, 0, 0]} name="Progress %" />
                <Bar dataKey="budget" fill="#1E88E5" radius={[4, 4, 0, 0]} name="Budget Used %" />
              </BarChart>
            </ResponsiveContainer>
          </GlassCard>

          <GlassCard className="p-5">
            <h3 className="text-sm font-semibold mb-4">Site Status Breakdown</h3>
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={statusBreakdown} cx="50%" cy="50%" innerRadius={70} outerRadius={100} dataKey="value" strokeWidth={0}>
                  {statusBreakdown.map((entry, i) => (
                    <Cell key={i} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ background: 'hsl(220 40% 10%)', border: '1px solid hsl(220 30% 18%)', borderRadius: '12px', fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex justify-center gap-6 mt-2">
              {statusBreakdown.map(s => (
                <div key={s.name} className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                  <span className="text-xs text-muted-foreground">{s.name} ({s.value})</span>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      </div>
    </DashboardLayout>
  );
}
