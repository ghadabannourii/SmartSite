import DashboardLayout from '@/components/dashboard/DashboardLayout';
import GlassCard from '@/components/shared/GlassCard';
import { motion } from 'framer-motion';
import { Package, Search, Filter, TrendingUp, TrendingDown, AlertTriangle } from 'lucide-react';
import { Input } from '@/components/ui/input';

const materials = [
  { id: 1, name: 'Portland Cement Type II', stock: 450, unit: 'bags', min: 200, site: 'Marina Bay Tower', status: 'adequate' },
  { id: 2, name: 'Structural Steel I-Beam', stock: 85, unit: 'tons', min: 50, site: 'Hudson Yards', status: 'adequate' },
  { id: 3, name: 'Reinforcement Rebar #8', stock: 12, unit: 'tons', min: 30, site: 'Tokyo Central', status: 'low' },
  { id: 4, name: 'Plywood Sheets 4x8', stock: 320, unit: 'sheets', min: 100, site: 'London Bridge', status: 'adequate' },
  { id: 5, name: 'Electrical Conduit 3/4"', stock: 5, unit: 'boxes', min: 20, site: 'Paris La Défense', status: 'critical' },
  { id: 6, name: 'Ready-Mix Concrete C40', stock: 180, unit: 'm³', min: 100, site: 'Sydney Harbor', status: 'adequate' },
  { id: 7, name: 'Waterproofing Membrane', stock: 45, unit: 'rolls', min: 40, site: 'Dubai Creek', status: 'low' },
  { id: 8, name: 'Safety Netting', stock: 200, unit: 'sqm', min: 50, site: 'Mumbai Sky Gardens', status: 'adequate' },
];

export default function MaterialsPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold mb-1">Materials & Stock</h1>
            <p className="text-muted-foreground text-sm">Inventory management across all sites</p>
          </div>
          <button className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors">
            + Add Material
          </button>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <GlassCard className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground mb-2">
              <Package className="w-4 h-4" /><span className="text-xs">Total Items</span>
            </div>
            <div className="text-2xl font-bold">{materials.length}</div>
          </GlassCard>
          <GlassCard className="p-4">
            <div className="flex items-center gap-2 text-smartsite-warning mb-2">
              <TrendingDown className="w-4 h-4" /><span className="text-xs">Low Stock</span>
            </div>
            <div className="text-2xl font-bold">{materials.filter(m => m.status === 'low').length}</div>
          </GlassCard>
          <GlassCard className="p-4">
            <div className="flex items-center gap-2 text-destructive mb-2">
              <AlertTriangle className="w-4 h-4" /><span className="text-xs">Critical</span>
            </div>
            <div className="text-2xl font-bold">{materials.filter(m => m.status === 'critical').length}</div>
          </GlassCard>
        </div>

        <GlassCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border/50">
                  {['Material', 'Site', 'Stock', 'Min Required', 'Status'].map(h => (
                    <th key={h} className="text-left px-5 py-3 text-xs font-medium text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {materials.map((m, i) => (
                  <motion.tr key={m.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.04 }} className="border-b border-border/30 hover:bg-muted/20 transition-colors">
                    <td className="px-5 py-3 text-sm font-medium">{m.name}</td>
                    <td className="px-5 py-3 text-sm text-muted-foreground">{m.site}</td>
                    <td className="px-5 py-3 text-sm">{m.stock} {m.unit}</td>
                    <td className="px-5 py-3 text-sm text-muted-foreground">{m.min} {m.unit}</td>
                    <td className="px-5 py-3">
                      <span className={`text-xs font-medium px-2.5 py-1 rounded-full capitalize ${
                        m.status === 'adequate' ? 'bg-smartsite-green/15 text-smartsite-green' :
                        m.status === 'low' ? 'bg-smartsite-warning/15 text-smartsite-warning' :
                        'bg-destructive/15 text-destructive'
                      }`}>{m.status}</span>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      </div>
    </DashboardLayout>
  );
}
