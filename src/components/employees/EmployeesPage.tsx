import React, { useState } from 'react';
import { PencilSimple, Plus, UserCheck, UserMinus, UsersFour } from '@phosphor-icons/react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { DEFAULT_EMPLOYEE_PERMISSIONS } from '../../lib/defaults';
import { getTodayIsoDate } from '../../lib/domainExpiry';
import { formatDateShort, formatINR } from '../../lib/format';
import { formatFirebaseError } from '../../services/collections';
import { saveEmployeeInvite } from '../../services/staffService';
import type {
  AccountStatus,
  CallLogRecord,
  ClientProjectRecord,
  DealRecord,
  IncentiveRecord,
  LeadRecord,
  StaffInvite,
  StaffPermissions,
} from '../../types/domain';
import { Modal } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface EmployeesPageProps {
  invites: StaffInvite[];
  leads: LeadRecord[];
  callLogs: CallLogRecord[];
  deals: DealRecord[];
  projects: ClientProjectRecord[];
  incentives: IncentiveRecord[];
  onInspectActivity: (email: string) => void;
}

export function EmployeesPage({
  invites,
  leads,
  callLogs,
  deals,
  projects,
  incentives,
  onInspectActivity,
}: EmployeesPageProps) {
  const { profile } = useAuth();
  const { pushToast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffInvite | null>(null);

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'employee' | 'owner'>('employee');
  const [joiningDate, setJoiningDate] = useState(getTodayIsoDate());
  const [status, setStatus] = useState<AccountStatus>('active');
  const [permissions, setPermissions] = useState<StaffPermissions>(DEFAULT_EMPLOYEE_PERMISSIONS);
  const [saving, setSaving] = useState(false);

  const openAdd = () => {
    setEditing(null);
    setEmail('');
    setName('');
    setPhone('');
    setRole('employee');
    setJoiningDate(getTodayIsoDate());
    setStatus('active');
    setPermissions({ ...DEFAULT_EMPLOYEE_PERMISSIONS });
    setModalOpen(true);
  };

  const openEdit = (inv: StaffInvite) => {
    setEditing(inv);
    setEmail(inv.email);
    setName(inv.name);
    setPhone(inv.phone);
    setRole(inv.role);
    setJoiningDate(inv.joiningDate || getTodayIsoDate());
    setStatus(inv.status);
    setPermissions({ ...DEFAULT_EMPLOYEE_PERMISSIONS, ...inv.permissions });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    try {
      await saveEmployeeInvite(
        profile,
        {
          email,
          name,
          phone,
          role,
          status,
          joiningDate,
          permissions,
        },
        !editing
      );
      pushToast({
        title: editing ? 'Employee updated' : 'Employee invited',
        description: `${name} (${email.toLowerCase()}) can now sign in with Google.`,
        tone: 'success',
      });
      setModalOpen(false);
    } catch (err) {
      pushToast({ title: 'Save failed', description: formatFirebaseError(err), tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (inv: StaffInvite) => {
    if (!profile || inv.email === profile.email) return;
    const nextStatus: AccountStatus = inv.status === 'active' ? 'inactive' : 'active';
    try {
      await saveEmployeeInvite(
        profile,
        {
          email: inv.email,
          name: inv.name,
          phone: inv.phone,
          role: inv.role,
          status: nextStatus,
          joiningDate: inv.joiningDate,
          permissions: inv.permissions,
        },
        false
      );
      pushToast({
        title: nextStatus === 'active' ? 'Account reactivated' : 'Account deactivated',
        description: inv.name,
        tone: 'info',
      });
    } catch (err) {
      pushToast({ title: 'Update failed', description: formatFirebaseError(err), tone: 'error' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Team &amp; Employee Management</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Add employees by Gmail address so they can sign in with Google, control permissions, and monitor output.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white px-4 py-2 text-sm font-semibold"
        >
          <Plus size={18} weight="bold" aria-hidden="true" />
          Add Employee
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {invites.map((inv) => {
          const assignedLeadsCount = leads.filter((l) => l.assignedEmployeeEmail === inv.email).length;
          const contactedCount = leads.filter(
            (l) => l.assignedEmployeeEmail === inv.email && l.status !== 'new'
          ).length;
          const pendingCount = leads.filter(
            (l) => l.assignedEmployeeEmail === inv.email && l.status === 'pending'
          ).length;
          const callsMade = callLogs.filter((c) => c.employeeEmail === inv.email).length;
          const dealsClosed = deals.filter((d) => d.assignedEmployeeEmail === inv.email).length;
          const completedProj = projects.filter(
            (p) => p.assignedEmployeeEmail === inv.email && p.status === 'completed'
          ).length;

          const empIncentives = incentives.filter((i) => i.employeeEmail === inv.email);
          const earned = empIncentives.reduce((sum, i) => sum + i.amount, 0);
          const paid = empIncentives
            .filter((i) => i.status === 'paid')
            .reduce((sum, i) => sum + i.amount, 0);
          const remaining = earned - paid;

          return (
            <article key={inv.email} className="wll-surface rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-xl wll-subtle flex items-center justify-center text-blue-700 dark:text-blue-400">
                    <UsersFour size={22} weight="duotone" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-base">{inv.name}</h3>
                      <span className="rounded-md wll-subtle px-2 py-0.5 text-[11px] font-semibold capitalize">
                        {inv.role}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-mono">{inv.email}</p>
                    {inv.phone && <p className="text-xs text-slate-500 font-mono">{inv.phone}</p>}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={inv.status === 'active' ? 'Active' : 'Inactive'}
                    color={inv.status === 'active' ? 'emerald' : 'red'}
                  />
                  <span className="text-[11px] text-slate-500 font-mono">
                    Joined {formatDateShort(inv.joiningDate)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center wll-subtle rounded-xl p-3 text-xs">
                <div>
                  <p className="text-[11px] text-slate-500">Assigned</p>
                  <p className="font-bold font-mono">{assignedLeadsCount}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Contacted</p>
                  <p className="font-bold font-mono">{contactedCount}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Calls</p>
                  <p className="font-bold font-mono">{callsMade}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Pending</p>
                  <p className="font-bold font-mono">{pendingCount}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Deals</p>
                  <p className="font-bold font-mono text-emerald-700 dark:text-emerald-400">
                    {dealsClosed}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Completed</p>
                  <p className="font-bold font-mono">{completedProj}</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                <div>
                  <p className="text-[11px] text-slate-500">Incentive Earned</p>
                  <p className="font-bold font-mono">{formatINR(earned)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Paid</p>
                  <p className="font-bold font-mono text-emerald-700 dark:text-emerald-400">
                    {formatINR(paid)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Remaining</p>
                  <p className="font-bold font-mono text-orange-700 dark:text-orange-400">
                    {formatINR(remaining)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onInspectActivity(inv.email)}
                  className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                >
                  View Activity History →
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(inv)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium"
                  >
                    <PencilSimple size={14} aria-hidden="true" />
                    Edit &amp; Permissions
                  </button>
                  {inv.email !== profile?.email && (
                    <button
                      type="button"
                      onClick={() => toggleStatus(inv)}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        inv.status === 'active'
                          ? 'border border-red-300 text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-300'
                          : 'bg-emerald-700 text-white hover:bg-emerald-800'
                      }`}
                    >
                      {inv.status === 'active' ? (
                        <>
                          <UserMinus size={14} aria-hidden="true" />
                          Deactivate
                        </>
                      ) : (
                        <>
                          <UserCheck size={14} aria-hidden="true" />
                          Activate
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Team Member: ${editing.name}` : 'Add New Employee'}
        subtitle="They sign in using Google with this exact Gmail address."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="emp-email" className="block text-xs font-semibold">
              Google Email Address <span className="text-red-600">*</span>
            </label>
            <input
              id="emp-email"
              type="email"
              required
              disabled={Boolean(editing)}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="wll-input disabled:opacity-60"
              placeholder="employee@gmail.com"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="emp-name" className="block text-xs font-semibold">
                Full Name <span className="text-red-600">*</span>
              </label>
              <input
                id="emp-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="wll-input"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="emp-phone" className="block text-xs font-semibold">Phone Number</label>
              <input
                id="emp-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="wll-input font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <label htmlFor="emp-role" className="block text-xs font-semibold">Role</label>
              <select
                id="emp-role"
                value={role}
                disabled={editing?.email === profile?.email}
                onChange={(e) => setRole(e.target.value as 'employee' | 'owner')}
                className="wll-input disabled:opacity-60"
              >
                <option value="employee">Employee</option>
                <option value="owner">Owner (Full Access)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="emp-join" className="block text-xs font-semibold">Joining Date</label>
              <input
                id="emp-join"
                type="date"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="wll-input font-mono"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="emp-status" className="block text-xs font-semibold">Account Status</label>
              <select
                id="emp-status"
                value={status}
                disabled={editing?.email === profile?.email}
                onChange={(e) => setStatus(e.target.value as AccountStatus)}
                className="wll-input disabled:opacity-60"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive (Blocked)</option>
              </select>
            </div>
          </div>

          {role !== 'owner' && (
            <fieldset className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5 text-xs">
              <legend className="px-1.5 font-semibold">Granular Employee Permissions</legend>
              {(
                [
                  ['canViewAllLeads', 'Can view all company leads (not just assigned)'],
                  ['canImportLeads', 'Can upload Excel lead sheets'],
                  ['canBulkAssign', 'Can reassign leads between employees'],
                  ['canManageEvents', 'Can create & edit own calendar events'],
                  ['canEditAllAssignedProjects', 'Can update assigned client website projects'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={permissions[key]}
                    onChange={(e) =>
                      setPermissions((p) => ({ ...p, [key]: e.target.checked }))
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
            </fieldset>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-700 hover:bg-blue-800 text-white px-5 py-2 text-sm font-semibold"
            >
              {saving ? 'Saving...' : 'Save Employee'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
