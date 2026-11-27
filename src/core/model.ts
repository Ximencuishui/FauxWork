import { BADGES } from '../data/badges';
import { DAILY_QUESTS } from '../data/quests';
import { WORKPLACE_EVENTS } from '../data/events';
import { MOCK_BUDDIES } from '../data/buddies';
import { pickBySeed, shuffleBySeed } from './random';
import { createInitialState, reduce } from './reducer';
import { loadState, saveState } from './storage';
import { dateKey } from './date';
import type { BadgeDef, BuddyProfile, CheckInRecord, GameAction, GameState, QuestDef, WorkplaceEvent } from './types';

type Listener = (state: GameState) => void;

export class GameModel {
  private state: GameState;
  private listeners = new Set<Listener>();

  constructor(initial?: GameState) {
    this.state = initial ?? loadState() ?? createInitialState(dateKey());
  }

  getState(): GameState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  dispatch(action: GameAction): void {
    const next = reduce(this.state, action);
    if (next === this.state) return;
    this.state = next;
    saveState(next);
    this.listeners.forEach((listener) => listener(next));
  }

  syncDate(): void {
    this.dispatch({ type: 'SET_DATE', date: dateKey() });
  }
}

export interface QuestView extends QuestDef {
  done: boolean;
}

export interface BuddyView extends BuddyProfile {
  invited: boolean;
}

export interface BadgeView extends BadgeDef {
  unlocked: boolean;
}

export interface DailyReport {
  date: string;
  expToday: number;
  totalExp: number;
  level: number;
  levelProgress: number;
  questsDone: number;
  questsTotal: number;
  streak: number;
  checkInTime: string | null;
  eventFeedback: string | null;
  invites: number;
  badges: BadgeView[];
  wouldOpenDaily: boolean | null;
}

export const selectTotalExp = (state: GameState): number =>
  state.expLedger.reduce((sum, entry) => sum + entry.amount, 0);

export const selectExpToday = (state: GameState): number =>
  state.expLedger.filter((entry) => entry.date === state.logicalDate).reduce((sum, entry) => sum + entry.amount, 0);

export const selectLevel = (state: GameState): number => Math.floor(selectTotalExp(state) / 100) + 1;

export const selectLevelProgress = (state: GameState): number => selectTotalExp(state) % 100;

export const selectTodayEvent = (state: GameState): WorkplaceEvent =>
  pickBySeed(WORKPLACE_EVENTS, state.logicalDate, 'event');

export const selectTodayCheckIn = (state: GameState): CheckInRecord | undefined =>
  state.checkIns.find((record) => record.date === state.logicalDate);

export const selectTodayQuests = (state: GameState): QuestView[] =>
  DAILY_QUESTS.map((quest) => ({ ...quest, done: state.completedQuests.includes(quest.id) }));

export const selectRecommendedBuddies = (state: GameState): BuddyView[] =>
  shuffleBySeed(MOCK_BUDDIES, state.logicalDate, 'buddies')
    .slice(0, 3)
    .map((buddy) => ({ ...buddy, invited: state.invitedBuddies.includes(buddy.id) }));

export const selectBadges = (state: GameState): BadgeView[] =>
  BADGES.map((badge) => ({ ...badge, unlocked: state.earnedBadges.includes(badge.id) }));

export function selectReport(state: GameState): DailyReport {
  const event = selectTodayEvent(state);
  const choiceId = state.eventAnswers[state.logicalDate];
  const choice = event.choices.find((item) => item.id === choiceId);
  const checkIn = selectTodayCheckIn(state);
  const totalExp = selectTotalExp(state);
  return {
    date: state.logicalDate,
    expToday: selectExpToday(state),
    totalExp,
    level: Math.floor(totalExp / 100) + 1,
    levelProgress: totalExp % 100,
    questsDone: state.completedQuests.length,
    questsTotal: DAILY_QUESTS.length,
    streak: state.streak,
    checkInTime: checkIn ? new Date(checkIn.checkedInAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : null,
    eventFeedback: choice ? choice.feedback : null,
    invites: state.invitedBuddies.length,
    badges: selectBadges(state),
    wouldOpenDaily: state.feedback.wouldOpenDaily,
  };
}
