// ============================================================
// SmartSite AI – Icon registry
// Maps the string icon keys used in navigation and the permission
// catalog onto Lucide components, so config stays serialisable.
// ============================================================
import {
  Building2, Bell, Settings, LayoutDashboard, ChevronLeft, LogOut, Search, Menu, X,
  Users, Package, CalendarDays, FileBarChart, FolderKanban, ShieldCheck,
  Bot, Brain, FileSearch, Eye, BarChart3, UserCog, ClipboardList,
  Briefcase, Truck, ShoppingCart, TrendingUp, Flag, FileText, MessageSquare, User,
  Warehouse, PackageCheck, ShieldAlert, Command, HelpCircle, Globe, Sun, Moon,
  RefreshCw, AlertTriangle, MapPin, Layers,
} from 'lucide-react';

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Building2, Bell, Settings, LayoutDashboard, ChevronLeft, LogOut, Search, Menu, X,
  Users, Package, CalendarDays, FileBarChart, FolderKanban, ShieldCheck,
  Bot, Brain, FileSearch, Eye, BarChart3, UserCog, ClipboardList,
  Briefcase, Truck, ShoppingCart, TrendingUp, Flag, FileText, MessageSquare, User,
  Warehouse, PackageCheck, ShieldAlert, Command, HelpCircle, Globe, Sun, Moon,
  RefreshCw, AlertTriangle, MapPin, Layers,
};

export function NavIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? Building2;
  return <Icon className={className} />;
}

export default NavIcon;
