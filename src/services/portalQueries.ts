import {
  collection,
  getDocsFromServer,
  limit,
  or,
  orderBy,
  query,
  startAt,
  where,
  type DocumentData,
  type Firestore,
  type Query
} from 'firebase/firestore';
import { isMissingIndexError } from '../firebase';
import type { ExamResult, LoggedInAdmin, Question } from '../types';

/**
 * Every collection query the portals run lives here, so the read cost of a screen
 * can be checked in one place. Suggested indexes: docs/firestore-usage.md
 */

export const RESULTS_PAGE_SIZE = 50;

// Firestore allows at most 30 values in one "in" filter
const MAX_IN_VALUES = 30;

/** Whose records a teacher may load. The power admin has no scope and sees everything. */
export interface OwnerScope {
  /** Empty for a teacher signed in by name and password inside the admin's own session. */
  uid: string;
  key: string;
  email: string;
}

export function getOwnerScope(admin: LoggedInAdmin): OwnerScope | null {
  if (admin.role === 'power') return null;
  return {
    uid: admin.uid || '',
    key: admin.identifier,
    email: (admin.email || '').trim().toLowerCase()
  };
}

/** Matches any owner field that is set, because older records may carry only some of them. */
export function ownedCollectionQuery(
  db: Firestore,
  path: 'testRooms' | 'questions' | 'results',
  owner: OwnerScope | null
): Query<DocumentData> {
  const all = collection(db, path);
  if (!owner) return all;
  const matches = [
    ...(owner.uid ? [where('ownerUid', '==', owner.uid)] : []),
    ...(owner.key ? [where('ownerKey', '==', owner.key)] : []),
    ...(owner.email ? [where('ownerEmail', '==', owner.email)] : [])
  ];
  return matches.length === 1 ? query(all, matches[0]) : query(all, or(...matches));
}

/**
 * Results are found by uid alone, which one index can answer. Only a teacher who has rooms made
 * in the admin's session (saved with the admin's uid) needs the wider match.
 */
export function getResultsOwner(
  owner: OwnerScope | null,
  hasRoomsOfOtherUid: boolean
): OwnerScope | null {
  if (!owner?.uid || hasRoomsOfOtherUid) return owner;
  return { uid: owner.uid, key: '', email: '' };
}

/** One page, newest first. `from` is the submittedAt of the last row that is already loaded. */
export function newestResultsQuery(
  db: Firestore,
  owner: OwnerScope | null,
  from?: number
): Query<DocumentData> {
  const newestFirst = query(
    ownedCollectionQuery(db, 'results', owner),
    orderBy('submittedAt', 'desc')
  );
  return from === undefined
    ? query(newestFirst, limit(RESULTS_PAGE_SIZE))
    : query(newestFirst, startAt(from), limit(RESULTS_PAGE_SIZE));
}

export function testResultsQuery(db: Firestore, testId: string): Query<DocumentData> {
  return query(collection(db, 'results'), where('testId', '==', testId));
}

export function studentResultsQuery(db: Firestore, studentUid: string): Query<DocumentData> {
  return query(collection(db, 'results'), where('studentUid', '==', studentUid));
}

export function studentResultsByEmailQuery(db: Firestore, email: string): Query<DocumentData> {
  return query(collection(db, 'results'), where('studentEmail', '==', email));
}

/** firestore.rules only lets students list rooms with this filter. */
export function studentRoomsQuery(db: Firestore): Query<DocumentData> {
  return query(collection(db, 'testRooms'), where('questionsPerStudent', '>=', 1));
}

/** Sessions of the given tests only, split to respect the "in" filter limit. */
export function testSessionsQueries(db: Firestore, testIds: string[]): Query<DocumentData>[] {
  const queries: Query<DocumentData>[] = [];
  for (let i = 0; i < testIds.length; i += MAX_IN_VALUES) {
    queries.push(
      query(
        collection(db, 'exam_sessions'),
        where('testId', 'in', testIds.slice(i, i + MAX_IN_VALUES))
      )
    );
  }
  return queries;
}

export function unexpiredSessionsQuery(db: Firestore): Query<DocumentData> {
  return query(collection(db, 'exam_sessions'), where('expiresAt', '>', Date.now()));
}

/** Teachers no longer download each other's rooms, so a taken Test ID is checked on the server. */
export async function isTestIdTaken(
  db: Firestore,
  testId: string,
  exceptRoomId?: string
): Promise<boolean> {
  const snap = await getDocsFromServer(
    query(collection(db, 'testRooms'), where('testId', '==', testId), limit(2))
  );
  return snap.docs.some((d) => d.id !== exceptRoomId);
}

export async function fetchStudentResults(
  db: Firestore,
  studentUid: string
): Promise<ExamResult[]> {
  const snap = await getDocsFromServer(studentResultsQuery(db, studentUid));
  return sortNewestFirst(
    snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ExamResult, 'id'>) }))
  );
}

/** Loads only the questions of the exam that is starting, not the whole question bank. */
export async function fetchExamQuestions(db: Firestore, topics: string[]): Promise<Question[]> {
  // firestore.rules only lets students list questions with this filter
  const readable = query(collection(db, 'questions'), where('correctIndex', '>=', 0));
  const load = async (source: Query<DocumentData>) =>
    (await getDocsFromServer(source)).docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Question, 'id'>)
    }));
  const normalize = (topic?: string) => (topic || '').trim().toLowerCase();
  // The filter is case-sensitive, but a room topic "Math" also covers questions saved as "math"
  const spellings = new Set([
    ...topics,
    ...topics.flatMap((t) => [
      t.toLowerCase(),
      t.toUpperCase(),
      t.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())
    ])
  ]);

  try {
    const questions = await load(
      query(readable, where('topic', 'in', [...spellings].slice(0, MAX_IN_VALUES)))
    );
    const found = new Set(questions.map((q) => normalize(q.topic)));
    if (topics.every((t) => found.has(normalize(t)))) return questions;
    console.warn('Some room topics were not found: loading the full question bank.', topics);
  } catch (err) {
    if (!isMissingIndexError(err)) throw err;
    console.warn('Index for questions (topic, correctIndex) is missing: loading the full bank.');
  }
  return load(readable);
}

export function sortNewestFirst(results: ExamResult[]): ExamResult[] {
  return [...results].sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
}

/**
 * Puts a fresh "newest page" on top of older rows that are already loaded.
 * A row that is newer than the end of the page but not on it was deleted, so it is dropped.
 * Without a common row there may be a gap between both lists, so only the page is kept.
 */
export function mergeNewestResults(loaded: ExamResult[], newest: ExamResult[]): ExamResult[] {
  const pageIds = new Set(newest.map((r) => r.id));
  if (newest.length < RESULTS_PAGE_SIZE || !loaded.some((r) => pageIds.has(r.id))) return newest;
  const oldestOnPage = newest[newest.length - 1].submittedAt || 0;
  return appendOlderResults(
    newest,
    loaded.filter((r) => (r.submittedAt || 0) <= oldestOnPage)
  );
}

export function appendOlderResults(loaded: ExamResult[], older: ExamResult[]): ExamResult[] {
  const loadedIds = new Set(loaded.map((r) => r.id));
  return [...loaded, ...older.filter((r) => !loadedIds.has(r.id))];
}
