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
  duplicateInPdfCount: number;
  rawAnswerKeySnippet: string;
}

/**
 * Produces a normalized fingerprint for a question stem so repeated questions
 * (ignoring numbering, casing, extra spaces, and punctuation) are detected reliably.
 */
export function normalizeQuestionKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/^\s*(?:q(?:uestion)?\.?\s*)?\d{1,3}\s*[\.\)\:\-]\s*/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

interface PositionedItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  endX: number;
}

interface OptionMarker {
  label: 'A' | 'B' | 'C' | 'D';
  x: number;
  y: number;
  endX: number;
  item: PositionedItem;
  rawPrefixLen: number;
}

const OPTION_ORDER: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];

/**
 * Normalizes quirky PDF Unicode whitespace and dashes/arrows into clean ASCII equivalents.
 */
function normalizePdfText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u00A0\u2007\u202F\u200B\uFEFF]/g, ' ')
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2212]/g, '-')
    .replace(/[\u2192\u2794\u279C\u21D2]/g, '->');
}

/**
 * Groups positioned PDF items into top-to-bottom visual rows.
 */
function groupItemsIntoRows(items: PositionedItem[], yTolerance = 3.5): PositionedItem[][] {
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > yTolerance) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: PositionedItem[][] = [];
  for (const item of sorted) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow[0].y - item.y) <= yTolerance) {
      lastRow.push(item);
    } else {
      rows.push([item]);
    }
  }
  return rows;
}

/**
 * Joins a row of positioned items into a single string with spacing proportional to X gaps.
 * Handles inline superscripts (e.g. "2" followed by slightly higher smaller "16" -> "2^16").
 */
function joinRowItems(row: PositionedItem[], gapThreshold = 16): string {
  const sorted = [...row].sort((a, b) => a.x - b.x);
  let line = '';
  let prev: PositionedItem | null = null;

  for (const part of sorted) {
    const cleanPart = part.str.replace(/\s+/g, ' ');
    if (!cleanPart.trim()) continue;

    if (!line || !prev) {
      line = cleanPart.trimStart();
    } else {
      const gap = part.x - prev.endX;
      const isSuperscript =
        /^\d{1,3}$/.test(cleanPart.trim()) &&
        /\d$/.test(line.trim()) &&
        part.height > 0 &&
        prev.height > 0 &&
        part.height < prev.height * 0.88 &&
        part.y > prev.y + 1.5 &&
        gap < 8;

      if (isSuperscript) {
        line = line.trimEnd() + '^' + cleanPart.trim();
      } else if (gap > gapThreshold) {
        line += '   ' + cleanPart.trimStart();
      } else if (gap > 1.2 && !line.endsWith(' ') && !cleanPart.startsWith(' ')) {
        line += ' ' + cleanPart;
      } else {
        line += cleanPart;
      }
    }
    prev = part;
  }
  return line.replace(/\s+/g, ' ').trim();
}

/**
 * Joins items inside a single question column or stem into clean single-line text,
 * preserving superscripts such as 2^16, 2^32, 2^64, 2^128.
 */
