import React, { useMemo, useState } from 'react';
import {
  CaretLeft,
  CaretRight,
  Plus,
  Trash,
} from '@phosphor-icons/react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getTodayIsoDate } from '../../lib/domainExpiry';
import { formatDateShort } from '../../lib/format';
import { deleteCalendarEvent, saveCalendarEvent } from '../../services/operationsService';
import { formatFirebaseError } from '../../services/collections';
import type {
  BusinessSettings,
  CalendarEventRecord,
  CalendarEventType,
  ClientProjectRecord,
  DealRecord,
  DomainRecord,
  FollowUpRecord,
  IncentiveRecord,
  LeadRecord,
  StaffDirectoryItem,
} from '../../types/domain';
import { Modal } from '../ui/Modal';

interface CalendarPageProps {
  customEvents: CalendarEventRecord[];
  leads: LeadRecord[];
  followUps: FollowUpRecord[];
  deals: DealRecord[];
  projects: ClientProjectRecord[];
  domains: DomainRecord[];
  incentives: IncentiveRecord[];
  staffDirectory: StaffDirectoryItem[];
  settings: BusinessSettings;
  onJumpToRecord: (
    type: 'lead' | 'project' | 'domain' | 'deal' | 'incentive',
    id: string
  ) => void;
}

interface UnifiedCalendarItem {
  id: string;
  title: string;
  type: CalendarEventType;
  date: string; // YYYY-MM-DD
  time: string | null;
  linkedType: 'lead' | 'project' | 'domain' | 'deal' | 'incentive' | null;
  linkedId: string | null;
  employeeName: string | null;
  notes: string;
  rawCustomEvent?: CalendarEventRecord;
}

const EVENT_TYPE_META: Record<
  CalendarEventType,
  { label: string; pill: string }
> = {
  follow_up: {
    label: 'Follow-Up Call',
    pill: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/70 dark:text-blue-200 dark:border-blue-800',
  },
  pending_follow_up: {
    label: 'Pending Follow-Up',
    pill: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/70 dark:text-orange-200 dark:border-orange-800',
  },
  meeting: {
    label: 'Scheduled Meeting',
    pill: 'bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-950/70 dark:text-cyan-200 dark:border-cyan-800',
  },
  deal: {
    label: 'Deal Date',
    pill: 'bg-green-100 text-green-800 border-green-200 dark:bg-green-950/70 dark:text-green-200 dark:border-green-800',
  },
  project_start: {
    label: 'Project Start',
    pill: 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/70 dark:text-teal-200 dark:border-teal-800',
  },
  expected_delivery: {
    label: 'Expected Delivery',
    pill: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-800',
  },
  actual_delivery: {
    label: 'Actual Delivery',
    pill: 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-800',
  },
  domain_expiry: {
    label: 'Domain Expiry',
    pill: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950/70 dark:text-red-200 dark:border-red-800',
  },
  incentive_payment: {
    label: 'Incentive Payment',
    pill: 'bg-slate-200 text-slate-900 border-slate-300 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700',
  },
  custom: {
    label: 'Custom Event',
    pill: 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
  },
};

