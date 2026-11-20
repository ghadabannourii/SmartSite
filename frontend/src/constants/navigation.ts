// ============================================================
// SmartSite AI – Role-Based Navigation Configuration
// ============================================================
import type { Permission, UserRole } from '@/types';
import { CLIENT_ROLES, NON_CLIENT_ROLES } from './route-access';

export interface NavItem {
  label: string;
  icon: string;
  path: string;
  roles: UserRole[];
  /**
   * Preferred gate: the live permission matrix decides visibility.
   * `roles` remains the fallback for entries with no permission counterpart.
   */
  permission?: Permission | Permission[];
  permissionMode?: 'all' | 'any';
  badge?: number;
  children?: NavItem[];
}

export interface NavGroup {
  group: string;
  items: NavItem[];
}

const ALL_INTERNAL_ROLES: UserRole[] = ['SUPER_ADMIN', 'DIRECTOR', 'PROJECT_MANAGER', 'SITE_MANAGER', 'QHSE_MANAGER', 'PROCUREMENT_MANAGER'];

export const MAIN_NAV_GROUPS: NavGroup[] = [
  {
    group: 'OVERVIEW',
    items: [
      { label: 'Tableau de Bord', icon: 'LayoutDashboard', path: '/dashboard', roles: NON_CLIENT_ROLES },
    ],
  },
  {
    group: 'MANAGEMENT',
    items: [
      { label: 'Projets & Chantiers', icon: 'Building2', path: '/projects', roles: ['SUPER_ADMIN', 'DIRECTOR', 'PROJECT_MANAGER', 'SITE_MANAGER'], permission: 'projects.read' },
      { label: 'Équipes & Employés', icon: 'Users', path: '/employees', roles: ['SUPER_ADMIN', 'DIRECTOR', 'PROJECT_MANAGER', 'SITE_MANAGER'], permission: 'employees.read' },
      { label: 'Clients', icon: 'Briefcase', path: '/clients', roles: ['SUPER_ADMIN', 'DIRECTOR', 'PROJECT_MANAGER'], permission: 'clients.read' },
      { label: 'Fournisseurs', icon: 'Truck', path: '/suppliers', roles: ['SUPER_ADMIN', 'DIRECTOR', 'PROCUREMENT_MANAGER', 'PROJECT_MANAGER'], permission: 'suppliers.read' },
    ],
  },
  {
    group: 'OPERATIONS',
    items: [
      { label: 'Matériaux & Stock', icon: 'Package', path: '/materials', roles: ['SUPER_ADMIN', 'DIRECTOR', 'PROJECT_MANAGER', 'SITE_MANAGER', 'PROCUREMENT_MANAGER'], permission: 'materials.read' },
      { label: 'Achats', icon: 'ShoppingCart', path: '/procurement', roles: ['SUPER_ADMIN', 'DIRECTOR', 'PROCUREMENT_MANAGER', 'PROJECT_MANAGER'], permission: ['orders.read', 'deliveries.read'], permissionMode: 'any' },
      { label: 'Planning & Tâches', icon: 'CalendarDays', path: '/planning', roles: ['SUPER_ADMIN', 'DIRECTOR', 'PROJECT_MANAGER', 'SITE_MANAGER'], permission: 'tasks.read' },
      { label: 'Avancement', icon: 'TrendingUp', path: '/progress', roles: ['SUPER_ADMIN', 'DIRECTOR', 'PROJECT_MANAGER', 'SITE_MANAGER'], permission: 'projects.read' },
      { label: 'QHSE & Incidents', icon: 'ShieldCheck', path: '/incidents', roles: ['SUPER_ADMIN', 'DIRECTOR', 'QHSE_MANAGER', 'SITE_MANAGER'], permission: 'incidents.read' },
    ],
  },
  {
    group: 'INTELLIGENCE',
    items: [
      { label: 'AI Copilot', icon: 'Bot', path: '/ai-copilot', roles: ALL_INTERNAL_ROLES, permission: 'ai.read' },
      { label: 'Prédictions ML', icon: 'Brain', path: '/ai-predictions', roles: ['SUPER_ADMIN', 'DIRECTOR', 'PROJECT_MANAGER'], permission: 'ai.read' },
      { label: 'Document Intelligence', icon: 'FileSearch', path: '/rag', roles: ['SUPER_ADMIN', 'DIRECTOR', 'PROJECT_MANAGER', 'QHSE_MANAGER'], permission: 'ai.read' },
      { label: 'Vision par Ordinateur', icon: 'Eye', path: '/computer-vision', roles: ['SUPER_ADMIN', 'QHSE_MANAGER', 'SITE_MANAGER'], permission: 'ai.read' },
      { label: 'Exécution d\'Outils IA', icon: 'Command', path: '/tool-calling', roles: ALL_INTERNAL_ROLES, permission: 'ai.use' },
      { label: 'Analytiques & Rapports', icon: 'BarChart3', path: '/reports', roles: ['SUPER_ADMIN', 'DIRECTOR', 'PROJECT_MANAGER', 'QHSE_MANAGER', 'PROCUREMENT_MANAGER'], permission: 'reports.read' },
    ],
  },
  {
    group: 'ADMINISTRATION',
    items: [
      { label: 'Utilisateurs & Rôles', icon: 'UserCog', path: '/users', roles: ['SUPER_ADMIN'], permission: ['users.create', 'users.update', 'users.delete'], permissionMode: 'any' },
      { label: 'Permissions', icon: 'ShieldCheck', path: '/permissions', roles: ['SUPER_ADMIN', 'DIRECTOR'], permission: 'permissions.read' },
      { label: 'Notifications', icon: 'Bell', path: '/notifications', roles: ALL_INTERNAL_ROLES, permission: 'notifications.read', badge: 0 },
      { label: 'Journal d\'Audit', icon: 'ClipboardList', path: '/audit', roles: ['SUPER_ADMIN', 'DIRECTOR'], permission: 'audit.read' },
      { label: 'Paramètres', icon: 'Settings', path: '/settings', roles: ALL_INTERNAL_ROLES, permission: 'settings.read' },
    ],
  },
];

export const CLIENT_NAV_GROUPS: NavGroup[] = [
  {
    group: 'MON PORTAIL',
    items: [
      { label: 'Vue d\'ensemble', icon: 'LayoutDashboard', path: '/client/overview', roles: CLIENT_ROLES },
      { label: 'Avancement', icon: 'TrendingUp', path: '/client/progress', roles: CLIENT_ROLES },
      { label: 'Jalons', icon: 'Flag', path: '/client/milestones', roles: CLIENT_ROLES },
      { label: 'Rapports', icon: 'FileBarChart', path: '/client/reports', roles: CLIENT_ROLES },
      { label: 'Documents', icon: 'FileText', path: '/client/documents', roles: CLIENT_ROLES },
      { label: 'Messages', icon: 'MessageSquare', path: '/client/messages', roles: CLIENT_ROLES, badge: 2 },
      { label: 'Mon Profil', icon: 'User', path: '/client/profile', roles: CLIENT_ROLES },
    ],
  },
];
