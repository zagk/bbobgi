import Matter from 'matter-js';
import { WORLD } from './config';

const { Bodies } = Matter;

export interface BumperSpec {
  x: number;
  y: number;
  r: number;
  hue: number;
  /** 기본 힘. 실제 힘은 이 값 + 0~10 랜덤 (최대 18.2) */
  power: number;
}

export interface MovingBumperSpec extends BumperSpec {
  /** 왕복 이동 폭(px) */
  travel: number;
  /** rad/s, 음수면 반대 방향 */
  speed: number;
  /** 시작 위상(rad) */
  phase: number;
  /** 이동 축. 기본은 좌우('x'), 'y'면 위아래로 왕복 */
  axis?: 'x' | 'y';
}

export interface MovingBarSpec {
  x: number;
  y: number;
  length: number;
  thickness: number;
  hue: number;
  /** 위아래로 움직이는 폭(px) */
  travel: number;
  /** rad/s, 음수면 반대 방향 */
  speed: number;
  /** 시작 위상(rad) */
  phase: number;
}

export interface MovingBar {
  spec: MovingBarSpec;
  body: Matter.Body;
}

export interface PropellerSpec {
  x: number;
  y: number;
  length: number;
  thickness: number;
  /** rad/s, 음수면 반대 방향 */
  speed: number;
}

export interface PegRowSpec {
  y: number;
  cols: number;
  offset: number;
  gap?: number;
}

export interface WallSpec {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness?: number;
}

export interface Propeller {
  spec: PropellerSpec;
  body: Matter.Body;
  angle: number;
}

export interface Arena {
  walls: Matter.Body[];
  pegs: Matter.Body[];
  bumpers: Matter.Body[];
  propellers: Propeller[];
  parts: Matter.Body[];
  bumperSpecs: BumperSpec[];
  pegSpecs: Array<{ x: number; y: number; r: number }>;
  sliders: Array<{ spec: MovingBumperSpec; body: Matter.Body }>;
  bars: MovingBar[];
}

/* ------------------------------------------------------------------ *
 * 맵 요소 정의
 * - 배열에 한 줄씩 추가하면 그대로 맵에 반영됩니다.
 * - BUMPERS: 동그란 범퍼(팝 범퍼) / PROPELLERS: 회전 프로펠러
 * - PEG_ROWS: 플린코 못 / WALLS: 벽·펀널
 * ------------------------------------------------------------------ */

export const BUMPERS: BumperSpec[] = [];
export const PROPELLERS: PropellerSpec[] = [];
export const PEG_ROWS: PegRowSpec[] = [];
export const WALLS: WallSpec[] = [];

function bumper(x: number, y: number, r: number, hue: number, power: number): void {
  BUMPERS.push({ x, y, r, hue, power });
}

function propeller(
  x: number,
  y: number,
  length: number,
  thickness: number,
  speed: number,
): void {
  PROPELLERS.push({ x, y, length, thickness, speed });
}

// 범퍼 크기: 18 / 20 / 22 / 24 / 26 / 28 / 30 / 34 / 36 / 38 / 40 / 44 / 46 / 52 / 54
// 프로펠러 속도: 1.6 ~ 7.0 rad/s (작을수록 느림, 음수는 반대 회전)

/* ------------------------------- ACT 1 ------------------------------- */

bumper(150, 330, 38, 330, 6.5);
bumper(420, 285, 22, 190, 5.5);
bumper(690, 345, 46, 45, 7.0);
bumper(275, 480, 28, 190, 6.0);
bumper(565, 505, 18, 330, 5.2);
bumper(420, 575, 52, 270, 8.0);

propeller(420, 390, 300, 18, 2.3);
propeller(160, 540, 210, 16, -1.6);
propeller(700, 550, 220, 16, 4.4);

/* ------------------------------- ACT 2 ------------------------------- */

bumper(165, 1320, 46, 190, 7.0);
bumper(430, 1270, 26, 330, 5.8);
bumper(690, 1340, 20, 45, 5.4);
bumper(255, 1490, 18, 270, 5.2);
bumper(600, 1510, 38, 190, 6.5);
bumper(420, 1600, 54, 330, 8.2);

