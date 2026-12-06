"use strict";
/* =========================================================================
   sprites.js — 스프라이트
   ■ 교체 방법: sprites 폴더에 <이름>.png 를 넣으면 임시 스프라이트 대신 쓴다.
     (hero.png, jabgwi.png, giant.png, boss.png, swarm.png, charger.png, spitter.png, shadow.png — 규격은 config.js의 SPRITE_SPECS,
      설명은 sprites/README.md). 빌드하면 PNG가 HTML 안에 들어간다.
   ■ 파일이 없으면 아래 코드로 그린 임시 스프라이트를 쓴다.
   ========================================================================= */

// ---------- 임시 주인공 (24×32, 오른쪽을 봄): 흰 저고리, 붉은 치마, 뒤로 묶은 머리, 붓
const HERO_BODY = [
  '........KKKKKKK.........',
  '......KKHHHHHHHKK.......',
  '.....KHHHHHHHHHHHK......',
  '....KHHhhHHHHHHHHHK.....',
  '...KRHHhHHHHHHHHHHHK....',
  '...KRRHHHHHHHHSSSSHK....',
  '...KRHHHHHHHSSSSSSSSK...',
  '..KHHKHHHHHSSSSSESSSK...',
  '..KHHKHHHHSSSSSSESSSK...',
  '..KHHKKHHHSSSSSSSSSsK...',
  '..KHHK.KHHSSSSSSsSSK....',
  '..KHHK..KHHSSSSSSSK.....',
  '...KHK...KKSSSSSKK......',
  '...KHK....KWSSSWK.......',
  '....K....KWWWRWWWK......',
  '.........KWWWRRWWWK.....',
  '........KWWWWRRWWWWKB...',
  '........KWWWWWRWWWSSBI..',
  '........KwWWWWWWWWKKB...',
  '........KwwWWWWWWWK.B...',
  '........KrRRRRRRRRK.....',
  '.......KRRRRRRRRRRRK....',
  '.......KRRrRRRrRRRRK....',
  '......KRRRrRRRrRRRRRK...',
  '......KRRRrRRRRrRRRRK...',
  '.....KRRRRrRRRRrRRRRRK..',
  '.....KRRRRrRRRRrRRRRRK..',
  '.....KRRRRRRRRRRRRRRRK..',
  '....KrRRRRRRRRRRRRRRRrK.',
  '....KKKKKKKKKKKKKKKKKKK.',
];
const HERO_FEET = {
  stand: ['.........KK....KK.......', '.........KK....KK.......'],
  wideA: ['.......KK........KK.....', '.......KK........KK.....'],
  close: ['..........KK..KK........', '..........KK..KK........'],
  wideB: ['........KK......KK......', '.......KK.......KK......'],
};
// sprites/hero.png가 없을 때 쓰는 임시 주인공 규격 (24×32, 옆모습 하나로 모든 방향)
const HERO_TEMP_SPEC = {w: 24, h: 32, anims: {down: [0, 1], up: [0, 1], side: [0, 1], downWalk: [2, 3, 4, 5], upWalk: [2, 3, 4, 5], sideWalk: [2, 3, 4, 5]},
  fps: {down: 2, up: 2, side: 2, downWalk: 8, upWalk: 8, sideWalk: 8}};
function heroFrame(feet, bob) {
  const c = makeCanvas(24, 32), g = c.getContext('2d');
  g.drawImage(spriteFromRows(HERO_BODY), 0, bob);
  g.drawImage(spriteFromRows(HERO_FEET[feet]), 0, 30);
  return c;
}

// ---------- 잡귀 (12×12): 흐릿한 떠도는 혼
const JABGWI = [
  ['....KKKK....', '..KKgLLgKK..', '.KgLLLLLLgK.', '.KgLLLLLLgK.', 'KgLOOLLOOLgK', 'KgLOKLLOKLgK',
   'KgLLLDDLLLgK', '.KgLLLLLLgK.', '.KggLLLLggK.', '..KgggggggK.', '..KgK.KgKgK.', '...K...K.K..'],
  ['....KKKK....', '..KKgLLgKK..', '.KgLLLLLLgK.', '.KgLLLLLLgK.', 'KgLOOLLOOLgK', 'KgLOKLLOKLgK',
   'KgLLLDDLLLgK', '.KgLLLLLLgK.', '.KggLLLLggK.', '.KgggggggK..', '.KgKgK.KgK..', '..K.K...K...'],
];

