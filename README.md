# 그리기 서바이버 (tailsman-survivor)

견습 봉인술사 서연이 붓으로 부적을 그려 요괴를 막는 픽셀아트 뱀서라이크입니다. 기획은 [design.md](design.md)에 있습니다.

현재 구현 범위는 **1막(0~3분, 마을 어귀)** 입니다.

## 실행

- **제출용 한 파일:** `dist/talisman-survivor.html`을 브라우저로 엽니다. 다른 파일이 없어도 동작합니다.
- **개발 중:** `src/index.html`을 브라우저로 엽니다. 서버 없이 바로 열립니다. 폰트는 `node tools/build.js`를 한 번 실행해야 보이고, 그 전에는 기본 글꼴로 보입니다.

## 조작

| 입력 | 동작 |
| --- | --- |
| WASD (방향키도 됨) | 이동. 한/영 상태와 상관없음 |
| 마우스 왼쪽 버튼을 누른 채 드래그 | 부적 그리기. 떼는 순간 발동 |
| ESC / 스페이스바 | 일시정지 메뉴 (레벨업 화면에서는 ESC만) |
| 1·2·3 | 레벨업 카드 선택 |
| F2 | 디버그 모드 켜고 끄기 |

디버그 모드에서는 그린 선과 인식 결과가 기록되고 화면에 인식 과정이 표시됩니다. 플레이 중 L 키로 기록을 JSON으로 내보냅니다. 시험용 키는 K(레벨업), B(보스 직전으로), G(무적), I(먹물 채우기)입니다. 주소 끝에 `?debug`를 붙여도 켜집니다.

## 빌드

```bash
pip install fonttools brotli
```

```bash
node tools/build.js
```

- `src/`의 JS·CSS와 폰트, `sprites/`의 PNG를 합쳐 `dist/talisman-survivor.html`을 만듭니다.
- 폰트는 코드의 문자열에 쓰인 글자만 골라 넣습니다(서브셋). 대사나 메뉴 글자를 바꾸면 빌드만 다시 하면 됩니다.
- 갈무리 폰트의 SIL OFL 1.1 전문이 HTML 주석으로 들어가고, 타이틀 화면에 "Galmuri by quiple, SIL Open Font License 1.1"이 표시됩니다.

## 도형 인식 테스트

```bash
node tools/test-recognizer.js
```

흐트러진 가짜 손그림(종류별 300개)으로 새 인식기와 원본 프로토타입의 인식률을 비교합니다.

## 폴더

| 경로 | 내용 |
| --- | --- |
| `src/js/config.js` | 모든 수치 (먹물, 요괴, 등장 시간표, 경험치 곡선, 능력 레벨별 값) |
| `src/js/recognizer.js` | 도형 인식기 (게임 코드와 분리, Node에서도 실행) |
| `src/js/pixel.js` | 팔레트, 브레젠햄 먹선, 픽셀 글자 |
| `src/js/sprites.js` | 임시 스프라이트와 PNG 교체 |
| `src/js/talismans.js` | 일필·봉인진, 잔먹·각인 봉인진, 수호 부적 |
| `src/js/enemies.js` | 잡귀·거대 요괴 (Float32Array, 공간 분할 격자) |
| `src/js/boss.js` | 돌탈 수문장 |
| `src/js/game.js` | 게임 흐름, 그리기, 먹물 |
| `src/js/ui.js` | HUD, 커서 옆 먹물 방울, 메뉴, 레벨업 카드 |
| `sprites/` | 주인공·요괴 PNG를 넣는 곳 ([규격](sprites/README.md)) |
| `tools/` | 빌드, 폰트 서브셋, 인식률 테스트 |
| `fonts/` | 갈무리 폰트 원본과 라이선스 |
