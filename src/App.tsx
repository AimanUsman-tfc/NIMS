import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  User
} from 'firebase/auth';
import {
  doc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  getDoc,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  collection,
  writeBatch
} from 'firebase/firestore';
import {
  ShieldCheck,
  Clock,
  AlertTriangle,
  LogOut,
  EyeOff,
  Languages
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  ADMIN_CONSOLE_EMAIL,
  isAdminConsoleEmail,
  OperationType,
  getFirestoreErrorMessage,
  handleFirestoreError,
  signOutAndClearCache
} from './firebase';
import { usePortalData } from './hooks/usePortalData';
import {
  fetchExamQuestions,
  fetchStudentResults,
  isTestIdTaken,
  sortNewestFirst,
  studentResultsByEmailQuery,
  studentResultsQuery,
  studentRoomsQuery
} from './services/portalQueries';
import { uploadPendingResult } from './services/resultUpload';
import { addPendingResult, readPendingResults, type PendingResult } from './utils/resultOutbox';
import { COOLDOWN_MS } from './data/seedData';
import {
  formatTime,
  isValidRollNo,
  normalizeRollNo,
  parseAiMcqText,
  ParsedMcq,
  sha256Hex,
  shuffleArray
} from './utils/examHelpers';
import { normalizeQuestionKey } from './utils/pdfMcqParser';
import {
  computeIntegrityStatus,
  doesRoomMatchStudentClass,
  FAST_ANSWER_THRESHOLD_MS,
  formatViolationTimestamp,
  getDeviceSummary,
  getOrCreateTabSessionId,
  MAX_EXAM_VIOLATIONS,
  normalizeClassTag,
  parseTargetClassesInput
} from './utils/antiCheat';
import { DataStatusBanner } from './components/DataStatusBanner';
import { StudentPortal } from './components/StudentPortal';
import { TeacherPortal } from './components/TeacherPortal';
import { AdminPortal } from './components/AdminPortal';
import { getUiText, readSavedUiLang, saveUiLang, type UiLang } from './utils/i18n';
import {
  clearExamDraft,
  loadExamDraft,
  saveExamDraft,
  type ExamDraftState
} from './utils/examDraft';
import type {
  AdminTab,
  ClassProgramItem,
  ExamResult,
  FacultyAdmin,
  FacultyInvite,
  LoggedInAdmin,
  PowerAdminConfig,
  Question,
  ShuffledQuestion,
  StudentAuthMode,
  StudentProfile,
  StudentStep,
  TeacherTab,
  TestRoom,
  ToastMessage,
  ToastType,
  ViewMode
} from './types';

