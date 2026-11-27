import './styles/main.css';
import { GameModel } from './core/model';
import { App } from './ui/app';

const container = document.getElementById('app');
if (!container) throw new Error('缺少 #app 挂载节点');

const model = new GameModel();
model.syncDate();

new App(container, model).start();
