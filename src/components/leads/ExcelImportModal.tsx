import React, { useMemo, useState } from 'react';
import {
  CheckCircle,
  FileXls,
  Info,
  SpinnerGap,
  UploadSimple,
  Warning,
} from '@phosphor-icons/react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  analyzeImportRows,
  autoMapSpreadsheetColumns,
  IMPORT_FIELD_OPTIONS,
  parseSpreadsheetFile,
  parseSpreadsheetText,
  type AnalyzedImportRow,
  type DuplicateResolutionAction,
  type ExistingPhoneEntry,
  type ImportPreviewSummary,
  type LeadImportTargetField,
  type ParsedSpreadsheet,
} from '../../lib/excel';
import { parsePdfLeadsFile } from '../../lib/pdfImport';
import { commitExcelImport, fetchAllPhoneIndex } from '../../services/leadsService';
import { formatFirebaseError } from '../../services/collections';
import type { StaffDirectoryItem } from '../../types/domain';
import { Modal } from '../ui/Modal';

interface ExcelImportModalProps {
  open: boolean;
  onClose: () => void;
  staffDirectory: StaffDirectoryItem[];
}

type ImportStep = 'upload' | 'map' | 'preview';

export function ExcelImportModal({ open, onClose, staffDirectory }: ExcelImportModalProps) {
  const { profile, isOwner } = useAuth();
  const { pushToast } = useToast();

  const [step, setStep] = useState<ImportStep>('upload');
  const [parsed, setParsed] = useState<ParsedSpreadsheet | null>(null);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [mapping, setMapping] = useState<Record<string, LeadImportTargetField>>({});
  const [defaultSource, setDefaultSource] = useState('Excel Import');
  const [assigneeEmail, setAssigneeEmail] = useState<string>('');
  const [pastedText, setPastedText] = useState('');
  const [preview, setPreview] = useState<ImportPreviewSummary | null>(null);
  const [previewFilter, setPreviewFilter] = useState<'all' | 'new' | 'duplicates' | 'conflicts' | 'invalid'>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeStaff = staffDirectory.filter((s) => s.status === 'active');

  const resetAll = () => {
    setStep('upload');
    setParsed(null);
    setSelectedSheet('');
    setMapping({});
    setPastedText('');
    setPreview(null);
    setPreviewFilter('all');
    setError(null);
    setLoading(false);
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const applyParsedWorkbook = (sheetData: ParsedSpreadsheet) => {
    if (sheetData.sheetNames.length === 0) {
      throw new Error('The uploaded data contains no sheets.');
    }
    const firstSheet = sheetData.sheetNames[0];
    const sheet = sheetData.sheets[firstSheet];
    if (!sheet || sheet.rows.length === 0) {
      throw new Error('No lead data rows were found.');
    }
    setParsed(sheetData);
    setSelectedSheet(firstSheet);
    setMapping(autoMapSpreadsheetColumns(sheet.headers));
    setStep('map');
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setLoading(true);
    try {
      const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
      const sheetData = isPdf ? await parsePdfLeadsFile(file) : await parseSpreadsheetFile(file);
      applyParsedWorkbook(sheetData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse Excel, CSV, or PDF file.');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const handleTextImport = () => {
    setError(null);
    try {
      const sheetData = parseSpreadsheetText(pastedText, `pasted-leads-${new Date().toISOString().slice(0, 10)}.csv`);
      applyParsedWorkbook(sheetData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse pasted CSV text.');
    }
  };

  const handleSheetChange = (sheetName: string) => {
    if (!parsed) return;
    setSelectedSheet(sheetName);
    const sheet = parsed.sheets[sheetName];
    if (sheet) {
      setMapping(autoMapSpreadsheetColumns(sheet.headers));
    }
  };

  const currentSheet = parsed && selectedSheet ? parsed.sheets[selectedSheet] : null;
  const hasBusinessMapped = Object.values(mapping).includes('businessName');
  const hasMobileMapped = Object.values(mapping).includes('mobile');

  const runDuplicateCheckPreview = async () => {
    if (!currentSheet) return;
    if (!hasBusinessMapped || !hasMobileMapped) {
      setError('Please map both Business Name and Mobile Number before checking duplicates.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const phoneIndex: Map<string, ExistingPhoneEntry> = await fetchAllPhoneIndex();
      const summary = analyzeImportRows(currentSheet.rows, mapping, phoneIndex, defaultSource);
      setPreview(summary);
      setStep('preview');
    } catch (err) {
      setError(formatFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  const setRowResolution = (rowNumber: number, resolution: DuplicateResolutionAction) => {
    setPreview((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        rows: prev.rows.map((row) =>
          row.rowNumber === rowNumber ? { ...row, resolution } : row
        ),
      };
    });
  };

  const setAllConflictsResolution = (resolution: DuplicateResolutionAction) => {
    setPreview((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        rows: prev.rows.map((row) =>
          row.status === 'duplicate_db' && row.nameMismatchConflict
            ? { ...row, resolution }
            : row
        ),
      };
    });
  };

  const handleConfirmImport = async () => {
    if (!profile || !parsed || !preview) return;
    setError(null);
    setLoading(true);
    try {
      const assignee = assigneeEmail
        ? activeStaff.find((s) => s.id === assigneeEmail) ?? null
        : null;
      const batchRecord = await commitExcelImport(
        profile,
        parsed.fileName,
        mapping,
        preview.rows,
        assignee
      );
      pushToast({
        title: 'Import completed safely',
        description: `${batchRecord.addedCount} added, ${batchRecord.duplicateCount} duplicates skipped, ${batchRecord.updatedCount} updated.`,
        tone: 'success',
      });
      handleClose();
    } catch (err) {
      setError(formatFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  const filteredPreviewRows = useMemo<AnalyzedImportRow[]>(() => {
    if (!preview) return [];
    return preview.rows.filter((row) => {
      if (previewFilter === 'new') return row.status === 'new';
      if (previewFilter === 'duplicates')
        return row.status === 'duplicate_db' || row.status === 'duplicate_sheet';
      if (previewFilter === 'conflicts')
        return row.status === 'duplicate_db' && row.nameMismatchConflict;
      if (previewFilter === 'invalid') return row.status === 'invalid';
      return true;
    });
  }, [preview, previewFilter]);

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Import Business Leads (Excel, CSV, or PDF)"
      subtitle="Supports Excel, CSV, text paste, and readable PDF lead lists with +91 phone cleanup and duplicate prevention."
      maxWidthClass="max-w-5xl"
    >
      <div className="space-y-5">
        {/* Stepper */}
        <ol className="flex flex-wrap items-center gap-2 text-xs font-medium border-b border-slate-200 dark:border-slate-800 pb-3">
          <li className={`px-3 py-1 rounded-full ${step === 'upload' ? 'bg-blue-700 text-white' : 'wll-subtle text-slate-600 dark:text-slate-300'}`}>
            1. Upload File
          </li>
          <li className={`px-3 py-1 rounded-full ${step === 'map' ? 'bg-blue-700 text-white' : 'wll-subtle text-slate-600 dark:text-slate-300'}`}>
            2. Match Columns
          </li>
          <li className={`px-3 py-1 rounded-full ${step === 'preview' ? 'bg-blue-700 text-white' : 'wll-subtle text-slate-600 dark:text-slate-300'}`}>
            3. Duplicate Preview &amp; Confirm
          </li>
        </ol>

        {error && (
          <div role="alert" className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-4 py-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {step === 'upload' && (
          <div className="space-y-4">
            <label
              htmlFor="excel-upload-input"
              className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-600 p-10 cursor-pointer transition-colors text-center"
            >
              <div className="h-12 w-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center">
                {loading ? (
                  <SpinnerGap size={26} className="animate-spin" aria-hidden="true" />
                ) : (
                  <FileXls size={26} weight="duotone" aria-hidden="true" />
                )}
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold">
                  Click to choose an Excel, CSV, or PDF file (.xlsx, .xls, .csv, .pdf)
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Existing lead statuses, call notes, assignments, and history will never be overwritten.
                </p>
              </div>
              <input
                id="excel-upload-input"
                type="file"
                accept=".xlsx,.xls,.csv,.tsv,.txt,.pdf"
                onChange={handleFilePick}
                className="visually-hidden"
              />
            </label>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="csv-paste-input" className="text-xs font-semibold">
                  Or paste raw CSV / Excel copied text directly
                </label>
                <span className="text-[11px] text-slate-500">Include header row (e.g. Business Name, Phone, Status)</span>
              </div>
              <textarea
                id="csv-paste-input"
                rows={4}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="Paste CSV text here..."
                className="wll-input font-mono text-xs"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleTextImport}
                  disabled={!pastedText.trim()}
                  className="rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-50 px-4 py-2 text-xs font-semibold"
                >
                  Parse Pasted CSV &amp; Match Columns
                </button>
              </div>
            </div>

            <div className="rounded-xl wll-subtle p-4 text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <p className="font-semibold text-slate-800 dark:text-slate-100">
                How duplicate prevention works
              </p>
              <p>
                Numbers like <code className="font-mono">9876543210</code>,{' '}
                <code className="font-mono">+91 98765-43210</code>,{' '}
                <code className="font-mono">09876543210</code>, and{' '}
                <code className="font-mono">919876543210</code> normalize to the exact same key before
                comparing inside your file and against the database.
              </p>
            </div>
          </div>
        )}

        {step === 'map' && parsed && currentSheet && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {parsed.sheetNames.length > 1 && (
                <div className="space-y-1">
                  <label htmlFor="sheet-select" className="block text-xs font-semibold">
                    Worksheet Tab
                  </label>
                  <select
                    id="sheet-select"
                    value={selectedSheet}
                    onChange={(e) => handleSheetChange(e.target.value)}
                    className="wll-input"
                  >
                    {parsed.sheetNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="import-default-source" className="block text-xs font-semibold">
                  Default Lead Source
                </label>
                <input
                  id="import-default-source"
                  type="text"
                  value={defaultSource}
                  onChange={(e) => setDefaultSource(e.target.value)}
                  className="wll-input"
                />
              </div>

              {isOwner && (
                <div className="space-y-1">
                  <label htmlFor="import-assignee" className="block text-xs font-semibold">
                    Assign New Leads To (Optional)
                  </label>
                  <select
                    id="import-assignee"
                    value={assigneeEmail}
                    onChange={(e) => setAssigneeEmail(e.target.value)}
                    className="wll-input"
                  >
                    <option value="">Leave Unassigned</option>
                    {activeStaff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="wll-subtle px-4 py-2.5 text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
                <span>Match your columns ({currentSheet.rows.length} rows detected)</span>
                <span
                  className={
                    hasBusinessMapped && hasMobileMapped
                      ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                      : 'text-red-600 dark:text-red-400 font-semibold'
                  }
                >
                  {hasBusinessMapped && hasMobileMapped
                    ? '✓ Business Name & Mobile Number matched'
                    : `Required: ${!hasBusinessMapped ? 'Business Name' : ''}${!hasBusinessMapped && !hasMobileMapped ? ' + ' : ''}${!hasMobileMapped ? 'Mobile Number' : ''}`}
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                {currentSheet.headers.map((header) => {
                  const sampleVal = String(currentSheet.rows[0]?.[header] ?? '').slice(0, 80);
                  return (
                    <div
                      key={header}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 items-center px-4 py-2.5 text-sm"
                    >
                      <div className="sm:col-span-4 min-w-0">
                        <p className="font-medium truncate">{header}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          Sample: {sampleVal || '—'}
                        </p>
                      </div>
                      <div className="sm:col-span-8">
                        <select
                          aria-label={`Map column ${header}`}
                          value={mapping[header] ?? 'ignore'}
                          onChange={(e) =>
                            setMapping((prev) => ({
                              ...prev,
                              [header]: e.target.value as LeadImportTargetField,
                            }))
                          }
                          className="wll-input"
                        >
                          {IMPORT_FIELD_OPTIONS.map((opt) => (
                            <option key={opt.key} value={opt.key}>
                              {opt.label}
                              {opt.required ? ' *' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep('upload')}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Choose Another File
              </button>
              <button
                type="button"
                onClick={runDuplicateCheckPreview}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white px-5 py-2 text-sm font-semibold"
              >
                {loading && <SpinnerGap size={16} className="animate-spin" aria-hidden="true" />}
                Check Duplicates &amp; Preview
              </button>
            </div>
          </div>
        )}

        {step === 'preview' && preview && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="rounded-xl wll-subtle p-3">
                <p className="text-[11px] text-slate-500">Total Rows</p>
                <p className="text-lg font-bold font-mono">{preview.totalRows}</p>
              </div>
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 p-3">
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300">New Leads</p>
                <p className="text-lg font-bold font-mono text-emerald-800 dark:text-emerald-200">
                  {preview.newRows}
                </p>
              </div>
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 p-3">
                <p className="text-[11px] text-amber-700 dark:text-amber-300">Duplicates</p>
                <p className="text-lg font-bold font-mono text-amber-800 dark:text-amber-200">
                  {preview.duplicateDbCount + preview.duplicateSheetCount}
                </p>
              </div>
              <div className="rounded-xl bg-orange-50 dark:bg-orange-950/50 border border-orange-200 dark:border-orange-900 p-3">
                <p className="text-[11px] text-orange-700 dark:text-orange-300">Name Conflicts</p>
                <p className="text-lg font-bold font-mono text-orange-800 dark:text-orange-200">
                  {preview.conflictCount}
                </p>
              </div>
              <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 p-3">
                <p className="text-[11px] text-red-700 dark:text-red-300">Invalid Rows</p>
                <p className="text-lg font-bold font-mono text-red-800 dark:text-red-200">
                  {preview.invalidCount}
                </p>
              </div>
            </div>

            {preview.conflictCount > 0 && isOwner && (
              <div className="rounded-xl border border-orange-200 dark:border-orange-900 bg-orange-50 dark:bg-orange-950/40 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-start gap-2">
                  <Warning size={18} className="text-orange-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="text-orange-950 dark:text-orange-200">
                    <strong>{preview.conflictCount}</strong> row(s) match an existing mobile number
                    under a different business name. By default they are skipped to protect existing
                    records.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAllConflictsResolution('skip')}
                    className="rounded-md border border-orange-300 dark:border-orange-800 px-2.5 py-1 font-medium hover:bg-orange-100 dark:hover:bg-orange-900/40"
                  >
                    Skip All Conflicts
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllConflictsResolution('update_safe_fields')}
                    className="rounded-md bg-orange-600 text-white px-2.5 py-1 font-medium hover:bg-orange-700"
                  >
                    Fill Empty Fields Only
                  </button>
                </div>
              </div>
            )}

            {preview.invalidCount > 0 && (
              <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <p className="text-red-800 dark:text-red-200">
                  <strong>{preview.invalidCount}</strong> row(s) are marked Invalid (check column matching or
                  phone formatting). {preview.newRows > 0 ? `The remaining ${preview.newRows} valid new row(s) can still be imported safely.` : ''}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewFilter('invalid')}
                    className="rounded-md border border-red-300 dark:border-red-800 px-2.5 py-1 font-medium hover:bg-red-100 dark:hover:bg-red-900/40"
                  >
                    See Exact Reason
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep('map')}
                    className="rounded-md bg-red-700 text-white px-2.5 py-1 font-medium hover:bg-red-800"
                  >
                    Fix Column Match
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ['all', `All (${preview.totalRows})`],
                  ['new', `New (${preview.newRows})`],
                  [
                    'duplicates',
                    `Duplicates (${preview.duplicateDbCount + preview.duplicateSheetCount})`,
                  ],
                  ['conflicts', `Conflicts (${preview.conflictCount})`],
                  ['invalid', `Invalid (${preview.invalidCount})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPreviewFilter(key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    previewFilter === key
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'wll-subtle text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="wll-table-region rounded-xl border border-slate-200 dark:border-slate-800 max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 wll-subtle border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-semibold">Row</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Business Name</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Normalized Phone</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Check Result</th>
                    {isOwner && <th scope="col" className="px-3 py-2 font-semibold">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredPreviewRows.slice(0, 200).map((row) => (
                    <tr key={row.rowNumber}>
                      <td className="px-3 py-2 font-mono text-slate-500">{row.rowNumber}</td>
                      <td className="px-3 py-2 font-medium">{row.businessName || '—'}</td>
                      <td className="px-3 py-2 font-mono">
                        {row.normalizedPhone || row.rawPhone || '—'}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            row.status === 'new'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : row.status === 'invalid'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {row.status === 'new' ? (
                            <CheckCircle size={14} aria-hidden="true" />
                          ) : (
                            <Info size={14} aria-hidden="true" />
                          )}
                          {row.reason}
                        </span>
                      </td>
                      {isOwner && (
                        <td className="px-3 py-2">
                          {row.status === 'duplicate_db' ? (
                            <select
                              aria-label={`Action for duplicate row ${row.rowNumber}`}
                              value={row.resolution}
                              onChange={(e) =>
                                setRowResolution(
                                  row.rowNumber,
                                  e.target.value as DuplicateResolutionAction
                                )
                              }
                              className="rounded border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1 text-xs"
                            >
                              <option value="skip">Skip (Keep Existing)</option>
                              <option value="update_safe_fields">Fill Missing Contact Info</option>
                            </select>
                          ) : (
                            <span className="text-slate-400">
                              {row.status === 'new' ? 'Add Lead' : 'Skip'}
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredPreviewRows.length > 200 && (
              <p className="text-xs text-slate-500">
                Showing first 200 rows in preview; all {filteredPreviewRows.length} matching rows
                will be processed on confirmation.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setStep('map')}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Back to Mapping
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={loading || (preview.newRows === 0 && preview.rows.every((r) => r.resolution === 'skip'))}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white px-5 py-2 text-sm font-semibold"
              >
                {loading ? (
                  <SpinnerGap size={16} className="animate-spin" aria-hidden="true" />
                ) : (
                  <UploadSimple size={16} aria-hidden="true" />
                )}
                Confirm Import ({preview.newRows} New)
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