propeller(420, 1390, 320, 18, -2.5);
propeller(180, 1540, 230, 16, 5.2);
propeller(700, 1560, 240, 16, -3.2);

/* ------------------------------- ACT 3 ------------------------------- */

bumper(150, 2330, 28, 45, 6.0);
bumper(400, 2270, 46, 270, 7.2);
bumper(690, 2340, 36, 190, 6.6);
bumper(300, 2480, 22, 330, 5.5);
bumper(600, 2500, 44, 45, 7.0);
bumper(420, 2590, 18, 190, 5.2);

propeller(420, 2410, 300, 18, 3.0);
propeller(150, 2530, 210, 16, -5.0);
propeller(700, 2590, 230, 16, 1.8);

/* ----------------------------- GAUNTLET ----------------------------- */

bumper(150, 3230, 30, 190, 6.2);
bumper(690, 3260, 36, 45, 6.6);
bumper(420, 3380, 26, 330, 5.8);
bumper(280, 3540, 40, 270, 6.8);
bumper(560, 3580, 30, 160, 6.2);
bumper(420, 3700, 34, 190, 6.4);
bumper(680, 3910, 22, 45, 5.4);
bumper(140, 3870, 26, 330, 5.8);
bumper(420, 3920, 28, 270, 6.0);

propeller(420, 3300, 190, 10, 2.8);
propeller(200, 3440, 220, 16, -4.6);
propeller(640, 3500, 240, 16, 3.6);
propeller(420, 3620, 340, 18, -2.2);
propeller(200, 3760, 260, 16, 5.4);
propeller(640, 3820, 280, 16, -3.0);

/* ---------------- DENSE FINISH BUMPERS (toggle) -------------------- */
/* 결승선 바로 앞을 좁게 만드는 밀집 범퍼 세트 */

export const DENSE_FINISH_BUMPERS: BumperSpec[] = [
  // 가운데 1개 + 좌우 대칭 2쌍 = 총 5개
  { x: 420, y: 5435, r: 22, hue: 190, power: 6.0 },
  { x: 240, y: 5505, r: 16, hue: 330, power: 5.6 },
  { x: 600, y: 5505, r: 16, hue: 330, power: 5.6 },
  { x: 340, y: 5550, r: 14, hue: 270, power: 5.4 },
  { x: 500, y: 5550, r: 14, hue: 270, power: 5.4 },
];

/* --------------------- FINISH GATE (좌우 이동 범퍼) ------------------- */
/* 결승선 위 300px 구간에서 좌우로 왕복하는 범퍼 3개 */

export const MOVING_BUMPERS: MovingBumperSpec[] = [
  // travel = 400 - r → 범퍼 가장자리가 좌우 벽(20 / 820)까지 닿습니다.
  { x: 420, y: 5170, r: 36, hue: 190, power: 7.0, travel: 364, speed: 1.68, phase: 0 },
  { x: 420, y: 5270, r: 32, hue: 330, power: 6.6, travel: 368, speed: -1.38, phase: Math.PI * 0.7 },
  { x: 420, y: 5370, r: 28, hue: 45, power: 6.2, travel: 372, speed: 1.98, phase: Math.PI * 1.4 },
];

/* ------------------- FINISH GATE (상하 이동 가로 막대) ------------------- */
/* 좌우 이동 범퍼 위 300px 구간에 간격을 두고 배치된 짧은 가로 막대 5개 */

export const MOVING_BARS: MovingBarSpec[] = [
  { x: 120, y: 4960, length: 80, thickness: 10, hue: 190, travel: 85, speed: 1.2, phase: 0 },
  { x: 270, y: 4960, length: 80, thickness: 10, hue: 190, travel: 95, speed: -1.45, phase: 1.25 },
  { x: 420, y: 4960, length: 80, thickness: 10, hue: 190, travel: 90, speed: 1.6, phase: 2.5 },
  { x: 570, y: 4960, length: 80, thickness: 10, hue: 190, travel: 95, speed: -1.25, phase: 3.75 },
  { x: 720, y: 4960, length: 80, thickness: 10, hue: 190, travel: 85, speed: 1.05, phase: 5.0 },
];

