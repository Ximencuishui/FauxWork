import type { BadgeDef, GameState } from '../core/types';

export const BADGES: readonly BadgeDef[] = [
  { id: 'badge.first-checkin', name: '首次打卡', description: '完成第一次上班打卡', icon: '🏅', hint: '打卡一次即可解锁' },
  { id: 'badge.full-attendance', name: '全勤打工人', description: '连续签到 7 天', icon: '📆', hint: '连续签到 7 天' },
  { id: 'badge.best-landlord', name: '最佳房东', description: '一天内邀请 3 位搭子', icon: '🪑', hint: '单日邀请 3 位搭子' },
  { id: 'badge.city-explorer', name: '城市探索者', description: '累计打卡 10 天', icon: '🧭', hint: '累计打卡 10 天' },
  { id: 'badge.buddy-newbie', name: '搭子新手', description: '发出第一次组队邀请', icon: '🤝', hint: '邀请 1 位搭子' },
];

type BadgeRule = (state: GameState) => boolean;

export const BADGE_RULES: Record<string, BadgeRule> = {
  'badge.first-checkin': (state) => state.checkIns.length >= 1,
  'badge.full-attendance': (state) => state.streak >= 7,
  'badge.best-landlord': (state) => state.invitedBuddies.length >= 3,
  'badge.city-explorer': (state) => state.checkIns.length >= 10,
  'badge.buddy-newbie': (state) => state.invitedBuddies.length >= 1,
};

export function evaluateBadges(state: GameState): string[] {
  return BADGES.filter((badge) => BADGE_RULES[badge.id]?.(state)).map((badge) => badge.id);
}
