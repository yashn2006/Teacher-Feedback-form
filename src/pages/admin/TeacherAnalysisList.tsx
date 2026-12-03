import { useEffect, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MIN_RESPONSES_TO_SHOW } from '../../../shared/analysisPrivacy';
import { RatingBandBadge } from '../../components/RatingBandBadge';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateBlocks';
import { api } from '../../services/api';
import type { TeacherAnalysisFilters, TeacherAnalysisListItem } from '../../types';

type ListResult = { teachers: TeacherAnalysisListItem[] } | { error: string };

export function TeacherAnalysisList({ academicYear, semester }: TeacherAnalysisFilters) {
  const query = new URLSearchParams({ academicYear, semester }).toString();
  const [search, setSearch] = useState('');
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<(ListResult & { query: string; retry: number }) | null>(null);
  const current = result?.query === query && result.retry === retry ? result : null;

  useEffect(() => {
    let active = true;
    api.getTeacherAnalysisList({ academicYear, semester })
      .then((teachers) => {
        if (active) setResult({ query, retry, teachers });
      })
      .catch((err: unknown) => {
        if (active) setResult({ query, retry, error: err instanceof Error ? err.message : 'Unable to load teacher reports.' });
      });
    return () => { active = false; };
  }, [academicYear, semester, query, retry]);

  const term = search.trim().toLowerCase();
  const teachers = current && 'teachers' in current ? current.teachers : [];
  const matches = teachers.filter((teacher) =>
    teacher.name.toLowerCase().includes(term) || teacher.department.toLowerCase().includes(term)
  );

  return (
    <section aria-labelledby="teacher-analysis-list-heading" className="min-w-0 space-y-4">
      <div className="flex flex-col gap-4 border border-slate-300 bg-white p-4 sm:flex-row sm:items-end sm:justify-between sm:p-5">
        <div>
          <h2 id="teacher-analysis-list-heading" className="font-heading text-lg font-bold text-navy">Teacher reports</h2>
          <p className="mt-1 text-sm text-slate-600">Teachers appear here when at least one teaching assignment has {MIN_RESPONSES_TO_SHOW} or more responses.</p>
        </div>
        <div className="w-full sm:w-64 sm:shrink-0">
          <label htmlFor="teacher-report-search" className="mb-1 block text-xs font-medium text-slate-700">Search teachers</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <input
              id="teacher-report-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name or department"
              className="min-h-[44px] w-full border border-slate-400 bg-white pl-9 pr-3 text-sm text-navy"
            />
          </div>
        </div>
      </div>

      {current === null && <LoadingState label="Loading teacher reports..." />}
      {current && 'error' in current && (
        <ErrorState title="Unable to load teacher reports" message={current.error} onRetry={() => setRetry((n) => n + 1)} />
      )}
      {current && 'teachers' in current && (
        teachers.length === 0 ? (
          <EmptyState
            title={`Not enough responses yet (minimum ${MIN_RESPONSES_TO_SHOW})`}
            description="No teachers meet the minimum for the selected academic year and semester."
          />
        ) : matches.length === 0 ? (
          <EmptyState
            title="No matching teachers"
            description="Search by another name or department."
            actionLabel="Clear search"
            onAction={() => setSearch('')}
          />
        ) : (
          <div role="region" aria-label="Teacher reports table" tabIndex={0} className="max-w-full overflow-x-auto border border-slate-300 bg-white">
            <table className="w-full min-w-[540px] text-left text-sm">
              <caption className="sr-only">Teacher averages, rating bands, and visible response counts</caption>
              <thead className="border-b border-slate-300 bg-canvas text-xs font-semibold text-navy">
                <tr>
                  <th scope="col" className="px-4 py-3">Teacher</th>
                  <th scope="col" className="px-4 py-3 text-right">Overall average</th>
                  <th scope="col" className="px-4 py-3">Band</th>
                  <th scope="col" className="px-4 py-3 text-right">Responses</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {matches.map((teacher) => (
                  <tr key={teacher.id} className="hover:bg-slate-50">
                    <th scope="row" className="px-4 py-2">
                      <Link
                        to={`/admin/analysis/teachers/${encodeURIComponent(teacher.id)}?${query}`}
                        aria-label={`View report for ${teacher.name}`}
                        className="inline-flex min-h-[44px] items-center gap-2 text-teal hover:text-teal-dark"
                      >
                        <span className="min-w-0 [overflow-wrap:anywhere]">
                          <span className="font-semibold underline underline-offset-2">{teacher.name}</span>
                          <span className="mt-0.5 block text-xs font-normal text-slate-600">{teacher.department}</span>
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                      </Link>
                    </th>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-teal tabular-nums">
                      {teacher.overallAverage === null ? '—' : `${teacher.overallAverage.toFixed(2)} / 5`}
                    </td>
                    <td className="px-4 py-3">{teacher.band ? <RatingBandBadge band={teacher.band} /> : '—'}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{teacher.responseCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </section>
  );
}
