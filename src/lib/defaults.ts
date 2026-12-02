import type {
  BusinessSettings,
  ChecklistItem,
  IncentiveRuleConfig,
  LeadStatusKey,
  ProjectStatusConfig,
  StaffPermissions,
  StatusColorToken,
  StatusConfigItem,
  WebsitePackage,
} from '../types/domain';

export const DEFAULT_EMPLOYEE_PERMISSIONS: StaffPermissions = {
  canViewAllLeads: false,
  canEditAllAssignedProjects: true,
  canBulkAssign: false,
  canImportLeads: false,
  canManageEvents: true,
  canEditIncentives: false,
};

export const OWNER_PERMISSIONS: StaffPermissions = {
  canViewAllLeads: true,
  canEditAllAssignedProjects: true,
  canBulkAssign: true,
  canImportLeads: true,
  canManageEvents: true,
  canEditIncentives: true,
};

export const DEFAULT_LEAD_STATUSES: StatusConfigItem[] = [
  { key: 'new', label: 'New', color: 'slate' },
  { key: 'contacted', label: 'Contacted', color: 'blue' },
  { key: 'not_interested', label: 'Not Interested', color: 'red' },
  { key: 'pending', label: 'Pending', color: 'orange' },
  { key: 'deal', label: 'Deal', color: 'green' },
  { key: 'completed', label: 'Completed', color: 'emerald' },
];

export const DEFAULT_PROJECT_STATUSES: ProjectStatusConfig[] = [
  { key: 'deal_confirmed', label: 'Deal Confirmed', color: 'blue' },
  { key: 'info_awaited', label: 'Information Awaited', color: 'amber' },
  { key: 'design', label: 'Design', color: 'cyan' },
  { key: 'development', label: 'Development', color: 'teal' },
  { key: 'review', label: 'Review', color: 'orange' },
  { key: 'deployment', label: 'Deployment', color: 'blue' },
  { key: 'completed', label: 'Completed', color: 'emerald' },
  { key: 'on_hold', label: 'On Hold', color: 'red' },
];

export const DEFAULT_CHECKLIST_ITEMS: string[] = [
  'Client requirements received',
  'Business details received',
  'Images received',
  'Logo received',
  'Design completed',
  'Website development completed',
  'Mobile responsiveness checked',
  'Buttons and links tested',
  'WhatsApp integration tested',
  'Google Maps integration tested, if applicable',
  'Domain connected',
  'SSL checked',
  'Website deployed',
  'Client review completed',
  'Final delivery completed',
];

export function buildChecklistFromTemplate(items: string[] = DEFAULT_CHECKLIST_ITEMS): ChecklistItem[] {
  return items.map((label, idx) => ({
    id: `chk_${idx + 1}`,
    label,
    completed: false,
    completedAt: null,
    completedByEmail: null,
  }));
}

export const DEFAULT_WEBSITE_PACKAGES: WebsitePackage[] = [
  {
    id: 'pkg_3000',
    name: 'Starter Presence Website',
    price: 3000,
    description: 'Clean single-page business site with mobile design, WhatsApp button, and Google Maps link.',
    features: ['Mobile-responsive single page', 'WhatsApp & Call CTA', 'Google Maps embed', 'Basic SEO setup'],
    isActive: true,
    sortOrder: 1,
    updatedAt: new Date(0).toISOString(),
  },
  {
    id: 'pkg_5000',
    name: 'Standard Business Website',
    price: 5000,
    description: 'Multi-section local business website with service showcase, gallery, and lead contact form.',
    features: ['Up to 5 sections/pages', 'Service catalog & gallery', 'Contact & inquiry form', 'Domain & SSL setup'],
    isActive: true,
    sortOrder: 2,
    updatedAt: new Date(0).toISOString(),
  },
  {
    id: 'pkg_8000',
    name: 'Growth Professional Website',
    price: 8000,
    description: 'High-conversion business website with custom branding, product showcase, and speed optimization.',
    features: ['Custom multi-page layout', 'Catalog / portfolio pages', 'On-page local SEO', 'WhatsApp & Maps integration'],
    isActive: true,
    sortOrder: 3,
    updatedAt: new Date(0).toISOString(),
  },
  {
    id: 'pkg_12000',
    name: 'Custom Signature Website',
    price: 12000,
    description: 'Full bespoke website build with custom interactive flows, booking/inquiry setup, and launch support.',
    features: ['Tailored design system', 'Dynamic inquiry/booking flows', 'Priority launch QA', 'Post-launch handover support'],
    isActive: true,
    sortOrder: 4,
    updatedAt: new Date(0).toISOString(),
  },
];

