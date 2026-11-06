import { useState, useEffect, useMemo } from 'react';
import {
  Plus, Users, Mail, Phone, Trash2, Pencil, Eye, UsersRound,
  Power, BarChart3, Building2,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { SearchFilter } from '@/components/common/SearchFilter';
import { StatusBadge } from '@/components/common/StatusBadge';
import { StatCard } from '@/components/common/StatCard';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { Can } from '@/components/common/PermissionGate';
import { useModulePermissions } from '@/hooks/usePermission';
import { employeesMockService } from '@/services/mock/employees.mock-service';
import { projectsMockService } from '@/services/mock/projects.mock-service';
import { auditMockService } from '@/services/mock/audit.mock-service';
import EmployeeForm from './EmployeeForm';
import { MOCK_PROJECTS } from '@/mocks/projects.mock';
import type { Employee, Team, Project } from '@/types';
import { toast } from 'sonner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

function EmployeeCard({ emp, canUpdate, canDelete, onEdit, onToggle, onDelete, onView }: {
  emp: Employee;
  canUpdate: boolean;
  canDelete: boolean;
  onEdit: (e: Employee) => void;
  onToggle: (e: Employee) => void;
  onDelete: (e: Employee) => void;
  onView: (e: Employee) => void;
}) {
  const projectNames = MOCK_PROJECTS.filter(p => emp.projectIds.includes(p.id)).map(p => p.name);
  return (
    <div className="glass-card p-5 hover:shadow-lg transition-all group">
      <div className="flex items-start gap-3 mb-3">
        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary flex-shrink-0">
          {emp.firstName[0]}{emp.lastName[0]}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-sm truncate">{emp.firstName} {emp.lastName}</span>
          </div>
          <p className="text-xs text-muted-foreground truncate">{emp.position}</p>
          <p className="text-[10px] text-muted-foreground/70">{emp.department}</p>
        </div>
        <StatusBadge status={emp.status} size="sm" />
      </div>
      <div className="space-y-1 mb-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5"><Mail className="w-3 h-3" /><span className="truncate">{emp.email}</span></div>
        <div className="flex items-center gap-1.5"><Phone className="w-3 h-3" /><span>{emp.phone}</span></div>
      </div>
      {emp.skills.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-3">
          {emp.skills.slice(0, 3).map(s => (
            <span key={s} className="text-[10px] px-1.5 py-0.5 rounded-full bg-muted/50 text-muted-foreground">{s}</span>
          ))}
          {emp.skills.length > 3 && <span className="text-[10px] text-muted-foreground">+{emp.skills.length - 3}</span>}
        </div>
      )}
      {projectNames.length > 0 && (
        <p className="text-[10px] text-muted-foreground mb-3 truncate">📍 {projectNames.slice(0, 2).join(', ')}</p>
      )}
      <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
        <button onClick={() => onView(emp)} className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-primary/10 text-primary text-xs hover:bg-primary/20"><Eye className="w-3 h-3" />Voir</button>
        {canUpdate && (
          <>
            <button onClick={() => onEdit(emp)} className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-muted/50 text-xs hover:bg-muted"><Pencil className="w-3 h-3" />Modifier</button>
            <button onClick={() => onToggle(emp)} title={emp.status === 'inactive' ? 'Réactiver' : 'Désactiver'} className="py-1.5 px-2.5 rounded-lg bg-amber-500/10 text-amber-400 text-xs hover:bg-amber-500/20"><Power className="w-3 h-3" /></button>
          </>
        )}
        {canDelete && (
          <button onClick={() => onDelete(emp)} className="py-1.5 px-2.5 rounded-lg bg-destructive/10 text-destructive text-xs hover:bg-destructive/20"><Trash2 className="w-3 h-3" /></button>
        )}
      </div>
    </div>
  );
}

