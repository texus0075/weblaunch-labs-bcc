import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CHECKLIST_ITEMS,
  DEFAULT_EMPLOYEE_PERMISSIONS,
  DEFAULT_LEAD_STATUSES,
  DEFAULT_PROJECT_STATUSES,
  DEFAULT_WEBSITE_PACKAGES,
} from '../defaults';
import { formatDuration, formatINR, normalizeUrlInput, sanitizeCsvCell } from '../format';

describe('Defaults, Formatting & Financial/CSV Safety', () => {
  it('provides the exact four website packages and 15-step checklist', () => {
    expect(DEFAULT_WEBSITE_PACKAGES.map((p) => p.price)).toEqual([3000, 5000, 8000, 12000]);
    expect(DEFAULT_LEAD_STATUSES.map((s) => s.key)).toEqual([
      'new',
      'contacted',
      'not_interested',
      'pending',
      'deal',
      'completed',
    ]);
    expect(DEFAULT_PROJECT_STATUSES).toHaveLength(8);
    expect(DEFAULT_CHECKLIST_ITEMS).toHaveLength(15);
  });

  it('keeps restrictive default permissions for new employees', () => {
    expect(DEFAULT_EMPLOYEE_PERMISSIONS.canViewAllLeads).toBe(false);
    expect(DEFAULT_EMPLOYEE_PERMISSIONS.canImportLeads).toBe(false);
    expect(DEFAULT_EMPLOYEE_PERMISSIONS.canBulkAssign).toBe(false);
    expect(DEFAULT_EMPLOYEE_PERMISSIONS.canEditIncentives).toBe(false);
  });

  it('prevents CSV formula injection and formats INR/durations safely', () => {
    expect(sanitizeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(sanitizeCsvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(sanitizeCsvCell('Sharma Dental')).toBe('Sharma Dental');
    expect(formatINR(12000)).toBe('₹12,000');
    expect(formatDuration(125)).toBe('2m 05s');
    expect(normalizeUrlInput('weblaunchlabs.com')).toBe('https://weblaunchlabs.com');
  });
});