/* ---------- 코드로 그리는 큰 스프라이트용 화가
   격자에 팔레트 글자를 칠한 뒤, 바깥 둘레에 자동으로 먹 외곽선(K)을 두른다. */
function painter(w, h, k = 1) {
  // k: 배율. 좌표는 설계 단위(w×h)로 받고, 실제로는 (w·k)×(h·k) 픽셀에 그린다.
  // 원·사각형은 실제 해상도에서 다시 그려서 매끈하고, 외곽선은 실제 1픽셀 → 큰 스프라이트도 주인공과 픽셀 밀도가 같다.
  const NW = Math.round(w * k), NH = Math.round(h * k);
  const grid = Array.from({length: NH}, () => new Array(NW).fill('.'));
  const put = (X, Y, c) => { if (X >= 0 && Y >= 0 && X < NW && Y < NH) grid[Y][X] = c; };
  const set = (x, y, c) => {
    const xi = Math.round(x), yi = Math.round(y);
    for (let Y = Math.round(yi * k); Y < Math.round((yi + 1) * k); Y++) for (let X = Math.round(xi * k); X < Math.round((xi + 1) * k); X++) put(X, Y, c);
  };
  const hash = (X, Y, seed) => (((X * 73856093) ^ (Y * 19349663) ^ (seed * 83492791)) >>> 0) % 1000 / 1000;
  return {
    set, put, k, w: NW, h: NH,
    ellipse(cx, cy, rx, ry, c) {
      for (let Y = Math.floor((cy - ry) * k) - 1; Y <= (cy + ry) * k + 1; Y++) for (let X = Math.floor((cx - rx) * k) - 1; X <= (cx + rx) * k + 1; X++) {
        const dx = ((X + 0.5) / k - cx) / rx, dy = ((Y + 0.5) / k - cy) / ry;
        if (dx * dx + dy * dy <= 1) put(X, Y, c);
      }
    },
    rect(x, y, rw, rh, c) {
      for (let Y = Math.round(y * k); Y < Math.round((y + rh) * k); Y++) for (let X = Math.round(x * k); X < Math.round((x + rw) * k); X++) put(X, Y, c);
    },
    // 굵기 t(실제 픽셀)인 선
    line(x0, y0, x1, y1, c, t = 1) {
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * k * 2) + 1;
      for (let i = 0; i <= n; i++) {
        const X = (x0 + (x1 - x0) * i / n) * k, Y = (y0 + (y1 - y0) * i / n) * k;
        for (let a = 0; a < t; a++) for (let b = 0; b < t; b++) put(Math.floor(X - t / 2 + a + 0.5), Math.floor(Y - t / 2 + b + 0.5), c);
      }
    },
    // 아래쪽에 그림자 색 (입체감). yMin은 설계 단위
    shade(from, to, yMin) { for (let Y = Math.round(yMin * k); Y < NH; Y++) for (let X = 0; X < NW; X++) if (grid[Y][X] === from) grid[Y][X] = to; },
    // 질감: from 색 픽셀 일부를 to 색으로 (점박이). ratio = 바뀌는 비율
    speckle(from, to, ratio, seed = 1) { for (let Y = 0; Y < NH; Y++) for (let X = 0; X < NW; X++) if (grid[Y][X] === from && hash(X, Y, seed) < ratio) grid[Y][X] = to; },
    // 위쪽 가장자리를 밝게 (빛을 받는 쪽)
    rim(from, to) {
      for (let Y = 1; Y < NH; Y++) for (let X = 0; X < NW; X++) if (grid[Y][X] === from && grid[Y - 1][X] === '.') grid[Y][X] = to;
    },
    outline() {
      const out = grid.map(r => r.slice());
      for (let Y = 0; Y < NH; Y++) for (let X = 0; X < NW; X++) {
        if (grid[Y][X] !== '.') continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const v = grid[Y + dy] && grid[Y + dy][X + dx];
          if (v && v !== '.' && v !== 'K') { out[Y][X] = 'K'; break; }
        }
      }
      for (let Y = 0; Y < NH; Y++) grid[Y] = out[Y];
    },
    canvas() { return spriteFromRows(grid.map(r => r.join(''))); },
  };
}

