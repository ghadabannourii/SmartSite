import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ShieldCheck, MapPin, User, CheckCircle, Clock, XCircle,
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
import { incidentsMockService, type IncidentTransition } from '@/services/mock/incidents.mock-service';
import { projectsMockService } from '@/services/mock/projects.mock-service';
import { employeesMockService } from '@/services/mock/employees.mock-service';
import { notificationsMockService } from '@/services/mock/notifications.mock-service';
import { auditMockService } from '@/services/mock/audit.mock-service';
import { useAuthStore } from '@/stores/auth-store';
import type { Incident, IncidentStatus, IncidentCategory, Project, Employee, CorrectiveAction } from '@/types';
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
  investigating: ['resolved'],
  resolved: ['closed', 'investigating'],
  closed: [],
};

const actionSchema = z.object({
  description: z.string().min(4, 'Description trop courte'),
  assignedToId: z.string().min(1, 'Assigné requis'),
  dueDate: z.string().min(1, 'Échéance requise'),
});

export default function IncidentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const userId = useAuthStore(s => s.user?.id ?? 'u1');
  const [incident, setIncident] = useState<Incident | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [transitions, setTransitions] = useState<IncidentTransition[]>([]);
  const [loading, setLoading] = useState(true);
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
    const inc = await incidentsMockService.getById(id);
    setIncident(inc);
    if (inc) {
      const [c, t, ps, es] = await Promise.all([
        incidentsMockService.getCoords(id),
        incidentsMockService.listTransitions(id),
        projectsMockService.getAll(),
        employeesMockService.getAll(),
      ]);
      setCoords(c);
      setTransitions(t);
      setProject(ps.find(p => p.id === inc.projectId) ?? null);
      setEmployees(es);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const nameOf = (empId: string) => {
    const e = employees.find(x => x.id === empId);
    return e ? `${e.firstName} ${e.lastName}` : '—';
  };

  const changeStatus = async (to: IncidentStatus) => {
    if (!incident) return;
    await incidentsMockService.changeStatus(incident.id, to, userId);
    await auditMockService.log({
      userId, action: 'UPDATE', module: 'Incidents', resourceId: incident.id, resourceType: 'Incident',
      description: `Incident ${incident.reference} : ${STATUS_LABELS[incident.status]} → ${STATUS_LABELS[to]}`,
      severity: 'info', ipAddress: '192.168.1.30', before: { status: incident.status }, after: { status: to },
    });
    toast.success('Statut mis à jour');
    load();
  };

  const saveAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incident) return;
    const parsed = actionSchema.safeParse(actionDraft);
    const mapped: Record<string, string> = {};
    if (!parsed.success) parsed.error.issues.forEach(i => { mapped[String(i.path[0])] = i.message; });
    if (Object.keys(mapped).length) { setActionErrors(mapped); return; }

    if (editingAction) {
      await incidentsMockService.updateCorrectiveAction(incident.id, editingAction.id, {
        description: actionDraft.description, assignedToId: actionDraft.assignedToId, dueDate: actionDraft.dueDate, status: actionDraft.status,
        completedAt: actionDraft.status === 'completed' ? (editingAction.completedAt ?? new Date().toISOString()) : undefined,
      });
      toast.success('Action mise à jour');
    } else {
      await incidentsMockService.addCorrectiveAction(incident.id, {
        description: actionDraft.description, assignedToId: actionDraft.assignedToId, dueDate: actionDraft.dueDate, status: 'pending',
      });
      toast.success('Action ajoutée');
    }
    await auditMockService.log({
      userId, action: editingAction ? 'UPDATE' : 'CREATE', module: 'Incidents', resourceId: incident.id, resourceType: 'Incident',
      description: `${editingAction ? 'Modification' : 'Ajout'} action corrective sur ${incident.reference}`, severity: 'info', ipAddress: '192.168.1.30',
    });
    setActionDialog(false);
    load();
  };

  const openAddAction = () => {
    setEditingAction(null);
    setActionDraft({ description: '', assignedToId: userId, dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10), status: 'pending' });
    setActionErrors({});
    setActionDialog(true);
  };

  const openEditAction = (a: CorrectiveAction) => {
    setEditingAction(a);
    setActionDraft({ description: a.description, assignedToId: a.assignedToId, dueDate: a.dueDate, status: a.status });
    setActionErrors({});
    setActionDialog(true);
  };

  const toggleActionDone = async (a: CorrectiveAction) => {
    if (!incident) return;
    const next = a.status === 'completed' ? 'in_progress' : 'completed';
    await incidentsMockService.updateCorrectiveAction(incident.id, a.id, {
      status: next, completedAt: next === 'completed' ? new Date().toISOString() : undefined,
    });
    load();
  };

  const removeAction = async (a: CorrectiveAction) => {
    if (!incident) return;
    await incidentsMockService.deleteCorrectiveAction(incident.id, a.id);
    await auditMockService.log({
      userId, action: 'DELETE', module: 'Incidents', resourceId: incident.id, resourceType: 'Incident',
      description: `Suppression action corrective sur ${incident.reference}`, severity: 'warning', ipAddress: '192.168.1.30',
    });
    toast.success('Action supprimée');
    load();
  };

  const attachReport = async () => {
    if (!incident) return;
    const name = attachName.trim() || `rapport_${incident.reference}.pdf`;
    const photos = [...incident.photos, name];
    await incidentsMockService.update(incident.id, { photos });
    await auditMockService.log({
      userId, action: 'UPDATE', module: 'Incidents', resourceId: incident.id, resourceType: 'Incident',
      description: `Rapport joint à ${incident.reference}`, severity: 'info', ipAddress: '192.168.1.30', after: { photos: name },
    });
    toast.success('Rapport joint');
    setAttachOpen(false);
    setAttachName('');
    load();
  };

  const notify = async () => {
    if (!incident || !project) return;
    await notificationsMockService.push({
      title: `Incident ${incident.reference}`,
      message: `${incident.title} – ${STATUS_LABELS[incident.status]} sur ${project.name}`,
      category: 'incident',
      priority: incident.severity === 'critical' || incident.severity === 'high' ? 'urgent' : 'high',
      userId: project.projectManagerId,
      link: `/incidents/${incident.id}`,
    });
    await auditMockService.log({
      userId, action: 'UPDATE', module: 'Incidents', resourceId: incident.id, resourceType: 'Incident',
      description: `Notification envoyée au chef de projet pour ${incident.reference}`, severity: 'info', ipAddress: '192.168.1.30',
    });
    toast.success('Chef de projet notifié');
  };

  const handleDelete = async () => {
    if (!incident) return;
    await incidentsMockService.delete(incident.id);
    await auditMockService.log({
      userId, action: 'DELETE', module: 'Incidents', resourceId: incident.id, resourceType: 'Incident',
      description: `Suppression incident ${incident.reference}`, severity: 'warning', ipAddress: '192.168.1.30',
    });
    toast.success('Incident supprimé');
    navigate('/incidents');
  };

  if (loading) return <DashboardLayout><PageSkeleton /></DashboardLayout>;
  if (!incident) return <DashboardLayout><div className="text-muted-foreground">Incident introuvable</div></DashboardLayout>;

  const reporter = employees.find(u => u.id === incident.reportedById);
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
                  <p className="text-sm text-muted-foreground">Aucune transition disponible (incident clôturé).</p>
                ) : NEXT_STATUSES[incident.status].map(next => (
                  <button key={next} onClick={() => changeStatus(next)}
                    className="px-3 h-9 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">
                    Passer à « {STATUS_LABELS[next]} »
                  </button>
                ))}
              </div>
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
              ['Signalé par', reporter ? `${reporter.firstName} ${reporter.lastName}` : '—'],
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
            <Can permission="incidents.update">
              <button onClick={notify} className="w-full flex items-center justify-center gap-2 h-9 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">
                <Bell className="w-4 h-4" /> Notifier le chef de projet
              </button>
            </Can>
            <button onClick={() => project && navigate(`/projects/${project.id}`)} disabled={!project}
              className="w-full flex items-center justify-center gap-2 h-9 rounded-xl border border-border text-sm hover:bg-muted/50 disabled:opacity-50">
              <User className="w-4 h-4" /> Voir le projet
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
                  options={employees.map(emp => ({ value: emp.id, label: `${emp.firstName} ${emp.lastName}` }))} invalid={!!actionErrors.assignedToId} />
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
