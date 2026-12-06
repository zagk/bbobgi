import Matter from 'matter-js';
import { createArena, type Arena, type Propeller } from './arena';
import {
  BALL_RADIUS,
  BUMPER_POWER_BONUS_MAX,
  FINISH_Y,
  MAX_BALL_SPEED,
  MAX_BALLS,
  MIN_BALLS,
  PHYSICS_STEP,
  WORLD,
  ballColor,
} from './config';
import { Renderer } from './renderer';
import { mulberry32, randomSeed, shuffle } from './rng';

const { Engine, Composite, Bodies, Body, Events } = Matter;

export type GameState = 'idle' | 'placing' | 'countdown' | 'running' | 'finished';

export interface Ball {
  index: number;
  color: string;
  body: Matter.Body;
  finished: boolean;
  finishRank: number;
  stuckMs: number;
  progressY: number;
  kicks: number;
}

export interface Snapshot {
  state: GameState;
  finished: number;
  winners: number;
  elapsed: number;
  roundCode: string;
  slowMotion: boolean;
  ballCount: number;
  countdown: number;
}

export interface GameCallbacks {
  onTick?: (snapshot: Snapshot) => void;
  onFinish?: (winners: Ball[], elapsedMs: number) => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export class Game {
  arena: Arena;
  balls: Ball[] = [];
  winners: Ball[] = [];
  state: GameState = 'idle';
  elapsedMs = 0;
  winnerCount = 6;
  roundCode = '----';
  roundToken = 0;
  slowMotion = false;
  climax = false;
  ballCount = 0;
  bumperBonusMax = BUMPER_POWER_BONUS_MAX;
  bumperPowerMax = 18.2;

  private targetTimeScale = 1;
  private timeScale = 1;
  private placingRemaining = 0;
  private countdownRemaining = 0;

  private engine: Matter.Engine;
  private renderer: Renderer;
  private callbacks: GameCallbacks;
  private finishOrder: Ball[] = [];
  private propByBody = new Map<number, Propeller>();
  private accumulator = 0;
  private lastFrame = 0;
  private fastForward = false;
  private slowMotionSpent = false;
  private slowMotionElapsed = 0;

  constructor(
    canvas: HTMLCanvasElement,
    stage: HTMLElement,
    callbacks: GameCallbacks = {},
    minimap?: HTMLCanvasElement,
  ) {
    this.callbacks = callbacks;
    this.engine = Engine.create({
      positionIterations: 8,
      velocityIterations: 6,
      constraintIterations: 2,
    });
    this.engine.gravity.y = 1;
    this.engine.gravity.scale = 0.001;

    this.arena = createArena();
    Composite.add(this.engine.world, this.arena.parts);
    for (const prop of this.arena.propellers) {
      this.propByBody.set(prop.body.id, prop);
    }
    this.updateBumperPowerMax();

    this.renderer = new Renderer(canvas, stage, minimap);
    this.setupCollisions();
    requestAnimationFrame(this.frame);
  }

  start(ballCount: number, winnerCount: number): void {
    const total = clamp(Math.round(ballCount), MIN_BALLS, MAX_BALLS);
    this.winnerCount = clamp(Math.round(winnerCount), 1, total);
    this.updateBumperPowerMax();
    this.clearBalls();
    this.finishOrder = [];
    this.winners = [];
    this.elapsedMs = 0;
    this.accumulator = 0;
    this.resetSliders();
    this.state = 'placing';
    this.ballCount = total;
    this.placingRemaining = 1500;
    this.countdownRemaining = 3000;
    this.roundToken += 1;
    this.slowMotion = false;
    this.climax = false;
    this.slowMotionSpent = false;
    this.slowMotionElapsed = 0;
    this.timeScale = 1;
    this.targetTimeScale = 1;
    this.renderer.resetEffects();

    const seed = randomSeed();
    this.roundCode = (seed % 1679616).toString(36).toUpperCase().padStart(4, '0');
    const rand = mulberry32(seed);

    for (const prop of this.arena.propellers) {
      prop.angle = rand() * Math.PI * 2;
      Body.setAngle(prop.body, prop.angle);
    }

    // 출발 전에는 격자에 정렬하되, 공 번호/색은 매번 랜덤 순서로 섞습니다.
    const cols = Math.min(20, Math.max(1, Math.ceil(Math.sqrt(total * 2.2))));
    const order = shuffle(
      Array.from({ length: total }, (_, i) => i),
      rand,
    );

    for (let slot = 0; slot < total; slot += 1) {
      const ballIndex = order[slot];
      const row = Math.floor(slot / cols);
      const inRow = Math.min(cols, total - row * cols);
      const rowWidth = (inRow - 1) * 44;
      const x = (WORLD.width - rowWidth) / 2 + (slot % cols) * 44;
      const y = 46 + row * 32;
      const body = Bodies.circle(x, y, BALL_RADIUS, {
        label: 'ball',
        restitution: 0.52,
        friction: 0.005,
        frictionStatic: 0,
        frictionAir: 0.0008,
        density: 0.0018,
        slop: 0.015,
      });
      this.balls.push({
        index: ballIndex + 1,
        color: ballColor(ballIndex),
        body,
        finished: false,
        finishRank: 0,
        stuckMs: 0,
        progressY: y,
        kicks: 0,
      });
    }

    Composite.add(
      this.engine.world,
      this.balls.map((ball) => ball.body),
    );
    this.emit();
  }

  randomizeMap(): void {
    this.rebuildArena(true);
  }

  private rebuildArena(random: boolean): void {
    this.clearBalls();
    Composite.remove(this.engine.world, this.arena.parts);
    this.arena = createArena(random);
    Composite.add(this.engine.world, this.arena.parts);

    this.propByBody.clear();
    for (const prop of this.arena.propellers) {
      this.propByBody.set(prop.body.id, prop);
    }

    this.state = 'idle';
    this.winners = [];
    this.finishOrder = [];
    this.elapsedMs = 0;
    this.accumulator = 0;
    this.fastForward = false;
    this.winnerCount = 6;
    this.ballCount = 0;
    this.placingRemaining = 0;
    this.countdownRemaining = 0;
    this.slowMotion = false;
    this.climax = false;
    this.slowMotionSpent = false;
    this.slowMotionElapsed = 0;
    this.timeScale = 1;
    this.targetTimeScale = 1;
    this.roundCode = '----';
    this.roundToken += 1;
    this.updateBumperPowerMax();
    this.renderer.resetEffects();
    this.emit();
  }

  private updateBumperPowerMax(): void {
    const maxBase = this.arena.bumperSpecs.reduce(
      (max, spec) => Math.max(max, spec.power),
      1,
    );
    this.bumperPowerMax = maxBase + this.bumperBonusMax;
  }

  /** 테스트/디버깅용: 지정한 시간만큼 즉시 진행합니다. */
  advance(ms: number): void {
    let remaining = Math.max(0, ms);

    if (this.state === 'placing') {
      const used = Math.min(remaining, this.placingRemaining);
      this.placingRemaining -= used;
      remaining -= used;
      if (this.placingRemaining <= 0) {
        this.placingRemaining = 0;
        this.state = 'countdown';
        this.countdownRemaining = 3000;
      }
    }

    if (this.state === 'countdown') {
      const used = Math.min(remaining, this.countdownRemaining);
      this.countdownRemaining -= used;
      remaining -= used;
      if (this.countdownRemaining <= 0) {
        this.countdownRemaining = 0;
        this.state = 'running';
        this.elapsedMs = 0;
        this.accumulator = 0;
      }
    }

    if (this.state === 'running') {
      const steps = Math.min(4000, Math.ceil(remaining / PHYSICS_STEP));
      for (let i = 0; i < steps; i += 1) {
        this.rotatePropellers(PHYSICS_STEP);
        this.moveSliders();
        Engine.update(this.engine, PHYSICS_STEP);
        this.afterStep(PHYSICS_STEP);
        if (this.state !== 'running') break;
      }
    }

    this.renderer.draw(this, performance.now());
    this.emit();
  }

  reset(): void {
    this.clearBalls();
    this.state = 'idle';
    this.winners = [];
    this.finishOrder = [];
    this.elapsedMs = 0;
    this.accumulator = 0;
    this.fastForward = false;
    this.winnerCount = 6;
    this.ballCount = 0;
    this.placingRemaining = 0;
    this.countdownRemaining = 0;
    this.slowMotion = false;
    this.climax = false;
    this.slowMotionSpent = false;
    this.slowMotionElapsed = 0;
    this.timeScale = 1;
    this.targetTimeScale = 1;
    this.roundCode = '----';
    this.resetSliders();
    this.renderer.resetEffects();
    this.emit();
  }

  setFastForward(value: boolean): void {
    this.fastForward = value;
  }

  getSnapshot(): Snapshot {
    return {
      state: this.state,
      finished: this.finishOrder.length,
      winners: this.winnerCount,
      elapsed: this.elapsedMs,
      roundCode: this.roundCode,
      slowMotion: this.slowMotion,
      ballCount: this.ballCount,
      countdown:
        this.state === 'countdown' ? Math.ceil(this.countdownRemaining / 1000) : 0,
    };
  }

  private emit(): void {
    this.callbacks.onTick?.(this.getSnapshot());
  }

  private clearBalls(): void {
    if (this.balls.length > 0) {
      Composite.remove(
        this.engine.world,
        this.balls.map((ball) => ball.body),
      );
    }
    this.balls = [];
  }

  private frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    const dt = this.lastFrame > 0 ? Math.min(now - this.lastFrame, 64) : 16.7;
    this.lastFrame = now;

    this.renderer.updateEffects(dt);

    if (this.state === 'placing') {
      this.placingRemaining -= dt;
      if (this.placingRemaining <= 0) {
        this.placingRemaining = 0;
        this.state = 'countdown';
        this.countdownRemaining = 3000;
      }
    } else if (this.state === 'countdown') {
      this.countdownRemaining -= dt;
      if (this.countdownRemaining <= 0) {
        this.countdownRemaining = 0;
        this.state = 'running';
        this.elapsedMs = 0;
        this.accumulator = 0;
      }
    } else if (this.state === 'running') {
      this.timeScale +=
        (this.targetTimeScale - this.timeScale) * Math.min(1, (dt / 1000) * 8);
      this.accumulator += dt * (this.fastForward ? 3 : 1) * this.timeScale;
      let steps = 0;
      while (this.accumulator >= PHYSICS_STEP && steps < 12) {
        this.rotatePropellers(PHYSICS_STEP);
        this.moveSliders();
        Engine.update(this.engine, PHYSICS_STEP);
        this.afterStep(PHYSICS_STEP);
        this.accumulator -= PHYSICS_STEP;
        steps += 1;
        if (this.state !== 'running') break;
      }
      if (steps >= 12) this.accumulator = 0;
    }

    this.renderer.draw(this, now);
    this.emit();
  };