// ---------- 거대 요괴 (32×32): 뿔 달린 덩치 큰 도깨비
function giantFrame(f) {
  const p = painter(32, 32), bob = f ? 1 : 0;
  p.ellipse(16, 19 + bob, 12, 11, 'G');                 // 몸통
  p.ellipse(16, 11 + bob, 9, 7, 'G');                   // 머리
  p.shade('G', 'D', 22 + bob);
  p.ellipse(16, 21 + bob, 6, 5, 'g');                   // 배
  p.rect(9, 1 + bob, 2, 4, 'Y'); p.rect(21, 1 + bob, 2, 4, 'Y');   // 뿔
  p.set(9, 0 + bob, 'Y'); p.set(22, 0 + bob, 'Y');
  p.rect(11, 9 + bob, 3, 2, 'O'); p.rect(18, 9 + bob, 3, 2, 'O');   // 눈
  p.set(12, 10 + bob, 'K'); p.set(19, 10 + bob, 'K');
  p.rect(12, 14 + bob, 8, 2, 'K');                      // 입
  p.set(13, 14 + bob, 'W'); p.set(18, 14 + bob, 'W');
  const arm = f ? 1 : -1;                                // 팔 흔들기
  p.ellipse(4, 20 + arm + bob, 3, 5, 'G'); p.ellipse(28, 20 - arm + bob, 3, 5, 'G');
  p.rect(10, 29, 4, 3, 'D'); p.rect(18, 29, 4, 3, 'D');  // 다리
  p.outline();
  return p.canvas();
}

// ---------- 돌탈 수문장 (96×96, 설계 48×48 × 2): 탈을 쓴 돌 장승
function bossFrame(mode, f) {
  const p = painter(48, 48, 2), bob = mode === 'move' && f ? 1 : 0;
  const arms = mode === 'summon' ? -10 : mode === 'charge' ? 4 : 0;
  p.rect(12, 18 + bob, 24, 26, 'C');                     // 돌 몸통
  p.ellipse(24, 44, 14, 4, 'A');                          // 받침돌
  p.shade('C', 'A', 34 + bob);
  for (let y = 22; y < 42; y += 5) p.rect(13, y + bob, 22, 1, 'a');   // 돌 결
  p.ellipse(24, 14 + bob, 13, 12, 'c');                   // 탈 (얼굴)
  p.rect(13, 1 + bob, 22, 5, 'M'); p.rect(10, 5 + bob, 28, 2, 'M');  // 갓
  const eye = mode === 'move' ? 'K' : 'O';
  p.ellipse(18, 13 + bob, 3, 3, 'Z'); p.ellipse(30, 13 + bob, 3, 3, 'Z');   // 퀭한 눈
  p.rect(17, 12 + bob, 2, 2, eye); p.rect(29, 12 + bob, 2, 2, eye);
  p.rect(16, 9 + bob, 5, 1, 'a'); p.rect(27, 9 + bob, 5, 1, 'a');   // 눈썹 주름
  p.rect(22, 15 + bob, 4, 4, 'a');                         // 코
  p.rect(16, 21 + bob, 16, 3, 'Z');                        // 웃는 입
  for (let x = 17; x < 32; x += 3) p.set(x, 21 + bob, 'c');
  p.rect(12, 9 + bob, 3, 2, 'R'); p.rect(33, 9 + bob, 3, 2, 'R');    // 볼연지
  p.ellipse(6, 30 + arms + bob, 5, 9, 'C'); p.ellipse(42, 30 + arms + bob, 5, 9, 'C');   // 팔
  p.ellipse(6, 38 + arms + bob, 4, 3, 'A'); p.ellipse(42, 38 + arms + bob, 4, 3, 'A');
  p.speckle('C', 'c', 0.08, 5); p.speckle('C', 'a', 0.04, 6); p.speckle('A', 'a', 0.1, 7); p.speckle('c', 'C', 0.05, 8);   // 돌 질감
  p.rim('C', 'c'); p.rim('M', 'a');
  for (const [x, y] of [[15, 26], [31, 33], [20, 38], [28, 24]]) p.line(x, y + bob, x + 2.5, y + 1.5 + bob, 'a', 1);           // 금
  p.outline();
  return p.canvas();
}

// ---------- 떼거리 요괴 (10×10): 작고 까만 도깨비불, 붉은 눈
function swarmFrame(f) {
  const p = painter(10, 10);
  p.ellipse(5, 5.5 + f * 0.5, 3.6, 3.4 - f * 0.4, 'Q');
  p.set(3, 1 + f, 'Q'); p.set(6, 1 + f, 'Q');            // 작은 뿔
  p.set(3, 5, 'O'); p.set(6, 5, 'O');
  p.set(4, 3 + f, 'q'); p.set(5, 3 + f, 'q');
  p.set(2 + f * 4, 8, 'Q');                               // 꼬리
  p.outline();
  return p.canvas();
}

