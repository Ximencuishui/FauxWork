import type { GameModel } from '../core/model';
import type { SceneId } from '../core/types';

export interface AppContext {
  readonly model: GameModel;
  navigate(scene: SceneId): void;
  toast(message: string, tone?: 'ok' | 'warn'): void;
  openModal(content: HTMLElement): void;
  closeModal(): void;
}
