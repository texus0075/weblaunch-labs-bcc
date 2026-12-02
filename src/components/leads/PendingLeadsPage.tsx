import { useMemo, useState } from 'react';
import { CalendarCheck, ClockCountdown, Handshake, PhoneCall, Warning } from '@phosphor-icons/react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getTodayIsoDate } from '../../lib/domainExpiry';
import { formatDateShort } from '../../lib/format';
import { buildTelHref } from '../../lib/phone';
import { changeLeadStatus } from '../../services/leadsService';
import { formatFirebaseError } from '../../services/collections';
import type { LeadRecord, WebsitePackage } from '../../types/domain';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';

interface PendingLeadsPageProps {
  leads: LeadRecord[];
  packages: WebsitePackage[];
  onOpenCallModal: (lead: LeadRecord) => void;
  onOpenDealModal: (lead: LeadRecord) => void;
}

export function PendingLeadsPage({
  leads,
  packages,
  onOpenCallModal,
  onOpenDealModal,
}: PendingLeadsPageProps) {
  const { profile } = useAuth();
  const { pushToast } = useToast();

  const [tab, setTab] = useState<'all' | 'overdue' | 'today' | 'upcoming'>('all');
  const [editingLead, setEditingLead] = useState<LeadRecord | null>(null);
  const [nextDate, setNextDate] = useState('');
  const [nextTime, setNextTime] = useState('');
  const [expectedPkgId, setExpectedPkgId] = useState('');
  const [notes, setNotes] = useState('');

  const today = getTodayIsoDate();

  const pendingLeads = useMemo(
    () => leads.filter((l) => l.status === 'pending'),
    [leads]
  );

  const overdueLeads = useMemo(
    () => pendingLeads.filter((l) => l.nextFollowUpDate && l.nextFollowUpDate.slice(0, 10) < today),
    [pendingLeads, today]
  );
  const todayLeads = useMemo(
    () => pendingLeads.filter((l) => l.nextFollowUpDate && l.nextFollowUpDate.slice(0, 10) === today),
    [pendingLeads, today]
  );
  const upcomingLeads = useMemo(
    () => pendingLeads.filter((l) => l.nextFollowUpDate && l.nextFollowUpDate.slice(0, 10) > today),
    [pendingLeads, today]
  );

  const visibleLeads = useMemo(() => {
    if (tab === 'overdue') return overdueLeads;
    if (tab === 'today') return todayLeads;
    if (tab === 'upcoming') return upcomingLeads;
    return [...pendingLeads].sort((a, b) =>
      (a.nextFollowUpDate || '9999').localeCompare(b.nextFollowUpDate || '9999')
    );
  }, [tab, pendingLeads, overdueLeads, todayLeads, upcomingLeads]);

  const openReschedule = (lead: LeadRecord) => {
    setEditingLead(lead);
    setNextDate(lead.nextFollowUpDate?.slice(0, 10) || today);
    setNextTime(lead.nextFollowUpTime || '11:00');
    setExpectedPkgId(lead.expectedPackageId || '');
    setNotes(lead.additionalNotes || '');
  };

  const handleSaveUpdate = async () => {
    if (!profile || !editingLead) return;
    const pkg = packages.find((p) => p.id === expectedPkgId);
    try {
      await changeLeadStatus(profile, editingLead, 'pending', {
        followUpDate: nextDate || null,
        followUpTime: nextTime || null,
        expectedPackageId: pkg?.id ?? null,
        expectedPackageName: pkg ? `${pkg.name} (₹${pkg.price.toLocaleString('en-IN')})` : null,
        notes,
      });
      pushToast({ title: 'Pending follow-up updated', description: editingLead.businessName, tone: 'success' });
      setEditingLead(null);
    } catch (err) {
      pushToast({ title: 'Update failed', description: formatFirebaseError(err), tone: 'error' });
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Pending Leads &amp; Follow-Ups</h2>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Interested businesses awaiting confirmation. Overdue follow-ups are highlighted first.
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setTab('all')}
          className={`text-left rounded-xl p-4 border transition-colors ${
            tab === 'all'
              ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/50'
              : 'wll-surface'
          }`}
        >
          <p className="text-xs text-slate-500">All Pending</p>
          <p className="text-2xl font-bold font-mono mt-1">{pendingLeads.length}</p>
        </button>

        <button
          type="button"
          onClick={() => setTab('today')}
          className={`text-left rounded-xl p-4 border transition-colors ${
            tab === 'today'
              ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50'
              : 'wll-surface'
          }`}
        >
          <p className="text-xs text-slate-500">Today&apos;s Follow-Ups</p>
          <p className="text-2xl font-bold font-mono mt-1 text-blue-700 dark:text-blue-400">
            {todayLeads.length}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTab('overdue')}
          className={`text-left rounded-xl p-4 border transition-colors ${
            tab === 'overdue'
              ? 'border-red-600 bg-red-50 dark:bg-red-950/50'
              : 'wll-surface'
          }`}
        >
          <p className="text-xs text-slate-500 flex items-center gap-1">
            <Warning size={13} className="text-red-600" aria-hidden="true" />
            Overdue Follow-Ups
          </p>
          <p className="text-2xl font-bold font-mono mt-1 text-red-600 dark:text-red-400">
            {overdueLeads.length}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTab('upcoming')}
          className={`text-left rounded-xl p-4 border transition-colors ${
            tab === 'upcoming'
              ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50'
              : 'wll-surface'
          }`}
        >
          <p className="text-xs text-slate-500">Upcoming Follow-Ups</p>
          <p className="text-2xl font-bold font-mono mt-1 text-emerald-700 dark:text-emerald-400">
            {upcomingLeads.length}
          </p>
        </button>
      </div>

      {visibleLeads.length === 0 ? (
        <EmptyState
          icon={<ClockCountdown size={24} aria-hidden="true" />}
          title="No pending leads in this bucket"
          description="Interested businesses marked as Pending after a call appear here with their next follow-up date."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleLeads.map((lead) => {
            const fu = lead.nextFollowUpDate?.slice(0, 10) || '';
            const isOverdue = Boolean(fu && fu < today);
            const isToday = fu === today;
            return (
              <article
                key={lead.id}
                className={`wll-surface rounded-2xl p-4 sm:p-5 space-y-3 border-l-4 ${
                  isOverdue
                    ? 'border-l-red-600 bg-red-50/30 dark:bg-red-950/20'
                    : isToday
                    ? 'border-l-blue-600'
                    : 'border-l-orange-500'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-base">{lead.businessName}</h3>
                    <p className="font-mono text-xs text-slate-600 dark:text-slate-300">
                      <a href={buildTelHref(lead.mobile)} className="text-emerald-700 dark:text-emerald-400 hover:underline">
                        {lead.mobileDisplay}
                      </a>
                      {' · '}
                      {lead.assignedEmployeeName || 'Unassigned'}
                    </p>
                  </div>
                  {isOverdue ? (
                    <span className="rounded-full bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 px-2.5 py-0.5 text-[11px] font-semibold">
                      Overdue ({formatDateShort(fu)})
                    </span>
                  ) : isToday ? (
                    <span className="rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 px-2.5 py-0.5 text-[11px] font-semibold">
                      Follow-Up Today
                    </span>
                  ) : (
                    <span className="rounded-full bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300 px-2.5 py-0.5 text-[11px] font-semibold">
                      {fu ? formatDateShort(fu) : 'No date set'}
                    </span>
                  )}
                </div>

                <dl className="grid grid-cols-2 gap-2 text-xs wll-subtle rounded-xl p-3">
                  <div>
                    <dt className="text-slate-500">Last Contact</dt>
                    <dd className="font-mono font-medium">{formatDateShort(lead.lastCallDate)}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Follow-Up Time</dt>
                    <dd className="font-mono font-medium">{lead.nextFollowUpTime || '—'}</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-slate-500">Expected Package</dt>
                    <dd className="font-medium">{lead.expectedPackageName || 'Not specified'}</dd>
                  </div>
                </dl>

                {(lead.callNotes || lead.additionalNotes) && (
                  <div className="text-xs space-y-1 text-slate-700 dark:text-slate-300">
                    {lead.callNotes && (
                      <p>
                        <strong>Call Notes:</strong> {lead.callNotes}
                      </p>
                    )}
                    {lead.additionalNotes && (
                      <p>
                        <strong>Additional Notes:</strong> {lead.additionalNotes}
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={buildTelHref(lead.mobile)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 text-xs font-semibold"
                  >
                    <PhoneCall size={14} weight="bold" aria-hidden="true" />
                    Call
                  </a>
                  <button
                    type="button"
                    onClick={() => onOpenCallModal(lead)}
                    className="rounded-lg bg-blue-700 hover:bg-blue-800 text-white px-3 py-1.5 text-xs font-semibold"
                  >
                    Log Follow-Up Call
                  </button>
                  <button
                    type="button"
                    onClick={() => openReschedule(lead)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium"
                  >
                    <CalendarCheck size={14} aria-hidden="true" />
                    Update Follow-Up
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDealModal(lead)}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold"
                  >
                    <Handshake size={14} aria-hidden="true" />
                    Close Deal
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(editingLead)}
        onClose={() => setEditingLead(null)}
        title={`Update Pending Follow-Up: ${editingLead?.businessName || ''}`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="resched-date" className="block text-xs font-semibold">Next Follow-Up</label>
              <input
                id="resched-date"
                type="date"
                value={nextDate}
                onChange={(e) => setNextDate(e.target.value)}
                className="wll-input font-mono"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="resched-time" className="block text-xs font-semibold">Time</label>
              <input
                id="resched-time"
                type="time"
                value={nextTime}
                onChange={(e) => setNextTime(e.target.value)}
                className="wll-input font-mono"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="resched-pkg" className="block text-xs font-semibold">Expected Package</label>
            <select
              id="resched-pkg"
              value={expectedPkgId}
              onChange={(e) => setExpectedPkgId(e.target.value)}
              className="wll-input"
            >
              <option value="">Not specified</option>
              {packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (₹{p.price.toLocaleString('en-IN')})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="resched-notes" className="block text-xs font-semibold">Notes</label>
            <textarea
              id="resched-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="wll-input"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingLead(null)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveUpdate}
              className="rounded-lg bg-blue-700 text-white px-4 py-2 text-sm font-semibold"
            >
              Save Follow-Up
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