function joinColumnItems(items: PositionedItem[]): string {
  if (items.length === 0) return '';
  // Use a slightly looser row tolerance so superscripts stay with their base line
  const rows = groupItemsIntoRows(items, 5.5);
  return rows
    .map((r) => joinRowItems(r, 14))
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Detects whether a line is page header/footer furniture such as
 * "Print DateTime: 23-Dec-2026 03:37 PM   Page 1 of 8".
 */
function isHeaderFooterFurniture(line: string): boolean {
  const clean = line.trim();
  if (!clean) return true;
  if (/^page\s+\d+(?:\s+of\s+\d+)?$/i.test(clean)) return true;
  if (/^print\s*date\s*time\s*:/i.test(clean)) return true;
  if (/\bpage\s+\d+\s+of\s+\d+\s*$/i.test(clean) && /\bdate\s*time|printed\b|\d{2}:\d{2}\s*(?:am|pm)/i.test(clean)) {
    return true;
  }
  return false;
}

/**
 * Splits a positioned item if it contains multiple inline option markers such as
 * "(A) True   (B) False" merged into a single PDF text run.
 */
function expandMergedOptionItems(items: PositionedItem[]): PositionedItem[] {
  const expanded: PositionedItem[] = [];
  const multiMarkerRegex = /(?:\(([A-Da-d])\)|\[([A-Da-d])\]|(?:^|\s{2,})([A-Da-d])[\)\.])(?=\s|\S)/g;

  for (const item of items) {
    const matches: { index: number; label: string }[] = [];
    multiMarkerRegex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = multiMarkerRegex.exec(item.str)) !== null) {
      const lbl = (m[1] || m[2] || m[3] || '').toUpperCase();
      if (!lbl) continue;
      // Avoid false hits inside words like "network(a)" or "TCP/IP"
      const prevChar = m.index > 0 ? item.str[m.index - 1] : '';
      if (m.index > 0 && /[A-Za-z0-9]/.test(prevChar)) continue;
      matches.push({ index: m.index, label: lbl });
    }

    if (matches.length <= 1) {
      expanded.push(item);
      continue;
    }

    // Verify ascending distinct labels before splitting
    const orderIdx = matches.map((mk) => OPTION_ORDER.indexOf(mk.label as 'A' | 'B' | 'C' | 'D'));
    const isAscending = orderIdx.every((val, i) => val >= 0 && (i === 0 || val > orderIdx[i - 1]));
    if (!isAscending) {
      expanded.push(item);
      continue;
    }

    const totalLen = Math.max(1, item.str.length);
    for (let i = 0; i < matches.length; i++) {
      const start = i === 0 ? 0 : matches[i].index;
      const end = i + 1 < matches.length ? matches[i + 1].index : item.str.length;
      const subStr = item.str.slice(start, end);
      if (!subStr.trim()) continue;
      const startX = item.x + (start / totalLen) * item.width;
      const subW = ((end - start) / totalLen) * item.width;
      expanded.push({
        str: subStr,
        x: startX,
        y: item.y,
        width: subW,
        height: item.height,
        endX: startX + subW
      });
    }
  }

  return expanded;
}

/**
 * Removes a leading option marker such as "(A)", "[B]", "C)", "D." from an option string.
 */
function stripLeadingOptionMarker(text: string, label: 'A' | 'B' | 'C' | 'D'): string {
  const re = new RegExp(`^\\s*[\\(\\[]?${label}[\\)\\]\\.\\:]\\s*`, 'i');
  return text.replace(re, '').trim();
}

/**
 * Finds the best ordered sequence of A, B, C, D markers inside a question's positioned items.
 */
function findOptionMarkers(items: PositionedItem[]): OptionMarker[] | null {
  const candidates: Record<'A' | 'B' | 'C' | 'D', OptionMarker[]> = {
    A: [],
    B: [],
    C: [],
    D: []
  };

  for (const item of items) {
    const trimmed = item.str.trimStart();
    // Matches "(A)", "(A)Text", "[B] Text", "A) Text", "A. Text"
    const m = trimmed.match(/^(?:\(([A-Da-d])\)|\[([A-Da-d])\]|([A-Da-d])[\)\.])(?:\s|$|(?=[A-Z0-9\(]))/);
    if (!m) continue;
    // Extra guard for unbracketed "A. " inside sentences: require uppercase letter
    const rawLetter = m[1] || m[2] || m[3];
    if (m[3] && rawLetter !== rawLetter.toUpperCase()) continue;
    const label = rawLetter.toUpperCase() as 'A' | 'B' | 'C' | 'D';
    const leadingSpaces = item.str.length - trimmed.length;
    const xOffset =
      item.str.length > 0 ? (leadingSpaces / item.str.length) * item.width : 0;

    candidates[label].push({
      label,
      x: item.x + xOffset,
      y: item.y,
      endX: item.endX,
      item,
      rawPrefixLen: leadingSpaces + m[0].length
    });
  }

  if (
    candidates.A.length === 0 ||
    candidates.B.length === 0 ||
    candidates.C.length === 0 ||
    candidates.D.length === 0
  ) {
    return null;
  }

  // Pick the best aligned quartet (preferring top-most valid A -> B -> C -> D layout)
  for (const a of candidates.A) {
    for (const b of candidates.B) {
      if (b.y > a.y + 20) continue;
      for (const c of candidates.C) {
        if (c.y > a.y + 20) continue;
        for (const d of candidates.D) {
          if (d.y > a.y + 20) continue;

          // Case 1: 4-column horizontal row (all within ~26pt vertically, ascending X)
          const ys = [a.y, b.y, c.y, d.y];
          const ySpread = Math.max(...ys) - Math.min(...ys);
          if (ySpread <= 26 && a.x < b.x - 10 && b.x < c.x - 10 && c.x < d.x - 10) {
            return [a, b, c, d];
          }

          // Case 2: 2x2 grid (A left, B right; C left, D right below A & B)
          const topSpread = Math.abs(a.y - b.y);
          const botSpread = Math.abs(c.y - d.y);
          if (
            topSpread <= 18 &&
            botSpread <= 18 &&
            Math.min(a.y, b.y) > Math.max(c.y, d.y) + 8 &&
            a.x < b.x - 20 &&
            c.x < d.x - 20
          ) {
            return [a, b, c, d];
          }

          // Case 3: Vertical single column (A above B above C above D)
          if (a.y > b.y + 6 && b.y > c.y + 6 && c.y > d.y + 6 && Math.abs(a.x - b.x) < 60) {
            return [a, b, c, d];
          }
        }
      }
    }
  }

  return null;
}

