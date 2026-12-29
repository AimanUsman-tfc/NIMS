import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  FileText,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Square,
  X,
  XCircle
} from 'lucide-react';
import { MathText, isRtlText } from './MathText';
import { formatTime } from '../utils/examHelpers';
import { computeIntegrityStatus } from '../utils/antiCheat';
import type { ExamResult } from '../types';

interface StudentResultSheetModalProps {
  result: ExamResult;
  onClose: () => void;
}

function sanitizeFileSegment(value: string): string {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}

export const StudentResultSheetModal: React.FC<StudentResultSheetModalProps> = ({
  result,
  onClose
}) => {
  const breakdown = useMemo(
    () => (Array.isArray(result.answerBreakdown) ? result.answerBreakdown : []),
    [result.answerBreakdown]
  );

  const [instituteName, setInstituteName] = useState(
    'NIMS (Nimble Institute of Modern Studies)'
  );
  const [includeBreakdown, setIncludeBreakdown] = useState<boolean>(breakdown.length > 0);
  const [onlyIncorrect, setOnlyIncorrect] = useState<boolean>(false);
  const [includeIntegrity, setIncludeIntegrity] = useState<boolean>(true);

  const referenceCode = useMemo(() => {
    const base = `${result.testId}-${result.studentRollNo}-${result.submittedAt}`;
    let hash = 2166136261;
    for (let i = 0; i < base.length; i++) {
      hash ^= base.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `NIMS-RES-${(hash >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
  }, [result.testId, result.studentRollNo, result.submittedAt]);

  const submittedDateText = useMemo(() => {
    if (!result.submittedAt) return '—';
    return new Date(result.submittedAt).toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  }, [result.submittedAt]);

  const issuedDateText = useMemo(
    () =>
      new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      }),
    []
  );

  const integrityStatus = useMemo(
    () =>
      result.integrityStatus ||
      computeIntegrityStatus(
        result.tabWarnings || 0,
        result.minorEventsCount || 0,
        result.fastAnswersCount || 0
      ),
    [
      result.integrityStatus,
      result.tabWarnings,
      result.minorEventsCount,
      result.fastAnswersCount
    ]
  );

  const totalQuestions = Math.max(0, result.totalQuestions || 0);
  const correctCount = Math.max(0, result.correctAnswers || 0);
  const incorrectCount = Math.max(0, totalQuestions - correctCount);
  const passingPct = result.passingPercentage ?? 80;
  const correctShare = totalQuestions > 0 ? Math.min(100, (correctCount / totalQuestions) * 100) : 0;

  const displayedBreakdown = useMemo(() => {
    const indexed = breakdown.map((item, idx) => ({ item, number: idx + 1 }));
    if (onlyIncorrect) {
      return indexed.filter(({ item }) => !item.isCorrect);
    }
    return indexed;
  }, [breakdown, onlyIncorrect]);

  const breakdownCorrectCount = useMemo(
    () => breakdown.filter((b) => b.isCorrect).length,
    [breakdown]
  );
  const breakdownIncorrectCount = breakdown.length - breakdownCorrectCount;

  useEffect(() => {
    document.body.classList.add('nims-printing-modal');
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.classList.remove('nims-printing-modal');
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const handlePrintPdf = () => {
    const originalTitle = document.title;
    const testSeg = sanitizeFileSegment(result.testId || 'TEST');
    const rollSeg = sanitizeFileSegment(result.studentRollNo || 'STUDENT');
    const nameSeg = sanitizeFileSegment(result.studentName || '');
    const suggestedName = ['NIMS-Result', testSeg, rollSeg, nameSeg]
      .filter(Boolean)
      .join('-');

    document.title = suggestedName;

    const restoreTitle = () => {
      document.title = originalTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);

    try {
      window.print();
    } catch {
      // Ignore print errors inside restricted sandbox contexts
    } finally {
      window.setTimeout(restoreTitle, 1500);
    }
  };

  const integrityColors =
    integrityStatus === 'Flagged'
      ? 'bg-rose-50 border-rose-300 text-rose-900'
      : integrityStatus === 'Warning'
      ? 'bg-amber-50 border-amber-300 text-amber-900'
      : 'bg-emerald-50 border-emerald-300 text-emerald-900';

  const topicIsRtl = isRtlText(result.topic || '');

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/70 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 nims-print-modal-root">
      <div className="max-w-4xl mx-auto bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden nims-print-sheet print:shadow-none print:border-0 print:rounded-none print:max-w-none">
        {/* Controls Toolbar (Hidden on Print / PDF Export) */}
        <div className="bg-slate-900 text-white px-5 py-4 space-y-3 nims-print-hide-in-modal">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0">
                <FileText className="w-4.5 h-4.5 text-indigo-300" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold truncate">
                  Student Result Sheet — {result.studentName}
                </h3>
                <p className="text-[11px] text-slate-300 truncate">
                  Roll No: {result.studentRollNo} · Test: {result.testId} · Choose &ldquo;Save as PDF&rdquo; in the print dialog
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handlePrintPdf}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print / Save PDF</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                aria-label="Close result sheet"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3 pt-1 border-t border-slate-700/80 text-xs">
            <label className="space-y-1 flex-1 min-w-[220px]">
              <span className="text-slate-300 font-medium block">Institute Header</span>
              <input
                type="text"
                value={instituteName}
                onChange={(e) => setInstituteName(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-slate-800 border border-slate-700 text-white outline-none focus:border-indigo-400"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIncludeIntegrity((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-medium transition-colors cursor-pointer"
              >
                {includeIntegrity ? (
                  <CheckSquare className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Square className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span>Integrity Report</span>
              </button>

              <button
                type="button"
                disabled={breakdown.length === 0}
                onClick={() => setIncludeBreakdown((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {includeBreakdown && breakdown.length > 0 ? (
                  <CheckSquare className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Square className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span>Answer Breakdown ({breakdown.length})</span>
              </button>

              {includeBreakdown && breakdown.length > 0 && breakdownIncorrectCount > 0 && (
                <button
                  type="button"
                  onClick={() => setOnlyIncorrect((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-medium transition-colors cursor-pointer"
                >
                  {onlyIncorrect ? (
                    <CheckSquare className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span>Only Incorrect ({breakdownIncorrectCount})</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Printable A4 Sheet Content */}
        <div className="p-5 sm:p-8 print:p-0 bg-white text-slate-900 space-y-5">
          {/* Letterhead */}
          <header className="flex items-start justify-between gap-4 pb-4 border-b-[3px] border-double border-slate-900 nims-print-avoid-break">
            <div className="flex items-center gap-3.5 min-w-0">
              <img
                src="/assets/nims-logo.png"
                alt="NIMS Logo"
                className="w-14 h-14 object-contain shrink-0"
              />
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 leading-tight uppercase">
                  {instituteName || 'NIMS'}
                </h1>
                <p className="text-xs font-semibold text-indigo-700 mt-0.5 tracking-wide uppercase">
                  Official Student Examination Result &amp; Answer Sheet
                </p>
              </div>
            </div>

            <div className="text-right shrink-0 text-[11px] leading-relaxed">
              <div className="font-mono font-bold text-slate-800">{referenceCode}</div>
              <div className="text-slate-500">Generated: {issuedDateText}</div>
              <div
                className={`mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border [print-color-adjust:exact] ${
                  result.passed
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : 'bg-rose-50 text-rose-800 border-rose-300'
                }`}
              >
                {result.passed ? (
                  <CheckCircle2 className="w-3 h-3" />
                ) : (
                  <XCircle className="w-3 h-3" />
                )}
                <span>{result.passed ? 'PASSED' : 'FAILED'}</span>
              </div>
            </div>
          </header>

          {/* Student & Exam Details Grid */}
          <section className="rounded-lg border border-slate-300 overflow-hidden nims-print-avoid-break">
            <div className="bg-slate-100 px-3.5 py-1.5 border-b border-slate-300 [print-color-adjust:exact]">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                Candidate &amp; Examination Details
              </h2>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 divide-slate-200 text-xs">
              <div className="p-3 border-r border-slate-200">
                <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 block">
                  Student Name
                </span>
                <span className="font-bold text-slate-900 mt-0.5 block break-words">
                  {result.studentName || '—'}
                </span>
              </div>
              <div className="p-3 sm:border-r border-slate-200">
                <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 block">
                  Roll Number
                </span>
                <span className="font-mono font-bold text-slate-900 mt-0.5 block">
                  {result.studentRollNo || '—'}
                </span>
              </div>
              <div className="p-3 border-r border-slate-200 sm:border-t-0 border-t">
                <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 block">
                  Class / Section
                </span>
                <span className="font-semibold text-slate-900 mt-0.5 block">
                  {result.studentClass || '—'}
                </span>
              </div>
              <div className="p-3 sm:border-t-0 border-t">
                <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 block">
                  Test Room ID
                </span>
                <span className="font-mono font-bold text-indigo-800 mt-0.5 block">
                  {result.testId || '—'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 border-t border-slate-200 text-xs">
              <div className="p-3 sm:col-span-2 sm:border-r border-slate-200 border-b sm:border-b-0">
                <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 block">
                  Subject / Topic
                </span>
                <span
                  dir={topicIsRtl ? 'rtl' : 'ltr'}
                  className={`font-bold text-slate-900 mt-0.5 block ${topicIsRtl ? 'font-urdu text-sm' : ''}`}
                >
                  <MathText text={result.topic || '—'} />
                </span>
              </div>
              <div className="p-3 sm:border-r border-slate-200 border-b sm:border-b-0">
                <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 block">
                  Instructor / Faculty
                </span>
                <span className="font-semibold text-slate-800 mt-0.5 block break-words">
                  {result.ownerName || result.ownerEmail || '—'}
                </span>
              </div>
              <div className="p-3">
                <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 block">
                  Submitted On
                </span>
                <span className="font-medium text-slate-800 mt-0.5 block">
                  {submittedDateText}
                </span>
              </div>
            </div>

            {result.studentEmail && (
              <div className="px-3 py-2 border-t border-slate-200 bg-slate-50/70 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2 [print-color-adjust:exact]">
                <span>
                  <strong className="text-slate-700">Email:</strong> {result.studentEmail}
                </span>
                {result.autoSubmittedReason && (
                  <span>
                    <strong className="text-slate-700">Submission:</strong>{' '}
                    {result.autoSubmittedReason}
                  </span>
                )}
              </div>
            )}
          </section>

          {/* Performance Summary KPI Strip */}
          <section className="rounded-lg border border-slate-300 p-4 bg-slate-50/70 space-y-3 nims-print-avoid-break [print-color-adjust:exact]">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
              <div className="bg-white rounded-md border border-slate-200 p-2.5">
                <span className="text-[10px] uppercase font-semibold text-slate-500 block">
                  Marks Obtained
                </span>
                <span className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5 block">
                  {correctCount} / {totalQuestions}
                </span>
              </div>
              <div className="bg-white rounded-md border border-slate-200 p-2.5">
                <span className="text-[10px] uppercase font-semibold text-slate-500 block">
                  Percentage
                </span>
                <span className="text-lg font-extrabold text-indigo-700 tabular-nums mt-0.5 block">
                  {result.percentage}%
                </span>
              </div>
              <div className="bg-white rounded-md border border-slate-200 p-2.5">
                <span className="text-[10px] uppercase font-semibold text-slate-500 block">
                  Passing Criteria
                </span>
                <span className="text-lg font-extrabold text-slate-700 tabular-nums mt-0.5 block">
                  {passingPct}%
                </span>
              </div>
              <div className="bg-white rounded-md border border-slate-200 p-2.5">
                <span className="text-[10px] uppercase font-semibold text-slate-500 block">
                  Time Taken
                </span>
                <span className="text-lg font-extrabold text-slate-800 tabular-nums mt-0.5 block">
                  {formatTime(result.timeTakenSeconds || 0)}
                </span>
              </div>
              <div
                className={`rounded-md border p-2.5 col-span-2 sm:col-span-1 flex flex-col items-center justify-center ${
                  result.passed
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-rose-50 border-rose-300 text-rose-800'
                }`}
              >
                <span className="text-[10px] uppercase font-semibold opacity-80 block">
                  Final Status
                </span>
                <span className="text-base font-extrabold tracking-wide mt-0.5 block">
                  {result.passed ? 'PASSED' : 'FAILED'}
                </span>
              </div>
            </div>

            {totalQuestions > 0 && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className="text-emerald-700">Correct: {correctCount}</span>
                  <span className="text-rose-700">Incorrect / Unanswered: {incorrectCount}</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-rose-200 overflow-hidden [print-color-adjust:exact]">
                  <div
                    className="h-full bg-emerald-600 transition-all"
                    style={{ width: `${correctShare}%` }}
                  />
                </div>
              </div>
            )}
          </section>

          {/* Optional Integrity & Proctoring Summary */}
          {includeIntegrity && (
            <section
              className={`rounded-lg border p-3.5 text-xs space-y-2 nims-print-avoid-break [print-color-adjust:exact] ${integrityColors}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[11px]">
                  {integrityStatus === 'Clean' ? (
                    <ShieldCheck className="w-4 h-4" />
                  ) : (
                    <ShieldAlert className="w-4 h-4" />
                  )}
                  <span>Exam Integrity &amp; Proctoring Summary</span>
                </div>
                <span className="font-extrabold uppercase tracking-wide text-[11px]">
                  Status: {integrityStatus}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="bg-white/75 rounded px-2.5 py-1.5 border border-current/15">
                  <span className="opacity-75 block">Tab Switches</span>
                  <strong className="text-xs tabular-nums">{result.tabWarnings || 0}</strong>
                </div>
                <div className="bg-white/75 rounded px-2.5 py-1.5 border border-current/15">
                  <span className="opacity-75 block">Focus / Mouse Events</span>
                  <strong className="text-xs tabular-nums">{result.minorEventsCount || 0}</strong>
                </div>
                <div className="bg-white/75 rounded px-2.5 py-1.5 border border-current/15">
                  <span className="opacity-75 block">Fast Answers (&lt;2s)</span>
                  <strong className="text-xs tabular-nums">{result.fastAnswersCount || 0}</strong>
                </div>
                <div className="bg-white/75 rounded px-2.5 py-1.5 border border-current/15">
                  <span className="opacity-75 block">Device / Browser</span>
                  <strong className="text-[11px] truncate block" title={result.deviceInfo || 'N/A'}>
                    {result.deviceInfo || 'Not recorded'}
                  </strong>
                </div>
              </div>

              {result.violationLog && result.violationLog.length > 0 && (
                <div className="pt-1 border-t border-current/15">
                  <span className="font-semibold block text-[11px] mb-1">
                    Recorded Proctoring Events ({result.violationLog.length}):
                  </span>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px] opacity-90">
                    {result.violationLog.map((entry, idx) => (
                      <li key={idx}>{entry}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* Optional Answer Breakdown */}
          {includeBreakdown && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-300 nims-print-avoid-break">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Question-by-Question Answer Breakdown
                </h2>
                {breakdown.length > 0 && (
                  <div className="flex items-center gap-3 text-[11px] font-semibold">
                    <span className="text-emerald-700">{breakdownCorrectCount} Correct</span>
                    <span className="text-rose-700">{breakdownIncorrectCount} Incorrect</span>
                    {onlyIncorrect && (
                      <span className="text-amber-700">(Showing incorrect only)</span>
                    )}
                  </div>
                )}
              </div>

              {breakdown.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-xs text-slate-500">
                  Detailed question-by-question answers were not stored for this submission.
                </div>
              ) : displayedBreakdown.length === 0 ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-center text-xs font-semibold text-emerald-800">
                  Perfect score — no incorrect answers to display.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {displayedBreakdown.map(({ item, number }) => {
                    const qRtl = isRtlText(item.question || '');
                    const selText = item.selectedOption || 'Not Answered';
                    const selRtl = isRtlText(selText);
                    const corRtl = isRtlText(item.correctOption || '');

                    return (
                      <div
                        key={number}
                        className={`rounded-lg border p-3 nims-print-avoid-break [print-color-adjust:exact] ${
                          item.isCorrect
                            ? 'border-emerald-200 bg-emerald-50/35'
                            : 'border-rose-200 bg-rose-50/35'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-2 min-w-0 flex-1">
                            <span className="inline-flex items-center justify-center min-w-[26px] h-5 px-1.5 rounded bg-slate-800 text-white text-[10px] font-bold font-mono shrink-0 mt-0.5 [print-color-adjust:exact]">
                              Q{number}
                            </span>
                            <div
                              dir={qRtl ? 'rtl' : 'ltr'}
                              className={`text-xs font-semibold text-slate-900 leading-relaxed min-w-0 flex-1 ${
                                qRtl ? 'font-urdu text-sm text-right' : ''
                              }`}
                            >
                              <MathText text={item.question} />
                            </div>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 border [print-color-adjust:exact] ${
                              item.isCorrect
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : 'bg-rose-100 text-rose-800 border-rose-300'
                            }`}
                          >
                            {item.isCorrect ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <XCircle className="w-3 h-3" />
                            )}
                            <span>{item.isCorrect ? 'Correct' : 'Wrong'}</span>
                          </span>
                        </div>

                        <div
                          className={`mt-2.5 pt-2 border-t border-slate-200/80 grid gap-2 text-[11px] ${
                            item.isCorrect ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
                          }`}
                        >
                          <div
                            className={`rounded px-2.5 py-1.5 border [print-color-adjust:exact] ${
                              item.isCorrect
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                : 'bg-rose-50 border-rose-200 text-rose-900'
                            }`}
                          >
                            <span className="text-[9.5px] uppercase font-bold tracking-wider opacity-75 block">
                              Student Answer
                            </span>
                            <div
                              dir={selRtl ? 'rtl' : 'ltr'}
                              className={`font-semibold mt-0.5 ${selRtl ? 'font-urdu text-sm text-right' : ''}`}
                            >
                              <MathText text={selText} />
                            </div>
                          </div>

                          {!item.isCorrect && (
                            <div className="rounded px-2.5 py-1.5 border bg-emerald-50 border-emerald-200 text-emerald-900 [print-color-adjust:exact]">
                              <span className="text-[9.5px] uppercase font-bold tracking-wider opacity-75 block">
                                Correct Answer
                              </span>
                              <div
                                dir={corRtl ? 'rtl' : 'ltr'}
                                className={`font-semibold mt-0.5 ${corRtl ? 'font-urdu text-sm text-right' : ''}`}
                              >
                                <MathText text={item.correctOption || '—'} />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Official Signature & Footer Block */}
          <footer className="pt-8 mt-6 border-t border-slate-300 nims-print-avoid-break">
            <div className="grid grid-cols-2 gap-10 sm:gap-20 text-center text-xs">
              <div>
                <div className="border-b border-slate-500 h-8" />
                <p className="font-bold text-slate-800 mt-1.5">Examiner / Teacher Signature</p>
                {result.ownerName && (
                  <p className="text-[11px] text-slate-500">{result.ownerName}</p>
                )}
              </div>
              <div>
                <div className="border-b border-slate-500 h-8" />
                <p className="font-bold text-slate-800 mt-1.5">Controller of Exams / Principal</p>
                <p className="text-[11px] text-slate-500">NIMS Examination Cell</p>
              </div>
            </div>

            <div className="mt-6 pt-3 border-t border-dashed border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
              <span>
                Computer-generated official examination record · No alterations valid.
              </span>
              <span className="font-mono">
                Ref: {referenceCode} · Printed {issuedDateText}
              </span>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
};
