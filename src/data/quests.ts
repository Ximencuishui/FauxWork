import type { QuestDef } from '../core/types';

export const DAILY_QUESTS: readonly QuestDef[] = [
  { id: 'q-hello', title: '认识一位新搭子', detail: '和今天推荐的人说一句具体的开场白', exp: 15, icon: '👋' },
  { id: 'q-focus', title: '专注工作 90 分钟', detail: '把手机放远一点，做完一件事再抬头', exp: 20, icon: '⏱️' },
  { id: 'q-desk', title: '给工位拍一张照', detail: '记录今天这个属于你的角落', exp: 10, icon: '📷' },
  { id: 'q-share', title: '邀请一位搭子来坐坐', detail: '发出一个明确的时间邀请', exp: 15, icon: '🪑' },
  { id: 'q-win', title: '写下今天的一个小胜利', detail: '再小也算，写进今日战报', exp: 10, icon: '✨' },
  { id: 'q-tidy', title: '离开前整理桌面', detail: '给明天的自己留一个好位置', exp: 10, icon: '🧹' },
];

export function getQuestById(id: string): QuestDef | undefined {
  return DAILY_QUESTS.find((quest) => quest.id === id);
}
