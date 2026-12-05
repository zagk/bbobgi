import './style.css';
import { MAX_BALLS, MIN_BALLS } from './config';
import { Game, type Ball, type Snapshot } from './game';
import { Sfx } from './sfx';

function $<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}

const stage = $('#stage');
const canvas = $<HTMLCanvasElement>('#canvas');
const minimapCanvas = $<HTMLCanvasElement>('#minimap');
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
const slowmoBadge = $('#slowmo-badge');
const randomMapBtn = $<HTMLButtonElement>('#random-map-btn');
const denseFinishToggle = $<HTMLButtonElement>('#dense-finish-toggle');
const bonusInput = $<HTMLInputElement>('#bumper-bonus');
const countdown = $('#countdown');
const countdownNum = $('#countdown-num');
const countdownSub = $('#countdown-sub');
const hud = $('.hud');

const sfx = new Sfx();
let fastForward = false;
let lastHudKey = '';
let lastSlowMotion = false;
let lastState = 'idle';
let lastCountdown = 0;
let denseFinish = false;
let resultTimer: number | undefined;
let goTimer: number | undefined;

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
      snapshot.slowMotion,
      snapshot.ballCount,
      snapshot.countdown,
    ].join('|');
    if (key === lastHudKey) return;
    lastHudKey = key;

    updateCountdownUI(snapshot);
    hud.hidden = snapshot.state === 'placing' || snapshot.state === 'countdown';

    if (snapshot.state === 'placing' || snapshot.state === 'countdown') {
      startBtn.disabled = true;
      if (startBtn.textContent !== '준비 중…') startBtn.textContent = '준비 중…';
      ffBtn.hidden = true;
    } else if (snapshot.state === 'running') {
      if (startBtn.disabled) startBtn.disabled = false;
      if (startBtn.textContent === '준비 중…') startBtn.textContent = '다시 시작';
      ffBtn.hidden = false;
    } else if (snapshot.state === 'idle') {
      startBtn.disabled = false;
      if (startBtn.textContent !== '뽑기 시작') startBtn.textContent = '뽑기 시작';
      ffBtn.hidden = true;
      idleHint.hidden = false;
      slowmoBadge.hidden = true;
      lastSlowMotion = false;
    }

    if (snapshot.slowMotion !== lastSlowMotion) {
      lastSlowMotion = snapshot.slowMotion;
      slowmoBadge.hidden = !snapshot.slowMotion;
    }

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
    slowmoBadge.hidden = true;
    lastSlowMotion = false;
    if (goTimer !== undefined) {
      window.clearTimeout(goTimer);
      goTimer = undefined;
    }
    countdown.hidden = true;
    countdown.classList.remove('go', 'tick');
    lastState = 'finished';
    startBtn.disabled = false;
    startBtn.textContent = '다시 뽑기';

    // 결승 카메라 연출을 잠깐 보여준 뒤 결과를 띄웁니다.
    if (resultTimer !== undefined) window.clearTimeout(resultTimer);
    resultTimer = window.setTimeout(() => {
      resultTimer = undefined;
      showResult(winners, elapsed);
    }, 1400);
  },
}, minimapCanvas);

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

