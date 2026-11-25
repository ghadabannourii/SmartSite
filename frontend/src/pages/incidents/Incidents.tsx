import { useState, useEffect, useCallback, useRef } from 'react';
import { ShieldCheck, Plus, AlertTriangle, Trash2, CalendarClock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { SearchFilter } from '@/components/common/SearchFilter';
import { StatusBadge } from '@/components/common/StatusBadge';
import { DataTable, type Column } from '@/components/common/DataTable';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Field, FieldGrid, FormActions, SelectInput, TextArea, TextInput } from '@/components/common/FormFields';
import { Can } from '@/components/common/PermissionGate';
import { MapView } from '@/components/common/MapView';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { incidentsService, type IncidentOverdueAlert } from '@/services/incidents.service';
import { projectsService } from '@/services/projects.service';
import { usersService } from '@/services/users.service';
import { usersMockService } from '@/services/mock/users.mock-service';
import { currentUserId } from '@/services/mock/current-user';
import { isApiMode } from '@/lib/auth-config';
import type { Incident, IncidentCategory, IncidentSeverity, Project, User } from '@/types';
import { toast } from 'sonner';

const CATEGORY_LABELS: Record<IncidentCategory, string> = {
  safety: 'Sécurité', equipment: 'Équipement', human: 'Humain', environmental: 'Environnemental', material: 'Matériau',
};
const SEVERITY_LABELS: Record<IncidentSeverity, string> = {
  low: 'Faible', medium: 'Moyenne', high: 'Élevée', critical: 'Critique',
};

const incidentSchema = z.object({
  title: z.string().min(4, 'Titre trop court'),
  description: z.string().min(10, 'Décrivez l’incident (10 caractères min.)'),
  category: z.enum(['safety', 'equipment', 'human', 'environmental', 'material']),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  projectId: z.string().min(1, 'Sélectionnez un projet'),
  location: z.string().min(2, 'Lieu requis'),
  reportedAt: z.string().min(1, 'Date requise'),
  injuryCount: z.coerce.number().min(0, '≥ 0'),
  damageEstimate: z.coerce.number().min(0, '≥ 0'),
});

interface IncidentDraft {
  title: string; description: string; category: IncidentCategory; severity: IncidentSeverity;
  projectId: string; location: string; reportedAt: string; injuryCount: number; damageEstimate: number;
  immediateMeasures: string; immediateAssigneeId: string;
}

function emptyDraft(userId: string): IncidentDraft {
  return {
    title: '', description: '', category: 'safety', severity: 'medium', projectId: '',
    location: '', reportedAt: new Date().toISOString().slice(0, 10), injuryCount: 0, damageEstimate: 0,
    immediateMeasures: '', immediateAssigneeId: userId,
  };
}

function nextReference(incidents: Incident[]): string {
  const year = new Date().getFullYear();
  const nums = incidents
    .map(o => Number(/INC-\d{4}-(\d+)/.exec(o.reference)?.[1]))
    .filter(n => Number.isFinite(n));
  const max = nums.length ? Math.max(...nums) : 430;
  return `INC-${year}-${String(max + 1).padStart(4, '0')}`;
}

