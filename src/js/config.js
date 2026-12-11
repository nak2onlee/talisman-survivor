"use strict";
/* =========================================================================
   config.js — 게임의 모든 수치
   플레이 테스트하며 조정할 값은 전부 여기에 모아 둔다.
   거리 단위는 게임 화면 픽셀(640×360 기준), 시간 단위는 초.
   ========================================================================= */
const GAME_VERSION = '1.5.4';      // 게임 버전: 바뀔 때마다 올림 (타이틀 왼쪽 아래에 표시)
const W = 640, H = 360;            // 게임 화면 해상도
const STEP = 1 / 60;               // 고정 업데이트 간격
// 난이도: "시작하기"·"무한 모드"를 누르면 고름. 보통은 모두 1(그대로)
const DIFFICULTY = {
  normal: {name: '보통', hpPlus: 0, invul: 1, enemyHp: 1, bossHp: 1, herb: 1, smallSpeed: 1, spawn: 1, xp: 1, mukShrink: 1, mukArenaPlus: 0, mukSeals: 0},
  easy: {name: '쉬움',
    hpPlus: 2,           // 체력 하트 +2
    invul: 1.5,          // 맞은 뒤 무적 시간 1.5배
    enemyHp: 0.7,        // 요괴 체력 70%
    bossHp: 0.7,         // 보스 체력 70%
    herb: 1.7,           // 약초 떨어뜨릴 확률 1.7배
    smallSpeed: 0.85,    // 작은 요괴(잡귀·떼거리·돌진·먹물) 속도 85%
    spawn: 0.75,         // 요괴가 나오는 양 75%
    xp: 1.35,            // 혼의 양 1.35배 (요괴가 적게 나오는 만큼)
    mukShrink: 1.6,      // 묵귀의 먹물 원이 1.6배 천천히 좁아짐
    mukArenaPlus: 45,    //   가장 좁을 때도 이만큼 넓게
    mukSeals: 2,         //   핵 봉인 2번
  },
};
const diffCfg = () => DIFFICULTY[(typeof Game !== 'undefined' && Game.diff) || 'normal'] || DIFFICULTY.normal;

