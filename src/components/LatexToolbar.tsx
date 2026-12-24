import React, { useState } from 'react';
import { Sigma } from 'lucide-react';

export interface LatexSymbolItem {
  label: string;
  title: string;
  latex: string;
  /** Offset from start of inserted latex (or inside unwrapped body) where cursor should land. */
  cursorBack?: number;
  /** When true and user has highlighted text, wraps selection inside the first {} pair. */
  wrapSelection?: boolean;
}

interface LatexCategory {
  id: string;
  label: string;
  items: LatexSymbolItem[];
}

const LATEX_CATEGORIES: LatexCategory[] = [
  {
    id: 'basic',
    label: 'Basic',
    items: [
      { label: 'a/b', title: 'Fraction', latex: '\\frac{a}{b}', cursorBack: 4, wrapSelection: true },
      { label: 'xⁿ', title: 'Superscript / Power', latex: 'x^{2}', cursorBack: 1, wrapSelection: true },
      { label: 'xₙ', title: 'Subscript', latex: 'x_{n}', cursorBack: 1, wrapSelection: true },
      { label: '√x', title: 'Square Root', latex: '\\sqrt{x}', cursorBack: 1, wrapSelection: true },
      { label: 'ⁿ√x', title: 'nth Root', latex: '\\sqrt[n]{x}', cursorBack: 1, wrapSelection: true },
      { label: '|x|', title: 'Absolute Value', latex: '|x|', cursorBack: 1, wrapSelection: true },
      { label: '±', title: 'Plus or Minus', latex: '\\pm ' },
      { label: '×', title: 'Multiply', latex: '\\times ' },
      { label: '÷', title: 'Divide', latex: '\\div ' },
      { label: '·', title: 'Dot Multiply', latex: '\\cdot ' },
      { label: '( )', title: 'Auto-sized Parentheses', latex: '\\left( x \\right)', cursorBack: 8, wrapSelection: true },
      { label: '°', title: 'Degree', latex: '^\\circ' }
    ]
  },
  {
    id: 'calculus',
    label: 'Calculus & Sets',
    items: [
      { label: '∫', title: 'Indefinite Integral', latex: '\\int ' },
      { label: '∫ₐᵇ', title: 'Definite Integral', latex: '\\int_{a}^{b} ', cursorBack: 6 },
      { label: '∑', title: 'Summation', latex: '\\sum_{i=1}^{n} ', cursorBack: 1 },
      { label: '∏', title: 'Product', latex: '\\prod_{i=1}^{n} ', cursorBack: 1 },
      { label: 'lim', title: 'Limit', latex: '\\lim_{x \\to 0} ', cursorBack: 2 },
      { label: 'd/dx', title: 'Derivative', latex: '\\frac{d}{dx} ' },
      { label: '∂', title: 'Partial Derivative', latex: '\\partial ' },
      { label: '∞', title: 'Infinity', latex: '\\infty ' },
      { label: '∈', title: 'Element Of', latex: '\\in ' },
      { label: '∉', title: 'Not Element Of', latex: '\\notin ' },
      { label: '⊂', title: 'Subset', latex: '\\subset ' },
      { label: '∪', title: 'Union', latex: '\\cup ' },
      { label: '∩', title: 'Intersection', latex: '\\cap ' },
      { label: '∅', title: 'Empty Set', latex: '\\emptyset ' }
    ]
  },
  {
    id: 'relations',
    label: 'Relations & Trig',
    items: [
      { label: '≤', title: 'Less or Equal', latex: '\\leq ' },
      { label: '≥', title: 'Greater or Equal', latex: '\\geq ' },
      { label: '≠', title: 'Not Equal', latex: '\\neq ' },
      { label: '≈', title: 'Approximately Equal', latex: '\\approx ' },
      { label: '≡', title: 'Identical / Congruent', latex: '\\equiv ' },
      { label: '∝', title: 'Proportional To', latex: '\\propto ' },
      { label: '→', title: 'Arrow Right', latex: '\\to ' },
      { label: '⇒', title: 'Implies', latex: '\\Rightarrow ' },
      { label: '⇔', title: 'If and Only If', latex: '\\Leftrightarrow ' },
      { label: 'sin', title: 'Sine', latex: '\\sin ' },
      { label: 'cos', title: 'Cosine', latex: '\\cos ' },
      { label: 'tan', title: 'Tangent', latex: '\\tan ' },
      { label: 'log', title: 'Logarithm', latex: '\\log ' },
      { label: 'ln', title: 'Natural Log', latex: '\\ln ' }
    ]
  },
  {
    id: 'greek',
    label: 'Greek & Geo',
    items: [
      { label: 'α', title: 'Alpha', latex: '\\alpha ' },
      { label: 'β', title: 'Beta', latex: '\\beta ' },
      { label: 'γ', title: 'Gamma', latex: '\\gamma ' },
      { label: 'δ', title: 'Delta (small)', latex: '\\delta ' },
      { label: 'Δ', title: 'Delta (capital)', latex: '\\Delta ' },
      { label: 'θ', title: 'Theta', latex: '\\theta ' },
      { label: 'λ', title: 'Lambda', latex: '\\lambda ' },
      { label: 'μ', title: 'Mu', latex: '\\mu ' },
      { label: 'π', title: 'Pi', latex: '\\pi ' },
      { label: 'σ', title: 'Sigma', latex: '\\sigma ' },
      { label: 'φ', title: 'Phi', latex: '\\phi ' },
      { label: 'ω', title: 'Omega (small)', latex: '\\omega ' },
      { label: 'Ω', title: 'Omega (capital)', latex: '\\Omega ' },
      { label: '∠', title: 'Angle', latex: '\\angle ' },
      { label: '⊥', title: 'Perpendicular', latex: '\\perp ' },
      { label: '∥', title: 'Parallel', latex: '\\parallel ' },
      { label: '△', title: 'Triangle', latex: '\\triangle ' },
      { label: 'vec', title: 'Vector', latex: '\\vec{v}', cursorBack: 1, wrapSelection: true }
    ]
  }
];

