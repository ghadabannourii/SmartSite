// ============================================================
// SmartSite AI – Administration · Permissions
// Live role × permission matrix, navigation impact, user overrides.
// Front-end enforcement only: the NestJS backend remains the real boundary.
// ============================================================
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck, Check, Minus, Lock, Loader2, RotateCcw, Search, Users2,
  Compass, UserCog, AlertTriangle, X,
} from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { StatCard } from '@/components/common/StatCard';
import { NavIcon } from '@/components/common/NavIcon';
import { Can } from '@/components/common/PermissionGate';
import { usePermission } from '@/hooks/usePermission';
import { useAuthStore } from '@/stores/auth-store';
import { usePermissionsStore, effectivePermissions } from '@/stores/permissions-store';
import { isApiMode } from '@/lib/auth-config';
import { auditService } from '@/services/audit.service';
import { usersService } from '@/services/users.service';
import { usersMockService } from '@/services/mock/users.mock-service';
import { PERMISSION_GROUPS, SENSITIVE_PERMISSIONS, ACTION_LABELS } from '@/constants/permission-catalog';
import { ROLE_LABELS, ROLE_COLORS } from '@/constants/permissions';
import { MAIN_NAV_GROUPS, CLIENT_NAV_GROUPS } from '@/constants/navigation';
import { filterNavGroups } from '@/utils/nav-access';
import type { AuditLog, Permission, User, UserRole } from '@/types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const ROLE_ORDER: UserRole[] = [
  'SUPER_ADMIN', 'DIRECTOR', 'PROJECT_MANAGER', 'SITE_MANAGER', 'PROCUREMENT_MANAGER', 'QHSE_MANAGER', 'CLIENT',
];

const ALL_PERMISSION_KEYS: Permission[] = PERMISSION_GROUPS.flatMap(g => g.permissions.map(p => p.key));