/* ----------------------- FINISH BUMPER FIELD ------------------------ */
/* 결승선 바로 위, 마지막 변수 구간 */

bumper(420, 4440, 54, 330, 8.2);
bumper(160, 4460, 34, 190, 6.6);
bumper(680, 4470, 40, 45, 7.0);
bumper(300, 4540, 24, 270, 5.8);
bumper(560, 4550, 30, 160, 6.2);
bumper(120, 4630, 20, 330, 5.4);
bumper(720, 4635, 22, 45, 5.6);
bumper(420, 4700, 40, 190, 7.4);

propeller(280, 4430, 110, 12, 5.2);
propeller(560, 4435, 130, 12, -4.6);
propeller(180, 4530, 90, 12, -6.0);
propeller(660, 4535, 120, 12, 5.6);
propeller(420, 4610, 150, 12, -5.0);
propeller(320, 4690, 100, 12, 6.4);

/* ------------------- FINISH LINE JUST ABOVE ------------------------- */
/* 결승선 바로 위의 마지막 범퍼 + 초고속 소형 프로펠러 */

bumper(300, 5490, 20, 330, 7.2);
bumper(540, 5490, 20, 190, 7.2);
propeller(420, 5535, 90, 12, 7.0);

/* ----------------------------- PLINKO ------------------------------ */

function addPlinko(startY: number): void {
  for (let i = 0; i < 6; i += 1) {
    PEG_ROWS.push({
      y: startY + i * 74,
      cols: i % 2 === 0 ? 11 : 10,
      offset: i % 2 === 0 ? 0 : 30,
    });
  }
}

addPlinko(720);
addPlinko(1720);
addPlinko(2720);
addPlinko(4000);

/* ------------------------------ WALLS ------------------------------ */

function addWaist(y: number): void {
  WALLS.push(
    { x1: 20, y1: y, x2: 300, y2: y + 70 },
    { x1: 820, y1: y, x2: 540, y2: y + 70 },
  );
}

addWaist(1120);
addWaist(2120);
addWaist(3120);

WALLS.push(
  // 결승 펀널
  { x1: 20, y1: 5410, x2: 190, y2: 5480 },
  { x1: 820, y1: 5410, x2: 650, y2: 5480 },
  // 결승 슈트
  { x1: 180, y1: 5480, x2: 180, y2: 5850 },
  { x1: 660, y1: 5480, x2: 660, y2: 5850 },
);

const WALL_OPTIONS: Matter.IChamferableBodyDefinition = {
  isStatic: true,
  label: 'wall',
  friction: 0.02,
  frictionStatic: 0,
  restitution: 0.18,
  chamfer: { radius: 6 },
};

