import Matter from 'matter-js';
import { WORLD } from './config';

const { Bodies } = Matter;

export interface BumperSpec {
  x: number;
  y: number;
  r: number;
  hue: number;
  /** 튕겨내는 힘 (기본 3.2) */
  power?: number;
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
}

/* ------------------------------------------------------------------ *
 * 맵 요소 정의
 * - 나중에 요소를 추가할 때는 아래 배열에 한 줄씩 넣으면 됩니다.
 * ------------------------------------------------------------------ */

/** 동그란 범퍼(팝 범퍼): 닿으면 튕겨 나갑니다. */
export const BUMPERS: BumperSpec[] = [
  { x: 150, y: 320, r: 30, hue: 330 },
  { x: 420, y: 270, r: 26, hue: 190 },
  { x: 690, y: 330, r: 32, hue: 45 },
  { x: 270, y: 450, r: 24, hue: 190 },
  { x: 570, y: 470, r: 28, hue: 330 },
  { x: 210, y: 1100, r: 27, hue: 45 },
  { x: 630, y: 1110, r: 29, hue: 190 },
  { x: 420, y: 1170, r: 22, hue: 330 },
];

/** 회전하는 프로펠러: 떨어지는 공을 방해하고 튕겨냅니다. */
export const PROPELLERS: PropellerSpec[] = [
  { x: 420, y: 390, length: 300, thickness: 18, speed: 2.3 },
  { x: 160, y: 540, length: 210, thickness: 16, speed: -3.0 },
  { x: 700, y: 550, length: 220, thickness: 16, speed: 2.7 },
  { x: 420, y: 1070, length: 260, thickness: 18, speed: -3.2 },
];

/** 플린코 못(peg) 줄. offset은 홀수 줄을 엇갈리게 합니다. */
export const PEG_ROWS: PegRowSpec[] = [
  { y: 620, cols: 11, offset: 0 },
  { y: 680, cols: 10, offset: 30 },
  { y: 740, cols: 11, offset: 0 },
  { y: 800, cols: 10, offset: 30 },
  { y: 860, cols: 11, offset: 0 },
  { y: 920, cols: 10, offset: 30 },
  { y: 1220, cols: 11, offset: 0 },
  { y: 1280, cols: 10, offset: 30 },
  { y: 1340, cols: 11, offset: 0 },
];

/** 외곽/펀널 벽. 좌표는 벽의 시작점과 끝점입니다. */
export const WALLS: WallSpec[] = [
  // 허리 펀널 (플린코 1 -> 핀볼 2)
  { x1: 20, y1: 950, x2: 300, y2: 1020 },
  { x1: 820, y1: 950, x2: 540, y2: 1020 },
  // 결승 펀널
  { x1: 20, y1: 1390, x2: 190, y2: 1460 },
  { x1: 820, y1: 1390, x2: 650, y2: 1460 },
  // 결승 슈트
  { x1: 180, y1: 1460, x2: 180, y2: 1620 },
  { x1: 660, y1: 1460, x2: 660, y2: 1620 },
];

const WALL_OPTIONS: Matter.IChamferableBodyDefinition = {
  isStatic: true,
  label: 'wall',
  friction: 0.02,
  frictionStatic: 0,
  restitution: 0.18,
  chamfer: { radius: 6 },
};

function wallBody(x1: number, y1: number, x2: number, y2: number, thickness = 18): Matter.Body {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  return Bodies.rectangle((x1 + x2) / 2, (y1 + y2) / 2, length + thickness, thickness, {
    ...WALL_OPTIONS,
    angle: Math.atan2(dy, dx),
  });
}

export function createArena(): Arena {
  const walls: Matter.Body[] = [
    // 좌/우 외곽 벽 (안쪽 면이 x=20 / x=820)
    Bodies.rectangle(10, WORLD.height / 2, 20, WORLD.height, WALL_OPTIONS),
    Bodies.rectangle(WORLD.width - 10, WORLD.height / 2, 20, WORLD.height, WALL_OPTIONS),
    // 바닥
    Bodies.rectangle(WORLD.width / 2, 1620, WORLD.width, 40, {
      ...WALL_OPTIONS,
      friction: 0.4,
      restitution: 0.05,
      label: 'floor',
    }),
    ...WALLS.map((w) => wallBody(w.x1, w.y1, w.x2, w.y2, w.thickness ?? 18)),
  ];

  const bumpers = BUMPERS.map((b) =>
    Bodies.circle(b.x, b.y, b.r, {
      isStatic: true,
      label: 'bumper',
      friction: 0,
      frictionStatic: 0,
      restitution: 0.9,
      slop: 0.02,
    }),
  );

  const pegSpecs: Array<{ x: number; y: number; r: number }> = [];
  for (const row of PEG_ROWS) {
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

  const propellers: Propeller[] = PROPELLERS.map((spec) => {
    const body = Bodies.rectangle(spec.x, spec.y, spec.length, spec.thickness, {
      isStatic: true,
      label: 'propeller',
      friction: 0.01,
      frictionStatic: 0,
      restitution: 0.6,
      chamfer: { radius: spec.thickness / 2 },
    });
    return { spec, body, angle: 0 };
  });

  const parts: Matter.Body[] = [
    ...walls,
    ...bumpers,
    ...pegs,
    ...propellers.map((p) => p.body),
  ];

  return {
    walls,
    pegs,
    bumpers,
    propellers,
    parts,
    bumperSpecs: BUMPERS,
    pegSpecs,
  };
}
