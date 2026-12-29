import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  DoorOpen,
  Download,
  Eye,
  FileText,
  GraduationCap,
  KeyRound,
  Pencil,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
  XCircle,
  Printer,
  CopyCheck,
  Check,
  Award,
  RotateCcw
} from 'lucide-react';
import { formatCount, formatTime, ParsedMcq } from '../utils/examHelpers';
import type { LoadedData } from '../hooks/usePortalData';
import { normalizeQuestionKey } from '../utils/pdfMcqParser';
import { computeIntegrityStatus, formatDateTimeWindow } from '../utils/antiCheat';
import { PdfMcqUploader } from './PdfMcqUploader';
import { AiPasteMcqPanel } from './AiPasteMcqPanel';
import { ManualMcqForm } from './ManualMcqForm';
import { MathText, isRtlText } from './MathText';
import { PrintPaperModal } from './PrintPaperModal';
import { ResultsAnalyticsPanel } from './ResultsAnalyticsPanel';
import { LiveExamMonitorPanel } from './LiveExamMonitorPanel';
import { ResultsLoadMore } from './ResultsLoadMore';
import { PassCertificateModal } from './PassCertificateModal';
import { StudentResultSheetModal } from './StudentResultSheetModal';
import { TargetClassesPicker } from './TargetClassesPicker';
import { EditTestRoomModal, type UpdateTestRoomPayload } from './EditTestRoomModal';
import type {
  ExamResult,
  ExamSession,
  LoggedInAdmin,
  Question,
  TeacherTab,
  TestRoom
} from '../types';

interface TeacherPortalProps {
  mode: 'teacherLogin' | 'teacherDashboard';
  loggedInTeacher: LoggedInAdmin | null;
  teacherLoginError: string;
  teacherIdentifierInput: string;
  setTeacherIdentifierInput: (val: string) => void;
  teacherPassInput: string;
  setTeacherPassInput: (val: string) => void;
  handleTeacherCredentialLogin: (e: React.FormEvent) => void;
  handleGoogleTeacherSignIn: () => void;
  isCloudTeacherSynced: boolean;
  existingFirebaseTeacherEmail: string;
  handleContinueExistingTeacherSession: () => void;
  onSwitchToAdminLogin: () => void;
  // Dashboard props
  teacherTab: TeacherTab;
  setTeacherTab: (tab: TeacherTab) => void;
  selectedSubmissionModal: ExamResult | null;
  setSelectedSubmissionModal: (sub: ExamResult | null) => void;
  scopedSubmissions: ExamResult[];
  filteredSubmissions: ExamResult[];
  scopedExamSessions: ExamSession[];
  isLoaded: LoadedData;
  hasMoreResults: boolean;
  isLoadingMoreResults: boolean;
  onLoadMoreResults: () => void;
  handleUnlockExamSession: (studentUid: string, studentLabel: string) => Promise<void>;
  handleResetStudentAttempt: (result: ExamResult) => Promise<boolean>;
  scopedTestRooms: TestRoom[];
  scopedQuestions: Question[];
  scopedTopics: string[];
  searchQuery: string;
  setSearchQuery: (val: string) => void;
  filterTestId: string;
  setFilterTestId: (val: string) => void;
  filterStatus: string;
  setFilterStatus: (val: string) => void;
  filterClass: string;
  setFilterClass: (val: string) => void;
  activeClassNames: string[];
  allRegisteredClassNames: string[];
  handleExportResultsCsv: () => void;
  // Room creation
  newRoomId: string;
  setNewRoomId: (val: string) => void;
  newRoomPass: string;
  setNewRoomPass: (val: string) => void;
  newRoomTopic: string;
  setNewRoomTopic: (val: string) => void;
  newRoomTopics: string[];
  setNewRoomTopics: (val: string[]) => void;
  newRoomQCount: number;
  setNewRoomQCount: (val: number) => void;
  newRoomDuration: number;
  setNewRoomDuration: (val: number) => void;
  newRoomPassPct: number;
  setNewRoomPassPct: (val: number) => void;
  newRoomSingleAttempt: boolean;
  setNewRoomSingleAttempt: (val: boolean) => void;
  newRoomStartsAt: string;
  setNewRoomStartsAt: (val: string) => void;
  newRoomEndsAt: string;
  setNewRoomEndsAt: (val: string) => void;
  newRoomTargetClasses: string;
  setNewRoomTargetClasses: (val: string) => void;
  newRoomHideFromList: boolean;
  setNewRoomHideFromList: (val: boolean) => void;
  newRoomAllowReview: boolean;
  setNewRoomAllowReview: (val: boolean) => void;
  handleCreateTestRoom: (e: React.FormEvent) => void;
  handleUpdateTestRoom: (roomId: string, payload: UpdateTestRoomPayload) => Promise<boolean>;
  handleDeleteTestRoom: (id: string) => void;
  handleShareTestRoom: (room: TestRoom) => void;
  // Question bank
  qEntryMode: 'ai' | 'pdf' | 'single';
  setQEntryMode: (mode: 'ai' | 'pdf' | 'single') => void;
  targetTopic: string;
  setTargetTopic: (val: string) => void;
  customTopicInput: string;
  setCustomTopicInput: (val: string) => void;
  aiPasteText: string;
  setAiPasteText: (val: string) => void;
  aiParsedPreview: ParsedMcq[];
  handleImportAiQuestions: (e: React.FormEvent) => void;
  handleImportParsedQuestions: (items: ParsedMcq[], sourceLabel?: string) => Promise<void>;
  newQText: string;
  setNewQText: (val: string) => void;
  newQOptions: string[];
  setNewQOptions: (val: string[]) => void;
  newQCorrect: number;
  setNewQCorrect: (val: number) => void;
  handleAddSingleQuestion: (e: React.FormEvent) => void;
  handleUpdateQuestion: (
    id: string,
    payload: { topic: string; question: string; options: string[]; correctIndex: number }
  ) => Promise<boolean>;
  handleDeleteQuestion: (id: string) => void;
  handleDeleteTopic: (topicName: string) => Promise<boolean>;
  handleRenameTopic: (oldTopic: string, newTopic: string) => Promise<boolean>;
  handleCleanupTopicDuplicates: (topicName: string) => Promise<number>;
}

