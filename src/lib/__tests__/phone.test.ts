import { describe, expect, it } from 'vitest';
import { buildTelHref, extractNormalizedPhones, normalizePhoneNumber } from '../phone';

describe('Indian & International Phone Normalization', () => {
  it('normalizes 10-digit Indian mobile numbers consistently', () => {
    expect(normalizePhoneNumber('9876543210').normalized).toBe('+919876543210');
    expect(normalizePhoneNumber('+91 98765-43210').normalized).toBe('+919876543210');
    expect(normalizePhoneNumber('(91) 98765 43210').normalized).toBe('+919876543210');
    expect(normalizePhoneNumber('09876543210').normalized).toBe('+919876543210');
    expect(normalizePhoneNumber('0091-9876543210').normalized).toBe('+919876543210');
    expect(normalizePhoneNumber(9876543210).normalized).toBe('+919876543210');
  });

  it('rejects empty, zeroed, or too-short numbers', () => {
    expect(normalizePhoneNumber('').isValid).toBe(false);
    expect(normalizePhoneNumber('0000000000').isValid).toBe(false);
    expect(normalizePhoneNumber('12345').isValid).toBe(false);
    expect(normalizePhoneNumber('N/A').isValid).toBe(false);
  });

  it('extracts multiple numbers from a single cell and deduplicates identical formats', () => {
    const res = extractNormalizedPhones('9876543210 / +91 98765-43210', '09111223344');
    expect(res.primary.normalized).toBe('+919876543210');
    expect(res.alternate?.normalized).toBe('+919111223344');
    expect(res.allNormalized).toEqual(['+919876543210', '+919111223344']);
  });

  it('handles scientific notation, WhatsApp URLs, unicode marks, and space-separated numbers', () => {
    expect(normalizePhoneNumber('9.87654321E+09').normalized).toBe('+919876543210');
    expect(normalizePhoneNumber('\u202a+91 98765 43210\u202c').normalized).toBe('+919876543210');
    expect(normalizePhoneNumber('https://wa.me/919876543210').normalized).toBe('+919876543210');
    const dual = extractNormalizedPhones('9876543210 9123456789');
    expect(dual.allNormalized).toEqual(['+919876543210', '+919123456789']);
  });

  it('formats tel: link cleanly', () => {
    expect(buildTelHref('098765 43210')).toBe('tel:+919876543210');
  });
});
