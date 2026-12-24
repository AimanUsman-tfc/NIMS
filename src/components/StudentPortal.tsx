import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ChevronRight,
  Award,
  KeyRound,
  DoorOpen,
  Timer,
  Mail,
  LogOut,
  ShieldCheck,
  Clock,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Maximize2,
  Search,
  Printer,
  Grid3X3,
  RotateCcw
} from 'lucide-react';
import { formatTime } from '../utils/examHelpers';
import { MathText, isRtlText } from './MathText';
import { doesRoomMatchStudentClass } from '../utils/antiCheat';
import { getUiText, type UiLang } from '../utils/i18n';
import type { ExamDraftState } from '../utils/examDraft';
import { PassCertificateModal } from './PassCertificateModal';
import type {
  ExamResult,
  ShuffledQuestion,
  StudentAuthMode,
  StudentStep,
  TestRoom
} from '../types';

interface StudentPortalProps {
  studentStep: StudentStep;
  studentAuthMode: StudentAuthMode;
  setStudentAuthMode: (mode: StudentAuthMode) => void;
  studentEmail: string;
  setStudentEmail: (val: string) => void;
  studentPasswordInput: string;
  setStudentPasswordInput: (val: string) => void;
  isAuthenticatingStudent: boolean;
  resetEmailSentTo: string;
  setResetEmailSentTo: (val: string) => void;
  formError: string;
  setFormError: (val: string) => void;
  handleGoogleSignIn: () => void;
  handleStudentEmailAuth: (e: React.FormEvent) => void;
  handleStudentPasswordReset: (e: React.FormEvent) => void;
  handleQuickDemoSignIn: () => void;
  isProfileSavedForEmail: boolean;
  setIsProfileSavedForEmail: (val: boolean) => void;
  setStudentStep: (step: StudentStep) => void;
  studentName: string;
  setStudentName: (val: string) => void;
  studentRollNo: string;
  setStudentRollNo: (val: string) => void;
  studentClass: string;
  setStudentClass: (val: string) => void;
  enteredTestId: string;
  setEnteredTestId: (val: string) => void;
  enteredTestPassword: string;
  setEnteredTestPassword: (val: string) => void;
  handleJoinTestRoomSubmit: (e: React.FormEvent) => void;
  myPastResults: ExamResult[];
  testRooms: TestRoom[];
  cooldownSecondsLeft: number;
  lockedPreviousResult: ExamResult | null;
  resetStudentPortal: () => void;
  testQuestions: ShuffledQuestion[];
  activeRoom: TestRoom | null;
  currentQuestionIdx: number;
  perQuestionSeconds: number;
  questionTimeLeft: number;
  selectedOptionIdx: number | null;
  setSelectedOptionIdx: (idx: number) => void;
  isSubmittingTest: boolean;
  handleQuitAndSubmitTest: () => void;
  handleNextQuestion: () => void;
  handleJumpToQuestion: (idx: number) => void;
  userAnswers: number[];
  activeResult: ExamResult | null;
  isCloudSynced: boolean;
  isJoiningRoom: boolean;
  existingUserEmail: string;
  handleContinueExistingStudentSession: () => void;
  handleSwitchStudentAccount: () => void;
  timeRemaining: number;
  isExamFullscreen: boolean;
  onEnterFullscreen: () => void;
  tabWarnings: number;
  maxViolations: number;
  uiLang: UiLang;
  pendingExamDraft: ExamDraftState | null;
  onResumeExamDraft: () => void;
  onDiscardExamDraft: () => void;
}

