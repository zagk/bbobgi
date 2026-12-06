import { BALL_RADIUS, FINISH_Y, WORLD } from './config';
import type { Ball, Game } from './game';

const TAU = Math.PI * 2;
const UI_FONT = '"Pretendard", "Malgun Gothic", system-ui, sans-serif';

interface Confetto {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  size: number;
  color: string;
  life: number;
}

const SECTIONS = [
  { y1: 0, y2: 240, label: 'DROP' },
  { y1: 240, y2: 720, label: 'ACT 1 · PINBALL' },
  { y1: 720, y2: 1230, label: 'ACT 1 · PLINKO' },
  { y1: 1230, y2: 1720, label: 'ACT 2 · PINBALL' },
  { y1: 1720, y2: 2230, label: 'ACT 2 · PLINKO' },
  { y1: 2230, y2: 2720, label: 'ACT 3 · PINBALL' },
  { y1: 2720, y2: 3230, label: 'ACT 3 · PLINKO' },
  { y1: 3230, y2: 4000, label: 'GAUNTLET' },
  { y1: 4000, y2: 4420, label: 'FINAL PLINKO' },
  { y1: 4420, y2: 4810, label: 'LAST CHANCE' },
  { y1: 4810, y2: 5850, label: 'FINISH' },
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export class Renderer {
  private canvas: HTMLCanvasElement;
  private stage: HTMLElement;
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private cssW = 0;
  private cssH = 0;

  private scale = 1;
  private viewW = 640;
  private viewH = 1000;
  private camX = WORLD.width / 2;
  private camY = 420;
  private focusY = 0;

  private lastRoundToken = -1;
  private lastDrawAt = 0;
  private roundStartAt = 0;

  private trauma = 0;
  private lastHitAt = 0;
  private shakeX = 0;
  private shakeY = 0;

  private sprites = new Map<string, HTMLCanvasElement>();
  private bumperFlash = new Map<number, number>();
  private bumperPower = new Map<number, number>();
  private powerReference = 18.2;
  private confetti: Confetto[] = [];
  private flash = 0;

  private minimap: HTMLCanvasElement | null = null;
  private miniCtx: CanvasRenderingContext2D | null = null;

  constructor(canvas: HTMLCanvasElement, stage: HTMLElement, minimap?: HTMLCanvasElement) {
    this.canvas = canvas;
    this.stage = stage;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is unavailable.');
    this.ctx = ctx;

    if (minimap) {
      this.minimap = minimap;
      this.miniCtx = minimap.getContext('2d');
    }
  }

  flashBumper(id: number, power = 6, reference = 18.2): void {
    this.bumperFlash.set(id, 1);
    this.bumperPower.set(id, power);
    this.powerReference = Math.max(1, reference);
    const now = performance.now();
    if (now - this.lastHitAt > 110) {
      this.lastHitAt = now;
      const strength = Math.min(1, power / this.powerReference);
      this.trauma = Math.min(0.7, this.trauma + 0.03 + strength * 0.13);
    }
  }

  celebrate(winners: Ball[]): void {
    this.flash = 1;
    const palette = [
      ...winners.map((w) => w.color),
      '#ff4d9d',
      '#42e8ff',
      '#ffd166',
      '#a78bfa',
      '#5cf2b0',
      '#ffffff',
    ];
    for (let i = 0; i < 220; i += 1) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.8;
      const speed = 160 + Math.random() * 720;
      this.confetti.push({
        x: 200 + Math.random() * 440,
        y: FINISH_Y - Math.random() * 40,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        rot: Math.random() * TAU,
        vr: (Math.random() - 0.5) * 20,
        size: 4 + Math.random() * 8,
        color: palette[Math.floor(Math.random() * palette.length)],
        life: 1.8 + Math.random() * 1.8,
      });
    }
  }

  resetEffects(): void {
    this.confetti.length = 0;
    this.bumperFlash.clear();
    this.bumperPower.clear();
    this.flash = 0;
    this.trauma = 0;
  }

  updateEffects(dtMs: number): void {
    const dt = Math.min(dtMs, 50) / 1000;

    for (const [id, value] of this.bumperFlash) {
      const next = value - dt * 4.5;
      if (next <= 0) {
        this.bumperFlash.delete(id);
        this.bumperPower.delete(id);
      } else {
        this.bumperFlash.set(id, next);
      }
    }

    if (this.trauma > 0) this.trauma = Math.max(0, this.trauma - dt * 2.2);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 1.8);

    for (const p of this.confetti) {
      p.vy += 900 * dt;
      p.vx *= 0.995;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.life -= dt;
    }
    this.confetti = this.confetti.filter((p) => p.life > 0);
  }

  draw(game: Game, now: number): void {
    const w = this.stage.clientWidth;
    const h = this.stage.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w !== this.cssW || h !== this.cssH || dpr !== this.dpr) {
      this.cssW = w;
      this.cssH = h;
      this.dpr = dpr;
      this.canvas.width = Math.max(1, Math.round(w * dpr));
      this.canvas.height = Math.max(1, Math.round(h * dpr));
    }

    if (w < 2 || h < 2) return;

    const ctx = this.ctx;
    const dt = this.lastDrawAt ? Math.min((now - this.lastDrawAt) / 1000, 0.05) : 0.016;
    this.lastDrawAt = now;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#05080f';
    ctx.fillRect(0, 0, this.cssW, this.cssH);

    const baseViewW = Math.min(WORLD.width, Math.max(470, this.cssW * 1.15));

    if (game.roundToken !== this.lastRoundToken) {
      this.lastRoundToken = game.roundToken;
      this.roundStartAt = now;
      this.focusY = 0;
      this.camX = WORLD.width / 2;
      this.camY = 430;
      this.viewW = Math.min(WORLD.width, baseViewW * 1.8);
      this.trauma = 0;
    }

    const balls = game.balls;
    let minY = 0;
    let maxY = 0;
    let minX = WORLD.width / 2;
    let maxX = WORLD.width / 2;
    let avgX = WORLD.width / 2;
    const activeYs: number[] = [];
    if (balls.length > 0) {
      minY = Number.POSITIVE_INFINITY;
      maxY = Number.NEGATIVE_INFINITY;
      minX = Number.POSITIVE_INFINITY;
      maxX = Number.NEGATIVE_INFINITY;
      let sumX = 0;
      for (const ball of balls) {
        const p = ball.body.position;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (!ball.finished) activeYs.push(p.y);
        sumX += p.x;
      }
      avgX = sumX / balls.length;
    }

    let packFocus = maxY;
    let activeMinY = minY;
    let activeMaxY = maxY;
    if (activeYs.length > 0) {
      const sorted = activeYs.slice().sort((a, b) => a - b);
      // 아래쪽(선두) 공 3개를 기준으로 카메라가 따라갑니다.
      const front = sorted.slice(-3);
      packFocus = front.reduce((sum, y) => sum + y, 0) / front.length;
      activeMinY = sorted[0];
      activeMaxY = sorted[sorted.length - 1];
    }

    let targetW = baseViewW;
    let targetX = WORLD.width / 2;
    let targetY = 420;
    let finishedFocusY = FINISH_Y;

    if (game.state === 'placing' || game.state === 'countdown') {
      targetW = Math.max(baseViewW, maxX - minX + 170);
      if (game.state === 'countdown') targetW *= 0.9;
      targetX = (minX + maxX) / 2;
      targetY = maxY + 70;
    } else if (game.state === 'running') {
      if (game.climax) {
        // 결승선 직전 슬로우 모션: 줌 아웃 + 결승선/슈트/바닥이 모두 보이게
        targetW = baseViewW * 1.08;
        targetX = 420;
      } else {
        const spread = activeMaxY - activeMinY;
        targetW = baseViewW * (0.95 + Math.min(1, spread / 1500) * 0.17);
        targetX = avgX;
        if (this.focusY <= 0) this.focusY = packFocus;
        else this.focusY += (packFocus - this.focusY) * Math.min(1, dt * 6);
      }
    } else if (game.state === 'finished') {
      targetW = baseViewW * 1.02;
      if (game.winners.length > 0) {
        const sumX = game.winners.reduce((sum, ball) => sum + ball.body.position.x, 0);
        const sumY = game.winners.reduce((sum, ball) => sum + ball.body.position.y, 0);
        targetX = sumX / game.winners.length;
        finishedFocusY = sumY / game.winners.length;
      } else {
        targetX = avgX;
      }
    } else {
      targetW = baseViewW * (1.32 + Math.sin(now / 2600) * 0.04);
      targetX = WORLD.width / 2 + Math.sin(now / 4300) * 46;
      targetY = 440;
    }

    if (game.slowMotion && !game.climax) targetW *= 0.86;

    // 시작할 때 전체 폭을 보여줬다가 빠르게 줌인합니다.
    const intro = Math.max(0, 1 - (now - this.roundStartAt) / 1000);
    targetW *= 1 + intro * 0.8;
    targetW = clamp(targetW, 430, WORLD.width);

    this.viewW += (targetW - this.viewW) * Math.min(1, dt * 2.6);
    this.viewW = clamp(this.viewW, 430, WORLD.width);
    this.scale = this.cssW / this.viewW;
    this.viewH = this.cssH / this.scale;

    if (game.state === 'running') {
      targetY = game.climax
        ? WORLD.height - this.viewH * 0.5 // 바닥까지 보이도록 가장 아래로
        : this.focusY + this.viewH * 0.04; // 앞쪽 공을 화면 위쪽에 두고 아래를 더 보여줌
    } else if (game.state === 'finished') {
      targetY = finishedFocusY + this.viewH * 0.08;
    }

    this.camX += (targetX - this.camX) * Math.min(1, dt * 4.2);
    this.camY +=
      (targetY - this.camY) * Math.min(1, dt * (game.state === 'finished' ? 7 : 5.2));

    const halfW = this.viewW / 2;
    const halfH = this.viewH / 2;
    this.camX = clamp(this.camX, halfW, WORLD.width - halfW);
    this.camY = clamp(this.camY, halfH, WORLD.height - halfH);

    const amp = this.trauma * this.trauma * 14;
    this.shakeX = Math.sin(now * 0.11) * amp;
    this.shakeY = Math.cos(now * 0.13) * amp;

    ctx.save();
    ctx.translate(this.cssW / 2 + this.shakeX, this.cssH / 2 + this.shakeY);
    ctx.scale(this.scale, this.scale);
    ctx.translate(-this.camX, -this.camY);

    this.drawBackground(now);
    // 결승선은 범퍼·공보다 뒤(아래 레이어)에 그립니다.
    this.drawFinishLine(now);
    this.drawStatic(game);
    this.drawBars(game);
    this.drawPropellers(game);
    this.drawBalls(game);
    this.drawConfetti();

    ctx.restore();

    if (game.slowMotion) this.drawSlowMotionVignette();

    this.drawZoneLabel();
    this.drawWinnerBadges(game);

    if (this.flash > 0) {
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = `rgba(255, 255, 255, ${this.flash * 0.16})`;
      ctx.fillRect(0, 0, this.cssW, this.cssH);
    }

    this.drawMinimap(game);
  }

  private drawMinimap(game: Game): void {
    const canvas = this.minimap;
    const ctx = this.miniCtx;
    if (!canvas || !ctx) return;

    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w < 2 || h < 2) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const pad = 3;
    const x0 = pad;
    const x1 = w - pad;
    const y0 = pad;
    const y1 = h - pad;
    const trackW = x1 - x0;
    const trackH = y1 - y0;

    ctx.beginPath();
    ctx.roundRect(x0, y0, trackW, trackH, 5);
    ctx.fillStyle = '#0a1124';
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 150, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 구간 경계 (위에서 아래로)
    for (const sectionY of [240, 1230, 2230, 3230, 4000, 4420, 4810]) {
      const my = y0 + (sectionY / WORLD.height) * trackH;
      ctx.strokeStyle = 'rgba(120, 150, 255, 0.08)';
      ctx.beginPath();
      ctx.moveTo(x0, my);
      ctx.lineTo(x1, my);
      ctx.stroke();
    }

    // 결승선
    const finishY = y0 + (FINISH_Y / WORLD.height) * trackH;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x0 + 1, finishY);
    ctx.lineTo(x1 - 1, finishY);
    ctx.stroke();

    // 현재 카메라 영역
    const viewX1 =
      x0 +
      (clamp(this.camX - this.viewW / 2, 0, WORLD.width) / WORLD.width) * trackW;
    const viewX2 =
      x0 +
      (clamp(this.camX + this.viewW / 2, 0, WORLD.width) / WORLD.width) * trackW;
    const viewY1 =
      y0 +
      (clamp(this.camY - this.viewH / 2, 0, WORLD.height) / WORLD.height) * trackH;
    const viewY2 =
      y0 +
      (clamp(this.camY + this.viewH / 2, 0, WORLD.height) / WORLD.height) * trackH;
    const vw = Math.max(1, viewX2 - viewX1);
    const vh = Math.max(1, viewY2 - viewY1);

    ctx.fillStyle = 'rgba(66, 232, 255, 0.12)';
    ctx.fillRect(viewX1, viewY1, vw, vh);
    ctx.strokeStyle = 'rgba(150, 235, 255, 0.9)';
    ctx.lineWidth = 1;
    ctx.strokeRect(viewX1, viewY1, vw, vh);

    // 공 위치
    for (const ball of game.balls) {
      const bx = x0 + (ball.body.position.x / WORLD.width) * trackW;
      const by = y0 + (ball.body.position.y / WORLD.height) * trackH;
      ctx.beginPath();
      ctx.arc(bx, by, 1.7, 0, TAU);
      ctx.fillStyle = ball.color;
      ctx.fill();
      if (ball.finished) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }
  }

  private visible(x: number, y: number, pad = 80): boolean {
    const left = this.camX - this.viewW / 2 - pad;
    const right = this.camX + this.viewW / 2 + pad;
    const top = this.camY - this.viewH / 2 - pad;
    const bottom = this.camY + this.viewH / 2 + pad;
    return x >= left && x <= right && y >= top && y <= bottom;
  }

  private drawBackground(now: number): void {
    const ctx = this.ctx;
    const left = this.camX - this.viewW / 2;
    const right = this.camX + this.viewW / 2;
    const top = this.camY - this.viewH / 2;
    const bottom = this.camY + this.viewH / 2;

    const gradient = ctx.createLinearGradient(0, 0, 0, WORLD.height);
    gradient.addColorStop(0, '#0b1228');
    gradient.addColorStop(0.35, '#080d1d');
    gradient.addColorStop(0.7, '#0a0e20');
    gradient.addColorStop(1, '#100c22');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    const threat = 0.5 + Math.sin(now / 900) * 0.08;
    const glow = ctx.createRadialGradient(
      this.camX,
      this.camY,
      0,
      this.camX,
      this.camY,
      Math.max(this.viewW, this.viewH) * 0.75,
    );
    glow.addColorStop(0, `rgba(66, 232, 255, ${0.055 * threat})`);
    glow.addColorStop(0.55, 'rgba(255, 77, 157, 0.025)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(left - 20, top - 20, this.viewW + 40, this.viewH + 40);

    // 도트 그리드 (화면에 보이는 범위만)
    ctx.fillStyle = 'rgba(150, 185, 255, 0.07)';
    const gridStartX = Math.max(44, Math.floor(left / 56) * 56);
    const gridEndX = Math.min(WORLD.width, right);
    const gridStartY = Math.max(44, Math.floor(top / 56) * 56);
    const gridEndY = Math.min(WORLD.height, bottom);
    for (let x = gridStartX; x <= gridEndX; x += 56) {
      for (let y = gridStartY; y <= gridEndY; y += 56) {
        ctx.fillRect(x, y, 1.6, 1.6);
      }
    }

    // 플린코 구간 은은한 틴트
    const plinkoBands = [
      [720, 1120],
      [1720, 2120],
      [2720, 3120],
      [4000, 4420],
    ];
    ctx.fillStyle = 'rgba(66, 232, 255, 0.023)';
    for (const [y1, y2] of plinkoBands) {
      if (y2 < top || y1 > bottom) continue;
      ctx.fillRect(20, y1, WORLD.width - 40, y2 - y1);
    }

    // 섹션 구분선
    for (const section of SECTIONS) {
      if (section.y1 <= 0) continue;
      if (section.y1 < top - 20 || section.y1 > bottom + 20) continue;
      const line = ctx.createLinearGradient(20, 0, WORLD.width - 20, 0);
      line.addColorStop(0, 'rgba(130, 165, 255, 0)');
      line.addColorStop(0.5, 'rgba(130, 165, 255, 0.18)');
      line.addColorStop(1, 'rgba(130, 165, 255, 0)');
      ctx.fillStyle = line;
      ctx.fillRect(20, section.y1 - 1, WORLD.width - 40, 2);
    }

    // 결승 존 틴트
    if (bottom > 4420) {
      const finishTint = ctx.createLinearGradient(0, 4420, 0, WORLD.height);
      finishTint.addColorStop(0, 'rgba(255, 77, 157, 0)');
      finishTint.addColorStop(0.7, 'rgba(255, 77, 157, 0.06)');
      finishTint.addColorStop(1, 'rgba(255, 77, 157, 0.12)');
      ctx.fillStyle = finishTint;
      ctx.fillRect(20, 4420, WORLD.width - 40, WORLD.height - 4420);
    }

    // 액트 경계의 은은한 가로 광원
    for (const y of [240, 1230, 2230, 3230, 4420, 4810]) {
      if (y < top - 100 || y > bottom + 100) continue;
      const band = ctx.createLinearGradient(0, y - 90, 0, y + 90);
      band.addColorStop(0, 'rgba(66, 232, 255, 0)');
      band.addColorStop(0.5, 'rgba(66, 232, 255, 0.035)');
      band.addColorStop(1, 'rgba(66, 232, 255, 0)');
      ctx.fillStyle = band;
      ctx.fillRect(20, y - 90, WORLD.width - 40, 180);
    }
  }

  private drawStatic(game: Game): void {
    const ctx = this.ctx;

    for (const wall of game.arena.walls) {
      const bounds = wall.bounds;
      if (
        bounds.max.x < this.camX - this.viewW / 2 - 60 ||
        bounds.min.x > this.camX + this.viewW / 2 + 60 ||
        bounds.max.y < this.camY - this.viewH / 2 - 60 ||
        bounds.min.y > this.camY + this.viewH / 2 + 60
      ) {
        continue;
      }

      const v = wall.vertices;
      ctx.beginPath();
      ctx.moveTo(v[0].x, v[0].y);
      for (let i = 1; i < v.length; i += 1) ctx.lineTo(v[i].x, v[i].y);
      ctx.closePath();

      const isFinish = wall.position.y > 4400;
      const fill = ctx.createLinearGradient(0, wall.position.y - 30, 0, wall.position.y + 30);
      fill.addColorStop(0, isFinish ? '#23335f' : '#1b2748');
      fill.addColorStop(1, isFinish ? '#16203d' : '#131c36');
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = isFinish ? 'rgba(120, 190, 255, 0.34)' : 'rgba(105, 140, 220, 0.3)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    for (const peg of game.arena.pegs) {
      if (!this.visible(peg.position.x, peg.position.y, 40)) continue;
      ctx.beginPath();
      ctx.arc(peg.position.x, peg.position.y, 7, 0, TAU);
      ctx.fillStyle = '#1c2a50';
      ctx.fill();
      ctx.strokeStyle = 'rgba(120, 162, 255, 0.5)';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(peg.position.x - 1.6, peg.position.y - 2, 2.1, 0, TAU);
      ctx.fillStyle = 'rgba(190, 215, 255, 0.55)';
      ctx.fill();
    }

    game.arena.bumpers.forEach((body, index) => {
      const spec = game.arena.bumperSpecs[index];
      if (!this.visible(body.position.x, body.position.y, spec.r + 80)) return;

      const x = body.position.x;
      const y = body.position.y;
      const flash = this.bumperFlash.get(body.id) ?? 0;
      const hitPower = this.bumperPower.get(body.id) ?? 6;
      const strength = Math.min(1, hitPower / this.powerReference);
      const r = spec.r * (1 + flash * 0.08);
      const color = `hsl(${spec.hue} 95% 66%)`;

      const glow = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * (1.7 + flash * 0.7));
      glow.addColorStop(0, color);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.globalAlpha = 0.12 + flash * (0.22 + strength * 0.28);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, r * (1.7 + flash * 0.7), 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fillStyle = '#0d1730';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, r * 0.58, 0, TAU);
      ctx.strokeStyle = `hsl(${spec.hue} 90% 70% / 0.55)`;
      ctx.lineWidth = 2;
      ctx.stroke();

      if (flash > 0.02) {
        ctx.save();
        ctx.globalAlpha = flash * (0.4 + strength * 0.4);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5 + flash * (2 + strength * 5);
        ctx.beginPath();
        ctx.arc(x, y, spec.r + (1 - flash) * (55 + strength * 110), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    });
  }

  private drawBars(game: Game): void {
    const ctx = this.ctx;

    for (const bar of game.arena.bars) {
      const { spec } = bar;
      const x = bar.body.position.x;
      const y = bar.body.position.y;
      if (!this.visible(x, y, spec.length / 2 + 70)) continue;

      ctx.save();
      ctx.translate(x, y);
      ctx.shadowColor = `hsl(${spec.hue} 100% 65% / 0.9)`;
      ctx.shadowBlur = 22;
      const blade = ctx.createLinearGradient(-spec.length / 2, 0, spec.length / 2, 0);
      blade.addColorStop(0, `hsl(${spec.hue} 90% 45%)`);
      blade.addColorStop(0.3, `hsl(${spec.hue} 95% 68%)`);
      blade.addColorStop(0.5, '#e8fdff');
      blade.addColorStop(0.7, `hsl(${spec.hue} 95% 68%)`);
      blade.addColorStop(1, `hsl(${spec.hue} 90% 45%)`);
      ctx.fillStyle = blade;
      ctx.beginPath();
      ctx.roundRect(
        -spec.length / 2,
        -spec.thickness / 2,
        spec.length,
        spec.thickness,
        spec.thickness / 2,
      );
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPropellers(game: Game): void {
    const ctx = this.ctx;

    for (const prop of game.arena.propellers) {
      const { spec } = prop;
      if (!this.visible(spec.x, spec.y, spec.length / 2 + 60)) continue;

      ctx.save();
      ctx.translate(spec.x, spec.y);

      if (Math.abs(spec.speed) >= 4) {
        ctx.save();
        ctx.rotate(prop.angle - Math.sign(spec.speed) * 0.16);
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = '#65e8ff';
        ctx.beginPath();
        ctx.roundRect(
          -spec.length / 2,
          -spec.thickness / 2,
          spec.length,
          spec.thickness,
          spec.thickness / 2,
        );
        ctx.fill();
        ctx.restore();
      }

      ctx.rotate(prop.angle);
      ctx.shadowColor = 'rgba(80, 226, 255, 0.9)';
      ctx.shadowBlur = 22;
      const blade = ctx.createLinearGradient(-spec.length / 2, 0, spec.length / 2, 0);
      blade.addColorStop(0, '#2f66ff');
      blade.addColorStop(0.28, '#65e8ff');
      blade.addColorStop(0.5, '#d8fbff');
      blade.addColorStop(0.72, '#65e8ff');
      blade.addColorStop(1, '#2f66ff');
      ctx.fillStyle = blade;
      ctx.beginPath();
      ctx.roundRect(
        -spec.length / 2,
        -spec.thickness / 2,
        spec.length,
        spec.thickness,
        spec.thickness / 2,
      );
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(spec.x, spec.y, spec.thickness * 0.85, 0, TAU);
      ctx.fillStyle = '#0a1226';
      ctx.fill();
      ctx.strokeStyle = '#65e8ff';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(spec.x, spec.y, 3.2, 0, TAU);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
  }

  private drawBalls(game: Game): void {
    const ctx = this.ctx;
    const winners = new Set(game.winners);
    const ordered = game.balls
      .slice()
      .sort((a, b) => Number(winners.has(a)) - Number(winners.has(b)));

    for (const ball of ordered) {
      if (!this.visible(ball.body.position.x, ball.body.position.y, 50)) continue;
      const sprite = this.getBallSprite(ball.color);
      const size = sprite.width;
      ctx.drawImage(sprite, ball.body.position.x - size / 2, ball.body.position.y - size / 2);

      // 외곽 블러 없이 선명한 색 링만 표시합니다.
      ctx.beginPath();
      ctx.arc(ball.body.position.x, ball.body.position.y, BALL_RADIUS, 0, TAU);
      ctx.strokeStyle = ball.color;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const ball of ordered) {
      if (!this.visible(ball.body.position.x, ball.body.position.y, 50)) continue;
      const label = String(ball.index);
      // 화면 기준 +5px (카메라 줌과 무관하게 5px 커지도록 보정)
      const baseSize = label.length >= 3 ? BALL_RADIUS * 2.12 : BALL_RADIUS * 2.56;
      const fontSize = baseSize + 5 / this.scale;
      ctx.font = `800 ${fontSize}px ${UI_FONT}`;
      ctx.lineWidth = Math.max(1.6, BALL_RADIUS * 0.14);
      ctx.strokeStyle = 'rgba(5, 9, 20, 0.78)';
      ctx.strokeText(label, ball.body.position.x, ball.body.position.y + 0.5);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, ball.body.position.x, ball.body.position.y + 0.5);
    }
  }

  private drawFinishLine(now: number): void {
    if (!this.visible(420, FINISH_Y, 300)) return;
    const ctx = this.ctx;
    const x1 = 192;
    const x2 = 648;
    const y = FINISH_Y;
    const offset = -(now / 1000) * 90;

    ctx.save();
    ctx.shadowColor = 'rgba(255, 77, 157, 0.9)';
    ctx.shadowBlur = 24;
    const line = ctx.createLinearGradient(x1, 0, x2, 0);
    line.addColorStop(0, 'rgba(66, 232, 255, 0.2)');
    line.addColorStop(0.5, 'rgba(255, 255, 255, 0.95)');
    line.addColorStop(1, 'rgba(255, 77, 157, 0.2)');
    ctx.strokeStyle = line;
    ctx.lineWidth = 5;
    ctx.setLineDash([26, 18]);
    ctx.lineDashOffset = offset;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.font = `800 18px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '8px';
    ctx.fillText('FINISH', 420, y + 30);
    ctx.letterSpacing = '0px';

    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.font = `900 54px ${UI_FONT}`;
    ctx.fillText('BBobGi', 420, 5795);
  }

  private drawConfetti(): void {
    const ctx = this.ctx;
    for (const p of this.confetti) {
      if (!this.visible(p.x, p.y, 30)) continue;
      const alpha = Math.max(0, Math.min(1, p.life / 0.6));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
  }

  private drawSlowMotionVignette(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const inner = Math.min(this.cssW, this.cssH) * 0.3;
    const outer = Math.max(this.cssW, this.cssH) * 0.8;
    const vignette = ctx.createRadialGradient(
      this.cssW / 2,
      this.cssH / 2,
      inner,
      this.cssW / 2,
      this.cssH / 2,
      outer,
    );
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.44)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, this.cssW, this.cssH);
  }

  private drawZoneLabel(): void {
    const section =
      SECTIONS.find((item) => this.camY >= item.y1 && this.camY < item.y2) ??
      SECTIONS[SECTIONS.length - 1];
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `900 10px ${UI_FONT}`;
    ctx.letterSpacing = '2.4px';
    ctx.fillStyle = 'rgba(190, 210, 255, 0.42)';
    ctx.fillText(section.label, 18, this.cssH - 16);
    ctx.letterSpacing = '0px';
  }

  private drawWinnerBadges(game: Game): void {
    if (game.state !== 'finished' || game.winners.length === 0) return;
    const ctx = this.ctx;
    const now = performance.now();

    game.winners.forEach((ball, index) => {
      const x =
        this.cssW / 2 +
        (ball.body.position.x - this.camX) * this.scale +
        this.shakeX;
      const y =
        this.cssH / 2 +
        (ball.body.position.y - this.camY) * this.scale +
        this.shakeY;
      if (x < -40 || x > this.cssW + 40 || y < -40 || y > this.cssH + 40) return;

      const pulse = 1 + Math.sin(now / 210 + index * 0.8) * 0.14;
      const base = BALL_RADIUS * this.scale;

      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, (base + 5) * pulse, 0, TAU);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.shadowColor = ball.color;
      ctx.shadowBlur = 18;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, (base + 9) * pulse, 0, TAU);
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = ball.color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    });
  }

  private getBallSprite(color: string): HTMLCanvasElement {
    const cached = this.sprites.get(color);
    if (cached) return cached;

    const r = BALL_RADIUS;
    const size = Math.ceil(r * 3.2);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext('2d');
    if (!g) throw new Error('Sprite context is unavailable.');
    const cx = size / 2;

    g.save();
    g.beginPath();
    g.arc(cx, cx, r, 0, TAU);
    g.clip();
    const body = g.createRadialGradient(
      cx - r * 0.42,
      cx - r * 0.46,
      r * 0.08,
      cx,
      cx,
      r * 1.15,
    );
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.3, color);
    body.addColorStop(1, 'rgba(0, 0, 0, 0.58)');
    g.fillStyle = body;
    g.fillRect(0, 0, size, size);
    g.restore();

    g.beginPath();
    g.arc(cx, cx, r - 0.5, 0, TAU);
    g.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    g.lineWidth = 0.9;
    g.stroke();

    g.beginPath();
    g.arc(cx - r * 0.34, cx - r * 0.4, r * 0.24, 0, TAU);
    g.fillStyle = 'rgba(255, 255, 255, 0.85)';
    g.fill();

    this.sprites.set(color, canvas);
    return canvas;
  }
}
