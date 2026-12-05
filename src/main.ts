import './style.css';
import { MAX_BALLS, MIN_BALLS } from './config';
import { Game, type Ball } from './game';
import { Sfx } from './sfx';

function $<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}

const stage = $('#stage');
const canvas = $<HTMLCanvasElement>('#canvas');
const ballRange = $<HTMLInputElement>('#ball-count');
const ballValue = $<HTMLOutputElement>('#ball-count-val');
const winInput = $<HTMLInputElement>('#win-count');
const winMinus = $<HTMLButtonElement>('#win-minus');
const winPlus = $<HTMLButtonElement>('#win-plus');
const startBtn = $<HTMLButtonElement>('#start-btn');
const againBtn = $<HTMLButtonElement>('#again-btn');
const closeResultBtn = $<HTMLButtonElement>('#close-result');
const reopenBtn = $<HTMLButtonElement>('#reopen-btn');
const result = $('#result');
const resultSub = $('#result-sub');
const winnerList = $<HTMLOListElement>('#winner-list');
const idleHint = $('#idle-hint');
const ffBtn = $<HTMLButtonElement>('#ff-btn');
const roundCode = $('#round-code');
const hudFinished = $('#hud-finished');
const hudWinners = $('#hud-winners');
const hudTime = $('#hud-time');
const soundBtn = $<HTMLButtonElement>('#sound-btn');

const sfx = new Sfx();
let fastForward = false;
let lastHudKey = '';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function ballCount(): number {
  const value = Number.parseInt(ballRange.value, 10);
  return clamp(Number.isFinite(value) ? value : MIN_BALLS, MIN_BALLS, MAX_BALLS);
}

function winnerCount(): number {
  const value = Number.parseInt(winInput.value, 10);
  return clamp(Number.isFinite(value) ? value : 1, 1, ballCount());
}

function setFastForward(value: boolean): void {
  fastForward = value;
  game.setFastForward(value);
  ffBtn.textContent = value ? '×3' : '×1';
  ffBtn.classList.toggle('on', value);
  ffBtn.setAttribute('aria-pressed', String(value));
}

const game = new Game(canvas, stage, {
  onTick(snapshot) {
    const key = [
      snapshot.state,
      snapshot.finished,
      snapshot.winners,
      Math.floor(snapshot.elapsed / 100),
      snapshot.roundCode,
    ].join('|');
    if (key === lastHudKey) return;
    lastHudKey = key;

    hudFinished.textContent = String(snapshot.finished);
    hudWinners.textContent = `${Math.min(snapshot.finished, snapshot.winners)} / ${snapshot.winners}`;
    hudTime.textContent = `${(snapshot.elapsed / 1000).toFixed(1)}s`;
    roundCode.textContent =
      snapshot.roundCode === '----' ? 'ROUND ----' : `ROUND ${snapshot.roundCode}`;
  },
  onFinish(winners, elapsed) {
    sfx.win(winners.length);
    setFastForward(false);
    ffBtn.hidden = true;
    startBtn.textContent = '다시 뽑기';
    showResult(winners, elapsed);
  },
});

function syncInputs(): void {
  const balls = ballCount();
  ballValue.textContent = String(balls);
  const progress = ((balls - MIN_BALLS) / (MAX_BALLS - MIN_BALLS)) * 100;
  ballRange.style.setProperty('--p', `${progress}%`);
  winInput.max = String(balls);

  const wins = winnerCount();
  winInput.value = String(wins);
}

function showResult(winners: Ball[], elapsed: number): void {
  winnerList.innerHTML = winners
    .map(
      (ball, index) => `
        <li style="--i:${Math.min(index, 20)}">
          <span class="rank">${index + 1}</span>
          <span class="dot" style="background:${ball.color};box-shadow:0 0 14px ${ball.color}"></span>
          <span class="num">${ball.index}<small>번</small></span>
        </li>`,
    )
    .join('');
  resultSub.textContent = `${(elapsed / 1000).toFixed(1)}초 만에 ${winners.length}개의 구슬이 완주했어요`;
  result.hidden = false;
  reopenBtn.hidden = true;
}

function hideResult(): void {
  result.hidden = true;
  reopenBtn.hidden = true;
}

function startRound(): void {
  sfx.unlock();
  sfx.start();
  hideResult();
  idleHint.hidden = true;
  ffBtn.hidden = false;
  setFastForward(false);

  const balls = ballCount();
  const wins = winnerCount();
  winInput.value = String(wins);
  startBtn.textContent = '다시 시작';
  game.start(balls, wins);
}

ballRange.addEventListener('input', syncInputs);
ballRange.addEventListener('change', syncInputs);

winInput.addEventListener('input', () => {
  const raw = Number.parseInt(winInput.value, 10);
  if (!Number.isFinite(raw)) return;
  const valid = clamp(raw, 1, ballCount());
  if (valid !== raw) winInput.value = String(valid);
});
winInput.addEventListener('blur', syncInputs);

winMinus.addEventListener('click', () => {
  winInput.value = String(clamp(winnerCount() - 1, 1, ballCount()));
  sfx.unlock();
  sfx.click();
});

winPlus.addEventListener('click', () => {
  winInput.value = String(clamp(winnerCount() + 1, 1, ballCount()));
  sfx.unlock();
  sfx.click();
});

startBtn.addEventListener('click', startRound);
againBtn.addEventListener('click', startRound);

ffBtn.addEventListener('click', () => {
  if (game.state !== 'running') return;
  sfx.unlock();
  sfx.click();
  setFastForward(!fastForward);
});

closeResultBtn.addEventListener('click', () => {
  result.hidden = true;
  reopenBtn.hidden = false;
});

reopenBtn.addEventListener('click', () => {
  result.hidden = false;
  reopenBtn.hidden = true;
});

soundBtn.addEventListener('click', () => {
  sfx.unlock();
  sfx.muted = !sfx.muted;
  soundBtn.classList.toggle('off', sfx.muted);
  soundBtn.setAttribute('aria-pressed', String(!sfx.muted));
  const state = soundBtn.querySelector('b');
  if (state) state.textContent = sfx.muted ? 'OFF' : 'ON';
  if (!sfx.muted) sfx.click();
});

window.addEventListener('keydown', (event) => {
  if (event.code !== 'Space') return;
  const target = event.target as HTMLElement | null;
  if (target && ['INPUT', 'BUTTON', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
  event.preventDefault();
  startRound();
});

syncInputs();

if (import.meta.env.DEV) {
  (window as unknown as { __bbobgi?: Game }).__bbobgi = game;
}
