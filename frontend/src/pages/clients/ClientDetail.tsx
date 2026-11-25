import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft, Building, Mail, Phone, MapPin, FolderKanban, ShoppingCart,
  ReceiptText, Pencil,
} from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { StatusBadge } from '@/components/common/StatusBadge';
import { PageSkeleton } from '@/components/common/LoadingSkeleton';
import { Can } from '@/components/common/PermissionGate';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { clientsService } from '@/services/clients.service';
import { projectsService } from '@/services/projects.service';
import { procurementService } from '@/services/procurement.service';
import { usersService } from '@/services/users.service';
import { isApiMode } from '@/lib/auth-config';
import ClientForm from './ClientForm';
import type { Client, Project, PurchaseOrder, User } from '@/types';

/** Real /users records only; demo keeps its synchronous local directory. */
async function listApiUsers(): Promise<User[]> {
  const first = await usersService.list({ page: 1, pageSize: 100 });
  const rows = [...first.data];
  for (let page = 2; page <= first.totalPages; page += 1) {
    const next = await usersService.list({ page, pageSize: 100 });
    rows.push(...next.data);
  }
  return rows;
}

function paymentLabel(po: PurchaseOrder): { label: string; status: string } {
  if (po.status === 'DELIVERED') return { label: 'Payé', status: 'DELIVERED' };
  if (po.status === 'PARTIALLY_DELIVERED') return { label: 'Partiel', status: 'PARTIALLY_DELIVERED' };
  if (po.status === 'CANCELLED') return { label: 'Annulé', status: 'CANCELLED' };
  if (po.status === 'SENT' || po.status === 'APPROVED') return { label: 'Facturé', status: 'SENT' };
  return { label: 'À venir', status: 'DRAFT' };
}

