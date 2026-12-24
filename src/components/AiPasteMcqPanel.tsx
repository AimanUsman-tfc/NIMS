import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  KeyRound,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { parseAiMcqText, type ParsedMcq } from '../utils/examHelpers';
import {
  normalizeQuestionKey,
  parseAnswerKeyText,
  parsePdfMcqsWithAnswerKey,
  type ParsedPdfQuestion
} from '../utils/pdfMcqParser';
import { MathText, isRtlText } from './MathText';
import {
  fixVisualReversedUrduText,
  looksLikeVisualReversedUrdu
} from '../utils/urduVisualFix';

interface AiPasteMcqPanelProps {
  value: string;
  onChange: (next: string) => void;
  hasTopic: boolean;
  existingQuestions?: string[];
  onImportQuestions: (questions: ParsedMcq[]) => Promise<void>;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

const SAMPLE_AI_TEXT = `1. What does SQL stand for?
A) Simple Query Language
B) Structured Query Language
C) System Query Logic
D) Standard Question List
Answer: B

2. Which device connects different networks together?
(A) Hub  (B) Switch  (C) Router  (D) Repeater
Answer: C

3. Which protocol is mainly used to view web pages?
(i) FTP  (ii) DNS  (iii) TCP  (iv) HTTP ✓`;

function smartParsePastedText(raw: string): {
  questions: ParsedPdfQuestion[];
  answerKeyFound: boolean;
  answerKeyCount: number;
  skippedNumbers: number[];
  duplicateInPasteCount: number;
} {
  if (!raw || !raw.trim()) {
    return {
      questions: [],
      answerKeyFound: false,
      answerKeyCount: 0,
      skippedNumbers: [],
      duplicateInPasteCount: 0
    };
  }

  const pdfResult = parsePdfMcqsWithAnswerKey(raw);
  const aiResult = parseAiMcqText(raw);

  // Prefer parsePdfMcqsWithAnswerKey ONLY when it captured >= as many valid questions
  // (so unnumbered ChatGPT/Gemini lists are NEVER dropped in favor of a smaller numbered match)
  const usePdfResult =
    pdfResult.questions.length > 0 &&
    pdfResult.questions.length >= aiResult.length;

  if (usePdfResult) {
    return {
      questions: pdfResult.questions,
      answerKeyFound: pdfResult.answerKeyFound,
      answerKeyCount: Object.keys(pdfResult.answerKeyMap).length,
      skippedNumbers: pdfResult.skippedNumbers || [],
      duplicateInPasteCount: pdfResult.duplicateInPdfCount
    };
  }

  // Fallback: unnumbered ChatGPT/Gemini lists, markdown bullets, Excel TSV/pipe rows
  const seen = new Set<string>();
  const deduped: ParsedPdfQuestion[] = [];
  let dupCount = 0;

  aiResult.forEach((item, idx) => {
    const stemKey = normalizeQuestionKey(item.question);
    const key = stemKey
      ? `${stemKey}||${item.options.map((o) => normalizeQuestionKey(o) || o.trim().toLowerCase()).join('|')}`
      : '';
    if (key && seen.has(key)) {
      dupCount++;
      return;
    }
    if (key) seen.add(key);

    // Check if an Answer Key was provided at the end even when questions were unnumbered
    const matchedKeyAns = pdfResult.answerKeyMap[idx + 1];
    const hasMatchedKey = matchedKeyAns !== undefined;

    deduped.push({
      questionNumber: idx + 1,
      question: item.question,
      options: item.options,
      correctIndex: hasMatchedKey ? matchedKeyAns : item.correctIndex,
      answerSource: hasMatchedKey ? 'answer_key' : 'inline'
    });
  });

  return {
    questions: deduped,
    answerKeyFound: pdfResult.answerKeyFound,
    answerKeyCount: Object.keys(pdfResult.answerKeyMap).length,
    skippedNumbers: [],
    duplicateInPasteCount: dupCount
  };
}

export const AiPasteMcqPanel: React.FC<AiPasteMcqPanelProps> = ({
  value,
  onChange,
  hasTopic,
  existingQuestions = [],
  onImportQuestions
}) => {
  const [questions, setQuestions] = useState<ParsedPdfQuestion[]>([]);
  const [answerKeyFound, setAnswerKeyFound] = useState(false);
  const [answerKeyCount, setAnswerKeyCount] = useState(0);
  const [skippedNumbers, setSkippedNumbers] = useState<number[]>([]);
  const [duplicateInPasteCount, setDuplicateInPasteCount] = useState(0);
  const [manualKeyText, setManualKeyText] = useState('');
  const [manualKeyMsg, setManualKeyMsg] = useState('');
  const [showKeyTool, setShowKeyTool] = useState(false);
  const [showUnmatchedOnly, setShowUnmatchedOnly] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [pasteFeedback, setPasteFeedback] = useState('');
  const [urduAutoFixed, setUrduAutoFixed] = useState(false);
  const hasUrduChars = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(value);

  // Re-parse automatically whenever pasted text changes
  useEffect(() => {
    setUrduAutoFixed(looksLikeVisualReversedUrdu(value));
    const res = smartParsePastedText(value);
    setQuestions(res.questions);
    setAnswerKeyFound(res.answerKeyFound);
    setAnswerKeyCount(res.answerKeyCount);
    setSkippedNumbers(res.skippedNumbers);
    setDuplicateInPasteCount(res.duplicateInPasteCount);
    setManualKeyMsg('');
    if (res.questions.some((q) => q.answerSource === 'unmatched')) {
      setShowKeyTool(true);
    } else if (res.questions.length === 0) {
      setShowKeyTool(false);
      setShowUnmatchedOnly(false);
    }
  }, [value]);

  const existingKeySet = useMemo(() => {
    const set = new Set<string>();
    for (const qText of existingQuestions) {
      const key = normalizeQuestionKey(qText);
      if (key) set.add(key);
    }
    return set;
  }, [existingQuestions]);

  const duplicateInBankCount = useMemo(
    () =>
      questions.filter((q) => {
        const key = normalizeQuestionKey(q.question);
        return Boolean(key && existingKeySet.has(key));
      }).length,
    [questions, existingKeySet]
  );

  const newToUploadCount = questions.length - duplicateInBankCount;
  const matchedCount = questions.filter((q) => q.answerSource !== 'unmatched').length;
  const unmatchedCount = questions.length - matchedCount;
  const visibleQuestions = questions
    .map((q, originalIndex) => ({ q, originalIndex }))
    .filter(({ q }) => (!showUnmatchedOnly ? true : q.answerSource === 'unmatched'));

  const handleClipboardPaste = async () => {
    setPasteFeedback('');
    try {
      if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
        const clip = await navigator.clipboard.readText();
        if (!clip || !clip.trim()) {
          setPasteFeedback('Clipboard is empty. Copy MCQs first, then paste.');
          return;
        }
        onChange(clip);
        setPasteFeedback('');
      } else {
        setPasteFeedback('Press Ctrl+V (or long-press Paste) inside the box below.');
      }
    } catch {
      setPasteFeedback('Browser blocked clipboard access — click the box and press Ctrl+V.');
    }
  };

