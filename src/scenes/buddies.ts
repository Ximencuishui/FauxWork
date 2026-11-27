import { selectRecommendedBuddies, selectTodayCheckIn } from '../core/model';
import { INVITE_EXP, MAX_DAILY_INVITES } from '../core/reducer';
import type { AppContext } from '../ui/context';
import { element, escapeHtml } from '../ui/dom';

export function renderBuddies(ctx: AppContext): HTMLElement {
  const state = ctx.model.getState();
  const buddies = selectRecommendedBuddies(state);
  const checkedIn = Boolean(selectTodayCheckIn(state));
  const inviteCount = state.invitedBuddies.length;
  const opinion = state.feedback.recommendCount;

  const root = element('section', 'scene scene--buddies');
  root.innerHTML = `
    <header class="scene-head">
      <p class="eyebrow">原型 03 · 每日推荐搭子组队</p>
      <h1>今天的 3 位搭子</h1>
      <p class="scene-head__sub">每天只推 3 位 · 已邀请 ${inviteCount} / ${MAX_DAILY_INVITES} 位</p>
    </header>

    ${
      !checkedIn
        ? `<div class="gate">
             <div class="gate__icon" aria-hidden="true">🔒</div>
             <h2>先完成今日打卡</h2>
             <p>打卡后会生成今日推荐。</p>
             <button class="btn btn--primary" data-action="go-checkin">去打卡</button>
           </div>`
        : `<div class="buddy-list">
             ${buddies
               .map(
                 (buddy) => `<article class="buddy-card ${buddy.invited ? 'is-invited' : ''}" data-asset-key="${buddy.avatar}">
                   <div class="buddy-card__top">
                     <div class="avatar" aria-hidden="true">${escapeHtml(buddy.name.slice(0, 1))}</div>
                     <div class="buddy-card__identity">
                       <h2>${escapeHtml(buddy.name)}</h2>
                       <p>${escapeHtml(buddy.role)} · ${escapeHtml(buddy.distance)}</p>
                     </div>
                     ${buddy.invited ? '<span class="tag tag--success">已组队</span>' : ''}
                   </div>
                   <p class="buddy-card__intro">${escapeHtml(buddy.intro)}</p>
                   <div class="tag-row">${buddy.tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join('')}</div>
                   <button class="btn ${buddy.invited ? 'btn--soft' : 'btn--primary'} btn--wide" data-invite="${buddy.id}" ${
                     buddy.invited || inviteCount >= MAX_DAILY_INVITES ? 'disabled' : ''
                   }>
                     ${buddy.invited ? '邀请已发送' : `发送组队邀请 · +${INVITE_EXP} EXP`}
                   </button>
                 </article>`,
               )
               .join('')}
           </div>

           <div class="opinion-box">
             <p class="opinion-box__question">“每天只看 3 个”，对你来说是珍惜还是不够？</p>
             <div class="opinion-box__actions">
               <button class="btn btn--tiny ${opinion === 'enough' ? '' : 'btn--ghost'}" data-opinion="enough">刚好，珍惜</button>
               <button class="btn btn--tiny ${opinion === 'more' ? '' : 'btn--ghost'}" data-opinion="more">想看更多</button>
             </div>
             ${opinion ? `<p class="hint">已记录：${opinion === 'enough' ? '刚好，珍惜' : '想看更多'}</p>` : ''}
           </div>

           <p class="disclaimer">当前为 OhMyGame 原型模拟数据：不包含真实定位、站内聊天与用户资料。</p>`
    }
  `;

  root.querySelector('[data-action="go-checkin"]')?.addEventListener('click', () => ctx.navigate('checkin'));

  root.querySelectorAll<HTMLButtonElement>('[data-invite]').forEach((button) => {
    button.addEventListener('click', () => {
      ctx.model.dispatch({ type: 'INVITE_BUDDY', date: state.logicalDate, buddyId: button.dataset.invite ?? '' });
      ctx.toast(`组队邀请已发送 · +${INVITE_EXP} EXP`);
    });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-opinion]').forEach((button) => {
    button.addEventListener('click', () => {
      const value = button.dataset.opinion === 'more' ? 'more' : 'enough';
      ctx.model.dispatch({ type: 'SET_RECOMMEND_FEEDBACK', value });
      ctx.toast('反馈已记录');
    });
  });

  return root;
}