export default function App() {
  // Firebase Auth & Role State
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  const [isPowerFirebaseAdmin, setIsPowerFirebaseAdmin] = useState(false);

  // Core Data State (collections come from usePortalData below)
  const [pendingExamDraft, setPendingExamDraft] = useState<ExamDraftState | null>(null);
  const [pendingResults, setPendingResults] = useState<PendingResult[]>([]);
  const [studentProfiles, setStudentProfiles] = useState<Record<string, StudentProfile>>({});

  // Role-Based Admin Config State
  const [firebaseTeacherInvite, setFirebaseTeacherInvite] = useState<FacultyInvite | null>(null);

  // Navigation & Toast State
  const [viewMode, setViewMode] = useState<ViewMode>('student');
  const [toastMessage, setToastMessage] = useState<ToastMessage | null>(null);
  const [uiLang, setUiLang] = useState<UiLang>(() => readSavedUiLang());
  const uiText = useMemo(() => getUiText(uiLang), [uiLang]);

  const toggleUiLang = useCallback(() => {
    setUiLang((prev) => {
      const next: UiLang = prev === 'en' ? 'ur' : 'en';
      saveUiLang(next);
      return next;
    });
  }, []);

  // Student Portal State
  const [studentStep, setStudentStep] = useState<StudentStep>('login');
  const [studentAuthMode, setStudentAuthMode] = useState<StudentAuthMode>('signin');
  const [studentEmail, setStudentEmail] = useState('');
  const [studentPasswordInput, setStudentPasswordInput] = useState('');
  const [isAuthenticatingStudent, setIsAuthenticatingStudent] = useState(false);
  const [isProfileSavedForEmail, setIsProfileSavedForEmail] = useState(false);
  const [isStudentSuspended, setIsStudentSuspended] = useState(false);
  const [resetEmailSentTo, setResetEmailSentTo] = useState('');

  const [studentName, setStudentName] = useState('');
  const [studentRollNo, setStudentRollNo] = useState('');
  const [studentClass, setStudentClass] = useState('');
  const [enteredTestId, setEnteredTestId] = useState('');
  const [enteredTestPassword, setEnteredTestPassword] = useState('');
  const [activeRoom, setActiveRoom] = useState<TestRoom | null>(null);
  const [isJoiningRoom, setIsJoiningRoom] = useState(false);
  const [formError, setFormError] = useState('');

  // Cooldown Lock State
  const [cooldownEndsAt, setCooldownEndsAt] = useState<number | null>(null);
  const [cooldownSecondsLeft, setCooldownSecondsLeft] = useState(0);
  const [lockedPreviousResult, setLockedPreviousResult] = useState<ExamResult | null>(null);

  // Active Exam Engine State
  const [testQuestions, setTestQuestions] = useState<ShuffledQuestion[]>([]);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [selectedOptionIdx, setSelectedOptionIdx] = useState<number | null>(null);
  const [userAnswers, setUserAnswers] = useState<number[]>([]);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [perQuestionSeconds, setPerQuestionSeconds] = useState(60);
  const [questionTimeLeft, setQuestionTimeLeft] = useState(60);
  const [testStartTime, setTestStartTime] = useState<number | null>(null);
  const [tabWarnings, setTabWarnings] = useState(0);
  const [showCheatingModal, setShowCheatingModal] = useState(false);
  const [isSubmittingTest, setIsSubmittingTest] = useState(false);
  const [activeResult, setActiveResult] = useState<ExamResult | null>(null);

  // Refs for Anti-Cheating & Timers
  const isTestActiveRef = useRef(false);
  const warningsRef = useRef(0);
  const isSubmittingRef = useRef(false);
  const examStartedAtMsRef = useRef(0);
  const lastViolationAtMsRef = useRef(0);
  const showCheatingModalRef = useRef(false);
  const violationLogRef = useRef<string[]>([]);
  const minorEventsRef = useRef(0);
  const fastAnswersRef = useRef(0);
  const questionEnteredAtRef = useRef(0);
  const hadNativeFullscreenRef = useRef(false);
  const examBaseSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
  const resizeCheckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentSessionIdRef = useRef('');
  const currentDeviceInfoRef = useRef('');
  const testStateRef = useRef<{
    studentEmail: string;
    studentName: string;
    studentRollNo: string;
    studentClass: string;
    activeRoom: TestRoom | null;
    testQuestions: ShuffledQuestion[];
    userAnswers: number[];
    selectedOptionIdx: number | null;
    currentQuestionIdx: number;
    testStartTime: number | null;
  }>({
    studentEmail: '',
    studentName: '',
    studentRollNo: '',
    studentClass: '',
    activeRoom: null,
    testQuestions: [],
    userAnswers: [],
    selectedOptionIdx: null,
    currentQuestionIdx: 0,
    testStartTime: null
  });
  const questionTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Admin Portal State
  const [loggedInAdmin, setLoggedInAdmin] = useState<LoggedInAdmin | null>(null);
  const [initPowerName, setInitPowerName] = useState('');
  const [initPowerEmail, setInitPowerEmail] = useState('');
  const [initPowerPass, setInitPowerPass] = useState('');
  const [initPowerRecoveryKey, setInitPowerRecoveryKey] = useState('');
  const [adminIdentifierInput, setAdminIdentifierInput] = useState('');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [adminLoginError, setAdminLoginError] = useState('');
  const [showPowerResetView, setShowPowerResetView] = useState(false);
  const [resetPowerEmailInput, setResetPowerEmailInput] = useState('');
  const [resetPowerKeyInput, setResetPowerKeyInput] = useState('');
  const [resetPowerNewPassInput, setResetPowerNewPassInput] = useState('');
  const [resetPowerNewKeyInput, setResetPowerNewKeyInput] = useState('');
  const [adminTab, setAdminTab] = useState<AdminTab>('results');
  const [teacherTab, setTeacherTab] = useState<TeacherTab>('results');
  const [selectedSubmissionModal, setSelectedSubmissionModal] = useState<ExamResult | null>(null);

  // Teacher Portal Login State
  const [teacherIdentifierInput, setTeacherIdentifierInput] = useState('');
  const [teacherPassInput, setTeacherPassInput] = useState('');
  const [teacherLoginError, setTeacherLoginError] = useState('');

  // Power Admin: Manage Faculty Admins
  const [newSubName, setNewSubName] = useState('');
  const [newSubEmail, setNewSubEmail] = useState('');
  const [newSubPass, setNewSubPass] = useState('');
  const [newSubDept, setNewSubDept] = useState('');
  const [resetSubId, setResetSubId] = useState<string | null>(null);
  const [resetSubNewPass, setResetSubNewPass] = useState('');
  const [powerNewPassInput, setPowerNewPassInput] = useState('');
  const [powerNewRecoveryKeyInput, setPowerNewRecoveryKeyInput] = useState('');

  // Power Admin: Manage Student Accounts
  const [editingStudentProfile, setEditingStudentProfile] = useState<StudentProfile | null>(null);
  const [stuNameInput, setStuNameInput] = useState('');
  const [stuClassInput, setStuClassInput] = useState('');
  const [stuRollNoInput, setStuRollNoInput] = useState('');
  const [stuIdInput, setStuIdInput] = useState('');
  const [stuEmailInput, setStuEmailInput] = useState('');
  const [stuPassInput, setStuPassInput] = useState('');
  const [stuStatusInput, setStuStatusInput] = useState<'active' | 'suspended'>('active');
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [confirmDeleteStudentId, setConfirmDeleteStudentId] = useState<string | null>(null);
  const [syncingStudentResultsKey, setSyncingStudentResultsKey] = useState<string | null>(null);
  const [syncingAllStudentResults, setSyncingAllStudentResults] = useState(false);

  // Official Classes / Programs registry (single doc: app_settings/classes)
  const [classPrograms, setClassPrograms] = useState<ClassProgramItem[]>([]);
  const [isSavingClasses, setIsSavingClasses] = useState(false);
  const [isRenamingClassSync, setIsRenamingClassSync] = useState(false);
  const [studentClassFilter, setStudentClassFilter] = useState('ALL');

  // Admin: Create Test Room Form
  const [newRoomId, setNewRoomId] = useState('');
  const [newRoomPass, setNewRoomPass] = useState('');
  const [newRoomTopic, setNewRoomTopic] = useState('');
  const [newRoomTopics, setNewRoomTopics] = useState<string[]>([]);
  const [newRoomQCount, setNewRoomQCount] = useState(5);
  const [newRoomDuration, setNewRoomDuration] = useState(5);
  const [newRoomPassPct, setNewRoomPassPct] = useState(80);
  const [newRoomSingleAttempt, setNewRoomSingleAttempt] = useState(false);
  const [newRoomStartsAt, setNewRoomStartsAt] = useState('');
  const [newRoomEndsAt, setNewRoomEndsAt] = useState('');
  const [newRoomTargetClasses, setNewRoomTargetClasses] = useState('');
  const [newRoomHideFromList, setNewRoomHideFromList] = useState(false);
  const [newRoomAllowReview, setNewRoomAllowReview] = useState(true);

  // Admin: Results Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTestId, setFilterTestId] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterClass, setFilterClass] = useState('ALL');
  const [filterInstructorKey, setFilterInstructorKey] = useState('ALL');

  // Admin: Question Bank & Smart AI Paste
  const [qEntryMode, setQEntryMode] = useState<'ai' | 'pdf' | 'single'>('ai');
  const [targetTopic, setTargetTopic] = useState('');
  const [customTopicInput, setCustomTopicInput] = useState('');
  const [aiPasteText, setAiPasteText] = useState('');
  const [newQText, setNewQText] = useState('');
  const [newQOptions, setNewQOptions] = useState(['', '', '', '']);
  const [newQCorrect, setNewQCorrect] = useState(0);

  const showToast = useCallback((msg: string, type: ToastType = 'info') => {
    setToastMessage({ msg, type });
    setTimeout(() => setToastMessage(null), 4000);
  }, []);

  const resetDashboardFilters = useCallback(() => {
    setSearchQuery('');
    setFilterTestId('ALL');
    setFilterStatus('ALL');
    setFilterClass('ALL');
    setFilterInstructorKey('ALL');
  }, []);

  const [isExamFullscreen, setIsExamFullscreen] = useState(false);

  const enterExamFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && el.requestFullscreen) {
        const res = el.requestFullscreen();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Browser/iframe blocked native fullscreen; full-viewport focus overlay remains active
          });
        }
      }
    } catch {
      // Ignore fullscreen restrictions
    }
  }, []);

  const exitExamFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        const res = document.exitFullscreen();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Ignore fullscreen exit errors
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFullscreenChange = () => {
      setIsExamFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const sharedTestId = params.get('testId');
    if (sharedTestId) {
      setEnteredTestId(sharedTestId.trim().toUpperCase());
    }
  }, []);

  // ==========================================
  // 1. FIREBASE AUTHENTICATION OBSERVER
  // ==========================================
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      // Data loads once the role is known, never first as a student and then again as a teacher
      setAuthReady(false);
      setUser(currentUser);
      setIsFirebaseAdmin(false);
      setIsPowerFirebaseAdmin(false);
      setFirebaseTeacherInvite(null);
      if (currentUser) {
        const emailLower = (currentUser.email || '').trim().toLowerCase();
        const isBootstrapped =
          currentUser.emailVerified && isAdminConsoleEmail(emailLower);

        // A failed lookup leaves the account a student: these documents exist only for staff
        const [adminDoc, inviteSnap] = await Promise.all([
          getDoc(doc(db, 'admins', currentUser.uid)).catch(() => null),
          currentUser.emailVerified && emailLower
            ? getDoc(doc(db, 'faculty_invites', emailLower)).catch(() => null)
            : null
        ]);
        if (auth.currentUser?.uid !== currentUser.uid) return;

        const adminRoleData = adminDoc?.data() as { role?: string; name?: string } | undefined;
        const invite = inviteSnap?.data() as FacultyInvite | undefined;
        const inviteData = invite?.status === 'active' ? invite : null;

        const isPower =
          isBootstrapped ||
          (adminRoleData?.role === 'power' && isAdminConsoleEmail(emailLower));
        const isAdmin = isPower || Boolean(adminRoleData) || Boolean(inviteData);
        // A sign-in handler may have set the role already, so a late lookup must not remove it
        setFirebaseTeacherInvite((prev) => prev || inviteData);
        setIsPowerFirebaseAdmin((prev) => prev || isPower);
        setIsFirebaseAdmin((prev) => prev || isAdmin);

        if (emailLower) {
          setStudentEmail(emailLower);
        }
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // ==========================================
  // 2. FIRESTORE DATA OF THE OPEN SCREEN
  // ==========================================
  const {
    testRooms,
    setTestRooms,
    questions,
    setQuestions,
    submissions,
    setSubmissions,
    examSessions,
    setExamSessions,
    facultyAdmins,
    setFacultyAdmins,
    studentProfilesDocs,
    setStudentProfilesDocs,
    studentDirectoryDocs,
    setStudentDirectoryDocs,
    powerAdminConfig,
    setPowerAdminConfig,
    isLoaded,
    hasMoreResults,
    isLoadingMoreResults,
    loadMoreResults,
    loadAllResults,
    loadProblem
  } = usePortalData({
    user,
    authReady,
    isFirebaseAdmin,
    isPowerFirebaseAdmin,
    loggedInAdmin,
    viewMode,
    studentStep,
    teacherTab,
    adminTab,
    filterTestId
  });

  const refreshPendingResults = useCallback(() => {
    setPendingResults(user ? readPendingResults(user.uid) : []);
  }, [user]);

  // Send exams that were finished while the database could not be reached
  useEffect(() => {
    refreshPendingResults();
    if (!user) return;
    for (const pending of readPendingResults(user.uid)) {
      void uploadPendingResult(db, user.uid, pending, refreshPendingResults);
    }
  }, [user, refreshPendingResults]);

  // Single compact doc listener for official Class / Program list (1 read unit per session)
  useEffect(() => {
    if (!authReady || !user) return;
    const unsubClasses = onSnapshot(
      doc(db, 'app_settings', 'classes'),
      (snap) => {
        if (snap.exists()) {
          const raw = snap.data()?.items;
          if (Array.isArray(raw)) {
            const parsed: ClassProgramItem[] = raw
              .filter((x) => x && typeof x.name === 'string' && x.name.trim().length > 0)
              .map((x, idx) => ({
                id: typeof x.id === 'string' && x.id.trim() ? x.id : `cls-${idx}`,
                name: x.name.trim().slice(0, 80),
                active: x.active !== false
              }));
            setClassPrograms(parsed);
          }
        }
      },
      (err) => console.warn('Could not load official class list:', err)
    );
    return () => unsubClasses();
  }, [authReady, user]);

  const activeClassNames = useMemo(
    () => classPrograms.filter((c) => c.active).map((c) => c.name),
    [classPrograms]
  );

  const allRegisteredClassNames = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const c of classPrograms) {
      const k = normalizeClassTag(c.name);
      if (k && !seen.has(k)) {
        seen.add(k);
        out.push(c.name);
      }
    }
    return out;
  }, [classPrograms]);

  // The student's own account: profile and suspension status
  const isStudentView = viewMode === 'student';
  useEffect(() => {
    if (!authReady || !user || !isStudentView) return;

    // Sync Own Student Profile
    const ownEmailLower = (user.email || '').trim().toLowerCase();
    const unsubOwnProfile = onSnapshot(
      doc(db, 'student_profiles', user.uid),
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() as StudentProfile;
          const key = (data.email || ownEmailLower || '').trim().toLowerCase();
          if (key) {
            setStudentProfiles((prev) => {
              const existing = prev[key];
              if (existing && (existing.updatedAt || 0) > (data.updatedAt || 0)) {
                return prev;
              }
              return { ...prev, [key]: { id: docSnap.id, ...data } };
            });
          }
          if (data.status === 'suspended') {
            setIsStudentSuspended(true);
          }
          setStudentName((prev) => data.name || prev);
          setStudentRollNo((prev) => data.rollNo || prev);
          setStudentClass((prev) => data.className || prev);
          if (data.name && data.rollNo) {
            setIsProfileSavedForEmail(true);
          }
        }
      },
      (err) => console.error('Loading the student profile failed:', err)
    );

    // Sync Admin-managed student directory entry for current verified student email
    let unsubOwnDirectory: (() => void) | undefined;
    if (user.emailVerified && ownEmailLower) {
      unsubOwnDirectory = onSnapshot(
        doc(db, 'student_directory', ownEmailLower),
        (dirSnap) => {
          if (dirSnap.exists()) {
            const dirData = dirSnap.data() as StudentProfile;
            setStudentProfiles((prev) => ({
              ...prev,
              [ownEmailLower]: { id: dirSnap.id, ...dirData }
            }));
            if (dirData.status === 'suspended') {
              setIsStudentSuspended(true);
              setFormError(
                `Your student account has been suspended by Admin (${ADMIN_CONSOLE_EMAIL}).`
              );
              setStudentStep((prev) => (prev === 'registration' ? 'login' : prev));
            } else {
              setIsStudentSuspended(false);
            }
            setStudentName(dirData.name || '');
            setStudentRollNo(dirData.rollNo || '');
            setStudentClass(dirData.className || '');
            if (dirData.name && dirData.rollNo) {
              setIsProfileSavedForEmail(true);
            }
          } else {
            setIsStudentSuspended(false);
          }
        },
        () => {
          // Ignore directory read errors for non-verified/guest sessions
        }
      );
    }

    return () => {
      unsubOwnProfile();
      unsubOwnDirectory?.();
    };
  }, [authReady, user, isStudentView]);

  const studentDirectoryList = useMemo(() => {
    const mergedMap = new Map<string, StudentProfile>();
    const allItems = [...studentProfilesDocs, ...studentDirectoryDocs];

    for (const item of allItems) {
      const key = (item.email || item.id || '').trim().toLowerCase();
      if (!key) continue;
      const existing = mergedMap.get(key);
      if (!existing) {
        mergedMap.set(key, item);
      } else {
        const useItem = (item.updatedAt || 0) >= (existing.updatedAt || 0);
        const preferredUid =
          item.uid && item.uid !== 'pending' && item.uid !== 'guest-preview'
            ? item.uid
            : existing.uid;
        const preferredId =
          item.id && !item.id.includes('@')
            ? item.id
            : existing.id && !existing.id.includes('@')
            ? existing.id
            : item.id || existing.id;
        mergedMap.set(key, {
          ...(useItem ? existing : item),
          ...(useItem ? item : existing),
          id: preferredId,
          uid: preferredUid || 'pending'
        });
      }
    }

    const list = Array.from(mergedMap.values());
    list.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
    return list;
  }, [studentProfilesDocs, studentDirectoryDocs]);

  useEffect(() => {
    if (studentDirectoryList.length === 0) return;
    setStudentProfiles((prev) => {
      const next = { ...prev };
      for (const s of studentDirectoryList) {
        const key = (s.email || '').trim().toLowerCase();
        if (key) {
          next[key] = s;
        }
      }
      return next;
    });
  }, [studentDirectoryList]);

  const getFacultyKey = (faculty: FacultyAdmin) =>
    (faculty.identifier || faculty.name || '').trim().toLowerCase();

  const doesAdminOwnItem = useCallback(
    (
      item: { ownerUid?: string; ownerKey?: string; ownerEmail?: string; ownerName?: string },
      admin: LoggedInAdmin
    ) => {
      if (admin.uid && item.ownerUid && item.ownerUid.trim() === admin.uid.trim()) {
        return true;
      }
      const adminKeys = new Set(
        [admin.identifier, admin.email, admin.name]
          .filter(Boolean)
          .map((val) => val!.trim().toLowerCase())
      );
      const itemKeys = [item.ownerKey, item.ownerEmail, item.ownerName]
        .filter(Boolean)
        .map((val) => val!.trim().toLowerCase());
      return itemKeys.some((k) => adminKeys.has(k));
    },
    []
  );

  const scopedQuestions = useMemo(() => {
    if (!loggedInAdmin || loggedInAdmin.role === 'power') return questions;
    return questions.filter((q) => doesAdminOwnItem(q, loggedInAdmin));
  }, [questions, loggedInAdmin, doesAdminOwnItem]);

  const scopedTopics = useMemo(() => {
    const topicSet = new Set(scopedQuestions.map((q) => q.topic).filter(Boolean));
    return Array.from(topicSet);
  }, [scopedQuestions]);

  const scopedTestRooms = useMemo(() => {
    if (!loggedInAdmin || loggedInAdmin.role === 'power') return testRooms;
    return testRooms.filter((r) => doesAdminOwnItem(r, loggedInAdmin));
  }, [testRooms, loggedInAdmin, doesAdminOwnItem]);

  const scopedSubmissions = useMemo(() => {
    if (!loggedInAdmin || loggedInAdmin.role === 'power') return submissions;
    const myRoomIds = new Set(
      testRooms
        .filter((r) => doesAdminOwnItem(r, loggedInAdmin))
        .map((r) => (r.testId || '').trim().toUpperCase())
        .filter(Boolean)
    );
    return submissions.filter((sub) => {
      return (
        doesAdminOwnItem(sub, loggedInAdmin) ||
        myRoomIds.has((sub.testId || '').trim().toUpperCase())
      );
    });
  }, [submissions, testRooms, loggedInAdmin, doesAdminOwnItem]);

  const scopedExamSessions = useMemo(() => {
    if (!loggedInAdmin || loggedInAdmin.role === 'power') return examSessions;
    const myRoomIds = new Set(
      testRooms
        .filter((r) => doesAdminOwnItem(r, loggedInAdmin))
        .map((r) => (r.testId || '').trim().toUpperCase())
        .filter(Boolean)
    );
    return examSessions.filter((sess) => myRoomIds.has((sess.testId || '').trim().toUpperCase()));
  }, [examSessions, testRooms, loggedInAdmin, doesAdminOwnItem]);

  // Detect any unexpired crash-recovery draft for the current student
  useEffect(() => {
    if (!authReady) return;
    if (studentStep === 'testing' || studentStep === 'result') return;
    const uidKey = user?.uid || 'guest';
    const found = loadExamDraft(uidKey);
    if (found) {
      const alreadySubmitted = submissions.some(
        (sub) =>
          (sub.testId || '').trim().toUpperCase() === (found.activeRoom.testId || '').trim().toUpperCase() &&
          (sub.startedAt || 0) >= found.testStartTime - 5000
      );
      if (alreadySubmitted) {
        clearExamDraft(uidKey);
        setPendingExamDraft(null);
      } else {
        setPendingExamDraft(found);
      }
    } else {
      setPendingExamDraft(null);
    }
  }, [authReady, user, studentStep, submissions]);

  // Auto-save active exam progress locally for crash recovery
  useEffect(() => {
    if (viewMode !== 'student' || studentStep !== 'testing' || !activeRoom || testQuestions.length === 0 || !testStartTime) {
      return;
    }
    const uidKey = user?.uid || 'guest';
    const totalSec = Math.max(10, Number(activeRoom.durationMinutes || 5) * 60);
    saveExamDraft({
      version: 1,
      userUid: uidKey,
      studentEmail,
      studentName,
      studentRollNo,
      studentClass,
      activeRoom,
      testQuestions,
      userAnswers,
      selectedOptionIdx,
      currentQuestionIdx,
      perQuestionSeconds,
      testStartTime,
      examEndsAt: testStartTime + totalSec * 1000,
      tabWarnings,
      violationLog: violationLogRef.current,
      minorEventsCount: minorEventsRef.current,
      fastAnswersCount: fastAnswersRef.current,
      sessionId: currentSessionIdRef.current,
      savedAt: Date.now()
    });
  }, [
    viewMode,
    studentStep,
    user,
    activeRoom,
    testQuestions,
    userAnswers,
    selectedOptionIdx,
    currentQuestionIdx,
    perQuestionSeconds,
    testStartTime,
    tabWarnings,
    studentEmail,
    studentName,
    studentRollNo,
    studentClass
  ]);

  useEffect(() => {
    if (!isLoaded.questions) return;
    if (scopedTopics.length > 0 && !scopedTopics.includes(newRoomTopic)) {
      setNewRoomTopic(scopedTopics[0]);
    } else if (scopedTopics.length === 0) {
      setNewRoomTopic('');
    }
    setNewRoomTopics((prev) => {
      const valid = prev.filter((t) => scopedTopics.includes(t));
      if (valid.length > 0) return valid;
      return scopedTopics.length > 0 ? [scopedTopics[0]] : [];
    });
    if (
      scopedTopics.length > 0 &&
      targetTopic !== '__NEW__' &&
      !scopedTopics.includes(targetTopic)
    ) {
      setTargetTopic(scopedTopics[0]);
    } else if (scopedTopics.length === 0 && targetTopic !== '__NEW__') {
      setTargetTopic('__NEW__');
    }
  }, [isLoaded.questions, scopedTopics, newRoomTopic, targetTopic]);

  const aiParsedPreview = useMemo(() => parseAiMcqText(aiPasteText), [aiPasteText]);

  useEffect(() => {
    isTestActiveRef.current = viewMode === 'student' && studentStep === 'testing';
    warningsRef.current = tabWarnings;
    showCheatingModalRef.current = showCheatingModal;
    testStateRef.current = {
      studentEmail,
      studentName,
      studentRollNo,
      studentClass,
      activeRoom,
      testQuestions,
      userAnswers,
      selectedOptionIdx,
      currentQuestionIdx,
      testStartTime
    };
  }, [
    viewMode,
    studentStep,
    tabWarnings,
    showCheatingModal,
    studentEmail,
    studentName,
    studentRollNo,
    studentClass,
    activeRoom,
    testQuestions,
    userAnswers,
    selectedOptionIdx,
    currentQuestionIdx,
    testStartTime
  ]);

  // ==========================================
  // 3. EXAM SUBMISSION & ANTI-CHEATING TIMERS
  // ==========================================
  const finishAndSubmitTest = useCallback(
    async (explicitAnswers: number[] | null = null, autoReason: string | null = null) => {
      if (isSubmittingRef.current) return;
      isSubmittingRef.current = true;
      setIsSubmittingTest(true);

      const state = testStateRef.current;
      const qs = state.testQuestions || [];
      const finalAnswers = Array.isArray(explicitAnswers)
        ? explicitAnswers
        : Array.isArray(state.userAnswers)
        ? [...state.userAnswers]
        : [];

      if (
        !Array.isArray(explicitAnswers) &&
        state.selectedOptionIdx !== null &&
        finalAnswers[state.currentQuestionIdx] === undefined
      ) {
        finalAnswers[state.currentQuestionIdx] = state.selectedOptionIdx;
      }

      let correctCount = 0;
      const answerBreakdown = qs.map((q, idx) => {
        const chosenIdx = finalAnswers[idx] !== undefined ? finalAnswers[idx] : -1;
        const isCorrect = chosenIdx === q.shuffledCorrectIndex;
        if (isCorrect) correctCount += 1;

        return {
          question: q.question,
          selectedOption:
            chosenIdx >= 0 && q.shuffledOptions?.[chosenIdx]
              ? q.shuffledOptions[chosenIdx]
              : 'Not Answered',
          correctOption: q.shuffledOptions?.[q.shuffledCorrectIndex] || '',
          isCorrect
        };
      });

      const totalQs = qs.length;
      const percentage = totalQs > 0 ? Math.round((correctCount / totalQs) * 100) : 0;
      const passingTarget = state.activeRoom?.passingPercentage || 80;
      const passed = percentage >= passingTarget;
      const nowTs = Date.now();
      const timeTakenSeconds = state.testStartTime
        ? Math.max(1, Math.floor((nowTs - state.testStartTime) / 1000))
        : 1;

      const violationLog = violationLogRef.current.slice(0, 20);
      // firestore.rules refuses a result above 500 events
      const minorEventsCount = Math.min(500, minorEventsRef.current);
      const fastAnswersCount = fastAnswersRef.current;
      const deviceInfo = currentDeviceInfoRef.current || getDeviceSummary();
      const integrityStatus = computeIntegrityStatus(
        warningsRef.current,
        minorEventsCount,
        fastAnswersCount
      );

      const resultRecord: ExamResult = {
        studentUid: user?.uid || 'guest-preview',
        studentName: state.studentName,
        studentRollNo: state.studentRollNo,
        ...(state.studentClass ? { studentClass: state.studentClass } : {}),
        studentEmail: state.studentEmail,
        testId: state.activeRoom?.testId || 'N/A',
        topic: state.activeRoom?.topic || 'General',
        ...(state.activeRoom?.ownerUid ? { ownerUid: state.activeRoom.ownerUid } : {}),
        ownerKey:
          state.activeRoom?.ownerKey ||
          state.activeRoom?.ownerEmail ||
          state.activeRoom?.ownerName ||
          '',
        ownerEmail: state.activeRoom?.ownerEmail || '',
        ownerName: state.activeRoom?.ownerName || 'NIMS Faculty',
        correctAnswers: correctCount,
        totalQuestions: totalQs,
        percentage,
        passingPercentage: passingTarget,
        passed,
        timeTakenSeconds,
        tabWarnings: warningsRef.current,
        violationLog,
        minorEventsCount,
        fastAnswersCount,
        deviceInfo,
        integrityStatus,
        ...(currentSessionIdRef.current ? { sessionId: currentSessionIdRef.current } : {}),
        autoSubmittedReason: autoReason || 'Completed',
        answerBreakdown,
        allowAnswerReview: state.activeRoom?.allowAnswerReview !== false,
        startedAt: state.testStartTime || nowTs,
        submittedAt: nowTs
      };

      if (user) {
        // Stored on the device first, so a failed upload cannot lose a finished exam
        const pending = { id: doc(collection(db, 'results')).id, result: { ...resultRecord } };
        resultRecord.id = pending.id;
        addPendingResult(user.uid, pending);
        await uploadPendingResult(db, user.uid, pending, refreshPendingResults);
        refreshPendingResults();
        deleteDoc(doc(db, 'exam_sessions', user.uid)).catch(() => {
          // Best-effort lock release; session also expires automatically
        });
      } else {
        setSubmissions((prev) => [{ ...resultRecord, id: `local-${nowTs}` }, ...prev]);
      }

      isTestActiveRef.current = false;
      hadNativeFullscreenRef.current = false;
      clearExamDraft(user?.uid || 'guest');
      setPendingExamDraft(null);
      setShowCheatingModal(false);
      exitExamFullscreen();
      setActiveResult(resultRecord);
      setStudentStep('result');
      isSubmittingRef.current = false;
      setIsSubmittingTest(false);
    },
    [user, exitExamFullscreen, refreshPendingResults]
  );

  // 1-Hour Cooldown Timer
  useEffect(() => {
    if (studentStep !== 'cooldown' || !cooldownEndsAt) return;

    const updateCooldown = () => {
      const diffSec = Math.ceil((cooldownEndsAt - Date.now()) / 1000);
      if (diffSec <= 0) {
        setCooldownSecondsLeft(0);
        setCooldownEndsAt(null);
        setLockedPreviousResult(null);
        setStudentStep('registration');
      } else {
        setCooldownSecondsLeft(diffSec);
      }
    };

    updateCooldown();
    const intervalId = setInterval(updateCooldown, 1000);
    return () => clearInterval(intervalId);
  }, [studentStep, cooldownEndsAt]);

  // Total Exam Countdown Timer
  useEffect(() => {
    if (viewMode !== 'student' || studentStep !== 'testing' || isSubmittingTest) return;

    const intervalId = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(intervalId);
          finishAndSubmitTest(null, 'Time Expired (Auto-Submitted)');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(intervalId);
  }, [viewMode, studentStep, isSubmittingTest, finishAndSubmitTest]);

  // Per-Question Countdown Timer
  useEffect(() => {
    if (viewMode !== 'student' || studentStep !== 'testing' || isSubmittingTest) return;

    setQuestionTimeLeft(perQuestionSeconds);
    if (questionTimerRef.current) clearInterval(questionTimerRef.current);

    questionTimerRef.current = setInterval(() => {
      setQuestionTimeLeft((prev) => {
        if (prev <= 1) {
          if (questionTimerRef.current) clearInterval(questionTimerRef.current);
          const state = testStateRef.current;
          const updatedAnswers = [...(state.userAnswers || [])];
          updatedAnswers[state.currentQuestionIdx] =
            state.selectedOptionIdx !== null ? state.selectedOptionIdx : -1;
          setUserAnswers(updatedAnswers);

          if (state.currentQuestionIdx + 1 < (state.testQuestions || []).length) {
            setCurrentQuestionIdx(state.currentQuestionIdx + 1);
            setSelectedOptionIdx(null);
          } else {
            finishAndSubmitTest(updatedAnswers, 'Question Time Expired (Auto-Submitted)');
          }
          return perQuestionSeconds;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (questionTimerRef.current) clearInterval(questionTimerRef.current);
    };
  }, [viewMode, studentStep, currentQuestionIdx, perQuestionSeconds, isSubmittingTest, finishAndSubmitTest]);

  // Track when each question enters view for fast-answer (<2s) detection
  useEffect(() => {
    if (viewMode === 'student' && studentStep === 'testing') {
      questionEnteredAtRef.current = Date.now();
    }
  }, [viewMode, studentStep, currentQuestionIdx]);

  // Silent Anti-Cheating Engine (Zero Popups Over Exam · 2-Violation Auto-Submit)
  useEffect(() => {
    if (viewMode !== 'student' || studentStep !== 'testing') return;

    const recordViolation = (reason: string, forceImmediate = false) => {
      if (!isTestActiveRef.current || isSubmittingRef.current) return;
      const now = Date.now();
      if (!forceImmediate && now - examStartedAtMsRef.current < 2500) return;
      // Debounce overlapping events (e.g., Alt+Tab firing blur + visibilitychange + fullscreenchange)
      if (now - lastViolationAtMsRef.current < 1500) return;

      lastViolationAtMsRef.current = now;
      const entry = `${reason} @ ${formatViolationTimestamp(now)}`;
      if (violationLogRef.current.length < 20) {
        violationLogRef.current = [...violationLogRef.current, entry];
      }
      const nextWarnings = warningsRef.current + 1;
      warningsRef.current = nextWarnings;
      setTabWarnings(nextWarnings);

      const maxLimit =
        testStateRef.current.activeRoom?.maxViolations && testStateRef.current.activeRoom.maxViolations >= 1
          ? testStateRef.current.activeRoom.maxViolations
          : MAX_EXAM_VIOLATIONS;

      if (nextWarnings >= maxLimit) {
        const shortReasons = violationLogRef.current
          .map((item) => item.split(' @ ')[0])
          .join(', ');
        finishAndSubmitTest(
          null,
          `Auto-submitted: ${nextWarnings}/${maxLimit} violations (${shortReasons})`.slice(0, 195)
        );
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        recordViolation('Tab Switch');
      }
    };

    const onWindowBlur = () => {
      // Ignore transient blur triggered by clicking iframe/UI elements when document still has focus
      if (document.hasFocus()) return;
      recordViolation('Window Focus Lost');
    };

    const onFullscreenChange = () => {
      if (document.fullscreenElement) {
        hadNativeFullscreenRef.current = true;
        examBaseSizeRef.current = {
          width: window.innerWidth,
          height: window.innerHeight
        };
      } else if (hadNativeFullscreenRef.current && isTestActiveRef.current && !isSubmittingRef.current) {
        recordViolation('Fullscreen Exited');
      }
    };

    const onResize = () => {
      if (!isTestActiveRef.current || isSubmittingRef.current) return;
      if (resizeCheckTimerRef.current) clearTimeout(resizeCheckTimerRef.current);
      resizeCheckTimerRef.current = setTimeout(() => {
        const base = examBaseSizeRef.current;
        if (!base.width || !base.height) return;
        const shrunkWidth = window.innerWidth < base.width * 0.78;
        const shrunkHeight = window.innerHeight < base.height * 0.72;
        if (shrunkWidth || shrunkHeight) {
          recordViolation('Split-Screen / Window Resized');
        }
      }, 450);
    };

    const onCopyCutPaste = (e: ClipboardEvent) => {
      e.preventDefault();
      const label =
        e.type === 'copy'
          ? 'Copy Attempt'
          : e.type === 'cut'
          ? 'Cut Attempt'
          : 'Paste Attempt';
      recordViolation(label, true);
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      minorEventsRef.current += 1;
    };

    const onDragStart = (e: DragEvent) => {
      e.preventDefault();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const key = (e.key || '').toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      if (key === 'printscreen') {
        e.preventDefault();
        try {
          navigator.clipboard?.writeText('');
        } catch {
          // Ignore clipboard restrictions
        }
        recordViolation('Screenshot Attempt (PrintScreen)', true);
        return;
      }

      if (key === 'f12' || (ctrlOrMeta && e.shiftKey && ['i', 'j', 'c'].includes(key))) {
        e.preventDefault();
        recordViolation('DevTools Shortcut Blocked', true);
        return;
      }

      if (ctrlOrMeta && ['c', 'v', 'x', 'p', 's', 'u', 'a'].includes(key)) {
        e.preventDefault();
        if (['c', 'v', 'x', 'p', 's', 'u'].includes(key)) {
          recordViolation(`Shortcut Blocked (${key.toUpperCase()})`, true);
        }
      }
    };

    const onMouseLeave = () => {
      if (!isTestActiveRef.current || isSubmittingRef.current) return;
      minorEventsRef.current += 1;
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('resize', onResize);
    document.addEventListener('copy', onCopyCutPaste);
    document.addEventListener('cut', onCopyCutPaste);
    document.addEventListener('paste', onCopyCutPaste);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('dragstart', onDragStart);
    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('mouseleave', onMouseLeave);

    return () => {
      if (resizeCheckTimerRef.current) clearTimeout(resizeCheckTimerRef.current);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('copy', onCopyCutPaste);
      document.removeEventListener('cut', onCopyCutPaste);
      document.removeEventListener('paste', onCopyCutPaste);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('dragstart', onDragStart);
      window.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('mouseleave', onMouseLeave);
    };
  }, [viewMode, studentStep, finishAndSubmitTest]);

  const myPastResults = useMemo(() => {
    const cleanEmail = (studentEmail || '').trim().toLowerCase();
    if (!cleanEmail) return [];
    return submissions.filter((sub) => (sub.studentEmail || '').trim().toLowerCase() === cleanEmail);
  }, [submissions, studentEmail]);

  const syncStudentSessionProfile = useCallback(
    (emailKey: string) => {
      const existingProfile =
        studentProfiles[emailKey] ||
        studentDirectoryList.find((s) => (s.email || '').trim().toLowerCase() === emailKey);
      const priorSub = submissions.find(
        (sub) => (sub.studentEmail || '').trim().toLowerCase() === emailKey
      );
      const savedName = (existingProfile?.name || priorSub?.studentName || '').trim();
      const savedRoll = (
        existingProfile?.rollNo ||
        priorSub?.studentRollNo ||
        ''
      )
        .trim()
        .toUpperCase();
      const savedClass = (existingProfile?.className || priorSub?.studentClass || '').trim();

      if (existingProfile?.status === 'suspended') {
        setIsStudentSuspended(true);
      } else {
        setIsStudentSuspended(false);
      }

      setStudentName(savedName);
      setStudentRollNo(savedRoll);
      setStudentClass(savedClass);
      setIsProfileSavedForEmail(Boolean(savedName && savedRoll));
    },
    [studentProfiles, studentDirectoryList, submissions]
  );

  // ==========================================
  // 4. STUDENT AUTH & EXAM FLOW HANDLERS
  // ==========================================
  const handleGoogleSignIn = async () => {
    setFormError('');
    setIsAuthenticatingStudent(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const emailLower = (result.user.email || '').trim().toLowerCase();

      // Check admin-managed directory immediately for suspension or pre-filled student profile
      let dirProfile: StudentProfile | null = null;
      if (result.user.emailVerified && emailLower) {
        try {
          const dirSnap = await getDoc(doc(db, 'student_directory', emailLower));
          if (dirSnap.exists()) {
            dirProfile = { id: dirSnap.id, ...(dirSnap.data() as Omit<StudentProfile, 'id'>) };
            setStudentProfiles((prev) => ({ ...prev, [emailLower]: dirProfile! }));
          }
        } catch {
          // Non-directory student
        }
      }

      if (dirProfile?.status === 'suspended') {
        setIsStudentSuspended(true);
        setFormError(
          `Your student account (${emailLower}) has been suspended by Admin (${ADMIN_CONSOLE_EMAIL}).`
        );
        return;
      }

      setIsStudentSuspended(false);
      setStudentEmail(emailLower);
      if (dirProfile) {
        setStudentName(dirProfile.name || result.user.displayName || '');
        setStudentRollNo(dirProfile.rollNo || '');
        setStudentClass(dirProfile.className || '');
        setIsProfileSavedForEmail(Boolean(dirProfile.name && dirProfile.rollNo));
      } else {
        if (result.user.displayName && !studentName) {
          setStudentName(result.user.displayName);
        }
        syncStudentSessionProfile(emailLower);
      }
      setStudentStep('registration');
      showToast('Signed in with Google and synced to NIMS Cloud.', 'success');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        setFormError(
          `Google Sign-In is not authorized for "${host}" yet. Add "${host}" under Firebase Console -> Authentication -> Settings -> Authorized domains.`
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setFormError('Google Sign-In popup was closed before completing login.');
      } else {
        const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
        setFormError(msg);
      }
    } finally {
      setIsAuthenticatingStudent(false);
    }
  };

  const handleContinueExistingStudentSession = async () => {
    if (!user) return;
    setFormError('');
    const emailLower = (user.email || '').trim().toLowerCase();

    let dirProfile: StudentProfile | null = null;
    if (user.emailVerified && emailLower) {
      try {
        const dirSnap = await getDoc(doc(db, 'student_directory', emailLower));
        if (dirSnap.exists()) {
          dirProfile = { id: dirSnap.id, ...(dirSnap.data() as Omit<StudentProfile, 'id'>) };
          setStudentProfiles((prev) => ({ ...prev, [emailLower]: dirProfile! }));
        }
      } catch {
        // Ignore if not in directory
      }
    }

    if (dirProfile?.status === 'suspended' || isStudentSuspended) {
      setIsStudentSuspended(true);
      setFormError(
        `Your student account (${emailLower}) has been suspended by Admin (${ADMIN_CONSOLE_EMAIL}).`
      );
      return;
    }

    setStudentEmail(emailLower);
    if (dirProfile) {
      setStudentName(dirProfile.name || user.displayName || '');
      setStudentRollNo(dirProfile.rollNo || '');
      setStudentClass(dirProfile.className || '');
      setIsProfileSavedForEmail(Boolean(dirProfile.name && dirProfile.rollNo));
    } else {
      if (user.displayName && !studentName) {
        setStudentName(user.displayName);
      }
      syncStudentSessionProfile(emailLower);
    }
    setStudentStep('registration');
  };

  const handleQuickDemoSignIn = () => {
    setFormError('');
    const demoEmail = 'student.demo@nims.edu';
    setIsStudentSuspended(false);
    setStudentEmail(demoEmail);
    setStudentName('Ayesha Khan');
    setStudentRollNo('BSIT-2026-014');
    setStudentClass('BSIT 6th Semester');
    setIsProfileSavedForEmail(false);
    setStudentStep('registration');
    showToast('Entered Guest Student Preview Mode (Local Sandbox only).', 'info');
  };

  const handleStudentPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setResetEmailSentTo('');
    const cleanEmail = studentEmail.trim().toLowerCase();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      setFormError('Please enter your registered Student Email ID.');
      return;
    }

    setIsAuthenticatingStudent(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setStudentEmail(cleanEmail);
      setResetEmailSentTo(cleanEmail);
      showToast(`Password reset link sent to ${cleanEmail}.`, 'success');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/user-not-found') {
        setFormError('No student account found with this Email ID.');
      } else if (code === 'auth/invalid-email') {
        setFormError('Please enter a valid Email ID.');
      } else {
        setFormError(
          'Email/Password recovery requires Email Auth enabled in Firebase Console. You can use Google Sign-In directly.'
        );
      }
    } finally {
      setIsAuthenticatingStudent(false);
    }
  };

  const handleStudentEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setResetEmailSentTo('');
    const cleanInput = studentEmail.trim().toLowerCase();
    const cleanPass = studentPasswordInput.trim();

    if (!cleanInput) {
      setFormError('Please enter your Student Email, Roll No, or Student ID.');
      return;
    }
    if (cleanPass.length < 4) {
      setFormError('Please enter your password (at least 4 characters).');
      return;
    }

    // Check Admin-managed student accounts (match by Email, Student ID, or Roll No)
    // The directory is readable by the power admin only, and is not preloaded on this screen
    let directory = studentDirectoryList;
    if (isPowerFirebaseAdmin && !isLoaded.students) {
      try {
        const directorySnap = await getDocs(collection(db, 'student_directory'));
        directory = directorySnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StudentProfile, 'id'>)
        }));
      } catch (err) {
        console.error('Student directory lookup failed:', err);
      }
    }
    const allKnownStudents = [
      ...directory,
      ...Object.values(studentProfiles)
    ];
    const matchedManagedStudent = allKnownStudents.find(
      (s) =>
        (s.email || '').trim().toLowerCase() === cleanInput ||
        (s.studentId || '').trim().toLowerCase() === cleanInput ||
        (s.rollNo || '').trim().toLowerCase() === cleanInput
    );

    if (matchedManagedStudent?.status === 'suspended') {
      setIsStudentSuspended(true);
      setFormError(
        `Your student account has been suspended by Admin (${ADMIN_CONSOLE_EMAIL}).`
      );
      return;
    }

    if (studentAuthMode === 'signin' && matchedManagedStudent?.passwordHash) {
      const passHash = await sha256Hex(cleanPass);
      if (passHash !== matchedManagedStudent.passwordHash) {
        setFormError('Invalid Email / Student ID or Password.');
        return;
      }

      setIsAuthenticatingStudent(true);
      try {
        if (matchedManagedStudent.email?.includes('@')) {
          try {
            await signInWithEmailAndPassword(auth, matchedManagedStudent.email, cleanPass);
          } catch {
            // Allow Admin-assigned credential session even if Email/Password provider is disabled or password was overridden by Admin
          }
        }
        setIsStudentSuspended(false);
        setStudentEmail(matchedManagedStudent.email || cleanInput);
        setStudentName(matchedManagedStudent.name || '');
        setStudentRollNo((matchedManagedStudent.rollNo || '').toUpperCase());
        setStudentClass(matchedManagedStudent.className || '');
        setIsProfileSavedForEmail(Boolean(matchedManagedStudent.name && matchedManagedStudent.rollNo));
        setStudentPasswordInput('');
        setStudentStep('registration');
        showToast(`Welcome, ${matchedManagedStudent.name}.`, 'success');
      } finally {
        setIsAuthenticatingStudent(false);
      }
      return;
    }

    if (!cleanInput.includes('@')) {
      setFormError(
        studentAuthMode === 'signup'
          ? 'Please enter a valid Student Email ID to register.'
          : 'No local student record matched that ID/Roll No. Enter your full Student Email ID or use Google Sign-In.'
      );
      return;
    }

    setIsAuthenticatingStudent(true);
    try {
      if (studentAuthMode === 'signup') {
        await createUserWithEmailAndPassword(auth, cleanInput, cleanPass);
        showToast('Student account created successfully.', 'success');
      } else {
        await signInWithEmailAndPassword(auth, cleanInput, cleanPass);
        showToast('Signed in to NIMS Student Portal.', 'success');
      }
      setStudentEmail(cleanInput);
      setStudentPasswordInput('');
      syncStudentSessionProfile(cleanInput);
      setStudentStep('registration');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setFormError(
          'Email/Password login is not enabled in Firebase Console yet. Enable "Email/Password" under Authentication -> Sign-in method, or use "Continue with Google" for live Cloud Sync.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        setFormError(
          `Domain "${host}" is not authorized in Firebase Console -> Authentication -> Settings -> Authorized domains.`
        );
      } else if (code === 'auth/user-not-found' || code === 'auth/invalid-credential') {
        setFormError(
          studentAuthMode === 'signin'
            ? 'Invalid Email ID or Password.'
            : 'Unable to create account with these credentials.'
        );
      } else if (code === 'auth/email-already-in-use') {
        setFormError('This Email ID is already registered. Please Sign In.');
      } else if (code === 'auth/weak-password') {
        setFormError('Password should be at least 6 characters.');
      } else {
        setFormError('Sign in failed. Please try Continue with Google or Guest Preview.');
      }
    } finally {
      setIsAuthenticatingStudent(false);
    }
  };

  const handleJoinTestRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const emailKey = studentEmail.trim().toLowerCase();
    const existingProfile =
      studentProfiles[emailKey] ||
      studentDirectoryList.find((s) => (s.email || '').trim().toLowerCase() === emailKey);
    const priorSub = submissions.find(
      (sub) => (sub.studentEmail || '').trim().toLowerCase() === emailKey
    );

    if (isStudentSuspended || existingProfile?.status === 'suspended') {
      setFormError(
        `Your student account has been suspended by Admin (${ADMIN_CONSOLE_EMAIL}).`
      );
      return;
    }

    const cleanName = (
      isProfileSavedForEmail
        ? existingProfile?.name || priorSub?.studentName || studentName
        : studentName
    ).trim();
    const cleanRoll = normalizeRollNo(
      isProfileSavedForEmail
        ? existingProfile?.rollNo || priorSub?.studentRollNo || studentRollNo
        : studentRollNo
    ).trim();
    const cleanClass = (
      isProfileSavedForEmail
        ? existingProfile?.className || priorSub?.studentClass || studentClass
        : studentClass
    ).trim();
    const cleanTestId = enteredTestId.trim().toUpperCase();
    const cleanTestPass = enteredTestPassword.trim();

    if (!cleanName || !cleanRoll || !cleanTestId || !cleanTestPass) {
      setFormError('Please fill out Full Name, Roll Number, Test ID, and Test Password.');
      return;
    }

    if (!isProfileSavedForEmail && !isValidRollNo(cleanRoll)) {
      setFormError(
        'Invalid Roll Number format. Use 2–32 letters/numbers (e.g. BSIT-2026-042 or 104).'
      );
      return;
    }

    if (!isProfileSavedForEmail && activeClassNames.length > 0 && !cleanClass) {
      setFormError('Please select your Class / Program from the dropdown list.');
      return;
    }

    setIsJoiningRoom(true);
    try {
      let currentRooms = testRooms;

      let matchedRoom = currentRooms.find(
        (r) =>
          (r.testId || '').trim().toUpperCase() === cleanTestId &&
          (r.testPassword || '').trim() === cleanTestPass
      );

      // Request fullscreen immediately within the user click gesture when room and class match
      if (matchedRoom && doesRoomMatchStudentClass(matchedRoom.targetClasses, cleanClass || studentClass)) {
        enterExamFullscreen();
      }

      // The room list is live, so it is fetched only when it has not arrived yet
      if (!matchedRoom && user && !isLoaded.rooms) {
        try {
          const freshSnap = await getDocsFromServer(studentRoomsQuery(db));
          if (!freshSnap.empty) {
            const loadedRooms = freshSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<TestRoom, 'id'>)
            }));
            loadedRooms.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
            currentRooms = loadedRooms;
            setTestRooms(loadedRooms);
            matchedRoom = loadedRooms.find(
              (r) =>
                (r.testId || '').trim().toUpperCase() === cleanTestId &&
                (r.testPassword || '').trim() === cleanTestPass
            );
          }
        } catch (err) {
          console.error('Direct room lookup error:', err);
          setFormError(getFirestoreErrorMessage(err));
          return;
        }
      }

      if (!matchedRoom) {
        const roomWithSameId = currentRooms.find(
          (r) => (r.testId || '').trim().toUpperCase() === cleanTestId
        );
        if (!user) {
          setFormError(
            'Invalid Test ID or Test Password. You are currently in Local Preview Mode (only sample rooms are loaded). Sign in with Google or Student Email to access instructor rooms.'
          );
        } else if (roomWithSameId) {
          setFormError(`Incorrect Test Password for "${cleanTestId}". Please verify with your instructor.`);
        } else {
          setFormError(
            `No active Test Room found for "${cleanTestId}". Confirm the Test ID with your instructor and ensure the instructor created it while Cloud Synced.`
          );
        }
        return;
      }

      if (!isProfileSavedForEmail && emailKey) {
        const profilePayload: StudentProfile = {
          uid: user?.uid || 'guest-preview',
          email: emailKey,
          name: cleanName,
          rollNo: cleanRoll,
          ...(cleanClass ? { className: cleanClass } : {}),
          updatedAt: Date.now()
        };
        setStudentProfiles((prev) => ({ ...prev, [emailKey]: profilePayload }));
        setStudentName(cleanName);
        setStudentRollNo(cleanRoll);
        setStudentClass(cleanClass);
        setIsProfileSavedForEmail(true);
        if (user) {
          try {
            await setDoc(doc(db, 'student_profiles', user.uid), profilePayload, { merge: true });
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `student_profiles/${user.uid}`);
          }
        }
      }

      const resolvedStudentClass = (cleanClass || studentClass || '').trim();
      if (!doesRoomMatchStudentClass(matchedRoom.targetClasses, resolvedStudentClass)) {
        setFormError(
          `This test (${cleanTestId}) is only for class(es): ${matchedRoom.targetClasses?.join(', ')}. Your profile class is "${resolvedStudentClass || 'Not Set'}".`
        );
        return;
      }

      const nowMs = Date.now();

      // Check Exam Schedule Window (Start / End time)
      if (matchedRoom.startsAt && nowMs < matchedRoom.startsAt) {
        setFormError(
          `This exam has not opened yet. It opens on ${new Date(matchedRoom.startsAt).toLocaleString()}.`
        );
        return;
      }
      if (matchedRoom.endsAt && nowMs > matchedRoom.endsAt) {
        setFormError(
          `This exam closed on ${new Date(matchedRoom.endsAt).toLocaleString()}. Contact your instructor if you need access.`
        );
        return;
      }

      // Attempt limits need the complete list: confirmed by the server, plus results not uploaded yet
      let ownResults = submissions;
      if (user) {
        try {
          ownResults = sortNewestFirst([
            ...readPendingResults(user.uid)
              .filter((p) => !p.isRefused)
              .map((p) => ({ ...p.result, id: p.id })),
            ...(isLoaded.results ? submissions : await fetchStudentResults(db, user.uid))
          ]);
        } catch (err) {
          console.error('Previous attempts lookup error:', err);
          exitExamFullscreen();
          setFormError(getFirestoreErrorMessage(err));
          return;
        }
      }
      const priorAttempts = ownResults.filter(
        (sub) =>
          (sub.testId || '').trim().toUpperCase() === cleanTestId &&
          ((sub.studentEmail || '').trim().toLowerCase() === emailKey ||
            (sub.studentRollNo || '').trim().toUpperCase() === cleanRoll)
      );

      if (priorAttempts.length > 0) {
        const latestAttempt = priorAttempts[0];
        if (matchedRoom.singleAttemptOnly) {
          setFormError(
            `Single-attempt exam: You have already submitted "${cleanTestId}" on ${new Date(
              latestAttempt.submittedAt || latestAttempt.startedAt || nowMs
            ).toLocaleString()}. Retakes are disabled by your instructor.`
          );
          return;
        }

        const lastAttemptTime = latestAttempt.submittedAt || latestAttempt.startedAt || 0;
        const unlockAt = lastAttemptTime + COOLDOWN_MS;

        if (nowMs < unlockAt) {
          setLockedPreviousResult(latestAttempt);
          setCooldownEndsAt(unlockAt);
          setCooldownSecondsLeft(Math.ceil((unlockAt - nowMs) / 1000));
          setStudentStep('cooldown');
          return;
        }
      }

      const roomOwnerKey = (
        matchedRoom.ownerKey ||
        matchedRoom.ownerEmail ||
        matchedRoom.ownerName ||
        ''
      )
        .trim()
        .toLowerCase();

      const roomTopics = (
        Array.isArray(matchedRoom.topics) && matchedRoom.topics.length > 0
          ? matchedRoom.topics
          : [matchedRoom.topic]
      )
        .map((t) => (t || '').trim())
        .filter(Boolean);
      const roomTopicSet = new Set(roomTopics.map((t) => t.toLowerCase()));

      const findTopicPool = (qList: Question[]) => {
        const scopedPool = qList.filter(
          (q) =>
            roomTopicSet.has((q.topic || '').trim().toLowerCase()) &&
            (!roomOwnerKey ||
              (q.ownerKey || q.ownerEmail || q.ownerName || '').trim().toLowerCase() ===
                roomOwnerKey)
        );
        if (scopedPool.length > 0) return scopedPool;
        return qList.filter((q) => roomTopicSet.has((q.topic || '').trim().toLowerCase()));
      };

      // Signed-in students receive the questions of this exam only, at the moment it starts
      let examQuestions = questions;
      if (user) {
        try {
          examQuestions = await fetchExamQuestions(db, roomTopics);
        } catch (err) {
          console.error('Exam questions lookup error:', err);
          exitExamFullscreen();
          setFormError(getFirestoreErrorMessage(err));
          return;
        }
      }
      const topicPool = findTopicPool(examQuestions);

      if (topicPool.length === 0) {
        setFormError(`No MCQs found for topic "${matchedRoom.topic}".`);
        return;
      }

      const desiredCount = Math.min(
        topicPool.length,
        Math.max(1, Number(matchedRoom.questionsPerStudent) || 5)
      );

      const pickedQuestions: ShuffledQuestion[] = shuffleArray(topicPool)
        .slice(0, desiredCount)
        .map((q) => {
          const baseOptions = Array.isArray(q.options) ? q.options : [];
          const indexedOptions = baseOptions.map((text, idx) => ({
            text,
            isCorrect: idx === Number(q.correctIndex)
          }));
          const shuffledOpts = shuffleArray(indexedOptions);
          const newCorrectIdx = shuffledOpts.findIndex((item) => item.isCorrect);

          return {
            ...q,
            shuffledOptions: shuffledOpts.map((item) => item.text),
            shuffledCorrectIndex: newCorrectIdx >= 0 ? newCorrectIdx : 0
          };
        });

      const totalSec = Math.max(10, Number(matchedRoom.durationMinutes || 5) * 60);
      const avgSec = Math.max(5, Math.floor(totalSec / pickedQuestions.length));
      const deviceSummary = getDeviceSummary();
      const tabSessionId = getOrCreateTabSessionId();

      // Single-Device Active Exam Session Lock (prevents simultaneous logins on 2 PCs/tabs)
      if (user) {
        try {
          const sessionRef = doc(db, 'exam_sessions', user.uid);
          const sessionSnap = await getDoc(sessionRef);
          if (sessionSnap.exists()) {
            const existing = sessionSnap.data() as {
              active?: boolean;
              testId?: string;
              sessionId?: string;
              deviceInfo?: string;
              expiresAt?: number;
            };
            const isActiveElsewhere =
              existing.active === true &&
              (existing.expiresAt || 0) > Date.now() &&
              existing.sessionId !== tabSessionId;
            if (isActiveElsewhere) {
              setFormError(
                `Single-device lock: This student account already has an active exam (${existing.testId || cleanTestId}) open on another browser or device (${existing.deviceInfo || 'Other device'}). Complete that session first.`
              );
              return;
            }
          }
          await setDoc(sessionRef, {
            studentUid: user.uid,
            studentEmail: emailKey,
            ...(cleanName ? { studentName: cleanName.slice(0, 120) } : {}),
            studentRollNo: cleanRoll,
            ...(resolvedStudentClass ? { studentClass: resolvedStudentClass.slice(0, 120) } : {}),
            testId: cleanTestId,
            sessionId: tabSessionId,
            deviceInfo: deviceSummary,
            active: true,
            startedAt: Date.now(),
            expiresAt: Date.now() + totalSec * 1000 + 60_000,
            updatedAt: Date.now()
          });
        } catch (err) {
          console.warn('Exam session lock warning:', err);
        }
      }

      setActiveRoom(matchedRoom);
      setTestQuestions(pickedQuestions);
      setCurrentQuestionIdx(0);
      setSelectedOptionIdx(null);
      setUserAnswers([]);
      setTimeRemaining(totalSec);
      setPerQuestionSeconds(avgSec);
      setQuestionTimeLeft(avgSec);
      const startMs = Date.now();
      examStartedAtMsRef.current = startMs;
      lastViolationAtMsRef.current = 0;
      violationLogRef.current = [];
      minorEventsRef.current = 0;
      fastAnswersRef.current = 0;
      questionEnteredAtRef.current = startMs;
      hadNativeFullscreenRef.current = Boolean(document.fullscreenElement);
      examBaseSizeRef.current = {
        width: window.innerWidth,
        height: window.innerHeight
      };
      currentSessionIdRef.current = tabSessionId;
      currentDeviceInfoRef.current = deviceSummary;
      setTestStartTime(startMs);
      setTabWarnings(0);
      warningsRef.current = 0;
      setToastMessage(null);
      setShowCheatingModal(false);
      setEnteredTestPassword('');
      setActiveResult(null);
      enterExamFullscreen();
      setStudentStep('testing');
    } finally {
      setIsJoiningRoom(false);
    }
  };

  const handleNextQuestion = () => {
    if (selectedOptionIdx === null || isSubmittingTest) return;
    if (questionTimerRef.current) clearInterval(questionTimerRef.current);

    if (questionEnteredAtRef.current > 0 && Date.now() - questionEnteredAtRef.current < FAST_ANSWER_THRESHOLD_MS) {
      fastAnswersRef.current += 1;
    }

    const updatedAnswers = [...userAnswers];
    updatedAnswers[currentQuestionIdx] = selectedOptionIdx;
    setUserAnswers(updatedAnswers);

    if (currentQuestionIdx + 1 < testQuestions.length) {
      const nextIdx = currentQuestionIdx + 1;
      setCurrentQuestionIdx(nextIdx);
      const saved = updatedAnswers[nextIdx];
      setSelectedOptionIdx(saved !== undefined && saved >= 0 ? saved : null);
    } else {
      finishAndSubmitTest(updatedAnswers, 'Completed');
    }
  };

  const handleJumpToQuestion = (targetIdx: number) => {
    if (isSubmittingTest || targetIdx < 0 || targetIdx >= testQuestions.length || targetIdx === currentQuestionIdx) {
      return;
    }
    const updatedAnswers = [...userAnswers];
    if (selectedOptionIdx !== null) {
      updatedAnswers[currentQuestionIdx] = selectedOptionIdx;
      setUserAnswers(updatedAnswers);
    }
    setCurrentQuestionIdx(targetIdx);
    const saved = updatedAnswers[targetIdx];
    setSelectedOptionIdx(saved !== undefined && saved >= 0 ? saved : null);
  };

  const handleQuitAndSubmitTest = () => {
    if (isSubmittingTest) return;
    if (questionTimerRef.current) clearInterval(questionTimerRef.current);

    const updatedAnswers = [...userAnswers];
    if (selectedOptionIdx !== null) {
      updatedAnswers[currentQuestionIdx] = selectedOptionIdx;
    }
    finishAndSubmitTest(updatedAnswers, 'Quit & Submitted Early by Student');
  };

  const resetStudentPortal = () => {
    if (questionTimerRef.current) clearInterval(questionTimerRef.current);
    isTestActiveRef.current = false;
    hadNativeFullscreenRef.current = false;
    if (user) {
      deleteDoc(doc(db, 'exam_sessions', user.uid)).catch(() => {});
    }
    clearExamDraft(user?.uid || 'guest');
    setPendingExamDraft(null);
    setShowCheatingModal(false);
    exitExamFullscreen();
    setEnteredTestId('');
    setEnteredTestPassword('');
    setActiveRoom(null);
    setTestQuestions([]);
    setCurrentQuestionIdx(0);
    setSelectedOptionIdx(null);
    setUserAnswers([]);
    setActiveResult(null);
    setLockedPreviousResult(null);
    setCooldownEndsAt(null);
    setCooldownSecondsLeft(0);
    setFormError('');
    syncStudentSessionProfile(studentEmail.trim().toLowerCase());
    setStudentStep(studentEmail ? 'registration' : 'login');
  };

  const handleSwitchStudentAccount = async () => {
    if (questionTimerRef.current) clearInterval(questionTimerRef.current);
    isTestActiveRef.current = false;
    setShowCheatingModal(false);
    exitExamFullscreen();
    if (user) {
      try {
        await signOutAndClearCache();
      } catch {
        // Ignore signOut errors
      }
    }
    setLoggedInAdmin(null);
    setStudentEmail('');
    setStudentPasswordInput('');
    setStudentName('');
    setStudentRollNo('');
    setStudentClass('');
    setEnteredTestId('');
    setEnteredTestPassword('');
    setActiveRoom(null);
    setTestQuestions([]);
    setCurrentQuestionIdx(0);
    setSelectedOptionIdx(null);
    setUserAnswers([]);
    setActiveResult(null);
    setLockedPreviousResult(null);
    setCooldownEndsAt(null);
    setCooldownSecondsLeft(0);
    setIsProfileSavedForEmail(false);
    setIsStudentSuspended(false);
    setFormError('');
    setResetEmailSentTo('');
    setStudentStep('login');
    showToast('Account cleared for new student login.', 'info');
  };

  // ==========================================
  // 5. TEACHER & ADMIN PORTAL AUTH HANDLERS
  // ==========================================
  const registerOrLoginGoogleTeacher = async (gUser: User) => {
    const emailLower = (gUser.email || '').trim().toLowerCase();
    if (!gUser.emailVerified || !emailLower) {
      setTeacherLoginError(
        'A verified Gmail / Google account is required to sign into the Teacher Portal.'
      );
      return;
    }

    // 1. Check existing faculty_invites entry (either pre-created by Admin or self-registered)
    let existingInvite: FacultyInvite | null = null;
    try {
      const inviteSnap = await getDoc(doc(db, 'faculty_invites', emailLower));
      if (inviteSnap.exists()) {
        existingInvite = inviteSnap.data() as FacultyInvite;
      }
    } catch (err) {
      // Not "unregistered": without an answer the teacher must not be registered again
      handleFirestoreError(err, OperationType.GET, `faculty_invites/${emailLower}`);
    }

    if (existingInvite) {
      if (existingInvite.status === 'suspended') {
        setTeacherLoginError(
          `Your Teacher account has been suspended by Admin (${ADMIN_CONSOLE_EMAIL}).`
        );
        return;
      }

      if (!isAdminConsoleEmail(emailLower)) {
        try {
          const adminRoleSnap = await getDoc(doc(db, 'admins', gUser.uid));
          if (!adminRoleSnap.exists()) {
            await setDoc(doc(db, 'admins', gUser.uid), {
              email: emailLower,
              role: 'faculty',
              name: (existingInvite.name || gUser.displayName || emailLower.split('@')[0]).slice(
                0,
                120
              ),
              createdAt: Date.now()
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `admins/${gUser.uid}`);
        }
      }

      setFirebaseTeacherInvite(existingInvite);
      setIsFirebaseAdmin(true);
      setLoggedInAdmin({
        role: 'faculty',
        id: existingInvite.facultyId,
        uid: gUser.uid,
        name: existingInvite.name || gUser.displayName || 'Teacher',
        email: emailLower,
        identifier: existingInvite.identifier || emailLower,
        department: existingInvite.department || ''
      });
      resetDashboardFilters();
      setTeacherTab('results');
      setViewMode('teacherDashboard');
      showToast(`Welcome, ${existingInvite.name || 'Teacher'}.`, 'success');
      return;
    }

    // 2. If Admin Console owner tests Teacher Portal, enter Teacher Dashboard without downgrading admins/{uid}
    if (isAdminConsoleEmail(emailLower)) {
      setIsFirebaseAdmin(true);
      setLoggedInAdmin({
        role: 'faculty',
        id: gUser.uid,
        uid: gUser.uid,
        name: gUser.displayName || 'Admin Instructor',
        email: emailLower,
        identifier: emailLower,
        department: 'Administration'
      });
      resetDashboardFilters();
      setTeacherTab('results');
      setViewMode('teacherDashboard');
      showToast(`Signed into Teacher Workspace (${emailLower}).`, 'success');
      return;
    }

    // 3. Auto-register any new Gmail teacher so their entry appears automatically in Admin Console (usman.tfc@gmail.com)
    const nowTs = Date.now();
    const teacherName = (
      gUser.displayName ||
      emailLower.split('@')[0] ||
      'Teacher'
    )
      .trim()
      .slice(0, 120);
    const identifier = emailLower.slice(0, 120);
    const passwordHash = await sha256Hex(`google-oauth:${gUser.uid}`);

    const facultyDoc: Omit<FacultyAdmin, 'id'> = {
      name: teacherName,
      identifier,
      email: emailLower,
      passwordHash,
      department: 'Self-Registered Gmail Faculty',
      status: 'active',
      createdByUid: gUser.uid,
      createdAt: nowTs
    };

    const invitePayload: FacultyInvite = {
      facultyId: gUser.uid,
      email: emailLower,
      name: teacherName,
      identifier,
      department: 'Self-Registered Gmail Faculty',
      status: 'active',
      createdByUid: gUser.uid,
      createdAt: nowTs
    };

    try {
      const existingFacultyDoc = await getDoc(doc(db, 'faculty_admins', gUser.uid));
      if (!existingFacultyDoc.exists()) {
        await setDoc(doc(db, 'faculty_admins', gUser.uid), facultyDoc);
      }

      await setDoc(doc(db, 'faculty_invites', emailLower), invitePayload);

      const existingAdminRole = await getDoc(doc(db, 'admins', gUser.uid));
      if (!existingAdminRole.exists()) {
        await setDoc(doc(db, 'admins', gUser.uid), {
          email: emailLower,
          role: 'faculty',
          name: teacherName,
          createdAt: nowTs
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `faculty_invites/${emailLower}`);
    }

    setFirebaseTeacherInvite(invitePayload);
    setIsFirebaseAdmin(true);
    setLoggedInAdmin({
      role: 'faculty',
      id: gUser.uid,
      uid: gUser.uid,
      name: teacherName,
      email: emailLower,
      identifier,
      department: 'Self-Registered Gmail Faculty'
    });
    resetDashboardFilters();
    setTeacherTab('results');
    setViewMode('teacherDashboard');
    showToast(
      `Welcome, ${teacherName}! Your teacher account is registered in Admin Console (${ADMIN_CONSOLE_EMAIL}).`,
      'success'
    );
  };

  const handleGoogleTeacherSignIn = async () => {
    setTeacherLoginError('');
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await registerOrLoginGoogleTeacher(result.user);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        setTeacherLoginError(
          `Google Sign-In is not authorized for "${host}" yet. Add "${host}" under Firebase Console -> Authentication -> Settings -> Authorized domains.`
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setTeacherLoginError('Google Sign-In popup was closed before completing login.');
      } else {
        setTeacherLoginError(err instanceof Error ? err.message : 'Google Teacher sign-in failed.');
      }
    }
  };

  const handleContinueExistingTeacherSession = async () => {
    if (!user) return;
    setTeacherLoginError('');
    try {
      await registerOrLoginGoogleTeacher(user);
    } catch (err: unknown) {
      setTeacherLoginError(
        err instanceof Error ? err.message : 'Failed to connect Teacher Workspace.'
      );
    }
  };

  const handleTeacherCredentialLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setTeacherLoginError('');
    const cleanInput = teacherIdentifierInput.trim().toLowerCase();
    const cleanPass = teacherPassInput.trim();

    if (!cleanInput || !cleanPass) {
      setTeacherLoginError('Please enter your Teacher Name and Password.');
      return;
    }

    const passHash = await sha256Hex(cleanPass);
    const matchedFaculty = facultyAdmins.find(
      (f) =>
        (f.name.trim().toLowerCase() === cleanInput ||
          (f.email || '').trim().toLowerCase() === cleanInput) &&
        f.passwordHash === passHash
    );

    if (matchedFaculty) {
      if (matchedFaculty.status === 'suspended') {
        setTeacherLoginError(
          `Your Teacher account has been suspended by Admin (${ADMIN_CONSOLE_EMAIL}).`
        );
        return;
      }
      setLoggedInAdmin({
        role: 'faculty',
        id: matchedFaculty.id,
        name: matchedFaculty.name,
        email: matchedFaculty.email || '',
        identifier: matchedFaculty.identifier || matchedFaculty.name.trim().toLowerCase(),
        department: matchedFaculty.department || ''
      });
      resetDashboardFilters();
      setTeacherIdentifierInput('');
      setTeacherPassInput('');
      setTeacherTab('results');
      setViewMode('teacherDashboard');
      showToast(`Welcome, ${matchedFaculty.name}.`, 'success');
      return;
    }

    setTeacherLoginError(
      user
        ? 'Invalid Teacher Name or Password. Click "Sign In with Gmail / Google" above to auto-register and access your workspace.'
        : 'For cross-browser & multi-PC access, click "Sign In with Gmail / Google" above.'
    );
  };

  const handleGoogleAdminSignIn = async () => {
    setAdminLoginError('');
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const gUser = result.user;
      const emailLower = (gUser.email || '').trim().toLowerCase();

      if (!gUser.emailVerified || !isAdminConsoleEmail(emailLower)) {
        setAdminLoginError(
          `Access denied for ${emailLower || 'this account'}. Admin Console is restricted exclusively to ${ADMIN_CONSOLE_EMAIL}. Use Teacher Portal for teacher accounts.`
        );
        return;
      }

      setIsPowerFirebaseAdmin(true);
      setIsFirebaseAdmin(true);
      setLoggedInAdmin({
        role: 'power',
        uid: gUser.uid,
        name: gUser.displayName || 'Power Admin',
        email: emailLower,
        identifier: emailLower
      });
      resetDashboardFilters();
      setAdminTab('results');
      setViewMode('adminDashboard');
      showToast(`Signed in to Admin Console (${ADMIN_CONSOLE_EMAIL}).`, 'success');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        setAdminLoginError(
          `Google Sign-In is not authorized for "${host}" yet. Add "${host}" under Firebase Console -> Authentication -> Settings -> Authorized domains.`
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setAdminLoginError('Google Sign-In popup was closed before completing login.');
      } else {
        setAdminLoginError(err instanceof Error ? err.message : 'Google Admin sign-in failed.');
      }
    }
  };

  const handleContinueExistingAdminSession = () => {
    if (!user || !isAdminConsoleEmail(user.email)) {
      setAdminLoginError(
        `Admin Console is restricted exclusively to ${ADMIN_CONSOLE_EMAIL}.`
      );
      return;
    }
    setAdminLoginError('');
    const emailLower = (user.email || '').trim().toLowerCase();
    setLoggedInAdmin({
      role: 'power',
      uid: user.uid,
      name: user.displayName || 'Power Admin',
      email: emailLower,
      identifier: emailLower
    });
    resetDashboardFilters();
    setAdminTab('results');
    setViewMode('adminDashboard');
    showToast(`Connected to Admin Console (${ADMIN_CONSOLE_EMAIL}).`, 'success');
  };

  const handleInitializePowerAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminLoginError('');
    const cleanName = initPowerName.trim();
    const cleanEmail = initPowerEmail.trim().toLowerCase();
    const cleanPass = initPowerPass.trim();
    const cleanRecoveryKey = initPowerRecoveryKey.trim();

    if (
      !cleanName ||
      !cleanEmail.includes('@') ||
      cleanPass.length < 6 ||
      cleanRecoveryKey.length < 4
    ) {
      setAdminLoginError(
        'Enter Full Name, valid Email, Master Password (min 6 chars), and Recovery Key (min 4 chars).'
      );
      return;
    }

    if (!isAdminConsoleEmail(cleanEmail)) {
      setAdminLoginError(
        `Power Admin can only be initialized for ${ADMIN_CONSOLE_EMAIL}.`
      );
      return;
    }

    if (powerAdminConfig?.email) {
      setAdminLoginError('Power Admin account is already initialized.');
      return;
    }

    const passwordHash = await sha256Hex(cleanPass);
    const recoveryKeyHash = await sha256Hex(cleanRecoveryKey);

    const payload: PowerAdminConfig = {
      uid: user?.uid || 'local-power-admin',
      name: cleanName,
      email: cleanEmail,
      passwordHash,
      recoveryKeyHash,
      createdAt: Date.now()
    };

    if (user && isPowerFirebaseAdmin) {
      try {
        await setDoc(doc(db, 'nims_config', 'power_admin'), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'nims_config/power_admin');
      }
    }

    setPowerAdminConfig(payload);
    setLoggedInAdmin({
      role: 'power',
      name: cleanName,
      email: cleanEmail,
      identifier: cleanEmail
    });
    setInitPowerName('');
    setInitPowerEmail('');
    setInitPowerPass('');
    setInitPowerRecoveryKey('');
    setAdminTab('results');
    setViewMode('adminDashboard');
    showToast('Power Admin account initialized.', 'success');
  };

  const handleResetPowerAdminViaRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminLoginError('');
    if (!powerAdminConfig) {
      setAdminLoginError('No Power Admin account found.');
      return;
    }

    const cleanEmail = resetPowerEmailInput.trim().toLowerCase();
    const cleanKey = resetPowerKeyInput.trim();
    const cleanNewPass = resetPowerNewPassInput.trim();
    const cleanNewKey = resetPowerNewKeyInput.trim();

    if (
      !isAdminConsoleEmail(cleanEmail) ||
      cleanEmail !== powerAdminConfig.email.toLowerCase()
    ) {
      setAdminLoginError(
        `Registered Power Admin Email must be ${ADMIN_CONSOLE_EMAIL}.`
      );
      return;
    }
    if (cleanNewPass.length < 6) {
      setAdminLoginError('New Master Password must be at least 6 characters.');
      return;
    }

    const keyHash = await sha256Hex(cleanKey);
    if (powerAdminConfig.recoveryKeyHash && keyHash !== powerAdminConfig.recoveryKeyHash) {
      setAdminLoginError('Invalid Master Recovery Key.');
      return;
    }

    const updatedConfig: PowerAdminConfig = {
      ...powerAdminConfig,
      passwordHash: await sha256Hex(cleanNewPass),
      recoveryKeyHash:
        cleanNewKey.length >= 4
          ? await sha256Hex(cleanNewKey)
          : powerAdminConfig.recoveryKeyHash,
      updatedAt: Date.now()
    };

    if (user && isPowerFirebaseAdmin) {
      try {
        await setDoc(doc(db, 'nims_config', 'power_admin'), updatedConfig);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'nims_config/power_admin');
      }
    }

    setPowerAdminConfig(updatedConfig);
    setLoggedInAdmin({
      role: 'power',
      name: updatedConfig.name,
      email: updatedConfig.email,
      identifier: updatedConfig.email
    });
    setShowPowerResetView(false);
    setResetPowerEmailInput('');
    setResetPowerKeyInput('');
    setResetPowerNewPassInput('');
    setResetPowerNewKeyInput('');
    setAdminTab('results');
    setViewMode('adminDashboard');
    showToast('Power Admin password reset successfully.', 'success');
  };

  const handleUnifiedAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminLoginError('');
    const cleanInput = adminIdentifierInput.trim().toLowerCase();
    const cleanPass = adminPassInput.trim();

    if (!cleanInput || !cleanPass) {
      setAdminLoginError('Please enter your identifier and password.');
      return;
    }

    if (!isAdminConsoleEmail(cleanInput)) {
      const matchedFaculty = facultyAdmins.find(
        (f) =>
          f.name.trim().toLowerCase() === cleanInput ||
          (f.email || '').trim().toLowerCase() === cleanInput
      );
      if (matchedFaculty) {
        setAdminLoginError(
          'Teacher accounts sign in through the Teacher Portal. Please switch to the Teacher Portal.'
        );
      } else {
        setAdminLoginError(
          `Admin Console login is restricted exclusively to ${ADMIN_CONSOLE_EMAIL}.`
        );
      }
      return;
    }

    const passHash = await sha256Hex(cleanPass);

    if (
      powerAdminConfig &&
      isAdminConsoleEmail(powerAdminConfig.email) &&
      cleanInput === powerAdminConfig.email.toLowerCase() &&
      passHash === powerAdminConfig.passwordHash
    ) {
      setLoggedInAdmin({
        role: 'power',
        name: powerAdminConfig.name,
        email: powerAdminConfig.email,
        identifier: powerAdminConfig.email.toLowerCase()
      });
      resetDashboardFilters();
      setAdminIdentifierInput('');
      setAdminPassInput('');
      setAdminTab('results');
      setViewMode('adminDashboard');
      showToast(`Welcome, Power Admin ${powerAdminConfig.name}.`, 'success');
      return;
    }

    setAdminLoginError(`Invalid password for ${ADMIN_CONSOLE_EMAIL}, or sign in with Google.`);
  };

  const handleCreateFacultyAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loggedInAdmin?.role !== 'power') return;

    const cleanName = newSubName.trim();
    const cleanEmail = newSubEmail.trim().toLowerCase();
    const cleanPass = newSubPass.trim();
    const cleanDept = newSubDept.trim();

    if (!cleanName || cleanPass.length < 4) {
      showToast('Enter Teacher Name and Password (minimum 4 characters).', 'error');
      return;
    }

    if (cleanEmail && !cleanEmail.includes('@')) {
      showToast('Please enter a valid Teacher Google Email or leave it blank.', 'error');
      return;
    }

    if (
      powerAdminConfig &&
      cleanName.toLowerCase() === powerAdminConfig.email.toLowerCase()
    ) {
      showToast('This identifier conflicts with the Power Admin account.', 'error');
      return;
    }

    if (facultyAdmins.some((f) => f.name.trim().toLowerCase() === cleanName.toLowerCase())) {
      showToast('A Teacher with this exact Name already exists.', 'error');
      return;
    }

    if (
      cleanEmail &&
      facultyAdmins.some((f) => (f.email || '').trim().toLowerCase() === cleanEmail)
    ) {
      showToast('A Teacher with this Email already exists.', 'error');
      return;
    }

    const nowTs = Date.now();
    const newDoc: Omit<FacultyAdmin, 'id'> = {
      name: cleanName,
      identifier: cleanName.toLowerCase(),
      ...(cleanEmail ? { email: cleanEmail } : {}),
      passwordHash: await sha256Hex(cleanPass),
      department: cleanDept || 'BSIT Department',
      status: 'active',
      createdByUid: user?.uid || 'local-power-admin',
      createdAt: nowTs
    };

    if (user && isPowerFirebaseAdmin) {
      try {
        const docRef = await addDoc(collection(db, 'faculty_admins'), newDoc);
        if (cleanEmail) {
          const invitePayload: FacultyInvite = {
            facultyId: docRef.id,
            email: cleanEmail,
            name: cleanName,
            identifier: cleanName.toLowerCase(),
            department: cleanDept || 'BSIT Department',
            status: 'active',
            createdByUid: user.uid,
            createdAt: nowTs
          };
          await setDoc(doc(db, 'faculty_invites', cleanEmail), invitePayload);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'faculty_admins');
      }
    } else {
      setFacultyAdmins((prev) => [{ id: `fac-${nowTs}`, ...newDoc }, ...prev]);
    }

    setNewSubName('');
    setNewSubEmail('');
    setNewSubPass('');
    setNewSubDept('');
    showToast(
      cleanEmail
        ? `Teacher account created for "${cleanName}" (${cleanEmail}).`
        : `Teacher account created for "${cleanName}".`,
      'success'
    );
  };

  const handleToggleFacultyStatus = async (faculty: FacultyAdmin) => {
    if (loggedInAdmin?.role !== 'power') return;
    const nextStatus = faculty.status === 'suspended' ? 'active' : 'suspended';

    if (user && isPowerFirebaseAdmin) {
      try {
        await setDoc(doc(db, 'faculty_admins', faculty.id), {
          ...faculty,
          status: nextStatus
        });
        if (faculty.email) {
          const emailLower = faculty.email.trim().toLowerCase();
          await setDoc(doc(db, 'faculty_invites', emailLower), {
            facultyId: faculty.id,
            email: emailLower,
            name: faculty.name,
            identifier: faculty.identifier,
            department: faculty.department || 'BSIT Department',
            status: nextStatus,
            createdByUid: faculty.createdByUid || user.uid,
            createdAt: faculty.createdAt
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `faculty_admins/${faculty.id}`);
      }
    } else {
      setFacultyAdmins((prev) =>
        prev.map((f) => (f.id === faculty.id ? { ...f, status: nextStatus } : f))
      );
    }
    showToast('Faculty Admin status updated.', 'info');
  };

  const handleResetFacultyPassword = async (faculty: FacultyAdmin) => {
    if (loggedInAdmin?.role !== 'power') return;
    const cleanPass = resetSubNewPass.trim();
    if (cleanPass.length < 4) {
      showToast('New password must be at least 4 characters.', 'error');
      return;
    }
    const newHash = await sha256Hex(cleanPass);

    if (user && isPowerFirebaseAdmin) {
      try {
        await setDoc(doc(db, 'faculty_admins', faculty.id), {
          ...faculty,
          passwordHash: newHash
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `faculty_admins/${faculty.id}`);
      }
    } else {
      setFacultyAdmins((prev) =>
        prev.map((f) => (f.id === faculty.id ? { ...f, passwordHash: newHash } : f))
      );
    }
    setResetSubId(null);
    setResetSubNewPass('');
    showToast('Faculty Admin password reset.', 'success');
  };

  const handleDeleteFacultyAdmin = async (facultyId: string) => {
    if (loggedInAdmin?.role !== 'power') return;
    const targetFaculty = facultyAdmins.find((f) => f.id === facultyId);
    if (user && isPowerFirebaseAdmin) {
      try {
        await deleteDoc(doc(db, 'faculty_admins', facultyId));
        if (targetFaculty?.email) {
          await deleteDoc(doc(db, 'faculty_invites', targetFaculty.email.trim().toLowerCase()));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `faculty_admins/${facultyId}`);
      }
    } else {
      setFacultyAdmins((prev) => prev.filter((f) => f.id !== facultyId));
    }
    showToast('Faculty Admin account removed.', 'info');
  };

  const handleChangePowerAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loggedInAdmin?.role !== 'power' || !powerAdminConfig) return;
    const cleanPass = powerNewPassInput.trim();
    const cleanKey = powerNewRecoveryKeyInput.trim();

    if (cleanPass && cleanPass.length < 6) {
      showToast('Master password must be at least 6 characters.', 'error');
      return;
    }
    if (cleanKey && cleanKey.length < 4) {
      showToast('Master Recovery Key must be at least 4 characters.', 'error');
      return;
    }
    if (!cleanPass && !cleanKey) {
      showToast('Enter a new password or Recovery Key to update.', 'error');
      return;
    }

    const updated: PowerAdminConfig = {
      ...powerAdminConfig,
      ...(cleanPass ? { passwordHash: await sha256Hex(cleanPass) } : {}),
      ...(cleanKey ? { recoveryKeyHash: await sha256Hex(cleanKey) } : {}),
      updatedAt: Date.now()
    };

    if (user && isPowerFirebaseAdmin) {
      try {
        await setDoc(doc(db, 'nims_config', 'power_admin'), updated);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'nims_config/power_admin');
      }
    }
    setPowerAdminConfig(updated);
    setPowerNewPassInput('');
    setPowerNewRecoveryKeyInput('');
    showToast('Power Admin security credentials updated.', 'success');
  };

  // ==========================================
  // 5B. POWER ADMIN: STUDENT ACCOUNT MANAGEMENT
  // ==========================================
  const handleEditStudentClick = (student: StudentProfile) => {
    setEditingStudentProfile(student);
    setStuNameInput(student.name || '');
    setStuClassInput(student.className || '');
    setStuRollNoInput(student.rollNo || '');
    setStuIdInput(student.studentId || '');
    setStuEmailInput(student.email || '');
    setStuPassInput('');
    setStuStatusInput(student.status === 'suspended' ? 'suspended' : 'active');
    setConfirmDeleteStudentId(null);
  };

  const handleCancelEditStudent = () => {
    setEditingStudentProfile(null);
    setStuNameInput('');
    setStuClassInput('');
    setStuRollNoInput('');
    setStuIdInput('');
    setStuEmailInput('');
    setStuPassInput('');
    setStuStatusInput('active');
  };

  const syncStudentIdentityToResults = async (params: {
    studentUid?: string;
    emails: string[];
    studentName: string;
    studentRollNo: string;
    studentClass: string;
    includeEmailLookup?: boolean;
  }): Promise<{ updatedCount: number; matchedCount: number; failed?: boolean }> => {
    const cleanUid = (params.studentUid || '').trim();
    const hasRealUid = Boolean(cleanUid && cleanUid !== 'pending' && cleanUid !== 'guest-preview');
    const uniqueEmails = Array.from(
      new Set(params.emails.map((em) => em.trim().toLowerCase()).filter(Boolean))
    );

    const applyIdentityUpdateLocal = (matchIds: Set<string>, matchAllLocal: boolean) => {
      const shouldUpdateLocal = (sub: ExamResult) => {
        if (!matchAllLocal) return Boolean(sub.id && matchIds.has(sub.id));
        const subEmail = (sub.studentEmail || '').trim().toLowerCase();
        return (
          (hasRealUid && sub.studentUid === cleanUid) ||
          (subEmail && uniqueEmails.includes(subEmail))
        );
      };

      let localUpdated = 0;
      let localMatched = 0;

      setSubmissions((prev) =>
        prev.map((sub) => {
          if (!shouldUpdateLocal(sub)) return sub;
          localMatched += 1;
          const prevClass = (sub.studentClass || '').trim();
          const needsChange =
            sub.studentName !== params.studentName ||
            sub.studentRollNo !== params.studentRollNo ||
            prevClass !== params.studentClass;
          if (!needsChange) return sub;
          localUpdated += 1;
          const next: ExamResult = {
            ...sub,
            studentName: params.studentName,
            studentRollNo: params.studentRollNo
          };
          if (params.studentClass) {
            next.studentClass = params.studentClass;
          } else {
            delete next.studentClass;
          }
          return next;
        })
      );

      setSelectedSubmissionModal((prev) => {
        if (!prev || !shouldUpdateLocal(prev)) return prev;
        const next: ExamResult = {
          ...prev,
          studentName: params.studentName,
          studentRollNo: params.studentRollNo
        };
        if (params.studentClass) {
          next.studentClass = params.studentClass;
        } else {
          delete next.studentClass;
        }
        return next;
      });

      return { updatedCount: localUpdated, matchedCount: localMatched };
    };

    if (!(user && isPowerFirebaseAdmin)) {
      return applyIdentityUpdateLocal(new Set<string>(), true);
    }

    try {
      const matchedDocs = new Map<
        string,
        {
          id: string;
          studentName?: string;
          studentRollNo?: string;
          studentClass?: string;
        }
      >();

      const collectSnapshot = (snap: Awaited<ReturnType<typeof getDocsFromServer>>) => {
        for (const d of snap.docs) {
          const data = d.data() as Partial<ExamResult>;
          matchedDocs.set(d.id, {
            id: d.id,
            studentName: data.studentName,
            studentRollNo: data.studentRollNo,
            studentClass: data.studentClass
          });
        }
      };

      if (hasRealUid) {
        const uidSnap = await getDocsFromServer(studentResultsQuery(db, cleanUid));
        collectSnapshot(uidSnap);
      }

      if (!hasRealUid || params.includeEmailLookup || matchedDocs.size === 0) {
        for (const em of uniqueEmails) {
          const emailSnap = await getDocsFromServer(studentResultsByEmailQuery(db, em));
          collectSnapshot(emailSnap);
        }
      }

      const docsToUpdate = Array.from(matchedDocs.values()).filter((item) => {
        const prevName = (item.studentName || '').trim();
        const prevRoll = (item.studentRollNo || '').trim();
        const prevClass = (item.studentClass || '').trim();
        return (
          prevName !== params.studentName ||
          prevRoll !== params.studentRollNo ||
          prevClass !== params.studentClass
        );
      });

      const updatedIds = new Set<string>();
      const BATCH_CHUNK = 400;
      for (let i = 0; i < docsToUpdate.length; i += BATCH_CHUNK) {
        const chunk = docsToUpdate.slice(i, i + BATCH_CHUNK);
        const batch = writeBatch(db);
        for (const item of chunk) {
          batch.update(doc(db, 'results', item.id), {
            studentName: params.studentName,
            studentRollNo: params.studentRollNo,
            studentClass: params.studentClass ? params.studentClass : deleteField()
          });
          updatedIds.add(item.id);
        }
        await batch.commit();
      }

      if (updatedIds.size > 0) {
        applyIdentityUpdateLocal(updatedIds, false);
      }

      return { updatedCount: updatedIds.size, matchedCount: matchedDocs.size };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'results');
      return { updatedCount: 0, matchedCount: 0, failed: true };
    }
  };

  const handleSyncStudentPastResults = async (student: StudentProfile) => {
    if (loggedInAdmin?.role !== 'power') return;
    const rowKey = student.id || student.email;
    const cleanName = (student.name || '').trim().slice(0, 120);
    const cleanRoll = (student.rollNo || '').trim().toUpperCase().slice(0, 64);
    const cleanClass = (student.className || '').trim().slice(0, 120);
    const cleanEmail = (student.email || '').trim().toLowerCase();

    if (!cleanName || !cleanRoll) {
      showToast('Student profile must have a Name and Roll No before syncing results.', 'error');
      return;
    }

    setSyncingStudentResultsKey(rowKey);
    try {
      const outcome = await syncStudentIdentityToResults({
        studentUid: student.uid,
        emails: cleanEmail ? [cleanEmail] : [],
        studentName: cleanName,
        studentRollNo: cleanRoll,
        studentClass: cleanClass,
        includeEmailLookup: true
      });
      if (outcome.failed) return;
      if (outcome.updatedCount > 0) {
        showToast(
          `Synced ${outcome.updatedCount} past exam result${outcome.updatedCount === 1 ? '' : 's'} for ${cleanName} (${cleanRoll}).`,
          'success'
        );
      } else if (outcome.matchedCount === 0) {
        showToast(`No past exam results found for ${cleanName}.`, 'info');
      } else {
        showToast(
          `All ${outcome.matchedCount} past exam result${outcome.matchedCount === 1 ? '' : 's'} for ${cleanName} are already up to date.`,
          'info'
        );
      }
    } finally {
      setSyncingStudentResultsKey(null);
    }
  };

  const handleSyncAllStudentResults = async () => {
    if (loggedInAdmin?.role !== 'power' || syncingAllStudentResults) return;
    if (studentDirectoryList.length === 0) {
      showToast('No student accounts found to sync.', 'info');
      return;
    }

    const byUid = new Map<string, { name: string; rollNo: string; className: string }>();
    const byEmail = new Map<string, { name: string; rollNo: string; className: string }>();

    for (const student of studentDirectoryList) {
      const cleanName = (student.name || '').trim().slice(0, 120);
      const cleanRoll = (student.rollNo || '').trim().toUpperCase().slice(0, 64);
      const cleanClass = (student.className || '').trim().slice(0, 120);
      if (!cleanName || !cleanRoll) continue;

      const entry = { name: cleanName, rollNo: cleanRoll, className: cleanClass };
      const cleanUid = (student.uid || '').trim();
      if (cleanUid && cleanUid !== 'pending' && cleanUid !== 'guest-preview') {
        byUid.set(cleanUid, entry);
      }
      const cleanEmail = (student.email || '').trim().toLowerCase();
      if (cleanEmail) {
        byEmail.set(cleanEmail, entry);
      }
    }

    if (byUid.size === 0 && byEmail.size === 0) {
      showToast('No valid student profiles found to sync.', 'warning');
      return;
    }

    const resolveTarget = (sub: { studentUid?: string; studentEmail?: string }) => {
      const uid = (sub.studentUid || '').trim();
      if (uid && byUid.has(uid)) return byUid.get(uid)!;
      const email = (sub.studentEmail || '').trim().toLowerCase();
      if (email && byEmail.has(email)) return byEmail.get(email)!;
      return null;
    };

    const applyBulkLocalUpdates = (
      updatesById: Map<string, { name: string; rollNo: string; className: string }>
    ) => {
      if (updatesById.size === 0) return;
      setSubmissions((prev) =>
        prev.map((sub) => {
          if (!sub.id || !updatesById.has(sub.id)) return sub;
          const target = updatesById.get(sub.id)!;
          const next: ExamResult = {
            ...sub,
            studentName: target.name,
            studentRollNo: target.rollNo
          };
          if (target.className) {
            next.studentClass = target.className;
          } else {
            delete next.studentClass;
          }
          return next;
        })
      );

      setSelectedSubmissionModal((prev) => {
        if (!prev?.id || !updatesById.has(prev.id)) return prev;
        const target = updatesById.get(prev.id)!;
        const next: ExamResult = {
          ...prev,
          studentName: target.name,
          studentRollNo: target.rollNo
        };
        if (target.className) {
          next.studentClass = target.className;
        } else {
          delete next.studentClass;
        }
        return next;
      });
    };

    setSyncingAllStudentResults(true);
    try {
      if (!(user && isPowerFirebaseAdmin)) {
        const updatesById = new Map<string, { name: string; rollNo: string; className: string }>();
        const touchedStudents = new Set<string>();
        for (const sub of submissions) {
          if (!sub.id) continue;
          const target = resolveTarget(sub);
          if (!target) continue;
          const prevClass = (sub.studentClass || '').trim();
          if (
            sub.studentName === target.name &&
            sub.studentRollNo === target.rollNo &&
            prevClass === target.className
          ) {
            continue;
          }
          updatesById.set(sub.id, target);
          touchedStudents.add(sub.studentUid || (sub.studentEmail || '').toLowerCase());
        }
        applyBulkLocalUpdates(updatesById);
        if (updatesById.size > 0) {
          showToast(
            `Synced ${updatesById.size} past result${updatesById.size === 1 ? '' : 's'} across ${touchedStudents.size} student${touchedStudents.size === 1 ? '' : 's'}.`,
            'success'
          );
        } else {
          showToast('All past exam results are already up to date.', 'info');
        }
        return;
      }

      const sourceRows: Array<{
        id: string;
        studentUid?: string;
        studentEmail?: string;
        studentName?: string;
        studentRollNo?: string;
        studentClass?: string;
      }> =
        isLoaded.results && !hasMoreResults
          ? submissions
              .filter((s): s is ExamResult & { id: string } => Boolean(s.id))
              .map((s) => ({
                id: s.id,
                studentUid: s.studentUid,
                studentEmail: s.studentEmail,
                studentName: s.studentName,
                studentRollNo: s.studentRollNo,
                studentClass: s.studentClass
              }))
          : (await getDocsFromServer(collection(db, 'results'))).docs.map((d) => {
              const data = d.data() as Partial<ExamResult>;
              return {
                id: d.id,
                studentUid: data.studentUid,
                studentEmail: data.studentEmail,
                studentName: data.studentName,
                studentRollNo: data.studentRollNo,
                studentClass: data.studentClass
              };
            });

      const pendingUpdates: Array<{
        id: string;
        target: { name: string; rollNo: string; className: string };
      }> = [];
      const touchedStudents = new Set<string>();

      for (const row of sourceRows) {
        const target = resolveTarget(row);
        if (!target) continue;
        const prevName = (row.studentName || '').trim();
        const prevRoll = (row.studentRollNo || '').trim();
        const prevClass = (row.studentClass || '').trim();
        if (
          prevName === target.name &&
          prevRoll === target.rollNo &&
          prevClass === target.className
        ) {
          continue;
        }
        pendingUpdates.push({ id: row.id, target });
        touchedStudents.add(row.studentUid || (row.studentEmail || '').toLowerCase());
      }

      if (pendingUpdates.length === 0) {
        showToast('All past exam results are already up to date.', 'info');
        return;
      }

      const updatesById = new Map<string, { name: string; rollNo: string; className: string }>();
      const BATCH_CHUNK = 400;
      for (let i = 0; i < pendingUpdates.length; i += BATCH_CHUNK) {
        const chunk = pendingUpdates.slice(i, i + BATCH_CHUNK);
        const batch = writeBatch(db);
        for (const item of chunk) {
          batch.update(doc(db, 'results', item.id), {
            studentName: item.target.name,
            studentRollNo: item.target.rollNo,
            studentClass: item.target.className ? item.target.className : deleteField()
          });
          updatesById.set(item.id, item.target);
        }
        await batch.commit();
      }

      applyBulkLocalUpdates(updatesById);
      showToast(
        `Synced ${pendingUpdates.length} past result${pendingUpdates.length === 1 ? '' : 's'} across ${touchedStudents.size} student${touchedStudents.size === 1 ? '' : 's'}.`,
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'results');
    } finally {
      setSyncingAllStudentResults(false);
    }
  };

  const persistClassPrograms = async (nextItems: ClassProgramItem[]): Promise<boolean> => {
    const cleanItems = nextItems
      .filter((c) => c.name.trim().length > 0)
      .slice(0, 100)
      .map((c) => ({
        id: c.id,
        name: c.name.trim().slice(0, 80),
        active: c.active !== false
      }));

    if (user && isPowerFirebaseAdmin) {
      setIsSavingClasses(true);
      try {
        await setDoc(doc(db, 'app_settings', 'classes'), {
          items: cleanItems,
          updatedAt: Date.now()
        });
        setClassPrograms(cleanItems);
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'app_settings/classes');
        return false;
      } finally {
        setIsSavingClasses(false);
      }
    }

    setClassPrograms(cleanItems);
    return true;
  };

  const handleAddClassProgram = async (rawName: string): Promise<boolean> => {
    if (loggedInAdmin?.role !== 'power') return false;
    const cleanName = rawName.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!cleanName) return false;
    const key = normalizeClassTag(cleanName);
    if (classPrograms.some((c) => normalizeClassTag(c.name) === key)) {
      showToast(`Class "${cleanName}" already exists in the list.`, 'warning');
      return false;
    }
    const nextItem: ClassProgramItem = {
      id: `cls-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      active: true
    };
    const ok = await persistClassPrograms([...classPrograms, nextItem]);
    if (ok) showToast(`Added official class "${cleanName}".`, 'success');
    return ok;
  };

  const handleToggleClassActive = async (id: string) => {
    if (loggedInAdmin?.role !== 'power') return;
    const target = classPrograms.find((c) => c.id === id);
    if (!target) return;
    const nextItems = classPrograms.map((c) => (c.id === id ? { ...c, active: !c.active } : c));
    const ok = await persistClassPrograms(nextItems);
    if (ok) {
      showToast(
        target.active
          ? `Archived "${target.name}" (hidden from new students).`
          : `Restored "${target.name}" to active classes.`,
        'info'
      );
    }
  };

  const handleDeleteClassProgram = async (id: string) => {
    if (loggedInAdmin?.role !== 'power') return;
    const target = classPrograms.find((c) => c.id === id);
    if (!target) return;
    const nextItems = classPrograms.filter((c) => c.id !== id);
    const ok = await persistClassPrograms(nextItems);
    if (ok) showToast(`Removed "${target.name}" from the official class list.`, 'info');
  };

  const handleImportExistingClasses = async () => {
    if (loggedInAdmin?.role !== 'power') return;
    const candidates: string[] = [];
    for (const s of studentDirectoryList) {
      if (s.className && s.className.trim()) candidates.push(s.className.trim());
    }
    for (const r of testRooms) {
      if (Array.isArray(r.targetClasses)) {
        for (const cls of r.targetClasses) {
          if (cls && cls.trim()) candidates.push(cls.trim());
        }
      }
    }
    for (const sub of submissions) {
      if (sub.studentClass && sub.studentClass.trim()) candidates.push(sub.studentClass.trim());
    }

    const existingKeys = new Set(classPrograms.map((c) => normalizeClassTag(c.name)));
    const newItems: ClassProgramItem[] = [];
    for (const raw of candidates) {
      const clean = raw.replace(/\s+/g, ' ').slice(0, 80);
      const key = normalizeClassTag(clean);
      if (!key || existingKeys.has(key)) continue;
      existingKeys.add(key);
      newItems.push({
        id: `cls-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: clean,
        active: true
      });
    }

    if (newItems.length === 0) {
      showToast('No new class names found to import.', 'info');
      return;
    }

    const ok = await persistClassPrograms([...classPrograms, ...newItems]);
    if (ok) {
      showToast(
        `Imported ${newItems.length} class${newItems.length === 1 ? '' : 'es'} into the official list.`,
        'success'
      );
    }
  };

  const handleRenameClassAndSync = async (
    item: ClassProgramItem,
    rawNewName: string
  ): Promise<boolean> => {
    if (loggedInAdmin?.role !== 'power') return false;
    const newName = rawNewName.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!newName) return false;
    const oldKey = normalizeClassTag(item.name);
    const newKey = normalizeClassTag(newName);

    if (newName === item.name) return true;
    const conflict = classPrograms.find(
      (c) => c.id !== item.id && normalizeClassTag(c.name) === newKey
    );
    if (conflict) {
      showToast(`Class "${conflict.name}" already exists.`, 'error');
      return false;
    }

    setIsRenamingClassSync(true);
    try {
      const nextItems = classPrograms.map((c) => (c.id === item.id ? { ...c, name: newName } : c));
      const savedRegistry = await persistClassPrograms(nextItems);
      if (!savedRegistry) return false;

      let studentCount = 0;
      let resultCount = 0;
      let roomCount = 0;

      const matchingStudents = studentDirectoryList.filter(
        (s) => normalizeClassTag(s.className || '') === oldKey
      );
      const matchingRooms = testRooms.filter(
        (r) =>
          Array.isArray(r.targetClasses) &&
          r.targetClasses.some((cls) => normalizeClassTag(cls) === oldKey)
      );

      if (user && isPowerFirebaseAdmin) {
        // 1. Sync student_profiles and student_directory
        for (const s of matchingStudents) {
          const emailLower = (s.email || '').trim().toLowerCase();
          const payload: Omit<StudentProfile, 'id'> = {
            uid: s.uid && s.uid !== 'guest-preview' ? s.uid : 'pending',
            email: emailLower,
            name: s.name,
            rollNo: s.rollNo,
            className: newName,
            ...(s.studentId ? { studentId: s.studentId } : {}),
            ...(s.passwordHash ? { passwordHash: s.passwordHash } : {}),
            status: s.status || 'active',
            managedByUid: s.managedByUid || user.uid,
            createdAt: s.createdAt || Date.now(),
            updatedAt: Date.now()
          };
          const matchingProfileDocs = studentProfilesDocs.filter(
            (p) =>
              p.id === s.id || (emailLower && (p.email || '').trim().toLowerCase() === emailLower)
          );
          for (const p of matchingProfileDocs) {
            if (p.id) await setDoc(doc(db, 'student_profiles', p.id), payload);
          }
          if (emailLower) {
            await setDoc(doc(db, 'student_directory', emailLower), payload);
          }
          studentCount += 1;
        }

        // 2. Sync matching past results in chunks (uses Power Admin identity-update rule)
        const sourceResults: Array<{
          id: string;
          studentName?: string;
          studentRollNo?: string;
          studentClass?: string;
        }> =
          isLoaded.results && !hasMoreResults
            ? submissions
                .filter((s): s is ExamResult & { id: string } => Boolean(s.id))
                .map((s) => ({
                  id: s.id,
                  studentName: s.studentName,
                  studentRollNo: s.studentRollNo,
                  studentClass: s.studentClass
                }))
            : (await getDocsFromServer(collection(db, 'results'))).docs.map((d) => {
                const data = d.data() as Partial<ExamResult>;
                return {
                  id: d.id,
                  studentName: data.studentName,
                  studentRollNo: data.studentRollNo,
                  studentClass: data.studentClass
                };
              });

        const resultUpdates = sourceResults.filter(
          (r) =>
            normalizeClassTag(r.studentClass || '') === oldKey &&
            r.studentName &&
            r.studentRollNo
        );
        const BATCH_CHUNK = 400;
        for (let i = 0; i < resultUpdates.length; i += BATCH_CHUNK) {
          const chunk = resultUpdates.slice(i, i + BATCH_CHUNK);
          const batch = writeBatch(db);
          for (const r of chunk) {
            batch.update(doc(db, 'results', r.id), {
              studentName: r.studentName!,
              studentRollNo: r.studentRollNo!,
              studentClass: newName
            });
          }
          await batch.commit();
        }
        resultCount = resultUpdates.length;

        // 3. Sync matching testRooms targetClasses
        if (matchingRooms.length > 0) {
          const roomBatch = writeBatch(db);
          for (const r of matchingRooms) {
            const nextTargets = (r.targetClasses || []).map((cls) =>
              normalizeClassTag(cls) === oldKey ? newName : cls
            );
            roomBatch.update(doc(db, 'testRooms', r.id), { targetClasses: nextTargets });
          }
          await roomBatch.commit();
          roomCount = matchingRooms.length;
        }
      } else {
        studentCount = matchingStudents.length;
        roomCount = matchingRooms.length;
      }

      // Update local state immediately
      setStudentProfilesDocs((prev) =>
        prev.map((p) =>
          normalizeClassTag(p.className || '') === oldKey ? { ...p, className: newName } : p
        )
      );
      setStudentDirectoryDocs((prev) =>
        prev.map((p) =>
          normalizeClassTag(p.className || '') === oldKey ? { ...p, className: newName } : p
        )
      );
      setSubmissions((prev) =>
        prev.map((s) => {
          if (normalizeClassTag(s.studentClass || '') !== oldKey) return s;
          if (!user || !isPowerFirebaseAdmin) resultCount += 1;
          return { ...s, studentClass: newName };
        })
      );
      setTestRooms((prev) =>
        prev.map((r) => {
          if (
            !Array.isArray(r.targetClasses) ||
            !r.targetClasses.some((cls) => normalizeClassTag(cls) === oldKey)
          ) {
            return r;
          }
          return {
            ...r,
            targetClasses: r.targetClasses.map((cls) =>
              normalizeClassTag(cls) === oldKey ? newName : cls
            )
          };
        })
      );

      showToast(
        `Renamed "${item.name}" → "${newName}" (synced ${studentCount} student${studentCount === 1 ? '' : 's'}, ${resultCount} result${resultCount === 1 ? '' : 's'}, ${roomCount} room${roomCount === 1 ? '' : 's'}).`,
        'success'
      );
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'app_settings/classes');
      return false;
    } finally {
      setIsRenamingClassSync(false);
    }
  };

  const handleSaveStudentAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loggedInAdmin?.role !== 'power') return;

    const cleanName = stuNameInput.trim().slice(0, 120);
    const cleanClass = stuClassInput.trim().slice(0, 120);
    const cleanRoll = normalizeRollNo(stuRollNoInput).trim();
    const cleanStudentId = stuIdInput.trim().toUpperCase().slice(0, 64);
    const cleanEmail = stuEmailInput.trim().toLowerCase().slice(0, 160);
    const cleanPass = stuPassInput.trim();

    if (!cleanName || !cleanRoll || !cleanEmail || !cleanEmail.includes('@') || cleanEmail.length < 3) {
      showToast('Enter Student Name, Roll No, and a valid Email ID.', 'error');
      return;
    }

    if (!isValidRollNo(cleanRoll)) {
      showToast(
        'Invalid Roll Number format. Use 2–32 letters/numbers (e.g. BSIT-2026-042).',
        'error'
      );
      return;
    }

    if (cleanPass && cleanPass.length < 4) {
      showToast('Student Password must be at least 4 characters (or leave blank).', 'error');
      return;
    }

    const oldEmail = (editingStudentProfile?.email || '').trim().toLowerCase();
    const emailConflict = studentDirectoryList.find(
      (s) =>
        (s.email || '').trim().toLowerCase() === cleanEmail &&
        (!editingStudentProfile || (s.email || '').trim().toLowerCase() !== oldEmail)
    );
    if (emailConflict) {
      showToast(`A student account with email "${cleanEmail}" already exists.`, 'error');
      return;
    }

    const nowTs = Date.now();
    const nextPasswordHash = cleanPass
      ? await sha256Hex(cleanPass)
      : editingStudentProfile?.passwordHash || '';

    const matchingProfileDoc = editingStudentProfile
      ? studentProfilesDocs.find(
          (p) =>
            p.id === editingStudentProfile.id ||
            (oldEmail && (p.email || '').trim().toLowerCase() === oldEmail)
        )
      : null;

    const targetProfileDocId =
      matchingProfileDoc?.id ||
      (editingStudentProfile?.id && !editingStudentProfile.id.includes('@')
        ? editingStudentProfile.id
        : editingStudentProfile?.uid &&
          editingStudentProfile.uid !== 'pending' &&
          editingStudentProfile.uid !== 'guest-preview'
        ? editingStudentProfile.uid
        : `stu-${nowTs}`);

    const existingUid =
      matchingProfileDoc?.uid || editingStudentProfile?.uid || 'pending';

    const payload: Omit<StudentProfile, 'id'> = {
      uid: existingUid && existingUid !== 'guest-preview' ? existingUid : 'pending',
      email: cleanEmail,
      name: cleanName,
      rollNo: cleanRoll,
      ...(cleanClass ? { className: cleanClass } : {}),
      ...(cleanStudentId ? { studentId: cleanStudentId } : {}),
      ...(nextPasswordHash ? { passwordHash: nextPasswordHash } : {}),
      status: stuStatusInput,
      managedByUid: user?.uid || 'local-power-admin',
      createdAt: editingStudentProfile?.createdAt || nowTs,
      updatedAt: nowTs
    };

    if (user && isPowerFirebaseAdmin) {
      try {
        await setDoc(doc(db, 'student_profiles', targetProfileDocId), payload);
        if (oldEmail && oldEmail !== cleanEmail) {
          await deleteDoc(doc(db, 'student_directory', oldEmail));
        }
        await setDoc(doc(db, 'student_directory', cleanEmail), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `student_directory/${cleanEmail}`);
        return;
      }
    } else {
      const savedEntry: StudentProfile = { id: targetProfileDocId, ...payload };
      setStudentProfilesDocs((prev) => {
        const filtered = prev.filter(
          (p) =>
            p.id !== targetProfileDocId &&
            (!oldEmail || (p.email || '').trim().toLowerCase() !== oldEmail)
        );
        return [savedEntry, ...filtered];
      });
      setStudentDirectoryDocs((prev) => {
        const filtered = prev.filter((p) => {
          const em = (p.email || '').trim().toLowerCase();
          return em !== cleanEmail && (!oldEmail || em !== oldEmail);
        });
        return [{ id: cleanEmail, ...payload }, ...filtered];
      });
    }

    let syncSummary = '';
    if (editingStudentProfile) {
      const prevName = (editingStudentProfile.name || '').trim();
      const prevRoll = (editingStudentProfile.rollNo || '').trim().toUpperCase();
      const prevClass = (editingStudentProfile.className || '').trim();
      const identityChanged =
        prevName !== cleanName || prevRoll !== cleanRoll || prevClass !== cleanClass;

      if (identityChanged) {
        const outcome = await syncStudentIdentityToResults({
          studentUid: payload.uid,
          emails: [oldEmail, cleanEmail].filter(Boolean),
          studentName: cleanName,
          studentRollNo: cleanRoll,
          studentClass: cleanClass,
          includeEmailLookup: true
        });
        if (!outcome.failed && outcome.updatedCount > 0) {
          syncSummary = ` Synced ${outcome.updatedCount} past exam result${outcome.updatedCount === 1 ? '' : 's'}.`;
        }
      }
    }

    handleCancelEditStudent();
    showToast(
      editingStudentProfile
        ? `Updated student account for ${cleanName} (${cleanRoll}).${syncSummary}`
        : `Created student account for ${cleanName} (${cleanRoll}).`,
      'success'
    );
  };

  const handleToggleStudentStatus = async (student: StudentProfile) => {
    if (loggedInAdmin?.role !== 'power') return;
    const nextStatus: 'active' | 'suspended' =
      student.status === 'suspended' ? 'active' : 'suspended';
    const emailLower = (student.email || '').trim().toLowerCase();
    const nowTs = Date.now();

    const payload: Omit<StudentProfile, 'id'> = {
      uid:
        student.uid && student.uid !== 'guest-preview'
          ? student.uid
          : 'pending',
      email: emailLower,
      name: student.name,
      rollNo: student.rollNo,
      ...(student.className ? { className: student.className } : {}),
      ...(student.studentId ? { studentId: student.studentId } : {}),
      ...(student.passwordHash ? { passwordHash: student.passwordHash } : {}),
      status: nextStatus,
      managedByUid: user?.uid || 'local-power-admin',
      createdAt: student.createdAt || nowTs,
      updatedAt: nowTs
    };

    if (user && isPowerFirebaseAdmin) {
      try {
        const matchingProfiles = studentProfilesDocs.filter(
          (p) =>
            p.id === student.id ||
            (emailLower && (p.email || '').trim().toLowerCase() === emailLower)
        );
        if (matchingProfiles.length > 0) {
          for (const p of matchingProfiles) {
            await setDoc(doc(db, 'student_profiles', p.id!), payload);
          }
        } else if (student.id && !student.id.includes('@')) {
          await setDoc(doc(db, 'student_profiles', student.id), payload);
        }
        if (emailLower) {
          await setDoc(doc(db, 'student_directory', emailLower), payload);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `student_directory/${emailLower}`);
        return;
      }
    } else {
      setStudentProfilesDocs((prev) =>
        prev.map((p) =>
          p.id === student.id || (p.email || '').trim().toLowerCase() === emailLower
            ? { ...p, ...payload }
            : p
        )
      );
      setStudentDirectoryDocs((prev) =>
        prev.map((p) =>
          (p.email || '').trim().toLowerCase() === emailLower ? { ...p, ...payload } : p
        )
      );
    }

    showToast(
      nextStatus === 'suspended'
        ? `Suspended student ${student.name}.`
        : `Activated student ${student.name}.`,
      'info'
    );
  };

  const handleDeleteStudentAccount = async (student: StudentProfile) => {
    if (loggedInAdmin?.role !== 'power') return;
    const emailLower = (student.email || '').trim().toLowerCase();

    if (user && isPowerFirebaseAdmin) {
      try {
        const matchingProfiles = studentProfilesDocs.filter(
          (p) =>
            p.id === student.id ||
            (emailLower && (p.email || '').trim().toLowerCase() === emailLower)
        );
        for (const p of matchingProfiles) {
          if (p.id) {
            await deleteDoc(doc(db, 'student_profiles', p.id));
          }
        }
        if (student.id && !student.id.includes('@') && !matchingProfiles.some((p) => p.id === student.id)) {
          await deleteDoc(doc(db, 'student_profiles', student.id));
        }
        if (emailLower) {
          await deleteDoc(doc(db, 'student_directory', emailLower));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `student_directory/${emailLower}`);
        return;
      }
    } else {
      setStudentProfilesDocs((prev) =>
        prev.filter(
          (p) =>
            p.id !== student.id &&
            (!emailLower || (p.email || '').trim().toLowerCase() !== emailLower)
        )
      );
      setStudentDirectoryDocs((prev) =>
        prev.filter((p) => (p.email || '').trim().toLowerCase() !== emailLower)
      );
    }

    if (emailLower) {
      setStudentProfiles((prev) => {
        const copy = { ...prev };
        delete copy[emailLower];
        return copy;
      });
    }
    if (editingStudentProfile && (editingStudentProfile.id === student.id || (editingStudentProfile.email || '').toLowerCase() === emailLower)) {
      handleCancelEditStudent();
    }
    setConfirmDeleteStudentId(null);
    showToast(`Deleted student account for ${student.name}.`, 'info');
  };

  // ==========================================
  // 6. TEST ROOMS, QUESTION BANK & CSV EXPORT
  // ==========================================
  const handleUpdateQuestion = async (
    qId: string,
    payload: { topic: string; question: string; options: string[]; correctIndex: number }
  ): Promise<boolean> => {
    const targetQ = questions.find((q) => q.id === qId);
    if (!targetQ) {
      showToast('Question not found.', 'error');
      return false;
    }
    if (loggedInAdmin && loggedInAdmin.role !== 'power' && !doesAdminOwnItem(targetQ, loggedInAdmin)) {
      showToast('You can only edit your own questions.', 'error');
      return false;
    }

    const cleanTopic = payload.topic.trim().slice(0, 120);
    const cleanQuestion = payload.question.trim().slice(0, 1000);
    const cleanOptions = payload.options.slice(0, 4).map((o) => o.trim().slice(0, 400));
    const cleanCorrect = Math.max(0, Math.min(3, Math.floor(Number(payload.correctIndex) || 0)));

    if (!cleanTopic || cleanQuestion.length < 3 || cleanOptions.length !== 4 || cleanOptions.some((o) => !o)) {
      showToast('Please enter a topic, question (3+ chars), and all 4 options.', 'error');
      return false;
    }

    if (user && isFirebaseAdmin) {
      try {
        await updateDoc(doc(db, 'questions', qId), {
          topic: cleanTopic,
          question: cleanQuestion,
          options: cleanOptions,
          correctIndex: cleanCorrect
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `questions/${qId}`);
        return false;
      }
    } else {
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === qId
            ? { ...q, topic: cleanTopic, question: cleanQuestion, options: cleanOptions, correctIndex: cleanCorrect }
            : q
        )
      );
    }

    showToast('Question updated in Question Bank.', 'success');
    return true;
  };

  const handleDeleteQuestion = async (qId: string) => {
    if (loggedInAdmin && loggedInAdmin.role !== 'power') {
      const targetQ = questions.find((q) => q.id === qId);
      if (targetQ && !doesAdminOwnItem(targetQ, loggedInAdmin)) {
        showToast('You can only delete your own questions.', 'error');
        return;
      }
    }

    if (user && isFirebaseAdmin) {
      try {
        await deleteDoc(doc(db, 'questions', qId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `questions/${qId}`);
      }
    } else {
      setQuestions((prev) => prev.filter((q) => q.id !== qId));
    }
    showToast('Question removed from Question Bank.', 'info');
  };

  const handleDeleteTopic = async (topicName: string): Promise<boolean> => {
    const cleanTopic = topicName.trim();
    if (!cleanTopic) return false;

    const toDelete = questions.filter((q) => {
      if ((q.topic || '').trim() !== cleanTopic) return false;
      if (loggedInAdmin && loggedInAdmin.role !== 'power') {
        return doesAdminOwnItem(q, loggedInAdmin);
      }
      return true;
    });

    if (toDelete.length === 0) {
      showToast('No questions found to delete in this topic.', 'info');
      return false;
    }

    const deleteIds = new Set(toDelete.map((q) => q.id));

    if (user && isFirebaseAdmin) {
      try {
        const CHUNK_SIZE = 450;
        for (let i = 0; i < toDelete.length; i += CHUNK_SIZE) {
          const chunk = toDelete.slice(i, i + CHUNK_SIZE);
          const batch = writeBatch(db);
          for (const q of chunk) {
            batch.delete(doc(db, 'questions', q.id));
          }
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, 'questions');
        return false;
      }
    } else {
      setQuestions((prev) => prev.filter((q) => !deleteIds.has(q.id)));
    }

    if (targetTopic.trim() === cleanTopic) {
      const remainingTopics = Array.from(
        new Set(
          questions
            .filter((q) => !deleteIds.has(q.id) && (!loggedInAdmin || loggedInAdmin.role === 'power' || doesAdminOwnItem(q, loggedInAdmin)))
            .map((q) => (q.topic || '').trim())
            .filter(Boolean)
        )
      );
      setTargetTopic(remainingTopics[0] || '__NEW__');
    }

    showToast(
      `Deleted topic "${cleanTopic}" (${toDelete.length} MCQ${toDelete.length === 1 ? '' : 's'}).`,
      'info'
    );
    return true;
  };

  const handleRenameTopic = async (oldTopic: string, newTopicRaw: string): Promise<boolean> => {
    const cleanOld = oldTopic.trim();
    const cleanNew = newTopicRaw.replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!cleanOld || !cleanNew) {
      showToast('Please enter a valid new topic name.', 'error');
      return false;
    }
    if (cleanOld === cleanNew) return true;

    const toUpdate = questions.filter((q) => {
      if ((q.topic || '').trim() !== cleanOld) return false;
      if (loggedInAdmin && loggedInAdmin.role !== 'power') {
        return doesAdminOwnItem(q, loggedInAdmin);
      }
      return true;
    });

    if (toUpdate.length === 0) {
      showToast('No questions found to rename in this topic.', 'info');
      return false;
    }

    const updateIds = new Set(toUpdate.map((q) => q.id));

    if (user && isFirebaseAdmin) {
      try {
        const CHUNK_SIZE = 450;
        for (let i = 0; i < toUpdate.length; i += CHUNK_SIZE) {
          const chunk = toUpdate.slice(i, i + CHUNK_SIZE);
          const batch = writeBatch(db);
          for (const q of chunk) {
            batch.update(doc(db, 'questions', q.id), { topic: cleanNew });
          }
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'questions');
        return false;
      }
    } else {
      setQuestions((prev) =>
        prev.map((q) => (updateIds.has(q.id) ? { ...q, topic: cleanNew } : q))
      );
    }

    if (targetTopic.trim() === cleanOld) setTargetTopic(cleanNew);
    if (newRoomTopic.trim() === cleanOld) setNewRoomTopic(cleanNew);
    setNewRoomTopics((prev) => prev.map((t) => (t === cleanOld ? cleanNew : t)));
    showToast(`Renamed "${cleanOld}" to "${cleanNew}" (${toUpdate.length} MCQs).`, 'success');
    return true;
  };

  const handleCleanupTopicDuplicates = async (topicName: string): Promise<number> => {
    const cleanTopic = topicName.trim();
    if (!cleanTopic) return 0;

    const topicQs = questions
      .filter((q) => {
        if ((q.topic || '').trim() !== cleanTopic) return false;
        if (loggedInAdmin && loggedInAdmin.role !== 'power') {
          return doesAdminOwnItem(q, loggedInAdmin);
        }
        return true;
      })
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

    const seen = new Set<string>();
    const duplicates: Question[] = [];
    for (const q of topicQs) {
      const stemKey = normalizeQuestionKey(q.question);
      const optsKey = (q.options || []).map((o) => normalizeQuestionKey(o)).join('|');
      const key = `${stemKey}::${optsKey}`;
      if (stemKey && seen.has(key)) {
        duplicates.push(q);
      } else if (stemKey) {
        seen.add(key);
      }
    }

    if (duplicates.length === 0) {
      showToast(`No duplicates found in "${cleanTopic}".`, 'info');
      return 0;
    }

    const dupIds = new Set(duplicates.map((q) => q.id));
    if (user && isFirebaseAdmin) {
      try {
        const CHUNK_SIZE = 450;
        for (let i = 0; i < duplicates.length; i += CHUNK_SIZE) {
          const chunk = duplicates.slice(i, i + CHUNK_SIZE);
          const batch = writeBatch(db);
          for (const q of chunk) {
            batch.delete(doc(db, 'questions', q.id));
          }
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, 'questions');
        return 0;
      }
    } else {
      setQuestions((prev) => prev.filter((q) => !dupIds.has(q.id)));
    }

    showToast(
      `Removed ${duplicates.length} duplicate MCQ${duplicates.length === 1 ? '' : 's'} from "${cleanTopic}".`,
      'success'
    );
    return duplicates.length;
  };

  const isCheckingTestIdRef = useRef(false);
  /** Shows the reason when the Test ID cannot be used. */
  const isTestIdFree = async (testId: string, exceptRoomId?: string): Promise<boolean> => {
    // A double click must not save the same room twice while the first check is running
    if (isCheckingTestIdRef.current) return false;
    isCheckingTestIdRef.current = true;
    try {
      const isTaken =
        testRooms.some((r) => r.id !== exceptRoomId && r.testId.toUpperCase() === testId) ||
        (user && isFirebaseAdmin && (await isTestIdTaken(db, testId, exceptRoomId)));
      if (isTaken) showToast('Another Test Room already uses this Test ID.', 'error');
      return !isTaken;
    } catch (err) {
      console.error('Test ID check failed:', err);
      showToast(getFirestoreErrorMessage(err), 'error');
      return false;
    } finally {
      isCheckingTestIdRef.current = false;
    }
  };

  const handleCreateTestRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = newRoomId.trim().toUpperCase();
    const cleanPass = newRoomPass.trim();

    const selectedTopics = Array.from(
      new Set(
        (newRoomTopics.length > 0 ? newRoomTopics : newRoomTopic ? [newRoomTopic] : [])
          .map((t) => t.trim())
          .filter(Boolean)
      )
    ).slice(0, 20);

    if (!cleanId || !cleanPass || selectedTopics.length === 0) {
      showToast('Please enter Test ID, Test Password, and at least one Subject/Topic.', 'error');
      return;
    }

    if (!(await isTestIdFree(cleanId))) return;

    const parsedStartsAt = newRoomStartsAt ? new Date(newRoomStartsAt).getTime() : undefined;
    const parsedEndsAt = newRoomEndsAt ? new Date(newRoomEndsAt).getTime() : undefined;
    if (parsedStartsAt && parsedEndsAt && parsedEndsAt <= parsedStartsAt) {
      showToast('Exam End time must be after Exam Start time.', 'error');
      return;
    }

    const parsedClasses = parseTargetClassesInput(newRoomTargetClasses);
    const topicLabel = selectedTopics.join(' + ').slice(0, 120);

    const roomData: Omit<TestRoom, 'id'> = {
      testId: cleanId,
      testPassword: cleanPass,
      topic: topicLabel,
      topics: selectedTopics,
      questionsPerStudent: Math.max(1, Number(newRoomQCount) || 5),
      durationMinutes: Math.max(1, Number(newRoomDuration) || 5),
      passingPercentage: Math.min(100, Math.max(1, Number(newRoomPassPct) || 80)),
      singleAttemptOnly: Boolean(newRoomSingleAttempt),
      maxViolations: MAX_EXAM_VIOLATIONS,
      hideFromList: Boolean(newRoomHideFromList),
      allowAnswerReview: Boolean(newRoomAllowReview),
      ...(parsedClasses.length > 0 ? { targetClasses: parsedClasses } : {}),
      ...(parsedStartsAt && Number.isFinite(parsedStartsAt) ? { startsAt: parsedStartsAt } : {}),
      ...(parsedEndsAt && Number.isFinite(parsedEndsAt) ? { endsAt: parsedEndsAt } : {}),
      ownerUid: user?.uid || 'local-admin',
      ownerKey: loggedInAdmin?.identifier || loggedInAdmin?.name?.toLowerCase() || '',
      ownerEmail: loggedInAdmin?.email || '',
      ownerName: loggedInAdmin?.name || 'Instructor',
      createdAt: Date.now()
    };

    if (user && isFirebaseAdmin) {
      try {
        await addDoc(collection(db, 'testRooms'), roomData);
        setNewRoomId('');
        setNewRoomPass('');
        setNewRoomSingleAttempt(false);
        setNewRoomStartsAt('');
        setNewRoomEndsAt('');
        setNewRoomTargetClasses('');
        setNewRoomHideFromList(false);
        setNewRoomAllowReview(true);
        showToast(`Test Room "${cleanId}" saved to Firebase Cloud.`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'testRooms');
      }
    } else {
      setTestRooms((prev) => [{ id: `room-${Date.now()}`, ...roomData }, ...prev]);
      setNewRoomId('');
      setNewRoomPass('');
      setNewRoomSingleAttempt(false);
      setNewRoomStartsAt('');
      setNewRoomEndsAt('');
      setNewRoomTargetClasses('');
      setNewRoomHideFromList(false);
      setNewRoomAllowReview(true);
      showToast(
        `Test Room "${cleanId}" created in LOCAL MODE only (not visible on other PCs). Sign in with Google to sync to cloud.`,
        'warning'
      );
    }
  };

  const handleUpdateTestRoom = async (
    roomId: string,
    payload: {
      testId: string;
      testPassword: string;
      topics: string[];
      questionsPerStudent: number;
      durationMinutes: number;
      passingPercentage: number;
      singleAttemptOnly: boolean;
      hideFromList: boolean;
      allowAnswerReview: boolean;
      targetClassesInput: string;
      startsAtInput: string;
      endsAtInput: string;
    }
  ): Promise<boolean> => {
    const existingRoom = testRooms.find((r) => r.id === roomId);
    if (!existingRoom) {
      showToast('Test Room not found.', 'error');
      return false;
    }
    if (loggedInAdmin && loggedInAdmin.role !== 'power' && !doesAdminOwnItem(existingRoom, loggedInAdmin)) {
      showToast('You can only edit your own Test Rooms.', 'error');
      return false;
    }

    const cleanId = payload.testId.trim().toUpperCase().slice(0, 64);
    const cleanPass = payload.testPassword.trim().slice(0, 128);
    const cleanTopics = Array.from(
      new Set(payload.topics.map((t) => t.trim()).filter(Boolean))
    ).slice(0, 20);

    if (!cleanId || !cleanPass || cleanTopics.length === 0) {
      showToast('Enter Test ID, Password, and select at least one topic.', 'error');
      return false;
    }
    if (!(await isTestIdFree(cleanId, roomId))) return false;

    const parsedStartsAt = payload.startsAtInput ? new Date(payload.startsAtInput).getTime() : undefined;
    const parsedEndsAt = payload.endsAtInput ? new Date(payload.endsAtInput).getTime() : undefined;
    if (parsedStartsAt && parsedEndsAt && parsedEndsAt <= parsedStartsAt) {
      showToast('Exam End time must be after Exam Start time.', 'error');
      return false;
    }

    const parsedClasses = parseTargetClassesInput(payload.targetClassesInput);
    const topicLabel = cleanTopics.join(' + ').slice(0, 120);

    const updatedFields: Partial<TestRoom> = {
      testId: cleanId,
      testPassword: cleanPass,
      topic: topicLabel,
      topics: cleanTopics,
      questionsPerStudent: Math.min(200, Math.max(1, Number(payload.questionsPerStudent) || 5)),
      durationMinutes: Math.min(300, Math.max(1, Number(payload.durationMinutes) || 5)),
      passingPercentage: Math.min(100, Math.max(1, Number(payload.passingPercentage) || 80)),
      singleAttemptOnly: Boolean(payload.singleAttemptOnly),
      hideFromList: Boolean(payload.hideFromList),
      allowAnswerReview: Boolean(payload.allowAnswerReview),
      targetClasses: parsedClasses,
      ...(parsedStartsAt && Number.isFinite(parsedStartsAt) ? { startsAt: parsedStartsAt } : {}),
      ...(parsedEndsAt && Number.isFinite(parsedEndsAt) ? { endsAt: parsedEndsAt } : {})
    };

    if (user && isFirebaseAdmin) {
      try {
        await updateDoc(doc(db, 'testRooms', roomId), updatedFields);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `testRooms/${roomId}`);
        return false;
      }
    } else {
      setTestRooms((prev) =>
        prev.map((r) => (r.id === roomId ? { ...r, ...updatedFields } : r))
      );
    }

    showToast(`Updated Test Room "${cleanId}".`, 'success');
    return true;
  };

  const handleResumeExamDraft = () => {
    if (!pendingExamDraft) return;
    const remainingSec = Math.floor((pendingExamDraft.examEndsAt - Date.now()) / 1000);
    if (remainingSec <= 1) {
      clearExamDraft(pendingExamDraft.userUid);
      setPendingExamDraft(null);
      showToast('Your saved exam draft has expired.', 'warning');
      return;
    }

    setStudentEmail(pendingExamDraft.studentEmail);
    setStudentName(pendingExamDraft.studentName);
    setStudentRollNo(pendingExamDraft.studentRollNo);
    setStudentClass(pendingExamDraft.studentClass);
    setActiveRoom(pendingExamDraft.activeRoom);
    setTestQuestions(pendingExamDraft.testQuestions);
    setUserAnswers(pendingExamDraft.userAnswers || []);
    setSelectedOptionIdx(
      pendingExamDraft.selectedOptionIdx !== null && pendingExamDraft.selectedOptionIdx !== undefined
        ? pendingExamDraft.selectedOptionIdx
        : null
    );
    setCurrentQuestionIdx(
      Math.max(0, Math.min(pendingExamDraft.testQuestions.length - 1, pendingExamDraft.currentQuestionIdx || 0))
    );
    setPerQuestionSeconds(pendingExamDraft.perQuestionSeconds || 60);
    setQuestionTimeLeft(pendingExamDraft.perQuestionSeconds || 60);
    setTimeRemaining(remainingSec);
    setTestStartTime(pendingExamDraft.testStartTime);
    examStartedAtMsRef.current = pendingExamDraft.testStartTime;
    lastViolationAtMsRef.current = 0;
    violationLogRef.current = pendingExamDraft.violationLog || [];
    minorEventsRef.current = pendingExamDraft.minorEventsCount || 0;
    fastAnswersRef.current = pendingExamDraft.fastAnswersCount || 0;
    currentSessionIdRef.current = pendingExamDraft.sessionId || getOrCreateTabSessionId();
    currentDeviceInfoRef.current = getDeviceSummary();
    setTabWarnings(pendingExamDraft.tabWarnings || 0);
    warningsRef.current = pendingExamDraft.tabWarnings || 0;
    questionEnteredAtRef.current = Date.now();
    setActiveResult(null);
    setPendingExamDraft(null);
    enterExamFullscreen();
    setStudentStep('testing');
    showToast(`Resumed ${pendingExamDraft.activeRoom.testId} from your saved progress.`, 'success');
  };

  const handleDiscardExamDraft = () => {
    clearExamDraft(user?.uid || 'guest');
    setPendingExamDraft(null);
    showToast('Saved exam draft discarded.', 'info');
  };

  const handleUnlockExamSession = async (studentUid: string, studentLabel: string) => {
    if (user && isFirebaseAdmin) {
      try {
        await deleteDoc(doc(db, 'exam_sessions', studentUid));
        setExamSessions((prev) => prev.filter((s) => (s.id || s.studentUid) !== studentUid));
        showToast(`Unlocked active exam lock for ${studentLabel}.`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `exam_sessions/${studentUid}`);
      }
    } else {
      setExamSessions((prev) => prev.filter((s) => (s.id || s.studentUid) !== studentUid));
      showToast(`Unlocked session for ${studentLabel}.`, 'info');
    }
  };

  const handleResetStudentAttempt = async (result: ExamResult): Promise<boolean> => {
    if (!result.id) return false;
    if (loggedInAdmin && loggedInAdmin.role !== 'power' && !doesAdminOwnItem(result, loggedInAdmin)) {
      showToast('You can only reset attempts for your own tests.', 'error');
      return false;
    }
    if (user && isFirebaseAdmin) {
      try {
        await deleteDoc(doc(db, 'results', result.id));
        setSubmissions((prev) => prev.filter((s) => s.id !== result.id));
        if (selectedSubmissionModal?.id === result.id) {
          setSelectedSubmissionModal(null);
        }
        showToast(
          `Reset attempt for ${result.studentName} (${result.testId}). They can retake the exam now.`,
          'success'
        );
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `results/${result.id}`);
        return false;
      }
    } else {
      setSubmissions((prev) => prev.filter((s) => s.id !== result.id));
      if (selectedSubmissionModal?.id === result.id) {
        setSelectedSubmissionModal(null);
      }
      showToast(`Reset attempt for ${result.studentName}.`, 'info');
      return true;
    }
  };

  const handleDeleteTestRoom = async (roomId: string) => {
    if (loggedInAdmin && loggedInAdmin.role !== 'power') {
      const targetRoom = testRooms.find((r) => r.id === roomId);
      if (targetRoom && !doesAdminOwnItem(targetRoom, loggedInAdmin)) {
        showToast('You can only delete your own Test Rooms.', 'error');
        return;
      }
    }

    if (user && isFirebaseAdmin) {
      try {
        await deleteDoc(doc(db, 'testRooms', roomId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `testRooms/${roomId}`);
      }
    } else {
      setTestRooms((prev) => prev.filter((r) => r.id !== roomId));
    }
    showToast('Test Room deleted.', 'info');
  };

  const handleShareTestRoom = async (room: TestRoom) => {
    const portalUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?testId=${encodeURIComponent(room.testId)}`
        : '';
    const shareText = [
      `NIMS Exam Invitation`,
      `Subject: ${room.topic}`,
      room.targetClasses?.length ? `Class: ${room.targetClasses.join(', ')}` : '',
      `Test ID: ${room.testId}`,
      `Password: ${room.testPassword}`,
      `Questions: ${room.questionsPerStudent} | Duration: ${room.durationMinutes} min | Passing: ${room.passingPercentage}%`,
      portalUrl ? `Portal Link: ${portalUrl}` : ''
    ]
      .filter(Boolean)
      .join('\n');

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
        showToast(
          `Copied Test "${room.testId}" (Password: ${room.testPassword}) to share with students!`,
          'success'
        );
        return;
      }
    } catch {
      // Clipboard blocked in iframe fallback
    }
    showToast(
      `Share with students — Test ID: ${room.testId} | Password: ${room.testPassword}`,
      'info'
    );
  };

  const handleImportParsedQuestions = async (items: ParsedMcq[], sourceLabel = 'MCQs') => {
    const chosenTopic = (targetTopic === '__NEW__' ? customTopicInput.trim() : targetTopic)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);
    if (!chosenTopic) {
      showToast('Please select or enter a Subject Topic.', 'error');
      return;
    }
    if (items.length === 0) {
      showToast('No valid MCQs detected. Check the format and try again.', 'error');
      return;
    }
    if (!isLoaded.questions) {
      showToast('Your question bank is still loading, so duplicates cannot be checked. Try again in a moment.', 'warning');
      return;
    }

    // Build normalized key set of existing questions in THIS instructor's bank for the target topic
    const existingKeys = new Set<string>();
    const chosenTopicLower = chosenTopic.toLowerCase();
    for (const q of scopedQuestions) {
      if ((q.topic || '').trim().toLowerCase() === chosenTopicLower) {
        const key = normalizeQuestionKey(q.question);
        if (key) existingKeys.add(key);
      }
    }

    const cleanStr = (val: string, maxLen: number) =>
      String(val || '').replace(/\s+/g, ' ').trim().slice(0, maxLen);

    const uniqueNewItems: {
      question: string;
      options: string[];
      correctIndex: number;
    }[] = [];
    let duplicateCount = 0;
    let invalidCount = 0;

    for (const item of items) {
      const qText = cleanStr(item.question, 1000);
      const rawOpts = Array.isArray(item.options) ? item.options.slice(0, 4) : [];
      const cleanOpts = rawOpts.map((o) => cleanStr(o, 400));
      const cIdx = Math.min(3, Math.max(0, Math.round(Number(item.correctIndex) || 0)));

      if (qText.length < 3 || cleanOpts.length !== 4 || cleanOpts.some((o) => o.length === 0)) {
        invalidCount++;
        continue;
      }

      const normKey = normalizeQuestionKey(qText);
      if (normKey && existingKeys.has(normKey)) {
        duplicateCount++;
        continue;
      }
      if (normKey) existingKeys.add(normKey);

      uniqueNewItems.push({
        question: qText,
        options: cleanOpts,
        correctIndex: cIdx
      });
    }

    if (uniqueNewItems.length === 0) {
      showToast(
        duplicateCount > 0
          ? `All ${duplicateCount} ${sourceLabel} are already in "${chosenTopic}" — 0 duplicates added.`
          : 'No valid MCQs left to import. Check question and option formatting.',
        'warning'
      );
      return;
    }

    const baseTimestamp = Date.now();
    const ownerUid = cleanStr(user?.uid || 'local-admin', 128);
    const ownerKey = cleanStr(loggedInAdmin?.identifier || loggedInAdmin?.name?.toLowerCase() || '', 160);
    const ownerEmail = cleanStr(loggedInAdmin?.email || '', 160);
    const ownerName = cleanStr(loggedInAdmin?.name || 'Instructor', 120);

    const docsToCreate: Omit<Question, 'id'>[] = uniqueNewItems.map((item, idx) => ({
      topic: chosenTopic,
      question: item.question,
      options: item.options,
      correctIndex: item.correctIndex,
      ownerUid,
      ownerKey,
      ownerEmail,
      ownerName,
      createdAt: baseTimestamp + idx
    }));

    if (user && isFirebaseAdmin) {
      // Atomic chunked Firestore writeBatch (400 docs/batch; Firestore hard cap is 500)
      // Uploads an entire 115+ MCQ PDF in a single commit instead of sequential addDoc calls
      const BATCH_SIZE = 400;
      for (let start = 0; start < docsToCreate.length; start += BATCH_SIZE) {
        const chunk = docsToCreate.slice(start, start + BATCH_SIZE);
        const batch = writeBatch(db);
        for (const qData of chunk) {
          const newDocRef = doc(collection(db, 'questions'));
          batch.set(newDocRef, qData);
        }
        try {
          await batch.commit();
        } catch (err) {
          showToast(
            `Cloud upload failed before saving batch (${err instanceof Error ? err.message : 'permission/network error'}).`,
            'error'
          );
          handleFirestoreError(err, OperationType.WRITE, 'questions');
        }
      }
    } else {
      const localItems: Question[] = docsToCreate.map((qData, idx) => ({
        id: `q-${baseTimestamp}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        ...qData
      }));
      setQuestions((prev) => [...localItems, ...prev]);
    }

    if (targetTopic === '__NEW__') {
      setTargetTopic(chosenTopic);
      setCustomTopicInput('');
    }

    const skipParts: string[] = [];
    if (duplicateCount > 0) skipParts.push(`${duplicateCount} duplicate${duplicateCount === 1 ? '' : 's'} skipped`);
    if (invalidCount > 0) skipParts.push(`${invalidCount} invalid skipped`);
    const skipSuffix = skipParts.length > 0 ? ` (${skipParts.join(', ')})` : '';

    if (user && isFirebaseAdmin) {
      showToast(
        `Uploaded ${uniqueNewItems.length} ${sourceLabel} into "${chosenTopic}" in one batch${skipSuffix} (Cloud Synced).`,
        'success'
      );
    } else {
      showToast(
        `Uploaded ${uniqueNewItems.length} ${sourceLabel} locally${skipSuffix}. Sign in with Google Admin to sync across PCs.`,
        'warning'
      );
    }
  };

  const handleImportAiQuestions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (aiParsedPreview.length === 0) {
      showToast('No valid MCQs detected. Check the pasted format.', 'error');
      return;
    }
    if (!isLoaded.questions) {
      showToast('Your question bank is still loading. Try again in a moment.', 'warning');
      return;
    }
    await handleImportParsedQuestions(aiParsedPreview, 'MCQs');
    setAiPasteText('');
  };

  const handleAddSingleQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenTopic = targetTopic === '__NEW__' ? customTopicInput.trim() : targetTopic;
    if (!chosenTopic || !newQText.trim() || newQOptions.some((o) => !o.trim())) {
      showToast('Please fill out the topic, question, and all 4 options.', 'error');
      return;
    }

    const qData: Omit<Question, 'id'> = {
      topic: chosenTopic,
      question: newQText.trim(),
      options: newQOptions.map((o) => o.trim()),
      correctIndex: Number(newQCorrect),
      ownerUid: user?.uid || 'local-admin',
      ownerKey: loggedInAdmin?.identifier || loggedInAdmin?.name?.toLowerCase() || '',
      ownerEmail: loggedInAdmin?.email || '',
      ownerName: loggedInAdmin?.name || 'Instructor',
      createdAt: Date.now()
    };

    if (user && isFirebaseAdmin) {
      try {
        await addDoc(collection(db, 'questions'), qData);
        showToast('Question saved to Firebase Question Bank.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'questions');
      }
    } else {
      setQuestions((prev) => [{ id: `q-${Date.now()}`, ...qData }, ...prev]);
      showToast('Question added in LOCAL MODE only (sign in with Google Admin to sync).', 'warning');
    }

    setNewQText('');
    setNewQOptions(['', '', '', '']);
    setNewQCorrect(0);
    if (targetTopic === '__NEW__') {
      setTargetTopic(chosenTopic);
      setCustomTopicInput('');
    }
  };

  const filterResults = useCallback((results: ExamResult[]) => {
    return results.filter((sub) => {
      const matchesSearch =
        sub.studentName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        sub.studentRollNo?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        sub.studentEmail?.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesTest = filterTestId === 'ALL' || sub.testId === filterTestId;
      const matchesStatus =
        filterStatus === 'ALL' ||
        (filterStatus === 'PASS' && sub.passed) ||
        (filterStatus === 'FAIL' && !sub.passed);
      const matchesClass =
        filterClass === 'ALL' ||
        normalizeClassTag(sub.studentClass || '') === normalizeClassTag(filterClass);
      const subOwnerKey = (
        sub.ownerKey ||
        sub.ownerEmail ||
        sub.ownerName ||
        powerAdminConfig?.email ||
        ''
      )
        .trim()
        .toLowerCase();
      const matchesInstructor =
        loggedInAdmin?.role !== 'power' ||
        filterInstructorKey === 'ALL' ||
        subOwnerKey === filterInstructorKey.toLowerCase();

      return matchesSearch && matchesTest && matchesStatus && matchesClass && matchesInstructor;
    });
  }, [
    searchQuery,
    filterTestId,
    filterStatus,
    filterClass,
    filterInstructorKey,
    loggedInAdmin,
    powerAdminConfig
  ]);

  const filteredSubmissions = useMemo(
    () => filterResults(scopedSubmissions),
    [filterResults, scopedSubmissions]
  );

  const filteredTestRooms = useMemo(() => {
    if (loggedInAdmin?.role !== 'power' || filterInstructorKey === 'ALL') {
      return scopedTestRooms;
    }
    return scopedTestRooms.filter((r) => {
      const roomOwnerKey = (
        r.ownerKey ||
        r.ownerEmail ||
        r.ownerName ||
        powerAdminConfig?.email ||
        ''
      )
        .trim()
        .toLowerCase();
      return roomOwnerKey === filterInstructorKey.toLowerCase();
    });
  }, [scopedTestRooms, loggedInAdmin, filterInstructorKey, powerAdminConfig]);

  const handleExportResultsCsv = async () => {
    let exportedResults = filteredSubmissions;
    if (hasMoreResults) {
      // The screen shows the newest results only, the file has to contain all of them
      try {
        exportedResults = filterResults(await loadAllResults());
      } catch (err) {
        console.error('Loading all results for the export failed:', err);
        showToast(getFirestoreErrorMessage(err), 'error');
        return;
      }
    }
    if (exportedResults.length === 0) {
      showToast('No results available to export.', 'warning');
      return;
    }

    const headers = [
      'Student Name',
      'Roll Number',
      'Class',
      'Email ID',
      'Test ID',
      'Topic',
      'Instructor',
      'Correct Answers',
      'Total Questions',
      'Percentage (%)',
      'Status',
      'Time Taken',
      'Integrity Status',
      'Violations',
      'Violation Log',
      'Fast Answers (<2s)',
      'Minor Events',
      'Device Info',
      'Submission Note',
      'Date & Time'
    ];

    const rows = exportedResults.map((sub) => [
      `"${sub.studentName}"`,
      `"${sub.studentRollNo}"`,
      `"${sub.studentClass || ''}"`,
      `"${sub.studentEmail}"`,
      `"${sub.testId || 'N/A'}"`,
      `"${sub.topic}"`,
      `"${sub.ownerName || 'Power Admin'}"`,
      sub.correctAnswers,
      sub.totalQuestions,
      `${sub.percentage}%`,
      sub.passed ? 'PASSED' : 'FAILED',
      formatTime(sub.timeTakenSeconds),
      `"${sub.integrityStatus || computeIntegrityStatus(sub.tabWarnings || 0, sub.minorEventsCount || 0, sub.fastAnswersCount || 0)}"`,
      sub.tabWarnings || 0,
      `"${(sub.violationLog || []).join(' | ')}"`,
      sub.fastAnswersCount || 0,
      sub.minorEventsCount || 0,
      `"${sub.deviceInfo || ''}"`,
      `"${sub.autoSubmittedReason || 'Completed'}"`,
      `"${new Date(sub.submittedAt).toLocaleString()}"`
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `NIMS_Exam_Results_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Results exported to CSV.', 'success');
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
        {/* TOAST NOTIFICATION (hidden during active exam so nothing pops up over questions) */}
        <AnimatePresence>
          {toastMessage && !(viewMode === 'student' && studentStep === 'testing') && (
            <motion.div
              key="toast-notification"
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="fixed bottom-5 right-5 z-50 max-w-sm w-full px-4"
            >
              <div
                className={`px-4 py-3 rounded-lg shadow-lg border text-sm font-medium ${
                  toastMessage.type === 'error'
                    ? 'bg-rose-900 text-white border-rose-700'
                    : toastMessage.type === 'success'
                    ? 'bg-emerald-900 text-white border-emerald-700'
                    : toastMessage.type === 'warning'
                    ? 'bg-amber-900 text-white border-amber-700'
                    : 'bg-slate-900 text-white border-slate-700'
                }`}
              >
                {toastMessage.msg}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* TOP BAR CONTRACT: 3 ZONES (Brand | Nav Links | Primary Action) - Hidden during Fullscreen Exam */}
        {!(viewMode === 'student' && studentStep === 'testing') && (
          <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
            {/* Zone 1: Single-line brand wordmark */}
            <button
              type="button"
              onClick={() => {
                if (studentStep !== 'testing') setViewMode('student');
              }}
              className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <img
                src="/assets/nims-logo.png"
                alt="NIMS Exam Portal Logo"
                className="h-9 w-auto object-contain shrink-0"
              />
              <span className={uiLang === 'ur' ? 'font-urdu text-lg leading-none' : ''}>
                {uiText.brand}
              </span>
            </button>

            {/* Zone 2: Clean single-line 3-portal navigation links */}
            {studentStep !== 'testing' && (
              <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
                <button
                  type="button"
                  onClick={() => setViewMode('student')}
                  className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    viewMode === 'student'
                      ? 'text-slate-900 font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span className={uiLang === 'ur' ? 'font-urdu text-base leading-none' : ''}>
                    {uiText.studentPortal}
                  </span>
                  {viewMode === 'student' && (
                    <motion.span
                      layoutId="portal-nav-underline"
                      transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                      className="absolute left-0 right-0 -bottom-0.5 h-0.5 bg-indigo-600 rounded-full"
                    />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetDashboardFilters();
                    setViewMode(
                      loggedInAdmin?.role === 'faculty' ? 'teacherDashboard' : 'teacherLogin'
                    );
                  }}
                  className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    viewMode === 'teacherLogin' || viewMode === 'teacherDashboard'
                      ? 'text-slate-900 font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span className={uiLang === 'ur' ? 'font-urdu text-base leading-none' : ''}>
                    {uiText.teacherPortal}
                  </span>
                  {(viewMode === 'teacherLogin' || viewMode === 'teacherDashboard') && (
                    <motion.span
                      layoutId="portal-nav-underline"
                      transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                      className="absolute left-0 right-0 -bottom-0.5 h-0.5 bg-indigo-600 rounded-full"
                    />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetDashboardFilters();
                    setViewMode(
                      loggedInAdmin?.role === 'power' ? 'adminDashboard' : 'adminLogin'
                    );
                  }}
                  className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    viewMode === 'adminLogin' || viewMode === 'adminDashboard'
                      ? 'text-slate-900 font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span className={uiLang === 'ur' ? 'font-urdu text-base leading-none' : ''}>
                    {uiText.adminConsole}
                  </span>
                  {(viewMode === 'adminLogin' || viewMode === 'adminDashboard') && (
                    <motion.span
                      layoutId="portal-nav-underline"
                      transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                      className="absolute left-0 right-0 -bottom-0.5 h-0.5 bg-indigo-600 rounded-full"
                    />
                  )}
                </button>
              </nav>
            )}

          {/* Zone 3: Language Toggle + Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleUiLang}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Toggle English / Urdu labels"
            >
              <Languages className="w-3.5 h-3.5 text-indigo-600" />
              <span className={uiLang === 'en' ? 'font-urdu text-sm leading-none' : ''}>
                {uiLang === 'en' ? 'اردو' : 'EN'}
              </span>
            </button>
            {viewMode === 'student' && studentStep === 'testing' ? (
              <div className="flex items-center gap-3">
                {tabWarnings > 0 && (
                  <span className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-rose-700">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Warnings {tabWarnings}/2</span>
                  </span>
                )}
                <div
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg font-mono font-bold text-sm border tabular-nums ${
                    timeRemaining <= 30
                      ? 'bg-rose-50 text-rose-700 border-rose-300'
                      : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  <span>{formatTime(timeRemaining)}</span>
                </div>
              </div>
            ) : viewMode === 'teacherDashboard' && loggedInAdmin?.role === 'faculty' ? (
              <button
                type="button"
                onClick={() => {
                  setLoggedInAdmin(null);
                  setViewMode('teacherLogin');
                  showToast('Logged out of Teacher Portal.', 'info');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Teacher Logout</span>
              </button>
            ) : viewMode === 'adminDashboard' && loggedInAdmin?.role === 'power' ? (
              <button
                type="button"
                onClick={() => {
                  setLoggedInAdmin(null);
                  setViewMode('adminLogin');
                  showToast('Logged out of Admin Console.', 'info');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Admin Logout</span>
              </button>
            ) : user ? (
              <button
                type="button"
                onClick={async () => {
                  await signOutAndClearCache();
                  setLoggedInAdmin(null);
                  setStudentEmail('');
                  setStudentPasswordInput('');
                  setStudentName('');
                  setStudentRollNo('');
                  setStudentClass('');
                  setEnteredTestId('');
                  setEnteredTestPassword('');
                  setIsProfileSavedForEmail(false);
                  setIsStudentSuspended(false);
                  setActiveResult(null);
                  setLockedPreviousResult(null);
                  setFormError('');
                  setResetEmailSentTo('');
                  setStudentStep('login');
                  showToast('Signed out.', 'info');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setViewMode(
                    viewMode === 'student'
                      ? loggedInAdmin?.role === 'faculty'
                        ? 'teacherDashboard'
                        : 'teacherLogin'
                      : 'student'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{viewMode === 'student' ? 'Teacher Portal' : 'Student Portal'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile 3-Portal Switcher */}
        {studentStep !== 'testing' && (
          <div className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-1.5 bg-slate-50/70">
            <button
              type="button"
              onClick={() => setViewMode('student')}
              className={`relative flex-1 py-1.5 px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'student' ? 'text-indigo-700' : 'text-slate-600'
              }`}
            >
              {viewMode === 'student' && (
                <motion.span
                  layoutId="mobile-portal-pill"
                  transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                  className="absolute inset-0 bg-white rounded-md shadow-xs border border-slate-200"
                />
              )}
              <span className="relative z-10">{uiText.studentsShort}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                resetDashboardFilters();
                setViewMode(
                  loggedInAdmin?.role === 'faculty' ? 'teacherDashboard' : 'teacherLogin'
                );
              }}
              className={`relative flex-1 py-1.5 px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'teacherLogin' || viewMode === 'teacherDashboard'
                  ? 'text-indigo-700'
                  : 'text-slate-600'
              }`}
            >
              {(viewMode === 'teacherLogin' || viewMode === 'teacherDashboard') && (
                <motion.span
                  layoutId="mobile-portal-pill"
                  transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                  className="absolute inset-0 bg-white rounded-md shadow-xs border border-slate-200"
                />
              )}
              <span className="relative z-10">{uiText.teacherShort}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                resetDashboardFilters();
                setViewMode(loggedInAdmin?.role === 'power' ? 'adminDashboard' : 'adminLogin');
              }}
              className={`relative flex-1 py-1.5 px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'adminLogin' || viewMode === 'adminDashboard'
                  ? 'text-indigo-700'
                  : 'text-slate-600'
              }`}
            >
              {(viewMode === 'adminLogin' || viewMode === 'adminDashboard') && (
                <motion.span
                  layoutId="mobile-portal-pill"
                  transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                  className="absolute inset-0 bg-white rounded-md shadow-xs border border-slate-200"
                />
              )}
              <span className="relative z-10">{uiText.adminConsole}</span>
            </button>
          </div>
        )}
          </header>
        )}

      {/* MAIN CONTENT */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {!(viewMode === 'student' && studentStep === 'testing') && (
          <DataStatusBanner loadProblem={loadProblem} pendingResults={pendingResults} />
        )}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={viewMode}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            {viewMode === 'student' ? (
          <StudentPortal
            studentStep={studentStep}
            studentAuthMode={studentAuthMode}
            setStudentAuthMode={setStudentAuthMode}
            studentEmail={studentEmail}
            setStudentEmail={setStudentEmail}
            studentPasswordInput={studentPasswordInput}
            setStudentPasswordInput={setStudentPasswordInput}
            isAuthenticatingStudent={isAuthenticatingStudent}
            resetEmailSentTo={resetEmailSentTo}
            setResetEmailSentTo={setResetEmailSentTo}
            formError={formError}
            setFormError={setFormError}
            handleGoogleSignIn={handleGoogleSignIn}
            handleStudentEmailAuth={handleStudentEmailAuth}
            handleStudentPasswordReset={handleStudentPasswordReset}
            handleQuickDemoSignIn={handleQuickDemoSignIn}
            isProfileSavedForEmail={isProfileSavedForEmail}
            setIsProfileSavedForEmail={setIsProfileSavedForEmail}
            setStudentStep={setStudentStep}
            studentName={studentName}
            setStudentName={setStudentName}
            studentRollNo={studentRollNo}
            setStudentRollNo={setStudentRollNo}
            studentClass={studentClass}
            setStudentClass={setStudentClass}
            enteredTestId={enteredTestId}
            setEnteredTestId={setEnteredTestId}
            enteredTestPassword={enteredTestPassword}
            setEnteredTestPassword={setEnteredTestPassword}
            handleJoinTestRoomSubmit={handleJoinTestRoomSubmit}
            myPastResults={myPastResults}
            testRooms={testRooms}
            cooldownSecondsLeft={cooldownSecondsLeft}
            lockedPreviousResult={lockedPreviousResult}
            resetStudentPortal={resetStudentPortal}
            testQuestions={testQuestions}
            activeRoom={activeRoom}
            currentQuestionIdx={currentQuestionIdx}
            perQuestionSeconds={perQuestionSeconds}
            questionTimeLeft={questionTimeLeft}
            selectedOptionIdx={selectedOptionIdx}
            setSelectedOptionIdx={setSelectedOptionIdx}
            isSubmittingTest={isSubmittingTest}
            handleQuitAndSubmitTest={handleQuitAndSubmitTest}
            handleNextQuestion={handleNextQuestion}
            activeResult={activeResult}
            isCloudSynced={Boolean(user)}
            isJoiningRoom={isJoiningRoom}
            existingUserEmail={user?.email || ''}
            handleContinueExistingStudentSession={handleContinueExistingStudentSession}
            handleSwitchStudentAccount={handleSwitchStudentAccount}
            timeRemaining={timeRemaining}
            isExamFullscreen={isExamFullscreen}
            onEnterFullscreen={enterExamFullscreen}
            tabWarnings={tabWarnings}
            maxViolations={activeRoom?.maxViolations || MAX_EXAM_VIOLATIONS}
            uiLang={uiLang}
            pendingExamDraft={pendingExamDraft}
            onResumeExamDraft={handleResumeExamDraft}
            onDiscardExamDraft={handleDiscardExamDraft}
            availableClasses={activeClassNames}
          />
        ) : viewMode === 'teacherLogin' || viewMode === 'teacherDashboard' ? (
          <TeacherPortal
            mode={
              viewMode === 'teacherDashboard' && loggedInAdmin?.role === 'faculty'
                ? 'teacherDashboard'
                : 'teacherLogin'
            }
            loggedInTeacher={loggedInAdmin?.role === 'faculty' ? loggedInAdmin : null}
            teacherLoginError={teacherLoginError}
            teacherIdentifierInput={teacherIdentifierInput}
            setTeacherIdentifierInput={setTeacherIdentifierInput}
            teacherPassInput={teacherPassInput}
            setTeacherPassInput={setTeacherPassInput}
            handleTeacherCredentialLogin={handleTeacherCredentialLogin}
            handleGoogleTeacherSignIn={handleGoogleTeacherSignIn}
            isCloudTeacherSynced={Boolean(
              user &&
                isFirebaseAdmin &&
                (!loggedInAdmin?.email ||
                  !user.email ||
                  user.email.toLowerCase() === loggedInAdmin.email.toLowerCase() ||
                  isAdminConsoleEmail(user.email))
            )}
            existingFirebaseTeacherEmail={user?.email || ''}
            handleContinueExistingTeacherSession={handleContinueExistingTeacherSession}
            onSwitchToAdminLogin={() =>
              setViewMode(loggedInAdmin?.role === 'power' ? 'adminDashboard' : 'adminLogin')
            }
            teacherTab={teacherTab}
            setTeacherTab={setTeacherTab}
            selectedSubmissionModal={selectedSubmissionModal}
            setSelectedSubmissionModal={setSelectedSubmissionModal}
            scopedSubmissions={scopedSubmissions}
            filteredSubmissions={filteredSubmissions}
            scopedExamSessions={scopedExamSessions}
            isLoaded={isLoaded}
            hasMoreResults={hasMoreResults}
            isLoadingMoreResults={isLoadingMoreResults}
            onLoadMoreResults={loadMoreResults}
            handleUnlockExamSession={handleUnlockExamSession}
            handleResetStudentAttempt={handleResetStudentAttempt}
            scopedTestRooms={scopedTestRooms}
            scopedQuestions={scopedQuestions}
            scopedTopics={scopedTopics}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            filterTestId={filterTestId}
            setFilterTestId={setFilterTestId}
            filterStatus={filterStatus}
            setFilterStatus={setFilterStatus}
            filterClass={filterClass}
            setFilterClass={setFilterClass}
            activeClassNames={activeClassNames}
            allRegisteredClassNames={allRegisteredClassNames}
            handleExportResultsCsv={handleExportResultsCsv}
            newRoomId={newRoomId}
            setNewRoomId={setNewRoomId}
            newRoomPass={newRoomPass}
            setNewRoomPass={setNewRoomPass}
            newRoomTopic={newRoomTopic}
            setNewRoomTopic={setNewRoomTopic}
            newRoomTopics={newRoomTopics}
            setNewRoomTopics={setNewRoomTopics}
            newRoomQCount={newRoomQCount}
            setNewRoomQCount={setNewRoomQCount}
            newRoomDuration={newRoomDuration}
            setNewRoomDuration={setNewRoomDuration}
            newRoomPassPct={newRoomPassPct}
            setNewRoomPassPct={setNewRoomPassPct}
            newRoomSingleAttempt={newRoomSingleAttempt}
            setNewRoomSingleAttempt={setNewRoomSingleAttempt}
            newRoomStartsAt={newRoomStartsAt}
            setNewRoomStartsAt={setNewRoomStartsAt}
            newRoomEndsAt={newRoomEndsAt}
            setNewRoomEndsAt={setNewRoomEndsAt}
            newRoomTargetClasses={newRoomTargetClasses}
            setNewRoomTargetClasses={setNewRoomTargetClasses}
            newRoomHideFromList={newRoomHideFromList}
            setNewRoomHideFromList={setNewRoomHideFromList}
            newRoomAllowReview={newRoomAllowReview}
            setNewRoomAllowReview={setNewRoomAllowReview}
            handleCreateTestRoom={handleCreateTestRoom}
            handleUpdateTestRoom={handleUpdateTestRoom}
            handleDeleteTestRoom={handleDeleteTestRoom}
            handleShareTestRoom={handleShareTestRoom}
            qEntryMode={qEntryMode}
            setQEntryMode={setQEntryMode}
            targetTopic={targetTopic}
            setTargetTopic={setTargetTopic}
            customTopicInput={customTopicInput}
            setCustomTopicInput={setCustomTopicInput}
            aiPasteText={aiPasteText}
            setAiPasteText={setAiPasteText}
            aiParsedPreview={aiParsedPreview}
            handleImportAiQuestions={handleImportAiQuestions}
            handleImportParsedQuestions={(items, sourceLabel = 'MCQs') =>
              handleImportParsedQuestions(items, sourceLabel)
            }
            newQText={newQText}
            setNewQText={setNewQText}
            newQOptions={newQOptions}
            setNewQOptions={setNewQOptions}
            newQCorrect={newQCorrect}
            setNewQCorrect={setNewQCorrect}
            handleAddSingleQuestion={handleAddSingleQuestion}
            handleUpdateQuestion={handleUpdateQuestion}
            handleDeleteQuestion={handleDeleteQuestion}
            handleDeleteTopic={handleDeleteTopic}
            handleRenameTopic={handleRenameTopic}
            handleCleanupTopicDuplicates={handleCleanupTopicDuplicates}
          />
        ) : (
          <AdminPortal
            mode={
              viewMode === 'adminDashboard' && loggedInAdmin?.role === 'power'
                ? 'adminDashboard'
                : 'adminLogin'
            }
            isAdminConfigLoaded
            powerAdminConfig={powerAdminConfig}
            loggedInAdmin={loggedInAdmin?.role === 'power' ? loggedInAdmin : null}
            adminLoginError={adminLoginError}
            setAdminLoginError={setAdminLoginError}
            showPowerResetView={showPowerResetView}
            setShowPowerResetView={setShowPowerResetView}
            initPowerName={initPowerName}
            setInitPowerName={setInitPowerName}
            initPowerEmail={initPowerEmail}
            setInitPowerEmail={setInitPowerEmail}
            initPowerPass={initPowerPass}
            setInitPowerPass={setInitPowerPass}
            initPowerRecoveryKey={initPowerRecoveryKey}
            setInitPowerRecoveryKey={setInitPowerRecoveryKey}
            handleInitializePowerAdmin={handleInitializePowerAdmin}
            resetPowerEmailInput={resetPowerEmailInput}
            setResetPowerEmailInput={setResetPowerEmailInput}
            resetPowerKeyInput={resetPowerKeyInput}
            setResetPowerKeyInput={setResetPowerKeyInput}
            resetPowerNewPassInput={resetPowerNewPassInput}
            setResetPowerNewPassInput={setResetPowerNewPassInput}
            resetPowerNewKeyInput={resetPowerNewKeyInput}
            setResetPowerNewKeyInput={setResetPowerNewKeyInput}
            handleResetPowerAdminViaRecovery={handleResetPowerAdminViaRecovery}
            adminIdentifierInput={adminIdentifierInput}
            setAdminIdentifierInput={setAdminIdentifierInput}
            adminPassInput={adminPassInput}
            setAdminPassInput={setAdminPassInput}
            handleUnifiedAdminLogin={handleUnifiedAdminLogin}
            handleGoogleAdminSignIn={handleGoogleAdminSignIn}
            isCloudAdminSynced={Boolean(user && isPowerFirebaseAdmin && isAdminConsoleEmail(user.email))}
            existingFirebaseAdminEmail={
              user && isPowerFirebaseAdmin && isAdminConsoleEmail(user.email)
                ? user.email || ''
                : ''
            }
            handleContinueExistingAdminSession={handleContinueExistingAdminSession}
            onSwitchToTeacherLogin={() =>
              setViewMode(loggedInAdmin?.role === 'faculty' ? 'teacherDashboard' : 'teacherLogin')
            }
            adminTab={adminTab}
            setAdminTab={setAdminTab}
            selectedSubmissionModal={selectedSubmissionModal}
            setSelectedSubmissionModal={setSelectedSubmissionModal}
            scopedSubmissions={scopedSubmissions}
            filteredSubmissions={filteredSubmissions}
            scopedExamSessions={scopedExamSessions}
            isLoaded={isLoaded}
            hasMoreResults={hasMoreResults}
            isLoadingMoreResults={isLoadingMoreResults}
            onLoadMoreResults={loadMoreResults}
            handleUnlockExamSession={handleUnlockExamSession}
            handleResetStudentAttempt={handleResetStudentAttempt}
            scopedTestRooms={scopedTestRooms}
            filteredTestRooms={filteredTestRooms}
            scopedQuestions={scopedQuestions}
            scopedTopics={scopedTopics}
            facultyAdmins={facultyAdmins}
            getFacultyKey={getFacultyKey}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            filterTestId={filterTestId}
            setFilterTestId={setFilterTestId}
            filterStatus={filterStatus}
            setFilterStatus={setFilterStatus}
            filterClass={filterClass}
            setFilterClass={setFilterClass}
            filterInstructorKey={filterInstructorKey}
            setFilterInstructorKey={setFilterInstructorKey}
            handleExportResultsCsv={handleExportResultsCsv}
            newRoomId={newRoomId}
            setNewRoomId={setNewRoomId}
            newRoomPass={newRoomPass}
            setNewRoomPass={setNewRoomPass}
            newRoomTopic={newRoomTopic}
            setNewRoomTopic={setNewRoomTopic}
            newRoomTopics={newRoomTopics}
            setNewRoomTopics={setNewRoomTopics}
            newRoomQCount={newRoomQCount}
            setNewRoomQCount={setNewRoomQCount}
            newRoomDuration={newRoomDuration}
            setNewRoomDuration={setNewRoomDuration}
            newRoomPassPct={newRoomPassPct}
            setNewRoomPassPct={setNewRoomPassPct}
            newRoomSingleAttempt={newRoomSingleAttempt}
            setNewRoomSingleAttempt={setNewRoomSingleAttempt}
            newRoomStartsAt={newRoomStartsAt}
            setNewRoomStartsAt={setNewRoomStartsAt}
            newRoomEndsAt={newRoomEndsAt}
            setNewRoomEndsAt={setNewRoomEndsAt}
            newRoomTargetClasses={newRoomTargetClasses}
            setNewRoomTargetClasses={setNewRoomTargetClasses}
            newRoomHideFromList={newRoomHideFromList}
            setNewRoomHideFromList={setNewRoomHideFromList}
            newRoomAllowReview={newRoomAllowReview}
            setNewRoomAllowReview={setNewRoomAllowReview}
            handleCreateTestRoom={handleCreateTestRoom}
            handleUpdateTestRoom={handleUpdateTestRoom}
            handleDeleteTestRoom={handleDeleteTestRoom}
            handleShareTestRoom={handleShareTestRoom}
            qEntryMode={qEntryMode}
            setQEntryMode={setQEntryMode}
            targetTopic={targetTopic}
            setTargetTopic={setTargetTopic}
            customTopicInput={customTopicInput}
            setCustomTopicInput={setCustomTopicInput}
            aiPasteText={aiPasteText}
            setAiPasteText={setAiPasteText}
            aiParsedPreview={aiParsedPreview}
            handleImportAiQuestions={handleImportAiQuestions}
            handleImportParsedQuestions={(items, sourceLabel = 'MCQs') =>
              handleImportParsedQuestions(items, sourceLabel)
            }
            newQText={newQText}
            setNewQText={setNewQText}
            newQOptions={newQOptions}
            setNewQOptions={setNewQOptions}
            newQCorrect={newQCorrect}
            setNewQCorrect={setNewQCorrect}
            handleAddSingleQuestion={handleAddSingleQuestion}
            handleUpdateQuestion={handleUpdateQuestion}
            handleDeleteQuestion={handleDeleteQuestion}
            handleDeleteTopic={handleDeleteTopic}
            handleRenameTopic={handleRenameTopic}
            handleCleanupTopicDuplicates={handleCleanupTopicDuplicates}
            newSubName={newSubName}
            setNewSubName={setNewSubName}
            newSubEmail={newSubEmail}
            setNewSubEmail={setNewSubEmail}
            newSubPass={newSubPass}
            setNewSubPass={setNewSubPass}
            newSubDept={newSubDept}
            setNewSubDept={setNewSubDept}
            handleCreateFacultyAdmin={handleCreateFacultyAdmin}
            resetSubId={resetSubId}
            setResetSubId={setResetSubId}
            resetSubNewPass={resetSubNewPass}
            setResetSubNewPass={setResetSubNewPass}
            handleResetFacultyPassword={handleResetFacultyPassword}
            handleToggleFacultyStatus={handleToggleFacultyStatus}
            handleDeleteFacultyAdmin={handleDeleteFacultyAdmin}
            powerNewPassInput={powerNewPassInput}
            setPowerNewPassInput={setPowerNewPassInput}
            powerNewRecoveryKeyInput={powerNewRecoveryKeyInput}
            setPowerNewRecoveryKeyInput={setPowerNewRecoveryKeyInput}
            handleChangePowerAdminPassword={handleChangePowerAdminPassword}
            studentDirectoryList={studentDirectoryList}
            editingStudentProfile={editingStudentProfile}
            stuNameInput={stuNameInput}
            setStuNameInput={setStuNameInput}
            stuClassInput={stuClassInput}
            setStuClassInput={setStuClassInput}
            stuRollNoInput={stuRollNoInput}
            setStuRollNoInput={setStuRollNoInput}
            stuIdInput={stuIdInput}
            setStuIdInput={setStuIdInput}
            stuEmailInput={stuEmailInput}
            setStuEmailInput={setStuEmailInput}
            stuPassInput={stuPassInput}
            setStuPassInput={setStuPassInput}
            stuStatusInput={stuStatusInput}
            setStuStatusInput={setStuStatusInput}
            studentSearchQuery={studentSearchQuery}
            setStudentSearchQuery={setStudentSearchQuery}
            confirmDeleteStudentId={confirmDeleteStudentId}
            setConfirmDeleteStudentId={setConfirmDeleteStudentId}
            handleEditStudentClick={handleEditStudentClick}
            handleCancelEditStudent={handleCancelEditStudent}
            handleSaveStudentAccount={handleSaveStudentAccount}
            handleToggleStudentStatus={handleToggleStudentStatus}
            handleDeleteStudentAccount={handleDeleteStudentAccount}
            syncingStudentResultsKey={syncingStudentResultsKey}
            handleSyncStudentPastResults={handleSyncStudentPastResults}
            syncingAllStudentResults={syncingAllStudentResults}
            handleSyncAllStudentResults={handleSyncAllStudentResults}
            classPrograms={classPrograms}
            activeClassNames={activeClassNames}
            allRegisteredClassNames={allRegisteredClassNames}
            isSavingClasses={isSavingClasses}
            isRenamingClassSync={isRenamingClassSync}
            studentClassFilter={studentClassFilter}
            setStudentClassFilter={setStudentClassFilter}
            handleAddClassProgram={handleAddClassProgram}
            handleToggleClassActive={handleToggleClassActive}
            handleDeleteClassProgram={handleDeleteClassProgram}
            handleImportExistingClasses={handleImportExistingClasses}
            handleRenameClassAndSync={handleRenameClassAndSync}
          />
        )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
    </MotionConfig>
  );
}