  const handleApplyManualKey = () => {
    setManualKeyMsg('');
    if (!manualKeyText.trim()) {
      setManualKeyMsg('Paste your Answer Key first (e.g. 1. B, 2. C or A, B, C, D).');
      return;
    }
    const keyMap = parseAnswerKeyText(manualKeyText, {
      allowWhitespacePairs: true,
      allowSequentialLetters: true
    });
    const keyLen = Object.keys(keyMap).length;
    if (keyLen === 0) {
      setManualKeyMsg('No answers found. Try "1. B, 2. C", "1 B  2 C", or "A, B, C, D".');
      return;
    }

    let applied = 0;
    let updated = questions.map((q) => {
      const mapped = keyMap[q.questionNumber];
      if (mapped !== undefined) {
        applied++;
        return { ...q, correctIndex: mapped, answerSource: 'answer_key' as const };
      }
      return q;
    });

    if (applied === 0 && keyMap[1] !== undefined) {
      updated = questions.map((q, idx) => {
        const mapped = keyMap[idx + 1];
        if (mapped !== undefined) {
          applied++;
          return { ...q, correctIndex: mapped, answerSource: 'answer_key' as const };
        }
        return q;
      });
    }

    setQuestions(updated);
    setAnswerKeyFound(true);
    setAnswerKeyCount(keyLen);
    setManualKeyMsg(
      applied > 0
        ? `Matched ${applied} of ${questions.length} MCQs from your Answer Key.`
        : `Found ${keyLen} keys, but numbering did not match (1–${questions.length}).`
    );
  };

  const handleChangeAnswer = (qIndex: number, optIdx: number) => {
    setQuestions((prev) =>
      prev.map((q, idx) =>
        idx === qIndex ? { ...q, correctIndex: optIdx, answerSource: 'inline' } : q
      )
    );
  };

  const handleRemoveQuestion = (qIndex: number) => {
    setQuestions((prev) => prev.filter((_, idx) => idx !== qIndex));
  };

