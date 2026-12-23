import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ParsedMcq } from './examHelpers';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ParsedPdfQuestion extends ParsedMcq {
  questionNumber: number;
  answerSource: 'answer_key' | 'inline' | 'unmatched';
}

export interface PdfMcqParseResult {
  questions: ParsedPdfQuestion[];
  answerKeyMap: Record<number, number>;
  answerKeyFound: boolean;
  matchedCount: number;
  unmatchedCount: number;
  rawAnswerKeySnippet: string;
}

interface PositionedItem {
  str: string;
  x: number;
  y: number;
  width: number;
}

/**
 * Extracts text from a PDF File in the browser, preserving visual line order
 * and spacing via X/Y coordinates so MCQ blocks and answer keys stay aligned.
 */
export async function extractTextFromPdf(file: File): Promise<{
  text: string;
  pageCount: number;
}> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  const pagesText: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    const items: PositionedItem[] = [];
    for (const raw of content.items) {
      if (!('str' in raw)) continue;
      const str = raw.str;
      if (!str || !str.trim()) continue;
      const transform = raw.transform || [1, 0, 0, 1, 0, 0];
      items.push({
        str,
        x: Number(transform[4]) || 0,
        y: Number(transform[5]) || 0,
        width: Number(raw.width) || 0
      });
    }

    // Group items into visual rows by Y coordinate (tolerance +/- 3.5pt)
    items.sort((a, b) => {
      if (Math.abs(b.y - a.y) > 3.5) return b.y - a.y;
      return a.x - b.x;
    });

    const rows: PositionedItem[][] = [];
    for (const item of items) {
      const lastRow = rows[rows.length - 1];
      if (lastRow && Math.abs(lastRow[0].y - item.y) <= 3.5) {
        lastRow.push(item);
      } else {
        rows.push([item]);
      }
    }

    const lines = rows.map((row) => {
      row.sort((a, b) => a.x - b.x);
      let line = '';
      let prevEndX = -1;
      for (const part of row) {
        const cleanPart = part.str.replace(/\s+/g, ' ');
        if (!line) {
          line = cleanPart.trimStart();
        } else {
          const gap = part.x - prevEndX;
          if (gap > 16) {
            line += '   ' + cleanPart.trimStart();
          } else if (gap > 1.5 && !line.endsWith(' ') && !cleanPart.startsWith(' ')) {
            line += ' ' + cleanPart;
          } else {
            line += cleanPart;
          }
        }
        prevEndX = part.x + Math.max(part.width, cleanPart.length * 4);
      }
      return line.trim();
    });

    pagesText.push(lines.filter(Boolean).join('\n'));
  }

  return {
    text: pagesText.join('\n\n'),
    pageCount: pdf.numPages
  };
}

const LETTER_TO_INDEX: Record<string, number> = {
  A: 0,
  B: 1,
  C: 2,
  D: 3,
  '1': 0,
  '2': 1,
  '3': 2,
  '4': 3
};

/**
 * Splits a single line containing multiple inline options such as:
 * "A) Cat   B) Dog   C) Bird   D) Fish"
 * into individual option tokens while avoiding false splits inside normal words.
 */
