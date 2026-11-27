import type { BuddyProfile } from '../core/types';

export const MOCK_BUDDIES: readonly BuddyProfile[] = [
  { id: 'b-01', name: '林夏', role: '独立插画师', tags: ['插画', '上午效率'], distance: '1.2km', intro: '在做一套城市小漫画，想找个能一起安静画画的工位。', avatar: 'avatar.lin' },
  { id: 'b-02', name: '周野', role: '备考中的产品经理', tags: ['备考', '午休拼桌'], distance: '800m', intro: '每天上午刷题，下午看看机会。午饭想找人聊两句。', avatar: 'avatar.zhou' },
  { id: 'b-03', name: '阿澈', role: '小型工作室主理人', tags: ['共享工位', '可提供工位'], distance: '2.4km', intro: '工作室有两张空椅子，欢迎路过的人来坐坐。', avatar: 'avatar.che' },
  { id: 'b-04', name: '顾宁', role: '自由撰稿人', tags: ['写作', '周报搭子'], distance: '1.6km', intro: '正在写一组关于城市的故事，需要一个互相催稿的人。', avatar: 'avatar.gu' },
  { id: 'b-05', name: '小满', role: '过渡期青年', tags: ['找工位', '新人友好'], distance: '600m', intro: '刚开始尝试自由职业，想先体验一下上班的节奏。', avatar: 'avatar.man' },
  { id: 'b-06', name: '陈默', role: '前端开发者', tags: ['远程', '桌游'], distance: '3.1km', intro: '工作日远程，午休想找人下棋或者聊点新东西。', avatar: 'avatar.chen' },
  { id: 'b-07', name: '苏禾', role: '摄影师', tags: ['探店', '城市探索'], distance: '2.0km', intro: '周末拍照，工作日整理素材。想找人一起规划路线。', avatar: 'avatar.su' },
  { id: 'b-08', name: '许一', role: '个人公司老板', tags: ['可提供工位', '轻度互助'], distance: '1.9km', intro: '一个人开店，office 有点冷清，欢迎搭子来增加人气。', avatar: 'avatar.xu' },
];

export function getBuddyById(id: string): BuddyProfile | undefined {
  return MOCK_BUDDIES.find((buddy) => buddy.id === id);
}
