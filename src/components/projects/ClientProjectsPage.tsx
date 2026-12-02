import { useEffect, useMemo, useState } from 'react';
import {
  ArrowSquareOut,
  Briefcase,
  CheckSquare,
  Plus,
  Square,
  Trash,
} from '@phosphor-icons/react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { STATUS_COLOR_STYLES } from '../../lib/defaults';
import { formatDateShort, formatINR, normalizeUrlInput } from '../../lib/format';
import { createClientId, formatFirebaseError } from '../../services/collections';
import { toggleChecklistItem, updateClientProject } from '../../services/operationsService';
import type {
  BusinessSettings,
  ChecklistItem,
  ClientProjectRecord,
  ProjectStatusKey,
} from '../../types/domain';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface ClientProjectsPageProps {
  projects: ClientProjectRecord[];
  settings: BusinessSettings;
  initialProjectId?: string | null;
  onClearJump?: () => void;
}

export function ClientProjectsPage({
  projects,
  settings,
  initialProjectId,
  onClearJump,
}: ClientProjectsPageProps) {
  const { profile, isOwner } = useAuth();
  const { pushToast } = useToast();

  const [viewMode, setViewMode] = useState<'pipeline' | 'list'>('pipeline');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatusKey>('all');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [newChecklistLabel, setNewChecklistLabel] = useState('');

  // Editable detail form state when project modal opens
  const [editStatus, setEditStatus] = useState<ProjectStatusKey>('deal_confirmed');
  const [editWebsiteUrl, setEditWebsiteUrl] = useState('');
  const [editDomainName, setEditDomainName] = useState('');
  const [editRegistrar, setEditRegistrar] = useState('');
  const [editPurchaseDate, setEditPurchaseDate] = useState('');
  const [editExpiryDate, setEditExpiryDate] = useState('');
  const [editHosting, setEditHosting] = useState('');
  const [editStartDate, setEditStartDate] = useState('');
  const [editExpectedDate, setEditExpectedDate] = useState('');
  const [editActualDate, setEditActualDate] = useState('');
  const [editReqs, setEditReqs] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editSupport, setEditSupport] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!initialProjectId) return;
    setSelectedProjectId(initialProjectId);
    onClearJump?.();
  }, [initialProjectId, onClearJump]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );

  useEffect(() => {
    if (!activeProject) return;
    setEditStatus(activeProject.status);
    setEditWebsiteUrl(activeProject.websiteUrl);
    setEditDomainName(activeProject.domainName);
    setEditRegistrar(activeProject.domainRegistrar);
    setEditPurchaseDate(activeProject.domainPurchaseDate || '');
    setEditExpiryDate(activeProject.domainExpiryDate || '');
    setEditHosting(activeProject.hostingDetails);
    setEditStartDate(activeProject.projectStartDate || '');
    setEditExpectedDate(activeProject.expectedCompletionDate || '');
    setEditActualDate(activeProject.actualCompletionDate || '');
    setEditReqs(activeProject.clientRequirements);
    setEditNotes(activeProject.internalNotes);
    setEditSupport(activeProject.supportInfo);
  }, [activeProject?.id]);

  const filteredProjects = useMemo(() => {
    if (statusFilter === 'all') return projects;
    return projects.filter((p) => p.status === statusFilter);
  }, [projects, statusFilter]);

  const getStatusMeta = (key: ProjectStatusKey) => {
    const found = settings.projectStatuses.find((s) => s.key === key);
    return found ?? { key, label: key.replace(/_/g, ' '), color: 'slate' as const };
  };

  const handleToggleChecklist = async (itemId: string) => {
    if (!profile || !activeProject) return;
    try {
      await toggleChecklistItem(profile, activeProject, itemId);
    } catch (err) {
      pushToast({ title: 'Update failed', description: formatFirebaseError(err), tone: 'error' });
    }
  };

  const handleAddChecklistItem = async () => {
    if (!profile || !activeProject || !newChecklistLabel.trim()) return;
    const item: ChecklistItem = {
      id: createClientId('chk'),
      label: newChecklistLabel.trim(),
      completed: false,
      completedAt: null,
      completedByEmail: null,
    };
    try {
      await updateClientProject(profile, activeProject, {
        checklist: [...activeProject.checklist, item],
      });
      setNewChecklistLabel('');
      pushToast({ title: 'Checklist item added', tone: 'success' });
    } catch (err) {
      pushToast({ title: 'Failed', description: formatFirebaseError(err), tone: 'error' });
    }
  };

  const handleRemoveChecklistItem = async (itemId: string) => {
    if (!profile || !activeProject) return;
    try {
      await updateClientProject(profile, activeProject, {
        checklist: activeProject.checklist.filter((c) => c.id !== itemId),
      });
    } catch (err) {
      pushToast({ title: 'Failed', description: formatFirebaseError(err), tone: 'error' });
    }
  };

  const handleSaveProjectDetails = async () => {
    if (!profile || !activeProject) return;
    setSaving(true);
    try {
      await updateClientProject(profile, activeProject, {
        status: editStatus,
        websiteUrl: editWebsiteUrl.trim(),
        domainName: editDomainName.trim().toLowerCase(),
        domainRegistrar: editRegistrar.trim(),
        domainPurchaseDate: editPurchaseDate || null,
        domainExpiryDate: editExpiryDate || null,
        hostingDetails: editHosting.trim(),
        projectStartDate: editStartDate || null,
        expectedCompletionDate: editExpectedDate || null,
        actualCompletionDate: editActualDate || null,
        clientRequirements: editReqs.trim(),
        internalNotes: editNotes.trim(),
        supportInfo: editSupport.trim(),
      });
      pushToast({
        title: 'Project updated',
        description: activeProject.businessName,
        tone: 'success',
      });
      setSelectedProjectId(null);
    } catch (err) {
      pushToast({ title: 'Save failed', description: formatFirebaseError(err), tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Client Website Projects</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Track every website build from Deal Confirmed through Design, Development, QA Checklist, and Final Delivery.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 p-1 bg-[var(--bg-surface)] text-xs font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('pipeline')}
              className={`rounded-lg px-3 py-1.5 ${
                viewMode === 'pipeline'
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Pipeline Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`rounded-lg px-3 py-1.5 ${
                viewMode === 'list'
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Table View
            </button>
          </div>
        </div>
      </div>

      {projects.length === 0 ? (
        <EmptyState
          icon={<Briefcase size={24} aria-hidden="true" />}
          title="No client projects yet"
          description="Confirming a deal automatically creates a linked website project and 15-step delivery checklist."
        />
      ) : viewMode === 'pipeline' ? (
        <div className="flex gap-4 overflow-x-auto pb-3">
          {settings.projectStatuses.map((stage) => {
            const stageProjects = projects.filter((p) => p.status === stage.key);
            const dotClass = STATUS_COLOR_STYLES[stage.color]?.dot || 'bg-slate-500';
            return (
              <div
                key={stage.key}
                className="w-72 shrink-0 rounded-2xl wll-subtle border border-slate-200 dark:border-slate-800 p-3 space-y-3"
              >
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${dotClass}`} aria-hidden="true" />
                    <h3 className="text-xs font-bold">{stage.label}</h3>
                  </div>
                  <span className="font-mono text-xs text-slate-500">{stageProjects.length}</span>
                </div>

                <div className="space-y-2.5">
                  {stageProjects.length === 0 ? (
                    <p className="text-[11px] text-slate-400 px-1 py-4 text-center">No projects</p>
                  ) : (
                    stageProjects.map((project) => {
                      const doneCount = project.checklist.filter((c) => c.completed).length;
                      const totalCount = project.checklist.length;
                      const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
                      return (
                        <button
                          key={project.id}
                          type="button"
                          onClick={() => setSelectedProjectId(project.id)}
                          className="w-full text-left wll-surface rounded-xl p-3.5 space-y-2 hover:border-blue-500 transition-colors"
                        >
                          <div className="space-y-0.5">
                            <p className="font-semibold text-sm leading-snug">
                              {project.businessName}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {project.packageName} · {formatINR(project.agreedPrice)}
                            </p>
                          </div>
                          {project.domainName && (
                            <p className="font-mono text-[11px] text-blue-700 dark:text-blue-400 truncate">
                              {project.domainName}
                            </p>
                          )}
                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px] text-slate-500 font-mono">
                              <span>Checklist</span>
                              <span>
                                {doneCount}/{totalCount}
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full bg-emerald-600 rounded-full transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                          <div className="flex justify-between text-[11px] text-slate-500 pt-0.5">
                            <span>{project.assignedEmployeeName}</span>
                            <span className="font-mono">
                              {project.expectedCompletionDate
                                ? `Due ${formatDateShort(project.expectedCompletionDate)}`
                                : 'No due date'}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                statusFilter === 'all' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'wll-surface'
              }`}
            >
              All ({projects.length})
            </button>
            {settings.projectStatuses.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setStatusFilter(s.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  statusFilter === s.key ? 'bg-blue-700 text-white' : 'wll-surface'
                }`}
              >
                {s.label} ({projects.filter((p) => p.status === s.key).length})
              </button>
            ))}
          </div>

          <div className="wll-surface rounded-2xl overflow-hidden">
            <div className="wll-table-region" tabIndex={0} role="region" aria-label="Client projects table">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="wll-subtle border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">Client / Business</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Package &amp; Agreed Price</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Stage</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Domain / URL</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Checklist</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Expected Completion</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredProjects.map((project) => {
                    const meta = getStatusMeta(project.status);
                    const done = project.checklist.filter((c) => c.completed).length;
                    return (
                      <tr key={project.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <p className="font-semibold">{project.businessName}</p>
                          <p className="text-slate-500">{project.clientName}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p>{project.packageName}</p>
                          <p className="font-mono font-semibold">{formatINR(project.agreedPrice)}</p>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge label={meta.label} color={meta.color} />
                        </td>
                        <td className="px-4 py-3 font-mono">{project.domainName || project.websiteUrl || '—'}</td>
                        <td className="px-4 py-3 font-mono">
                          {done}/{project.checklist.length}
                        </td>
                        <td className="px-4 py-3 font-mono">
                          {formatDateShort(project.expectedCompletionDate)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedProjectId(project.id)}
                            className="rounded-lg bg-blue-700 text-white px-3 py-1 font-semibold"
                          >
                            Open
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Project Workspace Modal */}
      <Modal
        open={Boolean(activeProject)}
        onClose={() => setSelectedProjectId(null)}
        title={activeProject ? `Project: ${activeProject.businessName}` : ''}
        subtitle={
          activeProject
            ? `${activeProject.packageName} (${formatINR(activeProject.agreedPrice)}) · Assigned to ${activeProject.assignedEmployeeName}`
            : undefined
        }
        maxWidthClass="max-w-4xl"
      >
        {activeProject && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left: Project Specs & Dates */}
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="proj-status" className="block text-xs font-semibold">Project Stage</label>
                    <select
                      id="proj-status"
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as ProjectStatusKey)}
                      className="wll-input text-xs"
                    >
                      {settings.projectStatuses.map((s) => (
                        <option key={s.key} value={s.key}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="proj-url" className="block text-xs font-semibold">Live Website URL</label>
                    <div className="flex gap-1.5">
                      <input
                        id="proj-url"
                        type="url"
                        value={editWebsiteUrl}
                        onChange={(e) => setEditWebsiteUrl(e.target.value)}
                        className="wll-input text-xs"
                        placeholder="https://..."
                      />
                      {editWebsiteUrl && (
                        <a
                          href={normalizeUrlInput(editWebsiteUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Open live website"
                          className="shrink-0 rounded-lg border border-slate-300 dark:border-slate-700 p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ArrowSquareOut size={16} aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label htmlFor="proj-start" className="block text-xs font-semibold">Start Date</label>
                    <input
                      id="proj-start"
                      type="date"
                      value={editStartDate}
                      onChange={(e) => setEditStartDate(e.target.value)}
                      className="wll-input font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="proj-exp" className="block text-xs font-semibold">Expected Done</label>
                    <input
                      id="proj-exp"
                      type="date"
                      value={editExpectedDate}
                      onChange={(e) => setEditExpectedDate(e.target.value)}
                      className="wll-input font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="proj-act" className="block text-xs font-semibold">Actual Done</label>
                    <input
                      id="proj-act"
                      type="date"
                      value={editActualDate}
                      onChange={(e) => setEditActualDate(e.target.value)}
                      className="wll-input font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="proj-dom" className="block text-xs font-semibold">Domain Name</label>
                    <input
                      id="proj-dom"
                      type="text"
                      value={editDomainName}
                      onChange={(e) => setEditDomainName(e.target.value)}
                      className="wll-input text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="proj-reg" className="block text-xs font-semibold">Registrar</label>
                    <input
                      id="proj-reg"
                      type="text"
                      value={editRegistrar}
                      onChange={(e) => setEditRegistrar(e.target.value)}
                      className="wll-input text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="proj-dom-buy" className="block text-xs font-semibold">Domain Purchase Date</label>
                    <input
                      id="proj-dom-buy"
                      type="date"
                      value={editPurchaseDate}
                      onChange={(e) => setEditPurchaseDate(e.target.value)}
                      className="wll-input font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="proj-dom-exp" className="block text-xs font-semibold">Domain Expiry Date</label>
                    <input
                      id="proj-dom-exp"
                      type="date"
                      value={editExpiryDate}
                      onChange={(e) => setEditExpiryDate(e.target.value)}
                      className="wll-input font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="proj-host" className="block text-xs font-semibold">Hosting Details</label>
                  <input
                    id="proj-host"
                    type="text"
                    value={editHosting}
                    onChange={(e) => setEditHosting(e.target.value)}
                    className="wll-input text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="proj-reqs" className="block text-xs font-semibold">Client Requirements</label>
                  <textarea
                    id="proj-reqs"
                    rows={2}
                    value={editReqs}
                    onChange={(e) => setEditReqs(e.target.value)}
                    className="wll-input text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="proj-notes" className="block text-xs font-semibold">Internal Build Notes</label>
                  <textarea
                    id="proj-notes"
                    rows={2}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="wll-input text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="proj-support" className="block text-xs font-semibold">Support Information</label>
                  <input
                    id="proj-support"
                    type="text"
                    value={editSupport}
                    onChange={(e) => setEditSupport(e.target.value)}
                    className="wll-input text-xs"
                    placeholder="Handover status, training notes, maintenance terms"
                  />
                </div>
              </div>

              {/* Right: Website Delivery Checklist */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold">Website Delivery Checklist</h3>
                  <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {activeProject.checklist.filter((c) => c.completed).length}/
                    {activeProject.checklist.length} done
                  </span>
                </div>

                <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 max-h-96 overflow-y-auto">
                  {activeProject.checklist.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleChecklist(item.id)}
                        className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                      >
                        {item.completed ? (
                          <CheckSquare size={18} weight="fill" className="text-emerald-600 shrink-0" aria-hidden="true" />
                        ) : (
                          <Square size={18} className="text-slate-400 shrink-0" aria-hidden="true" />
                        )}
                        <span
                          className={
                            item.completed ? 'line-through text-slate-400' : 'font-medium'
                          }
                        >
                          {item.label}
                        </span>
                      </button>
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => handleRemoveChecklistItem(item.id)}
                          aria-label={`Remove ${item.label}`}
                          className="text-slate-400 hover:text-red-600 p-1"
                        >
                          <Trash size={14} aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>

                {isOwner && (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newChecklistLabel}
                      onChange={(e) => setNewChecklistLabel(e.target.value)}
                      placeholder="Add custom checklist item..."
                      aria-label="New checklist item"
                      className="wll-input text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddChecklistItem}
                      className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Plus size={14} aria-hidden="true" />
                      Add
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedProjectId(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleSaveProjectDetails}
                disabled={saving}
                className="rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white px-5 py-2 text-sm font-semibold"
              >
                {saving ? 'Saving...' : 'Save Project Updates'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
