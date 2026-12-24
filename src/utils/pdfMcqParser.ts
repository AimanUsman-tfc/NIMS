import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ParsedMcq } from './examHelpers';
import {
  fixVisualReversedUrduText,
  isKnownReversedUrduWord,
  looksLikeVisualReversedUrdu
} from './urduVisualFix';

export { fixVisualReversedUrduText, looksLikeVisualReversedUrdu };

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
  skippedNumbers: number[];
  rawAnswerKeySnippet: string;
}

/**
 * Produces a normalized fingerprint for a question stem so repeated questions
 * (ignoring numbering, casing, extra spaces, and punctuation) are detected reliably.
 */
export function normalizeQuestionKey(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/^\s*(?:q(?:uestion)?\.?\s*)?\d{1,3}\s*[\.\)\:\-]\s*/i, '')
    .replace(/[\.\-]\s*\d{1,3}\s*$/u, '')
    .replace(/[^\p{L}\p{N}\u0600-\u06FF+\-×÷=^√≤≥≠±∫∑π\/]+/gu, ' ')
    .trim();
}

export type OcrMode = 'auto' | 'urdu' | 'math';
export type OcrLanguage = 'eng' | 'urd' | 'ara';

const ARABIC_URDU_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const COMPLEX_MATH_REGEX = /[∑∫∮√∛∜≤≥≠≈≡±∓×÷∞∂∇∈∉⊂⊆∪∩∀∃⇒⇔→←αβγδεθλμνπρστφψωΔΣΠΩ∫²³¹⁰⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉]/;

/**
 * Converts Urdu/Persian (۰-۹) and Arabic-Indic (٠-٩) digits to ASCII (0-9).
 */
function toAsciiDigits(s: string): string {
  return s
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/**
 * Merges split PDF option marker tokens such as ["(", "A", ")"] or ["(", "ب", ")"]
 * into a single positioned item "(A)" so layout extractors detect them reliably.
 */
function mergeSplitOptionMarkers(items: PositionedItem[]): PositionedItem[] {
  const rows = groupItemsIntoRows(items, 3.0);
  const out: PositionedItem[] = [];
  const labelRe = /^(?:[A-Da-d]|الف|ا|أ|ب|ج|د)$/;

  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    let i = 0;
    while (i < row.length) {
      const a = row[i];
      const b = row[i + 1];
      const c = row[i + 2];
      if (
        a && b && c &&
        a.str.trim() === '(' &&
        labelRe.test(b.str.trim()) &&
        c.str.trim() === ')' &&
        b.x - a.endX < 14 &&
        c.x - b.endX < 14
      ) {
        const lbl = b.str.trim();
        out.push({
          str: `(${/[A-Za-z]/.test(lbl) ? lbl.toUpperCase() : lbl})`,
          x: a.x,
          y: a.y,
          width: c.endX - a.x,
          height: Math.max(a.height, b.height, c.height),
          endX: c.endX
        });
        i += 3;
        continue;
      }
      // Also handle ["(A", ")"] or ["(", "A)"]
      if (
        a && b &&
        a.str.trim() === '(' &&
        /^(?:[A-Da-d]|الف|ا|أ|ب|ج|د)\)$/.test(b.str.trim()) &&
        b.x - a.endX < 14
      ) {
        const lbl = b.str.trim().slice(0, -1);
        out.push({
          str: `(${/[A-Za-z]/.test(lbl) ? lbl.toUpperCase() : lbl})`,
          x: a.x,
          y: a.y,
          width: b.endX - a.x,
          height: Math.max(a.height, b.height),
          endX: b.endX
        });
        i += 2;
        continue;
      }
      out.push(a);
      i++;
    }
  }
  return out;
}

/**
 * Joins an RTL row (Urdu/Arabic) from right to left while:
 *  - keeping multi-word LTR ASCII/number runs in natural LTR order
 *  - gluing 0pt-gap split Urdu ligature fragments via dictionary lookahead
 *  - dropping standalone orphan combining marks
 *  - mirroring "(" ↔ ")" ONLY when the page uses visually-reversed RTL ordering
 */
function joinRtlRowItems(
  row: PositionedItem[],
  options?: { mirrorParens?: boolean }
): string {
  const mirrorParens = Boolean(options?.mirrorParens);
  const sorted = [...row].sort((a, b) => b.x - a.x);
  const urduLetterRe = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
  const orphanCombiningRe = /^[\u064B-\u065F\u0670]+$/;
  const trailingSingleFragRe = /^[ىيکكےۃةھ]$/;
  const isPureLtrToken = (s: string) =>
    /^[A-Za-z0-9]+(?:[+\-*/=.,:%^_][A-Za-z0-9]*)*$/.test(s) && !urduLetterRe.test(s);

  // 1. Clean tokens and drop orphan zero-width/combining-only marks
  const cleaned: { text: string; x: number; endX: number }[] = [];
  for (const it of sorted) {
    let chunk = it.str.normalize('NFKC').trim();
    if (!chunk || orphanCombiningRe.test(chunk)) continue;
    if (mirrorParens) {
      if (chunk === '(') chunk = ')';
      else if (chunk === ')') chunk = '(';
    }
    cleaned.push({ text: chunk, x: it.x, endX: it.endX });
  }

  // 2. Group contiguous multi-token LTR runs (e.g. "RAM 16 GB") so they stay LTR inside RTL
  const ordered: { text: string; x: number; endX: number }[] = [];
  let idx = 0;
  while (idx < cleaned.length) {
    if (isPureLtrToken(cleaned[idx].text)) {
      let end = idx + 1;
      while (end < cleaned.length && isPureLtrToken(cleaned[end].text)) {
        end++;
      }
      if (end - idx > 1) {
        const ltrSlice = cleaned.slice(idx, end).reverse();
        ordered.push({
          text: ltrSlice.map((t) => t.text).join(' '),
          x: ltrSlice[0].x,
          endX: ltrSlice[ltrSlice.length - 1].endX
        });
        idx = end;
        continue;
      }
    }
    ordered.push(cleaned[idx]);
    idx++;
  }

  // 3. Join tokens right-to-left with dictionary-guided 0pt-gap fragment gluing
  let out = '';
  let i = 0;
  while (i < ordered.length) {
    let word = ordered[i].text;
    let curLeftX = ordered[i].x;
    let j = i + 1;

    if (urduLetterRe.test(word)) {
      // Look ahead up to 3 adjacent items when gap <= 0.6pt to fuse split Urdu words
      // (e.g. "رط"+"ف" -> "رطف", "و"+"ہفق" -> "وہفق", "ز"+"ای"+"د"+"ہ" -> "زایدہ")
      let bestEnd = i;
      let bestWord = word;
      let acc = word;
      let prevLeft = curLeftX;
      for (let k = i + 1; k < Math.min(ordered.length, i + 4); k++) {
        const nextTok = ordered[k];
        const gap = prevLeft - nextTok.endX;
        if (gap > 0.6 || !urduLetterRe.test(nextTok.text)) break;
        // Never merge two complete known Urdu words (e.g. "اس" + "یک" -> "اسیک" != "اس کی")
        if (
          k === i + 1 &&
          word.length >= 2 &&
          nextTok.text.length >= 2 &&
          isKnownReversedUrduWord(word) &&
          isKnownReversedUrduWord(nextTok.text)
        ) {
          break;
        }
        acc += nextTok.text;
        prevLeft = nextTok.x;
        if (isKnownReversedUrduWord(acc)) {
          bestEnd = k;
          bestWord = acc;
        }
      }
      if (bestEnd > i) {
        word = bestWord;
        curLeftX = ordered[bestEnd].x;
        j = bestEnd + 1;
      } else if (
        j < ordered.length &&
        trailingSingleFragRe.test(ordered[j].text) &&
        word.length >= 2 &&
        curLeftX - ordered[j].endX <= 0.45
      ) {
        word += ordered[j].text;
        j++;
      }
    }

    out = out ? `${out} ${word}` : word;
    i = j;
  }

  return out.replace(/\s+/g, ' ').trim();
}

