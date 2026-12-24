import React, { useEffect, useMemo, useState } from 'react';
import { Printer, X, Shuffle, KeyRound, CheckSquare, Square } from 'lucide-react';
import { MathText, isRtlText } from './MathText';
import type { Question } from '../types';

interface PrintPaperModalProps {
  topicName: string;
  questions: Question[];
  onClose: () => void;
}

function deterministicShuffle<T>(arr: T[], seed: number): T[] {
  const out = [...arr];
  let s = seed || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const LTR_LETTERS = ['A', 'B', 'C', 'D'];
const URDU_LETTERS = ['الف', 'ب', 'ج', 'د'];

export const PrintPaperModal: React.FC<PrintPaperModalProps> = ({
  topicName,
  questions,
  onClose
}) => {
  const [instituteName, setInstituteName] = useState(
    'NIMS (NIMBLE INSTITUTE OF MODERN STUDIES)'
  );
  const [className, setClassName] = useState('');
  const [timeAllowed, setTimeAllowed] = useState('30 Minutes');
  const [paperCode, setPaperCode] = useState(() =>
    String(Math.floor(1000 + Math.random() * 9000))
  );
  const [examDate, setExamDate] = useState(() =>
    new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
  );
  const [questionLimit, setQuestionLimit] = useState<number>(questions.length);
  const [shuffleSeed, setShuffleSeed] = useState<number>(0);
  const [includeAnswerKey, setIncludeAnswerKey] = useState(true);

  useEffect(() => {
    document.body.classList.add('nims-printing-modal');
    return () => {
      document.body.classList.remove('nims-printing-modal');
    };
  }, []);

  const paperQuestions = useMemo(() => {
    const ordered = shuffleSeed > 0 ? deterministicShuffle(questions, shuffleSeed) : questions;
    const safeLimit = Math.max(1, Math.min(ordered.length, Number(questionLimit) || ordered.length));
    return ordered.slice(0, safeLimit);
  }, [questions, shuffleSeed, questionLimit]);

  const isMostlyUrdu = useMemo(() => {
    if (paperQuestions.length === 0) return false;
    const rtlCount = paperQuestions.filter((q) => isRtlText(q.question)).length;
    return rtlCount >= Math.ceil(paperQuestions.length / 2);
  }, [paperQuestions]);

  const handlePrint = () => {
    try {
      window.print();
    } catch {
      // Fallback ignored inside restricted sandboxes
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 nims-print-modal-root">
      <div className="max-w-4xl mx-auto bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden nims-print-sheet">
        {/* Controls Toolbar (Hidden on Print) */}
        <div className="bg-slate-900 text-white px-5 py-4 space-y-3 nims-print-hide-in-modal">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold">
                Printable Exam Paper — {topicName}
              </h3>
              <p className="text-xs text-slate-300">
                Ready for A4 printing with Nastaleeq Urdu, KaTeX Math, and optional Answer Key page.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print / Save PDF</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="text-slate-300 font-medium block">Institute Header</span>
              <input
                type="text"
                value={instituteName}
                onChange={(e) => setInstituteName(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-slate-800 border border-slate-700 text-white outline-none focus:border-indigo-400"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium block">Class Name</span>
              <input
                type="text"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="e.g. INTER-II / BSIT"
                className="w-full px-2.5 py-1.5 rounded bg-slate-800 border border-slate-700 text-white outline-none focus:border-indigo-400"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium block">Time Allowed</span>
              <input
                type="text"
                value={timeAllowed}
                onChange={(e) => setTimeAllowed(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-slate-800 border border-slate-700 text-white outline-none focus:border-indigo-400"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium block">Questions (max {questions.length})</span>
              <input
                type="number"
                min={1}
                max={questions.length}
                value={questionLimit}
                onChange={(e) => setQuestionLimit(Number(e.target.value) || questions.length)}
                className="w-full px-2.5 py-1.5 rounded bg-slate-800 border border-slate-700 text-white outline-none focus:border-indigo-400"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
            <label className="flex items-center gap-1.5">
              <span className="text-slate-300">Paper Code:</span>
              <input
                type="text"
                value={paperCode}
                onChange={(e) => setPaperCode(e.target.value)}
                className="w-20 px-2 py-1 rounded bg-slate-800 border border-slate-700 text-white font-mono outline-none"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-slate-300">Date:</span>
              <input
                type="text"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-28 px-2 py-1 rounded bg-slate-800 border border-slate-700 text-white outline-none"
              />
            </label>
            <button
              type="button"
              onClick={() => setShuffleSeed((s) => (s === 0 ? Date.now() % 100000 : s + 97))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>{shuffleSeed > 0 ? 'Re-Shuffle' : 'Shuffle Order'}</span>
            </button>
            <button
              type="button"
              onClick={() => setIncludeAnswerKey((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold cursor-pointer"
            >
              {includeAnswerKey ? (
                <CheckSquare className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Square className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>Include Answer Key Page</span>
            </button>
          </div>
        </div>

        {/* Printable Exam Paper Body */}
        <div className="p-6 sm:p-8 text-slate-900 space-y-5">
          {/* Paper Header */}
          <div className="border-b-2 border-slate-900 pb-4 space-y-3">
            <div className="flex items-center gap-4">
              <img
                src="/assets/nims-logo.png"
                alt="NIMS Logo"
                className="h-14 w-auto object-contain shrink-0"
              />
              <div className="flex-1 text-center">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
                  {instituteName || 'NIMS Exam Portal'}
                </h1>
                <p className="text-xs font-semibold text-slate-600 mt-0.5 uppercase tracking-wider">
                  Objective Examination Paper
                </p>
              </div>
              <div className="w-14 shrink-0 hidden sm:block" />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs border border-slate-400 rounded-lg p-2.5 bg-slate-50/50">
              <div>
                <span className="font-bold text-slate-600 block text-[10px] uppercase">Student Name</span>
                <div className="border-b border-dotted border-slate-500 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-600 block text-[10px] uppercase">Roll Number</span>
                <div className="border-b border-dotted border-slate-500 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-600 block text-[10px] uppercase">Class</span>
                <div className="font-semibold text-slate-900">{className || '_____________'}</div>
              </div>
              <div>
                <span className="font-bold text-slate-600 block text-[10px] uppercase">Paper Code</span>
                <div className="font-mono font-bold text-slate-900">{paperCode}</div>
              </div>
              <div>
                <span className="font-bold text-slate-600 block text-[10px] uppercase">Subject / Topic</span>
                <div className={`font-bold text-slate-900 ${isRtlText(topicName) ? 'font-urdu text-sm leading-relaxed' : ''}`}>
                  <MathText text={topicName} />
                </div>
              </div>
              <div>
                <span className="font-bold text-slate-600 block text-[10px] uppercase">Time Allowed</span>
                <div className="font-semibold text-slate-900">{timeAllowed}</div>
              </div>
              <div>
                <span className="font-bold text-slate-600 block text-[10px] uppercase">Total Marks</span>
                <div className="font-bold text-slate-900">{paperQuestions.length}</div>
              </div>
              <div>
                <span className="font-bold text-slate-600 block text-[10px] uppercase">Exam Date</span>
                <div className="font-semibold text-slate-900">{examDate}</div>
              </div>
            </div>

            <div className={`flex items-center justify-between text-xs font-bold ${isMostlyUrdu ? 'flex-row-reverse' : ''}`}>
              <span className={isMostlyUrdu ? 'font-urdu text-sm' : ''}>
                {isMostlyUrdu
                  ? 'سوال نمبر 1۔ چار ممکنہ جوابات میں سے درست جواب کا انتخاب کریں۔'
                  : 'Q1. Choose the most appropriate option for each question.'}
              </span>
              <span dir="ltr" className="font-mono whitespace-nowrap">
                (1 × {paperQuestions.length} = {paperQuestions.length})
              </span>
            </div>
          </div>

          {/* Questions List */}
          <div className="divide-y divide-slate-200">
            {paperQuestions.map((q, idx) => {
              const rtlQ = isRtlText(q.question);
              const letters = rtlQ ? URDU_LETTERS : LTR_LETTERS;
              return (
                <div key={q.id || idx} className="py-2.5 nims-print-avoid-break">
                  <div
                    dir={rtlQ ? 'rtl' : 'ltr'}
                    className={`flex items-baseline gap-2 ${rtlQ ? 'text-right' : 'text-left'}`}
                  >
                    <span dir="ltr" className="font-mono text-xs font-bold text-slate-800 shrink-0">
                      {idx + 1}.
                    </span>
                    <div className={`text-sm font-semibold text-slate-900 flex-1 ${rtlQ ? 'leading-[2.1]' : 'leading-snug'}`}>
                      <MathText text={q.question} />
                    </div>
                  </div>
                  <div
                    dir={rtlQ ? 'rtl' : 'ltr'}
                    className={`grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 mt-1.5 ${
                      rtlQ ? 'pr-6 text-right' : 'pl-6 text-left'
                    }`}
                  >
                    {q.options.map((opt, oIdx) => (
                      <div key={oIdx} className="flex items-baseline gap-1.5 text-xs text-slate-800">
                        <span className="font-bold text-slate-700 shrink-0">
                          ({letters[oIdx] || LTR_LETTERS[oIdx]})
                        </span>
                        <span className={rtlQ || isRtlText(opt) ? 'leading-[2.0]' : 'leading-snug'}>
                          <MathText text={opt} />
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Optional Answer Key Page */}
          {includeAnswerKey && (
            <div className="nims-print-break-before pt-6 border-t-2 border-dashed border-slate-400">
              <div className="flex items-center justify-between border-b-2 border-slate-900 pb-2 mb-4">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-indigo-700" />
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Official Answer Key (For Teacher Use Only)
                  </h2>
                </div>
                <span className="font-mono text-xs font-bold text-slate-700">
                  Code: {paperCode} · {paperQuestions.length} MCQs
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                {paperQuestions.map((q, idx) => {
                  const rtlQ = isRtlText(q.question);
                  const letter = (rtlQ ? URDU_LETTERS : LTR_LETTERS)[q.correctIndex] || 'A';
                  return (
                    <div
                      key={`key-${q.id || idx}`}
                      className="border border-slate-300 rounded px-2.5 py-1.5 flex items-center justify-between text-xs nims-print-avoid-break"
                    >
                      <span className="font-mono font-bold text-slate-600">Q{idx + 1}</span>
                      <span className={`font-bold text-indigo-800 ${rtlQ ? 'font-urdu text-sm leading-none' : 'font-mono'}`}>
                        {letter}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
