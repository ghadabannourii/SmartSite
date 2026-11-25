import { useState, useEffect } from 'react';
import { ClipboardList, Download, Eye } from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { SearchFilter } from '@/components/common/SearchFilter';
import { DataTable, type Column } from '@/components/common/DataTable';
import { Field, TextInput } from '@/components/common/FormFields';
import { Can } from '@/components/common/PermissionGate';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { isApiMode } from '@/lib/auth-config';
import { auditService } from '@/services/audit.service';
import { usersService } from '@/services/users.service';
import { usersMockService } from '@/services/mock/users.mock-service';
import { currentUserId } from '@/services/mock/current-user';
import type { AuditLog, User } from '@/types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const ACTION_COLORS: Record<string, string> = {
  CREATE: 'bg-green-500/10 text-green-400 border-green-500/20',
  UPDATE: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  DELETE: 'bg-red-500/10 text-red-400 border-red-500/20',
  LOGIN: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
  LOGOUT: 'bg-muted/50 text-muted-foreground border-border',
  APPROVE: 'bg-green-500/10 text-green-400 border-green-500/20',
  REJECT: 'bg-red-500/10 text-red-400 border-red-500/20',
  EXPORT: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  READ: 'bg-muted/50 text-muted-foreground border-border',
};
const ACTIONS = ['CREATE', 'READ', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT', 'APPROVE', 'REJECT', 'EXPORT'];

export default function AuditLogs() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [modules, setModules] = useState<string[]>([]);
  const [apiUsers, setApiUsers] = useState<User[]>([]);
  const userMap = isApiMode() ? apiUsers : usersMockService.peekAll();

  useEffect(() => {
    if (!isApiMode()) return;
    let cancelled = false;
    usersService.list({ pageSize: 100 }).then((res) => {
      if (!cancelled) setApiUsers(res.data);
    }).catch(() => {
      if (!cancelled) setApiUsers([]);
    });
    return () => { cancelled = true; };
  }, []);

  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [userFilter, setUserFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const [detail, setDetail] = useState<AuditLog | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    auditService.list({
      search: search || undefined,
      module: moduleFilter || undefined,
      action: actionFilter || undefined,
      severity: (severityFilter || undefined) as AuditLog['severity'] | undefined,
      userId: userFilter || undefined,
      from: fromDate || undefined,
      to: toDate || undefined,
      page, pageSize,
    }).then((res) => {
      if (cancelled) return;
      setLogs(res.data);
      setTotal(res.total);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [search, moduleFilter, actionFilter, severityFilter, userFilter, fromDate, toDate, page]);

  useEffect(() => {
    let cancelled = false;
    auditService.modules().then((values) => {
      if (!cancelled) setModules(values);
    });
    setPage(1);
    return () => { cancelled = true; };
  }, []);

  const userName = (id: string) => {
    const u = userMap.find(x => x.id === id);
    return u ? `${u.firstName} ${u.lastName}` : id;
  };

  const handleExport = async () => {
    // Re-fetch full (unpaged) result set matching the current filters for export.
    const res = await auditService.list({
      search: search || undefined, module: moduleFilter || undefined, action: actionFilter || undefined,
      severity: (severityFilter || undefined) as AuditLog['severity'] | undefined,
      userId: userFilter || undefined, from: fromDate || undefined, to: toDate || undefined,
      page: 1, pageSize: total || 1,
    });
    const csv = auditService.toCsv(res.data);
    const blob = new Blob(['' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-logs-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    if (!isApiMode()) {
      await auditService.log({
        userId: currentUserId(), action: 'EXPORT', module: 'Audit', resourceId: undefined, resourceType: 'AuditLog',
        description: `Export CSV du journal (${res.data.length} entrées)`, severity: 'info',
      });
    }
    toast.success('Journal exporté en CSV');
  };

  const columns: Column<AuditLog>[] = [
    { key: 'date', label: 'Date', render: l => <span className="text-xs text-muted-foreground whitespace-nowrap">{new Date(l.createdAt).toLocaleString('fr-FR')}</span> },
    {
      key: 'user', label: 'Utilisateur',
      render: l => (
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-[9px] font-bold text-primary flex-shrink-0">
            {l.userId.slice(-2)}
          </div>
          <span className="text-xs">{userName(l.userId)}</span>
        </div>
      ),
    },
    { key: 'action', label: 'Action', render: l => <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full border', ACTION_COLORS[l.action] ?? '')}>{l.action}</span> },
    { key: 'module', label: 'Module', render: l => <span className="text-xs font-medium">{l.module}</span> },
    { key: 'description', label: 'Description', render: l => <span className="text-xs text-muted-foreground max-w-[260px] block truncate">{l.description}</span> },
    {
      key: 'severity', label: 'Sévérité',
      render: l => <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full', l.severity === 'critical' ? 'bg-destructive/10 text-destructive' : l.severity === 'warning' ? 'bg-yellow-500/10 text-yellow-400' : 'bg-muted/50 text-muted-foreground')}>{l.severity}</span>,
    },
    {
      key: 'actions', label: '',
      render: l => (
        <div className="flex justify-end">
          <button onClick={() => setDetail(l)} className="p-1.5 rounded hover:bg-muted/50 text-muted-foreground" title="Détail"><Eye className="w-3.5 h-3.5" /></button>
        </div>
      ),
    },
  ];

  const diffKeys = detail ? Array.from(new Set([...Object.keys(detail.before ?? {}), ...Object.keys(detail.after ?? {})])) : [];

  return (
    <DashboardLayout>
      <PageHeader
        title="Journal d'Audit"
        subtitle={`${total} entrées`}
        icon={<ClipboardList className="w-5 h-5" />}
        actions={
          <Can permission="audit.read" fallback={null}>
            <button onClick={handleExport} className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-border text-sm hover:bg-muted/50">
              <Download className="w-4 h-4" /> Exporter CSV
            </button>
          </Can>
        }
      />

      <div className="mb-4">
        <SearchFilter value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Rechercher (description, module, ressource, IP)..."
          filters={[
            { key: 'module', label: 'Module', value: moduleFilter, onChange: v => { setModuleFilter(v); setPage(1); }, options: modules.map(m => ({ value: m, label: m })) },
            { key: 'action', label: 'Action', value: actionFilter, onChange: v => { setActionFilter(v); setPage(1); }, options: ACTIONS.map(a => ({ value: a, label: a })) },
            { key: 'severity', label: 'Sévérité', value: severityFilter, onChange: v => { setSeverityFilter(v); setPage(1); }, options: [{ value: 'info', label: 'Info' }, { value: 'warning', label: 'Avertissement' }, { value: 'critical', label: 'Critique' }] },
            { key: 'user', label: 'Utilisateur', value: userFilter, onChange: v => { setUserFilter(v); setPage(1); }, options: userMap.map(u => ({ value: u.id, label: `${u.firstName} ${u.lastName}` })) },
          ]}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 mb-5 max-w-md">
        <Field label="Du"><TextInput type="date" value={fromDate} onChange={e => { setFromDate(e.target.value); setPage(1); }} /></Field>
        <Field label="Au"><TextInput type="date" value={toDate} onChange={e => { setToDate(e.target.value); setPage(1); }} /></Field>
      </div>

      <DataTable columns={columns} data={logs} loading={loading} rowKey={l => l.id} page={page} pageSize={pageSize} total={total} onPageChange={setPage} emptyMessage="Aucune entrée dans le journal" />

      <Sheet open={!!detail} onOpenChange={o => !o && setDetail(null)}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Détail de l’entrée d’audit</SheetTitle>
            <SheetDescription>{detail?.description}</SheetDescription>
          </SheetHeader>
          {detail && (
            <div className="mt-6 space-y-5">
              <div className="space-y-2 text-sm">
                {[
                  ['Horodatage', new Date(detail.createdAt).toLocaleString('fr-FR')],
                  ['Utilisateur', userName(detail.userId)],
                  ['Action', detail.action],
                  ['Module', detail.module],
                  ['Ressource', detail.resourceType ? `${detail.resourceType} ${detail.resourceId ?? ''}`.trim() : '—'],
                  ['Adresse IP', detail.ipAddress],
                  ['Sévérité', detail.severity],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 border-b border-border/40 pb-1.5">
                    <span className="text-muted-foreground">{k}</span>
                    <span className="font-medium text-right">{String(v)}</span>
                  </div>
                ))}
              </div>

              {(detail.before || detail.after) && (
                <div>
                  <h4 className="text-sm font-semibold mb-2">Modifications (avant / après)</h4>
                  {diffKeys.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Aucun différentiel enregistré.</p>
                  ) : (
                    <div className="rounded-xl border border-border overflow-hidden">
                      <div className="grid grid-cols-3 text-[11px] uppercase tracking-wide text-muted-foreground bg-muted/30">
                        <span className="px-3 py-2">Champ</span>
                        <span className="px-3 py-2">Avant</span>
                        <span className="px-3 py-2">Après</span>
                      </div>
                      {diffKeys.map(k => (
                        <div key={k} className="grid grid-cols-3 text-xs border-t border-border/50">
                          <span className="px-3 py-2 font-medium">{k}</span>
                          <span className="px-3 py-2 text-destructive/80 font-mono break-words">{detail.before && k in detail.before ? JSON.stringify(detail.before[k]) : '—'}</span>
                          <span className="px-3 py-2 text-green-400/80 font-mono break-words">{detail.after && k in detail.after ? JSON.stringify(detail.after[k]) : '—'}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </DashboardLayout>
  );
}