function joinRtlColumnItems(
  items: PositionedItem[],
  options?: { mirrorParens?: boolean }
): string {
  if (items.length === 0) return '';
  const rows = groupItemsIntoRows(items, 5.5);
  return rows
    .map((r) => joinRtlRowItems(r, options))
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts Urdu/Arabic RTL MCQ pages where question numbers sit on the RIGHT margin
 * (e.g. ".1", "1.", "۱.") and options (A)-(D) or (الف)-(د) run RIGHT-TO-LEFT on the left side
 * (either 4-column horizontal, 2x2 grid, or stacked vertical).
 */
function extractRtlPageMcqsLayoutAware(
  rawItems: PositionedItem[],
  pageWidth: number,
  options?: { mirrorParens?: boolean }
): string | null {
  const merged = mergeSplitOptionMarkers(rawItems);
  const rawRows = groupItemsIntoRows(merged, 3.5);
  const keptItems: PositionedItem[] = [];
  for (const row of rawRows) {
    const lineText = joinRowItems(row, 16);
    if (isHeaderFooterFurniture(lineText)) continue;
    keptItems.push(...row);
  }

  // Locate right-margin question anchors (e.g. ".1", "1.", ".32", "۱.")
  const rightMarginMin = pageWidth * 0.78;
  const contentRows = groupItemsIntoRows(keptItems, 4.5);
  const qAnchors: { num: number; y: number; x: number }[] = [];

  for (const row of contentRows) {
    const sorted = [...row].sort((a, b) => b.x - a.x);
    const rightmost = sorted[0];
    if (!rightmost || rightmost.x < rightMarginMin) continue;

    // Combine rightmost 1–2 tokens in case number and dot are separated (e.g. "1" and ".")
    const firstTok = toAsciiDigits(rightmost.str.trim());
    const secondTok = sorted[1] ? toAsciiDigits(sorted[1].str.trim()) : '';
    let num: number | null = null;
    const m1 = firstTok.match(/^(?:\.(\d{1,3})|(\d{1,3})[\.\)\:\-]|(\d{1,3}))$/);
    if (m1) {
      if (m1[1] || m1[2]) {
        num = Number(m1[1] || m1[2]);
      } else if (m1[3] && (secondTok === '.' || secondTok === '۔' || secondTok === ')' || secondTok === '-')) {
        num = Number(m1[3]);
      }
    }
    if (num === null || num < 1 || num > 500) continue;

    // Skip section instructions like "(1 x 50 = 50)" or header "سوال نمبر 1"
    const rowPreview = joinRowItems(row, 12);
    if (/\(\s*\d+\s*x\s*\d+/i.test(rowPreview)) continue;
    if (num === 1 && /نمبر|ربمن/.test(rowPreview) && /سوال|وسال/.test(rowPreview)) continue;
    // Skip duplicate Y anchor
    if (qAnchors.length > 0 && Math.abs(qAnchors[qAnchors.length - 1].y - rightmost.y) <= 5) continue;

    qAnchors.push({ num, y: rightmost.y, x: rightmost.x });
  }

  if (qAnchors.length < 2) return null;

  const formattedBlocks: string[] = [];
  const labelMapRtl: Record<string, 'A' | 'B' | 'C' | 'D'> = {
    A: 'A', B: 'B', C: 'C', D: 'D',
    الف: 'A', ا: 'A', أ: 'A', ب: 'B', ج: 'C', د: 'D'
  };

  for (let i = 0; i < qAnchors.length; i++) {
    const anchor = qAnchors[i];
    const topY = anchor.y + 7;
    const bottomY = i + 1 < qAnchors.length ? qAnchors[i + 1].y + 7 : -Infinity;
    const sliceItems = keptItems.filter((it) => it.y <= topY && it.y > bottomY);
    if (sliceItems.length === 0) continue;

    // Find option markers inside the slice: (A)-(D), A), A., (الف)-(د), الف), أ)
    const cands: Record<'A' | 'B' | 'C' | 'D', OptionMarker[]> = { A: [], B: [], C: [], D: [] };
    for (const it of sliceItems) {
      const m = it.str
        .trim()
        .match(/^(?:\(\s*([A-Da-d]|الف|ا|أ|ب|ج|د)\s*\)|([A-Da-d]|الف|ا|أ|ب|ج|د)\s*[\)\.\:])$/);
      if (!m) continue;
      const cap = m[1] || m[2];
      const rawL = /[A-Za-z]/.test(cap) ? cap.toUpperCase() : cap;
      const lbl = labelMapRtl[rawL];
      if (!lbl) continue;
      cands[lbl].push({ label: lbl, x: it.x, y: it.y, endX: it.endX, item: it, rawPrefixLen: it.str.length });
    }

    if (!cands.A.length || !cands.B.length || !cands.C.length || !cands.D.length) continue;

    const mA = cands.A[0];
    const mB = cands.B[0];
    const mC = cands.C[0];
    const mD = cands.D[0];

    const ys = [mA.y, mB.y, mC.y, mD.y];
    const ySpread = Math.max(...ys) - Math.min(...ys);
    const isFourColRtl = ySpread <= 20 && mA.x > mB.x + 15 && mB.x > mC.x + 15 && mC.x > mD.x + 15;
    const isTwoByTwoRtl =
      !isFourColRtl &&
      Math.abs(mA.y - mB.y) <= 18 &&
      Math.abs(mC.y - mD.y) <= 18 &&
      Math.min(mA.y, mB.y) > Math.max(mC.y, mD.y) + 6 &&
      mA.x > mB.x + 20 &&
      mC.x > mD.x + 20;

    const optBandRightX = Math.max(mA.endX, mB.endX, mC.endX, mD.endX) + 4;
    const optBandTopY = Math.max(...ys) + 6;
    const isSideBySide = sliceItems.some((it) => it.x > optBandRightX + 10 && it.y <= optBandTopY);

    const markerSet = new Set<PositionedItem>([mA.item, mB.item, mC.item, mD.item]);
    let stemItems: PositionedItem[];
    let optItems: PositionedItem[];

    if (isSideBySide) {
      stemItems = sliceItems.filter((it) => it.x > optBandRightX && !markerSet.has(it));
      optItems = sliceItems.filter((it) => it.x <= optBandRightX && !markerSet.has(it));
    } else {
      stemItems = sliceItems.filter((it) => it.y > optBandTopY && !markerSet.has(it));
      optItems = sliceItems.filter((it) => it.y <= optBandTopY && !markerSet.has(it));
    }

    // Remove the question number anchor item itself from the stem
    stemItems = stemItems.filter((it) => {
      const tok = toAsciiDigits(it.str.trim());
      if (it.x >= anchor.x - 16 && /^\.?\d{1,3}[\.\)\:\-]?$/.test(tok)) return false;
      if (it.x >= anchor.x - 18 && (tok === '.' || tok === '۔')) return false;
      return true;
    });

    const optBuckets: PositionedItem[][] = [[], [], [], []];
    if (isFourColRtl) {
      // RTL horizontal: D leftmost -> C -> B -> A rightmost (option text sits to the LEFT of its marker)
      for (const it of optItems) {
        const cx = (it.x + it.endX) / 2;
        if (cx > mB.endX - 1 && cx < mA.x + 1) optBuckets[0].push(it);
        else if (cx > mC.endX - 1 && cx < mB.x + 1) optBuckets[1].push(it);
        else if (cx > mD.endX - 1 && cx < mC.x + 1) optBuckets[2].push(it);
        else if (cx < mD.x + 1) optBuckets[3].push(it);
      }
    } else if (isTwoByTwoRtl) {
      const splitY = Math.max(mC.y, mD.y) + 5.5;
      for (const it of optItems) {
        const cx = (it.x + it.endX) / 2;
        if (it.y >= splitY) {
          if (cx > mB.endX - 1 && cx < mA.x + 1) optBuckets[0].push(it);
          else if (cx < mB.x + 1) optBuckets[1].push(it);
        } else {
          if (cx > mD.endX - 1 && cx < mC.x + 1) optBuckets[2].push(it);
          else if (cx < mD.x + 1) optBuckets[3].push(it);
        }
      }
    } else {
      for (const it of optItems) {
        if (it.y > (mA.y + mB.y) / 2) optBuckets[0].push(it);
        else if (it.y > (mB.y + mC.y) / 2) optBuckets[1].push(it);
        else if (it.y > (mC.y + mD.y) / 2) optBuckets[2].push(it);
        else optBuckets[3].push(it);
      }
    }

    const stemText = joinRtlColumnItems(stemItems, options);
    const optTexts = optBuckets.map((b) => joinRtlColumnItems(b, options));
    if (stemText.length >= 1 && optTexts.every((t) => t.length > 0)) {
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

  return formattedBlocks.length >= Math.max(2, Math.floor(qAnchors.length * 0.45))
    ? formattedBlocks.join('\n\n')
    : null;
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
      // Wrapped lines of (A)/(B) extend downward toward row 2, so split just above (C)/(D)
      const splitY = Math.max(mC.y, mD.y) + 5.5;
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
 * Detects a true 2-column newspaper/booklet exam page by checking for a clear vertical
 * gutter near the middle (38%–62% of pageWidth) with numbered question anchors on BOTH sides.
 * Returns [leftItems, rightItems] if 2-column layout is detected, otherwise null.
 */
function splitTwoColumnPageItems(
  items: PositionedItem[],
  pageWidth: number
): [PositionedItem[], PositionedItem[]] | null {
  if (items.length < 16 || pageWidth < 300) return null;

  // Exclude header/footer furniture rows before analyzing column gutter
  const rawRows = groupItemsIntoRows(items, 3.5);
  const bodyItems: PositionedItem[] = [];
  for (const row of rawRows) {
    const rowText = joinRowItems(row, 16);
    if (isHeaderFooterFurniture(rowText)) continue;
    bodyItems.push(...row);
  }
  if (bodyItems.length < 16) return null;

  // Search for the cleanest vertical gutter X in 42%..58% of pageWidth
  const minX = pageWidth * 0.42;
  const maxX = pageWidth * 0.58;
  let bestSplitX = pageWidth * 0.5;
  let bestCrossing = Infinity;

  for (let x = minX; x <= maxX; x += 4) {
    let crossing = 0;
    for (const it of bodyItems) {
      // Ignore very wide centered page title/instructions spanning almost full page
      if (it.width > pageWidth * 0.65) continue;
      if (it.x < x - 2 && it.endX > x + 2) {
        crossing++;
      }
    }
    if (crossing < bestCrossing) {
      bestCrossing = crossing;
      bestSplitX = x;
    }
  }

  // Allow at most a few stray title/instruction spans crossing the gutter
  if (bestCrossing > Math.max(2, Math.floor(bodyItems.length * 0.02))) {
    return null;
  }

  const leftItems: PositionedItem[] = [];
  const rightItems: PositionedItem[] = [];
  for (const it of bodyItems) {
    if (it.width > pageWidth * 0.65) {
      // Keep full-width title above right/left? Skip only if it sits right at the top
      continue;
    }
    const centerX = (it.x + it.endX) / 2;
    if (centerX < bestSplitX) leftItems.push(it);
    else rightItems.push(it);
  }

  if (leftItems.length < 8 || rightItems.length < 8) return null;

  const countQuestionAnchors = (colItems: PositionedItem[]) => {
    const colRows = groupItemsIntoRows(colItems, 4.0);
    let minColX = Infinity;
    for (const it of colItems) {
      if (it.x < minColX) minColX = it.x;
    }
    let anchors = 0;
    for (const r of colRows) {
      r.sort((a, b) => a.x - b.x);
      if (!r[0] || r[0].x > minColX + 65) continue;
      const line = joinRowItems(r, 14);
      if (/^(?:Q(?:uestion)?\.?\s*)?\d{1,3}\s*[\.\)\:\-]\s*\S+/i.test(line)) {
        anchors++;
      }
    }
    return anchors;
  };

  if (countQuestionAnchors(leftItems) < 2 || countQuestionAnchors(rightItems) < 2) {
    return null;
  }

  return [leftItems, rightItems];
}

/**
 * Extracts text from a single column/page of positioned items using layout-aware
 * MCQ detection first, falling back to clean visual row grouping.
 */
function extractColumnItemsToText(items: PositionedItem[], columnWidth: number): string {
  const mergedItems = mergeSplitOptionMarkers(items);
  const allText = mergedItems.map((it) => it.str).join(' ');
  if (ARABIC_URDU_REGEX.test(allText)) {
    const mirrorParens = looksLikeVisualReversedUrdu(allText);
    const rtlStructured = extractRtlPageMcqsLayoutAware(mergedItems, columnWidth, {
      mirrorParens
    });
    if (rtlStructured) return rtlStructured;
  }

  const structuredPage = extractPageMcqsLayoutAware(mergedItems, columnWidth);
  if (structuredPage) return structuredPage;

  const rows = groupItemsIntoRows(mergedItems, 3.5);
  const lines = rows
    .map((row) => joinRowItems(row, 16))
    .filter((line) => line && !isHeaderFooterFurniture(line));
  return lines.join('\n');
}

/**
 * Extracts text from a PDF File in the browser, preserving 1-column, 2-column booklet,
 * RTL Urdu/Arabic side-by-side tables, and 2x2/4-column option layouts, while detecting
 * scanned pages, Urdu/Arabic script, visual-reversed Urdu fonts, and complex Math equations.
 */
export async function extractTextFromPdf(file: File): Promise<{
  text: string;
  pageCount: number;
  pageTexts: string[];
  scannedPageNumbers: number[];
  hasRtlScript: boolean;
  hasVisualReversedUrdu: boolean;
  hasComplexMath: boolean;
  detectedLanguage: OcrLanguage;
}> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  const pageTexts: string[] = [];
  const scannedPageNumbers: number[] = [];
  let hasRtlScript = false;
  let hasComplexMath = false;

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1 });
    const pageWidth = viewport.width || 612;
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

      if (ARABIC_URDU_REGEX.test(str)) hasRtlScript = true;
      if (COMPLEX_MATH_REGEX.test(str)) hasComplexMath = true;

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

    // Check for 2-column booklet layout first (skip 2-col split on RTL side-by-side tables)
    const twoCols = hasRtlScript ? null : splitTwoColumnPageItems(items, pageWidth);
    let pageResultText = '';
    if (twoCols) {
      const [leftItems, rightItems] = twoCols;
      const minRightX = Math.min(...rightItems.map((it) => it.x));
      const shiftedRight = rightItems.map((it) => ({
        ...it,
        x: Math.max(0, it.x - minRightX + 18),
        endX: Math.max(0, it.endX - minRightX + 18)
      }));
      const leftText = extractColumnItemsToText(leftItems, pageWidth * 0.5);
      const rightText = extractColumnItemsToText(shiftedRight, pageWidth * 0.5);
      pageResultText = [leftText, rightText].filter(Boolean).join('\n\n');
    } else {
      pageResultText = extractColumnItemsToText(items, pageWidth);
    }

    pageTexts.push(pageResultText);
    if (pageResultText.replace(/\s+/g, '').length < 25) {
      scannedPageNumbers.push(pageNum);
    }
  }

  const rawCombinedText = pageTexts.filter(Boolean).join('\n\n');
  const hasVisualReversedUrdu = hasRtlScript && looksLikeVisualReversedUrdu(rawCombinedText);
  const fixedPageTexts = hasVisualReversedUrdu
    ? pageTexts.map((pt) => fixVisualReversedUrduText(pt, { force: true }))
    : pageTexts;
  const combinedText = hasVisualReversedUrdu
    ? fixedPageTexts.filter(Boolean).join('\n\n')
    : rawCombinedText;
  const detectedLanguage: OcrLanguage = hasRtlScript
    ? /[ٹڈڑںےگچپژ]/.test(combinedText)
      ? 'urd'
      : 'ara'
    : 'eng';

  return {
    text: combinedText,
    pageCount: pdf.numPages,
    pageTexts: fixedPageTexts,
    scannedPageNumbers,
    hasRtlScript,
    hasVisualReversedUrdu,
    hasComplexMath,
    detectedLanguage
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

const ROMAN_TO_LABEL: Record<string, 'A' | 'B' | 'C' | 'D'> = {
  i: 'A',
  ii: 'B',
  iii: 'C',
  iv: 'D'
};

/**
 * Splits a single line containing multiple inline options such as:
 * "A) Cat   B) Dog   C) Bird   D) Fish"
 * "(A)Cat  (B)Dog  (C)Bird  (D)Fish" (even with no space after closing parenthesis),
 * or Roman numerals: "(i) Cat  (ii) Dog  (iii) Bird  (iv) Fish".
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

  // Fallback: Roman numeral option markers like "(i) ... (ii) ... (iii) ... (iv) ..."
  if (matches.length === 0) {
    const romanRegex =
      /(?:^|\s{2,}|\s+(?=[\(\[](?:iii|ii|iv|i)[\)\]]|(?:iii|ii|iv|i)[\)\.]\s))[\(\[]?(iii|ii|iv|i)[\)\.\]]\s*/gi;
    while ((m = romanRegex.exec(line)) !== null) {
      const mapped = ROMAN_TO_LABEL[m[1].toLowerCase()];
      if (mapped) {
        matches.push({
          label: mapped,
          index: m.index,
          end: romanRegex.lastIndex
        });
      }
    }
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
      skippedNumbers: [],
      rawAnswerKeySnippet: ''
    };
  }

  const repairedRaw = looksLikeVisualReversedUrdu(rawText)
    ? fixVisualReversedUrduText(rawText)
    : rawText;
  const normalized = normalizePdfText(repairedRaw);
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
  const skippedNumbersSet = new Set<number>();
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
        (o || '').replace(/\s+/g, ' ').trim().slice(0, 400)
      );

      const minStemLen = ARABIC_URDU_REGEX.test(qText) || COMPLEX_MATH_REGEX.test(qText) ? 2 : 3;
      if (qText.length >= minStemLen && cleanOpts.every((o) => o.length > 0)) {
        // Include options fingerprint so distinct questions sharing a short stem
        // (e.g. Urdu "کرنا:", "ڈالنا:", or Math "Evaluate:", "Solve:") are NOT dropped as duplicates
        const stemKey = normalizeQuestionKey(qText);
        const dedupeKey = stemKey
          ? `${stemKey}||${cleanOpts.map((o) => normalizeQuestionKey(o) || o.trim().toLowerCase()).join('|')}`
          : '';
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
      } else {
        skippedNumbersSet.add(current.questionNumber);
      }
    } else if (current.options.length > 0) {
      // Had some options (1–3) so it looked like an MCQ but couldn't get all 4 cleanly
      skippedNumbersSet.add(current.questionNumber);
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
        if (/\*\s*$|\(correct\)|[✓✔☑]/i.test(optText)) {
          current.inlineCorrectIndex = optIdx;
          optText = optText.replace(/\*\s*$|\(correct\)|[✓✔☑]/gi, '').trim();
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
  const skippedNumbers = Array.from(skippedNumbersSet).sort((a, b) => a - b);

  return {
    questions: parsed,
    answerKeyMap,
    answerKeyFound,
    matchedCount,
    unmatchedCount,
    duplicateInPdfCount,
    skippedNumbers,
    rawAnswerKeySnippet
  };
}

interface OcrImageItem {
  mimeType: string;
  data: string;
  pageNumber?: number;
}

interface OcrApiQuestion {
  questionNumber: number;
  question: string;
  options: string[];
}

interface OcrApiAnswerEntry {
  questionNumber: number;
  answer: string;
}

interface OcrApiResponse {
  questions?: OcrApiQuestion[];
  answerKey?: OcrApiAnswerEntry[];
  error?: string;
}

/**
 * Renders every page of a PDF onto an offscreen canvas and encodes crisp JPEG base64 images
 * for OCR scanning (handles scanned / image-only PDFs with zero selectable text).
 */
export async function renderPdfPagesToImages(
  file: File,
  options?: {
    maxWidth?: number;
    quality?: number;
    pageNumbers?: number[];
    onProgress?: (done: number, total: number) => void;
  }
): Promise<{ images: OcrImageItem[]; pageCount: number }> {
  const maxWidth = options?.maxWidth ?? 2200;
  const quality = options?.quality ?? 0.88;
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  const targetPages =
    options?.pageNumbers && options.pageNumbers.length > 0
      ? options.pageNumbers
          .filter((n) => n >= 1 && n <= pdf.numPages)
          .sort((a, b) => a - b)
      : Array.from({ length: pdf.numPages }, (_, i) => i + 1);

  const images: OcrImageItem[] = [];
  for (let idx = 0; idx < targetPages.length; idx++) {
    const pageNum = targetPages[idx];
    const page = await pdf.getPage(pageNum);
    const baseViewport = page.getViewport({ scale: 1 });
    const targetScale = Math.min(3.0, Math.max(1.6, maxWidth / Math.max(baseViewport.width, 1)));
    const viewport = page.getViewport({ scale: targetScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize canvas for PDF rendering.');
    }

    // Fill white background so transparent/masked PDF layers stay crisp
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport, canvas }).promise;

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const base64Data = dataUrl.includes(',') ? dataUrl.slice(dataUrl.indexOf(',') + 1) : dataUrl;
    images.push({
      mimeType: 'image/jpeg',
      data: base64Data,
      pageNumber: pageNum
    });

    canvas.width = 0;
    canvas.height = 0;
    options?.onProgress?.(idx + 1, targetPages.length);
  }

  return { images, pageCount: pdf.numPages };
}

