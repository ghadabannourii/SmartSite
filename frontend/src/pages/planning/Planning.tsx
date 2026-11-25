import { useState, useEffect, useMemo } from 'react';
import {
  CalendarDays, Plus, CheckCircle2, Clock, AlertCircle, XCircle, Trash2, Pencil,
  KanbanSquare, ListTodo, GanttChartSquare, ChevronLeft, ChevronRight, Users2,
} from 'lucide-react';
import { z } from 'zod';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SearchFilter } from '@/components/common/SearchFilter';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Can } from '@/components/common/PermissionGate';
import { usePermission } from '@/hooks/usePermission';
import { Field, FieldGrid, FormActions, SelectInput, TextArea, TextInput } from '@/components/common/FormFields';
import { planningService, type StoredTask } from '@/services/planning.service';
import { projectsService } from '@/services/projects.service';
import { employeesService } from '@/services/employees.service';
import type { Task, TaskStatus, TaskPriority, Project, Employee } from '@/types';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

const PRIORITY_COLORS: Record<TaskPriority, string> = {
  LOW: 'border-l-muted-foreground', MEDIUM: 'border-l-yellow-400', HIGH: 'border-l-orange-400', CRITICAL: 'border-l-destructive',
};
const STATUS_COLS: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE'];
const STATUS_LABELS: Record<TaskStatus, string> = { TODO: 'À faire', IN_PROGRESS: 'En cours', REVIEW: 'En revue', DONE: 'Terminé', BLOCKED: 'Bloqué', CANCELLED: 'Annulé' };
const PRIORITY_LABELS: Record<TaskPriority, string> = { LOW: 'Basse', MEDIUM: 'Moyenne', HIGH: 'Haute', CRITICAL: 'Critique' };
const DAY = 86400000;

const taskSchema = z.object({
  title: z.string().min(3, 'Au moins 3 caractères'),
  description: z.string().min(1, 'Description requise'),
  projectId: z.string().min(1, 'Sélectionnez un projet'),
  status: z.enum(['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE', 'BLOCKED', 'CANCELLED']),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  startDate: z.string().min(1, 'Date de début requise'),
  dueDate: z.string().min(1, 'Échéance requise'),
  progress: z.coerce.number().min(0, '0 minimum').max(100, '100 maximum'),
  assigneeIds: z.array(z.string()).min(1, 'Assignez au moins un employé'),
}).superRefine((v, ctx) => {
  if (new Date(v.dueDate) < new Date(v.startDate)) ctx.addIssue({ code: 'custom', path: ['dueDate'], message: 'L\'échéance doit suivre le début' });
});

interface TaskDraft {
  id?: string; title: string; description: string; projectId: string; status: TaskStatus;
  priority: TaskPriority; startDate: string; dueDate: string; progress: number;
  assigneeIds: string[]; dependencies: string[];
}
const EMPTY_TASK: TaskDraft = {
  title: '', description: '', projectId: '', status: 'TODO', priority: 'MEDIUM',
  startDate: '', dueDate: '', progress: 0, assigneeIds: [], dependencies: [],
};

