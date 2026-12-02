export type UserRole = 'owner' | 'employee';
export type AccountStatus = 'active' | 'inactive';

export type NavSection =
  | 'dashboard'
  | 'leads'
  | 'calls'
  | 'pending'
  | 'not_interested'
  | 'deals'
  | 'projects'
  | 'domains'
  | 'calendar'
  | 'employees'
  | 'incentives'
  | 'imports'
  | 'activity'
  | 'settings';

export interface StaffPermissions {
  canViewAllLeads: boolean;
  canEditAllAssignedProjects: boolean;
  canBulkAssign: boolean;
  canImportLeads: boolean;
  canManageEvents: boolean;
  canEditIncentives: boolean;
}

export interface StaffInvite {
  id: string; // normalized lowercase email
  email: string;
  name: string;
  phone: string;
  role: UserRole;
  status: AccountStatus;
  uid: string | null;
  joiningDate: string; // ISO date YYYY-MM-DD
  permissions: StaffPermissions;
  createdAt: string;
  updatedAt: string;
  createdByEmail: string;
}

export interface AppUserProfile {
  uid: string;
  email: string;
  name: string;
  phone: string;
  photoURL: string;
  role: UserRole;
  status: AccountStatus;
  joiningDate: string;
  permissions: StaffPermissions;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string;
}

export interface StaffDirectoryItem {
  id: string; // normalized lowercase email
  uid: string | null;
  name: string;
  role: UserRole;
  status: AccountStatus;
}

export type LeadStatusKey =
  | 'new'
  | 'contacted'
  | 'not_interested'
  | 'pending'
  | 'deal'
  | 'completed';

export type StatusColorToken =
  | 'slate'
  | 'blue'
  | 'red'
  | 'orange'
  | 'green'
  | 'emerald'
  | 'amber'
  | 'teal'
  | 'cyan'
  | 'rose';

export interface StatusConfigItem {
  key: LeadStatusKey;
  label: string;
  color: StatusColorToken;
}

export interface LeadRecord {
  id: string;
  businessName: string;
  businessNameLower: string;
  contactName: string;
  mobile: string; // canonical normalized phone e.g. +919876543210
  mobileDisplay: string;
  alternateMobile: string;
  allNormalizedPhones: string[];
  businessCategory: string;
  fullAddress: string;
  city: string;
  gbpInfo: string;
  rating: number | null;
  reviewCount: number | null;
  gbpUrl: string;
  websiteUrl: string;
  leadSource: string;
  assignedEmployeeEmail: string | null;
  assignedEmployeeUid: string | null;
  assignedEmployeeName: string | null;
  dateAdded: string; // ISO timestamp
  lastCallDate: string | null;
  lastCallDurationSec: number | null;
  callNotes: string;
  nextFollowUpDate: string | null; // ISO timestamp or YYYY-MM-DD
  nextFollowUpTime: string | null; // HH:mm
  expectedPackageId: string | null;
  expectedPackageName: string | null;
  status: LeadStatusKey;
  notInterestedReason: string;
  notInterestedBy: string | null;
  notInterestedAt: string | null;
  dealPackageId: string | null;
  dealPackageName: string | null;
  dealDate: string | null;
  agreedPrice: number | null;
  additionalNotes: string;
  importBatchId: string | null;
  isDeleted: boolean;
  deletedAt: string | null;
  deletedBy: string | null;
  createdAt: string;
  updatedAt: string;
  createdByEmail: string;
  updatedByEmail: string;
}

export interface LeadStatusHistoryRecord {
  id: string;
  leadId: string;
  businessName: string;
  previousStatus: LeadStatusKey | null;
  newStatus: LeadStatusKey;
  reason: string;
  changedByUid: string;
  changedByEmail: string;
  changedByName: string;
  changedAt: string;
}

export type CallOutcome =
  | 'no_answer'
  | 'busy'
  | 'call_back_later'
  | 'not_interested'
  | 'interested'
  | 'deal_closed';

export type RecordingAttachmentType = 'none' | 'firestore_audio' | 'storage_audio' | 'external_url';

