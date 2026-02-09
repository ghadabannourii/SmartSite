import { cn } from '@/lib/utils';

type StatusType = 'on-track' | 'at-risk' | 'delayed' | 'completed' | 'warning' | 'critical' | 'info' | 'success';

const statusConfig: Record<StatusType, { label: string; className: string }> = {
  'on-track': { label: 'On Track', className: 'bg-smartsite-green/15 text-smartsite-green border-smartsite-green/20' },
  'at-risk': { label: 'At Risk', className: 'bg-smartsite-warning/15 text-smartsite-warning border-smartsite-warning/20' },
  'delayed': { label: 'Delayed', className: 'bg-destructive/15 text-destructive border-destructive/20' },
  'completed': { label: 'Completed', className: 'bg-smartsite-blue/15 text-smartsite-blue border-smartsite-blue/20' },
  'warning': { label: 'Warning', className: 'bg-smartsite-warning/15 text-smartsite-warning border-smartsite-warning/20' },
  'critical': { label: 'Critical', className: 'bg-destructive/15 text-destructive border-destructive/20' },
  'info': { label: 'Info', className: 'bg-smartsite-blue/15 text-smartsite-blue border-smartsite-blue/20' },
  'success': { label: 'Success', className: 'bg-smartsite-green/15 text-smartsite-green border-smartsite-green/20' },
};

export default function StatusBadge({ status, className }: { status: StatusType; className?: string }) {
  const config = statusConfig[status];
  return (
    <span className={cn('inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border', config.className, className)}>
      <span className={cn('w-1.5 h-1.5 rounded-full mr-1.5', {
        'bg-smartsite-green': status === 'on-track' || status === 'success',
        'bg-smartsite-warning': status === 'at-risk' || status === 'warning',
        'bg-destructive': status === 'delayed' || status === 'critical',
        'bg-smartsite-blue': status === 'completed' || status === 'info',
      })} />
      {config.label}
    </span>
  );
}
