import { useMemo, useState } from 'react';
import {
  Briefcase,
  CalendarBlank,
  ClockCounterClockwise,
  Coins,
  Globe,
  Handshake,
  PhoneCall,
  UsersThree,
  Warning,
} from '@phosphor-icons/react';
import { STATUS_COLOR_STYLES } from '../../lib/defaults';
import { getDomainAlerts, getTodayIsoDate } from '../../lib/domainExpiry';
import { formatDateShort, formatDateTime, formatINR } from '../../lib/format';
import type { CrmDataState } from '../../hooks/useCrmData';
import type { AppUserProfile, NavSection } from '../../types/domain';

interface DashboardPageProps {
  profile: AppUserProfile;
  crm: CrmDataState;
  onNavigate: (section: NavSection) => void;
  onOpenLead: (leadId: string) => void;
  onOpenProject: (projectId: string) => void;
  onOpenDomain: (domainId: string) => void;
}

export function DashboardPage({
  profile,
  crm,
  onNavigate,
  onOpenLead,
  onOpenProject,
  onOpenDomain,
}: DashboardPageProps) {
  const isOwner = profile.role === 'owner';
  const [employeeScope, setEmployeeScope] = useState<string>('all');
  const today = getTodayIsoDate();

  const scopedLeads = useMemo(() => {
    if (!isOwner || employeeScope === 'all') return crm.leads;
    return crm.leads.filter((l) => l.assignedEmployeeEmail === employeeScope);
  }, [crm.leads, isOwner, employeeScope]);

  const scopedCalls = useMemo(() => {
    if (!isOwner || employeeScope === 'all') return crm.callLogs;
    return crm.callLogs.filter((c) => c.employeeEmail === employeeScope);
  }, [crm.callLogs, isOwner, employeeScope]);

  const scopedDeals = useMemo(() => {
    if (!isOwner || employeeScope === 'all') return crm.deals;
    return crm.deals.filter((d) => d.assignedEmployeeEmail === employeeScope);
  }, [crm.deals, isOwner, employeeScope]);

  const scopedProjects = useMemo(() => {
    if (!isOwner || employeeScope === 'all') return crm.projects;
    return crm.projects.filter((p) => p.assignedEmployeeEmail === employeeScope);
  }, [crm.projects, isOwner, employeeScope]);

  const scopedIncentives = useMemo(() => {
    if (!isOwner || employeeScope === 'all') return crm.incentives;
    return crm.incentives.filter((i) => i.employeeEmail === employeeScope);
  }, [crm.incentives, isOwner, employeeScope]);

  const leadMetrics = useMemo(() => {
    const counts = {
      total: scopedLeads.length,
      new: 0,
      contacted: 0,
      not_interested: 0,
      pending: 0,
      deal: 0,
      completed: 0,
    };
    let followUpsToday = 0;
    let followUpsOverdue = 0;
    let followUpsUpcoming = 0;

    for (const l of scopedLeads) {
      counts[l.status]++;
      const fu = l.nextFollowUpDate?.slice(0, 10) || '';
      if (fu && l.status !== 'not_interested' && l.status !== 'completed') {
        if (fu === today) followUpsToday++;
        else if (fu < today) followUpsOverdue++;
        else followUpsUpcoming++;
      }
    }
    return { counts, followUpsToday, followUpsOverdue, followUpsUpcoming };
  }, [scopedLeads, today]);

  const projectMetrics = useMemo(() => {
    const completed = scopedProjects.filter((p) => p.status === 'completed').length;
    const active = scopedProjects.length - completed;
    return { total: scopedProjects.length, completed, active };
  }, [scopedProjects]);

  const incentiveMetrics = useMemo(() => {
    const earned = scopedIncentives.reduce((s, i) => s + i.amount, 0);
    const paid = scopedIncentives
      .filter((i) => i.status === 'paid')
      .reduce((s, i) => s + i.amount, 0);
    const pendingOrApproved = earned - paid;
    return { earned, paid, remaining: pendingOrApproved };
  }, [scopedIncentives]);

  const domainAlerts = useMemo(
    () => getDomainAlerts(crm.domains, crm.settings.domainReminderDays, today),
    [crm.domains, crm.settings.domainReminderDays, today]
  );

  const employeeBreakdown = useMemo(() => {
    if (!isOwner) return [];
    const activeStaff = crm.staffDirectory.filter((s) => s.status === 'active');
    return activeStaff.map((s) => ({
      email: s.id,
      name: s.name,
      calls: crm.callLogs.filter((c) => c.employeeEmail === s.id).length,
      deals: crm.deals.filter((d) => d.assignedEmployeeEmail === s.id).length,
      leads: crm.leads.filter((l) => l.assignedEmployeeEmail === s.id).length,
    }));
  }, [isOwner, crm.staffDirectory, crm.callLogs, crm.deals, crm.leads]);

  const maxCalls = Math.max(1, ...employeeBreakdown.map((e) => e.calls));
  const maxDeals = Math.max(1, ...employeeBreakdown.map((e) => e.deals));

  const urgentFollowUpLeads = useMemo(() => {
    return scopedLeads
      .filter(
        (l) =>
          l.nextFollowUpDate &&
          l.nextFollowUpDate.slice(0, 10) <= today &&
          l.status !== 'completed' &&
          l.status !== 'not_interested'
      )
      .sort((a, b) => (a.nextFollowUpDate || '').localeCompare(b.nextFollowUpDate || ''))
      .slice(0, 6);
  }, [scopedLeads, today]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
            {isOwner ? 'Owner Operations Dashboard' : `Welcome, ${profile.name}`}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {isOwner
              ? 'Live overview of WebLaunch Labs leads, outreach calls, website deliveries, domains, and employee incentives.'
              : 'Your assigned outreach queue, follow-ups, deals, and personal incentive status.'}
          </p>
        </div>

        {isOwner && (
          <div className="flex items-center gap-2">
            <label htmlFor="dash-emp-filter" className="text-xs font-semibold text-slate-500">
              Filter View:
            </label>
            <select
              id="dash-emp-filter"
              value={employeeScope}
              onChange={(e) => setEmployeeScope(e.target.value)}
              className="wll-input text-xs w-48"
            >
              <option value="all">All Employees</option>
              {crm.staffDirectory.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('leads')}
          className="text-left wll-surface rounded-2xl p-4 hover:border-blue-500 transition-colors"
        >
          <p className="text-xs text-slate-500 flex items-center justify-between">
            <span>{isOwner ? 'Total Leads' : 'Assigned Leads'}</span>
            <UsersThree size={15} className="text-slate-400" aria-hidden="true" />
          </p>
          <p className="text-2xl font-bold font-mono mt-1.5">{leadMetrics.counts.total}</p>
          <p className="text-[11px] text-slate-500 mt-1">
            {leadMetrics.counts.new} new · {leadMetrics.counts.contacted} contacted
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('pending')}
          className="text-left wll-surface rounded-2xl p-4 hover:border-orange-500 transition-colors"
        >
          <p className="text-xs text-slate-500">Pending Leads</p>
          <p className="text-2xl font-bold font-mono mt-1.5 text-orange-600 dark:text-orange-400">
            {leadMetrics.counts.pending}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {leadMetrics.counts.not_interested} not interested
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('pending')}
          className="text-left wll-surface rounded-2xl p-4 hover:border-red-500 transition-colors"
        >
          <p className="text-xs text-slate-500">Follow-Ups</p>
          <p className="text-2xl font-bold font-mono mt-1.5 text-blue-700 dark:text-blue-400">
            {leadMetrics.followUpsToday} <span className="text-xs font-normal">today</span>
          </p>
          <p className="text-[11px] mt-1">
            <span className={leadMetrics.followUpsOverdue > 0 ? 'text-red-600 font-semibold' : 'text-slate-500'}>
              {leadMetrics.followUpsOverdue} overdue
            </span>
            {' · '}
            <span className="text-slate-500">{leadMetrics.followUpsUpcoming} upcoming</span>
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('calls')}
          className="text-left wll-surface rounded-2xl p-4 hover:border-blue-500 transition-colors"
        >
          <p className="text-xs text-slate-500 flex items-center justify-between">
            <span>Calls Logged</span>
            <PhoneCall size={15} className="text-slate-400" aria-hidden="true" />
          </p>
          <p className="text-2xl font-bold font-mono mt-1.5">{scopedCalls.length}</p>
          <p className="text-[11px] text-slate-500 mt-1">recorded outreach calls</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('deals')}
          className="text-left wll-surface rounded-2xl p-4 hover:border-emerald-500 transition-colors"
        >
          <p className="text-xs text-slate-500 flex items-center justify-between">
            <span>Deals Closed</span>
            <Handshake size={15} className="text-emerald-600" aria-hidden="true" />
          </p>
          <p className="text-2xl font-bold font-mono mt-1.5 text-emerald-700 dark:text-emerald-400">
            {scopedDeals.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">confirmed website deals</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('projects')}
          className="text-left wll-surface rounded-2xl p-4 hover:border-blue-500 transition-colors"
        >
          <p className="text-xs text-slate-500 flex items-center justify-between">
            <span>Website Projects</span>
            <Briefcase size={15} className="text-slate-400" aria-hidden="true" />
          </p>
          <p className="text-2xl font-bold font-mono mt-1.5">
            {projectMetrics.active} <span className="text-xs font-normal">active</span>
          </p>
          <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1">
            {projectMetrics.completed} completed
          </p>
        </button>
      </div>

      {/* Incentive Summary Strip (Employee sees ONLY own; Owner sees team total) */}
      <div className="wll-surface rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center">
            <Coins size={22} weight="duotone" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-bold">
              {isOwner ? 'Employee Incentives Overview' : 'My Incentives Summary'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isOwner
                ? 'Company revenue, expenses, and domain purchase costs are kept outside this system.'
                : 'Your earned incentives from closed deals and payout status.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs">
          <div>
            <p className="text-slate-500">{isOwner ? 'Pending / Approved' : 'Total Earned'}</p>
            <p className="text-lg font-bold font-mono">
              {formatINR(isOwner ? incentiveMetrics.remaining : incentiveMetrics.earned)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Incentives Paid</p>
            <p className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-400">
              {formatINR(incentiveMetrics.paid)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Incentives Remaining</p>
            <p className="text-lg font-bold font-mono text-orange-700 dark:text-orange-400">
              {formatINR(incentiveMetrics.remaining)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('incentives')}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Open Incentives
          </button>
        </div>
      </div>

      {/* Charts Row: Leads by Status & Projects by Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="wll-surface rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold">Leads by Status</h3>
          <div className="space-y-3">
            {crm.settings.leadStatuses.map((st) => {
              const count = leadMetrics.counts[st.key] ?? 0;
              const pct =
                leadMetrics.counts.total > 0
                  ? Math.round((count / leadMetrics.counts.total) * 100)
                  : 0;
              const barColor = STATUS_COLOR_STYLES[st.color]?.hex || '#64748b';
              return (
                <div key={st.key} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-medium">{st.label}</span>
                    <span className="font-mono text-slate-600 dark:text-slate-300">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: barColor }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="wll-surface rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold">Website Projects by Stage</h3>
          <div className="space-y-2.5">
            {crm.settings.projectStatuses.map((stage) => {
              const count = scopedProjects.filter((p) => p.status === stage.key).length;
              const pct =
                scopedProjects.length > 0 ? Math.round((count / scopedProjects.length) * 100) : 0;
              const barColor = STATUS_COLOR_STYLES[stage.color]?.hex || '#64748b';
              return (
                <div key={stage.key} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-medium">{stage.label}</span>
                    <span className="font-mono text-slate-600 dark:text-slate-300">{count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: barColor }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Owner-only Team Charts: Calls by Employee & Deals by Employee */}
      {isOwner && employeeBreakdown.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="wll-surface rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold">Calls by Employee</h3>
            <div className="space-y-3">
              {employeeBreakdown.map((emp) => (
                <div key={emp.email} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-medium">{emp.name}</span>
                    <span className="font-mono font-semibold">{emp.calls} calls</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{ width: `${Math.round((emp.calls / maxCalls) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="wll-surface rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold">Deals Closed by Employee</h3>
            <div className="space-y-3">
              {employeeBreakdown.map((emp) => (
                <div key={emp.email} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-medium">{emp.name}</span>
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      {emp.deals} deals
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all"
                      style={{ width: `${Math.round((emp.deals / maxDeals) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Actionable Operational Panels: Follow-Ups, Domain Expiry Alerts & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Urgent Follow-ups */}
        <section className="wll-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <CalendarBlank size={16} aria-hidden="true" />
              Today &amp; Overdue Follow-Ups
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('pending')}
              className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
            >
              View All
            </button>
          </div>
          {urgentFollowUpLeads.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No overdue or due follow-ups today.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {urgentFollowUpLeads.map((lead) => {
                const isOver = (lead.nextFollowUpDate?.slice(0, 10) || '') < today;
                return (
                  <li key={lead.id} className="py-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenLead(lead.id)}
                      className="w-full text-left flex items-center justify-between gap-2 hover:text-blue-700 dark:hover:text-blue-300"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{lead.businessName}</p>
                        <p className="text-[11px] font-mono text-slate-500">{lead.mobileDisplay}</p>
                      </div>
                      <span
                        className={`shrink-0 text-[11px] font-mono font-semibold ${
                          isOver ? 'text-red-600 dark:text-red-400' : 'text-blue-700 dark:text-blue-400'
                        }`}
                      >
                        {formatDateShort(lead.nextFollowUpDate)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Domain Expiry Alerts */}
        <section className="wll-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Globe size={16} aria-hidden="true" />
              Domain Expiry Alerts
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('domains')}
              className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
            >
              Manage
            </button>
          </div>
          {domainAlerts.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No domains expiring within reminder windows.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {domainAlerts.slice(0, 6).map((alert) => (
                <li key={alert.domain.id} className="py-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenDomain(alert.domain.id)}
                    className="w-full text-left flex items-center justify-between gap-2 hover:text-blue-700 dark:hover:text-blue-300"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold truncate">
                        {alert.domain.domainName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">{alert.domain.clientName}</p>
                    </div>
                    <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold text-orange-700 dark:text-orange-400">
                      <Warning size={12} aria-hidden="true" />
                      {alert.urgencyLabel}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recent Activities */}
        <section className="wll-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <ClockCounterClockwise size={16} aria-hidden="true" />
              {isOwner ? 'Recent Activities' : 'My Recent Activity'}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('activity')}
              className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
            >
              Full Log
            </button>
          </div>
          {crm.activityLogs.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No recent activity logged yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {crm.activityLogs.slice(0, 6).map((log) => (
                <li key={log.id} className="py-2.5 text-xs space-y-0.5">
                  <p className="font-medium text-slate-800 dark:text-slate-200">{log.details}</p>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {log.actorName} · {formatDateTime(log.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Quick Project Alert if upcoming deliveries */}
      {scopedProjects.filter((p) => p.status !== 'completed' && p.expectedCompletionDate).length > 0 && (
        <section className="wll-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Upcoming Website Deliveries</h3>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
            >
              Open Pipeline
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {scopedProjects
              .filter((p) => p.status !== 'completed' && p.expectedCompletionDate)
              .sort((a, b) =>
                (a.expectedCompletionDate || '').localeCompare(b.expectedCompletionDate || '')
              )
              .slice(0, 3)
              .map((proj) => (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => onOpenProject(proj.id)}
                  className="text-left rounded-xl wll-subtle p-3.5 hover:ring-1 hover:ring-blue-500 transition-all"
                >
                  <p className="text-xs font-bold">{proj.businessName}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {proj.packageName} · Stage: {proj.status.replace(/_/g, ' ')}
                  </p>
                  <p className="text-[11px] font-mono font-semibold text-blue-700 dark:text-blue-400 mt-1.5">
                    Due {formatDateShort(proj.expectedCompletionDate)}
                  </p>
                </button>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
