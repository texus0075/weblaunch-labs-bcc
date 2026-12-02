import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getTodayIsoDate } from '../../lib/domainExpiry';
import { createDealAndProject } from '../../services/operationsService';
import { formatFirebaseError } from '../../services/collections';
import type {
  BusinessSettings,
  DealPaymentStatus,
  IncentiveRuleConfig,
  LeadRecord,
  StaffDirectoryItem,
  WebsitePackage,
} from '../../types/domain';
import { Modal } from '../ui/Modal';

interface CreateDealModalProps {
  open: boolean;
  lead: LeadRecord | null;
  onClose: () => void;
  packages: WebsitePackage[];
  staffDirectory: StaffDirectoryItem[];
  settings: BusinessSettings;
  incentiveRules: IncentiveRuleConfig;
}

export function CreateDealModal({
  open,
  lead,
  onClose,
  packages,
  staffDirectory,
  settings,
  incentiveRules,
}: CreateDealModalProps) {
  const { profile, isOwner } = useAuth();
  const { pushToast } = useToast();
  const activePackages = packages.filter((p) => p.isActive);
  const activeStaff = staffDirectory.filter((s) => s.status === 'active');

  const [businessName, setBusinessName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [email, setEmail] = useState('');
  const [businessCategory, setBusinessCategory] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [assignedEmployeeEmail, setAssignedEmployeeEmail] = useState('');
  const [dealDate, setDealDate] = useState(getTodayIsoDate());
  const [packageId, setPackageId] = useState('');
  const [agreedPrice, setAgreedPrice] = useState('5000');
  const [paymentStatus, setPaymentStatus] = useState<DealPaymentStatus>('advance_paid');
  const [projectStartDate, setProjectStartDate] = useState(getTodayIsoDate());
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
  const [actualDeliveryDate, setActualDeliveryDate] = useState('');
  const [domainName, setDomainName] = useState('');
  const [domainRegistrar, setDomainRegistrar] = useState('');
  const [domainRegistrationDate, setDomainRegistrationDate] = useState('');
  const [domainExpiryDate, setDomainExpiryDate] = useState('');
  const [hostingInfo, setHostingInfo] = useState('');
  const [projectNotes, setProjectNotes] = useState('');
  const [additionalClientDetails, setAdditionalClientDetails] = useState('');
  const [incentiveAmount, setIncentiveAmount] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const defaultPkg =
      activePackages.find((p) => p.id === lead?.expectedPackageId) || activePackages[0];
    setBusinessName(lead?.businessName || '');
    setContactNumber(lead?.mobile || '');
    setContactPerson(lead?.contactName || '');
    setEmail('');
    setBusinessCategory(lead?.businessCategory || '');
    setBusinessAddress(lead?.fullAddress || '');
    setAssignedEmployeeEmail(
      lead?.assignedEmployeeEmail || profile?.email || activeStaff[0]?.id || ''
    );
    setDealDate(getTodayIsoDate());
    setPackageId(defaultPkg?.id || '');
    setAgreedPrice(String(defaultPkg?.price ?? 5000));
    setPaymentStatus('advance_paid');
    setProjectStartDate(getTodayIsoDate());
    setExpectedDeliveryDate('');
    setActualDeliveryDate('');
    setDomainName('');
    setDomainRegistrar('');
    setDomainRegistrationDate('');
    setDomainExpiryDate('');
    setHostingInfo('');
    setProjectNotes(lead?.callNotes || '');
    setAdditionalClientDetails(lead?.additionalNotes || '');
    if (isOwner && defaultPkg) {
      const ruleDefault = incentiveRules.packageDefaults[defaultPkg.id] ?? 0;
      setIncentiveAmount(ruleDefault > 0 ? String(ruleDefault) : '');
    } else {
      setIncentiveAmount('');
    }
  }, [open, lead, profile?.email, isOwner]);

  const handlePackageChange = (newPkgId: string) => {
    setPackageId(newPkgId);
    const pkg = packages.find((p) => p.id === newPkgId);
    if (pkg) {
      setAgreedPrice(String(pkg.price));
      if (isOwner) {
        const ruleDefault = incentiveRules.packageDefaults[pkg.id] ?? 0;
        if (ruleDefault > 0) setIncentiveAmount(String(ruleDefault));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError(null);
    if (!businessName.trim() || !contactNumber.trim() || !packageId) {
      setError('Business Name, Contact Number, and Website Package are required.');
      return;
    }

    setSaving(true);
    try {
      await createDealAndProject(
        profile,
        lead,
        {
          businessName,
          contactNumber,
          contactPerson,
          email,
          businessCategory,
          businessAddress,
          assignedEmployeeEmail: assignedEmployeeEmail || profile.email,
          dealDate,
          packageId,
          agreedPrice: Number(agreedPrice) || 0,
          paymentStatus,
          projectStartDate: projectStartDate || null,
          expectedDeliveryDate: expectedDeliveryDate || null,
          actualDeliveryDate: actualDeliveryDate || null,
          domainName,
          domainRegistrar,
          domainRegistrationDate: domainRegistrationDate || null,
          domainExpiryDate: domainExpiryDate || null,
          hostingInfo,
          projectNotes,
          additionalClientDetails,
          initialIncentiveAmount: isOwner && incentiveAmount ? Number(incentiveAmount) : undefined,
        },
        packages,
        activeStaff,
        settings.defaultChecklistItems,
        settings.domainReminderDays
      );

      pushToast({
        title: 'Deal & Client Project created',
        description: `${businessName} is now live in Client Projects.`,
        tone: 'success',
      });
      onClose();
    } catch (err) {
      setError(formatFirebaseError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={lead ? `Confirm Deal: ${lead.businessName}` : 'Record New Client Deal'}
      subtitle="Creates the Deal, Client record, Website Project checklist, and Domain entry together."
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-4 py-2.5 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label htmlFor="deal-biz" className="block text-xs font-semibold">
              Business Name <span className="text-red-600">*</span>
            </label>
            <input
              id="deal-biz"
              type="text"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="wll-input"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="deal-phone" className="block text-xs font-semibold">
              Contact Number <span className="text-red-600">*</span>
            </label>
            <input
              id="deal-phone"
              type="tel"
              required
              value={contactNumber}
              onChange={(e) => setContactNumber(e.target.value)}
              className="wll-input font-mono"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="deal-person" className="block text-xs font-semibold">Contact Person</label>
            <input
              id="deal-person"
              type="text"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              className="wll-input"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="deal-email" className="block text-xs font-semibold">Client Email (if available)</label>
            <input
              id="deal-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="wll-input"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="deal-addr" className="block text-xs font-semibold">Business Address</label>
          <input
            id="deal-addr"
            type="text"
            value={businessAddress}
            onChange={(e) => setBusinessAddress(e.target.value)}
            className="wll-input"
          />
        </div>

        {/* Package & Pricing */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-xl wll-subtle p-3.5">
          <div className="sm:col-span-2 space-y-1">
            <label htmlFor="deal-pkg" className="block text-xs font-semibold">
              Website Package <span className="text-red-600">*</span>
            </label>
            <select
              id="deal-pkg"
              value={packageId}
              onChange={(e) => handlePackageChange(e.target.value)}
              className="wll-input"
            >
              {packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — ₹{p.price.toLocaleString('en-IN')}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="deal-price" className="block text-xs font-semibold">
              Agreed Price (₹)
            </label>
            <input
              id="deal-price"
              type="number"
              min={0}
              required
              value={agreedPrice}
              onChange={(e) => setAgreedPrice(e.target.value)}
              className="wll-input font-mono"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="deal-pay-status" className="block text-xs font-semibold">
              Client Payment Status
            </label>
            <select
              id="deal-pay-status"
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value as DealPaymentStatus)}
              className="wll-input"
            >
              <option value="unpaid">Unpaid</option>
              <option value="advance_paid">Advance Paid</option>
              <option value="partially_paid">Partially Paid</option>
              <option value="fully_paid">Fully Paid</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label htmlFor="deal-date" className="block text-xs font-semibold">Deal Date</label>
            <input
              id="deal-date"
              type="date"
              required
              value={dealDate}
              onChange={(e) => setDealDate(e.target.value)}
              className="wll-input font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="deal-start" className="block text-xs font-semibold">Project Start</label>
            <input
              id="deal-start"
              type="date"
              value={projectStartDate}
              onChange={(e) => setProjectStartDate(e.target.value)}
              className="wll-input font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="deal-exp" className="block text-xs font-semibold">Expected Delivery</label>
            <input
              id="deal-exp"
              type="date"
              value={expectedDeliveryDate}
              onChange={(e) => setExpectedDeliveryDate(e.target.value)}
              className="wll-input font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="deal-act" className="block text-xs font-semibold">Actual Delivery</label>
            <input
              id="deal-act"
              type="date"
              value={actualDeliveryDate}
              onChange={(e) => setActualDeliveryDate(e.target.value)}
              className="wll-input font-mono text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label htmlFor="deal-emp" className="block text-xs font-semibold">Assigned Employee</label>
            <select
              id="deal-emp"
              value={assignedEmployeeEmail}
              onChange={(e) => setAssignedEmployeeEmail(e.target.value)}
              disabled={!isOwner}
              className="wll-input disabled:opacity-70"
            >
              {activeStaff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.role})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="deal-hosting" className="block text-xs font-semibold">
              Hosting Setup Details (no cost fields)
            </label>
            <input
              id="deal-hosting"
              type="text"
              value={hostingInfo}
              onChange={(e) => setHostingInfo(e.target.value)}
              className="wll-input"
              placeholder="e.g. Firebase Hosting / Vercel / Client cPanel"
            />
          </div>
        </div>

        {/* Domain Details */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
          <div className="space-y-1">
            <label htmlFor="deal-dom-name" className="block text-xs font-semibold">Domain Name</label>
            <input
              id="deal-dom-name"
              type="text"
              value={domainName}
              onChange={(e) => setDomainName(e.target.value)}
              className="wll-input text-xs"
              placeholder="example.in"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="deal-dom-reg" className="block text-xs font-semibold">Registrar</label>
            <input
              id="deal-dom-reg"
              type="text"
              value={domainRegistrar}
              onChange={(e) => setDomainRegistrar(e.target.value)}
              className="wll-input text-xs"
              placeholder="GoDaddy / Namecheap"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="deal-dom-regdate" className="block text-xs font-semibold">Registration Date</label>
            <input
              id="deal-dom-regdate"
              type="date"
              value={domainRegistrationDate}
              onChange={(e) => setDomainRegistrationDate(e.target.value)}
              className="wll-input font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="deal-dom-exp" className="block text-xs font-semibold">Domain Expiry</label>
            <input
              id="deal-dom-exp"
              type="date"
              value={domainExpiryDate}
              onChange={(e) => setDomainExpiryDate(e.target.value)}
              className="wll-input font-mono text-xs"
            />
          </div>
        </div>

        {isOwner && (
          <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                Employee Incentive (Owner Only)
              </p>
              <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                Leave empty or enter a custom amount. You can always set or adjust this later in Incentives.
              </p>
            </div>
            <div>
              <label htmlFor="deal-incentive" className="visually-hidden">Incentive amount in rupees</label>
              <input
                id="deal-incentive"
                type="number"
                min={0}
                value={incentiveAmount}
                onChange={(e) => setIncentiveAmount(e.target.value)}
                className="wll-input font-mono"
                placeholder="₹ Incentive amount (optional)"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label htmlFor="deal-notes" className="block text-xs font-semibold">Project Notes / Requirements</label>
            <textarea
              id="deal-notes"
              rows={2}
              value={projectNotes}
              onChange={(e) => setProjectNotes(e.target.value)}
              className="wll-input"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="deal-extra" className="block text-xs font-semibold">Additional Client Details</label>
            <textarea
              id="deal-extra"
              rows={2}
              value={additionalClientDetails}
              onChange={(e) => setAdditionalClientDetails(e.target.value)}
              className="wll-input"
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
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
            className="rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white px-5 py-2 text-sm font-semibold"
          >
            {saving ? 'Creating Deal & Project...' : 'Confirm Deal'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
