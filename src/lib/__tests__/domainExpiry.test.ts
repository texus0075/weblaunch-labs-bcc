import { describe, expect, it } from 'vitest';
import { computeDomainRenewalStatus, getDomainAlerts } from '../domainExpiry';
import type { DomainRecord } from '../../types/domain';

describe('Domain Expiry & Reminder Engine', () => {
  const thresholds = [90, 60, 30, 15, 7, 0];

  it('marks active, expiring_soon, and expired accurately relative to reference date', () => {
    const active = computeDomainRenewalStatus('2027-06-01', 'active', thresholds, '2026-12-02');
    expect(active.status).toBe('active');
    expect(active.activeReminderStage).toBeNull();

    const thirtyDay = computeDomainRenewalStatus('2026-12-30', 'active', thresholds, '2026-12-02');
    expect(thirtyDay.status).toBe('expiring_soon');
    expect(thirtyDay.daysRemaining).toBe(28);
    expect(thirtyDay.activeReminderStage).toBe(30);

    const expiryDay = computeDomainRenewalStatus('2026-12-02', 'active', thresholds, '2026-12-02');
    expect(expiryDay.status).toBe('expiring_soon');
    expect(expiryDay.activeReminderStage).toBe(0);

    const expired = computeDomainRenewalStatus('2026-11-28', 'active', thresholds, '2026-12-02');
    expect(expired.status).toBe('expired');
    expect(expired.daysRemaining).toBe(-4);
  });

  it('sorts domain alerts by urgency', () => {
    const domains: DomainRecord[] = [
      {
        id: 'd1',
        domainName: 'later.in',
        clientId: null,
        clientName: 'Later Client',
        projectId: null,
        projectName: '',
        websiteUrl: '',
        domainRegistrar: 'GoDaddy',
        registrationDate: null,
        expiryDate: '2027-01-15',
        renewalStatus: 'active',
        notes: '',
        isDeleted: false,
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
      {
        id: 'd2',
        domainName: 'urgent.in',
        clientId: null,
        clientName: 'Urgent Client',
        projectId: null,
        projectName: '',
        websiteUrl: '',
        domainRegistrar: 'Namecheap',
        registrationDate: null,
        expiryDate: '2026-12-05',
        renewalStatus: 'active',
        notes: '',
        isDeleted: false,
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    ];

    const alerts = getDomainAlerts(domains, thresholds, '2026-12-02');
    expect(alerts).toHaveLength(2);
    expect(alerts[0].domain.domainName).toBe('urgent.in');
    expect(alerts[0].daysRemaining).toBe(3);
  });
});
