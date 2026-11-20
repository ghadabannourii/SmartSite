import { useState, useEffect } from 'react';
import { Plus, UserCog, Mail, Phone, ToggleLeft, Trash2, KeyRound, Eye, Pencil } from 'lucide-react';
import { z } from 'zod';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { SearchFilter } from '@/components/common/SearchFilter';
import { StatusBadge } from '@/components/common/StatusBadge';
import { DataTable, type Column } from '@/components/common/DataTable';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Can } from '@/components/common/PermissionGate';
import { useModulePermissions } from '@/hooks/usePermission';
import { Field, FieldGrid, FormActions, SelectInput, TextInput } from '@/components/common/FormFields';
import { usersService } from '@/services/users.service';
import { isApiMode } from '@/lib/auth-config';
import { ROLE_LABELS, ROLE_COLORS } from '@/constants/permissions';
import type { User, UserRole } from '@/types';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';

const ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: 'SUPER_ADMIN', label: 'Super Administrateur' },
  { value: 'DIRECTOR', label: 'Directeur' },
  { value: 'PROJECT_MANAGER', label: 'Chef de Projet' },
  { value: 'SITE_MANAGER', label: 'Chef de Chantier' },
  { value: 'PROCUREMENT_MANAGER', label: 'Responsable Achats' },
  { value: 'QHSE_MANAGER', label: 'Responsable QHSE' },
  { value: 'CLIENT', label: 'Client' },
];

const STATUS_OPTIONS = [
  { value: 'active', label: 'Actif' },
  { value: 'inactive', label: 'Inactif' },
  { value: 'suspended', label: 'Suspendu' },
];

const TUNISIAN_PHONE = /^(\+216[\s.-]?)?([2-57-9]\d[\s.-]?){3}\d$/;
const API_PHONE = /^\+?[0-9\s().-]{8,25}$/;

type UserFormPayload = Partial<User> & { password?: string };

// The demo directory has no real password; the backend requires one only on create.
const schemaFor = (apiMode: boolean, isEdit: boolean) => z.object({
  firstName: z.string().min(2, 'Prénom requis (2 caractères minimum)'),
  lastName: z.string().min(2, 'Nom requis (2 caractères minimum)'),
  email: z.string().min(1, 'Email requis').email('Email invalide'),
  phone: z.string().min(1, 'Téléphone requis').regex(
    apiMode ? API_PHONE : TUNISIAN_PHONE,
    apiMode ? 'Numéro invalide (8 à 25 caractères)' : 'Numéro tunisien invalide (ex. +216 71 100 001)',
  ),
  role: z.enum(['SUPER_ADMIN', 'DIRECTOR', 'PROJECT_MANAGER', 'SITE_MANAGER', 'PROCUREMENT_MANAGER', 'QHSE_MANAGER', 'CLIENT']),
  status: z.enum(['active', 'inactive', 'suspended']),
  department: z.string().optional(),
  jobTitle: z.string().optional(),
  password: apiMode && !isEdit
    ? z.string().min(10, '10 caractères minimum (serveur)').max(128, '128 caractères maximum')
    : z.string().optional(),
});

type FormValues = {
  firstName: string; lastName: string; email: string; phone: string;
  role: UserRole; status: User['status']; department: string; jobTitle: string; password: string;
};
type FieldErrors = Partial<Record<keyof FormValues, string>>;

const EMPTY: FormValues = {
  firstName: '', lastName: '', email: '', phone: '', role: 'PROJECT_MANAGER', status: 'active', department: '', jobTitle: '', password: '',
};

