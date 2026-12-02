import type { DomainRecord, DomainRenewalStatus } from '../types/domain';

export const DEFAULT_DOMAIN_REMINDER_DAYS = [90, 60, 30, 15, 7, 0];

export function startOfDayUtcMs(dateStr: string): number {
  const clean = dateStr.slice(0, 10);
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return Date.now();
  }
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysUntilDate(targetDateStr: string, referenceDateStr = getTodayIsoDate()): number {
  const diffMs = startOfDayUtcMs(targetDateStr) - startOfDayUtcMs(referenceDateStr);
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function computeDomainRenewalStatus(
  expiryDate: string,
  currentStatus: DomainRenewalStatus,
  reminderDays: number[] = DEFAULT_DOMAIN_REMINDER_DAYS,
  referenceDate = getTodayIsoDate()
): {
  status: DomainRenewalStatus;
  daysRemaining: number;
  activeReminderStage: number | null;
} {
  const daysRemaining = daysUntilDate(expiryDate, referenceDate);
  const maxWindow = reminderDays.length > 0 ? Math.max(...reminderDays) : 90;

  if (daysRemaining < 0) {
    return { status: 'expired', daysRemaining, activeReminderStage: 0 };
  }

  const sortedThresholds = [...reminderDays].sort((a, b) => a - b);
  const matchingThreshold = sortedThresholds.find((d) => daysRemaining <= d) ?? null;

  if (currentStatus === 'renewed' && daysRemaining > maxWindow) {
    return { status: 'renewed', daysRemaining, activeReminderStage: null };
  }

  if (daysRemaining <= maxWindow) {
    return {
      status: currentStatus === 'renewed' ? 'renewed' : 'expiring_soon',
      daysRemaining,
      activeReminderStage: matchingThreshold,
    };
  }

  return {
    status: currentStatus === 'renewed' ? 'renewed' : 'active',
    daysRemaining,
    activeReminderStage: null,
  };
}

export interface DomainReminderAlert {
  domain: DomainRecord;
  daysRemaining: number;
  computedStatus: DomainRenewalStatus;
  reminderBucket: number | null;
  urgencyLabel: string;
}

export function getDomainAlerts(
  domains: DomainRecord[],
  reminderDays: number[] = DEFAULT_DOMAIN_REMINDER_DAYS,
  referenceDate = getTodayIsoDate()
): DomainReminderAlert[] {
  const alerts: DomainReminderAlert[] = [];

  for (const domain of domains) {
    if (domain.isDeleted) continue;
    const { status, daysRemaining, activeReminderStage } = computeDomainRenewalStatus(
      domain.expiryDate,
      domain.renewalStatus,
      reminderDays,
      referenceDate
    );

    if (status === 'expired' || activeReminderStage !== null) {
      let urgencyLabel = `${daysRemaining} days left`;
      if (daysRemaining < 0) {
        urgencyLabel = `Expired ${Math.abs(daysRemaining)}d ago`;
      } else if (daysRemaining === 0) {
        urgencyLabel = 'Expires today';
      } else if (daysRemaining === 1) {
        urgencyLabel = 'Expires tomorrow';
      }

      alerts.push({
        domain,
        daysRemaining,
        computedStatus: status,
        reminderBucket: activeReminderStage,
        urgencyLabel,
      });
    }
  }

  return alerts.sort((a, b) => a.daysRemaining - b.daysRemaining);
}
