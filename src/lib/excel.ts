import * as XLSX from 'xlsx';
import type { ImportBatchRecord, ImportRowSummary } from '../types/domain';
import { extractNormalizedPhones } from './phone';
import { sanitizeCsvCell } from './format';

export type LeadImportTargetField =
  | 'ignore'
  | 'businessName'
  | 'contactName'
  | 'mobile'
  | 'alternateMobile'
  | 'businessCategory'
  | 'fullAddress'
  | 'city'
  | 'gbpInfo'
  | 'rating'
  | 'reviewCount'
  | 'gbpUrl'
  | 'websiteUrl'
  | 'leadSource'
  | 'additionalNotes';

export const IMPORT_FIELD_OPTIONS: Array<{ key: LeadImportTargetField; label: string; required?: boolean }> = [
  { key: 'ignore', label: 'Ignore Column' },
  { key: 'businessName', label: 'Business Name', required: true },
  { key: 'mobile', label: 'Mobile Number', required: true },
  { key: 'alternateMobile', label: 'Alternate Mobile' },
  { key: 'contactName', label: 'Owner / Contact Name' },
  { key: 'businessCategory', label: 'Business Category' },
  { key: 'fullAddress', label: 'Full Address' },
  { key: 'city', label: 'City / Location' },
  { key: 'gbpInfo', label: 'Google Business Profile Info' },
  { key: 'rating', label: 'Rating' },
  { key: 'reviewCount', label: 'Review Count' },
  { key: 'gbpUrl', label: 'Google Business Profile URL' },
  { key: 'websiteUrl', label: 'Website URL' },
  { key: 'leadSource', label: 'Lead Source' },
  { key: 'additionalNotes', label: 'Additional Notes' },
];

export interface ParsedSpreadsheet {
  fileName: string;
  sheetNames: string[];
  sheets: Record<
    string,
    {
      headers: string[];
      rows: Record<string, unknown>[];
    }
  >;
}

export async function parseSpreadsheetFile(file: File): Promise<ParsedSpreadsheet> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const sheets: ParsedSpreadsheet['sheets'] = {};

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
    if (matrix.length === 0) {
      sheets[sheetName] = { headers: [], rows: [] };
      continue;
    }

    const rawHeaderRow = (matrix[0] ?? []).map((cell, idx) => {
      const text = String(cell ?? '').trim();
      return text || `Column ${idx + 1}`;
    });

    // Ensure unique header strings even if Excel has repeated column titles
    const seenCounts = new Map<string, number>();
    const headers = rawHeaderRow.map((header) => {
      const count = seenCounts.get(header) ?? 0;
      seenCounts.set(header, count + 1);
      return count === 0 ? header : `${header} (${count + 1})`;
    });

    const rows: Record<string, unknown>[] = [];
    for (let i = 1; i < matrix.length; i++) {
      const rawRow = matrix[i] ?? [];
      const hasAnyValue = rawRow.some((cell) => String(cell ?? '').trim() !== '');
      if (!hasAnyValue) continue;
      const obj: Record<string, unknown> = {};
      headers.forEach((header, colIdx) => {
        obj[header] = rawRow[colIdx] ?? '';
      });
      rows.push(obj);
    }

    sheets[sheetName] = { headers, rows };
  }

  return {
    fileName: file.name,
    sheetNames: workbook.SheetNames,
    sheets,
  };
}

export function autoMapSpreadsheetColumns(headers: string[]): Record<string, LeadImportTargetField> {
  const mapping: Record<string, LeadImportTargetField> = {};
  const assignedTargets = new Set<LeadImportTargetField>();

  const rules: Array<{ field: LeadImportTargetField; patterns: RegExp[] }> = [
    {
      field: 'businessName',
      patterns: [/^business\s*name$/i, /^company/i, /^shop\s*name/i, /^title$/i, /^name$/i, /business/i],
    },
    {
      field: 'contactName',
      patterns: [/owner/i, /contact\s*(person|name)/i, /person/i],
    },
    {
      field: 'alternateMobile',
      patterns: [/alt(ernate)?\s*(phone|mobile|number|contact)/i, /phone\s*2/i, /mobile\s*2/i, /secondary/i],
    },
    {
      field: 'mobile',
      patterns: [/mobile/i, /phone/i, /whatsapp/i, /contact\s*(no|num|number)/i, /^tel/i, /^call/i],
    },
    {
      field: 'businessCategory',
      patterns: [/categor/i, /niche/i, /industry/i, /type/i],
    },
    {
      field: 'city',
      patterns: [/^city$/i, /town/i, /locality/i, /area/i, /location/i],
    },
    {
      field: 'fullAddress',
      patterns: [/address/i, /street/i],
    },
    {
      field: 'gbpUrl',
      patterns: [/gbp\s*(url|link)/i, /google\s*(maps|business|profile)?\s*(url|link)/i, /maps\s*(url|link)/i, /place\s*url/i],
    },
    {
      field: 'gbpInfo',
      patterns: [/gbp/i, /google\s*business/i, /profile\s*info/i],
    },
    {
      field: 'rating',
      patterns: [/rating/i, /stars/i, /score/i],
    },
    {
      field: 'reviewCount',
      patterns: [/review/i, /ratings\s*count/i],
    },
    {
      field: 'websiteUrl',
      patterns: [/website/i, /site\s*url/i, /web\s*url/i, /^url$/i],
    },
    {
      field: 'leadSource',
      patterns: [/source/i],
    },
    {
      field: 'additionalNotes',
      patterns: [/note/i, /remark/i, /comment/i, /description/i],
    },
  ];

  for (const header of headers) {
    let matched: LeadImportTargetField = 'ignore';
    for (const rule of rules) {
      if (assignedTargets.has(rule.field)) continue;
      if (rule.patterns.some((p) => p.test(header))) {
        matched = rule.field;
        assignedTargets.add(rule.field);
        break;
      }
    }
    mapping[header] = matched;
  }

  return mapping;
}

