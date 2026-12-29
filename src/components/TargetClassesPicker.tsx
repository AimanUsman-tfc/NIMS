import React from 'react';
import { Check } from 'lucide-react';
import { normalizeClassTag, parseTargetClassesInput } from '../utils/antiCheat';

interface TargetClassesPickerProps {
  value: string;
  onChange: (nextValue: string) => void;
  availableClasses: string[];
  label?: string;
}

export const TargetClassesPicker: React.FC<TargetClassesPickerProps> = ({
  value,
  onChange,
  availableClasses,
  label = 'Target Class(es) (leave unselected = All Classes)'
}) => {
  const selected = parseTargetClassesInput(value);
  const selectedKeys = new Set(selected.map((c) => normalizeClassTag(c)));

  const mergedOptions: string[] = [];
  const seenKeys = new Set<string>();
  for (const name of [...availableClasses, ...selected]) {
    const clean = name.trim();
    if (!clean) continue;
    const key = normalizeClassTag(clean);
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      mergedOptions.push(clean);
    }
  }

  const toggleClass = (cls: string) => {
    const key = normalizeClassTag(cls);
    const next = selectedKeys.has(key)
      ? selected.filter((item) => normalizeClassTag(item) !== key)
      : [...selected, cls];
    onChange(next.join(', '));
  };

  if (mergedOptions.length === 0) {
    return (
      <div>
        <label className="block text-[11px] font-medium text-slate-600 mb-1">
          Target Class(es) (comma-separated, blank = All Classes)
        </label>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="e.g. INTER-I, INTER-II"
          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="block text-[11px] font-medium text-slate-600">{label}</span>
        {selected.length > 0 && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer"
          >
            All Classes (Clear)
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5 p-2 rounded-lg border border-slate-200 bg-slate-50 max-h-32 overflow-y-auto">
        {mergedOptions.map((cls) => {
          const isSelected = selectedKeys.has(normalizeClassTag(cls));
          return (
            <button
              key={cls}
              type="button"
              onClick={() => toggleClass(cls)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-700 border-slate-300 hover:border-indigo-400'
              }`}
            >
              {isSelected && <Check className="w-3 h-3" />}
              <span>{cls}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
