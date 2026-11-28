// All DOM the game drives: the HUD counters, the gravity pill, the hotbar, the
// toast line and the title / win / lose / pause screens. The 3D scene never
// touches the DOM, so screenshots stay stable while these panels update.
import { BLOCKS, HOTBAR } from './blocks.js';

const byId = (id) => document.getElementById(id);

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export class UI {
  constructor() {
    this.hud = byId('hud');
    this.title = byId('title');
    this.win = byId('win');
    this.lose = byId('lose');
    this.pause = byId('pause');
    this.crystals = byId('crystals');
    this.islandCounts = byId('island-counts');
    this.timer = byId('timer');
    this.dug = byId('dug');
    this.gravityPill = byId('gravity-pill');
    this.gravityLabel = byId('gravity-label');
    this.hotbar = byId('hotbar');
    this.toastEl = byId('toast');
    this.toastTimer = 0;
    this.timeouts = new Set();
    this.selected = 0;
    this.buildHotbar();
  }

  buildHotbar() {
    this.hotbar.innerHTML = '';
    this.slots = HOTBAR.map((id, index) => {
      const info = BLOCKS[id];
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.innerHTML = `<div class="num">${index + 1}</div><div class="swatch"></div><div class="nm">${info.name}</div>`;
      slot.querySelector('.swatch').style.background = `linear-gradient(155deg, ${info.swatch}, ${info.swatch} 55%, rgba(0,0,0,0.35))`;
      this.hotbar.appendChild(slot);
      return slot;
    });
    this.setSelected(0);
  }

  setSelected(index) {
    this.selected = index;
    this.slots.forEach((slot, i) => slot.classList.toggle('on', i === index));
  }

  setCrystals(total, low, sky) {
    this.crystals.textContent = String(total);
    this.islandCounts.textContent = `LOWLAND ${low}/6 · SKY ${sky}/6`;
  }

  setTime(seconds) {
    const text = formatTime(seconds);
    if (text !== this.timer.textContent) this.timer.textContent = text;
  }

  setDug(count) {
    this.dug.textContent = String(count);
  }

  setGravity(flipped) {
    this.gravityPill.classList.toggle('up', flipped);
    this.gravityLabel.textContent = flipped ? 'GRAVITY UP' : 'GRAVITY DOWN';
  }

  toast(message, ms = 1500) {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }

  showTitle() {
    this.title.classList.remove('hidden');
    this.hud.classList.add('dim');
    this.win.classList.add('hidden');
    this.lose.classList.add('hidden');
    this.pause.classList.add('hidden');
  }

  showPlay() {
    this.title.classList.add('hidden');
    this.win.classList.add('hidden');
    this.lose.classList.add('hidden');
    this.pause.classList.add('hidden');
    this.hud.classList.remove('dim');
  }

  showWin(stats) {
    byId('win-time').textContent = formatTime(stats.time);
    byId('win-dug').textContent = String(stats.dug);
    byId('win-flips').textContent = String(stats.flips);
    this.win.classList.remove('hidden');
    this.hud.classList.add('dim');
    this.pause.classList.add('hidden');
  }

  showLose(reason, stats) {
    byId('lose-reason').textContent = reason;
    byId('lose-crystals').textContent = `${stats.crystals} / 12`;
    byId('lose-time').textContent = formatTime(stats.time);
    this.lose.classList.remove('hidden');
    this.hud.classList.add('dim');
    this.pause.classList.add('hidden');
  }

  setPaused(paused) {
    if (paused) this.pause.classList.remove('hidden');
    else this.pause.classList.add('hidden');
  }

  hideEverything() {
    [this.title, this.win, this.lose, this.pause].forEach((el) => el.classList.add('hidden'));
    this.hud.classList.add('dim');
  }
}