// ---------- 돌진 요괴 (16×16): 엄니 달린 멧돼지 요괴
function chargerFrame(mode, f) {
  const p = painter(16, 16), low = mode === 'windup' ? 2 : 0, dash = mode === 'dash';
  p.ellipse(7, 9 + low, 6, 4.2, 'F');                    // 몸통
  p.ellipse(12, 9 + low + (dash ? 1 : 0), 3.4, 3, 'F');  // 머리
  p.shade('F', 'M', 11 + low);
  for (let x = 3; x < 10; x += 2) p.set(x, 5 + low, 'f'); // 갈기
  p.set(13, 8 + low, 'O');                               // 눈
  p.set(15, 10 + low, 'W'); p.set(15, 9 + low, 'W');     // 엄니
  const leg = mode === 'move' ? f : 0;
  if (!low) { p.rect(3 + leg, 13, 1, 2, 'M'); p.rect(6 - leg, 13, 1, 2, 'M'); p.rect(9 + leg, 13, 1, 2, 'M'); }
  else { p.rect(3, 14, 2, 1, 'M'); p.rect(9, 14, 2, 1, 'M'); }
  if (dash) { p.set(1, 7, 'f'); p.set(0, 9, 'f'); }
  p.outline();
  return p.canvas();
}

// ---------- 먹물 요괴 (14×14): 입이 큰 먹 항아리 두꺼비
function spitterFrame(mode, f) {
  const p = painter(14, 14), open = mode === 'spit';
  p.ellipse(7, 8.5 - f * 0.5, 5.6, 4.6 + f * 0.4, 'N');
  p.shade('N', 'n', 10);
  p.ellipse(4.5, 4.5, 1.6, 1.6, 'N'); p.ellipse(9.5, 4.5, 1.6, 1.6, 'N');   // 눈 혹
  p.set(4, 4, 'O'); p.set(9, 4, 'O');
  if (open) { p.ellipse(7, 9, 3, 2, 'I'); p.set(7, 9, 'U'); }
  else p.rect(4, 9, 6, 1, 'I');
  p.set(5, 7, 'q'); p.set(8, 11, 'q');
  p.outline();
  return p.canvas();
}

// ---------- 스승의 그림자 (80×100, 설계 32×40 × 2.5): 갓 쓴 노인의 모습을 한 먹 그림자. 흰 수염과 붉은 눈만 또렷함
function shadowFrame(mode, f) {
  const p = painter(32, 40, 2.5), sway = mode === 'move' ? f : 0;
  // 도포 (아래로 갈수록 퍼지고 끝이 먹물처럼 흩어짐)
  for (let y = 15; y < 38; y++) {
    const half = 6 + (y - 15) * 0.32;
    p.rect(Math.round(16 - half + sway * (y > 30 ? 1 : 0)), y, Math.round(half * 2), 1, 'Q');
  }
  for (let x = 6; x < 27; x += 3) p.set(x + sway, 38, 'Q');            // 흩어지는 끝자락
  for (let y = 18; y < 36; y += 4) p.set(16, y, 'q');                  // 옷깃 선
  p.rect(12, 17, 8, 1, 'q');
  p.ellipse(16, 11, 5, 5.5, 'q');                                      // 얼굴 (어둡게)
  p.rect(4, 5, 24, 1, 'I'); p.rect(6, 6, 20, 1, 'I'); p.rect(12, 1, 8, 4, 'I');   // 갓: 넓은 챙 + 낮은 대우
  p.rect(12, 9, 2, 1, 'O'); p.rect(18, 9, 2, 1, 'O');                  // 붉은 눈
  p.ellipse(16, 16.5, 3, 4, 'W'); p.set(16, 21, 'W'); p.set(15, 20, 'w');   // 흰 수염
  if (mode === 'cast') {                                               // 붓을 든 팔을 치켜듦
    p.ellipse(25, 16, 3, 5, 'Q'); p.rect(26, 6, 1, 8, 'B'); p.rect(25, 3, 3, 3, 'I'); p.set(26, 2, 'U');
    p.ellipse(7, 24, 3, 5, 'Q');
  } else {
    p.ellipse(8, 24 + sway, 3, 6, 'Q'); p.ellipse(24, 24 - sway, 3, 6, 'Q');   // 소매
    p.rect(23, 26 - sway, 1, 7, 'B');                                  // 늘어뜨린 붓
  }
  for (const [x, y] of [[9, 30], [22, 27], [13, 35], [20, 33]]) p.set(x, y, 'U');   // 보랏빛 먹 반짝임
  p.speckle('Q', 'q', 0.05, 9); p.speckle('Q', 'I', 0.05, 10); p.rim('Q', 'q');          // 먹이 일렁이는 질감
  p.outline();
  return p.canvas();
}