export interface CallLogRecord {
  id: string;
  leadId: string;
  leadBusinessName: string;
  leadPhone: string;
  employeeUid: string;
  employeeEmail: string;
  employeeName: string;
  callDate: string; // ISO string
  callStartTime: string; // HH:mm
  durationSec: number;
  outcome: CallOutcome;
  notes: string;
  followUpDate: string | null; // YYYY-MM-DD or ISO
  followUpTime: string | null; // HH:mm
  recordingType: RecordingAttachmentType;
  recordingId: string | null;
  recordingUrl: string | null;
  recordingFileName: string | null;
  recordingConsentConfirmed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CallRecordingRecord {
  id: string;
  callId: string;
  leadId: string;
  employeeEmail: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  base64Data: string;
  createdAt: string;
}

export type FollowUpStatus = 'scheduled' | 'completed' | 'rescheduled' | 'cancelled';

export interface FollowUpRecord {
  id: string;
  leadId: string;
  businessName: string;
  phone: string;
  assignedEmployeeEmail: string;
  assignedEmployeeName: string;
  dueDate: string; // YYYY-MM-DD
  dueTime: string | null; // HH:mm
  status: FollowUpStatus;
  expectedPackage: string | null;
  notes: string;
  lastContactDate: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdByEmail: string;
}

export type ImportStatus = 'completed' | 'partial_failed' | 'failed';

export interface ImportRowSummary {
  rowNumber: number;
  businessName: string;
  rawPhone: string;
  normalizedPhone: string;
  outcome: 'added' | 'duplicate_skipped' | 'duplicate_updated' | 'invalid';
  reason: string;
}

export interface ImportBatchRecord {
  id: string;
  fileName: string;
  importedAt: string;
  importedByUid: string;
  importedByEmail: string;
  importedByName: string;
  totalRows: number;
  validRows: number;
  addedCount: number;
  duplicateCount: number;
  updatedCount: number;
  invalidCount: number;
  status: ImportStatus;
  columnMapping: Record<string, string>;
  previewRows: ImportRowSummary[];
  errorMessage?: string;
}

export interface WebsitePackage {
  id: string;
  name: string;
  price: number;
  description: string;
  features: string[];
  isActive: boolean;
  sortOrder: number;
  updatedAt: string;
}

export type DealPaymentStatus = 'unpaid' | 'advance_paid' | 'partially_paid' | 'fully_paid';

export interface ClientRecord {
  id: string;
  leadId: string;
  businessName: string;
  contactPerson: string;
  phone: string;
  alternatePhone: string;
  email: string;
  businessCategory: string;
  businessAddress: string;
  city: string;
  assignedEmployeeEmail: string;
  assignedEmployeeName: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface DealRecord {
  id: string;
  leadId: string;
  clientId: string;
  projectId: string;
  businessName: string;
  contactNumber: string;
  contactPerson: string;
  businessAddress: string;
  assignedEmployeeEmail: string;
  assignedEmployeeUid: string | null;
  assignedEmployeeName: string;
  dealDate: string; // YYYY-MM-DD
  packageId: string;
  packageName: string;
  packageListPrice: number;
  agreedPrice: number;
  paymentStatus: DealPaymentStatus;
  projectStartDate: string | null;
  expectedDeliveryDate: string | null;
  actualDeliveryDate: string | null;
  domainName: string;
  domainRegistrationDate: string | null;
  domainExpiryDate: string | null;
  hostingInfo: string;
  projectNotes: string;
  additionalClientDetails: string;
  createdAt: string;
  updatedAt: string;
  createdByEmail: string;
}

export type ProjectStatusKey =
  | 'deal_confirmed'
  | 'info_awaited'
  | 'design'
  | 'development'
  | 'review'
  | 'deployment'
  | 'completed'
  | 'on_hold';

export interface ProjectStatusConfig {
  key: ProjectStatusKey;
  label: string;
  color: StatusColorToken;
}

export interface ChecklistItem {
  id: string;
  label: string;
  completed: boolean;
  completedAt: string | null;
  completedByEmail: string | null;
}

export interface ClientProjectRecord {
  id: string;
  dealId: string;
  clientId: string;
  leadId: string;
  clientName: string;
  businessName: string;
  phone: string;
  email: string;
  businessCategory: string;
  businessAddress: string;
  packageId: string;
  packageName: string;
  agreedPrice: number;
  assignedEmployeeEmail: string;
  assignedEmployeeName: string;
  status: ProjectStatusKey;
  websiteUrl: string;
  domainId: string | null;
  domainName: string;
  domainRegistrar: string;
  domainPurchaseDate: string | null;
  domainExpiryDate: string | null;
  hostingDetails: string;
  projectStartDate: string | null;
  expectedCompletionDate: string | null;
  actualCompletionDate: string | null;
  clientRequirements: string;
  internalNotes: string;
  supportInfo: string;
  checklist: ChecklistItem[];
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export type DomainRenewalStatus = 'active' | 'expiring_soon' | 'expired' | 'renewed';

export interface DomainRecord {
  id: string;
  domainName: string;
  clientId: string | null;
  clientName: string;
  projectId: string | null;
  projectName: string;
  websiteUrl: string;
  domainRegistrar: string;
  registrationDate: string | null;
  expiryDate: string; // YYYY-MM-DD
  renewalStatus: DomainRenewalStatus;
  notes: string;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CalendarEventType =
  | 'follow_up'
  | 'pending_follow_up'
  | 'meeting'
  | 'deal'
  | 'project_start'
  | 'expected_delivery'
  | 'actual_delivery'
  | 'domain_expiry'
  | 'incentive_payment'
  | 'custom';

export interface CalendarEventRecord {
  id: string;
  title: string;
  type: CalendarEventType;
  date: string; // YYYY-MM-DD
  time: string | null; // HH:mm
  endDate: string | null;
  linkedType: 'lead' | 'project' | 'domain' | 'deal' | 'incentive' | null;
  linkedId: string | null;
  assignedEmployeeEmail: string | null;
  assignedEmployeeName: string | null;
  notes: string;
  isSystemGenerated: boolean;
  createdByEmail: string;
  createdAt: string;
  updatedAt: string;
}

export type IncentiveStatus = 'pending' | 'approved' | 'paid';

export interface IncentiveRecord {
  id: string;
  dealId: string;
  leadId: string;
  projectId: string;
  employeeUid: string | null;
  employeeEmail: string;
  employeeName: string;
  clientName: string;
  businessName: string;
  packageId: string;
  packageName: string;
  dealDate: string;
  amount: number;
  status: IncentiveStatus;
  approvedAt: string | null;
  approvedByEmail: string | null;
  paidAt: string | null;
  paymentDate: string | null;
  paymentMethod: string;
  paymentNotes: string;
  createdAt: string;
  updatedAt: string;
  createdByEmail: string;
}

export interface IncentivePaymentRecord {
  id: string;
  incentiveId: string;
  employeeEmail: string;
  employeeName: string;
  amountPaid: number;
  paymentDate: string;
  paymentMethod: string;
  notes: string;
  recordedByEmail: string;
  createdAt: string;
}

export type ActivityAction =
  | 'lead_added'
  | 'excel_import'
  | 'lead_assigned'
  | 'lead_status_changed'
  | 'call_logged'
  | 'call_note_added'
  | 'followup_scheduled'
  | 'deal_created'
  | 'project_updated'
  | 'domain_added'
  | 'project_completed'
  | 'incentive_created'
  | 'incentive_approved'
  | 'incentive_paid'
  | 'record_edited'
  | 'record_deleted'
  | 'employee_updated'
  | 'settings_updated';

export interface ActivityLogRecord {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorName: string;
  actorRole: UserRole;
  action: ActivityAction;
  entityType:
    | 'lead'
    | 'import'
    | 'call'
    | 'followup'
    | 'deal'
    | 'project'
    | 'domain'
    | 'incentive'
    | 'employee'
    | 'calendar'
    | 'settings';
  entityId: string;
  entityLabel: string;
  previousValue: string | null;
  newValue: string | null;
  details: string;
  createdAt: string;
}

export interface BusinessSettings {
  businessName: string;
  businessWebsite: string;
  domainReminderDays: number[];
  defaultFollowUpTime: string;
  calendarDefaultView: 'month' | 'week' | 'day' | 'upcoming';
  allowEmployeeCrossLeadView: boolean;
  allowEmployeeCalendarManage: boolean;
  allowEmployeeProjectUpdates: boolean;
  leadStatuses: StatusConfigItem[];
  projectStatuses: ProjectStatusConfig[];
  defaultChecklistItems: string[];
  updatedAt: string;
  updatedByEmail: string;
}

export interface IncentiveRuleConfig {
  packageDefaults: Record<string, number>; // packageId -> suggested owner-only default incentive
  notes: string;
  updatedAt: string;
}