function addDaysIso(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

export function CalendarPage({
  customEvents,
  leads,
  followUps,
  deals,
  projects,
  domains,
  incentives,
  staffDirectory,
  settings,
  onJumpToRecord,
}: CalendarPageProps) {
  const { profile, isOwner } = useAuth();
  const { pushToast } = useToast();

  const [view, setView] = useState<'month' | 'week' | 'day' | 'upcoming'>(
    settings.calendarDefaultView || 'month'
  );
  const [cursorDate, setCursorDate] = useState<string>(getTodayIsoDate());
  const [typeFilter, setTypeFilter] = useState<'all' | CalendarEventType>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustom, setEditingCustom] = useState<CalendarEventRecord | null>(null);
  const [evtTitle, setEvtTitle] = useState('');
  const [evtType, setEvtType] = useState<CalendarEventType>('meeting');
  const [evtDate, setEvtDate] = useState(getTodayIsoDate());
  const [evtTime, setEvtTime] = useState('11:00');
  const [evtAssignee, setEvtAssignee] = useState('');
  const [evtNotes, setEvtNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const canManage = isOwner || Boolean(profile?.permissions.canManageEvents);

  const allItems = useMemo<UnifiedCalendarItem[]>(() => {
    const items: UnifiedCalendarItem[] = [];

    // Lead follow-ups (pending vs regular)
    const scheduledFuLeadIds = new Set<string>();
    for (const fu of followUps) {
      if (fu.status === 'completed' || fu.status === 'cancelled') continue;
      scheduledFuLeadIds.add(fu.leadId);
      const lead = leads.find((l) => l.id === fu.leadId);
      items.push({
        id: `fu-${fu.id}`,
        title: `Follow-up: ${fu.businessName}`,
        type: lead?.status === 'pending' ? 'pending_follow_up' : 'follow_up',
        date: fu.dueDate.slice(0, 10),
        time: fu.dueTime,
        linkedType: 'lead',
        linkedId: fu.leadId,
        employeeName: fu.assignedEmployeeName,
        notes: fu.notes,
      });
    }

    for (const lead of leads) {
      if (
        lead.nextFollowUpDate &&
        !scheduledFuLeadIds.has(lead.id) &&
        lead.status !== 'completed' &&
        lead.status !== 'not_interested'
      ) {
        items.push({
          id: `lead-fu-${lead.id}`,
          title: `Follow-up: ${lead.businessName}`,
          type: lead.status === 'pending' ? 'pending_follow_up' : 'follow_up',
          date: lead.nextFollowUpDate.slice(0, 10),
          time: lead.nextFollowUpTime,
          linkedType: 'lead',
          linkedId: lead.id,
          employeeName: lead.assignedEmployeeName,
          notes: lead.callNotes || lead.additionalNotes,
        });
      }
    }

    for (const deal of deals) {
      items.push({
        id: `deal-${deal.id}`,
        title: `Deal Closed: ${deal.businessName}`,
        type: 'deal',
        date: deal.dealDate.slice(0, 10),
        time: null,
        linkedType: 'project',
        linkedId: deal.projectId,
        employeeName: deal.assignedEmployeeName,
        notes: deal.packageName,
      });
    }

    for (const proj of projects) {
      if (proj.projectStartDate) {
        items.push({
          id: `pstart-${proj.id}`,
          title: `Project Start: ${proj.businessName}`,
          type: 'project_start',
          date: proj.projectStartDate.slice(0, 10),
          time: null,
          linkedType: 'project',
          linkedId: proj.id,
          employeeName: proj.assignedEmployeeName,
          notes: proj.packageName,
        });
      }
      if (proj.expectedCompletionDate) {
        items.push({
          id: `pexp-${proj.id}`,
          title: `Expected Delivery: ${proj.businessName}`,
          type: 'expected_delivery',
          date: proj.expectedCompletionDate.slice(0, 10),
          time: null,
          linkedType: 'project',
          linkedId: proj.id,
          employeeName: proj.assignedEmployeeName,
          notes: proj.status.replace(/_/g, ' '),
        });
      }
      if (proj.actualCompletionDate) {
        items.push({
          id: `pact-${proj.id}`,
          title: `Delivered: ${proj.businessName}`,
          type: 'actual_delivery',
          date: proj.actualCompletionDate.slice(0, 10),
          time: null,
          linkedType: 'project',
          linkedId: proj.id,
          employeeName: proj.assignedEmployeeName,
          notes: proj.websiteUrl || proj.domainName,
        });
      }
    }

    for (const dom of domains) {
      if (dom.expiryDate) {
        items.push({
          id: `dom-${dom.id}`,
          title: `Domain Expiry: ${dom.domainName}`,
          type: 'domain_expiry',
          date: dom.expiryDate.slice(0, 10),
          time: null,
          linkedType: 'domain',
          linkedId: dom.id,
          employeeName: null,
          notes: `${dom.clientName}${dom.domainRegistrar ? ` · ${dom.domainRegistrar}` : ''}`,
        });
      }
    }

    for (const inc of incentives) {
      if (inc.paymentDate) {
        items.push({
          id: `inc-${inc.id}`,
          title: `Incentive Paid: ${inc.employeeName}`,
          type: 'incentive_payment',
          date: inc.paymentDate.slice(0, 10),
          time: null,
          linkedType: 'incentive',
          linkedId: inc.id,
          employeeName: inc.employeeName,
          notes: `${inc.businessName} · ₹${inc.amount.toLocaleString('en-IN')}`,
        });
      }
    }

    for (const evt of customEvents) {
      items.push({
        id: `evt-${evt.id}`,
        title: evt.title,
        type: evt.type,
        date: evt.date.slice(0, 10),
        time: evt.time,
        linkedType: evt.linkedType,
        linkedId: evt.linkedId,
        employeeName: evt.assignedEmployeeName,
        notes: evt.notes,
        rawCustomEvent: evt,
      });
    }

    return items
      .filter((i) => typeFilter === 'all' || i.type === typeFilter)
      .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
  }, [customEvents, leads, followUps, deals, projects, domains, incentives, typeFilter]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, UnifiedCalendarItem[]>();
    for (const item of allItems) {
      const list = map.get(item.date) ?? [];
      list.push(item);
      map.set(item.date, list);
    }
    return map;
  }, [allItems]);

  const [year, month] = cursorDate.split('-').map(Number);
  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const startDayOfWeek = monthStart.getUTCDay(); // 0=Sun
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthGridCells = useMemo(() => {
    const cells: Array<{ date: string; inMonth: boolean }> = [];
    const firstGridDate = addDaysIso(`${year}-${String(month).padStart(2, '0')}-01`, -startDayOfWeek);
    for (let i = 0; i < 42; i++) {
      const d = addDaysIso(firstGridDate, i);
      const inMonth = Number(d.slice(5, 7)) === month;
      cells.push({ date: d, inMonth });
    }
    return cells;
  }, [year, month, startDayOfWeek]);

  const weekDates = useMemo(() => {
    const [cy, cm, cd] = cursorDate.split('-').map(Number);
    const dt = new Date(Date.UTC(cy, cm - 1, cd));
    const dow = dt.getUTCDay();
    const start = addDaysIso(cursorDate, -dow);
    return Array.from({ length: 7 }, (_, i) => addDaysIso(start, i));
  }, [cursorDate]);

  const shiftCursor = (direction: -1 | 1) => {
    if (view === 'month') {
      const dt = new Date(Date.UTC(year, month - 1 + direction, 1));
      setCursorDate(dt.toISOString().slice(0, 10));
    } else if (view === 'week') {
      setCursorDate(addDaysIso(cursorDate, direction * 7));
    } else {
      setCursorDate(addDaysIso(cursorDate, direction));
    }
  };

  const openCreateModal = (dateStr = cursorDate) => {
    setEditingCustom(null);
    setEvtTitle('');
    setEvtType('meeting');
    setEvtDate(dateStr);
    setEvtTime('11:00');
    setEvtAssignee(profile?.email || '');
    setEvtNotes('');
    setModalOpen(true);
  };

  const handleItemClick = (item: UnifiedCalendarItem) => {
    if (item.rawCustomEvent) {
      if (!canManage) return;
      setEditingCustom(item.rawCustomEvent);
      setEvtTitle(item.rawCustomEvent.title);
      setEvtType(item.rawCustomEvent.type);
      setEvtDate(item.rawCustomEvent.date);
      setEvtTime(item.rawCustomEvent.time || '');
      setEvtAssignee(item.rawCustomEvent.assignedEmployeeEmail || '');
      setEvtNotes(item.rawCustomEvent.notes);
      setModalOpen(true);
      return;
    }
    if (item.linkedType && item.linkedId) {
      onJumpToRecord(item.linkedType, item.linkedId);
    }
  };

  const handleSaveCustomEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const staff = staffDirectory.find((s) => s.id === evtAssignee);
    setSaving(true);
    try {
      await saveCalendarEvent(profile, editingCustom, {
        title: evtTitle,
        type: evtType,
        date: evtDate,
        time: evtTime || null,
        endDate: null,
        assignedEmployeeEmail: isOwner ? (evtAssignee || null) : profile.email,
        assignedEmployeeName: isOwner ? (staff?.name || null) : profile.name,
        notes: evtNotes,
      });
      pushToast({ title: editingCustom ? 'Event updated' : 'Event created', tone: 'success' });
      setModalOpen(false);
    } catch (err) {
      pushToast({ title: 'Failed', description: formatFirebaseError(err), tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCustomEvent = async () => {
    if (!profile || !editingCustom) return;
    try {
      await deleteCalendarEvent(profile, editingCustom);
      pushToast({ title: 'Event deleted', tone: 'info' });
      setModalOpen(false);
    } catch (err) {
      pushToast({ title: 'Delete failed', description: formatFirebaseError(err), tone: 'error' });
    }
  };

  const today = getTodayIsoDate();
  const upcomingItems = useMemo(
    () => allItems.filter((i) => i.date >= today).slice(0, 60),
    [allItems, today]
  );

  const monthHeading = new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, Math.min(15, daysInMonth))));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Calendar &amp; Timeline</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Unified view of follow-ups, deals, website deliveries, domain expirations, incentive pay dates, and custom events.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => openCreateModal(cursorDate)}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white px-4 py-2 text-sm font-semibold"
          >
            <Plus size={18} weight="bold" aria-hidden="true" />
            New Event
          </button>
        )}
      </div>

      {/* View & Filter Controls */}
      <div className="wll-surface rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftCursor(-1)}
            aria-label="Previous period"
            className="rounded-lg border border-slate-300 dark:border-slate-700 p-2"
          >
            <CaretLeft size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setCursorDate(today)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => shiftCursor(1)}
            aria-label="Next period"
            className="rounded-lg border border-slate-300 dark:border-slate-700 p-2"
          >
            <CaretRight size={15} aria-hidden="true" />
          </button>
          <span className="text-sm font-bold ml-2">
            {view === 'month'
              ? monthHeading
              : view === 'week'
              ? `Week of ${formatDateShort(weekDates[0])}`
              : view === 'day'
              ? formatDateShort(cursorDate)
              : 'Upcoming Events'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter calendar by event type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | CalendarEventType)}
            className="wll-input text-xs w-44"
          >
            <option value="all">All Event Types</option>
            {Object.entries(EVENT_TYPE_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 p-1 text-xs font-semibold">
            {(['month', 'week', 'day', 'upcoming'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`rounded-lg px-3 py-1 capitalize ${
                  view === v ? 'bg-blue-700 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Month View */}
      {view === 'month' && (
        <div className="wll-surface rounded-2xl overflow-hidden">
          <div className="grid grid-cols-7 wll-subtle border-b border-slate-200 dark:border-slate-800 text-center text-xs font-semibold py-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
            {monthGridCells.map((cell) => {
              const dayItems = itemsByDate.get(cell.date) ?? [];
              const isToday = cell.date === today;
              return (
                <div
                  key={cell.date}
                  className={`min-h-[92px] sm:min-h-[112px] p-1.5 sm:p-2 space-y-1 ${
                    !cell.inMonth ? 'opacity-45 bg-slate-50/60 dark:bg-slate-900/40' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        setCursorDate(cell.date);
                        setView('day');
                      }}
                      className={`font-mono text-xs h-6 w-6 rounded-full flex items-center justify-center ${
                        isToday
                          ? 'bg-blue-700 text-white font-bold'
                          : 'hover:bg-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      {Number(cell.date.slice(8, 10))}
                    </button>
                    {canManage && cell.inMonth && (
                      <button
                        type="button"
                        onClick={() => openCreateModal(cell.date)}
                        aria-label={`Add event on ${cell.date}`}
                        className="text-slate-400 hover:text-blue-700 text-xs px-1"
                      >
                        +
                      </button>
                    )}
                  </div>

                  <div className="space-y-1">
                    {dayItems.slice(0, 3).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleItemClick(item)}
                        className={`w-full text-left truncate rounded border px-1.5 py-0.5 text-[10px] font-medium ${EVENT_TYPE_META[item.type].pill}`}
                        title={`${item.title}${item.notes ? ` — ${item.notes}` : ''}`}
                      >
                        {item.time ? `${item.time} ` : ''}
                        {item.title}
                      </button>
                    ))}
                    {dayItems.length > 3 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCursorDate(cell.date);
                          setView('day');
                        }}
                        className="text-[10px] font-semibold text-blue-700 dark:text-blue-400 px-1"
                      >
                        +{dayItems.length - 3} more
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Week View */}
      {view === 'week' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDates.map((d) => {
            const dayItems = itemsByDate.get(d) ?? [];
            const isToday = d === today;
            return (
              <div
                key={d}
                className={`wll-surface rounded-2xl p-3 space-y-2.5 ${
                  isToday ? 'ring-2 ring-blue-600' : ''
                }`}
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                  <span className="font-mono text-xs font-bold">{formatDateShort(d)}</span>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => openCreateModal(d)}
                      aria-label={`Add event on ${d}`}
                      className="text-xs font-bold text-blue-700 dark:text-blue-400"
                    >
                      +
                    </button>
                  )}
                </div>
                {dayItems.length === 0 ? (
                  <p className="text-[11px] text-slate-400">No events</p>
                ) : (
                  <div className="space-y-1.5">
                    {dayItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleItemClick(item)}
                        className={`w-full text-left rounded-lg border p-2 text-xs space-y-0.5 ${EVENT_TYPE_META[item.type].pill}`}
                      >
                        <p className="font-semibold leading-snug">{item.title}</p>
                        {item.time && <p className="font-mono text-[10px]">{item.time}</p>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Day & Upcoming Views */}
      {(view === 'day' || view === 'upcoming') && (
        <div className="wll-surface rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
          {(view === 'day' ? itemsByDate.get(cursorDate) ?? [] : upcomingItems).length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              No scheduled events for this view.
            </p>
          ) : (
            (view === 'day' ? itemsByDate.get(cursorDate) ?? [] : upcomingItems).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleItemClick(item)}
                className="w-full text-left px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${EVENT_TYPE_META[item.type].pill}`}
                    >
                      {EVENT_TYPE_META[item.type].label}
                    </span>
                    <span className="font-semibold text-sm">{item.title}</span>
                  </div>
                  {(item.notes || item.employeeName) && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {item.employeeName ? `${item.employeeName} · ` : ''}
                      {item.notes}
                    </p>
                  )}
                </div>
                <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                  {formatDateShort(item.date)}
                  {item.time ? ` · ${item.time}` : ''}
                </span>
              </button>
            ))
          )}
        </div>
      )}

      {/* Event Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingCustom ? 'Edit Calendar Event' : 'Create Calendar Event'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveCustomEvent} className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="evt-title" className="block text-xs font-semibold">Event Title</label>
            <input
              id="evt-title"
              type="text"
              required
              value={evtTitle}
              onChange={(e) => setEvtTitle(e.target.value)}
              className="wll-input"
              placeholder="e.g. Client Website Demo Call"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="evt-type" className="block text-xs font-semibold">Event Type</label>
              <select
                id="evt-type"
                value={evtType}
                onChange={(e) => setEvtType(e.target.value as CalendarEventType)}
                className="wll-input"
              >
                <option value="meeting">Scheduled Meeting</option>
                <option value="follow_up">Follow-Up Call</option>
                <option value="custom">Custom Event</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="evt-date" className="block text-xs font-semibold">Date</label>
              <input
                id="evt-date"
                type="date"
                required
                value={evtDate}
                onChange={(e) => setEvtDate(e.target.value)}
                className="wll-input font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="evt-time" className="block text-xs font-semibold">Time</label>
              <input
                id="evt-time"
                type="time"
                value={evtTime}
                onChange={(e) => setEvtTime(e.target.value)}
                className="wll-input font-mono"
              />
            </div>
            {isOwner && (
              <div className="space-y-1">
                <label htmlFor="evt-emp" className="block text-xs font-semibold">Assign To</label>
                <select
                  id="evt-emp"
                  value={evtAssignee}
                  onChange={(e) => setEvtAssignee(e.target.value)}
                  className="wll-input"
                >
                  <option value="">All Team Members</option>
                  {staffDirectory.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="evt-notes" className="block text-xs font-semibold">Notes</label>
            <textarea
              id="evt-notes"
              rows={2}
              value={evtNotes}
              onChange={(e) => setEvtNotes(e.target.value)}
              className="wll-input"
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            {editingCustom ? (
              <button
                type="button"
                onClick={handleDeleteCustomEvent}
                className="inline-flex items-center gap-1 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/60 px-3 py-2 text-xs font-semibold"
              >
                <Trash size={14} aria-hidden="true" />
                Delete
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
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
                className="rounded-lg bg-blue-700 text-white px-4 py-2 text-sm font-semibold"
              >
                {saving ? 'Saving...' : 'Save Event'}
              </button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