function updateCountdownUI(snapshot: Snapshot): void {
  if (snapshot.state === 'placing') {
    countdown.hidden = false;
    countdown.classList.remove('go');
    const label = String(snapshot.ballCount);
    if (countdownNum.textContent !== label) {
      countdownNum.textContent = label;
      countdownNum.classList.toggle('long', label.length >= 3);
    }
    countdownSub.textContent = `${snapshot.ballCount}개의 구슬 · 배치 완료`;
    if (lastState !== 'placing') {
      countdown.classList.remove('tick');
      lastCountdown = 0;
    }
  } else if (snapshot.state === 'countdown') {
    countdown.hidden = false;
    countdown.classList.remove('go');
    if (snapshot.countdown !== lastCountdown) {
      lastCountdown = snapshot.countdown;
      countdownNum.textContent = String(snapshot.countdown);
      countdownNum.classList.remove('long');
      countdownSub.textContent = `${snapshot.ballCount}개의 구슬 · 출발 준비`;
      countdown.classList.remove('tick');
      void countdown.offsetWidth;
      countdown.classList.add('tick');
    }
  } else if (snapshot.state === 'running' && lastState === 'countdown') {
    countdown.hidden = false;
    countdown.classList.add('go');
    countdown.classList.remove('tick');
    countdownNum.textContent = 'GO!';
    countdownNum.classList.remove('long');
    countdownSub.textContent = '출발!';
    if (goTimer !== undefined) window.clearTimeout(goTimer);
    goTimer = window.setTimeout(() => {
      countdown.hidden = true;
      countdown.classList.remove('go');
      goTimer = undefined;
    }, 650);
  } else if (
    snapshot.state === 'running' &&
    !countdown.classList.contains('go') &&
    !countdown.hidden
  ) {
    countdown.hidden = true;
    countdown.classList.remove('go', 'tick');
  } else if (snapshot.state === 'finished' || snapshot.state === 'idle') {
    if (goTimer !== undefined) {
      window.clearTimeout(goTimer);
      goTimer = undefined;
    }
    countdown.hidden = true;
    countdown.classList.remove('go', 'tick');
  }

  lastState = snapshot.state;
}

function startRound(): void {
  if (resultTimer !== undefined) {
    window.clearTimeout(resultTimer);
    resultTimer = undefined;
  }
  if (goTimer !== undefined) {
    window.clearTimeout(goTimer);
    goTimer = undefined;
  }
  sfx.unlock();
  sfx.start();
  hideResult();
  idleHint.hidden = true;
  ffBtn.hidden = true;
  slowmoBadge.hidden = true;
  lastSlowMotion = false;
  setFastForward(false);

  const balls = ballCount();
  const wins = winnerCount();
  winInput.value = String(wins);

  const bonusRaw = Number.parseFloat(bonusInput.value);
  const bonus = clamp(Number.isFinite(bonusRaw) ? bonusRaw : 10, 0, 30);
  bonusInput.value = String(bonus);

  startBtn.disabled = true;
  startBtn.textContent = '준비 중…';
  countdown.hidden = false;
  countdown.classList.remove('go', 'tick');
  countdownNum.textContent = String(balls);
  countdownNum.classList.toggle('long', String(balls).length >= 3);
  countdownSub.textContent = `${balls}개의 구슬 · 배치 완료`;
  lastState = 'placing';
  lastCountdown = 0;

  game.start(balls, wins, bonus);
}

function resetIdleUI(): void {
  if (resultTimer !== undefined) {
    window.clearTimeout(resultTimer);
    resultTimer = undefined;
  }
  if (goTimer !== undefined) {
    window.clearTimeout(goTimer);
    goTimer = undefined;
  }
  hideResult();
  idleHint.hidden = false;
  countdown.hidden = true;
  countdown.classList.remove('go', 'tick');
  slowmoBadge.hidden = true;
  lastSlowMotion = false;
  ffBtn.hidden = true;
  hud.hidden = false;
  setFastForward(false);
  startBtn.disabled = false;
  startBtn.textContent = '뽑기 시작';
  lastState = 'idle';
  lastCountdown = 0;
}

randomMapBtn.addEventListener('click', () => {
  sfx.unlock();
  sfx.click();
  resetIdleUI();
  game.randomizeMap();
});

denseFinishToggle.addEventListener('click', () => {
  denseFinish = !denseFinish;
  denseFinishToggle.classList.toggle('on', denseFinish);
  denseFinishToggle.setAttribute('aria-pressed', String(denseFinish));
  sfx.unlock();
  sfx.click();
  resetIdleUI();
  game.setDenseFinish(denseFinish);
});

bonusInput.addEventListener('change', () => {
  const raw = Number.parseFloat(bonusInput.value);
  const value = clamp(Number.isFinite(raw) ? raw : 10, 0, 30);
  bonusInput.value = String(value);
});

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
  if (startBtn.disabled) return;
  const target = event.target as HTMLElement | null;
  if (target && ['INPUT', 'BUTTON', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
  event.preventDefault();
  startRound();
});

syncInputs();

if (import.meta.env.DEV) {
  (window as unknown as { __bbobgi?: Game }).__bbobgi = game;
}