// ---------- 보물 도깨비 (14×14): 금빛 꼬마 도깨비가 보따리를 메고 달아남
function goblinFrame(f) {
  const p = painter(14, 14);
  p.ellipse(8, 5 + f * 0.5, 5, 3.6, 'B'); p.ellipse(8, 4, 3, 2, 'f');      // 보따리 (등 뒤)
  p.ellipse(5, 8, 3.4, 3.2, 'X');                                           // 몸
  p.ellipse(4.5, 5, 2.6, 2.4, 'X');                                         // 머리
  p.set(3, 2, 'Y'); p.set(6, 2, 'Y');                                       // 뿔
  p.set(3, 5, 'K'); p.set(5, 5, 'K'); p.set(4, 6, 'R');
  p.rect(2 + f, 11, 1, 2, 'y'); p.rect(6 - f, 11, 1, 2, 'y');               // 다리
  p.set(9, 6, 'o'); p.set(11, 4, 'o');                                      // 반짝이는 금붙이
  p.outline();
  return p.canvas();
}

// ---------- 갑각 요괴 (16×16): 먹빛 등껍질을 진 딱정벌레. 껍질이 깨지면 붉은 속살이 드러남
function shellFrame(broken, f) {
  const p = painter(16, 16);
  p.ellipse(8, 10, 6.5, 4.5, 'G');                                   // 몸
  for (let k = 0; k < 3; k++) { p.set(3 + k * 4 + f, 14, 'D'); p.set(4 + k * 4 - f, 14, 'D'); }   // 다리
  p.ellipse(13, 9, 2.2, 2, 'G'); p.set(14, 8, 'O');                   // 머리, 눈
  if (!broken) {
    p.ellipse(7.5, 7.5 + f * 0.3, 6.5, 5, 'a');                       // 껍질
    p.ellipse(7.5, 6.5 + f * 0.3, 5, 3.2, 'C');
    p.rect(7, 3, 1, 7, 'a'); p.set(5, 5, 'c'); p.set(10, 5, 'c');
  } else {
    p.ellipse(7.5, 8, 5.5, 3.6, 'R');                                  // 드러난 속살
    p.set(4, 6, 'a'); p.set(11, 7, 'a'); p.set(6, 9, 'r'); p.set(9, 7, 'O');
  }
  p.outline();
  return p.canvas();
}

// ---------- 먹 덩어리 (48×48, 설계 24×24 × 2): 묵귀에게서 떨어져 나온, 돌 같은 먹 껍질에 싸인 덩어리
function chunkFrame(broken, f) {
  const p = painter(24, 24, 2);
  p.ellipse(12, 13 + f * 0.5, 10, 9 - f * 0.5, 'Q');
  p.shade('Q', 'I', 17);
  if (!broken) {
    for (const [x, y, rx, ry] of [[7, 9, 4, 3], [16, 10, 4, 3], [11, 16, 5, 3]]) { p.ellipse(x, y, rx, ry, 'a'); p.ellipse(x, y - 1, rx - 1.5, ry - 1.5, 'C'); }
  } else {
    p.ellipse(12, 12, 4, 4, 'R'); p.ellipse(12, 12, 2, 2, 'O');
  }
  p.set(8, 12, 'O'); p.set(16, 12, 'O');
  for (let x = 4; x < 21; x += 4) p.set(x + f, 22, 'Q');                 // 흘러내리는 먹
  p.speckle('Q', 'q', 0.06, 11); p.speckle('C', 'c', 0.1, 12); p.rim('Q', 'q');
  p.outline();
  return p.canvas();
}

