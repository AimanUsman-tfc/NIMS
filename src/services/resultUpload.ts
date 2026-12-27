import { doc, getDocFromServer, setDoc, type Firestore } from 'firebase/firestore';
import { addPendingResult, removePendingResult, type PendingResult } from '../utils/resultOutbox';

const UPLOAD_WAIT_MS = 8000;

/**
 * Uploads one finished exam. The SDK keeps retrying a write while offline or over quota
 * instead of failing, so after UPLOAD_WAIT_MS the student moves on and `onChange` runs
 * whenever the server answers.
 */
export async function uploadPendingResult(
  db: Firestore,
  userUid: string,
  pending: PendingResult,
  onChange: () => void
): Promise<void> {
  const ref = doc(db, 'results', pending.id);
  const markSent = () => {
    removePendingResult(userUid, pending.id);
    onChange();
  };

  const upload = setDoc(ref, pending.result)
    .then(markSent)
    .catch(async (err) => {
      // Results cannot be updated, so a repeated upload of a saved result is refused too
      const saved = await getDocFromServer(ref).catch(() => null);
      if (saved?.exists()) {
        markSent();
        return;
      }
      console.error('Exam result upload was refused:', err);
      addPendingResult(userUid, { ...pending, isRefused: true });
      onChange();
    });

  await Promise.race([upload, new Promise((resolve) => setTimeout(resolve, UPLOAD_WAIT_MS))]);
}
