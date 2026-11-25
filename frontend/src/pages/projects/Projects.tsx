import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Building2, MapPin, Calendar, Users, Eye, Pencil, Trash2, List, Map as MapIcon, RotateCcw, History } from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { SearchFilter } from '@/components/common/SearchFilter';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { MapView, type MapPoint } from '@/components/common/MapView';
import { Can } from '@/components/common/PermissionGate';
import { projectsService, type StoredProject } from '@/services/projects.service';
import { clientsService } from '@/services/clients.service';
import type { Client, Project, ProjectStatus } from '@/types';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { isApiMode } from '@/lib/auth-config';

const STATUS_OPTIONS = [
  { value: 'active', label: 'Actif' },
  { value: 'on-track', label: 'En cours' },
  { value: 'at-risk', label: 'À risque' },
  { value: 'delayed', label: 'En retard' },
  { value: 'completed', label: 'Terminé' },
  { value: 'planning', label: 'Planification' },
];

const VIEW_OPTIONS = [
  ['list', 'Liste', List],
  ['map', 'Carte', MapIcon],
] as const;

function toneOf(status: ProjectStatus): MapPoint['tone'] {
  if (status === 'completed') return 'success';
  if (status === 'delayed') return 'destructive';
  if (status === 'at-risk') return 'warning';
  if (status === 'planning' || status === 'archived') return 'muted';
  return 'primary';
}

