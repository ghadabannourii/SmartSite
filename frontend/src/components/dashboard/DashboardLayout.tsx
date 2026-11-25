import { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2, Bell, Settings, ChevronLeft, LogOut,
  Search, Menu, X, Bot, User, HelpCircle,
  ChevronRight, ChevronDown, RefreshCw, Command,
  Sun, Moon, Globe,
} from 'lucide-react';
import { useAuthStore, DEMO_PASSWORD } from '@/stores/auth-store';
import { useUIStore, type Lang } from '@/stores/ui-store';
import { usePermissionsStore, effectivePermissions } from '@/stores/permissions-store';
import { filterNavGroups } from '@/utils/nav-access';
import { notificationsService } from '@/services/notifications.service';
import { MAIN_NAV_GROUPS, CLIENT_NAV_GROUPS } from '@/constants/navigation';
import { ROLE_LABELS, ROLE_COLORS } from '@/constants/permissions';
import type { NavGroup } from '@/constants/navigation';
import { cn } from '@/lib/utils';
import { resetAllDemoData } from '@/services/mock/reset-demo';
import { isApiMode } from '@/lib/auth-config';
import type { User as CurrentUser } from '@/types';
import { NavIcon } from '@/components/common/NavIcon';
import { CommandPalette } from '@/components/dashboard/CommandPalette';
import { useCommandHotkey } from '@/hooks/useCommandHotkey';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { MOCK_USERS } from '@/mocks/users.mock';

