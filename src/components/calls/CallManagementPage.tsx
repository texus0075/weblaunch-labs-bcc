import { useMemo, useState } from 'react';
import { ArrowSquareOut, PhoneCall, Play } from '@phosphor-icons/react';
import { formatDateTime, formatDuration, normalizeUrlInput } from '../../lib/format';
import { buildTelHref } from '../../lib/phone';
import { fetchCallRecordingAudio } from '../../services/callsService';
import type { CallLogRecord, CallOutcome, LeadRecord, StaffDirectoryItem } from '../../types/domain';
import { EmptyState } from '../ui/EmptyState';

interface CallManagementPageProps {
  leads: LeadRecord[];
  callLogs: CallLogRecord[];
  staffDirectory: StaffDirectoryItem[];
  isOwner: boolean;
  onOpenCallModal: (lead: LeadRecord) => void;
}

export function CallManagementPage({
  leads,
  callLogs,
  staffDirectory,
  isOwner,
  onOpenCallModal,
}: CallManagementPageProps) {
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | CallOutcome>('all');
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [audioMap, setAudioMap] = useState<Record<string, string>>({});

  const callQueue = useMemo(() => {
    return leads
      .filter((l) => l.status === 'new' || l.status === 'contacted' || l.status === 'pending')
      .slice(0, 30);
  }, [leads]);

  const filteredCalls = useMemo(() => {
    const q = search.trim().toLowerCase();
    return callLogs.filter((c) => {
      if (outcomeFilter !== 'all' && c.outcome !== outcomeFilter) return false;
      if (employeeFilter !== 'all' && c.employeeEmail !== employeeFilter) return false;
      if (
        q &&
        !c.leadBusinessName.toLowerCase().includes(q) &&
        !c.leadPhone.includes(q) &&
        !c.notes.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [callLogs, outcomeFilter, employeeFilter, search]);

  const loadAudio = async (call: CallLogRecord) => {
    if (call.recordingUrl) {
      setAudioMap((m) => ({ ...m, [call.id]: call.recordingUrl! }));
      return;
    }
    if (!call.recordingId) return;
    const rec = await fetchCallRecordingAudio(call.recordingId);
    if (rec?.base64Data) {
      setAudioMap((m) => ({ ...m, [call.id]: rec.base64Data }));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Call Management</h2>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Tap any business number to call from your mobile phone, record the outcome, and review call history.
        </p>
      </div>

      {/* Quick Call Queue */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">
            Ready to Call Queue ({callQueue.length})
          </h3>
        </div>

        {callQueue.length === 0 ? (
          <div className="wll-surface rounded-2xl p-5 text-xs text-slate-500">
            No active leads in New, Contacted, or Pending status right now.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {callQueue.slice(0, 12).map((lead) => (
              <article
                key={lead.id}
                className="wll-surface rounded-2xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-semibold text-sm leading-snug">{lead.businessName}</h4>
                    <span className="rounded-full wll-subtle px-2 py-0.5 text-[11px] font-medium capitalize">
                      {lead.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lead.businessCategory || 'Local Business'}
                    {lead.city ? ` · ${lead.city}` : ''}
                  </p>
                  <p className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {lead.mobileDisplay}
                  </p>
                  {lead.callNotes && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 pt-1">
                      Last note: {lead.callNotes}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <a
                    href={buildTelHref(lead.mobile)}
                    className="wll-touch-btn inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold px-3 py-2"
                  >
                    <PhoneCall size={15} weight="bold" aria-hidden="true" />
                    Call Phone
                  </a>
                  <button
                    type="button"
                    onClick={() => onOpenCallModal(lead)}
                    className="wll-touch-btn rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold px-3 py-2"
                  >
                    Record Call
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Call Logs History */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">Call Log History ({filteredCalls.length})</h3>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search business, phone, or notes..."
              aria-label="Search call logs"
              className="wll-input text-xs w-56"
            />
            <select
              aria-label="Filter by call outcome"
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value as 'all' | CallOutcome)}
              className="wll-input text-xs w-44"
            >
              <option value="all">All Outcomes</option>
              <option value="no_answer">No Answer</option>
              <option value="busy">Busy</option>
              <option value="call_back_later">Call Back Later</option>
              <option value="not_interested">Not Interested</option>
              <option value="interested">Interested</option>
              <option value="deal_closed">Deal Closed</option>
            </select>
            {isOwner && (
              <select
                aria-label="Filter by employee"
                value={employeeFilter}
                onChange={(e) => setEmployeeFilter(e.target.value)}
                className="wll-input text-xs w-44"
              >
                <option value="all">All Employees</option>
                {staffDirectory.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            )}
          </div>
        </div>

        {filteredCalls.length === 0 ? (
          <EmptyState
            icon={<PhoneCall size={24} aria-hidden="true" />}
            title="No call logs recorded"
            description="After calling a business, click Record Call to log outcomes, duration, and follow-ups."
          />
        ) : (
          <div className="wll-surface rounded-2xl overflow-hidden">
            <div className="wll-table-region" tabIndex={0} role="region" aria-label="Call logs table">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="wll-subtle border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">Date &amp; Time</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Business &amp; Phone</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Employee</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Duration</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Outcome</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Notes &amp; Recording</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredCalls.map((call) => {
                    const audioSrc = audioMap[call.id] || call.recordingUrl;
                    return (
                      <tr key={call.id}>
                        <td className="px-4 py-3 font-mono whitespace-nowrap">
                          {formatDateTime(call.callDate)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold">{call.leadBusinessName}</p>
                          <p className="font-mono text-slate-500">{call.leadPhone}</p>
                        </td>
                        <td className="px-4 py-3">{call.employeeName}</td>
                        <td className="px-4 py-3 font-mono whitespace-nowrap">
                          {formatDuration(call.durationSec)}
                        </td>
                        <td className="px-4 py-3 capitalize font-medium">
                          {call.outcome.replace(/_/g, ' ')}
                        </td>
                        <td className="px-4 py-3 max-w-md space-y-1.5">
                          <p className="text-slate-700 dark:text-slate-300">{call.notes || '—'}</p>
                          {call.recordingType === 'external_url' && call.recordingUrl && (
                            <a
                              href={normalizeUrlInput(call.recordingUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              Recording Link <ArrowSquareOut size={12} aria-hidden="true" />
                            </a>
                          )}
                          {call.recordingType !== 'none' && call.recordingType !== 'external_url' && (
                            audioSrc ? (
                              <audio controls src={audioSrc} className="w-full max-w-xs h-8" />
                            ) : (
                              <button
                                type="button"
                                onClick={() => loadAudio(call)}
                                className="inline-flex items-center gap-1 rounded wll-subtle px-2 py-1 hover:bg-slate-200 dark:hover:bg-slate-800"
                              >
                                <Play size={12} weight="fill" aria-hidden="true" />
                                Play {call.recordingFileName || 'Audio'}
                              </button>
                            )
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
