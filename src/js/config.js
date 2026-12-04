"use strict";
/* =========================================================================
   config.js — 게임의 모든 수치
   플레이 테스트하며 조정할 값은 전부 여기에 모아 둔다.
   거리 단위는 게임 화면 픽셀(640×360 기준), 시간 단위는 초.
   ========================================================================= */
const W = 640, H = 360;            // 게임 화면 해상도
const STEP = 1 / 60;               // 고정 업데이트 간격

const CFG = {
  world: {w: 1920, h: 1080},       // 1막 맵 크기 (화면 3×3장)

  player: {
    speed: 82,                     // 초당 픽셀
    drawMoveMul: 0.5,              // 그리는 동안 이동 속도 배율
    hp: 5,
    radius: 6,                     // 피격 판정 반지름
    invuln: 1.0,                   // 피격 후 무적 시간
  },

  // 그리는 동안 시간 감속 (요괴 30%) — 정신 집중 능력이 더 낮춤
  drawSlow: 0.3,

  ink: {
    max: 100,
    costPerPx: 0.12,               // 1280 기준 0.06 → 640 기준 2배
    regen: 7,                      // 그리지 않을 때 초당 회복
    minStart: 5,                   // 그리기 시작 조건
    multiHitMin: 3,                // 한 획으로 이만큼 맞히면
    perHit: 2.5,                   // 1마리당 즉시 회복
    lowRatio: 0.2,                 // 이 비율 이하면 게이지가 깜빡임
  },

  // 도형 인식 기준 (1280 기준 수치의 절반)
  rec: {
    minLen: 20,                    // 이보다 짧은 선은 무시
    loopMinLen: 75,                // 손떨림 고리 무시 기준 (길이)
    loopMinArea: 625,              // 손떨림 고리 무시 기준 (넓이)
    closeGap: 22,                  // 끝점-시작점 닫힘 거리
    closeGapRatio: 0.12,           // 또는 전체 길이의 12%
    closeTurnDeg: 270,             // 누적 회전각이 이 이상이면 닫힘
    headRatio: 0.35,               // 잘라서 닫을 때 찾는 "앞부분" 범위
    cornerDeg: 60,                 // 이 각도 이상 꺾여야 뾰족한 꼭짓점
    straight: 0.85,                // 직선 판정 (시작-끝 거리 ÷ 길이)
    zigzagTurns: 3,                // 급하게 반대로 꺾인 횟수
    zigzagDeg: 80,                 // "급하게 반대로" 기준 각도
    // 너그러운 판정 (설정에서 켬)
    lenient: {closeGap: 34, closeGapRatio: 0.2, closeTurnDeg: 235, cornerDeg: 68},
  },

  // 부적 기본 수치
  talisman: {
    slashDmg: 4,
    slashWidth: 4,                 // 선 중심에서 판정 폭 (요괴 반지름에 더함)
    slashGiantMul: 2,              // 거대 요괴에게 일필 추가 배율
    sealDmg: 9,
    sealBind: 3,                   // 봉인진 묶는 시간
    sealBossBind: 1,               // 보스는 짧게만 묶임
  },

  // 요괴
  enemy: {
    max: 1000,
    jabgwi: {hp: 3, hpPerMin: 0.6, speed: 25, speedPerMin: 3, r: 5, xp: 1, dmg: 1},   // 1막 동안 일필 한 번에 잡히는 체력
    giant: {hp: 45, hpPerMin: 10, speed: 15, r: 13, xp: 8, dmg: 1},
  },

  // 1막 등장 시간표 (막 시작부터의 초)
  act1: {
    bossAt: 150,                   // 2:30 수문장 등장
    jabgwiRate: t => 0.8 + t * 0.018,          // 초당 잡귀 수 (0:00 0.8 → 2:30 3.5)
    giantFirst: 40,
    giantEvery: t => Math.max(7, 16 - t * 0.05),
    rings: [50, 95, 132],          // 잡귀 무리가 둘러싸는 시점
    ringCount: t => 16 + Math.floor(t / 20),
    bossSpawnMul: 0.35,            // 보스전 동안 잡귀 등장 배율
    restAfterBoss: 4,              // 보스 처치 후 휴식 시간
  },

  boss: {
    hp: 260,
    speed: 20,
    r: 17,
    patternGap: [3.6, 2.6],        // 패턴 사이 간격 (체력 절반 이하에서 짧아짐)
    telegraph: 1.0,                // 돌진 예고 시간
    chargeSpeed: 270,
    chargeDist: 330,
    stun: 0.9,                     // 돌진 후 빈틈
    stunInterrupted: 1.6,          // 봉인진으로 돌진을 끊었을 때
    stunDmgMul: 1.5,               // 빈틈일 때 받는 피해 배율
    summonCount: [6, 9],
    xp: 30,
  },

  // 혼 구슬
  orb: {
    pickup: 24,                    // 기본 끌어당김 범위
    collect: 7,
    pullSpeed: 140,                // 끌려올 때 처음 속도 (초당 픽셀)
    pullAccel: 500,                // 끌려오는 동안 초당 빨라지는 정도
    pullMax: 520,                  // 최대 속도
    maxOnField: 180,               // 넘으면 화면 밖 구슬을 큰 구슬로 합침
  },

  // 체력 회복 약초: 거대 요괴가 일정 확률로 떨어뜨림
  heal: {
    giantChance: 0.3,              // 거대 요괴 처치 시 떨어뜨릴 확률
    amount: 1,                     // 회복량
    pickup: 9,                     // 줍는 거리
    maxOnField: 10,                // 바닥에 남을 수 있는 최대 개수
  },

  // 경험치 곡선: 다음 레벨까지 필요한 혼
  // 1막(약 3분)에서 혼을 300~450개 모으면 5~6번 레벨업하도록 맞춤. 첫 레벨업은 15~20초
  xpNeed: lv => [8, 16, 30, 50, 75, 105, 140, 180][lv - 1] || Math.round(180 + (lv - 8) * 45),
};

