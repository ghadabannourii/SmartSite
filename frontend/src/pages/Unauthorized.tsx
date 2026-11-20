import { Link } from 'react-router-dom';
import { ShieldOff, ArrowLeft } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { homePathForUser } from '@/utils/home-route';

export default function Unauthorized() {
  const user = useAuthStore(s => s.user);
  const home = homePathForUser(user);
  const label = !user
    ? 'Retour à la connexion'
    : user.role === 'CLIENT'
      ? 'Retour à mon portail'
      : 'Retour au tableau de bord';

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="text-center">
        <div className="w-20 h-20 rounded-2xl bg-destructive/10 border border-destructive/20 flex items-center justify-center mx-auto mb-6">
          <ShieldOff className="w-10 h-10 text-destructive" />
        </div>
        <h1 className="text-3xl font-bold mb-2">Accès refusé</h1>
        <p className="text-muted-foreground mb-8 max-w-sm">
          Vous n'avez pas les permissions nécessaires pour accéder à cette page.
          Contactez votre administrateur.
        </p>
        <Link
          to={home}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary/10 border border-primary/20 text-primary hover:bg-primary/20 transition-colors text-sm font-medium"
        >
          <ArrowLeft className="w-4 h-4" />
          {label}
        </Link>
      </div>
    </div>
  );
}