function buildOcrParseResult(
  rawQuestions: OcrApiQuestion[],
  rawAnswers: OcrApiAnswerEntry[]
): { result: PdfMcqParseResult; rawPreviewText: string } {
  const answerKeyMap: Record<number, number> = {};
  for (const entry of rawAnswers) {
    const letter = (entry.answer || '').replace(/[^A-Da-d]/g, '').toUpperCase();
    const idx = LETTER_TO_INDEX[letter];
    if (entry.questionNumber >= 1 && entry.questionNumber <= 500 && idx !== undefined) {
      answerKeyMap[entry.questionNumber] = idx;
    }
  }

  const sortedQuestions = [...rawQuestions].sort((a, b) => a.questionNumber - b.questionNumber);
  const parsed: ParsedPdfQuestion[] = [];
  const seenKeys = new Set<string>();
  let duplicateInPdfCount = 0;

  for (const item of sortedQuestions) {
    const qText = (item.question || '').replace(/\s+/g, ' ').trim().slice(0, 1000);
    const opts = Array.isArray(item.options)
      ? item.options.map((o) => (o || '').replace(/\s+/g, ' ').trim().slice(0, 400))
      : [];
    if (qText.length < 3 || opts.length !== 4 || opts.some((o) => o.length === 0)) continue;

    const dedupeKey = normalizeQuestionKey(qText);
    if (dedupeKey && seenKeys.has(dedupeKey)) {
      duplicateInPdfCount++;
      continue;
    }
    if (dedupeKey) seenKeys.add(dedupeKey);

    const keyAns = answerKeyMap[item.questionNumber];
    parsed.push({
      questionNumber: item.questionNumber,
      question: qText,
      options: opts,
      correctIndex: keyAns !== undefined ? keyAns : 0,
      answerSource: keyAns !== undefined ? 'answer_key' : 'unmatched'
    });
  }

  const answerKeyFound = Object.keys(answerKeyMap).length > 0;
  const initialMatched = parsed.filter((q) => q.answerSource !== 'unmatched').length;
  if (
    initialMatched === 0 &&
    answerKeyFound &&
    Object.keys(answerKeyMap).length >= Math.min(3, parsed.length)
  ) {
    const keyEntriesCount = Object.keys(answerKeyMap).length;
    if (
      keyEntriesCount === parsed.length ||
      (keyEntriesCount >= parsed.length && answerKeyMap[1] !== undefined)
    ) {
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

  const keyNumbers = Object.keys(answerKeyMap)
    .map(Number)
    .sort((a, b) => a - b);
  const rawAnswerKeySnippet = keyNumbers
    .map((num) => `${num}. ${OPTION_ORDER[answerKeyMap[num]]}`)
    .join('  ');

  const questionBlocks = parsed.map((q) =>
    [
      `${q.questionNumber}. ${q.question}`,
      `A) ${q.options[0]}`,
      `B) ${q.options[1]}`,
      `C) ${q.options[2]}`,
      `D) ${q.options[3]}`
    ].join('\n')
  );
  const previewSections = [...questionBlocks];
  if (rawAnswerKeySnippet) {
    previewSections.push(`Answer Key\n${rawAnswerKeySnippet}`);
  }

  return {
    result: {
      questions: parsed,
      answerKeyMap,
      answerKeyFound,
      matchedCount,
      unmatchedCount,
      duplicateInPdfCount,
      skippedNumbers: [],
      rawAnswerKeySnippet
    },
    rawPreviewText: previewSections.join('\n\n')
  };
}

async function postOcrBatch(
  images: OcrImageItem[],
  mode: OcrMode = 'auto'
): Promise<{ status: number; payload: OcrApiResponse; backendUnavailable: boolean }> {
  try {
    const res = await fetch('/api/ocr-mcqs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ images, mode })
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const isJson = contentType.includes('application/json');
    const payload = isJson ? ((await res.json().catch(() => ({}))) as OcrApiResponse) : {};
    const backendUnavailable =
      res.status === 404 ||
      res.status === 405 ||
      res.status === 501 ||
      res.status === 503 ||
      (res.ok && !isJson);

    return { status: res.status, payload, backendUnavailable };
  } catch {
    return { status: 0, payload: {}, backendUnavailable: true };
  }
}

/**
 * Strips light watermarks (e.g. faint blue/gray institute logos) and sharpens dark text
 * on an offscreen canvas so browser OCR reads cleanly.
 */
function preprocessImageDataUrl(
  dataUrl: string,
  invertDarkRegions = false
): Promise<{ cleanedDataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not initialize image preprocessing canvas.'));
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      const w = canvas.width;
      const h = canvas.height;
      if (invertDarkRegions) {
        // Only invert horizontal rows that actually contain dark table cells (black fill)
        // so empty white margins stay white instead of turning into a giant black page.
        for (let y = 0; y < h; y++) {
          let darkCount = 0;
          const rowStart = y * w * 4;
          for (let x = 0; x < w; x += 2) {
            const idx = rowStart + x * 4;
            const luma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
            if (luma < 80) darkCount++;
          }
          const isTableRow = darkCount / (w / 2) >= 0.08;
          if (!isTableRow) {
            for (let x = 0; x < w; x++) {
              const idx = rowStart + x * 4;
              data[idx] = 255;
              data[idx + 1] = 255;
              data[idx + 2] = 255;
              data[idx + 3] = 255;
            }
            continue;
          }
          // Precompute nearest dark pixel distance from left and right within this row
          const distLeft = new Uint16Array(w);
          const distRight = new Uint16Array(w);
          let lastDark = 9999;
          for (let x = 0; x < w; x++) {
            const idx = rowStart + x * 4;
            const luma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
            if (luma < 80) lastDark = 0;
            else lastDark = Math.min(9999, lastDark + 1);
            distLeft[x] = lastDark;
          }
          lastDark = 9999;
          for (let x = w - 1; x >= 0; x--) {
            const idx = rowStart + x * 4;
            const luma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
            if (luma < 80) lastDark = 0;
            else lastDark = Math.min(9999, lastDark + 1);
            distRight[x] = lastDark;
          }
          for (let x = 0; x < w; x++) {
            const idx = rowStart + x * 4;
            const luma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
            const insideDarkCell = distLeft[x] <= 24 && distRight[x] <= 24 && distLeft[x] + distRight[x] <= 36;
            const val = insideDarkCell && luma > 130 ? 0 : 255;
            data[idx] = val;
            data[idx + 1] = val;
            data[idx + 2] = val;
            data[idx + 3] = 255;
          }
        }
      } else {
        for (let i = 0; i < data.length; i += 4) {
          const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          // Erase light gray/blue watermarks (>165), sharpen dark printed text (<120)
          let val: number;
          if (luma > 165) val = 255;
          else if (luma < 120) val = 0;
          else val = Math.round(((luma - 120) / 45) * 255);
          data[i] = val;
          data[i + 1] = val;
          data[i + 2] = val;
          data[i + 3] = 255;
        }
      }
      ctx.putImageData(imageData, 0, 0);

      const cleanedDataUrl = canvas.toDataURL('image/png');
      const result = { cleanedDataUrl, width: canvas.width, height: canvas.height };
      canvas.width = 0;
      canvas.height = 0;
      resolve(result);
    };
    img.onerror = () => reject(new Error('Failed to load page image for OCR.'));
    img.src = dataUrl;
  });
}

