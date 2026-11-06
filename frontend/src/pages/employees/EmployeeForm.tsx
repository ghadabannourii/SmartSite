// ============================================================
// SmartSite AI – Employee form (dialog, no dedicated route)
// Create / edit / deactivate an employee. Wired to
// employeesMockService. Fields follow the Employee type.
// ============================================================
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, FieldGrid, FormActions, SelectInput, TextArea, TextInput } from '@/components/common/FormFields';
import { employeesMockService } from '@/services/mock/employees.mock-service';
import { projectsMockService } from '@/services/mock/projects.mock-service';
import { auditMockService } from '@/services/mock/audit.mock-service';
import type { Employee, EmployeeStatus, Project } from '@/types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const STATUS_OPTIONS: Array<{ value: EmployeeStatus; label: string }> = [
  { value: 'available', label: 'Disponible' },
  { value: 'assigned', label: 'Affecté' },
  { value: 'on-leave', label: 'En congé' },
  { value: 'inactive', label: 'Inactif' },
];

// Tunisian number: optional +216, 8 significant digits.
const TUNISIAN_PHONE = /^(\+216[\s.-]?)?([2-57-9]\d[\s.-]?){3}\d$/;

const schema = z.object({
  firstName: z.string().min(2, 'Prénom requis (2 caractères minimum)'),
  lastName: z.string().min(2, 'Nom requis (2 caractères minimum)'),
  email: z.string().min(1, 'Email requis').email('Email invalide'),
  phone: z.string().min(1, 'Téléphone requis').regex(TUNISIAN_PHONE, 'Numéro tunisien invalide (ex. +216 95 123 456)'),
  position: z.string().min(2, 'Poste requis'),
  department: z.string().min(2, 'Département requis'),
  status: z.enum(['available', 'assigned', 'on-leave', 'inactive']),
  hireDate: z.string().min(1, 'Date d\'embauche requise'),
  salary: z.coerce.number().min(0, 'Le salaire ne peut pas être négatif'),
  address: z.string().optional(),
  emergencyContact: z.string().optional(),
}).superRefine((values, ctx) => {
  if (values.emergencyContact && !TUNISIAN_PHONE.test(values.emergencyContact)) {
    ctx.addIssue({ code: 'custom', path: ['emergencyContact'], message: 'Contact d\'urgence : numéro tunisien invalide' });
  }
});

type FormValues = {
  firstName: string; lastName: string; email: string; phone: string; position: string; department: string;
  status: EmployeeStatus; hireDate: string; salary: number; address: string; emergencyContact: string;
};
type FieldErrors = Partial<Record<keyof FormValues | 'skills', string>>;

const EMPTY: FormValues = {
  firstName: '', lastName: '', email: '', phone: '', position: '', department: '',
  status: 'available', hireDate: '', salary: 0, address: '', emergencyContact: '',
};

function toList(v: string): string[] {
  return v.split(',').map(s => s.trim()).filter(Boolean);
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee?: Employee | null;
  onSaved?: (employee: Employee) => void;
}

