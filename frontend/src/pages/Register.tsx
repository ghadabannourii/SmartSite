// ============================================================
// SmartSite AI – Inscription
// Crée réellement un compte portail client dans l'annuaire simulé,
// puis connecte l'utilisateur avec le mot de passe choisi.
// ============================================================
import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Building2, ArrowRight, Loader2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { isApiMode } from '@/lib/auth-config';
import { useAuthStore } from '@/stores/auth-store';

// Constraints mirror the real RegisterDto in API mode. Demo mode keeps its
// original looser rules so the existing local-only flow is unchanged.
const API_PHONE = /^\+?[0-9\s().-]{8,25}$/;
const DEMO_PHONE = /^[0-9+\s]{8,15}$/;

const schemaFor = (apiMode: boolean) => z.object({
  firstName: z.string().min(2, 'Prénom trop court.').max(apiMode ? 80 : Number.MAX_SAFE_INTEGER, 'Prénom trop long.'),
  lastName: z.string().min(2, 'Nom trop court.').max(apiMode ? 80 : Number.MAX_SAFE_INTEGER, 'Nom trop long.'),
  email: z.string().email('Adresse email invalide.').max(apiMode ? 160 : Number.MAX_SAFE_INTEGER, 'Adresse email trop longue.'),
  phone: z.string().regex(
    apiMode ? API_PHONE : DEMO_PHONE,
    apiMode
      ? 'Téléphone invalide (8 à 25 caractères, chiffres, espaces, +, (), . ou -).'
      : 'Téléphone invalide (8 à 15 caractères).',
  ),
  password: z.string().min(
    apiMode ? 10 : 8,
    apiMode ? '10 caractères minimum (politique du serveur).' : '8 caractères minimum.',
  ).max(apiMode ? 128 : Number.MAX_SAFE_INTEGER, '128 caractères maximum.'),
  confirm: z.string(),
}).refine(v => v.password === v.confirm, {
  message: 'Les mots de passe ne correspondent pas.',
  path: ['confirm'],
});

type Errors = Partial<Record<keyof z.infer<ReturnType<typeof schemaFor>>, string>>;

export default function RegisterPage() {
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '', confirm: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);
  const { register } = useAuthStore();
  const navigate = useNavigate();
  const apiMode = isApiMode();

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm(prev => ({ ...prev, [key]: e.target.value }));
    setErrors(prev => ({ ...prev, [key]: undefined }));
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schemaFor(apiMode).safeParse(form);
    if (!parsed.success) {
      const next: Errors = {};
      parsed.error.issues.forEach(issue => { next[issue.path[0] as keyof Errors] = issue.message; });
      setErrors(next);
      return;
    }
    setLoading(true);
    const result = await register(form);
    setLoading(false);
    if (result.success) {
      if (apiMode) {
        // The backend returns { registered, message, email } only: no session,
        // no user. Never navigate to the portal as if registration had logged in.
        toast.success('Compte créé', {
          description: result.message ?? 'Vérifiez votre email avant de vous connecter.',
        });
        navigate('/login');
        return;
      }
      toast.success('Compte créé', { description: 'Votre portail client est prêt.' });
      navigate('/client/overview');
    } else {
      setErrors({ email: result.error });
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-6 bg-background">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
        <div className="flex items-center gap-2 mb-8 justify-center">
          <div className="w-9 h-9 rounded-xl bg-primary/20 flex items-center justify-center">
            <Building2 className="w-5 h-5 text-primary" />
          </div>
          <span className="text-xl font-bold gradient-text">SMARTSITE AI</span>
        </div>

        <div className="glass-card p-8">
          <h1 className="text-2xl font-bold mb-1 text-center">Créer un compte</h1>
          <p className="text-muted-foreground text-sm mb-6 text-center">
            Accès portail client : suivi de vos chantiers, avancement et documents.
          </p>

          <form onSubmit={handleRegister} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Prénom" error={errors.firstName}>
                <Input value={form.firstName} onChange={set('firstName')} placeholder="Amira" className="h-10 bg-muted/50 border-border" />
              </Field>
              <Field label="Nom" error={errors.lastName}>
                <Input value={form.lastName} onChange={set('lastName')} placeholder="Trabelsi" className="h-10 bg-muted/50 border-border" />
              </Field>
            </div>
            <Field label="Email" error={errors.email}>
              <Input type="email" value={form.email} onChange={set('email')} placeholder="vous@entreprise.tn" className="h-10 bg-muted/50 border-border" />
            </Field>
            <Field label="Téléphone" error={errors.phone}>
              <Input value={form.phone} onChange={set('phone')} placeholder="+216 20 000 000" className="h-10 bg-muted/50 border-border" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Mot de passe" error={errors.password}>
                <Input type="password" value={form.password} onChange={set('password')} placeholder="••••••••" className="h-10 bg-muted/50 border-border" />
              </Field>
              <Field label="Confirmation" error={errors.confirm}>
                <Input type="password" value={form.confirm} onChange={set('confirm')} placeholder="••••••••" className="h-10 bg-muted/50 border-border" />
              </Field>
            </div>

            <Button type="submit" disabled={loading} className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground">
              {loading
                ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Création du compte…</>
                : <>Créer mon compte <ArrowRight className="w-4 h-4 ml-2" /></>}
            </Button>
          </form>

          <p className="text-[11px] text-muted-foreground/70 mt-4 flex items-start gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
            {apiMode
              ? 'Compte créé via l’API NestJS. Un email de vérification est envoyé ; aucune session n’est ouverte automatiquement.'
              : 'Démonstration sans backend : le compte est enregistré dans le stockage local de ce navigateur.'}
          </p>

          <p className="text-center text-sm text-muted-foreground mt-4">
            Déjà inscrit ?{' '}
            <Link to="/login" className="text-primary hover:underline">Se connecter</Link>
          </p>
        </div>
      </motion.div>
    </div>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label}</label>
      {children}
      {error && <p className="text-[11px] text-destructive">{error}</p>}
    </div>
  );
}
