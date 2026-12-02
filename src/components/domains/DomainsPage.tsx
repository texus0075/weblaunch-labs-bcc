import React, { useEffect, useMemo, useState } from 'react';
import { ArrowSquareOut, Globe, PencilSimple, Plus, Trash, Warning } from '@phosphor-icons/react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { computeDomainRenewalStatus, getDomainAlerts } from '../../lib/domainExpiry';
import { formatDateShort, normalizeUrlInput } from '../../lib/format';
import { saveDomainRecord, softDeleteDomain } from '../../services/operationsService';
import { formatFirebaseError } from '../../services/collections';
import type {
  BusinessSettings,
  ClientProjectRecord,
  DomainRecord,
  DomainRenewalStatus,
} from '../../types/domain';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface DomainsPageProps {
  domains: DomainRecord[];
  projects: ClientProjectRecord[];
  settings: BusinessSettings;
  initialDomainId?: string | null;
  onClearJump?: () => void;
}

export function DomainsPage({
  domains,
  projects,
  settings,
  initialDomainId,
  onClearJump,
}: DomainsPageProps) {
  const { profile, isOwner } = useAuth();
  const { pushToast } = useToast();

  const [statusFilter, setStatusFilter] = useState<'all' | DomainRenewalStatus>('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DomainRecord | null>(null);

  const [domainName, setDomainName] = useState('');
  const [clientName, setClientName] = useState('');
  const [projectId, setProjectId] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [domainRegistrar, setDomainRegistrar] = useState('');
  const [registrationDate, setRegistrationDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [renewalStatus, setRenewalStatus] = useState<DomainRenewalStatus>('active');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!initialDomainId) return;
    const hit = domains.find((d) => d.id === initialDomainId);
    if (hit) {
      setSearch(hit.domainName);
      onClearJump?.();
    }
  }, [initialDomainId, domains, onClearJump]);

  const alerts = useMemo(
    () => getDomainAlerts(domains, settings.domainReminderDays),
    [domains, settings.domainReminderDays]
  );

  const enrichedDomains = useMemo(() => {
    const q = search.trim().toLowerCase();
    return domains
      .map((d) => ({
        domain: d,
        computed: computeDomainRenewalStatus(
          d.expiryDate,
          d.renewalStatus,
          settings.domainReminderDays
        ),
      }))
      .filter(({ domain, computed }) => {
        if (statusFilter !== 'all' && computed.status !== statusFilter) return false;
        if (
          q &&
          !domain.domainName.toLowerCase().includes(q) &&
          !domain.clientName.toLowerCase().includes(q) &&
          !domain.domainRegistrar.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });
  }, [domains, settings.domainReminderDays, statusFilter, search]);

  const openModal = (dom: DomainRecord | null) => {
    setEditing(dom);
    setDomainName(dom?.domainName || '');
    setClientName(dom?.clientName || '');
    setProjectId(dom?.projectId || '');
    setWebsiteUrl(dom?.websiteUrl || '');
    setDomainRegistrar(dom?.domainRegistrar || '');
    setRegistrationDate(dom?.registrationDate || '');
    setExpiryDate(dom?.expiryDate || '');
    setRenewalStatus(dom?.renewalStatus || 'active');
    setNotes(dom?.notes || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const proj = projects.find((p) => p.id === projectId);
    setSaving(true);
    try {
      await saveDomainRecord(
        profile,
        editing,
        {
          domainName,
          clientName: clientName || proj?.businessName || '',
          projectId: proj?.id || null,
          projectName: proj?.businessName || '',
          websiteUrl: websiteUrl || (domainName ? `https://${domainName.trim()}` : ''),
          domainRegistrar,
          registrationDate: registrationDate || null,
          expiryDate,
          renewalStatus,
          notes,
        },
        settings.domainReminderDays
      );
      pushToast({ title: editing ? 'Domain updated' : 'Domain added', description: domainName, tone: 'success' });
      setModalOpen(false);
    } catch (err) {
      pushToast({ title: 'Failed', description: formatFirebaseError(err), tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (dom: DomainRecord) => {
    if (!profile) return;
    try {
      await softDeleteDomain(profile, dom);
      pushToast({ title: 'Domain removed', description: dom.domainName, tone: 'info' });
    } catch (err) {
      pushToast({ title: 'Delete failed', description: formatFirebaseError(err), tone: 'error' });
    }
  };

  const badgeForStatus = (status: DomainRenewalStatus) => {
    if (status === 'expired') return <StatusBadge label="Expired" color="red" />;
    if (status === 'expiring_soon') return <StatusBadge label="Expiring Soon" color="orange" />;
    if (status === 'renewed') return <StatusBadge label="Renewed" color="emerald" />;
    return <StatusBadge label="Active" color="green" />;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Domain Management</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Track client domain names, registrars, expiry dates, and renewal reminders ({settings.domainReminderDays.join(', ')} days).
          </p>
        </div>
        {isOwner && (
          <button
            type="button"
            onClick={() => openModal(null)}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white px-4 py-2 text-sm font-semibold"
          >
            <Plus size={18} weight="bold" aria-hidden="true" />
            Add Domain
          </button>
        )}
      </div>

      {/* Automatic Expiry Reminder Banner */}
      {alerts.length > 0 && (
        <div className="rounded-2xl border border-orange-200 dark:border-orange-900 bg-orange-50/70 dark:bg-orange-950/40 p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-orange-900 dark:text-orange-200">
            <Warning size={18} weight="fill" className="text-orange-600" aria-hidden="true" />
            Upcoming &amp; Expired Domain Alerts ({alerts.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {alerts.slice(0, 8).map((alert) => (
              <span
                key={alert.domain.id}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium border ${
                  alert.daysRemaining <= 7
                    ? 'bg-red-100 border-red-300 text-red-800 dark:bg-red-950 dark:border-red-800 dark:text-red-200'
                    : 'bg-white border-orange-200 text-orange-900 dark:bg-slate-900 dark:border-orange-800 dark:text-orange-200'
                }`}
              >
                <span className="font-mono font-semibold">{alert.domain.domainName}</span> ·{' '}
                {alert.urgencyLabel}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search domain, client, registrar..."
          aria-label="Search domains"
          className="wll-input text-xs w-64"
        />
        <select
          aria-label="Filter domains by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | DomainRenewalStatus)}
          className="wll-input text-xs w-48"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="expiring_soon">Expiring Soon</option>
          <option value="expired">Expired</option>
          <option value="renewed">Renewed</option>
        </select>
      </div>

      {enrichedDomains.length === 0 ? (
        <EmptyState
          icon={<Globe size={24} aria-hidden="true" />}
          title="No domains recorded"
          description="Domains added during deal creation or directly here are monitored automatically against your reminder schedule."
        />
      ) : (
        <div className="wll-surface rounded-2xl overflow-hidden">
          <div className="wll-table-region" tabIndex={0} role="region" aria-label="Domains table">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="wll-subtle border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Domain Name</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Client / Project</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Registrar</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Registration</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Expiry Date</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Notes</th>
                  {isOwner && <th scope="col" className="px-4 py-3 font-semibold text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {enrichedDomains.map(({ domain, computed }) => (
                  <tr key={domain.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <p className="font-mono font-semibold">{domain.domainName}</p>
                      {domain.websiteUrl && (
                        <a
                          href={normalizeUrlInput(domain.websiteUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          Visit site <ArrowSquareOut size={11} aria-hidden="true" />
                        </a>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{domain.clientName || '—'}</p>
                      <p className="text-slate-500">{domain.projectName || ''}</p>
                    </td>
                    <td className="px-4 py-3">{domain.domainRegistrar || '—'}</td>
                    <td className="px-4 py-3 font-mono whitespace-nowrap">
                      {formatDateShort(domain.registrationDate)}
                    </td>
                    <td className="px-4 py-3 font-mono whitespace-nowrap">
                      <p className="font-semibold">{formatDateShort(domain.expiryDate)}</p>
                      <p className="text-[11px] text-slate-500">
                        {computed.daysRemaining < 0
                          ? `Expired ${Math.abs(computed.daysRemaining)}d ago`
                          : `${computed.daysRemaining} days left`}
                      </p>
                    </td>
                    <td className="px-4 py-3">{badgeForStatus(computed.status)}</td>
                    <td className="px-4 py-3 max-w-xs">{domain.notes || '—'}</td>
                    {isOwner && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openModal(domain)}
                            aria-label={`Edit ${domain.domainName}`}
                            className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <PencilSimple size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(domain)}
                            aria-label={`Remove ${domain.domainName}`}
                            className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/60"
                          >
                            <Trash size={15} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Domain: ${editing.domainName}` : 'Add Client Domain'}
        subtitle="Track validity and renewal reminders (domain purchase costs are kept outside this app)."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="dom-name" className="block text-xs font-semibold">
              Domain Name <span className="text-red-600">*</span>
            </label>
            <input
              id="dom-name"
              type="text"
              required
              value={domainName}
              onChange={(e) => setDomainName(e.target.value)}
              className="wll-input font-mono"
              placeholder="clientbusiness.in"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="dom-client" className="block text-xs font-semibold">Client Name</label>
              <input
                id="dom-client"
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="wll-input"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="dom-proj" className="block text-xs font-semibold">Linked Project</label>
              <select
                id="dom-proj"
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  const proj = projects.find((p) => p.id === e.target.value);
                  if (proj && !clientName) setClientName(proj.businessName);
                }}
                className="wll-input"
              >
                <option value="">None</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.businessName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="dom-reg" className="block text-xs font-semibold">Domain Registrar</label>
              <input
                id="dom-reg"
                type="text"
                value={domainRegistrar}
                onChange={(e) => setDomainRegistrar(e.target.value)}
                className="wll-input"
                placeholder="GoDaddy / Hostinger / Namecheap"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="dom-status" className="block text-xs font-semibold">Renewal Status</label>
              <select
                id="dom-status"
                value={renewalStatus}
                onChange={(e) => setRenewalStatus(e.target.value as DomainRenewalStatus)}
                className="wll-input"
              >
                <option value="active">Active</option>
                <option value="expiring_soon">Expiring Soon</option>
                <option value="expired">Expired</option>
                <option value="renewed">Renewed</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="dom-reg-date" className="block text-xs font-semibold">Registration Date</label>
              <input
                id="dom-reg-date"
                type="date"
                value={registrationDate}
                onChange={(e) => setRegistrationDate(e.target.value)}
                className="wll-input font-mono"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="dom-exp-date" className="block text-xs font-semibold">
                Expiry Date <span className="text-red-600">*</span>
              </label>
              <input
                id="dom-exp-date"
                type="date"
                required
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="wll-input font-mono"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="dom-url" className="block text-xs font-semibold">Website URL</label>
            <input
              id="dom-url"
              type="url"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              className="wll-input"
              placeholder="https://clientbusiness.in"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="dom-notes" className="block text-xs font-semibold">Domain Notes</label>
            <textarea
              id="dom-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="wll-input"
              placeholder="DNS account details, renewal reminder notes..."
            />
          </div>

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
              {saving ? 'Saving...' : 'Save Domain'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