export const DEFAULT_BUSINESS_SETTINGS: BusinessSettings = {
  businessName: 'WebLaunch Labs',
  businessWebsite: 'https://weblaunchlabs.com/',
  domainReminderDays: [90, 60, 30, 15, 7, 0],
  defaultFollowUpTime: '11:00',
  calendarDefaultView: 'month',
  allowEmployeeCrossLeadView: false,
  allowEmployeeCalendarManage: true,
  allowEmployeeProjectUpdates: true,
  leadStatuses: DEFAULT_LEAD_STATUSES,
  projectStatuses: DEFAULT_PROJECT_STATUSES,
  defaultChecklistItems: DEFAULT_CHECKLIST_ITEMS,
  updatedAt: new Date(0).toISOString(),
  updatedByEmail: '',
};

export const DEFAULT_INCENTIVE_RULES: IncentiveRuleConfig = {
  packageDefaults: {
    pkg_3000: 0,
    pkg_5000: 0,
    pkg_8000: 0,
    pkg_12000: 0,
  },
  notes: 'Owner sets or adjusts incentive amounts manually per closed deal.',
  updatedAt: new Date(0).toISOString(),
};

export const STATUS_COLOR_STYLES: Record<
  StatusColorToken,
  {
    badge: string;
    dot: string;
    rowTint: string;
    hex: string;
  }
> = {
  slate: {
    badge: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800/80 dark:text-slate-200 dark:border-slate-700',
    dot: 'bg-slate-500',
    rowTint: 'border-l-slate-400',
    hex: '#64748b',
  },
  blue: {
    badge: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70',
    dot: 'bg-blue-600',
    rowTint: 'border-l-blue-500',
    hex: '#2563eb',
  },
  red: {
    badge: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/70',
    dot: 'bg-red-600',
    rowTint: 'border-l-red-500',
    hex: '#dc2626',
  },
  orange: {
    badge: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/70',
    dot: 'bg-orange-500',
    rowTint: 'border-l-orange-500',
    hex: '#ea580c',
  },
  green: {
    badge: 'bg-green-50 text-green-700 border-green-200 dark:bg-green-950/60 dark:text-green-300 dark:border-green-800/70',
    dot: 'bg-green-600',
    rowTint: 'border-l-green-500',
    hex: '#16a34a',
  },
  emerald: {
    badge: 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/80 dark:text-emerald-200 dark:border-emerald-700',
    dot: 'bg-emerald-700',
    rowTint: 'border-l-emerald-700',
    hex: '#047857',
  },
  amber: {
    badge: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
    dot: 'bg-amber-500',
    rowTint: 'border-l-amber-500',
    hex: '#d97706',
  },
  teal: {
    badge: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70',
    dot: 'bg-teal-600',
    rowTint: 'border-l-teal-500',
    hex: '#0d9488',
  },
  cyan: {
    badge: 'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800/70',
    dot: 'bg-cyan-600',
    rowTint: 'border-l-cyan-500',
    hex: '#0891b2',
  },
  rose: {
    badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
    dot: 'bg-rose-600',
    rowTint: 'border-l-rose-500',
    hex: '#e11d48',
  },
};

export function getLeadStatusMeta(statusKey: LeadStatusKey, statuses: StatusConfigItem[] = DEFAULT_LEAD_STATUSES) {
  const found = statuses.find((s) => s.key === statusKey) ?? DEFAULT_LEAD_STATUSES.find((s) => s.key === statusKey)!;
  return {
    ...found,
    styles: STATUS_COLOR_STYLES[found.color] ?? STATUS_COLOR_STYLES.slate,
  };
}
