// ============================================================
// SmartSite AI – Project / construction site form
// Used by /projects/new and /projects/:id/edit.
// ============================================================
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';
import { ArrowLeft, MapPin, Loader2, Building2 } from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { Field, FieldGrid, FormActions, SelectInput, TextArea, TextInput } from '@/components/common/FormFields';
import { MapView } from '@/components/common/MapView';
import { projectsService, type ProjectPriority } from '@/services/projects.service';
import { clientsService } from '@/services/clients.service';
import { employeesService } from '@/services/employees.service';
import { usersService } from '@/services/users.service';
import type { Client, Employee, Project, ProjectStatus, Team, User } from '@/types';
import { cn } from '@/lib/utils';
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

const schema = z.object({
  name: z.string().min(3, 'Au moins 3 caractères'),
  code: z.string().refine(v => v.trim() === '' || v.trim().length >= 3, 'Code requis (ex. PRJ-2026-009)'),
  description: z.string().min(10, 'Décrivez le projet (10 caractères minimum)'),
  clientId: z.string().min(1, 'Sélectionnez un client'),
  priority: z.enum(['low', 'medium', 'high', 'critical']),
  projectManagerId: z.string().min(1, 'Sélectionnez un chef de projet'),
  siteManagerId: z.string().min(1, 'Sélectionnez un chef de chantier'),
  status: z.enum(['planning', 'active', 'on-track', 'at-risk', 'delayed', 'completed', 'archived']),
  location: z.string().min(2, 'Ville ou zone requise'),
  address: z.string().min(5, 'Adresse complète requise'),
  startDate: z.string().min(1, 'Date de départ requise'),
  expectedEndDate: z.string().min(1, 'Date de fin requise'),
  budget: z.coerce.number().positive('Budget supérieur à 0 requis'),
  spent: z.coerce.number().min(0, 'Le engagé ne peut pas être négatif'),
  progress: z.coerce.number().min(0, '0 minimum').max(100, '100 maximum'),
}).superRefine((values, ctx) => {
  if (new Date(values.expectedEndDate) <= new Date(values.startDate)) {
    ctx.addIssue({ code: 'custom', path: ['expectedEndDate'], message: 'La date de fin doit suivre la date de départ' });
  }
  if (values.spent > values.budget) {
    ctx.addIssue({ code: 'custom', path: ['spent'], message: 'Le engagé dépasse le budget' });
  }
});

type FormValues = Pick<
  Project,
  'name' | 'code' | 'description' | 'clientId' | 'projectManagerId' | 'siteManagerId' | 'status' | 'location' | 'address' | 'budget' | 'spent' | 'progress'
> & { startDate: string; expectedEndDate: string; priority: ProjectPriority };

type FieldErrors = Partial<Record<keyof FormValues | 'latitude', string>>;

const EMPTY: FormValues = {
  name: '', code: '', description: '', clientId: '', priority: 'medium', projectManagerId: '', siteManagerId: '',
  status: 'planning', location: '', address: '', startDate: '', expectedEndDate: '',
  budget: 0, spent: 0, progress: 0,
};

const PRIORITY_OPTIONS: Array<{ value: ProjectPriority; label: string }> = [
  { value: 'low', label: 'Basse' },
  { value: 'medium', label: 'Moyenne' },
  { value: 'high', label: 'Haute' },
  { value: 'critical', label: 'Critique' },
];

