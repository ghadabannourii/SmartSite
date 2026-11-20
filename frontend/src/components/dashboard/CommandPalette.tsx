// ============================================================
// SmartSite AI – Command palette
// One keyboard entry point (⌘K / Ctrl+K) for pages, quick actions
// and cross-entity search. Results honour the live permission matrix.
// ============================================================
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem, CommandSeparator } from '@/components/ui/command';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Loader2, CornerDownLeft } from 'lucide-react';
import { NavIcon } from '@/components/common/NavIcon';
import { MAIN_NAV_GROUPS, CLIENT_NAV_GROUPS, type NavGroup } from '@/constants/navigation';
import { filterNavGroups } from '@/utils/nav-access';
import { useAuthStore } from '@/stores/auth-store';
import { usePermissionsStore, effectivePermissions } from '@/stores/permissions-store';
import { projectsService } from '@/services/projects.service';
import { materialsMockService } from '@/services/mock/materials.mock-service';
import { clientsService } from '@/services/clients.service';
import { suppliersMockService } from '@/services/mock/suppliers.mock-service';
import { employeesService } from '@/services/employees.service';
import { incidentsMockService } from '@/services/mock/incidents.mock-service';

interface Hit {
  id: string;
  label: string;
  hint?: string;
  path: string;
  icon: string;
}

