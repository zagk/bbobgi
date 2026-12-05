export const WORLD = { width: 840, height: 5300 } as const;

export const MIN_BALLS = 2;
export const MAX_BALLS = 100;
export const BALL_RADIUS = 12;
export const FINISH_Y = 4900;
export const MAX_BALL_SPEED = 26;
export const PHYSICS_STEP = 1000 / 120;

/** 범퍼에 부딪힐 때마다 기본 힘에 더해지는 랜덤 보너스의 최대값 */
export const BUMPER_POWER_BONUS_MAX = 10;
/** 이펙트 강도 계산용 상한 (기본 최대 8.2 + 보너스 10 = 18.2) */
export const BUMPER_POWER_VISUAL_MAX = 18.2;

export function ballColor(index: number): string {
  const hue = (index * 137.508 + 18) % 360;
  const light = 58 + ((index * 7) % 12);
  return `hsl(${hue.toFixed(1)} 92% ${light}%)`;
}
