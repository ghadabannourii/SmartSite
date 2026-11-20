import { useState, useEffect, useCallback } from 'react';
import { Bell, Check, CheckCheck, Trash2, Filter, Settings2, VolumeX } from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState } from '@/components/common/EmptyState';
import { notificationsMockService } from '@/services/mock/notifications.mock-service';
import {
  DEFAULT_PREFERENCES, MUTABLE_CATEGORIES, isCategoryMuted, isWithinQuietHours,
  settingsMockService, type UserPreferences,
} from '@/services/mock/settings.mock-service';
import { useAuthStore } from '@/stores/auth-store';
import type { Notification } from '@/types';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useNavigate } from 'react-router-dom';

const CATEGORY_LABELS: Record<string, string> = {
  project: 'Projet', material: 'Matériaux', procurement: 'Achats', incident: 'Incidents',
  task: 'Tâches', system: 'Système', ai: 'IA', stock: 'Stocks', quality: 'Qualité', security: 'Sécurité',
};

const CATEGORY_COLORS: Record<string, string> = {
  project: 'bg-primary/10 text-primary',
  material: 'bg-orange-500/10 text-orange-400',
  procurement: 'bg-cyan-500/10 text-cyan-400',
  incident: 'bg-red-500/10 text-red-400',
  task: 'bg-blue-500/10 text-blue-400',
  system: 'bg-muted/50 text-muted-foreground',
  ai: 'bg-purple-500/10 text-purple-400',
  stock: 'bg-orange-500/10 text-orange-400',
  quality: 'bg-red-500/10 text-red-400',
  security: 'bg-red-500/10 text-red-400',
};

const PRIORITY_DOT: Record<string, string> = {
  urgent: 'bg-destructive', high: 'bg-orange-400', medium: 'bg-yellow-400', low: 'bg-muted-foreground',
};

function timeAgo(date: string) {
  const now = new Date().getTime();
  const d = new Date(date).getTime();
  const diff = now - d;
  if (diff < 60000) return 'À l\'instant';
  if (diff < 3600000) return `Il y a ${Math.floor(diff / 60000)} min`;
  if (diff < 86400000) return `Il y a ${Math.floor(diff / 3600000)} h`;
  return new Date(date).toLocaleDateString('fr-FR');
}

export default function Notifications() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [prefs, setPrefs] = useState<UserPreferences | null>(null);
  const [pages, setPages] = useState(1);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [data, savedPrefs] = await Promise.all([
      notificationsMockService.list(user.id),
      settingsMockService.getPreferences(user.id),
    ]);
    setNotifications(data);
    setPrefs(savedPrefs);
    setLoading(false);
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const markRead = async (id: string) => {
    if (!user) return;
    await notificationsMockService.markAsRead(id, user.id);
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  };

  const markAllRead = async () => {
    if (!user) return;
    await notificationsMockService.markAllAsRead(user.id);
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    toast.success('Toutes les notifications marquées comme lues');
  };

  const deleteNotif = async (id: string) => {
    if (!user) return;
    await notificationsMockService.delete(id, user.id);
    setNotifications(prev => prev.filter(n => n.id !== id));
    toast.success('Notification supprimée');
  };

  const visible = notifications.filter(n => !isCategoryMuted(prefs, n.category));
  const filtered = visible.filter(n => {
    if (filter === 'unread' && n.read) return false;
    if (categoryFilter && n.category !== categoryFilter) return false;
    return true;
  });

  const unreadCount = visible.filter(n => !n.read).length;
  const pageSize = prefs?.pageSize ?? DEFAULT_PREFERENCES.pageSize;
  const pageItems = filtered.slice(0, pages * pageSize);
  const quiet = prefs ? isWithinQuietHours(prefs) : false;

  return (
    <DashboardLayout>
      <PageHeader
        title="Notifications"
        subtitle={unreadCount > 0 ? `${unreadCount} non lue${unreadCount > 1 ? 's' : ''}` : 'Tout est lu'}
        icon={<Bell className="w-5 h-5" />}
        actions={
          unreadCount > 0 ? (
            <button onClick={markAllRead} className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-border text-sm hover:bg-muted/50">
              <CheckCheck className="w-4 h-4" /> Tout marquer comme lu
            </button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-2 mb-5">
        <div className="flex gap-1 glass-card p-1 rounded-xl">
          {['all', 'unread'].map(f => (
            <button key={f} onClick={() => setFilter(f as 'all' | 'unread')} className={cn('px-3 py-1.5 text-xs rounded-lg transition-colors', filter === f ? 'bg-primary text-primary-foreground font-medium' : 'text-muted-foreground hover:text-foreground')}>
              {f === 'all' ? `Toutes (${visible.length})` : `Non lues (${unreadCount})`}
            </button>
          ))}
        </div>
        <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} className="h-9 px-3 rounded-xl bg-muted/40 border border-border text-sm text-muted-foreground focus:outline-none">
          <option value="">Toutes catégories</option>
          {Object.entries(CATEGORY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>

      {quiet && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          <VolumeX className="w-4 h-4" /> Heures calmes actives : les nouvelles alertes restent visibles ici mais les envois sont suspendus.
        </div>
      )}
      {prefs && MUTABLE_CATEGORIES.some(c => isCategoryMuted(prefs, c)) && (
        <p className="mb-4 text-xs text-muted-foreground">
          Catégories masquées selon vos préférences : {MUTABLE_CATEGORIES.filter(c => isCategoryMuted(prefs, c)).join(', ')}.
        </p>
      )}

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => <div key={i} className="glass-card p-4 h-16 animate-pulse" />)}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={<Bell className="w-8 h-8" />} title="Aucune notification" description="Vous êtes à jour !" />
      ) : (
        <div className="space-y-2">
          {pageItems.map(n => (
            <div
              key={n.id}
              className={cn('glass-card p-4 flex items-start gap-3 transition-all', !n.read ? 'border-l-2 border-l-primary/50' : 'opacity-70')}
            >
              <div className={cn('mt-1.5 w-2 h-2 rounded-full flex-shrink-0', PRIORITY_DOT[n.priority])} />
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className={cn('text-[9px] px-1.5 py-0.5 rounded-full font-medium', CATEGORY_COLORS[n.category])}>{CATEGORY_LABELS[n.category]}</span>
                      {!n.read && <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary">Nouveau</span>}
                    </div>
                    <p className={cn('text-sm font-medium', !n.read ? 'text-foreground' : 'text-muted-foreground')}>{n.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{n.message}</p>
                    <p className="text-[10px] text-muted-foreground/60 mt-1">{timeAgo(n.createdAt)}</p>
                  </div>
                  <div className="flex gap-1 flex-shrink-0">
                    {!n.read && (
                      <button onClick={() => markRead(n.id)} className="p-1.5 rounded-lg hover:bg-muted/50 text-muted-foreground" title="Marquer comme lu">
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {n.link && (
                      <button onClick={() => { navigate(n.link!); markRead(n.id); }} className="p-1.5 rounded-lg hover:bg-primary/10 text-primary text-xs">Voir</button>
                    )}
                    <button onClick={() => deleteNotif(n.id)} className="p-1.5 rounded-lg hover:bg-destructive/10 text-destructive">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
          {pageItems.length < filtered.length && (
            <button
              onClick={() => setPages(p => p + 1)}
              className="w-full rounded-xl border border-border py-2 text-sm text-muted-foreground hover:bg-muted/50"
            >
              Afficher plus ({filtered.length - pageItems.length} restantes)
            </button>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