/**
 * Attempts to reconstruct clean MCQs on a PDF page using X/Y column & 2x2-grid geometry.
 * Returns normalized question lines if successful, or null to fall back to row text.
 */
function extractPageMcqsLayoutAware(
  pageItems: PositionedItem[],
  pageWidth: number
): string | null {
  // Remove footer/header furniture rows first
  const rawRows = groupItemsIntoRows(pageItems, 3.5);
  const keptItems: PositionedItem[] = [];
  for (const row of rawRows) {
    const rowText = joinRowItems(row, 16);
    if (isHeaderFooterFurniture(rowText)) continue;
    keptItems.push(...row);
  }

  // If this page looks like an Answer Key header page, use plain row extraction
  const pageTextPreview = rawRows
    .slice(0, 6)
    .map((r) => joinRowItems(r, 16))
    .join('\n');
  if (/multiple\s+choice\s+(?:correct\s+)?answers?|answer\s*key|answers?\s*sheet/i.test(pageTextPreview)) {
    return null;
  }

  // Find question-number anchors near the left margin
  const leftMarginLimit = Math.max(110, pageWidth * 0.18);
  const contentRows = groupItemsIntoRows(keptItems, 4.0);
  const qAnchors: { num: number; y: number; x: number }[] = [];

  for (const row of contentRows) {
    row.sort((a, b) => a.x - b.x);
    const first = row[0];
    if (!first || first.x > leftMarginLimit) continue;
    const rowText = joinRowItems(row, 16);
    // Ignore paper title / section instructions like "Q1. Choose the correct answer. (1 x 115 = 115)"
    if (/choose\s+the\s+correct\s+answer|marks?\s*=|\(\s*\d+\s*x\s*\d+/i.test(rowText)) continue;

    const m = rowText.match(/^(?:Q(?:uestion)?\.?\s*)?(\d{1,3})\s*[\.\)\:\-]\s*(.+)/i);
    if (!m) continue;
    const num = Number(m[1]);
    if (num < 1 || num > 500) continue;
    qAnchors.push({ num, y: first.y, x: first.x });
  }

  if (qAnchors.length < 2) return null;

  const formattedBlocks: string[] = [];
  let parsedWithMarkers = 0;

  for (let i = 0; i < qAnchors.length; i++) {
    const anchor = qAnchors[i];
    const topY = anchor.y + 8;
    const bottomY = i + 1 < qAnchors.length ? qAnchors[i + 1].y + 8 : -Infinity;

    const sliceRaw = keptItems.filter((it) => it.y <= topY && it.y > bottomY);
    if (sliceRaw.length === 0) continue;

    const sliceItems = expandMergedOptionItems(sliceRaw);
    const markers = findOptionMarkers(sliceItems);
    if (!markers) continue;

    const [mA, mB, mC, mD] = markers;
    const optionTopRef = Math.max(mA.y, mB.y);
    const ys = [mA.y, mB.y, mC.y, mD.y];
    const ySpread = Math.max(...ys) - Math.min(...ys);

    const isFourColumn =
      ySpread <= 26 && mA.x < mB.x - 10 && mB.x < mC.x - 10 && mC.x < mD.x - 10;
    const isTwoByTwo =
      !isFourColumn &&
      Math.abs(mA.y - mB.y) <= 22 &&
      Math.abs(mC.y - mD.y) <= 22 &&
      Math.min(mA.y, mB.y) > Math.max(mC.y, mD.y) + 8;

    // Question stem: everything strictly above the highest option marker row
    // Keep small superscript digits (like 16, 32, 64, 128 in 2^16) attached to the option band
    const stemThreshold = isFourColumn
      ? Math.max(...ys) + 5.5
      : optionTopRef + 5.5;
    const baseMarkerHeight = Math.max(mA.item.height, mB.item.height, 9);
    const isOptionSuperscript = (it: PositionedItem) =>
      /^\d{1,3}$/.test(it.str.trim()) &&
      it.y > stemThreshold &&
      it.y <= stemThreshold + 6 &&
      it.height > 0 &&
      it.height < baseMarkerHeight * 0.85;
    const stemItems = sliceItems.filter((it) => it.y > stemThreshold && !isOptionSuperscript(it));
    const optionBandItems = sliceItems.filter((it) => it.y <= stemThreshold || isOptionSuperscript(it));

    const stemText = joinColumnItems(stemItems)
      .replace(/^(?:Q(?:uestion)?\.?\s*)?\d{1,3}\s*[\.\)\:\-]\s*/i, '')
      .trim();
    if (!stemText) continue;

    const optBuckets: PositionedItem[][] = [[], [], [], []];

    if (isFourColumn) {
      // Dynamic column boundaries right before each option marker (A, B, C, D)
      const colB = mB.x - 2;
      const colC = mC.x - 2;
      const colD = mD.x - 2;

      for (const it of optionBandItems) {
        if (it.x < colB) optBuckets[0].push(it);
        else if (it.x < colC) optBuckets[1].push(it);
        else if (it.x < colD) optBuckets[2].push(it);
        else optBuckets[3].push(it);
      }
    } else if (isTwoByTwo) {
      const splitY = (Math.min(mA.y, mB.y) + Math.max(mC.y, mD.y)) / 2 + 2;
      const topColB = mB.x - 2;
      const botColD = mD.x - 2;

      for (const it of optionBandItems) {
        if (it.y >= splitY) {
          if (it.x < topColB) optBuckets[0].push(it);
          else optBuckets[1].push(it);
        } else {
          if (it.x < botColD) optBuckets[2].push(it);
          else optBuckets[3].push(it);
        }
      }
    } else {
      // Vertical 1-column options
      for (const it of optionBandItems) {
        if (it.y > (mA.y + mB.y) / 2) optBuckets[0].push(it);
        else if (it.y > (mB.y + mC.y) / 2) optBuckets[1].push(it);
        else if (it.y > (mC.y + mD.y) / 2) optBuckets[2].push(it);
        else optBuckets[3].push(it);
      }
    }

    const optTexts = optBuckets.map((bucket, idx) =>
      stripLeadingOptionMarker(joinColumnItems(bucket), OPTION_ORDER[idx])
    );

    if (optTexts.every((t) => t.length > 0)) {
      parsedWithMarkers++;
      formattedBlocks.push(
        [
          `${anchor.num}. ${stemText}`,
          `A) ${optTexts[0]}`,
          `B) ${optTexts[1]}`,
          `C) ${optTexts[2]}`,
          `D) ${optTexts[3]}`
        ].join('\n')
      );
    }
  }

  // Only accept layout-aware output if it cleanly captured at least half of the page's questions
  if (parsedWithMarkers >= Math.max(2, Math.floor(qAnchors.length * 0.5))) {
    return formattedBlocks.join('\n\n');
  }
  return null;
}