export interface ExistingPhoneEntry {
  leadId: string;
  businessName: string;
}

export type DuplicateResolutionAction = 'skip' | 'update_safe_fields';

export interface AnalyzedImportRow {
  rowNumber: number;
  businessName: string;
  contactName: string;
  rawPhone: string;
  normalizedPhone: string;
  mobileDisplay: string;
  alternatePhone: string;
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
  additionalNotes: string;
  status: 'new' | 'duplicate_db' | 'duplicate_sheet' | 'invalid';
  reason: string;
  matchedLeadId: string | null;
  matchedBusinessName: string | null;
  nameMismatchConflict: boolean;
  resolution: DuplicateResolutionAction;
}

export interface ImportPreviewSummary {
  totalRows: number;
  validRows: number;
  newRows: number;
  duplicateDbCount: number;
  duplicateSheetCount: number;
  conflictCount: number;
  invalidCount: number;
  rows: AnalyzedImportRow[];
}

function getMappedValue(
  row: Record<string, unknown>,
  mapping: Record<string, LeadImportTargetField>,
  target: LeadImportTargetField
): unknown {
  for (const [header, mappedField] of Object.entries(mapping)) {
    if (mappedField === target) {
      return row[header];
    }
  }
  return '';
}

function parseOptionalNumber(val: unknown): number | null {
  if (val === null || val === undefined || String(val).trim() === '') return null;
  const cleaned = String(val).replace(/,/g, '').trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function extractCityFallback(address: string): string {
  if (!address.trim()) return '';
  const parts = address
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return parts[parts.length - 2].replace(/\d{6}/g, '').trim();
  }
  return '';
}