  private rotatePropellers(dtMs: number): void {
    const dt = dtMs / 1000;
    for (const prop of this.arena.propellers) {
      prop.angle += prop.spec.speed * dt;
      Body.setAngle(prop.body, prop.angle);
    }
  }

  /** 결승 게이트의 이동 범퍼와 가로 막대를 현재 시뮬레이션 시간에 맞춰 이동합니다. */
  private moveSliders(): void {
    const t = this.elapsedMs / 1000;
    for (const slider of this.arena.sliders) {
      const { spec, body } = slider;
      const offset = Math.sin(t * spec.speed + spec.phase) * spec.travel;
      Body.setPosition(body, {
        x: spec.axis === 'y' ? spec.x : spec.x + offset,
        y: spec.axis === 'y' ? spec.y + offset : spec.y,
      });
    }
    for (const bar of this.arena.bars) {
      const offset = Math.sin(t * bar.spec.speed + bar.spec.phase) * bar.spec.travel;
      Body.setPosition(bar.body, { x: bar.spec.x, y: bar.spec.y + offset });
    }
  }

  private resetSliders(): void {
    for (const slider of this.arena.sliders) {
      Body.setPosition(slider.body, { x: slider.spec.x, y: slider.spec.y });
    }
    for (const bar of this.arena.bars) {
      Body.setPosition(bar.body, { x: bar.spec.x, y: bar.spec.y });
    }
  }

