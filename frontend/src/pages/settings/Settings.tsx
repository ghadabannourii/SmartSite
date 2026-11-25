// ============================================================
// SmartSite AI – Paramètres
// Profil (usersMockService), mot de passe (auth-store),
// préférences de notifications et d'affichage via settingsService
// (API : /settings/preferences ; démo : localStorage).
// ============================================================
import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import {
  Settings as SettingsIcon, User, Bell, Shield, Globe, Moon, Sun, Save, KeyRound,
  Eye, EyeOff, CheckCircle2, Info, Lock, RotateCcw, ExternalLink,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Field, SelectInput, TextInput } from '@/components/common/FormFields';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { isApiMode } from '@/lib/auth-config';
import { DEMO_PASSWORD, useAuthStore } from '@/stores/auth-store';
import { ROLE_LABELS, ROLE_COLORS } from '@/constants/permissions';
import { settingsService } from '@/services/settings.service';
import {
  DEFAULT_PREFERENCES, NOTIF_TOGGLE_LABELS, PAGE_SIZE_OPTIONS,
  isWithinQuietHours, type NotifTopicKey, type NotificationToggleKey, type UserPreferences,
} from '@/services/mock/settings.mock-service';
import { cn } from '@/lib/utils';

const CHANNEL_KEYS: NotificationToggleKey[] = ['emailNotifs', 'pushNotifs'];
const TOPIC_KEYS: NotifTopicKey[] = ['projectUpdates', 'materialAlerts', 'incidentAlerts', 'procurementAlerts', 'aiInsights', 'systemUpdates'];

// Numéro tunisien : +216 optionnel puis 8 chiffres significatifs.
const TUNISIAN_PHONE = /^(\+216[\s.-]?)?([2-57-9]\d[\s.-]?){3}\d$/;

const profileSchema = z.object({
  firstName: z.string().min(2, 'Prénom requis (2 caractères minimum)'),
  lastName: z.string().min(2, 'Nom requis (2 caractères minimum)'),
  email: z.string().min(1, 'Email requis').email('Email invalide'),
  phone: z.string().min(1, 'Téléphone requis').regex(TUNISIAN_PHONE, 'Numéro tunisien invalide (ex. +216 95 123 456)'),
  jobTitle: z.string().max(60, 'Titre du poste : 60 caractères maximum').optional(),
  department: z.string().max(60, 'Département : 60 caractères maximum').optional(),
});
type ProfileValues = z.infer<typeof profileSchema>;
type ProfileErrors = Partial<Record<keyof ProfileValues, string>>;

/** The backend password policy is stricter than the demo one. */
const passwordSchemaFor = (apiMode: boolean) => z.object({
  current: z.string().min(1, 'Saisissez votre mot de passe actuel'),
  next: z.string().min(
    apiMode ? 10 : 8,
    apiMode
      ? 'Le nouveau mot de passe doit contenir au moins 10 caractères (politique du serveur).'
      : 'Le nouveau mot de passe doit contenir au moins 8 caractères',
  ).max(apiMode ? 128 : Number.MAX_SAFE_INTEGER, '128 caractères maximum.'),
  confirm: z.string().min(1, 'Confirmez le nouveau mot de passe'),
}).refine(values => values.next === values.confirm, {
  message: 'Les mots de passe ne correspondent pas',
  path: ['confirm'],
});
type PasswordValues = z.infer<ReturnType<typeof passwordSchemaFor>>;
type PasswordErrors = Partial<Record<keyof PasswordValues, string>>;

const LANGUAGES: Array<{ value: UserPreferences['language']; label: string; available: boolean; reason?: string }> = [
  { value: 'fr', label: '🇫🇷 Français', available: true },
  { value: 'en', label: '🇬🇧 English', available: false, reason: 'Interface disponible uniquement en français dans cette maquette.' },
  { value: 'ar', label: '🇹🇳 العربية', available: false, reason: 'Traduction arabe et mise en page RTL non livrées dans cette maquette.' },
];

const THEMES: Array<{ value: UserPreferences['theme']; label: string; icon: typeof Moon; available: boolean; reason?: string }> = [
  { value: 'dark', label: 'Sombre', icon: Moon, available: true },
  { value: 'light', label: 'Clair', icon: Sun, available: false, reason: 'Thème clair non livré : cette maquette s\'affiche uniquement en sombre.' },
];

