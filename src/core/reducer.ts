import { dayDistance } from './date';
import type { ExpEntry, GameAction, GameState } from './types';
import { evaluateBadges } from '../data/badges';
import { getBuddyById } from '../data/buddies';
import { getEventById } from '../data/events';
import { getQuestById } from '../data/quests';

export const CHECK_IN_EXP = 20;
export const INVITE_EXP = 30;
export const MAX_DAILY_INVITES = 3;

export function createInitialState(date: string): GameState {
  return {
    version: 1,
    logicalDate: date,
    expLedger: [],
    checkIns: [],
    eventAnswers: {},
    completedQuests: [],
    invitedBuddies: [],
    earnedBadges: [],
    streak: 0,
    lastCheckInDate: null,
    feedback: { wouldOpenDaily: null, note: '', recommendCount: null },
  };
}

function addExp(state: GameState, entry: ExpEntry): GameState {
  if (state.expLedger.some((item) => item.id === entry.id)) return state;
  return { ...state, expLedger: [...state.expLedger, entry] };
}

function removeExp(state: GameState, id: string): GameState {
  return { ...state, expLedger: state.expLedger.filter((item) => item.id !== id) };
}

function withBadges(state: GameState): GameState {
  const merged = Array.from(new Set([...state.earnedBadges, ...evaluateBadges(state)]));
  return merged.length === state.earnedBadges.length ? state : { ...state, earnedBadges: merged };
}

export function reduce(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'SET_DATE': {
      if (action.date === state.logicalDate || dayDistance(state.logicalDate, action.date) < 0) return state;
      const eventAnswers = Object.fromEntries(
        Object.entries(state.eventAnswers).filter(([key]) => dayDistance(key, action.date) <= 7),
      );
      return {
        ...state,
        logicalDate: action.date,
        completedQuests: [],
        invitedBuddies: [],
        feedback: { wouldOpenDaily: null, note: '', recommendCount: null },
        eventAnswers,
        checkIns: state.checkIns.slice(-60),
      };
    }

    case 'CHECK_IN': {
      if (state.checkIns.some((record) => record.date === state.logicalDate)) return state;
      if (!getEventById(action.eventId)) return state;
      const isConsecutive =
        state.lastCheckInDate !== null && dayDistance(state.lastCheckInDate, state.logicalDate) === 1;
      const streak = isConsecutive ? state.streak + 1 : 1;
      let next: GameState = {
        ...state,
        streak,
        lastCheckInDate: state.logicalDate,
        checkIns: [
          ...state.checkIns,
          {
            date: state.logicalDate,
            checkedInAt: action.now,
            expEarned: CHECK_IN_EXP,
            eventId: action.eventId,
            choiceId: null,
          },
        ],
      };
      next = addExp(next, {
        id: `checkin:${state.logicalDate}`,
        amount: CHECK_IN_EXP,
        reason: '上班打卡',
        date: state.logicalDate,
      });
      return withBadges(next);
    }

    case 'ANSWER_EVENT': {
      if (action.date !== state.logicalDate || state.eventAnswers[action.date]) return state;
      const event = getEventById(action.eventId);
      const choice = event?.choices.find((item) => item.id === action.choiceId);
      if (
        !event ||
        !choice ||
        !state.checkIns.some((record) => record.date === action.date && record.eventId === event.id)
      ) {
        return state;
      }
      let next: GameState = {
        ...state,
        eventAnswers: { ...state.eventAnswers, [action.date]: choice.id },
        checkIns: state.checkIns.map((record) =>
          record.date === action.date ? { ...record, choiceId: choice.id } : record,
        ),
      };
      next = addExp(next, {
        id: `event:${action.date}`,
        amount: choice.exp,
        reason: `职场事件 · ${event.title}`,
        date: action.date,
      });
      return withBadges(next);
    }

    case 'TOGGLE_QUEST': {
      if (action.date !== state.logicalDate) return state;
      const quest = getQuestById(action.questId);
      if (!quest || !state.checkIns.some((record) => record.date === action.date)) return state;
      const done = state.completedQuests.includes(quest.id);
      const entryId = `quest:${action.date}:${quest.id}`;
      let next: GameState = {
        ...state,
        completedQuests: done
          ? state.completedQuests.filter((id) => id !== quest.id)
          : [...state.completedQuests, quest.id],
      };
      next = done
        ? removeExp(next, entryId)
        : addExp(next, { id: entryId, amount: quest.exp, reason: `副本任务 · ${quest.title}`, date: action.date });
      return withBadges(next);
    }

    case 'INVITE_BUDDY': {
      if (action.date !== state.logicalDate || !getBuddyById(action.buddyId)) return state;
      if (!state.checkIns.some((record) => record.date === action.date)) return state;
      if (state.invitedBuddies.length >= MAX_DAILY_INVITES || state.invitedBuddies.includes(action.buddyId)) {
        return state;
      }
      let next: GameState = {
        ...state,
        invitedBuddies: [...state.invitedBuddies, action.buddyId],
      };
      next = addExp(next, {
        id: `buddy:${action.date}:${action.buddyId}`,
        amount: INVITE_EXP,
        reason: '组队邀请',
        date: action.date,
      });
      return withBadges(next);
    }

    case 'SET_FEEDBACK': {
      return {
        ...state,
        feedback: { ...state.feedback, wouldOpenDaily: action.wouldOpenDaily, note: action.note },
      };
    }

    case 'SET_RECOMMEND_FEEDBACK': {
      return { ...state, feedback: { ...state.feedback, recommendCount: action.value } };
    }

    case 'RESET':
      return createInitialState(action.date);

    default:
      return state;
  }
}
