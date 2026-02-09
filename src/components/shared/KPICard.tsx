import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import {
  Building2, DollarSign, TrendingUp, Shield, Users, AlertTriangle,
  Brain, Wallet, Bell, ShieldCheck, Package, CalendarDays, FileBarChart,
  FolderKanban, Settings, LayoutDashboard
} from 'lucide-react';

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  Building2, DollarSign, TrendingUp, Shield, Users, AlertTriangle,
  Brain, Wallet, Bell, ShieldCheck, Package, CalendarDays, FileBarChart,
  FolderKanban, Settings, LayoutDashboard,
};

interface KPICardProps {
  label: string;
  value: string | number;
  change: number;
  icon: string;
  delay?: number;
}

function AnimatedNumber({ value, duration = 1.5 }: { value: number; duration?: number }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let start = 0;
    const end = value;
    const startTime = Date.now();
    const timer = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / (duration * 1000), 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      start = Math.round(eased * end);
      setDisplay(start);
      if (progress >= 1) clearInterval(timer);
    }, 16);
    return () => clearInterval(timer);
  }, [value, duration]);

  return <>{display}</>;
}

export default function KPICard({ label, value, change, icon, delay = 0 }: KPICardProps) {
  const Icon = iconMap[icon] || Building2;
  const isPositive = change >= 0;
  const isNumeric = typeof value === 'number';

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay }}
      className="glass-card-hover p-5 group"
    >
      <div className="flex items-start justify-between mb-3">
        <div className="p-2.5 rounded-xl bg-primary/10 group-hover:bg-primary/20 transition-colors">
          <Icon className="w-5 h-5 text-primary" />
        </div>
        <span className={`text-xs font-medium px-2 py-1 rounded-full ${
          isPositive 
            ? 'bg-smartsite-green/10 text-smartsite-green' 
            : 'bg-destructive/10 text-destructive'
        }`}>
          {isPositive ? '+' : ''}{change}%
        </span>
      </div>
      <div className="text-2xl font-bold text-foreground mb-1">
        {isNumeric ? <AnimatedNumber value={value as number} /> : value}
      </div>
      <div className="text-sm text-muted-foreground">{label}</div>
    </motion.div>
  );
}
