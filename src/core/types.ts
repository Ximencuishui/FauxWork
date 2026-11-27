export type SceneId = 'checkin' | 'quests' | 'buddies' | 'report';

export interface EventChoice {
  id: string;
  label: string;
  exp: number;
  feedback: string;
}

export interface WorkplaceEvent {
  id: string;
  title: string;
  description: string;
  illustration: string;
  choices: [EventChoice, EventChoice];
}

export interface QuestDef {
  id: string;
  title: string;
  detail: string;
  exp: number;
  icon: string;
}

export interface BuddyProfile {
  id: string;
  name: string;
  role: string;
  tags: string[];
  distance: string;
  intro: string;
  avatar: string;
}

export interface BadgeDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  hint: string;
}

export interface ExpEntry {
  id: string;
  amount: number;
  reason: string;
  date: string;
}

export interface CheckInRecord {
  date: string;
  checkedInAt: string;
  expEarned: number;
  eventId: string;
  choiceId: string | null;
}

export interface DailyFeedback {
  wouldOpenDaily: boolean | null;
  note: string;
  recommendCount: 'enough' | 'more' | null;
}

export interface GameState {
  version: 1;
  logicalDate: string;
  expLedger: ExpEntry[];
  checkIns: CheckInRecord[];
  eventAnswers: Record<string, string>;
  completedQuests: string[];
  invitedBuddies: string[];
  earnedBadges: string[];
  streak: number;
  lastCheckInDate: string | null;
  feedback: DailyFeedback;
}

export type GameAction =
  | { type: 'SET_DATE'; date: string }
  | { type: 'CHECK_IN'; now: string; eventId: string }
  | { type: 'ANSWER_EVENT'; date: string; eventId: string; choiceId: string }
  | { type: 'TOGGLE_QUEST'; date: string; questId: string }
  | { type: 'INVITE_BUDDY'; date: string; buddyId: string }
  | { type: 'SET_FEEDBACK'; wouldOpenDaily: boolean; note: string }
  | { type: 'SET_RECOMMEND_FEEDBACK'; value: 'enough' | 'more' }
  | { type: 'RESET'; date: string };
