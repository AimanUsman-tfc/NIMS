import React, { useRef, useState } from 'react';
import { Pencil, Plus, Save, X } from 'lucide-react';
import { LatexToolbar, type LatexSymbolItem } from './LatexToolbar';
import { MathText, isRtlText } from './MathText';
import type { Question } from '../types';

type FieldId = 'question' | 'opt-0' | 'opt-1' | 'opt-2' | 'opt-3';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

interface ManualMcqFormProps {
  questionText: string;
  setQuestionText: (val: string) => void;
  options: string[];
  setOptions: (val: string[]) => void;
  correctIndex: number;
  setCorrectIndex: (val: number) => void;
  editingQuestion: Question | null;
  onCancelEdit: () => void;
  onSubmit: (e: React.FormEvent) => void;
  radioGroupName: string;
  accent?: 'slate' | 'indigo';
  submitLabel?: string;
}

/**
 * Checks whether a cursor position inside `text` sits between an unclosed pair
 * of `$...$` or `$$...$$` delimiters so toolbar snippets don't double-wrap.
 */
function isCursorInsideMath(text: string, cursorPos: number): boolean {
  const before = text.slice(0, cursorPos);
  // Count unescaped $ delimiters (treat $$ as a single display toggle)
  let inInline = false;
  let inDisplay = false;
  let i = 0;
  while (i < before.length) {
    if (before[i] === '\\' && before[i + 1] === '$') {
      i += 2;
      continue;
    }
    if (before[i] === '$' && before[i + 1] === '$') {
      if (!inInline) inDisplay = !inDisplay;
      i += 2;
      continue;
    }
    if (before[i] === '$') {
      if (!inDisplay) inInline = !inInline;
    }
    i++;
  }
  return inInline || inDisplay;
}

/**
 * Shared manual MCQ creation & editing form with the rich LaTeX formatting toolbar
 * and live KaTeX / RTL preview for both Teacher and Admin Question Banks.
 */
