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
import { Button, Panel, StatusPill, type StatusTone } from './ui';

function statusBadge(status: TeacherImportEntityStatus) {
  const map: Record<TeacherImportEntityStatus, { tone: StatusTone; label: string }> = {
    create: { tone: 'green', label: 'New' },
    existing: { tone: 'neutral', label: 'Existing' },
    duplicate_in_file: { tone: 'purple', label: 'Duplicate' },
    error: { tone: 'red', label: 'Error' },
  };
  const cfg = map[status] ?? map.error;
  return <StatusPill tone={cfg.tone}>{cfg.label}</StatusPill>;
}

function downloadRejectedExcel(rows: TeacherImportRowResult[], filename: string) {
  const sheetRows = rows.map((r) => ({
    Row: r.rowNumber,
    teacherName: sanitizeSpreadsheetCell(r.teacherName),
    teacherDepartment: sanitizeSpreadsheetCell(r.teacherDepartment),
    className: sanitizeSpreadsheetCell(r.className),
    semester: sanitizeSpreadsheetCell(r.semester),
    subjectName: sanitizeSpreadsheetCell(r.subjectName),
    subjectType: sanitizeSpreadsheetCell(r.subjectType),
    electiveGroup: sanitizeSpreadsheetCell(r.electiveGroup ?? ''),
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
  const [dragging, setDragging] = useState(false);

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

  async function processFile(file: File) {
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

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) void processFile(file);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (busy !== null) return;
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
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
    <Panel className="p-5 sm:p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
        <div className="min-w-0">
          <h2
            id="bulk-teacher-import-heading"
            className="font-heading text-[18px] font-bold text-[#101A2E] flex items-center gap-2"
          >
            <FileSpreadsheet className="w-5 h-5 text-[#0E6E78] shrink-0" aria-hidden="true" />
            <span>Bulk teacher import</span>
          </h2>
          <p className="text-[13px] text-[#101A2E]/65 mt-1 leading-relaxed">
            One row per teacher, subject, and class. Required: teacherName, teacherDepartment,
            className, semester, subjectName. Optional: subjectType (Core, OE, Elective),
            electiveGroup, teachingMode, batch, academicYear. Emails are generated automatically for
            new teachers. No login accounts are created.
          </p>
        </div>

        <Button
          variant="secondary"
          disabled={busy !== null}
          loading={busy === 'template'}
          loadingLabel="Downloading…"
          onClick={handleDownloadTemplate}
          className="shrink-0"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>Template .xlsx</span>
        </Button>
      </div>

      {/* Drag-and-drop upload zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (busy === null) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`rounded-[16px] border-2 border-dashed p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 transition-colors ${
          dragging
            ? 'border-[#0E6E78] bg-[#E4F1F2]'
            : 'border-[#101A2E]/[0.14] bg-[#F4F7FA]'
        }`}
      >
        <div className="flex items-center gap-3.5 text-center sm:text-left flex-col sm:flex-row">
          <span className="w-11 h-11 rounded-[12px] bg-white text-[#0E6E78] shadow-panel flex items-center justify-center shrink-0">
            <Upload className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[14px] font-semibold text-[#101A2E]">
              Drop your workbook here, or choose a file
            </p>
            <p className="text-[12px] text-[#101A2E]/55 mt-0.5">
              Reads the &ldquo;{TEACHER_IMPORT_SHEET_NAME}&rdquo; sheet (.xlsx, .xls, or .csv)
            </p>
          </div>
        </div>

        <label
          className={`min-h-[44px] px-4 rounded-[12px] bg-[#0E6E78] hover:bg-[#0A565E] text-white text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors shrink-0 ${
            busy !== null ? 'opacity-60 pointer-events-none' : ''
          }`}
        >
          <Upload className="w-4 h-4" aria-hidden="true" />
          <span>{busy === 'preview' ? 'Checking file…' : 'Upload Excel / CSV'}</span>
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

      {error && (
        <div
          role="alert"
          className="rounded-[14px] bg-[#FEF3F2] px-4 py-3.5 text-[#B42318] text-[14px]"
        >
          {error}
        </div>
      )}

      {commitResult && (
        <div
          role="status"
          className="rounded-[16px] bg-[#E8F5ED] p-4 text-[#17643A] text-[14px] space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Import saved in a single transaction.</p>
              <p className="tabular-nums text-[13px] text-[#17643A]/90">
                Created: <strong>{commitResult.created.teachers}</strong> teacher(s),{' '}
                <strong>{commitResult.created.classes}</strong> class(es),{' '}
                <strong>{commitResult.created.subjects}</strong> subject(s),{' '}
                <strong>{commitResult.created.assignments}</strong> assignment(s). Skipped
                existing/duplicate assignments: <strong>{commitResult.skippedAssignments}</strong>.
                {commitResult.rejected.length > 0 && (
                  <>
                    {' '}
                    Rejected rows:{' '}
                    <strong className="text-[#B42318]">{commitResult.rejected.length}</strong>.
                  </>
                )}
              </p>
            </div>
          </div>
          {commitResult.rejected.length > 0 && (
            <Button
              variant="danger-subtle"
              size="sm"
              onClick={() =>
                downloadRejectedExcel(commitResult.rejected, 'SIES_Teacher_Import_Rejected_Rows.xlsx')
              }
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download rejected rows (.xlsx)</span>
            </Button>
          )}
        </div>
      )}

      {preview && (
        <div className="border-t border-[#101A2E]/[0.07] pt-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-heading text-[17px] font-bold text-[#101A2E]">
                Import preview (nothing saved yet)
              </h3>
              <p className="text-[13px] text-[#101A2E]/60 mt-0.5 tabular-nums">
                {uploadFilename} · {preview.summary.totalRows} rows scanned ·{' '}
                <strong className="text-[#17643A]">{preview.summary.validRows} valid</strong> ·{' '}
                <strong className="text-[#B42318]">{preview.summary.errorRows} errors</strong> ·{' '}
                <strong className="text-[#5B358D]">{preview.summary.warningCount} warning(s)</strong>
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleDiscard}
              disabled={busy === 'commit'}
              aria-label="Discard upload preview"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Discard</span>
            </Button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-[13px] tabular-nums">
            <div className="rounded-[14px] bg-[#F4F7FA] p-3.5">
              <p className="text-[12px] font-medium text-[#101A2E]/55">Teachers</p>
              <p className="mt-1 font-semibold text-[#101A2E]">
                {preview.summary.teachers.create} new · {preview.summary.teachers.existing} existing
              </p>
            </div>
            <div className="rounded-[14px] bg-[#F4F7FA] p-3.5">
              <p className="text-[12px] font-medium text-[#101A2E]/55">Classes</p>
              <p className="mt-1 font-semibold text-[#101A2E]">
                {preview.summary.classes.create} new · {preview.summary.classes.existing} existing
              </p>
            </div>
            <div className="rounded-[14px] bg-[#F4F7FA] p-3.5">
              <p className="text-[12px] font-medium text-[#101A2E]/55">Subjects</p>
              <p className="mt-1 font-semibold text-[#101A2E]">
                {preview.summary.subjects.create} new · {preview.summary.subjects.existing} existing
              </p>
            </div>
            <div className="rounded-[14px] bg-[#F4F7FA] p-3.5">
              <p className="text-[12px] font-medium text-[#101A2E]/55">Assignments</p>
              <p className="mt-1 font-semibold text-[#101A2E]">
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
              className="rounded-[14px] bg-[#F3EEFA] p-4 space-y-2 text-[#5B358D]"
            >
              <p className="flex items-center gap-2 font-semibold text-[14px]">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Warnings ({preview.summary.warningCount})</span>
              </p>
              <ul className="space-y-1 text-[12px] tabular-nums">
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
              className="rounded-[14px] bg-[#FEF3F2] p-4 space-y-3 text-[#B42318]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 font-semibold text-[14px]">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Rejected rows ({invalidRows.length} excluded from import)</span>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    downloadRejectedExcel(invalidRows, 'SIES_Teacher_Import_Rejected_Rows.xlsx')
                  }
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download rejected rows (.xlsx)</span>
                </Button>
              </div>
              <ul className="space-y-1 text-[12px] tabular-nums">
                {invalidRows.map((row) => (
                  <li key={`err-${row.rowNumber}`}>
                    Row {row.rowNumber} ({row.teacherName || '—'}): {row.errors.join(' · ')}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-[16px] border border-[#101A2E]/[0.08] overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="bg-[#F4F7FA] text-[12px] font-semibold text-[#101A2E]/60">
                <tr>
                  <th className="py-3 px-3.5">Row</th>
                  <th className="py-3 px-3.5">Teacher</th>
                  <th className="py-3 px-3.5">Class &amp; semester</th>
                  <th className="py-3 px-3.5">Subject</th>
                  <th className="py-3 px-3.5">Mode / batch / year</th>
                  <th className="py-3 px-3.5">Status</th>
                  <th className="py-3 px-3.5">Messages</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#101A2E]/[0.06]">
                {preview.rows.map((row) => (
                  <tr
                    key={row.rowNumber}
                    className={row.valid ? 'bg-white' : 'bg-[#FEF3F2]/60'}
                  >
                    <td className="py-3 px-3.5 tabular-nums text-[#101A2E]/60">
                      {row.rowNumber}
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-[#101A2E]">
                          {row.teacherName || '—'}
                        </span>
                        {statusBadge(row.teacherStatus)}
                      </div>
                      <p className="text-[12px] text-[#101A2E]/55 mt-0.5">
                        {row.teacherDepartment || '—'}
                        {row.teacherStatus === 'create' && row.email && (
                          <>
                            {' · '}
                            <span className="text-[#0E6E78] font-medium">{row.email}</span>
                            <span> (generated)</span>
                          </>
                        )}
                        {row.teacherStatus === 'existing' && (
                          <>
                            {' · '}
                            {row.email ? <span>{row.email}</span> : <span>No email on file</span>}
                          </>
                        )}
                      </p>
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-[#101A2E]">{row.className || '—'}</span>
                        {statusBadge(row.classStatus)}
                      </div>
                      <p className="text-[12px] text-[#101A2E]/55 mt-0.5">{row.semester || '—'}</p>
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-[#101A2E]">{row.subjectName || '—'}</span>
                        {statusBadge(row.subjectStatus)}
                        {row.subjectType && row.subjectType !== 'Core' && (
                          <StatusPill tone={row.subjectType === 'OE' ? 'teal' : 'purple'}>
                            {row.electiveGroup ? `${row.subjectType} · ${row.electiveGroup}` : row.subjectType}
                          </StatusPill>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3.5 text-[12px]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-[#101A2E]">{row.teachingMode || '—'}</span>
                        {statusBadge(row.assignmentStatus)}
                      </div>
                      <p className="text-[#101A2E]/55 mt-0.5 tabular-nums">
                        {row.batch ? `Batch ${row.batch}` : 'Whole class'} · {row.academicYear}
                      </p>
                    </td>
                    <td className="py-3 px-3.5">
                      <StatusPill tone={row.valid ? 'green' : 'red'}>
                        {row.valid ? 'Valid' : 'Rejected'}
                      </StatusPill>
                    </td>
                    <td className="py-3 px-3.5 text-[12px] max-w-[260px]">
                      {row.errors.length > 0 && (
                        <p className="text-[#B42318] font-medium">{row.errors.join('; ')}</p>
                      )}
                      {row.warnings.length > 0 && (
                        <p className="text-[#5B358D] mt-0.5">{row.warnings.join('; ')}</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end">
            <Button
              variant="navy"
              size="lg"
              disabled={preview.summary.validRows === 0 || busy !== null}
              loading={busy === 'commit'}
              loadingLabel="Saving valid rows…"
              onClick={handleConfirmImport}
            >
              Confirm import ({preview.summary.validRows} valid row
              {preview.summary.validRows === 1 ? '' : 's'})
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
}
