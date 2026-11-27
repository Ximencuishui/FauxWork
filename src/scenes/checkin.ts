import { assetUrl } from '../assets/manifest';
import { shortDate, shiftDate } from '../core/date';
import { selectTodayCheckIn, selectTodayEvent } from '../core/model';
import { CHECK_IN_EXP } from '../core/reducer';
import type { EventChoice, WorkplaceEvent } from '../core/types';
import type { AppContext } from '../ui/context';
import { element, escapeHtml, formatDateLabel } from '../ui/dom';

const EVENT_ICONS: Record<string, string> = {
  'elevator-stranger': '🛗',
  'empty-chair': '🪑',
  'group-mention': '💬',
  'coffee-buy-one': '☕',
  'scope-change': '🧾',
  'lunch-25': '🍱',
  'praise-mail': '✉️',
  'printer-jam': '🖨️',
  'rainy-office': '🌧️',
  'weekly-report': '📝',
  'which-company': '🧩',
  'first-hello': '👋',
};

function visualMarkup(event: WorkplaceEvent): string {
  const url = assetUrl(event.illustration);
  const icon = EVENT_ICONS[event.id] ?? '🌤️';
  if (url) {
    return `<img class="visual__image" src="${url}" alt="${escapeHtml(event.title)}插画" />`;
  }
  return `<span class="visual__icon" aria-hidden="true">${icon}</span>
          <span class="visual__placeholder-note">插画位 · ${escapeHtml(event.illustration)}</span>`;
}

function openResult(ctx: AppContext, event: WorkplaceEvent, choice: EventChoice): void {
  const state = ctx.model.getState();
  const modal = element('section', 'modal-card');
  modal.innerHTML = `
    <div class="modal-card__badge">事件完成</div>
    <h3>${escapeHtml(event.title)}</h3>
    <p class="modal-card__feedback">${escapeHtml(choice.feedback)}</p>
    <div class="exp-gain">+${choice.exp} EXP</div>
    <p class="modal-card__meta">连续签到 ${state.streak} 天 · 今日已获得 ${CHECK_IN_EXP + choice.exp} EXP</p>
    <div class="feedback-box">
      <p class="feedback-box__question">这个“每日一事件”，你愿意每天打开看看吗？</p>
      <div class="feedback-box__actions">
        <button class="btn btn--soft" data-feedback="yes">愿意，挺有意思</button>
        <button class="btn btn--ghost" data-feedback="no">再体验几天</button>
      </div>
    </div>
    <button class="btn btn--primary btn--wide" data-close>继续</button>
  `;
  modal.querySelectorAll<HTMLButtonElement>('[data-feedback]').forEach((button) => {
    button.addEventListener('click', () => {
      const yes = button.dataset.feedback === 'yes';
      ctx.model.dispatch({ type: 'SET_FEEDBACK', wouldOpenDaily: yes, note: '' });
      ctx.toast('已记录你的反馈，谢谢！');
      ctx.closeModal();
    });
  });
  modal.querySelector('[data-close]')?.addEventListener('click', () => ctx.closeModal());
  ctx.openModal(modal);
}

export function renderCheckIn(ctx: AppContext): HTMLElement {
  const state = ctx.model.getState();
  const event = selectTodayEvent(state);
  const checkIn = selectTodayCheckIn(state);
  const choiceId = state.eventAnswers[state.logicalDate];
  const choice = event.choices.find((item) => item.id === choiceId);
  const week = Array.from({ length: 7 }, (_, index) => shiftDate(state.logicalDate, index - 6));

  const root = element('section', 'scene scene--checkin');
  root.innerHTML = `
    <header class="scene-head">
      <p class="eyebrow">原型 01 · 每日签到随机事件</p>
      <h1>今天也去“上班”吧</h1>
      <p class="scene-head__sub">${formatDateLabel(state.logicalDate)} · 每天首次打开触发一个职场事件</p>
    </header>

    <div class="story-card">
      <div class="visual" data-asset-key="${event.illustration}">${visualMarkup(event)}</div>
      <div class="story-card__body">
        <h2>${escapeHtml(event.title)}</h2>
        <p>${escapeHtml(event.description)}</p>

        ${
          !checkIn
            ? `<button class="btn btn--primary btn--wide" data-action="checkin">打卡上班 · +${CHECK_IN_EXP} EXP</button>
               <p class="hint">打卡后解锁今日事件，进度自动保存在本机。</p>`
            : ''
        }

        ${
          checkIn && !choice
            ? `<div class="choices">
                 ${event.choices
                   .map(
                     (option, index) => `<button class="choice" data-choice="${option.id}">
                       <span class="choice__key">${index === 0 ? 'A' : 'B'}</span>
                       <span class="choice__label">${escapeHtml(option.label)}</span>
                       <span class="choice__exp">+${option.exp} EXP</span>
                     </button>`,
                   )
                   .join('')}
               </div>`
            : ''
        }

        ${
          choice
            ? `<div class="result-line">
                 <span class="result-line__tag">今日选择</span>
                 <strong>${escapeHtml(choice.label)}</strong>
                 <span class="result-line__exp">+${choice.exp} EXP</span>
               </div>
               <p class="result-line__feedback">${escapeHtml(choice.feedback)}</p>
               ${
                 state.feedback.wouldOpenDaily === null
                   ? `<div class="inline-feedback">
                        <span>愿意每天打开吗？</span>
                        <button class="btn btn--tiny" data-inline-feedback="yes">愿意</button>
                        <button class="btn btn--tiny btn--ghost" data-inline-feedback="no">再看看</button>
                      </div>`
                   : `<p class="hint">已收到你的反馈：${state.feedback.wouldOpenDaily ? '愿意每天打开' : '再体验几天'}</p>`
               }
               <button class="btn btn--primary btn--wide" data-action="to-quests">进入今日副本 →</button>`
            : ''
        }
      </div>
    </div>

    <section class="strip" aria-label="最近七天签到">
      <div class="strip__title"><span>最近 7 天</span><span>连续 ${state.streak} 天</span></div>
      <div class="strip__days">
        ${week
          .map((date) => {
            const done = state.checkIns.some((record) => record.date === date);
            return `<div class="strip__day ${done ? 'is-done' : ''}">
              <span class="strip__dot">${done ? '✓' : ''}</span>
              <small>${shortDate(date)}</small>
            </div>`;
          })
          .join('')}
      </div>
    </section>
  `;

  root.querySelector('[data-action="checkin"]')?.addEventListener('click', () => {
    ctx.model.dispatch({ type: 'CHECK_IN', now: new Date().toISOString(), eventId: event.id });
    ctx.toast('打卡成功，今日事件已解锁');
  });

  root.querySelectorAll<HTMLButtonElement>('[data-choice]').forEach((button) => {
    button.addEventListener('click', () => {
      const selected = event.choices.find((item) => item.id === button.dataset.choice);
      if (!selected) return;
      ctx.model.dispatch({
        type: 'ANSWER_EVENT',
        date: state.logicalDate,
        eventId: event.id,
        choiceId: selected.id,
      });
      openResult(ctx, event, selected);
    });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-inline-feedback]').forEach((button) => {
    button.addEventListener('click', () => {
      ctx.model.dispatch({
        type: 'SET_FEEDBACK',
        wouldOpenDaily: button.dataset.inlineFeedback === 'yes',
        note: '',
      });
      ctx.toast('反馈已记录');
    });
  });

  root.querySelector('[data-action="to-quests"]')?.addEventListener('click', () => ctx.navigate('quests'));

  return root;
}
