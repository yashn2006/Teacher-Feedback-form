import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import type {
  TeacherImportCommitPayload,
  TeacherImportEntityStatus,
  TeacherImportPreviewPayload,
  TeacherImportRowInput,
  TeacherImportRowResult,
} from '../types';
import {
  extractTeacherImportRow,
  sanitizeSpreadsheetCell,
  TEACHER_IMPORT_MAX_ROWS,
  TEACHER_IMPORT_SHEET_NAME,
  TEACHER_IMPORT_TEMPLATE_URL,
} from '../../shared/teacherImport';

function statusBadge(status: TeacherImportEntityStatus) {
  if (status === 'create') {
    return (
      <span className="inline-block border border-emerald-700 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-900">
        New
      </span>
    );
  }
  if (status === 'existing') {
    return (
      <span className="inline-block border border-slate-400 bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
        Existing
      </span>
    );
  }
  if (status === 'duplicate_in_file') {
    return (
      <span className="inline-block border border-amber-700 bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900">
        Duplicate
      </span>
    );
  }
  return (
    <span className="inline-block border border-red-700 bg-red-50 px-1.5 py-0.5 text-[11px] font-semibold text-red-900">
      Error
    </span>
  );
}

function downloadRejectedExcel(rows: TeacherImportRowResult[], filename: string) {
  const sheetRows = rows.map((r) => ({
    Row: r.rowNumber,
    teacherName: sanitizeSpreadsheetCell(r.teacherName),
    teacherDepartment: sanitizeSpreadsheetCell(r.teacherDepartment),
    className: sanitizeSpreadsheetCell(r.className),
    semester: sanitizeSpreadsheetCell(r.semester),
    subjectName: sanitizeSpreadsheetCell(r.subjectName),
    teachingMode: sanitizeSpreadsheetCell(r.teachingMode),
    batch: sanitizeSpreadsheetCell(r.batch ?? ''),
    academicYear: sanitizeSpreadsheetCell(r.academicYear),
    errors: sanitizeSpreadsheetCell(r.errors.join('; ')),
  }));
  const ws = XLSX.utils.json_to_sheet(sheetRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rejected Rows');
  XLSX.writeFile(wb, filename);
}

export function TeacherImportPanel({ onImported }: { onImported: () => Promise<void> | void }) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadFilename, setUploadFilename] = useState('');
  const [rawRows, setRawRows] = useState<TeacherImportRowInput[] | null>(null);
  const [preview, setPreview] = useState<TeacherImportPreviewPayload | null>(null);
  const [commitResult, setCommitResult] = useState<TeacherImportCommitPayload | null>(null);
  const [busy, setBusy] = useState<'preview' | 'commit' | 'template' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleDownloadTemplate() {
    setError(null);
    setBusy('template');
    try {
      const res = await fetch(TEACHER_IMPORT_TEMPLATE_URL, { cache: 'no-store' });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || contentType.includes('text/html')) {
        throw new Error(
          'Template file not found on the server. Add SIES_Teacher_Import_Template.xlsx to public/ and try again.'
        );
      }

      const blob = await res.blob();
      const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
      if (head[0] !== 0x50 || head[1] !== 0x4b) {
        throw new Error(
          'Template file at public/SIES_Teacher_Import_Template.xlsx is not a valid Excel (.xlsx) workbook.'
        );
      }

      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement('a');
        link.href = url;
        link.download = 'SIES_Teacher_Import_Template.xlsx';
        document.body.appendChild(link);
        link.click();
        link.remove();
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download the template file.');
    } finally {
      setBusy(null);
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setCommitResult(null);
    setPreview(null);
    setRawRows(null);
    setUploadFilename(file.name);
    setBusy('preview');

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const sheet = workbook.Sheets[TEACHER_IMPORT_SHEET_NAME];
      if (!sheet) {
        throw new Error(`The uploaded workbook must contain a "${TEACHER_IMPORT_SHEET_NAME}" sheet.`);
      }

      const parsedJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: '',
      });
      if (parsedJson.length === 0) throw new Error(`The "${TEACHER_IMPORT_SHEET_NAME}" sheet is empty.`);
      if (parsedJson.length > TEACHER_IMPORT_MAX_ROWS) {
        throw new Error(`Upload at most ${TEACHER_IMPORT_MAX_ROWS} rows at a time.`);
      }

      const extracted = parsedJson.map((row, idx) => extractTeacherImportRow(row, idx + 2));
      const previewPayload = await api.previewTeacherImport(extracted);
      setRawRows(extracted);
      setPreview(previewPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse or preview the uploaded file.');
    } finally {
      setBusy(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleConfirmImport() {
    if (!rawRows || !preview || preview.summary.validRows === 0) return;
    setError(null);
    setBusy('commit');
    try {
      const result = await api.commitTeacherImport(rawRows);
      setCommitResult(result);
      setPreview(null);
      setRawRows(null);
      setUploadFilename('');
      await onImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to commit bulk teacher import.');
    } finally {
      setBusy(null);
    }
  }

  function handleDiscard() {
    setPreview(null);
    setRawRows(null);
    setUploadFilename('');
    setError(null);
  }

  const invalidRows = preview?.rows.filter((r) => !r.valid) ?? [];
  const warningRows = preview?.rows.filter((r) => r.warnings.length > 0) ?? [];

  return (
    <section
      aria-labelledby="bulk-teacher-import-heading"
      className="bg-white border border-slate-300 p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2
            id="bulk-teacher-import-heading"
            className="font-heading text-lg font-semibold text-[#0F1B2D] flex items-center gap-2"
          >
            <FileSpreadsheet className="w-5 h-5 text-[#0B6E79]" aria-hidden="true" />
            <span>Bulk Teacher Import</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            One row per teacher, subject, and class. Required:{' '}
            <span className="font-mono">teacherName</span>,{' '}
            <span className="font-mono">teacherDepartment</span>,{' '}
            <span className="font-mono">className</span>,{' '}
            <span className="font-mono">semester</span>,{' '}
            <span className="font-mono">subjectName</span>. Optional:{' '}
            <span className="font-mono">teachingMode</span>,{' '}
            <span className="font-mono">batch</span>,{' '}
            <span className="font-mono">academicYear</span>. Emails are generated automatically for new
            teachers. No login accounts are created.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={busy !== null}
            onClick={handleDownloadTemplate}
            className="min-h-[44px] px-3.5 py-2 border border-slate-400 bg-white hover:bg-slate-50 text-sm font-medium text-[#0F1B2D] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>{busy === 'template' ? 'Downloading...' : 'Template .xlsx'}</span>
          </button>

          <label
            className={`min-h-[44px] px-4 py-2 bg-[#0B6E79] hover:bg-[#08545D] text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer ${
              busy !== null ? 'opacity-60 pointer-events-none' : ''
            }`}
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>{busy === 'preview' ? 'Checking file...' : 'Upload Excel / CSV'}</span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              disabled={busy !== null}
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-4 border border-red-700 bg-red-50 text-red-900 text-sm">
          {error}
        </div>
      )}

      {commitResult && (
        <div role="status" className="p-4 border border-emerald-700 bg-emerald-50 text-emerald-950 text-sm space-y-3">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-800 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">
                Import saved in a single transaction.
              </p>
              <p className="tabular-nums text-xs sm:text-sm">
                Created: <strong>{commitResult.created.teachers}</strong> teacher(s),{' '}
                <strong>{commitResult.created.classes}</strong> class(es),{' '}
                <strong>{commitResult.created.subjects}</strong> subject(s),{' '}
                <strong>{commitResult.created.assignments}</strong> assignment(s). Skipped existing/duplicate
                assignments: <strong>{commitResult.skippedAssignments}</strong>.
                {commitResult.rejected.length > 0 && (
                  <> Rejected rows: <strong className="text-red-800">{commitResult.rejected.length}</strong>.</>
                )}
              </p>
            </div>
          </div>
          {commitResult.rejected.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() =>
                  downloadRejectedExcel(commitResult.rejected, 'SIES_Teacher_Import_Rejected_Rows.xlsx')
                }
                className="min-h-[44px] px-3.5 py-2 border border-red-700 bg-white hover:bg-red-50 text-red-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download Rejected Rows (.xlsx)</span>
              </button>
            </div>
          )}
        </div>
      )}

      {preview && (
        <div className="border-t border-slate-200 pt-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-heading text-base font-bold text-[#0F1B2D]">
                Import Preview (nothing saved yet):{' '}
                <span className="font-mono text-sm">{uploadFilename}</span>
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5 tabular-nums">
                {preview.summary.totalRows} rows scanned ·{' '}
                <strong className="text-emerald-800">{preview.summary.validRows} valid</strong> ·{' '}
                <strong className="text-red-700">{preview.summary.errorRows} errors</strong> ·{' '}
                <strong className="text-amber-800">{preview.summary.warningCount} warning(s)</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={handleDiscard}
              disabled={busy === 'commit'}
              aria-label="Discard upload preview"
              className="min-h-[44px] px-3 py-2 border border-slate-300 text-sm text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Discard</span>
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs sm:text-sm tabular-nums">
            <div className="border border-slate-300 bg-[#EDF1F5] p-3">
              <p className="text-xs uppercase font-semibold text-slate-600">Teachers</p>
              <p className="mt-1 font-semibold text-[#0F1B2D]">
                {preview.summary.teachers.create} new · {preview.summary.teachers.existing} existing
              </p>
            </div>
            <div className="border border-slate-300 bg-[#EDF1F5] p-3">
              <p className="text-xs uppercase font-semibold text-slate-600">Classes</p>
              <p className="mt-1 font-semibold text-[#0F1B2D]">
                {preview.summary.classes.create} new · {preview.summary.classes.existing} existing
              </p>
            </div>
            <div className="border border-slate-300 bg-[#EDF1F5] p-3">
              <p className="text-xs uppercase font-semibold text-slate-600">Subjects</p>
              <p className="mt-1 font-semibold text-[#0F1B2D]">
                {preview.summary.subjects.create} new · {preview.summary.subjects.existing} existing
              </p>
            </div>
            <div className="border border-slate-300 bg-[#EDF1F5] p-3">
              <p className="text-xs uppercase font-semibold text-slate-600">Assignments</p>
              <p className="mt-1 font-semibold text-[#0F1B2D]">
                {preview.summary.assignments.create} new · {preview.summary.assignments.existing} existing
                {preview.summary.assignments.skippedDuplicates > 0 &&
                  ` · ${preview.summary.assignments.skippedDuplicates} dup`}
              </p>
            </div>
          </div>

          {warningRows.length > 0 && (
            <div
              role="region"
              aria-label="Spreadsheet validation warnings"
              className="border border-amber-700 bg-amber-50 p-4 space-y-2"
            >
              <p className="flex items-center gap-2 text-amber-950 font-semibold text-sm">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Warnings ({preview.summary.warningCount})</span>
              </p>
              <ul className="space-y-1 text-xs text-amber-950 font-mono">
                {warningRows.map((row) => (
                  <li key={`warn-${row.rowNumber}`}>
                    Row {row.rowNumber} ({row.teacherName || '—'} · {row.className || '—'}):{' '}
                    {row.warnings.join(' · ')}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {invalidRows.length > 0 && (
            <div
              role="region"
              aria-label="Spreadsheet rejected rows"
              className="border border-red-700 bg-red-50 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-red-900 font-semibold text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Rejected Rows ({invalidRows.length} excluded from import)</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadRejectedExcel(invalidRows, 'SIES_Teacher_Import_Rejected_Rows.xlsx')
                  }
                  className="min-h-[44px] px-3 py-1.5 border border-red-700 bg-white text-red-900 text-xs font-semibold hover:bg-red-100 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download Rejected Rows (.xlsx)</span>
                </button>
              </div>
              <ul className="space-y-1 text-xs text-red-950 font-mono">
                {invalidRows.map((row) => (
                  <li key={`err-${row.rowNumber}`}>
                    Row {row.rowNumber} ({row.teacherName || '—'}): {row.errors.join(' · ')}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="overflow-x-auto border border-slate-300">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead className="bg-[#EDF1F5] border-b border-slate-300 text-xs uppercase text-slate-700">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Row</th>
                  <th className="py-2.5 px-3 font-semibold">Teacher</th>
                  <th className="py-2.5 px-3 font-semibold">Class &amp; Semester</th>
                  <th className="py-2.5 px-3 font-semibold">Subject</th>
                  <th className="py-2.5 px-3 font-semibold">Mode / Batch / Year</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 px-3 font-semibold">Messages</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {preview.rows.map((row) => (
                  <tr key={row.rowNumber} className={row.valid ? 'bg-white' : 'bg-red-50/70'}>
                    <td className="py-2.5 px-3 font-mono text-xs tabular-nums">{row.rowNumber}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-[#0F1B2D]">{row.teacherName || '—'}</span>
                        {statusBadge(row.teacherStatus)}
                      </div>
                      <p className="text-xs text-slate-500">
                        {row.teacherDepartment || '—'}
                        {row.teacherStatus === 'create' && row.email && (
                          <>
                            {' · '}
                            <span className="font-mono text-[#0B6E79]">{row.email}</span>
                            <span className="text-slate-500"> (generated)</span>
                          </>
                        )}
                        {row.teacherStatus === 'existing' && (
                          <>
                            {' · '}
                            {row.email ? (
                              <span className="font-mono">{row.email}</span>
                            ) : (
                              <span>No email on file</span>
                            )}
                          </>
                        )}
                      </p>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span>{row.className || '—'}</span>
                        {statusBadge(row.classStatus)}
                      </div>
                      <p className="text-xs text-slate-500">{row.semester || '—'}</p>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span>{row.subjectName || '—'}</span>
                        {statusBadge(row.subjectStatus)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-700">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span>{row.teachingMode || '—'}</span>
                        {statusBadge(row.assignmentStatus)}
                      </div>
                      <p className="text-slate-500 mt-0.5">
                        {row.batch ? `Batch ${row.batch}` : 'Whole class'} · {row.academicYear}
                      </p>
                    </td>
                    <td className="py-2.5 px-3 text-xs">
                      {row.valid ? (
                        <span className="text-emerald-800 font-semibold">Valid</span>
                      ) : (
                        <span className="text-red-800 font-semibold">Rejected</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-xs max-w-[260px]">
                      {row.errors.length > 0 && (
                        <p className="text-red-800 font-medium">{row.errors.join('; ')}</p>
                      )}
                      {row.warnings.length > 0 && (
                        <p className="text-amber-900 mt-0.5">{row.warnings.join('; ')}</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              disabled={preview.summary.validRows === 0 || busy !== null}
              onClick={handleConfirmImport}
              className="min-h-[44px] px-5 py-2.5 bg-[#0F1B2D] hover:bg-[#1A2B45] disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
            >
              {busy === 'commit'
                ? 'Saving valid rows...'
                : `Confirm Import (${preview.summary.validRows} valid row${preview.summary.validRows === 1 ? '' : 's'})`}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