// ─── Notification Dropdown ──────────────────────────────────────
function NotificationDropdown({ unreadCount, userId }: { unreadCount: number; userId: string }) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<Array<{ id: string; title: string; message: string; read: boolean; createdAt: string; priority: string }>>([]);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    if (open) {
      notificationsService.list(userId).then(ns => {
        if (active) setNotifications(ns.slice(0, 5));
      });
    }
    return () => { active = false; };
  }, [open, userId]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const priorityColor = (p: string) => {
    if (p === 'urgent') return 'bg-destructive';
    if (p === 'high') return 'bg-orange-500';
    if (p === 'medium') return 'bg-yellow-500';
    return 'bg-muted-foreground';
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="relative p-2 rounded-xl hover:bg-muted/50 text-muted-foreground transition-colors"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-destructive text-destructive-foreground text-[9px] font-bold flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-12 w-80 glass-card border border-border shadow-2xl z-50 overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <span className="font-semibold text-sm">Notifications</span>
              {unreadCount > 0 && (
                <span className="text-xs text-muted-foreground">{unreadCount} non lue(s)</span>
              )}
            </div>
            <div className="max-h-72 overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="p-6 text-center text-muted-foreground text-sm">Aucune notification</div>
              ) : (
                notifications.map(n => (
                  <div key={n.id} className={cn('flex gap-3 px-4 py-3 hover:bg-muted/30 cursor-pointer border-b border-border/50', !n.read && 'bg-primary/5')}>
                    <span className={cn('mt-1.5 w-2 h-2 rounded-full flex-shrink-0', priorityColor(n.priority))} />
                    <div className="min-w-0">
                      <p className={cn('text-xs font-medium truncate', !n.read ? 'text-foreground' : 'text-muted-foreground')}>{n.title}</p>
                      <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">{n.message}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="px-4 py-2 border-t border-border">
              <button
                onClick={() => { navigate('/notifications'); setOpen(false); }}
                className="text-xs text-primary hover:underline w-full text-center"
              >
                Voir toutes les notifications
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── User Menu Dropdown ─────────────────────────────────────────
function UserMenuDropdown({ user, onLogout }: { user: CurrentUser; onLogout: () => void }) {
  const apiMode = isApiMode();
  const [open, setOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const roleColor = ROLE_COLORS[user.role] ?? '';

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-2 py-1.5 rounded-xl hover:bg-muted/50 transition-colors"
      >
        <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center text-[11px] font-bold text-primary">
          {user.firstName[0]}{user.lastName[0]}
        </div>
        <div className="hidden md:block text-left">
          <p className="text-xs font-medium leading-tight">{user.firstName} {user.lastName}</p>
          <p className="text-[10px] text-muted-foreground leading-tight">{ROLE_LABELS[user.role]}</p>
        </div>
        <ChevronDown className="w-3.5 h-3.5 text-muted-foreground hidden md:block" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-12 w-56 glass-card border border-border shadow-2xl z-50 overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-border">
              <p className="text-sm font-semibold">{user.firstName} {user.lastName}</p>
              <p className="text-xs text-muted-foreground">{user.email}</p>
              <span className={cn('mt-1 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border', roleColor)}>
                {ROLE_LABELS[user.role]}
              </span>
            </div>
            <div className="py-1">
              <button onClick={() => { navigate('/settings'); setOpen(false); }} className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-muted/50 w-full text-left text-muted-foreground hover:text-foreground transition-colors">
                <User className="w-3.5 h-3.5" /> Mon profil
              </button>
              <button onClick={() => { navigate('/settings'); setOpen(false); }} className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-muted/50 w-full text-left text-muted-foreground hover:text-foreground transition-colors">
                <Settings className="w-3.5 h-3.5" /> Paramètres
              </button>
              {!apiMode && (
                <button onClick={() => { setOpen(false); setResetOpen(true); }} className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-muted/50 w-full text-left text-muted-foreground hover:text-foreground transition-colors">
                  <RefreshCw className="w-3.5 h-3.5" /> Réinitialiser démo
                </button>
              )}
            </div>
            <div className="py-1 border-t border-border">
              <button onClick={() => { setOpen(false); setHelpOpen(true); }} className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-muted/50 w-full text-left text-muted-foreground hover:text-foreground transition-colors">
                <HelpCircle className="w-3.5 h-3.5" /> {apiMode ? 'Aide' : 'Aide & comptes de démo'}
              </button>
              <button onClick={onLogout} className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-destructive/10 w-full text-left text-destructive transition-colors">
                <LogOut className="w-3.5 h-3.5" /> Déconnexion
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Réinitialiser les données de démonstration ?"
        description="Toutes les modifications enregistrées dans ce navigateur (projets, stock, commandes, incidents, matrice de permissions, journal d'audit) reviendront aux jeux de données d'origine."
        confirmLabel="Réinitialiser"
        variant="destructive"
        onConfirm={() => { resetAllDemoData(); window.location.reload(); }}
      />

      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Utiliser la démonstration</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              {apiMode
                ? 'Données réelles servies par le backend SmartSite AI. Vos droits et vos données dépendent du compte connecté.'
                : 'Données 100 % simulées en localStorage, aucun backend. Chaque compte donne une navigation et des actions différentes selon ses permissions.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Raccourcis</p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="flex items-center gap-2 text-muted-foreground">
                <kbd className="px-1.5 py-0.5 rounded border border-border font-mono text-[10px]">Ctrl K</kbd> Recherche globale
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <kbd className="px-1.5 py-0.5 rounded border border-border font-mono text-[10px]">/</kbd> Ouvrir la recherche
              </div>
            </div>

            {!apiMode && (
              <>
                <p className="text-xs uppercase tracking-wide text-muted-foreground pt-2">Comptes disponibles</p>
                <div className="max-h-56 overflow-y-auto rounded-xl border border-border divide-y divide-border">
                  {MOCK_USERS.map(account => (
                    <div key={account.id} className="flex items-center justify-between gap-3 px-3 py-2">
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{account.firstName} {account.lastName}</p>
                        <p className="text-[11px] text-muted-foreground truncate font-mono">{account.email}</p>
                      </div>
                      <span className={cn('text-[10px] px-2 py-0.5 rounded-full border whitespace-nowrap', ROLE_COLORS[account.role])}>
                        {ROLE_LABELS[account.role]}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Mot de passe des comptes de démonstration uniquement : <span className="font-mono text-foreground">{DEMO_PASSWORD}</span>
                </p>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Nav Group ──────────────────────────────────────────────────
function SidebarNavGroup({
  group, collapsed, unreadCount,
}: {
  group: NavGroup;
  collapsed: boolean;
  unreadCount: number;
}) {
  const location = useLocation();

  return (
    <div className="mb-2">
      <AnimatePresence>
        {!collapsed && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="px-3 py-1.5 mb-1"
          >
            <span className="text-[9px] font-bold tracking-widest text-muted-foreground/60 uppercase">
              {group.group}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
      {group.items.map(item => {
        const isActive = location.pathname === item.path || location.pathname.startsWith(item.path + '/');
        const badge = item.path === '/notifications' ? unreadCount : item.badge;

        return (
          <Link key={item.path} to={item.path}>
            <motion.div
              whileHover={{ x: collapsed ? 0 : 3 }}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl mb-0.5 transition-all relative group',
                collapsed ? 'justify-center' : '',
                isActive
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-muted/40 hover:text-foreground'
              )}
              title={collapsed ? item.label : undefined}
            >
              {isActive && (
                <motion.div
                  layoutId="sidebar-active-pill"
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 rounded-r-full bg-primary"
                  transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                />
              )}
              <NavIcon
                name={item.icon}
                className={cn('flex-shrink-0', collapsed ? 'w-5 h-5' : 'w-[17px] h-[17px]')}
              />
              <AnimatePresence>
                {!collapsed && (
                  <motion.span
                    initial={{ opacity: 0, width: 0 }}
                    animate={{ opacity: 1, width: 'auto' }}
                    exit={{ opacity: 0, width: 0 }}
                    className="text-sm font-medium truncate flex-1 overflow-hidden"
                  >
                    {item.label}
                  </motion.span>
                )}
              </AnimatePresence>
              {!collapsed && badge && badge > 0 && (
                <span className="ml-auto text-[10px] font-bold bg-destructive text-destructive-foreground w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0">
                  {badge > 99 ? '99+' : badge}
                </span>
              )}
              {collapsed && badge && badge > 0 && (
                <span className="absolute -top-1 -right-1 text-[8px] font-bold bg-destructive text-destructive-foreground w-4 h-4 rounded-full flex items-center justify-center">
                  {badge}
                </span>
              )}
              {/* Tooltip for collapsed state */}
              {collapsed && (
                <div className="absolute left-full ml-3 px-2 py-1 bg-card border border-border rounded-lg text-xs text-foreground whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity z-50 pointer-events-none shadow-xl">
                  {item.label}
                </div>
              )}
            </motion.div>
          </Link>
        );
      })}
    </div>
  );
}

// ─── Breadcrumb ────────────────────────────────────────────────
function Breadcrumb() {
  const location = useLocation();
  const allItems = [...MAIN_NAV_GROUPS.flatMap(g => g.items), ...CLIENT_NAV_GROUPS.flatMap(g => g.items)];

  const segments = location.pathname.split('/').filter(Boolean);
  const crumbs = segments.map((seg, i) => {
    const path = '/' + segments.slice(0, i + 1).join('/');
    const navItem = allItems.find(item => item.path === path);
    return { label: navItem?.label ?? seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, ' '), path };
  });

  return (
    <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <Link to="/dashboard" className="hover:text-foreground transition-colors">
        <Building2 className="w-3.5 h-3.5" />
      </Link>
      {crumbs.map((crumb, i) => (
        <span key={crumb.path} className="flex items-center gap-1.5">
          <ChevronRight className="w-3 h-3" />
          {i === crumbs.length - 1 ? (
            <span className="text-foreground font-medium">{crumb.label}</span>
          ) : (
            <Link to={crumb.path} className="hover:text-foreground transition-colors">{crumb.label}</Link>
          )}
        </span>
      ))}
    </nav>
  );
}

// ─── Mini TopBar controls (theme + lang) ───────────────────────
const LANG_FLAGS: Record<string, string> = { fr: '🇫🇷', en: '🇬🇧', ar: '🇹🇳' };
const LANG_NEXT: Record<string, Lang> = { fr: 'en', en: 'ar', ar: 'fr' };

function TopBarControls() {
  const { theme, toggleTheme, lang, setLang } = useUIStore();
  const isDark = theme === 'dark';
  return (
    <div className="hidden md:flex items-center gap-1">
      {/* Theme toggle */}
      <button
        onClick={toggleTheme}
        title={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
        className="p-2 rounded-xl hover:bg-muted/50 text-muted-foreground transition-colors"
      >
        <motion.div animate={{ rotate: isDark ? 0 : 180 }} transition={{ duration: 0.4 }}>
          {isDark ? <Sun className="w-4 h-4 text-yellow-400" /> : <Moon className="w-4 h-4 text-blue-400" />}
        </motion.div>
      </button>
      {/* Language cycle button */}
      <button
        onClick={() => setLang(LANG_NEXT[lang] ?? 'fr')}
        title="Changer de langue"
        className="flex items-center gap-1 p-1.5 rounded-xl hover:bg-muted/50 text-muted-foreground transition-colors text-sm"
      >
        <Globe className="w-3.5 h-3.5" />
        <span className="text-sm leading-none">{LANG_FLAGS[lang]}</span>
      </button>
    </div>
  );
}

// ─── Main Layout ───────────────────────────────────────────────
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  useCommandHotkey(paletteOpen, setPaletteOpen);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();

  useEffect(() => {
    let active = true;
    if (user) {
      notificationsService.getUnreadCount(user.id).then(count => {
        if (active) setUnreadCount(count);
      });
    } else {
      setUnreadCount(0);
    }
    return () => { active = false; };
  }, [user, location.pathname]);

  // Close mobile menu on navigation
  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  // Determine which nav groups to show, from the live permission matrix
  const isClient = user?.role === 'CLIENT';
  const matrix = usePermissionsStore(s => s.matrix);
  const overrides = usePermissionsStore(s => s.overrides);
  const heldPermissions = useMemo(
    () => (user ? effectivePermissions({ matrix, overrides }, user.role, user.id) : []),
    [user, matrix, overrides],
  );
  const navGroups = isClient
    ? CLIENT_NAV_GROUPS
    : filterNavGroups(MAIN_NAV_GROUPS, user?.role, heldPermissions);

  const sidebarContent = (
    <>
      {/* Logo */}
      <div className="flex items-center h-16 px-4 border-b border-border flex-shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0 overflow-hidden">
            <img src="/smartsite.png" alt="SmartSite AI" className="w-6 h-6 object-contain" />
          </div>
          <AnimatePresence>
            {!collapsed && (
              <motion.div
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                className="min-w-0"
              >
                <span className="font-bold text-sm gradient-text tracking-wide">SMARTSITE AI</span>
                <div className="text-[9px] text-muted-foreground tracking-widest uppercase">
                  {isClient ? 'Portail Client' : 'Gestion Chantier'}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0">
        {navGroups.map(group => (
          <SidebarNavGroup
            key={group.group}
            group={group}
            collapsed={collapsed}
            unreadCount={unreadCount}
          />
        ))}
      </nav>

      {/* Bottom user section */}
      <div className="border-t border-border p-2 flex-shrink-0">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="flex items-center justify-center w-full py-2 rounded-xl hover:bg-muted/50 text-muted-foreground transition-colors mb-1"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <motion.div animate={{ rotate: collapsed ? 180 : 0 }} transition={{ duration: 0.3 }}>
            <ChevronLeft className="w-4 h-4" />
          </motion.div>
        </button>

        {user && (
          <div className={cn('flex items-center gap-2 px-2 py-2 rounded-xl', collapsed && 'justify-center')}>
            <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-[11px] font-bold text-primary flex-shrink-0">
              {user.firstName[0]}{user.lastName[0]}
            </div>
            <AnimatePresence>
              {!collapsed && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="min-w-0 flex-1"
                >
                  <div className="text-xs font-medium truncate">{user.firstName} {user.lastName}</div>
                  <div className="text-[10px] text-muted-foreground truncate">{ROLE_LABELS[user.role]}</div>
                </motion.div>
              )}
            </AnimatePresence>
            <AnimatePresence>
              {!collapsed && (
                <motion.button
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={handleLogout}
                  className="text-muted-foreground hover:text-destructive transition-colors flex-shrink-0"
                  title="Déconnexion"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen w-full bg-background overflow-x-hidden">
      {/* Desktop sidebar */}
      <motion.aside
        animate={{ width: collapsed ? 72 : 260 }}
        transition={{ duration: 0.3, ease: 'easeInOut' }}
        className="fixed left-0 top-0 bottom-0 z-40 hidden lg:flex flex-col border-r border-border overflow-hidden"
        style={{ background: 'hsl(var(--sidebar-background))' }}
      >
        {sidebarContent}
      </motion.aside>

      {/* Mobile sidebar overlay */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black/60 lg:hidden"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', stiffness: 400, damping: 40 }}
              className="fixed left-0 top-0 bottom-0 z-50 w-72 flex flex-col border-r border-border lg:hidden"
              style={{ background: 'hsl(var(--sidebar-background))' }}
            >
              <div className="flex items-center justify-between h-16 px-4 border-b border-border">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center overflow-hidden">
                    <img src="/smartsite.png" alt="SmartSite AI" className="w-6 h-6 object-contain" />
                  </div>
                  <span className="font-bold text-sm gradient-text">SMARTSITE AI</span>
                </div>
                <button onClick={() => setMobileOpen(false)} className="text-muted-foreground">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto py-3 px-2">
                {navGroups.map(group => (
                  <SidebarNavGroup
                    key={group.group}
                    group={group}
                    collapsed={false}
                    unreadCount={unreadCount}
                  />
                ))}
              </nav>
              {user && (
                <div className="border-t border-border p-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-xs font-bold text-primary">
                      {user.firstName[0]}{user.lastName[0]}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate">{user.firstName} {user.lastName}</div>
                      <div className="text-[10px] text-muted-foreground">{ROLE_LABELS[user.role]}</div>
                    </div>
                    <button onClick={handleLogout} className="text-muted-foreground hover:text-destructive">
                      <LogOut className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main content */}
      <div
        className={cn(
          'flex-1 flex flex-col min-w-0 transition-all duration-300',
          'lg:ml-[260px]',
          collapsed && 'lg:ml-[72px]'
        )}
      >
        {/* Top bar */}
        <header className="sticky top-0 z-30 h-14 border-b border-border bg-background/80 backdrop-blur-xl flex items-center px-4 lg:px-6 gap-3 flex-shrink-0">
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="lg:hidden text-muted-foreground hover:text-foreground transition-colors p-1"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Breadcrumb */}
          <div className="flex-1 min-w-0 hidden sm:block">
            <Breadcrumb />
          </div>

          {/* Actions */}
          <div className="flex items-center gap-1.5 ml-auto">
            {/* Global search / command palette */}
            <button
              onClick={() => setPaletteOpen(true)}
              className="flex items-center gap-2 h-8 pl-2.5 pr-1.5 rounded-xl border border-border bg-muted/30 text-muted-foreground hover:border-primary/30 hover:text-foreground transition-colors"
              title="Recherche globale (Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden xl:text-xs">Rechercher…</span>
              <kbd className="hidden lg:flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border border-border bg-background/60 text-[10px] font-mono">
                <Command className="w-2.5 h-2.5" />K
              </kbd>
            </button>

            {/* Theme + language */}
            <TopBarControls />

            {/* Notifications */}
            {user && <NotificationDropdown unreadCount={unreadCount} userId={user.id} />}

            {/* AI Copilot button */}
            <button
              onClick={() => navigate('/ai-copilot')}
              className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/10 border border-primary/20 text-primary text-xs font-medium hover:bg-primary/20 transition-colors"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>AI Copilot</span>
            </button>

            {/* User menu */}
            {user && <UserMenuDropdown user={user} onLogout={handleLogout} />}
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 lg:p-6 overflow-auto">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
          >
            {children}
          </motion.div>
        </main>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}
