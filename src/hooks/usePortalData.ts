import { useCallback, useEffect, useMemo, useState, type SetStateAction } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDocsFromServer,
  onSnapshot,
  type DocumentData,
  type Query,
  type QuerySnapshot
} from 'firebase/firestore';
import { db, getFirestoreErrorMessage, isMissingIndexError } from '../firebase';
import { INITIAL_QUESTIONS, INITIAL_TEST_ROOMS } from '../data/seedData';
import {
  appendOlderResults,
  getOwnerScope,
  getResultsOwner,
  mergeNewestResults,
  newestResultsQuery,
  ownedCollectionQuery,
  RESULTS_PAGE_SIZE,
  sortNewestFirst,
  studentResultsQuery,
  studentRoomsQuery,
  testResultsQuery,
  testSessionsQueries,
  unexpiredSessionsQuery
} from '../services/portalQueries';
import type {
  AdminTab,
  ExamResult,
  ExamSession,
  FacultyAdmin,
  LoggedInAdmin,
  PowerAdminConfig,
  Question,
  StudentProfile,
  StudentStep,
  TeacherTab,
  TestRoom,
  ViewMode
} from '../types';

// Signed-out preview mode: sample data that is edited in memory only
const LOCAL_KEY = 'local';
const NO_ROWS: never[] = [];
const NO_SOURCES: Query<DocumentData>[] = [];
const SLOW_LOAD_MS = 12_000;

const byCreatedAt = (a: { createdAt?: number }, b: { createdAt?: number }) =>
  (b.createdAt || 0) - (a.createdAt || 0);
const byStartedAt = (a: ExamSession, b: ExamSession) => (b.startedAt || 0) - (a.startedAt || 0);

type ReportError = (err: unknown, label: string) => void;

function toRows<T>(snapshot: QuerySnapshot<DocumentData>): T[] {
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
}

interface LiveCollectionOptions<T> {
  /** Names the data set. Rows of another key are never shown, so one user cannot see another's. */
  key: string;
  label: string;
  /** Queries to listen to. An empty list stops listening and keeps the rows already loaded. */
  sources: Query<DocumentData>[];
  sort?: (a: T, b: T) => number;
  sampleRows?: T[];
  reportError: ReportError;
}

