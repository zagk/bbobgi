# BBobGi (뽑기)

위에서 아래로 떨어지는 구슬 레이스로 당첨자를 뽑는 물리 뽑기 웹 앱입니다.

- 최대 **100개의 구슬**이 무작위 위치에서 **동시에** 출발
- 한 맵 안에서 **드롭 → 핀볼(범퍼/프로펠러) → 플린코 → 핀볼 → 플린코 → 결승선**이 이어짐
- 결승선에 **먼저 닿은 순서대로 N명 당첨** (예: 당첨 인원 6 → 6개의 구슬 당첨)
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
3. **뽑기 시작**을 누르면 모든 구슬이 한 번에 떨어집니다.
4. 구슬이 결승선에 먼저 닿은 순서대로 당첨자가 발표됩니다.
5. 결과는 **다시 뽑기**로 즉시 재시작할 수 있고, **맵 보기**로 결과를 닫은 뒤 **결과 보기**로 다시 열 수 있습니다.
6. 진행 중 **×1 / ×3** 버튼으로 시뮬레이션을 3배속할 수 있습니다.

## 맵 요소 추가하기

맵은 `src/arena.ts`의 데이터 배열로 구성되어 있어서, 배열에 한 줄씩 추가하면 바로 반영됩니다.

| 배열 | 요소 |
| --- | --- |
| `BUMPERS` | 동그란 범퍼(팝 범퍼). 닿으면 튕겨 나갑니다. |
| `PROPELLERS` | 회전하는 프로펠러. 떨어지는 공을 방해하고 튕겨냅니다. |
| `PEG_ROWS` | 플린코 못(peg) 줄. `offset`으로 홀수 줄을 엇갈리게 합니다. |
| `WALLS` | 외곽/펀널/결승 슈트 벽. 시작점과 끝점 좌표로 정의합니다. |

예시:

```ts
export const BUMPERS: BumperSpec[] = [
  // ...
  { x: 420, y: 700, r: 26, hue: 190, power: 4 },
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
