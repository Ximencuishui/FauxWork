import { GameModel, selectLevel, selectLevelProgress, selectTotalExp } from '../core/model';
import type { SceneId } from '../core/types';
import { renderBuddies } from '../scenes/buddies';
import { renderCheckIn } from '../scenes/checkin';
import { renderQuests } from '../scenes/quests';
import { renderReport } from '../scenes/report';
import type { AppContext } from './context';
import { element, escapeHtml } from './dom';

const NAV_ITEMS: ReadonlyArray<{ id: SceneId; label: string }> = [
  { id: 'checkin', label: '签到' },
  { id: 'quests', label: '副本' },
  { id: 'buddies', label: '搭子' },
  { id: 'report', label: '战报' },
];

export class App implements AppContext {
  readonly model: GameModel;

  private readonly root: HTMLElement;
  private sceneRoot!: HTMLElement;
  private modalRoot!: HTMLElement;
  private toastRoot!: HTMLElement;
  private current: SceneId = 'checkin';

  constructor(root: HTMLElement, model: GameModel) {
    this.root = root;
    this.model = model;
  }

  start(): void {
    this.root.innerHTML = `
      <div class="app-shell">
        <header class="topbar">
          <div class="topbar__brand">
            <span class="topbar__mark" aria-hidden="true">FW</span>
            <div>
              <h1>假装上班</h1>
              <p>OhMyGame 游戏化交互原型</p>
            </div>
          </div>
          <div class="hud" aria-live="polite">
            <div class="hud__stat"><span>EXP</span><strong data-hud="exp">0</strong></div>
            <div class="hud__stat"><span>连续</span><strong data-hud="streak">0</strong></div>
            <span class="hud__level" data-hud="level">Lv.1</span>
          </div>
        </header>
        <nav class="tabbar" aria-label="原型模块">
          ${NAV_ITEMS.map(
            (item) => `<button class="tabbar__item" data-scene="${item.id}">${item.label}</button>`,
          ).join('')}
        </nav>
        <main class="scene-root" id="scene-root"></main>
        <footer class="footer-note">纯前端原型 · 数据仅保存在本机 · 不含登录 / 定位 / 聊天 / 支付</footer>
      </div>
      <div class="modal-root" id="modal-root" aria-live="polite"></div>
      <div class="toast-root" id="toast-root" aria-live="polite"></div>
    `;

    this.sceneRoot = this.root.querySelector('#scene-root') as HTMLElement;
    this.modalRoot = this.root.querySelector('#modal-root') as HTMLElement;
    this.toastRoot = this.root.querySelector('#toast-root') as HTMLElement;

    this.root.querySelectorAll<HTMLButtonElement>('[data-scene]').forEach((button) => {
      button.addEventListener('click', () => this.navigate(button.dataset.scene as SceneId));
    });

    this.model.subscribe(() => {
      this.refreshHeader();
      this.sceneRoot.replaceChildren(this.renderScene());
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') this.closeModal();
    });

    this.refreshHeader();
    this.navigate('checkin');
  }

  navigate(scene: SceneId): void {
    this.current = scene;
    this.sceneRoot.replaceChildren(this.renderScene());
    this.root.querySelectorAll<HTMLButtonElement>('[data-scene]').forEach((button) => {
      const active = button.dataset.scene === scene;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-current', active ? 'page' : 'false');
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  toast(message: string, tone: 'ok' | 'warn' = 'ok'): void {
    const notice = element('div', `toast toast--${tone}`, escapeHtml(message));
    this.toastRoot.append(notice);
    window.setTimeout(() => notice.remove(), 2400);
  }

  openModal(content: HTMLElement): void {
    const backdrop = element('div', 'modal-backdrop');
    backdrop.addEventListener('click', () => this.closeModal());
    this.modalRoot.replaceChildren(backdrop, content);
    this.modalRoot.classList.add('is-open');
    content.querySelector<HTMLButtonElement>('button')?.focus();
  }

  closeModal(): void {
    this.modalRoot.replaceChildren();
    this.modalRoot.classList.remove('is-open');
  }

  private refreshHeader(): void {
    const state = this.model.getState();
    const exp = this.root.querySelector('[data-hud="exp"]');
    const streak = this.root.querySelector('[data-hud="streak"]');
    const level = this.root.querySelector('[data-hud="level"]');
    if (exp) exp.textContent = String(selectTotalExp(state));
    if (streak) streak.textContent = String(state.streak);
    if (level) level.textContent = `Lv.${selectLevel(state)} (${selectLevelProgress(state)}/100)`;
  }

  private renderScene(): HTMLElement {
    switch (this.current) {
      case 'quests':
        return renderQuests(this);
      case 'buddies':
        return renderBuddies(this);
      case 'report':
        return renderReport(this);
      case 'checkin':
      default:
        return renderCheckIn(this);
    }
  }
}