function useLiveCollection<T>({
  key,
  label,
  sources,
  sort,
  sampleRows = NO_ROWS,
  reportError
}: LiveCollectionOptions<T>) {
  const emptyRows = key === LOCAL_KEY ? sampleRows : (NO_ROWS as T[]);
  const [state, setState] = useState({ key, rows: emptyRows, isSynced: false });
  const isCurrent = state.key === key;

  useEffect(() => {
    if (sources.length === 0) return;
    const parts = sources.map(() => ({ rows: [] as T[], isSynced: false, hasLoaded: false }));

    const unsubscribers = sources.map((source, index) =>
      onSnapshot(
        source,
        // Needed to learn that cached rows were confirmed by the server
        { includeMetadataChanges: true },
        (snapshot) => {
          const part = parts[index];
          if (!part.hasLoaded || snapshot.docChanges().length > 0) part.rows = toRows<T>(snapshot);
          part.hasLoaded = true;
          part.isSynced = !snapshot.metadata.fromCache;
          if (parts.some((p) => !p.hasLoaded)) return;
          const rows = parts.length === 1 ? part.rows : parts.flatMap((p) => p.rows);
          setState({
            key,
            rows: sort ? [...rows].sort(sort) : rows,
            isSynced: parts.every((p) => p.isSynced)
          });
        },
        (err) => reportError(err, label)
      )
    );
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [key, label, sources, sort, reportError]);

  const setRows = useCallback(
    (update: SetStateAction<T[]>) => {
      setState((prev) => {
        const rows = prev.key === key ? prev.rows : emptyRows;
        return {
          key,
          rows: typeof update === 'function' ? update(rows) : update,
          isSynced: prev.key === key && prev.isSynced
        };
      });
    },
    [key, emptyRows]
  );

  const isSynced = isCurrent && state.isSynced;
  return {
    rows: isCurrent ? state.rows : emptyRows,
    setRows,
    isSynced,
    isWaiting: sources.length > 0 && !isSynced
  };
}

interface ResultsOptions {
  key: string;
  isEnabled: boolean;
  /** Set for a student: their own results only. */
  studentUid: string;
  owner: ReturnType<typeof getOwnerScope>;
  /** Set when one test is picked in the filter: all results of that test. */
  testId: string;
  reportError: ReportError;
}

const NO_RESULTS = {
  rows: [] as ExamResult[],
  isSynced: false,
  /** Rows came from the server at least once, so later pages may be merged with them. */
  wasSynced: false,
  hasMore: false
};

/** Results are the largest documents in the database, so dashboards load them page by page. */
function useResults({ key, isEnabled, studentUid, owner, testId, reportError }: ResultsOptions) {
  const [state, setState] = useState({ key, ...NO_RESULTS });
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const { rows, isSynced, hasMore } = state.key === key ? state : NO_RESULTS;

  useEffect(() => {
    if (!isEnabled) return;

    const listenToAll = (source: Query<DocumentData>) =>
      onSnapshot(
        source,
        { includeMetadataChanges: true },
        (snapshot) =>
          setState({
            key,
            rows: sortNewestFirst(toRows<ExamResult>(snapshot)),
            isSynced: !snapshot.metadata.fromCache,
            wasSynced: false,
            hasMore: false
          }),
        (err) => reportError(err, 'results')
      );

    if (studentUid) return listenToAll(studentResultsQuery(db, studentUid));
    if (testId) return listenToAll(testResultsQuery(db, testId));

    let isFirstSnapshot = true;
    let unsubscribe = onSnapshot(
      newestResultsQuery(db, owner),
      { includeMetadataChanges: true },
      (snapshot) => {
        const isSynced = !snapshot.metadata.fromCache;
        const hasNewRows = isFirstSnapshot || snapshot.docChanges().length > 0;
        isFirstSnapshot = false;
        const newest = toRows<ExamResult>(snapshot);
        setState((prev) => {
          const isSameList = prev.key === key;
          const wasSynced = isSynced || (isSameList && prev.wasSynced);
          // Only the connection changed: keep the older pages that are on screen
          if (isSameList && !hasNewRows) return { ...prev, isSynced, wasSynced };
          const rows =
            isSameList && prev.wasSynced ? mergeNewestResults(prev.rows, newest) : newest;
          const keepsOlderPages = rows.length > newest.length;
          return {
            key,
            rows,
            isSynced,
            wasSynced,
            hasMore: keepsOlderPages ? prev.hasMore : newest.length === RESULTS_PAGE_SIZE
          };
        });
      },
      (err) => {
        if (!isMissingIndexError(err)) {
          reportError(err, 'results');
          return;
        }
        console.warn('Index for results (owner, submittedAt) is missing: loading all results.');
        unsubscribe = listenToAll(ownedCollectionQuery(db, 'results', owner));
      }
    );
    return () => unsubscribe();
  }, [key, isEnabled, studentUid, owner, testId, reportError]);

  const setRows = useCallback(
    (update: SetStateAction<ExamResult[]>) => {
      setState((prev) => {
        const base = prev.key === key ? prev : { key, ...NO_RESULTS };
        return { ...base, rows: typeof update === 'function' ? update(base.rows) : update };
      });
    },
    [key]
  );

  const loadMore = async () => {
    const oldest = rows[rows.length - 1];
    if (!hasMore || !oldest || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      // From the server only: a partial answer from the local cache would look like the end of the list
      const snapshot = await getDocsFromServer(newestResultsQuery(db, owner, oldest.submittedAt));
      setState((prev) =>
        prev.key !== key
          ? prev
          : {
              ...prev,
              rows: appendOlderResults(prev.rows, toRows<ExamResult>(snapshot)),
              hasMore: snapshot.size === RESULTS_PAGE_SIZE
            }
      );
    } catch (err) {
      reportError(err, 'results');
    } finally {
      setIsLoadingMore(false);
    }
  };

  /** For the CSV export, which must not stop at the rows shown on screen. */
  const loadAll = async (): Promise<ExamResult[]> => {
    if (!hasMore) return rows;
    const snapshot = await getDocsFromServer(ownedCollectionQuery(db, 'results', owner));
    const all = sortNewestFirst(toRows<ExamResult>(snapshot));
    setState((prev) => (prev.key !== key ? prev : { ...prev, rows: all, hasMore: false }));
    return all;
  };

  return {
    rows,
    setRows,
    isSynced,
    isWaiting: isEnabled && !isSynced,
    hasMore,
    isLoadingMore,
    loadMore,
    loadAll
  };
}

interface PortalDataOptions {
  user: User | null;
  authReady: boolean;
  isFirebaseAdmin: boolean;
  isPowerFirebaseAdmin: boolean;
  loggedInAdmin: LoggedInAdmin | null;
  viewMode: ViewMode;
  studentStep: StudentStep;
  teacherTab: TeacherTab;
  adminTab: AdminTab;
  filterTestId: string;
}

/**
 * Loads the Firestore data of the screen that is open, and nothing else:
 * students get the room list and their own results, teachers their own records,
 * the power admin the collections of the open tab.
 */
export function usePortalData({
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
}: PortalDataOptions) {
  const [loadError, setLoadError] = useState('');
  const reportError = useCallback<ReportError>((err, label) => {
    console.error(`Loading ${label} failed:`, err);
    setLoadError(getFirestoreErrorMessage(err));
  }, []);

  const uid = user?.uid || '';
  const isDashboard = viewMode === 'teacherDashboard' || viewMode === 'adminDashboard';
  const tab =
    viewMode === 'teacherDashboard' ? teacherTab : viewMode === 'adminDashboard' ? adminTab : null;
  const isCloud = Boolean(uid) && (!isDashboard || isFirebaseAdmin);
  const isStudentView = isCloud && viewMode === 'student';
  const isCloudDashboard = isCloud && isDashboard && Boolean(loggedInAdmin);
  // The role decides which queries are allowed, so nothing loads before it is known
  const canLoadStudentView = authReady && isStudentView;
  const canLoadDashboard = authReady && isCloudDashboard;
  const canLoadPowerData = authReady && isCloud && isPowerFirebaseAdmin;

  const owner = useMemo(() => (loggedInAdmin ? getOwnerScope(loggedInAdmin) : null), [loggedInAdmin]);
  const dashboardKey = owner ? `own|${owner.uid}|${owner.key}|${owner.email}` : 'all';
  const scopeKey = !isCloud ? LOCAL_KEY : `${uid}|${isCloudDashboard ? dashboardKey : 'student'}`;

  const needsRooms =
    canLoadStudentView || (canLoadDashboard && (tab === 'results' || tab === 'rooms'));
  const needsQuestions = canLoadDashboard && (tab === 'rooms' || tab === 'questions');
  const needsResults =
    (canLoadStudentView && studentStep !== 'login') || (canLoadDashboard && tab === 'results');
  const needsSessions = canLoadDashboard && tab === 'results';
  const needsFaculty =
    canLoadPowerData &&
    (viewMode === 'teacherLogin' ||
      viewMode === 'adminLogin' ||
      (viewMode === 'adminDashboard' && (tab === 'results' || tab === 'rooms' || tab === 'admins')));
  const needsStudents = canLoadPowerData && viewMode === 'adminDashboard' && tab === 'students';

  const rooms = useLiveCollection<TestRoom>({
    key: scopeKey,
    label: 'testRooms',
    sources: useMemo(() => {
      if (!needsRooms) return NO_SOURCES;
      return [isStudentView ? studentRoomsQuery(db) : ownedCollectionQuery(db, 'testRooms', owner)];
    }, [needsRooms, isStudentView, owner]),
    sort: byCreatedAt,
    sampleRows: INITIAL_TEST_ROOMS,
    reportError
  });

  const questions = useLiveCollection<Question>({
    key: scopeKey,
    label: 'questions',
    sources: useMemo(
      () => (needsQuestions ? [ownedCollectionQuery(db, 'questions', owner)] : NO_SOURCES),
      [needsQuestions, owner]
    ),
    sampleRows: INITIAL_QUESTIONS,
    reportError
  });

  const pickedTestId = isCloudDashboard && filterTestId !== 'ALL' ? filterTestId : '';
  const hasRoomsOfOtherUid =
    isCloudDashboard && rooms.rows.some((r) => r.ownerUid !== owner?.uid);
  const resultsOwner = useMemo(
    () => getResultsOwner(owner, hasRoomsOfOtherUid),
    [owner, hasRoomsOfOtherUid]
  );
  const resultsScope = resultsOwner?.key ? 'shared' : '';
  const results = useResults({
    key: `${scopeKey}|${resultsScope}|${pickedTestId}`,
    isEnabled: needsResults,
    studentUid: isStudentView ? uid : '',
    owner: resultsOwner,
    testId: pickedTestId,
    reportError
  });

  // Joined to a string so that an edited room does not restart the session listeners
  const ownTestIds = rooms.rows
    .map((r) => (r.testId || '').trim().toUpperCase())
    .filter(Boolean)
    .sort()
    .join('\n');
  const sessions = useLiveCollection<ExamSession>({
    key: scopeKey,
    label: 'exam_sessions',
    sources: useMemo(() => {
      if (!needsSessions) return NO_SOURCES;
      if (!owner) return [unexpiredSessionsQuery(db)];
      return ownTestIds ? testSessionsQueries(db, ownTestIds.split('\n')) : NO_SOURCES;
    }, [needsSessions, owner, ownTestIds]),
    sort: byStartedAt,
    reportError
  });

  useEffect(() => setLoadError(''), [scopeKey, tab]);

  const powerKey = isCloud ? `${uid}|power` : LOCAL_KEY;
  const faculty = useLiveCollection<FacultyAdmin>({
    key: powerKey,
    label: 'faculty_admins',
    sources: useMemo(
      () => (needsFaculty ? [collection(db, 'faculty_admins')] : NO_SOURCES),
      [needsFaculty]
    ),
    sort: byCreatedAt,
    reportError
  });
  const studentProfiles = useLiveCollection<StudentProfile>({
    key: powerKey,
    label: 'student_profiles',
    sources: useMemo(
      () => (needsStudents ? [collection(db, 'student_profiles')] : NO_SOURCES),
      [needsStudents]
    ),
    reportError
  });
  const studentDirectory = useLiveCollection<StudentProfile>({
    key: powerKey,
    label: 'student_directory',
    sources: useMemo(
      () => (needsStudents ? [collection(db, 'student_directory')] : NO_SOURCES),
      [needsStudents]
    ),
    reportError
  });

  const [powerAdminConfig, setPowerAdminConfig] = useState<PowerAdminConfig | null>(null);
  useEffect(() => {
    if (!needsFaculty) return;
    return onSnapshot(
      doc(db, 'nims_config', 'power_admin'),
      (docSnap) => {
        const config = docSnap.data() as PowerAdminConfig | undefined;
        setPowerAdminConfig(config?.email ? config : null);
      },
      (err) => reportError(err, 'nims_config/power_admin')
    );
  }, [needsFaculty, reportError]);

  // Over quota or offline the SDK retries in silence, so a list that never arrives needs a message
  const isWaiting =
    rooms.isWaiting || questions.isWaiting || results.isWaiting || studentProfiles.isWaiting;
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    if (!isWaiting) return;
    const timer = setTimeout(() => setIsSlow(true), SLOW_LOAD_MS);
    return () => {
      clearTimeout(timer);
      setIsSlow(false);
    };
  }, [isWaiting]);

  return {
    testRooms: rooms.rows,
    setTestRooms: rooms.setRows,
    questions: questions.rows,
    setQuestions: questions.setRows,
    submissions: results.rows,
    setSubmissions: results.setRows,
    examSessions: sessions.rows,
    setExamSessions: sessions.setRows,
    facultyAdmins: faculty.rows,
    setFacultyAdmins: faculty.setRows,
    studentProfilesDocs: studentProfiles.rows,
    setStudentProfilesDocs: studentProfiles.setRows,
    studentDirectoryDocs: studentDirectory.rows,
    setStudentDirectoryDocs: studentDirectory.setRows,
    powerAdminConfig,
    setPowerAdminConfig,
    /** True once the server confirmed the data. Signed-out preview data counts as loaded. */
    isLoaded: {
      rooms: !isCloud || rooms.isSynced,
      questions: !isCloud || questions.isSynced,
      results: !isCloud || results.isSynced,
      students: !isCloud || studentDirectory.isSynced,
      faculty: !isCloud || faculty.isSynced
    },
    hasMoreResults: results.hasMore,
    isLoadingMoreResults: results.isLoadingMore,
    loadMoreResults: results.loadMore,
    loadAllResults: results.loadAll,
    loadProblem:
      loadError ||
      (isSlow
        ? 'The exam database is not answering. Check your internet. If it works, the free daily limit may be used up: it resets around 1 PM Pakistan time.'
        : '')
  };
}

export type LoadedData = ReturnType<typeof usePortalData>['isLoaded'];
