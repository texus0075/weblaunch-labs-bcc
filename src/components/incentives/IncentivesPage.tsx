import React, { useMemo, useState } from 'react';
import { Check, Coins, CurrencyInr, PencilSimple, Plus } from '@phosphor-icons/react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getTodayIsoDate } from '../../lib/domainExpiry';
import { formatDateShort, formatINR } from '../../lib/format';
import { formatFirebaseError } from '../../services/collections';
import {
  approveIncentive,
  markIncentivePaid,
  saveIncentiveRecord,
} from '../../services/operationsService';
import type {
  DealRecord,
  IncentivePaymentRecord,
  IncentiveRecord,
  IncentiveStatus,
} from '../../types/domain';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface IncentivesPageProps {
  incentives: IncentiveRecord[];
  payments: IncentivePaymentRecord[];
  deals: DealRecord[];
}

export function IncentivesPage({ incentives, payments, deals }: IncentivesPageProps) {
  const { profile, isOwner } = useAuth();
  const { pushToast } = useToast();

  const [statusFilter, setStatusFilter] = useState<'all' | IncentiveStatus>('all');
  const [employeeFilter, setEmployeeFilter] = useState('all');

  // Create / Edit Incentive modal (Owner only)
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingIncentive, setEditingIncentive] = useState<IncentiveRecord | null>(null);
  const [selectedDealId, setSelectedDealId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [saving, setSaving] = useState(false);

  // Mark Paid modal (Owner only)
  const [payingTarget, setPayingTarget] = useState<IncentiveRecord | null>(null);
  const [payDate, setPayDate] = useState(getTodayIsoDate());
  const [payMethod, setPayMethod] = useState('UPI');
  const [payNotes, setPayNotes] = useState('');

  const dealsWithoutIncentive = useMemo(() => {
    const linkedDealIds = new Set(incentives.map((i) => i.dealId));
    return deals.filter((d) => !linkedDealIds.has(d.id));
  }, [deals, incentives]);

  const filteredIncentives = useMemo(() => {
    return incentives.filter((i) => {
      if (statusFilter !== 'all' && i.status !== statusFilter) return false;
      if (isOwner && employeeFilter !== 'all' && i.employeeEmail !== employeeFilter) return false;
      return true;
    });
  }, [incentives, statusFilter, employeeFilter, isOwner]);

  const totals = useMemo(() => {
    const earned = incentives.reduce((sum, i) => sum + i.amount, 0);
    const paid = incentives
      .filter((i) => i.status === 'paid')
      .reduce((sum, i) => sum + i.amount, 0);
    const approved = incentives
      .filter((i) => i.status === 'approved')
      .reduce((sum, i) => sum + i.amount, 0);
    const pending = incentives
      .filter((i) => i.status === 'pending')
      .reduce((sum, i) => sum + i.amount, 0);
    return { earned, paid, approved, pending, remaining: earned - paid };
  }, [incentives]);

  const uniqueEmployees = useMemo(() => {
    const map = new Map<string, string>();
    incentives.forEach((i) => map.set(i.employeeEmail, i.employeeName));
    return Array.from(map.entries());
  }, [incentives]);

  const openAddForDeal = () => {
    setEditingIncentive(null);
    setSelectedDealId(dealsWithoutIncentive[0]?.id || '');
    setAmountInput('');
    setNotesInput('');
    setEditModalOpen(true);
  };

  const openEditAmount = (inc: IncentiveRecord) => {
    setEditingIncentive(inc);
    setSelectedDealId(inc.dealId);
    setAmountInput(String(inc.amount));
    setNotesInput(inc.paymentNotes || '');
    setEditModalOpen(true);
  };

  const handleSaveIncentive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const deal =
      deals.find((d) => d.id === (editingIncentive ? editingIncentive.dealId : selectedDealId)) ??
      null;
    if (!editingIncentive && !deal) return;

    setSaving(true);
    try {
      await saveIncentiveRecord(profile, editingIncentive, {
        dealId: editingIncentive?.dealId || deal!.id,
        leadId: editingIncentive?.leadId || deal!.leadId,
        projectId: editingIncentive?.projectId || deal!.projectId,
        employeeUid: editingIncentive?.employeeUid ?? deal?.assignedEmployeeUid ?? null,
        employeeEmail: editingIncentive?.employeeEmail || deal!.assignedEmployeeEmail,
        employeeName: editingIncentive?.employeeName || deal!.assignedEmployeeName,
        clientName: editingIncentive?.clientName || deal!.contactPerson || deal!.businessName,
        businessName: editingIncentive?.businessName || deal!.businessName,
        packageId: editingIncentive?.packageId || deal!.packageId,
        packageName: editingIncentive?.packageName || deal!.packageName,
        dealDate: editingIncentive?.dealDate || deal!.dealDate,
        amount: Number(amountInput) || 0,
        paymentNotes: notesInput,
      });
      pushToast({
        title: editingIncentive ? 'Incentive updated' : 'Incentive assigned',
        tone: 'success',
      });
      setEditModalOpen(false);
    } catch (err) {
      pushToast({ title: 'Save failed', description: formatFirebaseError(err), tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (inc: IncentiveRecord) => {
    if (!profile) return;
    try {
      await approveIncentive(profile, inc);
      pushToast({ title: 'Incentive approved', description: inc.employeeName, tone: 'success' });
    } catch (err) {
      pushToast({ title: 'Failed', description: formatFirebaseError(err), tone: 'error' });
    }
  };

  const handleMarkPaid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !payingTarget) return;
    setSaving(true);
    try {
      await markIncentivePaid(profile, payingTarget, {
        paymentDate: payDate,
        paymentMethod: payMethod,
        paymentNotes: payNotes,
      });
      pushToast({
        title: 'Incentive marked paid',
        description: `${formatINR(payingTarget.amount)} paid to ${payingTarget.employeeName}`,
        tone: 'success',
      });
      setPayingTarget(null);
    } catch (err) {
      pushToast({ title: 'Failed', description: formatFirebaseError(err), tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">
            {isOwner ? 'Employee Incentive Management' : 'My Incentives & Payments'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {isOwner
              ? 'Manually assign, approve, and mark employee deal incentives as paid.'
              : 'Track your earned incentives from closed deals, paid payouts, and remaining balance.'}
          </p>
        </div>
        {isOwner && dealsWithoutIncentive.length > 0 && (
          <button
            type="button"
            onClick={openAddForDeal}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white px-4 py-2 text-sm font-semibold"
          >
            <Plus size={18} weight="bold" aria-hidden="true" />
            Add Deal Incentive
          </button>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="wll-surface rounded-2xl p-4 space-y-1">
          <p className="text-xs text-slate-500">Total Earned</p>
          <p className="text-2xl font-bold font-mono">{formatINR(totals.earned)}</p>
        </div>
        <div className="wll-surface rounded-2xl p-4 space-y-1">
          <p className="text-xs text-slate-500">Paid</p>
          <p className="text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-400">
            {formatINR(totals.paid)}
          </p>
        </div>
        <div className="wll-surface rounded-2xl p-4 space-y-1">
          <p className="text-xs text-slate-500">Approved (Unpaid)</p>
          <p className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-400">
            {formatINR(totals.approved)}
          </p>
        </div>
        <div className="wll-surface rounded-2xl p-4 space-y-1">
          <p className="text-xs text-slate-500">Total Remaining</p>
          <p className="text-2xl font-bold font-mono text-orange-700 dark:text-orange-400">
            {formatINR(totals.remaining)}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter incentives by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | IncentiveStatus)}
          className="wll-input text-xs w-44"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="paid">Paid</option>
        </select>

        {isOwner && (
          <select
            aria-label="Filter incentives by employee"
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="wll-input text-xs w-48"
          >
            <option value="all">All Employees</option>
            {uniqueEmployees.map(([email, name]) => (
              <option key={email} value={email}>{name}</option>
            ))}
          </select>
        )}
      </div>

      {filteredIncentives.length === 0 ? (
        <EmptyState
          icon={<Coins size={24} aria-hidden="true" />}
          title="No incentives recorded yet"
          description={
            isOwner
              ? 'Assign an incentive on any closed deal using Add Deal Incentive.'
              : 'Incentives assigned by the owner for your closed deals will appear here.'
          }
        />
      ) : (
        <div className="wll-surface rounded-2xl overflow-hidden">
          <div className="wll-table-region" tabIndex={0} role="region" aria-label="Incentives table">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="wll-subtle border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Employee</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Client / Business</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Package</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Deal Date</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Incentive Amount</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Payment Details</th>
                  {isOwner && <th scope="col" className="px-4 py-3 font-semibold text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredIncentives.map((inc) => (
                  <tr key={inc.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-semibold">{inc.employeeName}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{inc.businessName}</p>
                      <p className="text-slate-500">{inc.clientName}</p>
                    </td>
                    <td className="px-4 py-3">{inc.packageName}</td>
                    <td className="px-4 py-3 font-mono whitespace-nowrap">
                      {formatDateShort(inc.dealDate)}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-sm">
                      {formatINR(inc.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={
                          inc.status === 'paid'
                            ? 'Paid'
                            : inc.status === 'approved'
                            ? 'Approved'
                            : 'Pending'
                        }
                        color={
                          inc.status === 'paid'
                            ? 'emerald'
                            : inc.status === 'approved'
                            ? 'blue'
                            : 'orange'
                        }
                      />
                    </td>
                    <td className="px-4 py-3">
                      {inc.paymentDate ? (
                        <div>
                          <p className="font-mono font-medium">
                            {formatDateShort(inc.paymentDate)}
                            {inc.paymentMethod ? ` · ${inc.paymentMethod}` : ''}
                          </p>
                          {inc.paymentNotes && (
                            <p className="text-slate-500">{inc.paymentNotes}</p>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">{inc.paymentNotes || '—'}</span>
                      )}
                    </td>
                    {isOwner && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {inc.status !== 'paid' && (
                            <button
                              type="button"
                              onClick={() => openEditAmount(inc)}
                              title="Edit incentive amount"
                              className="rounded-lg border border-slate-300 dark:border-slate-700 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <PencilSimple size={14} aria-hidden="true" />
                            </button>
                          )}
                          {inc.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => handleApprove(inc)}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-700 text-white px-2.5 py-1 font-semibold"
                            >
                              <Check size={13} aria-hidden="true" />
                              Approve
                            </button>
                          )}
                          {inc.status !== 'paid' && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayingTarget(inc);
                                setPayDate(getTodayIsoDate());
                                setPayMethod('UPI');
                                setPayNotes(inc.paymentNotes || '');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 text-white px-2.5 py-1 font-semibold"
                            >
                              <CurrencyInr size={13} aria-hidden="true" />
                              Mark Paid
                            </button>
                          )}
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

      {payments.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-bold">Payment History Ledger ({payments.length})</h3>
          <div className="wll-surface rounded-2xl overflow-hidden">
            <div className="wll-table-region" tabIndex={0} role="region" aria-label="Incentive payments history">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="wll-subtle border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-semibold">Payment Date</th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">Employee</th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">Amount Paid</th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">Method</th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {payments.map((pay) => (
                    <tr key={pay.id}>
                      <td className="px-4 py-2.5 font-mono">{formatDateShort(pay.paymentDate)}</td>
                      <td className="px-4 py-2.5 font-medium">{pay.employeeName}</td>
                      <td className="px-4 py-2.5 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {formatINR(pay.amountPaid)}
                      </td>
                      <td className="px-4 py-2.5">{pay.paymentMethod || '—'}</td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{pay.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Owner Add/Edit Incentive Modal */}
      <Modal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title={editingIncentive ? 'Edit Incentive Amount' : 'Assign Deal Incentive'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveIncentive} className="space-y-4">
          {!editingIncentive && (
            <div className="space-y-1">
              <label htmlFor="inc-deal" className="block text-xs font-semibold">Select Deal</label>
              <select
                id="inc-deal"
                required
                value={selectedDealId}
                onChange={(e) => setSelectedDealId(e.target.value)}
                className="wll-input"
              >
                {dealsWithoutIncentive.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.businessName} — {d.assignedEmployeeName} ({d.packageName})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="inc-amount" className="block text-xs font-semibold">
              Incentive Amount (₹) <span className="text-red-600">*</span>
            </label>
            <input
              id="inc-amount"
              type="number"
              min={0}
              required
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="wll-input font-mono"
              placeholder="e.g. 500"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="inc-notes" className="block text-xs font-semibold">Notes</label>
            <textarea
              id="inc-notes"
              rows={2}
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              className="wll-input"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditModalOpen(false)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-700 text-white px-4 py-2 text-sm font-semibold"
            >
              {saving ? 'Saving...' : 'Save Incentive'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Mark Paid Modal */}
      <Modal
        open={Boolean(payingTarget)}
        onClose={() => setPayingTarget(null)}
        title={`Record Incentive Payment: ${payingTarget?.employeeName || ''}`}
        subtitle={
          payingTarget
            ? `${payingTarget.businessName} · ${formatINR(payingTarget.amount)}`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleMarkPaid} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="pay-date" className="block text-xs font-semibold">Payment Date</label>
              <input
                id="pay-date"
                type="date"
                required
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="wll-input font-mono"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="pay-method" className="block text-xs font-semibold">Payment Method</label>
              <input
                id="pay-method"
                type="text"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="wll-input"
                placeholder="UPI / Bank Transfer / Cash"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="pay-notes" className="block text-xs font-semibold">Payment Notes / Reference</label>
            <textarea
              id="pay-notes"
              rows={2}
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              className="wll-input"
              placeholder="UPI ref or payout note"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPayingTarget(null)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 text-sm font-semibold"
            >
              {saving ? 'Recording...' : 'Confirm Payment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
