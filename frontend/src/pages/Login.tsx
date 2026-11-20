// ============================================================
// SmartSite AI – Login page
// Three.js animated 3D scene · Dark / Light mode · FR / EN / AR
// ============================================================
import { Suspense, useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Eye, EyeOff, Building2, ArrowRight, Loader2, AlertCircle,
  Sun, Moon, Globe, ChevronDown, ArrowLeft, RefreshCw,
} from 'lucide-react';
import { isApiMode } from '@/lib/auth-config';
import { useAuthStore } from '@/stores/auth-store';
import { useUIStore, useTranslation, type Lang, type Theme } from '@/stores/ui-store';
import type { UserRole } from '@/types';
import { ROLE_LABELS, ROLE_COLORS, ROLE_DASHBOARD_REDIRECT } from '@/constants/permissions';
import { cn } from '@/lib/utils';

// Lazy 3D scene so it doesn't block the form render
import LoginScene from '@/components/3d/LoginScene';

// ── Demo accounts ────────────────────────────────────────────
const DEMO_ACCOUNTS: Array<{ email: string; role: UserRole; name: string; nameAr: string }> = [
  { email: 'admin@smartsite.tn',           role: 'SUPER_ADMIN',         name: 'Mohamed Ben Salah', nameAr: 'محمد بن صالح' },
  { email: 'director@smartsite.tn',        role: 'DIRECTOR',            name: 'Nadia Trabelsi',    nameAr: 'نادية الطرابلسي' },
  { email: 'project.manager@smartsite.tn', role: 'PROJECT_MANAGER',     name: 'Karim Mansour',     nameAr: 'كريم منصور' },
  { email: 'site.manager@smartsite.tn',    role: 'SITE_MANAGER',        name: 'Salma Hamdi',       nameAr: 'سلمى حمدي' },
  { email: 'procurement@smartsite.tn',     role: 'PROCUREMENT_MANAGER', name: 'Youssef Boughanmi', nameAr: 'يوسف بوغانمي' },
  { email: 'qhse@smartsite.tn',            role: 'QHSE_MANAGER',        name: 'Amira Rekik',       nameAr: 'أميرة ركيك' },
  { email: 'client@smartsite.tn',          role: 'CLIENT',              name: 'Tarek Chaabane',    nameAr: 'طارق شعبان' },
];

// ── Language selector dropdown ───────────────────────────────
const LANG_OPTIONS: Array<{ value: Lang; flag: string; label: string }> = [
  { value: 'fr', flag: '🇫🇷', label: 'Français' },
  { value: 'en', flag: '🇬🇧', label: 'English' },
  { value: 'ar', flag: '🇹🇳', label: 'العربية' },
];

