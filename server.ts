import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGES_PER_REQUEST = 4;
const MAX_BASE64_LENGTH = 8 * 1024 * 1024; // ~6 MB raw image per page

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
});

interface OcrImagePayload {
  mimeType: string;
  data: string;
  pageNumber?: number;
}

interface ExtractedQuestionItem {
  questionNumber: number;
  question: string;
  options: string[];
}

interface ExtractedAnswerKeyItem {
  questionNumber: number;
  answer: string;
}

interface OcrBatchResponse {
  questions: ExtractedQuestionItem[];
  answerKey: ExtractedAnswerKeyItem[];
}

const OCR_SYSTEM_INSTRUCTION = `You are a precise multilingual OCR transcription engine for academic MCQ exam papers (English, Urdu, Arabic, Mathematics, Physics, Chemistry).
Extract EVERY numbered multiple-choice question (MCQ) and EVERY answer-key entry visible in the provided page image(s).

Rules:
1. Ignore institute banners, logos, student name/roll boxes, headers, footers ("Print DateTime", "Page X of Y"), section titles ("Q1. Choose the correct answer", "سوال نمبر 1"), and background watermarks.
2. Preserve exact question numbering (questionNumber), exact wording, blanks ("......"), and punctuation.
3. URDU & ARABIC (RTL) PAPERS:
   - Transcribe in EXACT LOGICAL Unicode reading order (never reversed or disconnected).
   - In Urdu/Arabic exam papers, question numbers (e.g. ".1", "1.", "۱.") sit on the RIGHT margin, and options run RIGHT-TO-LEFT: (A)/(الف) rightmost, (B)/(ب), (C)/(ج), (D)/(د) leftmost. Always return options strictly in logical [A, B, C, D] order.
   - Keep short Urdu/Arabic stems (even 1 word like "کرنا:" or "ڈالنا:") and punctuation-only options (e.g. "!", "؟", "?", "،", "۔", ":-", '""') exactly as printed.
4. MATHEMATICS / PHYSICS / CHEMISTRY EQUATIONS:
   - Preserve EVERY mathematical equation, fraction, square root, exponent, subscript, integral, summation, limit, matrix, vector, and Greek symbol EXACTLY as printed using clean LaTeX wrapped in $...$ (for example: $\\frac{a+b}{c}$, $\\sqrt{x^2+1}$, $\\int_0^1 x^2\\,dx$, $\\sum_{i=1}^n i$, $2^{32}$, $\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}$, $\\sin^2\\theta + \\cos^2\\theta = 1$, $\\leq$, $\\neq$, $\\pm$).
   - Do NOT simplify, solve, or alter equations. Keep IP addresses (192.168.1.10) and plain text outside $...$.
5. For each MCQ, return exactly 4 option strings in order [A, B, C, D] with leading markers like "(A)", "A)", "B.", "(الف)", "(ب)", "(ج)", "(د)" stripped off.
6. Combine wrapped lines of multi-column or 2x2-grid options cleanly into single strings without mixing text from neighboring columns.
7. If an Answer Key table is shown (including black-and-white / inverted checkerboard tables like "1 | (B) | 2 | (A) ..."), read EVERY row carefully and return each { questionNumber, answer } where answer is a single uppercase letter "A", "B", "C", or "D". Map Urdu/Arabic key letters (الف/ا->A, ب->B, ج->C, د->D).
8. If a question explicitly marks its correct answer inline (e.g. "*", "✓", or "Answer: B"), include it in answerKey.
9. Never invent, solve, or guess missing answers. If a page has no answer key, return an empty answerKey array. If a page is only an answer key or blank/watermark-only, return an empty questions array.
10. Return ONLY valid JSON matching the schema.`;

const OCR_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          questionNumber: { type: 'integer' },
          question: { type: 'string' },
          options: {
            type: 'array',
            items: { type: 'string' }
          }
        },
        required: ['questionNumber', 'question', 'options']
      }
    },
    answerKey: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          questionNumber: { type: 'integer' },
          answer: { type: 'string' }
        },
        required: ['questionNumber', 'answer']
      }
    }
  },
  required: ['questions', 'answerKey']
};

function sanitizeOcrResult(parsed: unknown): OcrBatchResponse {
  const safeObj = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  const rawQuestions = Array.isArray(safeObj.questions) ? safeObj.questions : [];
  const rawAnswers = Array.isArray(safeObj.answerKey) ? safeObj.answerKey : [];

  const questions: ExtractedQuestionItem[] = [];
  for (const item of rawQuestions) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const qNum = Number(rec.questionNumber);
    const qText = typeof rec.question === 'string' ? rec.question.replace(/\s+/g, ' ').trim().slice(0, 1000) : '';
    const opts = Array.isArray(rec.options)
      ? rec.options
          .map((o) => (typeof o === 'string' ? o.replace(/\s+/g, ' ').trim().slice(0, 400) : ''))
          .filter((o) => o.length > 0)
      : [];
    if (Number.isInteger(qNum) && qNum >= 1 && qNum <= 500 && qText.length >= 2 && opts.length === 4) {
      questions.push({
        questionNumber: qNum,
        question: qText,
        options: opts
      });
    }
  }

  const answerKey: ExtractedAnswerKeyItem[] = [];
  for (const item of rawAnswers) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const qNum = Number(rec.questionNumber);
    const rawAns = typeof rec.answer === 'string' ? rec.answer.replace(/[^A-Da-d]/g, '').toUpperCase() : '';
    if (Number.isInteger(qNum) && qNum >= 1 && qNum <= 500 && ['A', 'B', 'C', 'D'].includes(rawAns)) {
      answerKey.push({
        questionNumber: qNum,
        answer: rawAns[0]
      });
    }
  }

  return { questions, answerKey };
}