// Le tsconfig de la maquette n'autorise pas l'import du package.json : ces valeurs
// sont des constantes figées déclarées ici, sauf le mode d'exécution relevé au runtime.
const systemRows = (apiMode: boolean): Array<{ label: string; value: string }> => [
  { label: 'Application', value: 'SmartSite AI' },
  { label: 'Version', value: 'Non versionnée (constante figée, package.json : 0.0.0)' },
  { label: 'Build', value: 'Vite + TypeScript (pipeline CI dans .github/workflows/ci.yml)' },
  { label: 'Stack', value: 'React 18 + Vite + Tailwind + shadcn/ui' },
  { label: 'Mode', value: apiMode ? 'API (NestJS)' : 'Démo (stockage local)' },
  { label: 'Backend', value: apiMode
    ? 'NestJS /api/v1 : authentification réelle, données métier à l’étape 3'
    : 'Aucun : services simulés côté navigateur' },
];

/** Comparaison des préférences hors horodatage pour détecter les modifications. */
const fingerprint = (p: UserPreferences) => JSON.stringify(p, (key, value) => (key === 'updatedAt' ? undefined : value));

function Toggle({ checked, onChange, label, disabled }: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-border/50 last:border-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        disabled={disabled}
        className={cn('relative w-10 h-5 rounded-full transition-colors disabled:opacity-40', checked ? 'bg-primary' : 'bg-muted')}
      >
        <div className={cn('absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform', checked && 'translate-x-5')} />
      </button>
    </div>
  );
}

