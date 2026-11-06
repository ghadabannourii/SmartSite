import { ReactNode } from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: ReactNode;
  change?: number;
  changeLabel?: string;
  color?: 'primary' | 'blue' | 'orange' | 'red' | 'purple' | 'cyan';
  className?: string;
}

const colorMap = {
  primary: 'bg-primary/10 text-primary border-primary/20',
  blue: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  orange: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  red: 'bg-red-500/10 text-red-400 border-red-500/20',
  purple: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  cyan: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
};

export function StatCard({ title, value, subtitle, icon, change, changeLabel, color = 'primary', className }: StatCardProps) {
  const isPositive = change !== undefined && change > 0;
  const isNegative = change !== undefined && change < 0;

  return (
    <div className={cn('glass-card p-5 hover:shadow-lg transition-shadow', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide truncate">{title}</p>
          <p className="text-2xl font-bold mt-1 text-foreground">{value}</p>
          {subtitle && <p className="text-xs text-muted-foreground mt-0.5 truncate">{subtitle}</p>}
          {change !== undefined && (
            <div className={cn('flex items-center gap-1 mt-2 text-xs font-medium',
              isPositive ? 'text-green-400' : isNegative ? 'text-red-400' : 'text-muted-foreground'
            )}>
              {isPositive ? <TrendingUp className="w-3 h-3" /> : isNegative ? <TrendingDown className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
              <span>{Math.abs(change)}% {changeLabel ?? 'vs mois dernier'}</span>
            </div>
          )}
        </div>
        <div className={cn('w-11 h-11 rounded-xl border flex items-center justify-center flex-shrink-0', colorMap[color])}>
          {icon}
        </div>
      </div>
    </div>
  );
}