const CFG = {
  world: {w: 1920, h: 1080},       // 맵 크기 (화면 3×3장, 막마다 같음)

  player: {
    speed: 82,                     // 초당 픽셀
    drawMoveMul: 0.5,              // 그리는 동안 이동 속도 배율
    hp: 5,
    radius: 6,                     // 피격 판정 반지름 (작은 원: 먹물 얼룩 등 바닥 판정)
    hurt: {rx: 7, ry: 11, up: 12},     // 보스 몸에 맞는 범위: 발밑에서 up만큼 위, 다리·치마를 덮는 타원
    invuln: 1.0,                   // 피격 후 무적 시간
  },

  // 그리는 동안 시간 감속 (요괴 30%) — 정신 집중 능력이 더 낮춤
  drawSlow: 0.3,

  ink: {
    max: 100,
    costPerPx: 0.12,               // 1280 기준 0.06 → 640 기준 2배
    regen: 7,                      // 그리지 않을 때 초당 회복
    minStart: 5,                   // 그리기 시작 조건
    strokeBase: 3,                 // 획 하나마다 드는 기본 먹물 (아주 짧은 획을 마구 긋지 않게)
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
    squareFill: 0.875,             // 회전 상자를 이만큼 채우면 사각형 (원 ≈ 0.79, 사각형 ≈ 0.95)
    squareFillCorners: 0.84,       // 꼭짓점이 3~5개 보이면 이 정도만 채워도 사각형
    // 너그러운 판정 (설정에서 켬)
    lenient: {closeGap: 34, closeGapRatio: 0.2, closeTurnDeg: 235, cornerDeg: 68, squareFill: 0.86},
  },

  // 부적 기본 수치
  talisman: {
    slashDmg: 4,
    slashWidth: 4,                 // 선 중심에서 판정 폭 (요괴 반지름에 더함)
    slashGiantMul: 2,              // 거대 요괴에게 일필 추가 배율
    sealDmg: 11,                   // 봉인진 (2막): 안의 요괴에게 큰 피해만 (묶지 않음 — 멈추는 건 금줄의 몫)
    thunderDmg: 6,                 // 뇌부 (2막)
    thunderWidth: 13,              // 일필보다 훨씬 넓은 판정
    thunderShock: 0.35,            // 맞은 요괴가 감전돼 멈칫하는 시간
    ropeFreeze: 3,                 // 금줄 결계 (1막): 안의 요괴를 멈추는 시간, 피해 없음
    ropeBossFreeze: 1.5,
    ropeVuln: 0.25,                // 금줄에 멈춘 요괴·보스가 받는 피해 +25% (금줄 강화가 더 올림)
    bombDmg: 12,                   // 폭부 (3막): 삼각형 안 피해
    bombBlastDmg: 9,               //             바깥으로 터지는 폭발 피해
    bombBlast: 30,                 //             삼각형 바깥으로 폭발이 닿는 거리
    bombKnock: 200,
  },

  // 요괴
  enemy: {
    max: 1000,
    jabgwi: {hp: 3, hpPerMin: 0.45, speed: 25, speedPerMin: 3, r: 5, xp: 1, dmg: 1},   // 1막 동안 일필 한 번에 잡히는 체력
    giant: {hp: 45, hpPerMin: 10, speed: 15, r: 13, xp: 8, dmg: 1},
    // 2막 요괴. hpPerMin의 "분"은 게임 전체 시간 (2막은 3분부터)
    swarm: {hp: 2, hpPerMin: 0.4, speed: 33, speedPerMin: 1.5, r: 4, xp: 1},          // 떼거리: 작고 빠르게 뭉쳐 다님
    charger: {hp: 6, hpPerMin: 1.5, speed: 19, r: 7, xp: 3,                            // 돌진: 웅크렸다가 빠르게 달려듦
      range: 125, windup: 0.65, dashSpeed: 235, dashTime: 0.6, recover: 1.3},
    goblin: {hp: 26, speed: 70, r: 6, xp: 10},                                         // 보물 도깨비 (돌발 사건)
    shell: {hp: 10, hpPerMin: 1, speed: 20, r: 8, xp: 5},                               //   폭부 안에 들면 한 번에 깨지고 쓰러짐                             // 갑각 요괴 (3막): 폭발로만 껍질이 깨짐
    chunk: {hp: 70, speed: 24, r: 21, xp: 15},                                          // 묵귀의 먹 덩어리 (보스 2단계)
    spitter: {hp: 8, hpPerMin: 1.5, speed: 24, r: 6, xp: 4,                            // 먹물: 거리를 두고 먹물을 뱉음
      keepMin: 105, keepMax: 165, fireEvery: 3.4, windup: 0.6, shotSpeed: 74},
  },

  // 먹물 탄, 먹 얼룩 (밟으면 먹물이 빠져나감)
  hazard: {
    shotR: 4, shotLife: 4.5,
    shotStain: {r: 10, life: 3.5},  // 먹물 탄이 땅에 떨어진 자리
    drain: 26,                     // 얼룩 위에 있으면 초당 빠져나가는 먹물
    maxStains: 40,
  },

  // 막별 등장 시간표 (t = 막 시작부터의 초). start: 이 막이 게임 전체에서 시작하는 시각
  acts: {
    1: {
      start: 0,
      bossAt: 150,                   // 2:30 수문장 등장
      jabgwiRate: t => 0.8 + t * 0.015,          // 초당 잡귀 수 (0:00 0.8 → 2:30 3.05)
      giantFirst: 40,
      giantEvery: t => Math.max(7, 16 - t * 0.05),
      rings: [50, 95, 132],          // 잡귀 무리가 둘러싸는 시점 (1막엔 범위 피해가 없으니 작게: 금줄로 세우고 일필로)
      ringCount: t => 12 + Math.floor(t / 30),
      bossSpawnMul: 0.35,            // 보스전 동안 잡귀 등장 배율
      restAfterBoss: 4,              // 보스 처치 후 휴식 시간
    },
    2: {
      start: 180,
      xpMul: 1.4,                    // 혼의 양 배율 (레벨업이 막마다 고르게 나오도록)
      bossAt: 200,                   // 막 시작 3:20 후 (전체 6:20) 스승의 그림자
      jabgwiRate: t => 0.6 + t * 0.006,         // 새 요괴가 섞이므로 잡귀는 1막 끝보다 적게
      giantFirst: 25,
      giantEvery: t => Math.max(10, 16 - t * 0.03),
      rings: [70, 150],
      ringCount: t => 14 + Math.floor(t / 30),
      swarmFirst: 8, swarmEvery: t => Math.max(8, 14 - t * 0.03), swarmSize: t => 8 + Math.floor(t / 30),
      chargerFirst: 25, chargerEvery: t => Math.max(5, 10 - t * 0.025),
      spitterFirst: 45, spitterEvery: t => Math.max(8, 14 - t * 0.03), spitterMax: 5,
      bossSpawnMul: 0.35,
      restAfterBoss: 4,
    },
    3: {
      start: 420,
      xpMul: 2.3,                    // 혼의 양 배율: 3막은 요괴가 단단하고 드물어 혼이 적으므로 더 진하게
      bossAt: 120,                   // 막 시작 2:00 후 (전체 9:00) 묵귀 — 3단계라 오래 걸림
      jabgwiRate: t => 0.7 + t * 0.007,
      giantFirst: 30,
      giantEvery: t => Math.max(13, 20 - t * 0.05),
      rings: [55, 100],
      ringCount: t => 14 + Math.floor(t / 25),
      swarmFirst: 8, swarmEvery: t => Math.max(8, 13 - t * 0.04), swarmSize: t => 8 + Math.floor(t / 25),
      chargerFirst: 20, chargerEvery: t => Math.max(6, 10 - t * 0.03),
      spitterFirst: 30, spitterEvery: t => Math.max(10, 14 - t * 0.03), spitterMax: 4,
      shellFirst: 8, shellEvery: t => Math.max(6, 10 - t * 0.035),
      bossSpawnMul: 0.3,
      restAfterBoss: 5,
    },
    // 무한 모드 (엔딩 뒤). start는 시작할 때 정함 (엔딩에서 이어하면 600, 새로 하면 0)
    4: {
      start: 0,
      bossAt: Infinity,
      jabgwiRate: t => 1.0 + t * 0.012,
      giantFirst: 25, giantEvery: t => Math.max(6, 15 - t * 0.02),
      rings: Array.from({length: 60}, (_, k) => 50 + k * 75),
      ringCount: t => Math.min(40, 16 + Math.floor(t / 20)),
      swarmFirst: 10, swarmEvery: t => Math.max(5, 12 - t * 0.02), swarmSize: t => Math.min(24, 8 + Math.floor(t / 25)),
      chargerFirst: 30, chargerEvery: t => Math.max(3, 9 - t * 0.015),
      spitterFirst: 45, spitterEvery: t => Math.max(6, 13 - t * 0.015), spitterMax: 8,
      shellFirst: 60, shellEvery: t => Math.max(4, 10 - t * 0.015),
      bossSpawnMul: 0.6,
      restAfterBoss: 0,
      hpRamp: t => 1 + t / 240,               // 요괴 체력 배율: 4분마다 +100%
      endlessBossFirst: 90, endlessBossEvery: 100,
      endlessBosses: [1, 2, 3],               // 돌탈 수문장, 스승의 그림자 중 무작위 (바로 앞 보스와는 다르게)
      mukgwiEvery: 3,                         // 묵귀(3)는 이 번째마다만 나옴 (3, 6, 9번째 보스). 첫 보스로 나오면 너무 힘들어서
      endlessBossHpUp: 0.6,                   // 돌아올 때마다 체력 +60%
      xpMulFresh: 1.5,                        // 혼의 양 배율: 타이틀에서 새로 시작 (Lv 1부터)
      xpMulCarry: 2.5,                        //               엔딩 뒤 이어서 (Lv 25 안팎이라 레벨마다 필요한 혼이 많음)
    },
  },

  // 1막 보스 돌탈 수문장. hit: 공격 판정 타원 (스프라이트 너비·높이에 대한 비율, oy는 가운데에서 아래로)
  boss: {
    hit: {rx: 0.47, ry: 0.48, oy: 0.05},
    hp: 260,
    speed: 20,
    r: 36,
    patternGap: [3.6, 2.6],        // 패턴 사이 간격 (체력 절반 이하에서 짧아짐)
    telegraph: 1.0,                // 돌진 예고 시간
    chargeSpeed: 270,
    chargeDist: 330,
    stun: 0.9,                     // 돌진 후 빈틈
    stunInterrupted: 1.6,          // 금줄로 돌진을 끊었을 때
    stunDmgMul: 1.5,               // 빈틈일 때 받는 피해 배율
    summonCount: [6, 9],
    xp: 30,
  },

  // 2막 보스 스승의 그림자: 순간이동 + 스승의 부적 흉내 (먹 얼룩을 남김)
  shadow: {
    hit: {rx: 0.36, ry: 0.47, oy: 0.02},
    hp: 480,
    speed: 30,
    r: 24,
    keep: 115,                     // 주인공과 이 정도 거리를 두고 맴돎
    patternGap: [2.6, 1.8],
    fade: 0.55,                    // 순간이동: 사라지는 시간
    appear: 0.35,
    circleR: 56,                   // 흉내 낸 봉인진 반지름 (주인공이 서 있던 자리)
    circleTime: 1.4,               // 다 그릴 때까지 — 그 전에 원 밖으로 나가면 피함
    slashLen: 230,
    slashAim: 0.65,                // 일필 흉내: 경고선을 보여 주는 시간
    slashTime: 0.55,               //               선을 긋는 시간
    hitWidth: 6,
    stainLife: 7,
    stun: 1.1,
    stunInterrupted: 1.9,          // 그리는 도중 금줄에 갇히면 붓이 끊김
    stunDmgMul: 1.5,
    xp: 60,
  },

  // 3막 최종 보스 묵귀: ① 번지는 먹 → ② 갈라지는 몸 → ③ 핵 봉인
  mukgwi: {
    hit: {rx: 0.41, ry: 0.41, oy: 0.06},
    hp: 560,                       // 1단계 체력 (다 깎으면 몸이 갈라짐)
    r: 46, speed: 14,
    arena: {start: 330, min: 180, shrink: 55, p3: 230, drain: 40, hurtEvery: 1.4},   // 먹물 원: 시작 반지름 → 최소, 줄어드는 시간(초), 3단계 반지름
    volley: {every: [3.2, 2.4], shots: [8, 12], speed: 70},                        // 먹물 탄 사방 발사
    summon: {every: 11, shells: 2, swarm: 6},
    chunks: 3,                     // 2단계: 껍질 덮인 먹 덩어리 수
    core: {r: 16, speed: 22, seals: 3, minR: 16, cover: 8, stun: 1.4, volleyEvery: 3.6},   // 3단계: 봉인진 3번. 넓이가 반지름 minR 원 이상이고, 핵 가운데에서 선까지 cover 이상 (핵 그림 지름 36)
    xp: 80,
  },

  // 바닥에 남는 선 자국 (잔먹, 화염 먹)
  trail: {
    fullLen: 100,                  // 이 길이 이상 그은 선이라야 자국 피해가 온전함
    minMul: 0.5,                   // 아주 짧은 선의 자국 피해 배율
    maxMarks: 8,                   // 동시에 남는 선 자국 수 (넘으면 오래된 것부터 사라짐)
    maxStack: 3,                   // 한 요괴가 겹친 자국에서 동시에 받는 피해의 최대 겹 수
  },

  // 혼 구슬
  orb: {
    pickup: 44,                    // 기본 끌어당김 범위 (주인공 몸 가운데 아래쪽에서 잼)
    collect: 10,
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

  // 혼부름 방울 (무한 모드): 무당이 혼을 부를 때 흔드는 방울. 주우면 맵에 흩어진 혼 구슬이 모두 빨려 옴
  bell: {
    chance: 0.003,                 // 일반 요괴 처치 시 떨어뜨릴 확률
    giantChance: 0.04,             // 거대 요괴·정예 처치 시
    cooldown: 40,                  // 한 번 떨어진 뒤 이 시간(초) 동안은 안 나옴
    life: 25,                      // 바닥에 남는 시간 (마지막 5초는 깜빡임)
    pickup: 12,                    // 줍는 거리
  },

  // 돌발 사건: 막 중간에 가끔 상황이 바뀜 (보스 전에는 멈춤)
  events: {
    first: 32,                     // 막 시작 후 첫 사건
    gap: [34, 48],                 // 사건 사이 간격 (무작위)
    quietBeforeBoss: 18,           // 보스 등장 직전에는 사건 없음
    parade: {count: [22, 30], speed: 55, spacing: 11, clearRatio: 0.7, bonusXp: 20},     // 요괴 행렬
    goblin: {life: 15},                                                                  // 보물 도깨비 (수치는 enemy.goblin)
    challenge: {time: 12, need: [8, 12, 14], pack: [16, 22, 26], bonusXp: 25},           // 한 획 도전 (막별 목표 수)
  },

  // 정예 요괴: 특성이 붙은 강한 요괴. 특정 부적이 답
  elite: {
    first: [55, 25, 20],           // 막별 첫 등장 (막 시작부터)
    gap: [[38, 48], [24, 34], [22, 30]],   // 막별 등장 간격
    maxAlive: [1, 2, 2],           // 막별 동시에 살아 있는 최대 수
    hpMul: 2.0, xp: 25, healChance: 0.6,
    hasteMul: 2.1,                 // 질주: 속도 배율
    splitCount: 3,                 // 분열: 베면 갈라지는 수
  },
  // 경험치 곡선: 다음 레벨까지 필요한 혼
  // 처음엔 10~20초마다, 1막 끝(혼 400~500개)에 Lv 11~13, 2막 끝에 Lv 20 안팎이 되도록 맞춤
  xpNeed: lv => [5, 9, 14, 22, 40, 64][lv - 1] || 90 + (lv - 7) * 5,
};

/* 능력 레벨별 수치 (0 = 능력 없음, 1~5 = 레벨) */
const ABIL = {
  inkpot:  {max: [0, 20, 40, 60, 80, 100]},                                // 먹물 최대량 +
  thick:   {brush: [2, 3, 3, 4, 4, 5], width: [0, 3, 5, 7, 9, 12]},        // 붓 굵기, 판정 폭 +
  linger:  {dur: [0, 1.5, 2, 2.5, 3, 3.5], dps: [0, 3, 4, 5, 6, 8]},
  focus:   {slow: [0.3, 0.25, 0.21, 0.17, 0.14, 0.11], dark: [0.16, 0.22, 0.27, 0.32, 0.37, 0.42]},
  soulgain: {per: 0.1},                                                     // 혼 거두기: 레벨마다 혼 경험치 +10% (레벨 제한 없음)
  inkflow: {regen: [0, 0.2, 0.4, 0.6, 0.85, 1.1]},                         // 먹 샘: 먹물 자동 회복 속도 +
  magnet:  {range: [0, 16, 32, 48, 66, 86]},                               // 기본 범위에 더함
  sharp:   {mul: [1, 1.3, 1.6, 1.9, 2.2, 2.6], wave: [0, 8, 10, 12, 14, 16], waveDmg: [0, 2, 3, 4, 5, 6]},
  sealup:  {mul: [1, 1.25, 1.5, 1.75, 2, 2.4], scale: [1, 1.08, 1.14, 1.2, 1.26, 1.32]},
  guard:   {count: [0, 1, 2, 3, 4, 5], dmg: [0, 3, 3, 4, 4, 5], radius: [0, 26, 28, 30, 32, 34]},
  engrave: {dur: [0, 2, 2.5, 3, 3.5, 4], dps: [0, 4, 5, 6, 7, 9]},
  bomb:    {mul: [1, 1.25, 1.5, 1.75, 2, 2.4], blast: [0, 6, 12, 18, 24, 32]},     // 폭부 강화: 피해 배율, 폭발 거리 +
  chain:   {jumps: [0, 2, 3, 4, 5, 6], dmg: [0, 3, 4, 5, 6, 7], range: 72, origins: [0, 2, 2, 3, 3, 4]},   // 연쇄 뇌부
  rope:    {dur: [0, 0.5, 1, 1.5, 2, 2.5], vuln: [0, 0.2, 0.3, 0.4, 0.5, 0.6], tassel: [0, 3, 4, 5, 6, 8]}, // 금줄 강화
  // 부적 변형 (최대 3레벨): 숫자 대신 동작이 바뀜
  echo:    {delay: 0.35, count: [0, 1, 1, 2], mul: [0, 0.5, 0.8, 0.8]},      // 되돌아 베기: 일필이 한 번 더
  pull:    {reach: [0, 22, 34, 46], strength: [0, 0.55, 0.75, 0.95]},      // 끌어당기는 금줄: 바깥 요괴까지 가운데로
  burst:   {width: [0, 22, 32, 42], dmg: [0, 5, 8, 11], knock: [0, 160, 200, 240]},   // 터지는 봉인진: 바깥 고리 충격파
  splash:  {radius: [0, 18, 23, 28], dmg: [0, 3, 5, 7]},                    // 먹물 터짐: 쓰러진 요괴 주변에 피해
};

/* 진화: 주 능력을 최대(5)로, 짝 능력을 partnerLv 이상으로 올리면 다음 레벨업에 진화 카드가 나온다 */
const EVO_RULE = {mainLv: 5, partnerLv: 1};
const EVO = {
  fire:   {dur: 5, dps: 14, extraWidth: 5},            // 화염 먹: 일필·뇌부 선이 불길로 남음 (잔먹 대신)
  great:  {bossMul: 1.6, bigMul: 1.5},                 // 대봉인: 안의 작은 일반 요괴는 즉시 봉인, 큰 요괴·정예는 bigMul배, 보스는 bossMul배
  blade:  {dps: 10},                                   // 칼날 금줄: 금줄이 묶어 둔 동안 안의 요괴를 벰
  chainbomb: {count: 6, radius: 26, mul: 0.8, gap: 0.09, out: 16},   // 연쇄 폭부: 폭발 고리 바깥으로 작은 폭발 count번 (피해는 폭발 피해의 mul배)
  raijin: {every: 1.0, dmg: 9, radius: 26, range: 170, chain: 2, chainDmg: 5},    // 뇌신 부적: 수호 부적 레벨만큼 번개 기둥 (한 줄기 피해는 낮게, 다 맞으면 예전보다 셈)
};

/* 스프라이트 규격 — sprites 폴더에 PNG를 넣으면 이 규격대로 잘라 쓴다.
   PNG는 프레임을 가로로 이어 붙인 한 줄짜리 시트. 오른쪽을 보는 그림 기준. */
const SPRITE_SPECS = {
  // 주인공: 방향별 그림. down = 앞(아래로 갈 때·서 있을 때), up = 뒤(위로 갈 때), side = 옆(오른쪽, 왼쪽은 뒤집음)
  // 걷기 프레임을 따로 그리면 downWalk / upWalk / sideWalk 에 번호를 넣는다. 없으면 걸을 때 몸이 살짝 통통 튄다.
  hero:   {w: 48, h: 64, anims: {down: [0], up: [1], side: [2]}, fps: {}},
  jabgwi: {w: 12, h: 12, anims: {move: [0, 1]}, fps: {move: 4}},
  giant:  {w: 32, h: 32, anims: {move: [0, 1]}, fps: {move: 3}},
  boss:   {w: 96, h: 96, anims: {move: [0, 1], charge: [2], summon: [3]}, fps: {move: 3, charge: 1, summon: 1}},
  swarm:   {w: 10, h: 10, anims: {move: [0, 1]}, fps: {move: 6}},
  charger: {w: 16, h: 16, anims: {move: [0, 1], windup: [2], dash: [3]}, fps: {move: 5, windup: 1, dash: 1}},
  spitter: {w: 14, h: 14, anims: {move: [0, 1], spit: [2]}, fps: {move: 3, spit: 1}},
  goblin:  {w: 14, h: 14, anims: {move: [0, 1]}, fps: {move: 10}},
  shell:   {w: 16, h: 16, anims: {move: [0, 1], broken: [2, 3]}, fps: {move: 3, broken: 5}},
  chunk:   {w: 48, h: 48, anims: {move: [0, 1], broken: [2, 3]}, fps: {move: 3, broken: 4}},
  mukgwi:  {w: 128, h: 128, anims: {move: [0, 1], cast: [2], split: [3]}, fps: {move: 2, cast: 1, split: 1}},
  core:    {w: 36, h: 36, anims: {move: [0, 1]}, fps: {move: 4}},
  shadow:  {w: 80, h: 100, anims: {move: [0, 1], cast: [2]}, fps: {move: 2, cast: 1}},
};
