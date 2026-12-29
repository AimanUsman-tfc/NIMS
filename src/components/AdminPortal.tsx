import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Plus,
  Upload,
  Download,
  Trash2,
  Users,
  BookOpen,
  Lock,
  Search,
  Share2,
  Sparkles,
  KeyRound,
  RefreshCw,
  DoorOpen,
  Eye,
  Mail,
  UserCheck,
  X,
  Crown,
  UserPlus,
  UserX,
  Key,
  GraduationCap,
  Pencil,
  FileText,
  Printer,
  CopyCheck,
  Check,
  Award,
  RotateCcw,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { formatCount, formatTime, normalizeRollNo, ParsedMcq } from '../utils/examHelpers';
import type { LoadedData } from '../hooks/usePortalData';
import { normalizeQuestionKey } from '../utils/pdfMcqParser';
import {
  computeIntegrityStatus,
  formatDateTimeWindow,
  normalizeClassTag
} from '../utils/antiCheat';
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
import { AdminClassesManager } from './AdminClassesManager';
import { TargetClassesPicker } from './TargetClassesPicker';
import {
  AdminTeacherQuestionOverview,
  formatShortDate,
  resolveOwnerCanonicalKey,
  type ActivityDateRange
} from './AdminTeacherQuestionOverview';
import { EditTestRoomModal, type UpdateTestRoomPayload } from './EditTestRoomModal';
import type {
  AdminTab,
  ClassProgramItem,
  ExamResult,
  ExamSession,
  FacultyAdmin,
  LoggedInAdmin,
  PowerAdminConfig,
  Question,
  StudentProfile,
  TestRoom
} from '../types';

interface AdminPortalProps {
  mode: 'adminLogin' | 'adminDashboard';
  isAdminConfigLoaded: boolean;
  powerAdminConfig: PowerAdminConfig | null;
  loggedInAdmin: LoggedInAdmin | null;
  adminLoginError: string;
  setAdminLoginError: (val: string) => void;
  showPowerResetView: boolean;
  setShowPowerResetView: (val: boolean) => void;
  initPowerName: string;
  setInitPowerName: (val: string) => void;
  initPowerEmail: string;
  setInitPowerEmail: (val: string) => void;
  initPowerPass: string;
  setInitPowerPass: (val: string) => void;
  initPowerRecoveryKey: string;
  setInitPowerRecoveryKey: (val: string) => void;
  handleInitializePowerAdmin: (e: React.FormEvent) => void;
  resetPowerEmailInput: string;
  setResetPowerEmailInput: (val: string) => void;
  resetPowerKeyInput: string;
  setResetPowerKeyInput: (val: string) => void;
  resetPowerNewPassInput: string;
  setResetPowerNewPassInput: (val: string) => void;
  resetPowerNewKeyInput: string;
  setResetPowerNewKeyInput: (val: string) => void;
  handleResetPowerAdminViaRecovery: (e: React.FormEvent) => void;
  adminIdentifierInput: string;
  setAdminIdentifierInput: (val: string) => void;
  adminPassInput: string;
  setAdminPassInput: (val: string) => void;
  handleUnifiedAdminLogin: (e: React.FormEvent) => void;
  handleGoogleAdminSignIn: () => void;
  isCloudAdminSynced: boolean;
  existingFirebaseAdminEmail: string;
  handleContinueExistingAdminSession: () => void;
  onSwitchToTeacherLogin: () => void;
  // Dashboard props
  adminTab: AdminTab;
  setAdminTab: (tab: AdminTab) => void;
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
  filteredTestRooms: TestRoom[];
  scopedQuestions: Question[];
  scopedTopics: string[];
  facultyAdmins: FacultyAdmin[];
  getFacultyKey: (faculty: FacultyAdmin) => string;
  searchQuery: string;
  setSearchQuery: (val: string) => void;
  filterTestId: string;
  setFilterTestId: (val: string) => void;
  filterStatus: string;
  setFilterStatus: (val: string) => void;
  filterClass: string;
  setFilterClass: (val: string) => void;
  filterInstructorKey: string;
  setFilterInstructorKey: (val: string) => void;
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
  // Power admin management
  newSubName: string;
  setNewSubName: (val: string) => void;
  newSubEmail: string;
  setNewSubEmail: (val: string) => void;
  newSubPass: string;
  setNewSubPass: (val: string) => void;
  newSubDept: string;
  setNewSubDept: (val: string) => void;
  handleCreateFacultyAdmin: (e: React.FormEvent) => void;
  resetSubId: string | null;
  setResetSubId: (val: string | null) => void;
  resetSubNewPass: string;
  setResetSubNewPass: (val: string) => void;
  handleResetFacultyPassword: (faculty: FacultyAdmin) => void;
  handleToggleFacultyStatus: (faculty: FacultyAdmin) => void;
  handleDeleteFacultyAdmin: (id: string) => void;
  powerNewPassInput: string;
  setPowerNewPassInput: (val: string) => void;
  powerNewRecoveryKeyInput: string;
  setPowerNewRecoveryKeyInput: (val: string) => void;
  handleChangePowerAdminPassword: (e: React.FormEvent) => void;
  // Power admin: student account management
  studentDirectoryList: StudentProfile[];
  editingStudentProfile: StudentProfile | null;
  stuNameInput: string;
  setStuNameInput: (val: string) => void;
  stuClassInput: string;
  setStuClassInput: (val: string) => void;
  stuRollNoInput: string;
  setStuRollNoInput: (val: string) => void;
  stuIdInput: string;
  setStuIdInput: (val: string) => void;
  stuEmailInput: string;
  setStuEmailInput: (val: string) => void;
  stuPassInput: string;
  setStuPassInput: (val: string) => void;
  stuStatusInput: 'active' | 'suspended';
  setStuStatusInput: (val: 'active' | 'suspended') => void;
  studentSearchQuery: string;
  setStudentSearchQuery: (val: string) => void;
  confirmDeleteStudentId: string | null;
  setConfirmDeleteStudentId: (val: string | null) => void;
  handleEditStudentClick: (student: StudentProfile) => void;
  handleCancelEditStudent: () => void;
  handleSaveStudentAccount: (e: React.FormEvent) => void;
  handleToggleStudentStatus: (student: StudentProfile) => void;
  handleDeleteStudentAccount: (student: StudentProfile) => void;
  syncingStudentResultsKey: string | null;
  handleSyncStudentPastResults: (student: StudentProfile) => void;
  syncingAllStudentResults: boolean;
  handleSyncAllStudentResults: () => void;
  classPrograms: ClassProgramItem[];
  activeClassNames: string[];
  allRegisteredClassNames: string[];
  isSavingClasses: boolean;
  isRenamingClassSync: boolean;
  studentClassFilter: string;
  setStudentClassFilter: (val: string) => void;
  handleAddClassProgram: (name: string) => Promise<boolean>;
  handleToggleClassActive: (id: string) => Promise<void>;
  handleDeleteClassProgram: (id: string) => Promise<void>;
  handleImportExistingClasses: () => Promise<void>;
  handleRenameClassAndSync: (item: ClassProgramItem, newName: string) => Promise<boolean>;
}

