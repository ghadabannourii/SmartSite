import { useState, useEffect, useMemo } from 'react';
import {
  TrendingUp, Building2, CheckCircle, AlertTriangle, Plus, Camera, ShieldCheck, Lock, Trash2, History,
} from 'lucide-react';
import { z } from 'zod';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, Legend,
} from 'recharts';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Can } from '@/components/common/PermissionGate';
import { Field, FieldGrid, FormActions, SelectInput, TextArea, TextInput } from '@/components/common/FormFields';
import {
  progressService,
  type ProgressHistoryEntry,
  type StoredProgressUpdate,
} from '@/services/progress.service';
import { planningService } from '@/services/planning.service';
import { projectsService } from '@/services/projects.service';
import { materialsService } from '@/services/materials.service';
import { isApiMode } from '@/lib/auth-config';
import { useAuthStore } from '@/stores/auth-store';
import type { Material, Project, StockMovement, Task } from '@/types';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

const schema = z.object({
  projectId: z.string().min(1, 'Sélectionnez un projet'),
  progressPercent: z.coerce.number().min(0, '0 minimum').max(100, '100 maximum'),
  reportDate: z.string().min(1, 'Date du relevé requise'),
  description: z.string().min(5, 'Décrivez l\'avancement (5 caractères minimum)'),
});

interface ReportDraft { projectId: string; taskIds: string[]; progressPercent: number; reportDate: string; description: string; photos: string[]; }
const EMPTY: ReportDraft = { projectId: '', taskIds: [], progressPercent: 0, reportDate: '', description: '', photos: [] };

