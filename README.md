# BBobGi (뽑기)

위에서 아래로 떨어지는 구슬 레이스로 당첨자를 뽑는 물리 뽑기 웹 앱입니다.

- 최대 **100개의 구슬**이 번호 순서대로 정렬된 뒤 **동시에** 출발
- 클릭 → **공 배치 확인(1.5초)** → **3초 카운트다운** → 출발
- 원본보다 약 **3배 긴 맵**: 3개의 ACT(핀볼+플린코) → GAUNTLET → FINAL PLINKO → LAST CHANCE → 결승선
- 결승선에 **먼저 닿은 순서대로 N명 당첨** (예: 당첨 인원 6 → 6개의 구슬 당첨)
- 마지막 3자리 경쟁 구간에서 **슬로우 모션** + 카메라 줌인
- 카메라가 구슬을 따라가며 **줌인/줌아웃**, 결승선 근처에서 당첨 구슬을 비춤
- 구슬마다 **큰 번호** 표시 (외곽 블러 없이 선명하게)
- 모든 범퍼의 기본 배율은 **1**, 실제 강도는 **부딪힐 때마다 1~10 랜덤** (기본값 1 × 랜덤 1~10 = 실제 1~10)
- 서버·로그인·DB 없음. 순수 정적 사이트라 GitHub Pages에 그대로 배포 가능
- Matter.js 물리 엔진 + Canvas 2D 렌더링

## 실행

```bash
npm install
npm run dev      # http://localhost:1235
npm run build    # dist/ 생성
npm run preview  # 빌드 결과 미리보기
```

## 사용법

1. **공 개수**를 정합니다 (2–100).
2. **당첨 인원**을 정합니다 (1–공 개수).
3. **뽑기 시작**을 누르면 공이 번호 순서대로 정렬된 배치가 보입니다.
4. 3초 카운트다운 후 모든 구슬이 한 번에 떨어집니다.
5. 구슬이 결승선에 먼저 닿은 순서대로 당첨자가 발표됩니다.
6. 마지막 3자리 경쟁에서는 자동으로 슬로우 모션이 걸립니다.
7. 결과는 **다시 뽑기**로 즉시 재시작할 수 있고, **맵 보기**로 결과를 닫은 뒤 **결과 보기**로 다시 열 수 있습니다.
8. 진행 중 **×1 / ×3** 버튼으로 시뮬레이션을 3배속할 수 있습니다.

## 맵 요소 추가하기

맵은 `src/arena.ts`의 데이터 배열로 구성되어 있어서, 배열에 한 줄씩 추가하면 바로 반영됩니다.

| 배열 | 요소 |
| --- | --- |
| `BUMPERS` | 동그란 범퍼(팝 범퍼). 크기·색·기본 배율(`power`)을 지정합니다. 현재 모든 범퍼의 기본 배율은 1이고, 실제 힘은 매 충돌마다 `기본값 × 1~10 랜덤`입니다. |
| `PROPELLERS` | 회전하는 프로펠러. 길이·두께·회전 속도를 각각 지정합니다. |
| `PEG_ROWS` | 플린코 못(peg) 줄. `offset`으로 홀수 줄을 엇갈리게 합니다. |
| `WALLS` | 외곽/펀널/결승 슈트 벽. 시작점과 끝점 좌표로 정의합니다. |

결승선 바로 위에는 여러 크기의 범퍼와 작은 고속 프로펠러가 배치되어 있습니다.
마지막 3자리 경쟁 구간에서 슬로우 모션이 걸리도록 `updateSlowMotion`이 자동으로 판단합니다.

예시:

```ts
export const BUMPERS: BumperSpec[] = [
  // ...
  { x: 420, y: 700, r: 26, hue: 190, power: 1 },
];

export const PROPELLERS: PropellerSpec[] = [
  // ...
  { x: 420, y: 880, length: 260, thickness: 18, speed: -2.5 },
];
```

## 구조

```text
index.html          화면 마크업
src/main.ts         UI 이벤트, 결과 패널
src/game.ts         라운드 진행, 물리 스텝, 충돌, 당첨 판정
src/arena.ts        맵 데이터 + 정적 바디 생성
src/renderer.ts     Canvas 2D 렌더링, 파티클, 이펙트
src/sfx.ts          WebAudio 효과음
src/config.ts       월드 크기/공 크기/색상
src/rng.ts          시드 기반 난수(스폰 위치)
```

## 배포 (GitHub Pages)

`.github/workflows/deploy.yml`이 `main` 브랜치 push 시 자동으로 빌드/배포합니다.

1. GitHub 저장소 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 설정
2. `main`에 push
3. `https://<username>.github.io/<repo>/` 접속

`vite.config.ts`의 `base: './'` 덕분에 하위 경로에서도 에셋이 정상 로드됩니다.

## License

MIT. 물리 엔진은 [Matter.js](https://brm.io/matter-js/)(MIT)를 사용합니다.
이 프로젝트는 "Marble Roulette / 마블 룰렛"과 무관한 별도 프로젝트이며, 해당 이름·브랜드를 사용하지 않습니다.