export const TeacherPortal: React.FC<TeacherPortalProps> = (props) => {
  const {
    mode,
    loggedInTeacher,
    teacherLoginError,
    teacherIdentifierInput,
    setTeacherIdentifierInput,
    teacherPassInput,
    setTeacherPassInput,
    handleTeacherCredentialLogin,
    handleGoogleTeacherSignIn,
    isCloudTeacherSynced,
    existingFirebaseTeacherEmail,
    handleContinueExistingTeacherSession,
    onSwitchToAdminLogin,
    teacherTab,
    setTeacherTab,
    selectedSubmissionModal,
    setSelectedSubmissionModal,
    scopedSubmissions,
    filteredSubmissions,
    scopedExamSessions,
    isLoaded,
    hasMoreResults,
    isLoadingMoreResults,
    onLoadMoreResults,
    handleUnlockExamSession,
    handleResetStudentAttempt,
    scopedTestRooms,
    scopedQuestions,
    scopedTopics,
    searchQuery,
    setSearchQuery,
    filterTestId,
    setFilterTestId,
    filterStatus,
    setFilterStatus,
    filterClass,
    setFilterClass,
    activeClassNames,
    allRegisteredClassNames,
    handleExportResultsCsv,
    newRoomId,
    setNewRoomId,
    newRoomPass,
    setNewRoomPass,
    newRoomTopic,
    setNewRoomTopic,
    newRoomTopics,
    setNewRoomTopics,
    newRoomQCount,
    setNewRoomQCount,
    newRoomDuration,
    setNewRoomDuration,
    newRoomPassPct,
    setNewRoomPassPct,
    newRoomSingleAttempt,
    setNewRoomSingleAttempt,
    newRoomStartsAt,
    setNewRoomStartsAt,
    newRoomEndsAt,
    setNewRoomEndsAt,
    newRoomTargetClasses,
    setNewRoomTargetClasses,
    newRoomHideFromList,
    setNewRoomHideFromList,
    newRoomAllowReview,
    setNewRoomAllowReview,
    handleCreateTestRoom,
    handleUpdateTestRoom,
    handleDeleteTestRoom,
    handleShareTestRoom,
    qEntryMode,
    setQEntryMode,
    targetTopic,
    setTargetTopic,
    customTopicInput,
    setCustomTopicInput,
    aiPasteText,
    setAiPasteText,
    aiParsedPreview,
    handleImportAiQuestions,
    handleImportParsedQuestions,
    newQText,
    setNewQText,
    newQOptions,
    setNewQOptions,
    newQCorrect,
    setNewQCorrect,
    handleAddSingleQuestion,
    handleUpdateQuestion,
    handleDeleteQuestion,
    handleDeleteTopic,
    handleRenameTopic,
    handleCleanupTopicDuplicates
  } = props;

  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [confirmDeleteTopic, setConfirmDeleteTopic] = useState<string | null>(null);
  const [deletingTopic, setDeletingTopic] = useState<string | null>(null);
  const [questionSearchQuery, setQuestionSearchQuery] = useState('');
  const [renamingTopic, setRenamingTopic] = useState<string | null>(null);
  const [renameTopicValue, setRenameTopicValue] = useState('');
  const [savingRename, setSavingRename] = useState(false);
  const [confirmCleanDupTopic, setConfirmCleanDupTopic] = useState<string | null>(null);
  const [cleaningDupTopic, setCleaningDupTopic] = useState<string | null>(null);
  const [printPaperTopic, setPrintPaperTopic] = useState<string | null>(null);
  const [editingRoom, setEditingRoom] = useState<TestRoom | null>(null);
  const [certificateResult, setCertificateResult] = useState<ExamResult | null>(null);
  const [resultSheetResult, setResultSheetResult] = useState<ExamResult | null>(null);
  const [confirmResetResultId, setConfirmResetResultId] = useState<string | null>(null);
  const [resettingResultId, setResettingResultId] = useState<string | null>(null);

  const countTopicDuplicates = (topicQs: Question[]) => {
    const seen = new Set<string>();
    let dups = 0;
    for (const q of topicQs) {
      const stemKey = normalizeQuestionKey(q.question);
      const optsKey = (q.options || []).map((o) => normalizeQuestionKey(o)).join('|');
      const key = `${stemKey}::${optsKey}`;
      if (stemKey && seen.has(key)) dups += 1;
      else if (stemKey) seen.add(key);
    }
    return dups;
  };

  const toggleNewRoomTopic = (topic: string) => {
    if (newRoomTopics.includes(topic)) {
      if (newRoomTopics.length <= 1) return;
      const next = newRoomTopics.filter((t) => t !== topic);
      setNewRoomTopics(next);
      setNewRoomTopic(next[0] || '');
    } else {
      const next = [...newRoomTopics, topic];
      setNewRoomTopics(next);
      if (!newRoomTopic) setNewRoomTopic(topic);
    }
  };

  const handleStartEditQuestion = (q: Question) => {
    setEditingQuestion(q);
    setQEntryMode('single');
    setTargetTopic(q.topic || '');
    setCustomTopicInput('');
    setNewQText(q.question);
    setNewQOptions([...q.options]);
    setNewQCorrect(q.correctIndex);
  };

  const handleCancelEditQuestion = () => {
    setEditingQuestion(null);
    setNewQText('');
    setNewQOptions(['', '', '', '']);
    setNewQCorrect(0);
  };

  const handleManualFormSubmit = async (e: React.FormEvent) => {
    if (!editingQuestion) {
      handleAddSingleQuestion(e);
      return;
    }
    e.preventDefault();
    const chosenTopic = targetTopic === '__NEW__' ? customTopicInput.trim() : targetTopic;
    const ok = await handleUpdateQuestion(editingQuestion.id, {
      topic: chosenTopic,
      question: newQText,
      options: newQOptions,
      correctIndex: newQCorrect
    });
    if (ok) {
      handleCancelEditQuestion();
    }
  };

  if (mode === 'teacherLogin') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left Column: Teacher Portal Overview */}
        <div className="lg:col-span-7 space-y-8 pt-2">
          <div>
            <p className="text-xs font-semibold tracking-wider uppercase text-indigo-700 mb-3">
              NIMS Exam Portal · Faculty &amp; Instructor Workspace
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-[1.15] text-balance max-w-2xl">
              Dedicated teacher workspace for question banks, exam rooms, and class grading.
            </h2>
            <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
              Sign in with your instructor Google email or the credentials assigned by your Power Admin to manage your own subjects, launch password-protected test rooms, and export student scorecards.
            </p>
          </div>

          <div className="border-t border-slate-200 pt-6 grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1">
                <BookOpen className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>Private Question Bank</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Paste formatted MCQs directly or add questions individually under your own subject topics.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1">
                <DoorOpen className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>Class Test Rooms</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Configure room Test IDs, passwords, duration, passing criteria, and per-student question counts.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1">
                <Users className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>Scoped Class Results</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Inspect full student answer sheets, tab-switch proctoring alerts, and download CSV reports.
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: Teacher Login Card */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-xs">
          <div className="mb-6">
            <div className="mb-4">
              <img
                src="/assets/nims-logo.png"
                alt="NIMS Exam Portal Logo"
                className="h-14 w-auto object-contain"
              />
            </div>
            <h3 className="text-2xl font-bold text-slate-900">Teacher Sign In</h3>
            <p className="text-slate-500 text-sm mt-1">
              Sign in with any Gmail account from any PC or browser (auto-registers with Admin Console), or use Teacher Name &amp; Password.
            </p>
          </div>

          {teacherLoginError && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-lg flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{teacherLoginError}</span>
            </div>
          )}

          {existingFirebaseTeacherEmail && (
            <div className="mb-4 p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-emerald-900">Signed-in Google Account</p>
                <p className="text-xs text-emerald-700 truncate">{existingFirebaseTeacherEmail}</p>
              </div>
              <button
                type="button"
                onClick={handleContinueExistingTeacherSession}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                Open Workspace
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleTeacherSignIn}
            className="w-full mb-4 py-2.5 px-4 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm rounded-lg border border-slate-300 flex items-center justify-center gap-2 transition-colors"
          >
            <ShieldCheck className="w-4 h-4 text-indigo-600" />
            <span>Sign In with Gmail / Google</span>
          </button>

          <div className="relative flex py-1.5 items-center mb-4">
            <div className="grow border-t border-slate-200" />
            <span className="shrink mx-3 text-xs text-slate-400">or teacher credentials</span>
            <div className="grow border-t border-slate-200" />
          </div>

          <form onSubmit={handleTeacherCredentialLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Teacher Login Name
              </label>
              <div className="relative">
                <UserCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  required
                  placeholder="Enter teacher name"
                  value={teacherIdentifierInput}
                  onChange={(e) => setTeacherIdentifierInput(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  placeholder="Enter assigned password"
                  value={teacherPassInput}
                  onChange={(e) => setTeacherPassInput(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              <GraduationCap className="w-4 h-4" />
              <span>Sign In to Teacher Portal</span>
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-200 text-center space-y-2">
            <p className="text-xs text-slate-500">
              Teacher accounts are created and managed by the Power Admin.
            </p>
            <button
              type="button"
              onClick={onSwitchToAdminLogin}
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              Power Admin? Go to Admin Console
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'teacherDashboard' && loggedInTeacher) {
    return (
      <div className="space-y-6">
        {/* Answer Sheet Inspection Modal */}
        <AnimatePresence>
          {selectedSubmissionModal && (
            <motion.div
              key="teacher-submission-modal"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 6 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full max-h-[85vh] flex flex-col shadow-xl overflow-hidden"
              >
                <div className="p-5 bg-slate-900 text-white flex items-center justify-between">
                  <div>
                    <p className="text-xs text-indigo-300 font-semibold">
                      NIMS Exam Answer Sheet · {selectedSubmissionModal.testId}
                    </p>
                    <h3 className="text-lg font-bold mt-0.5">
                      {selectedSubmissionModal.studentName} ({selectedSubmissionModal.studentRollNo}
                      {selectedSubmissionModal.studentClass
                        ? ` · ${selectedSubmissionModal.studentClass}`
                        : ''}
                      )
                    </h3>
                    <p className="text-xs text-slate-300">{selectedSubmissionModal.studentEmail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedSubmissionModal(null)}
                    className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

              <div className="p-5 overflow-y-auto space-y-3 flex-1">
                <div className="grid grid-cols-3 gap-3 text-center bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
                  <div>
                    <span className="text-slate-500 block">Score</span>
                    <strong className="text-sm text-slate-900 font-mono tabular-nums">
                      {selectedSubmissionModal.correctAnswers}/{selectedSubmissionModal.totalQuestions}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Percentage</span>
                    <strong className="text-sm text-indigo-700 font-mono tabular-nums">
                      {selectedSubmissionModal.percentage}%
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Status</span>
                    <strong
                      className={`text-sm ${
                        selectedSubmissionModal.passed ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {selectedSubmissionModal.passed ? 'PASSED' : 'FAILED'}
                    </strong>
                  </div>
                </div>

                {/* Actions: Download PDF, Pass Certificate & Reset Attempt */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setResultSheetResult(selectedSubmissionModal)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download PDF Sheet</span>
                    </button>
                    {selectedSubmissionModal.passed && (
                      <button
                        type="button"
                        onClick={() => setCertificateResult(selectedSubmissionModal)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>View Pass Certificate</span>
                      </button>
                    )}
                  </div>
                  <div>
                    {selectedSubmissionModal.id &&
                      (confirmResetResultId === selectedSubmissionModal.id ? (
                        <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1">
                          <span className="text-[11px] font-semibold text-rose-900">
                            Allow retake?
                          </span>
                          <button
                            type="button"
                            disabled={resettingResultId === selectedSubmissionModal.id}
                            onClick={async () => {
                              if (!selectedSubmissionModal.id) return;
                              setResettingResultId(selectedSubmissionModal.id);
                              const ok = await handleResetStudentAttempt(selectedSubmissionModal);
                              setResettingResultId(null);
                              setConfirmResetResultId(null);
                              if (ok) setSelectedSubmissionModal(null);
                            }}
                            className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                          >
                            {resettingResultId === selectedSubmissionModal.id ? '...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmResetResultId(null)}
                            className="px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmResetResultId(selectedSubmissionModal.id || null)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset Attempt</span>
                        </button>
                      ))}
                  </div>
                </div>

                {/* Exam Integrity & Device Proctoring Report */}
                {(() => {
                  const status =
                    selectedSubmissionModal.integrityStatus ||
                    computeIntegrityStatus(
                      selectedSubmissionModal.tabWarnings || 0,
                      selectedSubmissionModal.minorEventsCount || 0,
                      selectedSubmissionModal.fastAnswersCount || 0
                    );
                  const badgeStyle =
                    status === 'Flagged'
                      ? 'bg-rose-50 border-rose-200 text-rose-900'
                      : status === 'Warning'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-900';

                  return (
                    <div className={`p-3.5 rounded-lg border text-xs space-y-2 ${badgeStyle}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          <span>Exam Integrity: {status}</span>
                        </span>
                        <span className="font-mono font-semibold tabular-nums">
                          Violations: {selectedSubmissionModal.tabWarnings || 0}/2
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] opacity-90">
                        {selectedSubmissionModal.deviceInfo && (
                          <span>Device: {selectedSubmissionModal.deviceInfo}</span>
                        )}
                        <span>Fast Answers (&lt;2s): {selectedSubmissionModal.fastAnswersCount || 0}</span>
                        <span>Mouse Leaves: {selectedSubmissionModal.minorEventsCount || 0}</span>
                      </div>
                      {selectedSubmissionModal.autoSubmittedReason &&
                        selectedSubmissionModal.autoSubmittedReason !== 'Completed' && (
                          <p className="text-[11px] font-semibold">
                            Note: {selectedSubmissionModal.autoSubmittedReason}
                          </p>
                        )}
                      {selectedSubmissionModal.violationLog &&
                        selectedSubmissionModal.violationLog.length > 0 && (
                          <div className="pt-1 border-t border-current/15 space-y-0.5 font-mono text-[11px]">
                            {selectedSubmissionModal.violationLog.map((entry, idx) => (
                              <div key={idx}>• {entry}</div>
                            ))}
                          </div>
                        )}
                    </div>
                  );
                })()}

                {selectedSubmissionModal.answerBreakdown &&
                selectedSubmissionModal.answerBreakdown.length > 0 ? (
                  selectedSubmissionModal.answerBreakdown.map((item, i) => {
                    const qRtl = isRtlText(item.question);
                    return (
                      <div
                        key={i}
                        dir={qRtl ? 'rtl' : 'ltr'}
                        className={`p-3.5 rounded-lg border text-sm ${
                          qRtl ? 'text-right' : 'text-left'
                        } ${
                          item.isCorrect
                            ? 'bg-emerald-50/50 border-emerald-200'
                            : 'bg-rose-50/50 border-rose-200'
                        }`}
                      >
                        <p className="font-semibold text-slate-900 mb-1.5 flex items-baseline gap-2">
                          <span dir="ltr" className="font-mono text-xs text-slate-500 shrink-0">
                            Q{i + 1}.
                          </span>
                          <span className="flex-1 min-w-0">
                            <MathText text={item.question} />
                          </span>
                        </p>
                        <p className="text-xs text-slate-700">
                          Student Answer:{' '}
                          <strong className={item.isCorrect ? 'text-emerald-700' : 'text-rose-700'}>
                            <MathText text={item.selectedOption} />
                          </strong>
                        </p>
                        {!item.isCorrect && (
                          <p className="text-xs text-emerald-800 mt-1">
                            Correct Answer:{' '}
                            <strong>
                              <MathText text={item.correctOption} />
                            </strong>
                          </p>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-slate-500 text-center py-6">
                    Detailed breakdown is stored for newly submitted exams.
                  </p>
                )}
              </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {!isCloudTeacherSynced && (
          <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-amber-950">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Local Browser Mode — Not Synced to Cloud</p>
                <p className="text-xs text-amber-900 mt-0.5">
                  You signed in with local teacher credentials. Connect your Teacher Google Account (linked by Power Admin) to save test rooms and questions to Firebase Cloud across all PCs.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleGoogleTeacherSignIn}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Connect Google Account
            </button>
          </div>
        )}

        {/* Top Dashboard Header & KPI Strip */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-200">
            <div>
              <p className="text-xs font-semibold text-slate-500 mb-1 flex items-center gap-1.5">
                <img
                  src="/assets/nims-logo.png"
                  alt="NIMS Logo"
                  className="h-4 w-auto object-contain shrink-0"
                />
                <span>
                  Teacher Portal · {loggedInTeacher.name}
                  {loggedInTeacher.email ? ` (${loggedInTeacher.email})` : ''}
                  {loggedInTeacher.department ? ` · ${loggedInTeacher.department}` : ''}
                  {' · '}
                  <span className={isCloudTeacherSynced ? 'text-emerald-700' : 'text-amber-700'}>
                    {isCloudTeacherSynced ? 'Cloud Synced (Firebase)' : 'Local Browser Mode'}
                  </span>
                </span>
              </p>
              <h2 className="text-2xl font-bold text-slate-900">Faculty Exam Workspace</h2>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setTeacherTab('results')}
                className={`relative px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  teacherTab === 'results'
                    ? 'text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {teacherTab === 'results' && (
                  <motion.span
                    layoutId="teacher-tab-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 35 }}
                    className="absolute inset-0 bg-white rounded-md shadow-xs"
                  />
                )}
                <Users className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">My Results ({formatCount(scopedSubmissions.length, isLoaded.results, hasMoreResults)})</span>
              </button>
              <button
                type="button"
                onClick={() => setTeacherTab('rooms')}
                className={`relative px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  teacherTab === 'rooms'
                    ? 'text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {teacherTab === 'rooms' && (
                  <motion.span
                    layoutId="teacher-tab-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 35 }}
                    className="absolute inset-0 bg-white rounded-md shadow-xs"
                  />
                )}
                <DoorOpen className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">My Test Rooms ({formatCount(scopedTestRooms.length, isLoaded.rooms)})</span>
              </button>
              <button
                type="button"
                onClick={() => setTeacherTab('questions')}
                className={`relative px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  teacherTab === 'questions'
                    ? 'text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {teacherTab === 'questions' && (
                  <motion.span
                    layoutId="teacher-tab-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 35 }}
                    className="absolute inset-0 bg-white rounded-md shadow-xs"
                  />
                )}
                <BookOpen className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">My Question Bank ({formatCount(scopedQuestions.length, isLoaded.questions)})</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 pt-5">
            <div>
              <span className="text-xs text-slate-500 block">My Test Rooms</span>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {formatCount(scopedTestRooms.length, isLoaded.rooms)}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">My Submissions</span>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {formatCount(scopedSubmissions.length, isLoaded.results, hasMoreResults)}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Passed Students</span>
              <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1">
                {formatCount(scopedSubmissions.filter((s) => s.passed).length, isLoaded.results, hasMoreResults)}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Failed Students</span>
              <p className="text-2xl font-bold text-rose-700 font-mono tabular-nums mt-1">
                {formatCount(scopedSubmissions.filter((s) => !s.passed).length, isLoaded.results, hasMoreResults)}
              </p>
            </div>
          </div>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={teacherTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            {/* TAB 1: MY RESULTS */}
            {teacherTab === 'results' && (
              <div className="space-y-5">
                <LiveExamMonitorPanel
                  sessions={scopedExamSessions}
                  onUnlockSession={handleUnlockExamSession}
                />
                <ResultsAnalyticsPanel submissions={scopedSubmissions} />
                <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap gap-3 flex-1">
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search Name, Roll No, Email..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>

                <select
                  value={filterTestId}
                  onChange={(e) => setFilterTestId(e.target.value)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white outline-none font-mono"
                >
                  <option value="ALL">All Test IDs</option>
                  {scopedTestRooms.map((r) => (
                    <option key={r.id} value={r.testId}>
                      {r.testId}
                    </option>
                  ))}
                </select>

                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white outline-none"
                >
                  <option value="ALL">All Status</option>
                  <option value="PASS">Passed Only</option>
                  <option value="FAIL">Failed Only</option>
                </select>

                <select
                  value={filterClass}
                  onChange={(e) => setFilterClass(e.target.value)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white outline-none"
                >
                  <option value="ALL">All Classes</option>
                  {Array.from(
                    new Set([
                      ...allRegisteredClassNames,
                      ...scopedSubmissions
                        .map((s) => (s.studentClass || '').trim())
                        .filter(Boolean)
                    ])
                  ).map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleExportResultsCsv}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>Export CSV</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-3 px-4">Student &amp; Roll No</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Test ID / Subject</th>
                    <th className="py-3 px-4 text-right">Score</th>
                    <th className="py-3 px-4 text-right">%</th>
                    <th className="py-3 px-4">Time &amp; Warnings</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Answer Sheet</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredSubmissions.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        {isLoaded.results ? 'No student exam submissions recorded for your rooms yet.' : 'Loading results...'}
                      </td>
                    </tr>
                  ) : (
                    filteredSubmissions.map((sub, i) => (
                      <tr key={sub.id || i} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{sub.studentName}</div>
                          <div className="text-xs font-mono text-indigo-700">
                            {sub.studentRollNo}
                            {sub.studentClass ? (
                              <span className="font-sans text-slate-500">
                                {' '}
                                · {sub.studentClass}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">{sub.studentEmail}</td>
                        <td className="py-3 px-4">
                          <span className="font-mono text-xs font-semibold text-slate-900">
                            {sub.testId || 'N/A'}
                          </span>
                          <div className="text-xs text-slate-500">{sub.topic}</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                          {sub.correctAnswers}/{sub.totalQuestions}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                          {sub.percentage}%
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono text-xs text-slate-700 tabular-nums">
                            {formatTime(sub.timeTakenSeconds)}
                          </div>
                          {(() => {
                            const status =
                              sub.integrityStatus ||
                              computeIntegrityStatus(
                                sub.tabWarnings || 0,
                                sub.minorEventsCount || 0,
                                sub.fastAnswersCount || 0
                              );
                            return (
                              <div
                                className={`text-xs font-semibold ${
                                  status === 'Flagged'
                                    ? 'text-rose-700'
                                    : status === 'Warning'
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                                }`}
                              >
                                {status}
                                {sub.tabWarnings > 0 ? ` (${sub.tabWarnings}/2)` : ''}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-bold ${
                              sub.passed ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {sub.passed ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5" />
                            )}
                            <span>{sub.passed ? 'PASSED' : 'FAILED'}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setResultSheetResult(sub)}
                              title="Download Result & Answer Breakdown PDF"
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedSubmissionModal(sub)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-md transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <ResultsLoadMore
              loadedCount={scopedSubmissions.length}
              hasMore={hasMoreResults}
              isLoading={isLoadingMoreResults}
              onLoadMore={onLoadMoreResults}
            />
          </div>
              </div>
        )}

        {/* TAB 2: MY TEST ROOMS */}
        {teacherTab === 'rooms' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 shadow-xs h-fit">
              <h3 className="text-lg font-bold text-slate-900 mb-1">Create Class Test Room</h3>
              <p className="text-xs text-slate-500 mb-4">
                Share Test ID &amp; Password with your class. Students receive a 1-hour lock after attempting.
              </p>

              <form onSubmit={handleCreateTestRoom} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Test ID
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="BSIT-CN-01"
                      value={newRoomId}
                      onChange={(e) => setNewRoomId(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono uppercase outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Test Password
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Room password"
                      value={newRoomPass}
                      onChange={(e) => setNewRoomPass(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Subject / Topic
                  </label>
                  {scopedTopics.length === 0 ? (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                      Add questions in{' '}
                      <button
                        type="button"
                        onClick={() => setTeacherTab('questions')}
                        className="font-bold underline text-indigo-700"
                      >
                        My Question Bank
                      </button>{' '}
                      first.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1.5 p-2.5 border border-slate-200 rounded-lg bg-slate-50 max-h-36 overflow-y-auto">
                        {scopedTopics.map((t) => {
                          const active = newRoomTopics.includes(t);
                          const cnt = scopedQuestions.filter((q) => q.topic === t).length;
                          return (
                            <button
                              key={t}
                              type="button"
                              onClick={() => toggleNewRoomTopic(t)}
                              className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                                active
                                  ? 'bg-indigo-600 text-white border-indigo-600'
                                  : 'bg-white text-slate-700 border-slate-300 hover:border-indigo-400'
                              }`}
                            >
                              {t} ({cnt})
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Select 1 topic or multiple topics for a Combined Test ({newRoomTopics.length} selected).
                      </p>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Questions
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      required
                      value={newRoomQCount}
                      onChange={(e) => setNewRoomQCount(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Minutes
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="180"
                      required
                      value={newRoomDuration}
                      onChange={(e) => setNewRoomDuration(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Pass %
                    </label>
                    <input
                      type="number"
                      min="10"
                      max="100"
                      required
                      value={newRoomPassPct}
                      onChange={(e) => setNewRoomPassPct(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono outline-none"
                    />
                  </div>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                  <p className="text-[11px] font-semibold text-slate-700 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Security &amp; Schedule Controls (2-Violation Auto-Submit Active)</span>
                  </p>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newRoomSingleAttempt}
                      onChange={(e) => setNewRoomSingleAttempt(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Single attempt only (disable 1-hour retake)</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Opens At (optional)
                      </label>
                      <input
                        type="datetime-local"
                        value={newRoomStartsAt}
                        onChange={(e) => setNewRoomStartsAt(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Closes At (optional)
                      </label>
                      <input
                        type="datetime-local"
                        value={newRoomEndsAt}
                        onChange={(e) => setNewRoomEndsAt(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>
                  <TargetClassesPicker
                    value={newRoomTargetClasses}
                    onChange={setNewRoomTargetClasses}
                    availableClasses={activeClassNames}
                  />
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newRoomHideFromList}
                      onChange={(e) => setNewRoomHideFromList(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Hide from student list (join by Test ID or share link only)</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newRoomAllowReview}
                      onChange={(e) => setNewRoomAllowReview(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Allow students to review correct answers after submit</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={scopedTopics.length === 0}
                  className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Launch Test Room</span>
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200">
                <h3 className="text-lg font-bold text-slate-900">
                  My Active Test Rooms ({scopedTestRooms.length})
                </h3>
              </div>

              {scopedTestRooms.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-sm">
                  No Test Rooms created yet. Add questions to your Question Bank and launch a room on the left.
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {scopedTestRooms.map((room) => (
                    <div
                      key={room.id}
                      className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-sm text-indigo-700">
                            {room.testId}
                          </span>
                          <span className="text-xs font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                            Pass: {room.testPassword}
                          </span>
                          <span className="text-sm font-semibold text-slate-900">
                            · {room.topic}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">
                          {room.questionsPerStudent} Qs per student · {room.durationMinutes} min · Pass{' '}
                          {room.passingPercentage}%
                          {room.singleAttemptOnly ? ' · 1 Attempt Only' : ''}
                          {room.startsAt || room.endsAt
                            ? ` · ${formatDateTimeWindow(room.startsAt, room.endsAt)}`
                            : ''}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                            {room.targetClasses?.length
                              ? `Class: ${room.targetClasses.join(', ')}`
                              : 'All Classes'}
                          </span>
                          {room.hideFromList && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-700">
                              Hidden (Link Only)
                            </span>
                          )}
                          {Array.isArray(room.topics) && room.topics.length > 1 && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-sky-50 text-sky-700">
                              Combined ({room.topics.length} topics)
                            </span>
                          )}
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                              room.allowAnswerReview === false
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {room.allowAnswerReview === false ? 'Review Off' : 'Review On'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 self-start sm:self-center">
                        <button
                          type="button"
                          onClick={() => setEditingRoom(room)}
                          className="p-2 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                          title="Edit Test Room"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleShareTestRoom(room)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                          title="Copy Test ID & Password for Students"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>Share</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTestRoom(room.id)}
                          className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          title="Delete Room"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: MY QUESTION BANK */}
        {teacherTab === 'questions' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 shadow-xs h-fit space-y-5">
              <div className="flex p-1 bg-slate-100 rounded-lg gap-0.5">
                <button
                  type="button"
                  onClick={() => setQEntryMode('ai')}
                  className={`flex-1 py-2 px-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
                    qEntryMode === 'ai'
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>AI Paste</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQEntryMode('pdf')}
                  className={`flex-1 py-2 px-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
                    qEntryMode === 'pdf'
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>PDF Upload</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQEntryMode('single')}
                  className={`flex-1 py-2 px-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
                    qEntryMode === 'single'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>Single MCQ</span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Target Subject / Topic
                </label>
                <select
                  value={targetTopic}
                  onChange={(e) => setTargetTopic(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white outline-none mb-2"
                >
                  {scopedTopics.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                  <option value="__NEW__">+ Create New Topic...</option>
                </select>
                {targetTopic === '__NEW__' && (
                  <input
                    type="text"
                    placeholder="Enter new topic (e.g. Web Engineering)"
                    value={customTopicInput}
                    onChange={(e) => setCustomTopicInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-indigo-300 bg-indigo-50/40 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                )}
              </div>

              {qEntryMode === 'ai' ? (
                <AiPasteMcqPanel
                  value={aiPasteText}
                  onChange={setAiPasteText}
                  hasTopic={Boolean(targetTopic === '__NEW__' ? customTopicInput.trim() : targetTopic)}
                  existingQuestions={scopedQuestions
                    .filter((q) => {
                      const chosen = (targetTopic === '__NEW__' ? customTopicInput.trim() : targetTopic).toLowerCase();
                      return chosen && (q.topic || '').trim().toLowerCase() === chosen;
                    })
                    .map((q) => q.question)}
                  onImportQuestions={(items) => handleImportParsedQuestions(items, 'AI Paste MCQs')}
                />
              ) : qEntryMode === 'pdf' ? (
                <PdfMcqUploader
                  hasTopic={Boolean(targetTopic === '__NEW__' ? customTopicInput.trim() : targetTopic)}
                  existingQuestions={scopedQuestions
                    .filter((q) => {
                      const chosen = (targetTopic === '__NEW__' ? customTopicInput.trim() : targetTopic).toLowerCase();
                      return chosen && (q.topic || '').trim().toLowerCase() === chosen;
                    })
                    .map((q) => q.question)}
                  onImportQuestions={(items) => handleImportParsedQuestions(items, 'PDF MCQs')}
                />
              ) : (
                <ManualMcqForm
                  questionText={newQText}
                  setQuestionText={setNewQText}
                  options={newQOptions}
                  setOptions={setNewQOptions}
                  correctIndex={newQCorrect}
                  setCorrectIndex={setNewQCorrect}
                  editingQuestion={editingQuestion}
                  onCancelEdit={handleCancelEditQuestion}
                  onSubmit={handleManualFormSubmit}
                  radioGroupName="correctOptTeacher"
                  accent="slate"
                  submitLabel="Save MCQ to Question Bank"
                />
              )}
            </div>

            <div className="lg:col-span-7 space-y-4">
              {scopedTopics.length > 0 && (
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={questionSearchQuery}
                    onChange={(e) => setQuestionSearchQuery(e.target.value)}
                    placeholder="Search topics, questions, or options..."
                    className="w-full pl-9 pr-9 py-2 text-sm bg-white rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none shadow-xs"
                  />
                  {questionSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setQuestionSearchQuery('')}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label="Clear search"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}

              {scopedTopics.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-400">
                  Your Question Bank is empty. Create a topic and add or paste MCQs on the left.
                </div>
              ) : (
                scopedTopics.map((topicName) => {
                  const allTopicQs = scopedQuestions.filter((q) => q.topic === topicName);
                  const searchTerm = questionSearchQuery.trim().toLowerCase();
                  const topicQs = searchTerm
                    ? allTopicQs.filter(
                        (q) =>
                          topicName.toLowerCase().includes(searchTerm) ||
                          (q.question || '').toLowerCase().includes(searchTerm) ||
                          (q.options || []).some((o) => (o || '').toLowerCase().includes(searchTerm))
                      )
                    : allTopicQs;
                  if (searchTerm && topicQs.length === 0) return null;
                  const dupCount = countTopicDuplicates(allTopicQs);

                  return (
                    <div
                      key={topicName}
                      className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-200">
                        {renamingTopic === topicName ? (
                          <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                            <input
                              type="text"
                              value={renameTopicValue}
                              onChange={(e) => setRenameTopicValue(e.target.value)}
                              className="flex-1 px-2.5 py-1 text-sm font-semibold border border-indigo-300 rounded-md focus:ring-2 focus:ring-indigo-500 outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              disabled={savingRename}
                              onClick={async () => {
                                setSavingRename(true);
                                const ok = await handleRenameTopic(topicName, renameTopicValue);
                                setSavingRename(false);
                                if (ok) {
                                  setRenamingTopic(null);
                                  setRenameTopicValue('');
                                }
                              }}
                              className="px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{savingRename ? '...' : 'Save'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingTopic(null);
                                setRenameTopicValue('');
                              }}
                              className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <h4 className="font-bold text-slate-900 flex items-center gap-2 min-w-0">
                            <BookOpen className="w-4 h-4 text-indigo-600 shrink-0" />
                            <span className="truncate">{topicName}</span>
                          </h4>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <span className="text-xs font-mono tabular-nums text-slate-500 mr-1">
                            {topicQs.length} MCQs
                          </span>

                          <button
                            type="button"
                            onClick={() => setPrintPaperTopic(topicName)}
                            title="Print Exam Paper & Answer Key"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Print</span>
                          </button>

                          {renamingTopic !== topicName && (
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingTopic(topicName);
                                setRenameTopicValue(topicName);
                              }}
                              title="Rename Topic"
                              className="p-1.5 rounded-md text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {dupCount > 0 &&
                            (confirmCleanDupTopic === topicName ? (
                              <div className="flex items-center gap-1 bg-amber-50 border border-amber-200 rounded-md px-2 py-1">
                                <span className="text-[11px] font-semibold text-amber-800 whitespace-nowrap">
                                  Remove {dupCount} dup?
                                </span>
                                <button
                                  type="button"
                                  disabled={cleaningDupTopic === topicName}
                                  onClick={async () => {
                                    setCleaningDupTopic(topicName);
                                    await handleCleanupTopicDuplicates(topicName);
                                    setCleaningDupTopic(null);
                                    setConfirmCleanDupTopic(null);
                                  }}
                                  className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  {cleaningDupTopic === topicName ? '...' : 'Clean'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmCleanDupTopic(null)}
                                  className="px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmCleanDupTopic(topicName)}
                                title={`Remove ${dupCount} duplicate MCQ(s)`}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors cursor-pointer"
                              >
                                <CopyCheck className="w-3.5 h-3.5" />
                                <span>{dupCount}</span>
                              </button>
                            ))}

                          {confirmDeleteTopic === topicName ? (
                            <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-md px-2 py-1">
                              <span className="text-[11px] font-semibold text-rose-800 whitespace-nowrap">
                                Delete all {allTopicQs.length}?
                              </span>
                              <button
                                type="button"
                                disabled={deletingTopic === topicName}
                                onClick={async () => {
                                  setDeletingTopic(topicName);
                                  const ok = await handleDeleteTopic(topicName);
                                  setDeletingTopic(null);
                                  setConfirmDeleteTopic(null);
                                  if (ok && editingQuestion?.topic === topicName) {
                                    handleCancelEditQuestion();
                                  }
                                }}
                                className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                              >
                                {deletingTopic === topicName ? 'Deleting...' : 'Delete'}
                              </button>
                              <button
                                type="button"
                                disabled={deletingTopic === topicName}
                                onClick={() => setConfirmDeleteTopic(null)}
                                className="px-2 py-0.5 rounded bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-[11px] font-semibold transition-colors cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTopic(topicName)}
                              title={`Delete entire topic "${topicName}"`}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Delete Topic</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto pr-1">
                        {topicQs.map((q, idx) => (
                          <div
                            key={q.id}
                            className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                          >
                            <div className="text-sm min-w-0 flex-1">
                              <p
                                dir={isRtlText(q.question) ? 'rtl' : 'ltr'}
                                className={`font-semibold text-slate-900 mb-1.5 leading-relaxed ${
                                  isRtlText(q.question) ? 'text-right' : 'text-left'
                                }`}
                              >
                                <span
                                  dir="ltr"
                                  className={`inline-block font-mono ${isRtlText(q.question) ? 'ml-1.5' : 'mr-1'}`}
                                >
                                  {idx + 1}.
                                </span>
                                <MathText text={q.question} />
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs">
                                {q.options.map((opt, oIdx) => {
                                  const optIsRtl = isRtlText(opt);
                                  return (
                                    <span
                                      key={oIdx}
                                      className={`px-2 py-1 rounded flex items-start gap-1.5 ${
                                        optIsRtl ? 'flex-row-reverse text-right' : 'text-left'
                                      } ${
                                        oIdx === q.correctIndex
                                          ? 'bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200'
                                          : 'text-slate-600'
                                      }`}
                                    >
                                      <span dir="ltr" className="font-mono font-semibold shrink-0">
                                        {['A', 'B', 'C', 'D'][oIdx]}:
                                      </span>
                                      <span dir={optIsRtl ? 'rtl' : 'auto'} className="min-w-0 flex-1">
                                        <MathText text={opt} />
                                      </span>
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleStartEditQuestion(q)}
                                title="Edit Question / Equation"
                                className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteQuestion(q.id)}
                                title="Delete Question"
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
          </motion.div>
        </AnimatePresence>

        {printPaperTopic && (
          <PrintPaperModal
            topicName={printPaperTopic}
            questions={scopedQuestions.filter((q) => q.topic === printPaperTopic)}
            onClose={() => setPrintPaperTopic(null)}
          />
        )}

        {editingRoom && (
          <EditTestRoomModal
            room={editingRoom}
            availableTopics={scopedTopics}
            availableClasses={activeClassNames}
            onClose={() => setEditingRoom(null)}
            onSave={handleUpdateTestRoom}
          />
        )}

        {certificateResult && (
          <PassCertificateModal
            result={certificateResult}
            onClose={() => setCertificateResult(null)}
          />
        )}

        {resultSheetResult && (
          <StudentResultSheetModal
            result={resultSheetResult}
            onClose={() => setResultSheetResult(null)}
          />
        )}
      </div>
    );
  }

  return null;
};
