export type DeckKey = 'all' | 'food' | 'tech' | 'world' | 'reading' | 'custom';
export type GameMode = 'pvp' | 'cpu' | 'online';

export interface QuestionItem {
  id: string;
  deck: string;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  correct: number;
  rationale: string;
  source?: 'local' | 'drive' | 'url';
  rowNumber?: number;
  createdBy?: string;
  createdAt?: string;
}

export interface MatchReviewItem {
  prompt: string;
  correctText: string;
  chosenText: string;
  rationale: string;
  who: string;
  ok: boolean;
}

export interface PlayerSession {
  personalId: string;
  playerName: string;
  loggedInAt: string;
  syncMode: 'drive' | 'local';
  loggedToSheet: boolean;
}

export interface LoginLogRecord {
  rowNumber: number;
  timestamp: string;
  personalId: string;
  playerName: string;
  mode: string;
  googleAccount: string;
  eventType: string;
  p1Score: string;
  p2Score: string;
  accuracy: string;
  result: string;
}

export interface DriveSpreadsheetInfo {
  id: string;
  name: string;
  url: string;
  loginSheetId: number | null;
  loginSheetTitle: string;
  questionsSheetId: number | null;
  questionsSheetTitle: string;
}

export interface LifetimeStats {
  matches: number;
  p1Wins: number;
  p2Wins: number;
  bestCombo: number;
}

export interface PersonalMatchEntry {
  id: string;
  timestamp: string;
  mode: string;
  deck: string;
  p1Score: number;
  p2Score: number;
  accuracy: number;
  result: 'MENANG' | 'KALAH' | 'SERI';
  syncedToDrive: boolean;
}

export interface PersonalDashboardRecord {
  personalId: string;
  playerName: string;
  totalLogins: number;
  lastLoginAt: string;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  bestScore: number;
  bestCombo: number;
  totalAccuracySum: number;
  history: PersonalMatchEntry[];
}

export interface ConfirmDialogRequest {
  title: string;
  description: string;
  confirmLabel: string;
  tone?: 'primary' | 'danger' | 'secondary';
  onConfirm: () => Promise<void> | void;
}

