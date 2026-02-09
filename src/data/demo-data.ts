export interface Site {
  id: string;
  name: string;
  location: string;
  budget: number;
  spent: number;
  progress: number;
  delay: number;
  teamSize: number;
  incidents: number;
  status: 'on-track' | 'at-risk' | 'delayed' | 'completed';
  startDate: string;
  endDate: string;
  manager: string;
  aiRiskScore: number;
}

export interface KPI {
  label: string;
  value: string | number;
  change: number;
  unit?: string;
  icon: string;
}

export interface Alert {
  id: string;
  type: 'warning' | 'critical' | 'info' | 'success';
  message: string;
  site: string;
  time: string;
}

export interface AIInsight {
  id: string;
  title: string;
  description: string;
  confidence: number;
  impact: 'high' | 'medium' | 'low';
  category: string;
}

export const sites: Site[] = [
  { id: 's1', name: 'Marina Bay Tower', location: 'Singapore', budget: 12000000, spent: 8400000, progress: 72, delay: -3, teamSize: 120, incidents: 2, status: 'on-track', startDate: '2025-01-15', endDate: '2026-08-30', manager: 'James Chen', aiRiskScore: 18 },
  { id: 's2', name: 'Hudson Yards Phase III', location: 'New York, USA', budget: 8500000, spent: 7200000, progress: 85, delay: 12, teamSize: 95, incidents: 5, status: 'at-risk', startDate: '2024-06-01', endDate: '2026-03-15', manager: 'Sarah Miller', aiRiskScore: 62 },
  { id: 's3', name: 'Dubai Creek Residence', location: 'Dubai, UAE', budget: 6800000, spent: 1020000, progress: 15, delay: 0, teamSize: 45, incidents: 0, status: 'on-track', startDate: '2025-11-01', endDate: '2027-05-20', manager: 'Ahmed Al-Rashid', aiRiskScore: 8 },
  { id: 's4', name: 'London Bridge Complex', location: 'London, UK', budget: 9200000, spent: 8740000, progress: 95, delay: -5, teamSize: 80, incidents: 1, status: 'on-track', startDate: '2024-03-10', endDate: '2026-01-30', manager: 'Emily Watson', aiRiskScore: 5 },
  { id: 's5', name: 'Tokyo Central Plaza', location: 'Tokyo, Japan', budget: 7500000, spent: 3750000, progress: 48, delay: 22, teamSize: 65, incidents: 8, status: 'delayed', startDate: '2024-09-15', endDate: '2026-06-30', manager: 'Yuki Tanaka', aiRiskScore: 78 },
  { id: 's6', name: 'Sydney Harbor Walk', location: 'Sydney, Australia', budget: 5200000, spent: 3380000, progress: 65, delay: 5, teamSize: 55, incidents: 3, status: 'at-risk', startDate: '2025-02-20', endDate: '2026-11-15', manager: 'Liam O\'Brien', aiRiskScore: 42 },
  { id: 's7', name: 'Berlin Tech Campus', location: 'Berlin, Germany', budget: 4800000, spent: 1440000, progress: 30, delay: -2, teamSize: 38, incidents: 1, status: 'on-track', startDate: '2025-07-01', endDate: '2027-01-30', manager: 'Markus Weber', aiRiskScore: 15 },
  { id: 's8', name: 'São Paulo Metro Hub', location: 'São Paulo, Brazil', budget: 3200000, spent: 2880000, progress: 88, delay: 8, teamSize: 72, incidents: 4, status: 'at-risk', startDate: '2024-11-10', endDate: '2026-02-28', manager: 'Carlos Santos', aiRiskScore: 35 },
  { id: 's9', name: 'Paris La Défense II', location: 'Paris, France', budget: 11000000, spent: 5500000, progress: 52, delay: 45, teamSize: 110, incidents: 12, status: 'delayed', startDate: '2024-01-05', endDate: '2026-12-20', manager: 'Marie Dubois', aiRiskScore: 91 },
  { id: 's10', name: 'Mumbai Sky Gardens', location: 'Mumbai, India', budget: 2800000, spent: 980000, progress: 35, delay: 3, teamSize: 42, incidents: 2, status: 'on-track', startDate: '2025-04-15', endDate: '2026-10-30', manager: 'Raj Patel', aiRiskScore: 22 },
  { id: 's11', name: 'Toronto Lakeshore', location: 'Toronto, Canada', budget: 6100000, spent: 5795000, progress: 92, delay: -10, teamSize: 88, incidents: 0, status: 'on-track', startDate: '2024-04-20', endDate: '2026-01-15', manager: 'Mike Thompson', aiRiskScore: 3 },
  { id: 's12', name: 'Shanghai Innovation Park', location: 'Shanghai, China', budget: 500000, spent: 350000, progress: 68, delay: 15, teamSize: 5, incidents: 6, status: 'at-risk', startDate: '2025-03-01', endDate: '2026-09-30', manager: 'Wei Zhang', aiRiskScore: 55 },
];

