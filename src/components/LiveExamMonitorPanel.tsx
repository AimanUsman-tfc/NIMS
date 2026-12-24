import React, { useEffect, useState } from 'react';
import { Radio, Unlock, Laptop, Clock, CheckCircle2 } from 'lucide-react';
import type { ExamSession } from '../types';

interface LiveExamMonitorPanelProps {
  sessions: ExamSession[];
  onUnlockSession: (studentUid: string, studentLabel: string) => Promise<void>;
}

export const LiveExamMonitorPanel: React.FC<LiveExamMonitorPanelProps> = ({
  sessions,
  onUnlockSession
}) => {
  const [confirmUid, setConfirmUid] = useState<string | null>(null);
  const [unlockingUid, setUnlockingUid] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  const liveSessions = sessions
    .filter((s) => s.active && (s.expiresAt || 0) > nowMs)
    .sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));

  const formatTimeLeft = (expiresAt: number) => {
    const diffMin = Math.max(0, Math.ceil((expiresAt - nowMs) / 60_000));
    return diffMin <= 1 ? '<1 min left' : `${diffMin} min left`;
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            {liveSessions.length > 0 && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            )}
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                liveSessions.length > 0 ? 'bg-emerald-500' : 'bg-slate-300'
              }`}
            />
          </span>
          <Radio className="w-4 h-4 text-indigo-600" />
          <h3 className="text-sm font-bold text-slate-900">
            Live Exam Monitor ({liveSessions.length} active)
          </h3>
        </div>
        <span className="text-xs text-slate-500">
          Force-unlock students stuck after power loss or browser crash
        </span>
      </div>

      {liveSessions.length === 0 ? (
        <div className="px-5 py-4 text-xs text-slate-500 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-slate-400 shrink-0" />
          <span>No students are currently locked in an active exam session.</span>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {liveSessions.map((sess) => {
            const uid = sess.id || sess.studentUid;
            const displayLabel =
              sess.studentName || sess.studentRollNo || sess.studentEmail || 'Student';
            return (
              <div
                key={uid}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900">{displayLabel}</span>
                    {sess.studentRollNo && (
                      <span className="font-mono font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                        {sess.studentRollNo}
                      </span>
                    )}
                    {sess.studentClass && (
                      <span className="text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                        {sess.studentClass}
                      </span>
                    )}
                    <span className="font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                      {sess.testId}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                    {sess.studentEmail && <span>{sess.studentEmail}</span>}
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Started {new Date(sess.startedAt).toLocaleTimeString()} · {formatTimeLeft(sess.expiresAt)}
                    </span>
                    {sess.deviceInfo && (
                      <span className="inline-flex items-center gap-1">
                        <Laptop className="w-3 h-3" />
                        {sess.deviceInfo}
                      </span>
                    )}
                  </div>
                </div>

                <div className="shrink-0">
                  {confirmUid === uid ? (
                    <div className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200 rounded-md px-2 py-1">
                      <span className="text-[11px] font-semibold text-amber-900">
                        Unlock lock?
                      </span>
                      <button
                        type="button"
                        disabled={unlockingUid === uid}
                        onClick={async () => {
                          setUnlockingUid(uid);
                          await onUnlockSession(uid, displayLabel);
                          setUnlockingUid(null);
                          setConfirmUid(null);
                        }}
                        className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        {unlockingUid === uid ? '...' : 'Unlock'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmUid(null)}
                        className="px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmUid(uid)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Force Unlock</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
