import React, { useEffect, useState } from 'react';
import { SPECIFIC_LEAD_CATEGORIES, normalizeBusinessCategory } from '../../lib/categories';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { createManualLead, updateLeadDetails, type LeadFormInput } from '../../services/leadsService';
import { formatFirebaseError } from '../../services/collections';
import type {
  LeadRecord,
  LeadStatusKey,
  StaffDirectoryItem,
  StatusConfigItem,
  WebsitePackage,
} from '../../types/domain';
import { Modal } from '../ui/Modal';

interface LeadFormModalProps {
  open: boolean;
  onClose: () => void;
  existingLead: LeadRecord | null;
  staffDirectory: StaffDirectoryItem[];
  leadStatuses: StatusConfigItem[];
  packages: WebsitePackage[];
}

export function LeadFormModal({
  open,
  onClose,
  existingLead,
  staffDirectory,
  leadStatuses,
  packages,
}: LeadFormModalProps) {
  const { profile, isOwner } = useAuth();
  const { pushToast } = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<LeadFormInput>({
    businessName: '',
    contactName: '',
    mobile: '',
    alternateMobile: '',
    businessCategory: '',
    fullAddress: '',
    city: '',
    gbpInfo: '',
    rating: null,
    reviewCount: null,
    gbpUrl: '',
    websiteUrl: '',
    leadSource: 'Manual Entry',
    assignedEmployeeEmail: null,
    nextFollowUpDate: null,
    nextFollowUpTime: null,
    expectedPackageId: null,
    expectedPackageName: null,
    status: 'new',
    additionalNotes: '',
  });

  useEffect(() => {
    setError(null);
    if (existingLead) {
      setForm({
        businessName: existingLead.businessName,
        contactName: existingLead.contactName,
        mobile: existingLead.mobile,
        alternateMobile: existingLead.alternateMobile,
        businessCategory: normalizeBusinessCategory(existingLead.businessCategory) || 'Other Business',
        fullAddress: existingLead.fullAddress,
        city: existingLead.city,
        gbpInfo: existingLead.gbpInfo,
        rating: existingLead.rating,
        reviewCount: existingLead.reviewCount,
        gbpUrl: existingLead.gbpUrl,
        websiteUrl: existingLead.websiteUrl,
        leadSource: existingLead.leadSource,
        assignedEmployeeEmail: existingLead.assignedEmployeeEmail,
        nextFollowUpDate: existingLead.nextFollowUpDate,
        nextFollowUpTime: existingLead.nextFollowUpTime,
        expectedPackageId: existingLead.expectedPackageId,
        expectedPackageName: existingLead.expectedPackageName,
        status: existingLead.status,
        additionalNotes: existingLead.additionalNotes,
      });
    } else {
      setForm({
        businessName: '',
        contactName: '',
        mobile: '',
        alternateMobile: '',
        businessCategory: '',
        fullAddress: '',
        city: '',
        gbpInfo: '',
        rating: null,
        reviewCount: null,
        gbpUrl: '',
        websiteUrl: '',
        leadSource: 'Manual Entry',
        assignedEmployeeEmail: isOwner ? null : profile?.email ?? null,
        nextFollowUpDate: null,
        nextFollowUpTime: null,
        expectedPackageId: null,
        expectedPackageName: null,
        status: 'new',
        additionalNotes: '',
      });
    }
  }, [existingLead, open, isOwner, profile?.email]);

  const activeStaff = staffDirectory.filter((s) => s.status === 'active');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError(null);

    if (!form.businessName.trim()) {
      setError('Business Name is required.');
      return;
    }
    if (!form.mobile.trim()) {
      setError('Mobile Number is required.');
      return;
    }

    setSaving(true);
    try {
      if (existingLead) {
        await updateLeadDetails(profile, existingLead, form, activeStaff);
        pushToast({ title: 'Lead updated', description: form.businessName, tone: 'success' });
      } else {
        await createManualLead(profile, form, activeStaff);
        pushToast({ title: 'Lead added', description: form.businessName, tone: 'success' });
      }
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
      title={existingLead ? `Edit Lead: ${existingLead.businessName}` : 'Add New Business Lead'}
      subtitle="Duplicate mobile numbers (+91 / formatting variants) are checked automatically."
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-4 py-2.5 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="lead-business-name" className="block text-xs font-semibold">
              Business Name <span className="text-red-600">*</span>
            </label>
            <input
              id="lead-business-name"
              type="text"
              required
              value={form.businessName}
              onChange={(e) => setForm((f) => ({ ...f, businessName: e.target.value }))}
              className="wll-input"
              placeholder="e.g. Sharma Dental Clinic"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lead-contact-name" className="block text-xs font-semibold">
              Owner / Contact Name
            </label>
            <input
              id="lead-contact-name"
              type="text"
              value={form.contactName}
              onChange={(e) => setForm((f) => ({ ...f, contactName: e.target.value }))}
              className="wll-input"
              placeholder="e.g. Rajesh Sharma"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lead-mobile" className="block text-xs font-semibold">
              Mobile Number <span className="text-red-600">*</span>
            </label>
            <input
              id="lead-mobile"
              type="tel"
              required
              inputMode="tel"
              value={form.mobile}
              onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value }))}
              className="wll-input font-mono"
              placeholder="+91 98XXXXXXXX"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lead-alt-mobile" className="block text-xs font-semibold">
              Alternate Mobile Number
            </label>
            <input
              id="lead-alt-mobile"
              type="tel"
              inputMode="tel"
              value={form.alternateMobile}
              onChange={(e) => setForm((f) => ({ ...f, alternateMobile: e.target.value }))}
              className="wll-input font-mono"
              placeholder="Optional secondary number"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lead-category" className="block text-xs font-semibold">
              Business Category
            </label>
            <select
              id="lead-category"
              value={form.businessCategory}
              onChange={(e) => setForm((f) => ({ ...f, businessCategory: e.target.value }))}
              className="wll-input"
            >
              <option value="">Select category</option>
              {SPECIFIC_LEAD_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lead-city" className="block text-xs font-semibold">
              City / Location
            </label>
            <input
              id="lead-city"
              type="text"
              value={form.city}
              onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
              className="wll-input"
              placeholder="e.g. Indore, Bhopal, Jaipur"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="lead-address" className="block text-xs font-semibold">
            Full Address
          </label>
          <textarea
            id="lead-address"
            rows={2}
            value={form.fullAddress}
            onChange={(e) => setForm((f) => ({ ...f, fullAddress: e.target.value }))}
            className="wll-input"
            placeholder="Street, area, landmark, city, pincode"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="lead-rating" className="block text-xs font-semibold">
              Google Rating (0–5)
            </label>
            <input
              id="lead-rating"
              type="number"
              min={0}
              max={5}
              step={0.1}
              value={form.rating ?? ''}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  rating: e.target.value === '' ? null : Number(e.target.value),
                }))
              }
              className="wll-input font-mono"
              placeholder="4.6"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lead-reviews" className="block text-xs font-semibold">
              Review Count
            </label>
            <input
              id="lead-reviews"
              type="number"
              min={0}
              value={form.reviewCount ?? ''}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  reviewCount: e.target.value === '' ? null : Math.round(Number(e.target.value)),
                }))
              }
              className="wll-input font-mono"
              placeholder="128"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lead-source" className="block text-xs font-semibold">
              Lead Source
            </label>
            <input
              id="lead-source"
              type="text"
              value={form.leadSource}
              onChange={(e) => setForm((f) => ({ ...f, leadSource: e.target.value }))}
              className="wll-input"
              placeholder="Google Maps / Excel / Referral"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="lead-gbp-url" className="block text-xs font-semibold">
              Google Business Profile URL
            </label>
            <input
              id="lead-gbp-url"
              type="url"
              value={form.gbpUrl}
              onChange={(e) => setForm((f) => ({ ...f, gbpUrl: e.target.value }))}
              className="wll-input"
              placeholder="https://maps.google.com/..."
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lead-website-url" className="block text-xs font-semibold">
              Existing Website URL (if any)
            </label>
            <input
              id="lead-website-url"
              type="url"
              value={form.websiteUrl}
              onChange={(e) => setForm((f) => ({ ...f, websiteUrl: e.target.value }))}
              className="wll-input"
              placeholder="https://..."
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {!existingLead && (
            <div className="space-y-1.5">
              <label htmlFor="lead-status" className="block text-xs font-semibold">
                Initial Status
              </label>
              <select
                id="lead-status"
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as LeadStatusKey }))}
                className="wll-input"
              >
                {leadStatuses.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {isOwner && (
            <div className="space-y-1.5">
              <label htmlFor="lead-assignee" className="block text-xs font-semibold">
                Assigned Employee
              </label>
              <select
                id="lead-assignee"
                value={form.assignedEmployeeEmail ?? ''}
                onChange={(e) =>
                  setForm((f) => ({ ...f, assignedEmployeeEmail: e.target.value || null }))
                }
                className="wll-input"
              >
                <option value="">Unassigned</option>
                {activeStaff.map((staff) => (
                  <option key={staff.id} value={staff.id}>
                    {staff.name} ({staff.role})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="lead-expected-pkg" className="block text-xs font-semibold">
              Expected Package
            </label>
            <select
              id="lead-expected-pkg"
              value={form.expectedPackageId ?? ''}
              onChange={(e) => {
                const pkg = packages.find((p) => p.id === e.target.value);
                setForm((f) => ({
                  ...f,
                  expectedPackageId: pkg ? pkg.id : null,
                  expectedPackageName: pkg ? `${pkg.name} (₹${pkg.price.toLocaleString('en-IN')})` : null,
                }));
              }}
              className="wll-input"
            >
              <option value="">Not decided yet</option>
              {packages
                .filter((p) => p.isActive)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — ₹{p.price.toLocaleString('en-IN')}
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="lead-followup-date" className="block text-xs font-semibold">
              Next Follow-Up Date
            </label>
            <input
              id="lead-followup-date"
              type="date"
              value={form.nextFollowUpDate ?? ''}
              onChange={(e) =>
                setForm((f) => ({ ...f, nextFollowUpDate: e.target.value || null }))
              }
              className="wll-input font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lead-followup-time" className="block text-xs font-semibold">
              Follow-Up Time
            </label>
            <input
              id="lead-followup-time"
              type="time"
              value={form.nextFollowUpTime ?? ''}
              onChange={(e) =>
                setForm((f) => ({ ...f, nextFollowUpTime: e.target.value || null }))
              }
              className="wll-input font-mono"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="lead-gbp-info" className="block text-xs font-semibold">
            Google Business Profile Details
          </label>
          <input
            id="lead-gbp-info"
            type="text"
            value={form.gbpInfo}
            onChange={(e) => setForm((f) => ({ ...f, gbpInfo: e.target.value }))}
            className="wll-input"
            placeholder="e.g. Verified profile, active photos, no website attached"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="lead-notes" className="block text-xs font-semibold">
            Additional Notes
          </label>
          <textarea
            id="lead-notes"
            rows={2}
            value={form.additionalNotes}
            onChange={(e) => setForm((f) => ({ ...f, additionalNotes: e.target.value }))}
            className="wll-input"
            placeholder="Observations, hours, requirements..."
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white px-5 py-2 text-sm font-semibold"
          >
            {saving ? 'Saving...' : existingLead ? 'Save Changes' : 'Create Lead'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
