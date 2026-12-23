/**
 * Client-side exam integrity & device telemetry helpers.
 */

export const MAX_EXAM_VIOLATIONS = 2;
export const FAST_ANSWER_THRESHOLD_MS = 2000;

export function getDeviceSummary(): string {
  if (typeof navigator === 'undefined') return 'Unknown Device';
  const ua = navigator.userAgent || '';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  let os = 'OS';
  if (/Windows NT/i.test(ua)) os = 'Windows';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  const screenInfo =
    typeof window !== 'undefined' && window.screen
      ? `${window.screen.width}×${window.screen.height}`
      : '';

  return [browser, os, screenInfo].filter(Boolean).join(' · ').slice(0, 150);
}

const SESSION_KEY = 'nims_exam_tab_session_id';

export function getOrCreateTabSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(SESSION_KEY, generated);
    return generated;
  } catch {
    return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function computeIntegrityStatus(
  warnings: number,
  minorEvents = 0,
  fastAnswers = 0
): 'Clean' | 'Warning' | 'Flagged' {
  if (warnings >= MAX_EXAM_VIOLATIONS) return 'Flagged';
  if (warnings >= 1 || minorEvents >= 6 || fastAnswers >= 3) return 'Warning';
  return 'Clean';
}

export function formatViolationTimestamp(ts: number = Date.now()): string {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  } catch {
    return '';
  }
}

export function formatDateTimeWindow(startsAt?: number, endsAt?: number): string {
  const fmt = (ms: number) =>
    new Date(ms).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  if (startsAt && endsAt) return `${fmt(startsAt)} – ${fmt(endsAt)}`;
  if (startsAt) return `Opens ${fmt(startsAt)}`;
  if (endsAt) return `Closes ${fmt(endsAt)}`;
  return '';
}

export function normalizeClassTag(value: string): string {
  return (value || '')
    .trim()
    .toUpperCase()
    .replace(/[\s\-_]+/g, '');
}

export function parseTargetClassesInput(raw: string): string[] {
  const parts = (raw || '')
    .split(/[,;|]+/)
    .map((p) => p.trim().toUpperCase().replace(/\s+/g, ' '))
    .filter((p) => p.length > 0 && p.length <= 40);
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const p of parts) {
    const key = normalizeClassTag(p);
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(p);
    }
  }
  return unique.slice(0, 20);
}

export function doesRoomMatchStudentClass(
  targetClasses: string[] | undefined,
  studentClass: string
): boolean {
  if (!Array.isArray(targetClasses) || targetClasses.length === 0) return true;
  const studentKey = normalizeClassTag(studentClass);
  if (!studentKey) return false;
  return targetClasses.some((cls) => normalizeClassTag(cls) === studentKey);
}

