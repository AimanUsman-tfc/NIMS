import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  User
} from 'firebase/auth';
import {
  doc,
  setDoc,
  addDoc,
  deleteDoc,
  getDoc,
  getDocs,
  onSnapshot,
  collection,
  query,
  where
} from 'firebase/firestore';
import {
  GraduationCap,
  ShieldCheck,
  Clock,
  AlertTriangle,
  LogOut,
  EyeOff
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  ADMIN_CONSOLE_EMAIL,
  isAdminConsoleEmail,
  OperationType,
  handleFirestoreError
} from './firebase';
import { COOLDOWN_MS, INITIAL_QUESTIONS, INITIAL_TEST_ROOMS } from './data/seedData';
import { formatTime, parseAiMcqText, sha256Hex, shuffleArray } from './utils/examHelpers';
import { StudentPortal } from './components/StudentPortal';
import { TeacherPortal } from './components/TeacherPortal';
import { AdminPortal } from './components/AdminPortal';
import type {
  AdminTab,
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

  // Core Data State (initialized with sample data for instant interactive preview)
  const [questions, setQuestions] = useState<Question[]>(INITIAL_QUESTIONS);
  const [testRooms, setTestRooms] = useState<TestRoom[]>(INITIAL_TEST_ROOMS);
  const [submissions, setSubmissions] = useState<ExamResult[]>([]);
  const [studentProfiles, setStudentProfiles] = useState<Record<string, StudentProfile>>({});

  // Role-Based Admin Config State
  const [powerAdminConfig, setPowerAdminConfig] = useState<PowerAdminConfig | null>(null);
  const [facultyAdmins, setFacultyAdmins] = useState<FacultyAdmin[]>([]);
  const [firebaseTeacherInvite, setFirebaseTeacherInvite] = useState<FacultyInvite | null>(null);
  const [isAdminConfigLoaded, setIsAdminConfigLoaded] = useState(true);

  // Navigation & Toast State
  const [viewMode, setViewMode] = useState<ViewMode>('student');
  const [toastMessage, setToastMessage] = useState<ToastMessage | null>(null);

  // Student Portal State
  const [studentStep, setStudentStep] = useState<StudentStep>('login');
  const [studentAuthMode, setStudentAuthMode] = useState<StudentAuthMode>('signin');
  const [studentEmail, setStudentEmail] = useState('');
  const [studentPasswordInput, setStudentPasswordInput] = useState('');
  const [isAuthenticatingStudent, setIsAuthenticatingStudent] = useState(false);
  const [isProfileSavedForEmail, setIsProfileSavedForEmail] = useState(false);
  const [resetEmailSentTo, setResetEmailSentTo] = useState('');

  const [studentName, setStudentName] = useState('');
  const [studentRollNo, setStudentRollNo] = useState('');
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
  const testStateRef = useRef<{
    studentEmail: string;
    studentName: string;
    studentRollNo: string;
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

  // Admin: Create Test Room Form
  const [newRoomId, setNewRoomId] = useState('');
  const [newRoomPass, setNewRoomPass] = useState('');
  const [newRoomTopic, setNewRoomTopic] = useState('');
  const [newRoomQCount, setNewRoomQCount] = useState(5);
  const [newRoomDuration, setNewRoomDuration] = useState(5);
  const [newRoomPassPct, setNewRoomPassPct] = useState(80);

  // Admin: Results Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTestId, setFilterTestId] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterInstructorKey, setFilterInstructorKey] = useState('ALL');

  // Admin: Question Bank & Smart AI Paste
  const [qEntryMode, setQEntryMode] = useState<'ai' | 'single'>('ai');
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
      setUser(currentUser);
      if (currentUser) {
        const emailLower = (currentUser.email || '').trim().toLowerCase();
        const isBootstrapped =
          currentUser.emailVerified && isAdminConsoleEmail(emailLower);

        let adminRoleData: { role?: string; name?: string } | null = null;
        try {
          const adminDoc = await getDoc(doc(db, 'admins', currentUser.uid));
          if (adminDoc.exists()) {
            adminRoleData = adminDoc.data() as { role?: string; name?: string };
          }
        } catch {
          // Non-admin user
        }

        let inviteData: FacultyInvite | null = null;
        if (currentUser.emailVerified && emailLower) {
          try {
            const inviteSnap = await getDoc(doc(db, 'faculty_invites', emailLower));
            if (inviteSnap.exists()) {
              const raw = inviteSnap.data() as FacultyInvite;
              if (raw.status === 'active') {
                inviteData = raw;
              }
            }
          } catch {
            // Not registered as teacher yet
          }
        }
        setFirebaseTeacherInvite(inviteData);

        const isPower =
          isBootstrapped ||
          (adminRoleData?.role === 'power' && isAdminConsoleEmail(emailLower));
        const isAdmin = isPower || Boolean(adminRoleData) || Boolean(inviteData);
        setIsPowerFirebaseAdmin(isPower);
        setIsFirebaseAdmin(isAdmin);

        if (emailLower) {
          setStudentEmail(emailLower);
        }
      } else {
        setIsFirebaseAdmin(false);
        setIsPowerFirebaseAdmin(false);
        setFirebaseTeacherInvite(null);
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // ==========================================
  // 2. FIRESTORE REALTIME SYNC (AUTHENTICATED)
  // ==========================================
  useEffect(() => {
    if (!authReady || !user) return;

    // Sync Test Rooms
    const roomsColRef = collection(db, 'testRooms');
    const unsubRooms = onSnapshot(
      roomsColRef,
      async (snapshot) => {
        if (snapshot.empty && isFirebaseAdmin) {
          for (const room of INITIAL_TEST_ROOMS) {
            try {
              const { id, ...roomFields } = room;
              await setDoc(doc(db, 'testRooms', id), {
                ...roomFields,
                ownerUid: user.uid,
                ownerKey: (user.email || '').toLowerCase(),
                ownerEmail: user.email || '',
                ownerName: user.displayName || 'Power Admin'
              });
            } catch (err) {
              console.error('Seed testRooms error:', err);
            }
          }
        } else if (!snapshot.empty) {
          const loadedRooms = snapshot.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<TestRoom, 'id'>)
          }));
          loadedRooms.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          setTestRooms(loadedRooms);
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'testRooms')
    );

    // Sync Question Bank
    const questionsColRef = collection(db, 'questions');
    const unsubQuestions = onSnapshot(
      questionsColRef,
      async (snapshot) => {
        if (snapshot.empty && isFirebaseAdmin) {
          for (const q of INITIAL_QUESTIONS) {
            try {
              const { id, ...qFields } = q;
              await setDoc(doc(db, 'questions', id), {
                ...qFields,
                ownerUid: user.uid,
                ownerKey: (user.email || '').toLowerCase(),
                ownerEmail: user.email || '',
                ownerName: user.displayName || 'Power Admin',
                createdAt: Date.now()
              });
            } catch (err) {
              console.error('Seed questions error:', err);
            }
          }
        } else if (!snapshot.empty) {
          const loadedQs = snapshot.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Question, 'id'>)
          }));
          setQuestions(loadedQs);
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'questions')
    );

    // Sync Results (Scoped to Student UID unless Admin)
    const resultsQuery = isFirebaseAdmin
      ? collection(db, 'results')
      : query(collection(db, 'results'), where('studentUid', '==', user.uid));

    const unsubResults = onSnapshot(
      resultsQuery,
      (snapshot) => {
        const loadedSubs = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ExamResult, 'id'>)
        }));
        loadedSubs.sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
        setSubmissions(loadedSubs);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'results')
    );

    // Sync Own Student Profile
    const unsubOwnProfile = onSnapshot(
      doc(db, 'student_profiles', user.uid),
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() as StudentProfile;
          const key = (data.email || '').trim().toLowerCase();
          if (key) {
            setStudentProfiles((prev) => ({
              ...prev,
              [key]: { id: docSnap.id, ...data }
            }));
            setStudentName(data.name);
            setStudentRollNo(data.rollNo);
            setIsProfileSavedForEmail(true);
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `student_profiles/${user.uid}`)
    );

    let unsubPower: (() => void) | undefined;
    let unsubFaculty: (() => void) | undefined;

    if (isPowerFirebaseAdmin) {
      unsubPower = onSnapshot(
        doc(db, 'nims_config', 'power_admin'),
        (docSnap) => {
          if (docSnap.exists() && docSnap.data()?.email) {
            setPowerAdminConfig(docSnap.data() as PowerAdminConfig);
          } else {
            setPowerAdminConfig(null);
          }
          setIsAdminConfigLoaded(true);
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'nims_config/power_admin')
      );

      unsubFaculty = onSnapshot(
        collection(db, 'faculty_admins'),
        (snapshot) => {
          const list = snapshot.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<FacultyAdmin, 'id'>)
          }));
          list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          setFacultyAdmins(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'faculty_admins')
      );
    }

    return () => {
      unsubRooms();
      unsubQuestions();
      unsubResults();
      unsubOwnProfile();
      unsubPower?.();
      unsubFaculty?.();
    };
  }, [authReady, user, isFirebaseAdmin, isPowerFirebaseAdmin]);

  const getFacultyKey = (faculty: FacultyAdmin) =>
    (faculty.identifier || faculty.name || '').trim().toLowerCase();

  const doesAdminOwnItem = useCallback(
    (
      item: { ownerKey?: string; ownerEmail?: string; ownerName?: string },
      admin: LoggedInAdmin
    ) => {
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
        .map((r) => (r.testId || '').toUpperCase())
    );
    return submissions.filter((sub) => {
      return doesAdminOwnItem(sub, loggedInAdmin) || myRoomIds.has((sub.testId || '').toUpperCase());
    });
  }, [submissions, testRooms, loggedInAdmin, doesAdminOwnItem]);

  useEffect(() => {
    if (scopedTopics.length > 0 && !scopedTopics.includes(newRoomTopic)) {
      setNewRoomTopic(scopedTopics[0]);
    } else if (scopedTopics.length === 0) {
      setNewRoomTopic('');
    }
    if (
      scopedTopics.length > 0 &&
      targetTopic !== '__NEW__' &&
      !scopedTopics.includes(targetTopic)
    ) {
      setTargetTopic(scopedTopics[0]);
    } else if (scopedTopics.length === 0 && targetTopic !== '__NEW__') {
      setTargetTopic('__NEW__');
    }
  }, [scopedTopics, newRoomTopic, targetTopic]);

  const aiParsedPreview = useMemo(() => parseAiMcqText(aiPasteText), [aiPasteText]);

  useEffect(() => {
    isTestActiveRef.current = viewMode === 'student' && studentStep === 'testing';
    warningsRef.current = tabWarnings;
    testStateRef.current = {
      studentEmail,
      studentName,
      studentRollNo,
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
    studentEmail,
    studentName,
    studentRollNo,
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
        finalAnswers.length <= state.currentQuestionIdx
      ) {
        finalAnswers.push(state.selectedOptionIdx);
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

      const resultRecord: ExamResult = {
        studentUid: user?.uid || 'guest-preview',
        studentName: state.studentName,
        studentRollNo: state.studentRollNo,
        studentEmail: state.studentEmail,
        testId: state.activeRoom?.testId || 'N/A',
        topic: state.activeRoom?.topic || 'General',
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
        autoSubmittedReason: autoReason || 'Completed',
        answerBreakdown,
        startedAt: state.testStartTime || nowTs,
        submittedAt: nowTs
      };

      if (user) {
        try {
          const docRef = await addDoc(collection(db, 'results'), resultRecord);
          resultRecord.id = docRef.id;
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, 'results');
        }
      } else {
        setSubmissions((prev) => [{ ...resultRecord, id: `local-${nowTs}` }, ...prev]);
      }

      isTestActiveRef.current = false;
      setShowCheatingModal(false);
      setActiveResult(resultRecord);
      setStudentStep('result');
      isSubmittingRef.current = false;
      setIsSubmittingTest(false);
    },
    [user]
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

  // Anti-Cheating Visibility & Blur Detection
  useEffect(() => {
    const handleViolation = () => {
      if (!isTestActiveRef.current) return;
      const nextWarnings = warningsRef.current + 1;
      warningsRef.current = nextWarnings;
      setTabWarnings(nextWarnings);

      if (nextWarnings >= 2) {
        finishAndSubmitTest(null, 'Auto-Submitted Due to Tab Switching (2/2 Warnings)');
      } else {
        setShowCheatingModal(true);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) handleViolation();
    };
    const onWindowBlur = () => {
      handleViolation();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [finishAndSubmitTest]);

  const myPastResults = useMemo(() => {
    const cleanEmail = (studentEmail || '').trim().toLowerCase();
    if (!cleanEmail) return [];
    return submissions.filter((sub) => (sub.studentEmail || '').trim().toLowerCase() === cleanEmail);
  }, [submissions, studentEmail]);

  const syncStudentSessionProfile = useCallback(
    (emailKey: string) => {
      const existingProfile = studentProfiles[emailKey];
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

      if (savedName && savedRoll) {
        setStudentName(savedName);
        setStudentRollNo(savedRoll);
        setIsProfileSavedForEmail(true);
      } else {
        setStudentName(savedName);
        setStudentRollNo(savedRoll);
        setIsProfileSavedForEmail(false);
      }
    },
    [studentProfiles, submissions]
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
      setStudentEmail(emailLower);
      if (result.user.displayName && !studentName) {
        setStudentName(result.user.displayName);
      }
      syncStudentSessionProfile(emailLower);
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

  const handleContinueExistingStudentSession = () => {
    if (!user) return;
    setFormError('');
    const emailLower = (user.email || '').trim().toLowerCase();
    setStudentEmail(emailLower);
    if (user.displayName && !studentName) {
      setStudentName(user.displayName);
    }
    syncStudentSessionProfile(emailLower);
    setStudentStep('registration');
  };

  const handleQuickDemoSignIn = () => {
    setFormError('');
    const demoEmail = 'student.demo@nims.edu';
    setStudentEmail(demoEmail);
    setStudentName('Ayesha Khan');
    setStudentRollNo('BSIT-2026-014');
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
    const cleanEmail = studentEmail.trim().toLowerCase();
    const cleanPass = studentPasswordInput.trim();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      setFormError('Please enter a valid Student Email ID.');
      return;
    }
    if (cleanPass.length < 4) {
      setFormError('Please enter your password (at least 4 characters).');
      return;
    }

    setIsAuthenticatingStudent(true);
    try {
      if (studentAuthMode === 'signup') {
        await createUserWithEmailAndPassword(auth, cleanEmail, cleanPass);
        showToast('Student account created successfully.', 'success');
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, cleanPass);
        showToast('Signed in to NIMS Student Portal.', 'success');
      }
      setStudentEmail(cleanEmail);
      setStudentPasswordInput('');
      syncStudentSessionProfile(cleanEmail);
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
    const existingProfile = studentProfiles[emailKey];
    const priorSub = submissions.find(
      (sub) => (sub.studentEmail || '').trim().toLowerCase() === emailKey
    );

    const cleanName = (
      isProfileSavedForEmail
        ? existingProfile?.name || priorSub?.studentName || studentName
        : studentName
    ).trim();
    const cleanRoll = (
      isProfileSavedForEmail
        ? existingProfile?.rollNo || priorSub?.studentRollNo || studentRollNo
        : studentRollNo
    )
      .trim()
      .toUpperCase();
    const cleanTestId = enteredTestId.trim().toUpperCase();
    const cleanTestPass = enteredTestPassword.trim();

    if (!cleanName || !cleanRoll || !cleanTestId || !cleanTestPass) {
      setFormError('Please fill out Full Name, Roll Number, Test ID, and Test Password.');
      return;
    }

    setIsJoiningRoom(true);
    try {
      let currentRooms = testRooms;
      let currentQuestions = questions;

      let matchedRoom = currentRooms.find(
        (r) =>
          (r.testId || '').trim().toUpperCase() === cleanTestId &&
          (r.testPassword || '').trim() === cleanTestPass
      );

      // If signed in and room wasn't found in local state yet, fetch fresh rooms from Firestore
      if (!matchedRoom && user) {
        try {
          const freshSnap = await getDocs(collection(db, 'testRooms'));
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
          updatedAt: Date.now()
        };
        setStudentProfiles((prev) => ({ ...prev, [emailKey]: profilePayload }));
        setStudentName(cleanName);
        setStudentRollNo(cleanRoll);
        setIsProfileSavedForEmail(true);
        if (user) {
          try {
            await setDoc(doc(db, 'student_profiles', user.uid), profilePayload);
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `student_profiles/${user.uid}`);
          }
        }
      }

      const nowMs = Date.now();
      const priorAttempts = submissions.filter(
        (sub) =>
          (sub.testId || '').trim().toUpperCase() === cleanTestId &&
          ((sub.studentEmail || '').trim().toLowerCase() === emailKey ||
            (sub.studentRollNo || '').trim().toUpperCase() === cleanRoll)
      );

      if (priorAttempts.length > 0) {
        const latestAttempt = priorAttempts[0];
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

      const findTopicPool = (qList: Question[]) => {
        const scopedPool = qList.filter(
          (q) =>
            (q.topic || '').trim().toLowerCase() ===
              (matchedRoom!.topic || '').trim().toLowerCase() &&
            (!roomOwnerKey ||
              (q.ownerKey || q.ownerEmail || q.ownerName || '').trim().toLowerCase() ===
                roomOwnerKey)
        );
        if (scopedPool.length > 0) return scopedPool;
        return qList.filter(
          (q) =>
            (q.topic || '').trim().toLowerCase() === (matchedRoom!.topic || '').trim().toLowerCase()
        );
      };

      let topicPool = findTopicPool(currentQuestions);

      if (topicPool.length === 0 && user) {
        try {
          const freshQSnap = await getDocs(collection(db, 'questions'));
          if (!freshQSnap.empty) {
            const loadedQs = freshQSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<Question, 'id'>)
            }));
            currentQuestions = loadedQs;
            setQuestions(loadedQs);
            topicPool = findTopicPool(loadedQs);
          }
        } catch (err) {
          console.error('Direct questions lookup error:', err);
        }
      }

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

      setActiveRoom(matchedRoom);
      setTestQuestions(pickedQuestions);
      setCurrentQuestionIdx(0);
      setSelectedOptionIdx(null);
      setUserAnswers([]);
      setTimeRemaining(totalSec);
      setPerQuestionSeconds(avgSec);
      setQuestionTimeLeft(avgSec);
      setTestStartTime(Date.now());
      setTabWarnings(0);
      warningsRef.current = 0;
      setActiveResult(null);
      setStudentStep('testing');
    } finally {
      setIsJoiningRoom(false);
    }
  };

  const handleNextQuestion = () => {
    if (selectedOptionIdx === null || isSubmittingTest) return;
    if (questionTimerRef.current) clearInterval(questionTimerRef.current);

    const updatedAnswers = [...userAnswers];
    updatedAnswers[currentQuestionIdx] = selectedOptionIdx;
    setUserAnswers(updatedAnswers);

    if (currentQuestionIdx + 1 < testQuestions.length) {
      setCurrentQuestionIdx((prev) => prev + 1);
      setSelectedOptionIdx(null);
    } else {
      finishAndSubmitTest(updatedAnswers, 'Completed');
    }
  };

  const handleQuitAndSubmitTest = () => {
    if (isSubmittingTest) return;
    if (questionTimerRef.current) clearInterval(questionTimerRef.current);

    const updatedAnswers = [...userAnswers];
    if (selectedOptionIdx !== null && updatedAnswers.length <= currentQuestionIdx) {
      updatedAnswers[currentQuestionIdx] = selectedOptionIdx;
    }
    finishAndSubmitTest(updatedAnswers, 'Quit & Submitted Early by Student');
  };

  const resetStudentPortal = () => {
    if (questionTimerRef.current) clearInterval(questionTimerRef.current);
    isTestActiveRef.current = false;
    setShowCheatingModal(false);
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
    } catch {
      // Proceed to check / self-register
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
        name: existingInvite.name || gUser.displayName || 'Teacher',
        email: emailLower,
        identifier: existingInvite.identifier || emailLower,
        department: existingInvite.department || ''
      });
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
        name: gUser.displayName || 'Admin Instructor',
        email: emailLower,
        identifier: emailLower,
        department: 'Administration'
      });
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
      name: teacherName,
      email: emailLower,
      identifier,
      department: 'Self-Registered Gmail Faculty'
    });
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
        name: gUser.displayName || 'Power Admin',
        email: emailLower,
        identifier: emailLower
      });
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
      name: user.displayName || 'Power Admin',
      email: emailLower,
      identifier: emailLower
    });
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
  // 6. TEST ROOMS, QUESTION BANK & CSV EXPORT
  // ==========================================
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

  const handleCreateTestRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = newRoomId.trim().toUpperCase();
    const cleanPass = newRoomPass.trim();

    if (!cleanId || !cleanPass || !newRoomTopic) {
      showToast('Please enter Test ID, Test Password, and Subject/Topic.', 'error');
      return;
    }

    if (testRooms.some((r) => r.testId.toUpperCase() === cleanId)) {
      showToast('This Test ID already exists.', 'error');
      return;
    }

    const roomData: Omit<TestRoom, 'id'> = {
      testId: cleanId,
      testPassword: cleanPass,
      topic: newRoomTopic,
      questionsPerStudent: Math.max(1, Number(newRoomQCount) || 5),
      durationMinutes: Math.max(1, Number(newRoomDuration) || 5),
      passingPercentage: Math.min(100, Math.max(1, Number(newRoomPassPct) || 80)),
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
        showToast(`Test Room "${cleanId}" saved to Firebase Cloud.`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'testRooms');
      }
    } else {
      setTestRooms((prev) => [{ id: `room-${Date.now()}`, ...roomData }, ...prev]);
      setNewRoomId('');
      setNewRoomPass('');
      showToast(
        `Test Room "${cleanId}" created in LOCAL MODE only (not visible on other PCs). Sign in with Google to sync to cloud.`,
        'warning'
      );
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

  const handleImportAiQuestions = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenTopic = targetTopic === '__NEW__' ? customTopicInput.trim() : targetTopic;
    if (!chosenTopic) {
      showToast('Please select or enter a Subject Topic.', 'error');
      return;
    }
    if (aiParsedPreview.length === 0) {
      showToast('No valid MCQs detected. Check the pasted format.', 'error');
      return;
    }

    const createdItems: Question[] = [];
    for (const item of aiParsedPreview) {
      const qData: Omit<Question, 'id'> = {
        topic: chosenTopic,
        question: item.question,
        options: item.options,
        correctIndex: item.correctIndex,
        ownerUid: user?.uid || 'local-admin',
        ownerKey: loggedInAdmin?.identifier || loggedInAdmin?.name?.toLowerCase() || '',
        ownerEmail: loggedInAdmin?.email || '',
        ownerName: loggedInAdmin?.name || 'Instructor',
        createdAt: Date.now()
      };
      if (user && isFirebaseAdmin) {
        try {
          await addDoc(collection(db, 'questions'), qData);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, 'questions');
        }
      } else {
        createdItems.push({ id: `q-${Date.now()}-${Math.random()}`, ...qData });
      }
    }

    if (createdItems.length > 0) {
      setQuestions((prev) => [...createdItems, ...prev]);
    }
    setAiPasteText('');
    if (targetTopic === '__NEW__') {
      setTargetTopic(chosenTopic);
      setCustomTopicInput('');
    }
    if (user && isFirebaseAdmin) {
      showToast(`Imported ${aiParsedPreview.length} MCQs into "${chosenTopic}" (Cloud Synced).`, 'success');
    } else {
      showToast(
        `Imported ${aiParsedPreview.length} MCQs locally only. Sign in with Google Admin to sync across PCs.`,
        'warning'
      );
    }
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

  const filteredSubmissions = useMemo(() => {
    return scopedSubmissions.filter((sub) => {
      const matchesSearch =
        sub.studentName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        sub.studentRollNo?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        sub.studentEmail?.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesTest = filterTestId === 'ALL' || sub.testId === filterTestId;
      const matchesStatus =
        filterStatus === 'ALL' ||
        (filterStatus === 'PASS' && sub.passed) ||
        (filterStatus === 'FAIL' && !sub.passed);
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

      return matchesSearch && matchesTest && matchesStatus && matchesInstructor;
    });
  }, [
    scopedSubmissions,
    searchQuery,
    filterTestId,
    filterStatus,
    filterInstructorKey,
    loggedInAdmin,
    powerAdminConfig
  ]);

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

  const handleExportResultsCsv = () => {
    if (filteredSubmissions.length === 0) {
      showToast('No results available to export.', 'warning');
      return;
    }

    const headers = [
      'Student Name',
      'Roll Number',
      'Email ID',
      'Test ID',
      'Topic',
      'Instructor',
      'Correct Answers',
      'Total Questions',
      'Percentage (%)',
      'Status',
      'Time Taken',
      'Tab Warnings',
      'Submission Note',
      'Date & Time'
    ];

    const rows = filteredSubmissions.map((sub) => [
      `"${sub.studentName}"`,
      `"${sub.studentRollNo}"`,
      `"${sub.studentEmail}"`,
      `"${sub.testId || 'N/A'}"`,
      `"${sub.topic}"`,
      `"${sub.ownerName || 'Power Admin'}"`,
      sub.correctAnswers,
      sub.totalQuestions,
      `${sub.percentage}%`,
      sub.passed ? 'PASSED' : 'FAILED',
      formatTime(sub.timeTakenSeconds),
      sub.tabWarnings || 0,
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
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      {/* TOAST NOTIFICATION */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm w-full px-4">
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
        </div>
      )}

      {/* ANTI-CHEATING PROCTORING WARNING MODAL */}
      {showCheatingModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
          <div className="bg-white border border-rose-300 rounded-xl max-w-md w-full p-6 shadow-xl text-center">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-lg flex items-center justify-center mx-auto mb-4">
              <EyeOff className="w-6 h-6" />
            </div>
            <p className="text-xs font-bold uppercase tracking-wider text-rose-700 mb-1">
              Proctoring Alert · Warning 1 of 2
            </p>
            <h3 className="text-xl font-bold text-slate-900 mb-2">Tab Switching Detected</h3>
            <p className="text-slate-600 text-sm mb-6 leading-relaxed">
              Leaving the NIMS Exam Portal window or switching tabs is prohibited during an active assessment. A second violation will submit your exam immediately.
            </p>
            <button
              type="button"
              onClick={() => setShowCheatingModal(false)}
              className="w-full py-2.5 px-4 bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold rounded-lg transition-colors"
            >
              Return to Examination
            </button>
          </div>
        </div>
      )}

      {/* TOP BAR CONTRACT: 3 ZONES (Brand | Nav Links | Primary Action) */}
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
            <GraduationCap className="w-5 h-5 text-indigo-600 shrink-0" />
            <span>NIMS Exam Portal</span>
          </button>

          {/* Zone 2: Clean single-line 3-portal navigation links */}
          {studentStep !== 'testing' && (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
              <button
                type="button"
                onClick={() => setViewMode('student')}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  viewMode === 'student'
                    ? 'text-slate-900 border-indigo-600 font-semibold'
                    : 'text-slate-600 border-transparent hover:text-slate-900'
                }`}
              >
                Student Portal
              </button>
              <button
                type="button"
                onClick={() =>
                  setViewMode(
                    loggedInAdmin?.role === 'faculty' ? 'teacherDashboard' : 'teacherLogin'
                  )
                }
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  viewMode === 'teacherLogin' || viewMode === 'teacherDashboard'
                    ? 'text-slate-900 border-indigo-600 font-semibold'
                    : 'text-slate-600 border-transparent hover:text-slate-900'
                }`}
              >
                Teacher Portal
              </button>
              <button
                type="button"
                onClick={() =>
                  setViewMode(
                    loggedInAdmin?.role === 'power' ? 'adminDashboard' : 'adminLogin'
                  )
                }
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  viewMode === 'adminLogin' || viewMode === 'adminDashboard'
                    ? 'text-slate-900 border-indigo-600 font-semibold'
                    : 'text-slate-600 border-transparent hover:text-slate-900'
                }`}
              >
                Admin Console
              </button>
            </nav>
          )}

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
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
                  await signOut(auth);
                  setLoggedInAdmin(null);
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
              className={`flex-1 py-1.5 px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'student'
                  ? 'bg-white text-indigo-700 shadow-xs border border-slate-200'
                  : 'text-slate-600'
              }`}
            >
              Students
            </button>
            <button
              type="button"
              onClick={() =>
                setViewMode(
                  loggedInAdmin?.role === 'faculty' ? 'teacherDashboard' : 'teacherLogin'
                )
              }
              className={`flex-1 py-1.5 px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'teacherLogin' || viewMode === 'teacherDashboard'
                  ? 'bg-white text-indigo-700 shadow-xs border border-slate-200'
                  : 'text-slate-600'
              }`}
            >
              Teacher
            </button>
            <button
              type="button"
              onClick={() =>
                setViewMode(loggedInAdmin?.role === 'power' ? 'adminDashboard' : 'adminLogin')
              }
              className={`flex-1 py-1.5 px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'adminLogin' || viewMode === 'adminDashboard'
                  ? 'bg-white text-indigo-700 shadow-xs border border-slate-200'
                  : 'text-slate-600'
              }`}
            >
              Admin Console
            </button>
          </div>
        )}
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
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
            isCloudTeacherSynced={Boolean(user && isFirebaseAdmin)}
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
            scopedTestRooms={scopedTestRooms}
            scopedQuestions={scopedQuestions}
            scopedTopics={scopedTopics}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            filterTestId={filterTestId}
            setFilterTestId={setFilterTestId}
            filterStatus={filterStatus}
            setFilterStatus={setFilterStatus}
            handleExportResultsCsv={handleExportResultsCsv}
            newRoomId={newRoomId}
            setNewRoomId={setNewRoomId}
            newRoomPass={newRoomPass}
            setNewRoomPass={setNewRoomPass}
            newRoomTopic={newRoomTopic}
            setNewRoomTopic={setNewRoomTopic}
            newRoomQCount={newRoomQCount}
            setNewRoomQCount={setNewRoomQCount}
            newRoomDuration={newRoomDuration}
            setNewRoomDuration={setNewRoomDuration}
            newRoomPassPct={newRoomPassPct}
            setNewRoomPassPct={setNewRoomPassPct}
            handleCreateTestRoom={handleCreateTestRoom}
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
            newQText={newQText}
            setNewQText={setNewQText}
            newQOptions={newQOptions}
            setNewQOptions={setNewQOptions}
            newQCorrect={newQCorrect}
            setNewQCorrect={setNewQCorrect}
            handleAddSingleQuestion={handleAddSingleQuestion}
            handleDeleteQuestion={handleDeleteQuestion}
          />
        ) : (
          <AdminPortal
            mode={
              viewMode === 'adminDashboard' && loggedInAdmin?.role === 'power'
                ? 'adminDashboard'
                : 'adminLogin'
            }
            isAdminConfigLoaded={isAdminConfigLoaded}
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
            filterInstructorKey={filterInstructorKey}
            setFilterInstructorKey={setFilterInstructorKey}
            handleExportResultsCsv={handleExportResultsCsv}
            newRoomId={newRoomId}
            setNewRoomId={setNewRoomId}
            newRoomPass={newRoomPass}
            setNewRoomPass={setNewRoomPass}
            newRoomTopic={newRoomTopic}
            setNewRoomTopic={setNewRoomTopic}
            newRoomQCount={newRoomQCount}
            setNewRoomQCount={setNewRoomQCount}
            newRoomDuration={newRoomDuration}
            setNewRoomDuration={setNewRoomDuration}
            newRoomPassPct={newRoomPassPct}
            setNewRoomPassPct={setNewRoomPassPct}
            handleCreateTestRoom={handleCreateTestRoom}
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
            newQText={newQText}
            setNewQText={setNewQText}
            newQOptions={newQOptions}
            setNewQOptions={setNewQOptions}
            newQCorrect={newQCorrect}
            setNewQCorrect={setNewQCorrect}
            handleAddSingleQuestion={handleAddSingleQuestion}
            handleDeleteQuestion={handleDeleteQuestion}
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
          />
        )}
      </main>
    </div>
  );
}
