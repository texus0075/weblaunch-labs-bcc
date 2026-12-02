import { useEffect, useMemo, useState } from 'react';
import { ClockCounterClockwise } from '@phosphor-icons/react';
import { formatDateTime } from '../../lib/format';
import type { ActivityAction, ActivityLogRecord, StaffDirectoryItem } from '../../types/domain';
import { EmptyState } from '../ui/EmptyState';

interface ActivityLogPageProps {
  logs: ActivityLogRecord[];
  staffDirectory: StaffDirectoryItem[];
  isOwner: boolean;
  initialEmployeeFilter?: string | null;
  onClearFilter?: () => void;
}

export function ActivityLogPage({
  logs,
  staffDirectory,
  isOwner,
  initialEmployeeFilter,
  onClearFilter,
}: ActivityLogPageProps) {
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState<'all' | ActivityAction>('all');
  const [entityTypeFilter, setEntityTypeFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!initialEmployeeFilter) return;
    setEmployeeFilter(initialEmployeeFilter);
    onClearFilter?.();
  }, [initialEmployeeFilter, onClearFilter]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (isOwner && employeeFilter !== 'all' && log.actorEmail !== employeeFilter) return false;
      if (actionFilter !== 'all' && log.action !== actionFilter) return false;
      if (entityTypeFilter !== 'all' && log.entityType !== entityTypeFilter) return false;
      const d = log.createdAt.slice(0, 10);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      if (
        q &&
        !log.entityLabel.toLowerCase().includes(q) &&
        !log.details.toLowerCase().includes(q) &&
        !log.actorName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [logs, isOwner, employeeFilter, actionFilter, entityTypeFilter, dateFrom, dateTo, search]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold tracking-tight">
          {isOwner ? 'Activity & Audit Log' : 'My Activity History'}
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          {isOwner
            ? 'Immutable audit trail of all employee and owner actions across leads, imports, calls, projects, and incentives.'
            : 'Chronological record of actions you performed across your assigned leads and projects.'}
        </p>
      </div>

      <div className="wll-surface rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search lead, project, or details..."
          aria-label="Search activity logs"
          className="wll-input text-xs lg:col-span-2"
        />

        {isOwner && (
          <select
            aria-label="Filter by employee"
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="wll-input text-xs"
          >
            <option value="all">All Staff</option>
            {staffDirectory.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        )}

        <select
          aria-label="Filter by action"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value as 'all' | ActivityAction)}
          className="wll-input text-xs"
        >
          <option value="all">All Actions</option>
          <option value="lead_added">Lead Added</option>
          <option value="excel_import">Excel Import</option>
          <option value="lead_assigned">Lead Assigned</option>
          <option value="lead_status_changed">Lead Status Changed</option>
          <option value="call_logged">Call Logged</option>
          <option value="followup_scheduled">Follow-Up Scheduled</option>
          <option value="deal_created">Deal Created</option>
          <option value="project_updated">Project Updated</option>
          <option value="project_completed">Project Completed</option>
          <option value="domain_added">Domain Added</option>
          <option value="incentive_created">Incentive Created</option>
          <option value="incentive_paid">Incentive Paid</option>
          <option value="record_edited">Record Edited</option>
          <option value="record_deleted">Record Deleted</option>
        </select>

        <select
          aria-label="Filter by record type"
          value={entityTypeFilter}
          onChange={(e) => setEntityTypeFilter(e.target.value)}
          className="wll-input text-xs"
        >
          <option value="all">All Records</option>
          <option value="lead">Leads</option>
          <option value="import">Imports</option>
          <option value="call">Calls</option>
          <option value="deal">Deals</option>
          <option value="project">Projects</option>
          <option value="domain">Domains</option>
          <option value="incentive">Incentives</option>
          <option value="employee">Employees</option>
        </select>

        <div className="flex gap-2">
          <input
            type="date"
            aria-label="Activity date from"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="wll-input font-mono text-xs"
          />
          <input
            type="date"
            aria-label="Activity date to"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="wll-input font-mono text-xs"
          />
        </div>
      </div>

      {filteredLogs.length === 0 ? (
        <EmptyState
          icon={<ClockCounterClockwise size={24} aria-hidden="true" />}
          title="No matching activity logs"
          description="Actions taken across the workspace are recorded automatically and cannot be deleted."
        />
      ) : (
        <div className="wll-surface rounded-2xl overflow-hidden">
          <div className="wll-table-region" tabIndex={0} role="region" aria-label="Activity audit log table">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="wll-subtle border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Timestamp</th>
                  <th scope="col" className="px-4 py-3 font-semibold">User</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Action</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Record</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Summary &amp; Changes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono whitespace-nowrap text-slate-500">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{log.actorName}</p>
                      <p className="text-[11px] text-slate-500 capitalize">{log.actorRole}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-md wll-subtle px-2 py-0.5 font-medium capitalize">
                        {log.action.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{log.entityLabel}</p>
                      <p className="text-[11px] text-slate-500 capitalize">{log.entityType}</p>
                    </td>
                    <td className="px-4 py-3 max-w-md space-y-1">
                      <p className="text-slate-800 dark:text-slate-200">{log.details}</p>
                      {(log.previousValue || log.newValue) && (
                        <p className="font-mono text-[11px] text-slate-500 break-all">
                          {log.previousValue ? `Before: ${log.previousValue}` : ''}
                          {log.previousValue && log.newValue ? ' → ' : ''}
                          {log.newValue ? `After: ${log.newValue}` : ''}
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