function parseApiError(err: unknown): { status: number; message: string } {
  const rawMsg = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|invalid api key/i.test(rawMsg)) {
    return {
      status: 400,
      message: 'OCR API key is invalid. Please check your key in Settings > Secrets.'
    };
  }
  if (/PERMISSION_DENIED|403/i.test(rawMsg)) {
    return {
      status: 403,
      message: 'Permission denied by OCR service. Please verify your API key in Settings > Secrets.'
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota|rate limit/i.test(rawMsg)) {
    return {
      status: 429,
      message: 'OCR rate limit or quota reached. Please wait a moment and try again.'
    };
  }
  return {
    status: 500,
    message: 'Failed to scan PDF page with OCR. Please try again.'
  };
}

async function runOcrWithRetry(
  images: OcrImagePayload[],
  promptText: string
): Promise<OcrBatchResponse> {
  const inputBlocks = [
    ...images.map((img) => ({
      type: 'image' as const,
      mime_type: img.mimeType,
      data: img.data
    })),
    {
      type: 'text' as const,
      text: promptText
    }
  ];

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: OCR_SYSTEM_INSTRUCTION,
        input: inputBlocks,
        generation_config: {
          thinking_level: 'low'
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: OCR_RESPONSE_SCHEMA
        },
        store: false
      });

      const jsonText = interaction.output_text?.trim() || '{"questions":[],"answerKey":[]}';
      const cleaned = jsonText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/, '')
        .trim();
      const parsed = JSON.parse(cleaned);
      return sanitizeOcrResult(parsed);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = /429|500|502|503|504|timeout|network|UNAVAILABLE/i.test(msg);
      if (attempt === 0 && isTransient) {
        await new Promise((r) => setTimeout(r, 900));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/ocr-mcqs', async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'OCR service is not configured yet. Please check your API key in Settings > Secrets.'
      });
      return;
    }

    const body = req.body as { images?: unknown; mode?: unknown };
    if (!body || !Array.isArray(body.images) || body.images.length === 0) {
      res.status(400).json({ error: 'No page images provided for OCR.' });
      return;
    }
    const mode =
      body.mode === 'urdu' || body.mode === 'math' ? body.mode : 'auto';

    if (body.images.length > MAX_IMAGES_PER_REQUEST) {
      res.status(400).json({
        error: `Too many pages in one OCR batch (max ${MAX_IMAGES_PER_REQUEST}).`
      });
      return;
    }

    const validImages: OcrImagePayload[] = [];
    for (const rawImg of body.images) {
      if (!rawImg || typeof rawImg !== 'object') {
        res.status(400).json({ error: 'Invalid image payload.' });
        return;
      }
      const imgRec = rawImg as Record<string, unknown>;
      const mimeType = typeof imgRec.mimeType === 'string' ? imgRec.mimeType.trim().toLowerCase() : '';
      const rawData = typeof imgRec.data === 'string' ? imgRec.data.trim() : '';
      const cleanData = rawData.includes(',') ? rawData.slice(rawData.indexOf(',') + 1) : rawData;
      const pageNumber = Number.isInteger(Number(imgRec.pageNumber)) ? Number(imgRec.pageNumber) : undefined;

      if (!ALLOWED_MIME_TYPES.has(mimeType)) {
        res.status(400).json({ error: `Unsupported image type: ${mimeType || 'unknown'}.` });
        return;
      }
      if (!cleanData || cleanData.length > MAX_BASE64_LENGTH) {
        res.status(400).json({ error: 'One of the page images is empty or too large.' });
        return;
      }
      validImages.push({ mimeType, data: cleanData, pageNumber });
    }

    const pageSummary = validImages
      .map((img, i) => (img.pageNumber ? `Page ${img.pageNumber}` : `Image ${i + 1}`))
      .join(', ');

    const modeHint =
      mode === 'urdu'
        ? ' This is an Urdu/Arabic RTL exam paper — read right-to-left, keep exact Nastaleeq/Naskh Unicode in logical order, keep short stems and punctuation options verbatim, and return options in [A, B, C, D] order.'
        : mode === 'math'
        ? ' This is a Mathematics/Science paper — transcribe every equation, fraction, root, exponent, integral, matrix, and Greek symbol verbatim using clean LaTeX wrapped in $...$.'
        : ' If the page contains Urdu/Arabic script, preserve logical RTL Unicode order and keep options in [A, B, C, D] order. If it contains mathematical equations, preserve them verbatim using LaTeX in $...$.';

    const promptText = `Extract all numbered MCQs (with exact 4 options A-D) and any Answer Key entries visible on ${pageSummary}. Ignore headers, footers, and watermarks.${modeHint}`;

    try {
      const result = await runOcrWithRetry(validImages, promptText);
      res.json(result);
    } catch (err) {
      console.error('OCR route error:', err);
      const { status, message } = parseApiError(err);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
