import { fixVisualReversedUrduText, looksLikeVisualReversedUrdu } from './urduVisualFix';

export interface ParsedMcq {
  question: string;
  options: string[];
  correctIndex: number;
}

export function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function formatTime(totalSeconds: number): string {
  const mins = Math.floor(Math.max(0, totalSeconds) / 60);
  const secs = Math.max(0, totalSeconds) % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export async function sha256Hex(value: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(value);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Smart AI Paste Parser:
 * Parses MCQs copied directly from ChatGPT, Gemini, Word, WhatsApp, PDFs, or spreadsheets.
 * Supports numbered/unnumbered questions, inline or vertical options (A-D / (A)-(D) / (i)-(iv)),
 * markdown bullets/bold, checkmarks, pipe/tab-separated rows, and multi-line stems.
 */
export function parseAiMcqText(rawText: string): ParsedMcq[] {
  if (!rawText || !rawText.trim()) return [];

  const toAsciiDigits = (s: string) =>
    s
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));

  const repairedRaw = looksLikeVisualReversedUrdu(rawText)
    ? fixVisualReversedUrduText(rawText)
    : rawText;

  const cleanedRaw = toAsciiDigits(
    repairedRaw
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/[\u00A0\u2007\u202F\u200B\uFEFF]/g, ' ')
      .replace(/[\u2010\u2011\u2012\u2013\u2014\u2212]/g, '-')
      .replace(/```[a-z]*\n?/gi, '')
  );

  const lines = cleanedRaw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const labelMap: Record<string, number> = {
    A: 0,
    B: 1,
    C: 2,
    D: 3,
    I: 0,
    II: 1,
    III: 2,
    IV: 3,
    '1': 0,
    '2': 1,
    '3': 2,
    '4': 3,
    الف: 0,
    ا: 0,
    أ: 0,
    ب: 1,
    ج: 2,
    د: 3
  };

  const romanToLetter: Record<string, 'A' | 'B' | 'C' | 'D'> = {
    i: 'A',
    ii: 'B',
    iii: 'C',
    iv: 'D'
  };

  const stripMarkdown = (s: string) =>
    s.replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim();

  const extractAnsIndex = (raw: string): number | null => {
    const cleaned = raw.replace(/[\(\)\[\]\.\:\-\s]/g, '');
    if (labelMap[cleaned] !== undefined) return labelMap[cleaned];
    const token = raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (labelMap[token] !== undefined) return labelMap[token];
    if (token.startsWith('OPTION') && labelMap[token.slice(6)] !== undefined) {
      return labelMap[token.slice(6)];
    }
    return null;
  };

  const extractInlineOpts = (line: string): { idx: number; text: string }[] => {
    const stripped = line.replace(/^(?:[-*•]\s*)/, '').replace(/\*\*/g, '');
    const regex =
      /(?:^|\s{2,}|\s+(?=[\(\[](?:[A-Da-d]|iii|ii|iv|i|الف|ا|أ|ب|ج|د)[\)\]]|[A-Da-d][\)\.\:\]]\s))[\(\[]?\s*(iii|ii|iv|i|[A-Da-d]|الف|ا|أ|ب|ج|د)\s*[\)\.\:\]]\s*/gi;
    const matches: { idx: number; index: number; end: number }[] = [];
    let m: RegExpExecArray | null;
    while ((m = regex.exec(stripped)) !== null) {
      const rawTok = m[1];
      const lowerTok = rawTok.toLowerCase();
      const letter = romanToLetter[lowerTok] ?? (/[A-Za-z]/.test(rawTok) ? rawTok.toUpperCase() : rawTok);
      const idx = labelMap[letter];
      if (idx === undefined) continue;
      // Only treat single-char Roman "i" or Arabic "ا" as option marker if bracketed or followed by )/.
      if ((lowerTok === 'i' || rawTok === 'ا' || rawTok === 'أ') && !/[\(\[\)\.\]]/.test(m[0])) {
        continue;
      }
      matches.push({ idx, index: m.index, end: regex.lastIndex });
    }
    if (matches.length === 0) return [];
    const prefix = stripped.slice(0, matches[0].index).trim();
    if (prefix.length > 2) return [];
    for (let i = 1; i < matches.length; i++) {
      if (matches[i].idx <= matches[i - 1].idx) return [];
    }
    return matches.map((mk, i) => {
      const end = i + 1 < matches.length ? matches[i + 1].index : stripped.length;
      return { idx: mk.idx, text: stripped.slice(mk.end, end).trim() };
    });
  };

  const answerRegex =
    /^(?:[-*•]\s*)?(?:\*\*|__)?(?:Answer|Correct(?:\s+(?:Answer|Option))?|Ans\.?|Key|جواب|الإجابة|الجواب)(?:\*\*|__)?\s*[\:\-\=\.>]+\s*(?:\*\*|__)?(?:Option\s*)?[\(\[]?\s*([A-Da-d1-4]|iii|ii|iv|i|الف|ا|أ|ب|ج|د)\s*[\)\]\.\:\-\s]?/i;
  const questionStartRegex =
    /^(?:\*\*|__)?(?:Q(?:uestion)?\.?\s*#?\s*)?(\d{1,3})\s*[\)\.\:\-]\s*(.+)$/i;
  const conversationalNoiseRegex =
    /^(?:sure!?|here\s+(?:are|is)\b|certainly!?|of\s+course!?|below\s+(?:are|is)\b|let\s+me\s+know\b|hope\s+this\s+helps\b|feel\s+free\b|good\s+luck\b|---\s*$)/i;

  const parsedQuestions: ParsedMcq[] = [];
  let currentQ: ParsedMcq | null = null;
  let currentHasExplicitAnswer = false;

  const commitCurrent = () => {
    if (!currentQ) return;
    if (
      currentQ.question.trim().length >= 3 &&
      currentQ.options.length === 4 &&
      currentQ.options.every((o) => o && o.trim().length > 0)
    ) {
      parsedQuestions.push({
        question: stripMarkdown(currentQ.question).slice(0, 1000),
        options: currentQ.options.map((o) => stripMarkdown(o).slice(0, 400)),
        correctIndex: currentQ.correctIndex
      });
    }
    currentQ = null;
    currentHasExplicitAnswer = false;
  };

  const applyOptionText = (optIdx: number, rawOptText: string) => {
    if (!currentQ || optIdx < 0 || optIdx > 3) return;
    let optText = stripMarkdown(rawOptText);
    if (/\*\s*$|\(correct\)|\[correct\]|[✓✔☑]|(?:^|\s)<correct>/i.test(rawOptText)) {
      currentQ.correctIndex = optIdx;
      currentHasExplicitAnswer = true;
      optText = optText
        .replace(/\*\s*$|\(correct\)|\[correct\]|[✓✔☑]|<correct>/gi, '')
        .trim();
    }
    currentQ.options[optIdx] = optText;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Pipe-separated (Q | A | B | C | D | Ans) or Tab-separated (Excel / Google Sheets)
    if (line.includes('|') || line.includes('\t')) {
      const sep = line.includes('\t') ? '\t' : '|';
      const parts = line
        .split(sep)
        .map((p) => stripMarkdown(p))
        .filter((p) => p !== '');
      if (parts.length >= 6 && !/^question$/i.test(parts[0])) {
        const ansIdx = extractAnsIndex(parts[5]);
        if (ansIdx !== null && parts[1] && parts[2] && parts[3] && parts[4]) {
          commitCurrent();
          parsedQuestions.push({
            question: parts[0].replace(/^(?:Q(?:uestion)?\.?\s*)?\d{1,3}[\)\.\:\-]\s*/i, '').trim(),
            options: [parts[1], parts[2], parts[3], parts[4]],
            correctIndex: ansIdx
          });
          continue;
        }
      }
    }

    // Ignore decorative dividers & ChatGPT/Gemini filler lines
    if (/^[\-_=*]{3,}$/.test(line)) continue;
    if (!currentQ && conversationalNoiseRegex.test(line)) continue;
    if (currentQ && currentQ.options.length === 4 && conversationalNoiseRegex.test(line)) {
      commitCurrent();
      continue;
    }

    // Explicit Answer line (e.g. "Answer: B", "**Ans:** (C)", "Correct Option: D")
    const ansMatch = line.match(answerRegex);
    if (ansMatch && currentQ && (currentQ.options.length >= 2 || !currentHasExplicitAnswer)) {
      const idx = extractAnsIndex(ansMatch[1]);
      if (idx !== null) {
        currentQ.correctIndex = idx;
        currentHasExplicitAnswer = true;
        continue;
      }
    }

    // Option(s) on this line (supports 1, 2, or 4 inline options)
    const inlineOpts = extractInlineOpts(line);
    if (inlineOpts.length > 0 && currentQ) {
      // If we already have all 4 options and this starts again at A, start fresh only if new Q wasn't detected
      if (currentQ.options.length === 4 && inlineOpts[0].idx === 0) {
        commitCurrent();
        continue;
      }
      for (const opt of inlineOpts) {
        applyOptionText(opt.idx, opt.text);
      }
      continue;
    }

    // Numbered question start
    const qMatch = line.match(questionStartRegex);
    if (qMatch) {
      const cleaned = stripMarkdown(qMatch[2]);
      if (cleaned.length >= 3) {
        commitCurrent();
        currentQ = { question: cleaned, options: [], correctIndex: 0 };
        currentHasExplicitAnswer = false;
        continue;
      }
    }

    // If current question already has 4 options, this line starts a new unnumbered question
    if (currentQ && currentQ.options.length === 4) {
      commitCurrent();
    }

    if (!currentQ) {
      const cleanedQuestion = stripMarkdown(
        line.replace(/^(?:Q(?:uestion)?\.?\s*#?\s*)?\d{1,3}[\)\.\:\-]\s*/i, '')
      );
      if (cleanedQuestion.length >= 4) {
        currentQ = { question: cleanedQuestion, options: [], correctIndex: 0 };
        currentHasExplicitAnswer = false;
      }
    } else if (currentQ.options.length === 0) {
      // Multi-line question stem continuation
      currentQ.question = `${currentQ.question} ${stripMarkdown(line)}`.trim();
    } else if (currentQ.options.length <= 4) {
      // Wrapped option text continuation (ignore Explanation/Reason lines)
      if (!/^(?:\*\*)?(?:explanation|reason|note|hint)\s*[:\-]/i.test(line)) {
        const lastIdx = currentQ.options.length - 1;
        if (lastIdx >= 0) {
          currentQ.options[lastIdx] = `${currentQ.options[lastIdx]} ${stripMarkdown(line)}`.trim();
        }
      }
    }
  }

  commitCurrent();
  return parsedQuestions;
}

/** Count for a list that may be not loaded yet ("–") or only partly loaded ("50+"). */
export function formatCount(count: number, isLoaded: boolean, hasMore = false): string {
  if (!isLoaded && count === 0) return '–';
  return hasMore ? `${count}+` : String(count);
}

/** Auto-clean Roll No input: uppercase, collapse spaces, and allow A-Z, 0-9, -, _, /, and space. */
export function normalizeRollNo(raw: string): string {
  return (raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9\-_/\s]/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 64);
}

/** Validates cleaned Roll No format (2 to 32 chars, at least one alphanumeric character). */
export function isValidRollNo(value: string): boolean {
  const cleaned = normalizeRollNo(value).trim();
  if (cleaned.length < 2 || cleaned.length > 32) return false;
  if (!/[A-Z0-9]/.test(cleaned)) return false;
  return /^[A-Z0-9][A-Z0-9\-_/\s]*$/.test(cleaned);
}

