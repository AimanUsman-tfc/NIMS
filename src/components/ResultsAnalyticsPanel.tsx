import React, { useMemo } from 'react';
import { BarChart3, TrendingUp, AlertCircle, Users } from 'lucide-react';
import { MathText, isRtlText } from './MathText';
import type { ExamResult } from '../types';

interface ResultsAnalyticsPanelProps {
  submissions: ExamResult[];
}

export const ResultsAnalyticsPanel: React.FC<ResultsAnalyticsPanelProps> = ({ submissions }) => {
  const analytics = useMemo(() => {
    const total = submissions.length;
    if (total === 0) {
      return null;
    }

    let sumPct = 0;
    let passedCount = 0;
    let highest = -1;
    let lowest = 101;

    const classMap = new Map<string, { total: number; sumPct: number; passed: number }>();
    const missedMap = new Map<
      string,
      { question: string; correctOption: string; attempts: number; missed: number }
    >();

    for (const s of submissions) {
      const pct = Number(s.percentage) || 0;
      sumPct += pct;
      if (s.passed) passedCount += 1;
      if (pct > highest) highest = pct;
      if (pct < lowest) lowest = pct;

      const cls = (s.studentClass || 'Unspecified').trim() || 'Unspecified';
      const clsEntry = classMap.get(cls) || { total: 0, sumPct: 0, passed: 0 };
      clsEntry.total += 1;
      clsEntry.sumPct += pct;
      if (s.passed) clsEntry.passed += 1;
      classMap.set(cls, clsEntry);

      if (Array.isArray(s.answerBreakdown)) {
        for (const item of s.answerBreakdown) {
          const key = (item.question || '').trim().toLowerCase();
          if (!key) continue;
          const qEntry = missedMap.get(key) || {
            question: item.question,
            correctOption: item.correctOption || '',
            attempts: 0,
            missed: 0
          };
          qEntry.attempts += 1;
          if (!item.isCorrect) qEntry.missed += 1;
          missedMap.set(key, qEntry);
        }
      }
    }

    const avgPct = Math.round(sumPct / total);
    const failedCount = total - passedCount;

    const classStats = Array.from(classMap.entries())
      .map(([className, st]) => ({
        className,
        total: st.total,
        avgPct: Math.round(st.sumPct / st.total),
        passRate: Math.round((st.passed / st.total) * 100)
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);

    const topMissed = Array.from(missedMap.values())
      .filter((m) => m.missed > 0)
      .map((m) => ({
        ...m,
        missRate: Math.round((m.missed / m.attempts) * 100)
      }))
      .sort((a, b) => b.missed - a.missed || b.missRate - a.missRate)
      .slice(0, 5);

    return {
      total,
      avgPct,
      passedCount,
      failedCount,
      highest: highest < 0 ? 0 : highest,
      lowest: lowest > 100 ? 0 : lowest,
      classStats,
      topMissed
    };
  }, [submissions]);

  if (!analytics) {
    return null;
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-5 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-indigo-600" />
          <h3 className="text-sm font-bold text-slate-900">Results Analytics</h3>
        </div>
        <span className="text-xs text-slate-500">
          Live breakdown across {analytics.total} attempt{analytics.total === 1 ? '' : 's'}
        </span>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Average</div>
          <div className="text-xl font-extrabold text-indigo-700 tabular-nums mt-0.5">
            {analytics.avgPct}%
          </div>
        </div>
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
          <div className="text-[11px] font-semibold text-emerald-700 uppercase">Passed</div>
          <div className="text-xl font-extrabold text-emerald-800 tabular-nums mt-0.5">
            {analytics.passedCount}
          </div>
        </div>
        <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-3">
          <div className="text-[11px] font-semibold text-rose-700 uppercase">Failed</div>
          <div className="text-xl font-extrabold text-rose-800 tabular-nums mt-0.5">
            {analytics.failedCount}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Highest</div>
          <div className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
            {analytics.highest}%
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Lowest</div>
          <div className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
            {analytics.lowest}%
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Class-wise Average */}
        <div className="rounded-lg border border-slate-200 p-4 space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 uppercase tracking-wide">
            <Users className="w-3.5 h-3.5 text-indigo-600" />
            <span>Class-Wise Average</span>
          </div>
          <div className="space-y-2.5">
            {analytics.classStats.map((cls) => (
              <div key={cls.className} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 truncate">{cls.className}</span>
                  <span className="text-slate-500 tabular-nums shrink-0 ml-2">
                    <strong className="text-slate-900">{cls.avgPct}%</strong> avg · {cls.passRate}% pass ({cls.total})
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      cls.avgPct >= 75
                        ? 'bg-emerald-500'
                        : cls.avgPct >= 50
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                    }`}
                    style={{ width: `${Math.max(4, Math.min(100, cls.avgPct))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Top 5 Most-Missed MCQs */}
        <div className="rounded-lg border border-slate-200 p-4 space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 uppercase tracking-wide">
            <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
            <span>Top Most-Missed MCQs</span>
          </div>
          {analytics.topMissed.length === 0 ? (
            <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
              <TrendingUp className="w-4 h-4 shrink-0" />
              <span>No missed questions recorded yet — great performance!</span>
            </div>
          ) : (
            <div className="space-y-2">
              {analytics.topMissed.map((item, idx) => {
                const rtl = isRtlText(item.question);
                return (
                  <div
                    key={idx}
                    className="flex items-start justify-between gap-3 rounded-lg bg-rose-50/50 border border-rose-100 px-3 py-2 text-xs"
                  >
                    <div
                      dir={rtl ? 'rtl' : 'ltr'}
                      className={`flex-1 min-w-0 font-medium text-slate-800 ${rtl ? 'text-right' : 'text-left'}`}
                    >
                      <span className="line-clamp-2">
                        <MathText text={item.question} />
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-bold text-rose-700 tabular-nums block">
                        {item.missRate}% missed
                      </span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {item.missed}/{item.attempts} wrong
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
