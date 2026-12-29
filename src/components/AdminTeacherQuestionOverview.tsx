import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  DoorOpen,
  Eye,
  FileSpreadsheet,
  Search,
  UserCheck,
  Users,
  Crown,
  SlidersHorizontal
} from 'lucide-react';
import type {
  ExamResult,
  FacultyAdmin,
  PowerAdminConfig,
  Question,
  TestRoom
} from '../types';

export type ActivityDateRange = 'ALL' | 'TODAY' | 'WEEK' | 'MONTH';
export type TeacherSortMode = 'LATEST' | 'MOST_QUESTIONS' | 'MOST_TESTS' | 'NAME';

export interface TeacherActivityEvent {
  id: string;
  type: 'questions' | 'test';
  timestamp: number;
  dayKey: string;
  title: string;
  subtitle: string;
  count?: number;
}

export interface TeacherSummaryStats {
  key: string;
  filterKey: string;
  name: string;
  email: string;
  department: string;
  role: 'power' | 'faculty';
  status: 'active' | 'suspended';
  questionCount: number;
  topicCount: number;
  testRoomCount: number;
  submissionCount: number;
  lastUploadAt: number | null;
  lastTestAt: number | null;
  lastActivityAt: number;
  events: TeacherActivityEvent[];
  questions: Question[];
  testRooms: TestRoom[];
  submissions: ExamResult[];
}

interface AdminTeacherQuestionOverviewProps {
  questions: Question[];
  testRooms: TestRoom[];
  submissions: ExamResult[];
  facultyAdmins: FacultyAdmin[];
  powerAdminConfig: PowerAdminConfig | null;
  getFacultyKey: (faculty: FacultyAdmin) => string;
  selectedTeacherKey: string;
  onSelectTeacher: (key: string) => void;
  onJumpToQuestions: (key: string) => void;
  onJumpToTests: (filterKey: string) => void;
  onJumpToResults: (filterKey: string) => void;
  dateRange: ActivityDateRange;
  onDateRangeChange: (range: ActivityDateRange) => void;
}

function getDayKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatShortDate(ts?: number | null): string {
  if (!ts || !Number.isFinite(ts) || ts <= 0) return '—';
  return new Date(ts).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function getRangeCutoffMs(range: ActivityDateRange): number {
  const now = new Date();
  if (range === 'TODAY') {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  }
  if (range === 'WEEK') {
    return Date.now() - 7 * 24 * 60 * 60 * 1000;
  }
  if (range === 'MONTH') {
    return Date.now() - 30 * 24 * 60 * 60 * 1000;
  }
  return 0;
}

export function resolveOwnerCanonicalKey(
  item: { ownerUid?: string; ownerKey?: string; ownerEmail?: string; ownerName?: string },
  facultyAdmins: FacultyAdmin[],
  powerAdminConfig: PowerAdminConfig | null,
  getFacultyKey: (f: FacultyAdmin) => string
): string {
  const itemUid = (item.ownerUid || '').trim();
  const itemEmail = (item.ownerEmail || '').trim().toLowerCase();
  const itemKey = (item.ownerKey || '').trim().toLowerCase();
  const itemName = (item.ownerName || '').trim().toLowerCase();

  // Check Power Admin first
  if (powerAdminConfig) {
    const pEmail = (powerAdminConfig.email || '').trim().toLowerCase();
    const pName = (powerAdminConfig.name || '').trim().toLowerCase();
    const pUid = (powerAdminConfig.uid || '').trim();
    if (
      (pUid && itemUid && itemUid === pUid) ||
      (pEmail && (itemEmail === pEmail || itemKey === pEmail)) ||
      (pName && (itemName === pName || itemKey === pName)) ||
      (!itemEmail && !itemKey && !itemName && !itemUid)
    ) {
      return pEmail || pName || 'power-admin';
    }
  }

  // Match against known faculty admins
  for (const f of facultyAdmins) {
    const fKey = getFacultyKey(f);
    const fEmail = (f.email || '').trim().toLowerCase();
    const fName = (f.name || '').trim().toLowerCase();
    const fId = (f.id || '').trim();
    if (
      (fId && itemUid && itemUid === fId) ||
      (fEmail && (itemEmail === fEmail || itemKey === fEmail)) ||
      (fKey && (itemKey === fKey || itemEmail === fKey)) ||
      (fName && itemName === fName)
    ) {
      return fKey || fEmail || fName || fId;
    }
  }

  return itemKey || itemEmail || itemName || itemUid || 'power-admin';
}

export const AdminTeacherQuestionOverview: React.FC<AdminTeacherQuestionOverviewProps> = ({
  questions,
  testRooms,
  submissions,
  facultyAdmins,
  powerAdminConfig,
  getFacultyKey,
  selectedTeacherKey,
  onSelectTeacher,
  onJumpToQuestions,
  onJumpToTests,
  onJumpToResults,
  dateRange,
  onDateRangeChange
}) => {
  const [teacherSearch, setTeacherSearch] = useState('');
  const [sortMode, setSortMode] = useState<TeacherSortMode>('LATEST');
  const [expandedTimelineKey, setExpandedTimelineKey] = useState<string | null>(null);

  const cutoffMs = useMemo(() => getRangeCutoffMs(dateRange), [dateRange]);

  const teacherSummaries = useMemo<TeacherSummaryStats[]>(() => {
    const map = new Map<string, TeacherSummaryStats>();

    const ensureEntry = (
      key: string,
      seed?: Partial<TeacherSummaryStats>
    ): TeacherSummaryStats => {
      const existing = map.get(key);
      if (existing) {
        if (!existing.name && seed?.name) existing.name = seed.name;
        if (!existing.email && seed?.email) existing.email = seed.email;
        if (!existing.department && seed?.department) existing.department = seed.department;
        return existing;
      }
      const created: TeacherSummaryStats = {
        key,
        filterKey: seed?.filterKey || key,
        name: seed?.name || 'Power Admin',
        email: seed?.email || '',
        department: seed?.department || '',
        role: seed?.role || 'faculty',
        status: seed?.status || 'active',
        questionCount: 0,
        topicCount: 0,
        testRoomCount: 0,
        submissionCount: 0,
        lastUploadAt: null,
        lastTestAt: null,
        lastActivityAt: 0,
        events: [],
        questions: [],
        testRooms: [],
        submissions: []
      };
      map.set(key, created);
      return created;
    };

    // 1. Seed Power Admin
    if (powerAdminConfig) {
      const pKey = (powerAdminConfig.email || powerAdminConfig.name || 'power-admin')
        .trim()
        .toLowerCase();
      ensureEntry(pKey, {
        filterKey: (powerAdminConfig.email || pKey).trim().toLowerCase(),
        name: powerAdminConfig.name || 'Power Admin',
        email: powerAdminConfig.email || '',
        department: 'Administration',
        role: 'power',
        status: 'active'
      });
    }

    // 2. Seed all Faculty Admins (so even teachers with 0 uploads show up)
    for (const f of facultyAdmins) {
      const fKey = getFacultyKey(f);
      ensureEntry(fKey, {
        filterKey: fKey,
        name: f.name || f.identifier || 'Teacher',
        email: f.email || '',
        department: f.department || 'Faculty',
        role: 'faculty',
        status: f.status || 'active'
      });
    }

    // 3. Bucket questions
    for (const q of questions) {
      const key = resolveOwnerCanonicalKey(q, facultyAdmins, powerAdminConfig, getFacultyKey);
      const entry = ensureEntry(key, {
        filterKey: (q.ownerKey || q.ownerEmail || q.ownerName || key).trim().toLowerCase(),
        name: q.ownerName || q.ownerEmail || 'Power Admin',
        email: q.ownerEmail || '',
        role: key === (powerAdminConfig?.email || '').trim().toLowerCase() ? 'power' : 'faculty'
      });
      entry.questions.push(q);
    }

    // 4. Bucket test rooms
    for (const room of testRooms) {
      const key = resolveOwnerCanonicalKey(room, facultyAdmins, powerAdminConfig, getFacultyKey);
      const entry = ensureEntry(key, {
        filterKey: (room.ownerKey || room.ownerEmail || room.ownerName || key).trim().toLowerCase(),
        name: room.ownerName || room.ownerEmail || 'Power Admin',
        email: room.ownerEmail || '',
        role: key === (powerAdminConfig?.email || '').trim().toLowerCase() ? 'power' : 'faculty'
      });
      entry.testRooms.push(room);
    }

    // 5. Bucket submissions
    for (const sub of submissions) {
      const key = resolveOwnerCanonicalKey(sub, facultyAdmins, powerAdminConfig, getFacultyKey);
      const entry = map.get(key);
      if (entry) {
        entry.submissions.push(sub);
      } else {
        const created = ensureEntry(key, {
          filterKey: (sub.ownerKey || sub.ownerEmail || sub.ownerName || key).trim().toLowerCase(),
          name: sub.ownerName || sub.ownerEmail || 'Power Admin',
          email: sub.ownerEmail || ''
        });
        created.submissions.push(sub);
      }
    }

    // 6. Compute counts, dates, and grouped activity timelines
    for (const entry of map.values()) {
      const scopedQs =
        cutoffMs > 0
          ? entry.questions.filter((q) => (q.createdAt || 0) >= cutoffMs)
          : entry.questions;
      const scopedRooms =
        cutoffMs > 0
          ? entry.testRooms.filter((r) => (r.createdAt || 0) >= cutoffMs)
          : entry.testRooms;
      const scopedSubs =
        cutoffMs > 0
          ? entry.submissions.filter((s) => (s.submittedAt || 0) >= cutoffMs)
          : entry.submissions;

      entry.questionCount = scopedQs.length;
      entry.topicCount = new Set(scopedQs.map((q) => (q.topic || '').trim()).filter(Boolean)).size;
      entry.testRoomCount = scopedRooms.length;
      entry.submissionCount = scopedSubs.length;

      let maxUpload = 0;
      for (const q of entry.questions) {
        if ((q.createdAt || 0) > maxUpload) maxUpload = q.createdAt || 0;
      }
      entry.lastUploadAt = maxUpload > 0 ? maxUpload : null;

      let maxTest = 0;
      for (const r of entry.testRooms) {
        if ((r.createdAt || 0) > maxTest) maxTest = r.createdAt || 0;
      }
      entry.lastTestAt = maxTest > 0 ? maxTest : null;

      entry.lastActivityAt = Math.max(maxUpload, maxTest);

      // Group question uploads by (dayKey, topic)
      const qGroups = new Map<string, { timestamp: number; dayKey: string; topic: string; count: number }>();
      for (const q of scopedQs) {
        const ts = q.createdAt || 0;
        const dKey = ts > 0 ? getDayKey(ts) : 'unknown';
        const topicLabel = (q.topic || 'General').trim();
        const gKey = `${dKey}::${topicLabel.toLowerCase()}`;
        const prev = qGroups.get(gKey);
        if (prev) {
          prev.count += 1;
          if (ts > prev.timestamp) prev.timestamp = ts;
        } else {
          qGroups.set(gKey, {
            timestamp: ts,
            dayKey: dKey,
            topic: topicLabel,
            count: 1
          });
        }
      }

      const events: TeacherActivityEvent[] = [];
      for (const [gKey, grp] of qGroups.entries()) {
        events.push({
          id: `q-${entry.key}-${gKey}`,
          type: 'questions',
          timestamp: grp.timestamp,
          dayKey: grp.dayKey,
          title: `${grp.count} MCQ${grp.count === 1 ? '' : 's'} uploaded`,
          subtitle: grp.topic,
          count: grp.count
        });
      }

      for (const r of scopedRooms) {
        const ts = r.createdAt || 0;
        events.push({
          id: `r-${entry.key}-${r.id}`,
          type: 'test',
          timestamp: ts,
          dayKey: ts > 0 ? getDayKey(ts) : 'unknown',
          title: `Created Test ${r.testId}`,
          subtitle: `${r.topic} · ${r.questionsPerStudent} Qs · ${r.durationMinutes} min`
        });
      }

      events.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      entry.events = events;
    }

    return Array.from(map.values());
  }, [questions, testRooms, submissions, facultyAdmins, powerAdminConfig, getFacultyKey, cutoffMs]);

  const visibleTeachers = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase();
    const filtered = q
      ? teacherSummaries.filter(
          (t) =>
            t.name.toLowerCase().includes(q) ||
            t.email.toLowerCase().includes(q) ||
            t.department.toLowerCase().includes(q)
        )
      : teacherSummaries;

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortMode === 'MOST_QUESTIONS') {
        return b.questionCount - a.questionCount || b.lastActivityAt - a.lastActivityAt;
      }
      if (sortMode === 'MOST_TESTS') {
        return b.testRoomCount - a.testRoomCount || b.questionCount - a.questionCount;
      }
      if (sortMode === 'NAME') {
        return a.name.localeCompare(b.name);
      }
      return b.lastActivityAt - a.lastActivityAt || b.questionCount - a.questionCount;
    });
    return sorted;
  }, [teacherSummaries, teacherSearch, sortMode]);

  const totalStats = useMemo(() => {
    return teacherSummaries.reduce(
      (acc, t) => ({
        questions: acc.questions + t.questionCount,
        topics: acc.topics + t.topicCount,
        tests: acc.tests + t.testRoomCount,
        submissions: acc.submissions + t.submissionCount
      }),
      { questions: 0, topics: 0, tests: 0, submissions: 0 }
    );
  }, [teacherSummaries]);

  const dateRangeOptions: { id: ActivityDateRange; label: string }[] = [
    { id: 'ALL', label: 'All Time' },
    { id: 'TODAY', label: 'Today' },
    { id: 'WEEK', label: 'This Week' },
    { id: 'MONTH', label: 'This Month' }
  ];

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Header & Controls */}
      <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/70 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>Teacher-Wise Question Bank &amp; Activity</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Select a teacher card to view only their topics and MCQs below without clutter.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onSelectTeacher('ALL')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
              selectedTeacherKey === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <span>All Teachers ({teacherSummaries.length})</span>
            <span className="font-mono tabular-nums opacity-80">
              · {totalStats.questions} MCQs · {totalStats.tests} Tests
            </span>
          </button>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          {/* Teacher Search */}
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={teacherSearch}
              onChange={(e) => setTeacherSearch(e.target.value)}
              placeholder="Search teacher name, email..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Date Filter Pills */}
            <div className="inline-flex items-center p-0.5 bg-slate-200/70 rounded-lg gap-0.5">
              {dateRangeOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onDateRangeChange(opt.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    dateRange === opt.id
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Sort Dropdown */}
            <div className="inline-flex items-center gap-1.5 bg-white border border-slate-300 rounded-lg px-2.5 py-1">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as TeacherSortMode)}
                className="text-xs font-medium text-slate-700 bg-transparent outline-none cursor-pointer"
                aria-label="Sort teachers"
              >
                <option value="LATEST">Latest Activity</option>
                <option value="MOST_QUESTIONS">Most MCQs</option>
                <option value="MOST_TESTS">Most Tests</option>
                <option value="NAME">Name (A–Z)</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Teacher Summary Cards Grid */}
      <div className="p-4 sm:p-5">
        {visibleTeachers.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-6">
            No teachers match your search.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleTeachers.map((teacher) => {
              const isSelected = selectedTeacherKey === teacher.key;
              const isTimelineOpen = expandedTimelineKey === teacher.key;

              return (
                <div
                  key={teacher.key}
                  className={`rounded-xl border transition-all flex flex-col ${
                    isSelected
                      ? 'border-indigo-500 ring-2 ring-indigo-500/15 bg-indigo-50/20'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  {/* Card Top (Click to select teacher) */}
                  <button
                    type="button"
                    onClick={() => onSelectTeacher(isSelected ? 'ALL' : teacher.key)}
                    className="p-4 text-left space-y-3 cursor-pointer w-full"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {teacher.role === 'power' ? (
                            <Crown className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          ) : (
                            <UserCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          )}
                          <h4 className="text-sm font-bold text-slate-900 truncate">
                            {teacher.name}
                          </h4>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {teacher.email || teacher.department || 'Faculty Instructor'}
                          {teacher.email && teacher.department ? ` · ${teacher.department}` : ''}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                          teacher.status === 'suspended'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : isSelected
                            ? 'bg-indigo-600 text-white'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {isSelected ? 'Selected' : teacher.status === 'suspended' ? 'Suspended' : 'Active'}
                      </span>
                    </div>

                    {/* KPI Metrics Grid */}
                    <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100 text-center">
                      <div>
                        <p className="text-sm font-bold font-mono tabular-nums text-slate-900">
                          {teacher.questionCount}
                        </p>
                        <p className="text-[10px] text-slate-500">MCQs</p>
                      </div>
                      <div>
                        <p className="text-sm font-bold font-mono tabular-nums text-slate-900">
                          {teacher.topicCount}
                        </p>
                        <p className="text-[10px] text-slate-500">Topics</p>
                      </div>
                      <div>
                        <p className="text-sm font-bold font-mono tabular-nums text-indigo-700">
                          {teacher.testRoomCount}
                        </p>
                        <p className="text-[10px] text-slate-500">Tests</p>
                      </div>
                      <div>
                        <p className="text-sm font-bold font-mono tabular-nums text-emerald-700">
                          {teacher.submissionCount}
                        </p>
                        <p className="text-[10px] text-slate-500">Results</p>
                      </div>
                    </div>

                    {/* Dates Summary */}
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-500 bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-100">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>MCQ: <strong className="text-slate-700 font-medium">{formatShortDate(teacher.lastUploadAt)}</strong></span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>Test: <strong className="text-slate-700 font-medium">{formatShortDate(teacher.lastTestAt)}</strong></span>
                      </span>
                    </div>
                  </button>

                  {/* Collapsible Activity Timeline ("Kab Kab") */}
                  <div className="px-4 pb-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTimelineKey(isTimelineOpen ? null : teacher.key)
                      }
                      className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-600 hover:text-indigo-700 py-1.5 border-t border-slate-100 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Activity Timeline ({teacher.events.length})</span>
                      </span>
                      {isTimelineOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {isTimelineOpen && (
                      <div className="mt-1.5 mb-2 max-h-44 overflow-y-auto pr-1 space-y-1.5">
                        {teacher.events.length === 0 ? (
                          <p className="text-[11px] text-slate-400 py-2 text-center">
                            No uploads or tests found for this period.
                          </p>
                        ) : (
                          teacher.events.slice(0, 20).map((ev) => (
                            <div
                              key={ev.id}
                              className="flex items-start gap-2 text-[11px] rounded-md px-2 py-1.5 bg-slate-50 border border-slate-100"
                            >
                              <span
                                className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${
                                  ev.type === 'test' ? 'bg-emerald-500' : 'bg-indigo-500'
                                }`}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-baseline justify-between gap-2">
                                  <span className="font-semibold text-slate-800 truncate">
                                    {ev.title}
                                  </span>
                                  <span className="font-mono text-[10px] text-slate-400 shrink-0">
                                    {ev.timestamp > 0 ? formatShortDate(ev.timestamp) : 'Saved'}
                                  </span>
                                </div>
                                <p className="text-slate-500 truncate">{ev.subtitle}</p>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {/* One-Click Cross-Jump Footer */}
                  <div className="mt-auto px-3 py-2.5 bg-slate-50/80 border-t border-slate-100 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onJumpToQuestions(teacher.key)}
                      className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200'
                      }`}
                    >
                      <BookOpen className="w-3 h-3 shrink-0" />
                      <span>Questions</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onJumpToTests(teacher.filterKey)}
                      className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-md text-[11px] font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 transition-colors cursor-pointer"
                    >
                      <DoorOpen className="w-3 h-3 shrink-0" />
                      <span>Tests</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onJumpToResults(teacher.filterKey)}
                      className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-md text-[11px] font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 transition-colors cursor-pointer"
                    >
                      <Eye className="w-3 h-3 shrink-0" />
                      <span>Results</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