export const StudentPortal: React.FC<StudentPortalProps> = ({
  studentStep,
  studentAuthMode,
  setStudentAuthMode,
  studentEmail,
  setStudentEmail,
  studentPasswordInput,
  setStudentPasswordInput,
  isAuthenticatingStudent,
  resetEmailSentTo,
  setResetEmailSentTo,
  formError,
  setFormError,
  handleGoogleSignIn,
  handleStudentEmailAuth,
  handleStudentPasswordReset,
  handleQuickDemoSignIn,
  isProfileSavedForEmail,
  setIsProfileSavedForEmail,
  setStudentStep,
  studentName,
  setStudentName,
  studentRollNo,
  setStudentRollNo,
  studentClass,
  setStudentClass,
  enteredTestId,
  setEnteredTestId,
  enteredTestPassword,
  setEnteredTestPassword,
  handleJoinTestRoomSubmit,
  myPastResults,
  testRooms,
  cooldownSecondsLeft,
  lockedPreviousResult,
  resetStudentPortal,
  testQuestions,
  activeRoom,
  currentQuestionIdx,
  perQuestionSeconds,
  questionTimeLeft,
  selectedOptionIdx,
  setSelectedOptionIdx,
  isSubmittingTest,
  handleQuitAndSubmitTest,
  handleNextQuestion,
  handleJumpToQuestion,
  userAnswers,
  activeResult,
  isCloudSynced,
  isJoiningRoom,
  existingUserEmail,
  handleContinueExistingStudentSession,
  handleSwitchStudentAccount,
  timeRemaining,
  isExamFullscreen,
  onEnterFullscreen,
  tabWarnings,
  maxViolations,
  uiLang,
  pendingExamDraft,
  onResumeExamDraft,
  onDiscardExamDraft
}) => {
  const uiText = getUiText(uiLang);
  const isUiUr = uiLang === 'ur';
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [showCertificateModal, setShowCertificateModal] = useState(false);
  const [showStudentSecret, setShowStudentSecret] = useState(false);
  const [showRoomSecret, setShowRoomSecret] = useState(false);
  const [roomSearchQuery, setRoomSearchQuery] = useState('');
  const [roomTeacherFilter, setRoomTeacherFilter] = useState('ALL');
  const [showAllRooms, setShowAllRooms] = useState(false);

  // Sample demo rooms that can be quick-filled for instant preview
  const sampleCredentials: Record<string, string> = {
    'BSIT-DB-01': 'NIMS#DB2026',
    'BSIT-OOP-01': 'NIMS#OOP2026'
  };

  const renderStep = () => {
    if (studentStep === 'login') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left Column: Portal Overview & Assessment Specifications */}
        <div className="lg:col-span-7 space-y-8 pt-2">
          <div>
            <p className="text-xs font-semibold tracking-wider uppercase text-indigo-700 mb-3">
              NIMS Exam Portal · Online Examination System
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-[1.15] text-balance max-w-2xl">
              Proctored online assessments with randomized exam pools and instant scoring.
            </h2>
            <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
              Sign in with your Google or student account to enter an active class test room, complete timed multiple-choice evaluations, and view verified scorecards.
            </p>
          </div>

          <div className="border-t border-slate-200 pt-6 grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1">
                <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>Tab-Switch Proctoring</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Detects window switching or tab blur and auto-submits on the second violation.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1">
                <Clock className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>60-Minute Attempt Lock</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Prevents immediate re-entry to the same Test ID for one full hour after submission.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1">
                <BookOpen className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>Shuffled Options</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Draws random questions per student and randomizes A–D answer order on every run.
              </p>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Active Examination Rooms
              </h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {testRooms.length} rooms available
              </span>
            </div>
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white max-h-64 overflow-y-auto">
              {testRooms.map((room) => (
                <div
                  key={room.id}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-semibold text-indigo-700 mr-2.5">
                      {room.testId}
                    </span>
                    <span className="font-medium text-slate-900">{room.topic}</span>
                    {room.ownerName && (
                      <span className="text-xs text-slate-500 ml-2">· by {room.ownerName}</span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {room.questionsPerStudent} MCQs · {room.durationMinutes} min · Pass {room.passingPercentage}%
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Student Authentication Card */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-xs">
          <div className="mb-6">
            <h3 className="text-xl font-bold text-slate-900">
              {studentAuthMode === 'signin'
                ? 'Student Sign In'
                : studentAuthMode === 'signup'
                ? 'Create Student Account'
                : 'Reset Account Password'}
            </h3>
            <p className="text-slate-500 text-sm mt-1">
              {studentAuthMode === 'signin'
                ? 'Access your NIMS profile, past results, and exam rooms.'
                : studentAuthMode === 'signup'
                ? 'Register your email and password for exam access.'
                : 'Enter your registered email to receive a password reset link.'}
            </p>
          </div>

          {formError && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-lg flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{formError}</span>
            </div>
          )}

          {resetEmailSentTo && studentAuthMode === 'forgot' && (
            <div className="mb-4 p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm rounded-lg">
              <p className="font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Password reset email sent</span>
              </p>
              <p className="text-xs text-emerald-800 mt-1">
                Instructions sent to <strong>{resetEmailSentTo}</strong>.
              </p>
            </div>
          )}

          {existingUserEmail && (
            <div className="mb-5 p-3.5 bg-indigo-50 border border-indigo-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-indigo-900">Active Cloud Session</p>
                <p className="text-xs text-indigo-700 truncate">{existingUserEmail}</p>
              </div>
              <button
                type="button"
                onClick={handleContinueExistingStudentSession}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Continue to Lobby
              </button>
            </div>
          )}

          {studentAuthMode !== 'forgot' && (
            <div className="space-y-3 mb-5">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isAuthenticatingStudent}
                className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm rounded-lg border border-slate-300 flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              <div className="relative flex py-1 items-center">
                <div className="grow border-t border-slate-200" />
                <span className="shrink mx-3 text-xs text-slate-400">or use student email</span>
                <div className="grow border-t border-slate-200" />
              </div>
            </div>
          )}

          {studentAuthMode === 'forgot' ? (
            <form onSubmit={handleStudentPasswordReset} autoComplete="off" className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Registered Student Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    name="nims_stu_reset_ref"
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    data-lpignore="true"
                    data-form-type="other"
                    required
                    placeholder="student@nims.edu"
                    value={studentEmail}
                    onChange={(e) => setStudentEmail(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isAuthenticatingStudent}
                className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <Mail className="w-4 h-4" />
                <span>
                  {isAuthenticatingStudent ? 'Sending Reset Mail...' : 'Send Password Reset Email'}
                </span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleStudentEmailAuth} autoComplete="off" className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  {studentAuthMode === 'signin'
                    ? 'Student Email, Roll No, or Student ID'
                    : 'Student Email ID'}
                </label>
                <input
                  type="text"
                  inputMode={studentAuthMode === 'signup' ? 'email' : 'text'}
                  name="nims_stu_entry_id"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  required
                  placeholder={
                    studentAuthMode === 'signin'
                      ? 'student@gmail.com or BSIT-2026-042'
                      : 'student@nims.edu'
                  }
                  value={studentEmail}
                  onChange={(e) => setStudentEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-slate-700">Password</label>
                  {studentAuthMode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setStudentAuthMode('forgot');
                        setFormError('');
                        setResetEmailSentTo('');
                      }}
                      className="text-xs font-medium text-indigo-600 hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type="text"
                    name="nims_stu_entry_key"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-bwignore="true"
                    data-form-type="other"
                    required
                    placeholder="Enter password"
                    value={studentPasswordInput}
                    onChange={(e) => setStudentPasswordInput(e.target.value)}
                    className={`w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none ${
                      showStudentSecret ? '' : 'nims-secret-mask'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowStudentSecret((prev) => !prev)}
                    aria-label={showStudentSecret ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2.5 p-1 text-slate-400 hover:text-slate-600 rounded"
                  >
                    {showStudentSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isAuthenticatingStudent}
                className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <span>
                  {isAuthenticatingStudent
                    ? 'Verifying...'
                    : studentAuthMode === 'signin'
                    ? 'Sign In & Continue'
                    : 'Register & Continue'}
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </form>
          )}

          <div className="mt-5 pt-4 border-t border-slate-200 flex flex-col gap-3 text-center">
            {studentAuthMode === 'signin' ? (
              <p className="text-xs text-slate-600">
                New student?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setStudentAuthMode('signup');
                    setFormError('');
                    setResetEmailSentTo('');
                  }}
                  className="font-semibold text-indigo-600 hover:underline"
                >
                  Create Student Account
                </button>
              </p>
            ) : (
              <p className="text-xs text-slate-600">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setStudentAuthMode('signin');
                    setFormError('');
                    setResetEmailSentTo('');
                  }}
                  className="font-semibold text-indigo-600 hover:underline"
                >
                  Sign In Instead
                </button>
              </p>
            )}

            <button
              type="button"
              onClick={handleQuickDemoSignIn}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 py-2 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 transition-colors"
            >
              Quick Preview as Guest Student (Local Sandbox)
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (studentStep === 'registration') {
    const draftAnsweredCount = pendingExamDraft
      ? (pendingExamDraft.userAnswers || []).filter((a) => a !== null && a !== undefined && a >= 0).length
      : 0;
    const draftMinsLeft = pendingExamDraft
      ? Math.max(1, Math.ceil((pendingExamDraft.examEndsAt - Date.now()) / 60_000))
      : 0;

    return (
      <div className="space-y-6">
        {pendingExamDraft && (
          <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div className={`space-y-1 ${isUiUr ? 'text-right' : 'text-left'}`} dir={isUiUr ? 'rtl' : 'ltr'}>
              <p className={`text-sm font-bold text-amber-950 flex items-center gap-2 ${isUiUr ? 'font-urdu text-base flex-row-reverse justify-end' : ''}`}>
                <RotateCcw className="w-4 h-4 text-amber-700 shrink-0" />
                <span>{uiText.resumeTitle}: {pendingExamDraft.activeRoom.testId}</span>
              </p>
              <p className={`text-xs text-amber-900 ${isUiUr ? 'font-urdu leading-relaxed' : ''}`}>
                {uiText.resumeBody} ({uiText.answeredLabel}: {draftAnsweredCount}/{pendingExamDraft.testQuestions.length} · {uiText.timeLeftLabel}: ~{draftMinsLeft} min)
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onResumeExamDraft}
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                {uiText.resumeButton}
              </button>
              <button
                type="button"
                onClick={onDiscardExamDraft}
                className="px-3 py-2 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {uiText.discardDraft}
              </button>
            </div>
          </div>
        )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Join Exam Room Form */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-5 mb-6 border-b border-slate-200">
            <div>
              <h2 className={`text-xl font-bold text-slate-900 ${isUiUr ? 'font-urdu' : ''}`}>
                {uiText.lobbyJoinTitle}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Signed in as <span className="font-semibold text-slate-800">{studentEmail}</span>
                {' · '}
                <span>{isCloudSynced ? 'Synced with Firebase' : 'Local Preview Mode'}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={handleSwitchStudentAccount}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 underline whitespace-nowrap"
            >
              Switch Account
            </button>
          </div>

          {!isCloudSynced && (
            <div className="mb-5 p-3.5 bg-amber-50 border border-amber-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-amber-950">
                <p className="font-semibold">Local Preview Mode — Teacher Rooms Not Synced</p>
                <p className="text-amber-800 mt-0.5">
                  Connect your Google account to load live tests created by your Teachers and submit official results.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isAuthenticatingStudent}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                Connect Google Account
              </button>
            </div>
          )}

          {formError && (
            <div className="mb-5 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-lg flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleJoinTestRoomSubmit} autoComplete="off" className="space-y-5">
            {isProfileSavedForEmail ? (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-medium text-slate-500 block">
                    Verified Student Identity
                  </span>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">
                    {studentName}{' '}
                    <span className="text-slate-400 font-normal mx-1">·</span>
                    <span className="font-mono text-indigo-700 tabular-nums">
                      Roll No: {studentRollNo}
                    </span>
                    {studentClass && (
                      <>
                        <span className="text-slate-400 font-normal mx-1">·</span>
                        <span className="text-slate-700 font-medium">{studentClass}</span>
                      </>
                    )}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Identity Locked</span>
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Full Name (One-Time Setup)
                  </label>
                  <input
                    type="text"
                    name="nims_stu_fullname"
                    autoComplete="off"
                    data-lpignore="true"
                    data-form-type="other"
                    required
                    placeholder="Enter your full name"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Roll Number / ID
                  </label>
                  <input
                    type="text"
                    name="nims_stu_roll"
                    autoComplete="off"
                    spellCheck={false}
                    data-lpignore="true"
                    data-form-type="other"
                    required
                    placeholder="e.g. BSIT-2026-042"
                    value={studentRollNo}
                    onChange={(e) => setStudentRollNo(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none uppercase font-mono"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Class / Program
                  </label>
                  <input
                    type="text"
                    name="nims_stu_class"
                    autoComplete="off"
                    data-lpignore="true"
                    data-form-type="other"
                    placeholder="e.g. BSIT 6th"
                    value={studentClass}
                    onChange={(e) => setStudentClass(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              </div>
            )}

            <div className="pt-1">
              <p className="text-sm font-semibold text-slate-900 mb-3">Room Access Credentials</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Exam / Test ID
                  </label>
                  <div className="relative">
                    <DoorOpen className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      name="nims_room_code"
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                      data-lpignore="true"
                      data-form-type="other"
                      required
                      placeholder="BSIT-DB-01"
                      value={enteredTestId}
                      onChange={(e) => setEnteredTestId(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none font-mono uppercase"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Exam Password
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      name="nims_room_key"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-bwignore="true"
                      data-form-type="other"
                      required
                      placeholder="Enter room password"
                      value={enteredTestPassword}
                      onChange={(e) => setEnteredTestPassword(e.target.value)}
                      className={`w-full pl-10 pr-10 py-2.5 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none font-mono ${
                        showRoomSecret ? '' : 'nims-secret-mask'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowRoomSecret((prev) => !prev)}
                      aria-label={showRoomSecret ? 'Hide exam password' : 'Show exam password'}
                      className="absolute right-2.5 top-2.5 p-1 text-slate-400 hover:text-slate-600 rounded"
                    >
                      {showRoomSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-xs text-amber-950 space-y-1.5">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Examination Rules &amp; Fullscreen Mode</span>
              </p>
              <ul className="list-disc pl-5 space-y-1 text-amber-900">
                <li>
                  <strong>Automatic Fullscreen &amp; Anti-Cheat:</strong> Copy/paste, right-click, printing, DevTools, and tab/app switching are blocked or logged silently with zero popups.
                </li>
                <li>
                  <strong>2-Violation Auto-Submit:</strong> Reaching 2 violations (tab switch, fullscreen exit, split-screen, or copy/shortcut attempt) automatically submits your exam.
                </li>
                <li>
                  <strong>Single-Device &amp; Watermark:</strong> Your exam is locked to one active browser/device and stamped with your Name &amp; Roll Number.
                </li>
              </ul>
            </div>

            <button
              type="submit"
              disabled={isJoiningRoom}
              className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <span>{isJoiningRoom ? 'Verifying Room...' : 'Start Examination'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Right: Available Rooms & Past Results */}
        <div className="lg:col-span-5 space-y-6">
          {(() => {
            const nowMs = Date.now();
            const attemptedIds = new Set(
              myPastResults.map((r) => (r.testId || '').trim().toUpperCase())
            );
            const eligibleRooms = testRooms.filter(
              (room) =>
                !room.hideFromList &&
                doesRoomMatchStudentClass(room.targetClasses, studentClass)
            );
            const teacherOptions = Array.from(
              new Set(
                eligibleRooms
                  .map((r) => (r.ownerName || '').trim())
                  .filter(Boolean)
              )
            ).sort((a, b) => a.localeCompare(b));
            const activeTeacherFilter =
              roomTeacherFilter !== 'ALL' && teacherOptions.includes(roomTeacherFilter)
                ? roomTeacherFilter
                : 'ALL';
            const normalizedSearch = roomSearchQuery.trim().toLowerCase();
            const searchedRooms = eligibleRooms.filter((room) => {
              if (
                activeTeacherFilter !== 'ALL' &&
                (room.ownerName || '').trim() !== activeTeacherFilter
              ) {
                return false;
              }
              if (!normalizedSearch) return true;
              return (
                (room.topic || '').toLowerCase().includes(normalizedSearch) ||
                (room.testId || '').toLowerCase().includes(normalizedSearch) ||
                (room.ownerName || '').toLowerCase().includes(normalizedSearch)
              );
            });
            const visibleRooms = showAllRooms
              ? searchedRooms
              : searchedRooms.filter((room) => {
                  const isClosed = Boolean(room.endsAt && room.endsAt < nowMs);
                  const isAttempted = attemptedIds.has(
                    (room.testId || '').trim().toUpperCase()
                  );
                  return !isClosed && !isAttempted;
                });
            const hiddenCount = searchedRooms.length - visibleRooms.length;

            return (
              <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
                <div className="flex items-start justify-between gap-2 pb-3 mb-3 border-b border-slate-200">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {isCloudSynced ? 'Available Test Rooms' : 'Sample Test Rooms (Local)'}
                    </h3>
                    {studentClass.trim() ? (
                      <p className="text-[11px] text-indigo-700 font-medium mt-0.5">
                        Class: {studentClass.trim()}
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Add your class in profile to filter class-only tests
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAllRooms((prev) => !prev)}
                    className="px-2.5 py-1 text-[11px] font-semibold rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    {showAllRooms ? 'Active Only' : hiddenCount > 0 ? `Show All (${searchedRooms.length})` : 'Show All'}
                  </button>
                </div>

                {(eligibleRooms.length > 3 || teacherOptions.length > 1) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={roomSearchQuery}
                        onChange={(e) => setRoomSearchQuery(e.target.value)}
                        placeholder="Search subject or Test ID..."
                        className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-500 outline-none"
                      />
                    </div>
                    {teacherOptions.length > 1 && (
                      <select
                        value={activeTeacherFilter}
                        onChange={(e) => setRoomTeacherFilter(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-500 outline-none text-slate-700"
                      >
                        <option value="ALL">All Teachers ({eligibleRooms.length})</option>
                        {teacherOptions.map((teacher) => (
                          <option key={teacher} value={teacher}>
                            {teacher}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                {visibleRooms.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500 space-y-1.5">
                    <p className="font-medium text-slate-600">
                      {showAllRooms
                        ? 'No tests match your class or filter.'
                        : 'No pending tests for your class right now.'}
                    </p>
                    <p>
                      {!showAllRooms && hiddenCount > 0
                        ? `${hiddenCount} completed or closed test(s) hidden.`
                        : 'Have a private Test ID? Enter it in the form on the left.'}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto pr-1">
                    {visibleRooms.map((room) => {
                      const knownPass = sampleCredentials[room.testId.toUpperCase()];
                      const isClosed = Boolean(room.endsAt && room.endsAt < nowMs);
                      const isAttempted = attemptedIds.has(
                        (room.testId || '').trim().toUpperCase()
                      );
                      return (
                        <div
                          key={room.id}
                          className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {room.topic}
                            </p>
                            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                              {room.testId} · {room.questionsPerStudent} Qs · {room.durationMinutes} min
                              {room.ownerName ? ` · ${room.ownerName}` : ''}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              {room.targetClasses?.length ? (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                  {room.targetClasses.join(', ')}
                                </span>
                              ) : null}
                              {isAttempted && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                                  Completed
                                </span>
                              )}
                              {isClosed && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700">
                                  Closed
                                </span>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setEnteredTestId(room.testId);
                              if (knownPass) setEnteredTestPassword(knownPass);
                            }}
                            className="px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                          >
                            {knownPass ? 'Prefill Credentials' : 'Select ID'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900">
                  My Past Exam Results
                </h3>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {myPastResults.length} total
              </span>
            </div>

            {myPastResults.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No completed exams yet. Submitted exam scorecards appear here automatically.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto pr-1">
                {myPastResults.map((res, idx) => (
                  <div
                    key={res.id || `${res.testId}-${idx}`}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {res.topic}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        {res.testId} · {res.correctAnswers}/{res.totalQuestions} ({res.percentage}%) · {formatTime(res.timeTakenSeconds)}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-bold shrink-0 ${
                        res.passed ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {res.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" />
                      )}
                      <span>{res.passed ? 'PASSED' : 'FAILED'}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      </div>
    );
  }

  if (studentStep === 'cooldown') {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-xl border border-amber-300 overflow-hidden shadow-xs">
        <div className="bg-amber-600 text-white p-6 text-center">
          <div className="w-12 h-12 bg-white/20 rounded-lg flex items-center justify-center mx-auto mb-3">
            <Timer className="w-6 h-6 text-white" />
          </div>
          <h2 className="text-xl font-bold">1-Hour Re-Attempt Lock Active</h2>
          <p className="text-amber-100 text-xs mt-1 font-mono">
            Test ID: {enteredTestId.toUpperCase()}
          </p>
        </div>

        <div className="p-6 sm:p-8 text-center">
          <p className="text-sm text-slate-600 mb-5">
            You have already attempted this test within the last hour. Re-entry unlocks once the 60-minute cooldown ends:
          </p>

          <div className="inline-block bg-slate-900 text-white px-7 py-4 rounded-xl mb-6">
            <span className="text-xs text-slate-400 block mb-1">Time Remaining to Unlock</span>
            <span className="text-3xl font-mono font-bold text-amber-400 tabular-nums">
              {formatTime(cooldownSecondsLeft)}
            </span>
          </div>

          {lockedPreviousResult && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 mb-6 text-left text-sm">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200">
                <span className="font-semibold text-slate-900">Recorded Scorecard</span>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-bold ${
                    lockedPreviousResult.passed ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {lockedPreviousResult.passed ? 'PASSED' : 'FAILED'} · {lockedPreviousResult.percentage}%
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 font-mono tabular-nums">
                <div>
                  Score: <strong>{lockedPreviousResult.correctAnswers}/{lockedPreviousResult.totalQuestions}</strong>
                </div>
                <div>
                  Duration: <strong>{formatTime(lockedPreviousResult.timeTakenSeconds)}</strong>
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={resetStudentPortal}
            className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg transition-colors"
          >
            Return to Lobby
          </button>
        </div>
      </div>
    );
  }

  if (studentStep === 'testing' && testQuestions.length > 0) {
    const currentQ = testQuestions[currentQuestionIdx];
    const optionLetters = ['A', 'B', 'C', 'D'];

    const watermarkText = `${studentName || 'Student'} · ${studentRollNo || 'ID'} · ${
      activeRoom?.testId || 'EXAM'
    }`;

    return (
      <div
        className="fixed inset-0 z-40 bg-[#F8FAFC] overflow-y-auto flex flex-col nims-exam-protected relative"
        onCopy={(e) => e.preventDefault()}
        onCut={(e) => e.preventDefault()}
        onPaste={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
      >
        {/* Dynamic Anti-Photo Watermark Overlay */}
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none select-none z-50 overflow-hidden opacity-[0.045]"
        >
          <div className="grid grid-cols-3 gap-x-10 gap-y-20 -rotate-24 scale-125 py-10 px-6">
            {Array.from({ length: 18 }).map((_, idx) => (
              <div
                key={idx}
                className="text-xs sm:text-sm font-mono font-bold text-slate-900 whitespace-nowrap tracking-wide text-center"
              >
                {watermarkText}
              </div>
            ))}
          </div>
        </div>

        {/* Clean Fullscreen Exam Top Bar */}
        <div className="relative z-10 bg-white border-b border-slate-200 px-4 sm:px-8 h-14 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/assets/nims-logo.png"
              alt="NIMS Exam Portal Logo"
              className="h-7 w-auto object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 truncate">
                {studentName} · <span className="font-mono text-indigo-700">{studentRollNo}</span>
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                {activeRoom?.testId} · {activeRoom?.topic}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div
              className={`hidden sm:flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono font-semibold border tabular-nums ${
                tabWarnings >= 1
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-slate-50 text-slate-500 border-slate-200'
              }`}
              title="Monitored exam integrity limit (auto-submits on 2 violations)"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                {tabWarnings}/{maxViolations}
              </span>
            </div>
            {!isExamFullscreen && (
              <button
                type="button"
                onClick={onEnterFullscreen}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                title="Switch to Browser Fullscreen"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Full Screen</span>
              </button>
            )}
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono font-bold text-sm border tabular-nums ${
                timeRemaining <= 30
                  ? 'bg-rose-50 text-rose-700 border-rose-300'
                  : 'bg-indigo-50 text-indigo-700 border-indigo-200'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>{formatTime(timeRemaining)}</span>
            </div>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center px-4 py-6 sm:p-8">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={currentQuestionIdx}
              initial={{ opacity: 0, x: 36, scale: 0.985 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -36, scale: 0.985 }}
              transition={{
                type: 'spring',
                stiffness: 440,
                damping: 34,
                mass: 0.78,
                restDelta: 0.01,
                restSpeed: 0.5
              }}
              className="w-full max-w-3xl mx-auto bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs will-change-transform"
            >
          <div className="bg-slate-900 text-white px-6 py-4">
            <div className="flex items-center justify-between text-xs text-slate-300 mb-2.5">
              <span className="font-medium text-indigo-300">
                {activeRoom?.testId} · {activeRoom?.topic}
              </span>
              <span className="font-mono tabular-nums">
                Question <strong>{currentQuestionIdx + 1}</strong> of{' '}
                <strong>{testQuestions.length}</strong>
              </span>
            </div>
            <div className="w-full bg-slate-700 h-1.5 rounded-full overflow-hidden">
              <motion.div
                className="bg-indigo-500 h-full"
                initial={false}
                animate={{
                  width: `${((currentQuestionIdx + 1) / testQuestions.length) * 100}%`
                }}
                transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              />
            </div>
          </div>

          <div className="p-6 sm:p-8">
            <div className="mb-6 pb-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500">
                Time allotted per question:{' '}
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
                  {formatTime(perQuestionSeconds)}
                </span>
              </div>

              <div
                className={`px-3 py-1.5 rounded-lg font-mono font-semibold text-xs flex items-center gap-1.5 border tabular-nums ${
                  questionTimeLeft <= 5
                    ? 'bg-rose-50 text-rose-700 border-rose-300'
                    : 'bg-slate-50 text-slate-800 border-slate-200'
                }`}
              >
                <Timer className="w-3.5 h-3.5" />
                <span>Next in {formatTime(questionTimeLeft)}</span>
              </div>
            </div>

            <div className="mb-6">
              <p className="text-xs font-semibold text-indigo-700 mb-2">
                Question {currentQuestionIdx + 1}
              </p>
              <h3
                dir={isRtlText(currentQ.question) ? 'rtl' : 'ltr'}
                className={`text-lg sm:text-xl font-bold text-slate-900 leading-relaxed ${
                  isRtlText(currentQ.question) ? 'text-right' : 'text-left'
                }`}
              >
                <MathText text={currentQ.question} />
              </h3>
            </div>

            <div className="space-y-3">
              {currentQ.shuffledOptions.map((optionText, idx) => {
                const isSelected = selectedOptionIdx === idx;
                const optIsRtl = isRtlText(optionText);

                return (
                  <motion.button
                    key={idx}
                    type="button"
                    whileTap={{ scale: 0.992 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                    onClick={() => setSelectedOptionIdx(idx)}
                    className={`w-full p-4 rounded-lg border transition-colors flex items-center gap-3.5 ${
                      optIsRtl ? 'flex-row-reverse text-right' : 'text-left'
                    } ${
                      isSelected
                        ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <span
                      dir="ltr"
                      className={`w-8 h-8 rounded-md flex items-center justify-center font-mono font-bold text-sm shrink-0 ${
                        isSelected
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {optionLetters[idx]}
                    </span>
                    <span
                      dir={optIsRtl ? 'rtl' : 'auto'}
                      className="font-medium text-sm sm:text-base leading-relaxed flex-1 min-w-0"
                    >
                      <MathText text={optionText} />
                    </span>
                  </motion.button>
                );
              })}
            </div>

            {/* Question Navigator Jump Grid */}
            <div className="mt-6 pt-4 border-t border-slate-100">
              <div className={`flex items-center justify-between gap-2 mb-2.5 flex-wrap ${isUiUr ? 'flex-row-reverse' : ''}`}>
                <div className={`flex items-center gap-1.5 text-xs font-bold text-slate-700 ${isUiUr ? 'font-urdu text-sm flex-row-reverse' : ''}`}>
                  <Grid3X3 className="w-3.5 h-3.5 text-indigo-600" />
                  <span>{uiText.questionNavigator}</span>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600 inline-block" /> {uiText.navCurrent}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" /> {uiText.navAnswered}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 inline-block" /> {uiText.navPending}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {testQuestions.map((_, qIdx) => {
                  const isCurrent = qIdx === currentQuestionIdx;
                  const savedAns = isCurrent ? selectedOptionIdx : userAnswers[qIdx];
                  const isAnswered = savedAns !== null && savedAns !== undefined && savedAns >= 0;
                  return (
                    <button
                      key={qIdx}
                      type="button"
                      disabled={isSubmittingTest}
                      onClick={() => handleJumpToQuestion(qIdx)}
                      className={`w-8 h-8 rounded-md text-xs font-mono font-bold transition-colors border cursor-pointer ${
                        isCurrent
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : isAnswered
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {qIdx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={isSubmittingTest}
                onClick={handleQuitAndSubmitTest}
                className={`px-4 py-2.5 rounded-lg font-semibold text-xs sm:text-sm text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer ${isUiUr ? 'font-urdu' : ''}`}
              >
                <LogOut className="w-4 h-4" />
                <span>{uiText.quitAndSubmit}</span>
              </button>

              <button
                type="button"
                disabled={selectedOptionIdx === null || isSubmittingTest}
                onClick={handleNextQuestion}
                className={`px-6 py-2.5 rounded-lg font-semibold text-sm flex items-center gap-2 transition-colors ${isUiUr ? 'font-urdu' : ''} ${
                  selectedOptionIdx === null
                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    : currentQuestionIdx + 1 === testQuestions.length
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                    : 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                }`}
              >
                <span>
                  {currentQuestionIdx + 1 === testQuestions.length
                    ? uiText.finishAndSubmit
                    : uiText.nextQuestion}
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
        </div>
      </div>
    );
  }

  if (studentStep === 'result' && activeResult) {
    return (
      <>
      <div className="max-w-3xl mx-auto bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div
          className={`p-6 sm:p-8 text-center text-white ${
            activeResult.passed ? 'bg-emerald-700' : 'bg-rose-700'
          }`}
        >
          <p className={`text-xs font-semibold uppercase tracking-wider text-white/80 mb-2 ${isUiUr ? 'font-urdu text-sm tracking-normal' : ''}`}>
            {uiText.scorecardHeader}
          </p>
          <div className="w-14 h-14 bg-white/15 rounded-xl flex items-center justify-center mx-auto mb-3">
            {activeResult.passed ? (
              <Award className="w-8 h-8 text-white" />
            ) : (
              <XCircle className="w-8 h-8 text-white" />
            )}
          </div>
          <p className={`text-xs font-bold uppercase tracking-widest mb-1 ${isUiUr ? 'font-urdu text-base tracking-normal' : ''}`}>
            {activeResult.passed ? uiText.passedAssessment : uiText.failedAssessment}
          </p>
          <h2 className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums">
            {activeResult.percentage}% {uiText.scoreLabel}
          </h2>
          <p className="text-white/90 text-sm mt-2">
            {activeResult.passed
              ? `Congratulations ${activeResult.studentName}. You met the ${
                  activeResult.passingPercentage || 80
                }% passing requirement.`
              : `A minimum of ${
                  activeResult.passingPercentage || 80
                }% is required to pass this assessment.`}
          </p>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-6 border-b border-slate-200 text-sm">
            <div>
              <span className={`text-slate-500 block text-xs ${isUiUr ? 'font-urdu' : ''}`}>{uiText.studentName}</span>
              <span className="font-semibold text-slate-900">{activeResult.studentName}</span>
            </div>
            <div>
              <span className={`text-slate-500 block text-xs ${isUiUr ? 'font-urdu' : ''}`}>{uiText.rollNumber}</span>
              <span className="font-semibold font-mono text-indigo-700">
                {activeResult.studentRollNo}
                {activeResult.studentClass ? (
                  <span className="font-sans text-slate-600 font-normal">
                    {' '}· {activeResult.studentClass}
                  </span>
                ) : null}
              </span>
            </div>
            <div>
              <span className={`text-slate-500 block text-xs ${isUiUr ? 'font-urdu' : ''}`}>{uiText.testId}</span>
              <span className="font-semibold font-mono text-slate-800">{activeResult.testId}</span>
            </div>
            <div>
              <span className={`text-slate-500 block text-xs ${isUiUr ? 'font-urdu' : ''}`}>{uiText.subject}</span>
              <span className="font-semibold text-slate-900">
                <MathText text={activeResult.topic} />
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 text-center">
            <div className="p-4 rounded-lg border border-slate-200">
              <span className={`text-xs text-slate-500 block mb-1 ${isUiUr ? 'font-urdu' : ''}`}>{uiText.correctAnswers}</span>
              <span className="text-xl sm:text-2xl font-bold text-emerald-700 font-mono tabular-nums">
                {activeResult.correctAnswers}/{activeResult.totalQuestions}
              </span>
            </div>
            <div className="p-4 rounded-lg border border-slate-200">
              <span className={`text-xs text-slate-500 block mb-1 ${isUiUr ? 'font-urdu' : ''}`}>{uiText.timeTaken}</span>
              <span className="text-xl sm:text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {formatTime(activeResult.timeTakenSeconds)}
              </span>
            </div>
            <div className="p-4 rounded-lg border border-slate-200">
              <span className={`text-xs text-slate-500 block mb-1 ${isUiUr ? 'font-urdu' : ''}`}>{uiText.outcome}</span>
              <span
                className={`text-xl font-bold inline-flex items-center gap-1.5 ${
                  activeResult.passed ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {activeResult.passed ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : (
                  <XCircle className="w-5 h-5" />
                )}
                <span className={isUiUr ? 'font-urdu' : ''}>
                  {activeResult.passed ? uiText.pass : uiText.fail}
                </span>
              </span>
            </div>
          </div>

          {activeResult.autoSubmittedReason && activeResult.autoSubmittedReason !== 'Completed' && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>{uiText.submissionNote}:</strong> {activeResult.autoSubmittedReason}
              </span>
            </div>
          )}

          {activeResult.allowAnswerReview === false ? (
            <div className={`p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 flex items-center gap-2 ${isUiUr ? 'font-urdu flex-row-reverse text-right' : ''}`}>
              <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0" />
              <span>{uiText.reviewDisabled}</span>
            </div>
          ) : (
            activeResult.answerBreakdown &&
            activeResult.answerBreakdown.length > 0 && (
              <div className="border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setShowBreakdown((prev) => !prev)}
                  className={`w-full flex items-center justify-between text-sm font-semibold text-slate-800 hover:text-indigo-700 py-1 cursor-pointer nims-print-hide ${isUiUr ? 'font-urdu flex-row-reverse' : ''}`}
                >
                  <span>
                    {uiText.reviewBreakdown} ({activeResult.answerBreakdown.length} {uiText.questionsWord})
                  </span>
                  {showBreakdown ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>

                {showBreakdown && (
                  <div className="mt-3 space-y-2.5">
                    {activeResult.answerBreakdown.map((item, idx) => {
                      const qRtl = isRtlText(item.question);
                      return (
                        <div
                          key={idx}
                          dir={qRtl ? 'rtl' : 'ltr'}
                          className={`p-3.5 rounded-lg border text-sm nims-print-avoid-break ${
                            qRtl ? 'text-right' : 'text-left'
                          } ${
                            item.isCorrect
                              ? 'bg-emerald-50/50 border-emerald-200'
                              : 'bg-rose-50/50 border-rose-200'
                          }`}
                        >
                          <p className="font-semibold text-slate-900 mb-1.5 flex items-baseline gap-2">
                            <span dir="ltr" className="font-mono text-xs text-slate-500 shrink-0">
                              {idx + 1}.
                            </span>
                            <span className="flex-1 min-w-0">
                              <MathText text={item.question} />
                            </span>
                          </p>
                          <p className="text-xs text-slate-700">
                            {uiText.yourAnswer}:{' '}
                            <strong className={item.isCorrect ? 'text-emerald-700' : 'text-rose-700'}>
                              <MathText text={item.selectedOption} />
                            </strong>
                          </p>
                          {!item.isCorrect && (
                            <p className="text-xs text-emerald-800 mt-1">
                              {uiText.correctAnswer}:{' '}
                              <strong>
                                <MathText text={item.correctOption} />
                              </strong>
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 nims-print-hide">
            {activeResult.passed && (
              <button
                type="button"
                onClick={() => setShowCertificateModal(true)}
                className={`flex-1 py-2.5 px-4 bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer ${isUiUr ? 'font-urdu' : ''}`}
              >
                <Award className="w-4 h-4" />
                <span>{uiText.viewCertificate}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                try {
                  window.print();
                } catch {
                  // Ignore print errors in restricted contexts
                }
              }}
              className={`flex-1 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer ${isUiUr ? 'font-urdu' : ''}`}
            >
              <Printer className="w-4 h-4" />
              <span>{uiText.printScorecard}</span>
            </button>
            <button
              type="button"
              onClick={resetStudentPortal}
              className={`flex-1 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer ${isUiUr ? 'font-urdu' : ''}`}
            >
              <LogOut className="w-4 h-4" />
              <span>{uiText.returnToLobby}</span>
            </button>
          </div>
        </div>
      </div>

      {showCertificateModal && (
        <PassCertificateModal
          result={activeResult}
          onClose={() => setShowCertificateModal(false)}
        />
      )}
      </>
    );
  }

    return null;
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={studentStep}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      >
        {renderStep()}
      </motion.div>
    </AnimatePresence>
  );
};