export function analyzeImportRows(
  rawRows: Record<string, unknown>[],
  mapping: Record<string, LeadImportTargetField>,
  existingPhoneIndex: Map<string, ExistingPhoneEntry>,
  defaultSource = 'Excel Import'
): ImportPreviewSummary {
  const sheetSeenPhones = new Map<string, { rowNumber: number; businessName: string }>();
  const analyzed: AnalyzedImportRow[] = [];

  let validRows = 0;
  let newRows = 0;
  let duplicateDbCount = 0;
  let duplicateSheetCount = 0;
  let conflictCount = 0;
  let invalidCount = 0;

  rawRows.forEach((rawRow, idx) => {
    const rowNumber = idx + 2; // 1-indexed header + row
    const businessName = String(getMappedValue(rawRow, mapping, 'businessName') ?? '').trim();
    const contactName = String(getMappedValue(rawRow, mapping, 'contactName') ?? '').trim();
    const rawPrimary = getMappedValue(rawRow, mapping, 'mobile');
    const rawAlt = getMappedValue(rawRow, mapping, 'alternateMobile');
    const phones = extractNormalizedPhones(rawPrimary, rawAlt);

    const fullAddress = String(getMappedValue(rawRow, mapping, 'fullAddress') ?? '').trim();
    const explicitCity = String(getMappedValue(rawRow, mapping, 'city') ?? '').trim();
    const city = explicitCity || extractCityFallback(fullAddress);

    const rawRating = parseOptionalNumber(getMappedValue(rawRow, mapping, 'rating'));
    const rating = rawRating !== null ? Math.min(5, Math.max(0, rawRating)) : null;
    const rawReviews = parseOptionalNumber(getMappedValue(rawRow, mapping, 'reviewCount'));
    const reviewCount = rawReviews !== null ? Math.max(0, Math.round(rawReviews)) : null;

    const baseRow: Omit<AnalyzedImportRow, 'status' | 'reason' | 'matchedLeadId' | 'matchedBusinessName' | 'nameMismatchConflict' | 'resolution'> = {
      rowNumber,
      businessName,
      contactName,
      rawPhone: String(rawPrimary ?? '').trim(),
      normalizedPhone: phones.primary.normalized,
      mobileDisplay: phones.primary.display,
      alternatePhone: phones.alternate?.normalized ?? '',
      allNormalizedPhones: phones.allNormalized,
      businessCategory: String(getMappedValue(rawRow, mapping, 'businessCategory') ?? '').trim(),
      fullAddress,
      city,
      gbpInfo: String(getMappedValue(rawRow, mapping, 'gbpInfo') ?? '').trim(),
      rating,
      reviewCount,
      gbpUrl: String(getMappedValue(rawRow, mapping, 'gbpUrl') ?? '').trim(),
      websiteUrl: String(getMappedValue(rawRow, mapping, 'websiteUrl') ?? '').trim(),
      leadSource: String(getMappedValue(rawRow, mapping, 'leadSource') ?? '').trim() || defaultSource,
      additionalNotes: String(getMappedValue(rawRow, mapping, 'additionalNotes') ?? '').trim(),
    };

    if (!businessName) {
      invalidCount++;
      analyzed.push({
        ...baseRow,
        status: 'invalid',
        reason: 'Missing Business Name',
        matchedLeadId: null,
        matchedBusinessName: null,
        nameMismatchConflict: false,
        resolution: 'skip',
      });
      return;
    }

    if (phones.allNormalized.length === 0) {
      invalidCount++;
      analyzed.push({
        ...baseRow,
        status: 'invalid',
        reason: phones.primary.reason ?? 'Invalid or missing mobile number',
        matchedLeadId: null,
        matchedBusinessName: null,
        nameMismatchConflict: false,
        resolution: 'skip',
      });
      return;
    }

    validRows++;

    // Check against existing database first
    let dbMatch: { phone: string; entry: ExistingPhoneEntry } | null = null;
    for (const phone of phones.allNormalized) {
      const hit = existingPhoneIndex.get(phone);
      if (hit) {
        dbMatch = { phone, entry: hit };
        break;
      }
    }

    if (dbMatch) {
      duplicateDbCount++;
      const sameBusiness =
        dbMatch.entry.businessName.trim().toLowerCase() === businessName.trim().toLowerCase();
      if (!sameBusiness) conflictCount++;
      analyzed.push({
        ...baseRow,
        status: 'duplicate_db',
        reason: sameBusiness
          ? `Already exists in database (${dbMatch.phone})`
          : `Phone exists under "${dbMatch.entry.businessName}"`,
        matchedLeadId: dbMatch.entry.leadId,
        matchedBusinessName: dbMatch.entry.businessName,
        nameMismatchConflict: !sameBusiness,
        resolution: 'skip',
      });
      return;
    }

    // Check intra-sheet duplicates across all normalized numbers on this row
    let sheetMatch: { phone: string; rowNumber: number; businessName: string } | null = null;
    for (const phone of phones.allNormalized) {
      const hit = sheetSeenPhones.get(phone);
      if (hit) {
        sheetMatch = { phone, ...hit };
        break;
      }
    }

    if (sheetMatch) {
      duplicateSheetCount++;
      analyzed.push({
        ...baseRow,
        status: 'duplicate_sheet',
        reason: `Duplicate inside same file (matches row ${sheetMatch.rowNumber}: ${sheetMatch.businessName})`,
        matchedLeadId: null,
        matchedBusinessName: sheetMatch.businessName,
        nameMismatchConflict: sheetMatch.businessName.toLowerCase() !== businessName.toLowerCase(),
        resolution: 'skip',
      });
      return;
    }

    // Mark all normalized numbers from this new row as seen within this sheet
    for (const phone of phones.allNormalized) {
      sheetSeenPhones.set(phone, { rowNumber, businessName });
    }

    newRows++;
    analyzed.push({
      ...baseRow,
      status: 'new',
      reason: 'Ready to import',
      matchedLeadId: null,
      matchedBusinessName: null,
      nameMismatchConflict: false,
      resolution: 'skip',
    });
  });

  return {
    totalRows: rawRows.length,
    validRows,
    newRows,
    duplicateDbCount,
    duplicateSheetCount,
    conflictCount,
    invalidCount,
    rows: analyzed,
  };
}

export function downloadImportReportCsv(batch: ImportBatchRecord) {
  const headers = ['Row', 'Business Name', 'Raw Phone', 'Normalized Phone', 'Result', 'Details'];
  const lines = [
    headers.join(','),
    ...batch.previewRows.map((row: ImportRowSummary) =>
      [
        row.rowNumber,
        sanitizeCsvCell(row.businessName),
        sanitizeCsvCell(row.rawPhone),
        sanitizeCsvCell(row.normalizedPhone),
        row.outcome,
        sanitizeCsvCell(row.reason),
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(',')
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `import-report-${batch.fileName.replace(/\.[^.]+$/, '')}-${batch.id.slice(0, 6)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function downloadImportReportXlsx(batch: ImportBatchRecord) {
  const sheetData = batch.previewRows.map((row) => ({
    Row: row.rowNumber,
    'Business Name': sanitizeCsvCell(row.businessName),
    'Raw Phone': sanitizeCsvCell(row.rawPhone),
    'Normalized Phone': sanitizeCsvCell(row.normalizedPhone),
    Outcome: row.outcome,
    Details: sanitizeCsvCell(row.reason),
  }));
  const ws = XLSX.utils.json_to_sheet(sheetData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Import Report');
  XLSX.writeFile(
    wb,
    `import-report-${batch.fileName.replace(/\.[^.]+$/, '')}-${batch.id.slice(0, 6)}.xlsx`
  );
}
