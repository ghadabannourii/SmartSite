import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2, DollarSign, TrendingUp, Shield, Users, AlertTriangle,
  Brain, Wallet, Bell, ShieldCheck, Package, CalendarDays, FileBarChart,
  FolderKanban, Settings, LayoutDashboard, ChevronLeft, LogOut, Search,
  Menu, CheckSquare, FileUp, Clock, MessageSquare, User, Camera, Flag, FileText
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { navigationItems, subcontractorNavItems, clientNavItems, type NavItem } from '@/data/demo-data';

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  Building2, DollarSign, TrendingUp, Shield, Users, AlertTriangle,
  Brain, Wallet, Bell, ShieldCheck, Package, CalendarDays, FileBarChart,
  FolderKanban, Settings, LayoutDashboard, CheckSquare, FileUp, Clock,
  MessageSquare, User, Camera, Flag, FileText,
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();

  const getNavItems = (): NavItem[] => {
    if (!user) return [];
    if (user.role === 'subcontractor') return subcontractorNavItems;
    if (user.role === 'client') return clientNavItems;
    return navigationItems.filter(item => item.roles.includes(user.role));
  };

  const navItems = getNavItems();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const portalLabel = user?.role === 'subcontractor' ? 'Subcontractor Portal' : user?.role === 'client' ? 'Client Portal' : 'Backoffice';

  return (
    <div className="flex min-h-screen w-full bg-background">
      {/* Sidebar */}
      <motion.aside
        animate={{ width: collapsed ? 72 : 260 }}
        transition={{ duration: 0.3, ease: 'easeInOut' }}
        className="fixed left-0 top-0 bottom-0 z-40 flex flex-col border-r border-border bg-sidebar"
      >
        {/* Logo */}
        <div className="flex items-center h-16 px-4 border-b border-border">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center flex-shrink-0">
              <Building2 className="w-4.5 h-4.5 text-primary" />
            </div>
            <AnimatePresence>
              {!collapsed && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="min-w-0">
                  <span className="font-bold text-sm gradient-text">SMARTSITE</span>
                  <div className="text-[10px] text-muted-foreground truncate">{portalLabel}</div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Nav items */}
        <nav className="flex-1 overflow-y-auto py-3 px-2">
          {navItems.map((item) => {
            const Icon = iconMap[item.icon] || Building2;
            const isActive = location.pathname === item.path;

            return (
              <Link key={item.path} to={item.path}>
                <motion.div
                  whileHover={{ x: 2 }}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl mb-0.5 transition-colors relative ${
                    isActive
                      ? 'bg-primary/10 text-primary'
                      : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="sidebar-indicator"
                      className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-primary"
                    />
                  )}
                  <Icon className="w-[18px] h-[18px] flex-shrink-0" />
                  <AnimatePresence>
                    {!collapsed && (
                      <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-sm font-medium truncate">
                        {item.label}
                      </motion.span>
                    )}
                  </AnimatePresence>
                  {item.badge && !collapsed && (
                    <span className="ml-auto text-[10px] font-bold bg-destructive text-destructive-foreground w-5 h-5 rounded-full flex items-center justify-center">
                      {item.badge}
                    </span>
                  )}
                </motion.div>
              </Link>
            );
          })}
        </nav>

        {/* Collapse + user */}
        <div className="border-t border-border p-2">
          <button onClick={() => setCollapsed(!collapsed)} className="flex items-center justify-center w-full py-2 rounded-xl hover:bg-muted/50 text-muted-foreground transition-colors">
            <motion.div animate={{ rotate: collapsed ? 180 : 0 }}>
              <ChevronLeft className="w-4 h-4" />
            </motion.div>
          </button>
          {user && (
            <div className="flex items-center gap-2 px-3 py-2 mt-1">
              <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-xs font-bold text-primary flex-shrink-0">
                {user.avatar}
              </div>
              <AnimatePresence>
                {!collapsed && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="min-w-0 flex-1">
                    <div className="text-xs font-medium truncate">{user.name}</div>
                    <div className="text-[10px] text-muted-foreground capitalize">{user.role.replace('-', ' ')}</div>
                  </motion.div>
                )}
              </AnimatePresence>
              {!collapsed && (
                <button onClick={handleLogout} className="text-muted-foreground hover:text-destructive transition-colors">
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>
      </motion.aside>

      {/* Main content */}
      <div className={`flex-1 transition-all duration-300 ${collapsed ? 'ml-[72px]' : 'ml-[260px]'}`}>
        {/* Top bar */}
        <header className="sticky top-0 z-30 h-16 border-b border-border bg-background/80 backdrop-blur-xl flex items-center px-6 gap-4">
          <button onClick={() => setCollapsed(!collapsed)} className="lg:hidden text-muted-foreground">
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex-1 flex items-center gap-3">
            <div className="relative max-w-md w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                placeholder="Search sites, teams, reports..."
                className="w-full h-9 pl-9 pr-4 rounded-xl bg-muted/50 border border-border text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/50"
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button className="relative p-2 rounded-xl hover:bg-muted/50 text-muted-foreground transition-colors">
              <Bell className="w-5 h-5" />
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-destructive" />
            </button>
          </div>
        </header>

        {/* Page content */}
        <main className="p-6">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
