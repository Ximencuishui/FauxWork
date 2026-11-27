import type { WorkplaceEvent } from '../core/types';

export const WORKPLACE_EVENTS: readonly WorkplaceEvent[] = [
  {
    id: 'elevator-stranger',
    title: '电梯里的陌生同行',
    description: '电梯里只有两个人，对方手里也拿着电脑。楼层数字一格一格往上跳。',
    illustration: 'illustration.elevator',
    choices: [
      { id: 'a', label: '点头说“早，你也在这层？”', exp: 15, feedback: '一次自然的招呼，就是搭子的开始。' },
      { id: 'b', label: '低头假装回消息', exp: 8, feedback: '今天先攒点能量，明天再开口也可以。' },
    ],
  },
  {
    id: 'empty-chair',
    title: '工位旁多了一把空椅子',
    description: '房东今天搬来一把椅子，说“谁来坐都行”。你看着它，有点想有人坐下。',
    illustration: 'illustration.desk',
    choices: [
      { id: 'a', label: '邀请对面的人过来坐', exp: 16, feedback: '你把一把椅子变成了入口。' },
      { id: 'b', label: '先放着自己的包', exp: 8, feedback: '慢慢来，熟悉场地也是进度。' },
    ],
  },
  {
    id: 'group-mention',
    title: '群里有人 @所有人',
    description: '“周末要不要一起整理共享区？”消息发出三分钟，还没有人回复。',
    illustration: 'illustration.chat',
    choices: [
      { id: 'a', label: '先回一句“我可以”', exp: 18, feedback: '第一个回应的人，往往会带动全场。' },
      { id: 'b', label: '看看别人怎么说', exp: 10, feedback: '观察也是一种参与方式。' },
    ],
  },
  {
    id: 'coffee-buy-one',
    title: '楼下咖啡买一送一',
    description: '店员问你要不要两张券，吧台外正好坐着几个熟面孔。',
    illustration: 'illustration.coffee',
    choices: [
      { id: 'a', label: '多要一张，问隔壁要不要', exp: 15, feedback: '一杯咖啡的成本，换一次真实的连接。' },
      { id: 'b', label: '自己留着慢慢喝', exp: 8, feedback: '照顾好自己，也是上班的一部分。' },
    ],
  },
  {
    id: 'scope-change',
    title: '客户临时改了需求',
    description: '消息很长，最后一句是“这个应该很快吧”。你盯着屏幕深呼吸。',
    illustration: 'illustration.laptop',
    choices: [
      { id: 'a', label: '先确认边界再动手', exp: 18, feedback: '把模糊变清楚，是今天最专业的一件事。' },
      { id: 'b', label: '先做出来再说', exp: 10, feedback: '行动力在线，记得回头补上边界。' },
    ],
  },
  {
    id: 'lunch-25',
    title: '午休只剩 25 分钟',
    description: '外卖到了，手机也弹出“要不要一起吃饭”的邀请。',
    illustration: 'illustration.lunch',
    choices: [
      { id: 'a', label: '趴桌小睡一会儿', exp: 12, feedback: '会休息的人，下午更稳。' },
      { id: 'b', label: '端着饭去拼桌', exp: 16, feedback: '25 分钟，足够认识一个人。' },
    ],
  },
  {
    id: 'praise-mail',
    title: '收到一封夸奖邮件',
    description: '对方认真写了三行，说上周的整理帮了大忙。',
    illustration: 'illustration.mail',
    choices: [
      { id: 'a', label: '认真回一封感谢', exp: 14, feedback: '被看见之后，再看见别人。' },
      { id: 'b', label: '截图存进“ today ”文件夹', exp: 10, feedback: '把好消息留着，低谷时拿出来看。' },
    ],
  },
  {
    id: 'printer-jam',
    title: '共享打印机卡纸了',
    description: '屏幕上闪着红灯，后面排了两个人，谁都在看谁。',
    illustration: 'illustration.printer',
    choices: [
      { id: 'a', label: '卷起袖子自己修', exp: 16, feedback: '今天你就是办公室的隐藏英雄。' },
      { id: 'b', label: '喊大家一起看看', exp: 12, feedback: '求助不是示弱，是协作的起点。' },
    ],
  },
  {
    id: 'rainy-office',
    title: '下班时雨突然下大',
    description: '你多带了一把伞，门口有人在等雨停。',
    illustration: 'illustration.rain',
    choices: [
      { id: 'a', label: '再留十分钟整理桌面', exp: 12, feedback: '干净的桌面，是给明天的自己留的位置。' },
      { id: 'b', label: '把伞借给刚认识的人', exp: 18, feedback: '明天你会收到一句“上次谢谢”。' },
    ],
  },
  {
    id: 'weekly-report',
    title: '周报不知道写什么',
    description: '光标闪了五分钟，你觉得自己这周好像什么都没做。',
    illustration: 'illustration.notes',
    choices: [
      { id: 'a', label: '写下三个很小的进展', exp: 16, feedback: '写下来之后，你会发现自己走了很远。' },
      { id: 'b', label: '套模板先交了', exp: 8, feedback: '先交差也是完成，明天补上属于你的版本。' },
    ],
  },
  {
    id: 'which-company',
    title: '有人问你在哪家公司',
    description: '闲聊时对方顺口一问，你停顿了半秒。',
    illustration: 'illustration.desk',
    choices: [
      { id: 'a', label: '“自由职业，最近在做项目”', exp: 14, feedback: '说得自然，身份就不必藏着。' },
      { id: 'b', label: '含糊地笑一下', exp: 8, feedback: '不必解释，节奏由你自己定。' },
    ],
  },
  {
    id: 'first-hello',
    title: '新搭子发来第一句“在吗”',
    description: '头像很新，简介只有一行字。对话框里光标在闪。',
    illustration: 'illustration.chat',
    choices: [
      { id: 'a', label: '直接约明天上午', exp: 18, feedback: '清晰邀请，比十句寒暄更有用。' },
      { id: 'b', label: '先问问对方近况', exp: 12, feedback: '慢一点，也能把关系铺稳。' },
    ],
  },
];

export function getEventById(id: string): WorkplaceEvent | undefined {
  return WORKPLACE_EVENTS.find((event) => event.id === id);
}
