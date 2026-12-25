import React, { useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { AlertCircle, Download, Upload, X } from 'lucide-react';
import { api } from '../services/api';
import type {
  StudentChoiceImportCommitPayload,
  StudentChoiceImportPreviewPayload,
  StudentChoiceImportRowInput,
} from '../types';
import { Button, Sheet, StatusPill } from './ui';

interface ChoicesUploadSheetProps {
  open: boolean;
  onClose: () => void;
  onImported: (result: StudentChoiceImportCommitPayload) => void;
}

function normalizeHeaderKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function pickCell(row: Record<string, unknown>, aliases: string[]): string {
  const entries = Object.entries(row);
  for (const [rawKey, value] of entries) {
    if (aliases.includes(normalizeHeaderKey(rawKey))) {
      return String(value ?? '').replace(/\s+/g, ' ').trim();
    }
  }
  return '';
}

export function ChoicesUploadSheet({ open, onClose, onImported }: ChoicesUploadSheetProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [filename, setFilename] = useState('');
  const [parsedRows, setParsedRows] = useState<StudentChoiceImportRowInput[] | null>(null);
  const [preview, setPreview] = useState<StudentChoiceImportPreviewPayload | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFilename('');
    setParsedRows(null);
    setPreview(null);
    setError(null);
    setLoadingPreview(false);
    setCommitting(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [open]);

  function handleDownloadTemplate() {
    const sample = [
      {
        rollNumber: '26BMS001',
        groupName: 'Major',
        subjectName: 'Financial Management',
      },
      {
        rollNumber: '26BMS001',
        groupName: 'Minor',
        subjectName: 'Marketing Fundamentals',
      },
    ];
    const sheet = XLSX.utils.json_to_sheet(sample);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, 'Choices');
    XLSX.writeFile(workbook, 'SIES_Student_Choices_Template.xlsx');
  }

  async function processFile(file: File) {
    setError(null);
    setPreview(null);
    setParsedRows(null);
    setFilename(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!firstSheet) {
        setError('This spreadsheet has no sheets.');
        return;
      }
      const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });
      if (rawJson.length === 0) {
        setError('The uploaded file contains no data rows.');
        return;
      }

      const headers = Object.keys(rawJson[0] ?? {}).map(normalizeHeaderKey);
      const hasRoll = headers.some((h) => ['rollnumber', 'rollno', 'roll'].includes(h));
      const hasGroup = headers.some((h) =>
        ['groupname', 'electivegroup', 'choicegroup', 'group'].includes(h)
      );
      const hasSubject = headers.some((h) =>
        ['subjectname', 'subject', 'subjectcode'].includes(h)
      );
      if (!hasRoll || !hasGroup || !hasSubject) {
        setError('Required columns are missing. Include rollNumber, groupName, and subjectName.');
        return;
      }

      const rows: StudentChoiceImportRowInput[] = rawJson.map((raw, idx) => ({
        rowNumber: idx + 2,
        rollNumber: pickCell(raw, ['rollnumber', 'rollno', 'roll']),
        groupName: pickCell(raw, ['groupname', 'electivegroup', 'choicegroup', 'group']),
        subjectName: pickCell(raw, ['subjectname', 'subject', 'subjectcode']),
      }));

      setParsedRows(rows);
      setLoadingPreview(true);
      const serverPreview = await api.previewChoicesImport(rows);
      setPreview(serverPreview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read or preview choices file.');
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleCommit() {
    if (!parsedRows || !preview || preview.summary.readyRows === 0) return;
    setError(null);
    setCommitting(true);
    try {
      const result = await api.commitChoicesImport(parsedRows);
      onImported(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save uploaded choices.');
    } finally {
      setCommitting(false);
    }
  }

  function resetFile() {
    setFilename('');
    setParsedRows(null);
    setPreview(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Upload student choices"
      description="Upload rollNumber, groupName, and subjectName to update OE or Elective choices. Attendance and submitted students are never changed."
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loadingPreview || committing}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => void handleCommit()}
            disabled={!preview || preview.summary.readyRows === 0 || committing || loadingPreview}
            loading={committing}
            loadingLabel="Saving choices…"
          >
            Confirm upload ({preview?.summary.readyRows ?? 0} ready)
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-[#101A2E]/65">
            Required columns: <strong className="text-[#101A2E]">rollNumber</strong>,{' '}
            <strong className="text-[#101A2E]">groupName</strong>,{' '}
            <strong className="text-[#101A2E]">subjectName</strong>.
          </p>
          <Button variant="secondary" size="sm" onClick={handleDownloadTemplate}>
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Template .xlsx</span>
          </Button>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void processFile(file);
          }}
          className={`rounded-[16px] border-2 border-dashed p-5 flex flex-col sm:flex-row items-center justify-between gap-4 transition-colors ${
            dragging
              ? 'border-[#0E6E78] bg-[#E4F1F2]'
              : 'border-[#101A2E]/[0.14] bg-[#F4F7FA]'
          }`}
        >
          <div>
            <p className="text-[14px] font-semibold text-[#101A2E]">
              {filename || 'Drop a choices spreadsheet here, or browse'}
            </p>
            <p className="text-[12px] text-[#101A2E]/55 mt-0.5">
              Supports .xlsx, .xls, and .csv files
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {filename && (
              <Button variant="secondary" size="sm" onClick={resetFile} aria-label="Clear file">
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear</span>
              </Button>
            )}
            <label className="min-h-[42px] px-4 rounded-[12px] bg-[#0E6E78] hover:bg-[#0A565E] text-white text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors">
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Choose file</span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void processFile(file);
                }}
              />
            </label>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-[12px] bg-[#FEF3F2] px-3.5 py-2.5 text-[13px] text-[#B42318] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {loadingPreview && (
          <p className="text-[13px] text-[#101A2E]/65">Validating rows against student records…</p>
        )}

        {preview && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-[12px] tabular-nums">
              <StatusPill tone="green">{preview.summary.readyRows} ready</StatusPill>
              <StatusPill tone="neutral">{preview.summary.unchangedRows} unchanged</StatusPill>
              {preview.summary.lockedRows > 0 && (
                <StatusPill tone="purple">{preview.summary.lockedRows} locked</StatusPill>
              )}
              {preview.summary.errorRows > 0 && (
                <StatusPill tone="red">{preview.summary.errorRows} errors</StatusPill>
              )}
            </div>

            <div className="rounded-[14px] border border-[#101A2E]/[0.08] overflow-x-auto max-h-[360px]">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead className="sticky top-0 bg-[#F4F7FA] text-[12px] font-semibold text-[#101A2E]/60 z-10">
                  <tr>
                    <th className="py-2.5 px-3">Row</th>
                    <th className="py-2.5 px-3">Roll no</th>
                    <th className="py-2.5 px-3">Student</th>
                    <th className="py-2.5 px-3">Group</th>
                    <th className="py-2.5 px-3">Subject</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#101A2E]/[0.06]">
                  {preview.rows.map((row) => (
                    <tr
                      key={`${row.rowNumber}-${row.rollNumber}-${row.groupName}`}
                      className={
                        row.status === 'error'
                          ? 'bg-[#FEF3F2]/60'
                          : row.status === 'locked'
                            ? 'bg-[#F3EEFA]/50'
                            : 'bg-white'
                      }
                    >
                      <td className="py-2 px-3 tabular-nums text-[#101A2E]/55">{row.rowNumber}</td>
                      <td className="py-2 px-3 font-semibold tabular-nums text-[#101A2E]">
                        {row.rollNumber || '—'}
                      </td>
                      <td className="py-2 px-3 text-[#101A2E]/80">
                        {row.studentName ? (
                          <div>
                            <p className="font-medium text-[#101A2E]">{row.studentName}</p>
                            <p className="text-[11px] text-[#101A2E]/50">
                              {row.className} · {row.semester}
                            </p>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2 px-3 text-[#101A2E]/80">{row.groupName || '—'}</td>
                      <td className="py-2 px-3 text-[#101A2E]/80">
                        {row.resolvedSubjectName
                          ? `${row.resolvedSubjectCode} · ${row.resolvedSubjectName}`
                          : row.subjectName || '—'}
                      </td>
                      <td className="py-2 px-3">
                        <div className="space-y-1">
                          <StatusPill
                            tone={
                              row.status === 'ready'
                                ? 'green'
                                : row.status === 'locked'
                                  ? 'purple'
                                  : row.status === 'error'
                                    ? 'red'
                                    : 'neutral'
                            }
                          >
                            {row.status === 'ready'
                              ? 'Ready'
                              : row.status === 'locked'
                                ? 'Locked'
                                : row.status === 'error'
                                  ? 'Error'
                                  : 'Unchanged'}
                          </StatusPill>
                          {row.errors.length > 0 && (
                            <p className="text-[11px] text-[#B42318] leading-snug">
                              {row.errors.join(' · ')}
                            </p>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}
