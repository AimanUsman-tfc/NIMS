import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signOut } from 'firebase/auth';
import {
  clearIndexedDbPersistence,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  terminate
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
// Data already on the device is reused after a refresh, so Firestore bills only what changed
export const db = initializeFirestore(
  app,
  { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) },
  firebaseConfig.firestoreDatabaseId
);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
export const ADMIN_CONSOLE_EMAIL = 'usman.tfc@gmail.com';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'usman.tfc@gmail.com';
export const BOOTSTRAPPED_ADMIN_EMAILS = ['usman.tfc@gmail.com'];

export function isAdminConsoleEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === ADMIN_CONSOLE_EMAIL;
}

export function isBootstrappedAdminEmail(email?: string | null): boolean {
  return isAdminConsoleEmail(email);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

function getErrorCode(error: unknown): string {
  return (error as { code?: string } | null)?.code || '';
}

/** Text for the person using the portal. The technical details go to the console. */
export function getFirestoreErrorMessage(error: unknown): string {
  switch (getErrorCode(error)) {
    case 'resource-exhausted':
      return 'The free daily database limit is used up, so the portal is paused for everyone. It opens again around 1 PM Pakistan time.';
    case 'unavailable':
      return 'The exam database cannot be reached. Check your internet connection and try again.';
    case 'permission-denied':
      return 'Your account is not allowed to do this.';
    default:
      return 'The database request failed. Please try again.';
  }
}

/** Standard edition refuses a query without its index. Enterprise edition runs it as a full scan. */
export function isMissingIndexError(error: unknown): boolean {
  return (
    getErrorCode(error) === 'failed-precondition' &&
    error instanceof Error &&
    /index/i.test(error.message)
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  console.error(`Firestore ${operationType} failed on ${path}:`, error);
  throw new Error(getFirestoreErrorMessage(error));
}

/**
 * Signs out and deletes the data stored on this device, so the next person on a shared
 * computer cannot open it. Firestore cannot be used after terminate(), hence the reload.
 */
export async function signOutAndClearCache(): Promise<void> {
  await signOut(auth);
  try {
    await terminate(db);
    await clearIndexedDbPersistence(db);
  } catch (error) {
    console.warn('Local data was not cleared, the portal is probably open in another tab:', error);
  }
  window.location.reload();
}
