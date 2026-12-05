import * as XLSX from 'xlsx';
import type { ImportBatchRecord, ImportRowSummary, LeadStatusKey } from '../types/domain';
import { extractNormalizedPhones } from './phone';
import { normalizeBusinessCategory } from './categories';
import { repairMojibakeText } from './text';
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
  | 'status'
  | 'dateAdded'
  | 'expectedPackageName'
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
  { key: 'status', label: 'Lead Status' },
  { key: 'dateAdded', label: 'Date Added' },
  { key: 'expectedPackageName', label: 'Target Package' },
  { key: 'additionalNotes', label: 'Additional Notes (merges multiple)' },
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

const HEADER_HINT_REGEX =
  /business|company|shop|clinic|hotel|cafe|restaurant|party|client|title|name|mobile|phone|whatsapp|contact|number|\bmob\b|\btel\b|city|location|address|category|email|status|rating|review|note/i;

function detectHeaderRowIndex(matrix: unknown[][]): number {
  const limit = Math.min(12, matrix.length);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < limit; i++) {
    const row = matrix[i] ?? [];
    const nonEmptyCells = row.map((c) => String(c ?? '').trim()).filter(Boolean);
    if (nonEmptyCells.length === 0) continue;

    let score = nonEmptyCells.length;
    for (const cell of nonEmptyCells) {
      if (cell.length <= 45 && HEADER_HINT_REGEX.test(cell)) {
        score += 5;
      }
      // Penalize rows that already look like phone numbers or pure long numbers
      if (/^\+?\d[\d\s-]{8,}$/.test(cell)) {
        score -= 4;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function workbookToParsedSpreadsheet(workbook: XLSX.WorkBook, fileName: string): ParsedSpreadsheet {
  const sheets: ParsedSpreadsheet['sheets'] = {};

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
    if (matrix.length === 0) {
      sheets[sheetName] = { headers: [], rows: [] };
      continue;
    }

    const headerIdx = detectHeaderRowIndex(matrix);
    const rawHeaderRow = (matrix[headerIdx] ?? []).map((cell, idx) => {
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
    for (let i = headerIdx + 1; i < matrix.length; i++) {
      const rawRow = matrix[i] ?? [];
      const hasAnyValue = rawRow.some((cell) => String(cell ?? '').trim() !== '');
      if (!hasAnyValue) continue;
      if (isRepeatedHeaderRow(rawRow, headers)) continue;
      const obj: Record<string, unknown> = {};
      headers.forEach((header, colIdx) => {
        obj[header] = rawRow[colIdx] ?? '';
      });
      rows.push(obj);
    }

    sheets[sheetName] = { headers, rows };
  }

  return {
    fileName,
    sheetNames: workbook.SheetNames,
    sheets,
  };
}

export async function parseSpreadsheetFile(file: File): Promise<ParsedSpreadsheet> {
  const buffer = await file.arrayBuffer();
  if (/\.(csv|tsv|txt)$/i.test(file.name)) {
    const utf8Text = new TextDecoder('utf-8').decode(buffer);
    return parseSpreadsheetText(utf8Text, file.name);
  }
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  return workbookToParsedSpreadsheet(workbook, file.name);
}

export function parseSpreadsheetText(csvText: string, fileName = 'pasted-leads.csv'): ParsedSpreadsheet {
  const trimmed = csvText.trim();
  if (!trimmed) {
    throw new Error('Please paste CSV or tab-separated lead rows first.');
  }
  const workbook = XLSX.read(trimmed, { type: 'string', cellDates: false });
  return workbookToParsedSpreadsheet(workbook, fileName);
}

export function autoMapSpreadsheetColumns(headers: string[]): Record<string, LeadImportTargetField> {
  const mapping: Record<string, LeadImportTargetField> = {};
  const assignedTargets = new Set<LeadImportTargetField>();

  const rules: Array<{ field: LeadImportTargetField; patterns: RegExp[]; allowMultiple?: boolean }> = [
    {
      field: 'ignore',
      patterns: [
        /^lead\s*id$/i,
        /^target\s*package$/i,
        /^personaliz(e|ed)\s*pitch\s*hook$/i,
        /^pitch\s*hook$/i,
        /^monthly\s*hosting\s*tier$/i,
        /^hosting\s*tier$/i,
        /^notes?$/i,
        /^email(\s*address)?$/i,
      ],
      allowMultiple: true,
    },
    {
      field: 'businessName',
      patterns: [
        /^business\s*name$/i,
        /^company/i,
        /^shop\s*name/i,
        /^party\s*name/i,
        /^client\s*name/i,
        /^lead\s*name/i,
        /^store\s*name/i,
        /^title$/i,
        /^name$/i,
        /business|clinic|hotel|cafe|restaurant|salon|vendor|merchant|organization|firm|outlet|shop/i,
      ],
    },
    {
      field: 'contactName',
      patterns: [/owner/i, /contact\s*(person|name)/i, /\bperson\b/i],
    },
    {
      field: 'alternateMobile',
      patterns: [/alt(ernate)?\s*(phone|mobile|number|contact)/i, /phone\s*2/i, /mobile\s*2/i, /secondary/i],
    },
    {
      field: 'mobile',
      patterns: [
        /mobile/i,
        /phone/i,
        /whatsapp/i,
        /\bmob\b/i,
        /contact\s*(no|num|number)/i,
        /^contact$/i,
        /^number$/i,
        /^ph\b/i,
        /^tel/i,
        /^call/i,
      ],
    },
    {
      field: 'businessCategory',
      patterns: [/categor/i, /niche/i, /industry/i, /type/i],
    },
    {
      field: 'fullAddress',
      patterns: [/^location$/i, /^(?!.*email).*address/i, /street/i],
    },
    {
      field: 'city',
      patterns: [/^city$/i, /town/i, /locality/i, /area/i],
    },
    {
      field: 'gbpUrl',
      patterns: [/gbp\s*(url|link)/i, /google\s*(maps|business|profile)?\s*(url|link)/i, /maps\s*(url|link)/i, /place\s*url/i],
    },
    {
      field: 'gbpInfo',
      patterns: [/gbp/i, /google\s*business/i, /profile\s*info/i, /website.*instagram/i, /instagram.*status/i, /web.*status/i],
    },
    {
      field: 'status',
      patterns: [/^status$/i, /^lead\s*status$/i],
    },
    {
      field: 'dateAdded',
      patterns: [/^date\s*added$/i, /^added\s*(on|date)$/i],
    },
    {
      field: 'expectedPackageName',
      patterns: [/package/i, /plan/i],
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
      patterns: [/website\s*url/i, /site\s*url/i, /web\s*url/i, /^url$/i, /^website$/i],
    },
    {
      field: 'leadSource',
      patterns: [/source/i],
    },
    {
      field: 'additionalNotes',
      patterns: [/remark/i, /comment/i, /description/i],
      allowMultiple: true,
    },
  ];

  for (const header of headers) {
    let matched: LeadImportTargetField = 'ignore';
    for (const rule of rules) {
      if (!rule.allowMultiple && assignedTargets.has(rule.field)) continue;
      if (rule.patterns.some((p) => p.test(header))) {
        matched = rule.field;
        if (!rule.allowMultiple) assignedTargets.add(rule.field);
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
  leadStatus: LeadStatusKey;
  dateAdded: string | null;
  expectedPackageName: string | null;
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

function getJoinedAdditionalNotes(
  row: Record<string, unknown>,
  mapping: Record<string, LeadImportTargetField>
): string {
  const headers = Object.entries(mapping)
    .filter(([, mappedField]) => mappedField === 'additionalNotes')
    .map(([header]) => header);
  if (headers.length <= 1) {
    return headers[0] ? String(row[headers[0]] ?? '').trim() : '';
  }
  return headers
    .map((header) => {
      const val = String(row[header] ?? '').trim();
      return val ? `${header}: ${val}` : '';
    })
    .filter(Boolean)
    .join(' | ');
}

export function normalizeImportedLeadStatus(raw: unknown): LeadStatusKey {
  const val = String(raw ?? '').trim().toLowerCase();
  if (!val) return 'new';
  if (/not\s*interest|declin|reject/.test(val)) return 'not_interested';
  if (/complet|deliver|live|done/.test(val)) return 'completed';
  if (/deal|won|closed/.test(val)) return 'deal';
  if (/pend|callback|call\s*back/.test(val)) return 'pending';
  if (/follow\s*up|followed|contacted|called|sent/.test(val)) return 'contacted';
  return 'new';
}

const MONTH_ABBR_MAP: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

const INDIAN_STATES_AND_UTS = new Set([
  'andhra pradesh',
  'arunachal pradesh',
  'assam',
  'bihar',
  'chhattisgarh',
  'goa',
  'gujarat',
  'haryana',
  'himachal pradesh',
  'jharkhand',
  'karnataka',
  'kerala',
  'madhya pradesh',
  'maharashtra',
  'manipur',
  'meghalaya',
  'mizoram',
  'nagaland',
  'odisha',
  'orissa',
  'punjab',
  'rajasthan',
  'sikkim',
  'tamil nadu',
  'telangana',
  'tripura',
  'uttar pradesh',
  'uttarakhand',
  'west bengal',
  'delhi',
  'new delhi',
  'chandigarh',
  'puducherry',
  'jammu and kashmir',
  'jammu & kashmir',
  'ladakh',
  'andaman and nicobar islands',
  'dadra and nagar haveli and daman and diu',
  'lakshadweep',
]);

function isRepeatedHeaderRow(rawRow: unknown[], headers: string[]): boolean {
  const cells = rawRow.map((c) => String(c ?? '').trim().toLowerCase());
  const normalizedHeaders = headers.map((h) => h.trim().toLowerCase());
  let exactMatches = 0;
  for (let i = 0; i < Math.min(cells.length, normalizedHeaders.length); i++) {
    if (cells[i] && cells[i] === normalizedHeaders[i]) {
      exactMatches++;
    }
  }
  if (exactMatches >= 3) return true;
  if (cells[0] === 'client name' && cells[1] === 'business name') return true;
  if (cells[0] === 'lead id' && cells[1] === 'date added' && cells[2] === 'business name') return true;
  return false;
}

function parseOptionalIsoDate(raw: unknown): string | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 80000) {
    const utcMs = Math.round((raw - 25569) * 86400 * 1000);
    const dt = new Date(utcMs);
    if (!Number.isNaN(dt.getTime())) {
      const yyyy = dt.getUTCFullYear();
      const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(dt.getUTCDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}T09:00:00.000Z`;
    }
  }
  const text = String(raw ?? '').trim();
  if (!text) return null;
  if (/^\d{5}(\.\d+)?$/.test(text)) {
    return parseOptionalIsoDate(Number(text));
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return `${text}T09:00:00.000Z`;
  }
  const dmyMatch = text.match(/^(\d{1,2})[-/\s]([A-Za-z]{3,9})[-/\s](\d{4})$/);
  if (dmyMatch) {
    const dd = dmyMatch[1].padStart(2, '0');
    const mm = MONTH_ABBR_MAP[dmyMatch[2].slice(0, 3).toLowerCase()];
    const yyyy = dmyMatch[3];
    if (mm) {
      return `${yyyy}-${mm}-${dd}T09:00:00.000Z`;
    }
  }
  const dt = new Date(text);
  return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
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
    .map((p) => p.replace(/\b\d{6}\b/g, '').trim())
    .filter((p) => p && p.toLowerCase() !== 'india');
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];
  const last = parts[parts.length - 1];
  if (INDIAN_STATES_AND_UTS.has(last.toLowerCase())) {
    return parts[parts.length - 2];
  }
  return last;
}

function extractUrlFromText(text: string): string {
  const match = text.match(/https?:\/\/[^\s)]+/i);
  return match ? match[0] : '';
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
    const businessName = repairMojibakeText(
      String(getMappedValue(rawRow, mapping, 'businessName') ?? '').trim()
    );
    const contactName = repairMojibakeText(
      String(getMappedValue(rawRow, mapping, 'contactName') ?? '').trim()
    );
    const rawPrimary = getMappedValue(rawRow, mapping, 'mobile');
    const rawAlt = getMappedValue(rawRow, mapping, 'alternateMobile');
    const phones = extractNormalizedPhones(rawPrimary, rawAlt);

    const fullAddress = repairMojibakeText(
      String(getMappedValue(rawRow, mapping, 'fullAddress') ?? '').trim()
    );
    const explicitCity = repairMojibakeText(
      String(getMappedValue(rawRow, mapping, 'city') ?? '').trim()
    );
    const city = explicitCity || extractCityFallback(fullAddress);

    const rawRating = parseOptionalNumber(getMappedValue(rawRow, mapping, 'rating'));
    const rating = rawRating !== null ? Math.min(5, Math.max(0, rawRating)) : null;
    const rawReviews = parseOptionalNumber(getMappedValue(rawRow, mapping, 'reviewCount'));
    const reviewCount = rawReviews !== null ? Math.max(0, Math.round(rawReviews)) : null;

    const gbpUrl = String(getMappedValue(rawRow, mapping, 'gbpUrl') ?? '').trim();
    const gbpInfo = String(getMappedValue(rawRow, mapping, 'gbpInfo') ?? '').trim();
    const explicitWebsiteUrl = String(getMappedValue(rawRow, mapping, 'websiteUrl') ?? '').trim();
    const websiteUrl = explicitWebsiteUrl || extractUrlFromText(gbpInfo);
    const leadSource = String(getMappedValue(rawRow, mapping, 'leadSource') ?? '').trim() || defaultSource;
    const leadStatus = normalizeImportedLeadStatus(getMappedValue(rawRow, mapping, 'status'));
    const dateAdded = parseOptionalIsoDate(getMappedValue(rawRow, mapping, 'dateAdded'));
    const expectedPackageName =
      String(getMappedValue(rawRow, mapping, 'expectedPackageName') ?? '').trim() || null;
    const additionalNotes = getJoinedAdditionalNotes(rawRow, mapping);

    const baseRow: Omit<AnalyzedImportRow, 'status' | 'reason' | 'matchedLeadId' | 'matchedBusinessName' | 'nameMismatchConflict' | 'resolution'> = {
      rowNumber,
      businessName,
      contactName,
      rawPhone: String(rawPrimary ?? '').trim(),
      normalizedPhone: phones.primary.normalized,
      mobileDisplay: phones.primary.display,
      alternatePhone: phones.alternate?.normalized ?? '',
      allNormalizedPhones: phones.allNormalized,
      businessCategory: normalizeBusinessCategory(
        String(getMappedValue(rawRow, mapping, 'businessCategory') ?? '')
      ),
      fullAddress,
      city,
      gbpInfo,
      rating,
      reviewCount,
      gbpUrl,
      websiteUrl,
      leadSource,
      leadStatus,
      dateAdded,
      expectedPackageName,
      additionalNotes,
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
