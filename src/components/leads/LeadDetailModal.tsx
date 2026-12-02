import { useState } from 'react';
import {
  ArrowSquareOut,
  CalendarBlank,
  ClockCounterClockwise,
  Handshake,
  MapPin,
  PencilSimple,
  PhoneCall,
  Play,
  Star,
} from '@phosphor-icons/react';
import { useAuth } from '../../context/AuthContext';
import { useLeadDetailStreams } from '../../hooks/useLeadDetail';
import { getLeadStatusMeta } from '../../lib/defaults';
import { formatDateShort, formatDateTime, formatDuration, normalizeUrlInput } from '../../lib/format';
import { buildTelHref } from '../../lib/phone';
import { fetchCallRecordingAudio } from '../../services/callsService';
import type { CallLogRecord, LeadRecord, StatusConfigItem } from '../../types/domain';
import { Modal } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface LeadDetailModalProps {
  lead: LeadRecord | null;
  onClose: () => void;
  leadStatuses: StatusConfigItem[];
  onEditLead: (lead: LeadRecord) => void;
  onLogCall: (lead: LeadRecord) => void;
  onConvertDeal: (lead: LeadRecord) => void;
}

export function LeadDetailModal({
  lead,
  onClose,
  leadStatuses,
  onEditLead,
  onLogCall,
  onConvertDeal,
}: LeadDetailModalProps) {
  const { profile } = useAuth();
  const { calls, statusHistory } = useLeadDetailStreams(lead?.id ?? null, profile);
  const [loadedAudioMap, setLoadedAudioMap] = useState<Record<string, string>>({});
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);

  if (!lead) return null;

  const statusMeta = getLeadStatusMeta(lead.status, leadStatuses);

  const handleLoadAudio = async (call: CallLogRecord) => {
    if (call.recordingUrl) {
      setLoadedAudioMap((m) => ({ ...m, [call.id]: call.recordingUrl! }));
      return;
    }
    if (!call.recordingId) return;
    setLoadingAudioId(call.id);
    try {
      const rec = await fetchCallRecordingAudio(call.recordingId);
      if (rec?.base64Data) {
        setLoadedAudioMap((m) => ({ ...m, [call.id]: rec.base64Data }));
      }
    } finally {
      setLoadingAudioId(null);
    }
  };

  return (
    <Modal
      open={Boolean(lead)}
      onClose={onClose}
      title={lead.businessName}
      subtitle={`${lead.businessCategory || 'Local Business'}${lead.city ? ` · ${lead.city}` : ''}`}
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-6">
        {/* Top Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl wll-subtle p-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <StatusBadge label={statusMeta.label} color={statusMeta.color} size="md" />
            {lead.rating !== null && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 px-2.5 py-0.5 text-xs font-mono font-medium text-amber-800 dark:text-amber-200">
                <Star size={13} weight="fill" aria-hidden="true" />
                {lead.rating} ({lead.reviewCount ?? 0} reviews)
              </span>
            )}
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Assigned: <strong>{lead.assignedEmployeeName || 'Unassigned'}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={buildTelHref(lead.mobile)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 text-xs font-semibold"
            >
              <PhoneCall size={15} weight="bold" aria-hidden="true" />
              Call Now
            </a>
            <button
              type="button"
              onClick={() => onLogCall(lead)}
              className="rounded-lg bg-blue-700 hover:bg-blue-800 text-white px-3 py-1.5 text-xs font-semibold"
            >
              Log Call
            </button>
            {lead.status !== 'deal' && lead.status !== 'completed' && (
              <button
                type="button"
                onClick={() => onConvertDeal(lead)}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold"
              >
                <Handshake size={15} aria-hidden="true" />
                Convert to Deal
              </button>
            )}
            <button
              type="button"
              onClick={() => onEditLead(lead)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <PencilSimple size={14} aria-hidden="true" />
              Edit
            </button>
          </div>
        </div>

        {/* Core Details Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="wll-surface rounded-xl p-4 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Contact &amp; Location
            </h3>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Contact Person</dt>
                <dd className="font-medium text-right">{lead.contactName || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Primary Mobile</dt>
                <dd className="font-mono font-semibold text-right">
                  <a href={buildTelHref(lead.mobile)} className="text-blue-700 dark:text-blue-400 hover:underline">
                    {lead.mobileDisplay}
                  </a>
                </dd>
              </div>
              {lead.alternateMobile && (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Alternate Mobile</dt>
                  <dd className="font-mono text-right">
                    <a href={buildTelHref(lead.alternateMobile)} className="text-blue-700 dark:text-blue-400 hover:underline">
                      {lead.alternateMobile}
                    </a>
                  </dd>
                </div>
              )}
              <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                <dt className="text-slate-500 flex items-center gap-1 mb-0.5">
                  <MapPin size={13} aria-hidden="true" />
                  Address
                </dt>
                <dd className="text-slate-700 dark:text-slate-300">
                  {lead.fullAddress || lead.city || '—'}
                </dd>
              </div>
              {(lead.gbpUrl || lead.websiteUrl) && (
                <div className="flex flex-wrap gap-3 pt-1">
                  {lead.gbpUrl && (
                    <a
                      href={normalizeUrlInput(lead.gbpUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      Google Profile <ArrowSquareOut size={12} aria-hidden="true" />
                    </a>
                  )}
                  {lead.websiteUrl && (
                    <a
                      href={normalizeUrlInput(lead.websiteUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      Website <ArrowSquareOut size={12} aria-hidden="true" />
                    </a>
                  )}
                </div>
              )}
            </dl>
          </div>

          <div className="wll-surface rounded-xl p-4 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Pipeline &amp; Notes
            </h3>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Lead Source</dt>
                <dd className="font-medium">{lead.leadSource || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Date Added</dt>
                <dd className="font-mono">{formatDateShort(lead.dateAdded)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Last Call</dt>
                <dd className="font-mono">
                  {lead.lastCallDate ? `${formatDateTime(lead.lastCallDate)} (${formatDuration(lead.lastCallDurationSec)})` : 'Never called'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Next Follow-Up</dt>
                <dd className="font-mono flex items-center gap-1">
                  <CalendarBlank size={13} aria-hidden="true" />
                  {lead.nextFollowUpDate
                    ? `${formatDateShort(lead.nextFollowUpDate)}${lead.nextFollowUpTime ? ` · ${lead.nextFollowUpTime}` : ''}`
                    : 'Not scheduled'}
                </dd>
              </div>
              {lead.dealPackageName && (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Deal Package</dt>
                  <dd className="font-semibold text-emerald-700 dark:text-emerald-300">
                    {lead.dealPackageName}
                  </dd>
                </div>
              )}
              {lead.notInterestedReason && (
                <div className="rounded-lg bg-red-50 dark:bg-red-950/40 p-2 text-red-700 dark:text-red-300">
                  <strong>Not Interested Reason:</strong> {lead.notInterestedReason}
                </div>
              )}
              {lead.additionalNotes && (
                <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                  <dt className="text-slate-500 mb-0.5">Notes</dt>
                  <dd className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                    {lead.additionalNotes}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>

        {/* Chronological Call History */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <PhoneCall size={16} aria-hidden="true" />
              Chronological Call History ({calls.length})
            </h3>
          </div>
          {calls.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 rounded-xl wll-subtle p-4">
              No calls logged yet for this lead.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {calls.map((call) => {
                const audioSrc = loadedAudioMap[call.id] || call.recordingUrl;
                return (
                  <li key={call.id} className="wll-surface rounded-xl p-3.5 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold capitalize">
                          {call.outcome.replace(/_/g, ' ')}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-slate-600 dark:text-slate-300">
                          {formatDuration(call.durationSec)}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span>by {call.employeeName}</span>
                      </div>
                      <span className="font-mono text-slate-500">{formatDateTime(call.callDate)}</span>
                    </div>
                    {call.notes && (
                      <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                        {call.notes}
                      </p>
                    )}
                    {call.followUpDate && (
                      <p className="text-orange-700 dark:text-orange-300 font-medium">
                        Follow-up scheduled: {formatDateShort(call.followUpDate)}
                        {call.followUpTime ? ` at ${call.followUpTime}` : ''}
                      </p>
                    )}
                    {call.recordingType !== 'none' && (
                      <div className="pt-1">
                        {call.recordingType === 'external_url' && call.recordingUrl ? (
                          <a
                            href={normalizeUrlInput(call.recordingUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-blue-700 dark:text-blue-400 font-medium hover:underline"
                          >
                            Open Recording Attachment ({call.recordingFileName || 'Audio Link'})
                            <ArrowSquareOut size={13} aria-hidden="true" />
                          </a>
                        ) : audioSrc ? (
                          <audio controls src={audioSrc} className="w-full max-w-md h-9" />
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleLoadAudio(call)}
                            disabled={loadingAudioId === call.id}
                            className="inline-flex items-center gap-1.5 rounded-lg wll-subtle px-3 py-1.5 font-medium hover:bg-slate-200 dark:hover:bg-slate-800"
                          >
                            <Play size={13} weight="fill" aria-hidden="true" />
                            {loadingAudioId === call.id
                              ? 'Loading audio...'
                              : `Play Recording (${call.recordingFileName || 'Audio'})`}
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Status Audit Trail */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <ClockCounterClockwise size={16} aria-hidden="true" />
            Lead Status History ({statusHistory.length})
          </h3>
          {statusHistory.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 rounded-xl wll-subtle p-4">
              No status transitions logged yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {statusHistory.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl wll-subtle px-3.5 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold">{item.changedByName}</span>{' '}
                    <span className="text-slate-600 dark:text-slate-300">
                      {item.previousStatus
                        ? `moved status from ${item.previousStatus.replace(/_/g, ' ')} → ${item.newStatus.replace(/_/g, ' ')}`
                        : `created lead as ${item.newStatus.replace(/_/g, ' ')}`}
                    </span>
                    {item.reason && (
                      <span className="text-slate-500 dark:text-slate-400"> · {item.reason}</span>
                    )}
                  </div>
                  <span className="font-mono text-slate-500">{formatDateTime(item.changedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
}