function extractInlineOptions(line: string): { label: string; text: string }[] {
  const markerRegex =
    /(?:^|\s{2,}|\s+(?=\(?[A-Da-d][\)\.\:\]]\s))[\(\[]?([A-Da-d])[\)\.\:\]]\s*/g;
  const matches: { label: string; index: number; end: number }[] = [];

  let m: RegExpExecArray | null;
  while ((m = markerRegex.exec(line)) !== null) {
    matches.push({
      label: m[1].toUpperCase(),
      index: m.index,
      end: markerRegex.lastIndex
    });
  }

  if (matches.length === 0) return [];

  // Must start near the beginning of the line with an option marker
  const firstTokenPrefix = line.slice(0, matches[0].index).trim();
  if (firstTokenPrefix.length > 2) return [];

  // Ensure labels are strictly ascending (e.g. A, B or A, B, C, D or C, D)
  const expectedOrder = ['A', 'B', 'C', 'D'];
  for (let i = 1; i < matches.length; i++) {
    if (
      expectedOrder.indexOf(matches[i].label) <=
      expectedOrder.indexOf(matches[i - 1].label)
    ) {
      return [];
    }
  }

  const results: { label: string; text: string }[] = [];
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].end;
    const end = i + 1 < matches.length ? matches[i + 1].index : line.length;
    const text = line.slice(start, end).trim();
    if (text.length > 0 || matches.length === 1) {
      results.push({ label: matches[i].label, text });
    }
  }

  return results;
}

/**
 * Checks whether a line looks like an Answer Key header near the end of the document.
 */
function isAnswerKeyHeader(line: string): boolean {
  const clean = line
    .replace(/[*_#:\-=]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean || clean.length > 60) return false;
  return /^(?:final\s+)?(?:correct\s+)?(?:mcq\s+|mcqs\s+|quiz\s+|exam\s+|test\s+)?(?:answers?(?:\s+key)?|answer\s*sheet|ans(?:wer)?\s*key|solutions?|keys?)(?:\s+(?:table|list|section|below|sheet))?$/i.test(
    clean
  );
}

/**
 * Checks whether a line is a pure Answer Key row (one or more "1. B", "2-C", "Q3: (A)" pairs).
 */
function extractAnswerKeyPairs(text: string): Record<number, number> {
  const map: Record<number, number> = {};
  const lines = text.split('\n');

  // Pattern matches e.g. "1. B", "1) (b)", "Q1: C", "1 - D", "12. A)", "1. B   2. C   3. D"
  const pairRegex =
    /(?:^|[\s,|;])(?:Q(?:uestion)?\.?\s*)?(\d{1,3})\s*[\.\)\:\-]\s*[\(\[]?([A-Da-d])[\)\]\.\,]?(?=\s|$|[\,\|\;]|[\-\–]\s)/gi;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Also handle "1. B) Option text..." when it's a single entry per line inside answer section
    const singleVerboseMatch = line.match(
      /^(?:Q(?:uestion)?\.?\s*)?(\d{1,3})\s*[\.\)\:\-]\s*(?:Answer\s*[:\-]?\s*|Ans\s*[:\-]?\s*|Option\s+)?[\(\[]?([A-Da-d])[\)\]\.\:\-\s]/i
    );

    let foundOnLine = false;
    let m: RegExpExecArray | null;
    pairRegex.lastIndex = 0;
    while ((m = pairRegex.exec(line)) !== null) {
      const qNum = Number(m[1]);
      const ansLetter = m[2].toUpperCase();
      if (qNum >= 1 && qNum <= 500 && LETTER_TO_INDEX[ansLetter] !== undefined) {
        map[qNum] = LETTER_TO_INDEX[ansLetter];
        foundOnLine = true;
      }
    }

    if (!foundOnLine && singleVerboseMatch) {
      const qNum = Number(singleVerboseMatch[1]);
      const ansLetter = singleVerboseMatch[2].toUpperCase();
      if (qNum >= 1 && qNum <= 500 && LETTER_TO_INDEX[ansLetter] !== undefined) {
        map[qNum] = LETTER_TO_INDEX[ansLetter];
      }
    }
  }

  return map;
}

/**
 * Checks whether a line looks like noisy page furniture (e.g. "Page 2 of 10" or standalone "3").
 */
function isNoiseLine(line: string): boolean {
  const clean = line.trim();
  if (!clean) return true;
  if (/^page\s+\d+(?:\s+of\s+\d+)?$/i.test(clean)) return true;
  if (/^[\-–—=\s]*\d{1,3}[\-–—=\s]*$/.test(clean)) return true;
  if (/^[\-_=]{4,}$/.test(clean)) return true;
  return false;
}