  private afterStep(dtMs: number): void {
    this.elapsedMs += dtMs;
    this.clampSpeeds();
    this.containBalls();
    this.updateSlowMotion();
    this.updateSlowMotionLimit(dtMs);
    this.checkFinishLine();
    if (this.state !== 'running') return;

    this.rescueStuckBalls(dtMs);

    if (this.elapsedMs >= 45000) this.forceFinish();
  }

  private updateSlowMotion(): void {
    if (this.slowMotion || this.slowMotionSpent) return;

    const remainingSlots = this.winnerCount - this.finishOrder.length;
    const remainingBalls = this.balls.reduce(
      (count, ball) => count + (ball.finished ? 0 : 1),
      0,
    );
    if (remainingSlots > 3 && remainingBalls > 3) return;
    if (remainingBalls === 0) return;

    // 결승선 바로 직전(약 220px)에 들어왔을 때만 슬로우 모션을 켭니다.
    const nearFinish = this.balls.some(
      (ball) => !ball.finished && ball.body.position.y >= FINISH_Y - 220,
    );
    if (!nearFinish) return;

    this.climax = true;
    this.slowMotion = true;
    this.slowMotionElapsed = 0;
    this.targetTimeScale = 0.28;
  }

  private updateSlowMotionLimit(dtMs: number): void {
    if (!this.slowMotion) return;
    this.slowMotionElapsed += dtMs;
    if (this.slowMotionElapsed >= 2500) {
      this.slowMotion = false;
      this.slowMotionSpent = true;
      this.targetTimeScale = 1;
    }
  }