export default function Settings() {
  const { user, updateUser, changePassword, hasPermission } = useAuthStore();
  const navigate = useNavigate();
  const userId = user?.id;
  const apiMode = isApiMode();

  // ── Profil ─────────────────────────────────────────────────
  const [profile, setProfile] = useState<ProfileValues>({
    firstName: user?.firstName ?? '',
    lastName: user?.lastName ?? '',
    email: user?.email ?? '',
    phone: user?.phone ?? '',
    jobTitle: user?.jobTitle ?? '',
    department: user?.department ?? '',
  });
  const [profileErrors, setProfileErrors] = useState<ProfileErrors>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // ── Mot de passe ───────────────────────────────────────────
  const [passwords, setPasswords] = useState<PasswordValues>({ current: '', next: '', confirm: '' });
  const [passwordErrors, setPasswordErrors] = useState<PasswordErrors>({});
  const [showPw, setShowPw] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);

  // ── Préférences ────────────────────────────────────────────
  const [prefs, setPrefs] = useState<UserPreferences | null>(null);
  const [draft, setDraft] = useState<UserPreferences | null>(null);
  const [prefsLoading, setPrefsLoading] = useState(true);
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  const reloadPrefs = useCallback(async () => {
    if (!userId) return;
    setPrefsLoading(true);
    try {
      const loaded = await settingsService.getPreferences(userId);
      setPrefs(loaded);
      setDraft(loaded);
    } finally {
      setPrefsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    reloadPrefs();
  }, [reloadPrefs]);

  const patchDraft = (patch: Partial<UserPreferences>) => {
    setDraft(current => (current ? { ...current, ...patch } : current));
  };

  const dirty = Boolean(draft && prefs && fingerprint(draft) !== fingerprint(prefs));

  const savePreferences = async () => {
    if (!userId || !draft) return;
    setPrefsSaving(true);
    try {
      const savedPrefs = await settingsService.savePreferences(userId, draft);
      setPrefs(savedPrefs);
      setDraft(savedPrefs);
      toast.success(apiMode ? 'Préférences enregistrées' : 'Préférences enregistrées dans ce navigateur');
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Enregistrement impossible');
    } finally {
      setPrefsSaving(false);
    }
  };

  const confirmResetPreferences = async () => {
    if (!userId) return;
    const reset = await settingsService.resetPreferences(userId);
    setPrefs(reset);
    setDraft(reset);
    toast.info('Préférences revenues aux valeurs par défaut');
  };

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = profileSchema.safeParse(profile);
    if (!parsed.success) {
      const mapped: ProfileErrors = {};
      parsed.error.issues.forEach(issue => { mapped[issue.path[0] as keyof ProfileValues] = issue.message; });
      setProfileErrors(mapped);
      toast.error('Corrigez les champs signalés');
      return;
    }
    setProfileErrors({});
    setSaving(true);
    try {
      await updateUser({
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        email: parsed.data.email.trim().toLowerCase(),
        phone: parsed.data.phone,
        jobTitle: parsed.data.jobTitle || undefined,
        department: parsed.data.department || undefined,
      });
      setSaved(true);
      window.setTimeout(() => setSaved(false), 3000);
      toast.success('Profil mis à jour');
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Mise à jour impossible');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = passwordSchemaFor(apiMode).safeParse(passwords);
    if (!parsed.success) {
      const mapped: PasswordErrors = {};
      parsed.error.issues.forEach(issue => { mapped[issue.path[0] as keyof PasswordValues] = issue.message; });
      setPasswordErrors(mapped);
      return;
    }
    setPasswordErrors({});
    setPwSaving(true);
    const result = await changePassword({ current: passwords.current, next: passwords.next });
    setPwSaving(false);
    if (!result.success) {
      const message = result.error ?? 'Modification impossible';
      setPasswordErrors({ [message.toLowerCase().includes('incorrect') ? 'current' : 'next']: message });
      toast.error(message);
      return;
    }
    setPasswords({ current: '', next: '', confirm: '' });
    toast.success(`Mot de passe modifié pour ${user?.email}`);
  };

  if (!user) {
    return (
      <DashboardLayout>
        <PageHeader title="Paramètres" subtitle="Gérer votre profil et préférences" icon={<SettingsIcon className="w-5 h-5" />} />
        <div className="glass-card p-5 text-sm text-muted-foreground">Session expirée : reconnectez-vous pour accéder aux paramètres.</div>
      </DashboardLayout>
    );
  }

  if (!draft) {
    return (
      <DashboardLayout>
        <PageHeader title="Paramètres" subtitle="Gérer votre profil et préférences" icon={<SettingsIcon className="w-5 h-5" />} />
        <div className="grid gap-3">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="glass-card p-5 h-24 animate-pulse" />)}
        </div>
      </DashboardLayout>
    );
  }

  const mutedTopics = TOPIC_KEYS.filter(key => !draft[key]);
  const quietNow = isWithinQuietHours(draft);
  const setToggle = (key: NotificationToggleKey, value: boolean) => patchDraft({ [key]: value } as Partial<UserPreferences>);

  return (
    <DashboardLayout>
      <PageHeader title="Paramètres" subtitle="Gérer votre profil et préférences" icon={<SettingsIcon className="w-5 h-5" />} />

      <div className="grid lg:grid-cols-4 gap-6">
        {/* Profil */}
        <div className="glass-card p-5 text-center lg:col-span-1 h-fit">
          <div className="w-20 h-20 rounded-full bg-primary/20 border-2 border-primary/30 flex items-center justify-center text-2xl font-bold text-primary mx-auto mb-3">
            {user.firstName[0]}{user.lastName[0]}
          </div>
          <h3 className="font-bold">{user.firstName} {user.lastName}</h3>
          <p className="text-xs text-muted-foreground mt-0.5">{user.jobTitle ?? '—'}</p>
          <span className={cn('mt-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border', ROLE_COLORS[user.role])}>
            {ROLE_LABELS[user.role]}
          </span>
          <div className="mt-4 text-left space-y-1.5 text-xs text-muted-foreground">
            <p>📧 {user.email}</p>
            <p>📱 {user.phone}</p>
            <p>🏢 {user.department ?? '—'}</p>
            <p>📅 Membre depuis {new Date(user.createdAt).toLocaleDateString('fr-FR')}</p>
          </div>
        </div>

        {/* Onglets */}
        <div className="lg:col-span-3">
          <Tabs defaultValue="profile">
            <TabsList className="glass-card p-1 mb-5 flex-wrap h-auto">
              <TabsTrigger value="profile" className="text-xs"><User className="w-3.5 h-3.5 mr-1" />Profil</TabsTrigger>
              <TabsTrigger value="security" className="text-xs"><Shield className="w-3.5 h-3.5 mr-1" />Sécurité</TabsTrigger>
              <TabsTrigger value="notifications" className="text-xs"><Bell className="w-3.5 h-3.5 mr-1" />Notifications</TabsTrigger>
              <TabsTrigger value="preferences" className="text-xs"><Globe className="w-3.5 h-3.5 mr-1" />Préférences</TabsTrigger>
            </TabsList>

            <TabsContent value="profile">
              <form onSubmit={handleSaveProfile} className="glass-card p-5">
                <h3 className="font-semibold mb-4">Informations personnelles</h3>
                <div className="grid sm:grid-cols-2 gap-4 mb-4">
                  <Field label="Prénom" required error={profileErrors.firstName}>
                    <TextInput value={profile.firstName} onChange={e => setProfile(p => ({ ...p, firstName: e.target.value }))} invalid={!!profileErrors.firstName} />
                  </Field>
                  <Field label="Nom" required error={profileErrors.lastName}>
                    <TextInput value={profile.lastName} onChange={e => setProfile(p => ({ ...p, lastName: e.target.value }))} invalid={!!profileErrors.lastName} />
                  </Field>
                  <Field label="Email" required error={profileErrors.email} hint="Sert d'identifiant de connexion">
                    <TextInput type="email" value={profile.email} onChange={e => setProfile(p => ({ ...p, email: e.target.value }))} invalid={!!profileErrors.email} />
                  </Field>
                  <Field label="Téléphone" required error={profileErrors.phone}>
                    <TextInput value={profile.phone} onChange={e => setProfile(p => ({ ...p, phone: e.target.value }))} placeholder="+216 95 123 456" invalid={!!profileErrors.phone} />
                  </Field>
                  <Field label="Titre du poste" error={profileErrors.jobTitle}>
                    <TextInput value={profile.jobTitle ?? ''} onChange={e => setProfile(p => ({ ...p, jobTitle: e.target.value }))} placeholder="Chef de Chantier" invalid={!!profileErrors.jobTitle} />
                  </Field>
                  <Field label="Département" error={profileErrors.department}>
                    <TextInput value={profile.department ?? ''} onChange={e => setProfile(p => ({ ...p, department: e.target.value }))} placeholder="Génie Civil" invalid={!!profileErrors.department} />
                  </Field>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60"
                  >
                    {saved ? <><CheckCircle2 className="w-4 h-4" />Enregistré</> : saving ? 'Enregistrement…' : <><Save className="w-4 h-4" />Enregistrer</>}
                  </button>
                  <p className="text-[11px] text-muted-foreground">
                    {apiMode
                      ? 'Mise à jour via PATCH /users : aucun identifiant de démonstration n’est envoyé au backend.'
                      : 'Enregistré dans le compte stocké de ce navigateur.'}
                  </p>
                </div>
              </form>
            </TabsContent>

            <TabsContent value="security">
              <div className="glass-card p-5">
                <h3 className="font-semibold mb-1">Changer le mot de passe</h3>
                <p className="text-xs text-muted-foreground mb-4">
                  {apiMode ? (
                    <>Le mot de passe est modifié via l’API NestJS. Le serveur applique sa politique (10 à 128 caractères) et l’identité est déduite du jeton d’accès. Le sésame de démonstration n’est pas utilisé.</>
                  ) : (
                    <>La maquette ne conserve qu'une empreinte (SHA-256 avec sel) du mot de passe des comptes inscrits dans ce navigateur.
                    Le sésame de démonstration <span className="text-foreground font-medium">{DEMO_PASSWORD}</span> n'est accepté
                    que pour les comptes pré-alimentés ; il n'est pas valable pour un compte inscrit.</>
                  )}
                </p>
                <form onSubmit={handleChangePassword} className="space-y-3 max-w-sm">
                  <Field label="Mot de passe actuel" required error={passwordErrors.current}>
                    <div className="relative">
                      <TextInput
                        type={showPw ? 'text' : 'password'}
                        value={passwords.current}
                        onChange={e => { setPasswords(p => ({ ...p, current: e.target.value })); setPasswordErrors(e => ({ ...e, current: undefined })); }}
                        autoComplete="current-password"
                        invalid={!!passwordErrors.current}
                        className="pr-9"
                      />
                      <button type="button" onClick={() => setShowPw(v => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground">
                        {showPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </Field>
                  <Field label="Nouveau mot de passe" required error={passwordErrors.next} hint={apiMode ? '10 caractères minimum (serveur)' : '8 caractères minimum'}>
                    <TextInput
                      type={showPw ? 'text' : 'password'}
                      value={passwords.next}
                      onChange={e => { setPasswords(p => ({ ...p, next: e.target.value })); setPasswordErrors(err => ({ ...err, next: undefined })); }}
                      autoComplete="new-password"
                      invalid={!!passwordErrors.next}
                    />
                  </Field>
                  <Field label="Confirmer le nouveau mot de passe" required error={passwordErrors.confirm}>
                    <TextInput
                      type={showPw ? 'text' : 'password'}
                      value={passwords.confirm}
                      onChange={e => { setPasswords(p => ({ ...p, confirm: e.target.value })); setPasswordErrors(err => ({ ...err, confirm: undefined })); }}
                      autoComplete="new-password"
                      invalid={!!passwordErrors.confirm}
                    />
                  </Field>
                  <button
                    type="submit"
                    disabled={pwSaving}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60"
                  >
                    <KeyRound className="w-4 h-4" /> {pwSaving ? 'Modification…' : 'Modifier le mot de passe'}
                  </button>
                </form>

                <div className="mt-6 pt-4 border-t border-border">
                  <h4 className="text-sm font-medium mb-3">Sessions actives</h4>
                  <div className="glass-card p-3 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center"><Shield className="w-4 h-4 text-primary" /></div>
                    <div>
                      <p className="text-xs font-medium">Session actuelle</p>
                      <p className="text-[10px] text-muted-foreground">
                        {apiMode ? 'Session vérifiée par le backend NestJS (jeton en mémoire, rafraîchissement en cookie HttpOnly).' : 'Chrome / Windows · IP: 192.168.1.xx (simulé)'}
                      </p>
                    </div>
                    <div className="ml-auto w-2 h-2 rounded-full bg-green-400" />
                  </div>
                </div>

                <div className="mt-5 rounded-xl border border-border bg-muted/20 p-4">
                  <h4 className="flex items-center gap-2 text-sm font-medium mb-2"><Lock className="w-4 h-4 text-primary" />{apiMode ? 'Sécurité de la session' : 'Sécurité de la démo'}</h4>
                  <ul className="space-y-1.5 text-xs text-muted-foreground list-disc pl-4">
                    <li>La matrice RBAC (rôles + dérogations par utilisateur) se gère sur la page <span className="text-foreground">/permissions</span>.</li>
                    {apiMode ? (
                      <>
                        <li>Les droits sont appliqués côté serveur sur chaque route <span className="text-foreground">/api/v1</span>.</li>
                        <li>Le mot de passe est vérifié par l’API et changé via <span className="text-foreground">/auth/change-password</span>.</li>
                      </>
                    ) : (
                      <>
                        <li>Comme l'annonce la bannière de l'application, les droits sont contrôlés côté navigateur : ils n'ont aucune valeur réelle.</li>
                        <li>Mots de passe et données restent en texte lisible dans <span className="text-foreground">localStorage</span> (clés <span className="text-foreground">smartsite_*</span>) et ne quittent jamais ce poste.</li>
                      </>
                    )}
                  </ul>
                  {hasPermission('permissions.read') ? (
                    <button
                      onClick={() => navigate('/permissions')}
                      className="mt-3 flex items-center gap-2 text-xs text-primary hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />Ouvrir la matrice des permissions
                    </button>
                  ) : (
                    <p className="mt-3 text-[11px] text-muted-foreground/70">Votre rôle ne dispose pas du droit permissions.read : la matrice reste inaccessible.</p>
                  )}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="notifications">
              <div className="glass-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <h3 className="font-semibold">Préférences de notifications</h3>
                  <PreferencesStatusBar dirty={dirty} updatedAt={prefs?.updatedAt} loading={prefsLoading} />
                </div>

                {prefsLoading ? (
                  <div className="space-y-3">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-10 rounded-xl bg-muted/30 animate-pulse" />)}</div>
                ) : (
                  <>
                    <h4 className="text-[11px] uppercase tracking-wide text-muted-foreground mt-2 mb-1">Canaux de réception</h4>
                    <div>
                      {CHANNEL_KEYS.map(key => (
                        <Toggle key={key} label={NOTIF_TOGGLE_LABELS[key]} checked={draft[key]} onChange={v => setToggle(key, v)} />
                      ))}
                    </div>

                    <h4 className="text-[11px] uppercase tracking-wide text-muted-foreground mt-5 mb-1">Thèmes d'alerte</h4>
                    <div>
                      {TOPIC_KEYS.map(key => (
                        <Toggle key={key} label={NOTIF_TOGGLE_LABELS[key]} checked={draft[key]} onChange={v => setToggle(key, v)} />
                      ))}
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-2">
                      Un thème désactivé masque les notifications correspondantes dans la page Notifications.
                      {mutedTopics.length > 0 && <> Thèmes actuellement masqués : {mutedTopics.map(key => NOTIF_TOGGLE_LABELS[key]).join(', ')}.</>}
                    </p>

                    <h4 className="text-sm font-medium mt-5 mb-2">Période de silence</h4>
                    <Toggle label="Activer une période de silence" checked={draft.quietHours.enabled} onChange={v => patchDraft({ quietHours: { ...draft.quietHours, enabled: v } })} />
                    <div className="grid sm:grid-cols-2 gap-3 mt-3">
                      <Field label="Début">
                        <TextInput
                          type="time"
                          value={draft.quietHours.start}
                          disabled={!draft.quietHours.enabled}
                          onChange={e => patchDraft({ quietHours: { ...draft.quietHours, start: e.target.value } })}
                        />
                      </Field>
                      <Field label="Fin">
                        <TextInput
                          type="time"
                          value={draft.quietHours.end}
                          disabled={!draft.quietHours.enabled}
                          onChange={e => patchDraft({ quietHours: { ...draft.quietHours, end: e.target.value } })}
                        />
                      </Field>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-2">
                      {draft.quietHours.enabled
                        ? <>Enregistrée et appliquée en page Notifications : {quietNow ? `silence en cours jusqu'à ${draft.quietHours.end}.` : `silence de ${draft.quietHours.start} à ${draft.quietHours.end}.`}</>
                        : 'Aucune période de silence : la page Notifications affiche un bandeau dès que vous l\'activez.'}
                    </p>

                    <Field label="Notifications affichées par page" className="mt-5 max-w-xs">
                      <SelectInput
                        value={String(draft.pageSize)}
                        onChange={e => patchDraft({ pageSize: Number(e.target.value) })}
                        options={PAGE_SIZE_OPTIONS.map(size => ({ value: String(size), label: `${size} par page` }))}
                      />
                    </Field>

                    <div className="flex flex-wrap items-center gap-3 mt-5">
                      <button
                        onClick={savePreferences}
                        disabled={!dirty || prefsSaving}
                        className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
                      >
                        <Save className="w-4 h-4" /> {prefsSaving ? 'Enregistrement…' : 'Enregistrer les préférences'}
                      </button>
                      <button
                        onClick={() => setResetOpen(true)}
                        className="flex items-center gap-2 px-3 py-2 rounded-xl border border-border text-sm text-muted-foreground hover:bg-muted/50"
                      >
                        <RotateCcw className="w-4 h-4" /> Valeurs par défaut
                      </button>
                      {!dirty && <span className="text-[11px] text-muted-foreground">Aucune modification en attente.</span>}
                    </div>
                  </>
                )}
              </div>
            </TabsContent>

            <TabsContent value="preferences">
              <div className="glass-card p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">Affichage et langue</h3>
                  <PreferencesStatusBar dirty={dirty} updatedAt={prefs?.updatedAt} loading={prefsLoading} />
                </div>

                <div>
                  <h4 className="font-semibold mb-3">Langue</h4>
                  <div className="flex flex-wrap gap-2">
                    {LANGUAGES.map(lang => (
                      <button
                        key={lang.value}
                        type="button"
                        onClick={() => { if (lang.available) patchDraft({ language: lang.value }); }}
                        disabled={!lang.available}
                        title={lang.reason}
                        aria-disabled={!lang.available}
                        className={cn(
                          'px-4 py-2 rounded-xl text-sm border transition-colors',
                          draft.language === lang.value ? 'bg-primary/10 border-primary/30 text-primary' : 'border-border text-muted-foreground hover:border-primary/20',
                          !lang.available && 'opacity-40 cursor-not-allowed hover:border-border',
                        )}
                      >
                        {lang.label}{draft.language === lang.value && ' (actif)'}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-2">
                    {LANGUAGES.filter(l => !l.available).map(l => l.reason).join(' ')} Le choix est persisté avec vos préférences.
                  </p>
                </div>

                <div>
                  <h4 className="font-semibold mb-3">Thème</h4>
                  <div className="flex flex-wrap gap-2">
                    {THEMES.map(theme => {
                      const Icon = theme.icon;
                      return (
                        <button
                          key={theme.value}
                          type="button"
                          onClick={() => { if (theme.available) patchDraft({ theme: theme.value }); }}
                          disabled={!theme.available}
                          title={theme.reason}
                          aria-disabled={!theme.available}
                          className={cn(
                            'flex items-center gap-2 px-4 py-2 rounded-xl text-sm border transition-colors',
                            draft.theme === theme.value ? 'bg-primary/10 border-primary/30 text-primary' : 'border-border text-muted-foreground hover:border-primary/20',
                            !theme.available && 'opacity-40 cursor-not-allowed hover:border-border',
                          )}
                        >
                          <Icon className="w-4 h-4" /> {theme.label}{draft.theme === theme.value && ' (actif)'}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-2">{THEMES.find(t => !t.available)?.reason}</p>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    onClick={savePreferences}
                    disabled={!dirty || prefsSaving}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" /> {prefsSaving ? 'Enregistrement…' : 'Enregistrer les préférences'}
                  </button>
                  {dirty && <span className="text-[11px] text-orange-400">Modifications non enregistrées.</span>}
                </div>

                <div className="pt-4 border-t border-border">
                  <h3 className="font-semibold text-sm mb-1 flex items-center gap-2"><Info className="w-4 h-4 text-primary" />Informations système</h3>
                  <div className="grid sm:grid-cols-2 gap-2 text-xs text-muted-foreground">
                    {systemRows(apiMode).map(row => (
                      <p key={row.label}>{row.label} : <span className="text-foreground">{row.value}</span></p>
                    ))}
                    <p>Mode d'exécution : <span className="text-foreground">{import.meta.env.MODE}</span> (seule valeur relevée à l'exécution)</p>
                  </div>
                  <p className="text-[11px] text-muted-foreground/70 mt-3">
                    {apiMode
                      ? 'L’identité et les permissions proviennent de l’API NestJS. Seules les préférences d’affichage restent locales ; les données métier seront branchées à l’étape 3.'
                      : <>Les valeurs ci-dessus sont des constantes figées du code de la maquette, à l'exception du mode d'exécution.
                      Toutes les données du site (profil, préférences, entités) vivent uniquement dans le localStorage de ce navigateur
                      et ne quittent jamais votre poste.</>}
                  </p>
                  <p className="text-[11px] text-muted-foreground/70 mt-1">
                    Jeu par défaut des préférences : {DEFAULT_PREFERENCES.pageSize} notifications par page, silence {DEFAULT_PREFERENCES.quietHours.start}–{DEFAULT_PREFERENCES.quietHours.end}.
                  </p>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </div>

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Revenir aux préférences par défaut ?"
        description="Vos réglages de notifications, de période de silence et d'affichage pour ce compte seront effacés de ce navigateur et remplacés par les valeurs d'origine."
        confirmLabel="Réinitialiser"
        cancelLabel="Garder mes réglages"
        variant="destructive"
        onConfirm={() => { confirmResetPreferences(); }}
      />
    </DashboardLayout>
  );
}

function PreferencesStatusBar({ dirty, updatedAt, loading }: { dirty: boolean; updatedAt?: string; loading: boolean }) {
  if (loading) return <span className="text-[11px] text-muted-foreground">Chargement des préférences…</span>;
  return (
    <div className="text-right">
      <p className={cn('text-[11px] font-medium', dirty ? 'text-orange-400' : 'text-muted-foreground')}>
        {dirty ? 'Modifications non enregistrées' : 'Préférences enregistrées'}
      </p>
      <p className="text-[10px] text-muted-foreground/70">
        {updatedAt ? `Dernier enregistrement : ${new Date(updatedAt).toLocaleString('fr-FR')}` : 'Aucun enregistrement pour ce compte (valeurs par défaut)'}
      </p>
    </div>
  );
}
