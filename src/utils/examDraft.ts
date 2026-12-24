import type { ShuffledQuestion, TestRoom } from '../types';

export interface ExamDraftState {
  version: 1;
  userUid: string;
  studentEmail: string;
  studentName: string;
  studentRollNo: string;
  studentClass: string;
  activeRoom: TestRoom;
  testQuestions: ShuffledQuestion[];
  userAnswers: number[];
  selectedOptionIdx: number | null;
  currentQuestionIdx: number;
  perQuestionSeconds: number;
  testStartTime: number;
  examEndsAt: number;
  tabWarnings: number;
  violationLog: string[];
  minorEventsCount: number;
  fastAnswersCount: number;
  sessionId: string;
  savedAt: number;
}

function getDraftKey(userUid: string): string {
  return `nims_exam_draft_${userUid || 'guest'}`;
}

export function saveExamDraft(draft: ExamDraftState): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(getDraftKey(draft.userUid), JSON.stringify(draft));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function loadExamDraft(userUid: string): ExamDraftState | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(getDraftKey(userUid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ExamDraftState;
    if (
      !parsed ||
      parsed.version !== 1 ||
      !parsed.activeRoom ||
      !Array.isArray(parsed.testQuestions) ||
      parsed.testQuestions.length === 0
    ) {
      return null;
    }
    // Automatically discard expired drafts
    if (!parsed.examEndsAt || parsed.examEndsAt <= Date.now()) {
      clearExamDraft(userUid);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearExamDraft(userUid: string): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(getDraftKey(userUid));
  } catch {
    // Ignore storage errors
  }
}