  private setBallVelocity(ballBody: Matter.Body, vx: number, vy: number): void {
    const speed = Math.hypot(vx, vy);
    const scale = speed > MAX_BALL_SPEED ? MAX_BALL_SPEED / speed : 1;
    Body.setVelocity(ballBody, { x: vx * scale, y: vy * scale });
  }

  private clampSpeeds(): void {
    for (const ball of this.balls) {
      const velocity = ball.body.velocity;
      this.setBallVelocity(ball.body, velocity.x, velocity.y);
    }
  }

  private containBalls(): void {
    const radius = BALL_RADIUS;
    const minX = 20 + radius + 2;
    const maxX = WORLD.width - 20 - radius - 2;
    const minY = radius + 10;
    const maxY = 5800 - radius;
    const chuteMinX = 190 + radius;
    const chuteMaxX = 650 - radius;

    for (const ball of this.balls) {
      const p = ball.body.position;
      const v = ball.body.velocity;
      let x = p.x;
      let y = p.y;
      let vx = v.x;
      let vy = v.y;
      let corrected = false;

      if (y > 5480) {
        if (x < chuteMinX) {
          x = chuteMinX;
          vx = Math.abs(vx) * 0.4 + 1;
          corrected = true;
        } else if (x > chuteMaxX) {
          x = chuteMaxX;
          vx = -Math.abs(vx) * 0.4 - 1;
          corrected = true;
        }
      }

      if (x < minX) {
        x = minX;
        vx = Math.abs(vx) * 0.4;
        corrected = true;
      } else if (x > maxX) {
        x = maxX;
        vx = -Math.abs(vx) * 0.4;
        corrected = true;
      }

      if (y > maxY) {
        y = maxY;
        vy = -Math.abs(vy) * 0.3;
        corrected = true;
      } else if (y < minY) {
        y = minY;
        vy = Math.abs(vy) * 0.2;
        corrected = true;
      }

      if (corrected) {
        Body.setPosition(ball.body, { x, y });
        Body.setVelocity(ball.body, { x: vx, y: vy });
      }
    }
  }

  private checkFinishLine(): void {
    const crossing = this.balls.filter(
      (ball) =>
        !ball.finished &&
        ball.body.position.y >= FINISH_Y &&
        ball.body.position.x > 190 &&
        ball.body.position.x < 650,
    );
    if (crossing.length === 0) return;

    crossing.sort((a, b) => b.body.position.y - a.body.position.y);
    for (const ball of crossing) {
      ball.finished = true;
      ball.finishRank = this.finishOrder.length + 1;
      this.finishOrder.push(ball);
    }

    if (this.finishOrder.length >= this.winnerCount) this.endRound();
  }

  private rescueStuckBalls(dtMs: number): void {
    for (const ball of this.balls) {
      if (ball.finished) continue;
      const y = ball.body.position.y;

      if (y > ball.progressY + 12) {
        ball.progressY = y;
        ball.stuckMs = 0;
        ball.kicks = 0;
        continue;
      }

      ball.stuckMs += dtMs;
      if (ball.stuckMs < 1800) continue;

      ball.stuckMs = 0;
      ball.kicks += 1;
      ball.progressY = y;

      if (ball.kicks >= 5) {
        Body.setPosition(ball.body, {
          x: clamp(
            ball.body.position.x + (Math.random() - 0.5) * 120,
            60,
            WORLD.width - 60,
          ),
          y: Math.max(280, y - 70),
        });
      }

      const kick = 6 + ball.kicks * 3;
      Body.setVelocity(ball.body, {
        x: (Math.random() - 0.5) * kick,
        y: -3 - Math.random() * 4,
      });
    }
  }

