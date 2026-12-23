import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import {
  extractTextFromPdf,
  parsePdfMcqsWithAnswerKey,
  type ParsedPdfQuestion
} from '../utils/pdfMcqParser';
import type { ParsedMcq } from '../utils/examHelpers';

interface PdfMcqUploaderProps {
  onImportQuestions: (questions: ParsedMcq[]) => Promise<void>;
  hasTopic: boolean;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB

export const PdfMcqUploader: React.FC<PdfMcqUploaderProps> = ({
  onImportQuestions,
  hasTopic
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [fileName, setFileName] = useState('');
  const [pageCount, setPageCount] = useState(0);
  const [extractedText, setExtractedText] = useState('');
  const [showRawText, setShowRawText] = useState(false);
  const [parsedQuestions, setParsedQuestions] = useState<ParsedPdfQuestion[]>([]);
  const [answerKeyFound, setAnswerKeyFound] = useState(false);
  const [totalAnswerKeys, setTotalAnswerKeys] = useState(0);

  const applyParsedText = (raw: string) => {
    const result = parsePdfMcqsWithAnswerKey(raw);
    setExtractedText(raw);
    setParsedQuestions(result.questions);
    setAnswerKeyFound(result.answerKeyFound);
    setTotalAnswerKeys(Object.keys(result.answerKeyMap).length);
    if (result.questions.length === 0) {
      setErrorMsg(
        'No 4-option MCQs were detected in this PDF. Open "View / Edit Extracted Text" below to check formatting (e.g. 1. Question, A-D options, and Answer Key at the end).'
      );
    } else {
      setErrorMsg('');
    }
  };

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    setErrorMsg('');

    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setErrorMsg('Please select a valid PDF file (.pdf).');
      return;
    }

    if (file.size > MAX_PDF_BYTES) {
      setErrorMsg('PDF file is too large. Please upload a file smaller than 15 MB.');
      return;
    }

    setIsReading(true);
    setFileName(file.name);
    setParsedQuestions([]);
    setExtractedText('');
    setPageCount(0);
    setAnswerKeyFound(false);
    setTotalAnswerKeys(0);

    try {
      const { text, pageCount: pages } = await extractTextFromPdf(file);
      setPageCount(pages);

      if (!text || text.trim().length < 20) {
        setErrorMsg(
          'No selectable text found in this PDF. Scanned/image-only PDFs cannot be read automatically—please upload a text-based PDF.'
        );
        return;
      }

      applyParsedText(text);
    } catch (err) {
      console.error('PDF parse error:', err);
      setErrorMsg(
        'Failed to read this PDF file. Please make sure it is not password-protected or corrupted.'
      );
    } finally {
      setIsReading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleClear = () => {
    setFileName('');
    setPageCount(0);
    setExtractedText('');
    setParsedQuestions([]);
    setAnswerKeyFound(false);
    setTotalAnswerKeys(0);
    setErrorMsg('');
    setShowRawText(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleChangeCorrectAnswer = (qIndex: number, newCorrectIndex: number) => {
    setParsedQuestions((prev) =>
      prev.map((item, idx) =>
        idx === qIndex
          ? { ...item, correctIndex: newCorrectIndex, answerSource: 'inline' }
          : item
      )
    );
  };

  const handleRemoveQuestion = (qIndex: number) => {
    setParsedQuestions((prev) => prev.filter((_, idx) => idx !== qIndex));
  };

  const handleImportClick = async () => {
    if (parsedQuestions.length === 0 || !hasTopic || isImporting) return;
    setIsImporting(true);
    try {
      const payload: ParsedMcq[] = parsedQuestions.map((q) => ({
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex
      }));
      await onImportQuestions(payload);
      handleClear();
    } finally {
      setIsImporting(false);
    }
  };

  const matchedCount = parsedQuestions.filter(
    (q) => q.answerSource !== 'unmatched'
  ).length;
  const unmatchedCount = parsedQuestions.length - matchedCount;

  return (
    <div className="space-y-4">
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => handleFileSelected(e.target.files?.[0] || null)}
      />

      {/* Drag & Drop Upload Box */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => !isReading && fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isReading) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const dropped = e.dataTransfer.files?.[0] || null;
          handleFileSelected(dropped);
        }}
        className={`border-2 border-dashed rounded-xl p-5 text-center transition-colors cursor-pointer ${
          isDragging
            ? 'border-indigo-500 bg-indigo-50/70'
            : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50/80 bg-slate-50/40'
        }`}
      >
        {isReading ? (
          <div className="py-3 flex flex-col items-center gap-2 text-indigo-700">
            <Loader2 className="w-6 h-6 animate-spin" />
            <p className="text-xs font-semibold">Reading PDF &amp; matching Answer Key...</p>
          </div>
        ) : (
          <div className="py-1 flex flex-col items-center gap-2">
            <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-800">
                Click to upload or drag &amp; drop MCQ PDF
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Supports MCQs (A–D) at the start &amp; Answer Key at the end (e.g. 1. B, 2. C)
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Selected File Info */}
      {fileName && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-100 rounded-lg text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
            <span className="font-semibold text-slate-800 truncate">{fileName}</span>
            {pageCount > 0 && (
              <span className="text-slate-500 font-mono shrink-0">
                ({pageCount} {pageCount === 1 ? 'page' : 'pages'})
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleClear}
            className="p-1 text-slate-500 hover:text-rose-600 rounded transition-colors shrink-0"
            title="Clear PDF"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Error Message */}
      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Detection Summary */}
      {parsedQuestions.length > 0 && (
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
                  {parsedQuestions.length} MCQ{parsedQuestions.length === 1 ? '' : 's'} Ready
                </span>
              </span>
              <span className="font-mono tabular-nums">
                {matchedCount}/{parsedQuestions.length} matched
              </span>
            </div>
            <p className="text-[11px] opacity-90">
              {answerKeyFound
                ? `Answer Key detected at end (${totalAnswerKeys} keys). Click A–D on any item below to adjust before importing.`
                : unmatchedCount > 0
                ? 'Some answers were not matched automatically. Select the correct option (A–D) below before importing.'
                : 'All answers matched inline. Review below and click Import.'}
            </p>
          </div>

          {/* Scrollable Preview of Parsed MCQs */}
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white pr-1">
            {parsedQuestions.map((q, qIdx) => (
              <div key={`${q.questionNumber}-${qIdx}`} className="p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900 leading-snug">
                    <span className="font-mono text-indigo-700 mr-1">
                      Q{q.questionNumber}.
                    </span>
                    {q.question}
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
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() => handleChangeCorrectAnswer(qIdx, optIdx)}
                        className={`text-left px-2 py-1 rounded text-[11px] border transition-colors flex items-start gap-1.5 ${
                          isCorrect
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                            : 'bg-slate-50 border-transparent text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <span className="font-mono font-bold shrink-0">
                          {OPTION_LETTERS[optIdx]}:
                        </span>
                        <span className="leading-snug">{opt}</span>
                      </button>
                    );
                  })}
                </div>

                {q.answerSource === 'unmatched' && (
                  <p className="text-[10px] font-semibold text-amber-700">
                    Answer not found in key — click the correct option above.
                  </p>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={isImporting || !hasTopic || parsedQuestions.length === 0}
            onClick={handleImportClick}
            className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors"
          >
            {isImporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Importing to Question Bank...</span>
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                <span>
                  Import {parsedQuestions.length} PDF MCQ
                  {parsedQuestions.length === 1 ? '' : 's'}
                </span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Optional Raw Extracted Text Viewer / Re-parser */}
      {extractedText && (
        <div className="border-t border-slate-200 pt-2">
          <button
            type="button"
            onClick={() => setShowRawText((prev) => !prev)}
            className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-600 hover:text-slate-900 py-1"
          >
            <span>View / Edit Extracted PDF Text</span>
            {showRawText ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
          {showRawText && (
            <div className="mt-2 space-y-2">
              <textarea
                rows={7}
                value={extractedText}
                onChange={(e) => setExtractedText(e.target.value)}
                className="w-full p-2.5 text-[11px] font-mono rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
              />
              <button
                type="button"
                onClick={() => applyParsedText(extractedText)}
                className="px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors"
              >
                Re-Parse Text
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
