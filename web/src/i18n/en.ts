export type Messages = {
  loading: string;
  brand: string;
  language: string;
  languageEnglish: string;
  languageBurmese: string;
  appTitle: string;
  appSubtitle: string;
  displayName: string;
  email: string;
  password: string;
  pleaseWait: string;
  createAccount: string;
  signIn: string;
  alreadyHaveAccount: string;
  needAccount: string;
  accountCreated: string;
  readingSessions: string;
  signOut: string;
  yourProfile: string;
  profileAvatarAlt: string;
  yourName: string;
  saveProfile: string;
  uploadAvatar: string;
  uploadImageOnly: string;
  createSession: string;
  bookTitle: string;
  author: string;
  totalChapters: string;
  create: string;
  allSessions: string;
  open: string;
  join: string;
  noSessionsYet: string;
  couldNotLoadSessions: string;
  couldNotCreateSession: string;
  session: string;
  back: string;
  loadingSession: string;
  couldNotLoadSession: string;
  joinSessionHint: string;
  joinSession: string;
  yourProgress: string;
  chapterReached: string;
  saveProgress: string;
  progressMustBeBetween: (max: number) => string;
  groupProgress: string;
  you: string;
  chapterXofY: (chapter: number, total: number) => string;
  memberChapterProgress: (label: string, chapter: number, total: number) => string;
  chaptersCount: (count: number) => string;
  authorAndChapters: (author: string, count: number) => string;
  discussion: string;
  writeComment: string;
  postComment: string;
  noCommentsYet: string;
};

export const en: Messages = {
  loading: 'Loading...',
  brand: 'Books & Friends',
  language: 'Language',
  languageEnglish: 'English',
  languageBurmese: 'Burmese',
  appTitle: 'Read together, chapter by chapter.',
  appSubtitle: 'Simple social reading groups with progress and discussion.',
  displayName: 'Display name',
  email: 'Email',
  password: 'Password',
  pleaseWait: 'Please wait...',
  createAccount: 'Create account',
  signIn: 'Sign in',
  alreadyHaveAccount: 'Already have an account? Sign in',
  needAccount: 'Need an account? Sign up',
  accountCreated: 'Account created. Check your email if confirmation is enabled.',
  readingSessions: 'Reading Sessions',
  signOut: 'Sign out',
  yourProfile: 'Your profile',
  profileAvatarAlt: 'Profile avatar',
  yourName: 'Your name',
  saveProfile: 'Save profile',
  uploadAvatar: 'Upload avatar',
  uploadImageOnly: 'Please upload an image file.',
  createSession: 'Create session',
  bookTitle: 'Book title',
  author: 'Author',
  totalChapters: 'Total chapters',
  create: 'Create',
  allSessions: 'All sessions',
  open: 'Open',
  join: 'Join',
  noSessionsYet: 'No sessions yet. Create the first one.',
  couldNotLoadSessions: 'Could not load sessions.',
  couldNotCreateSession: 'Could not create session.',
  session: 'Session',
  back: 'Back',
  loadingSession: 'Loading session...',
  couldNotLoadSession: 'Could not load session.',
  joinSessionHint: 'Join this session to track progress and join discussion.',
  joinSession: 'Join session',
  yourProgress: 'Your progress',
  chapterReached: 'Chapter reached',
  saveProgress: 'Save progress',
  progressMustBeBetween: (max: number) => `Progress must be between 0 and ${max}`,
  groupProgress: 'Group progress',
  you: 'You',
  chapterXofY: (chapter: number, total: number) => `Chapter ${chapter} / ${total}`,
  memberChapterProgress: (label: string, chapter: number, total: number) => `${label}: Chapter ${chapter} / ${total}`,
  chaptersCount: (count: number) => `${count} chapters`,
  authorAndChapters: (author: string, count: number) => `${author} - ${count} chapters`,
  discussion: 'Discussion',
  writeComment: 'Write a comment...',
  postComment: 'Post comment',
  noCommentsYet: 'No comments yet.',
};
