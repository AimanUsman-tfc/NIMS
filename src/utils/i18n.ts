export type UiLang = 'en' | 'ur';

export const UI_LANG_STORAGE_KEY = 'nims_ui_lang';

export function readSavedUiLang(): UiLang {
  try {
    const val = typeof window !== 'undefined' ? window.localStorage.getItem(UI_LANG_STORAGE_KEY) : null;
    return val === 'ur' ? 'ur' : 'en';
  } catch {
    return 'en';
  }
}

export function saveUiLang(lang: UiLang): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(UI_LANG_STORAGE_KEY, lang);
    }
  } catch {
    // Ignore storage errors
  }
}

const DICTIONARY = {
  en: {
    brand: 'NIMS Exam Portal',
    studentPortal: 'Student Portal',
    teacherPortal: 'Teacher Portal',
    adminConsole: 'Admin Console',
    studentsShort: 'Students',
    teacherShort: 'Teacher',
    signOut: 'Sign Out',
    teacherLogout: 'Teacher Logout',
    adminLogout: 'Admin Logout',
    printPaper: 'Print Paper',
    printScorecard: 'Print / Save Scorecard',
    viewCertificate: 'View Certificate',
    results: 'Results',
    testRooms: 'Test Rooms',
    questionBank: 'Question Bank',
    answerReview: 'Answer Review',
    analytics: 'Results Analytics',
    // Student active exam flow
    questionNavigator: 'Question Navigator',
    navCurrent: 'Current',
    navAnswered: 'Answered',
    navPending: 'Pending',
    quitAndSubmit: 'Quit & Submit',
    nextQuestion: 'Next Question',
    finishAndSubmit: 'Finish & Submit Exam',
    noBackNavNotice: 'Forward-only exam: once you move to the next question or time expires, you cannot go back.',
    // Crash recovery banner
    resumeTitle: 'Unfinished Exam Found',
    resumeBody: 'Your progress was auto-saved locally. You can resume right where you left off before time runs out.',
    resumeButton: 'Resume Exam',
    discardDraft: 'Discard',
    answeredLabel: 'Answered',
    timeLeftLabel: 'Time Left',
    // Student result scorecard
    scorecardHeader: 'NIMS Exam Portal · Official Result Scorecard',
    passedAssessment: 'PASSED ASSESSMENT',
    failedAssessment: 'FAILED ASSESSMENT',
    scoreLabel: 'Score',
    studentName: 'Student Name',
    rollNumber: 'Roll Number',
    testId: 'Test ID',
    subject: 'Subject',
    correctAnswers: 'Correct Answers',
    timeTaken: 'Time Taken',
    outcome: 'Outcome',
    pass: 'PASS',
    fail: 'FAIL',
    reviewDisabled: 'Detailed answer review is turned off by your instructor for this exam.',
    reviewBreakdown: 'Review Answer Breakdown',
    questionsWord: 'Questions',
    yourAnswer: 'Your Answer',
    correctAnswer: 'Correct Answer',
    returnToLobby: 'Return to Student Lobby',
    submissionNote: 'Submission Note',
    // Registration lobby quick hints
    lobbyJoinTitle: 'Enter Examination Room',
    joinExamBtn: 'Start Assessment'
  },
  ur: {
    brand: 'نمس ایگزام پورٹل',
    studentPortal: 'طلباء پورٹل',
    teacherPortal: 'اساتذہ پورٹل',
    adminConsole: 'ایڈمن کنسول',
    studentsShort: 'طلباء',
    teacherShort: 'اساتذہ',
    signOut: 'سائن آؤٹ',
    teacherLogout: 'ٹیچر لاگ آؤٹ',
    adminLogout: 'ایڈمن لاگ آؤٹ',
    printPaper: 'پرچہ پرنٹ کریں',
    printScorecard: 'رزلٹ پرنٹ کریں',
    viewCertificate: 'سرٹیفکیٹ دیکھیں',
    results: 'نتائج',
    testRooms: 'ٹیسٹ رومز',
    questionBank: 'سوالات بینک',
    answerReview: 'جوابات کا جائزہ',
    analytics: 'نتائج کا تجزیہ',
    // Student active exam flow
    questionNavigator: 'سوالات کی فہرست',
    navCurrent: 'موجودہ',
    navAnswered: 'حل شدہ',
    navPending: 'باقی',
    quitAndSubmit: 'ختم کریں اور جمع کروائیں',
    nextQuestion: 'اگلا سوال',
    finishAndSubmit: 'امتحان مکمل اور جمع کریں',
    noBackNavNotice: 'آگے بڑھنے کے بعد آپ پچھلے سوال پر واپس نہیں جا سکتے۔ وقت ختم ہونے پر بھی سوال لاک ہو جاتا ہے۔',
    // Crash recovery banner
    resumeTitle: 'ادھورا امتحان محفوظ ملا ہے',
    resumeBody: 'آپ کی پیش رفت خودکار طور پر محفوظ ہو چکی ہے۔ وقت ختم ہونے سے پہلے وہیں سے دوبارہ شروع کریں۔',
    resumeButton: 'امتحان دوبارہ شروع کریں',
    discardDraft: 'حذف کریں',
    answeredLabel: 'حل شدہ سوالات',
    timeLeftLabel: 'باقی وقت',
    // Student result scorecard
    scorecardHeader: 'نمس ایگزام پورٹل · سرکاری رزلٹ کارڈ',
    passedAssessment: 'کامیاب',
    failedAssessment: 'ناکام',
    scoreLabel: 'نمبر',
    studentName: 'طالب علم کا نام',
    rollNumber: 'رول نمبر',
    testId: 'ٹیسٹ آئی ڈی',
    subject: 'مضمون',
    correctAnswers: 'درست جوابات',
    timeTaken: 'لگایا گیا وقت',
    outcome: 'نتیجہ',
    pass: 'پاس',
    fail: 'فیل',
    reviewDisabled: 'اس امتحان کے لیے استاد نے جوابات کا جائزہ بند کیا ہوا ہے۔',
    reviewBreakdown: 'جوابات کی تفصیل دیکھیں',
    questionsWord: 'سوالات',
    yourAnswer: 'آپ کا جواب',
    correctAnswer: 'درست جواب',
    returnToLobby: 'طلباء لابی میں واپس جائیں',
    submissionNote: 'نوٹ',
    // Registration lobby quick hints
    lobbyJoinTitle: 'امتحانی کمرے میں داخل ہوں',
    joinExamBtn: 'امتحان شروع کریں'
  }
} as const;

export function getUiText(lang: UiLang) {
  return DICTIONARY[lang];
}
