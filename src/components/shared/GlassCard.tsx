import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

interface GlassCardProps {
  children: React.ReactNode;
  className?: string;
  hover?: boolean;
  glow?: 'green' | 'blue' | 'none';
  delay?: number;
}

export default function GlassCard({ children, className, hover = false, glow = 'none', delay = 0 }: GlassCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay }}
      className={cn(
        hover ? 'glass-card-hover' : 'glass-card',
        glow === 'green' && 'glow-green',
        glow === 'blue' && 'glow-blue',
        className,
      )}
    >
      {children}
    </motion.div>
  );
}