/**
 * Extracts text from a PDF File in the browser, preserving column/grid MCQ structure
 * and filtering rotated watermarks and page footers so answer keys match cleanly.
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
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();

    const items: PositionedItem[] = [];
    for (const raw of content.items) {
      if (!('str' in raw)) continue;
      const str = normalizePdfText(raw.str);
      if (!str || !str.trim()) continue;
      const transform = raw.transform || [1, 0, 0, 1, 0, 0];
      // Skip diagonally rotated watermark text (keep strictly horizontal text)
      const skewY = Number(transform[1]) || 0;
      const skewX = Number(transform[2]) || 0;
      if (Math.abs(skewY) > 0.25 || Math.abs(skewX) > 0.25) continue;

      const x = Number(transform[4]) || 0;
      const y = Number(transform[5]) || 0;
      const width = Number(raw.width) || str.length * 4;
      const height = Math.abs(Number(raw.height) || Number(transform[3]) || 0);
      items.push({
        str,
        x,
        y,
        width,
        height,
        endX: x + Math.max(width, str.trim().length * 3.5)
      });
    }

    // Try layout-aware MCQ column/grid extraction first
    const structuredPage = extractPageMcqsLayoutAware(items, viewport.width || 612);
    if (structuredPage) {
      pagesText.push(structuredPage);
      continue;
    }

    // Fallback: clean visual row grouping (used for Answer Key pages & standard single-column PDFs)
    const rows = groupItemsIntoRows(items, 3.5);
    const lines = rows
      .map((row) => joinRowItems(row, 16))
      .filter((line) => line && !isHeaderFooterFurniture(line));
    pagesText.push(lines.join('\n'));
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
 * or "(A)Cat  (B)Dog  (C)Bird  (D)Fish" (even with no space after closing parenthesis).
 */
