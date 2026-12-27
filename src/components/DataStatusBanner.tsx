import React from 'react';
import { AlertTriangle, CloudUpload } from 'lucide-react';
import type { PendingResult } from '../utils/resultOutbox';

interface DataStatusBannerProps {
  loadProblem: string;
  pendingResults: PendingResult[];
}

/** Tells the user when data could not be loaded or a finished exam is not uploaded yet. */
export const DataStatusBanner: React.FC<DataStatusBannerProps> = ({
  loadProblem,
  pendingResults
}) => {
  const refused = pendingResults.filter((p) => p.isRefused);
  const hasWaiting = pendingResults.length > refused.length;
  if (!loadProblem && pendingResults.length === 0) return null;
  return (
    <div className="mb-4 space-y-2" role="status">
      {loadProblem && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{loadProblem}</span>
        </div>
      )}
      {refused.length > 0 && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            The database refused your result for {refused.map((p) => p.result.testId).join(', ')}, so
            your teacher cannot see it. Show this message to your teacher.
          </span>
        </div>
      )}
      {hasWaiting && (
        <div className="p-3.5 bg-indigo-50 border border-indigo-200 rounded-lg text-sm text-indigo-900 flex items-start gap-2">
          <CloudUpload className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            Your finished exam is saved on this device and not uploaded yet. It is sent automatically
            when the database answers. Use this same browser and do not clear its data.
          </span>
        </div>
      )}
    </div>
  );
};
