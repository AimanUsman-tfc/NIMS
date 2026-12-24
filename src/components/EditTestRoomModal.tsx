import React, { useState } from 'react';
import { X, Save, Layers } from 'lucide-react';
import type { TestRoom } from '../types';

function toDatetimeLocalValue(ts?: number): string {
  if (!ts || !Number.isFinite(ts)) return '';
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export interface UpdateTestRoomPayload {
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

interface EditTestRoomModalProps {
  room: TestRoom;
  availableTopics: string[];
  onClose: () => void;
  onSave: (roomId: string, payload: UpdateTestRoomPayload) => Promise<boolean>;
}

export const EditTestRoomModal: React.FC<EditTestRoomModalProps> = ({
  room,
  availableTopics,
  onClose,
  onSave
}) => {
  const initialTopics =
    Array.isArray(room.topics) && room.topics.length > 0 ? room.topics : room.topic ? [room.topic] : [];
  const topicChoices = Array.from(new Set([...availableTopics, ...initialTopics])).filter(Boolean);

  const [testId, setTestId] = useState(room.testId);
  const [testPassword, setTestPassword] = useState(room.testPassword);
  const [selectedTopics, setSelectedTopics] = useState<string[]>(initialTopics);
  const [questionsPerStudent, setQuestionsPerStudent] = useState(room.questionsPerStudent || 5);
  const [durationMinutes, setDurationMinutes] = useState(room.durationMinutes || 5);
  const [passingPercentage, setPassingPercentage] = useState(room.passingPercentage || 80);
  const [singleAttemptOnly, setSingleAttemptOnly] = useState(Boolean(room.singleAttemptOnly));
  const [hideFromList, setHideFromList] = useState(Boolean(room.hideFromList));
  const [allowAnswerReview, setAllowAnswerReview] = useState(room.allowAnswerReview !== false);
  const [targetClassesInput, setTargetClassesInput] = useState(
    (room.targetClasses || []).join(', ')
  );
  const [startsAtInput, setStartsAtInput] = useState(toDatetimeLocalValue(room.startsAt));
  const [endsAtInput, setEndsAtInput] = useState(toDatetimeLocalValue(room.endsAt));
  const [isSaving, setIsSaving] = useState(false);

  const toggleTopic = (t: string) => {
    setSelectedTopics((prev) =>
      prev.includes(t) ? prev.filter((item) => item !== t) : [...prev, t]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const ok = await onSave(room.id, {
        testId,
        testPassword,
        topics: selectedTopics,
        questionsPerStudent,
        durationMinutes,
        passingPercentage,
        singleAttemptOnly,
        hideFromList,
        allowAnswerReview,
        targetClassesInput,
        startsAtInput,
        endsAtInput
      });
      if (ok) onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-2xl overflow-hidden my-auto">
        <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-400" />
            <h3 className="text-sm font-bold">Edit Test Room — {room.testId}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-sm max-h-[82vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs font-semibold text-slate-700">Test ID</span>
              <input
                type="text"
                value={testId}
                onChange={(e) => setTestId(e.target.value.toUpperCase())}
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-sm uppercase focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-slate-700">Test Password</span>
              <input
                type="text"
                value={testPassword}
                onChange={(e) => setTestPassword(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-700 block">
              Topics Included (select 1 or more for Combined Test)
            </span>
            <div className="flex flex-wrap gap-2 p-2.5 border border-slate-200 rounded-lg bg-slate-50 max-h-36 overflow-y-auto">
              {topicChoices.map((t) => {
                const active = selectedTopics.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleTopic(t)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:border-indigo-400'
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="text-xs font-semibold text-slate-700">Questions</span>
              <input
                type="number"
                min={1}
                max={200}
                value={questionsPerStudent}
                onChange={(e) => setQuestionsPerStudent(Number(e.target.value) || 1)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-slate-700">Duration (min)</span>
              <input
                type="number"
                min={1}
                max={300}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 1)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-slate-700">Passing %</span>
              <input
                type="number"
                min={1}
                max={100}
                value={passingPercentage}
                onChange={(e) => setPassingPercentage(Number(e.target.value) || 50)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs font-semibold text-slate-700">Opens At (Optional)</span>
              <input
                type="datetime-local"
                value={startsAtInput}
                onChange={(e) => setStartsAtInput(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-slate-700">Closes At (Optional)</span>
              <input
                type="datetime-local"
                value={endsAtInput}
                onChange={(e) => setEndsAtInput(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </label>
          </div>

          <label className="space-y-1 block">
            <span className="text-xs font-semibold text-slate-700">
              Target Classes (comma-separated, leave blank for all)
            </span>
            <input
              type="text"
              value={targetClassesInput}
              onChange={(e) => setTargetClassesInput(e.target.value)}
              placeholder="e.g. INTER-II, BSIT-4"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </label>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={allowAnswerReview}
                onChange={(e) => setAllowAnswerReview(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Allow students to review correct answers after submission</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={singleAttemptOnly}
                onChange={(e) => setSingleAttemptOnly(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Single Attempt Only (disable retakes)</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={hideFromList}
                onChange={(e) => setHideFromList(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Hide from Student portal list (Test ID only)</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || selectedTopics.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