function extractInlineOptions(line: string): { label: string; text: string }[] {
  const markerRegex =
    /(?:^|\s{2,}|\s+(?=[\(\[][A-Da-d][\)\]]|[A-Da-d][\)\.\:\]]\s))[\(\[]?([A-Da-d])[\)\.\:\]]\s*/g;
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
 * Handles headers such as "Multiple Choice Correct Answers", "ANSWER KEY (1-115)",
 * "MCQ Answers - BSIT", "Correct Options:", "Key to Questions", "Solutions & Answers", etc.
 */
function isAnswerKeyHeader(line: string): boolean {
  const clean = line
    .replace(/[*_#:\-=\(\)\[\]\|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean || clean.length > 85) return false;

  // Reject lines that clearly look like a numbered MCQ question
  if (/^\d{1,3}\s+[\w]/.test(clean) && clean.split(' ').length > 6) return false;
  if (clean.includes('?')) return false;

  return (
    /^(?:final\s+|official\s+|complete\s+|correct\s+|model\s+)?(?:multiple\s+choice(?:\s+questions?)?\s+|mcq\s+|mcqs\s+|quiz\s+|exam\s+|test\s+|paper\s+|objective\s+)?(?:correct\s+)?(?:answer\s*key|answers?\s*key|ans\.?\s*key|answer\s*sheet|answers?\s*sheet|correct\s+answers?|correct\s+options?|solutions?\s*(?:and|&|\/)?\s*answers?|answers?\s*(?:and|&|\/)?\s*solutions?|solutions?|answer\s*table|key\s*(?:to|for)\s*(?:mcqs?|questions?|answers?|test|exam)|answers?|keys?)(?:\b|$)/i.test(
      clean
    ) && !/\b(?:is|are|was|were|the following|which|what|select|choose)\b/i.test(clean)
  );
}

/**
 * Parses answer key text in ANY common PDF/teacher format:
 * - Delimited pairs: "1. B", "1) (b)", "Q1: C", "1 - D", "1 => A", "1 -> B", "1. B) Option text"
 * - Space/tab table pairs: "1 B   2 C   3 D   4 A" or "12   C"
 * - Stacked vertical pairs: "1.\nB\n2.\nC"
 * - Two-row matrix tables: "1 2 3 4 5\nA C B D A" (with optional Q.No / Ans labels)
 * - Sequential letter-only list: "A, B, C, D, A, B..." (if questionCount is provided or in pure key block)
 */
export function parseAnswerKeyText(
  text: string,
  options?: { allowWhitespacePairs?: boolean; allowSequentialLetters?: boolean }
): Record<number, number> {
  const allowWhitespacePairs = options?.allowWhitespacePairs ?? true;
  const allowSequentialLetters = options?.allowSequentialLetters ?? true;
  const map: Record<number, number> = {};

  const normalized = normalizePdfText(text);
  const lines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // 1) Explicit delimited pairs (e.g. "1. B", "Q2: (c)", "3 - D", "4 => A", "5 -> B", "1. Ans: B")
  const delimitedPairRegex =
    /(?:^|[\s,|;])(?:Q(?:uestion)?\.?\s*|Ans(?:wer)?\.?\s*#?\s*)?(\d{1,3})\s*(?:[\.\)\:\-=]|->|=>)\s*(?:(?:Answer|Ans|Correct|Option)\.?\s*[:\-=]?\s*)?[\(\[]?([A-Da-d])[\)\]\.\,\;]?(?=\s|$|[\,\|\;]|[\-\–\—]\s|\)|\]|\d)/gi;

  // 2) Table-style whitespace pairs (e.g. "1 B   2 C   3 D   4 A" or "12   B")
  const whitespacePairRegex =
    /(?:^|\s{1,}|[|;,])(?:Q\.?\s*)?(\d{1,3})\s+[\(\[]?([A-Da-d])[\)\]]?(?=\s{1,}\d|\s{2,}|$|[|;,])/g;

  // 3) Reversed label format (e.g. "Ans 1: B", "Question 1 = C")
  const verboseSingleLineRegex =
    /^(?:Q(?:uestion)?\.?\s*)?(\d{1,3})\s*[\.\)\:\-=]\s*(?:Answer|Ans|Correct(?:\s+Answer)?|Option)\s*[:\-=]?\s*[\(\[]?([A-Da-d])[\)\]\.\:\-\s]?/i;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (isAnswerKeyHeader(line)) continue;
    if (/^page\s+\d+(?:\s+of\s+\d+)?$/i.test(line)) continue;

    // 3a) Two-row matrix table check:
    // Row i:   "(Q.No)  1  2  3  4  5"
    // Row i+1: "(Ans)   A  C  B  D  A"
    const numRowClean = line
      .replace(/^(?:q\.?\s*no\.?|question(?:\s*no\.?)?|sr\.?\s*no\.?|s\.?\s*no\.?|no\.?|#)\s*[:|\-]?\s*/i, '')
      .trim();
    const numTokens = numRowClean.split(/[\s,|;\t]+/).filter(Boolean);
    if (
      numTokens.length >= 2 &&
      numTokens.every((t) => /^\d{1,3}[\.\)]?$/.test(t)) &&
      i + 1 < lines.length
    ) {
      const nextClean = lines[i + 1]
        .replace(/^(?:ans(?:wer)?s?|key|correct|opt(?:ion)?s?)\.?\s*[:|\-]?\s*/i, '')
        .trim();
      const letterTokens = nextClean.split(/[\s,|;\t]+/).filter(Boolean);
      if (
        letterTokens.length === numTokens.length &&
        letterTokens.every((t) => /^[\(\[]?[A-Da-d][\)\]\.]?$/.test(t))
      ) {
        for (let k = 0; k < numTokens.length; k++) {
          const qNum = Number(numTokens[k].replace(/[^\d]/g, ''));
          const ansLetter = letterTokens[k].replace(/[^A-Da-d]/gi, '').toUpperCase();
          if (qNum >= 1 && qNum <= 500 && LETTER_TO_INDEX[ansLetter] !== undefined) {
            map[qNum] = LETTER_TO_INDEX[ansLetter];
          }
        }
        i++; // consume next row
        continue;
      }
    }

    // 3b) Delimited pairs on this line
    let foundOnLine = false;
    delimitedPairRegex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = delimitedPairRegex.exec(line)) !== null) {
      const qNum = Number(m[1]);
      const ansLetter = m[2].toUpperCase();
      if (qNum >= 1 && qNum <= 500 && LETTER_TO_INDEX[ansLetter] !== undefined) {
        map[qNum] = LETTER_TO_INDEX[ansLetter];
        foundOnLine = true;
      }
    }

    // 3c) Verbose single line like "1. Answer: B"
    if (!foundOnLine) {
      const vm = line.match(verboseSingleLineRegex);
      if (vm) {
        const qNum = Number(vm[1]);
        const ansLetter = vm[2].toUpperCase();
        if (qNum >= 1 && qNum <= 500 && LETTER_TO_INDEX[ansLetter] !== undefined) {
          map[qNum] = LETTER_TO_INDEX[ansLetter];
          foundOnLine = true;
        }
      }
    }

    // 3d) Table-style whitespace pairs like "1 B  2 C  3 D" or "12   A"
    if (!foundOnLine && allowWhitespacePairs) {
      // Normalize tight table runs like "1(B)2(A)" into "1 (B) 2 (A)"
      const cleanedForCheck = line
        .replace(/[|;,]+/g, ' ')
        .replace(/(\d)([\(\[])/g, '$1 $2')
        .replace(/([\)\]])(\d)/g, '$1 $2')
        .trim();
      const tokens = cleanedForCheck.split(/\s+/).filter(Boolean);
      const looksLikeTableLine =
        tokens.length >= 2 &&
        tokens.length % 2 === 0 &&
        tokens.every((tok, idx) =>
          idx % 2 === 0
            ? /^(?:Q\.?)?\d{1,3}[\.\)\:\-]?$/i.test(tok)
            : /^[\(\[]?[A-Da-d][\)\]\.]?$/.test(tok)
        );

      if (looksLikeTableLine) {
        for (let t = 0; t < tokens.length; t += 2) {
          const qNum = Number(tokens[t].replace(/[^\d]/g, ''));
          const ansLetter = tokens[t + 1].replace(/[^A-Da-d]/gi, '').toUpperCase();
          if (qNum >= 1 && qNum <= 500 && LETTER_TO_INDEX[ansLetter] !== undefined) {
            map[qNum] = LETTER_TO_INDEX[ansLetter];
            foundOnLine = true;
          }
        }
      } else {
        whitespacePairRegex.lastIndex = 0;
        // Guard against normal prose like "1 a cat" by checking uppercase OR multi-pair lines
        const candidatePairs: { qNum: number; ansLetter: string; isUpper: boolean }[] = [];
        while ((m = whitespacePairRegex.exec(line)) !== null) {
          candidatePairs.push({
            qNum: Number(m[1]),
            ansLetter: m[2].toUpperCase(),
            isUpper: m[2] === m[2].toUpperCase()
          });
        }
        if (
          candidatePairs.length >= 2 ||
          (candidatePairs.length === 1 && candidatePairs[0].isUpper && tokens.length <= 4)
        ) {
          for (const pair of candidatePairs) {
            if (pair.qNum >= 1 && pair.qNum <= 500 && LETTER_TO_INDEX[pair.ansLetter] !== undefined) {
              map[pair.qNum] = LETTER_TO_INDEX[pair.ansLetter];
              foundOnLine = true;
            }
          }
        }
      }
    }

    // 3e) Stacked vertical table cells: line i is "1." or "1", line i+1 is "B" or "(B)"
    if (
      !foundOnLine &&
      allowWhitespacePairs &&
      /^(?:Q\.?\s*)?(\d{1,3})[\.\)\:\-]?$/i.test(line) &&
      i + 1 < lines.length &&
      /^[\(\[]?([A-Da-d])[\)\]\.]?$/.test(lines[i + 1])
    ) {
      const qNum = Number(line.replace(/[^\d]/g, ''));
      const ansLetter = lines[i + 1].replace(/[^A-Da-d]/gi, '').toUpperCase();
      if (qNum >= 1 && qNum <= 500 && LETTER_TO_INDEX[ansLetter] !== undefined) {
        map[qNum] = LETTER_TO_INDEX[ansLetter];
        i++; // consume letter line
      }
    }
  }

  // 4) Fallback: pure sequential letter list (e.g. "A, B, C, D, A, B..." or one letter per line)
  if (Object.keys(map).length === 0 && allowSequentialLetters) {
    const seqLetters: string[] = [];
    for (const line of lines) {
      if (isAnswerKeyHeader(line)) continue;
      if (/^page\s+\d+(?:\s+of\s+\d+)?$/i.test(line)) continue;
      const tokens = line.split(/[\s,|;\-\/\t]+/).filter(Boolean);
      if (tokens.length > 0 && tokens.every((t) => /^[\(\[]?[A-Da-d][\)\]\.]?$/.test(t))) {
        for (const t of tokens) {
          seqLetters.push(t.replace(/[^A-Da-d]/gi, '').toUpperCase());
        }
      }
    }
    if (seqLetters.length >= 2) {
      seqLetters.forEach((letter, idx) => {
        if (LETTER_TO_INDEX[letter] !== undefined) {
          map[idx + 1] = LETTER_TO_INDEX[letter];
        }
      });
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
  if (isHeaderFooterFurniture(clean)) return true;
  if (/^[\-–—=\s]*\d{1,3}[\-–—=\s]*$/.test(clean)) return true;
  if (/^[\-_=]{4,}$/.test(clean)) return true;
  return false;
}

/**
 * Checks if a line is predominantly answer-key content (compact pairs, table row, or pure letter row).
 */
function isAnswerLikeLine(line: string): boolean {
  const clean = line.trim();
  if (!clean) return false;
  if (/^[\-_=|]{3,}$/.test(clean)) return true;

  // Delimited or whitespace pairs
  const strippedPairs = clean
    .replace(
      /(?:Q(?:uestion)?\.?\s*)?\d{1,3}\s*(?:[\.\)\:\-=]|->|=>|\s)\s*[\(\[]?[A-Da-d][\)\]\.]?/gi,
      ''
    )
    .replace(/[\s,|;\-\/]+/g, '');
  if (strippedPairs.length === 0 && /\d/.test(clean) && /[A-Da-d]/i.test(clean)) {
    return true;
  }

  // Row of numbers only (table header) or letters only (table values)
  const tokens = clean.split(/[\s,|;\t]+/).filter(Boolean);
  if (
    tokens.length >= 3 &&
    (tokens.every((t) => /^\d{1,3}[\.\)]?$/.test(t)) ||
      tokens.every((t) => /^[\(\[]?[A-Da-d][\)\]\.]?$/.test(t)))
  ) {
    return true;
  }

  return false;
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
      duplicateInPdfCount: 0,
      rawAnswerKeySnippet: ''
    };
  }

  const normalized = normalizePdfText(rawText);
  const allLines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => !isNoiseLine(l));

  // Step 1: Locate Answer Key section (search from bottom up)
  let answerSplitIndex = -1;
  let bestCandidateMap: Record<number, number> = {};

  for (let i = allLines.length - 1; i >= 0; i--) {
    if (isAnswerKeyHeader(allLines[i])) {
      const candidateBody = allLines.slice(i + 1).join('\n');
      const candidateMap = parseAnswerKeyText(candidateBody, {
        allowWhitespacePairs: true,
        allowSequentialLetters: true
      });
      const keyCount = Object.keys(candidateMap).length;
      if (keyCount >= 1) {
        // Prefer the answer-key header that yields the largest map near the end (handles multi-page keys)
        if (keyCount >= Object.keys(bestCandidateMap).length) {
          answerSplitIndex = i;
          bestCandidateMap = candidateMap;
        }
        // If we already found a substantial key near the end (> 3 keys) and this isn't strictly larger, stop
        if (keyCount >= 5 && i > allLines.length * 0.4) {
          break;
        }
      }
    }
  }

  // Fallback: detect trailing cluster of answer-like lines even if there are footer lines below
  if (answerSplitIndex === -1) {
    // Allow skipping up to 5 non-key footer lines at the very end (e.g., "Best of luck", website, signature)
    let endIdx = allLines.length - 1;
    let skippedFooter = 0;
    while (endIdx >= 0 && skippedFooter < 6 && !isAnswerLikeLine(allLines[endIdx])) {
      endIdx--;
      skippedFooter++;
    }

    if (endIdx >= 0 && isAnswerLikeLine(allLines[endIdx])) {
      let tailStart = endIdx;
      let nonKeyGap = 0;
      for (let i = endIdx - 1; i >= 0; i--) {
        if (isAnswerLikeLine(allLines[i])) {
          tailStart = i;
          nonKeyGap = 0;
        } else if (isAnswerKeyHeader(allLines[i])) {
          tailStart = i;
          break;
        } else if (nonKeyGap < 1 && allLines[i].length < 40) {
          // tolerate a single subheading inside a multi-column key
          nonKeyGap++;
        } else {
          break;
        }
      }
      const candidateBody = allLines.slice(tailStart, endIdx + 1).join('\n');
      const candidateMap = parseAnswerKeyText(candidateBody, {
        allowWhitespacePairs: true,
        allowSequentialLetters: true
      });
      if (Object.keys(candidateMap).length >= 3) {
        answerSplitIndex = tailStart;
        bestCandidateMap = candidateMap;
      }
    }
  }

  const questionLines =
    answerSplitIndex >= 0 ? allLines.slice(0, answerSplitIndex) : allLines;
  const answerLines =
    answerSplitIndex >= 0 ? allLines.slice(answerSplitIndex) : [];
  const rawAnswerKeySnippet = answerLines.join('\n');
  const answerKeyMap = answerSplitIndex >= 0 ? bestCandidateMap : {};
  const answerKeyFound = Object.keys(answerKeyMap).length > 0;

  // Step 2: Parse MCQs from the question section (and deduplicate repeated questions in the PDF)
  const parsed: ParsedPdfQuestion[] = [];
  const seenQuestionKeys = new Set<string>();
  let duplicateInPdfCount = 0;
  let current: {
    questionNumber: number;
    questionLines: string[];
    options: string[];
    inlineCorrectIndex: number | null;
  } | null = null;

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
        const dedupeKey = normalizeQuestionKey(qText);
        if (dedupeKey && seenQuestionKeys.has(dedupeKey)) {
          duplicateInPdfCount++;
        } else {
          if (dedupeKey) seenQuestionKeys.add(dedupeKey);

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
    }
    current = null;
  };

  const inlineAnsRegex =
    /^(?:\*\*)?(?:Answer|Correct(?:\s+(?:Answer|Option))?|Ans\.?|Key)(?:[\s\:\-\=]|->|=>)+(?:\*\*)?[\(\[]?([A-Da-d1-4])[\)\]]?/i;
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

  // Fallback matching: if answer key exists with sequential keys (1..N) and question numbers
  // didn't match at all (e.g. Q numbers restarted by chapter), map by position 1..parsed.length.
  const initialMatched = parsed.filter((q) => q.answerSource !== 'unmatched').length;
  if (initialMatched === 0 && answerKeyFound && Object.keys(answerKeyMap).length >= Math.min(3, parsed.length)) {
    const keyEntriesCount = Object.keys(answerKeyMap).length;
    if (keyEntriesCount === parsed.length || (keyEntriesCount >= parsed.length && answerKeyMap[1] !== undefined)) {
      parsed.forEach((q, idx) => {
        const seqAns = answerKeyMap[idx + 1];
        if (seqAns !== undefined) {
          q.correctIndex = seqAns;
          q.answerSource = 'answer_key';
        }
      });
    }
  }

  const matchedCount = parsed.filter((q) => q.answerSource !== 'unmatched').length;
  const unmatchedCount = parsed.length - matchedCount;

  return {
    questions: parsed,
    answerKeyMap,
    answerKeyFound,
    matchedCount,
    unmatchedCount,
    duplicateInPdfCount,
    rawAnswerKeySnippet
  };
}
