import { useMemo, useState } from 'react';
import { ArrowCounterClockwise, Eye, Prohibit } from '@phosphor-icons/react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatDateTime } from '../../lib/format';
import { changeLeadStatus } from '../../services/leadsService';
import { formatFirebaseError } from '../../services/collections';
import type { LeadRecord, StatusConfigItem } from '../../types/domain';
import { EmptyState } from '../ui/EmptyState';
import { StatusBadge } from '../ui/StatusBadge';
import { LeadDetailModal } from './LeadDetailModal';

interface NotInterestedPageProps {
  leads: LeadRecord[];
  leadStatuses: StatusConfigItem[];
  onOpenCallModal: (lead: LeadRecord) => void;
  onOpenDealModal: (lead: LeadRecord) => void;
}

export function NotInterestedPage({
  leads,
  leadStatuses,
  onOpenCallModal,
  onOpenDealModal,
}: NotInterestedPageProps) {
  const { profile, isOwner } = useAuth();
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [detailLead, setDetailLead] = useState<LeadRecord | null>(null);

  const notInterestedLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads
      .filter((l) => l.status === 'not_interested')
      .filter((l) => {
        if (!q) return true;
        return (
          l.businessNameLower.includes(q) ||
          l.mobile.includes(q) ||
          l.notInterestedReason.toLowerCase().includes(q)
        );
      });
  }, [leads, search]);

  const niMeta = leadStatuses.find((s) => s.key === 'not_interested') ?? {
    key: 'not_interested',
    label: 'Not Interested',
    color: 'red' as const,
  };

  const handleReopenLead = async (lead: LeadRecord) => {
    if (!profile) return;
    try {
      await changeLeadStatus(profile, lead, 'contacted', {
        reason: 'Reopened from Not Interested for follow-up',
      });
      pushToast({ title: 'Lead reopened', description: lead.businessName, tone: 'success' });
    } catch (err) {
      pushToast({ title: 'Failed', description: formatFirebaseError(err), tone: 'error' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Not Interested Leads</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Preserved records with status change audit, reasons, and full call history intact.
          </p>
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search business, phone, or reason..."
          aria-label="Search not interested leads"
          className="wll-input text-xs w-64"
        />
      </div>

      {notInterestedLeads.length === 0 ? (
        <EmptyState
          icon={<Prohibit size={24} aria-hidden="true" />}
          title="No Not Interested leads"
          description="Leads marked Not Interested stay safely archived here with their full history."
        />
      ) : (
        <div className="wll-surface rounded-2xl overflow-hidden">
          <div className="wll-table-region" tabIndex={0} role="region" aria-label="Not interested leads table">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="wll-subtle border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Business</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Mobile</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Reason</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Marked By &amp; When</th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {notInterestedLeads.map((lead) => (
                  <tr key={lead.id} className="border-l-4 border-l-red-500">
                    <td className="px-4 py-3 font-semibold">{lead.businessName}</td>
                    <td className="px-4 py-3 font-mono">{lead.mobileDisplay}</td>
                    <td className="px-4 py-3">
                      <StatusBadge label={niMeta.label} color={niMeta.color} />
                    </td>
                    <td className="px-4 py-3 max-w-sm text-slate-700 dark:text-slate-300">
                      {lead.notInterestedReason || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{lead.notInterestedBy || '—'}</p>
                      <p className="font-mono text-slate-500">
                        {formatDateTime(lead.notInterestedAt || lead.updatedAt)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailLead(lead)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Eye size={14} aria-hidden="true" />
                          History
                        </button>
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => handleReopenLead(lead)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-2.5 py-1 font-medium"
                          >
                            <ArrowCounterClockwise size={13} aria-hidden="true" />
                            Reopen
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <LeadDetailModal
        lead={detailLead}
        onClose={() => setDetailLead(null)}
        leadStatuses={leadStatuses}
        onEditLead={() => {}}
        onLogCall={(l) => {
          setDetailLead(null);
          onOpenCallModal(l);
        }}
        onConvertDeal={(l) => {
          setDetailLead(null);
          onOpenDealModal(l);
        }}
      />
    </div>
  );
}