  const handleImportClick = async () => {
    if (isImporting || !hasTopic || questions.length === 0 || newToUploadCount === 0) return;
    setIsImporting(true);
    try {
      const payload: ParsedMcq[] = questions.map((q) => ({
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex
      }));
      await onImportQuestions(payload);
      onChange('');
      setManualKeyText('');
      setManualKeyMsg('');
      setShowKeyTool(false);
      setShowUnmatchedOnly(false);
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
            <span>Smart Paste MCQs</span>
          </label>
          <div className="flex items-center gap-1.5">
            {hasUrduChars && (
              <button
                type="button"
                onClick={() => {
                  const fixed = fixVisualReversedUrduText(value, { force: true });
                  onChange(fixed);
                  setPasteFeedback('Reversed Urdu words converted to readable order. Please review wording before importing.');
                }}
                className="px-2 py-1 text-[11px] font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-md transition-colors"
                title="Fix reversed/backwards Urdu letters pasted from PDF"
              >
                Fix Urdu
              </button>
            )}
            <button
              type="button"
              onClick={handleClipboardPaste}
              className="px-2 py-1 text-[11px] font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-md flex items-center gap-1 transition-colors"
            >
              <ClipboardPaste className="w-3 h-3" />
              <span>Paste</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onChange(SAMPLE_AI_TEXT);
                setPasteFeedback('');
              }}
              className="px-2 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-md transition-colors"
            >
              Sample
            </button>
            {value && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setPasteFeedback('');
                  setManualKeyText('');
                }}
                className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                title="Clear pasted text"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <p className="text-[11px] text-slate-500 leading-snug">
          Copy-paste from ChatGPT, Gemini, Word, WhatsApp, PDF, or Excel — supports inline options,
          Roman <code className="bg-slate-100 px-1 rounded">(i)–(iv)</code>, checkmarks (✓),{' '}
          <code className="bg-slate-100 px-1 rounded">Q | A | B | C | D | Ans</code>, and Answer Key at the end.
        </p>

        <textarea
          rows={7}
          dir="auto"
          placeholder={`1. What does CPU stand for?\nA) Central Process Unit\nB) Central Processing Unit\nC) Computer Personal Unit\nD) Core Processing Unit\nAnswer: B\n\n(Or paste unnumbered MCQs, inline A–D options, or Answer Key at the end)`}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            if (pasteFeedback) setPasteFeedback('');
          }}
          className="w-full p-3 text-xs font-mono rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
        />

        {pasteFeedback && (
          <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
            {pasteFeedback}
          </p>
        )}
      </div>

      {/* Helpful notice when text is pasted but 0 valid MCQs matched */}
      {value.trim().length > 10 && questions.length === 0 && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            No 4-option MCQs detected yet. Make sure each question has options A–D (or click{' '}
            <strong>Sample</strong> above to see supported formats).
          </span>
        </div>
      )}

      {/* Detection Summary & Interactive Preview */}
      {questions.length > 0 && (
        <div className="space-y-3">
          <div
            className={`p-3 rounded-lg border text-xs flex flex-col gap-1 ${
              unmatchedCount > 0
                ? 'bg-amber-50 border-amber-200 text-amber-950'
                : 'bg-emerald-50 border-emerald-200 text-emerald-950'
            }`}
          >
            <div className="flex items-center justify-between font-semibold">
              <span className="flex items-center gap-1.5">
                {unmatchedCount > 0 ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
                <span>
                  {questions.length} MCQ{questions.length === 1 ? '' : 's'} Ready
                </span>
              </span>
              <span className="font-mono tabular-nums">
                {matchedCount}/{questions.length} matched
              </span>
            </div>
            <p className="text-[11px] opacity-90">
              {answerKeyFound
                ? `Answer Key matched (${answerKeyCount} keys). Click A–D below to adjust any answer before importing.`
                : unmatchedCount > 0
                ? 'Some answers are not marked yet. Paste the Answer Key below or click A–D on each question.'
                : 'All questions ready. Click A–D on any item below to change its correct answer if needed.'}
            </p>
            {(duplicateInPasteCount > 0 || duplicateInBankCount > 0) && (
              <p className="text-[11px] font-medium text-indigo-800 bg-indigo-50/80 border border-indigo-200 rounded px-2 py-1 mt-1">
                {newToUploadCount} new will upload in one batch
                {duplicateInBankCount > 0
                  ? ` · ${duplicateInBankCount} already in Question Bank (auto-skip)`
                  : ''}
                {duplicateInPasteCount > 0
                  ? ` · ${duplicateInPasteCount} repeated in paste (removed)`
                  : ''}
              </p>
            )}
            {skippedNumbers.length > 0 && (
              <p className="text-[11px] font-medium text-amber-900 bg-amber-100/70 border border-amber-300 rounded px-2 py-1 mt-1">
                Skipped / needs check: Q{skippedNumbers.slice(0, 12).join(', Q')}
                {skippedNumbers.length > 12 ? ` (+${skippedNumbers.length - 12} more)` : ''} (only 4-option MCQs imported)
              </p>
            )}
            {urduAutoFixed && (
              <p className="text-[11px] font-medium text-emerald-900 bg-emerald-100/70 border border-emerald-300 rounded px-2 py-1 mt-1">
                Reversed Urdu text detected and auto-corrected to readable order. Please quickly review wording below before importing.
              </p>
            )}
          </div>

          {/* Optional Separate Answer Key Matcher */}
          <div className="border border-slate-200 rounded-lg bg-slate-50/70 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowKeyTool((prev) => !prev)}
              className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                <span>Paste Answer Key (Auto-Match All)</span>
              </span>
              {showKeyTool ? (
                <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              )}
            </button>
            {showKeyTool && (
              <div className="px-3 pb-3 pt-1 space-y-2 border-t border-slate-200 bg-white">
                <textarea
                  rows={3}
                  placeholder={`1. B   2. C   3. A   4. D\nOR\nB, C, A, D...`}
                  value={manualKeyText}
                  onChange={(e) => setManualKeyText(e.target.value)}
                  className="w-full p-2 text-[11px] font-mono rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleApplyManualKey}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg transition-colors shrink-0"
                  >
                    Apply Answer Key
                  </button>
                  {manualKeyMsg && (
                    <span className="text-[11px] text-slate-700 text-right leading-tight">
                      {manualKeyMsg}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {unmatchedCount > 0 && questions.length > 5 && (
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-500">
                Showing {visibleQuestions.length} of {questions.length}
              </span>
              <button
                type="button"
                onClick={() => setShowUnmatchedOnly((prev) => !prev)}
                className="font-semibold text-indigo-700 hover:underline"
              >
                {showUnmatchedOnly ? 'Show All MCQs' : `Show Unmatched Only (${unmatchedCount})`}
              </button>
            </div>
          )}

          {/* Scrollable Interactive Preview */}
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white pr-1">
            {visibleQuestions.map(({ q, originalIndex: qIdx }) => {
              const qIsRtl = isRtlText(q.question);
              return (
              <div key={`${q.questionNumber}-${qIdx}`} className="p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <p
                    dir={qIsRtl ? 'rtl' : 'ltr'}
                    className={`text-xs font-semibold text-slate-900 leading-relaxed flex-1 min-w-0 ${
                      qIsRtl ? 'text-right' : 'text-left'
                    }`}
                  >
                    <span dir="ltr" className={`font-mono text-indigo-700 inline-block ${qIsRtl ? 'ml-1.5' : 'mr-1'}`}>
                      Q{q.questionNumber}.
                    </span>
                    <MathText text={q.question} />
                  </p>
                  <button
                    type="button"
                    onClick={() => handleRemoveQuestion(qIdx)}
                    className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors shrink-0"
                    title="Remove Question"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-1">
                  {q.options.map((opt, optIdx) => {
                    const isCorrect = q.correctIndex === optIdx;
                    const optIsRtl = isRtlText(opt);
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() => handleChangeAnswer(qIdx, optIdx)}
                        className={`px-2 py-1 rounded text-[11px] border transition-colors flex items-start gap-1.5 ${
                          optIsRtl ? 'flex-row-reverse text-right' : 'text-left'
                        } ${
                          isCorrect
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                            : 'bg-slate-50 border-transparent text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <span dir="ltr" className="font-mono font-bold shrink-0">
                          {OPTION_LETTERS[optIdx]}:
                        </span>
                        <span dir={optIsRtl ? 'rtl' : 'auto'} className="leading-relaxed flex-1 min-w-0">
                          <MathText text={opt} />
                        </span>
                      </button>
                    );
                  })}
                </div>

                {q.answerSource === 'unmatched' && (
                  <p className="text-[10px] font-semibold text-amber-700">
                    Answer not found — click the correct option above.
                  </p>
                )}
              </div>
              );
            })}
          </div>

          {!hasTopic && (
            <p className="text-[11px] text-rose-700 font-medium">
              Please select or enter a Subject / Topic above before importing.
            </p>
          )}
        </div>
      )}

      <button
        type="button"
        disabled={isImporting || !hasTopic || questions.length === 0 || newToUploadCount === 0}
        onClick={handleImportClick}
        className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors"
      >
        {isImporting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Importing {newToUploadCount} MCQs in one batch...</span>
          </>
        ) : questions.length > 0 && newToUploadCount === 0 ? (
          <>
            <CheckCircle2 className="w-4 h-4" />
            <span>All {questions.length} MCQs Already in Question Bank</span>
          </>
        ) : (
          <>
            <Upload className="w-4 h-4" />
            <span>
              Import {newToUploadCount > 0 ? `${newToUploadCount} ` : ''}AI Paste MCQ
              {newToUploadCount === 1 ? '' : 's'}
              {duplicateInBankCount > 0 ? ` (Skip ${duplicateInBankCount} Dup)` : ''}
            </span>
          </>
        )}
      </button>
    </div>
  );
};
