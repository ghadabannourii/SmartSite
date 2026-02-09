import DashboardLayout from '@/components/dashboard/DashboardLayout';
import GlassCard from '@/components/shared/GlassCard';
import KPICard from '@/components/shared/KPICard';
import { motion } from 'framer-motion';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Wallet, ArrowUpRight, ArrowDownRight } from 'lucide-react';

const financeData = [
  { month: 'Jul', revenue: 5.2, expenses: 4.8, profit: 0.4 },
  { month: 'Aug', revenue: 6.1, expenses: 5.3, profit: 0.8 },
  { month: 'Sep', revenue: 7.3, expenses: 6.7, profit: 0.6 },
  { month: 'Oct', revenue: 8.0, expenses: 7.2, profit: 0.8 },
  { month: 'Nov', revenue: 7.5, expenses: 8.0, profit: -0.5 },
  { month: 'Dec', revenue: 9.2, expenses: 8.1, profit: 1.1 },
  { month: 'Jan', revenue: 10.1, expenses: 9.0, profit: 1.1 },
  { month: 'Feb', revenue: 8.8, expenses: 7.9, profit: 0.9 },
];

export default function FinancePage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold mb-1">Finance</h1>
          <p className="text-muted-foreground text-sm">Financial overview and cost analysis</p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KPICard label="Total Revenue" value="$62.2M" change={8.5} icon="DollarSign" />
          <KPICard label="Total Expenses" value="$57.0M" change={5.2} icon="Wallet" delay={0.08} />
          <KPICard label="Net Profit" value="$5.2M" change={15.3} icon="TrendingUp" delay={0.16} />
          <KPICard label="Budget Variance" value="-4.2%" change={-2.1} icon="AlertTriangle" delay={0.24} />
        </div>

        <GlassCard className="p-5">
          <h3 className="text-sm font-semibold mb-4">Revenue vs Expenses ($M)</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={financeData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 30% 18%)" />
              <XAxis dataKey="month" stroke="hsl(215 20% 55%)" fontSize={12} />
              <YAxis stroke="hsl(215 20% 55%)" fontSize={12} />
              <Tooltip contentStyle={{ background: 'hsl(220 40% 10%)', border: '1px solid hsl(220 30% 18%)', borderRadius: '12px', fontSize: '12px' }} />
              <Line type="monotone" dataKey="revenue" stroke="#4CAF50" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="expenses" stroke="#F44336" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="profit" stroke="#1E88E5" strokeWidth={2} strokeDasharray="5 5" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </GlassCard>
      </div>
    </DashboardLayout>
  );
}
