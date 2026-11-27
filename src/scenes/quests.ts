import { selectTodayCheckIn, selectTodayQuests } from '../core/model';
import type { AppContext } from '../ui/context';
import { element } from '../ui/dom';

export function renderQuests(ctx: AppContext): HTMLElement {
  const state = ctx.model.getState();
  const quests = selectTodayQuests(state);
  const checkedIn = Boolean(selectTodayCheckIn(state));
  const done = quests.filter((quest) => quest.done).length;
  const percent = Math.round((done / quests.length) * 100);

  const root = element('section', 'scene scene--quests');
  root.innerHTML = `
    <header class="scene-head">
      <p class="eyebrow">原型 02 · 打卡副本任务</p>
      <h1>今日副本</h1>
      <p class="scene-head__sub">把“上班”拆成几个能完成的小动作</p>
    </header>

    ${
      !checkedIn
        ? `<div class="gate">
             <div class="gate__icon" aria-hidden="true">🔒</div>
             <h2>先完成今日打卡</h2>
             <p>打卡后即可领取副本任务。</p>
             <button class="btn btn--primary" data-action="go-checkin">去打卡</button>
           </div>`
        : `<div class="progress-card">
             <div class="progress-card__head"><strong>${done} / ${quests.length} 已完成</strong><span>${percent}%</span></div>
             <div class="progress-track"><div class="progress-fill" style="width:${percent}%"></div></div>
             <p class="hint">勾选即记录经验；取消勾选会撤回对应经验。</p>
           </div>

           <div class="quest-list">
             ${quests
               .map(
                 (quest) => `<button class="quest ${quest.done ? 'is-done' : ''}" data-quest="${quest.id}" aria-pressed="${quest.done}">
                   <span class="quest__check" aria-hidden="true">${quest.done ? '✓' : ''}</span>
                   <span class="quest__icon" aria-hidden="true">${quest.icon}</span>
                   <span class="quest__text">
                     <strong>${quest.title}</strong>
                     <small>${quest.detail}</small>
                   </span>
                   <span class="quest__exp">+${quest.exp}</span>
                 </button>`,
               )
               .join('')}
           </div>

           <div class="scene-actions">
             <button class="btn btn--primary btn--wide" data-action="report">生成今日战报 →</button>
             <p class="hint">${done === quests.length ? '副本全清，今天的你很稳。' : `再完成 ${quests.length - done} 项就能全清副本。`}</p>
           </div>`
    }
  `;

  root.querySelector('[data-action="go-checkin"]')?.addEventListener('click', () => ctx.navigate('checkin'));
  root.querySelectorAll<HTMLButtonElement>('[data-quest]').forEach((button) => {
    button.addEventListener('click', () => {
      ctx.model.dispatch({ type: 'TOGGLE_QUEST', date: state.logicalDate, questId: button.dataset.quest ?? '' });
    });
  });
  root.querySelector('[data-action="report"]')?.addEventListener('click', () => ctx.navigate('report'));

  return root;
}
