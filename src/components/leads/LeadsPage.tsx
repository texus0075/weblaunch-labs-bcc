import { useEffect, useMemo, useState } from 'react';
import {
  CaretLeft,
  CaretRight,
  Eye,
  FileXls,
  Funnel,
  Handshake,
  MagnifyingGlass,
  PhoneCall,
  Plus,
  Trash,
  UsersThree,
} from '@phosphor-icons/react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getLeadStatusMeta } from '../../lib/defaults';
import { SPECIFIC_LEAD_CATEGORIES, normalizeBusinessCategory } from '../../lib/categories';
import { getTodayIsoDate } from '../../lib/domainExpiry';
import { formatDateShort } from '../../lib/format';
import { buildTelHref } from '../../lib/phone';
import { assignLeadsBulk, changeLeadStatus, softDeleteLead } from '../../services/leadsService';
import { formatFirebaseError } from '../../services/collections';
import type {
  BusinessSettings,
  LeadRecord,
  LeadStatusKey,
  StaffDirectoryItem,
  WebsitePackage,
} from '../../types/domain';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';
import { ExcelImportModal } from './ExcelImportModal';
import { LeadDetailModal } from './LeadDetailModal';
import { LeadFormModal } from './LeadFormModal';

interface LeadsPageProps {
  leads: LeadRecord[];
  staffDirectory: StaffDirectoryItem[];
  settings: BusinessSettings;
  packages: WebsitePackage[];
  initialJumpLeadId?: string | null;
  onClearJump?: () => void;
  onOpenCallModal: (lead: LeadRecord) => void;
  onOpenDealModal: (lead: LeadRecord) => void;
}

type SortField = 'dateAdded' | 'businessName' | 'rating' | 'nextFollowUpDate';

