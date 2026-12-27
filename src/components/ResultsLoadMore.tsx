import React from 'react';

interface ResultsLoadMoreProps {
  loadedCount: number;
  hasMore: boolean;
  isLoading: boolean;
  onLoadMore: () => void;
}

/** Older results are loaded on request, because every loaded result counts against the daily limit. */
export const ResultsLoadMore: React.FC<ResultsLoadMoreProps> = ({
  loadedCount,
  hasMore,
  isLoading,
  onLoadMore
}) => {
  if (!hasMore) return null;
  return (
    <div className="p-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
      <span>
        Search, filters and charts use the newest {loadedCount} results. Pick a Test ID to see all
        results of one test. Export CSV always includes every result.
      </span>
      <button
        type="button"
        disabled={isLoading}
        onClick={onLoadMore}
        className="px-4 py-2 rounded-lg border border-slate-300 bg-white font-semibold text-slate-800 hover:bg-slate-50 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
      >
        {isLoading ? 'Loading...' : 'Load older results'}
      </button>
    </div>
  );
};