// ---------- 묵귀 (128×128, 설계 64×64 × 2): 먹구름 같은 몸, 뿔, 여러 개의 붉은 눈, 흘러내리는 먹
function mukgwiFrame(mode, f) {
  const p = painter(64, 64, 2), bob = mode === 'move' ? f : 0;
  p.ellipse(32, 36 + bob, 25, 22, 'Q');                                  // 몸
  p.ellipse(32, 22 + bob, 17, 14, 'Q');                                  // 머리
  p.shade('Q', 'I', 46 + bob);
  for (let x = 10; x < 56; x += 5) { const L = 4 + ((x * 7) % 5); p.rect(x, 54 + bob, 2, L, 'Q'); }   // 먹이 흘러내림
  p.rect(16, 6 + bob, 3, 8, 'I'); p.rect(45, 6 + bob, 3, 8, 'I'); p.set(15, 4 + bob, 'I'); p.set(48, 4 + bob, 'I');   // 뿔
  const eyes = [[24, 20], [40, 20], [32, 15], [20, 27], [44, 27]];
  for (const [x, y] of eyes) { p.ellipse(x, y + bob, 2.2, 1.6, mode === 'move' && f && (x === 32) ? 'Q' : 'O'); p.set(x, y + bob, 'W'); }
  p.rect(22, 32 + bob, 20, 3, 'I');                                       // 입
  for (let x = 23; x < 42; x += 3) p.set(x, 32 + bob, 'W');
  if (mode === 'cast') { p.ellipse(6, 30, 5, 8, 'Q'); p.ellipse(58, 30, 5, 8, 'Q'); p.ellipse(32, 33, 6, 3, 'U'); }   // 팔을 벌리고 입에 먹물
  if (mode === 'split') {                                                 // 몸이 갈라짐: 붉은 금
    for (let y = 10; y < 56; y++) p.set(32 + Math.round(Math.sin(y / 3) * 2), y, y % 3 ? 'R' : 'O');
    for (let x = 14; x < 50; x++) p.set(x, 38 + Math.round(Math.sin(x / 2.5)), x % 4 ? 'r' : 'R');
  }
  for (const [x, y] of [[14, 40], [48, 44], [30, 50], [40, 36]]) p.set(x, y + bob, 'U');
  p.speckle('Q', 'q', 0.05, 13); p.speckle('Q', 'I', 0.06, 14); p.speckle('I', 'Q', 0.05, 15); p.rim('Q', 'U');
  p.outline();
  return p.canvas();
}

// ---------- 묵귀의 핵 (36×36, 설계 24×24 × 1.5): 먹 속에서 맥박치는 붉은 핵
function coreFrame(f) {
  const p = painter(24, 24, 1.5), r = f ? 7 : 6;
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + f * 0.3; p.set(12 + Math.cos(a) * (r + 3), 12 + Math.sin(a) * (r + 3), 'Q'); }
  p.ellipse(12, 12, r + 1, r + 1, 'Q');
  p.ellipse(12, 12, r, r, 'r'); p.ellipse(12, 12, r - 2, r - 2, 'R'); p.ellipse(11, 11, 2, 2, 'O'); p.set(10, 10, 'W');
  p.outline();
  return p.canvas();
}

// ---------- 작은 그림들
const ICON_ROWS = {
  orb: ['.TT.', 'TWWT', 'TWTT', '.TT.'],
  herb: ['..K.K..', '.KgKgK.', '..KgK..', '.KYKYK.', 'KYYyYYK', 'KYRRRYK', '.KYYyK.', '.KYyYK.', 'KyK.KyK', 'KK...KK'],
  bell: ['...KKK...', '...KXK...', '..KKXKK..', '.KXoXXXK.', '.KXoXXXK.', 'KXXoXXXXK', 'KXXXXXXyK', 'KKKKKKKKK', '....K....', '...RrR...', '...R.R...'],
  bellShine: ['...WWW...', '...WXW...', '..WWXWW..', '.WXoXXXW.', '.WXoXXXW.', 'WXXoXXXXW', 'WXXXXXXyW', 'WWWWWWWWW', '....W....', '...RrR...', '...R.R...'],
  herbShine: ['..W.W..', '.WgWgW.', '..WgW..', '.WYWYW.', 'WYYyYYW', 'WYRRRYW', '.WYYyW.', '.WYyYW.', 'WyW.WyW', 'WW...WW'],
  orbBig: ['..XXX..', '.XYYYX.', 'XYWWYyX', 'XYWYYyX', 'XYYYyyX', '.XyyyX.', '..XXX..'],
  heart: ['.KK.KK.', 'KRRKRRK', 'KROrRRK', 'KRRRRRK', '.KRRRK.', '..KRK..', '...K...'],
  heartEmpty: ['.KK.KK.', 'KDDKDDK', 'KDDDDDK', 'KDDDDDK', '.KDDDK.', '..KDK..', '...K...'],
  guard: ['KKKKK', 'KYYYK', 'KYRYK', 'KRRRK', 'KYRYK', 'KYYYK', 'KYRYK', 'KKKKK'],
  bind: ['KKKK', 'KYRK', 'KRYK', 'KYRK', 'KKKK'],
  chest: ['..KKKKKKK..', '.KXXXXXXXK.', 'KXyyyyyyyXK', 'KKKKKKKKKKK', 'KBfBBRBBfBK', 'KBfBRoRBfBK', 'KBfBBRBBfBK', 'KBBBBBBBBBK', '.KKKKKKKKK.'],
  rope: ['KKKKKKK', 'KYyYyYK', 'KKKWKKK', '..KWK..', '..KRK..', '..KWK..', '...K...'],
  iconSlash: ['...........', '.........KK', '........KIK', '.......KIK.', '......KIK..', '.....KIK...',
    '....KIK....', '...KIK.....', '..KIK......', '.KIK.......', 'KK.........'],
  iconSeal: ['...KKKKK...', '..KRRRRRK..', '.KRR...RRK.', 'KRR.....RRK', 'KR...R...RK', 'KR..RRR..RK',
    'KR...R...RK', 'KRR.....RRK', '.KRR...RRK.', '..KRRRRRK..', '...KKKKK...'],
  iconZig: ['...........', 'K...K...K..', 'KX.KXK.KXK.', '.KXK.KXK.XK', '..K...K...K', '...........',
    '...........', '...........', '...........', '...........', '...........'],
  iconSquare: ['...........', '.KKKKKKKKK.', '.KYYYYYYYK.', '.KY.....YK.', '.KY.....YK.', '.KY.....YK.',
    '.KY.....YK.', '.KY.....YK.', '.KYYYYYYYK.', '.KKKKKKKKK.', '...........'],
  iconTri: ['.....K.....', '....KOK....', '....KOK....', '...KO.OK...', '...KO.OK...', '..KO...OK..',
    '..KO...OK..', '.KO.....OK.', '.KOOOOOOOK.', 'KKKKKKKKKKK', '...........'],
  iconLock: ['...........', '...KKKKK...', '..KD...DK..', '..KD...DK..', '.KKKKKKKKK.', '.KDDDDDDDK.',
    '.KDDDKDDDK.', '.KDDDKDDDK.', '.KDDDDDDDK.', '.KKKKKKKKK.', '...........'],
};

