import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ShieldCheck, MapPin, User as UserIcon, CheckCircle, Clock, XCircle, AlertTriangle,
  Plus, Trash2, Bell, FileText, History, Pencil,
} from 'lucide-react';
import { z } from 'zod';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { StatusBadge } from '@/components/common/StatusBadge';
import { PageSkeleton } from '@/components/common/LoadingSkeleton';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Can } from '@/components/common/PermissionGate';
import { Field, FieldGrid, FormActions, SelectInput, TextArea, TextInput } from '@/components/common/FormFields';
import { MapView } from '@/components/common/MapView';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { incidentsService, type IncidentTransition, type IncidentOverdueAlert } from '@/services/incidents.service';
import { projectsService } from '@/services/projects.service';
import { employeesService } from '@/services/employees.service';
import { usersService } from '@/services/users.service';
import { usersMockService } from '@/services/mock/users.mock-service';
import { notificationsService } from '@/services/notifications.service';
import { currentUserId } from '@/services/mock/current-user';
import { isApiMode } from '@/lib/auth-config';
import type { Incident, IncidentStatus, IncidentCategory, Project, Employee, CorrectiveAction, User } from '@/types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const CATEGORY_LABELS: Record<IncidentCategory, string> = {
  safety: 'Sécurité', equipment: 'Équipement', human: 'Humain', environmental: 'Environnemental', material: 'Matériau',
};
const STATUS_LABELS: Record<IncidentStatus, string> = {
  open: 'Ouvert', investigating: 'Investigation', resolved: 'Résolu', closed: 'Clôturé',
};
const NEXT_STATUSES: Record<IncidentStatus, IncidentStatus[]> = {
  open: ['investigating'],
  investigating: ['open', 'resolved'],
  resolved: ['investigating', 'closed'],
  closed: ['resolved'],
};

const actionSchema = z.object({
  description: z.string().min(4, 'Description trop courte'),
  assignedToId: z.string().min(1, 'Assigné requis'),
  dueDate: z.string().min(1, 'Échéance requise'),
});