function wallBody(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness = 18,
): Matter.Body {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  return Bodies.rectangle((x1 + x2) / 2, (y1 + y2) / 2, length + thickness, thickness, {
    ...WALL_OPTIONS,
    angle: Math.atan2(dy, dx),
  });
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

const RANDOM_RADII = [18, 20, 22, 24, 26, 28, 30, 34, 36, 38, 40, 44, 46, 52, 54];
const RANDOM_HUES = [330, 190, 45, 270, 160];

function randomizeBumpers(): BumperSpec[] {
  return BUMPERS.map((bumper) => {
    // 결승선 바로 위 마지막 범퍼 2개는 고정합니다.
    if (bumper.y > 4870) return { ...bumper };
    return {
      x: clamp(bumper.x + (Math.random() - 0.5) * 90, 90, 750),
      y: bumper.y + (Math.random() - 0.5) * 56,
      r: RANDOM_RADII[Math.floor(Math.random() * RANDOM_RADII.length)],
      hue: RANDOM_HUES[Math.floor(Math.random() * RANDOM_HUES.length)],
      power: bumper.power,
    };
  });
}

function randomizePropellers(): PropellerSpec[] {
  return PROPELLERS.map((prop) => {
    // 결승선 바로 위 초고속 프로펠러는 고정합니다.
    if (prop.y > 4850) return { ...prop };
    const x = clamp(prop.x + (Math.random() - 0.5) * 70, 100, 740);
    const y = prop.y + (Math.random() - 0.5) * 50;
    const maxHalf = Math.min(x - 40, WORLD.width - 40 - x);
    const length = clamp(
      prop.length * (0.75 + Math.random() * 0.5),
      80,
      Math.max(80, maxHalf * 2),
    );
    const speed = (Math.random() < 0.5 ? -1 : 1) * (1.5 + Math.random() * 5.5);
    return { x, y, length, thickness: prop.thickness, speed };
  });
}

function randomizePegRows(): PegRowSpec[] {
  return PEG_ROWS.map((row) => ({
    ...row,
    offset: Math.random() < 0.35 ? 0 : 8 + Math.random() * 14,
    gap: 58 + Math.random() * 4,
  }));
}

export function createArena(randomize = false): Arena {
  const baseBumpers = randomize ? randomizeBumpers() : BUMPERS;
  const movingSpecs = MOVING_BUMPERS;
  const staticBumperSpecs = [...baseBumpers, ...DENSE_FINISH_BUMPERS];
  const bumperSpecs: BumperSpec[] = [...staticBumperSpecs, ...movingSpecs];
  const propellerSpecs = randomize ? randomizePropellers() : PROPELLERS;
  const pegRowSpecs = randomize ? randomizePegRows() : PEG_ROWS;

  const walls: Matter.Body[] = [
    Bodies.rectangle(10, WORLD.height / 2, 20, WORLD.height, WALL_OPTIONS),
    Bodies.rectangle(WORLD.width - 10, WORLD.height / 2, 20, WORLD.height, WALL_OPTIONS),
    Bodies.rectangle(WORLD.width / 2, 5820, WORLD.width, 40, {
      ...WALL_OPTIONS,
      friction: 0.4,
      restitution: 0.05,
      label: 'floor',
    }),
    ...WALLS.map((w) => wallBody(w.x1, w.y1, w.x2, w.y2, w.thickness ?? 18)),
  ];

  const bumperBody = (b: BumperSpec): Matter.Body =>
    Bodies.circle(b.x, b.y, b.r, {
      isStatic: true,
      label: 'bumper',
      friction: 0,
      frictionStatic: 0,
      restitution: 1.0,
      slop: 0.02,
    });

  const staticBumpers = staticBumperSpecs.map(bumperBody);
  const sliders = movingSpecs.map((spec) => ({ spec, body: bumperBody(spec) }));
  const bumpers = [...staticBumpers, ...sliders.map((slider) => slider.body)];

  const bars: MovingBar[] = MOVING_BARS.map((spec) => ({
    spec,
    body: Bodies.rectangle(spec.x, spec.y, spec.length, spec.thickness, {
      isStatic: true,
      label: 'bar',
      friction: 0.01,
      frictionStatic: 0,
      restitution: 0.9,
      chamfer: { radius: spec.thickness / 2 },
    }),
  }));

  const pegSpecs: Array<{ x: number; y: number; r: number }> = [];
  for (const row of pegRowSpecs) {
    const gap = row.gap ?? 60;
    for (let i = 0; i < row.cols; i += 1) {
      pegSpecs.push({ x: 120 + row.offset + i * gap, y: row.y, r: 7 });
    }
  }
  const pegs = pegSpecs.map((p) =>
    Bodies.circle(p.x, p.y, p.r, {
      isStatic: true,
      label: 'peg',
      friction: 0.01,
      frictionStatic: 0,
      restitution: 0.5,
      slop: 0.02,
    }),
  );

  const propellers: Propeller[] = propellerSpecs.map((spec) => {
    const body = Bodies.rectangle(spec.x, spec.y, spec.length, spec.thickness, {
      isStatic: true,
      label: 'propeller',
      friction: 0.01,
      frictionStatic: 0,
      restitution: 0.65,
      chamfer: { radius: spec.thickness / 2 },
    });
    return { spec, body, angle: 0 };
  });

  const parts: Matter.Body[] = [
    ...walls,
    ...bumpers,
    ...bars.map((bar) => bar.body),
    ...pegs,
    ...propellers.map((p) => p.body),
  ];

  return {
    walls,
    pegs,
    bumpers,
    propellers,
    parts,
    bumperSpecs,
    pegSpecs,
    sliders,
    bars,
  };
}