/**
 * Checks if a line is exclusively made of compact answer-key pairs (used when
 * the PDF omits an explicit "Answer Key" heading at the bottom).
 */
function isCompactAnswerOnlyLine(line: string): boolean {
  const stripped = line
    .replace(/(?:Q(?:uestion)?\.?\s*)?\d{1,3}\s*[\.\)\:\-]\s*[\(\[]?[A-Da-d][\)\]]?/gi, '')
    .replace(/[\s,|;\-]+/g, '');
  return stripped.length === 0 && /\d/.test(line) && /[A-Da-d]/i.test(line);
}

/**
 * Parses extracted PDF text (or plain text) where MCQs appear in the body and
 * the Answer Key appears at the end (also supports inline answers seamlessly).
 */
export function parsePdfMcqsWithAnswerKey(rawText: string): PdfMcqParseResult {
  if (!rawText || !rawText.trim()) {
    return {
      questions: [],
      answerKeyMap: {},
      answerKeyFound: false,
      matchedCount: 0,
      unmatchedCount: 0,
      rawAnswerKeySnippet: ''
    };
  }

  const allLines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => !isNoiseLine(l));

  // Step 1: Locate Answer Key section (search from bottom up so earlier mention of "answers" doesn't split prematurely)
  let answerSplitIndex = -1;
  for (let i = allLines.length - 1; i >= 0; i--) {
    if (isAnswerKeyHeader(allLines[i])) {
      // Only treat as end answer key if there is at least one answer pair below it
      const candidateBody = allLines.slice(i + 1).join('\n');
      const candidateMap = extractAnswerKeyPairs(candidateBody);
      if (Object.keys(candidateMap).length > 0) {
        answerSplitIndex = i;
        break;
      }
    }
  }

  // Fallback: detect trailing cluster of compact answer-only lines (no heading)
  if (answerSplitIndex === -1) {
    let tailStart = allLines.length;
    for (let i = allLines.length - 1; i >= 0; i--) {
      if (isCompactAnswerOnlyLine(allLines[i])) {
        tailStart = i;
      } else {
        break;
      }
    }
    if (tailStart < allLines.length) {
      const candidateMap = extractAnswerKeyPairs(allLines.slice(tailStart).join('\n'));
      if (Object.keys(candidateMap).length >= 2) {
        answerSplitIndex = tailStart;
      }
    }
  }

  const questionLines =
    answerSplitIndex >= 0 ? allLines.slice(0, answerSplitIndex) : allLines;
  const answerLines =
    answerSplitIndex >= 0 ? allLines.slice(answerSplitIndex) : [];
  const rawAnswerKeySnippet = answerLines.join('\n');
  const answerKeyMap =
    answerSplitIndex >= 0 ? extractAnswerKeyPairs(rawAnswerKeySnippet) : {};
  const answerKeyFound = Object.keys(answerKeyMap).length > 0;

  // Step 2: Parse MCQs from the question section
  const parsed: ParsedPdfQuestion[] = [];
  let current: {
    questionNumber: number;
    questionLines: string[];
    options: string[];
    inlineCorrectIndex: number | null;
  } | null = null;
  let fallbackAutoNumber = 0;

  const commitCurrent = () => {
    if (!current) return;
    if (current.options.length === 4) {
      const qText = current.questionLines
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 1000);
      const cleanOpts = current.options.map((o) =>
        o.replace(/\s+/g, ' ').trim().slice(0, 400)
      );

      if (qText.length >= 3 && cleanOpts.every((o) => o.length > 0)) {
        const keyAnswer = answerKeyMap[current.questionNumber];
        let correctIndex = 0;
        let answerSource: ParsedPdfQuestion['answerSource'] = 'unmatched';

        if (keyAnswer !== undefined) {
          correctIndex = keyAnswer;
          answerSource = 'answer_key';
        } else if (current.inlineCorrectIndex !== null) {
          correctIndex = current.inlineCorrectIndex;
          answerSource = 'inline';
        }

        parsed.push({
          questionNumber: current.questionNumber,
          question: qText,
          options: cleanOpts,
          correctIndex,
          answerSource
        });
      }
    }
    current = null;
  };

  const inlineAnsRegex =
    /^(?:\*\*)?(?:Answer|Correct(?:\s+Answer)?|Ans|Key)[\s\:\-\=]+(?:\*\*)?[\(\[]?([A-Da-d1-4])[\)\]]?/i;
  const questionStartRegex =
    /^(?:Q(?:uestion)?\.?\s*)?(\d{1,3})\s*[\)\.\:\-]\s*(.+)$/i;

  for (let i = 0; i < questionLines.length; i++) {
    const line = questionLines[i];

    // Check for inline answer line (e.g. "Answer: B")
    const ansMatch = line.match(inlineAnsRegex);
    if (ansMatch && current) {
      const token = ansMatch[1].toUpperCase();
      if (LETTER_TO_INDEX[token] !== undefined) {
        current.inlineCorrectIndex = LETTER_TO_INDEX[token];
      }
      continue;
    }

    // Check for option(s) on this line (supports 1, 2, or 4 options on one line)
    const inlineOpts = extractInlineOptions(line);
    if (inlineOpts.length > 0 && current) {
      for (const opt of inlineOpts) {
        const optIdx = LETTER_TO_INDEX[opt.label];
        if (optIdx === undefined) continue;
        let optText = opt.text.replace(/\*\*/g, '').trim();
        if (/\*\s*$|\(correct\)/i.test(optText)) {
          current.inlineCorrectIndex = optIdx;
          optText = optText.replace(/\*\s*$|\(correct\)/gi, '').trim();
        }
        // Place by letter index when sequential/missing, or append cleanly
        if (optIdx === current.options.length && current.options.length < 4) {
          current.options.push(optText);
        } else if (optIdx < 4) {
          current.options[optIdx] = optText;
        }
      }
      continue;
    }

    // Check for new numbered question start
    const qMatch = line.match(questionStartRegex);
    if (qMatch) {
      const detectedNum = Number(qMatch[1]);
      const restText = qMatch[2].replace(/\*\*/g, '').trim();

      // Avoid mistaking a trailing option fragment or short number label for a question
      if (restText.length >= 3) {
        commitCurrent();
        fallbackAutoNumber = detectedNum;
        current = {
          questionNumber: detectedNum,
          questionLines: [restText],
          options: [],
          inlineCorrectIndex: null
        };
        continue;
      }
    }

    // Continuation line: either part of the question stem or wrapped text of the last option
    if (current) {
      if (current.options.length === 0) {
        // Skip section headings right after a completed question
        if (
          /^(?:section|part|chapter|unit)\s+[a-z0-9]+/i.test(line) &&
          current.questionLines.length === 0
        ) {
          continue;
        }
        current.questionLines.push(line.replace(/\*\*/g, '').trim());
      } else if (current.options.length <= 4) {
        const lastIdx = current.options.length - 1;
        if (lastIdx >= 0 && line.length > 0 && !/^(?:section|part|chapter|unit)\s+/i.test(line)) {
          current.options[lastIdx] = `${current.options[lastIdx]} ${line}`.trim();
        }
      }
    }
  }

  commitCurrent();

  // If answer keys exist sequentially (1..N) and question numbers shifted, keep exact match first
  const matchedCount = parsed.filter((q) => q.answerSource !== 'unmatched').length;
  const unmatchedCount = parsed.length - matchedCount;

  return {
    questions: parsed,
    answerKeyMap,
    answerKeyFound,
    matchedCount,
    unmatchedCount,
    rawAnswerKeySnippet
  };
}