const SEARCH_MIN = 2;

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);
  const navigate = useNavigate();
  const user = useAuthStore(s => s.user);
  const isClient = user?.role === 'CLIENT';
  const matrix = usePermissionsStore(s => s.matrix);
  const overrides = usePermissionsStore(s => s.overrides);

  const permissions = useMemo(
    () => (user ? effectivePermissions({ matrix, overrides }, user.role, user.id) : []),
    [user, matrix, overrides],
  );

  const navItems = useMemo(() => {
    const groups: NavGroup[] = user?.role === 'CLIENT'
      ? CLIENT_NAV_GROUPS
      : filterNavGroups(MAIN_NAV_GROUPS, user?.role, permissions);
    return groups.flatMap(g => g.items.map(item => ({ ...item, group: g.group })));
  }, [user?.role, permissions]);

  useEffect(() => {
    // A CLIENT must never see another client's data. The entity search below
    // calls portfolio-wide demo services, so it is disabled for CLIENT accounts;
    // they keep the scoped /client/* navigation only.
    if (!open || isClient) return;
    const term = query.trim();
    if (term.length < SEARCH_MIN) {
      setHits([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const pageSize = 4;
      const [projects, materials, clients, suppliers, employees, incidents] = await Promise.all([
        projectsService.list({ search: term, pageSize }),
        materialsMockService.list({ search: term, pageSize }),
        clientsService.list({ search: term, pageSize }),
        suppliersMockService.list({ search: term, pageSize }),
        employeesService.list({ search: term, pageSize }),
        incidentsMockService.list({ search: term, pageSize }),
      ]);
      if (cancelled) return;
      setHits([
        ...projects.data.map(p => ({ id: p.id, label: p.name, hint: `${p.code} · ${p.location}`, path: `/projects/${p.id}`, icon: 'Building2' })),
        ...materials.data.map(m => ({ id: m.id, label: m.name, hint: `${m.code} · ${m.currentStock} ${m.unit}`, path: '/materials', icon: 'Package' })),
        ...clients.data.map(c => ({ id: c.id, label: c.companyName, hint: c.contactPerson, path: `/clients/${c.id}`, icon: 'Briefcase' })),
        ...suppliers.data.map(s => ({ id: s.id, label: s.name, hint: `${s.city} · ${s.category}`, path: `/suppliers/${s.id}`, icon: 'Truck' })),
        ...employees.data.map(e => ({ id: e.id, label: `${e.firstName} ${e.lastName}`, hint: e.position, path: '/employees', icon: 'Users' })),
        ...incidents.data.map(i => ({ id: i.id, label: i.title, hint: `${i.reference} · ${i.severity}`, path: `/incidents/${i.id}`, icon: 'ShieldAlert' })),
      ]);
      setSearching(false);
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, open, isClient]);

  const visibleNav = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (term.length < SEARCH_MIN) return navItems;
    return navItems.filter(item =>
      item.label.toLowerCase().includes(term) || item.group.toLowerCase().includes(term),
    );
  }, [navItems, query]);

  const quickActions = useMemo(() => ([
    { label: 'Nouveau projet', path: '/projects/new', icon: 'Building2', show: permissions.includes('projects.create') },
    { label: 'Déclarer un incident', path: '/incidents', icon: 'ShieldAlert', show: permissions.includes('incidents.create') },
    { label: 'Créer un bon de commande', path: '/procurement', icon: 'ShoppingCart', show: permissions.includes('orders.create') },
    { label: 'Interroger l\'IA', path: '/ai-copilot', icon: 'Bot', show: user?.role !== 'CLIENT' },
    { label: 'Ouvrir la matrice de permissions', path: '/permissions', icon: 'ShieldCheck', show: permissions.includes('permissions.read') },
  ]).filter(a => !isClient && a.show), [permissions, isClient]);

  const go = (path: string) => {
    onOpenChange(false);
    navigate(path);
  };

  const showEntities = !isClient && query.trim().length >= SEARCH_MIN;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 overflow-hidden max-w-[38rem] border-border bg-popover">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Rechercher une page, un chantier, un matériau, un client…"
            value={query}
            onValueChange={setQuery}
          />
          <CommandList className="max-h-[22rem]">
            {showEntities && searching && (
              <div className="flex items-center gap-2 px-4 py-6 text-xs text-muted-foreground">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Recherche dans les données de démonstration…
              </div>
            )}

            {!searching && (
              <>
                {showEntities && (
                  <CommandGroup heading="Résultats">
                    {hits.map(hit => (
                      <CommandItem key={`${hit.path}-${hit.id}`} value={`${hit.label} ${hit.hint ?? ''}`} onSelect={() => go(hit.path)}>
                        <NavIcon name={hit.icon} className="w-4 h-4 text-muted-foreground" />
                        <span className="truncate">{hit.label}</span>
                        {hit.hint && <span className="ml-auto text-[11px] text-muted-foreground/70 truncate pl-3">{hit.hint}</span>}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )}

                {visibleNav.length > 0 && (
                  <CommandGroup heading={showEntities ? 'Pages' : 'Navigation'}>
                    {visibleNav.map(item => (
                      <CommandItem key={item.path} value={item.path} onSelect={() => go(item.path)}>
                        <NavIcon name={item.icon} className="w-4 h-4 text-muted-foreground" />
                        <span>{item.label}</span>
                        <span className="ml-auto text-[10px] uppercase tracking-wide text-muted-foreground/60">{item.group}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )}

                {!showEntities && quickActions.length > 0 && (
                  <CommandGroup heading="Actions rapides">
                    {quickActions.map(action => (
                      <CommandItem key={action.path + action.label} value={action.label} onSelect={() => go(action.path)}>
                        <NavIcon name={action.icon} className="w-4 h-4 text-primary" />
                        <span>{action.label}</span>
                        <CornerDownLeft className="ml-auto w-3.5 h-3.5 text-muted-foreground/60" />
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )}

                {showEntities && hits.length === 0 && visibleNav.length === 0 && (
                  <CommandEmpty>Aucun résultat pour « {query.trim()} ».</CommandEmpty>
                )}

                <CommandSeparator />
                <div className="flex items-center justify-between px-4 py-2 text-[10px] text-muted-foreground/70 border-t border-border">
                  <span>Recherche simulée sur localStorage · les actions dépendent de vos permissions</span>
                  <span className="font-mono">ESC fermer</span>
                </div>
              </>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

export default CommandPalette;