export default function Permissions() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<'matrix' | 'navigation' | 'users'>('matrix');

  return (
    <DashboardLayout>
      <PageHeader
        title="Permissions"
        subtitle={`${ROLE_ORDER.length} rôles · ${ALL_PERMISSION_KEYS.length} droits · matrice modifiable en direct`}
        icon={<ShieldCheck className="w-5 h-5" />}
        actions={
          <button
            onClick={() => navigate('/users')}
            className="flex items-center gap-2 px-3 py-2 rounded-xl border border-border text-sm hover:bg-muted/50"
          >
            <UserCog className="w-4 h-4" /> Utilisateurs
          </button>
        }
      />

      <div className="mb-4 flex items-start gap-2 p-3 rounded-xl border border-amber-500/25 bg-amber-500/5 text-xs text-amber-200/90">
        <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
        <p>
          Cette matrice pilote la navigation, les routes et les boutons d&apos;action du frontend.
          L&apos;autorisation effective restera côté NestJS&nbsp;: aucune de ces règles ne remplace un contrôle serveur.
        </p>
      </div>

      <div className="mb-5 flex items-center gap-1 p-1 rounded-xl bg-muted/40 border border-border w-fit">
        {([
          ['matrix', 'Matrice des rôles', ShieldCheck],
          ['navigation', 'Impact navigation', Compass],
          ['users', 'Dérogations utilisateurs', Users2],
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={cn(
              'flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors',
              tab === key ? 'bg-background text-foreground font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon className="w-4 h-4" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </div>

      {tab === 'matrix' && <MatrixTab />}
      {tab === 'navigation' && <NavigationTab />}
      {tab === 'users' && <UsersTab />}
    </DashboardLayout>
  );
}

// ─── Tab 1 · role × permission matrix ─────────────────────────
function MatrixTab() {
  const actor = useAuthStore(s => s.user);
  const matrix = usePermissionsStore(s => s.matrix);
  const overrides = usePermissionsStore(s => s.overrides);
  const savingRole = usePermissionsStore(s => s.savingRole);
  const toggleRolePermission = usePermissionsStore(s => s.toggleRolePermission);
  const setGroupPermissions = usePermissionsStore(s => s.setGroupPermissions);
  const resetToDefaults = usePermissionsStore(s => s.resetToDefaults);
  const canUpdate = usePermission('permissions.update');

  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [sensitiveOnly, setSensitiveOnly] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [traces, setTraces] = useState<AuditLog[]>([]);

  useEffect(() => {
    auditService.list({ module: 'Permissions', pageSize: 6 }).then(r => setTraces(r.data)).catch(() => setTraces([]));
  }, [matrix, overrides]);

  const groups = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return PERMISSION_GROUPS
      .filter(g => !groupFilter || g.key === groupFilter)
      .map(g => ({
        ...g,
        permissions: g.permissions.filter(def => {
          if (sensitiveOnly && !SENSITIVE_PERMISSIONS.has(def.key)) return false;
          if (!needle) return true;
          return def.key.toLowerCase().includes(needle) || permissionLabel(def.key).toLowerCase().includes(needle);
        }),
      }))
      .filter(g => g.permissions.length > 0);
  }, [search, groupFilter, sensitiveOnly]);

  const heldBy = (role: UserRole): Permission[] => matrix.find(c => c.role === role)?.permissions ?? [];
  const myCount = actor ? effectivePermissions({ matrix, overrides }, actor.role, actor.id).length : 0;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard title="Droits définis" value={ALL_PERMISSION_KEYS.length} subtitle={`${PERMISSION_GROUPS.length} modules`} icon={<ShieldCheck className="w-4 h-4" />} />
        <StatCard title="Rôles" value={ROLE_ORDER.length} subtitle=" navigation dédiée " icon={<Users2 className="w-4 h-4" />} color="blue" />
        <StatCard title="Actions sensibles" value={SENSITIVE_PERMISSIONS.size} subtitle="appréciées dans l'audit" icon={<AlertTriangle className="w-4 h-4" />} color="orange" />
        <StatCard
          title="Mes droits effectifs"
          value={myCount}
          subtitle={actor ? ROLE_LABELS[actor.role] : 'non connecté'}
          icon={<Lock className="w-4 h-4" />}
          color="cyan"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Rechercher un droit…"
            className="w-full h-9 pl-9 pr-8 rounded-xl bg-muted/40 border border-border text-sm focus:outline-none focus:ring-1 focus:ring-primary/40"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground" aria-label="Effacer">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <select
          value={groupFilter}
          onChange={e => setGroupFilter(e.target.value)}
          className="h-9 px-3 rounded-xl bg-muted/40 border border-border text-sm focus:outline-none focus:ring-1 focus:ring-primary/40"
        >
          <option value="">Tous les modules</option>
          {PERMISSION_GROUPS.map(g => <option key={g.key} value={g.key}>{g.label}</option>)}
        </select>
        <button
          onClick={() => setSensitiveOnly(v => !v)}
          className={cn(
            'h-9 px-3 rounded-xl border text-sm transition-colors',
            sensitiveOnly ? 'bg-amber-500/15 border-amber-500/30 text-amber-200' : 'border-border text-muted-foreground hover:text-foreground',
          )}
        >
          Actions sensibles
        </button>
        <Can permission="permissions.update" disabledHint="Lecture seule">
          <button
            onClick={() => setConfirmReset(true)}
            className="h-9 px-3 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground flex items-center gap-2"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Réinitialiser
          </button>
        </Can>
      </div>

      <div className="rounded-xl border border-border overflow-auto max-h-[70vh]">
        <table className="w-full text-sm border-collapse">
          <thead className="sticky top-0 z-20">
            <tr className="bg-muted/80 backdrop-blur">
              <th className="text-left px-3 py-2.5 font-medium text-[11px] uppercase tracking-wide text-muted-foreground min-w-[230px] sticky left-0 z-30 bg-muted">
                Droit
              </th>
              {ROLE_ORDER.map(role => (
                <th key={role} className="px-2 py-2.5 text-center min-w-[92px]">
                  <div className="flex flex-col items-center gap-1 relative">
                    {savingRole === role && <Loader2 className="w-3 h-3 animate-spin text-primary" />}
                    <span className={cn('text-[10px] px-2 py-0.5 rounded-full border font-medium leading-none', ROLE_COLORS[role])}>
                      {ROLE_LABELS[role].split(' ').map(w => w[0]).join('')}
                    </span>
                    <span className="text-[10px] text-muted-foreground">{heldBy(role).length}/{ALL_PERMISSION_KEYS.length}</span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map(group => {
              const groupKeys = group.permissions.map(p => p.key);
              return (
                <Fragment key={group.key}>
                  <tr className="bg-muted/30 border-t border-border">
                    <td className="px-3 py-2 sticky left-0 z-10 bg-secondary/60">
                      <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-foreground/80">
                        <NavIcon name={group.icon} className="w-3.5 h-3.5 text-primary" />
                        {group.label}
                      </span>
                    </td>
                    {ROLE_ORDER.map(role => {
                      const held = heldBy(role);
                      const count = groupKeys.filter(k => held.includes(k)).length;
                      const state = count === groupKeys.length ? 'all' : count > 0 ? 'some' : 'none';
                      const locked = !canUpdate || role === 'SUPER_ADMIN';
                      return (
                        <td key={role} className="px-2 py-1.5 text-center">
                          <button
                            disabled={locked}
                            title={locked ? 'Non modifiable' : state === 'all' ? 'Retirer tout le module' : 'Accorder tout le module'}
                            onClick={() => setGroupPermissions(role, groupKeys, state !== 'all', actor?.id)}
                            className={cn(
                              'mx-auto flex items-center justify-center w-6 h-6 rounded-md border transition-colors',
                              locked
                                ? 'border-border/50 text-muted-foreground/40 cursor-not-allowed'
                                : 'border-border hover:border-primary/50 hover:bg-primary/10',
                              state === 'all' && 'bg-primary/20 text-primary border-primary/30',
                              state === 'some' && 'bg-primary/10 text-primary/70',
                            )}
                          >
                            {state === 'all'
                              ? <Check className="w-3.5 h-3.5" />
                              : state === 'some'
                                ? <Minus className="w-3.5 h-3.5" />
                                : <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/30" />}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                  {group.permissions.map(def => (
                    <tr key={def.key} className="border-t border-border/60 hover:bg-muted/20 transition-colors">
                      <td className="px-3 py-2 sticky left-0 z-10 bg-background/95">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm">{ACTION_LABELS[def.action]}</span>
                          <span className="text-xs text-muted-foreground">{permissionModuleLabel(def.key)}</span>
                          {SENSITIVE_PERMISSIONS.has(def.key) && (
                            <AlertTriangle className="w-3 h-3 text-amber-400/80" aria-label="action sensible" />
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-muted-foreground/70">{def.key}</div>
                      </td>
                      {ROLE_ORDER.map(role => {
                        const on = heldBy(role).includes(def.key);
                        const locked = role === 'SUPER_ADMIN' || !canUpdate;
                        return (
                          <td key={role} className="px-2 py-2 text-center">
                            <button
                              disabled={locked}
                              title={locked ? (role === 'SUPER_ADMIN' ? 'Non modifiable' : 'Lecture seule') : on ? 'Retirer' : 'Accorder'}
                              onClick={() => toggleRolePermission(role, def.key, actor?.id)}
                              className={cn(
                                'mx-auto flex items-center justify-center w-6 h-6 rounded-md border transition-colors',
                                on ? 'bg-primary/20 border-primary/40 text-primary' : 'border-border/70 hover:border-muted-foreground/50',
                                locked && 'cursor-not-allowed opacity-70',
                              )}
                            >
                              {on
                                ? (role === 'SUPER_ADMIN' ? <Lock className="w-3 h-3" /> : <Check className="w-3.5 h-3.5" />)
                                : <X className="w-3 h-3 text-muted-foreground/30" />}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <section className="rounded-xl border border-border bg-card/40 p-4">
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-primary" /> Dernières modifications de droits
        </h3>
        {traces.length === 0 ? (
          <p className="text-xs text-muted-foreground">Aucune modification enregistrée pour le moment.</p>
        ) : (
          <ul className="space-y-2">
            {traces.map(t => (
              <li key={t.id} className="flex items-start gap-2 text-xs">
                <span className={cn(
                  'mt-1 w-1.5 h-1.5 rounded-full flex-shrink-0',
                  t.severity === 'critical' ? 'bg-red-400' : t.severity === 'warning' ? 'bg-amber-400' : 'bg-primary',
                )} />
                <span className="text-muted-foreground whitespace-nowrap">{new Date(t.createdAt).toLocaleString('fr-FR')}</span>
                <span className="text-foreground">{t.description}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Réinitialiser la matrice"
        description="Toutes les modifications de droits et les dérogations utilisateurs reviennent à la configuration d'usine."
        confirmLabel="Réinitialiser"
        variant="destructive"
        onConfirm={() => {
          resetToDefaults();
          setConfirmReset(false);
          toast.success('Matrice réinitialisée');
        }}
      />
    </div>
  );
}

// ─── Tab 2 · navigation impact ────────────────────────────────
function NavigationTab() {
  const matrix = usePermissionsStore(s => s.matrix);
  const overrides = usePermissionsStore(s => s.overrides);

  return (
    <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
      {ROLE_ORDER.map(role => {
        const held = effectivePermissions({ matrix, overrides }, role);
        const groups = role === 'CLIENT' ? CLIENT_NAV_GROUPS : filterNavGroups(MAIN_NAV_GROUPS, role, held);
        const entries = groups.flatMap(g => g.items);
        return (
          <div key={role} className="rounded-xl border border-border bg-card/40 p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className={cn('text-xs px-2 py-0.5 rounded-full border font-medium', ROLE_COLORS[role])}>{ROLE_LABELS[role]}</span>
              <span className="text-[11px] text-muted-foreground">{entries.length} entrées · {held.length} droits</span>
            </div>
            <div className="space-y-3">
              {groups.map(group => (
                <div key={group.group}>
                  <div className="text-[10px] uppercase tracking-wide text-muted-foreground/70 mb-1">{group.group}</div>
                  <ul className="space-y-1">
                    {group.items.map(item => (
                      <li key={item.path} className="flex items-center gap-2 text-sm text-foreground/90">
                        <NavIcon name={item.icon} className="w-3.5 h-3.5 text-primary" />
                        {item.label}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {entries.length === 0 && <p className="text-xs text-muted-foreground">Aucun écran accessible avec ces droits.</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── Tab 3 · per-user overrides ───────────────────────────────
function UsersTab() {
  const actor = useAuthStore(s => s.user);
  const matrix = usePermissionsStore(s => s.matrix);
  const overrides = usePermissionsStore(s => s.overrides);
  const saveOverride = usePermissionsStore(s => s.saveOverride);
  const clearOverride = usePermissionsStore(s => s.clearOverride);
  const savingUser = usePermissionsStore(s => s.savingUser);
  const canUpdate = usePermission('permissions.update');

  const [users, setUsers] = useState<User[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [granted, setGranted] = useState<Permission[]>([]);
  const [revoked, setRevoked] = useState<Permission[]>([]);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!isApiMode()) {
      setUsers(usersMockService.peekAll());
      return;
    }
    let cancelled = false;
    usersService.list({ pageSize: 100 }).then((res) => {
      if (!cancelled) setUsers(res.data);
    }).catch(() => {
      if (!cancelled) setUsers([]);
    });
    return () => { cancelled = true; };
  }, []);

  const selected = users.find(u => u.id === selectedId) ?? null;
  const override = overrides.find(o => o.userId === selectedId);
  const inherited = selected ? (matrix.find(c => c.role === selected.role)?.permissions ?? []) : [];
  const dirty = !!selected && (!sameList(granted, override?.granted ?? []) || !sameList(revoked, override?.revoked ?? []));

  const pick = (user: User) => {
    setSelectedId(user.id);
    const o = overrides.find(x => x.userId === user.id);
    setGranted(o?.granted ?? []);
    setRevoked(o?.revoked ?? []);
  };

  const toggle = (permission: Permission) => {
    if (inherited.includes(permission)) {
      setRevoked(r => (r.includes(permission) ? r.filter(p => p !== permission) : [...r, permission]));
      setGranted(g => g.filter(p => p !== permission));
      return;
    }
    setGranted(g => (g.includes(permission) ? g.filter(p => p !== permission) : [...g, permission]));
    setRevoked(r => r.filter(p => p !== permission));
  };

  const preview = useMemo(() => {
    if (!selected) return [] as Permission[];
    return effectivePermissions(
      { matrix, overrides: overrides.map(o => (o.userId === selected.id ? { ...o, granted, revoked } : o)) },
      selected.role,
      selected.id,
    );
  }, [selected, matrix, overrides, granted, revoked]);

  const needle = query.trim().toLowerCase();
  const visibleGroups = PERMISSION_GROUPS
    .map(g => ({ ...g, permissions: g.permissions.filter(d => !needle || d.key.toLowerCase().includes(needle) || permissionLabel(d.key).toLowerCase().includes(needle)) }))
    .filter(g => g.permissions.length > 0);

  return (
    <div className="grid lg:grid-cols-[280px_1fr] gap-4">
      <div className="rounded-xl border border-border bg-card/40 overflow-hidden">
        <div className="px-3 py-2.5 border-b border-border text-[11px] uppercase tracking-wide text-muted-foreground">
          {users.length} comptes
        </div>
        <ul className="max-h-[560px] overflow-y-auto divide-y divide-border/60">
          {users.map(u => {
            const o = overrides.find(x => x.userId === u.id);
            return (
              <li key={u.id}>
                <button
                  onClick={() => pick(u)}
                  className={cn(
                    'w-full text-left px-3 py-2.5 hover:bg-muted/40 transition-colors',
                    selectedId === u.id && 'bg-primary/10',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium truncate">{u.firstName} {u.lastName}</span>
                    {o && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-200 flex-shrink-0">
                        +{o.granted.length}/−{o.revoked.length}
                      </span>
                    )}
                  </div>
                  <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full border font-medium mt-1 inline-block', ROLE_COLORS[u.role])}>
                    {ROLE_LABELS[u.role]}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {!selected ? (
        <div className="rounded-xl border border-dashed border-border flex items-center justify-center text-sm text-muted-foreground min-h-[320px]">
          Sélectionnez un compte pour gérer ses dérogations.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="min-w-0">
                <h3 className="font-semibold text-sm truncate">{selected.firstName} {selected.lastName}</h3>
                <p className="text-xs text-muted-foreground truncate">{selected.email} · hérite de {ROLE_LABELS[selected.role]}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{preview.length} droits effectifs</span>
                <Can permission="permissions.update">
                  <button
                    disabled={!dirty || savingUser === selected.id}
                    onClick={async () => {
                      await saveOverride(selected.id, granted, revoked, actor?.id);
                      toast.success('Dérogations enregistrées');
                    }}
                    className="h-8 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-medium disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {savingUser === selected.id && <Loader2 className="w-3 h-3 animate-spin" />} Enregistrer
                  </button>
                </Can>
                <Can permission="permissions.update">
                  <button
                    disabled={!override || savingUser === selected.id}
                    onClick={async () => {
                      await clearOverride(selected.id, actor?.id);
                      setGranted([]);
                      setRevoked([]);
                      toast.success('Dérogations supprimées');
                    }}
                    className="h-8 px-3 rounded-lg border border-border text-xs hover:bg-muted/50 disabled:opacity-50"
                  >
                    Héritage pur
                  </button>
                </Can>
              </div>
            </div>
            {dirty && <p className="text-[11px] text-amber-200/80">Modifications non enregistrées.</p>}
            {selected.role === 'SUPER_ADMIN' && (
              <p className="text-[11px] text-muted-foreground">Le Super Administrateur conserve la totalité des droits&nbsp;: les retraits sont ignorés.</p>
            )}
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Filtrer les droits…"
              className="w-full h-9 pl-9 pr-3 rounded-xl bg-muted/40 border border-border text-sm focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </div>

          <div className="rounded-xl border border-border overflow-hidden">
            {visibleGroups.map(group => (
              <div key={group.key} className="border-b border-border/60 last:border-b-0">
                <div className="px-3 py-2 bg-muted/40 text-[11px] uppercase tracking-wide text-muted-foreground">{group.label}</div>
                <div className="p-3 grid sm:grid-cols-2 xl:grid-cols-3 gap-1.5">
                  {group.permissions.map(def => {
                    const fromRole = inherited.includes(def.key);
                    const isGranted = granted.includes(def.key);
                    const isRevoked = revoked.includes(def.key);
                    const active = fromRole ? !isRevoked : isGranted;
                    const locked = !canUpdate || (selected.role === 'SUPER_ADMIN' && !fromRole);
                    return (
                      <button
                        key={def.key}
                        disabled={locked}
                        onClick={() => toggle(def.key)}
                        title={def.key}
                        className={cn(
                          'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left text-xs transition-colors',
                          active ? 'border-primary/30 bg-primary/10 text-foreground' : 'border-border/70 text-muted-foreground hover:border-muted-foreground/40',
                          locked && 'cursor-not-allowed opacity-70',
                        )}
                      >
                        <span className="truncate">{ACTION_LABELS[def.action]} · {def.key.split('.')[1]}</span>
                        <span className="flex items-center gap-1 flex-shrink-0">
                          {fromRole && !isRevoked && <span className="text-[9px] text-primary/70">rôle</span>}
                          {isGranted && <span className="text-[9px] text-emerald-300">+ moi</span>}
                          {isRevoked && <span className="text-[9px] text-amber-300">− moi</span>}
                          <Check className={cn('w-3.5 h-3.5', active ? 'text-primary' : 'text-transparent')} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── helpers ──────────────────────────────────────────────────
function permissionLabel(permission: Permission): string {
  const group = PERMISSION_GROUPS.find(g => g.permissions.some(p => p.key === permission));
  const def = group?.permissions.find(p => p.key === permission);
  if (!group || !def) return permission;
  return `${group.label} · ${ACTION_LABELS[def.action]}`;
}

function permissionModuleLabel(permission: Permission): string {
  const group = PERMISSION_GROUPS.find(g => g.permissions.some(p => p.key === permission));
  return group?.label ?? permission.split('.')[0];
}

function sameList(a: Permission[], b: Permission[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(b);
  return a.every(p => set.has(p));
}