function LangSelector() {
  const { lang, setLang } = useUIStore();
  const [open, setOpen] = useState(false);
  const current = LANG_OPTIONS.find(l => l.value === lang) ?? LANG_OPTIONS[0];

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-card/60 hover:bg-muted/60 text-sm transition-colors"
      >
        <Globe className="w-3.5 h-3.5 text-muted-foreground" />
        <span>{current.flag}</span>
        <span className="hidden sm:inline text-xs">{current.label}</span>
        <ChevronDown className={cn('w-3 h-3 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-10 w-36 glass-card border border-border shadow-xl z-50 overflow-hidden"
          >
            {LANG_OPTIONS.map(opt => (
              <button
                key={opt.value}
                type="button"
                onClick={() => { setLang(opt.value); setOpen(false); }}
                className={cn(
                  'w-full flex items-center gap-2.5 px-3 py-2.5 text-sm hover:bg-muted/50 transition-colors text-left',
                  lang === opt.value ? 'text-primary bg-primary/5' : 'text-foreground'
                )}
              >
                <span className="text-base">{opt.flag}</span>
                <span className="font-medium">{opt.label}</span>
                {lang === opt.value && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-primary" />}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Theme toggle button ──────────────────────────────────────
function ThemeToggle() {
  const { theme, toggleTheme } = useUIStore();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-card/60 hover:bg-muted/60 transition-colors"
    >
      <motion.div
        initial={false}
        animate={{ rotate: isDark ? 0 : 180 }}
        transition={{ duration: 0.4 }}
      >
        {isDark
          ? <Sun className="w-4 h-4 text-yellow-400" />
          : <Moon className="w-4 h-4 text-blue-400" />
        }
      </motion.div>
      <span className="hidden sm:inline text-xs text-muted-foreground">
        {isDark ? 'Clair' : 'Sombre'}
      </span>
    </button>
  );
}

// ── Stat card for left panel ─────────────────────────────────
function StatCard({ value, label }: { value: string; label: string }) {
  return (
    <div className="glass-card p-4 rounded-2xl">
      <div className="text-2xl font-bold gradient-text">{value}</div>
      <div className="text-xs text-muted-foreground mt-0.5">{label}</div>
    </div>
  );
}

// ── Main Login page ──────────────────────────────────────────
export default function Login() {
  const navigate = useNavigate();
  const {
    login, loginAsRole,
    loginChallenge, verifyLoginOtp, resendLoginOtp, cancelLoginOtp,
    requestPasswordReset, verifyResetOtp, resetPassword, cancelPasswordReset,
  } = useAuthStore();
  const { theme } = useUIStore();
  const { t, lang } = useTranslation();
  const isAr = lang === 'ar';
  const apiMode = isApiMode();

  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw]     = useState(false);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');

  const [otpCode, setOtpCode]         = useState('');
  const [otpError, setOtpError]       = useState('');
  const [otpLoading, setOtpLoading]   = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendsRemaining, setResendsRemaining] = useState<number | undefined>();

  // #F7: three explicit steps — request, reference + code from the email,
  // then the new password. No challenge reference is ever invented here.
  const [showReset, setShowReset]           = useState(false);
  const [resetStep, setResetStep]           = useState<'request' | 'verify' | 'password' | 'done'>('request');
  const [resetEmail, setResetEmail]         = useState('');
  const [resetReference, setResetReference] = useState('');
  const [resetCode, setResetCode]           = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [resetMessage, setResetMessage]     = useState('');
  const [resetError, setResetError]         = useState('');
  const [resetLoading, setResetLoading]     = useState(false);

  // The backend returns a cooldown in seconds. Keep the UI countdown in sync
  // with the active challenge (including after a successful resend).
  const challengeId = loginChallenge?.challengeId;
  const countdownActive = resendCooldown > 0;

  useEffect(() => {
    const challenge = useAuthStore.getState().loginChallenge;
    setResendCooldown(challenge?.resendCooldown ?? 0);
    setResendsRemaining(undefined);
  }, [challengeId]);

  useEffect(() => {
    if (!countdownActive) return;
    const timer = window.setInterval(() => {
      setResendCooldown(value => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdownActive]);

  const finishLogin = () => {
    const user = useAuthStore.getState().user;
    if (user) navigate(ROLE_DASHBOARD_REDIRECT[user.role] ?? '/dashboard');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const result = await login(email, password);
    setLoading(false);
    if (!result.success) {
      setError(result.error ?? 'Connexion échouée');
      return;
    }
    if (result.otpRequired) {
      // API mode: no session exists yet. The OTP panel replaces the form.
      setOtpCode('');
      setOtpError('');
      return;
    }
    finishLogin();
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpError('');
    setOtpLoading(true);
    const result = await verifyLoginOtp(otpCode.trim());
    setOtpLoading(false);
    if (!result.success) {
      setOtpError(result.error ?? 'Code de connexion invalide.');
      return;
    }
    finishLogin();
  };

  const handleResendOtp = async () => {
    setOtpError('');
    const result = await resendLoginOtp();
    if (!result.success) {
      setOtpError(result.error ?? 'Impossible de renvoyer le code.');
      return;
    }
    setOtpCode('');
    setResendCooldown(result.resendCooldown ?? loginChallenge?.resendCooldown ?? 0);
    setResendsRemaining(result.resendsRemaining);
  };

  const handleCancelOtp = () => {
    cancelLoginOtp();
    setOtpCode('');
    setOtpError('');
    setResendCooldown(0);
    setResendsRemaining(undefined);
    setError('');
  };

  const openReset = () => {
    cancelPasswordReset();
    setResetStep('request');
    setResetEmail('');
    setResetReference('');
    setResetCode('');
    setResetNewPassword('');
    setResetConfirmPassword('');
    setResetMessage('');
    setResetError('');
    setShowReset(true);
  };

  const closeReset = () => {
    cancelPasswordReset();
    setShowReset(false);
    setResetStep('request');
    setResetMessage('');
    setResetError('');
  };

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    setResetLoading(true);
    const result = await requestPasswordReset(resetEmail.trim());
    setResetLoading(false);
    setResetMessage(
      result.success
        ? (result.message ?? 'Si un compte existe avec cet email, un code a été envoyé.')
        : (result.error ?? 'Envoi impossible.'),
    );
    if (result.success) setResetStep('verify');
  };

  const handleResetVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    setResetLoading(true);
    const result = await verifyResetOtp(resetCode.trim(), resetReference.trim());
    setResetLoading(false);
    if (!result.success) {
      setResetError(result.error ?? 'Référence ou code invalide.');
      return;
    }
    setResetStep('password');
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    if (resetNewPassword !== resetConfirmPassword) {
      setResetError('Les mots de passe ne correspondent pas.');
      return;
    }
    setResetLoading(true);
    const result = await resetPassword(resetNewPassword);
    setResetLoading(false);
    if (!result.success) {
      setResetError(result.error ?? 'Mise à jour impossible.');
      return;
    }
    setResetStep('done');
    setResetMessage('Mot de passe mis à jour. Vous pouvez désormais vous connecter.');
  };

  const handleDemoLogin = async (acc: typeof DEMO_ACCOUNTS[0]) => {
    setError('');
    setLoading(true);
    const ok = await loginAsRole(acc.role);
    setLoading(false);
    if (!ok) {
      setError('Ce compte de démonstration est indisponible.');
      return;
    }
    navigate(ROLE_DASHBOARD_REDIRECT[acc.role] ?? '/dashboard');
  };

  const showOtp = apiMode && loginChallenge !== null;

  return (
    <div
      className={cn('min-h-screen flex flex-col', theme)}
      dir={isAr ? 'rtl' : 'ltr'}
      style={{ background: 'hsl(var(--background))' }}
    >
      {/* ── Top bar (theme + language) ── */}
      <div className="flex items-center justify-end gap-2 px-4 py-3 border-b border-border/50 bg-background/80 backdrop-blur z-20">
        <ThemeToggle />
        <LangSelector />
      </div>

      {/* ── Main content ── */}
      <div className="flex flex-1 min-h-0">

        {/* ── Left panel – 3D scene + branding ── */}
        <motion.div
          initial={{ opacity: 0, x: -50 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6 }}
          className="hidden lg:flex flex-col w-[520px] xl:w-[580px] flex-shrink-0 relative overflow-hidden"
          style={{ background: 'hsl(var(--sidebar-background))' }}
        >
          {/* 3D canvas fills the full panel */}
          <Suspense fallback={
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="flex flex-col items-center gap-3 text-muted-foreground">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
                <span className="text-xs">Chargement de la scène 3D…</span>
              </div>
            </div>
          }>
            <LoginScene
              className="absolute inset-0"
              style={{ width: '100%', height: '100%' }}
              theme={theme}
            />
          </Suspense>

          {/* Overlay gradient */}
          <div className="absolute inset-0 pointer-events-none"
            style={{ background: 'linear-gradient(to top, hsl(var(--sidebar-background) / 0.92) 0%, hsl(var(--sidebar-background) / 0.3) 40%, transparent 100%)' }}
          />

          {/* Content overlay */}
          <div className="relative z-10 flex flex-col h-full p-10 pointer-events-none">
            {/* Logo */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center overflow-hidden glow-green">
                <img src="/smartsite.png" alt="SmartSite AI" className="w-8 h-8 object-contain" />
              </div>
              <div>
                <div className="font-black text-lg gradient-text tracking-wide">SMARTSITE AI</div>
                <div className="text-[10px] text-muted-foreground uppercase tracking-widest">Intelligent Construction Platform</div>
              </div>
            </div>

            {/* Spacer */}
            <div className="flex-1" />

            {/* Tagline + stats */}
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5, duration: 0.7 }}
              className="pointer-events-auto"
            >
              <h2 className={cn('text-3xl xl:text-4xl font-extrabold mb-3 leading-tight', isAr && 'text-right')}>
                {t('login.tagline1')}<br />
                <span className="gradient-text">{t('login.tagline2')}</span>
              </h2>
              <p className={cn('text-muted-foreground text-sm mb-7 leading-relaxed max-w-xs', isAr && 'text-right')}>
                {t('login.taglineDesc')}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <StatCard value="8+"  label={t('login.stat.projects')} />
                <StatCard value="25+" label={t('login.stat.employees')} />
                <StatCard value="98%" label={t('login.stat.uptime')} />
                <StatCard value="7"   label={t('login.stat.ai')} />
              </div>
              <p className="text-[11px] text-muted-foreground/70 mt-6 text-center">
                {t('login.demoNote')}
              </p>
            </motion.div>
          </div>
        </motion.div>

        {/* ── Right panel – login form ── */}
        <div className="flex-1 flex items-center justify-center p-6 overflow-y-auto">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className={cn('w-full max-w-md', isAr && 'text-right')}
          >
            {/* Mobile logo */}
            <div className="lg:hidden flex items-center justify-between gap-2 mb-8">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center overflow-hidden">
                  <img src="/smartsite.png" alt="SmartSite AI" className="w-6 h-6 object-contain" />
                </div>
                <span className="font-black gradient-text tracking-wide">SMARTSITE AI</span>
              </div>
            </div>

            {/* Page title */}
            <h1 className="text-2xl font-bold mb-1">{t('login.title')}</h1>
            <p className="text-sm text-muted-foreground mb-7">{t('login.subtitle')}</p>

            {/* ── Two-step verification (API mode only) ── */}
            {showOtp && loginChallenge && (
              <form onSubmit={handleVerifyOtp} className="space-y-4 mb-6">
                <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 text-sm">
                  <p className="font-semibold">Vérification en deux étapes</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Code envoyé à <span dir="ltr" className="font-medium text-foreground">{loginChallenge.email}</span>
                  </p>
                </div>

                <AnimatePresence mode="wait">
                  {otpError && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="flex items-center gap-2 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm overflow-hidden"
                    >
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      {otpError}
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="space-y-1.5">
                  <label htmlFor="login-otp" className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Code de connexion
                  </label>
                  <input
                    id="login-otp"
                    data-testid="otp-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={otpCode}
                    onChange={e => setOtpCode(e.target.value)}
                    placeholder="123456"
                    required
                    dir="ltr"
                    className="w-full h-11 px-3 rounded-xl bg-muted/40 border border-border text-sm tracking-[0.3em] text-center placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all duration-200"
                  />
                </div>

                <button
                  type="submit"
                  disabled={otpLoading}
                  className="w-full h-11 rounded-xl bg-primary text-primary-foreground font-semibold flex items-center justify-center gap-2 hover:bg-primary/90 transition-all duration-200 disabled:opacity-60"
                >
                  {otpLoading
                    ? <Loader2 className="w-4 h-4 animate-spin" />
                    : 'Vérifier le code'}
                </button>

                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleCancelOtp}
                    className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resendCooldown > 0}
                    className="flex items-center gap-1.5 text-xs font-medium text-primary hover:underline disabled:text-muted-foreground disabled:no-underline disabled:cursor-not-allowed"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {resendCooldown > 0
                      ? `Renvoyer dans ${resendCooldown} s`
                      : 'Renvoyer le code'}
                  </button>
                </div>
                {resendsRemaining !== undefined && (
                  <p className="text-[11px] text-muted-foreground text-center">
                    {resendsRemaining} renvoi{resendsRemaining > 1 ? 's' : ''} restant{resendsRemaining > 1 ? 's' : ''}
                  </p>
                )}
              </form>
            )}

            {/* ── Login form ── */}
            {!showOtp && (
            <form onSubmit={handleSubmit} className="space-y-4 mb-6">
              <AnimatePresence mode="wait">
                {error && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex items-center gap-2 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm overflow-hidden"
                  >
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    {error}
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  {t('login.email')}
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="votre@email.tn"
                  required
                  dir="ltr"
                  className={cn(
                    'w-full h-10 px-3 rounded-xl bg-muted/40 border border-border text-sm',
                    'placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30',
                    'focus:border-primary/50 transition-all duration-200',
                    isAr && 'text-right'
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  {t('login.password')}
                </label>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    dir="ltr"
                    className={cn(
                      'w-full h-10 px-3 rounded-xl bg-muted/40 border border-border text-sm',
                      'placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30',
                      'focus:border-primary/50 transition-all duration-200',
                      isAr ? 'pl-10 text-right' : 'pr-10'
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw(!showPw)}
                    className={cn(
                      'absolute top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors',
                      isAr ? 'left-3' : 'right-3'
                    )}
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className={cn(
                  'w-full h-11 rounded-xl bg-primary text-primary-foreground font-semibold',
                  'flex items-center justify-center gap-2 hover:bg-primary/90 active:scale-[0.98]',
                  'transition-all duration-200 shadow-lg shadow-primary/20 disabled:opacity-60'
                )}
              >
                {loading
                  ? <Loader2 className="w-4 h-4 animate-spin" />
                  : <>
                      <span>{t('login.submit')}</span>
                      <ArrowRight className={cn('w-4 h-4', isAr && 'rotate-180')} />
                    </>
                }
              </button>
            </form>
            )}

            <p className="text-center text-xs text-muted-foreground mb-6">
              {t('login.register')}{' '}
              <Link to="/register" className="text-primary hover:underline font-medium">
                {t('login.registerLink')}
              </Link>
            </p>

            {/* ── Password reset: reference + code come from the email (#F7) ── */}
            {apiMode && !showOtp && (
              <div className="mb-6 p-3 rounded-xl border border-border">
                <button
                  type="button"
                  onClick={() => (showReset ? closeReset() : openReset())}
                  className="text-xs text-primary hover:underline"
                >
                  Mot de passe oublié ?
                </button>
                {showReset && (
                  <div className="mt-3 space-y-2">
                    {resetStep === 'request' && (
                      <form onSubmit={handleResetRequest} className="space-y-2">
                        <input
                          type="email"
                          value={resetEmail}
                          onChange={e => setResetEmail(e.target.value)}
                          placeholder="email@exemple.tn"
                          required
                          dir="ltr"
                          className="w-full h-10 px-3 rounded-xl bg-muted/40 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                        />
                        <button
                          type="submit"
                          disabled={resetLoading}
                          className="w-full h-9 rounded-xl border border-primary/40 text-primary text-xs font-semibold hover:bg-primary/5 disabled:opacity-60"
                        >
                          {resetLoading ? 'Envoi…' : 'Envoyer le code'}
                        </button>
                      </form>
                    )}

                    {resetStep === 'verify' && (
                      <form onSubmit={handleResetVerify} className="space-y-2">
                        <p className="text-[11px] text-muted-foreground">
                          Saisissez la référence et le code reçus par email. La réponse à la demande
                          reste volontairement générique : aucun identifiant n'est renvoyé par l'API.
                        </p>
                        <input
                          type="text"
                          value={resetReference}
                          onChange={e => setResetReference(e.target.value)}
                          placeholder="référence (24 caractères)"
                          required
                          dir="ltr"
                          className="w-full h-10 px-3 rounded-xl bg-muted/40 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                        />
                        <input
                          type="text"
                          inputMode="numeric"
                          value={resetCode}
                          onChange={e => setResetCode(e.target.value)}
                          placeholder="code reçu par email"
                          required
                          dir="ltr"
                          className="w-full h-10 px-3 rounded-xl bg-muted/40 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                        />
                        <button
                          type="submit"
                          disabled={resetLoading}
                          className="w-full h-9 rounded-xl border border-primary/40 text-primary text-xs font-semibold hover:bg-primary/5 disabled:opacity-60"
                        >
                          {resetLoading ? 'Vérification…' : 'Vérifier le code'}
                        </button>
                      </form>
                    )}

                    {resetStep === 'password' && (
                      <form onSubmit={handleResetPassword} className="space-y-2">
                        <input
                          type="password"
                          value={resetNewPassword}
                          onChange={e => setResetNewPassword(e.target.value)}
                          placeholder="nouveau mot de passe"
                          minLength={10}
                          required
                          className="w-full h-10 px-3 rounded-xl bg-muted/40 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                        />
                        <input
                          type="password"
                          value={resetConfirmPassword}
                          onChange={e => setResetConfirmPassword(e.target.value)}
                          placeholder="confirmer le mot de passe"
                          minLength={10}
                          required
                          className="w-full h-10 px-3 rounded-xl bg-muted/40 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                        />
                        <button
                          type="submit"
                          disabled={resetLoading}
                          className="w-full h-9 rounded-xl border border-primary/40 text-primary text-xs font-semibold hover:bg-primary/5 disabled:opacity-60"
                        >
                          {resetLoading ? 'Enregistrement…' : 'Enregistrer le nouveau mot de passe'}
                        </button>
                      </form>
                    )}

                    {resetStep === 'done' && (
                      <button
                        type="button"
                        onClick={closeReset}
                        className="w-full h-9 rounded-xl border border-primary/40 text-primary text-xs font-semibold hover:bg-primary/5"
                      >
                        Fermer
                      </button>
                    )}

                    {resetMessage && (
                      <p role="status" className="text-[11px] text-muted-foreground">
                        {resetMessage}
                      </p>
                    )}
                    {resetError && (
                      <p role="alert" className="text-[11px] text-destructive">
                        {resetError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ── Demo accounts (never shown against the real API) ── */}
            {!apiMode && (
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="flex-1 h-px bg-border" />
                <span className="text-xs text-muted-foreground whitespace-nowrap">{t('login.demoAccess')}</span>
                <div className="flex-1 h-px bg-border" />
              </div>

              <p className="text-[11px] text-muted-foreground mb-3 text-center">
                {t('login.demoPassword')}{' '}
                <code className="bg-muted/50 px-1.5 py-0.5 rounded font-mono text-foreground">Demo@2026</code>
              </p>

              <div className="space-y-1.5 max-h-72 overflow-y-auto pr-0.5">
                {DEMO_ACCOUNTS.map(acc => (
                  <motion.button
                    key={acc.role}
                    whileHover={{ x: isAr ? -3 : 3 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => handleDemoLogin(acc)}
                    className={cn(
                      'flex items-center gap-3 px-3 py-2.5 rounded-xl border border-border w-full',
                      'hover:border-primary/40 hover:bg-primary/5 transition-all duration-150',
                      isAr && 'flex-row-reverse text-right'
                    )}
                  >
                    {/* Avatar */}
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary/30 to-accent/30 border border-primary/20 flex items-center justify-center text-xs font-bold text-primary flex-shrink-0">
                      {(lang === 'ar' ? acc.nameAr : acc.name).split(' ').map(n => n[0]).join('').slice(0, 2)}
                    </div>

                    {/* Name + email */}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold truncate">
                        {lang === 'ar' ? acc.nameAr : acc.name}
                      </div>
                      <div className="text-[10px] text-muted-foreground truncate">{acc.email}</div>
                    </div>

                    {/* Role badge */}
                    <span className={cn(
                      'text-[9px] font-semibold px-1.5 py-0.5 rounded-full border flex-shrink-0',
                      ROLE_COLORS[acc.role]
                    )}>
                      {ROLE_LABELS[acc.role]}
                    </span>
                  </motion.button>
                ))}
              </div>
            </div>
            )}

          </motion.div>
        </div>
      </div>
    </div>
  );
}