/* 먹물 방울 게이지 모양 (높이 h): 위가 뾰족하고 아래가 둥근 물방울
   반환: 각 줄의 [시작 x, 끝 x] 목록과 너비 */
function dropShape(h) {
  const w = Math.round(h * 0.72) | 1, cx = (w - 1) / 2, rows = [];
  const r = w / 2, bodyTop = h - w;                      // 아래쪽은 원, 위쪽은 뾰족한 삼각
  for (let y = 0; y < h; y++) {
    let half;
    if (y < bodyTop + r) half = Math.max(0.5, r * (y + 1) / (bodyTop + r));
    else { const dy = (y + 0.5 - (bodyTop + r)) / r; half = r * Math.sqrt(Math.max(0, 1 - dy * dy)); }
    rows.push([Math.round(cx - half + 0.5), Math.round(cx + half - 0.5)]);
  }
  return {w, h, rows};
}

// ---------- 스프라이트 저장소
const SPR = {};        // 이름 → {sheet, spec, flash, bind, frames}
const ICON = {};

function registerSheet(name, sheet, spec) {
  SPR[name] = {
    sheet, spec,
    flash: tinted(sheet, '#ffffff'),           // 맞았을 때 하얗게 번쩍임
    bind: tinted(sheet, PAL.red, 0.45),        // 봉인진에 묶였을 때
    freeze: tinted(sheet, PAL.Y, 0.5),         // 금줄 결계에 멈췄을 때 (짚 빛)
    shock: tinted(sheet, PAL.J, 0.7),          // 뇌부에 감전됐을 때
    frames: Math.max(1, Math.floor(sheet.width / spec.w)),
  };
}
function buildTempSprites() {
  registerSheet('hero', sheetFromFrames([
    heroFrame('stand', 0), heroFrame('stand', 1),
    heroFrame('wideA', 0), heroFrame('close', -1), heroFrame('wideB', 0), heroFrame('close', -1),
  ]), HERO_TEMP_SPEC);
  registerSheet('jabgwi', sheetFromFrames(JABGWI.map(spriteFromRows)), SPRITE_SPECS.jabgwi);
  registerSheet('giant', sheetFromFrames([giantFrame(0), giantFrame(1)]), SPRITE_SPECS.giant);
  registerSheet('boss', sheetFromFrames([bossFrame('move', 0), bossFrame('move', 1), bossFrame('charge', 0), bossFrame('summon', 0)]), SPRITE_SPECS.boss);
  registerSheet('swarm', sheetFromFrames([swarmFrame(0), swarmFrame(1)]), SPRITE_SPECS.swarm);
  registerSheet('charger', sheetFromFrames([chargerFrame('move', 0), chargerFrame('move', 1), chargerFrame('windup', 0), chargerFrame('dash', 0)]), SPRITE_SPECS.charger);
  registerSheet('spitter', sheetFromFrames([spitterFrame('move', 0), spitterFrame('move', 1), spitterFrame('spit', 0)]), SPRITE_SPECS.spitter);
  registerSheet('goblin', sheetFromFrames([goblinFrame(0), goblinFrame(1)]), SPRITE_SPECS.goblin);
  registerSheet('shell', sheetFromFrames([shellFrame(false, 0), shellFrame(false, 1), shellFrame(true, 0), shellFrame(true, 1)]), SPRITE_SPECS.shell);
  registerSheet('chunk', sheetFromFrames([chunkFrame(false, 0), chunkFrame(false, 1), chunkFrame(true, 0), chunkFrame(true, 1)]), SPRITE_SPECS.chunk);
  registerSheet('mukgwi', sheetFromFrames([mukgwiFrame('move', 0), mukgwiFrame('move', 1), mukgwiFrame('cast', 0), mukgwiFrame('split', 0)]), SPRITE_SPECS.mukgwi);
  registerSheet('core', sheetFromFrames([coreFrame(0), coreFrame(1)]), SPRITE_SPECS.core);
  registerSheet('shadow', sheetFromFrames([shadowFrame('move', 0), shadowFrame('move', 1), shadowFrame('cast', 0)]), SPRITE_SPECS.shadow);
  for (const k in ICON_ROWS) ICON[k] = spriteFromRows(ICON_ROWS[k]);
}