// ─── Task create / edit dialog ────────────────────────────────
function TaskDialog({ open, onOpenChange, initial, projects, employees, projectTasks, onSave, onClose, readOnly = false }: {
  open: boolean; onOpenChange: (o: boolean) => void; initial: TaskDraft;
  projects: Project[]; employees: Employee[]; projectTasks: Task[];
  onSave: (draft: TaskDraft) => Promise<void>; onClose?: () => void; readOnly?: boolean;
}) {
  const [draft, setDraft] = useState<TaskDraft>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (open) { setDraft(initial); setErrors({}); } }, [open, initial]);

  const set = <K extends keyof TaskDraft>(k: K, v: TaskDraft[K]) => { setDraft(d => ({ ...d, [k]: v })); setErrors(e => ({ ...e, [k]: undefined })); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = taskSchema.safeParse(draft);
    if (!parsed.success) {
      const mapped: Record<string, string> = {};
      parsed.error.issues.forEach(i => { mapped[String(i.path[0])] = i.message; });
      setErrors(mapped); toast.error('Corrigez les champs signalés'); return;
    }
    setSaving(true);
    try { await onSave(draft); } finally { setSaving(false); }
  };

  const isEdit = !!draft.id;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Modifier la tâche' : 'Nouvelle tâche'}</DialogTitle>
          <DialogDescription>Planification, affectation et dépendances.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <fieldset disabled={readOnly} className="space-y-4">
          {readOnly && (
            <p className="rounded-xl border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              Lecture seule : votre profil ne dispose pas de « tasks.update ».
            </p>
          )}
          <Field label="Titre" required error={errors.title}>
            <TextInput value={draft.title} onChange={e => set('title', e.target.value)} placeholder="Coulage dalle niveau 9" invalid={!!errors.title} />
          </Field>
          <Field label="Description" required error={errors.description}>
            <TextArea value={draft.description} onChange={e => set('description', e.target.value)} placeholder="Détail des travaux" invalid={!!errors.description} />
          </Field>
          <FieldGrid cols={3}>
            <Field label="Projet" required error={errors.projectId}>
              <SelectInput value={draft.projectId} onChange={e => set('projectId', e.target.value)} placeholder="Choisir…"
                options={projects.map(p => ({ value: p.id, label: p.name }))} invalid={!!errors.projectId} />
            </Field>
            <Field label="Statut" required>
              <SelectInput value={draft.status} onChange={e => set('status', e.target.value as TaskStatus)}
                options={[...STATUS_COLS, 'BLOCKED', 'CANCELLED'].map(s => ({ value: s, label: STATUS_LABELS[s] }))} />
            </Field>
            <Field label="Priorité" required>
              <SelectInput value={draft.priority} onChange={e => set('priority', e.target.value as TaskPriority)}
                options={(Object.keys(PRIORITY_LABELS) as TaskPriority[]).map(p => ({ value: p, label: PRIORITY_LABELS[p] }))} />
            </Field>
          </FieldGrid>
          <FieldGrid cols={3}>
            <Field label="Date de début" required error={errors.startDate}>
              <TextInput type="date" value={draft.startDate} onChange={e => set('startDate', e.target.value)} invalid={!!errors.startDate} />
            </Field>
            <Field label="Échéance" required error={errors.dueDate}>
              <TextInput type="date" value={draft.dueDate} onChange={e => set('dueDate', e.target.value)} invalid={!!errors.dueDate} />
            </Field>
            <Field label="Avancement (%)">
              <TextInput type="number" min={0} max={100} value={draft.progress} onChange={e => set('progress', Number(e.target.value))} />
            </Field>
          </FieldGrid>

          <Field label="Assigné à" required error={errors.assigneeIds}>
            <div className="max-h-36 overflow-y-auto rounded-xl border border-border bg-muted/20 p-2 grid grid-cols-2 sm:grid-cols-3 gap-1">
              {employees.map(emp => {
                const on = draft.assigneeIds.includes(emp.id);
                return (
                  <button type="button" key={emp.id}
                    onClick={() => set('assigneeIds', on ? draft.assigneeIds.filter(i => i !== emp.id) : [...draft.assigneeIds, emp.id])}
                    className={cn('text-left px-2 py-1.5 rounded-lg text-xs border transition-colors truncate',
                      on ? 'border-primary/40 bg-primary/10 text-foreground' : 'border-transparent text-muted-foreground hover:bg-muted/40')}>
                    {emp.firstName} {emp.lastName}
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Dépendances" hint="Tâches à terminer avant celle-ci (même projet)">
            <div className="max-h-32 overflow-y-auto rounded-xl border border-border bg-muted/20 p-2 space-y-1">
              {projectTasks.filter(t => t.id !== draft.id).length === 0 && <p className="text-[11px] text-muted-foreground px-1">Aucune autre tâche dans ce projet.</p>}
              {projectTasks.filter(t => t.id !== draft.id).map(t => {
                const on = draft.dependencies.includes(t.id);
                return (
                  <button type="button" key={t.id}
                    onClick={() => set('dependencies', on ? draft.dependencies.filter(i => i !== t.id) : [...draft.dependencies, t.id])}
                    className={cn('w-full text-left px-2 py-1 rounded-lg text-xs transition-colors truncate',
                      on ? 'bg-primary/10 text-foreground' : 'text-muted-foreground hover:bg-muted/40')}>
                    {on ? '☑' : '☐'} {t.title}
                  </button>
                );
              })}
            </div>
          </Field>

          {readOnly ? (
            <div className="flex justify-end">
              <button type="button" onClick={() => { onOpenChange(false); onClose?.(); }} className="px-4 py-2 rounded-xl border border-border text-sm hover:bg-muted/50">Fermer</button>
            </div>
          ) : (
            <FormActions onCancel={() => { onOpenChange(false); onClose?.(); }} submitting={saving} submitLabel={isEdit ? 'Enregistrer' : 'Créer la tâche'} />
          )}
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Kanban card ──────────────────────────────────────────────
function KanbanCard({ task, employees, onOpen, onDragStart, onMove, canUpdate = false }: {
  task: Task; employees: Employee[]; onOpen: (t: Task) => void;
  onDragStart: (id: string) => void; onMove: (task: Task, dir: -1 | 1) => void; canUpdate?: boolean;
}) {
  const assignees = employees.filter(e => task.assigneeIds.includes(e.id));
  const isOverdue = (task as StoredTask).isLate === true ||
    (task.status !== 'DONE' && task.status !== 'CANCELLED' && new Date(task.dueDate) < new Date());
  const idx = STATUS_COLS.indexOf(task.status);

  return (
    <div
      draggable={canUpdate}
      onDragStart={e => { if (!canUpdate) return; e.dataTransfer.setData('text/plain', task.id); e.dataTransfer.effectAllowed = 'move'; onDragStart(task.id); }}
      className={cn('glass-card p-3.5 border-l-2 cursor-grab active:cursor-grabbing hover:shadow-md transition-all', PRIORITY_COLORS[task.priority])}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <button onClick={() => onOpen(task)} className="text-sm font-medium leading-tight flex-1 text-left hover:underline">{task.title}</button>
        <span className={cn('text-[9px] px-1.5 py-0.5 rounded-full border flex-shrink-0', task.priority === 'CRITICAL' ? 'bg-destructive/10 text-destructive border-destructive/20' : task.priority === 'HIGH' ? 'bg-orange-500/10 text-orange-400 border-orange-500/20' : task.priority === 'MEDIUM' ? 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20' : 'bg-muted/50 text-muted-foreground border-border')}>
          {PRIORITY_LABELS[task.priority]}
        </span>
      </div>
      <div className={cn('flex items-center gap-1 text-[10px] mb-2', isOverdue ? 'text-destructive' : 'text-muted-foreground')}>
        <Clock className="w-3 h-3" />{isOverdue ? '⚠ ' : ''}Échéance : {new Date(task.dueDate).toLocaleDateString('fr-FR')}
      </div>
      {task.progress > 0 && (
        <div className="mb-2">
          <div className="h-1 bg-muted rounded-full overflow-hidden"><div className="h-full bg-primary rounded-full" style={{ width: `${task.progress}%` }} /></div>
          <p className="text-[9px] text-muted-foreground mt-0.5">{task.progress}%</p>
        </div>
      )}
      <div className="flex items-center justify-between">
        <div className="flex -space-x-1">
          {assignees.slice(0, 3).map(a => (
            <div key={a.id} className="w-5 h-5 rounded-full bg-muted border border-card flex items-center justify-center text-[8px] font-bold" title={`${a.firstName} ${a.lastName}`}>
              {a.firstName[0]}{a.lastName[0]}
            </div>
          ))}
        </div>
        <Can permission="tasks.update" fallback={null}>
          <div className="flex items-center gap-0.5">
            <button onClick={() => onMove(task, -1)} disabled={idx <= 0} title="Déplacer vers la gauche"
              className="p-1 rounded hover:bg-muted/50 text-muted-foreground disabled:opacity-30"><ChevronLeft className="w-3.5 h-3.5" /></button>
            <button onClick={() => onMove(task, 1)} disabled={idx >= STATUS_COLS.length - 1} title="Déplacer vers la droite"
              className="p-1 rounded hover:bg-muted/50 text-muted-foreground disabled:opacity-30"><ChevronRight className="w-3.5 h-3.5" /></button>
          </div>
        </Can>
      </div>
    </div>
  );
}

// ─── Calendar month view ──────────────────────────────────────
function CalendarView({ tasks, onOpen }: { tasks: Task[]; onOpen: (t: Task) => void }) {
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = new Date(year, month, 1);
  const startWeekday = (first.getDay() + 6) % 7; // Monday-first
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: startWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const today = new Date(); today.setHours(0, 0, 0, 0);

  const tasksOn = (day: number) => {
    const d = new Date(year, month, day); d.setHours(0, 0, 0, 0);
    return tasks.filter(t => {
      const s = new Date(t.startDate); s.setHours(0, 0, 0, 0);
      const e = new Date(t.dueDate); e.setHours(0, 0, 0, 0);
      return d >= s && d <= e;
    });
  };

  return (
    <div className="glass-card p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold capitalize">{cursor.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</h3>
        <div className="flex gap-1">
          <button onClick={() => setCursor(c => new Date(c.getFullYear(), c.getMonth() - 1, 1))} className="p-1.5 rounded-lg hover:bg-muted/50 text-muted-foreground"><ChevronLeft className="w-4 h-4" /></button>
          <button onClick={() => { const d = new Date(); d.setDate(1); setCursor(d); }} className="px-2 text-xs rounded-lg hover:bg-muted/50 text-muted-foreground">Aujourd'hui</button>
          <button onClick={() => setCursor(c => new Date(c.getFullYear(), c.getMonth() + 1, 1))} className="p-1.5 rounded-lg hover:bg-muted/50 text-muted-foreground"><ChevronRight className="w-4 h-4" /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 mb-1">
        {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map(w => <div key={w} className="text-center text-[10px] uppercase tracking-wide text-muted-foreground py-1">{w}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((day, i) => {
          if (!day) return <div key={i} className="min-h-[80px] rounded-lg bg-muted/10" />;
          const isToday = today.getFullYear() === year && today.getMonth() === month && today.getDate() === day;
          const dayTasks = tasksOn(day);
          return (
            <div key={i} className={cn('min-h-[80px] rounded-lg border p-1 space-y-0.5 overflow-hidden', isToday ? 'border-primary/50 bg-primary/5' : 'border-border/50 bg-muted/10')}>
              <div className={cn('text-[10px] font-medium mb-0.5', isToday && 'text-primary')}>{day}</div>
              {dayTasks.slice(0, 3).map(t => (
                <button key={t.id} onClick={() => onOpen(t)}
                  className={cn('block w-full text-left truncate text-[9px] px-1 py-0.5 rounded border-l-2', PRIORITY_COLORS[t.priority], 'bg-background/60 hover:bg-background')}>
                  {t.title}
                </button>
              ))}
              {dayTasks.length > 3 && <span className="text-[9px] text-muted-foreground">+{dayTasks.length - 3}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Simplified Gantt ─────────────────────────────────────────
function GanttView({ tasks, projects, onOpen }: { tasks: Task[]; projects: Project[]; onOpen: (t: Task) => void }) {
  const rows = tasks.filter(t => t.startDate && t.dueDate);
  const min = rows.length ? new Date(Math.min(...rows.map(t => new Date(t.startDate).getTime()))) : new Date();
  const max = rows.length ? new Date(Math.max(...rows.map(t => new Date(t.dueDate).getTime()))) : new Date();
  const range = Math.max(1, max.getTime() - min.getTime());
  const weeks = Math.max(1, Math.ceil(range / (7 * DAY)));
  const pct = (d: Date) => ((d.getTime() - min.getTime()) / range) * 100;
  const name = (id: string) => projects.find(p => p.id === id)?.name.split('–')[0].trim() ?? id;

  return (
    <div className="glass-card p-4 overflow-x-auto">
      <div className="flex items-center justify-between mb-3 min-w-[640px]">
        <h3 className="text-sm font-semibold">Diagramme de Gantt</h3>
        <span className="text-[11px] text-muted-foreground">{weeks} semaines · {name(rows[0]?.projectId ?? '')}</span>
      </div>
      <div className="min-w-[640px]">
        <div className="flex text-[9px] text-muted-foreground mb-1">
          <div className="w-40 flex-shrink-0" />
          <div className="flex-1 relative h-4 border-b border-border">
            {Array.from({ length: Math.min(weeks, 26) }).map((_, i) => {
              const d = new Date(min.getTime() + i * 7 * DAY);
              return <span key={i} className="absolute -translate-x-1/2" style={{ left: `${(i / weeks) * 100}%` }}>S{i + 1}</span>;
            })}
          </div>
        </div>
        <div className="space-y-1">
          {rows.map(t => {
            const start = pct(new Date(t.startDate));
            const end = pct(new Date(t.dueDate));
            const dur = Math.max(1, end - start);
            const predEnds = t.dependencies
              .map(dep => rows.find(r => r.id === dep))
              .filter(Boolean)
              .map(r => pct(new Date(r!.dueDate)));
            const maxPredEnd = predEnds.length ? Math.max(...predEnds) : null;
            const over = t.status !== 'DONE' && new Date(t.dueDate) < new Date();
            return (
              <div key={t.id} className="flex items-center text-xs">
                <button onClick={() => onOpen(t)} className="w-40 flex-shrink-0 truncate text-left hover:text-primary" title={t.title}>{t.title}</button>
                <div className="flex-1 relative h-6 rounded bg-muted/20">
                  {maxPredEnd !== null && maxPredEnd < start && (
                    <div className="absolute top-1/2 border-t border-dashed border-muted-foreground/50" style={{ left: `${maxPredEnd}%`, width: `${start - maxPredEnd}%` }} />
                  )}
                  <button onClick={() => onOpen(t)}
                    className={cn('absolute top-1 h-4 rounded flex items-center px-1 text-[9px] text-white overflow-hidden', over ? 'bg-destructive' : 'bg-primary')}
                    style={{ left: `${start}%`, width: `${dur}%` }} title={`${new Date(t.startDate).toLocaleDateString('fr-FR')} → ${new Date(t.dueDate).toLocaleDateString('fr-FR')}`}>
                    {t.progress}%
                  </button>
                </div>
              </div>
            );
          })}
          {rows.length === 0 && <p className="text-sm text-muted-foreground">Aucune tâche datée à afficher.</p>}
        </div>
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────
export default function Planning() {
  const canCreate = usePermission('tasks.create');
  const canUpdate = usePermission('tasks.update');
  const canDelete = usePermission('tasks.delete');
  const [tasks, setTasks] = useState<StoredTask[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [stats, setStats] = useState({ total: 0, todo: 0, inProgress: 0, done: 0, blocked: 0, overdue: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [hoverCol, setHoverCol] = useState<TaskStatus | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draft, setDraft] = useState<TaskDraft>(EMPTY_TASK);
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);

  const load = async () => {
    setLoading(true);
    // A denied or failing secondary lookup must not discard real tasks.
    // Every widget falls back independently, and `finally` always ends loading.
    const [result, s, projs, emps] = await Promise.all([
      planningService.getAll().catch(() => [] as StoredTask[]),
      planningService.getStats().catch(() => ({
        total: 0, todo: 0, inProgress: 0, done: 0, blocked: 0, overdue: 0, late: 0,
      })),
      projectsService.getAll().catch(() => [] as Project[]),
      employeesService.getAll().catch(() => [] as Employee[]),
    ]);
    setTasks(result); setStats(s); setProjects(projs); setEmployees(emps);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const empName = (id: string) => { const e = employees.find(x => x.id === id); return e ? `${e.firstName} ${e.lastName}` : id; };
  const projName = (id?: string) => projects.find(p => p.id === id)?.name ?? '—';

  const filtered = useMemo(() => tasks.filter(t => {
    if (search && !t.title.toLowerCase().includes(search.toLowerCase()) && !t.description.toLowerCase().includes(search.toLowerCase())) return false;
    if (projectFilter && t.projectId !== projectFilter) return false;
    if (priorityFilter && t.priority !== priorityFilter) return false;
    if (statusFilter && t.status !== statusFilter) return false;
    if (assigneeFilter && !t.assigneeIds.includes(assigneeFilter)) return false;
    return true;
  }), [tasks, search, projectFilter, priorityFilter, statusFilter, assigneeFilter]);

  const extraStats = useMemo(() => {
    const now = new Date();
    const weekAhead = new Date(now.getTime() + 7 * DAY);
    const overdue = filtered.filter(t => t.status !== 'DONE' && t.status !== 'CANCELLED' && new Date(t.dueDate) < now).length;
    const thisWeek = filtered.filter(t => t.status !== 'DONE' && new Date(t.dueDate) >= now && new Date(t.dueDate) <= weekAhead).length;
    const loadMap = new Map<string, number>();
    filtered.filter(t => t.status === 'IN_PROGRESS' || t.status === 'TODO' || t.status === 'REVIEW')
      .forEach(t => t.assigneeIds.forEach(a => loadMap.set(a, (loadMap.get(a) ?? 0) + 1)));
    const load = [...loadMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    return { overdue, thisWeek, load };
  }, [filtered]);

  const openNew = () => {
    if (!canCreate) { toast.error('Création de tâches non autorisée'); return; }
    setDraft({ ...EMPTY_TASK, projectId: projectFilter || '' });
    setDialogOpen(true);
  };
  const openEdit = (t: Task) => {
    setDraft({
      id: t.id, title: t.title, description: t.description, projectId: t.projectId, status: t.status,
      priority: t.priority, startDate: t.startDate.slice(0, 10), dueDate: t.dueDate.slice(0, 10),
      progress: t.progress, assigneeIds: [...t.assigneeIds], dependencies: [...t.dependencies],
    });
    setDialogOpen(true);
  };

  const saveTask = async (d: TaskDraft) => {
    if (d.id ? !canUpdate : !canCreate) {
      toast.error('Droit insuffisant pour enregistrer cette tâche');
      return;
    }
    const payload = {
      title: d.title, description: d.description, projectId: d.projectId, status: d.status,
      priority: d.priority, startDate: d.startDate, dueDate: d.dueDate, progress: d.progress,
      assigneeIds: d.assigneeIds, dependencies: d.dependencies,
    };
    try {
      if (d.id) {
        await planningService.update(d.id, payload);
        toast.success('Tâche mise à jour');
      } else {
        await planningService.create({
          ...payload, teamId: undefined, parentTaskId: undefined, tags: [], comments: [],
        });
        toast.success('Tâche créée');
      }
      setDialogOpen(false);
      load();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Enregistrement impossible');
    }
  };

  const moveTask = async (task: Task, to: TaskStatus) => {
    if (task.status === to) return;
    if (!canUpdate) { toast.error('Droit insuffisant pour modifier le statut'); return; }
    try {
      const saved = await planningService.transition(task.id, to);
      toast.success(`« ${task.title} » → ${STATUS_LABELS[to]}${saved.status === 'DONE' ? ' (100%)' : ''}`);
      load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Changement de statut impossible');
    }
  };

  const reopenTask = async (task: Task) => {
    if (!canUpdate) { toast.error('Droit insuffisant pour rouvrir une tâche'); return; }
    try {
      await planningService.reopen(task.id);
      toast.success(`Tâche « ${task.title} » rouverte`);
      load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Réouverture impossible');
    }
  };

  const onDropCol = (status: TaskStatus) => (e: React.DragEvent) => {
    e.preventDefault();
    setHoverCol(null);
    const id = e.dataTransfer.getData('text/plain') || draggingId;
    const task = tasks.find(t => t.id === id);
    setDraggingId(null);
    if (task) moveTask(task, status);
  };

  const onMoveByArrow = (task: Task, dir: -1 | 1) => {
    const idx = STATUS_COLS.indexOf(task.status);
    const next = STATUS_COLS[idx + dir];
    if (next) moveTask(task, next);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (!canDelete) { toast.error('Suppression de tâche non autorisée'); return; }
    try {
      await planningService.delete(deleteTarget.id);
      toast.success('Tâche supprimée');
      setDeleteTarget(null);
      load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Suppression impossible');
    }
  };

  return (
    <DashboardLayout>
      <PageHeader
        title="Planning & Tâches"
        subtitle={`${stats.total} tâches au total`}
        icon={<CalendarDays className="w-5 h-5" />}
        actions={
          <Can permission="tasks.create" disabledHint="Création de tâches non autorisée">
            <button onClick={openNew} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">
              <Plus className="w-4 h-4" /> Nouvelle tâche
            </button>
          </Can>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 mb-6">
        <StatCard title="Total" value={stats.total} icon={<CalendarDays className="w-4 h-4" />} color="primary" />
        <StatCard title="À faire" value={stats.todo} icon={<Clock className="w-4 h-4" />} color="blue" />
        <StatCard title="En cours" value={stats.inProgress} icon={<AlertCircle className="w-4 h-4" />} color="orange" />
        <StatCard title="Terminées" value={stats.done} icon={<CheckCircle2 className="w-4 h-4" />} color="primary" />
        <StatCard title="Cette semaine" value={extraStats.thisWeek} icon={<CalendarDays className="w-4 h-4" />} color="purple" />
        <StatCard title="En retard" value={extraStats.overdue} icon={<AlertCircle className="w-4 h-4" />} color="red" />
      </div>

      <div className="mb-5">
        <SearchFilter value={search} onChange={setSearch} placeholder="Rechercher une tâche..."
          filters={[
            { key: 'project', label: 'Projet', value: projectFilter, onChange: setProjectFilter, options: projects.map(p => ({ value: p.id, label: p.name })) },
            { key: 'assignee', label: 'Assigné', value: assigneeFilter, onChange: setAssigneeFilter, options: employees.map(e => ({ value: e.id, label: `${e.firstName} ${e.lastName}` })) },
            { key: 'status', label: 'Statut', value: statusFilter, onChange: setStatusFilter, options: STATUS_COLS.map(s => ({ value: s, label: STATUS_LABELS[s] })) },
            { key: 'priority', label: 'Priorité', value: priorityFilter, onChange: setPriorityFilter, options: (Object.keys(PRIORITY_LABELS) as TaskPriority[]).map(p => ({ value: p, label: PRIORITY_LABELS[p] })) },
          ]}
        />
      </div>

      <Tabs defaultValue="kanban">
        <TabsList className="glass-card p-1 mb-5">
          <TabsTrigger value="kanban" className="text-xs"><KanbanSquare className="w-3.5 h-3.5 mr-1" />Kanban</TabsTrigger>
          <TabsTrigger value="calendar" className="text-xs"><CalendarDays className="w-3.5 h-3.5 mr-1" />Calendrier</TabsTrigger>
          <TabsTrigger value="gantt" className="text-xs"><GanttChartSquare className="w-3.5 h-3.5 mr-1" />Gantt</TabsTrigger>
          <TabsTrigger value="list" className="text-xs"><ListTodo className="w-3.5 h-3.5 mr-1" />Liste</TabsTrigger>
        </TabsList>

        <TabsContent value="kanban">
          {loading ? <div className="grid grid-cols-4 gap-4">{STATUS_COLS.map(s => <div key={s} className="h-64 glass-card animate-pulse" />)}</div> : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 overflow-x-auto">
              {extraStats.load.length > 0 && (
                <div className="col-span-full glass-card p-3 mb-1 order-last">
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-2 flex items-center gap-1.5"><Users2 className="w-3.5 h-3.5" /> Charge par membre (tâches actives)</p>
                  <div className="flex flex-wrap gap-2">
                    {extraStats.load.map(([empId, count]) => (
                      <span key={empId} className="text-xs px-2 py-1 rounded-lg bg-muted/40 border border-border">{empName(empId)} · {count}</span>
                    ))}
                  </div>
                </div>
              )}
              {STATUS_COLS.map(status => {
                const colTasks = filtered.filter(t => t.status === status);
                return (
                  <div key={status} className="min-w-0">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{STATUS_LABELS[status]}</span>
                      <span className="text-xs bg-muted/50 px-1.5 py-0.5 rounded-full">{colTasks.length}</span>
                    </div>
                    <div
                      onDragOver={e => { e.preventDefault(); setHoverCol(status); }}
                      onDragLeave={() => setHoverCol(c => (c === status ? null : c))}
                      onDrop={onDropCol(status)}
                      className={cn('space-y-2 min-h-[120px] rounded-xl p-1 transition-colors border border-dashed',
                        hoverCol === status ? 'border-primary/60 bg-primary/5' : 'border-transparent')}
                    >
                      {colTasks.map(task => (
                        <KanbanCard key={task.id} task={task} employees={employees} onOpen={openEdit}
                          onDragStart={setDraggingId} onMove={onMoveByArrow} canUpdate={canUpdate} />
                      ))}
                      {colTasks.length === 0 && <div className="text-xs text-muted-foreground text-center py-6">Glissez une tâche ici</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="calendar">
          {loading ? <div className="h-96 glass-card animate-pulse" /> : <CalendarView tasks={filtered} onOpen={openEdit} />}
        </TabsContent>

        <TabsContent value="gantt">
          {loading ? <div className="h-96 glass-card animate-pulse" /> : <GanttView tasks={filtered} projects={projects} onOpen={openEdit} />}
        </TabsContent>

        <TabsContent value="list">
          <div className="space-y-2">
            {filtered.map(task => {
              const isOverdue = task.isLate === true ||
                (task.status !== 'DONE' && task.status !== 'CANCELLED' && new Date(task.dueDate) < new Date());
              return (
                <div key={task.id} className={cn('glass-card p-4 flex items-center gap-3 border-l-2', PRIORITY_COLORS[task.priority])}>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <button onClick={() => openEdit(task)} className="text-sm font-medium truncate hover:underline">{task.title}</button>
                      {isOverdue && <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-destructive/10 text-destructive">En retard</span>}
                    </div>
                    <p className="text-xs text-muted-foreground">{projName(task.projectId)} · Échéance : {new Date(task.dueDate).toLocaleDateString('fr-FR')} · {task.assigneeIds.length} assigné(s)</p>
                  </div>
                  <div className="hidden sm:flex items-center gap-2 flex-shrink-0">
                    <div className="w-20"><div className="h-1.5 bg-muted rounded-full overflow-hidden"><div className="h-full bg-primary rounded-full" style={{ width: `${task.progress}%` }} /></div></div>
                    <StatusBadge status={task.status} size="sm" />
                    <Can permission="tasks.update" fallback={null}>
                      {task.status === 'DONE' && (
                        <button onClick={() => reopenTask(task)} className="px-2 py-1.5 rounded-lg bg-amber-500/10 text-amber-400 text-[11px] hover:bg-amber-500/20" title="Rouvrir la tâche">Rouvrir</button>
                      )}
                      <button onClick={() => openEdit(task)} className="p-1.5 rounded hover:bg-muted/50 text-muted-foreground" title="Modifier"><Pencil className="w-3.5 h-3.5" /></button>
                    </Can>
                    <Can permission="tasks.delete" fallback={null}>
                      <button onClick={() => setDeleteTarget(task)} className="p-1.5 rounded hover:bg-destructive/10 text-destructive" title="Supprimer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </Can>
                  </div>
                </div>
              );
            })}
            {filtered.length === 0 && !loading && <EmptyState icon={<CalendarDays className="w-8 h-8" />} title="Aucune tâche" description="Aucune tâche ne correspond aux filtres." />}
          </div>
        </TabsContent>
      </Tabs>

      <TaskDialog open={dialogOpen} onOpenChange={setDialogOpen} initial={draft}
        projects={projects} employees={employees} projectTasks={tasks.filter(t => t.projectId === draft.projectId)}
        onSave={saveTask} readOnly={!!draft.id && !canUpdate} />

      <ConfirmDialog open={!!deleteTarget} onOpenChange={o => !o && setDeleteTarget(null)}
        title="Supprimer la tâche" description={`Supprimer « ${deleteTarget?.title} » ? Cette action est définitive.`}
        confirmLabel="Supprimer" variant="destructive" onConfirm={handleDelete} />
    </DashboardLayout>
  );
}