  private forceFinish(): void {
    const remaining = this.balls
      .filter((ball) => !ball.finished)
      .sort((a, b) => b.body.position.y - a.body.position.y);

    for (const ball of remaining) {
      if (this.finishOrder.length >= this.winnerCount) break;
      ball.finished = true;
      ball.finishRank = this.finishOrder.length + 1;
      this.finishOrder.push(ball);
    }

    if (this.finishOrder.length > 0) {
      this.winnerCount = Math.min(this.winnerCount, this.finishOrder.length);
      this.endRound();
    }
  }

  private endRound(): void {
    if (this.state !== 'running') return;
    this.state = 'finished';
    this.accumulator = 0;
    this.slowMotion = false;
    this.climax = false;
    this.slowMotionSpent = false;
    this.slowMotionElapsed = 0;
    this.targetTimeScale = 1;
    this.timeScale = 1;
    this.winners = this.finishOrder.slice(0, this.winnerCount);
    this.renderer.celebrate(this.winners);
    this.callbacks.onFinish?.(this.winners.slice(), this.elapsedMs);
  }

  private setupCollisions(): void {
    Events.on(this.engine, 'collisionStart', (event) => {
      if (this.state !== 'running') return;

      for (const pair of event.pairs) {
        const a = pair.bodyA;
        const b = pair.bodyB;

        let ballBody: Matter.Body | null = null;
        let other: Matter.Body | null = null;
        if (a.label === 'ball') {
          ballBody = a;
          other = b;
        } else if (b.label === 'ball') {
          ballBody = b;
          other = a;
        }
        if (!ballBody || !other) continue;

        if (other.label === 'bumper') {
          this.hitBumper(ballBody, other);
        } else if (other.label === 'bar') {
          this.hitBar(ballBody, other);
        } else if (other.label === 'propeller') {
          this.hitPropeller(ballBody, other);
        }
      }
    });
  }

  private hitBumper(ballBody: Matter.Body, bumper: Matter.Body): void {
    const index = this.arena.bumpers.indexOf(bumper);
    if (index < 0) return;

    const dx = ballBody.position.x - bumper.position.x;
    const dy = ballBody.position.y - bumper.position.y;
    const distance = Math.hypot(dx, dy) || 1;

    // 범퍼 기본값(5.2~8.2) + 0~랜덤 최대치
    const base = this.arena.bumperSpecs[index].power;
    const power = base + Math.random() * this.bumperBonusMax;

    this.setBallVelocity(
      ballBody,
      ballBody.velocity.x + (dx / distance) * power,
      ballBody.velocity.y + (dy / distance) * power,
    );
    this.renderer.flashBumper(bumper.id, power, this.bumperPowerMax);
  }

  private hitBar(ballBody: Matter.Body, barBody: Matter.Body): void {
    const bar = this.arena.bars.find((item) => item.body === barBody);
    if (!bar) return;

    // 막대는 가로로 길기 때문에, 공이 위에서 맞으면 위로, 아래에서 맞으면 아래로 튕깁니다.
    const offsetX = ballBody.position.x - barBody.position.x;
    const edge = Math.max(-1, Math.min(1, offsetX / (bar.spec.length / 2)));
    const side = Math.sign(ballBody.position.y - barBody.position.y) || -1;
    const power = 7.5 + Math.random() * 4.5;

    this.setBallVelocity(
      ballBody,
      ballBody.velocity.x * 0.5 + edge * 3.2,
      side * power + ballBody.velocity.y * 0.15,
    );
  }

  private hitPropeller(ballBody: Matter.Body, propellerBody: Matter.Body): void {
    const prop = this.propByBody.get(propellerBody.id);
    if (!prop) return;

    const dx = ballBody.position.x - prop.spec.x;
    const dy = ballBody.position.y - prop.spec.y;
    const distance = Math.hypot(dx, dy) || 1;
    const omega = prop.spec.speed;
    const tangentX = (-omega * dy) / 60;
    const tangentY = (omega * dx) / 60;

    this.setBallVelocity(
      ballBody,
      ballBody.velocity.x * 0.35 + tangentX * 0.85 + (dx / distance) * 2.2,
      ballBody.velocity.y * 0.35 + tangentY * 0.85 + (dy / distance) * 2.2,
    );
  }
}