export default function ClientDetail() {
  const { id } = useParams();
  const [client, setClient] = useState<Client | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!id) return;
    let active = true;
    void clientsService.getById(id).then(async c => {
      if (!active) return;
      setClient(c);
      if (!c) { setLoading(false); return; }
      const [allProjects, allPOs] = await Promise.all([
        projectsService.getAll().catch(() => [] as Project[]),
        procurementService.getAllPOs().catch(() => [] as PurchaseOrder[]),
      ]);
      if (!active) return;
      const clientProjects = allProjects.filter(p => p.clientId === c.id || c.projectIds.includes(p.id));
      const projectIds = new Set(clientProjects.map(p => p.id));
      setProjects(clientProjects);
      setOrders(allPOs.filter(po => po.projectId && projectIds.has(po.projectId)));
      if (isApiMode()) {
        const apiUsers = await listApiUsers().catch(() => [] as User[]);
        if (!active) return;
        setUsers(apiUsers);
      } else {
        setUsers(usersService.peekAll());
      }
      setLoading(false);
    }).catch(() => {
      if (!active) return;
      setClient(null);
      setProjects([]);
      setOrders([]);
      setUsers([]);
      setLoading(false);
    });
    return () => { active = false; };
  }, [id, reloadKey]);

  if (loading) return <DashboardLayout><PageSkeleton /></DashboardLayout>;
  if (!client) return <DashboardLayout><div className="text-muted-foreground">Client introuvable</div></DashboardLayout>;

  const managerIds = Array.from(new Set(projects.flatMap(p => [p.projectManagerId, p.siteManagerId])));
  const contacts = users.filter(u => managerIds.includes(u.id));
  const totalOrdered = orders.reduce((s, o) => s + o.totalAmount, 0);

  return (
    <DashboardLayout>
      <Link to="/clients" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4">
        <ArrowLeft className="w-4 h-4" /> Retour aux clients
      </Link>
      <div className="glass-card p-6 mb-6">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
            <Building className="w-7 h-7 text-blue-400" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-xl font-bold">{client.companyName}</h1>
              <StatusBadge status={client.status} />
            </div>
            <p className="text-sm text-muted-foreground mb-2">{client.contactPerson}</p>
            <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1"><Mail className="w-3.5 h-3.5" />{client.email}</span>
              <span className="flex items-center gap-1"><Phone className="w-3.5 h-3.5" />{client.phone}</span>
              <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{client.city}, {client.country}</span>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="text-right">
              <p className="text-xs text-muted-foreground">ID Fiscal</p>
              <p className="font-mono text-sm">{client.taxId}</p>
            </div>
            <Can permission="clients.update">
              <button onClick={() => setEditOpen(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/10 text-primary text-xs hover:bg-primary/20">
                <Pencil className="w-3.5 h-3.5" /> Modifier
              </button>
            </Can>
          </div>
        </div>
      </div>

      <Tabs defaultValue="projects">
        <TabsList className="glass-card p-1 mb-4">
          <TabsTrigger value="projects" className="text-xs">Projets ({projects.length})</TabsTrigger>
          <TabsTrigger value="orders" className="text-xs">Commandes ({orders.length})</TabsTrigger>
          <TabsTrigger value="contacts" className="text-xs">Contacts</TabsTrigger>
          <TabsTrigger value="payments" className="text-xs">Paiements</TabsTrigger>
        </TabsList>

        <TabsContent value="projects">
          <div className="space-y-3">
            {projects.map(p => (
              <Link key={p.id} to={`/projects/${p.id}`} className="glass-card p-4 flex items-center gap-3 hover:shadow-md transition-all block">
                <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center"><FolderKanban className="w-4 h-4 text-primary" /></div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate">{p.name}</p>
                  <p className="text-xs text-muted-foreground">{p.location} · Budget : {(p.budget / 1_000_000).toFixed(1)} M DT · Avancement {p.progress}%</p>
                </div>
                <StatusBadge status={p.status} size="sm" />
              </Link>
            ))}
            {projects.length === 0 && <p className="text-muted-foreground text-sm text-center py-8">Aucun projet pour ce client</p>}
          </div>
        </TabsContent>

        <TabsContent value="orders">
          <div className="glass-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    {['Référence', 'Chantier', 'Montant TTC', 'Statut', 'Livraison'].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {orders.map(o => {
                    const project = projects.find(p => p.id === o.projectId);
                    return (
                      <tr key={o.id} className="border-b border-border/50 hover:bg-muted/20">
                        <td className="px-4 py-3 font-mono text-xs flex items-center gap-2">
                          <ShoppingCart className="w-3.5 h-3.5 text-muted-foreground" />{o.reference}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{project?.name ?? '—'}</td>
                        <td className="px-4 py-3">{o.totalAmount.toLocaleString('fr-FR')} DT</td>
                        <td className="px-4 py-3"><StatusBadge status={o.status} size="sm" /></td>
                        <td className="px-4 py-3 text-muted-foreground text-xs">{o.actualDeliveryDate ? new Date(o.actualDeliveryDate).toLocaleDateString('fr-FR') : '—'}</td>
                      </tr>
                    );
                  })}
                  {orders.length === 0 && (
                    <tr><td colSpan={5} className="px-4 py-12 text-center text-muted-foreground text-sm">Aucune commande rattachée</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="contacts">
          <div className="space-y-3">
            <div className="glass-card p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-500/10 flex items-center justify-center text-sm font-bold text-blue-400">
                {client.contactPerson.split(' ').map(n => n[0]).join('').slice(0, 2)}
              </div>
              <div className="flex-1">
                <p className="font-medium text-sm">{client.contactPerson}</p>
                <p className="text-xs text-muted-foreground">Interlocuteur principal · {client.email} · {client.phone}</p>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary">Client</span>
            </div>
            {contacts.map(u => (
              <div key={u.id} className="glass-card p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">
                  {u.firstName[0]}{u.lastName[0]}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate">{u.firstName} {u.lastName}</p>
                  <p className="text-xs text-muted-foreground truncate">{u.jobTitle ?? '—'} · {u.email}</p>
                </div>
                <a href={`tel:${u.phone}`} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"><Phone className="w-3 h-3" />{u.phone}</a>
              </div>
            ))}
            {contacts.length === 0 && <p className="text-muted-foreground text-sm text-center py-8">Aucun encadrant rattaché à un projet de ce client</p>}
          </div>
        </TabsContent>

        <TabsContent value="payments">
          <div className="glass-card p-5 mb-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Total engagé</p>
              <p className="text-2xl font-bold">{totalOrdered.toLocaleString('fr-FR')} DT</p>
            </div>
            <ReceiptText className="w-8 h-8 text-primary/60" />
          </div>
          {isApiMode() ? (
            <p className="text-muted-foreground text-sm text-center py-8">Historique des paiements indisponible en mode API (aucun endpoint dédié).</p>
          ) : (
            <div className="space-y-3">
              {orders.map(o => {
                const pay = paymentLabel(o);
                const project = projects.find(p => p.id === o.projectId);
                return (
                  <div key={o.id} className="glass-card p-4 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-muted/30 flex items-center justify-center"><ReceiptText className="w-4 h-4 text-muted-foreground" /></div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{o.reference} · {project?.name ?? '—'}</p>
                      <p className="text-xs text-muted-foreground">{o.createdAt.slice(0, 10)} · {o.totalAmount.toLocaleString('fr-FR')} DT TTC</p>
                    </div>
                    <StatusBadge status={pay.status} label={pay.label} size="sm" />
                  </div>
                );
              })}
              {orders.length === 0 && <p className="text-muted-foreground text-sm text-center py-8">Historique de paiement indisponible (aucune commande)</p>}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <ClientForm
        open={editOpen}
        onOpenChange={setEditOpen}
        client={client}
        onSaved={() => setReloadKey(k => k + 1)}
      />
    </DashboardLayout>
  );
}
