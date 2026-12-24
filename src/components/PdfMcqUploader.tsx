import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  KeyRound,
  Loader2,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import {
  extractAnswerKeyFromFile,
  extractTextFromPdf,
  normalizeQuestionKey,
  ocrImageFilesMcqs,
  ocrScannedPdfMcqs,
  ocrSelectedPdfPages,
  parseAnswerKeyText,
  parsePdfMcqsWithAnswerKey,
  type OcrLanguage,
  type OcrMode,
  type ParsedPdfQuestion,
  type PdfMcqParseResult
} from '../utils/pdfMcqParser';
import type { ParsedMcq } from '../utils/examHelpers';
import { MathText, isRtlText } from './MathText';

interface PdfMcqUploaderProps {
  onImportQuestions: (questions: ParsedMcq[]) => Promise<void>;
  hasTopic: boolean;
  existingQuestions?: string[];
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB

export const PdfMcqUploader: React.FC<PdfMcqUploaderProps> = ({
  onImportQuestions,
  hasTopic,
  existingQuestions = []
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const keyFileInputRef = useRef<HTMLInputElement | null>(null);
  const lastPdfFileRef = useRef<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const [isScanningKeyFile, setIsScanningKeyFile] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [fileName, setFileName] = useState('');
  const [pageCount, setPageCount] = useState(0);
  const [extractedText, setExtractedText] = useState('');
  const [showRawText, setShowRawText] = useState(false);
  const [parsedQuestions, setParsedQuestions] = useState<ParsedPdfQuestion[]>([]);
  const [answerKeyFound, setAnswerKeyFound] = useState(false);
  const [totalAnswerKeys, setTotalAnswerKeys] = useState(0);
  const [manualKeyText, setManualKeyText] = useState('');
  const [manualKeyMsg, setManualKeyMsg] = useState('');
  const [showKeyTool, setShowKeyTool] = useState(false);
  const [showUnmatchedOnly, setShowUnmatchedOnly] = useState(false);
  const [duplicateInPdfCount, setDuplicateInPdfCount] = useState(0);
  const [skippedNumbers, setSkippedNumbers] = useState<number[]>([]);
  const [readingStatus, setReadingStatus] = useState('');
  const [ocrEngine, setOcrEngine] = useState<'none' | 'cloud' | 'local'>('none');
  const [ocrMode, setOcrMode] = useState<OcrMode>('auto');
  const [visualUrduWarning, setVisualUrduWarning] = useState(false);
  const detectedLangRef = useRef<OcrLanguage>('eng');

  const applyParseResult = (result: PdfMcqParseResult, rawPreview: string) => {
    setExtractedText(rawPreview);
    setParsedQuestions(result.questions);
    setAnswerKeyFound(result.answerKeyFound);
    setTotalAnswerKeys(Object.keys(result.answerKeyMap).length);
    setDuplicateInPdfCount(result.duplicateInPdfCount);
    setSkippedNumbers(result.skippedNumbers || []);
    setManualKeyMsg('');
    if (result.unmatchedCount > 0) {
      setShowKeyTool(true);
    } else {
      setShowKeyTool(false);
      setShowUnmatchedOnly(false);
    }
    if (result.questions.length === 0) {
      setErrorMsg(
        'No 4-option MCQs were detected. Try "Re-Scan as Image (OCR)" below or open "View / Edit Extracted PDF Text" to check formatting.'
      );
    } else {
      setErrorMsg('');
    }
  };

  const applyParsedText = (raw: string) => {
    const result = parsePdfMcqsWithAnswerKey(raw);
    applyParseResult(result, raw);
  };

  const applyKeyMapToQuestions = (keyMap: Record<number, number>) => {
    const keysCount = Object.keys(keyMap).length;
    if (keysCount === 0) {
      setManualKeyMsg(
        'No answers detected. Use formats like: "1. B, 2. C", "1 B  2 C", table rows, or "A, B, C, D".'
      );
      return;
    }

    let appliedCount = 0;
    const updatedByNum = parsedQuestions.map((q) => {
      const mapped = keyMap[q.questionNumber];
      if (mapped !== undefined) {
        appliedCount++;
        return { ...q, correctIndex: mapped, answerSource: 'answer_key' as const };
      }
      return q;
    });

    // If numbered matching hit 0, fall back to sequential position (1..N)
    let finalList = updatedByNum;
    if (appliedCount === 0 && keyMap[1] !== undefined) {
      finalList = parsedQuestions.map((q, idx) => {
        const mapped = keyMap[idx + 1];
        if (mapped !== undefined) {
          appliedCount++;
          return { ...q, correctIndex: mapped, answerSource: 'answer_key' as const };
        }
        return q;
      });
    }

    setParsedQuestions(finalList);
    setAnswerKeyFound(true);
    setTotalAnswerKeys(keysCount);
    setManualKeyMsg(
      appliedCount > 0
        ? `Matched ${appliedCount} of ${parsedQuestions.length} MCQs from your Answer Key.`
        : `Found ${keysCount} keys, but question numbers did not match. Check numbering (1–${parsedQuestions.length}).`
    );
  };

  const handleApplyManualAnswerKey = () => {
    setManualKeyMsg('');
    if (!manualKeyText.trim()) {
      setManualKeyMsg('Paste your Answer Key text first (e.g. 1. B, 2. C or 1 B  2 C or A, B, C, D).');
      return;
    }
    const keyMap = parseAnswerKeyText(manualKeyText, {
      allowWhitespacePairs: true,
      allowSequentialLetters: true
    });
    applyKeyMapToQuestions(keyMap);
  };

  const handleKeyFileSelected = async (file: File | undefined) => {
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImg =
      ['image/jpeg', 'image/png', 'image/webp'].includes(file.type.toLowerCase()) ||
      /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!isPdf && !isImg) {
      setManualKeyMsg('Please upload a PDF or image (.jpg, .png, .webp) containing the Answer Key.');
      return;
    }
    setIsScanningKeyFile(true);
    setManualKeyMsg('Reading Answer Key file...');
    try {
      const { keyMap, rawText } = await extractAnswerKeyFromFile(file, setManualKeyMsg);
      if (rawText) {
        setManualKeyText(rawText);
      }
      applyKeyMapToQuestions(keyMap);
    } catch (err) {
      console.error('Answer key file error:', err);
      setManualKeyMsg('Could not read Answer Key file. Try pasting the key text instead.');
    } finally {
      setIsScanningKeyFile(false);
      if (keyFileInputRef.current) keyFileInputRef.current.value = '';
    }
  };

  const handleForceOcr = async () => {
    const pdfFile = lastPdfFileRef.current;
    if (!pdfFile || isReading) return;
    setErrorMsg('');
    setIsReading(true);
    setReadingStatus('Re-scanning PDF pages as images (OCR)...');
    setOcrEngine('none');
    setVisualUrduWarning(false);
    try {
      const targetLang: OcrLanguage = ocrMode === 'urdu' ? 'urd' : detectedLangRef.current;
      const { result, rawPreviewText, ocrEngine: engine } = await ocrScannedPdfMcqs(
        pdfFile,
        setReadingStatus,
        { mode: ocrMode, language: targetLang }
      );
      setOcrEngine(engine);
      applyParseResult(result, rawPreviewText);
    } catch (err) {
      console.error('Force OCR error:', err);
      const msg = err instanceof Error ? err.message : '';
      setErrorMsg(msg || 'OCR re-scan failed. Please check the PDF file.');
    } finally {
      setIsReading(false);
      setReadingStatus('');
    }
  };

  const handleFilesSelected = async (fileList: FileList | File[] | null) => {
    const files = fileList ? Array.from(fileList) : [];
    if (files.length === 0) return;
    setErrorMsg('');

    const imageFiles = files.filter(
      (f) =>
        ['image/jpeg', 'image/png', 'image/webp'].includes(f.type.toLowerCase()) ||
        /\.(jpe?g|png|webp)$/i.test(f.name)
    );
    const pdfFile = files.find(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );

    if (!pdfFile && imageFiles.length === 0) {
      setErrorMsg('Please select a PDF file (.pdf) or exam paper image (.jpg, .png, .webp).');
      return;
    }

    if (pdfFile && pdfFile.size > MAX_PDF_BYTES) {
      setErrorMsg('PDF file is too large. Please upload a file smaller than 15 MB.');
      return;
    }

    setIsReading(true);
    setReadingStatus(pdfFile ? 'Reading PDF text...' : 'Preparing image(s) for OCR...');
    setOcrEngine('none');
    setFileName(
      pdfFile
        ? pdfFile.name
        : imageFiles.length === 1
        ? imageFiles[0].name
        : `${imageFiles.length} exam images`
    );
    setParsedQuestions([]);
    setExtractedText('');
    setPageCount(0);
    setAnswerKeyFound(false);
    setTotalAnswerKeys(0);
    setSkippedNumbers([]);
    setVisualUrduWarning(false);
    lastPdfFileRef.current = pdfFile ?? null;

    try {
      if (pdfFile) {
        const {
          text,
          pageCount: pages,
          pageTexts,
          scannedPageNumbers,
          hasRtlScript,
          hasVisualReversedUrdu,
          hasComplexMath,
          detectedLanguage
        } = await extractTextFromPdf(pdfFile);
        setPageCount(pages);
        detectedLangRef.current = detectedLanguage;
        const autoMode: OcrMode = hasRtlScript ? 'urdu' : hasComplexMath ? 'math' : 'auto';
        setOcrMode(autoMode);

        if (scannedPageNumbers.length === pages || !text || text.trim().length < 20) {
          // Automatically run full OCR on scanned / image-only PDFs
          const { result, rawPreviewText, ocrEngine: engine } = await ocrScannedPdfMcqs(
            pdfFile,
            setReadingStatus,
            { mode: autoMode, language: detectedLanguage }
          );
          setOcrEngine(engine);
          applyParseResult(result, rawPreviewText);
          return;
        }

        if (scannedPageNumbers.length > 0) {
          // Hybrid PDF: OCR only the blank/image pages (e.g. scanned Answer Key at the end)
          const { pageTextByNumber, ocrEngine: engine } = await ocrSelectedPdfPages(
            pdfFile,
            scannedPageNumbers,
            setReadingStatus,
            { mode: autoMode, language: detectedLanguage }
          );
          const mergedPages = pageTexts.map((existing, idx) => {
            const ocrText = pageTextByNumber[idx + 1];
            return ocrText !== undefined && ocrText.trim() ? ocrText : existing;
          });
          setOcrEngine(engine);
          applyParsedText(mergedPages.filter(Boolean).join('\n\n'));
          if (hasVisualReversedUrdu) {
            setVisualUrduWarning(true);
          }
          return;
        }

        applyParsedText(text);
        if (hasVisualReversedUrdu) {
          setVisualUrduWarning(true);
        }
      } else {
        const targetLang: OcrLanguage = ocrMode === 'urdu' ? 'urd' : 'eng';
        const {
          result,
          pageCount: count,
          rawPreviewText,
          ocrEngine: engine
        } = await ocrImageFilesMcqs(imageFiles, setReadingStatus, {
          mode: ocrMode,
          language: targetLang
        });
        setOcrEngine(engine);
        setPageCount(count);
        applyParseResult(result, rawPreviewText);
      }
    } catch (err) {
      console.error('PDF/Image parse error:', err);
      const msg = err instanceof Error ? err.message : '';
      setErrorMsg(
        msg && /OCR|API key|rate limit|quota|Permission|configured/i.test(msg)
          ? msg
          : 'Failed to read this file. Please make sure it is not password-protected or corrupted.'
      );
    } finally {
      setIsReading(false);
      setReadingStatus('');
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
    setManualKeyText('');
    setManualKeyMsg('');
    setShowKeyTool(false);
    setShowUnmatchedOnly(false);
    setDuplicateInPdfCount(0);
    setSkippedNumbers([]);
    setReadingStatus('');
    setOcrEngine('none');
    setOcrMode('auto');
    setVisualUrduWarning(false);
    detectedLangRef.current = 'eng';
    setErrorMsg('');
    setShowRawText(false);
    lastPdfFileRef.current = null;
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (keyFileInputRef.current) {
      keyFileInputRef.current.value = '';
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

  const existingKeySet = React.useMemo(() => {
    const set = new Set<string>();
    for (const qText of existingQuestions) {
      const key = normalizeQuestionKey(qText);
      if (key) set.add(key);
    }
    return set;
  }, [existingQuestions]);

  const duplicateInBankCount = parsedQuestions.filter((q) => {
    const key = normalizeQuestionKey(q.question);
    return Boolean(key && existingKeySet.has(key));
  }).length;
  const newToUploadCount = parsedQuestions.length - duplicateInBankCount;

  const matchedCount = parsedQuestions.filter(
    (q) => q.answerSource !== 'unmatched'
  ).length;
  const unmatchedCount = parsedQuestions.length - matchedCount;
  const visibleQuestions = parsedQuestions
    .map((q, originalIndex) => ({ q, originalIndex }))
    .filter(({ q }) => (!showUnmatchedOnly ? true : q.answerSource === 'unmatched'));

  return (
    <div className="space-y-4">
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => handleFilesSelected(e.target.files)}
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
          handleFilesSelected(e.dataTransfer.files);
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
            <p className="text-xs font-semibold">
              {readingStatus || 'Reading PDF & matching Answer Key...'}
            </p>
          </div>
        ) : (
          <div className="py-1 flex flex-col items-center gap-2">
            <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-800">
                Click to upload or drag &amp; drop MCQ PDF or Paper Photo
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                English, Urdu, Arabic &amp; Math equations · 1-col, 2-col, scanned/mixed PDFs, photos &amp; Answer Key at end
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
              {ocrEngine === 'cloud'
                ? 'Scanned pages read via OCR. '
                : ocrEngine === 'local'
                ? 'Scanned pages read via local browser OCR (please review wording & answer key). '
                : ''}
              {answerKeyFound
                ? `Answer Key detected at end (${totalAnswerKeys} keys). Click A–D on any item below to adjust before importing.`
                : unmatchedCount > 0
                ? 'Some answers were not matched automatically. Select the correct option (A–D) below before importing.'
                : 'All answers matched inline. Review below and click Import.'}
            </p>
            {(duplicateInPdfCount > 0 || duplicateInBankCount > 0) && (
              <p className="text-[11px] font-medium text-indigo-800 bg-indigo-50/80 border border-indigo-200 rounded px-2 py-1 mt-1">
                {newToUploadCount} new will upload in one batch
                {duplicateInBankCount > 0
                  ? ` · ${duplicateInBankCount} already in Question Bank (auto-skip)`
                  : ''}
                {duplicateInPdfCount > 0
                  ? ` · ${duplicateInPdfCount} repeated in PDF (removed)`
                  : ''}
              </p>
            )}
            {skippedNumbers.length > 0 && (
              <p className="text-[11px] font-medium text-amber-900 bg-amber-100/70 border border-amber-300 rounded px-2 py-1 mt-1">
                Skipped / needs check: Q{skippedNumbers.slice(0, 12).join(', Q')}
                {skippedNumbers.length > 12 ? ` (+${skippedNumbers.length - 12} more)` : ''} (only 4-option MCQs imported)
              </p>
            )}
            {visualUrduWarning && (
              <p className="text-[11px] font-medium text-emerald-900 bg-emerald-100/70 border border-emerald-300 rounded px-2 py-1 mt-1">
                Reversed Urdu text from this PDF was auto-corrected to readable order. Please quickly review wording (and use &ldquo;Re-Scan as Image (OCR)&rdquo; below with a Cloud OCR key if any drawn symbols are missing).
              </p>
            )}
          </div>

          {/* Quick Answer Key Paste / Upload Tool */}
          <div className="border border-slate-200 rounded-lg bg-slate-50/70 overflow-hidden">
            <input
              ref={keyFileInputRef}
              type="file"
              accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handleKeyFileSelected(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => setShowKeyTool((prev) => !prev)}
              className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                <span>Paste or Upload Answer Key (Auto-Match All)</span>
              </span>
              {showKeyTool ? (
                <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              )}
            </button>
            {showKeyTool && (
              <div className="px-3 pb-3 pt-1 space-y-2 border-t border-slate-200 bg-white">
                <p className="text-[11px] text-slate-500 leading-snug">
                  Paste your Answer Key in any format — e.g.{' '}
                  <code className="bg-slate-100 px-1 rounded">1. B  2. C  3. A</code>, table rows (
                  <code className="bg-slate-100 px-1 rounded">1 B  2 C</code>), or letters only (
                  <code className="bg-slate-100 px-1 rounded">A, B, C, D...</code>) — or upload a separate Answer Key PDF/photo.
                </p>
                <textarea
                  rows={4}
                  placeholder={`1. B   2. C   3. A   4. D\nOR\n1 B  2 C  3 A  4 D\nOR\nB, C, A, D, ...`}
                  value={manualKeyText}
                  onChange={(e) => setManualKeyText(e.target.value)}
                  className="w-full p-2 text-[11px] font-mono rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isScanningKeyFile}
                      onClick={handleApplyManualAnswerKey}
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white text-xs font-semibold rounded-lg transition-colors shrink-0"
                    >
                      Apply Answer Key
                    </button>
                    <button
                      type="button"
                      disabled={isScanningKeyFile}
                      onClick={() => keyFileInputRef.current?.click()}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-800 border border-slate-300 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors shrink-0"
                    >
                      {isScanningKeyFile ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>Upload Key (PDF / Photo)</span>
                    </button>
                  </div>
                  {manualKeyMsg && (
                    <span className="text-[11px] text-slate-700 leading-tight text-right">
                      {manualKeyMsg}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Filter Bar for Large Question Lists */}
          {unmatchedCount > 0 && parsedQuestions.length > 5 && (
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-500">
                Showing {visibleQuestions.length} of {parsedQuestions.length}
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

          {/* Scrollable Preview of Parsed MCQs */}
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white pr-1">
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
                        onClick={() => handleChangeCorrectAnswer(qIdx, optIdx)}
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
                        <span
                          dir={optIsRtl ? 'rtl' : 'auto'}
                          className="leading-relaxed min-w-0 flex-1"
                        >
                          <MathText text={opt} />
                        </span>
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
              );
            })}
          </div>

          <button
            type="button"
            disabled={isImporting || !hasTopic || parsedQuestions.length === 0 || newToUploadCount === 0}
            onClick={handleImportClick}
            className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors"
          >
            {isImporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Uploading {newToUploadCount} MCQs in one batch...</span>
              </>
            ) : newToUploadCount === 0 ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>All {parsedQuestions.length} MCQs Already in Question Bank</span>
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                <span>
                  Upload {newToUploadCount} New PDF MCQ{newToUploadCount === 1 ? '' : 's'}
                  {duplicateInBankCount > 0 ? ` (Skip ${duplicateInBankCount} Dup)` : ' (1 Batch)'}
                </span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Optional Raw Extracted Text Viewer / Re-parser & Manual OCR Re-Scan */}
      {(extractedText || (lastPdfFileRef.current && !isReading)) && (
        <div className="border-t border-slate-200 pt-2 space-y-2">
          <div className="flex items-center justify-between gap-2">
            {extractedText ? (
              <button
                type="button"
                onClick={() => setShowRawText((prev) => !prev)}
                className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 py-1"
              >
                <span>View / Edit Extracted PDF Text</span>
                {showRawText ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            ) : (
              <span />
            )}
            {lastPdfFileRef.current && !isReading && (
              <div className="flex items-center gap-1.5 shrink-0">
                <select
                  aria-label="OCR Mode"
                  value={ocrMode}
                  onChange={(e) => setOcrMode(e.target.value as OcrMode)}
                  className="px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded-md focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  <option value="auto">Auto</option>
                  <option value="urdu">Urdu / Arabic</option>
                  <option value="math">Math</option>
                </select>
                <button
                  type="button"
                  onClick={handleForceOcr}
                  className="px-2.5 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-md transition-colors shrink-0"
                >
                  Re-Scan as Image (OCR)
                </button>
              </div>
            )}
          </div>
          {showRawText && extractedText && (
            <div className="space-y-2">
              <textarea
                rows={7}
                dir="auto"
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