interface LatexToolbarProps {
  activeFieldLabel: string;
  onInsertSymbol: (item: LatexSymbolItem) => void;
  onWrapMath: (displayMode: boolean) => void;
}

/**
 * Compact, categorized LaTeX formatting toolbar for teachers composing or editing
 * math/science equations manually in the Question Bank.
 * Uses onMouseDown preventDefault so clicking a symbol preserves focus and cursor position.
 */
export const LatexToolbar: React.FC<LatexToolbarProps> = ({
  activeFieldLabel,
  onInsertSymbol,
  onWrapMath
}) => {
  const [activeCategory, setActiveCategory] = useState<string>('basic');
  const currentCategory =
    LATEX_CATEGORIES.find((cat) => cat.id === activeCategory) || LATEX_CATEGORIES[0];

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/90 overflow-hidden">
      {/* Header Row: Category Tabs + Target Field + Math Delimiter Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-2 py-1.5 border-b border-slate-200 bg-white">
        <div className="flex items-center gap-0.5 flex-wrap">
          <span
            className="inline-flex items-center gap-1 pr-1.5 mr-1 text-[11px] font-semibold text-indigo-700 border-r border-slate-200"
            title="LaTeX Math Toolbar"
          >
            <Sigma className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Math</span>
          </span>
          {LATEX_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setActiveCategory(cat.id)}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                activeCategory === cat.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onWrapMath(false)}
            title="Wrap selection in inline LaTeX ($...$)"
            className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition-colors"
          >
            $…$
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onWrapMath(true)}
            title="Wrap selection in display block LaTeX ($$...$$)"
            className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200 transition-colors"
          >
            $$…$$
          </button>
        </div>
      </div>

      {/* Symbol Grid */}
      <div className="p-2 flex flex-wrap gap-1">
        {currentCategory.items.map((item) => (
          <button
            key={`${currentCategory.id}-${item.label}`}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onInsertSymbol(item)}
            title={`${item.title} (${item.latex.trim()})`}
            className="min-w-[2rem] h-7 px-1.5 rounded border border-slate-200 bg-white hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-800 text-xs font-medium text-slate-800 transition-colors inline-flex items-center justify-center"
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Subtle Target Field Hint */}
      <div className="px-2.5 py-1 border-t border-slate-200/80 bg-slate-100/70 flex items-center justify-between text-[10px] text-slate-500">
        <span>
          Inserting into: <strong className="text-slate-700">{activeFieldLabel}</strong>
        </span>
        <span className="font-mono hidden sm:inline">auto-wraps in $…$</span>
      </div>
    </div>
  );
};