/* 능력 레벨별 수치 (0 = 능력 없음, 1~5 = 레벨) */
const ABIL = {
  inkpot:  {max: [0, 20, 40, 60, 80, 100]},                                // 먹물 최대량 +
  thick:   {brush: [2, 3, 3, 4, 4, 5], width: [0, 3, 5, 7, 9, 12]},        // 붓 굵기, 판정 폭 +
  linger:  {dur: [0, 1.5, 2, 2.5, 3, 3.5], dps: [0, 3, 4, 5, 6, 8]},
  focus:   {slow: [0.3, 0.25, 0.21, 0.17, 0.14, 0.11], dark: [0.16, 0.22, 0.27, 0.32, 0.37, 0.42]},
  magnet:  {range: [0, 16, 32, 48, 66, 86]},                               // 기본 범위에 더함
  sharp:   {mul: [1, 1.3, 1.6, 1.9, 2.2, 2.6], wave: [0, 8, 10, 12, 14, 16], waveDmg: [0, 2, 3, 4, 5, 6]},
  sealup:  {mul: [1, 1.25, 1.5, 1.75, 2, 2.4], scale: [1, 1.08, 1.14, 1.2, 1.26, 1.32]},
  guard:   {count: [0, 1, 2, 3, 4, 5], dmg: [0, 3, 3, 4, 4, 5], radius: [0, 26, 28, 30, 32, 34]},
  engrave: {dur: [0, 2, 2.5, 3, 3.5, 4], dps: [0, 4, 5, 6, 7, 9]},
};

/* 스프라이트 규격 — sprites 폴더에 PNG를 넣으면 이 규격대로 잘라 쓴다.
   PNG는 프레임을 가로로 이어 붙인 한 줄짜리 시트. 오른쪽을 보는 그림 기준. */
const SPRITE_SPECS = {
  hero:   {w: 24, h: 32, anims: {idle: [0, 1], walk: [2, 3, 4, 5]}, fps: {idle: 2, walk: 8}},
  jabgwi: {w: 12, h: 12, anims: {move: [0, 1]}, fps: {move: 4}},
  giant:  {w: 32, h: 32, anims: {move: [0, 1]}, fps: {move: 3}},
  boss:   {w: 48, h: 48, anims: {move: [0, 1], charge: [2], summon: [3]}, fps: {move: 3, charge: 1, summon: 1}},
};
