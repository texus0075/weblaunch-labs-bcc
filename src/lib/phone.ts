export interface NormalizedPhoneResult {
  raw: string;
  normalized: string; // canonical key e.g. +919876543210
  display: string; // readable e.g. +91 98765 43210
  isValid: boolean;
  reason?: string;
}

/**
 * Converts Excel numeric cells or messy formatted strings into canonical phone numbers.
 * Primarily handles Indian mobile & landline numbers (+91 / 91 / 0-prefixed 10-digit),
 * while preserving valid international E.164 numbers (8-15 digits).
 */
export function normalizePhoneNumber(rawInput: unknown): NormalizedPhoneResult {
  if (rawInput === null || rawInput === undefined) {
    return { raw: '', normalized: '', display: '', isValid: false, reason: 'Empty phone number' };
  }

  let raw = '';
  if (typeof rawInput === 'number') {
    if (!Number.isFinite(rawInput)) {
      return { raw: String(rawInput), normalized: '', display: '', isValid: false, reason: 'Invalid number' };
    }
    raw = Math.trunc(rawInput).toString();
  } else {
    raw = String(rawInput)
      .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
      .trim();
  }

  if (!raw) {
    return { raw: '', normalized: '', display: '', isValid: false, reason: 'Empty phone number' };
  }

  // Handle Excel text-exported scientific notation (e.g. "9.87654321E+09" or "9.1987654321E+11")
  let normalizedRaw = raw;
  if (/^\d+(?:\.\d+)?e[+-]?\d+$/i.test(normalizedRaw)) {
    const numVal = Number(normalizedRaw);
    if (Number.isFinite(numVal) && numVal > 0) {
      normalizedRaw = Math.trunc(numVal).toString();
    }
  }

  // Handle WhatsApp or tel: links inside spreadsheet cells (e.g. https://wa.me/919876543210)
  const waMatch = normalizedRaw.match(/(?:wa\.me\/|whatsapp\.com\/send\?[^#]*?phone=)(\+?\d{8,15})/i);
  if (waMatch) {
    normalizedRaw = waMatch[1];
  } else {
    normalizedRaw = normalizedRaw.replace(/^tel:\s*/i, '');
  }

  // Strip trailing ".0" sometimes exported from Excel text/number cells
  const cleanedRaw = normalizedRaw.replace(/\.0+$/, '').trim();
  const hasPlus = cleanedRaw.startsWith('+');
  const digits = cleanedRaw.replace(/\D/g, '');

  if (!digits) {
    return { raw, normalized: '', display: '', isValid: false, reason: 'No digits found' };
  }

  if (/^0+$/.test(digits)) {
    return { raw, normalized: '', display: '', isValid: false, reason: 'All-zero placeholder number' };
  }

  // Indian 10-digit mobile numbers starting with 6, 7, 8, or 9
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    const normalized = `+91${digits}`;
    return {
      raw,
      normalized,
      display: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`,
      isValid: true,
    };
  }

  // 11-digit Indian number with leading 0 (e.g. 09876543210)
  if (digits.length === 11 && digits.startsWith('0') && /^0[6-9]\d{9}$/.test(digits)) {
    const core = digits.slice(1);
    const normalized = `+91${core}`;
    return {
      raw,
      normalized,
      display: `+91 ${core.slice(0, 5)} ${core.slice(5)}`,
      isValid: true,
    };
  }

  // 12-digit Indian number with 91 prefix (e.g. 919876543210 or +91 98765 43210)
  if (digits.length === 12 && digits.startsWith('91') && /^91[6-9]\d{9}$/.test(digits)) {
    const core = digits.slice(2);
    const normalized = `+91${core}`;
    return {
      raw,
      normalized,
      display: `+91 ${core.slice(0, 5)} ${core.slice(5)}`,
      isValid: true,
    };
  }

  // 13-digit Indian number with 091 or 14-digit with 0091
  if (
    (digits.length === 13 && /^091[6-9]\d{9}$/.test(digits)) ||
    (digits.length === 14 && /^0091[6-9]\d{9}$/.test(digits))
  ) {
    const core = digits.slice(-10);
    const normalized = `+91${core}`;
    return {
      raw,
      normalized,
      display: `+91 ${core.slice(0, 5)} ${core.slice(5)}`,
      isValid: true,
    };
  }

  // Indian STD landlines (e.g. 01123456789 -> +911123456789, or 911123456789)
  if (digits.length === 11 && digits.startsWith('0') && /^0[1-5]\d{9}$/.test(digits)) {
    const core = digits.slice(1);
    return {
      raw,
      normalized: `+91${core}`,
      display: `+91 ${core}`,
      isValid: true,
    };
  }
  if (digits.length === 12 && digits.startsWith('91') && /^91[1-5]\d{9}$/.test(digits)) {
    const core = digits.slice(2);
    return {
      raw,
      normalized: `+91${core}`,
      display: `+91 ${core}`,
      isValid: true,
    };
  }

  // General international E.164 fallback when explicitly prefixed with + or 10-15 digits
  if (hasPlus && digits.length >= 8 && digits.length <= 15) {
    return {
      raw,
      normalized: `+${digits}`,
      display: `+${digits}`,
      isValid: true,
    };
  }

  if (digits.length === 10) {
    // 10-digit non-[6-9] fallback (e.g. landline without STD 0)
    return {
      raw,
      normalized: `+91${digits}`,
      display: `+91 ${digits}`,
      isValid: true,
    };
  }

  return {
    raw,
    normalized: '',
    display: raw,
    isValid: false,
    reason: `Expected 10-digit mobile or valid country-coded number (got ${digits.length} digits)`,
  };
}

/**
 * Splits a cell or input that might hold multiple numbers separated by /, comma, semicolon, pipe, or newline.
 */
export function extractNormalizedPhones(
  primaryRaw: unknown,
  alternateRaw?: unknown
): {
  primary: NormalizedPhoneResult;
  alternate: NormalizedPhoneResult | null;
  allNormalized: string[];
} {
  const splitTokens = (val: unknown): string[] => {
    if (val === null || val === undefined) return [];
    if (typeof val === 'number') return [Math.trunc(val).toString()];
    const cleaned = String(val)
      .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
      .trim();
    if (!cleaned) return [];
    const primarySplits = cleaned
      .split(/[,;/|\n\t]+|\s{2,}|\s+(?:and|or|&)\s+/i)
      .map((s) => s.trim())
      .filter(Boolean);
    const out: string[] = [];
    for (const part of primarySplits) {
      const onlyDigits = part.replace(/\D/g, '');
      // If a single cell holds two phone numbers separated by single spaces (e.g. "9876543210 9123456789")
      if (onlyDigits.length > 15) {
        const subMatches = part.match(
          /(?:\+?91[\s-]*)?0?[6-9]\d{4}[\s-]?\d{5}|(?:\+\d[\d-]{7,14})|\b\d{10,12}\b/g
        );
        if (subMatches && subMatches.length > 1) {
          out.push(...subMatches.map((m) => m.trim()));
          continue;
        }
      }
      out.push(part);
    }
    return out;
  };

  const candidates = [...splitTokens(primaryRaw), ...splitTokens(alternateRaw)];
  const seen = new Set<string>();
  const validResults: NormalizedPhoneResult[] = [];
  let firstAttempt: NormalizedPhoneResult | null = null;

  for (const token of candidates) {
    const parsed = normalizePhoneNumber(token);
    if (!firstAttempt) firstAttempt = parsed;
    if (parsed.isValid && !seen.has(parsed.normalized)) {
      seen.add(parsed.normalized);
      validResults.push(parsed);
    }
  }

  if (validResults.length === 0) {
    return {
      primary: firstAttempt ?? normalizePhoneNumber(primaryRaw),
      alternate: null,
      allNormalized: [],
    };
  }

  return {
    primary: validResults[0],
    alternate: validResults[1] ?? null,
    allNormalized: validResults.map((r) => r.normalized),
  };
}

export function buildTelHref(phone: string): string {
  const parsed = normalizePhoneNumber(phone);
  const target = parsed.isValid ? parsed.normalized : phone.replace(/[^\d+]/g, '');
  return `tel:${target}`;
}
