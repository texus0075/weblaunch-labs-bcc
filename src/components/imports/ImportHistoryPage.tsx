import { useState } from 'react';
import { DownloadSimple, Eye, FileXls } from '@phosphor-icons/react';
import { downloadImportReportCsv, downloadImportReportXlsx } from '../../lib/excel';
import { formatDateTime } from '../../lib/format';
import type { ImportBatchRecord } from '../../types/domain';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';

interface ImportHistoryPageProps {
  imports: ImportBatchRecord[];
}

export function ImportHistoryPage({ imports }: ImportHistoryPageProps) {
  const [selectedBatch, setSelectedBatch] = useState<ImportBatchRecord | null>(null);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Import History</h2>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Complete audit trail of every Excel &amp; CSV lead upload, duplicates skipped, and error reports.
        </p>
      </div>

      {imports.length === 0 ? (
        <EmptyState
          icon={<FileXls size={24} aria-hidden="true" />}
          title="No imports recorded yet"
          description="Go to Leads and click Import Excel to upload your first spreadsheet."
        />
      ) : (
        <div className="wll-surface rounded-2xl overflow-hidden">
          <div className="wll-table-region" tabIndex={0} role="region" aria-label="Excel import history table">
            <table className="w-full text-left text-sm border-collapse">
              <thead className="wll-subtle border-b border-slate-200 dark:border-slate-800 text-xs">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">File Name</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Imported At</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Imported By</th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">Total</th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">Added</th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">Duplicates</th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">Invalid</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {imports.map((batch) => (
                  <tr key={batch.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-semibold">{batch.fileName}</td>
                    <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">
                      {formatDateTime(batch.importedAt)}
                    </td>
                    <td className="px-4 py-3">{batch.importedByName}</td>
                    <td className="px-4 py-3 font-mono text-right">{batch.totalRows}</td>
                    <td className="px-4 py-3 font-mono text-right font-semibold text-emerald-700 dark:text-emerald-400">
                      {batch.addedCount}
                    </td>
                    <td className="px-4 py-3 font-mono text-right text-amber-700 dark:text-amber-400">
                      {batch.duplicateCount}
                    </td>
                    <td className="px-4 py-3 font-mono text-right text-red-600 dark:text-red-400">
                      {batch.invalidCount}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 font-medium capitalize ${
                          batch.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                        }`}
                      >
                        {batch.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedBatch(batch)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Eye size={14} aria-hidden="true" />
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadImportReportXlsx(batch)}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white px-2.5 py-1 font-medium"
                        >
                          <DownloadSimple size={14} aria-hidden="true" />
                          XLSX
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(selectedBatch)}
        onClose={() => setSelectedBatch(null)}
        title={`Import Details: ${selectedBatch?.fileName || ''}`}
        subtitle={
          selectedBatch
            ? `${selectedBatch.addedCount} added · ${selectedBatch.duplicateCount} duplicates · ${selectedBatch.invalidCount} invalid`
            : undefined
        }
        maxWidthClass="max-w-4xl"
      >
        {selectedBatch && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">
                Imported by {selectedBatch.importedByName} on {formatDateTime(selectedBatch.importedAt)}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => downloadImportReportCsv(selectedBatch)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium"
                >
                  Download CSV Report
                </button>
                <button
                  type="button"
                  onClick={() => downloadImportReportXlsx(selectedBatch)}
                  className="rounded-lg bg-blue-700 text-white px-3 py-1.5 text-xs font-semibold"
                >
                  Download Excel Report
                </button>
              </div>
            </div>

            {selectedBatch.errorMessage && (
              <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 p-3 text-xs text-red-700 dark:text-red-300">
                {selectedBatch.errorMessage}
              </div>
            )}

            <div className="wll-table-region rounded-xl border border-slate-200 dark:border-slate-800 max-h-96 overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 wll-subtle border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-semibold">Row</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Business Name</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Normalized Phone</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Outcome</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {selectedBatch.previewRows.map((row, idx) => (
                    <tr key={`${row.rowNumber}-${idx}`}>
                      <td className="px-3 py-2 font-mono">{row.rowNumber}</td>
                      <td className="px-3 py-2 font-medium">{row.businessName || '—'}</td>
                      <td className="px-3 py-2 font-mono">{row.normalizedPhone || row.rawPhone || '—'}</td>
                      <td className="px-3 py-2 capitalize">{row.outcome.replace(/_/g, ' ')}</td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{row.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
