import { motion } from 'framer-motion';
import { Brain, Lightbulb, TrendingUp, Shield, Zap, Eye } from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import GlassCard from '@/components/shared/GlassCard';
import { aiInsights } from '@/data/demo-data';

const categoryIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  Predictive: TrendingUp,
  Optimization: Lightbulb,
  Safety: Shield,
  Resource: Zap,
  Environmental: Eye,
};

export default function AIInsightsPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold mb-1">AI Insights</h1>
          <p className="text-muted-foreground text-sm">Machine learning predictions and recommendations across all sites</p>
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Active Models', value: '12', icon: Brain },
            { label: 'Predictions Today', value: '847', icon: TrendingUp },
            { label: 'Avg Accuracy', value: '94.2%', icon: Zap },
            { label: 'Risks Prevented', value: '23', icon: Shield },
          ].map((item, i) => (
            <GlassCard key={item.label} className="p-4" delay={i * 0.08}>
              <div className="flex items-center gap-2 mb-2">
                <item.icon className="w-4 h-4 text-primary" />
                <span className="text-xs text-muted-foreground">{item.label}</span>
              </div>
              <div className="text-2xl font-bold">{item.value}</div>
            </GlassCard>
          ))}
        </div>

        {/* AI Processing indicator */}
        <GlassCard className="p-5" glow="green">
          <div className="flex items-center gap-3 mb-4">
            <div className="relative">
              <Brain className="w-6 h-6 text-primary" />
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-smartsite-green animate-ping" />
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-smartsite-green" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">AI Engine Processing</h3>
              <p className="text-xs text-muted-foreground">Analyzing 12 sites · 847 data points · Updated 30s ago</p>
            </div>
            <span className="ml-auto text-[10px] px-2.5 py-1 rounded-full bg-primary/10 text-primary font-medium ai-pulse">
              Processing
            </span>
          </div>

          {/* Processing bars */}
          <div className="space-y-2">
            {['Safety Analysis', 'Cost Prediction', 'Delay Forecast', 'Resource Optimization'].map((model, i) => (
              <div key={model} className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground w-36">{model}</span>
                <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${70 + Math.random() * 30}%` }}
                    transition={{ duration: 2, delay: i * 0.3 }}
                    className="h-full rounded-full bg-gradient-to-r from-primary to-accent"
                  />
                </div>
              </div>
            ))}
          </div>
        </GlassCard>

        {/* Insights list */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold">Latest Predictions & Recommendations</h3>
          {aiInsights.map((insight, i) => {
            const CatIcon = categoryIcons[insight.category] || Brain;
            return (
              <motion.div
                key={insight.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.1 }}
              >
                <GlassCard className="p-5 hover:border-primary/20 transition-colors cursor-pointer" hover>
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <CatIcon className="w-5 h-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <h4 className="text-sm font-semibold">{insight.title}</h4>
                        <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                          insight.impact === 'high' ? 'bg-destructive/15 text-destructive' :
                          insight.impact === 'medium' ? 'bg-smartsite-warning/15 text-smartsite-warning' :
                          'bg-smartsite-blue/15 text-smartsite-blue'
                        }`}>{insight.impact} impact</span>
                      </div>
                      <p className="text-sm text-muted-foreground leading-relaxed">{insight.description}</p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-lg font-bold text-primary">{insight.confidence}%</div>
                      <div className="text-[10px] text-muted-foreground">confidence</div>
                    </div>
                  </div>
                </GlassCard>
              </motion.div>
            );
          })}
        </div>
      </div>
    </DashboardLayout>
  );
}
