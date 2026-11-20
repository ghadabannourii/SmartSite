import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Building2, MapPin, Calendar, Users, ArrowLeft, TrendingUp, Activity, Trash2, Save, Plus, Loader2, History, ShieldAlert } from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { StatusBadge } from '@/components/common/StatusBadge';
import { PageSkeleton } from '@/components/common/LoadingSkeleton';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { MapView } from '@/components/common/MapView';
import { Field, SelectInput, TextInput } from '@/components/common/FormFields';
import { Can } from '@/components/common/PermissionGate';
import { projectsMockService, type ProjectHistoryEntry } from '@/services/mock/projects.mock-service';
import { planningMockService } from '@/services/mock/planning.mock-service';
import { incidentsMockService } from '@/services/mock/incidents.mock-service';
import { clientsMockService } from '@/services/mock/clients.mock-service';
import { employeesMockService } from '@/services/mock/employees.mock-service';
import { usersMockService } from '@/services/mock/users.mock-service';
import type { Client, Employee, Project, ProjectStatus, Task, TaskPriority, Incident } from '@/types';
import { toast } from 'sonner';

const STATUS_OPTIONS: Array<{ value: ProjectStatus; label: string }> = [
  { value: 'planning', label: 'En préparation' },
  { value: 'active', label: 'Actif' },
  { value: 'on-track', label: 'Dans les délais' },
  { value: 'at-risk', label: 'À risque' },
  { value: 'delayed', label: 'Retardé' },
  { value: 'completed', label: 'Terminé' },
  { value: 'archived', label: 'Archivé' },
];

const PRIORITY_OPTIONS: Array<{ value: TaskPriority; label: string }> = [
  { value: 'LOW', label: 'Basse' },
  { value: 'MEDIUM', label: 'Moyenne' },
  { value: 'HIGH', label: 'Haute' },
  { value: 'CRITICAL', label: 'Critique' },
];