export default function Employees() {
  const { can } = useModulePermissions('employees');
  const [allEmployees, setAllEmployees] = useState<Employee[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [siteFilter, setSiteFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Employee | null>(null);
  const [tab, setTab] = useState('employees');

  const load = async () => {
    setLoading(true);
    const [emps, teamsData, projs] = await Promise.all([
      employeesMockService.getAll(),
      employeesMockService.listTeams(),
      projectsMockService.getAll(),
    ]);
    setAllEmployees(emps);
    setTeams(teamsData);
    setProjects(projs);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const departments = useMemo(
    () => Array.from(new Set(allEmployees.map(e => e.department))).sort(),
    [allEmployees],
  );

  const employees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allEmployees.filter(e => {
      if (q && ![e.firstName, e.lastName, e.position, e.department, e.email].some(v => v.toLowerCase().includes(q))) return false;
      if (statusFilter && e.status !== statusFilter) return false;
      if (departmentFilter && e.department !== departmentFilter) return false;
      if (siteFilter && !e.projectIds.includes(siteFilter)) return false;
      return true;
    });
  }, [allEmployees, search, statusFilter, departmentFilter, siteFilter]);

  const stats = useMemo(() => {
    const total = allEmployees.length;
    const present = allEmployees.filter(e => e.status === 'assigned').length;
    const available = allEmployees.filter(e => e.status === 'available').length;
    const byDept = departments.map(dept => {
      const list = allEmployees.filter(e => e.department === dept);
      const assigned = list.filter(e => e.status === 'assigned').length;
      return { name: dept, taux: list.length ? Math.round((assigned / list.length) * 100) : 0 };
    });
    return { total, present, available, assigned: present, occupancy: byDept };
  }, [allEmployees, departments]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await employeesMockService.delete(deleteTarget.id);
      await auditMockService.log({
        userId: 'u1', action: 'DELETE', module: 'Employees', resourceId: deleteTarget.id, resourceType: 'Employee',
        description: `Suppression employé ${deleteTarget.firstName} ${deleteTarget.lastName}`, ipAddress: '192.168.1.10', severity: 'warning',
      });
      toast.success('Employé supprimé');
    } catch {
      toast.error('Suppression impossible');
    }
    setDeleteTarget(null);
    load();
  };

  const handleToggle = async (emp: Employee) => {
    try {
      const updated = await employeesMockService.toggleStatus(emp.id);
      toast.success(updated.status === 'inactive' ? 'Employé désactivé' : 'Employé réactivé');
      load();
    } catch {
      toast.error('Action impossible');
    }
  };

  return (
    <DashboardLayout>
      <PageHeader
        title="Équipes & Employés"
        subtitle={`${stats.total} employés`}
        icon={<Users className="w-5 h-5" />}
        actions={
          <Can permission="employees.create" disabledHint="Droit employees.create requis">
            <button
              onClick={() => { setEditTarget(null); setFormOpen(true); }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90"
            >
              <Plus className="w-4 h-4" /> Nouvel employé
            </button>
          </Can>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Total employés" value={stats.total} icon={<Users className="w-5 h-5" />} color="primary" />
        <StatCard title="Sur chantier" value={stats.present} subtitle="Affectés aujourd'hui" icon={<Building2 className="w-5 h-5" />} color="blue" />
        <StatCard title="Disponibles" value={stats.available} icon={<Users className="w-5 h-5" />} color="primary" />
        <StatCard title="Équipes" value={teams.length} icon={<UsersRound className="w-5 h-5" />} color="orange" />
      </div>

      <div className="glass-card p-5 mb-6">
        <h3 className="font-semibold text-sm mb-1 flex items-center gap-2"><BarChart3 className="w-4 h-4 text-primary" /> Taux d'occupation par département</h3>
        <p className="text-xs text-muted-foreground mb-3">Part des effectifs actuellement affectés à un chantier.</p>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={stats.occupancy} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,30%,18%)" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'hsl(220,15%,60%)' }} interval={0} angle={-15} textAnchor="end" height={50} />
            <YAxis unit="%" tick={{ fontSize: 11, fill: 'hsl(220,15%,60%)' }} />
            <Tooltip contentStyle={{ background: 'hsl(220,40%,10%)', border: '1px solid hsl(220,30%,18%)', borderRadius: 12, fontSize: 12 }} formatter={(v: number) => [`${v}%`, 'Occupation']} />
            <Bar dataKey="taux" fill="hsl(250,80%,65%)" radius={[4, 4, 0, 0]} maxBarSize={40} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <div className="flex items-center justify-between mb-4 gap-4 flex-wrap">
          <TabsList className="glass-card p-1">
            <TabsTrigger value="employees" className="text-xs">Employés ({stats.total})</TabsTrigger>
            <TabsTrigger value="teams" className="text-xs">Équipes ({teams.length})</TabsTrigger>
          </TabsList>
          {tab === 'employees' && (
            <SearchFilter
              value={search} onChange={setSearch}
              placeholder="Rechercher..."
              filters={[
                { key: 'department', label: 'Département', value: departmentFilter, onChange: setDepartmentFilter, options: departments.map(d => ({ value: d, label: d })) },
                { key: 'site', label: 'Site', value: siteFilter, onChange: setSiteFilter, options: projects.map(p => ({ value: p.id, label: p.name })) },
                { key: 'status', label: 'Statut', value: statusFilter, onChange: setStatusFilter, options: [{ value: 'available', label: 'Disponible' }, { value: 'assigned', label: 'Affecté' }, { value: 'on-leave', label: 'En congé' }, { value: 'inactive', label: 'Inactif' }] },
              ]}
            />
          )}
        </div>

        <TabsContent value="employees">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => <div key={i} className="glass-card p-5 h-48 animate-pulse" />)}
            </div>
          ) : employees.length === 0 ? (
            <EmptyState icon={<Users className="w-8 h-8" />} title="Aucun employé trouvé" />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {employees.map(emp => (
                <EmployeeCard
                  key={emp.id} emp={emp}
                  canUpdate={can.update === true} canDelete={can.delete === true}
                  onEdit={e => { setEditTarget(e); setFormOpen(true); }}
                  onToggle={handleToggle}
                  onDelete={e => setDeleteTarget(e)}
                  onView={e => setSelectedEmployee(e)}
                />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="teams">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {teams.map(team => {
              const lead = allEmployees.find(e => e.id === team.leadId);
              const memberCount = team.memberIds.length;
              const project = projects.find(p => p.id === team.projectId);
              return (
                <div key={team.id} className="glass-card p-5">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
                        <UsersRound className="w-4 h-4 text-primary" />
                      </div>
                      <div>
                        <p className="font-semibold text-sm">{team.name}</p>
                        <p className="text-xs text-muted-foreground">{team.specialty}</p>
                      </div>
                    </div>
                    <StatusBadge status={team.status} size="sm" />
                  </div>
                  <div className="space-y-1.5 text-xs text-muted-foreground">
                    <p>Chef : <span className="text-foreground">{lead ? `${lead.firstName} ${lead.lastName}` : '—'}</span></p>
                    <p>Projet : <span className="text-foreground">{project?.name ?? '—'}</span></p>
                    <p>{memberCount} membre{memberCount !== 1 ? 's' : ''}</p>
                  </div>
                  <div className="flex gap-1 mt-3">
                    {team.memberIds.slice(0, 5).map((mId, i) => {
                      const m = allEmployees.find(e => e.id === mId);
                      return (
                        <div key={i} className="w-7 h-7 rounded-full bg-muted flex items-center justify-center text-[10px] font-medium -ml-1 first:ml-0 border-2 border-card" title={m ? `${m.firstName} ${m.lastName}` : ''}>
                          {m ? `${m.firstName[0]}${m.lastName[0]}` : '?'}
                        </div>
                      );
                    })}
                    {memberCount > 5 && <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center text-[10px] -ml-1 border-2 border-card">+{memberCount - 5}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </TabsContent>
      </Tabs>

      {/* Employee detail dialog */}
      <Dialog open={!!selectedEmployee} onOpenChange={o => !o && setSelectedEmployee(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Profil employé</DialogTitle></DialogHeader>
          {selectedEmployee && (
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center text-xl font-bold text-primary">
                  {selectedEmployee.firstName[0]}{selectedEmployee.lastName[0]}
                </div>
                <div>
                  <h3 className="font-bold">{selectedEmployee.firstName} {selectedEmployee.lastName}</h3>
                  <p className="text-sm text-muted-foreground">{selectedEmployee.position} – {selectedEmployee.department}</p>
                  <StatusBadge status={selectedEmployee.status} className="mt-1" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                {[
                  ['Email', selectedEmployee.email],
                  ['Téléphone', selectedEmployee.phone],
                  ['Embauché le', new Date(selectedEmployee.hireDate).toLocaleDateString('fr-FR')],
                  ['Salaire', selectedEmployee.salary ? `${selectedEmployee.salary.toLocaleString('fr-FR')} DT` : '—'],
                  ['Adresse', selectedEmployee.address ?? '—'],
                  ['Contact d\'urgence', selectedEmployee.emergencyContact ?? '—'],
                  ['Chantiers', selectedEmployee.projectIds.length.toString()],
                  ['Statut', selectedEmployee.availability ? 'Disponible' : 'Indisponible'],
                ].map(([k, v]) => (
                  <div key={k} className="glass-card p-3">
                    <div className="text-xs text-muted-foreground">{k}</div>
                    <div className="font-medium text-xs mt-0.5">{String(v)}</div>
                  </div>
                ))}
              </div>
              {selectedEmployee.skills.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1.5">Compétences</p>
                  <div className="flex flex-wrap gap-1">{selectedEmployee.skills.map(s => <span key={s} className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary">{s}</span>)}</div>
                </div>
              )}
              {selectedEmployee.certifications.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1.5">Certifications / EPI</p>
                  <div className="flex flex-wrap gap-1">{selectedEmployee.certifications.map(c => <span key={c} className="text-xs px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">{c}</span>)}</div>
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <Can permission="employees.update">
                  <button onClick={() => { const e = selectedEmployee; setSelectedEmployee(null); setEditTarget(e); setFormOpen(true); }} className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-primary/10 text-primary text-sm hover:bg-primary/20"><Pencil className="w-4 h-4" />Modifier</button>
                </Can>
                <Can permission="employees.delete">
                  <button onClick={() => { const e = selectedEmployee; setSelectedEmployee(null); setDeleteTarget(e); }} className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-destructive/10 text-destructive text-sm hover:bg-destructive/20"><Trash2 className="w-4 h-4" />Supprimer</button>
                </Can>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <EmployeeForm open={formOpen} onOpenChange={setFormOpen} employee={editTarget} onSaved={load} />

      <ConfirmDialog
        open={!!deleteTarget} onOpenChange={o => !o && setDeleteTarget(null)}
        title="Supprimer l'employé"
        description={`Supprimer ${deleteTarget?.firstName} ${deleteTarget?.lastName} ? Cette action est irréversible.`}
        confirmLabel="Supprimer" variant="destructive" onConfirm={handleDelete}
      />
    </DashboardLayout>
  );
}
