import type { ExamResult } from '../types';

/**
 * Finished exams waiting for upload. Kept in localStorage so a lost connection,
 * a used-up daily database limit or a closed tab never loses a student's result.
 */
export interface PendingResult {
  /** Document id chosen before the first upload, so a repeated upload cannot create a copy. */
  id: string;
  result: ExamResult;
  /** The database refused it. Kept so the answers are not lost, but it is not a counted attempt. */
  isRefused?: boolean;
}

const getOutboxKey = (userUid: string) => `nims_pending_results_${userUid}`;

export function readPendingResults(userUid: string): PendingResult[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(getOutboxKey(userUid)) || '[]');
    return Array.isArray(parsed) ? parsed.filter((p) => p?.id && p?.result) : [];
  } catch {
    return [];
  }
}

function writePendingResults(userUid: string, items: PendingResult[]): void {
  try {
    if (items.length === 0) window.localStorage.removeItem(getOutboxKey(userUid));
    else window.localStorage.setItem(getOutboxKey(userUid), JSON.stringify(items));
  } catch (err) {
    console.error('Could not store the pending exam result on this device:', err);
  }
}

export function addPendingResult(userUid: string, item: PendingResult): void {
  const others = readPendingResults(userUid).filter((p) => p.id !== item.id);
  writePendingResults(userUid, [...others, item]);
}

export function removePendingResult(userUid: string, id: string): void {
  writePendingResults(
    userUid,
    readPendingResults(userUid).filter((p) => p.id !== id)
  );
}