export default function ProjectForm() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);

  const [form, setForm] = useState<FormValues>(EMPTY);
  const [coordinates, setCoordinates] = useState<{ latitude?: number; longitude?: number }>({});
  const [errors, setErrors] = useState<FieldErrors>({});
  const [clients, setClients] = useState<Client[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [employeeIds, setEmployeeIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      clientsService.getAll(),
      employeesService.getAll(),
      employeesService.listTeams(),
      usersService.list({ pageSize: 100 }),
    ]).then(([cList, eList, tList, uList]) => {
      setClients(cList);
      setEmployees(eList);
      setTeams(tList);
      setUsers(uList.data.filter(u => ['PROJECT_MANAGER', 'SITE_MANAGER', 'DIRECTOR', 'SUPER_ADMIN'].includes(u.role)));
      setLoading(false);
    }).catch(() => {
      toast.error('Chargement du formulaire impossible');
      setLoading(false);
    });
    if (!id) return;
    projectsService.getById(id).then(project => {
      if (!project) {
        toast.error('Projet introuvable');
        navigate('/projects', { replace: true });
        return;
      }
      setForm({
        name: project.name,
        code: project.code,
        description: project.description,
        clientId: project.clientId,
        priority: (project as Project & { priority?: ProjectPriority }).priority ?? 'medium',
        projectManagerId: project.projectManagerId,
        siteManagerId: project.siteManagerId,
        status: project.status,
        location: project.location,
        address: project.address,
        startDate: project.startDate.slice(0, 10),
        expectedEndDate: project.expectedEndDate.slice(0, 10),
        budget: project.budget,
        spent: project.spent,
        progress: project.progress,
      });
      setCoordinates({ latitude: project.latitude, longitude: project.longitude });
      setTeamIds(project.teamIds);
      setEmployeeIds(project.employeeIds);
    });
  }, [id, navigate]);

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setForm(f => ({ ...f, [key]: value }));
    setErrors(e => ({ ...e, [key]: undefined }));
  };

  const managers = useMemo(() => users.filter(u => u.role === 'PROJECT_MANAGER' || u.role === 'DIRECTOR' || u.role === 'SUPER_ADMIN'), [users]);
  const siteBosses = useMemo(() => users.filter(u => u.role === 'SITE_MANAGER'), [users]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      const mapped: FieldErrors = {};
      parsed.error.issues.forEach(issue => { mapped[issue.path[0] as keyof FormValues] = issue.message; });
      setErrors(mapped);
      toast.error('Corrigez les champs signalés');
      return;
    }
    if (isEdit && !form.code.trim()) {
      setErrors({ code: 'Le code est requis lors de la modification' });
      toast.error('Corrigez le code du projet');
      return;
    }
    if (typeof coordinates.latitude !== 'number' || !Number.isFinite(coordinates.latitude) ||
        typeof coordinates.longitude !== 'number' || !Number.isFinite(coordinates.longitude)) {
      setErrors({ latitude: 'Positionnez le chantier sur la carte' });
      toast.error('Positionnement manquant');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        location: form.location.trim(),
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
        teamIds,
        employeeIds,
      };
      if (isEdit && id) {
        await projectsService.update(id, payload);
        toast.success('Projet mis à jour');
        navigate(`/projects/${id}`);
      } else {
        const created = await projectsService.create({
          ...payload,
          documents: [],
          aiRiskScore: 30,
          actualEndDate: undefined,
        });
        toast.success('Projet créé');
        navigate(`/projects/${created.id}`);
      }
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Enregistrement impossible');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-[60vh] gap-2 text-muted-foreground text-sm">
          <Loader2 className="w-4 h-4 animate-spin" /> Chargement du formulaire…
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <PageHeader
        title={isEdit ? `Modifier ${form.code}` : 'Nouveau projet'}
        subtitle={isEdit ? form.name : 'Créer un chantier et le positionner sur la carte'}
        icon={<Building2 className="w-5 h-5" />}
        actions={
          <button onClick={() => navigate(-1)} className="flex items-center gap-2 px-3 py-2 rounded-xl border border-border text-sm hover:bg-muted/50">
            <ArrowLeft className="w-4 h-4" /> Retour
          </button>
        }
      />

      <form onSubmit={submit} className="grid xl:grid-cols-[1fr_420px] gap-5 items-start">
        <div className="space-y-5">
          <section className="rounded-xl border border-border bg-card/40 p-4 space-y-4">
            <h2 className="text-sm font-semibold">Identification</h2>
            <FieldGrid>
              <Field label="Nom du projet" required error={errors.name}>
                <TextInput value={form.name} onChange={e => set('name', e.target.value)} placeholder="Résidence Les Pins" invalid={!!errors.name} />
              </Field>
              <Field label="Code" required={isEdit} error={errors.code} hint={isEdit ? 'Référence existante du projet' : 'Généré automatiquement si vide'}>
                <TextInput value={form.code} onChange={e => set('code', e.target.value.toUpperCase())} placeholder="PRJ-2026-009" invalid={!!errors.code} />
              </Field>
            </FieldGrid>
            <Field label="Description" required error={errors.description}>
              <TextArea value={form.description} onChange={e => set('description', e.target.value)} placeholder="Programme, surfaces, lots…" invalid={!!errors.description} />
            </Field>
            <FieldGrid cols={3}>
              <Field label="Statut" required>
                <SelectInput value={form.status} onChange={e => set('status', e.target.value as ProjectStatus)} options={STATUS_OPTIONS.map(s => ({ value: s.value, label: s.label }))} />
              </Field>
              <Field label="Client" required error={errors.clientId}>
                <SelectInput
                  value={form.clientId}
                  onChange={e => set('clientId', e.target.value)}
                  placeholder="Choisir…"
                  options={clients.map(c => ({ value: c.id, label: c.companyName }))}
                  invalid={!!errors.clientId}
                />
              </Field>
              <Field label="Priorité" required error={errors.priority}>
                <SelectInput
                  value={form.priority}
                  onChange={e => set('priority', e.target.value as ProjectPriority)}
                  options={PRIORITY_OPTIONS}
                  invalid={!!errors.priority}
                />
              </Field>
              <Field label="Progression (%)" error={errors.progress}>
                <TextInput type="number" min={0} max={100} value={form.progress} onChange={e => set('progress', Number(e.target.value))} invalid={!!errors.progress} />
              </Field>
            </FieldGrid>
          </section>

          <section className="rounded-xl border border-border bg-card/40 p-4 space-y-4">
            <h2 className="text-sm font-semibold">Localisation</h2>
            <FieldGrid>
              <Field label="Ville / zone" required error={errors.location}>
                <TextInput value={form.location} onChange={e => set('location', e.target.value)} placeholder="La Marsa, Tunis" invalid={!!errors.location} />
              </Field>
              <Field label="Adresse" required error={errors.address}>
                <TextInput value={form.address} onChange={e => set('address', e.target.value)} placeholder="Rue de la Forêt" invalid={!!errors.address} />
              </Field>
            </FieldGrid>
            <FieldGrid>
              <Field label="Latitude" required error={errors.latitude}>
                <TextInput
                  type="number" step="0.0001"
                  value={coordinates.latitude ?? ''}
                  onChange={e => setCoordinates(c => ({ ...c, latitude: Number(e.target.value) }))}
                  invalid={!!errors.latitude}
                />
              </Field>
              <Field label="Longitude" required>
                <TextInput
                  type="number" step="0.0001"
                  value={coordinates.longitude ?? ''}
                  onChange={e => setCoordinates(c => ({ ...c, longitude: Number(e.target.value) }))}
                />
              </Field>
            </FieldGrid>
            <Field label="Position du chantier" hint="Cliquez sur la carte pour placer ou déplacer le marqueur" error={errors.latitude}>
              <MapView
                points={[{ id: 'draft', name: form.name || 'Nouveau chantier', ...coordinates }]}
                picked={coordinates.latitude && coordinates.longitude ? { latitude: coordinates.latitude, longitude: coordinates.longitude } : null}
                pickPosition
                onPick={(latitude, longitude) => { setCoordinates({ latitude, longitude }); setErrors(e => ({ ...e, latitude: undefined })); }}
                height="320px"
              />
            </Field>
          </section>

          <section className="rounded-xl border border-border bg-card/40 p-4 space-y-4">
            <h2 className="text-sm font-semibold">Planification & budget</h2>
            <FieldGrid>
              <Field label="Date de début" required error={errors.startDate}>
                <TextInput type="date" value={form.startDate} onChange={e => set('startDate', e.target.value)} invalid={!!errors.startDate} />
              </Field>
              <Field label="Fin prévisionnelle" required error={errors.expectedEndDate}>
                <TextInput type="date" value={form.expectedEndDate} onChange={e => set('expectedEndDate', e.target.value)} invalid={!!errors.expectedEndDate} />
              </Field>
              <Field label="Budget (DT)" required error={errors.budget}>
                <TextInput type="number" min={0} step={1000} value={form.budget} onChange={e => set('budget', Number(e.target.value))} invalid={!!errors.budget} />
              </Field>
              <Field label="Déjà engagé (DT)" error={errors.spent}>
                <TextInput type="number" min={0} step={1000} value={form.spent} onChange={e => set('spent', Number(e.target.value))} invalid={!!errors.spent} />
              </Field>
            </FieldGrid>
          </section>

          <section className="rounded-xl border border-border bg-card/40 p-4 space-y-4">
            <h2 className="text-sm font-semibold">Encadrement & équipe</h2>
            <FieldGrid>
              <Field label="Chef de projet" required error={errors.projectManagerId}>
                <SelectInput
                  value={form.projectManagerId}
                  onChange={e => set('projectManagerId', e.target.value)}
                  placeholder="Choisir…"
                  options={managers.map(u => ({ value: u.id, label: `${u.firstName} ${u.lastName}` }))}
                  invalid={!!errors.projectManagerId}
                />
              </Field>
              <Field label="Chef de chantier" required error={errors.siteManagerId}>
                <SelectInput
                  value={form.siteManagerId}
                  onChange={e => set('siteManagerId', e.target.value)}
                  placeholder="Choisir…"
                  options={siteBosses.map(u => ({ value: u.id, label: `${u.firstName} ${u.lastName}` }))}
                  invalid={!!errors.siteManagerId}
                />
              </Field>
            </FieldGrid>
            <Field label={`Équipes affectées (${teamIds.length})`} hint="Les membres des équipes sélectionnées sont ajoutés aux employés du projet">
              <div className="max-h-32 overflow-y-auto rounded-xl border border-border bg-muted/20 p-2 grid grid-cols-2 sm:grid-cols-3 gap-1">
                {teams.map(team => {
                  const on = teamIds.includes(team.id);
                  return (
                    <button
                      type="button"
                      key={team.id}
                      onClick={() => setTeamIds(t => (on ? t.filter(i => i !== team.id) : [...t, team.id]))}
                      className={cn(
                        'text-left px-2 py-1.5 rounded-lg text-xs border transition-colors truncate',
                        on ? 'border-primary/40 bg-primary/10 text-foreground' : 'border-transparent text-muted-foreground hover:bg-muted/40',
                      )}
                    >
                      {team.name}
                    </button>
                  );
                })}
              </div>
            </Field>
            <Field label={`Employés affectés (${employeeIds.length})`} hint="Sélection multiple depuis l'annuaire">
              <div className="max-h-40 overflow-y-auto rounded-xl border border-border bg-muted/20 p-2 grid grid-cols-2 sm:grid-cols-3 gap-1">
                {employees.map(emp => {
                  const on = employeeIds.includes(emp.id);
                  return (
                    <button
                      type="button"
                      key={emp.id}
                      onClick={() => setEmployeeIds(t => (on ? t.filter(i => i !== emp.id) : [...t, emp.id]))}
                      className={cn(
                        'text-left px-2 py-1.5 rounded-lg text-xs border transition-colors truncate',
                        on ? 'border-primary/40 bg-primary/10 text-foreground' : 'border-transparent text-muted-foreground hover:bg-muted/40',
                      )}
                    >
                      {emp.firstName} {emp.lastName}
                    </button>
                  );
                })}
              </div>
            </Field>
          </section>
        </div>

        <div className="space-y-4 xl:sticky xl:top-20 hidden xl:block">
          <div className="rounded-xl border border-border bg-card/40 p-4 space-y-2 text-sm">
            <h3 className="text-xs uppercase tracking-wide text-muted-foreground flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 text-primary" /> Aperçu
            </h3>
            <p className="font-semibold">{form.name || 'Sans nom'}</p>
            <p className="text-xs text-muted-foreground">{form.location || '—'} · {form.address || '—'}</p>
            <p className="text-xs text-muted-foreground">
              Budget {form.budget.toLocaleString('fr-FR')} DT · engagé {form.spent.toLocaleString('fr-FR')} DT
            </p>
            <p className="text-xs text-muted-foreground">
              {form.startDate || '—'} → {form.expectedEndDate || '—'}
            </p>
            <FormActions onCancel={() => navigate('/projects')} submitting={saving} submitLabel={isEdit ? 'Enregistrer' : 'Créer le projet'} />
          </div>
        </div>

        <div className="xl:hidden">
          <FormActions onCancel={() => navigate('/projects')} submitting={saving} submitLabel={isEdit ? 'Enregistrer' : 'Créer le projet'} />
        </div>
      </form>
    </DashboardLayout>
  );
}