function UserForm({ user, apiMode, onSave, onClose }: {
  user?: User | null;
  apiMode: boolean;
  onSave: (data: UserFormPayload) => Promise<void>;
  onClose: () => void;
}) {
  const [form, setForm] = useState<FormValues>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user) {
      setForm({
        firstName: user.firstName, lastName: user.lastName, email: user.email, phone: user.phone,
        role: user.role, status: user.status, department: user.department ?? '', jobTitle: user.jobTitle ?? '',
        password: '',
      });
    } else {
      setForm(EMPTY);
    }
    setErrors({});
  }, [user]);

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setForm(f => ({ ...f, [key]: value }));
    setErrors(e => ({ ...e, [key]: undefined }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schemaFor(apiMode, Boolean(user)).safeParse(form);
    if (!parsed.success) {
      const mapped: FieldErrors = {};
      parsed.error.issues.forEach(issue => { mapped[issue.path[0] as keyof FormValues] = issue.message; });
      setErrors(mapped);
      toast.error('Corrigez les champs signalés');
      return;
    }
    setLoading(true);
    try {
      const { password, ...base } = parsed.data;
      const payload: UserFormPayload = {
        ...base,
        assignedProjects: user?.assignedProjects ?? [],
        ...(apiMode && !user ? { password } : {}),
      };
      await onSave(payload);
      onClose();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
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
          <TextInput type="email" value={form.email} onChange={e => set('email', e.target.value)} placeholder="prenom@smartsite.tn" invalid={!!errors.email} />
        </Field>
        <Field label="Téléphone" required error={errors.phone}>
          <TextInput value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="+216 71 100 001" invalid={!!errors.phone} />
        </Field>
      </FieldGrid>
      <FieldGrid>
        <Field label="Département">
          <TextInput value={form.department} onChange={e => set('department', e.target.value)} placeholder="Direction, Opérations…" />
        </Field>
        <Field label="Titre du poste">
          <TextInput value={form.jobTitle} onChange={e => set('jobTitle', e.target.value)} placeholder="Chef de Projet Senior" />
        </Field>
      </FieldGrid>
      <FieldGrid>
        <Field label="Rôle" required hint="Les permissions dérivent automatiquement du rôle">
          <SelectInput value={form.role} onChange={e => set('role', e.target.value as UserRole)} options={ROLE_OPTIONS} />
        </Field>
        <Field label="Statut" required>
          <SelectInput value={form.status} onChange={e => set('status', e.target.value as User['status'])} options={STATUS_OPTIONS} />
        </Field>
      </FieldGrid>
      {apiMode && !user && (
        <Field label="Mot de passe initial" required error={errors.password} hint="10 caractères minimum, exigés par le backend">
          <TextInput
            type="password"
            value={form.password}
            onChange={e => set('password', e.target.value)}
            placeholder="Mot de passe provisoire"
            invalid={!!errors.password}
            autoComplete="new-password"
          />
        </Field>
      )}
      <FormActions onCancel={onClose} submitting={loading} submitLabel={user ? 'Enregistrer' : 'Créer l\'utilisateur'} />
    </form>
  );
}

export default function Users() {
  const { can } = useModulePermissions('users');
  const apiMode = isApiMode();
  const [users, setUsers] = useState<User[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editUser, setEditUser] = useState<User | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  const load = () => {
    setLoading(true);
    usersService.list({ page, pageSize: 10, search, role: roleFilter || undefined, status: statusFilter || undefined })
      .then(r => { setUsers(r.data); setTotal(r.total); })
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [page, search, roleFilter, statusFilter]);

  const handleSave = async (data: UserFormPayload) => {
    try {
      const { password, ...base } = data;
      if (editUser) {
        await usersService.update(editUser.id, base);
        toast.success('Utilisateur modifié');
      } else {
        if (apiMode && !password) throw new Error('Mot de passe initial requis.');
        await usersService.create(apiMode ? { ...base, password: password! } : base);
        toast.success('Utilisateur créé');
      }
      setEditUser(null);
      setFormOpen(false);
      load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Enregistrement impossible');
    }
  };

  const handleToggleStatus = async (u: User) => {
    try {
      await usersService.toggleStatus(u.id);
      toast.success(`Compte ${u.status === 'active' ? 'désactivé' : 'activé'}`);
      load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Action impossible');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await usersService.delete(deleteTarget.id);
      toast.success('Utilisateur supprimé');
      setDeleteTarget(null);
      load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Suppression impossible');
    }
  };

  const handleResetPassword = async (u: User) => {
    if (apiMode) return; // Backend has no reset route in /users; use /auth/forgot-password later.
    try {
      await usersService.update(u.id, { lastLogin: u.lastLogin });
      toast.success(`Simulation : email de réinitialisation non envoyé à ${u.email} (mode démo).`);
    } catch {
      toast.error('Envoi impossible');
    }
  };

  const columns: Column<User>[] = [
    {
      key: 'name', label: 'Utilisateur',
      render: u => (
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary flex-shrink-0">
            {u.firstName[0]}{u.lastName[0]}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-medium">{u.firstName} {u.lastName}</div>
            <div className="text-xs text-muted-foreground flex items-center gap-1"><Mail className="w-2.5 h-2.5" />{u.email}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'role', label: 'Rôle',
      render: u => <span className={cn('text-xs px-2 py-0.5 rounded-full border font-medium', ROLE_COLORS[u.role])}>{ROLE_LABELS[u.role]}</span>,
    },
    {
      key: 'department', label: 'Département',
      render: u => <span className="text-sm text-muted-foreground">{u.department ?? '—'}</span>,
    },
    {
      key: 'status', label: 'Statut',
      render: u => <StatusBadge status={u.status} />,
    },
    {
      key: 'lastLogin', label: 'Dernière connexion',
      render: u => <span className="text-xs text-muted-foreground">{u.lastLogin ? new Date(u.lastLogin).toLocaleDateString('fr-FR') : '—'}</span>,
    },
    {
      key: 'actions', label: '',
      render: u => (
        <div className="flex items-center gap-1 justify-end">
          <button onClick={() => setSelectedUser(u)} className="p-1.5 rounded-lg hover:bg-muted/50 text-muted-foreground" title="Voir"><Eye className="w-3.5 h-3.5" /></button>
          {can.update && (
            <button onClick={() => { setEditUser(u); setFormOpen(true); }} className="p-1.5 rounded-lg hover:bg-muted/50 text-muted-foreground" title="Modifier"><Pencil className="w-3.5 h-3.5" /></button>
          )}
          {can.update && (
            <button onClick={() => handleToggleStatus(u)} className="p-1.5 rounded-lg hover:bg-muted/50 text-muted-foreground" title={u.status === 'active' ? 'Désactiver' : 'Activer'}><ToggleLeft className="w-3.5 h-3.5" /></button>
          )}
          {can.update && !apiMode && (
            <button onClick={() => handleResetPassword(u)} className="p-1.5 rounded-lg hover:bg-muted/50 text-muted-foreground" title="Réinitialiser le mot de passe"><KeyRound className="w-3.5 h-3.5" /></button>
          )}
          {can.delete && (
            <button onClick={() => setDeleteTarget(u)} className="p-1.5 rounded-lg hover:bg-destructive/10 text-destructive" title="Supprimer"><Trash2 className="w-3.5 h-3.5" /></button>
          )}
        </div>
      ),
    },
  ];

  return (
    <DashboardLayout>
      <PageHeader
        title="Utilisateurs & Rôles"
        subtitle={`${total} utilisateurs`}
        icon={<UserCog className="w-5 h-5" />}
        actions={
          <Can permission="users.create" disabledHint="Droit users.create requis">
            <button onClick={() => { setEditUser(null); setFormOpen(true); }} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">
              <Plus className="w-4 h-4" /> Nouvel utilisateur
            </button>
          </Can>
        }
      />

      <div className="mb-5">
        <SearchFilter
          value={search} onChange={v => { setSearch(v); setPage(1); }}
          placeholder="Rechercher un utilisateur..."
          filters={[
            { key: 'role', label: 'Rôle', value: roleFilter, onChange: v => { setRoleFilter(v); setPage(1); }, options: ROLE_OPTIONS.map(r => ({ value: r.value, label: r.label })) },
            { key: 'status', label: 'Statut', value: statusFilter, onChange: v => { setStatusFilter(v); setPage(1); }, options: [{ value: 'active', label: 'Actif' }, { value: 'inactive', label: 'Inactif' }, { value: 'suspended', label: 'Suspendu' }] },
          ]}
        />
      </div>

      <DataTable
        columns={columns} data={users} loading={loading}
        rowKey={u => u.id} page={page} pageSize={10} total={total} onPageChange={setPage}
        emptyMessage="Aucun utilisateur trouvé"
      />

      {/* Create/Edit Dialog */}
      <Dialog open={formOpen} onOpenChange={o => { setFormOpen(o); if (!o) setEditUser(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editUser ? 'Modifier l\'utilisateur' : 'Nouvel utilisateur'}</DialogTitle></DialogHeader>
          <UserForm user={editUser} apiMode={apiMode} onSave={handleSave} onClose={() => { setFormOpen(false); setEditUser(null); }} />
        </DialogContent>
      </Dialog>

      {/* User detail dialog */}
      <Dialog open={!!selectedUser} onOpenChange={o => !o && setSelectedUser(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Détail utilisateur</DialogTitle></DialogHeader>
          {selectedUser && (
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center text-xl font-bold text-primary">
                  {selectedUser.firstName[0]}{selectedUser.lastName[0]}
                </div>
                <div>
                  <h3 className="font-bold">{selectedUser.firstName} {selectedUser.lastName}</h3>
                  <p className="text-sm text-muted-foreground">{selectedUser.jobTitle ?? '—'}</p>
                  <span className={cn('text-xs px-2 py-0.5 rounded-full border font-medium', ROLE_COLORS[selectedUser.role])}>{ROLE_LABELS[selectedUser.role]}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                {[
                  ['Email', selectedUser.email],
                  ['Téléphone', selectedUser.phone],
                  ['Département', selectedUser.department ?? '—'],
                  ['Statut', selectedUser.status],
                  ['Créé le', new Date(selectedUser.createdAt).toLocaleDateString('fr-FR')],
                  ['Dernière connexion', selectedUser.lastLogin ? new Date(selectedUser.lastLogin).toLocaleDateString('fr-FR') : '—'],
                ].map(([k, v]) => (
                  <div key={k} className="glass-card p-3">
                    <div className="text-xs text-muted-foreground">{k}</div>
                    <div className="font-medium mt-0.5 truncate">{String(v)}</div>
                  </div>
                ))}
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Permissions ({selectedUser.permissions.length})</p>
                <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                  {selectedUser.permissions.slice(0, 12).map(p => (
                    <span key={p} className="text-[10px] px-1.5 py-0.5 rounded bg-muted/50 text-muted-foreground font-mono">{p}</span>
                  ))}
                  {selectedUser.permissions.length > 12 && <span className="text-[10px] text-muted-foreground">+{selectedUser.permissions.length - 12} autres</span>}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget} onOpenChange={o => !o && setDeleteTarget(null)}
        title="Supprimer l'utilisateur"
        description={`Supprimer ${deleteTarget?.firstName} ${deleteTarget?.lastName} ? Cette action est irréversible.`}
        confirmLabel="Supprimer" variant="destructive" onConfirm={handleDelete}
      />
    </DashboardLayout>
  );
}
