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
    printScorecard: 'Print Scorecard',
    results: 'Results',
    testRooms: 'Test Rooms',
    questionBank: 'Question Bank',
    answerReview: 'Answer Review',
    analytics: 'Results Analytics'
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
    results: 'نتائج',
    testRooms: 'ٹیسٹ رومز',
    questionBank: 'سوالات بینک',
    answerReview: 'جوابات کا جائزہ',
    analytics: 'نتائج کا تجزیہ'
  }
} as const;

export function getUiText(lang: UiLang) {
  return DICTIONARY[lang];
}