export default function EmployeeForm({ open, onOpenChange, employee, onSaved }: Props) {
  const isEdit = Boolean(employee);
  const [form, setForm] = useState<FormValues>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [skillsRaw, setSkillsRaw] = useState('');
  const [certsRaw, setCertsRaw] = useState('');
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    projectsMockService.getAll().then(setProjects);
    setErrors({});
    if (employee) {
      setForm({
        firstName: employee.firstName, lastName: employee.lastName, email: employee.email, phone: employee.phone,
        position: employee.position, department: employee.department, status: employee.status,
        hireDate: employee.hireDate.slice(0, 10), salary: employee.salary ?? 0,
        address: employee.address ?? '', emergencyContact: employee.emergencyContact ?? '',
      });
      setSkillsRaw(employee.skills.join(', '));
      setCertsRaw(employee.certifications.join(', '));
      setProjectIds(employee.projectIds);
    } else {
      setForm(EMPTY);
      setSkillsRaw(''); setCertsRaw(''); setProjectIds([]);
    }
  }, [open, employee]);

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setForm(f => ({ ...f, [key]: value }));
    setErrors(e => ({ ...e, [key]: undefined }));
  };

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

    setSaving(true);
    try {
      const payload = {
        ...form,
        skills: toList(skillsRaw),
        certifications: toList(certsRaw),
        projectIds,
        availability: form.status === 'available',
        avatar: `${form.firstName[0] ?? ''}${form.lastName[0] ?? ''}`.toUpperCase(),
      };
      if (isEdit && employee) {
        const updated = await employeesMockService.update(employee.id, payload);
        await auditMockService.log({
          userId: 'u1', action: 'UPDATE', module: 'Employees', resourceId: updated.id, resourceType: 'Employee',
          description: `Modification employé ${updated.firstName} ${updated.lastName}`, ipAddress: '192.168.1.10', severity: 'info',
        });
        toast.success('Employé mis à jour');
        onSaved?.(updated);
      } else {
        const created = await employeesMockService.create(payload);
        await auditMockService.log({
          userId: 'u1', action: 'CREATE', module: 'Employees', resourceId: created.id, resourceType: 'Employee',
          description: `Création employé ${created.firstName} ${created.lastName}`, ipAddress: '192.168.1.10', severity: 'info',
        });
        toast.success('Employé créé');
        onSaved?.(created);
      }
      onOpenChange(false);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Enregistrement impossible');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Modifier ${employee?.firstName} ${employee?.lastName}` : 'Nouvel employé'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <FieldGrid>
            <Field label="Prénom" required error={errors.firstName}>
              <TextInput value={form.firstName} onChange={e => set('firstName', e.target.value)} invalid={!!errors.firstName} />
            </Field>
            <Field label="Nom" required error={errors.lastName}>
              <TextInput value={form.lastName} onChange={e => set('lastName', e.target.value)} invalid={!!errors.lastName} />
            </Field>
          </FieldGrid>
          <FieldGrid>
            <Field label="Email" required error={errors.email}>
              <TextInput type="email" value={form.email} onChange={e => set('email', e.target.value)} placeholder="prenom.nom@smartsite.tn" invalid={!!errors.email} />
            </Field>
            <Field label="Téléphone" required error={errors.phone}>
              <TextInput value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="+216 95 123 456" invalid={!!errors.phone} />
            </Field>
          </FieldGrid>
          <FieldGrid>
            <Field label="Poste" required error={errors.position}>
              <TextInput value={form.position} onChange={e => set('position', e.target.value)} placeholder="Chef de Chantier" invalid={!!errors.position} />
            </Field>
            <Field label="Département" required error={errors.department}>
              <TextInput value={form.department} onChange={e => set('department', e.target.value)} placeholder="Génie Civil" list="dept-list" invalid={!!errors.department} />
            </Field>
          </FieldGrid>
          <datalist id="dept-list">
            {DEPARTMENTS.map(d => <option key={d} value={d} />)}
          </datalist>
          <FieldGrid cols={3}>
            <Field label="Statut" required>
              <SelectInput value={form.status} onChange={e => set('status', e.target.value as EmployeeStatus)} options={STATUS_OPTIONS} />
            </Field>
            <Field label="Date d'embauche" required error={errors.hireDate}>
              <TextInput type="date" value={form.hireDate} onChange={e => set('hireDate', e.target.value)} invalid={!!errors.hireDate} />
            </Field>
            <Field label="Salaire (DT)" error={errors.salary}>
              <TextInput type="number" min={0} step={50} value={form.salary} onChange={e => set('salary', Number(e.target.value))} invalid={!!errors.salary} />
            </Field>
          </FieldGrid>
          <FieldGrid>
            <Field label="Adresse">
              <TextInput value={form.address} onChange={e => set('address', e.target.value)} placeholder="Ville, rue" />
            </Field>
            <Field label="Contact d'urgence" error={errors.emergencyContact} hint="Numéro à appeler en cas de pépin">
              <TextInput value={form.emergencyContact} onChange={e => set('emergencyContact', e.target.value)} placeholder="+216 22 000 000" invalid={!!errors.emergencyContact} />
            </Field>
          </FieldGrid>
          <Field label="Compétences" hint="Séparées par des virgules">
            <TextArea value={skillsRaw} onChange={e => setSkillsRaw(e.target.value)} placeholder="Béton armé, AutoCAD, SAP2000" />
          </Field>
          <Field label="Certifications / EPI" hint="Séparées par des virgules">
            <TextArea value={certsRaw} onChange={e => setCertsRaw(e.target.value)} placeholder="CACES R482, Habilitation électrique B2" />
          </Field>
          <Field label={`Site d'affectation (${projectIds.length})`} hint="Chantiers auxquels l'employé est rattaché">
            <div className="max-h-40 overflow-y-auto rounded-xl border border-border bg-muted/20 p-2 grid grid-cols-2 gap-1">
              {projects.map(p => {
                const on = projectIds.includes(p.id);
                return (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => setProjectIds(ids => (on ? ids.filter(i => i !== p.id) : [...ids, p.id]))}
                    className={cn(
                      'text-left px-2 py-1.5 rounded-lg text-xs border transition-colors truncate',
                      on ? 'border-primary/40 bg-primary/10 text-foreground' : 'border-transparent text-muted-foreground hover:bg-muted/40',
                    )}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </Field>

          <FormActions onCancel={() => onOpenChange(false)} submitting={saving} submitLabel={isEdit ? 'Enregistrer' : 'Créer l\'employé'} />
        </form>
      </DialogContent>
    </Dialog>
  );
}

const DEPARTMENTS = [
  'Génie Civil', 'Opérations', 'Gros Œuvre', 'Second Œuvre', 'Électricité', 'Plomberie',
  'Charpente', 'Architecture', 'QHSE', 'Géotechnique', 'Mécanique', 'Génie Maritime',
];
