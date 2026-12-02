import React, { useEffect, useState } from 'react';
import { DownloadSimple, FloppyDisk, Plus, Trash } from '@phosphor-icons/react';
import { useAuth } from '../../context/AuthContext';
import { useTheme, type ColorSchemePreference } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import type { CrmDataState } from '../../hooks/useCrmData';
import { formatFirebaseError } from '../../services/collections';
import {
  saveBusinessSettings,
  saveIncentiveRules,
  saveWebsitePackage,
} from '../../services/operationsService';
import type {
  BusinessSettings,
  IncentiveRuleConfig,
  StatusColorToken,
  WebsitePackage,
} from '../../types/domain';

interface SettingsPageProps {
  crm: CrmDataState;
}

const COLOR_OPTIONS: StatusColorToken[] = [
  'slate',
  'blue',
  'red',
  'orange',
  'green',
  'emerald',
  'amber',
  'teal',
  'cyan',
  'rose',
];

export function SettingsPage({ crm }: SettingsPageProps) {
  const { profile } = useAuth();
  const { preference, setPreference } = useTheme();
  const { pushToast } = useToast();

  const [settings, setSettings] = useState<BusinessSettings>(crm.settings);
  const [reminderInput, setReminderInput] = useState(
    crm.settings.domainReminderDays.join(', ')
  );
  const [packages, setPackages] = useState<WebsitePackage[]>(crm.packages);
  const [rules, setRules] = useState<IncentiveRuleConfig>(crm.incentiveRules);
  const [newChecklistItem, setNewChecklistItem] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSettings(crm.settings);
    setReminderInput(crm.settings.domainReminderDays.join(', '));
  }, [crm.settings]);

  useEffect(() => {
    setPackages(crm.packages);
  }, [crm.packages]);

  useEffect(() => {
    setRules(crm.incentiveRules);
  }, [crm.incentiveRules]);

  const handleSaveGeneralAndChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const parsedDays = reminderInput
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 0 && n <= 365);

    setSaving(true);
    try {
      await saveBusinessSettings(profile, {
        ...settings,
        domainReminderDays: parsedDays.length > 0 ? parsedDays : [90, 60, 30, 15, 7, 0],
      });
      pushToast({ title: 'Workspace settings saved', tone: 'success' });
    } catch (err) {
      pushToast({ title: 'Save failed', description: formatFirebaseError(err), tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleSavePackage = async (pkg: WebsitePackage) => {
    if (!profile) return;
    try {
      await saveWebsitePackage(profile, pkg);
      pushToast({ title: 'Package updated', description: pkg.name, tone: 'success' });
    } catch (err) {
      pushToast({ title: 'Failed', description: formatFirebaseError(err), tone: 'error' });
    }
  };

  const handleSaveIncentiveRules = async () => {
    if (!profile) return;
    try {
      await saveIncentiveRules(profile, rules);
      pushToast({ title: 'Incentive rules saved', tone: 'success' });
    } catch (err) {
      pushToast({ title: 'Failed', description: formatFirebaseError(err), tone: 'error' });
    }
  };

  const exportBackupJson = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      business: settings.businessName,
      settings,
      packages,
      staff: crm.invites,
      leads: crm.leads,
      callLogs: crm.callLogs,
      followUps: crm.followUps,
      deals: crm.deals,
      projects: crm.projects,
      domains: crm.domains,
      calendarEvents: crm.calendarEvents,
      incentives: crm.incentives,
      incentivePayments: crm.incentivePayments,
      imports: crm.imports,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `weblaunch-labs-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ title: 'Backup downloaded', tone: 'success' });
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Owner Settings &amp; Controls</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Configure WebLaunch Labs details, website plans, lead &amp; project statuses, delivery checklists, domain reminders, and backups.
          </p>
        </div>
        <button
          type="button"
          onClick={exportBackupJson}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <DownloadSimple size={16} aria-hidden="true" />
          Download Full Backup (JSON)
        </button>
      </div>

      {/* Appearance Theme */}
      <section className="wll-surface rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-bold">Display Theme</h3>
        <div className="flex flex-wrap gap-2">
          {(['system', 'light', 'dark'] as ColorSchemePreference[]).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setPreference(opt)}
              className={`rounded-lg px-4 py-2 text-xs font-semibold capitalize border ${
                preference === opt
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              {opt === 'system' ? 'System Default' : opt}
            </button>
          ))}
        </div>
      </section>

      {/* General Business, Statuses, Checklist & Reminders */}
      <form onSubmit={handleSaveGeneralAndChecklist} className="space-y-6">
        <section className="wll-surface rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold">Business Profile, Follow-Up, Calendar &amp; Domain Reminders</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label htmlFor="set-biz-name" className="block text-xs font-semibold">Business Name</label>
              <input
                id="set-biz-name"
                type="text"
                value={settings.businessName}
                onChange={(e) => setSettings((s) => ({ ...s, businessName: e.target.value }))}
                className="wll-input"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="set-biz-web" className="block text-xs font-semibold">Business Website</label>
              <input
                id="set-biz-web"
                type="url"
                value={settings.businessWebsite}
                onChange={(e) => setSettings((s) => ({ ...s, businessWebsite: e.target.value }))}
                className="wll-input"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="set-fu-time" className="block text-xs font-semibold">Default Follow-Up Time</label>
              <input
                id="set-fu-time"
                type="time"
                value={settings.defaultFollowUpTime}
                onChange={(e) => setSettings((s) => ({ ...s, defaultFollowUpTime: e.target.value }))}
                className="wll-input font-mono"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="set-cal-view" className="block text-xs font-semibold">Default Calendar View</label>
              <select
                id="set-cal-view"
                value={settings.calendarDefaultView}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    calendarDefaultView: e.target.value as BusinessSettings['calendarDefaultView'],
                  }))
                }
                className="wll-input"
              >
                <option value="month">Monthly</option>
                <option value="week">Weekly</option>
                <option value="day">Daily</option>
                <option value="upcoming">Upcoming</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="set-dom-days" className="block text-xs font-semibold">
              Domain Expiry Reminder Days (comma-separated)
            </label>
            <input
              id="set-dom-days"
              type="text"
              value={reminderInput}
              onChange={(e) => setReminderInput(e.target.value)}
              className="wll-input font-mono"
              placeholder="90, 60, 30, 15, 7, 0"
            />
          </div>
        </section>

        {/* Lead Status Labels & Colors */}
        <section className="wll-surface rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold">Lead Status Labels &amp; Colors</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {settings.leadStatuses.map((st, idx) => (
              <div key={st.key} className="rounded-xl wll-subtle p-3 space-y-2">
                <p className="text-[11px] font-mono text-slate-500">Key: {st.key}</p>
                <input
                  type="text"
                  aria-label={`Label for ${st.key}`}
                  value={st.label}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      leadStatuses: s.leadStatuses.map((item, i) =>
                        i === idx ? { ...item, label: e.target.value } : item
                      ),
                    }))
                  }
                  className="wll-input text-xs"
                />
                <select
                  aria-label={`Color for ${st.key}`}
                  value={st.color}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      leadStatuses: s.leadStatuses.map((item, i) =>
                        i === idx ? { ...item, color: e.target.value as StatusColorToken } : item
                      ),
                    }))
                  }
                  className="wll-input text-xs capitalize"
                >
                  {COLOR_OPTIONS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </section>

        {/* Default Delivery Checklist Template */}
        <section className="wll-surface rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold">Default Website Delivery Checklist Template</h3>
          <div className="space-y-2">
            {settings.defaultChecklistItems.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="font-mono text-xs text-slate-400 w-6">{idx + 1}.</span>
                <input
                  type="text"
                  value={item}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      defaultChecklistItems: s.defaultChecklistItems.map((val, i) =>
                        i === idx ? e.target.value : val
                      ),
                    }))
                  }
                  className="wll-input text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      defaultChecklistItems: s.defaultChecklistItems.filter((_, i) => i !== idx),
                    }))
                  }
                  aria-label={`Delete checklist item ${idx + 1}`}
                  className="rounded-lg p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/60"
                >
                  <Trash size={15} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2 pt-2">
            <input
              type="text"
              value={newChecklistItem}
              onChange={(e) => setNewChecklistItem(e.target.value)}
              placeholder="Add new default checklist step..."
              className="wll-input text-xs"
            />
            <button
              type="button"
              onClick={() => {
                if (!newChecklistItem.trim()) return;
                setSettings((s) => ({
                  ...s,
                  defaultChecklistItems: [...s.defaultChecklistItems, newChecklistItem.trim()],
                }));
                setNewChecklistItem('');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold"
            >
              <Plus size={14} aria-hidden="true" />
              Add Step
            </button>
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white px-5 py-2.5 text-sm font-semibold"
          >
            <FloppyDisk size={17} aria-hidden="true" />
            {saving ? 'Saving...' : 'Save Workspace Settings'}
          </button>
        </div>
      </form>

      {/* Website Packages Editor */}
      <section className="wll-surface rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-bold">Website Packages (₹3,000 / ₹5,000 / ₹8,000 / ₹12,000)</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {packages.map((pkg, idx) => (
            <div key={pkg.id} className="rounded-xl wll-subtle p-4 space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2 space-y-1">
                  <label className="block text-[11px] font-semibold">Package Name</label>
                  <input
                    type="text"
                    value={pkg.name}
                    onChange={(e) =>
                      setPackages((arr) =>
                        arr.map((p, i) => (i === idx ? { ...p, name: e.target.value } : p))
                      )
                    }
                    className="wll-input text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold">Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={pkg.price}
                    onChange={(e) =>
                      setPackages((arr) =>
                        arr.map((p, i) =>
                          i === idx ? { ...p, price: Number(e.target.value) || 0 } : p
                        )
                      )
                    }
                    className="wll-input font-mono text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold">Description</label>
                <textarea
                  rows={2}
                  value={pkg.description}
                  onChange={(e) =>
                    setPackages((arr) =>
                      arr.map((p, i) => (i === idx ? { ...p, description: e.target.value } : p))
                    )
                  }
                  className="wll-input text-xs"
                />
              </div>

              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={pkg.isActive}
                    onChange={(e) =>
                      setPackages((arr) =>
                        arr.map((p, i) => (i === idx ? { ...p, isActive: e.target.checked } : p))
                      )
                    }
                  />
                  Active
                </label>
                <button
                  type="button"
                  onClick={() => handleSavePackage(pkg)}
                  className="rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3 py-1.5 text-xs font-semibold"
                >
                  Save Package
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Owner-Only Incentive Guidance */}
      <section className="wll-surface rounded-2xl p-5 space-y-4">
        <div>
          <h3 className="text-sm font-bold">Owner Incentive Guidance Rules (Private)</h3>
          <p className="text-xs text-slate-500">
            Optional default incentive suggestions pre-filled for you when closing deals (employees cannot read these rules).
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {packages.map((pkg) => (
            <div key={pkg.id} className="space-y-1">
              <label className="block text-xs font-medium truncate">
                {pkg.name} (₹{pkg.price.toLocaleString('en-IN')})
              </label>
              <input
                type="number"
                min={0}
                value={rules.packageDefaults[pkg.id] ?? 0}
                onChange={(e) =>
                  setRules((r) => ({
                    ...r,
                    packageDefaults: {
                      ...r.packageDefaults,
                      [pkg.id]: Number(e.target.value) || 0,
                    },
                  }))
                }
                className="wll-input font-mono text-xs"
              />
            </div>
          ))}
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleSaveIncentiveRules}
            className="rounded-lg bg-blue-700 text-white px-4 py-2 text-xs font-semibold"
          >
            Save Incentive Rules
          </button>
        </div>
      </section>
    </div>
  );
}
