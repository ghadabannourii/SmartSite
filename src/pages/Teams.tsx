import DashboardLayout from '@/components/dashboard/DashboardLayout';
import GlassCard from '@/components/shared/GlassCard';
import { motion } from 'framer-motion';
import { Users, UserPlus, Mail, Phone, MapPin } from 'lucide-react';

const teams = [
  { id: 1, name: 'Structural Engineering', members: 24, lead: 'James Chen', site: 'Marina Bay Tower', status: 'active' },
  { id: 2, name: 'Safety & Compliance', members: 12, lead: 'Sarah Miller', site: 'Hudson Yards', status: 'active' },
  { id: 3, name: 'Electrical Systems', members: 18, lead: 'Ahmed Al-Rashid', site: 'Dubai Creek', status: 'active' },
  { id: 4, name: 'Foundation Works', members: 32, lead: 'Emily Watson', site: 'London Bridge', status: 'active' },
  { id: 5, name: 'Interior Design', members: 8, lead: 'Yuki Tanaka', site: 'Tokyo Central', status: 'standby' },
  { id: 6, name: 'Plumbing & HVAC', members: 15, lead: 'Liam O\'Brien', site: 'Sydney Harbor', status: 'active' },
  { id: 7, name: 'Concrete Works', members: 28, lead: 'Carlos Santos', site: 'São Paulo Metro', status: 'active' },
  { id: 8, name: 'Steel Structure', members: 20, lead: 'Marie Dubois', site: 'Paris La Défense', status: 'active' },
];

export default function TeamsPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold mb-1">Teams</h1>
            <p className="text-muted-foreground text-sm">{teams.reduce((a, t) => a + t.members, 0)} members across {teams.length} teams</p>
          </div>
          <button className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors flex items-center gap-2">
            <UserPlus className="w-4 h-4" /> Add Team
          </button>
        </div>

        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {teams.map((team, i) => (
            <motion.div key={team.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
              <div className="glass-card-hover p-5 cursor-pointer">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                      <Users className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold">{team.name}</h3>
                      <p className="text-xs text-muted-foreground">{team.lead}</p>
                    </div>
                  </div>
                  <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                    team.status === 'active' ? 'bg-smartsite-green/15 text-smartsite-green' : 'bg-smartsite-warning/15 text-smartsite-warning'
                  }`}>{team.status}</span>
                </div>
                <div className="flex items-center gap-1 text-xs text-muted-foreground mb-3">
                  <MapPin className="w-3 h-3" /> {team.site}
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-border/50">
                  <div className="flex -space-x-2">
                    {Array.from({ length: Math.min(5, team.members) }).map((_, j) => (
                      <div key={j} className="w-7 h-7 rounded-full bg-muted border-2 border-card flex items-center justify-center text-[9px] font-medium text-muted-foreground">
                        {String.fromCharCode(65 + j)}
                      </div>
                    ))}
                    {team.members > 5 && (
                      <div className="w-7 h-7 rounded-full bg-primary/10 border-2 border-card flex items-center justify-center text-[9px] font-medium text-primary">
                        +{team.members - 5}
                      </div>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground">{team.members} members</span>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
