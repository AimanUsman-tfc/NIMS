import React, { useMemo } from 'react';
import katex from 'katex';
import { isRtlText } from '../utils/urduVisualFix';

export { isRtlText };

interface MathTextProps {
  text: string;
  className?: string;
}

const MATH_TOKEN_REGEX = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)(?:\\.|[^$\\])+(?<!\s)\$)/g;

/**
 * Safely renders mixed Urdu/Arabic (strictly bidi-isolated RTL via <bdi dir="rtl">),
 * English, and LaTeX Math equations ($...$, $$...$$, \(...\), \[...\]) using KaTeX.
 * Plain text segments are always rendered as React text nodes (no raw HTML injection).
 */
export const MathText: React.FC<MathTextProps> = ({ text, className = '' }) => {
  const safeText = String(text ?? '');
  const hasMath = /\$|\\[\(\[]/.test(safeText);
  const isRtl = isRtlText(safeText);

  const renderedParts = useMemo(() => {
    if (!hasMath) return null;
    const parts: Array<{ type: 'text' | 'math'; content: string; display: boolean }> = [];
    let lastIndex = 0;
    MATH_TOKEN_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = MATH_TOKEN_REGEX.exec(safeText)) !== null) {
      if (match.index > lastIndex) {
        parts.push({
          type: 'text',
          content: safeText.slice(lastIndex, match.index),
          display: false
        });
      }
      const token = match[0];
      let expr = token;
      let display = false;
      if (token.startsWith('$$') && token.endsWith('$$')) {
        expr = token.slice(2, -2).trim();
        display = true;
      } else if (token.startsWith('\\[') && token.endsWith('\\]')) {
        expr = token.slice(2, -2).trim();
        display = true;
      } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
        expr = token.slice(2, -2).trim();
      } else if (token.startsWith('$') && token.endsWith('$')) {
        expr = token.slice(1, -1).trim();
      }

      // Skip obvious currency amounts like "$5 and $10"
      if (!display && /^\d+(?:[.,]\d+)?$/.test(expr) && token.startsWith('$')) {
        parts.push({ type: 'text', content: token, display: false });
      } else {
        try {
          const html = katex.renderToString(expr, {
            displayMode: display,
            throwOnError: false,
            strict: false,
            trust: false
          });
          parts.push({ type: 'math', content: html, display });
        } catch {
          parts.push({ type: 'text', content: token, display: false });
        }
      }

      lastIndex = match.index + token.length;
    }

    if (lastIndex < safeText.length) {
      parts.push({
        type: 'text',
        content: safeText.slice(lastIndex),
        display: false
      });
    }

    return parts;
  }, [safeText, hasMath]);

  if (!hasMath || !renderedParts) {
    return (
      <bdi dir={isRtl ? 'rtl' : 'auto'} className={`${isRtl ? 'font-urdu' : ''} ${className}`.trim()}>
        {safeText}
      </bdi>
    );
  }

  return (
    <bdi dir={isRtl ? 'rtl' : 'auto'} className={`${isRtl ? 'font-urdu' : ''} ${className}`.trim()}>
      {renderedParts.map((part, idx) =>
        part.type === 'math' ? (
          <bdi
            key={idx}
            dir="ltr"
            className={part.display ? 'block my-1 overflow-x-auto font-sans' : 'inline-block align-middle mx-0.5 font-sans'}
            dangerouslySetInnerHTML={{ __html: part.content }}
          />
        ) : (
          <React.Fragment key={idx}>{part.content}</React.Fragment>
        )
      )}
    </bdi>
  );
};
