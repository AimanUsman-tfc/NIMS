export interface TestRoom {
  id: string;
  testId: string;
  testPassword: string;
  topic: string;
  questionsPerStudent: number;
  durationMinutes: number;
  passingPercentage: number;
  ownerUid?: string;
  ownerKey?: string;
  ownerEmail?: string;
  ownerName?: string;
  singleAttemptOnly?: boolean;
  startsAt?: number;
  endsAt?: number;
  maxViolations?: number;
  targetClasses?: string[];
  hideFromList?: boolean;
  topics?: string[];
  allowAnswerReview?: boolean;
  createdAt: number;
}

export interface Question {
  id: string;
  topic: string;
  question: string;
  options: string[];
  correctIndex: number;
  ownerUid?: string;
  ownerKey?: string;
  ownerEmail?: string;
  ownerName?: string;
  createdAt?: number;
}

export interface ShuffledQuestion extends Question {
  shuffledOptions: string[];
  shuffledCorrectIndex: number;
}

export interface AnswerBreakdownItem {
  question: string;
  selectedOption: string;
  correctOption: string;
  isCorrect: boolean;
}

export interface ExamResult {
  id?: string;
  studentUid?: string;
  studentName: string;
  studentRollNo: string;
  studentClass?: string;
  studentEmail: string;
  testId: string;
  topic: string;
  ownerUid?: string;
  ownerKey?: string;
  ownerEmail?: string;
  ownerName?: string;
  correctAnswers: number;
  totalQuestions: number;
  percentage: number;
  passingPercentage?: number;
  passed: boolean;
  timeTakenSeconds: number;
  tabWarnings: number;
  violationLog?: string[];
  minorEventsCount?: number;
  fastAnswersCount?: number;
  deviceInfo?: string;
  integrityStatus?: 'Clean' | 'Warning' | 'Flagged';
  sessionId?: string;
  autoSubmittedReason: string;
  answerBreakdown?: AnswerBreakdownItem[];
  allowAnswerReview?: boolean;
  startedAt?: number;
  submittedAt: number;
}

export interface StudentProfile {
  id?: string;
  uid?: string;
  email: string;
  name: string;
  rollNo: string;
  className?: string;
  studentId?: string;
  passwordHash?: string;
  status?: 'active' | 'suspended';
  managedByUid?: string;
  createdAt?: number;
  updatedAt: number;
}

export interface PowerAdminConfig {
  uid?: string;
  name: string;
  email: string;
  passwordHash: string;
  recoveryKeyHash: string;
  createdAt: number;
  updatedAt?: number;
}

export interface FacultyAdmin {
  id: string;
  name: string;
  identifier: string;
  email?: string;
  passwordHash: string;
  department?: string;
  status: 'active' | 'suspended';
  createdByUid?: string;
  createdAt: number;
}

export interface FacultyInvite {
  facultyId: string;
  email: string;
  name: string;
  identifier: string;
  department?: string;
  status: 'active' | 'suspended';
  createdByUid: string;
  createdAt: number;
}

export interface LoggedInAdmin {
  role: 'power' | 'faculty';
  id?: string;
  uid?: string;
  name: string;
  email?: string;
  identifier: string;
  department?: string;
}

export type ViewMode =
  | 'student'
  | 'teacherLogin'
  | 'teacherDashboard'
  | 'adminLogin'
  | 'adminDashboard';
export type StudentStep = 'login' | 'registration' | 'cooldown' | 'testing' | 'result';
export type StudentAuthMode = 'signin' | 'signup' | 'forgot';
export type AdminTab = 'results' | 'rooms' | 'questions' | 'students' | 'admins';
export type TeacherTab = 'results' | 'rooms' | 'questions';
export type ToastType = 'info' | 'success' | 'warning' | 'error';

export interface ToastMessage {
  msg: string;
  type: ToastType;
}

export interface ExamSession {
  id?: string;
  studentUid: string;
  studentEmail?: string;
  studentName?: string;
  studentRollNo?: string;
  studentClass?: string;
  testId: string;
  sessionId: string;
  deviceInfo?: string;
  active: boolean;
  startedAt: number;
  expiresAt: number;
  updatedAt: number;
}

export interface ClassProgramItem {
  id: string;
  name: string;
  active: boolean;
}
