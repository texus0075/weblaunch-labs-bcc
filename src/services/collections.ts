export const COLLECTIONS = {
  invites: 'wll_invites',
  users: 'wll_users',
  staffDirectory: 'wll_staff_directory',
  leads: 'wll_leads',
  phoneIndex: 'wll_phone_index',
  leadStatusHistory: 'wll_lead_status_history',
  callLogs: 'wll_call_logs',
  callRecordings: 'wll_call_recordings',
  followUps: 'wll_followups',
  imports: 'wll_imports',
  packages: 'wll_packages',
  clients: 'wll_clients',
  deals: 'wll_deals',
  projects: 'wll_projects',
  domains: 'wll_domains',
  calendarEvents: 'wll_calendar_events',
  incentives: 'wll_incentives',
  incentivePayments: 'wll_incentive_payments',
  activityLogs: 'wll_activity_logs',
  settings: 'wll_settings',
} as const;

export function nowIso(): string {
  return new Date().toISOString();
}

export function createClientId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${rand}`;
}

export function formatFirebaseError(err: unknown): string {
  if (!err) return 'Unknown error occurred.';
  if (typeof err === 'string') return err;
  const anyErr = err as { code?: string; message?: string };
  if (anyErr.code === 'permission-denied') {
    return 'You do not have permission to perform this action.';
  }
  if (anyErr.code === 'auth/popup-closed-by-user') {
    return 'Google sign-in popup was closed before finishing.';
  }
  if (anyErr.code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Domain "${host}" is not allowed in Firebase Auth yet. Open Firebase Console → Authentication → Settings → Authorized domains and add "${host}".`;
  }
  if (anyErr.code === 'auth/operation-not-allowed') {
    return 'Google Sign-In is turned off in Firebase Auth. Open Firebase Console → Authentication → Sign-in method and enable Google.';
  }
  if (anyErr.code === 'unavailable') {
    return 'Network unavailable — changes will sync when back online.';
  }
  return anyErr.message || 'Operation failed. Please try again.';
}
