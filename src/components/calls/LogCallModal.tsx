import React, { useEffect, useState } from 'react';
import { Info, Microphone, PhoneCall, StopCircle, Timer } from '@phosphor-icons/react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getTodayIsoDate } from '../../lib/domainExpiry';
import { buildTelHref } from '../../lib/phone';
import { logCallAndFollowUp } from '../../services/callsService';
import { formatFirebaseError } from '../../services/collections';
import type { CallOutcome, LeadRecord, WebsitePackage } from '../../types/domain';
import { Modal } from '../ui/Modal';

interface LogCallModalProps {
  lead: LeadRecord | null;
  onClose: () => void;
  packages: WebsitePackage[];
  defaultFollowUpTime?: string;
  onDealClosedRequested?: (lead: LeadRecord) => void;
}

export function LogCallModal({
  lead,
  onClose,
  packages,
  defaultFollowUpTime = '11:00',
  onDealClosedRequested,
}: LogCallModalProps) {
  const { profile, remoteFlags } = useAuth();
  const { pushToast } = useToast();

  const [callDate, setCallDate] = useState(getTodayIsoDate());
  const [callStartTime, setCallStartTime] = useState('');
  const [durationMins, setDurationMins] = useState('0');
  const [durationSecs, setDurationSecs] = useState('0');
  const [outcome, setOutcome] = useState<CallOutcome>('call_back_later');
  const [notes, setNotes] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [followUpTime, setFollowUpTime] = useState(defaultFollowUpTime);
  const [expectedPackageId, setExpectedPackageId] = useState('');
  const [notInterestedReason, setNotInterestedReason] = useState('');

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [externalRecordingUrl, setExternalRecordingUrl] = useState('');
  const [recordingConsentConfirmed, setRecordingConsentConfirmed] = useState(false);

  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!lead) return;
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    setCallDate(getTodayIsoDate());
    setCallStartTime(`${hh}:${mm}`);
    setDurationMins('0');
    setDurationSecs('0');
    setOutcome('call_back_later');
    setNotes('');
    setFollowUpDate('');
    setFollowUpTime(defaultFollowUpTime);
    setExpectedPackageId(lead.expectedPackageId || '');
    setNotInterestedReason('');
    setAudioFile(null);
    setExternalRecordingUrl('');
    setRecordingConsentConfirmed(false);
    setTimerRunning(false);
    setTimerSeconds(0);
    setError(null);
  }, [lead, defaultFollowUpTime]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSeconds((s) => {
        const next = s + 1;
        setDurationMins(String(Math.floor(next / 60)));
        setDurationSecs(String(next % 60));
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  if (!lead) return null;

  const hasRecordingInput = Boolean(audioFile || externalRecordingUrl.trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError(null);

    const totalSec =
      Math.max(0, Number(durationMins) || 0) * 60 + Math.max(0, Number(durationSecs) || 0);

    if (hasRecordingInput && !recordingConsentConfirmed) {
      setError('Confirm call recording consent & disclosure before attaching audio.');
      return;
    }

    setSaving(true);
    try {
      const pkg = packages.find((p) => p.id === expectedPackageId);
      await logCallAndFollowUp(profile, lead, {
        callDate,
        callStartTime,
        durationSec: totalSec,
        outcome,
        notes,
        followUpDate: followUpDate || null,
        followUpTime: followUpTime || null,
        expectedPackageId: pkg?.id ?? null,
        expectedPackageName: pkg ? `${pkg.name} (₹${pkg.price.toLocaleString('en-IN')})` : null,
        notInterestedReason,
        audioFile,
        externalRecordingUrl,
        recordingConsentConfirmed,
        enableCloudStorageUploads: remoteFlags.enableCloudStorageUploads,
        maxFirestoreAudioKb: remoteFlags.maxAudioKb,
      });

      pushToast({
        title: 'Call logged',
        description: `${lead.businessName} · ${outcome.replace(/_/g, ' ')}`,
        tone: 'success',
      });
      const currentLead = lead;
      onClose();
      if (outcome === 'deal_closed' && onDealClosedRequested) {
        onDealClosedRequested(currentLead);
      }
    } catch (err) {
      setError(formatFirebaseError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(lead)}
      onClose={onClose}
      title={`Call & Log Outcome: ${lead.businessName}`}
      subtitle={`${lead.mobileDisplay}${lead.contactName ? ` · ${lead.contactName}` : ''}`}
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Mobile Calling Bar */}
        <div className="rounded-xl wll-subtle p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold">Direct Mobile Dialer</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              {lead.mobileDisplay}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={buildTelHref(lead.mobile)}
              onClick={() => setTimerRunning(true)}
              className="wll-touch-btn inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-2 text-xs font-semibold"
            >
              <PhoneCall size={16} weight="bold" aria-hidden="true" />
              Dial on Phone
            </a>
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              className={`wll-touch-btn inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${
                timerRunning
                  ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              {timerRunning ? (
                <>
                  <StopCircle size={15} weight="fill" aria-hidden="true" />
                  Stop Timer ({Math.floor(timerSeconds / 60)}m {timerSeconds % 60}s)
                </>
              ) : (
                <>
                  <Timer size={15} aria-hidden="true" />
                  Start Timer
                </>
              )}
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-4 py-2.5 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label htmlFor="call-date" className="block text-xs font-semibold">Call Date</label>
            <input
              id="call-date"
              type="date"
              required
              value={callDate}
              onChange={(e) => setCallDate(e.target.value)}
              className="wll-input font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="call-time" className="block text-xs font-semibold">Start Time</label>
            <input
              id="call-time"
              type="time"
              value={callStartTime}
              onChange={(e) => setCallStartTime(e.target.value)}
              className="wll-input font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="call-mins" className="block text-xs font-semibold">Minutes</label>
            <input
              id="call-mins"
              type="number"
              min={0}
              value={durationMins}
              onChange={(e) => setDurationMins(e.target.value)}
              className="wll-input font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="call-secs" className="block text-xs font-semibold">Seconds</label>
            <input
              id="call-secs"
              type="number"
              min={0}
              max={59}
              value={durationSecs}
              onChange={(e) => setDurationSecs(e.target.value)}
              className="wll-input font-mono text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label htmlFor="call-outcome" className="block text-xs font-semibold">
              Call Outcome <span className="text-red-600">*</span>
            </label>
            <select
              id="call-outcome"
              value={outcome}
              onChange={(e) => setOutcome(e.target.value as CallOutcome)}
              className="wll-input"
            >
              <option value="no_answer">No Answer</option>
              <option value="busy">Busy</option>
              <option value="call_back_later">Call Back Later</option>
              <option value="not_interested">Not Interested</option>
              <option value="interested">Interested (Moves to Pending)</option>
              <option value="deal_closed">Deal Closed (Opens Deal Setup)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="call-pkg" className="block text-xs font-semibold">
              Expected Website Package
            </label>
            <select
              id="call-pkg"
              value={expectedPackageId}
              onChange={(e) => setExpectedPackageId(e.target.value)}
              className="wll-input"
            >
              <option value="">Not discussed yet</option>
              {packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — ₹{p.price.toLocaleString('en-IN')}
                </option>
              ))}
            </select>
          </div>
        </div>

        {outcome === 'not_interested' && (
          <div className="space-y-1">
            <label htmlFor="call-ni-reason" className="block text-xs font-semibold">
              Not Interested Reason
            </label>
            <input
              id="call-ni-reason"
              type="text"
              value={notInterestedReason}
              onChange={(e) => setNotInterestedReason(e.target.value)}
              className="wll-input"
              placeholder="e.g. Already has website / Not looking currently"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label htmlFor="call-fu-date" className="block text-xs font-semibold">
              Schedule Follow-Up Date
            </label>
            <input
              id="call-fu-date"
              type="date"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
              className="wll-input font-mono"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="call-fu-time" className="block text-xs font-semibold">
              Follow-Up Time
            </label>
            <input
              id="call-fu-time"
              type="time"
              value={followUpTime}
              onChange={(e) => setFollowUpTime(e.target.value)}
              className="wll-input font-mono"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="call-notes" className="block text-xs font-semibold">
            Call Notes
          </label>
          <textarea
            id="call-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="wll-input"
            placeholder="Summarize what the business owner said, objections, package discussed..."
          />
        </div>

        {/* Honest Recording Attachment Section */}
        <fieldset className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
          <legend className="px-1.5 text-xs font-semibold flex items-center gap-1.5">
            <Microphone size={14} aria-hidden="true" />
            Optional Recording Attachment
          </legend>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5">
            <Info size={14} className="shrink-0 mt-0.5" aria-hidden="true" />
            Web browsers cannot automatically record cellular calls on Android or iPhone. Attach a
            lawfully recorded audio file (up to {remoteFlags.maxAudioKb} KB on Spark, or larger if
            Cloud Storage is enabled) or paste a shared recording link.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="call-audio-file" className="block text-xs font-medium mb-1">
                Upload Audio File (.mp3 / .m4a / .ogg / .wav)
              </label>
              <input
                id="call-audio-file"
                type="file"
                accept="audio/*"
                onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-slate-100 dark:file:bg-slate-800 file:px-3 file:py-1.5 file:text-xs file:font-medium"
              />
            </div>
            <div>
              <label htmlFor="call-audio-url" className="block text-xs font-medium mb-1">
                Or Recording Link (Google Drive / Cloud)
              </label>
              <input
                id="call-audio-url"
                type="url"
                value={externalRecordingUrl}
                onChange={(e) => setExternalRecordingUrl(e.target.value)}
                className="wll-input text-xs"
                placeholder="https://drive.google.com/..."
              />
            </div>
          </div>

          {hasRecordingInput && (
            <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={recordingConsentConfirmed}
                onChange={(e) => setRecordingConsentConfirmed(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I confirm this call recording complies with applicable privacy laws and disclosure
                consent was obtained.
              </span>
            </label>
          )}
        </fieldset>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white px-5 py-2 text-sm font-semibold"
          >
            {saving ? 'Saving Call...' : 'Save Call Log'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