/* sprites 폴더의 PNG로 교체.
   - 빌드한 HTML: window.__SPRITE_DATA 에 data URL로 들어 있음
   - 개발 중(src/index.html): ../sprites/<이름>.png 를 직접 불러봄 (없으면 조용히 넘어감) */
function loadSpriteOverrides() {
  const embedded = window.__SPRITE_DATA || {};
  const jobs = Object.keys(SPRITE_SPECS).map(name => new Promise(resolve => {
    const src = embedded[name] || (window.__BUILT ? null : `../sprites/${name}.png`);
    if (!src) return resolve();
    const img = new Image();
    img.onload = () => {
      const spec = SPRITE_SPECS[name];
      if (img.height !== spec.h || img.width % spec.w !== 0) {
        console.warn(`[sprites] ${name}.png 크기가 규격과 다름: ${img.width}×${img.height} (프레임 ${spec.w}×${spec.h}, 가로로 이어 붙임). 임시 스프라이트를 씁니다.`);
        return resolve();
      }
      const c = makeCanvas(img.width, img.height); c.getContext('2d').drawImage(img, 0, 0);
      registerSheet(name, c, spec);
      console.info(`[sprites] ${name}.png 적용 (${img.width / spec.w}프레임)`);
      resolve();
    };
    img.onerror = () => resolve();
    img.src = src;
  }));
  return Promise.all(jobs);
}

/* 애니메이션 프레임 그리기. anim: 'idle', 'walk' 등, t: 경과 시간(초)
   variant: null | 'flash' | 'bind' | 'freeze' | 'shock', flip: 왼쪽을 볼 때 true. (x, y)는 발밑 중앙 */
// 주인공 몸 가운데 높이 (발밑에서 위로). 맞을 때 튀는 먹, 수호 부적 궤도 등의 기준
function heroMid() { return Math.round(SPR.hero.spec.h * 0.45); }

function drawSprite(g, name, anim, t, x, y, flip, variant) {
  const s = SPR[name], spec = s.spec;
  const list = spec.anims[anim] || spec.anims[Object.keys(spec.anims)[0]];
  const fps = (spec.fps && spec.fps[anim]) || 4;
  const fi = list[Math.floor(t * fps) % list.length] % s.frames;
  const img = variant ? s[variant] || s.sheet : s.sheet;
  const dx = Math.round(x - spec.w / 2), dy = Math.round(y - spec.h);
  if (flip) {
    g.save(); g.translate(dx + spec.w, dy); g.scale(-1, 1);
    g.drawImage(img, fi * spec.w, 0, spec.w, spec.h, 0, 0, spec.w, spec.h);
    g.restore();
  } else g.drawImage(img, fi * spec.w, 0, spec.w, spec.h, dx, dy, spec.w, spec.h);
}