export const dashboardKPIs: KPI[] = [
  { label: 'Active Sites', value: 12, change: 8.3, icon: 'Building2' },
  { label: 'Total Budget', value: '$77.1M', change: 12.5, icon: 'DollarSign' },
  { label: 'Avg Progress', value: '63%', change: 5.2, icon: 'TrendingUp' },
  { label: 'AI Risk Score', value: 36, change: -15.3, icon: 'Shield' },
  { label: 'Team Members', value: 815, change: 3.1, icon: 'Users' },
  { label: 'Incidents', value: 44, change: -22.0, icon: 'AlertTriangle' },
];

export const alerts: Alert[] = [
  { id: 'a1', type: 'critical', message: 'Structural integrity alert detected on Block C', site: 'Paris La Défense II', time: '2 min ago' },
  { id: 'a2', type: 'warning', message: 'Material delivery delayed by 3 days', site: 'Tokyo Central Plaza', time: '15 min ago' },
  { id: 'a3', type: 'info', message: 'AI model updated with new safety parameters', site: 'All Sites', time: '1 hour ago' },
  { id: 'a4', type: 'success', message: 'Phase 2 inspection passed successfully', site: 'Toronto Lakeshore', time: '2 hours ago' },
  { id: 'a5', type: 'warning', message: 'Worker safety compliance below 92% threshold', site: 'Hudson Yards Phase III', time: '3 hours ago' },
  { id: 'a6', type: 'critical', message: 'Budget overrun predicted in 30 days', site: 'São Paulo Metro Hub', time: '4 hours ago' },
];

export const aiInsights: AIInsight[] = [
  { id: 'i1', title: 'Delay Risk Prediction', description: 'Paris La Défense II has 91% probability of further 15-day delay based on current pace and weather forecast.', confidence: 94, impact: 'high', category: 'Predictive' },
  { id: 'i2', title: 'Cost Optimization', description: 'Bulk material procurement across Tokyo and Shanghai sites could save $180K.', confidence: 87, impact: 'medium', category: 'Optimization' },
  { id: 'i3', title: 'Safety Anomaly Detected', description: 'Computer vision detected missing safety barriers in Zone B of Hudson Yards.', confidence: 96, impact: 'high', category: 'Safety' },
  { id: 'i4', title: 'Resource Reallocation', description: 'Moving 8 workers from Toronto (92% complete) to Tokyo could reduce delay by 10 days.', confidence: 79, impact: 'medium', category: 'Resource' },
  { id: 'i5', title: 'Weather Impact Analysis', description: 'Heavy rain forecasted for Sydney next week. Recommend covering exposed concrete.', confidence: 88, impact: 'low', category: 'Environmental' },
];

export const progressData = [
  { month: 'Jul', planned: 20, actual: 18 },
  { month: 'Aug', planned: 30, actual: 26 },
  { month: 'Sep', planned: 40, actual: 35 },
  { month: 'Oct', planned: 50, actual: 44 },
  { month: 'Nov', planned: 60, actual: 55 },
  { month: 'Dec', planned: 70, actual: 63 },
  { month: 'Jan', planned: 78, actual: 70 },
  { month: 'Feb', planned: 85, actual: 76 },
];

export const costData = [
  { month: 'Jul', budget: 5.2, actual: 4.8 },
  { month: 'Aug', budget: 10.5, actual: 10.1 },
  { month: 'Sep', budget: 16.2, actual: 16.8 },
  { month: 'Oct', budget: 22.0, actual: 23.5 },
  { month: 'Nov', budget: 28.5, actual: 31.2 },
  { month: 'Dec', budget: 35.0, actual: 38.8 },
  { month: 'Jan', budget: 42.0, actual: 46.2 },
  { month: 'Feb', budget: 48.5, actual: 52.1 },
];

export type UserRole = 'super-admin' | 'director' | 'works-manager' | 'project-manager' | 'site-manager' | 'qhse-manager' | 'procurement-manager' | 'accountant' | 'subcontractor' | 'client';