interface TesseractWordLike {
  text?: string;
  bbox?: { x0: number; y0: number; x1: number; y1: number };
}

interface TesseractBlocksResult {
  text?: string;
  blocks?: Array<{
    paragraphs?: Array<{
      lines?: Array<{
        words?: TesseractWordLike[];
      }>;
    }>;
  }>;
}

function collectTesseractWords(data: TesseractBlocksResult): TesseractWordLike[] {
  const words: TesseractWordLike[] = [];
  for (const block of data.blocks ?? []) {
    for (const para of block.paragraphs ?? []) {
      for (const line of para.lines ?? []) {
        for (const w of line.words ?? []) {
          if (w.text && w.text.trim() && w.bbox) {
            words.push(w);
          }
        }
      }
    }
  }
  return words;
}

/**
 * Detects a checkerboard black-number / white-answer table (e.g. NIMS "Multiple Choice Correct Answers"),
 * strips all grid borders, inverts ONLY the interior of dark number cells, and lays out spaced
 * pure-black-on-white cells so Tesseract.js reads 100+ answers cleanly.
 */
function cleanCheckerboardAnswerTableToDataUrl(dataUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0);

        const raw = ctx.getImageData(0, 0, w, h).data;
        const lumaAt = (x: number, y: number) => {
          const i = (y * w + x) * 4;
          return 0.299 * raw[i] + 0.587 * raw[i + 1] + 0.114 * raw[i + 2];
        };

        // 1) Find tallest horizontal band where >=15% of width is dark (the answer table)
        const darkRows: number[] = [];
        for (let y = 0; y < h; y++) {
          let dark = 0;
          for (let x = 0; x < w; x += 2) {
            if (lumaAt(x, y) < 65) dark++;
          }
          if (dark > (w / 2) * 0.15) darkRows.push(y);
        }
        const bands: [number, number][] = [];
        for (const y of darkRows) {
          const last = bands[bands.length - 1];
          if (!last || y > last[1] + 6) bands.push([y, y]);
          else last[1] = y;
        }
        if (bands.length === 0) {
          canvas.width = 0;
          canvas.height = 0;
          resolve(null);
          return;
        }
        const [yMin, yMax] = bands.reduce((best, b) => (b[1] - b[0] > best[1] - best[0] ? b : best));
        if (yMax - yMin < 80) {
          canvas.width = 0;
          canvas.height = 0;
          resolve(null);
          return;
        }

        // 2) Find horizontal table bounds
        let xMin = w;
        let xMax = 0;
        const ySamples = Math.max(1, Math.floor((yMax - yMin) / 5));
        for (let x = 0; x < w; x++) {
          let dark = 0;
          for (let y = yMin; y < yMax; y += 5) {
            if (lumaAt(x, y) < 65) dark++;
          }
          if (dark > ySamples * 0.25) {
            if (x < xMin) xMin = x;
            if (x > xMax) xMax = x;
          }
        }
        if (xMax <= xMin + 100) {
          canvas.width = 0;
          canvas.height = 0;
          resolve(null);
          return;
        }

        // 3) Detect alternating solid black number columns (dark ratio > 0.45)
        const yStep = 3;
        const yCount = Math.max(1, Math.ceil((yMax - yMin) / yStep));
        const blackCols: [number, number][] = [];
        let inBlack = false;
        let startCol = 0;
        for (let x = xMin; x <= xMax; x++) {
          let dark = 0;
          for (let y = yMin; y < yMax; y += yStep) {
            if (lumaAt(x, y) < 65) dark++;
          }
          const isBlack = dark / yCount > 0.45;
          if (isBlack && !inBlack) {
            inBlack = true;
            startCol = x;
          } else if (!isBlack && inBlack) {
            inBlack = false;
            if (x - startCol > 16) blackCols.push([startCol, x - 1]);
          }
        }
        if (inBlack && xMax - startCol > 16) blackCols.push([startCol, xMax]);

        if (blackCols.length < 3) {
          canvas.width = 0;
          canvas.height = 0;
          resolve(null);
          return;
        }

        // 4) Find horizontal cell rows using white answer columns (grid border lines)
        const whiteXs: number[] = [];
        for (let idx = 0; idx < blackCols.length; idx++) {
          const [, bx2] = blackCols[idx];
          const wx1 = bx2 + 8;
          const wx2 = idx + 1 < blackCols.length ? blackCols[idx + 1][0] - 8 : xMax - 8;
          for (let x = wx1; x < wx2; x += 2) whiteXs.push(x);
        }
        if (whiteXs.length === 0) {
          canvas.width = 0;
          canvas.height = 0;
          resolve(null);
          return;
        }

        const rowBands: [number, number][] = [];
        let inGap = false;
        let gapStart = 0;
        for (let y = yMin; y <= yMax; y++) {
          let borderHits = 0;
          for (const x of whiteXs) {
            if (lumaAt(x, y) < 85) borderHits++;
          }
          const isBorder = borderHits / whiteXs.length > 0.5;
          if (!isBorder && !inGap) {
            inGap = true;
            gapStart = y;
          } else if (isBorder && inGap) {
            inGap = false;
            if (y - gapStart > 18) rowBands.push([gapStart + 3, y - 3]);
          }
        }
        if (inGap && yMax - gapStart > 18) rowBands.push([gapStart + 3, yMax - 3]);
        if (rowBands.length === 0) {
          canvas.width = 0;
          canvas.height = 0;
          resolve(null);
          return;
        }

        // 5) Paint clean white output with generous padding between pairs
        const padX = 16;
        const padY = 14;
        const pairGap = 24;
        const outW = xMax - xMin + padX * 2 + blackCols.length * pairGap;
        const outH = yMax - yMin + padY * 2 + rowBands.length * 10;
        const outCanvas = document.createElement('canvas');
        outCanvas.width = outW;
        outCanvas.height = outH;
        const outCtx = outCanvas.getContext('2d');
        if (!outCtx) {
          canvas.width = 0;
          canvas.height = 0;
          resolve(null);
          return;
        }
        outCtx.fillStyle = '#FFFFFF';
        outCtx.fillRect(0, 0, outW, outH);
        const outImg = outCtx.getImageData(0, 0, outW, outH);
        const outData = outImg.data;

        const setPixel = (px: number, py: number, val: number) => {
          if (px < 0 || py < 0 || px >= outW || py >= outH) return;
          const idx = (py * outW + px) * 4;
          outData[idx] = val;
          outData[idx + 1] = val;
          outData[idx + 2] = val;
          outData[idx + 3] = 255;
        };

        for (let r = 0; r < rowBands.length; r++) {
          const [ry1, ry2] = rowBands[r];
          const outYBase = ry1 - yMin + padY + r * 10;
          for (let c = 0; c < blackCols.length; c++) {
            const [bx1, bx2] = blackCols[c];
            // Skip empty trailing cells on partial final row
            let sampleDark = 0;
            let sampleTotal = 0;
            for (let x = bx1 + 6; x < bx2 - 6; x += 2) {
              for (let y = ry1 + 4; y < ry2 - 4; y += 4) {
                sampleTotal++;
                if (lumaAt(x, y) < 85) sampleDark++;
              }
            }
            if (sampleTotal === 0 || sampleDark / sampleTotal < 0.4) continue;

            const shiftX = padX + c * pairGap - xMin;
            // Inverted black number cell (trim 5px border)
            for (let y = ry1; y < ry2; y++) {
              const py = outYBase + (y - ry1);
              for (let x = bx1 + 5; x < bx2 - 5; x++) {
                setPixel(x + shiftX, py, lumaAt(x, y) > 150 ? 0 : 255);
              }
            }
            // Normal white answer cell (trim 6px border)
            const wx1 = bx2 + 6;
            const wx2 = c + 1 < blackCols.length ? blackCols[c + 1][0] - 6 : xMax - 6;
            for (let y = ry1; y < ry2; y++) {
              const py = outYBase + (y - ry1);
              for (let x = wx1; x < wx2; x++) {
                setPixel(x + shiftX + 4, py, lumaAt(x, y) < 150 ? 0 : 255);
              }
            }
          }
        }

        outCtx.putImageData(outImg, 0, 0);
        const resultUrl = outCanvas.toDataURL('image/png');
        canvas.width = 0;
        canvas.height = 0;
        outCanvas.width = 0;
        outCanvas.height = 0;
        resolve(resultUrl);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