export function LeadsPage({
  leads,
  staffDirectory,
  settings,
  packages,
  initialJumpLeadId,
  onClearJump,
  onOpenCallModal,
  onOpenDealModal,
}: LeadsPageProps) {
  const { profile, isOwner } = useAuth();
  const { pushToast } = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LeadStatusKey>('all');
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [cityFilter, setCityFilter] = useState('all');
  const [packageFilter, setPackageFilter] = useState('all');
  const [ratingFilter, setRatingFilter] = useState('all');
  const [followUpFilter, setFollowUpFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const [sortField, setSortField] = useState<SortField>('dateAdded');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkAssigneeEmail, setBulkAssigneeEmail] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<LeadRecord | null>(null);
  const [detailLead, setDetailLead] = useState<LeadRecord | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  // Reason / follow-up quick modals for status transitions
  const [notInterestedTarget, setNotInterestedTarget] = useState<LeadRecord | null>(null);
  const [notInterestedReason, setNotInterestedReason] = useState('');
  const [pendingTarget, setPendingTarget] = useState<LeadRecord | null>(null);
  const [pendingFollowUpDate, setPendingFollowUpDate] = useState(getTodayIsoDate());
  const [pendingFollowUpTime, setPendingFollowUpTime] = useState(settings.defaultFollowUpTime || '11:00');
  const [pendingPkgId, setPendingPkgId] = useState('');
  const [pendingNotes, setPendingNotes] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<LeadRecord | null>(null);

  useEffect(() => {
    if (!initialJumpLeadId) return;
    const target = leads.find((l) => l.id === initialJumpLeadId);
    if (target) {
      setDetailLead(target);
      onClearJump?.();
    }
  }, [initialJumpLeadId, leads, onClearJump]);

  // Keep detail modal live-updated when underlying lead changes
  const activeDetailLead = detailLead
    ? leads.find((l) => l.id === detailLead.id) ?? null
    : null;

  const canImport = isOwner || Boolean(profile?.permissions.canImportLeads);
  const canBulkAssign = isOwner || Boolean(profile?.permissions.canBulkAssign);
  const activeStaff = staffDirectory.filter((s) => s.status === 'active');

  const categories = SPECIFIC_LEAD_CATEGORIES;

  const cities = useMemo(
    () =>
      Array.from(new Set(leads.map((l) => l.city).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [leads]
  );

  const today = getTodayIsoDate();

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');

    const out = leads.filter((lead) => {
      if (statusFilter !== 'all' && lead.status !== statusFilter) return false;
      if (employeeFilter !== 'all') {
        if (employeeFilter === '__unassigned__') {
          if (lead.assignedEmployeeEmail) return false;
        } else if (lead.assignedEmployeeEmail !== employeeFilter) {
          return false;
        }
      }
      if (categoryFilter !== 'all' && normalizeBusinessCategory(lead.businessCategory) !== categoryFilter) return false;
      if (cityFilter !== 'all' && lead.city !== cityFilter) return false;
      if (packageFilter !== 'all') {
        const pkgId = lead.dealPackageId || lead.expectedPackageId;
        if (pkgId !== packageFilter) return false;
      }
      if (ratingFilter !== 'all') {
        const r = lead.rating;
        if (r === null) return false;
        if (ratingFilter === '4.5+' && r < 4.5) return false;
        if (ratingFilter === '4.0+' && r < 4.0) return false;
        if (ratingFilter === '3.5+' && r < 3.5) return false;
        if (ratingFilter === '<3.5' && r >= 3.5) return false;
      }
      if (followUpFilter !== 'all') {
        const fu = lead.nextFollowUpDate?.slice(0, 10) || '';
        if (followUpFilter === 'today' && fu !== today) return false;
        if (followUpFilter === 'overdue' && (!fu || fu >= today)) return false;
        if (followUpFilter === 'upcoming' && (!fu || fu <= today)) return false;
        if (followUpFilter === 'none' && fu !== '') return false;
      }
      if (dateFrom && lead.dateAdded.slice(0, 10) < dateFrom) return false;
      if (dateTo && lead.dateAdded.slice(0, 10) > dateTo) return false;

      if (q) {
        const textMatch =
          lead.businessNameLower.includes(q) ||
          lead.fullAddress.toLowerCase().includes(q) ||
          lead.city.toLowerCase().includes(q) ||
          lead.contactName.toLowerCase().includes(q) ||
          lead.mobileDisplay.toLowerCase().includes(q);
        const phoneMatch =
          digits.length >= 3 &&
          lead.allNormalizedPhones.some((p) => p.includes(digits));
        if (!textMatch && !phoneMatch) return false;
      }

      return true;
    });

    out.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'businessName') {
        cmp = a.businessName.localeCompare(b.businessName);
      } else if (sortField === 'rating') {
        cmp = (a.rating ?? -1) - (b.rating ?? -1);
      } else if (sortField === 'nextFollowUpDate') {
        cmp = (a.nextFollowUpDate || '9999').localeCompare(b.nextFollowUpDate || '9999');
      } else {
        cmp = a.dateAdded.localeCompare(b.dateAdded);
      }
      return sortAsc ? cmp : -cmp;
    });

    return out;
  }, [
    leads,
    search,
    statusFilter,
    employeeFilter,
    categoryFilter,
    cityFilter,
    packageFilter,
    ratingFilter,
    followUpFilter,
    dateFrom,
    dateTo,
    sortField,
    sortAsc,
    today,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredLeads.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedLeads = filteredLeads.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleSortClick = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(field === 'businessName' || field === 'nextFollowUpDate');
    }
  };

  const toggleSelectAllOnPage = () => {
    const pageIds = pagedLeads.map((l) => l.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleBulkAssign = async () => {
    if (!profile || selectedIds.size === 0) return;
    const targets = leads.filter((l) => selectedIds.has(l.id));
    const assignee = bulkAssigneeEmail
      ? activeStaff.find((s) => s.id === bulkAssigneeEmail) ?? null
      : null;
    try {
      await assignLeadsBulk(profile, targets, assignee);
      pushToast({
        title: 'Leads assigned',
        description: `${targets.length} lead(s) assigned to ${assignee ? assignee.name : 'Unassigned'}.`,
        tone: 'success',
      });
      setSelectedIds(new Set());
    } catch (err) {
      pushToast({ title: 'Assignment failed', description: formatFirebaseError(err), tone: 'error' });
    }
  };

  const handleQuickStatusSelect = async (lead: LeadRecord, nextStatus: LeadStatusKey) => {
    if (!profile || nextStatus === lead.status) return;
    if (nextStatus === 'not_interested') {
      setNotInterestedTarget(lead);
      setNotInterestedReason('');
      return;
    }
    if (nextStatus === 'pending') {
      setPendingTarget(lead);
      setPendingFollowUpDate(lead.nextFollowUpDate?.slice(0, 10) || getTodayIsoDate());
      setPendingFollowUpTime(lead.nextFollowUpTime || settings.defaultFollowUpTime || '11:00');
      setPendingPkgId(lead.expectedPackageId || '');
      setPendingNotes(lead.additionalNotes || '');
      return;
    }
    if (nextStatus === 'deal') {
      onOpenDealModal(lead);
      return;
    }
    try {
      await changeLeadStatus(profile, lead, nextStatus);
      pushToast({ title: 'Status updated', description: `${lead.businessName} → ${nextStatus}`, tone: 'success' });
    } catch (err) {
      pushToast({ title: 'Status update failed', description: formatFirebaseError(err), tone: 'error' });
    }
  };

  const confirmNotInterested = async () => {
    if (!profile || !notInterestedTarget) return;
    try {
      await changeLeadStatus(profile, notInterestedTarget, 'not_interested', {
        reason: notInterestedReason.trim() || 'Marked not interested',
      });
      pushToast({ title: 'Marked Not Interested', description: notInterestedTarget.businessName, tone: 'info' });
      setNotInterestedTarget(null);
    } catch (err) {
      pushToast({ title: 'Failed', description: formatFirebaseError(err), tone: 'error' });
    }
  };

  const confirmPending = async () => {
    if (!profile || !pendingTarget) return;
    const pkg = packages.find((p) => p.id === pendingPkgId);
    try {
      await changeLeadStatus(profile, pendingTarget, 'pending', {
        followUpDate: pendingFollowUpDate || null,
        followUpTime: pendingFollowUpTime || null,
        expectedPackageId: pkg?.id || null,
        expectedPackageName: pkg ? `${pkg.name} (₹${pkg.price.toLocaleString('en-IN')})` : null,
        notes: pendingNotes,
      });
      pushToast({ title: 'Moved to Pending Leads', description: pendingTarget.businessName, tone: 'success' });
      setPendingTarget(null);
    } catch (err) {
      pushToast({ title: 'Failed', description: formatFirebaseError(err), tone: 'error' });
    }
  };

  const confirmSoftDelete = async () => {
    if (!profile || !deleteTarget) return;
    try {
      await softDeleteLead(profile, deleteTarget);
      pushToast({ title: 'Lead deleted', description: deleteTarget.businessName, tone: 'info' });
      setDeleteTarget(null);
    } catch (err) {
      pushToast({ title: 'Delete failed', description: formatFirebaseError(err), tone: 'error' });
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Lead Directory</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {isOwner
              ? 'Manage imported business leads, assign staff, and track call progress.'
              : 'Your assigned business leads ready for outreach and follow-up.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canImport && (
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-[var(--bg-surface)] px-3.5 py-2 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <FileXls size={18} className="text-emerald-600" aria-hidden="true" />
              Import Excel
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setEditingLead(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white px-4 py-2 text-sm font-semibold"
          >
            <Plus size={18} weight="bold" aria-hidden="true" />
            Add Lead
          </button>
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('all');
            setPage(1);
          }}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
            statusFilter === 'all'
              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
              : 'wll-surface text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          All Leads ({leads.length})
        </button>
        {settings.leadStatuses.map((st) => {
          const count = leads.filter((l) => l.status === st.key).length;
          const active = statusFilter === st.key;
          return (
            <button
              key={st.key}
              type="button"
              onClick={() => {
                setStatusFilter(st.key);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-blue-700 text-white'
                  : 'wll-surface text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {st.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Search & Filters Toolbar */}
      <div className="wll-surface rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <MagnifyingGlass
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search business name, mobile number, or address..."
              aria-label="Search leads"
              className="wll-input pl-9"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Funnel size={15} aria-hidden="true" />
            {showFilters ? 'Hide Filters' : 'More Filters'}
          </button>

          {canBulkAssign && selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 px-3 py-1.5">
              <span className="text-xs font-semibold text-blue-800 dark:text-blue-200">
                {selectedIds.size} selected
              </span>
              <select
                aria-label="Bulk assign employee"
                value={bulkAssigneeEmail}
                onChange={(e) => setBulkAssigneeEmail(e.target.value)}
                className="rounded border border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
              >
                <option value="">Unassign</option>
                {activeStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleBulkAssign}
                className="rounded-lg bg-blue-700 hover:bg-blue-800 text-white px-3 py-1 text-xs font-semibold"
              >
                Assign
              </button>
            </div>
          )}
        </div>

        {showFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
            <div>
              <label htmlFor="flt-emp" className="block font-medium mb-1">Assigned Employee</label>
              <select
                id="flt-emp"
                value={employeeFilter}
                onChange={(e) => {
                  setEmployeeFilter(e.target.value);
                  setPage(1);
                }}
                className="wll-input text-xs"
              >
                <option value="all">All Employees</option>
                <option value="__unassigned__">Unassigned</option>
                {activeStaff.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="flt-cat" className="block font-medium mb-1">Business Category</label>
              <select
                id="flt-cat"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                className="wll-input text-xs"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="flt-city" className="block font-medium mb-1">City / Location</label>
              <select
                id="flt-city"
                value={cityFilter}
                onChange={(e) => {
                  setCityFilter(e.target.value);
                  setPage(1);
                }}
                className="wll-input text-xs"
              >
                <option value="all">All Cities</option>
                {cities.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="flt-pkg" className="block font-medium mb-1">Package</label>
              <select
                id="flt-pkg"
                value={packageFilter}
                onChange={(e) => {
                  setPackageFilter(e.target.value);
                  setPage(1);
                }}
                className="wll-input text-xs"
              >
                <option value="all">All Packages</option>
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (₹{p.price.toLocaleString('en-IN')})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="flt-rating" className="block font-medium mb-1">Google Rating</label>
              <select
                id="flt-rating"
                value={ratingFilter}
                onChange={(e) => {
                  setRatingFilter(e.target.value);
                  setPage(1);
                }}
                className="wll-input text-xs"
              >
                <option value="all">Any Rating</option>
                <option value="4.5+">4.5 stars &amp; up</option>
                <option value="4.0+">4.0 stars &amp; up</option>
                <option value="3.5+">3.5 stars &amp; up</option>
                <option value="<3.5">Below 3.5 stars</option>
              </select>
            </div>

            <div>
              <label htmlFor="flt-fu" className="block font-medium mb-1">Follow-Up Date</label>
              <select
                id="flt-fu"
                value={followUpFilter}
                onChange={(e) => {
                  setFollowUpFilter(e.target.value);
                  setPage(1);
                }}
                className="wll-input text-xs"
              >
                <option value="all">Any Follow-Up</option>
                <option value="today">Today&apos;s Follow-Ups</option>
                <option value="overdue">Overdue Follow-Ups</option>
                <option value="upcoming">Upcoming Follow-Ups</option>
                <option value="none">No Follow-Up Set</option>
              </select>
            </div>

            <div>
              <label htmlFor="flt-from" className="block font-medium mb-1">Added From</label>
              <input
                id="flt-from"
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="wll-input font-mono text-xs"
              />
            </div>

            <div>
              <label htmlFor="flt-to" className="block font-medium mb-1">Added To</label>
              <input
                id="flt-to"
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="wll-input font-mono text-xs"
              />
            </div>
          </div>
        )}
      </div>

      {/* Results View */}
      {filteredLeads.length === 0 ? (
        <EmptyState
          icon={<UsersThree size={24} aria-hidden="true" />}
          title="No leads match your filters"
          description={
            leads.length === 0
              ? 'Upload an Excel lead sheet or add your first business lead manually.'
              : 'Try clearing search keywords or widening your filter selection.'
          }
          action={
            canImport ? (
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="rounded-xl bg-blue-700 hover:bg-blue-800 text-white px-4 py-2 text-sm font-semibold"
              >
                Import Excel Sheet
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Desktop Responsive Table */}
          <div className="hidden md:block wll-surface rounded-2xl overflow-hidden">
            <div className="wll-table-region" tabIndex={0} role="region" aria-label="Business leads table">
              <table className="w-full text-left text-sm border-collapse">
                <thead className="wll-subtle border-b border-slate-200 dark:border-slate-800 text-xs">
                  <tr>
                    {canBulkAssign && (
                      <th scope="col" className="px-3 py-3 w-10">
                        <input
                          type="checkbox"
                          aria-label="Select all leads on page"
                          checked={
                            pagedLeads.length > 0 &&
                            pagedLeads.every((l) => selectedIds.has(l.id))
                          }
                          onChange={toggleSelectAllOnPage}
                        />
                      </th>
                    )}
                    <th scope="col" className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSortClick('businessName')}
                        className="font-semibold hover:text-blue-700 dark:hover:text-blue-300"
                      >
                        Business {sortField === 'businessName' ? (sortAsc ? '↑' : '↓') : ''}
                      </button>
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">Phone</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Category / City</th>
                    <th scope="col" className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSortClick('rating')}
                        className="font-semibold hover:text-blue-700 dark:hover:text-blue-300"
                      >
                        Rating {sortField === 'rating' ? (sortAsc ? '↑' : '↓') : ''}
                      </button>
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Assigned</th>
                    <th scope="col" className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSortClick('nextFollowUpDate')}
                        className="font-semibold hover:text-blue-700 dark:hover:text-blue-300"
                      >
                        Follow-Up {sortField === 'nextFollowUpDate' ? (sortAsc ? '↑' : '↓') : ''}
                      </button>
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pagedLeads.map((lead) => {
                    const meta = getLeadStatusMeta(lead.status, settings.leadStatuses);
                    const isOverdue =
                      lead.nextFollowUpDate && lead.nextFollowUpDate.slice(0, 10) < today &&
                      lead.status !== 'completed' && lead.status !== 'not_interested';
                    return (
                      <tr
                        key={lead.id}
                        className={`border-l-4 ${meta.styles.rowTint} hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors`}
                      >
                        {canBulkAssign && (
                          <td className="px-3 py-3">
                            <input
                              type="checkbox"
                              aria-label={`Select ${lead.businessName}`}
                              checked={selectedIds.has(lead.id)}
                              onChange={() =>
                                setSelectedIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(lead.id)) next.delete(lead.id);
                                  else next.add(lead.id);
                                  return next;
                                })
                              }
                            />
                          </td>
                        )}
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setDetailLead(lead)}
                            className="text-left font-semibold hover:text-blue-700 dark:hover:text-blue-300"
                          >
                            {lead.businessName}
                          </button>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[240px]">
                            {lead.contactName || lead.fullAddress || '—'}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                          <a
                            href={buildTelHref(lead.mobile)}
                            className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                          >
                            <PhoneCall size={14} aria-hidden="true" />
                            {lead.mobileDisplay}
                          </a>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <p className="font-medium" title={lead.businessCategory || undefined}>
                            {normalizeBusinessCategory(lead.businessCategory) || '—'}
                          </p>
                          <p className="text-slate-500">{lead.city || '—'}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {lead.rating !== null ? `${lead.rating} ★ (${lead.reviewCount ?? 0})` : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <div className="space-y-1">
                            <StatusBadge label={meta.label} color={meta.color} />
                            <div>
                              <select
                                aria-label={`Change status for ${lead.businessName}`}
                                value={lead.status}
                                onChange={(e) =>
                                  handleQuickStatusSelect(lead, e.target.value as LeadStatusKey)
                                }
                                className="rounded border border-slate-200 dark:border-slate-700 bg-transparent px-1.5 py-0.5 text-[11px]"
                              >
                                {settings.leadStatuses.map((s) => (
                                  <option key={s.key} value={s.key}>
                                    {s.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {lead.assignedEmployeeName || (
                            <span className="text-slate-400">Unassigned</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                          {lead.nextFollowUpDate ? (
                            <span className={isOverdue ? 'text-red-600 dark:text-red-400 font-semibold' : ''}>
                              {formatDateShort(lead.nextFollowUpDate)}
                              {isOverdue ? ' (Overdue)' : ''}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onOpenCallModal(lead)}
                              title="Log Call"
                              aria-label={`Log call for ${lead.businessName}`}
                              className="rounded-lg p-1.5 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60"
                            >
                              <PhoneCall size={16} aria-hidden="true" />
                            </button>
                            {lead.status !== 'deal' && lead.status !== 'completed' && (
                              <button
                                type="button"
                                onClick={() => onOpenDealModal(lead)}
                                title="Convert to Deal"
                                aria-label={`Convert ${lead.businessName} to deal`}
                                className="rounded-lg p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/60"
                              >
                                <Handshake size={16} aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDetailLead(lead)}
                              title="View Lead Details"
                              aria-label={`View ${lead.businessName}`}
                              className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Eye size={16} aria-hidden="true" />
                            </button>
                            {isOwner && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(lead)}
                                title="Delete Lead"
                                aria-label={`Delete ${lead.businessName}`}
                                className="rounded-lg p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60"
                              >
                                <Trash size={16} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Touch Cards */}
          <div className="md:hidden space-y-3">
            {pagedLeads.map((lead) => {
              const meta = getLeadStatusMeta(lead.status, settings.leadStatuses);
              return (
                <article
                  key={lead.id}
                  className={`wll-surface rounded-2xl border-l-4 ${meta.styles.rowTint} p-4 space-y-3`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setDetailLead(lead)}
                        className="text-left font-bold text-base truncate block"
                      >
                        {lead.businessName}
                      </button>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {normalizeBusinessCategory(lead.businessCategory) || 'Other Business'}
                        {lead.city ? ` · ${lead.city}` : ''}
                      </p>
                    </div>
                    <StatusBadge label={meta.label} color={meta.color} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold">{lead.mobileDisplay}</span>
                    <span className="text-slate-500">
                      {lead.assignedEmployeeName || 'Unassigned'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <a
                      href={buildTelHref(lead.mobile)}
                      className="wll-touch-btn inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold px-2 py-2"
                    >
                      <PhoneCall size={15} weight="bold" aria-hidden="true" />
                      Call
                    </a>
                    <button
                      type="button"
                      onClick={() => onOpenCallModal(lead)}
                      className="wll-touch-btn rounded-xl bg-blue-700 text-white text-xs font-semibold px-2 py-2"
                    >
                      Log Call
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailLead(lead)}
                      className="wll-touch-btn rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold px-2 py-2"
                    >
                      Details
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <span>
                Showing {(safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, filteredLeads.length)} of {filteredLeads.length}
              </span>
              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1"
              >
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="rounded-lg border border-slate-300 dark:border-slate-700 p-1.5 disabled:opacity-40"
              >
                <CaretLeft size={15} aria-hidden="true" />
              </button>
              <span className="font-mono px-2">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
                className="rounded-lg border border-slate-300 dark:border-slate-700 p-1.5 disabled:opacity-40"
              >
                <CaretRight size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* Modals */}
      <LeadFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingLead(null);
        }}
        existingLead={editingLead}
        staffDirectory={staffDirectory}
        leadStatuses={settings.leadStatuses}
        packages={packages}
      />

      <LeadDetailModal
        lead={activeDetailLead}
        onClose={() => setDetailLead(null)}
        leadStatuses={settings.leadStatuses}
        onEditLead={(lead) => {
          setDetailLead(null);
          setEditingLead(lead);
          setFormOpen(true);
        }}
        onLogCall={(lead) => {
          setDetailLead(null);
          onOpenCallModal(lead);
        }}
        onConvertDeal={(lead) => {
          setDetailLead(null);
          onOpenDealModal(lead);
        }}
      />

      <ExcelImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        staffDirectory={staffDirectory}
      />

      {/* Mark Not Interested Modal */}
      <Modal
        open={Boolean(notInterestedTarget)}
        onClose={() => setNotInterestedTarget(null)}
        title={`Mark Not Interested: ${notInterestedTarget?.businessName || ''}`}
        subtitle="The lead and its entire call history are preserved safely."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="ni-reason" className="block text-xs font-semibold">
              Reason
            </label>
            <textarea
              id="ni-reason"
              rows={3}
              value={notInterestedReason}
              onChange={(e) => setNotInterestedReason(e.target.value)}
              className="wll-input"
              placeholder="e.g. Already has website / No budget right now / Wrong category"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNotInterestedTarget(null)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmNotInterested}
              className="rounded-lg bg-red-600 hover:bg-red-700 text-white px-4 py-2 text-sm font-semibold"
            >
              Confirm Not Interested
            </button>
          </div>
        </div>
      </Modal>

      {/* Mark Pending Follow-Up Modal */}
      <Modal
        open={Boolean(pendingTarget)}
        onClose={() => setPendingTarget(null)}
        title={`Schedule Pending Follow-Up: ${pendingTarget?.businessName || ''}`}
        subtitle="Track interested businesses that have not confirmed the deal yet."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="pend-date" className="block text-xs font-semibold">
                Follow-Up Date
              </label>
              <input
                id="pend-date"
                type="date"
                value={pendingFollowUpDate}
                onChange={(e) => setPendingFollowUpDate(e.target.value)}
                className="wll-input font-mono"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="pend-time" className="block text-xs font-semibold">
                Time
              </label>
              <input
                id="pend-time"
                type="time"
                value={pendingFollowUpTime}
                onChange={(e) => setPendingFollowUpTime(e.target.value)}
                className="wll-input font-mono"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="pend-pkg" className="block text-xs font-semibold">
              Expected Package
            </label>
            <select
              id="pend-pkg"
              value={pendingPkgId}
              onChange={(e) => setPendingPkgId(e.target.value)}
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
            <label htmlFor="pend-notes" className="block text-xs font-semibold">
              Notes
            </label>
            <textarea
              id="pend-notes"
              rows={2}
              value={pendingNotes}
              onChange={(e) => setPendingNotes(e.target.value)}
              className="wll-input"
              placeholder="What did the client ask to review?"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPendingTarget(null)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmPending}
              className="rounded-lg bg-orange-600 hover:bg-orange-700 text-white px-4 py-2 text-sm font-semibold"
            >
              Save Pending Lead
            </button>
          </div>
        </div>
      </Modal>

      {/* Soft Delete Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Archive / Delete Lead?"
        subtitle="Safe deletion frees up the mobile number for re-import while preserving the archived record."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Are you sure you want to archive <strong>{deleteTarget?.businessName}</strong> (
            <span className="font-mono">{deleteTarget?.mobileDisplay}</span>)?
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmSoftDelete}
              className="rounded-lg bg-red-600 hover:bg-red-700 text-white px-4 py-2 text-sm font-semibold"
            >
              Archive Lead
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
