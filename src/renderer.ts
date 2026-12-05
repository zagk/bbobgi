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
  maxLife: number;
}

const SECTIONS = [
  { y1: 0, y2: 240, label: 'DROP' },
  { y1: 240, y2: 580, label: 'PINBALL' },
  { y1: 580, y2: 950, label: 'PLINKO' },
  { y1: 950, y2: 1180, label: 'PINBALL' },
  { y1: 1180, y2: 1390, label: 'PLINKO' },
  { y1: 1390, y2: 1660, label: 'FINISH' },
];

export class Renderer {
  private canvas: HTMLCanvasElement;
  private stage: HTMLElement;
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private cssW = 0;
  private cssH = 0;
  private scale = 1;
  private ox = 0;
  private oy = 0;
  private cameraY = 0;
  private lastRoundToken = -1;
  private lastDrawAt = 0;

  private sprites = new Map<string, HTMLCanvasElement>();
  private bumperFlash = new Map<number, number>();
  private confetti: Confetto[] = [];
  private flash = 0;

  constructor(canvas: HTMLCanvasElement, stage: HTMLElement) {
    this.canvas = canvas;
    this.stage = stage;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is unavailable.');
    this.ctx = ctx;
  }

  flashBumper(id: number): void {
    this.bumperFlash.set(id, 1);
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
    for (let i = 0; i < 200; i += 1) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
      const speed = 160 + Math.random() * 680;
      this.confetti.push({
        x: 200 + Math.random() * 440,
        y: FINISH_Y - Math.random() * 30,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        rot: Math.random() * TAU,
        vr: (Math.random() - 0.5) * 18,
        size: 4 + Math.random() * 7,
        color: palette[Math.floor(Math.random() * palette.length)],
        life: 1.6 + Math.random() * 1.6,
        maxLife: 3.2,
      });
    }
  }

  resetEffects(): void {
    this.confetti.length = 0;
    this.bumperFlash.clear();
    this.flash = 0;
  }

  updateEffects(dtMs: number): void {
    const dt = Math.min(dtMs, 50) / 1000;

    for (const [id, value] of this.bumperFlash) {
      const next = value - dt * 4.5;
      if (next <= 0) this.bumperFlash.delete(id);
      else this.bumperFlash.set(id, next);
    }

    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.0);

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

    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);

    // 세로 화면(모바일)에서는 맵을 폭에 맞춰 확대하고 카메라가 구슬을 따라갑니다.
    const pad = 3;
    const fitScale = Math.min(
      (this.cssW - pad * 2) / WORLD.width,
      (this.cssH - pad * 2) / WORLD.height,
    );
    const coverScale = Math.max(
      (this.cssW - pad * 2) / WORLD.width,
      (this.cssH - pad * 2) / WORLD.height,
    );
    const useCover = this.cssW / this.cssH > (WORLD.width / WORLD.height) * 1.1;
    const scale = useCover ? coverScale : fitScale;
    this.scale = scale;
    this.ox = (this.cssW - WORLD.width * scale) / 2;
    this.oy = useCover ? 0 : (this.cssH - WORLD.height * scale) / 2;

    if (game.roundToken !== this.lastRoundToken) {
      this.lastRoundToken = game.roundToken;
      this.cameraY = 0;
    }

    if (useCover) {
      const viewHeight = this.cssH / scale;
      const maxCamera = Math.max(0, WORLD.height - viewHeight);
      let focus = 0;
      for (const ball of game.balls) {
        focus = Math.max(focus, ball.body.position.y);
      }
      const target = Math.min(maxCamera, Math.max(0, focus - viewHeight * 0.62));
      const dt = this.lastDrawAt ? Math.min((now - this.lastDrawAt) / 1000, 0.05) : 0.016;
      this.cameraY += (target - this.cameraY) * Math.min(1, dt * 6);
      this.cameraY = Math.max(0, Math.min(maxCamera, this.cameraY));
    } else {
      this.cameraY = 0;
    }
    this.lastDrawAt = now;

    ctx.save();
    ctx.translate(this.ox, this.oy);
    ctx.scale(scale, scale);
    ctx.translate(0, -this.cameraY);

    if (!useCover) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(2, 2, WORLD.width - 4, WORLD.height - 4, 30);
      ctx.clip();
    }

    this.drawBackground(now);
    this.drawStatic(game);
    this.drawPropellers(game);
    this.drawBalls(game);
    this.drawFinishLine(now);
    this.drawConfetti();

    if (!useCover) {
      ctx.restore();

      ctx.beginPath();
      ctx.roundRect(2, 2, WORLD.width - 4, WORLD.height - 4, 30);
      ctx.strokeStyle = 'rgba(120, 156, 255, 0.22)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    ctx.restore();

    this.drawWinnerBadges(game);

    if (this.flash > 0) {
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = `rgba(255, 255, 255, ${this.flash * 0.16})`;
      ctx.fillRect(0, 0, this.cssW, this.cssH);
    }
  }

  private drawBackground(now: number): void {
    const ctx = this.ctx;
    const gradient = ctx.createLinearGradient(0, 0, 0, WORLD.height);
    gradient.addColorStop(0, '#0b1228');
    gradient.addColorStop(0.5, '#080d1d');
    gradient.addColorStop(1, '#100c22');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    const t = now / 1000;
    const glowA = ctx.createRadialGradient(
      180 + Math.sin(t * 0.32) * 70,
      300,
      0,
      220,
      330,
      440,
    );
    glowA.addColorStop(0, 'rgba(66, 232, 255, 0.11)');
    glowA.addColorStop(1, 'rgba(66, 232, 255, 0)');
    ctx.fillStyle = glowA;
    ctx.fillRect(0, 0, WORLD.width, 950);

    const glowB = ctx.createRadialGradient(
      660 + Math.cos(t * 0.27) * 60,
      1240,
      0,
      620,
      1260,
      500,
    );
    glowB.addColorStop(0, 'rgba(255, 77, 157, 0.10)');
    glowB.addColorStop(1, 'rgba(255, 77, 157, 0)');
    ctx.fillStyle = glowB;
    ctx.fillRect(0, 700, WORLD.width, WORLD.height - 700);

    // 도트 그리드
    ctx.fillStyle = 'rgba(150, 185, 255, 0.075)';
    for (let x = 44; x < WORLD.width; x += 56) {
      for (let y = 44; y < WORLD.height; y += 56) {
        ctx.fillRect(x, y, 1.6, 1.6);
      }
    }

    // 섹션 구분
    ctx.save();
    for (const section of SECTIONS) {
      if (section.y1 > 0) {
        const line = ctx.createLinearGradient(20, 0, WORLD.width - 20, 0);
        line.addColorStop(0, 'rgba(130, 165, 255, 0)');
        line.addColorStop(0.5, 'rgba(130, 165, 255, 0.16)');
        line.addColorStop(1, 'rgba(130, 165, 255, 0)');
        ctx.fillStyle = line;
        ctx.fillRect(20, section.y1 - 1, WORLD.width - 40, 2);
      }

      const mid = (section.y1 + section.y2) / 2;
      ctx.save();
      ctx.translate(62, Math.min(WORLD.height - 40, mid));
      ctx.rotate(-Math.PI / 2);
      ctx.font = `800 19px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(160, 190, 255, 0.10)';
      ctx.letterSpacing = '5px';
      ctx.fillText(section.label, 0, 0);
      ctx.restore();
    }
    ctx.restore();

    // 결승 존 틴트
    const finishTint = ctx.createLinearGradient(0, 1390, 0, WORLD.height);
    finishTint.addColorStop(0, 'rgba(255, 77, 157, 0)');
    finishTint.addColorStop(1, 'rgba(255, 77, 157, 0.08)');
    ctx.fillStyle = finishTint;
    ctx.fillRect(20, 1390, WORLD.width - 40, WORLD.height - 1390);
  }

  private drawStatic(game: Game): void {
    const ctx = this.ctx;

    for (const wall of game.arena.walls) {
      const v = wall.vertices;
      ctx.beginPath();
      ctx.moveTo(v[0].x, v[0].y);
      for (let i = 1; i < v.length; i += 1) ctx.lineTo(v[i].x, v[i].y);
      ctx.closePath();

      const isTail = wall.position.y > 940;
      const fill = ctx.createLinearGradient(0, wall.position.y - 30, 0, wall.position.y + 30);
      fill.addColorStop(0, isTail ? '#23335f' : '#1b2748');
      fill.addColorStop(1, isTail ? '#16203d' : '#131c36');
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = isTail ? 'rgba(120, 190, 255, 0.34)' : 'rgba(105, 140, 220, 0.30)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    for (const peg of game.arena.pegs) {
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

    game.arena.bumpers.forEach((bumper, index) => {
      const spec = game.arena.bumperSpecs[index];
      const x = bumper.position.x;
      const y = bumper.position.y;
      const r = spec.r;
      const flash = this.bumperFlash.get(bumper.id) ?? 0;
      const color = `hsl(${spec.hue} 95% 66%)`;

      const glow = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * (1.6 + flash * 0.6));
      glow.addColorStop(0, color);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.globalAlpha = 0.16 + flash * 0.3;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, r * (1.6 + flash * 0.6), 0, TAU);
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

      ctx.beginPath();
      ctx.arc(x - r * 0.28, y - r * 0.32, r * 0.16, 0, TAU);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.fill();

      if (flash > 0.02) {
        ctx.beginPath();
        ctx.arc(x, y, r + 4 + flash * 8, 0, TAU);
        ctx.strokeStyle = `rgba(255, 255, 255, ${flash * 0.7})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    });
  }

  private drawPropellers(game: Game): void {
    const ctx = this.ctx;
    for (const prop of game.arena.propellers) {
      const { spec } = prop;
      ctx.save();
      ctx.translate(spec.x, spec.y);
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

      ctx.fillStyle = 'rgba(11, 20, 42, 0.55)';
      ctx.beginPath();
      ctx.roundRect(-spec.length / 2 + 8, -2, spec.length - 16, 4, 2);
      ctx.fill();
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
      const sprite = this.getBallSprite(ball.color);
      const size = sprite.width;
      ctx.drawImage(sprite, ball.body.position.x - size / 2, ball.body.position.y - size / 2);
    }
  }

  private drawFinishLine(now: number): void {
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

    ctx.fillStyle = 'rgba(255, 255, 255, 0.17)';
    ctx.font = `800 18px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '8px';
    ctx.fillText('FINISH', 420, y + 30);
    ctx.letterSpacing = '0px';

    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.font = `900 54px ${UI_FONT}`;
    ctx.fillText('BBobGi', 420, 1580);
  }

  private drawConfetti(): void {
    const ctx = this.ctx;
    for (const p of this.confetti) {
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

  private drawWinnerBadges(game: Game): void {
    if (game.state !== 'finished' || game.winners.length === 0) return;
    const ctx = this.ctx;
    const now = performance.now();

    game.winners.forEach((ball, index) => {
      const x = this.ox + ball.body.position.x * this.scale;
      const y = this.oy + (ball.body.position.y - this.cameraY) * this.scale;
      const pulse = 1 + Math.sin(now / 220 + index * 0.8) * 0.13;

      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, 13 * pulse, 0, TAU);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.shadowColor = ball.color;
      ctx.shadowBlur = 18;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, 17.5 * pulse, 0, TAU);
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
    const size = Math.ceil(r * 8);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext('2d');
    if (!g) throw new Error('Sprite context is unavailable.');
    const cx = size / 2;

    g.save();
    g.globalAlpha = 0.34;
    const glow = g.createRadialGradient(cx, cx, r * 0.4, cx, cx, r * 3.4);
    glow.addColorStop(0, color);
    glow.addColorStop(0.55, color);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(cx, cx, r * 3.4, 0, TAU);
    g.fill();
    g.restore();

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
    body.addColorStop(0.32, color);
    body.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
    g.fillStyle = body;
    g.fillRect(0, 0, size, size);
    g.restore();

    g.beginPath();
    g.arc(cx, cx, r - 0.5, 0, TAU);
    g.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    g.lineWidth = 0.9;
    g.stroke();

    g.beginPath();
    g.arc(cx - r * 0.34, cx - r * 0.4, r * 0.28, 0, TAU);
    g.fillStyle = 'rgba(255, 255, 255, 0.85)';
    g.fill();

    this.sprites.set(color, canvas);
    return canvas;
  }
}
