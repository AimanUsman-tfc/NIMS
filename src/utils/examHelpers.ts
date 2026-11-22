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
 * Parses MCQs copied directly from ChatGPT, Gemini, or plain text lists.
 */
export function parseAiMcqText(rawText: string): ParsedMcq[] {
  if (!rawText || !rawText.trim()) return [];
  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const parsedQuestions: ParsedMcq[] = [];
  let currentQ: ParsedMcq | null = null;

  const optionRegex = /^(?:[-*•]\s*)?(?:\*\*)?([A-Da-d])[\)\.\:\-]\s*(.+)$/;
  const answerRegex =
    /^(?:\*\*)?(?:Answer|Correct(?:\s+Answer)?|Ans|Key)[\s\:\-]+(?:\*\*)?([A-Da-d1-4])/i;

  const map: Record<string, number> = {
    A: 0,
    B: 1,
    C: 2,
    D: 3,
    '1': 0,
    '2': 1,
    '3': 2,
    '4': 3
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const ansMatch = line.match(answerRegex);
    if (ansMatch && currentQ) {
      const token = ansMatch[1].toUpperCase();
      if (map[token] !== undefined) {
        currentQ.correctIndex = map[token];
      }
      continue;
    }

    const optMatch = line.match(optionRegex);
    if (optMatch && currentQ && currentQ.options.length < 4) {
      let optText = optMatch[2].replace(/\*\*/g, '').trim();
      if (/\*\s*$|\(correct\)/i.test(optText)) {
        currentQ.correctIndex = currentQ.options.length;
        optText = optText.replace(/\*\s*$|\(correct\)/gi, '').trim();
      }
      currentQ.options.push(optText);
      continue;
    }

    if (line.includes('|')) {
      const parts = line.split('|').map((p) => p.trim());
      if (parts.length >= 6) {
        const rawAns = parts[5].toUpperCase();
        parsedQuestions.push({
          question: parts[0],
          options: [parts[1], parts[2], parts[3], parts[4]],
          correctIndex: map[rawAns] ?? 0
        });
        currentQ = null;
        continue;
      }
    }

    if (currentQ && currentQ.options.length === 4) {
      parsedQuestions.push(currentQ);
      currentQ = null;
    }

    const cleanedQuestion = line
      .replace(/^(?:Q(?:uestion)?\s*)?\d+[\)\.\:\-]\s*/i, '')
      .replace(/\*\*/g, '')
      .trim();

    if (cleanedQuestion.length > 3) {
      currentQ = {
        question: cleanedQuestion,
        options: [],
        correctIndex: 0
      };
    }
  }

  if (currentQ && currentQ.options.length === 4) {
    parsedQuestions.push(currentQ);
  }

  return parsedQuestions;
}