export default function IncidentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const userId = currentUserId();
  const [incident, setIncident] = useState<Incident | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [actors, setActors] = useState<User[]>([]);
  const [actorNames, setActorNames] = useState<Record<string, string>>({});
  const [overdue, setOverdue] = useState<IncidentOverdueAlert[]>([]);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [transitions, setTransitions] = useState<IncidentTransition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [actionDialog, setActionDialog] = useState(false);
  const [editingAction, setEditingAction] = useState<CorrectiveAction | null>(null);
  const [actionDraft, setActionDraft] = useState({ description: '', assignedToId: userId, dueDate: '', status: 'pending' as CorrectiveAction['status'] });
  const [actionErrors, setActionErrors] = useState<Record<string, string>>({});
  const [attachOpen, setAttachOpen] = useState(false);
  const [attachName, setAttachName] = useState('');

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const inc = await incidentsService.getById(id);
      setIncident(inc);
      if (inc) {
        const [c, t, ps, es, alerts] = await Promise.all([
          incidentsService.getCoords(id),
          incidentsService.listTransitions(id),
          projectsService.getAll(),
          employeesService.getAll(),
          incidentsService.getOverdueAlerts(),
        ]);
        setCoords(c);
        setTransitions(t);
        setProject(ps.find(p => p.id === inc.projectId) ?? null);
        setEmployees(es);
        setOverdue(alerts.filter(a => a.incidentId === id));
        setActors(isApiMode()
          ? (await usersService.list({ pageSize: 100, status: 'active' })).data
          : usersMockService.peekAll().filter(u => u.status === 'active'));
        const actorIds = Array.from(new Set([
          inc.reportedById,
          ...inc.correctiveActions.map(a => a.assignedToId),
          ...t.map(tr => tr.byId),
        ])).filter(Boolean);
        const resolved = await Promise.all(actorIds.map(async actorId => {
          const actor = await incidentsService.getActorById(actorId);
          return [actorId, actor ? `${actor.firstName} ${actor.lastName}` : ''] as const;
        }));
        setActorNames(Object.fromEntries(resolved.filter(([, name]) => name)));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Chargement de l’incident impossible');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const nameOf = (actorId: string) => {
    if (actorNames[actorId]) return actorNames[actorId];
    const employee = employees.find(e => e.id === actorId);
    return employee ? `${employee.firstName} ${employee.lastName}` : '—';
  };

  const changeStatus = async (to: IncidentStatus) => {
    if (!incident) return;
    try {
      await incidentsService.changeStatus(incident.id, to, userId);
      toast.success('Statut mis à jour');
      load();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Changement de statut impossible');
    }
  };

  const saveAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incident) return;
    const parsed = actionSchema.safeParse(actionDraft);
    const mapped: Record<string, string> = {};
    if (!parsed.success) parsed.error.issues.forEach(i => { mapped[String(i.path[0])] = i.message; });
    if (Object.keys(mapped).length) { setActionErrors(mapped); return; }

    try {
      if (editingAction) {
        await incidentsService.updateCorrectiveAction(incident.id, editingAction.id, {
          description: actionDraft.description, assignedToId: actionDraft.assignedToId, dueDate: actionDraft.dueDate, status: actionDraft.status,
          completedAt: actionDraft.status === 'completed' ? (editingAction.completedAt ?? new Date().toISOString()) : undefined,
        });
        toast.success('Action mise à jour');
      } else {
        await incidentsService.addCorrectiveAction(incident.id, {
          description: actionDraft.description, assignedToId: actionDraft.assignedToId, dueDate: actionDraft.dueDate, status: 'pending',
        });
        toast.success('Action ajoutée');
      }
      setActionDialog(false);
      load();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Enregistrement de l’action impossible');
    }
  };

  const openAddAction = () => {
    setEditingAction(null);
    setActionDraft({ description: '', assignedToId: userId, dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10), status: 'pending' });
    setActionErrors({});
    setActionDialog(true);
  };

  const openEditAction = async (a: CorrectiveAction) => {
    const actor = await incidentsService.getActorById(a.assignedToId);
    setEditingAction(a);
    setActionDraft({
      description: a.description,
      assignedToId: actor?.id ?? userId,
      dueDate: a.dueDate,
      status: a.status,
    });
    setActionErrors({});
    setActionDialog(true);
  };

  const toggleActionDone = async (a: CorrectiveAction) => {
    if (!incident) return;
    const next = a.status === 'completed' ? 'in_progress' : 'completed';
    try {
      await incidentsService.updateCorrectiveAction(incident.id, a.id, {
        status: next, completedAt: next === 'completed' ? new Date().toISOString() : undefined,
      });
      load();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Mise à jour de l’action impossible');
    }
  };

  const removeAction = async (a: CorrectiveAction) => {
    if (!incident) return;
    try {
      await incidentsService.deleteCorrectiveAction(incident.id, a.id);
      toast.success('Action supprimée');
      load();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Suppression de l’action impossible');
    }
  };

  const attachReport = async () => {
    if (!incident) return;
    const name = attachName.trim() || `rapport_${incident.reference}.pdf`;
    try {
      await incidentsService.update(incident.id, { photos: [...incident.photos, name] });
      toast.success('Rapport joint');
      setAttachOpen(false);
      setAttachName('');
      load();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Ajout du rapport impossible');
    }
  };

  const notify = async () => {
    if (!incident || !project) return;
    try {
      const manager = await incidentsService.getActorById(project.projectManagerId);
      await notificationsService.push({
        title: `Incident ${incident.reference}`,
        message: `${incident.title} – ${STATUS_LABELS[incident.status]} sur ${project.name}`,
        category: 'incident',
        priority: incident.severity === 'critical' || incident.severity === 'high' ? 'urgent' : 'high',
        userId: manager?.id ?? project.projectManagerId,
        link: `/incidents/${incident.id}`,
      });
      toast.success('Chef de projet notifié');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Notification impossible');
    }
  };

  const handleDelete = async () => {
    if (!incident) return;
    try {
      await incidentsService.delete(incident.id);
      toast.success('Incident supprimé');
      navigate('/incidents');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Suppression impossible');
    }
  };

  if (loading) return <DashboardLayout><PageSkeleton /></DashboardLayout>;
  if (error) {
    return (
      <DashboardLayout>
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <p>{error}</p>
          <button onClick={load} className="mt-2 underline underline-offset-2">Réessayer</button>
        </div>
      </DashboardLayout>
    );
  }
  if (!incident) return <DashboardLayout><div className="text-muted-foreground">Incident introuvable</div></DashboardLayout>;

  const reporterName = nameOf(incident.reportedById);
  const allActionsDone = incident.correctiveActions.every(a => a.status === 'completed');
  const severityColor: Record<string, string> = {
    low: 'bg-muted/50 text-muted-foreground', medium: 'bg-yellow-500/10 text-yellow-400',
    high: 'bg-orange-500/10 text-orange-400', critical: 'bg-destructive/10 text-destructive',
  };
  const actionIcon: Record<CorrectiveAction['status'], React.ReactNode> = {
    completed: <CheckCircle className="w-3.5 h-3.5 text-green-400" />,
    in_progress: <Clock className="w-3.5 h-3.5 text-yellow-400" />,
    pending: <XCircle className="w-3.5 h-3.5 text-muted-foreground" />,
  };

  return (
    <DashboardLayout>
      <Link to="/incidents" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4">
        <ArrowLeft className="w-4 h-4" /> Retour aux incidents
      </Link>

      {overdue.length > 0 && (
        <div className="mb-4 rounded-xl border border-orange-500/30 bg-orange-500/5 p-3 text-xs text-orange-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">{overdue.length} action(s) corrective(s) en retard sur cet incident.</p>
            <p className="text-orange-200/80">
              {overdue.map(a => a.description).join(' · ')}
            </p>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-5">
          <div className="glass-card p-6">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-start gap-3">
                <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0', severityColor[incident.severity])}>
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-xs text-muted-foreground">{incident.reference}</span>
                    <StatusBadge status={incident.severity} />
                    <StatusBadge status={incident.status} />
                  </div>
                  <h1 className="text-xl font-bold">{incident.title}</h1>
                  <p className="text-sm text-muted-foreground mt-1">{CATEGORY_LABELS[incident.category]}</p>
                </div>
              </div>
              <Can permission="incidents.delete">
                <button onClick={() => setDeleteOpen(true)} className="p-2 rounded-xl hover:bg-destructive/10 text-destructive" title="Supprimer"><Trash2 className="w-4 h-4" /></button>
              </Can>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">{incident.description}</p>
          </div>

          <Can permission="incidents.update" disabledHint="Droit insuffisant pour changer le statut">
            <div className="glass-card p-5">
              <h3 className="font-semibold text-sm mb-3">Transition de statut</h3>
              <div className="flex items-center gap-2 flex-wrap">
                {NEXT_STATUSES[incident.status].length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucune transition supplémentaire disponible.</p>
                ) : NEXT_STATUSES[incident.status].map(next => {
                  const blocked = next === 'resolved' && !allActionsDone;
                  return (
                    <button key={next} onClick={() => changeStatus(next)} disabled={blocked}
                      title={blocked ? 'Toutes les actions correctives doivent être terminées' : undefined}
                      className="px-3 h-9 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed">
                      Passer à « {STATUS_LABELS[next]} »
                    </button>
                  );
                })}
              </div>
              {!allActionsDone && NEXT_STATUSES[incident.status].includes('resolved') && (
                <p className="mt-2 text-[11px] text-amber-400">Toutes les actions correctives doivent être terminées avant de résoudre l’incident.</p>
              )}
            </div>
          </Can>

          <div className="glass-card p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-sm">Actions correctives ({incident.correctiveActions.length})</h3>
              <Can permission="incidents.update">
                <button onClick={openAddAction} className="flex items-center gap-1 text-xs text-primary hover:underline"><Plus className="w-3.5 h-3.5" /> Ajouter</button>
              </Can>
            </div>
            <div className="space-y-3">
              {incident.correctiveActions.map(action => (
                <div key={action.id} className="flex items-start gap-3 p-3 rounded-xl bg-muted/20">
                  <button onClick={() => toggleActionDone(action)} className="mt-0.5 flex-shrink-0" title="Basculer terminé">{actionIcon[action.status]}</button>
                  <div className="flex-1 min-w-0">
                    <p className={cn('text-sm font-medium', action.status === 'completed' && 'line-through text-muted-foreground')}>{action.description}</p>
                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                      <span>Assigné : {nameOf(action.assignedToId)}</span>
                      <span>Échéance : {new Date(action.dueDate).toLocaleDateString('fr-FR')}</span>
                      {action.completedAt && <span className="text-green-400">Complété : {new Date(action.completedAt).toLocaleDateString('fr-FR')}</span>}
                    </div>
                  </div>
                  <StatusBadge status={action.status === 'completed' ? 'resolved' : action.status === 'in_progress' ? 'investigating' : 'open'} size="sm" />
                  <Can permission="incidents.update">
                    <div className="flex gap-1">
                      <button onClick={() => openEditAction(action)} className="p-1.5 rounded hover:bg-muted/50 text-muted-foreground"><Pencil className="w-3.5 h-3.5" /></button>
                      <button onClick={() => removeAction(action)} className="p-1.5 rounded hover:bg-destructive/10 text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </Can>
                </div>
              ))}
              {incident.correctiveActions.length === 0 && <p className="text-sm text-muted-foreground">Aucune action corrective définie.</p>}
            </div>
          </div>

          <div className="glass-card p-5">
            <h3 className="font-semibold text-sm mb-3 flex items-center gap-2"><History className="w-4 h-4" /> Historique des statuts</h3>
            {transitions.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun changement enregistré.</p>
            ) : (
              <ol className="relative border-l border-border ml-2 space-y-4">
                {[...transitions].reverse().map((t, i) => (
                  <li key={i} className="ml-4">
                    <span className="absolute -left-[5px] mt-1.5 w-2.5 h-2.5 rounded-full bg-primary" />
                    <p className="text-sm font-medium">{t.from ? `${STATUS_LABELS[t.from as IncidentStatus]} → ` : ''}{STATUS_LABELS[t.to as IncidentStatus]}</p>
                    <p className="text-xs text-muted-foreground">{new Date(t.at).toLocaleString('fr-FR')} · {nameOf(t.byId)}{t.note ? ` · ${t.note}` : ''}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="glass-card p-5 space-y-3">
            <h3 className="font-semibold text-sm">Informations</h3>
            {[
              ['Projet', project?.name ?? '—'],
              ['Lieu', incident.location],
              ['Signalé par', reporterName],
              ['Date', new Date(incident.reportedAt).toLocaleDateString('fr-FR')],
              ['Blessés', String(incident.injuryCount)],
              ['Dommages estimés', incident.damageEstimate ? `${incident.damageEstimate.toLocaleString('fr-FR')} DT` : '—'],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between text-sm">
                <span className="text-muted-foreground">{k}</span>
                <span className="font-medium text-right">{v}</span>
              </div>
            ))}
          </div>

          <div className="glass-card p-5">
            <h3 className="font-semibold text-sm mb-3 flex items-center gap-2"><MapPin className="w-4 h-4" /> Localisation</h3>
            {coords ? (
              <MapView
                points={[{ id: incident.id, name: incident.title, latitude: coords.latitude, longitude: coords.longitude, subtitle: incident.location, tone: 'destructive' }]}
                selectedId={incident.id}
                height="260px"
              />
            ) : (
              <p className="text-sm text-muted-foreground">Aucune coordonnée enregistrée pour cet incident.</p>
            )}
          </div>

          <div className="glass-card p-5">
            <h3 className="font-semibold text-sm mb-3 flex items-center gap-2"><FileText className="w-4 h-4" /> Rapports joints</h3>
            {incident.photos.length === 0 ? (
              <p className="text-sm text-muted-foreground mb-2">Aucun rapport.</p>
            ) : (
              <ul className="space-y-1.5 mb-2">
                {incident.photos.map((p, i) => (
                  <li key={i} className="flex items-center gap-2 text-xs text-muted-foreground">
                    <FileText className="w-3.5 h-3.5" /> {p}
                  </li>
                ))}
              </ul>
            )}
            <Can permission="incidents.update">
              <button onClick={() => setAttachOpen(true)} className="flex items-center gap-1 text-xs text-primary hover:underline"><Plus className="w-3.5 h-3.5" /> Joindre un rapport</button>
            </Can>
          </div>

          <div className="glass-card p-5 space-y-2">
            <Can permission={isApiMode() ? 'notifications.manage' : 'incidents.update'}>
              <button onClick={notify} className="w-full flex items-center justify-center gap-2 h-9 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">
                <Bell className="w-4 h-4" /> Notifier le chef de projet
              </button>
            </Can>
            <button onClick={() => project && navigate(`/projects/${project.id}`)} disabled={!project}
              className="w-full flex items-center justify-center gap-2 h-9 rounded-xl border border-border text-sm hover:bg-muted/50 disabled:opacity-50">
              <UserIcon className="w-4 h-4" /> Voir le projet
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog open={deleteOpen} onOpenChange={o => !o && setDeleteOpen(false)} title="Supprimer l’incident"
        description={`Supprimer définitivement l’incident « ${incident.title} » ?`} confirmLabel="Supprimer" variant="destructive" onConfirm={handleDelete} />

      <Dialog open={actionDialog} onOpenChange={setActionDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingAction ? 'Modifier l’action corrective' : 'Nouvelle action corrective'}</DialogTitle>
            <DialogDescription>Décrivez l’action, son responsable et son échéance.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveAction} className="space-y-4">
            <Field label="Description" required error={actionErrors.description}>
              <TextArea rows={2} value={actionDraft.description} onChange={e => setActionDraft(d => ({ ...d, description: e.target.value }))} invalid={!!actionErrors.description} />
            </Field>
            <FieldGrid>
              <Field label="Assigné à" required error={actionErrors.assignedToId}>
                <SelectInput value={actionDraft.assignedToId} onChange={e => setActionDraft(d => ({ ...d, assignedToId: e.target.value }))} placeholder="Choisir…"
                  options={actors.map(actor => ({ value: actor.id, label: `${actor.firstName} ${actor.lastName}` }))} invalid={!!actionErrors.assignedToId} />
              </Field>
              <Field label="Échéance" required error={actionErrors.dueDate}>
                <TextInput type="date" value={actionDraft.dueDate} onChange={e => setActionDraft(d => ({ ...d, dueDate: e.target.value }))} invalid={!!actionErrors.dueDate} />
              </Field>
            </FieldGrid>
            {editingAction && (
              <Field label="Statut">
                <SelectInput value={actionDraft.status} onChange={e => setActionDraft(d => ({ ...d, status: e.target.value as CorrectiveAction['status'] }))}
                  options={[{ value: 'pending', label: 'À faire' }, { value: 'in_progress', label: 'En cours' }, { value: 'completed', label: 'Terminée' }]} />
              </Field>
            )}
            <FormActions onCancel={() => setActionDialog(false)} submitLabel={editingAction ? 'Enregistrer' : 'Ajouter'} />
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={attachOpen} onOpenChange={setAttachOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Joindre un rapport</DialogTitle>
            <DialogDescription>Le nom du fichier est simulé (aucun téléversement réel dans la démo).</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); attachReport(); }} className="space-y-4">
            <Field label="Nom du fichier" hint="Ex. rapport_incarceration_2026.pdf">
              <TextInput value={attachName} onChange={e => setAttachName(e.target.value)} placeholder="rapport.pdf" />
            </Field>
            <FormActions onCancel={() => setAttachOpen(false)} submitLabel="Joindre" />
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