export interface NavItem {
  label: string;
  icon: string;
  path: string;
  roles: UserRole[];
  badge?: number;
}

export const navigationItems: NavItem[] = [
  { label: 'Dashboard', icon: 'LayoutDashboard', path: '/dashboard', roles: ['super-admin', 'director', 'works-manager', 'project-manager', 'site-manager', 'qhse-manager', 'procurement-manager', 'accountant'] },
  { label: 'Sites', icon: 'Building2', path: '/sites', roles: ['super-admin', 'director', 'works-manager', 'project-manager', 'site-manager'] },
  { label: 'AI Insights', icon: 'Brain', path: '/ai-insights', roles: ['super-admin', 'director', 'works-manager', 'project-manager'] },
  { label: 'Projects', icon: 'FolderKanban', path: '/projects', roles: ['super-admin', 'director', 'works-manager', 'project-manager', 'site-manager'] },
  { label: 'Teams', icon: 'Users', path: '/teams', roles: ['super-admin', 'director', 'works-manager', 'project-manager', 'site-manager'] },
  { label: 'Safety & QHSE', icon: 'ShieldCheck', path: '/safety', roles: ['super-admin', 'director', 'qhse-manager', 'site-manager'] },
  { label: 'Materials', icon: 'Package', path: '/materials', roles: ['super-admin', 'procurement-manager', 'site-manager', 'works-manager'] },
  { label: 'Planning', icon: 'CalendarDays', path: '/planning', roles: ['super-admin', 'director', 'works-manager', 'project-manager', 'site-manager'] },
  { label: 'Incidents', icon: 'AlertTriangle', path: '/incidents', roles: ['super-admin', 'director', 'qhse-manager', 'site-manager'] },
  { label: 'Reports', icon: 'FileBarChart', path: '/reports', roles: ['super-admin', 'director', 'works-manager', 'project-manager', 'accountant'] },
  { label: 'Finance', icon: 'Wallet', path: '/finance', roles: ['super-admin', 'director', 'accountant'] },
  { label: 'Alerts', icon: 'Bell', path: '/alerts', roles: ['super-admin', 'director', 'works-manager', 'project-manager', 'site-manager', 'qhse-manager'], badge: 6 },
  { label: 'Settings', icon: 'Settings', path: '/settings', roles: ['super-admin', 'director'] },
];

export const subcontractorNavItems: NavItem[] = [
  { label: 'My Projects', icon: 'FolderKanban', path: '/portal/projects', roles: ['subcontractor'] },
  { label: 'My Tasks', icon: 'CheckSquare', path: '/portal/tasks', roles: ['subcontractor'] },
  { label: 'Documents', icon: 'FileUp', path: '/portal/documents', roles: ['subcontractor'] },
  { label: 'Attendance', icon: 'Clock', path: '/portal/attendance', roles: ['subcontractor'] },
  { label: 'Messages', icon: 'MessageSquare', path: '/portal/messages', roles: ['subcontractor'], badge: 3 },
  { label: 'Notifications', icon: 'Bell', path: '/portal/notifications', roles: ['subcontractor'], badge: 5 },
  { label: 'My Profile', icon: 'User', path: '/portal/profile', roles: ['subcontractor'] },
];

export const clientNavItems: NavItem[] = [
  { label: 'Overview', icon: 'LayoutDashboard', path: '/client/overview', roles: ['client'] },
  { label: 'Progress', icon: 'TrendingUp', path: '/client/progress', roles: ['client'] },
  { label: 'Milestones', icon: 'Flag', path: '/client/milestones', roles: ['client'] },
  { label: 'Photos & Videos', icon: 'Camera', path: '/client/media', roles: ['client'] },
  { label: 'Reports', icon: 'FileBarChart', path: '/client/reports', roles: ['client'] },
  { label: 'Documents', icon: 'FileText', path: '/client/documents', roles: ['client'] },
  { label: 'Messages', icon: 'MessageSquare', path: '/client/messages', roles: ['client'], badge: 2 },
];

export const demoUsers = [
  { name: 'Alex Morgan', role: 'super-admin' as UserRole, email: 'alex@smartsite.ai', avatar: 'AM' },
  { name: 'Sarah Chen', role: 'director' as UserRole, email: 'sarah@smartsite.ai', avatar: 'SC' },
  { name: 'John Builder', role: 'subcontractor' as UserRole, email: 'john@contractor.com', avatar: 'JB' },
  { name: 'Emma Client', role: 'client' as UserRole, email: 'emma@client.com', avatar: 'EC' },
];