export const AdminPortal: React.FC<AdminPortalProps> = (props) => {
  const {
    mode,
    isAdminConfigLoaded,
    powerAdminConfig,
    loggedInAdmin,
    adminLoginError,
    setAdminLoginError,
    showPowerResetView,
    setShowPowerResetView,
    initPowerName,
    setInitPowerName,
    initPowerEmail,
    setInitPowerEmail,
    initPowerPass,
    setInitPowerPass,
    initPowerRecoveryKey,
    setInitPowerRecoveryKey,
    handleInitializePowerAdmin,
    resetPowerEmailInput,
    setResetPowerEmailInput,
    resetPowerKeyInput,
    setResetPowerKeyInput,
    resetPowerNewPassInput,
    setResetPowerNewPassInput,
    resetPowerNewKeyInput,
    setResetPowerNewKeyInput,
    handleResetPowerAdminViaRecovery,
    adminIdentifierInput,
    setAdminIdentifierInput,
    adminPassInput,
    setAdminPassInput,
    handleUnifiedAdminLogin,
    handleGoogleAdminSignIn,
    isCloudAdminSynced,
    existingFirebaseAdminEmail,
    handleContinueExistingAdminSession,
    onSwitchToTeacherLogin,
    adminTab,
    setAdminTab,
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
    filteredTestRooms,
    scopedQuestions,
    scopedTopics,
    facultyAdmins,
    getFacultyKey,
    searchQuery,
    setSearchQuery,
    filterTestId,
    setFilterTestId,
    filterStatus,
    setFilterStatus,
    filterClass,
    setFilterClass,
    filterInstructorKey,
    setFilterInstructorKey,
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
    handleCleanupTopicDuplicates,
    newSubName,
    setNewSubName,
    newSubEmail,
    setNewSubEmail,
    newSubPass,
    setNewSubPass,
    newSubDept,
    setNewSubDept,
    handleCreateFacultyAdmin,
    resetSubId,
    setResetSubId,
    resetSubNewPass,
    setResetSubNewPass,
    handleResetFacultyPassword,
    handleToggleFacultyStatus,
    handleDeleteFacultyAdmin,
    powerNewPassInput,
    setPowerNewPassInput,
    powerNewRecoveryKeyInput,
    setPowerNewRecoveryKeyInput,
    handleChangePowerAdminPassword,
    studentDirectoryList,
    editingStudentProfile,
    stuNameInput,
    setStuNameInput,
    stuClassInput,
    setStuClassInput,
    stuRollNoInput,
    setStuRollNoInput,
    stuIdInput,
    setStuIdInput,
    stuEmailInput,
    setStuEmailInput,
    stuPassInput,
    setStuPassInput,
    stuStatusInput,
    setStuStatusInput,
    studentSearchQuery,
    setStudentSearchQuery,
    confirmDeleteStudentId,
    setConfirmDeleteStudentId,
    handleEditStudentClick,
    handleCancelEditStudent,
    handleSaveStudentAccount,
    handleToggleStudentStatus,
    handleDeleteStudentAccount,
    syncingStudentResultsKey,
    handleSyncStudentPastResults,
    syncingAllStudentResults,
    handleSyncAllStudentResults,
    classPrograms,
    activeClassNames,
    allRegisteredClassNames,
    isSavingClasses,
    isRenamingClassSync,
    studentClassFilter,
    setStudentClassFilter,
    handleAddClassProgram,
    handleToggleClassActive,
    handleDeleteClassProgram,
    handleImportExistingClasses,
    handleRenameClassAndSync
  } = props;

  const [editingQuestion, setEditingQuestion] = React.useState<Question | null>(null);
  const [confirmDeleteTopic, setConfirmDeleteTopic] = React.useState<string | null>(null);
  const [deletingTopic, setDeletingTopic] = React.useState<string | null>(null);
  const [questionSearchQuery, setQuestionSearchQuery] = React.useState('');
  const [renamingTopic, setRenamingTopic] = React.useState<string | null>(null);
  const [renameTopicValue, setRenameTopicValue] = React.useState('');
  const [savingRename, setSavingRename] = React.useState(false);
  const [confirmCleanDupTopic, setConfirmCleanDupTopic] = React.useState<string | null>(null);
  const [cleaningDupTopic, setCleaningDupTopic] = React.useState<string | null>(null);
  const [printPaperTopic, setPrintPaperTopic] = React.useState<string | null>(null);
  const [editingRoom, setEditingRoom] = React.useState<TestRoom | null>(null);
  const [certificateResult, setCertificateResult] = React.useState<ExamResult | null>(null);
  const [resultSheetResult, setResultSheetResult] = React.useState<ExamResult | null>(null);
  const [confirmResetResultId, setConfirmResetResultId] = React.useState<string | null>(null);
  const [resettingResultId, setResettingResultId] = React.useState<string | null>(null);
  const [selectedQTeacherKey, setSelectedQTeacherKey] = React.useState<string>('ALL');
  const [qDateRange, setQDateRange] = React.useState<ActivityDateRange>('ALL');
  const [expandedFolderKeys, setExpandedFolderKeys] = React.useState<Set<string>>(() => new Set());
  const [showAddQuestionsPanel, setShowAddQuestionsPanel] = React.useState<boolean>(false);
  const topicFoldersRef = React.useRef<HTMLDivElement | null>(null);

  const toggleTopicFolder = (folderKey: string) => {
    setExpandedFolderKeys((prev) => {
      const next = new Set(prev);
      if (next.has(folderKey)) next.delete(folderKey);
      else next.add(folderKey);
      return next;
    });
  };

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
    setShowAddQuestionsPanel(true);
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

  if (mode === 'adminLogin') {
    return (
      <div className="max-w-md mx-auto bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-xs">
        {isAdminConfigLoaded && !powerAdminConfig ? (
          <>
            <div className="mb-6">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 mb-2">
                <Crown className="w-4 h-4" />
                <span>One-Time System Setup</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900">Initialize Power Admin</h2>
              <p className="text-slate-500 text-sm mt-1">
                Sign in directly with <strong>usman.tfc@gmail.com</strong> using Google, or set backup credentials for <strong>usman.tfc@gmail.com</strong>.
              </p>
            </div>

            {adminLoginError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-lg flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{adminLoginError}</span>
              </div>
            )}

            {existingFirebaseAdminEmail && (
              <div className="mb-4 p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-emerald-900">Authorized Cloud Admin</p>
                  <p className="text-xs text-emerald-700 truncate">{existingFirebaseAdminEmail}</p>
                </div>
                <button
                  type="button"
                  onClick={handleContinueExistingAdminSession}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
                >
                  Open Dashboard
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleAdminSignIn}
              className="w-full mb-4 py-2.5 px-4 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm rounded-lg border border-slate-300 flex items-center justify-center gap-2 transition-colors"
            >
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              <span>Sign In with Google (usman.tfc@gmail.com)</span>
            </button>

            <div className="relative flex py-2 items-center mb-4">
              <div className="grow border-t border-slate-200" />
              <span className="shrink mx-3 text-xs text-slate-400">or configure local credentials</span>
              <div className="grow border-t border-slate-200" />
            </div>

            <form onSubmit={handleInitializePowerAdmin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Power Admin Full Name
                </label>
                <div className="relative">
                  <UserCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    placeholder="Enter full name"
                    value={initPowerName}
                    onChange={(e) => setInitPowerName(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Power Admin Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    placeholder="usman.tfc@gmail.com"
                    value={initPowerEmail}
                    onChange={(e) => setInitPowerEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Master Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="password"
                    required
                    placeholder="Minimum 6 characters"
                    value={initPowerPass}
                    onChange={(e) => setInitPowerPass(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Master Recovery Key
                </label>
                <div className="relative">
                  <Key className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    placeholder="Secret recovery phrase or PIN"
                    value={initPowerRecoveryKey}
                    onChange={(e) => setInitPowerRecoveryKey(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none font-mono"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                <Crown className="w-4 h-4 text-amber-400" />
                <span>Initialize &amp; Lock Power Admin</span>
              </button>
            </form>
          </>
        ) : showPowerResetView ? (
          <>
            <div className="mb-6">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 mb-2">
                <Key className="w-4 h-4" />
                <span>Master Account Recovery</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900">Reset Power Admin Password</h2>
              <p className="text-slate-500 text-sm mt-1">
                Verify your Power Admin email and Master Recovery Key to set a new password.
              </p>
            </div>

            {adminLoginError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-lg flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{adminLoginError}</span>
              </div>
            )}

            <form onSubmit={handleResetPowerAdminViaRecovery} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Registered Power Admin Email
                </label>
                <input
                  type="email"
                  required
                  placeholder="Enter registered email"
                  value={resetPowerEmailInput}
                  onChange={(e) => setResetPowerEmailInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none"
                />
              </div>

              {powerAdminConfig?.recoveryKeyHash && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Master Recovery Key
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="Enter Master Recovery Key"
                    value={resetPowerKeyInput}
                    onChange={(e) => setResetPowerKeyInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none font-mono"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  New Master Password
                </label>
                <input
                  type="password"
                  required
                  placeholder="Minimum 6 characters"
                  value={resetPowerNewPassInput}
                  onChange={(e) => setResetPowerNewPassInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  New Master Recovery Key (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Leave blank to keep current key"
                  value={resetPowerNewKeyInput}
                  onChange={(e) => setResetPowerNewKeyInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none font-mono"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Reset Password &amp; Sign In</span>
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-slate-200 text-center">
              <button
                type="button"
                onClick={() => {
                  setShowPowerResetView(false);
                  setAdminLoginError('');
                }}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline"
              >
                Back to Admin Login
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="mb-6">
              <div className="w-11 h-11 bg-slate-900 text-white rounded-lg flex items-center justify-center mb-4">
                <Lock className="w-5 h-5" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900">NIMS Admin Console</h2>
              <p className="text-slate-500 text-sm mt-1">
                Authorized exclusively for <strong>usman.tfc@gmail.com</strong>.
              </p>
            </div>

            {adminLoginError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-lg flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{adminLoginError}</span>
              </div>
            )}

            {existingFirebaseAdminEmail && (
              <div className="mb-4 p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-emerald-900">Authorized Cloud Admin</p>
                  <p className="text-xs text-emerald-700 truncate">{existingFirebaseAdminEmail}</p>
                </div>
                <button
                  type="button"
                  onClick={handleContinueExistingAdminSession}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
                >
                  Open Dashboard
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleAdminSignIn}
              className="w-full mb-4 py-2.5 px-4 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm rounded-lg border border-slate-300 flex items-center justify-center gap-2 transition-colors"
            >
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              <span>Sign In with Google (usman.tfc@gmail.com)</span>
            </button>

            <div className="relative flex py-1.5 items-center mb-4">
              <div className="grow border-t border-slate-200" />
              <span className="shrink mx-3 text-xs text-slate-400">or credentials</span>
              <div className="grow border-t border-slate-200" />
            </div>

            <form onSubmit={handleUnifiedAdminLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Admin Email
                </label>
                <div className="relative">
                  <UserCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    placeholder="usman.tfc@gmail.com"
                    value={adminIdentifierInput}
                    onChange={(e) => setAdminIdentifierInput(e.target.value)}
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
                    placeholder="Enter password"
                    value={adminPassInput}
                    onChange={(e) => setAdminPassInput(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Sign In to Admin Console</span>
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-slate-200 text-center space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowPowerResetView(true);
                  setAdminLoginError('');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 hover:underline"
              >
                <Key className="w-3.5 h-3.5" />
                <span>Reset Power Admin Password (Recovery Key)</span>
              </button>
              <div>
                <button
                  type="button"
                  onClick={onSwitchToTeacherLogin}
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  Faculty / Teacher? Open Teacher Portal
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  if (mode === 'adminDashboard' && loggedInAdmin) {
    return (
      <div className="space-y-6">
        {/* Answer Sheet Inspection Modal */}
        <AnimatePresence>
          {selectedSubmissionModal && (
            <motion.div
              key="admin-submission-modal"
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
                      {selectedSubmissionModal.studentName} ({selectedSubmissionModal.studentRollNo})
                    </h3>
                    <p className="text-xs text-slate-300">
                      {selectedSubmissionModal.studentEmail}
                      {selectedSubmissionModal.studentClass
                        ? ` · ${selectedSubmissionModal.studentClass}`
                        : ''}
                    </p>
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

        {!isCloudAdminSynced && (
          <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-amber-950">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Local Browser Mode — Not Synced to Other PCs</p>
                <p className="text-xs text-amber-900 mt-0.5">
                  You signed in using local credentials. Test rooms and questions created in this mode stay only in this browser. Sign in with your Authorized Google Admin account to save to Firebase Cloud.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleGoogleAdminSignIn}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Connect Google Admin
            </button>
          </div>
        )}

        {/* Top Dashboard Header & KPI Strip */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-200">
            <div>
              <p className="text-xs font-semibold text-slate-500 mb-1 flex items-center gap-1.5">
                {loggedInAdmin.role === 'power' ? (
                  <Crown className="w-3.5 h-3.5 text-amber-600" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                )}
                <span>
                  {loggedInAdmin.role === 'power' ? 'Power Admin' : 'Teacher Admin'} ·{' '}
                  {loggedInAdmin.name}
                  {loggedInAdmin.email
                    ? ` (${loggedInAdmin.email})`
                    : loggedInAdmin.department
                    ? ` · ${loggedInAdmin.department}`
                    : ''}
                  {' · '}
                  <span className={isCloudAdminSynced ? 'text-emerald-700' : 'text-amber-700'}>
                    {isCloudAdminSynced ? 'Cloud Synced (Firebase)' : 'Local Browser Mode'}
                  </span>
                </span>
              </p>
              <h2 className="text-2xl font-bold text-slate-900">NIMS Exam Administration</h2>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setAdminTab('results')}
                className={`relative px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  adminTab === 'results'
                    ? 'text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {adminTab === 'results' && (
                  <motion.span
                    layoutId="admin-tab-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 35 }}
                    className="absolute inset-0 bg-white rounded-md shadow-xs"
                  />
                )}
                <Users className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">Results ({formatCount(scopedSubmissions.length, isLoaded.results, hasMoreResults)})</span>
              </button>
              <button
                type="button"
                onClick={() => setAdminTab('rooms')}
                className={`relative px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  adminTab === 'rooms'
                    ? 'text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {adminTab === 'rooms' && (
                  <motion.span
                    layoutId="admin-tab-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 35 }}
                    className="absolute inset-0 bg-white rounded-md shadow-xs"
                  />
                )}
                <DoorOpen className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">Test Rooms ({formatCount(scopedTestRooms.length, isLoaded.rooms)})</span>
              </button>
              <button
                type="button"
                onClick={() => setAdminTab('questions')}
                className={`relative px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  adminTab === 'questions'
                    ? 'text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {adminTab === 'questions' && (
                  <motion.span
                    layoutId="admin-tab-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 35 }}
                    className="absolute inset-0 bg-white rounded-md shadow-xs"
                  />
                )}
                <BookOpen className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">Question Bank ({formatCount(scopedQuestions.length, isLoaded.questions)})</span>
              </button>
              {loggedInAdmin.role === 'power' && (
                <>
                  <button
                    type="button"
                    onClick={() => setAdminTab('students')}
                    className={`relative px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      adminTab === 'students'
                        ? 'text-indigo-700'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {adminTab === 'students' && (
                      <motion.span
                        layoutId="admin-tab-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 35 }}
                        className="absolute inset-0 bg-white rounded-md shadow-xs"
                      />
                    )}
                    <GraduationCap className="w-3.5 h-3.5 relative z-10" />
                    <span className="relative z-10">
                      Students ({formatCount(studentDirectoryList.length, isLoaded.students)})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminTab('admins')}
                    className={`relative px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      adminTab === 'admins'
                        ? 'text-amber-800'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {adminTab === 'admins' && (
                      <motion.span
                        layoutId="admin-tab-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 35 }}
                        className="absolute inset-0 bg-white rounded-md shadow-xs"
                      />
                    )}
                    <Crown className="w-3.5 h-3.5 relative z-10" />
                    <span className="relative z-10">Admins ({formatCount(facultyAdmins.length, isLoaded.faculty)})</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 pt-5">
            <div>
              <span className="text-xs text-slate-500 block">
                {loggedInAdmin.role === 'power' ? 'Total Test Rooms' : 'My Test Rooms'}
              </span>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {formatCount(scopedTestRooms.length, isLoaded.rooms)}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">
                {loggedInAdmin.role === 'power' ? 'Total Submissions' : 'My Submissions'}
              </span>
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
            key={adminTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            {/* TAB 1: STUDENT RESULTS */}
            {adminTab === 'results' && (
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

                {loggedInAdmin.role === 'power' && (
                  <select
                    value={filterInstructorKey}
                    onChange={(e) => setFilterInstructorKey(e.target.value)}
                    className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-800 outline-none font-medium"
                  >
                    <option value="ALL">All Instructors</option>
                    {powerAdminConfig?.email && (
                      <option value={powerAdminConfig.email.toLowerCase()}>
                        {powerAdminConfig.name} (Power Admin)
                      </option>
                    )}
                    {facultyAdmins.map((f) => (
                      <option key={f.id} value={getFacultyKey(f)}>
                        {f.name} ({f.department || 'Teacher'})
                      </option>
                    ))}
                  </select>
                )}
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
                    {loggedInAdmin.role === 'power' && <th className="py-3 px-4">Instructor</th>}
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
                      <td
                        colSpan={loggedInAdmin.role === 'power' ? 9 : 8}
                        className="py-12 text-center text-slate-400"
                      >
                        {isLoaded.results ? 'No student exam submissions recorded yet.' : 'Loading results...'}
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
                              <span className="font-sans text-slate-500"> · {sub.studentClass}</span>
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
                        {loggedInAdmin.role === 'power' && (
                          <td className="py-3 px-4 text-xs text-slate-700">
                            {sub.ownerName || 'Power Admin'}
                          </td>
                        )}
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

        {/* TAB 2: TEST ROOMS */}
        {adminTab === 'rooms' && (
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
                      Add questions in the{' '}
                      <button
                        type="button"
                        onClick={() => setAdminTab('questions')}
                        className="font-bold underline text-indigo-700"
                      >
                        Question Bank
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
                      min="1"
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
                  className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Test Room</span>
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 space-y-3">
              {loggedInAdmin.role === 'power' && (
                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-600">
                    Filter by Instructor
                  </span>
                  <select
                    value={filterInstructorKey}
                    onChange={(e) => setFilterInstructorKey(e.target.value)}
                    className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white text-slate-800 outline-none font-medium"
                  >
                    <option value="ALL">All Instructors ({scopedTestRooms.length})</option>
                    {powerAdminConfig?.email && (
                      <option value={powerAdminConfig.email.toLowerCase()}>
                        {powerAdminConfig.name} (Power Admin)
                      </option>
                    )}
                    {facultyAdmins.map((f) => (
                      <option key={f.id} value={getFacultyKey(f)}>
                        {f.name} ({f.department || 'Teacher'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-200 shadow-xs">
                {filteredTestRooms.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-400">
                    No Test Rooms found. Create a room on the left.
                  </div>
                ) : (
                  filteredTestRooms.map((room) => (
                    <div
                      key={room.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                          <span className="font-bold text-indigo-700">{room.testId}</span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-600">
                            Password: <strong className="text-slate-900">{room.testPassword}</strong>
                          </span>
                          {loggedInAdmin.role === 'power' && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="font-sans text-slate-500">
                                By {room.ownerName || 'Power Admin'}
                              </span>
                            </>
                          )}
                        </div>
                        <h4 className="font-bold text-slate-900 text-base mt-1">{room.topic}</h4>
                        <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                          {room.questionsPerStudent} Random MCQs · {room.durationMinutes} Mins · Pass {room.passingPercentage}%
                          {room.singleAttemptOnly ? ' · 1 Attempt Only' : ''}
                          {room.startsAt || room.endsAt
                            ? ` · ${formatDateTimeWindow(room.startsAt, room.endsAt)}`
                            : ''}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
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

                      <div className="flex items-center gap-1.5 self-end sm:self-center">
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
                          title="Delete Test Room"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: QUESTION BANK */}
        {adminTab === 'questions' && (() => {
          const isPowerView = loggedInAdmin.role === 'power';
          const rangeCutoffMs = (() => {
            const now = new Date();
            if (qDateRange === 'TODAY') {
              return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
            }
            if (qDateRange === 'WEEK') return Date.now() - 7 * 24 * 60 * 60 * 1000;
            if (qDateRange === 'MONTH') return Date.now() - 30 * 24 * 60 * 60 * 1000;
            return 0;
          })();

          // Build clean topic folders grouped by (teacherKey, topicName) for Power Admin,
          // or by topicName for non-power views so identical topic names from different teachers never collide.
          const folderMap = new Map<
            string,
            {
              folderKey: string;
              topicName: string;
              ownerKey: string;
              ownerName: string;
              allQuestions: Question[];
              latestAt: number;
            }
          >();

          for (const q of scopedQuestions) {
            if (rangeCutoffMs > 0 && (q.createdAt || 0) < rangeCutoffMs) continue;
            const ownerKey = isPowerView
              ? resolveOwnerCanonicalKey(q, facultyAdmins, powerAdminConfig, getFacultyKey)
              : 'self';
            if (isPowerView && selectedQTeacherKey !== 'ALL' && ownerKey !== selectedQTeacherKey) {
              continue;
            }
            const topicName = (q.topic || 'General').trim();
            const fKey = isPowerView ? `${ownerKey}::${topicName}` : topicName;
            const existing = folderMap.get(fKey);
            const qTs = q.createdAt || 0;
            if (existing) {
              existing.allQuestions.push(q);
              if (qTs > existing.latestAt) existing.latestAt = qTs;
            } else {
              folderMap.set(fKey, {
                folderKey: fKey,
                topicName,
                ownerKey,
                ownerName: q.ownerName || q.ownerEmail || powerAdminConfig?.name || 'Power Admin',
                allQuestions: [q],
                latestAt: qTs
              });
            }
          }

          const searchTerm = questionSearchQuery.trim().toLowerCase();
          const visibleFolders = Array.from(folderMap.values())
            .map((folder) => {
              const filteredQs = searchTerm
                ? folder.allQuestions.filter(
                    (q) =>
                      folder.topicName.toLowerCase().includes(searchTerm) ||
                      folder.ownerName.toLowerCase().includes(searchTerm) ||
                      (q.question || '').toLowerCase().includes(searchTerm) ||
                      (q.options || []).some((o) => (o || '').toLowerCase().includes(searchTerm))
                  )
                : folder.allQuestions;
              return { ...folder, filteredQs };
            })
            .filter((f) => !searchTerm || f.filteredQs.length > 0)
            .sort((a, b) => (b.latestAt || 0) - (a.latestAt || 0) || a.topicName.localeCompare(b.topicName));

          const activeTeacherLabel =
            selectedQTeacherKey === 'ALL'
              ? 'All Teachers'
              : visibleFolders[0]?.ownerName ||
                facultyAdmins.find((f) => getFacultyKey(f) === selectedQTeacherKey)?.name ||
                powerAdminConfig?.name ||
                selectedQTeacherKey;

          const visibleQuestionTotal = visibleFolders.reduce(
            (sum, f) => sum + f.filteredQs.length,
            0
          );

          const addQuestionsPanel = (
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs h-fit">
              <div className="space-y-3 mb-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-slate-900">
                    {editingQuestion ? 'Edit Question' : 'Add Questions'}
                  </h3>
                  {isPowerView && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddQuestionsPanel(false);
                        if (editingQuestion) handleCancelEditQuestion();
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                      aria-label="Close Add Questions panel"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="flex bg-slate-100 p-1 rounded-lg gap-0.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setQEntryMode('ai')}
                    className={`flex-1 px-2 py-2 rounded-md flex items-center justify-center gap-1 transition-colors cursor-pointer ${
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
                    className={`flex-1 px-2 py-2 rounded-md flex items-center justify-center gap-1 transition-colors cursor-pointer ${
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
                    className={`flex-1 px-2 py-2 rounded-md flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      qEntryMode === 'single'
                        ? 'bg-white text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>Single MCQ</span>
                  </button>
                </div>
              </div>

              <div className="mb-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subject / Topic
                </label>
                <select
                  value={targetTopic}
                  onChange={(e) => setTargetTopic(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white outline-none"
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
                    required
                    placeholder="Enter new subject name..."
                    value={customTopicInput}
                    onChange={(e) => setCustomTopicInput(e.target.value)}
                    className="w-full mt-2 px-3 py-2 text-sm rounded-lg border border-indigo-400 focus:ring-2 focus:ring-indigo-500 outline-none"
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
                  radioGroupName="correctOptionRadio"
                  accent="indigo"
                  submitLabel="Save Question"
                />
              )}
            </div>
          );

          const foldersList = (
            <div ref={topicFoldersRef} className="space-y-4">
              {/* Clean Toolbar */}
              <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  {isPowerView && (
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-slate-500">Showing:</span>
                      <span className="font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
                        {activeTeacherLabel}
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        ({visibleFolders.length} topics · {visibleQuestionTotal} MCQs)
                      </span>
                      {selectedQTeacherKey !== 'ALL' && (
                        <button
                          type="button"
                          onClick={() => setSelectedQTeacherKey('ALL')}
                          className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 underline ml-1 cursor-pointer"
                        >
                          Show All
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[200px] flex-1 sm:flex-initial">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={questionSearchQuery}
                      onChange={(e) => setQuestionSearchQuery(e.target.value)}
                      placeholder="Search topics or MCQs..."
                      className="w-full pl-8 pr-8 py-1.5 text-xs bg-slate-50 focus:bg-white rounded-lg border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                    {questionSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setQuestionSearchQuery('')}
                        className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        aria-label="Clear search"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {visibleFolders.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedFolderKeys(new Set(visibleFolders.map((f) => f.folderKey)))
                        }
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Expand All
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedFolderKeys(new Set())}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Collapse All
                      </button>
                    </>
                  )}

                  {isPowerView && (
                    <button
                      type="button"
                      onClick={() => setShowAddQuestionsPanel((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        showAddQuestionsPanel
                          ? 'bg-slate-900 text-white hover:bg-slate-800'
                          : 'bg-indigo-600 text-white hover:bg-indigo-700'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{showAddQuestionsPanel ? 'Hide Add Form' : 'Add Questions'}</span>
                    </button>
                  )}
                </div>
              </div>

              {visibleFolders.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-400">
                  {selectedQTeacherKey !== 'ALL' || qDateRange !== 'ALL' || searchTerm
                    ? 'No topics or MCQs match the selected teacher, date filter, or search.'
                    : 'Your Question Bank is empty. Create a topic and add or paste MCQs.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {visibleFolders.map((folder) => {
                    const { folderKey, topicName, ownerName, allQuestions, filteredQs, latestAt } =
                      folder;
                    const dupCount = countTopicDuplicates(allQuestions);
                    const isExpanded = expandedFolderKeys.has(folderKey) || Boolean(searchTerm);

                    return (
                      <div
                        key={folderKey}
                        className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden"
                      >
                        {/* Collapsible Topic Folder Header */}
                        <div className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 bg-white hover:bg-slate-50/70 transition-colors">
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
                            <button
                              type="button"
                              onClick={() => toggleTopicFolder(folderKey)}
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4 text-indigo-600 shrink-0" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                              )}
                              <BookOpen className="w-4 h-4 text-indigo-600 shrink-0" />
                              <span
                                dir={isRtlText(topicName) ? 'rtl' : 'ltr'}
                                className="font-bold text-sm text-slate-900 truncate"
                              >
                                <MathText text={topicName} />
                              </span>
                              {isPowerView && selectedQTeacherKey === 'ALL' && (
                                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-medium shrink-0">
                                  {ownerName}
                                </span>
                              )}
                            </button>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <span className="text-xs font-mono tabular-nums font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                              {filteredQs.length} MCQs
                            </span>
                            {latestAt > 0 && (
                              <span className="hidden md:inline-block text-[11px] font-mono text-slate-400 mr-1">
                                {formatShortDate(latestAt)}
                              </span>
                            )}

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
                                  Delete all {allQuestions.length}?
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

                        {/* Collapsible MCQ Rows */}
                        {isExpanded && (
                          <div className="px-4 sm:px-5 pb-4 pt-2 border-t border-slate-100 divide-y divide-slate-100 max-h-96 overflow-y-auto">
                            {filteredQs.map((q, idx) => (
                              <div
                                key={q.id}
                                className="py-3 first:pt-1 last:pb-0 flex items-start justify-between gap-3"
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
                                    {isPowerView && q.ownerName && (
                                      <span
                                        dir="ltr"
                                        className={`text-[11px] font-normal text-slate-400 inline-block ${
                                          isRtlText(q.question) ? 'mr-2' : 'ml-2'
                                        }`}
                                      >
                                        · {q.ownerName}
                                        {q.createdAt ? ` (${formatShortDate(q.createdAt)})` : ''}
                                      </span>
                                    )}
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
                                    className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteQuestion(q.id)}
                                    title="Delete Question"
                                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );

          if (isPowerView) {
            return (
              <div className="space-y-5">
                <AdminTeacherQuestionOverview
                  questions={scopedQuestions}
                  testRooms={scopedTestRooms}
                  submissions={scopedSubmissions}
                  facultyAdmins={facultyAdmins}
                  powerAdminConfig={powerAdminConfig}
                  getFacultyKey={getFacultyKey}
                  selectedTeacherKey={selectedQTeacherKey}
                  onSelectTeacher={(key) => {
                    setSelectedQTeacherKey(key);
                    setExpandedFolderKeys(new Set());
                  }}
                  onJumpToQuestions={(key) => {
                    setSelectedQTeacherKey(key);
                    setExpandedFolderKeys(new Set());
                    setTimeout(() => {
                      topicFoldersRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 40);
                  }}
                  onJumpToTests={(filterKey) => {
                    setFilterInstructorKey(filterKey);
                    setAdminTab('rooms');
                  }}
                  onJumpToResults={(filterKey) => {
                    setFilterInstructorKey(filterKey);
                    setAdminTab('results');
                  }}
                  dateRange={qDateRange}
                  onDateRangeChange={setQDateRange}
                />

                {showAddQuestionsPanel ? (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-5">{addQuestionsPanel}</div>
                    <div className="lg:col-span-7">{foldersList}</div>
                  </div>
                ) : (
                  foldersList
                )}
              </div>
            );
          }

          return (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5">{addQuestionsPanel}</div>
              <div className="lg:col-span-7">{foldersList}</div>
            </div>
          );
        })()}

        {/* TAB 4: STUDENT ACCOUNTS (POWER ADMIN ONLY) */}
        {adminTab === 'students' && loggedInAdmin.role === 'power' && (
          <div className="space-y-6">
            <AdminClassesManager
              classPrograms={classPrograms}
              isSaving={isSavingClasses}
              isRenamingSync={isRenamingClassSync}
              onAddClass={handleAddClassProgram}
              onToggleActive={handleToggleClassActive}
              onDeleteClass={handleDeleteClassProgram}
              onImportExisting={handleImportExistingClasses}
              onRenameClassAndSync={handleRenameClassAndSync}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 shadow-xs h-fit">
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-indigo-600" />
                  <h3 className="text-lg font-bold text-slate-900">
                    {editingStudentProfile ? 'Edit Student Account' : 'Create Student Account'}
                  </h3>
                </div>
                {editingStudentProfile && (
                  <button
                    type="button"
                    onClick={handleCancelEditStudent}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500 mb-4">
                {editingStudentProfile
                  ? 'Update student name, class, roll number, student ID, email, password, or access status.'
                  : 'Pre-register or assign login credentials, class, roll number, and student ID.'}
              </p>

              <form onSubmit={handleSaveStudentAccount} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Student Full Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ayesha Khan"
                    value={stuNameInput}
                    onChange={(e) => setStuNameInput(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Class / Program
                  </label>
                  {activeClassNames.length > 0 ? (
                    <select
                      value={stuClassInput}
                      onChange={(e) => setStuClassInput(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                    >
                      <option value="">-- Select Class / Program --</option>
                      {stuClassInput &&
                        !activeClassNames.some(
                          (c) => normalizeClassTag(c) === normalizeClassTag(stuClassInput)
                        ) && (
                          <option value={stuClassInput}>
                            {stuClassInput} (Archived / Custom)
                          </option>
                        )}
                      {activeClassNames.map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      placeholder="Add classes above or type here"
                      value={stuClassInput}
                      onChange={(e) => setStuClassInput(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Roll Number
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={32}
                      placeholder="BSIT-2026-042"
                      value={stuRollNoInput}
                      onChange={(e) => setStuRollNoInput(normalizeRollNo(e.target.value))}
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Student ID (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="NIMS-1042"
                      value={stuIdInput}
                      onChange={(e) => setStuIdInput(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none font-mono uppercase"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Student Email / Login ID
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="student@gmail.com"
                    value={stuEmailInput}
                    onChange={(e) => setStuEmailInput(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {editingStudentProfile ? 'New Password (Optional)' : 'Password (Optional)'}
                    </label>
                    <input
                      type="password"
                      placeholder={
                        editingStudentProfile ? 'Keep existing' : 'Min 4 characters'
                      }
                      value={stuPassInput}
                      onChange={(e) => setStuPassInput(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Account Status
                    </label>
                    <select
                      value={stuStatusInput}
                      onChange={(e) =>
                        setStuStatusInput(
                          e.target.value === 'suspended' ? 'suspended' : 'active'
                        )
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white outline-none"
                    >
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    className="flex-1 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors"
                  >
                    {editingStudentProfile ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Save Changes</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-4 h-4" />
                        <span>Save Student Account</span>
                      </>
                    )}
                  </button>
                  {editingStudentProfile && (
                    <button
                      type="button"
                      onClick={handleCancelEditStudent}
                      className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold rounded-lg transition-colors"
                    >
                      Cancel
                    </button>
                  )}
                </div>
                {editingStudentProfile && (
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Saving changes to <strong className="text-slate-700">Name</strong>,{' '}
                    <strong className="text-slate-700">Roll No</strong>, or{' '}
                    <strong className="text-slate-700">Class</strong> automatically updates this
                    student&apos;s past exam results.
                  </p>
                )}
              </form>
            </div>

            <div className="lg:col-span-7">
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-200">
                  <div>
                    <h3 className="font-bold text-slate-900">
                      Registered Students ({studentDirectoryList.length})
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Changes sync automatically to the student&apos;s Google or ID login.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      disabled={
                        syncingAllStudentResults ||
                        Boolean(syncingStudentResultsKey) ||
                        studentDirectoryList.length === 0
                      }
                      onClick={handleSyncAllStudentResults}
                      title="Sync every student's current Name, Roll No, and Class to all past exam results in one batch"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors cursor-pointer disabled:opacity-60 shrink-0"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${syncingAllStudentResults ? 'animate-spin' : ''}`}
                      />
                      <span>{syncingAllStudentResults ? 'Syncing All...' : 'Sync All'}</span>
                    </button>
                    <select
                      value={studentClassFilter}
                      onChange={(e) => setStudentClassFilter(e.target.value)}
                      className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="ALL">All Classes</option>
                      {Array.from(
                        new Set([
                          ...allRegisteredClassNames,
                          ...studentDirectoryList
                            .map((s) => (s.className || '').trim())
                            .filter(Boolean)
                        ])
                      ).map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                    <div className="relative flex-1 sm:w-48">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        placeholder="Search Name, Roll, ID..."
                        value={studentSearchQuery}
                        onChange={(e) => setStudentSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                    </div>
                  </div>
                </div>

                {(() => {
                  const q = studentSearchQuery.trim().toLowerCase();
                  const visibleStudents = studentDirectoryList.filter((s) => {
                    const matchesClass =
                      studentClassFilter === 'ALL' ||
                      normalizeClassTag(s.className || '') ===
                        normalizeClassTag(studentClassFilter);
                    const matchesText =
                      !q ||
                      (s.name || '').toLowerCase().includes(q) ||
                      (s.rollNo || '').toLowerCase().includes(q) ||
                      (s.className || '').toLowerCase().includes(q) ||
                      (s.studentId || '').toLowerCase().includes(q) ||
                      (s.email || '').toLowerCase().includes(q);
                    return matchesClass && matchesText;
                  });

                  if (visibleStudents.length === 0) {
                    return (
                      <div className="text-center py-12 text-slate-400 text-sm">
                        {studentDirectoryList.length === 0
                          ? 'No student accounts recorded yet. Add a student on the left or wait for students to sign in.'
                          : 'No students match your search filter.'}
                      </div>
                    );
                  }

                  return (
                    <div className="divide-y divide-slate-200 max-h-[600px] overflow-y-auto pr-1">
                      {visibleStudents.map((stu) => {
                        const rowKey = stu.id || stu.email;
                        const isConfirmingDelete = confirmDeleteStudentId === rowKey;
                        const isSuspended = stu.status === 'suspended';

                        return (
                          <div key={rowKey} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="font-bold text-slate-900">{stu.name}</h4>
                                  <span
                                    className={`text-xs font-semibold ${
                                      isSuspended ? 'text-rose-700' : 'text-emerald-700'
                                    }`}
                                  >
                                    · {isSuspended ? 'Suspended' : 'Active'}
                                  </span>
                                  {stu.passwordHash && (
                                    <span className="text-[11px] font-medium text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                                      Password Set
                                    </span>
                                  )}
                                </div>

                                <div className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                                  <span className="font-mono font-semibold text-indigo-700">
                                    Roll: {stu.rollNo}
                                  </span>
                                  {stu.className && (
                                    <span>
                                      Class: <strong className="text-slate-800">{stu.className}</strong>
                                    </span>
                                  )}
                                  {stu.studentId && (
                                    <span className="font-mono">
                                      ID: <strong className="text-slate-800">{stu.studentId}</strong>
                                    </span>
                                  )}
                                </div>

                                <p className="text-xs text-slate-500 font-mono mt-0.5 truncate">
                                  {stu.email}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleEditStudentClick(stu)}
                                  className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>Edit</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={syncingStudentResultsKey === rowKey}
                                  onClick={() => handleSyncStudentPastResults(stu)}
                                  title="Apply this student's current Name, Roll No, and Class to their past exam results"
                                  className="px-2.5 py-1.5 text-xs font-semibold bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 rounded-lg flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-60"
                                >
                                  <RefreshCw
                                    className={`w-3.5 h-3.5 ${
                                      syncingStudentResultsKey === rowKey ? 'animate-spin' : ''
                                    }`}
                                  />
                                  <span>
                                    {syncingStudentResultsKey === rowKey
                                      ? 'Syncing...'
                                      : 'Sync Results'}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleToggleStudentStatus(stu)}
                                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1 transition-colors ${
                                    isSuspended
                                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                      : 'bg-amber-100 hover:bg-amber-200 text-amber-900'
                                  }`}
                                >
                                  {isSuspended ? (
                                    <>
                                      <UserCheck className="w-3.5 h-3.5" />
                                      <span>Activate</span>
                                    </>
                                  ) : (
                                    <>
                                      <UserX className="w-3.5 h-3.5" />
                                      <span>Suspend</span>
                                    </>
                                  )}
                                </button>

                                {isConfirmingDelete ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteStudentAccount(stu)}
                                      className="px-2.5 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition-colors"
                                    >
                                      Confirm Delete
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteStudentId(null)}
                                      className="px-2 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteStudentId(rowKey)}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                    title="Delete Student Account"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
            </div>
          </div>
        )}

        {/* TAB 5: MANAGE ADMINS (POWER ADMIN ONLY) */}
        {adminTab === 'admins' && loggedInAdmin.role === 'power' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
                <div className="flex items-center gap-2 mb-1">
                  <UserPlus className="w-5 h-5 text-indigo-600" />
                  <h3 className="text-lg font-bold text-slate-900">Create Teacher Account</h3>
                </div>
                <p className="text-xs text-slate-500 mb-4">
                  Assign a unique Teacher Name and Password for scoped instructor access.
                </p>

                <form onSubmit={handleCreateFacultyAdmin} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Teacher Login Name (Unique)
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Enter teacher full name"
                      value={newSubName}
                      onChange={(e) => setNewSubName(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Teacher Google Email (For Multi-PC Cloud Login)
                    </label>
                    <input
                      type="email"
                      placeholder="teacher@gmail.com (Recommended)"
                      value={newSubEmail}
                      onChange={(e) => setNewSubEmail(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Assigned Password
                    </label>
                    <input
                      type="password"
                      required
                      placeholder="Minimum 4 characters"
                      value={newSubPass}
                      onChange={(e) => setNewSubPass(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Department (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="BSIT Department"
                      value={newSubDept}
                      onChange={(e) => setNewSubDept(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Create Teacher Login</span>
                  </button>
                </form>
              </div>

              {powerAdminConfig && (
                <div className="bg-white rounded-xl border border-amber-200 p-6 shadow-xs">
                  <div className="flex items-center gap-2 mb-2">
                    <Crown className="w-5 h-5 text-amber-600" />
                    <h3 className="text-base font-bold text-slate-900">
                      Power Admin Security
                    </h3>
                  </div>
                  <div className="text-xs text-slate-600 space-y-1 mb-4 pb-3 border-b border-slate-200">
                    <div>
                      Name: <strong className="text-slate-900">{powerAdminConfig.name}</strong>
                    </div>
                    <div>
                      Email: <strong className="font-mono text-slate-900">{powerAdminConfig.email}</strong>
                    </div>
                  </div>

                  <form onSubmit={handleChangePowerAdminPassword} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Update Master Password
                      </label>
                      <input
                        type="password"
                        placeholder="New master password (min 6 chars)"
                        value={powerNewPassInput}
                        onChange={(e) => setPowerNewPassInput(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Update Master Recovery Key
                      </label>
                      <input
                        type="text"
                        placeholder="New recovery phrase or PIN (min 4 chars)"
                        value={powerNewRecoveryKeyInput}
                        onChange={(e) => setPowerNewRecoveryKeyInput(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none font-mono"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors"
                    >
                      Save Security Settings
                    </button>
                  </form>
                </div>
              )}
            </div>

            <div className="lg:col-span-7">
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
                <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200">
                  <h3 className="font-bold text-slate-900">
                    Faculty Admin Accounts ({facultyAdmins.length})
                  </h3>
                </div>

                {facultyAdmins.length === 0 ? (
                  <div className="text-center py-12 text-slate-400 text-sm">
                    No Faculty Admin accounts created yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {facultyAdmins.map((faculty) => (
                      <div key={faculty.id} className="py-4 first:pt-0 last:pb-0 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="font-bold text-slate-900">{faculty.name}</h4>
                              <span
                                className={`text-xs font-semibold ${
                                  faculty.status === 'suspended'
                                    ? 'text-rose-700'
                                    : 'text-emerald-700'
                                }`}
                              >
                                · {faculty.status === 'suspended' ? 'Suspended' : 'Active'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {faculty.department || 'BSIT Department'}
                              {faculty.email ? (
                                <>
                                  {' · '}
                                  <span className="font-mono text-indigo-700">{faculty.email}</span>
                                </>
                              ) : (
                                ' · Local credentials only'
                              )}
                              {' · '}Created {new Date(faculty.createdAt).toLocaleDateString()}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setResetSubId(resetSubId === faculty.id ? null : faculty.id);
                                setResetSubNewPass('');
                              }}
                              className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg flex items-center gap-1 transition-colors"
                            >
                              <Key className="w-3.5 h-3.5" />
                              <span>Reset Pass</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleFacultyStatus(faculty)}
                              className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1 transition-colors ${
                                faculty.status === 'suspended'
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                  : 'bg-amber-100 hover:bg-amber-200 text-amber-900'
                              }`}
                            >
                              {faculty.status === 'suspended' ? (
                                <>
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>Activate</span>
                                </>
                              ) : (
                                <>
                                  <UserX className="w-3.5 h-3.5" />
                                  <span>Suspend</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteFacultyAdmin(faculty.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              title="Delete Faculty Admin"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {resetSubId === faculty.id && (
                          <div className="pt-2 flex items-center gap-2">
                            <input
                              type="password"
                              placeholder="Enter new password"
                              value={resetSubNewPass}
                              onChange={(e) => setResetSubNewPass(e.target.value)}
                              className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                            <button
                              type="button"
                              onClick={() => handleResetFacultyPassword(faculty)}
                              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg transition-colors"
                            >
                              Save
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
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
