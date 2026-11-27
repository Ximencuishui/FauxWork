export type AssetKind = 'illustration' | 'badge' | 'avatar' | 'background' | 'sfx';

export interface AssetEntry {
  key: string;
  file: string;
  kind: AssetKind;
  note: string;
}

/**
 * 正式素材注册表：key 为玩法层稳定引用键，file 为 public/assets 下的文件名。
 * 当前 OhMyGame 素材生成通道受限，尚未产出的条目不填入 GENERATED，
 * 表现层会退化为原型占位视觉，并在 README 中明确标注缺口。
 */
export const ASSET_MANIFEST: readonly AssetEntry[] = [
  { key: 'illustration.elevator', file: 'illustrations/elevator.png', kind: 'illustration', note: '电梯里的陌生同行' },
  { key: 'illustration.desk', file: 'illustrations/desk.png', kind: 'illustration', note: '共享工位与空椅子' },
  { key: 'illustration.chat', file: 'illustrations/chat.png', kind: 'illustration', note: '搭子消息' },
  { key: 'illustration.coffee', file: 'illustrations/coffee.png', kind: 'illustration', note: '咖啡买一送一' },
  { key: 'illustration.laptop', file: 'illustrations/laptop.png', kind: 'illustration', note: '临时改需求' },
  { key: 'illustration.lunch', file: 'illustrations/lunch.png', kind: 'illustration', note: '午休拼桌' },
  { key: 'illustration.mail', file: 'illustrations/mail.png', kind: 'illustration', note: '夸奖邮件' },
  { key: 'illustration.printer', file: 'illustrations/printer.png', kind: 'illustration', note: '打印机卡纸' },
  { key: 'illustration.rain', file: 'illustrations/rain.png', kind: 'illustration', note: '下班雨' },
  { key: 'illustration.notes', file: 'illustrations/notes.png', kind: 'illustration', note: '周报' },
  { key: 'badge.first-checkin', file: 'badges/first-checkin.svg', kind: 'badge', note: '首次打卡' },
  { key: 'badge.full-attendance', file: 'badges/full-attendance.svg', kind: 'badge', note: '全勤打工人' },
  { key: 'badge.best-landlord', file: 'badges/best-landlord.svg', kind: 'badge', note: '最佳房东' },
  { key: 'badge.city-explorer', file: 'badges/city-explorer.svg', kind: 'badge', note: '城市探索者' },
  { key: 'badge.buddy-newbie', file: 'badges/buddy-newbie.svg', kind: 'badge', note: '搭子新手' },
  { key: 'background.report-a', file: 'backgrounds/report-a.png', kind: 'background', note: '战报背景 A' },
  { key: 'background.report-b', file: 'backgrounds/report-b.png', kind: 'background', note: '战报背景 B' },
  { key: 'sfx.checkin', file: 'audio/checkin.wav', kind: 'sfx', note: '打卡成功' },
  { key: 'sfx.badge', file: 'audio/badge.wav', kind: 'sfx', note: '获得徽章' },
  { key: 'sfx.team', file: 'audio/team.wav', kind: 'sfx', note: '组队成功' },
];

const GENERATED: Record<string, string> = {};

export function assetUrl(key: string): string | undefined {
  const file = GENERATED[key];
  return file ? `assets/${file}` : undefined;
}