function ReportDialog({ open, onOpenChange, projects, tasks, onSave }: {
  open: boolean; onOpenChange: (o: boolean) => void; projects: Project[]; tasks: Task[];
  onSave: (d: ReportDraft) => Promise<void>;
}) {
  const [draft, setDraft] = useState<ReportDraft>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [photoInput, setPhotoInput] = useState('');

  useEffect(() => { if (open) { setDraft({ ...EMPTY, reportDate: new Date().toISOString().slice(0, 10) }); setErrors({}); setPhotoInput(''); } }, [open]);

  const projectTasks = useMemo(() => tasks.filter(t => t.projectId === draft.projectId), [tasks, draft.projectId]);

  const set = <K extends keyof ReportDraft>(k: K, v: ReportDraft[K]) => { setDraft(d => ({ ...d, [k]: v })); setErrors(e => ({ ...e, [k]: undefined })); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse(draft);
    if (!parsed.success) {
      const mapped: Record<string, string> = {};
      parsed.error.issues.forEach(i => { mapped[String(i.path[0])] = i.message; });
      setErrors(mapped); toast.error('Corrigez les champs signalés'); return;
    }
    setSaving(true);
    try { await onSave(draft); } finally { setSaving(false); }
  };

  const addPhoto = () => {
    const name = photoInput.trim().split(/[\\/]/).pop();
    if (!name) return;
    set('photos', [...draft.photos, name]);
    setPhotoInput('');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Relevé d'avancement</DialogTitle>
          <DialogDescription>Enregistrez l'avancement réel constaté sur chantier.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <FieldGrid>
            <Field label="Projet" required error={errors.projectId}>
              <SelectInput value={draft.projectId} onChange={e => set('projectId', e.target.value)} placeholder="Choisir…"
                options={projects.map(p => ({ value: p.id, label: p.name }))} invalid={!!errors.projectId} />
            </Field>
            <Field label="Date du relevé" required error={errors.reportDate}>
              <TextInput type="date" value={draft.reportDate} onChange={e => set('reportDate', e.target.value)} invalid={!!errors.reportDate} />
            </Field>
          </FieldGrid>
          <Field label="Tâche(s) concernée(s)" hint="Optionnel – tâches du projet sélectionné">
            <div className="max-h-32 overflow-y-auto rounded-xl border border-border bg-muted/20 p-2 space-y-1">
              {projectTasks.length === 0 && <p className="text-[11px] text-muted-foreground px-1">Sélectionnez d'abord un projet.</p>}
              {projectTasks.map(t => {
                const on = draft.taskIds.includes(t.id);
                return (
                  <button type="button" key={t.id}
                    onClick={() => set('taskIds', on ? draft.taskIds.filter(i => i !== t.id) : [...draft.taskIds, t.id])}
                    className={cn('w-full text-left px-2 py-1 rounded-lg text-xs transition-colors truncate', on ? 'bg-primary/10 text-foreground' : 'text-muted-foreground hover:bg-muted/40')}>
                    {on ? '☑' : '☐'} {t.title} ({t.progress}%)
                  </button>
                );
              })}
            </div>
          </Field>
          <FieldGrid>
            <Field label="Avancement réel (%)" required error={errors.progressPercent}>
              <TextInput type="number" min={0} max={100} value={draft.progressPercent} onChange={e => set('progressPercent', Number(e.target.value))} invalid={!!errors.progressPercent} />
            </Field>
          </FieldGrid>
          <Field label="Description" required error={errors.description}>
            <TextArea value={draft.description} onChange={e => set('description', e.target.value)} rows={3} placeholder="Constat, travaux réalisés, incidents…" invalid={!!errors.description} />
          </Field>
          <Field label="Photos / pièces jointes" hint="Saisie simulée – nom de fichier uniquement">
            <div className="flex gap-2">
              <TextInput value={photoInput} onChange={e => setPhotoInput(e.target.value)} placeholder="photo_chantier.jpg" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addPhoto(); } }} />
              <button type="button" onClick={addPhoto} className="h-9 px-3 rounded-xl border border-border text-sm hover:bg-muted/50 flex items-center gap-1 flex-shrink-0"><Camera className="w-3.5 h-3.5" /> Ajouter</button>
            </div>
            {draft.photos.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {draft.photos.map((p, i) => (
                  <span key={i} className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-lg bg-muted/40 border border-border">
                    {p}
                    <button type="button" onClick={() => set('photos', draft.photos.filter((_, idx) => idx !== i))} className="text-muted-foreground hover:text-destructive">×</button>
                  </span>
                ))}
              </div>
            )}
          </Field>
          <FormActions onCancel={() => onOpenChange(false)} submitting={saving} submitLabel="Enregistrer le relevé" />
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ReportDetailsDialog({ open, report, tasks, materials, movements, history, loading, onOpenChange }: {
  open: boolean;
  report: StoredProgressUpdate | null;
  tasks: Task[];
  materials: Material[];
  movements: StockMovement[];
  history: ProgressHistoryEntry[];
  loading: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const linkedTasks = report ? tasks.filter(t => (report.taskIds ?? []).includes(t.id)) : [];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Détail du relevé d’avancement</DialogTitle>
          <DialogDescription>Tâches, matériaux consommés et historique du relevé.</DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-12 glass-card animate-pulse" />)}</div>
        ) : report ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-muted/20 border border-border/50 p-3 space-y-1 text-xs">
              <p><span className="text-muted-foreground">Date : </span>{new Date(report.reportDate).toLocaleDateString('fr-FR')}</p>
              <p><span className="text-muted-foreground">Avancement : </span>{report.progressPercent} %</p>
              <p className="text-muted-foreground">{report.description}</p>
            </div>
            <div>
              <h4 className="text-sm font-medium mb-2">Tâches concernées</h4>
              {linkedTasks.length === 0 ? (
                <p className="text-xs text-muted-foreground">Aucune tâche rattachée.</p>
              ) : (
                <ul className="space-y-1">
                  {linkedTasks.map(t => <li key={t.id} className="text-xs flex justify-between gap-2"><span className="truncate">{t.title}</span><span className="text-muted-foreground">{t.progress} %</span></li>)}
                </ul>
              )}
            </div>
            <div>
              <h4 className="text-sm font-medium mb-2">Matériaux consommés</h4>
              {movements.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  {isApiMode()
                    ? 'Matériaux liés indisponibles via l’API (aucun endpoint dédié).'
                    : 'Aucune consommation de matériau liée.'}
                </p>
              ) : (
                <ul className="space-y-1">
                  {movements.map(m => (
                    <li key={m.id} className="text-xs flex justify-between gap-2">
                      <span className="truncate">{materials.find(mat => mat.id === m.materialId)?.name ?? m.materialId}</span>
                      <span className="text-muted-foreground flex-shrink-0">{m.quantity}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h4 className="text-sm font-medium mb-2 flex items-center gap-1.5"><History className="w-3.5 h-3.5" /> Historique</h4>
              {history.length === 0 ? (
                <p className="text-xs text-muted-foreground">Aucun événement enregistré.</p>
              ) : (
                <ol className="relative border-l border-border ml-1.5 space-y-3">
                  {[...history].reverse().map(h => (
                    <li key={h.id} className="ml-4">
                      <span className="absolute -left-[5px] mt-1 w-2.5 h-2.5 rounded-full bg-primary" />
                      <p className="text-xs">{h.summary}</p>
                      <p className="text-[10px] text-muted-foreground">{new Date(h.at).toLocaleString('fr-FR')}</p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export default function Progress() {
  // API mode: identity comes from the authenticated store, never from the
  // demo localStorage catalogue (opaque ids must not be mixed with u1/e1/p1).
  const user = useAuthStore(s => s.user);
  const canManageLocked = !!user && ['SUPER_ADMIN', 'DIRECTOR', 'PROJECT_MANAGER'].includes(user.role);
  // Backend progress writes require tasks.update; demo keeps its historical
  // projects.update gate so no simulated workflow is altered.
  const managePermission = isApiMode() ? 'tasks.update' : 'projects.update';
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [reports, setReports] = useState<StoredProgressUpdate[]>([]);
  const [stats, setStats] = useState<Awaited<ReturnType<typeof progressService.getStats>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<StoredProgressUpdate | null>(null);
  const [detailReport, setDetailReport] = useState<StoredProgressUpdate | null>(null);
  const [detailMovements, setDetailMovements] = useState<StockMovement[]>([]);
  const [detailHistory, setDetailHistory] = useState<ProgressHistoryEntry[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [projs, tks, reps, mats, progressStats] = await Promise.all([
        projectsService.getAll().catch(() => [] as Project[]),
        planningService.getAll().catch(() => [] as Task[]),
        progressService.listProgress().catch(() => [] as StoredProgressUpdate[]),
        // The facade reads real /materials/all in API mode and localStorage in demo.
        materialsService.getAll().catch(() => [] as Material[]),
        progressService.getStats().catch(() => ({ total: 0, validated: 0, pending: 0, averageProgress: 0 })),
      ]);
      setProjects(projs); setTasks(tks); setReports(reps); setMaterials(mats); setStats(progressStats);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Chargement des relevés impossible');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void load(); }, []);

  const projName = (id?: string) => projects.find(p => p.id === id)?.name ?? '—';

  // planned = average task progress of a project; real = latest report or project.progress
  const compareData = useMemo(() => projects.map(p => {
    const pt = tasks.filter(t => t.projectId === p.id);
    const planned = pt.length ? Math.round(pt.reduce((s, t) => s + t.progress, 0) / pt.length) : p.progress;
    const lastReport = reports.filter(r => r.projectId === p.id).sort((a, b) => new Date(b.reportDate).getTime() - new Date(a.reportDate).getTime())[0];
    const real = lastReport ? lastReport.progressPercent : p.progress;
    return { name: p.name.slice(0, 14), planned, real };
  }), [projects, tasks, reports]);

  const delayedProjects = compareData.filter(d => d.planned - d.real >= 8).length;
  const validatedCount = reports.filter(r => r.validated).length;
  const avgProgress = projects.length ? Math.round(projects.reduce((s, p) => s + p.progress, 0) / projects.length) : 0;

  const trendData = useMemo(() => {
    const byDate = new Map<string, { total: number; n: number }>();
    reports.forEach(r => {
      // API dates are ISO timestamps, demo dates are YYYY-MM-DD: bucket by day.
      const day = r.reportDate.slice(0, 10);
      const cur = byDate.get(day) ?? { total: 0, n: 0 };
      cur.total += r.progressPercent; cur.n += 1;
      byDate.set(day, cur);
    });
    return [...byDate.entries()]
      .sort(([a], [b]) => new Date(a).getTime() - new Date(b).getTime())
      .map(([date, v]) => ({ date: new Date(date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }), avg: Math.round(v.total / v.n) }));
  }, [reports]);

  const saveReport = async (d: ReportDraft) => {
    try {
      await progressService.createProgress({
        projectId: d.projectId,
        taskIds: d.taskIds,
        reportedById: user?.id ?? 'system',
        progressPercent: d.progressPercent,
        description: d.description,
        photos: d.photos,
        reportDate: d.reportDate,
        validated: false,
      });
      toast.success('Relevé enregistré');
      setDialogOpen(false);
      load();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Enregistrement impossible');
    }
  };

  const validate = async (r: StoredProgressUpdate) => {
    try {
      await progressService.validateProgress(r.id);
      toast.success('Relevé validé');
      load();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Validation impossible');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await progressService.deleteProgress(deleteTarget.id);
      toast.success('Relevé supprimé');
      setDeleteTarget(null);
      load();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Suppression impossible');
    }
  };

  const openDetails = async (r: StoredProgressUpdate) => {
    setDetailReport(r);
    setDetailLoading(true);
    try {
      const [movements, history] = await Promise.all([
        progressService.getProgressMaterials(r.id),
        progressService.getProgressHistory(r.id),
      ]);
      setDetailMovements(movements);
      setDetailHistory(history);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Détail du relevé indisponible');
    } finally {
      setDetailLoading(false);
    }
  };

  const dialogTasks = tasks;

  return (
    <DashboardLayout>
      <PageHeader
        title="Avancement des projets"
        subtitle="Relevés d'avancement réel, écarts prévu/réel et tendances"
        icon={<TrendingUp className="w-5 h-5" />}
        actions={
          <Can permission={managePermission} disabledHint="Saisie réservée aux responsables projet">
            <button onClick={() => setDialogOpen(true)} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">
              <Plus className="w-4 h-4" /> Nouveau relevé
            </button>
          </Can>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Avancement moyen" value={`${avgProgress}%`} icon={<TrendingUp className="w-5 h-5" />} color="primary" />
        <StatCard title="Projets en retard" value={delayedProjects} icon={<AlertTriangle className="w-5 h-5" />} color="red" />
        <StatCard title="Relevés enregistrés" value={stats?.total ?? reports.length} icon={<Building2 className="w-5 h-5" />} color="blue" />
        <StatCard title="Relevés validés" value={stats?.validated ?? validatedCount} icon={<CheckCircle className="w-5 h-5" />} color="primary" />
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        <div className="glass-card p-5">
          <h3 className="font-semibold text-sm mb-4">Écart prévu / réel par projet</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={compareData} margin={{ left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,30%,18%)" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 9, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} domain={[0, 100]} />
              <Tooltip contentStyle={{ background: 'hsl(220,40%,10%)', border: '1px solid hsl(220,30%,18%)', borderRadius: 12, fontSize: 11 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="planned" fill="hsl(210,79%,51%)" radius={[4, 4, 0, 0]} name="Prévu %" />
              <Bar dataKey="real" fill="hsl(122,39%,49%)" radius={[4, 4, 0, 0]} name="Réel %" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="glass-card p-5">
          <h3 className="font-semibold text-sm mb-4">Courbe d'avancement dans le temps</h3>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={trendData} margin={{ left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,30%,18%)" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 9, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} domain={[0, 100]} />
              <Tooltip contentStyle={{ background: 'hsl(220,40%,10%)', border: '1px solid hsl(220,30%,18%)', borderRadius: 12, fontSize: 11 }} />
              <Line type="monotone" dataKey="avg" stroke="hsl(122,39%,49%)" strokeWidth={2} name="Avancement moyen %" dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="glass-card p-5">
        <h3 className="font-semibold text-sm mb-4">Derniers relevés</h3>
        {loading ? (
          <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-16 glass-card animate-pulse" />)}</div>
        ) : error ? (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            <p>{error}</p>
            <button onClick={load} className="mt-2 text-xs underline">Réessayer</button>
          </div>
        ) : reports.length === 0 ? (
          <EmptyState icon={<TrendingUp className="w-8 h-8" />} title="Aucun relevé" description="Enregistrez un premier relevé d'avancement." />
        ) : (
          <div className="space-y-2">
            {reports.slice(0, 8).map(r => {
              const delay = compareData.find(c => c.name === projName(r.projectId).slice(0, 14));
              const isLate = r.description.toLowerCase().includes('retard') || (delay && delay.planned - delay.real >= 8);
              const locked = r.validated && !canManageLocked && user?.id !== r.validatedById;
              return (
                <div key={r.id} className="flex items-center gap-3 p-3 rounded-xl bg-muted/20 border border-border/50">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium truncate">{projName(r.projectId)}</span>
                      <span className="text-xs text-muted-foreground">{new Date(r.reportDate).toLocaleDateString('fr-FR')}</span>
                      {isLate && <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-destructive/10 text-destructive">Retard détecté</span>}
                      {locked && <span title="Relevé validé – modification réservée à un responsable" className="text-muted-foreground"><Lock className="w-3 h-3" /></span>}
                    </div>
                    <p className="text-xs text-muted-foreground truncate mt-0.5">{r.description}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="w-24"><div className="h-1.5 bg-muted rounded-full overflow-hidden"><div className="h-full bg-primary rounded-full" style={{ width: `${r.progressPercent}%` }} /></div></div>
                      <span className="text-[10px] text-muted-foreground">{r.progressPercent}%</span>
                      {r.photos.length > 0 && <span className="text-[10px] text-muted-foreground flex items-center gap-0.5"><Camera className="w-3 h-3" /> {r.photos.length}</span>}
                      <StatusBadge status={r.validated ? 'resolved' : 'open'} label={r.validated ? 'Validé' : 'À valider'} size="sm" />
                    </div>
                  </div>
                  <button onClick={() => openDetails(r)} className="p-1.5 rounded hover:bg-muted/50 text-muted-foreground" title="Détail, matériaux et historique"><History className="w-3.5 h-3.5" /></button>
                  {!r.validated && (
                    <Can permission={managePermission} disabledHint="Validation réservée">
                      <button onClick={() => validate(r)} className="px-2 py-1 rounded bg-green-500/10 text-green-400 text-xs hover:bg-green-500/20 flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5" /> Valider</button>
                    </Can>
                  )}
                  {!locked && (
                    <Can permission={managePermission} fallback={null}>
                      <button onClick={() => setDeleteTarget(r)} className="p-1.5 rounded hover:bg-destructive/10 text-destructive" title="Supprimer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </Can>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ReportDialog open={dialogOpen} onOpenChange={setDialogOpen} projects={projects} tasks={dialogTasks} onSave={saveReport} />

      <ReportDetailsDialog open={!!detailReport} onOpenChange={o => !o && setDetailReport(null)}
        report={detailReport} tasks={tasks} materials={materials} movements={detailMovements}
        history={detailHistory} loading={detailLoading} />

      <ConfirmDialog open={!!deleteTarget} onOpenChange={o => !o && setDeleteTarget(null)}
        title="Supprimer le relevé" description={`Supprimer le relevé d'avancement de ${projName(deleteTarget?.projectId)} ?`}
        confirmLabel="Supprimer" variant="destructive" onConfirm={handleDelete} />
    </DashboardLayout>
  );
}