/**
 * Cleans common Tesseract OCR lookalike glyphs inside Answer Key lines
 * such as "(8)" -> "(B)", "(¢)" -> "(C)", "(dD)" -> "(D)", "(DO)" -> "(D)".
 */
function normalizeOcrAnswerKeyText(raw: string): string {
  return raw
    .replace(/\(\s*[8]\s*\)/g, '(B)')
    .replace(/\(\s*[©€¢]\s*\)/g, '(C)')
    .replace(/\(\s*Cc\s*\)/g, '(C)')
    .replace(/\(\s*(?:dD|DO|P|p|®)\s*\)/g, '(D)')
    .replace(/\(\s*(?:a|4)\s*\)/g, '(A)')
    .replace(/\b(\d{1,3})\s+([A-Da-d])\s*[\)\]]/g, '$1 ($2)')
    .replace(/\b(\d{1,3})\s+[\(\[]\s*([A-Da-d])\s*[\)\]]?(?!\w)/g, '$1 ($2)');
}

/**
 * Normalizes OCR glitches on leading option markers inside a question slice.
 * Used ONLY in OCR mode so text-based PDFs stay 100% untouched.
 */
function normalizeOcrOptionItem(item: PositionedItem, xFrac: number): PositionedItem {
  let s = item.str;
  if (!s) return item;
  const trimmed = s.trimStart();
  const leadPad = s.slice(0, s.length - trimmed.length);

  // Common OCR corruptions right before option text:
  // "(©)Price", "(€)Single", "(Cc)", "(P)Physical", "(PD)", "(Aa", "(AYHardware", "(Mpata", "(®)", "(8)"
  if (/^\(\s*[©€¢]\s*\)/.test(trimmed)) {
    s = leadPad + trimmed.replace(/^\(\s*[©€¢]\s*\)/, '(C) ');
  } else if (/^\(\s*Cc\s*\)/.test(trimmed)) {
    s = leadPad + trimmed.replace(/^\(\s*Cc\s*\)/, '(C) ');
  } else if (/^\(\s*[Pp]\s*\)/.test(trimmed) && xFrac > 0.55) {
    s = leadPad + trimmed.replace(/^\(\s*[Pp]\s*\)/, '(D) ');
  } else if (/^\(\s*PD\s*\)/.test(trimmed)) {
    s = leadPad + trimmed.replace(/^\(\s*PD\s*\)/, '(D) ');
  } else if (/^\(\s*AY(?=[A-Z])/.test(trimmed)) {
    s = leadPad + trimmed.replace(/^\(\s*AY/, '(A) ');
  } else if (/^\(\s*Aa(?=\s|$)/.test(trimmed) && xFrac < 0.25) {
    s = leadPad + trimmed.replace(/^\(\s*Aa/, '(A) a');
  } else if (/^\(\s*[Aa](?=[A-Z])/.test(trimmed) && xFrac < 0.25) {
    s = leadPad + trimmed.replace(/^\(\s*[Aa]/, '(A) ');
  } else if (/^\(\s*([A-Da-d])\s*\)(?=[A-Za-z0-9])/.test(trimmed)) {
    s = leadPad + trimmed.replace(/^\(\s*([A-Da-d])\s*\)/, (_m, l: string) => `(${l.toUpperCase()}) `);
  } else if (/^\(\s*([a-d])\s*\)/.test(trimmed)) {
    s = leadPad + trimmed.replace(/^\(\s*([a-d])\s*\)/, (_m, l: string) => `(${l.toUpperCase()})`);
  } else if (/^\(\s*8\s*\)/.test(trimmed) && xFrac > 0.15 && xFrac < 0.65) {
    s = leadPad + trimmed.replace(/^\(\s*8\s*\)/, '(B) ');
  } else if (/^[®]$/.test(trimmed) && xFrac > 0.15 && xFrac < 0.65) {
    s = leadPad + '(B)';
  } else if (/^\(\s*Mp(?=[a-z])/.test(trimmed) && xFrac < 0.25) {
    s = leadPad + trimmed.replace(/^\(\s*Mp/, '(A) D');
  } else if (/^B\)$/.test(trimmed) && xFrac > 0.15 && xFrac < 0.65) {
    s = leadPad + '(B)';
  } else if (/^C\)$/.test(trimmed) && xFrac > 0.35 && xFrac < 0.85) {
    s = leadPad + '(C)';
  } else if (/^D\)$/.test(trimmed) && xFrac > 0.55) {
    s = leadPad + '(D)';
  } else if (/^\(\s*([ABCD])(?=[a-z]{2,})/.test(trimmed)) {
    // Missing closing paren like "(Aoverall" or "(Bphysical" or "(Dcables"
    s = leadPad + trimmed.replace(/^\(\s*([ABCD])/, '($1) ');
  }

  return s === item.str ? item : { ...item, str: s };
}

/**
 * Strips any OCR-damaged leading option marker like "(P)", "(€)", "(©)", "(A)", "B)", "(D".
 */
function stripAnyOptionMarker(text: string, label: 'A' | 'B' | 'C' | 'D'): string {
  const cleaned = stripLeadingOptionMarker(text, label)
    .replace(/^\s*\(\s*[©€¢Pp®8]\s*\)\s*/, '')
    .replace(/^\s*[®]\s*/, '')
    .replace(/^\s*\(\s*[A-Da-d]\s*[\)\]]?\s*(?=[A-Z][a-z])/, '')
    .replace(/^[|~_]+(?=\s|$)/, '')
    .trim();
  return cleaned;
}

/**
 * OCR-aware MCQ extractor: normalizes Tesseract marker glitches, repairs duplicate
 * question numbers (e.g. "18." read twice before "20."), and falls back to learned
 * page-level column X boundaries when 1–2 markers are obscured by a watermark.
 */
function extractPageMcqsOcrAware(
  rawPageItems: PositionedItem[],
  pageWidth: number
): string | null {
  const pageItems = rawPageItems.map((it) =>
    normalizeOcrOptionItem(it, Math.max(0, Math.min(1, it.x / Math.max(pageWidth, 1))))
  );

  // First remove header/footer furniture rows
  const rawRows = groupItemsIntoRows(pageItems, 4.5);
  const keptItems: PositionedItem[] = [];
  for (const row of rawRows) {
    const rowText = joinRowItems(row, 16);
    if (isHeaderFooterFurniture(rowText)) continue;
    keptItems.push(...row);
  }

  const pageTextPreview = rawRows
    .slice(0, 6)
    .map((r) => joinRowItems(r, 16))
    .join('\n');
  if (/multiple\s+choice\s+(?:correct\s+)?answers?|answer\s*key|answers?\s*sheet/i.test(pageTextPreview)) {
    return null;
  }

  // Locate question anchors near the left margin
  const leftMarginLimit = Math.max(115, pageWidth * 0.2);
  const contentRows = groupItemsIntoRows(keptItems, 5.0);
  const qAnchors: { num: number; y: number; x: number }[] = [];

  for (const row of contentRows) {
    row.sort((a, b) => a.x - b.x);
    const first = row[0];
    if (!first || first.x > leftMarginLimit) continue;
    const rowText = joinRowItems(row, 16);
    if (/choose\s+the\s+correct\s+answer|marks?\s*=|\(\s*\d+\s*x\s*\d+/i.test(rowText)) continue;

    const m = rowText.match(/^(?:Q(?:uestion)?\.?\s*)?(\d{1,3})\s*[\.\)\:\-]\s*(.+)/i);
    if (!m) continue;
    const num = Number(m[1]);
    if (num < 1 || num > 500) continue;
    qAnchors.push({ num, y: first.y, x: first.x });
  }

  if (qAnchors.length < 1) return null;

  // Repair OCR misread question numbers (e.g. 18, 18, 20 -> 18, 19, 20)
  for (let i = 1; i < qAnchors.length; i++) {
    const prev = qAnchors[i - 1].num;
    const curr = qAnchors[i].num;
    const next = i + 1 < qAnchors.length ? qAnchors[i + 1].num : -1;
    if (curr === prev && (next === -1 || next === prev + 2)) {
      qAnchors[i].num = prev + 1;
    } else if (next === prev + 2 && curr !== prev + 1) {
      qAnchors[i].num = prev + 1;
    }
  }

  // Pass 1: find all questions with complete 4 markers to learn the page's 4-column X layout
  const slices = qAnchors.map((anchor, i) => {
    const topY = anchor.y + 9;
    const bottomY = i + 1 < qAnchors.length ? qAnchors[i + 1].y + 9 : -Infinity;
    const sliceRaw = keptItems.filter((it) => it.y <= topY && it.y > bottomY);
    const sliceItems = expandMergedOptionItems(sliceRaw);
    const markers = findOptionMarkers(sliceItems);
    return { anchor, sliceItems, markers };
  });

  const colBList: number[] = [];
  const colCList: number[] = [];
  const colDList: number[] = [];
  for (const s of slices) {
    if (!s.markers) continue;
    const [mA, mB, mC, mD] = s.markers;
    const ys = [mA.y, mB.y, mC.y, mD.y];
    const ySpread = Math.max(...ys) - Math.min(...ys);
    if (ySpread <= 28 && mA.x < mB.x - 10 && mB.x < mC.x - 10 && mC.x < mD.x - 10) {
      colBList.push(mB.x);
      colCList.push(mC.x);
      colDList.push(mD.x);
    }
  }
  const median = (arr: number[]) => {
    if (arr.length === 0) return null;
    const sorted = [...arr].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  };
  const learnedColB = median(colBList);
  const learnedColC = median(colCList);
  const learnedColD = median(colDList);

  // Pass 2: build formatted MCQ blocks using exact markers first, then learned column fallback
  const formattedBlocks: string[] = [];

  for (const { anchor, sliceItems, markers } of slices) {
    if (sliceItems.length === 0) continue;

    if (markers) {
      const [mA, mB, mC, mD] = markers;
      const optionTopRef = Math.max(mA.y, mB.y);
      const ys = [mA.y, mB.y, mC.y, mD.y];
      const ySpread = Math.max(...ys) - Math.min(...ys);
      const isFourColumn =
        ySpread <= 28 && mA.x < mB.x - 10 && mB.x < mC.x - 10 && mC.x < mD.x - 10;
      const isTwoByTwo =
        !isFourColumn &&
        Math.abs(mA.y - mB.y) <= 24 &&
        Math.abs(mC.y - mD.y) <= 24 &&
        Math.min(mA.y, mB.y) > Math.max(mC.y, mD.y) + 8;

      const stemThreshold = isFourColumn ? Math.max(...ys) + 6 : optionTopRef + 6;
      const stemItems = sliceItems.filter((it) => it.y > stemThreshold);
      const optionBandItems = sliceItems.filter((it) => it.y <= stemThreshold);

      const stemText = joinColumnItems(stemItems)
        .replace(/^(?:Q(?:uestion)?\.?\s*)?\d{1,3}\s*[\.\)\:\-]\s*/i, '')
        .trim();
      if (!stemText) continue;

      const optBuckets: PositionedItem[][] = [[], [], [], []];
      if (isFourColumn) {
        const colB = mB.x - 3;
        const colC = mC.x - 3;
        const colD = mD.x - 3;
        for (const it of optionBandItems) {
          if (it.x < colB) optBuckets[0].push(it);
          else if (it.x < colC) optBuckets[1].push(it);
          else if (it.x < colD) optBuckets[2].push(it);
          else optBuckets[3].push(it);
        }
      } else if (isTwoByTwo) {
        const splitY = Math.max(mC.y, mD.y) + 6;
        const topColB = mB.x - 3;
        const botColD = mD.x - 3;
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
        for (const it of optionBandItems) {
          if (it.y > (mA.y + mB.y) / 2) optBuckets[0].push(it);
          else if (it.y > (mB.y + mC.y) / 2) optBuckets[1].push(it);
          else if (it.y > (mC.y + mD.y) / 2) optBuckets[2].push(it);
          else optBuckets[3].push(it);
        }
      }

      const optTexts = optBuckets.map((bucket, idx) =>
        stripAnyOptionMarker(joinColumnItems(bucket), OPTION_ORDER[idx])
      );
      if (optTexts.every((t) => t.length > 0)) {
        formattedBlocks.push(
          [
            `${anchor.num}. ${stemText}`,
            `A) ${optTexts[0]}`,
            `B) ${optTexts[1]}`,
            `C) ${optTexts[2]}`,
            `D) ${optTexts[3]}`
          ].join('\n')
        );
        continue;
      }
    }

    // Fallback: learned 4-column X boundaries when watermark hid 1–2 option markers
    if (learnedColB !== null && learnedColC !== null && learnedColD !== null) {
      const sliceRows = groupItemsIntoRows(sliceItems, 5.5);
      // Find the first row below the stem that spreads across >= 2 of the 4 columns
      let optionStartRowIdx = -1;
      for (let rIdx = 1; rIdx < sliceRows.length; rIdx++) {
        const r = sliceRows[rIdx];
        const rowStr = joinRowItems(r, 12);
        const colsHit = new Set<number>();
        for (const it of r) {
          if (it.x < learnedColB - 6) colsHit.add(0);
          else if (it.x < learnedColC - 6) colsHit.add(1);
          else if (it.x < learnedColD - 6) colsHit.add(2);
          else colsHit.add(3);
        }
        if (
          colsHit.size >= 3 ||
          (colsHit.size >= 2 && /\(\s*[A-Da-d©€¢Pp8]\s*\)/.test(rowStr))
        ) {
          optionStartRowIdx = rIdx;
          break;
        }
      }

      if (optionStartRowIdx >= 1) {
        const stemItems = sliceRows.slice(0, optionStartRowIdx).flat();
        const optionBandItems = sliceRows.slice(optionStartRowIdx).flat();
        const stemText = joinColumnItems(stemItems)
          .replace(/^(?:Q(?:uestion)?\.?\s*)?\d{1,3}\s*[\.\)\:\-]\s*/i, '')
          .trim();
        const optBuckets: PositionedItem[][] = [[], [], [], []];
        for (const it of optionBandItems) {
          if (it.x < learnedColB - 6) optBuckets[0].push(it);
          else if (it.x < learnedColC - 6) optBuckets[1].push(it);
          else if (it.x < learnedColD - 6) optBuckets[2].push(it);
          else optBuckets[3].push(it);
        }
        const optTexts = optBuckets.map((bucket, idx) =>
          stripAnyOptionMarker(joinColumnItems(bucket), OPTION_ORDER[idx])
        );
        if (stemText.length >= 3 && optTexts.every((t) => t.length > 0)) {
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
    }
  }

  return formattedBlocks.length > 0 ? formattedBlocks.join('\n\n') : null;
}

/**
 * Runs genuine client-side Tesseract.js OCR (zero API key required) and returns
 * per-page extracted text aligned to `images`. Handles watermark removal,
 * checkerboard black/white Answer Key tables, and 2-column / 4-column MCQ layouts.
 */
async function ocrImagesToRawPages(
  images: OcrImageItem[],
  onProgress?: (status: string) => void,
  options?: { treatAsAnswerKey?: boolean; language?: OcrLanguage }
): Promise<string[]> {
  onProgress?.('Loading local browser OCR engine...');
  const { createWorker } = await import('tesseract.js');
  const requestedLang =
    options?.language === 'urd'
      ? 'urd+eng'
      : options?.language === 'ara'
      ? 'ara+eng'
      : 'eng';
  let worker;
  try {
    worker = await createWorker(requestedLang);
  } catch {
    worker = await createWorker('eng');
  }

  const pagesText: string[] = [];
  try {
    for (let i = 0; i < images.length; i++) {
      const img = images[i];
      const displayNum = img.pageNumber ?? i + 1;
      onProgress?.(
        images.length === 1
          ? `Running browser OCR on page ${displayNum}...`
          : `Running browser OCR on page ${i + 1} of ${images.length}...`
      );
      const dataUrl = `data:${img.mimeType};base64,${img.data}`;

      // When reading a dedicated Answer Key file/image, try checkerboard table cleanup first
      if (options?.treatAsAnswerKey) {
        const cleanedTableUrl = await cleanCheckerboardAnswerTableToDataUrl(dataUrl);
        if (cleanedTableUrl) {
          const tableOut = await worker.recognize(cleanedTableUrl);
          const cleanedKeyText = normalizeOcrAnswerKeyText(
            normalizePdfText(tableOut.data.text || '')
          );
          pagesText.push(`Multiple Choice Correct Answers\n${cleanedKeyText}`);
          continue;
        }
      }

      const { cleanedDataUrl, width, height } = await preprocessImageDataUrl(dataUrl, false);

      // Recognize with word bounding boxes (blocks enabled in tesseract.js v5–v7)
      const ocrOut = await worker.recognize(cleanedDataUrl, {}, { blocks: true });
      const ocrData = ocrOut.data as unknown as TesseractBlocksResult;
      const rawWords = collectTesseractWords(ocrData);
      const pageTextRaw = normalizePdfText(ocrData.text || '');

      const isAnswerPage =
        options?.treatAsAnswerKey ||
        /multiple\s+choice\s+(?:correct\s+)?answers?|answer\s*key|answers?\s*sheet/i.test(
          pageTextRaw.slice(0, 260)
        );

      if (isAnswerPage) {
        onProgress?.(`Reading Answer Key table on page ${displayNum}...`);
        const cleanedTableUrl = await cleanCheckerboardAnswerTableToDataUrl(dataUrl);
        if (cleanedTableUrl) {
          const tableOut = await worker.recognize(cleanedTableUrl);
          const cleanedKeyText = normalizeOcrAnswerKeyText(
            normalizePdfText(tableOut.data.text || '')
          );
          pagesText.push(`Multiple Choice Correct Answers\n${cleanedKeyText}`);
          continue;
        }
        // Fallback if answer key is not a checkerboard black/white table
        pagesText.push(normalizeOcrAnswerKeyText(pageTextRaw));
        continue;
      }

      // Normalize pixel coordinates into PDF-like ~612pt width with bottom-up Y
      const scale = Math.max(width / 612, 1);
      const positioned: PositionedItem[] = rawWords.map((w) => {
        const bbox = w.bbox!;
        const x = bbox.x0 / scale;
        const endX = bbox.x1 / scale;
        const y = (height - bbox.y1) / scale;
        const wordH = Math.max(1, (bbox.y1 - bbox.y0) / scale);
        return {
          str: normalizePdfText(w.text || ''),
          x,
          y,
          width: Math.max(1, endX - x),
          height: wordH,
          endX
        };
      });

      const structured = extractPageMcqsOcrAware(positioned, width / scale);
      if (structured) {
        pagesText.push(structured);
      } else {
        const rows = groupItemsIntoRows(positioned, 5);
        const lines = rows
          .map((r) => joinRowItems(r, 14))
          .filter((l) => l && !isHeaderFooterFurniture(l));
        pagesText.push(lines.length > 0 ? lines.join('\n') : pageTextRaw);
      }
    }
  } finally {
    await worker.terminate();
  }

  return pagesText;
}

async function ocrImagesWithTesseract(
  images: OcrImageItem[],
  onProgress?: (status: string) => void,
  options?: { language?: OcrLanguage }
): Promise<{ result: PdfMcqParseResult; rawPreviewText: string }> {
  const pagesText = await ocrImagesToRawPages(images, onProgress, options);
  const combinedText = pagesText.join('\n\n').trim();
  const result = parsePdfMcqsWithAnswerKey(combinedText);
  return { result, rawPreviewText: combinedText };
}

/**
 * Runs OCR on ONLY the specified PDF pages (used for hybrid mixed text+scanned PDFs,
 * e.g. text MCQs on pages 1–7 + scanned Answer Key table on page 8).
 */
export async function ocrSelectedPdfPages(
  file: File,
  pageNumbers: number[],
  onProgress?: (status: string) => void,
  options?: { mode?: OcrMode; language?: OcrLanguage }
): Promise<{ pageTextByNumber: Record<number, string>; ocrEngine: 'cloud' | 'local' }> {
  const cleanPageNums = Array.from(new Set(pageNumbers)).sort((a, b) => a - b);
  if (cleanPageNums.length === 0) {
    return { pageTextByNumber: {}, ocrEngine: 'local' };
  }

  onProgress?.(
    `Mixed PDF detected — scanning ${cleanPageNums.length} image page${cleanPageNums.length === 1 ? '' : 's'} with OCR...`
  );
  const { images } = await renderPdfPagesToImages(file, {
    maxWidth: 2200,
    quality: 0.88,
    pageNumbers: cleanPageNums,
    onProgress: (done, total) => {
      onProgress?.(`Preparing image page ${done} of ${total} for OCR...`);
    }
  });

  const batchSize = 2;
  const allQuestions: OcrApiQuestion[] = [];
  const allAnswers: OcrApiAnswerEntry[] = [];
  let useLocal = false;

  for (let i = 0; i < images.length; i += batchSize) {
    const batch = images.slice(i, i + batchSize);
    onProgress?.(
      `Scanning image page${batch.length > 1 ? 's' : ''} ${batch
        .map((b) => b.pageNumber)
        .join(', ')} with OCR...`
    );
    const { status, payload, backendUnavailable } = await postOcrBatch(batch, options?.mode ?? 'auto');
    if (backendUnavailable && i === 0) {
      useLocal = true;
      break;
    }
    if (status < 200 || status >= 300) {
      throw new Error(payload.error || `OCR request failed (HTTP ${status}).`);
    }
    if (Array.isArray(payload.questions)) allQuestions.push(...payload.questions);
    if (Array.isArray(payload.answerKey)) allAnswers.push(...payload.answerKey);
  }

  const pageTextByNumber: Record<number, string> = {};
  if (useLocal) {
    const rawPages = await ocrImagesToRawPages(images, onProgress, {
      language: options?.language
    });
    images.forEach((img, idx) => {
      if (img.pageNumber) {
        pageTextByNumber[img.pageNumber] = rawPages[idx] || '';
      }
    });
    return { pageTextByNumber, ocrEngine: 'local' };
  }

  const { rawPreviewText } = buildOcrParseResult(allQuestions, allAnswers);
  if (cleanPageNums.length > 0) {
    pageTextByNumber[cleanPageNums[0]] = rawPreviewText;
  }
  return { pageTextByNumber, ocrEngine: 'cloud' };
}

/**
 * Runs batched OCR on a scanned / image-only / Urdu / Arabic / Math PDF by rendering
 * pages to high-res JPEG images and sending 2 pages at a time to /api/ocr-mcqs.
 * Automatically falls back to browser-side Tesseract.js OCR if the server endpoint is unavailable.
 */
export async function ocrScannedPdfMcqs(
  file: File,
  onProgress?: (status: string) => void,
  options?: { mode?: OcrMode; language?: OcrLanguage }
): Promise<{
  result: PdfMcqParseResult;
  pageCount: number;
  rawPreviewText: string;
  ocrEngine: 'cloud' | 'local';
}> {
  const mode: OcrMode = options?.mode ?? 'auto';
  const modeLabel =
    mode === 'urdu' ? 'Urdu/Arabic PDF' : mode === 'math' ? 'Math PDF' : 'Scanned PDF';
  onProgress?.(`${modeLabel} — rendering pages for OCR...`);
  const { images, pageCount } = await renderPdfPagesToImages(file, {
    maxWidth: 2200,
    quality: 0.88,
    onProgress: (done, total) => {
      onProgress?.(`Preparing page ${done} of ${total} for OCR...`);
    }
  });

  const batchSize = 2;
  const allQuestions: OcrApiQuestion[] = [];
  const allAnswers: OcrApiAnswerEntry[] = [];

  for (let i = 0; i < images.length; i += batchSize) {
    const batch = images.slice(i, i + batchSize);
    const startPage = i + 1;
    const endPage = Math.min(i + batch.length, pageCount);
    const label = startPage === endPage ? `page ${startPage}` : `pages ${startPage}–${endPage}`;
    onProgress?.(`Scanning ${label} of ${pageCount} with OCR...`);

    const { status, payload, backendUnavailable } = await postOcrBatch(batch, mode);
    if (backendUnavailable && i === 0) {
      const localOut = await ocrImagesWithTesseract(images, onProgress, {
        language: options?.language ?? (mode === 'urdu' ? 'urd' : 'eng')
      });
      return { ...localOut, pageCount, ocrEngine: 'local' };
    }
    if (status < 200 || status >= 300) {
      throw new Error(payload.error || `OCR request failed (HTTP ${status}).`);
    }
    if (Array.isArray(payload.questions)) {
      allQuestions.push(...payload.questions);
    }
    if (Array.isArray(payload.answerKey)) {
      allAnswers.push(...payload.answerKey);
    }
  }

  onProgress?.('Matching questions with Answer Key...');
  const { result, rawPreviewText } = buildOcrParseResult(allQuestions, allAnswers);
  return { result, pageCount, rawPreviewText, ocrEngine: 'cloud' };
}

function fileToBase64Image(file: File): Promise<OcrImageItem> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.slice(result.indexOf(',') + 1) : result;
      const mimeType =
        file.type && ['image/jpeg', 'image/png', 'image/webp'].includes(file.type.toLowerCase())
          ? file.type.toLowerCase()
          : 'image/jpeg';
      resolve({ mimeType, data: base64 });
    };
    reader.onerror = () => reject(new Error(`Failed to read image: ${file.name}`));
    reader.readAsDataURL(file);
  });
}

/**
 * Runs OCR on one or more uploaded exam paper images (JPG/PNG/WebP).
 * Automatically falls back to browser-side Tesseract.js OCR if /api/ocr-mcqs is unavailable.
 */
export async function ocrImageFilesMcqs(
  files: File[],
  onProgress?: (status: string) => void,
  options?: { mode?: OcrMode; language?: OcrLanguage }
): Promise<{
  result: PdfMcqParseResult;
  pageCount: number;
  rawPreviewText: string;
  ocrEngine: 'cloud' | 'local';
}> {
  const mode: OcrMode = options?.mode ?? 'auto';
  const images: OcrImageItem[] = [];
  for (let i = 0; i < files.length; i++) {
    onProgress?.(`Preparing image ${i + 1} of ${files.length}...`);
    const item = await fileToBase64Image(files[i]);
    item.pageNumber = i + 1;
    images.push(item);
  }

  const batchSize = 2;
  const allQuestions: OcrApiQuestion[] = [];
  const allAnswers: OcrApiAnswerEntry[] = [];

  for (let i = 0; i < images.length; i += batchSize) {
    const batch = images.slice(i, i + batchSize);
    const startIdx = i + 1;
    const endIdx = Math.min(i + batch.length, images.length);
    const label = startIdx === endIdx ? `image ${startIdx}` : `images ${startIdx}–${endIdx}`;
    onProgress?.(`Scanning ${label} of ${images.length} with OCR...`);

    const { status, payload, backendUnavailable } = await postOcrBatch(batch, mode);
    if (backendUnavailable && i === 0) {
      const localOut = await ocrImagesWithTesseract(images, onProgress, {
        language: options?.language ?? (mode === 'urdu' ? 'urd' : 'eng')
      });
      return { ...localOut, pageCount: images.length, ocrEngine: 'local' };
    }
    if (status < 200 || status >= 300) {
      throw new Error(payload.error || `OCR request failed (HTTP ${status}).`);
    }
    if (Array.isArray(payload.questions)) {
      allQuestions.push(...payload.questions);
    }
    if (Array.isArray(payload.answerKey)) {
      allAnswers.push(...payload.answerKey);
    }
  }

  onProgress?.('Matching questions with Answer Key...');
  const { result, rawPreviewText } = buildOcrParseResult(allQuestions, allAnswers);
  return { result, pageCount: images.length, rawPreviewText, ocrEngine: 'cloud' };
}

/**
 * Extracts an Answer Key map from a separate uploaded PDF or image file
 * (.pdf, .jpg, .png, .webp), automatically running OCR and checkerboard table
 * cleanup if the file is scanned or photo-based.
 */
export async function extractAnswerKeyFromFile(
  file: File,
  onProgress?: (status: string) => void
): Promise<{
  keyMap: Record<number, number>;
  rawText: string;
  ocrEngine: 'none' | 'cloud' | 'local';
}> {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (isPdf) {
    onProgress?.('Reading Answer Key PDF...');
    const { text, scannedPageNumbers, pageCount } = await extractTextFromPdf(file);
    if (text.trim().length >= 10) {
      const textMap = parseAnswerKeyText(text, {
        allowWhitespacePairs: true,
        allowSequentialLetters: true
      });
      if (Object.keys(textMap).length > 0 && scannedPageNumbers.length === 0) {
        return { keyMap: textMap, rawText: text.trim(), ocrEngine: 'none' };
      }
    }

    // Scanned PDF (or text extraction yielded 0 keys) — run OCR on the pages
    onProgress?.('Scanning Answer Key PDF with OCR...');
    const pagesToScan =
      scannedPageNumbers.length > 0 && scannedPageNumbers.length < pageCount
        ? scannedPageNumbers
        : undefined;
    const { images } = await renderPdfPagesToImages(file, {
      maxWidth: 2200,
      quality: 0.88,
      pageNumbers: pagesToScan,
      onProgress: (done, total) => {
        onProgress?.(`Preparing Answer Key page ${done} of ${total}...`);
      }
    });

    const { status, payload, backendUnavailable } = await postOcrBatch(images.slice(0, 4));
    if (!backendUnavailable && status >= 200 && status < 300) {
      const cloudMap: Record<number, number> = {};
      for (const entry of payload.answerKey ?? []) {
        const letter = (entry.answer || '').replace(/[^A-Da-d]/g, '').toUpperCase();
        const idx = LETTER_TO_INDEX[letter];
        if (entry.questionNumber >= 1 && entry.questionNumber <= 500 && idx !== undefined) {
          cloudMap[entry.questionNumber] = idx;
        }
      }
      if (Object.keys(cloudMap).length > 0) {
        const snippet = Object.keys(cloudMap)
          .map(Number)
          .sort((a, b) => a - b)
          .map((n) => `${n}. ${OPTION_ORDER[cloudMap[n]]}`)
          .join('  ');
        return { keyMap: cloudMap, rawText: snippet, ocrEngine: 'cloud' };
      }
    }

    const rawPages = await ocrImagesToRawPages(images, onProgress, {
      treatAsAnswerKey: true
    });
    const combinedRaw = [text.trim(), ...rawPages].filter(Boolean).join('\n\n');
    const localMap = parseAnswerKeyText(normalizeOcrAnswerKeyText(combinedRaw), {
      allowWhitespacePairs: true,
      allowSequentialLetters: true
    });
    return { keyMap: localMap, rawText: combinedRaw.trim(), ocrEngine: 'local' };
  }

  // Image file (.jpg, .png, .webp)
  onProgress?.('Preparing Answer Key image for OCR...');
  const imgItem = await fileToBase64Image(file);
  imgItem.pageNumber = 1;

  const { status, payload, backendUnavailable } = await postOcrBatch([imgItem]);
  if (!backendUnavailable && status >= 200 && status < 300) {
    const cloudMap: Record<number, number> = {};
    for (const entry of payload.answerKey ?? []) {
      const letter = (entry.answer || '').replace(/[^A-Da-d]/g, '').toUpperCase();
      const idx = LETTER_TO_INDEX[letter];
      if (entry.questionNumber >= 1 && entry.questionNumber <= 500 && idx !== undefined) {
        cloudMap[entry.questionNumber] = idx;
      }
    }
    if (Object.keys(cloudMap).length > 0) {
      const snippet = Object.keys(cloudMap)
        .map(Number)
        .sort((a, b) => a - b)
        .map((n) => `${n}. ${OPTION_ORDER[cloudMap[n]]}`)
        .join('  ');
      return { keyMap: cloudMap, rawText: snippet, ocrEngine: 'cloud' };
    }
  }

  const rawPages = await ocrImagesToRawPages([imgItem], onProgress, {
    treatAsAnswerKey: true
  });
  const combinedRaw = rawPages.join('\n\n').trim();
  const localMap = parseAnswerKeyText(normalizeOcrAnswerKeyText(combinedRaw), {
    allowWhitespacePairs: true,
    allowSequentialLetters: true
  });
  return { keyMap: localMap, rawText: combinedRaw, ocrEngine: 'local' };
}