export default function Projects() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [deletedProjects, setDeletedProjects] = useState<StoredProject[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [view, setView] = useState<'list' | 'map'>('list');
  const [showDeleted, setShowDeleted] = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([
      projectsService.list({ page, pageSize: 12, search, status: statusFilter || undefined }),
      // A user can read projects without being allowed to read the client
      // directory. Those enrichment calls must never hide the project list.
      clientsService.getAll().catch((): Client[] => []),
      projectsService.getDeleted().catch((): StoredProject[] => []),
    ]).then(([result, clientList, deleted]) => {
      setProjects(result.data);
      setTotal(result.total);
      setClients(clientList);
      setDeletedProjects(deleted);
    }).catch(() => {
      toast.error('Chargement des projets impossible');
    }).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [page, search, statusFilter]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await projectsService.delete(deleteTarget.id, 'Suppression demandée depuis la liste des projets');
      toast.success('Projet masqué. Il peut être restauré depuis la corbeille.');
      setDeleteTarget(null);
      load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Suppression impossible');
    }
  };

  const handleRestore = async (project: Project) => {
    try {
      await projectsService.restore(project.id);
      toast.success(`Projet ${project.code} restauré`);
      load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Restauration impossible');
    }
  };

  const getClient = (id: string) => clients.find(c => c.id === id);
  const formatBudget = (n: number) => `${(n / 1_000_000).toFixed(1)} M DT`;

  const points = useMemo<MapPoint[]>(
    () => projects
      .filter(p => typeof p.latitude === 'number' && typeof p.longitude === 'number')
      .map(p => {
        const client = getClient(p.clientId);
        const pct = p.budget > 0 ? Math.round((p.spent / p.budget) * 100) : 0;
        return {
          id: p.id,
          name: p.name,
          latitude: p.latitude,
          longitude: p.longitude,
          address: p.address,
          subtitle: p.location,
          tone: toneOf(p.status),
          meta: [
            { label: 'Client', value: client?.companyName ?? '—' },
            { label: 'Budget', value: formatBudget(p.budget) },
            { label: 'Dépensé', value: `${pct}%` },
            { label: 'Avancement', value: `${p.progress}%` },
          ],
          onSelect: () => navigate(`/projects/${p.id}`),
        };
      }),
    [projects, clients, navigate],
  );

  return (
    <DashboardLayout>
      <PageHeader
        title="Projets & Chantiers"
        subtitle={`${total} projets au total`}
        icon={<Building2 className="w-5 h-5" />}
        actions={
          <Can permission="projects.create">
            <button
              onClick={() => navigate('/projects/new')}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Nouveau projet
            </button>
          </Can>
        }
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <SearchFilter
          value={search}
          onChange={v => { setSearch(v); setPage(1); }}
          placeholder="Rechercher un projet..."
          filters={[{
            key: 'status', label: 'Statut', value: statusFilter,
            onChange: v => { setStatusFilter(v); setPage(1); },
            options: STATUS_OPTIONS,
          }]}
        />

        <div className="flex items-center gap-2">
          {!isApiMode() && (
            <button
              onClick={() => setShowDeleted(v => !v)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-border text-sm text-muted-foreground hover:bg-muted/50"
            >
              <History className="w-4 h-4" /> Corbeille ({deletedProjects.length})
            </button>
          )}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-muted/40 border border-border">
          {VIEW_OPTIONS.map(([key, label, Icon]) => (
            <button
              key={key}
              onClick={() => setView(key)}
              className={cn(
                'flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors',
                view === key ? 'bg-background text-foreground font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
          </div>
        </div>
      </div>

      {showDeleted && (
        <div className="glass-card p-4 mb-5 space-y-3">
          <h2 className="text-sm font-semibold">Projets supprimés (historique conservé)</h2>
          {deletedProjects.length === 0 ? (
            <p className="text-xs text-muted-foreground">Aucun projet dans la corbeille.</p>
          ) : deletedProjects.map(project => (
            <div key={project.id} className="flex items-center justify-between gap-3 rounded-lg border border-border/60 px-3 py-2">
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{project.code} · {project.name}</p>
                <p className="text-[11px] text-muted-foreground">
                  Supprimé le {project.deletedAt ? new Date(project.deletedAt).toLocaleDateString('fr-FR') : '—'}
                </p>
              </div>
              <Can permission="projects.update">
                <button
                  onClick={() => handleRestore(project)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-xs hover:bg-primary/20"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Restaurer
                </button>
              </Can>
            </div>
          ))}
        </div>
      )}

      {view === 'map' ? (
        <div className="space-y-3">
          <MapView
            points={points}
            height="560px"
            radiusOf={() => 500}
            onSelect={id => navigate(`/projects/${id}`)}
          />
          {points.length === 0 && !loading && (
            <EmptyState icon={<MapIcon className="w-8 h-8" />} title="Aucun chantier géolocalisé" description="Aucun projet ne possède de coordonnées pour cette recherche." />
          )}
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="glass-card p-5 space-y-3 animate-pulse">
              <div className="h-5 bg-muted rounded w-2/3" />
              <div className="h-4 bg-muted rounded w-1/2" />
              <div className="h-2 bg-muted rounded" />
              <div className="flex gap-2">
                <div className="h-3 bg-muted rounded flex-1" />
                <div className="h-3 bg-muted rounded flex-1" />
              </div>
            </div>
          ))}
        </div>
      ) : projects.length === 0 ? (
        <EmptyState icon={<Building2 className="w-8 h-8" />} title="Aucun projet trouvé" description="Aucun projet ne correspond à votre recherche." />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map(project => {
            const client = getClient(project.clientId);
            const pct = project.budget > 0 ? Math.round((project.spent / project.budget) * 100) : 0;
            return (
              <div key={project.id} className="glass-card p-5 hover:shadow-lg transition-all group">
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="min-w-0">
                    <p className="text-[10px] text-muted-foreground font-mono">{project.code}</p>
                    <h3 className="font-semibold text-sm truncate mt-0.5">{project.name}</h3>
                  </div>
                  <StatusBadge status={project.status} size="sm" />
                </div>

                <div className="space-y-1.5 mb-4">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <MapPin className="w-3 h-3 flex-shrink-0" />
                    <span className="truncate">{project.location}</span>
                  </div>
                  {client && (
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Users className="w-3 h-3 flex-shrink-0" />
                      <span className="truncate">{client.companyName}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Calendar className="w-3 h-3 flex-shrink-0" />
                    <span>Fin : {new Date(project.expectedEndDate).toLocaleDateString('fr-FR')}</span>
                  </div>
                </div>

                <div className="mb-3">
                  <div className="flex justify-between text-[10px] text-muted-foreground mb-1">
                    <span>Avancement</span>
                    <span>{project.progress}%</span>
                  </div>
                  <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${project.status === 'delayed' ? 'bg-destructive' : project.status === 'at-risk' ? 'bg-orange-400' : 'bg-primary'}`}
                      style={{ width: `${project.progress}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs mb-4">
                  <div>
                    <span className="text-muted-foreground">Budget : </span>
                    <span className="font-medium">{formatBudget(project.budget)}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Dépensé : </span>
                    <span className={`font-medium ${pct > 90 ? 'text-destructive' : pct > 75 ? 'text-orange-400' : ''}`}>{pct}%</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 mb-4">
                  <div className="flex-1 h-1 bg-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${project.aiRiskScore > 70 ? 'bg-destructive' : project.aiRiskScore > 40 ? 'bg-orange-400' : 'bg-green-400'}`}
                      style={{ width: `${project.aiRiskScore}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-muted-foreground w-16">Risque IA: {project.aiRiskScore}</span>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => navigate(`/projects/${project.id}`)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-primary/10 text-primary text-xs font-medium hover:bg-primary/20 transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" /> Voir
                  </button>
                  <Can permission="projects.update">
                    <button
                      onClick={() => navigate(`/projects/${project.id}/edit`)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-muted/50 text-muted-foreground text-xs hover:bg-muted transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Modifier
                    </button>
                  </Can>
                  <Can permission="projects.delete">
                    <button
                      onClick={() => setDeleteTarget(project)}
                      className="py-1.5 px-2.5 rounded-lg bg-destructive/10 text-destructive text-xs hover:bg-destructive/20 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </Can>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={o => !o && setDeleteTarget(null)}
        title="Supprimer le projet"
        description={`Masquer "${deleteTarget?.name}" ? Le projet et son historique resteront conservés et pourront être restaurés depuis la corbeille.`}
        confirmLabel="Supprimer"
        variant="destructive"
        onConfirm={handleDelete}
      />
    </DashboardLayout>
  );
}
