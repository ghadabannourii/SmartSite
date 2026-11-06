import { useState, useEffect } from 'react';
import { Plus, Briefcase, Mail, Phone, MapPin, Trash2, Eye, Building, Pencil } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { SearchFilter } from '@/components/common/SearchFilter';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { Can } from '@/components/common/PermissionGate';
import { useModulePermissions } from '@/hooks/usePermission';
import { clientsMockService } from '@/services/mock/clients.mock-service';
import { projectsMockService } from '@/services/mock/projects.mock-service';
import { auditMockService } from '@/services/mock/audit.mock-service';
import ClientForm from './ClientForm';
import type { Client, Project } from '@/types';
import { toast } from 'sonner';

const ACTIVE_STATUSES = ['active', 'on-track', 'at-risk', 'delayed', 'planning'];

export default function Clients() {
  const navigate = useNavigate();
  const { can } = useModulePermissions('clients');
  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Client | null>(null);

  const load = () => {
    setLoading(true);
    Promise.all([
      clientsMockService.list({ pageSize: 50, search, status: statusFilter || undefined }),
      projectsMockService.getAll(),
    ])
      .then(([r, projs]) => { setClients(r.data); setTotal(r.total); setProjects(projs); })
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [search, statusFilter]);

  const activeProjectCount = (client: Client) =>
    projects.filter(p => client.projectIds.includes(p.id) && ACTIVE_STATUSES.includes(p.status)).length;

  const requestDelete = (client: Client) => {
    const active = activeProjectCount(client);
    if (active > 0) {
      toast.error(`Suppression impossible : ${client.companyName} a ${active} projet(s) actif(s).`);
      return;
    }
    setDeleteTarget(client);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const active = activeProjectCount(deleteTarget);
    if (active > 0) {
      toast.error(`Suppression impossible : ${active} projet(s) actif(s) rattaché(s).`);
      setDeleteTarget(null);
      return;
    }
    try {
      await clientsMockService.delete(deleteTarget.id);
      await auditMockService.log({
        userId: 'u1', action: 'DELETE', module: 'Clients', resourceId: deleteTarget.id, resourceType: 'Client',
        description: `Suppression client ${deleteTarget.companyName}`, ipAddress: '192.168.1.10', severity: 'warning',
      });
      toast.success('Client supprimé');
    } catch {
      toast.error('Suppression impossible');
    }
    setDeleteTarget(null);
    load();
  };

  return (
    <DashboardLayout>
      <PageHeader
        title="Clients"
        subtitle={`${total} clients`}
        icon={<Briefcase className="w-5 h-5" />}
        actions={
          <Can permission="clients.create" disabledHint="Droit clients.create requis">
            <button onClick={() => { setEditTarget(null); setFormOpen(true); }} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">
              <Plus className="w-4 h-4" /> Nouveau client
            </button>
          </Can>
        }
      />
      <div className="mb-5">
        <SearchFilter value={search} onChange={setSearch} placeholder="Rechercher un client..."
          filters={[{ key: 'status', label: 'Statut', value: statusFilter, onChange: setStatusFilter, options: [{ value: 'active', label: 'Actif' }, { value: 'inactive', label: 'Inactif' }] }]}
        />
      </div>

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="glass-card p-5 h-40 animate-pulse" />)}
        </div>
      ) : clients.length === 0 ? (
        <EmptyState icon={<Briefcase className="w-8 h-8" />} title="Aucun client trouvé" />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {clients.map(client => {
            const projectCount = projects.filter(p => client.projectIds.includes(p.id)).length;
            const active = activeProjectCount(client);
            return (
              <div key={client.id} className="glass-card p-5 hover:shadow-lg transition-all group">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center flex-shrink-0">
                      <Building className="w-5 h-5 text-blue-400" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-sm truncate">{client.companyName}</h3>
                      <p className="text-xs text-muted-foreground">{client.contactPerson}</p>
                    </div>
                  </div>
                  <StatusBadge status={client.status} size="sm" />
                </div>
                <div className="space-y-1.5 text-xs text-muted-foreground mb-4">
                  <div className="flex items-center gap-1.5"><Mail className="w-3 h-3" /><span className="truncate">{client.email}</span></div>
                  <div className="flex items-center gap-1.5"><Phone className="w-3 h-3" /><span>{client.phone}</span></div>
                  <div className="flex items-center gap-1.5"><MapPin className="w-3 h-3" /><span>{client.city}, {client.country}</span></div>
                </div>
                <div className="flex items-center justify-between mb-4">
                  <span className="text-xs text-muted-foreground">{projectCount} projet{projectCount !== 1 ? 's' : ''}{active > 0 && ` · ${active} actif${active > 1 ? 's' : ''}`}</span>
                  <span className="text-xs font-mono text-muted-foreground">{client.taxId}</span>
                </div>
                <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => navigate(`/clients/${client.id}`)} className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-primary/10 text-primary text-xs hover:bg-primary/20"><Eye className="w-3 h-3" />Voir</button>
                  <Can permission="clients.update">
                    <button onClick={() => { setEditTarget(client); setFormOpen(true); }} className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-muted/50 text-xs hover:bg-muted"><Pencil className="w-3 h-3" />Modifier</button>
                  </Can>
                  <Can permission="clients.delete">
                    <button onClick={() => requestDelete(client)} title={active > 0 ? 'Client avec projets actifs' : 'Supprimer'} className="py-1.5 px-2.5 rounded-lg bg-destructive/10 text-destructive text-xs hover:bg-destructive/20"><Trash2 className="w-3 h-3" /></button>
                  </Can>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ClientForm open={formOpen} onOpenChange={setFormOpen} client={editTarget} onSaved={load} />

      <ConfirmDialog
        open={!!deleteTarget} onOpenChange={o => !o && setDeleteTarget(null)}
        title="Supprimer le client"
        description={`Supprimer ${deleteTarget?.companyName} ? Cette action est irréversible.`}
        confirmLabel="Supprimer" variant="destructive" onConfirm={handleDelete}
      />
    </DashboardLayout>
  );
}