export default function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [project, setProject] = useState<Project | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [history, setHistory] = useState<ProjectHistoryEntry[]>([]);
  const [tab, setTab] = useState<'overview' | 'planning' | 'incidents' | 'history'>('overview');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<null | 'status' | 'progress' | 'manager' | 'task'>(null);

  const [statusValue, setStatusValue] = useState<ProjectStatus>('planning');
  const [progressValue, setProgressValue] = useState(0);
  const [pmValue, setPmValue] = useState('');
  const [siteValue, setSiteValue] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);

  const [taskForm, setTaskForm] = useState({ title: '', priority: 'MEDIUM' as TaskPriority, dueDate: '', assigneeId: '' });

  const load = () => {
    if (!id) return;
    Promise.all([
      projectsMockService.getById(id),
      planningMockService.getAll(id),
      incidentsMockService.list({ projectId: id }),
      clientsMockService.getAll(),
      employeesMockService.getAll(),
      projectsMockService.getHistory(id),
    ]).then(([p, t, i, clientList, employeeList, projectHistory]) => {
      setProject(p);
      setTasks(t);
      setIncidents(i.data);
      setClients(clientList);
      setEmployees(employeeList);
      setHistory(projectHistory);
      if (p) {
        setStatusValue(p.status);
        setProgressValue(p.progress);
        setPmValue(p.projectManagerId);
        setSiteValue(p.siteManagerId);
      }
      setLoading(false);
    }).catch((error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Chargement du projet impossible');
      setLoading(false);
    });
  };

  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const users = useMemo(() => usersMockService.peekAll(), []);
  const managers = useMemo(() => users.filter(u => ['PROJECT_MANAGER', 'DIRECTOR', 'SUPER_ADMIN'].includes(u.role)), [users]);
  const siteBosses = useMemo(() => users.filter(u => u.role === 'SITE_MANAGER'), [users]);

  const patch = async (updates: Partial<Project>, key: typeof saving) => {
    if (!id) return;
    setSaving(key);
    try {
      const updated = await projectsMockService.update(id, updates);
      setProject(updated);
      toast.success('Modifications enregistrées');
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Enregistrement impossible');
    } finally {
      setSaving(null);
    }
  };

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    if (!taskForm.title.trim() || !taskForm.dueDate || !taskForm.assigneeId) {
      toast.error('Titre, échéance et employé affecté requis');
      return;
    }
    setSaving('task');
    try {
      await planningMockService.create({
        title: taskForm.title.trim(),
        description: '',
        projectId: id,
        status: 'TODO',
        priority: taskForm.priority,
        assigneeIds: taskForm.assigneeId ? [taskForm.assigneeId] : [],
        startDate: new Date().toISOString().slice(0, 10),
        dueDate: taskForm.dueDate,
        progress: 0,
        dependencies: [],
        tags: [],
        comments: [],
      });
      setTaskForm({ title: '', priority: 'MEDIUM', dueDate: '', assigneeId: '' });
      const fresh = await planningMockService.getAll(id);
      setTasks(fresh);
      toast.success('Tâche ajoutée');
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Ajout impossible');
    } finally {
      setSaving(null);
    }
  };

  const handleDelete = async () => {
    if (!id) return;
    try {
      await projectsMockService.delete(id, 'Suppression demandée depuis la fiche projet');
      toast.success('Projet masqué et conservé dans l\'historique');
      navigate('/projects');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Suppression impossible');
    }
  };

  if (loading) return <DashboardLayout><PageSkeleton /></DashboardLayout>;
  if (!project) return <DashboardLayout><div className="text-muted-foreground">Projet introuvable</div></DashboardLayout>;

  const client = clients.find(c => c.id === project.clientId);
  const projectManager = users.find(u => u.id === project.projectManagerId);
  const siteManager = users.find(u => u.id === project.siteManagerId);
  const teamMembers = employees.filter(e => project.employeeIds.includes(e.id));
  const budgetPct = project.budget > 0 ? Math.round((project.spent / project.budget) * 100) : 0;
  const doneTasks = tasks.filter(t => t.status === 'DONE').length;

  return (
    <DashboardLayout>
      <div className="flex items-center justify-between gap-4 mb-4">
        <Link to="/projects" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="w-4 h-4" /> Retour aux projets
        </Link>
        <Can permission="projects.delete">
          <button
            onClick={() => setDeleteOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-destructive/10 text-destructive text-sm hover:bg-destructive/20 transition-colors"
          >
            <Trash2 className="w-4 h-4" /> Supprimer
          </button>
        </Can>
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        {([
          ['overview', 'Aperçu'],
          ['planning', 'Planning'],
          ['incidents', 'Incidents'],
          ['history', 'Historique'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 rounded-xl text-sm transition-colors ${tab === key ? 'bg-primary text-primary-foreground' : 'border border-border text-muted-foreground hover:bg-muted/50'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="glass-card p-6 mb-6">
        <div className="flex flex-col lg:flex-row gap-4 lg:items-start lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
              <Building2 className="w-6 h-6 text-primary" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-mono text-muted-foreground">{project.code}</span>
                <StatusBadge status={project.status} />
              </div>
              <h1 className="text-xl font-bold">{project.name}</h1>
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground mt-1">
                <MapPin className="w-3.5 h-3.5" />
                {project.location} — {project.address}
              </div>
              <p className="text-sm text-muted-foreground mt-2 max-w-xl">{project.description}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:w-64">
            <div className="glass-card p-3 text-center">
              <div className="text-xl font-bold">{project.progress}%</div>
              <div className="text-xs text-muted-foreground">Avancement</div>
            </div>
            <div className="glass-card p-3 text-center">
              <div className={`text-xl font-bold ${project.aiRiskScore > 70 ? 'text-destructive' : project.aiRiskScore > 40 ? 'text-orange-400' : 'text-green-400'}`}>{project.aiRiskScore}</div>
              <div className="text-xs text-muted-foreground">Risque IA</div>
            </div>
            <div className="glass-card p-3 text-center">
              <div className="text-xl font-bold">{(project.budget / 1_000_000).toFixed(1)}M</div>
              <div className="text-xs text-muted-foreground">Budget DT</div>
            </div>
            <div className="glass-card p-3 text-center">
              <div className={`text-xl font-bold ${budgetPct > 90 ? 'text-destructive' : budgetPct > 75 ? 'text-orange-400' : ''}`}>{budgetPct}%</div>
              <div className="text-xs text-muted-foreground">Consommé</div>
            </div>
          </div>
        </div>
        <div className="mt-4">
          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${project.progress}%` }} />
          </div>
        </div>
      </div>

      {tab === 'overview' && (<>
      <Can permission="projects.update">
        <div className="grid lg:grid-cols-3 gap-4 mb-6">
          <div className="glass-card p-4 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2"><Activity className="w-4 h-4 text-primary" /> Statut</h3>
            <SelectInput value={statusValue} onChange={e => setStatusValue(e.target.value as ProjectStatus)} options={STATUS_OPTIONS} />
            <button onClick={() => patch({ status: statusValue }, 'status')} disabled={saving === 'status'} className="w-full h-9 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60 flex items-center justify-center gap-2">
              {saving === 'status' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Enregistrer
            </button>
          </div>
          <div className="glass-card p-4 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2"><TrendingUp className="w-4 h-4 text-primary" /> Avancement</h3>
            <Field label="Progression (%)">
              <TextInput type="number" min={0} max={100} value={progressValue} onChange={e => setProgressValue(Math.max(0, Math.min(100, Number(e.target.value))))} />
            </Field>
            <button onClick={() => patch({ progress: progressValue }, 'progress')} disabled={saving === 'progress'} className="w-full h-9 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60 flex items-center justify-center gap-2">
              {saving === 'progress' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Enregistrer
            </button>
          </div>
          <div className="glass-card p-4 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2"><Users className="w-4 h-4 text-primary" /> Encadrement</h3>
            <Field label="Chef de projet">
              <SelectInput value={pmValue} onChange={e => setPmValue(e.target.value)} options={managers.map(u => ({ value: u.id, label: `${u.firstName} ${u.lastName}` }))} />
            </Field>
            <Field label="Chef de chantier">
              <SelectInput value={siteValue} onChange={e => setSiteValue(e.target.value)} options={siteBosses.map(u => ({ value: u.id, label: `${u.firstName} ${u.lastName}` }))} />
            </Field>
            <button onClick={() => patch({ projectManagerId: pmValue, siteManagerId: siteValue }, 'manager')} disabled={saving === 'manager'} className="w-full h-9 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60 flex items-center justify-center gap-2">
              {saving === 'manager' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Enregistrer
            </button>
          </div>
        </div>
      </Can>

      <div className="grid lg:grid-cols-3 gap-4 mb-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="glass-card p-4">
            <h3 className="text-sm font-semibold mb-1">Localisation du chantier</h3>
            <p className="text-xs text-muted-foreground mb-3">{project.address}</p>
            <MapView
              points={[{
                id: project.id,
                name: project.name,
                latitude: project.latitude,
                longitude: project.longitude,
                address: project.address,
                subtitle: project.location,
                meta: [
                  { label: 'Client', value: client?.companyName ?? '—' },
                  { label: 'Budget', value: `${(project.budget / 1_000_000).toFixed(1)} M DT` },
                  { label: 'Avancement', value: `${project.progress}%` },
                ],
              }]}
              height="380px"
              radiusOf={() => 500}
            />
          </div>
        </div>
        <div className="glass-card p-4 space-y-3">
          <h3 className="text-xs uppercase tracking-wide text-muted-foreground">Repères</h3>
          {[
            { label: 'Client', value: client?.companyName ?? '—' },
            { label: 'Chef de projet', value: projectManager ? `${projectManager.firstName} ${projectManager.lastName}` : '—' },
            { label: 'Chef de chantier', value: siteManager ? `${siteManager.firstName} ${siteManager.lastName}` : '—' },
            { label: 'Début', value: new Date(project.startDate).toLocaleDateString('fr-FR') },
            { label: 'Fin prévue', value: new Date(project.expectedEndDate).toLocaleDateString('fr-FR') },
            { label: 'Tâches', value: `${doneTasks}/${tasks.length} terminées` },
            { label: 'Effectif', value: `${teamMembers.length}` },
          ].map(row => (
            <div key={row.label} className="flex items-center justify-between gap-3 text-sm border-b border-border/40 pb-2 last:border-0">
              <span className="text-muted-foreground text-xs">{row.label}</span>
              <span className="font-medium text-right truncate max-w-[60%]">{row.value}</span>
            </div>
          ))}
        </div>
      </div>
      </>)}

      {tab === 'planning' && (
      <div className="glass-card p-5">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h3 className="text-sm font-semibold flex items-center gap-2"><Calendar className="w-4 h-4 text-primary" /> Planning ({tasks.length} tâches)</h3>
          <Can permission="projects.update">
            <form onSubmit={addTask} className="flex flex-wrap items-end gap-2">
              <Field label="Nouvelle tâche" className="min-w-[180px]">
                <TextInput value={taskForm.title} onChange={e => setTaskForm(f => ({ ...f, title: e.target.value }))} placeholder="Coulissement dalle R+9" />
              </Field>
              <Field label="Échéance">
                <TextInput type="date" value={taskForm.dueDate} onChange={e => setTaskForm(f => ({ ...f, dueDate: e.target.value }))} />
              </Field>
              <Field label="Priorité">
                <SelectInput value={taskForm.priority} onChange={e => setTaskForm(f => ({ ...f, priority: e.target.value as TaskPriority }))} options={PRIORITY_OPTIONS} />
              </Field>
              <Field label="Assigné à">
                <SelectInput value={taskForm.assigneeId} placeholder="Aucun" onChange={e => setTaskForm(f => ({ ...f, assigneeId: e.target.value }))} options={teamMembers.map(emp => ({ value: emp.id, label: `${emp.firstName} ${emp.lastName}` }))} />
              </Field>
              <button type="submit" disabled={saving === 'task'} className="h-9 px-3 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60 flex items-center gap-1.5">
                {saving === 'task' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Ajouter
              </button>
            </form>
          </Can>
        </div>
        <div className="space-y-2">
          {tasks.length === 0 ? (
            <div className="text-center text-muted-foreground py-6 text-sm">Aucune tâche planifiée</div>
          ) : tasks.map(task => (
            <div key={task.id} className="glass-card p-4 flex items-center gap-3">
              <div className="w-2 h-2 rounded-full flex-shrink-0 mt-0.5"
                style={{ background: task.status === 'DONE' ? '#22c55e' : task.status === 'IN_PROGRESS' ? '#3b82f6' : task.status === 'BLOCKED' ? '#ef4444' : '#64748b' }}
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium truncate">{task.title}</div>
                <div className="text-xs text-muted-foreground">Échéance : {new Date(task.dueDate).toLocaleDateString('fr-FR')} · {PRIORITY_OPTIONS.find(p => p.value === task.priority)?.label}</div>
              </div>
              <div className="w-16 hidden sm:block">
                <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                  <div className="h-full bg-primary rounded-full" style={{ width: `${task.progress}%` }} />
                </div>
              </div>
              <StatusBadge status={task.status} size="sm" />
            </div>
          ))}
        </div>
      </div>
      )}

      {tab === 'incidents' && (
        <div className="glass-card p-5 space-y-3">
          <h3 className="text-sm font-semibold flex items-center gap-2"><ShieldAlert className="w-4 h-4 text-primary" /> Incidents du chantier ({incidents.length})</h3>
          {incidents.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun incident déclaré sur ce projet.</p>
          ) : incidents.map(incident => (
            <div key={incident.id} className="flex items-center justify-between gap-3 rounded-lg border border-border/60 p-3">
              <div className="min-w-0">
                <p className="text-xs font-mono text-muted-foreground">{incident.reference}</p>
                <p className="text-sm font-medium truncate">{incident.title}</p>
              </div>
              <StatusBadge status={incident.status} size="sm" />
            </div>
          ))}
        </div>
      )}

      {tab === 'history' && (
        <div className="glass-card p-5 space-y-3">
          <h3 className="text-sm font-semibold flex items-center gap-2"><History className="w-4 h-4 text-primary" /> Historique du projet</h3>
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune modification enregistrée.</p>
          ) : history.map(entry => (
            <div key={entry.id} className="flex items-start justify-between gap-3 border-b border-border/40 pb-2 last:border-0">
              <div>
                <p className="text-sm font-medium">{entry.summary}</p>
                <p className="text-xs text-muted-foreground">Par {entry.by} · {new Date(entry.at).toLocaleString('fr-FR')}</p>
              </div>
              <span className="text-[10px] uppercase text-muted-foreground">{entry.action}</span>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={o => !o && setDeleteOpen(false)}
        title="Supprimer le projet"
        description={`Masquer "${project.name}" ? Le projet et son historique resteront conservés et pourront être restaurés depuis la corbeille.`}
        confirmLabel="Supprimer"
        variant="destructive"
        onConfirm={handleDelete}
      />
    </DashboardLayout>
  );
}
