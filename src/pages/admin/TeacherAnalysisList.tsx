import { useEffect, useState } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MIN_RESPONSES_TO_SHOW } from '../../../shared/analysisPrivacy';
import { RatingBandBadge } from '../../components/RatingBandBadge';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateBlocks';
import { api } from '../../services/api';
import type { TeacherAnalysisFilters, TeacherAnalysisListItem } from '../../types';
import { InitialsAvatar, Panel } from '../../components/ui';

type ListResult = { teachers: TeacherAnalysisListItem[] } | { error: string };

export function TeacherAnalysisList({ academicYear, semester }: TeacherAnalysisFilters) {
  const query = new URLSearchParams({ academicYear, semester }).toString();
  const [search, setSearch] = useState('');
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<(ListResult & { query: string; retry: number }) | null>(
    null
  );
  const current = result?.query === query && result.retry === retry ? result : null;

  useEffect(() => {
    let active = true;
    api
      .getTeacherAnalysisList({ academicYear, semester })
      .then((teachers) => {
        if (active) setResult({ query, retry, teachers });
      })
      .catch((err: unknown) => {
        if (active) {
          setResult({
            query,
            retry,
            error: err instanceof Error ? err.message : 'Unable to load teacher reports.',
          });
        }
      });
    return () => {
      active = false;
    };
  }, [academicYear, semester, query, retry]);

  const term = search.trim().toLowerCase();
  const teachers = current && 'teachers' in current ? current.teachers : [];
  const matches = teachers.filter(
    (teacher) =>
      teacher.name.toLowerCase().includes(term) || teacher.department.toLowerCase().includes(term)
  );

  return (
    <section aria-labelledby="teacher-analysis-list-heading" className="min-w-0 space-y-4">
      <Panel className="p-4 sm:p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2
            id="teacher-analysis-list-heading"
            className="font-heading text-[18px] font-bold text-[#101A2E]"
          >
            Teacher reports
          </h2>
          <p className="mt-0.5 text-[13px] text-[#101A2E]/60">
            Teachers appear when at least one assignment has {MIN_RESPONSES_TO_SHOW} or more
            responses.
          </p>
        </div>
        <div className="w-full sm:w-64 sm:shrink-0 relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#101A2E]/40"
            aria-hidden="true"
          />
          <input
            id="teacher-report-search"
            type="search"
            aria-label="Search teachers"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Name or department…"
            className="min-h-[44px] w-full rounded-[12px] bg-[#F4F7FA] border border-[#101A2E]/[0.1] pl-10 pr-3.5 text-[14px] text-[#101A2E] placeholder:text-[#101A2E]/45 focus:bg-white focus:border-[#0E6E78] focus:ring-3 focus:ring-[#0E6E78]/14 outline-none"
          />
        </div>
      </Panel>

      {current === null && <LoadingState label="Loading teacher reports…" />}
      {current && 'error' in current && (
        <ErrorState
          title="Unable to load teacher reports"
          message={current.error}
          onRetry={() => setRetry((n) => n + 1)}
        />
      )}
      {current &&
        'teachers' in current &&
        (teachers.length === 0 ? (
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
          <Panel className="overflow-hidden">
            {/* Desktop table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-[14px]">
                <caption className="sr-only">
                  Teacher averages, rating bands, and visible response counts
                </caption>
                <thead className="bg-[#F4F7FA] text-[12px] font-semibold text-[#101A2E]/60">
                  <tr>
                    <th scope="col" className="px-5 py-3">Teacher</th>
                    <th scope="col" className="px-4 py-3 text-right">Overall average</th>
                    <th scope="col" className="px-4 py-3">Band</th>
                    <th scope="col" className="px-4 py-3 text-right">Responses</th>
                    <th scope="col" className="px-5 py-3 text-right"><span className="sr-only">Open</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#101A2E]/[0.06]">
                  {matches.map((teacher) => (
                    <tr key={teacher.id} className="hover:bg-[#F7F9FC] transition-colors">
                      <th scope="row" className="px-5 py-3 font-normal">
                        <Link
                          to={`/admin/analysis/teachers/${encodeURIComponent(teacher.id)}?${query}`}
                          className="flex items-center gap-3 group"
                        >
                          <InitialsAvatar name={teacher.name} size="md" />
                          <span className="min-w-0">
                            <span className="block font-semibold text-[#101A2E] group-hover:text-[#0E6E78] transition-colors truncate">
                              {teacher.name}
                            </span>
                            <span className="block text-[12px] text-[#101A2E]/55 truncate">
                              {teacher.department}
                            </span>
                          </span>
                        </Link>
                      </th>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-heading text-[16px] font-bold text-[#0E6E78] tabular-nums">
                        {teacher.overallAverage === null
                          ? '—'
                          : `${teacher.overallAverage.toFixed(2)} / 5`}
                      </td>
                      <td className="px-4 py-3">
                        {teacher.band ? <RatingBandBadge band={teacher.band} /> : '—'}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-[#101A2E]/75 font-medium">
                        {teacher.responseCount}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          to={`/admin/analysis/teachers/${encodeURIComponent(teacher.id)}?${query}`}
                          aria-label={`View report for ${teacher.name}`}
                          className="inline-flex w-9 h-9 rounded-full items-center justify-center text-[#101A2E]/40 hover:bg-[#E4F1F2] hover:text-[#0E6E78] transition-colors"
                        >
                          <ChevronRight className="w-4 h-4" aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked rows */}
            <div className="sm:hidden divide-y divide-[#101A2E]/[0.06]">
              {matches.map((teacher) => (
                <Link
                  key={teacher.id}
                  to={`/admin/analysis/teachers/${encodeURIComponent(teacher.id)}?${query}`}
                  className="p-4 flex items-center justify-between gap-3 hover:bg-[#F7F9FC] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <InitialsAvatar name={teacher.name} size="md" />
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold text-[#101A2E] truncate">
                        {teacher.name}
                      </p>
                      <p className="text-[12px] text-[#101A2E]/55 truncate">
                        {teacher.department} · {teacher.responseCount} responses
                      </p>
                      {teacher.band && (
                        <div className="mt-1.5">
                          <RatingBandBadge band={teacher.band} />
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-heading text-[16px] font-bold text-[#0E6E78] tabular-nums">
                      {teacher.overallAverage === null ? '—' : teacher.overallAverage.toFixed(2)}
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#101A2E]/35" aria-hidden="true" />
                  </div>
                </Link>
              ))}
            </div>
          </Panel>
        ))}
    </section>
  );
}