// ─── Declare incident dialog ──────────────────────────────────
function DeclareIncidentDialog({ open, onOpenChange, projects, actors, allIncidents, onCreated }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  projects: Project[];
  actors: User[];
  allIncidents: Incident[];
  onCreated: (incident: Incident) => void;
}) {
  const userId = currentUserId();
  const [draft, setDraft] = useState<IncidentDraft>(emptyDraft(userId));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);

  useEffect(() => {
    if (open) { setDraft(emptyDraft(userId)); setErrors({}); setCoords(null); }
  }, [open, userId]);

  const set = <K extends keyof IncidentDraft>(key: K, value: IncidentDraft[K]) => {
    setDraft(d => ({ ...d, [key]: value }));
    setErrors(e => ({ ...e, [key]: undefined }));
  };

  const pickProject = (id: string) => {
    const project = projects.find(p => p.id === id);
    setDraft(d => ({ ...d, projectId: id, location: d.location || project?.address || '' }));
    setErrors(e => ({ ...e, projectId: undefined }));
    if (project?.latitude && project?.longitude) setCoords({ latitude: project.latitude, longitude: project.longitude });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = incidentSchema.safeParse(draft);
    const mapped: Record<string, string> = {};
    if (!parsed.success) parsed.error.issues.forEach(i => { mapped[String(i.path[0])] = i.message; });
    if (Object.keys(mapped).length) { setErrors(mapped); toast.error('Corrigez les champs signalés'); return; }

    setSaving(true);
    try {
      const correctiveActions = draft.immediateMeasures.trim()
        ? [{
            id: `ca-${Date.now()}`,
            description: draft.immediateMeasures.trim(),
            assignedToId: draft.immediateAssigneeId || userId,
            dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
            status: 'pending' as const,
          }]
        : [];
      const incident = await incidentsService.create({
        reference: nextReference(allIncidents),
        title: draft.title.trim(),
        description: draft.description.trim(),
        category: draft.category,
        severity: draft.severity,
        status: 'open',
        projectId: draft.projectId,
        location: draft.location.trim(),
        reportedById: userId,
        reportedAt: new Date(draft.reportedAt).toISOString(),
        injuryCount: draft.injuryCount,
        damageEstimate: draft.damageEstimate || undefined,
        correctiveActions,
        photos: [],
      }, coords);
      onCreated(incident);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Déclaration impossible');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Déclarer un incident QHSE</DialogTitle>
          <DialogDescription>Caractéristiques de l’événement, mesures immédiates et localisation sur la carte.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Titre" required error={errors.title}>
            <TextInput value={draft.title} onChange={e => set('title', e.target.value)} placeholder="Ex. Chute d’objet – Zone grue" invalid={!!errors.title} />
          </Field>
          <Field label="Description" required error={errors.description}>
            <TextArea rows={3} value={draft.description} onChange={e => set('description', e.target.value)} placeholder="Circonstances, conséquences…" invalid={!!errors.description} />
          </Field>

          <FieldGrid>
            <Field label="Catégorie" required error={errors.category}>
              <SelectInput value={draft.category} onChange={e => set('category', e.target.value as IncidentCategory)}
                options={Object.entries(CATEGORY_LABELS).map(([v, l]) => ({ value: v, label: l }))} />
            </Field>
            <Field label="Gravité" required error={errors.severity}>
              <SelectInput value={draft.severity} onChange={e => set('severity', e.target.value as IncidentSeverity)}
                options={Object.entries(SEVERITY_LABELS).map(([v, l]) => ({ value: v, label: l }))} />
            </Field>
          </FieldGrid>

          <FieldGrid>
            <Field label="Projet" required error={errors.projectId}>
              <SelectInput value={draft.projectId} onChange={e => pickProject(e.target.value)} placeholder="Choisir…"
                options={projects.map(p => ({ value: p.id, label: p.name }))} invalid={!!errors.projectId} />
            </Field>
            <Field label="Date de l’incident" required error={errors.reportedAt}>
              <TextInput type="date" value={draft.reportedAt} onChange={e => set('reportedAt', e.target.value)} invalid={!!errors.reportedAt} />
            </Field>
          </FieldGrid>

          <Field label="Lieu précis" required error={errors.location}>
            <TextInput value={draft.location} onChange={e => set('location', e.target.value)} placeholder="Bâtiment, niveau, zone…" invalid={!!errors.location} />
          </Field>

          <FieldGrid>
            <Field label="Blessés" error={errors.injuryCount}>
              <TextInput type="number" min={0} value={draft.injuryCount} onChange={e => set('injuryCount', Number(e.target.value))} />
            </Field>
            <Field label="Dommages estimés (DT)" error={errors.damageEstimate}>
              <TextInput type="number" min={0} step="any" value={draft.damageEstimate} onChange={e => set('damageEstimate', Number(e.target.value))} />
            </Field>
          </FieldGrid>

          <FieldGrid>
            <Field label="Mesure immédiate" hint="Créera une action corrective">
              <TextInput value={draft.immediateMeasures} onChange={e => set('immediateMeasures', e.target.value)} placeholder="Ex. Arrêt du poste, balisage…" />
            </Field>
            <Field label="Assignée à">
              <SelectInput value={draft.immediateAssigneeId} onChange={e => set('immediateAssigneeId', e.target.value)} placeholder="Choisir…"
                options={actors.map(actor => ({ value: actor.id, label: `${actor.firstName} ${actor.lastName}` }))} />
            </Field>
          </FieldGrid>

          <Field label="Localisation" hint="Cliquez sur la carte pour placer le marqueur">
            <MapView
              points={draft.projectId ? projects.filter(p => p.id === draft.projectId).map(p => ({ id: p.id, name: p.name, latitude: p.latitude, longitude: p.longitude })) : []}
              picked={coords}
              pickPosition
              onPick={(latitude, longitude) => setCoords({ latitude, longitude })}
              height="300px"
            />
          </Field>

          <FormActions onCancel={() => onOpenChange(false)} submitting={saving} submitLabel="Déclarer l’incident" />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Incidents() {
  const navigate = useNavigate();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [allIncidents, setAllIncidents] = useState<Incident[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [actors, setActors] = useState<User[]>([]);
  const [alerts, setAlerts] = useState<IncidentOverdueAlert[]>([]);
  const [stats, setStats] = useState({ total: 0, open: 0, critical: 0, investigating: 0, resolved: 0, totalInjuries: 0, overdue: 0 });
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<Incident | null>(null);
  const [declareOpen, setDeclareOpen] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => () => { mountedRef.current = false; }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Keep the real list even when a derived widget (stats, all-rows lookup
      // or corrective-action alerts) is denied or fails for the current role.
      const [result, s, all, overdue] = await Promise.all([
        incidentsService.list({ page, pageSize: 10, search, severity: severityFilter || undefined, status: statusFilter || undefined, category: categoryFilter || undefined, projectId: projectFilter || undefined }),
        incidentsService.getStats().catch(() => ({
          total: 0, open: 0, critical: 0, investigating: 0,
          resolved: 0, totalInjuries: 0, overdue: 0,
        })),
        incidentsService.list({ pageSize: 500 }).then(r => r.data).catch(() => [] as Incident[]),
        incidentsService.notifyOverdueAlerts().catch(() => [] as IncidentOverdueAlert[]),
      ]);
      if (!mountedRef.current) return;
      setIncidents(result.data);
      setAllIncidents(all);
      setTotal(result.total);
      setStats(s);
      setAlerts(overdue);
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err.message : 'Chargement des incidents impossible');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [page, search, severityFilter, statusFilter, categoryFilter, projectFilter]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    let active = true;
    projectsService.getAll()
      .then(list => { if (active) setProjects(list); })
      .catch(() => { if (active) setProjects([]); });
    if (isApiMode()) {
      usersService.list({ pageSize: 100, status: 'active' })
        .then(page => { if (active) setActors(page.data); })
        .catch(() => { if (active) setActors([]); });
    } else {
      setActors(usersMockService.peekAll().filter(u => u.status === 'active'));
    }
    return () => { active = false; };
  }, []);

  const closureRate = stats.total ? Math.round((stats.resolved / stats.total) * 100) : 0;
  const graveCount = allIncidents.filter(i => i.severity === 'critical' || i.severity === 'high').length;
  const daysWithoutAccident = (() => {
    const accidents = allIncidents.filter(i => i.injuryCount > 0 && i.category === 'human');
    if (!accidents.length) return null;
    const latest = accidents.reduce((m, i) => Math.max(m, new Date(i.reportedAt).getTime()), 0);
    return Math.max(0, Math.floor((Date.now() - latest) / 86400000));
  })();

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await incidentsService.delete(deleteTarget.id);
      toast.success('Incident supprimé');
      setDeleteTarget(null);
      load();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Suppression impossible');
    }
  };

  const columns: Column<Incident>[] = [
    { key: 'ref', label: 'Référence', render: i => <span className="font-mono text-xs">{i.reference}</span> },
    {
      key: 'title', label: 'Titre',
      render: i => (
        <button onClick={() => navigate(`/incidents/${i.id}`)} className="text-left">
          <p className="text-sm font-medium hover:text-primary">{i.title}</p>
          <span className="text-[10px] text-muted-foreground">{CATEGORY_LABELS[i.category]}</span>
        </button>
      ),
    },
    { key: 'severity', label: 'Gravité', render: i => <StatusBadge status={i.severity} /> },
    { key: 'status', label: 'Statut', render: i => <StatusBadge status={i.status} /> },
    {
      key: 'project', label: 'Projet',
      render: i => <span className="text-xs text-muted-foreground truncate max-w-[120px] block">{projects.find(x => x.id === i.projectId)?.name ?? '—'}</span>,
    },
    { key: 'date', label: 'Date', render: i => <span className="text-xs text-muted-foreground">{new Date(i.reportedAt).toLocaleDateString('fr-FR')}</span> },
    { key: 'injuries', label: 'Blessés', render: i => <span className={`text-sm font-medium ${i.injuryCount > 0 ? 'text-destructive' : ''}`}>{i.injuryCount}</span> },
    {
      key: 'actions', label: '',
      render: i => (
        <div className="flex gap-1 justify-end">
          <Can permission="incidents.delete" fallback={null}>
            <button onClick={() => setDeleteTarget(i)} className="p-1.5 rounded hover:bg-destructive/10 text-destructive" title="Supprimer"><Trash2 className="w-3.5 h-3.5" /></button>
          </Can>
        </div>
      ),
    },
  ];

  return (
    <DashboardLayout>
      <PageHeader
        title="QHSE & Incidents"
        subtitle={`${stats.total} incidents enregistrés`}
        icon={<ShieldCheck className="w-5 h-5" />}
        actions={
          <Can permission="incidents.create" disabledHint="Droit insuffisant pour déclarer">
            <button onClick={() => setDeclareOpen(true)} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">
              <Plus className="w-4 h-4" /> Déclarer un incident
            </button>
          </Can>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-7 gap-3 mb-6">
        <StatCard title="Total" value={stats.total} icon={<ShieldCheck className="w-4 h-4" />} color="primary" />
        <StatCard title="Ouverts" value={stats.open} icon={<AlertTriangle className="w-4 h-4" />} color="red" />
        <StatCard title="Actions en retard" value={stats.overdue} icon={<CalendarClock className="w-4 h-4" />} color="orange" />
        <StatCard title="Graves" value={graveCount} icon={<AlertTriangle className="w-4 h-4" />} color="red" />
        <StatCard title="Investigation" value={stats.investigating} icon={<AlertTriangle className="w-4 h-4" />} color="orange" />
        <StatCard title="Taux clôture" value={`${closureRate}%`} icon={<ShieldCheck className="w-4 h-4" />} color="primary" />
        <StatCard title="Jours sans accident" value={daysWithoutAccident === null ? '—' : daysWithoutAccident} icon={<CalendarClock className="w-4 h-4" />} color="blue" />
      </div>

      {alerts.length > 0 && (
        <div className="mb-4 rounded-xl border border-orange-500/30 bg-orange-500/5 p-3 text-xs text-orange-300">
          <p className="font-medium mb-1">{alerts.length} action(s) corrective(s) en retard – le responsable QHSE a été notifié.</p>
          <ul className="space-y-0.5 text-orange-200/80">
            {alerts.slice(0, 4).map(alert => (
              <li key={alert.actionId} className="truncate">• {alert.incidentReference} : {alert.description} ({alert.daysLate} j)</li>
            ))}
          </ul>
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
          <span>{error}</span>{' '}
          <button onClick={load} className="underline">Réessayer</button>
        </div>
      )}

      <div className="mb-4">
        <SearchFilter value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Rechercher un incident..."
          filters={[
            { key: 'severity', label: 'Gravité', value: severityFilter, onChange: v => { setSeverityFilter(v); setPage(1); }, options: Object.entries(SEVERITY_LABELS).map(([v, l]) => ({ value: v, label: l })) },
            { key: 'status', label: 'Statut', value: statusFilter, onChange: v => { setStatusFilter(v); setPage(1); }, options: [{ value: 'open', label: 'Ouvert' }, { value: 'investigating', label: 'Investigation' }, { value: 'resolved', label: 'Résolu' }, { value: 'closed', label: 'Clôturé' }] },
            { key: 'category', label: 'Catégorie', value: categoryFilter, onChange: v => { setCategoryFilter(v); setPage(1); }, options: Object.entries(CATEGORY_LABELS).map(([v, l]) => ({ value: v, label: l })) },
            { key: 'project', label: 'Projet', value: projectFilter, onChange: v => { setProjectFilter(v); setPage(1); }, options: projects.map(p => ({ value: p.id, label: p.name })) },
          ]}
        />
      </div>

      <DataTable columns={columns} data={incidents} loading={loading} rowKey={i => i.id} page={page} pageSize={10} total={total} onPageChange={setPage} emptyMessage="Aucun incident trouvé" />

      <DeclareIncidentDialog open={declareOpen} onOpenChange={setDeclareOpen} projects={projects} actors={actors} allIncidents={allIncidents}
        onCreated={() => { setDeclareOpen(false); toast.success('Incident déclaré'); load(); }} />

      <ConfirmDialog open={!!deleteTarget} onOpenChange={o => !o && setDeleteTarget(null)} title="Supprimer l’incident" description={`Supprimer l’incident « ${deleteTarget?.title} » ?`} confirmLabel="Supprimer" variant="destructive" onConfirm={handleDelete} />
    </DashboardLayout>
  );
}
