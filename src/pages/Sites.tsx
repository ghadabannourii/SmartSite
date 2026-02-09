import { useState } from 'react';
import { motion } from 'framer-motion';
import { Search, Filter, MapPin, Users, DollarSign, Clock, ChevronRight } from 'lucide-react';
import { Input } from '@/components/ui/input';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import GlassCard from '@/components/shared/GlassCard';
import StatusBadge from '@/components/shared/StatusBadge';
import { sites } from '@/data/demo-data';

export default function SitesPage() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<string>('all');

  const filtered = sites.filter(s => {
    const matchesSearch = s.name.toLowerCase().includes(search.toLowerCase()) || s.location.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = filter === 'all' || s.status === filter;
    return matchesSearch && matchesFilter;
  });

  const formatBudget = (n: number) => n >= 1000000 ? `$${(n / 1000000).toFixed(1)}M` : `$${(n / 1000).toFixed(0)}K`;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold mb-1">Construction Sites</h1>
            <p className="text-muted-foreground text-sm">{sites.length} active sites worldwide</p>
          </div>
          <button className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors">
            + Add Site
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search sites..." className="pl-9 h-10 bg-muted/50 border-border" />
          </div>
          <div className="flex gap-2">
            {['all', 'on-track', 'at-risk', 'delayed'].map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-2 rounded-xl text-xs font-medium transition-colors capitalize ${
                  filter === f ? 'bg-primary/10 text-primary border border-primary/20' : 'bg-muted/50 text-muted-foreground hover:text-foreground border border-border'
                }`}
              >
                {f === 'all' ? 'All' : f.replace('-', ' ')}
              </button>
            ))}
          </div>
        </div>

        {/* Sites grid */}
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((site, i) => (
            <motion.div
              key={site.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
            >
              <div className="glass-card-hover p-5 cursor-pointer group">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-semibold text-sm mb-0.5">{site.name}</h3>
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <MapPin className="w-3 h-3" />
                      <span className="text-xs">{site.location}</span>
                    </div>
                  </div>
                  <StatusBadge status={site.status} />
                </div>

                {/* Progress bar */}
                <div className="mb-4">
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-muted-foreground">Progress</span>
                    <span className="font-medium">{site.progress}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${site.progress}%` }}
                      transition={{ duration: 1, delay: i * 0.05 + 0.3 }}
                      className="h-full rounded-full bg-gradient-to-r from-primary to-accent"
                    />
                  </div>
                </div>

                {/* Stats */}
                <div className="grid grid-cols-3 gap-3 mb-3">
                  <div className="text-center">
                    <div className="flex items-center justify-center gap-1 text-muted-foreground mb-0.5">
                      <DollarSign className="w-3 h-3" />
                    </div>
                    <div className="text-xs font-medium">{formatBudget(site.budget)}</div>
                    <div className="text-[10px] text-muted-foreground">Budget</div>
                  </div>
                  <div className="text-center">
                    <div className="flex items-center justify-center gap-1 text-muted-foreground mb-0.5">
                      <Users className="w-3 h-3" />
                    </div>
                    <div className="text-xs font-medium">{site.teamSize}</div>
                    <div className="text-[10px] text-muted-foreground">Team</div>
                  </div>
                  <div className="text-center">
                    <div className="flex items-center justify-center gap-1 text-muted-foreground mb-0.5">
                      <Clock className="w-3 h-3" />
                    </div>
                    <div className={`text-xs font-medium ${site.delay > 0 ? 'text-destructive' : 'text-smartsite-green'}`}>
                      {site.delay > 0 ? `+${site.delay}d` : `${site.delay}d`}
                    </div>
                    <div className="text-[10px] text-muted-foreground">Delay</div>
                  </div>
                </div>

                {/* AI Risk */}
                <div className="flex items-center justify-between pt-3 border-t border-border/50">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground">AI Risk</span>
                    <div className="w-12 h-1.5 rounded-full bg-muted overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          site.aiRiskScore > 60 ? 'bg-destructive' : site.aiRiskScore > 30 ? 'bg-smartsite-warning' : 'bg-smartsite-green'
                        }`}
                        style={{ width: `${site.aiRiskScore}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-medium">{site.aiRiskScore}%</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
