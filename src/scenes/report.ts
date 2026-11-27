import { selectReport } from '../core/model';
import type { AppContext } from '../ui/context';
import { element, escapeHtml, formatDateLabel } from '../ui/dom';

function reportText(report: ReturnType<typeof selectReport>): string {
  return [
    `假装上班 · ${report.date} 今日战报`,
    `今日经验 +${report.expToday} · 总经验 ${report.totalExp} · Lv.${report.level}`,
    `打卡 ${report.checkInTime ?? '未打卡'} · 副本 ${report.questsDone}/${report.questsTotal} · 连续 ${report.streak} 天 · 组队 ${report.invites} 位`,
    report.eventFeedback ?? '',
    `已解锁徽章 ${report.badges.filter((badge) => badge.unlocked).length} 枚`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function renderReport(ctx: AppContext): HTMLElement {
  const state = ctx.model.getState();
  const report = selectReport(state);
  const unlocked = report.badges.filter((badge) => badge.unlocked);

  const root = element('section', 'scene scene--report');
  root.innerHTML = `
    <header class="scene-head">
      <p class="eyebrow">原型 04 · 今日战报生成</p>
      <h1>今日战报</h1>
      <p class="scene-head__sub">${formatDateLabel(report.date)} · 可截图分享</p>
    </header>

    <article class="report-card" data-asset-key="background.report-a">
      <div class="report-card__head">
        <span class="report-card__level">Lv.${report.level}</span>
        <h2>+${report.expToday} <small>EXP</small></h2>
        <p>今日经验 · 累计 ${report.totalExp}</p>
        <div class="report-card__bar"><span style="width:${report.levelProgress}%"></span></div>
        <small>距离下一级还差 ${100 - report.levelProgress} EXP</small>
      </div>

      <div class="report-stats">
        <div class="report-stat"><strong>${report.checkInTime ?? '—'}</strong><span>打卡时间</span></div>
        <div class="report-stat"><strong>${report.questsDone}/${report.questsTotal}</strong><span>副本完成</span></div>
        <div class="report-stat"><strong>${report.streak} 天</strong><span>连续签到</span></div>
        <div class="report-stat"><strong>${report.invites} 位</strong><span>今日组队</span></div>
      </div>

      <div class="report-quote">
        <span class="report-quote__label">今日事件回响</span>
        <p>${escapeHtml(report.eventFeedback ?? '今天还没有触发职场事件，先去打卡吧。')}</p>
      </div>

      <div class="report-badges">
        <span class="report-quote__label">徽章墙 · ${unlocked.length} / ${report.badges.length}</span>
        <div class="badge-row">
          ${report.badges
            .map(
              (badge) => `<div class="badge ${badge.unlocked ? 'is-unlocked' : ''}" data-asset-key="${badge.id}" title="${escapeHtml(
                badge.unlocked ? badge.description : badge.hint,
              )}">
            <span class="badge__icon">${badge.unlocked ? badge.icon : '🔒'}</span>
            <small>${escapeHtml(badge.name)}</small>
          </div>`,
            )
            .join('')}
        </div>
      </div>
    </article>

    <div class="scene-actions">
      <button class="btn btn--primary btn--wide" data-action="share">复制战报文案</button>
      <p class="hint">也可以直接对上方战报截图分享。</p>
      <button class="btn btn--ghost btn--wide" data-action="reset">重置原型进度</button>
    </div>
  `;

  root.querySelector('[data-action="share"]')?.addEventListener('click', async () => {
    const text = reportText(report);
    try {
      await navigator.clipboard.writeText(text);
      ctx.toast('战报文案已复制');
    } catch {
      ctx.toast('复制失败，请直接截图分享', 'warn');
    }
  });

  root.querySelector('[data-action="reset"]')?.addEventListener('click', () => {
    const confirmBox = element('section', 'modal-card');
    confirmBox.innerHTML = `
      <h3>重置原型进度？</h3>
      <p class="modal-card__feedback">将清空本机的打卡、经验与徽章记录，方便重新体验完整流程。</p>
      <div class="modal-card__actions">
        <button class="btn btn--ghost" data-cancel>取消</button>
        <button class="btn btn--primary" data-confirm>确认重置</button>
      </div>
    `;
    confirmBox.querySelector('[data-cancel]')?.addEventListener('click', () => ctx.closeModal());
    confirmBox.querySelector('[data-confirm]')?.addEventListener('click', () => {
      ctx.model.dispatch({ type: 'RESET', date: state.logicalDate });
      ctx.closeModal();
      ctx.navigate('checkin');
      ctx.toast('进度已重置');
    });
    ctx.openModal(confirmBox);
  });

  return root;
}