export const ManualMcqForm: React.FC<ManualMcqFormProps> = ({
  questionText,
  setQuestionText,
  options,
  setOptions,
  correctIndex,
  setCorrectIndex,
  editingQuestion,
  onCancelEdit,
  onSubmit,
  radioGroupName,
  accent = 'indigo',
  submitLabel
}) => {
  const [activeField, setActiveField] = useState<FieldId>('question');
  const qRef = useRef<HTMLTextAreaElement | null>(null);
  const optRefs = useRef<Array<HTMLInputElement | null>>([null, null, null, null]);

  const getFieldMeta = (field: FieldId) => {
    if (field === 'question') {
      return {
        label: 'Question',
        value: questionText,
        el: qRef.current,
        update: setQuestionText
      };
    }
    const idx = Number(field.split('-')[1]) || 0;
    return {
      label: `Option ${OPTION_LETTERS[idx]}`,
      value: options[idx] ?? '',
      el: optRefs.current[idx],
      update: (next: string) => {
        const copy = [...options];
        copy[idx] = next;
        setOptions(copy);
      }
    };
  };

  const applyEdit = (nextValue: string, nextCursorStart: number, nextCursorEnd: number, el: HTMLTextAreaElement | HTMLInputElement | null, update: (v: string) => void) => {
    update(nextValue);
    requestAnimationFrame(() => {
      if (el) {
        el.focus();
        try {
          el.setSelectionRange(nextCursorStart, nextCursorEnd);
        } catch {
          // Ignore range errors on unsupported inputs
        }
      }
    });
  };

  const handleInsertSymbol = (item: LatexSymbolItem) => {
    const meta = getFieldMeta(activeField);
    const { value, el, update } = meta;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const selected = value.slice(start, end);
    const insideMath = isCursorInsideMath(value, start);

    let core = item.latex;
    let relCursor = core.length - (item.cursorBack ?? 0);

    if (selected && item.wrapSelection) {
      if (item.latex === '\\frac{a}{b}') {
        core = `\\frac{${selected}}{b}`;
        relCursor = core.length - 1;
      } else if (item.latex === 'x^{2}') {
        core = `${selected}^{2}`;
        relCursor = core.length - 1;
      } else if (item.latex === 'x_{n}') {
        core = `${selected}_{n}`;
        relCursor = core.length - 1;
      } else if (item.latex === '\\sqrt{x}') {
        core = `\\sqrt{${selected}}`;
        relCursor = core.length;
      } else if (item.latex === '\\sqrt[n]{x}') {
        core = `\\sqrt[n]{${selected}}`;
        relCursor = core.length;
      } else if (item.latex === '|x|') {
        core = `|${selected}|`;
        relCursor = core.length;
      } else if (item.latex === '\\left( x \\right)') {
        core = `\\left( ${selected} \\right)`;
        relCursor = core.length;
      } else if (item.latex === '\\vec{v}') {
        core = `\\vec{${selected}}`;
        relCursor = core.length;
      }
    }

    const wrapped = insideMath ? core : `$${core.trimEnd()}$`;
    const offsetInside = insideMath ? relCursor : 1 + Math.min(relCursor, core.trimEnd().length);
    const nextValue = value.slice(0, start) + wrapped + value.slice(end);
    const nextPos = start + offsetInside;
    applyEdit(nextValue, nextPos, nextPos, el, update);
  };

  const handleWrapMath = (displayMode: boolean) => {
    const meta = getFieldMeta(activeField);
    const { value, el, update } = meta;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const selected = value.slice(start, end);
    const delim = displayMode ? '$$' : '$';
    const body = selected || '';
    const wrapped = `${delim}${body}${delim}`;
    const nextValue = value.slice(0, start) + wrapped + value.slice(end);
    const nextStart = start + delim.length;
    const nextEnd = nextStart + body.length;
    applyEdit(nextValue, nextStart, nextEnd, el, update);
  };

  const hasPreviewContent =
    /\$|\\[\(\[a-zA-Z]+/.test(questionText) ||
    isRtlText(questionText) ||
    options.some((opt) => /\$|\\[\(\[a-zA-Z]+/.test(opt) || isRtlText(opt));

  const buttonClass =
    accent === 'slate'
      ? 'w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors'
      : 'w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors';

  return (
    <form onSubmit={onSubmit} className="space-y-3.5">
      {editingQuestion && (
        <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-xs text-amber-950">
          <span className="flex items-center gap-1.5 font-semibold min-w-0">
            <Pencil className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="truncate">Editing existing MCQ</span>
          </span>
          <button
            type="button"
            onClick={onCancelEdit}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 font-semibold shrink-0 transition-colors"
          >
            <X className="w-3 h-3" />
            <span>Cancel</span>
          </button>
        </div>
      )}

      <LatexToolbar
        activeFieldLabel={getFieldMeta(activeField).label}
        onInsertSymbol={handleInsertSymbol}
        onWrapMath={handleWrapMath}
      />

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="block text-xs font-semibold text-slate-700">
            Question Statement
          </label>
          <span className="text-[10px] font-mono text-slate-400">
            {questionText.length}/1000
          </span>
        </div>
        <textarea
          ref={qRef}
          rows={3}
          required
          maxLength={1000}
          dir="auto"
          placeholder="Type your MCQ question or click a Math symbol above (e.g. Solve $x^2 - 4 = 0$)..."
          value={questionText}
          onFocus={() => setActiveField('question')}
          onChange={(e) => setQuestionText(e.target.value)}
          className={`w-full p-2.5 text-sm rounded-lg border focus:ring-2 focus:ring-indigo-500 outline-none transition-colors ${
            activeField === 'question' ? 'border-indigo-400' : 'border-slate-300'
          }`}
        />
      </div>

      <div className="space-y-2">
        <label className="block text-xs font-semibold text-slate-700">
          Options (Select Correct Answer)
        </label>
        {OPTION_LETTERS.map((letter, idx) => {
          const fieldId = `opt-${idx}` as FieldId;
          const isSelectedCorrect = correctIndex === idx;
          return (
            <div key={letter} className="flex items-center gap-2">
              <input
                type="radio"
                name={radioGroupName}
                checked={isSelectedCorrect}
                onChange={() => setCorrectIndex(idx)}
                className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 shrink-0"
                title={`Mark Option ${letter} as correct`}
              />
              <span className="text-xs font-mono font-bold text-slate-500 w-4 shrink-0">
                {letter}
              </span>
              <input
                ref={(el) => {
                  optRefs.current[idx] = el;
                }}
                type="text"
                required
                maxLength={400}
                dir="auto"
                placeholder={`Option ${letter}`}
                value={options[idx] ?? ''}
                onFocus={() => setActiveField(fieldId)}
                onChange={(e) => {
                  const copy = [...options];
                  copy[idx] = e.target.value;
                  setOptions(copy);
                }}
                className={`flex-1 min-w-0 px-3 py-1.5 text-sm rounded-lg border outline-none focus:ring-2 focus:ring-indigo-500 transition-colors ${
                  isSelectedCorrect
                    ? 'border-emerald-500 bg-emerald-50/40'
                    : activeField === fieldId
                    ? 'border-indigo-400'
                    : 'border-slate-300'
                }`}
              />
            </div>
          );
        })}
      </div>

      {/* Live KaTeX & RTL Preview */}
      {hasPreviewContent && (
        <div className="p-3 rounded-lg border border-indigo-200 bg-indigo-50/40 space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-700">
            Live Preview
          </p>
          {questionText.trim() && (
            <p
              dir={isRtlText(questionText) ? 'rtl' : 'ltr'}
              className={`text-sm font-semibold text-slate-900 leading-relaxed ${
                isRtlText(questionText) ? 'text-right' : 'text-left'
              }`}
            >
              <MathText text={questionText} />
            </p>
          )}
          {options.some((o) => o.trim()) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
              {options.map((opt, idx) => {
                if (!opt.trim()) return null;
                const optIsRtl = isRtlText(opt);
                return (
                  <div
                    key={idx}
                    className={`px-2 py-1 rounded border flex items-start gap-1.5 ${
                      optIsRtl ? 'flex-row-reverse text-right' : 'text-left'
                    } ${
                      correctIndex === idx
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    <span dir="ltr" className="font-mono font-bold shrink-0">
                      {OPTION_LETTERS[idx]}:
                    </span>
                    <span dir={optIsRtl ? 'rtl' : 'auto'} className="min-w-0 flex-1 leading-relaxed">
                      <MathText text={opt} />
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <button type="submit" className={buttonClass}>
        {editingQuestion ? (
          <>
            <Save className="w-4 h-4" />
            <span>Update MCQ in Question Bank</span>
          </>
        ) : (
          <>
            <Plus className="w-4 h-4" />
            <span>{submitLabel || 'Save Question'}</span>
          </>
        )}
      </button>
    </form>
  );
};
