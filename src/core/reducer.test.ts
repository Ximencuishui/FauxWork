import { describe, expect, it } from 'vitest';
import { WORKPLACE_EVENTS } from '../data/events';
import { selectExpToday, selectRecommendedBuddies, selectTodayEvent, selectTotalExp } from './model';
import { CHECK_IN_EXP, INVITE_EXP, createInitialState, reduce } from './reducer';
import { shiftDate } from './date';
import type { GameState } from './types';

const DAY = '2026-11-27';
const event = WORKPLACE_EVENTS[0];

function checkedInState(): GameState {
  const initial = createInitialState(DAY);
  return reduce(initial, { type: 'CHECK_IN', now: `${DAY}T09:00:00.000Z`, eventId: event.id });
}

describe('签到与连续天数', () => {
  it('打卡发放基础经验且同一天不可重复打卡', () => {
    const first = checkedInState();
    expect(selectTotalExp(first)).toBe(CHECK_IN_EXP);
    expect(first.streak).toBe(1);
    expect(first.checkIns).toHaveLength(1);

    const again = reduce(first, { type: 'CHECK_IN', now: `${DAY}T10:00:00.000Z`, eventId: event.id });
    expect(again).toBe(first);
  });

  it('连续日期累加 streak，断签后重置为 1', () => {
    const nextDay = shiftDate(DAY, 1);
    const rolled = reduce(checkedInState(), { type: 'SET_DATE', date: nextDay });
    const consecutive = reduce(rolled, {
      type: 'CHECK_IN',
      now: `${nextDay}T09:00:00.000Z`,
      eventId: event.id,
    });
    expect(consecutive.streak).toBe(2);

    const skipped = reduce(checkedInState(), { type: 'SET_DATE', date: shiftDate(DAY, 3) });
    const afterGap = reduce(skipped, {
      type: 'CHECK_IN',
      now: `${shiftDate(DAY, 3)}T09:00:00.000Z`,
      eventId: event.id,
    });
    expect(afterGap.streak).toBe(1);
  });
});

describe('随机事件与经验账本', () => {
  it('未打卡不能回答事件，回答后经验只记一次', () => {
    const initial = createInitialState(DAY);
    const beforeCheckIn = reduce(initial, {
      type: 'ANSWER_EVENT',
      date: DAY,
      eventId: event.id,
      choiceId: event.choices[0].id,
    });
    expect(beforeCheckIn).toBe(initial);

    const answered = reduce(checkedInState(), {
      type: 'ANSWER_EVENT',
      date: DAY,
      eventId: event.id,
      choiceId: event.choices[0].id,
    });
    expect(selectTotalExp(answered)).toBe(CHECK_IN_EXP + event.choices[0].exp);
    expect(
      reduce(answered, { type: 'ANSWER_EVENT', date: DAY, eventId: event.id, choiceId: event.choices[1].id }),
    ).toBe(answered);
  });

  it('同一天的事件与推荐结果是确定性的', () => {
    expect(selectTodayEvent(createInitialState(DAY)).id).toBe(selectTodayEvent(createInitialState(DAY)).id);
    const buddies = selectRecommendedBuddies(createInitialState(DAY));
    expect(buddies).toHaveLength(3);
    expect(new Set(buddies.map((buddy) => buddy.id)).size).toBe(3);
  });
});

describe('副本任务与组队邀请', () => {
  it('勾选任务增加经验，取消勾选撤回经验', () => {
    const base = checkedInState();
    const done = reduce(base, { type: 'TOGGLE_QUEST', date: DAY, questId: 'q-focus' });
    expect(selectExpToday(done)).toBe(CHECK_IN_EXP + 20);
    expect(done.completedQuests).toContain('q-focus');

    const undone = reduce(done, { type: 'TOGGLE_QUEST', date: DAY, questId: 'q-focus' });
    expect(selectExpToday(undone)).toBe(CHECK_IN_EXP);
    expect(undone.completedQuests).not.toContain('q-focus');
  });

  it('每日最多邀请 3 位搭子且不能重复邀请', () => {
    let state = checkedInState();
    for (const buddyId of ['b-01', 'b-02', 'b-03']) {
      state = reduce(state, { type: 'INVITE_BUDDY', date: DAY, buddyId });
    }
    expect(selectExpToday(state)).toBe(CHECK_IN_EXP + INVITE_EXP * 3);
    expect(state.earnedBadges).toContain('badge.best-landlord');
    expect(state.earnedBadges).toContain('badge.buddy-newbie');

    const extra = reduce(state, { type: 'INVITE_BUDDY', date: DAY, buddyId: 'b-04' });
    expect(extra).toBe(state);
    expect(reduce(state, { type: 'INVITE_BUDDY', date: DAY, buddyId: 'b-01' })).toBe(state);
  });
});

describe('跨日与重置', () => {
  it('跨日清空当日任务与邀请，但保留累计经验', () => {
    let state = checkedInState();
    state = reduce(state, { type: 'TOGGLE_QUEST', date: DAY, questId: 'q-hello' });
    state = reduce(state, { type: 'INVITE_BUDDY', date: DAY, buddyId: 'b-01' });
    const nextDay = reduce(state, { type: 'SET_DATE', date: shiftDate(DAY, 1) });

    expect(nextDay.completedQuests).toEqual([]);
    expect(nextDay.invitedBuddies).toEqual([]);
    expect(selectTotalExp(nextDay)).toBe(selectTotalExp(state));
    expect(selectExpToday(nextDay)).toBe(0);
  });

  it('重置动作回到初始状态', () => {
    const reset = reduce(checkedInState(), { type: 'RESET', date: DAY });
    expect(reset).toEqual(createInitialState(DAY));
  });
});
