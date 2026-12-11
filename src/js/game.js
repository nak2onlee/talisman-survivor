"use strict";
/* =========================================================================
   game.js — 게임 상태와 흐름
   화면 상태: title → intro(부적 해금 안내) → play ⇄ levelup / pause → dead / clear
   ========================================================================= */
const ACTS = {
  1: {name: '1막', place: '마을 어귀', unlocked: ['slash', 'rope'], newTalismans: ['slash', 'rope'],
    ring: ['잡귀 무리가 둘러싼다!', '금줄로 크게 둘러 세우고 일필로 베어라'],
    boss: ['돌탈 수문장', '금줄로 돌진을 끊고, 빈틈에 일필로 베어라'],
    defeat: ['수문장을 쓰러뜨렸다', '마을 어귀가 잠시 고요해진다'],
    clear: '마을 어귀를 지켜냈다',
    hints: ['금줄에 멈춘 요괴는 더 아프게 맞는다 · 한 획으로 3마리 이상 맞히면 먹물이 회복된다',
      '거대 요괴는 가끔 체력을 채우는 약초를 떨군다']},
  2: {name: '2막', place: '버려진 사찰', unlocked: ['slash', 'rope', 'seal', 'thunder'], newTalismans: ['seal', 'thunder'],
    ring: ['요괴 무리가 둘러싼다!', '크게 원을 그려 봉인진으로 한꺼번에 태워라'],
    boss: ['스승의 그림자', '흉내 낸 부적을 피하고, 그리는 도중 가두어 붓을 끊어라'],
    defeat: ['스승의 그림자가 흩어졌다', '마지막 먹 한 방울이 붓에 스며든다'],
    clear: '사찰에 드리운 그림자를 걷어냈다',
    hints: ['떼거리 요괴는 뇌부로 · 웅크린 돌진 요괴는 금줄로 세워라 · 먹물 요괴의 탄은 선으로 지울 수 있다',
      '바닥의 먹 얼룩을 밟으면 먹물이 빠져나간다 · 금줄로 세운 무리를 봉인진으로 태우면 더 아프다']},
  3: {name: '3막', place: '묵귀의 골짜기', unlocked: ['slash', 'rope', 'seal', 'thunder', 'bomb'], newTalismans: ['bomb'],
    ring: ['요괴 무리가 둘러싼다!', '봉인진으로 태우거나 폭부로 터뜨려라'],
    boss: ['묵귀', '먹물이 번져 온다. 가운데에서 버텨라'],
    defeat: ['묵귀가 흩어졌다', '먹구름이 걷히고 새벽이 밝아온다'],
    clear: '묵귀를 물리치고 마을을 지켜냈다',
    hints: ['갑각 요괴의 껍질은 폭부의 폭발로만 깨진다 · 깨진 뒤에는 무엇으로든 쓰러뜨릴 수 있다',
      '지금까지 익힌 부적을 모두 쓸 수 있다 · 묵귀를 쓰러뜨리면 끝난다']},
};
// 무한 모드: 엔딩을 본 뒤 열림. 시간이 지날수록 강해지고, 보스가 더 강해져서 돌아온다
ACTS[4] = {name: '무한 모드', place: '끝나지 않는 밤', unlocked: ['slash', 'rope', 'seal', 'thunder', 'bomb'], newTalismans: [],
  ring: ['요괴 무리가 둘러싼다!', '크게 그려 한꺼번에 쓸어버려라'],
  boss: ['보스가 돌아왔다', '더 강해졌다'], defeat: ['다시 쓰러뜨렸다', '요괴는 끝없이 몰려온다'], clear: '', hints: []};
// 보스 몸에 맞는 범위: 발밑 위쪽, 다리·치마를 덮는 타원 (큰 보스가 닿아 보이면 맞도록).
// 일반 요괴와 먹물 탄은 예전처럼 발밑 작은 원 (CFG.player.radius)
function playerHitbox() { const P = Game.player, h = CFG.player.hurt; return {x: P.x, y: P.y - h.up, rx: h.rx, ry: h.ry}; }
// 타원 (cx, cy, rx, ry)이 주인공 범위에 닿았나
function touchesPlayer(cx, cy, rx, ry) { const h = playerHitbox(), ex = (h.x - cx) / (rx + h.rx), ey = (h.y - cy) / (ry + h.ry); return ex * ex + ey * ey < 1; }
const LAST_ACT = 3;          // 본편의 마지막 막
const ENDLESS = 4;

const Game = {
  state: 'title',
  act: 1,
  // ---- 진행 (막이 바뀌어도 이어짐)
  level: 1, xp: 0, kills: 0, score: 0,
  abil: {}, util: {}, picks: [], evo: {},
  player: {x: 0, y: 0, hp: 5, maxHp: 5, inv: 0, face: 1, dir: 'down', moving: false, animT: 0},
  // ---- 막 안에서만
  t: 0, time: 0, realTime: 0,
  ink: 100,
  unlocked: [],
  stroke: null,
  cam: {x: 0, y: 0},
  pendingLevels: 0, choices: [], choiceT: 0,
  bossSpawned: false, bossDefeated: false, restT: 0,
  spawnAcc: 0, nextGiant: 0, nextSwarm: 0, nextCharger: 0, nextSpitter: 0, ringsDone: 0,
  stats: {casts: {}},
  banner: null,
  snapshot: null,
  menu: {page: 'main', from: 'play'},
  settings: {sfx: 8, bgm: 4, lenient: false},   // 기본: 효과음 80%, 배경음 40%
  diff: 'normal',          // 난이도 (DIFFICULTY의 키)
  dev: false, debug: false,
  hideDev: false,          // 광고 영상 녹화용: H로 개발자 표시(무적·개발자 모드·디버그 화면·오류 문구)를 숨김
  god: false, lastRec: null, debugLog: [],
  strokeLayer: null,
  previewT: 0, preview: null,

  init() {
    const saved = Store.get('settings', {});
    if (saved.ver !== 2) { delete saved.sfx; delete saved.bgm; }   // 배경음이 생기면서 기본 음량을 새로 맞춤 (한 번만)
    this.settings = Object.assign(this.settings, saved, {ver: 2});
    Sfx.setVolume(this.settings.sfx / 10);
    Music.setVolume(this.settings.bgm / 10);
    this.dev = checkDevMode();                       // 개발자 모드 (?dev=<비밀 문구>)일 때만 디버그·시험 기능
    this.debug = this.dev && /[?&]debug/.test(location.search);
    this.debugLog = Store.get('debugStrokes', []);
    this.strokeLayer = makeCanvas(W, H);
    Background.build(1);
    this.newRun();
    this.state = 'title';
  },
  saveSettings() { Store.set('settings', this.settings); Sfx.setVolume(this.settings.sfx / 10); Music.setVolume(this.settings.bgm / 10); },
  // 지금 상황의 배경음악 이름 (music.js의 MUSIC_PLAN)
  musicKey(boss = false) { return this.act === ENDLESS ? (boss ? 'boss_endless' : 'endless') : `${boss ? 'boss' : 'act'}${this.act}`; },

  actCfg() { return CFG.acts[this.act]; },
  globalT() { return this.actCfg().start + this.t; },        // 게임 전체 시간 (HUD 표시, 요괴 체력)
  inkMax() { return CFG.ink.max + ABIL.inkpot.max[this.abil.inkpot]; },
  recOpts() { return Object.assign({}, CFG.rec, this.settings.lenient ? CFG.rec.lenient : {}); },

  // ---------- 진행 초기화·저장 (막 단위 이어하기)
  newRun() {
    this.level = 1; this.xp = 0; this.kills = 0; this.score = 0; this.picks = [];
    this.abil = {}; for (const a of ABILITIES) this.abil[a.id] = 0;
    this.util = {}; for (const u of UTILITIES) this.util[u.id] = 0;
    this.evo = {};
    const hp0 = CFG.player.hp + diffCfg().hpPlus;     // 난이도: 쉬움은 하트 +2
    Object.assign(this.player, {hp: hp0, maxHp: hp0});
    this.act = 1;
    this.takeSnapshot();
  },
  takeSnapshot() {
    this.snapshot = JSON.parse(JSON.stringify({level: this.level, xp: this.xp, kills: this.kills, score: this.score,
      abil: this.abil, util: this.util, picks: this.picks, evo: this.evo, hp: this.player.hp, maxHp: this.player.maxHp, act: this.act}));
  },
  // ---------- 저장하고 나가기: 막을 깨면 "다음 막 시작 전" 상태를 브라우저에 저장. 타이틀의 "이어하기"로 그 막부터
  saveRun(next) {
    Store.set('run', {v: 1, diff: this.diff, next, level: this.level, xp: this.xp, kills: this.kills, score: this.score, abil: this.abil, util: this.util,
      picks: this.picks, evo: this.evo, hp: this.player.hp, maxHp: this.player.maxHp, at: Date.now()});
  },
  get savedRun() { const r = Store.get('run', null); return r && r.v === 1 && ACTS[r.next] ? r : null; },
  continueRun() {
    const r = this.savedRun; if (!r) return;
    this.diff = r.diff || 'normal';
    this.newRun();
    Object.assign(this, {level: r.level, xp: r.xp, kills: r.kills, score: r.score, abil: Object.assign(this.abil, r.abil),
      util: Object.assign(this.util, r.util), picks: r.picks || [], evo: r.evo || {}});
    Object.assign(this.player, {hp: r.hp, maxHp: r.maxHp});
    this.act = r.next - 1;
    Music.stop(1.0);                                 // 타이틀 음악 1초 페이드아웃 → 막 사이 스토리 → 다음 막
    this.nextAct(r.next);
  },
  restoreSnapshot() {
    const s = JSON.parse(JSON.stringify(this.snapshot));
    Object.assign(this, {level: s.level, xp: s.xp, kills: s.kills, score: s.score, abil: s.abil, util: s.util, picks: s.picks, evo: s.evo, act: s.act});
    this.player.hp = s.hp; this.player.maxHp = s.maxHp;
  },
  // 막 시작: 화면의 요괴와 바닥 효과는 초기화, 먹물 가득
  resetAct() {
    EN.clear(); Orbs.clear(); HealItems.clear(); SoulBell.clear(); Talismans.clear(); Boss.clear(); Hazards.clear(); FX.clear();
    Events.reset();
    Background.build(this.act);
    this.unlocked = ACTS[this.act].unlocked.slice();
    this.t = 0; this.time = 0;
    this.ink = this.inkMax();
    this.stroke = null; Sfx.brushStop();
    Object.assign(this.player, {x: CFG.world.w / 2, y: CFG.world.h * 0.72, inv: 0, face: 1, dir: 'down', moving: false, animT: 0});
    this.cam.x = clamp(this.player.x - W / 2, 0, CFG.world.w - W);
    this.cam.y = clamp(this.player.y - H / 2, 0, CFG.world.h - H);
    this.pendingLevels = 0; this.choices = [];
    this.bossSpawned = false; this.bossDefeated = false; this.restT = 0;
    const A = this.actCfg();
    this.spawnAcc = 0; this.nextGiant = A.giantFirst; this.ringsDone = 0;
    this.nextSwarm = A.swarmFirst ?? Infinity; this.nextCharger = A.chargerFirst ?? Infinity; this.nextSpitter = A.spitterFirst ?? Infinity;
    this.nextShell = A.shellFirst ?? Infinity;
    this.nextBoss = A.endlessBossFirst ?? Infinity; this.bossCycle = 0; this.lastEndlessBoss = 0;
    this.stats = {casts: {}, startKills: this.kills};
    this.banner = null; this.lastRec = null;
  },
  startNewGame(diff = this.diff) {
    this.diff = DIFFICULTY[diff] ? diff : 'normal';
    this.newRun();
    const m = this.dev && location.search.match(/[?&]act=(\d)/);            // 테스트용: ?act=2 → 1막을 마친 것처럼 레벨을 올려 2막부터
    if (m && +m[1] > 1 && ACTS[+m[1]]) { this.skipTo(+m[1]); return; }
    this.resetAct();
    Music.stop(1.0);                                 // 타이틀 음악 1초 페이드아웃 → 프롤로그 (막 음악은 부적 소개를 넘길 때부터)
    this.startStory('prologue', () => { this.state = 'intro'; this.introT = 0; UI.resetSel(); });   // 프롤로그 → 1막 부적 소개
  },
  // ---------- 스토리 장면 (story.js). 끝나면 onDone
  startStory(id, onDone) {
    this.cancelStroke();
    // 스토리 음악: 처음부터 1초 페이드인. 앞 곡이 줄어드는 중이면 다 줄어든 뒤 시작
    Music.request('story', true, 1.0, 1.0, Music.fading ? 1.0 : 0);
    Story.start(id, onDone);
    this.state = 'story'; UI.resetSel();
  },
  // 막 완료 화면의 "다음 막으로": 막 사이 스토리 → 다음 막
  nextAct(n) { this.startStory(`act${n - 1}to${n}`, () => this.startAct(n)); },
  // 다음 막: 레벨·능력·점수는 이어지고, 체력은 최대치의 절반만큼 회복, 먹물은 가득
  startAct(n) {
    const P = this.player;
    this.act = n;
    P.hp = Math.min(P.maxHp, P.hp + Math.ceil(P.maxHp / 2));
    this.takeSnapshot();
    this.resetAct();
    this.state = 'intro'; this.introT = 0;
    UI.resetSel();
    Music.stop();                                    // 다음 막 음악은 소개 화면을 넘길 때부터
  },
  // ---------- 무한 모드. carry: 엔딩 직후 이어서 (레벨·능력 유지), 아니면 타이틀에서 새로 시작
  startEndless(carry) {
    const P = this.player;
    // 무한 모드는 늘 보통 난이도. 쉬움으로 엔딩을 보고 이어서 하면 쉬움에서 받은 하트는 뺌
    if (carry && this.diff !== 'normal') { const plus = diffCfg().hpPlus; P.maxHp = Math.max(1, P.maxHp - plus); P.hp = Math.min(P.hp, P.maxHp); }
    this.diff = 'normal';
    if (!carry) this.newRun();
    CFG.acts[ENDLESS].start = carry ? 600 : 0;        // 요괴 체력 계산용 "게임 전체 시간"
    CFG.acts[ENDLESS].xpMul = carry ? CFG.acts[ENDLESS].xpMulCarry : CFG.acts[ENDLESS].xpMulFresh;   // 혼의 양 배율
    this.act = ENDLESS;
    if (carry) P.hp = Math.min(P.maxHp, P.hp + Math.ceil(P.maxHp / 2));
    this.endlessCarry = !!carry;
    this.takeSnapshot();
    this.resetAct();
    Music.stop(1.0);                                 // 타이틀 음악이 나오고 있었으면 1초 페이드아웃
    UI.resetSel();
    this.beginPlay();
  },
  // ---------- 그리기 연습: 요괴 없이 도형을 그려 보고 인식 결과를 확인
  startPractice() {
    this.newRun(); this.act = 1; this.resetAct();
    Music.stop(1.0);
    this.unlocked = ACTS[ENDLESS].unlocked.slice();
    this.cam.x = CFG.world.w / 2 - W / 2; this.cam.y = CFG.world.h * 0.72 - H / 2 - 20;
    this.practice = {results: [], done: {}};
    this.state = 'practice'; UI.resetSel();
  },
  skipTo(n) {
    for (let a = 1; a < n; a++) {
      this.act = a; this.unlocked = ACTS[a].unlocked.slice();
      const lv = a === 1 ? 8 : a === 2 ? 15 : 22;   // 자동 플레이로 잰 막 끝 레벨 (design.md 부록)
      while (this.level < lv) { this.level++; Upgrades.apply(this, pick(Upgrades.roll(this, this.unlocked))); }
      this.kills += a * 400;
    }
    this.startAct(n);
  },
  restartAct() { this.restoreSnapshot(); this.resetAct(); this.beginPlay(); },
  beginPlay() {
    this.state = 'play';
    // 막의 음악은 여기서 처음부터 (소개 화면을 클릭·스페이스바로 넘긴 순간 = 사용자 입력이라 브라우저가 재생을 허락함)
    Music.request(this.musicKey(), true);
    if (Shoot.on) { this.banner = null; return; }   // 촬영 모드: "1막 · 마을 어귀" 같은 제목 글자 없이
    if (this.act === ENDLESS) {
      this.banner = {text: '무한 모드 · 끝나지 않는 밤', sub: '얼마나 오래 버틸 수 있을까', t: 0, life: 3, color: PAL.U};
      return;
    }
    this.banner = {text: `${ACTS[this.act].name} · ${ACTS[this.act].place}`, sub: '요괴가 몰려온다. 붓을 들어라', t: 0, life: 3, color: PAL.cream};
  },

  // ---------- 요괴 등장
  spawnEnemy(type, x, y) {
    const i = EN.spawn(type, clamp(x, 10, CFG.world.w - 10), clamp(y, 10, CFG.world.h - 10), this.globalT());
    if (i >= 0 && this.act === ENDLESS) {            // 무한 모드: 시간이 갈수록 체력이 계속 오름
      const m = this.actCfg().hpRamp(this.t);
      EN.hp[i] = EN.maxHp[i] = Math.round(EN.maxHp[i] * m);
    }
    return i;
  },
  offscreenPos(margin = 24) {
    const {w, h} = CFG.world, c = this.cam;
    for (let k = 0; k < 10; k++) {
      const side = (Math.random() * 4) | 0;
      let x, y;
      if (side === 0) { x = c.x + Math.random() * W; y = c.y - margin; }
      else if (side === 1) { x = c.x + Math.random() * W; y = c.y + H + margin; }
      else if (side === 2) { x = c.x - margin; y = c.y + Math.random() * H; }
      else { x = c.x + W + margin; y = c.y + Math.random() * H; }
      if (x < 10 || y < 10 || x > w - 10 || y > h - 10) continue;     // 맵 밖이면 다른 쪽
      return {x, y};
    }
    return {x: clamp(c.x - margin, 10, w - 10), y: clamp(c.y - margin, 10, h - 10)};
  },
  updateSpawns(dt) {
    if (this.bossDefeated) return;
    const A = this.actCfg(), t = this.t, act = ACTS[this.act];
    const D = diffCfg();
    this.spawnAcc += A.jabgwiRate(t) * (this.bossSpawned ? A.bossSpawnMul : 1) * D.spawn * dt;   // 난이도: 나오는 양
    if (!(this.spawnAcc < 50)) this.spawnAcc = 50;        // 안전장치: 시간이 크게 건너뛰어도 한 번에 너무 많이 만들지 않음 (무한 반복 방지)
    while (this.spawnAcc >= 1) { this.spawnAcc -= 1; const p = this.offscreenPos(); this.spawnEnemy(ETYPE.JABGWI, p.x, p.y); }
    if (!this.bossSpawned && t >= this.nextGiant) {
      const p = this.offscreenPos(50); this.spawnEnemy(ETYPE.GIANT, p.x, p.y);
      this.nextGiant = t + A.giantEvery(t);
    }
    // 2막: 떼거리 요괴는 한 덩어리로 몰려옴 → 뇌부 한 획으로 쓸어버릴 기회
    if (this.bossSpawned && this.act >= 3) return;   // 묵귀전: 보스가 직접 부르는 요괴와 잡귀만
    const mul = (this.bossSpawned ? 2.2 : 1) / D.spawn;   // 보스전 동안은 뜸하게, 쉬움은 더 뜸하게
    if (t >= this.nextSwarm) {
      const p = this.offscreenPos(30), n = Math.max(3, Math.round(A.swarmSize(t) * D.spawn));
      for (let k = 0; k < n; k++) this.spawnEnemy(ETYPE.SWARM, p.x + rand(-14, 14), p.y + rand(-14, 14));
      this.nextSwarm = t + A.swarmEvery(t) * mul;
    }
    if (t >= this.nextCharger) {
      const p = this.offscreenPos(24); this.spawnEnemy(ETYPE.CHARGER, p.x, p.y);
      this.nextCharger = t + A.chargerEvery(t) * mul;
    }
    if (t >= this.nextShell) {                       // 3막: 갑각 요괴
      const p = this.offscreenPos(24); this.spawnEnemy(ETYPE.SHELL, p.x, p.y);
      this.nextShell = t + A.shellEvery(t) * mul;
    }
    if (t >= this.nextSpitter) {
      if (EN.count(ETYPE.SPITTER) < A.spitterMax) { const p = this.offscreenPos(24); this.spawnEnemy(ETYPE.SPITTER, p.x, p.y); }
      this.nextSpitter = t + A.spitterEvery(t) * mul;
    }
    // 잡귀 무리가 둥글게 둘러쌈 → 금줄로 세우고 베거나(1막), 봉인진으로 한꺼번에 태울(2막) 기회
    if (this.ringsDone < A.rings.length && t >= A.rings[this.ringsDone]) {
      this.ringsDone++;
      const n = Math.round(A.ringCount(t) * D.spawn), R = 175, P = this.player;
      for (let k = 0; k < n; k++) {
        const a = k / n * TAU;
        this.spawnEnemy(ETYPE.JABGWI, P.x + Math.cos(a) * R * 1.2, P.y + Math.sin(a) * R * 0.8);
      }
      this.banner = {text: act.ring[0], sub: act.ring[1], t: 0, life: 2.2, color: PAL.red3, small: true};
    }
    if (this.act === ENDLESS) {                      // 무한 모드: 보스가 번갈아 더 강해져서 돌아옴
      if (!this.bossSpawned && t >= this.nextBoss) {
        // 묵귀는 mukgwiEvery 번째마다만, 나머지는 다른 보스 중 무작위 (같은 보스가 연달아 나오지 않게)
        const mukTurn = A.mukgwiEvery && (this.bossCycle + 1) % A.mukgwiEvery === 0;
        const others = A.endlessBosses.filter(k => k !== 3);
        const pool = mukTurn ? [3] : others.filter(k => k !== this.lastEndlessBoss);
        const kind = pick(pool.length ? pool : others), mul = 1 + A.endlessBossHpUp * this.bossCycle;
        this.lastEndlessBoss = kind;
        this.bossSpawned = true; this.bossCycle++;
        Events.abort();                              // 진행 중인 돌발 사건은 끝냄
        Boss.spawn(kind, this.player.x, this.player.y, mul * D.bossHp);
        Music.request(this.musicKey(true), true, 0.5);   // 보스 음악: 지금 음악을 0.5초 줄이고 처음부터
        this.banner = {text: `${Boss.name} 귀환`, sub: `체력 ×${mul.toFixed(1)} · ${this.bossCycle}번째 보스`, t: 0, life: 3, color: PAL.P};
      }
      return;
    }
    if (!this.bossSpawned && t >= A.bossAt) {
      this.bossSpawned = true;
      Events.abort();
      Boss.spawn(this.act, this.player.x, this.player.y, D.bossHp);
      Music.request(this.musicKey(true), true, 0.5);   // 보스 음악: 막 음악을 0.5초 줄이고 처음부터
      this.banner = {text: act.boss[0], sub: act.boss[1], t: 0, life: 3.2, color: this.act >= 2 ? PAL.P : PAL.red3};
    }
  },
  onBossDefeated(bx, by) {
    if (Shoot.on) return;                            // 촬영 모드: 막을 끝내지 않음
    if (BOSS_CODEX_ID[Boss.name]) Records.killEnemy(BOSS_CODEX_ID[Boss.name]);   // 적 도감
    if (this.act === ENDLESS) {                      // 무한 모드: 끝나지 않고 다음 보스를 기다림
      Music.request(this.musicKey(), true, 1.0, 1.0, 1.0);   // 보스 음악 1초 페이드아웃 → 무한 모드 곡(3막 곡) 처음부터 1초 페이드인
      if (bx != null) SoulBell.drop(bx, by + 10, true);   // 보스를 쓰러뜨리면 혼부름 방울 하나
      this.bossSpawned = false; this.nextBoss = this.t + this.actCfg().endlessBossEvery;
      this.banner = {text: '보스를 쓰러뜨렸다', sub: '요괴는 끝없이 몰려온다', t: 0, life: 2.5, color: PAL.cream};
      return;
    }
    Music.stop(1.0);                                 // 보스 음악 1초 페이드아웃 → 스토리 장면·다음 막 음악으로
    this.bossDefeated = true; this.restT = this.actCfg().restAfterBoss;
    // 남은 요괴는 먹으로 흩어짐. 혼은 남기지 않음 (한꺼번에 쏟아져 레벨업이 몰리지 않게)
    Orbs.muted = true;
    for (let i = 0; i < EN.n; i++) if (!EN.dead[i]) Talismans.hurtEnemy(i, 9999, PAL.cream);
    Orbs.muted = false;
    Hazards.clear();
    const d = ACTS[this.act].defeat;
    this.banner = {text: d[0], sub: d[1], t: 0, life: 3.5, color: PAL.cream};
  },

  // ---------- 피격
  hurtPlayer() {
    const P = this.player;
    if (P.inv > 0 || this.god || this.state !== 'play') return;
    P.hp--; P.inv = CFG.player.invuln * diffCfg().invul;
    Sfx.hurt(); FX.shake(6); FX.flash(0.25, PAL.red);
    FX.burst(P.x, P.y - heroMid(), 12, [PAL.red, PAL.red3, PAL.white], 70, 0.5);
    for (let i = 0; i < EN.n; i++) {                 // 주변 요괴를 밀어내 숨 돌릴 틈
      const d = Math.hypot(EN.x[i] - P.x, EN.y[i] - P.y);
      if (d < 50) Talismans.knock(i, P.x, P.y, 220);
    }
    if (P.hp <= 0) this.onDeath();
  },
  onDeath() {
    this.cancelStroke();
    Music.stop();
    this.state = 'dead'; this.deadT = 0;
    this.result = this.submitRecords(false);
    FX.inkScatter(this.player.x, this.player.y - heroMid(), 40, true);
  },

  // 판이 끝났을 때 기록 저장 → 새 기록 표시용 결과
  submitRecords(cleared) {
    const endless = this.act === ENDLESS;
    const newRec = Records.submit({diff: this.diff, score: this.score, kills: this.kills, act: this.act, globalT: this.globalT(), cleared, endless, endlessT: this.t});
    return {newRec, endless, cleared};
  },

  // ---------- 경험치·레벨업
  gainXp(v) {
    this.xp += v; this.score += v;
    while (this.xp >= CFG.xpNeed(this.level)) { this.xp -= CFG.xpNeed(this.level); this.level++; this.pendingLevels++; }
  },
  openLevelUp() {
    this.choices = Upgrades.roll(this, this.unlocked);
    this.state = 'levelup'; this.choiceT = 0;
    Sfx.levelUp();
    FX.burst(this.player.x, this.player.y - heroMid(), 24, [PAL.soul, PAL.white, PAL.gold], 90, 0.7);
  },
  // 진화: 크게 번쩍이고 안내 문구
  onEvolve(def) {
    const P = this.player;
    Sfx.evolve();
    FX.flash(0.4, PAL.gold); FX.shake(6);
    for (let k = 0; k < 3; k++) FX.burst(P.x, P.y - heroMid(), 24, [PAL.gold, PAL.white, PAL.red3, PAL.o], 70 + k * 50, 0.9);
    const first = Records.discover(def.id);
    this.banner = {text: `진화! ${def.name}`, sub: first ? '진화 도감에 새로 기록되었다' : def.desc(), t: 0, life: 3.4, color: PAL.gold};
  },
  choose(i) {
    const c = this.choices[i];
    if (!c || this.choiceT < 0.3) return;            // 실수로 바로 클릭되는 것 방지
    Upgrades.apply(this, c);
    if (c.kind === 'abil') Records.discoverAbil(c.def.id, this.abil[c.def.id]);   // 능력 도감
    Sfx.pick();
    this.pendingLevels--;
    if (this.pendingLevels > 0) this.openLevelUp(); else this.state = 'play';
  },

  // ---------- 그리기
  startStroke(p) {
    if (this.state === 'practice') this.ink = this.inkMax();   // 연습: 먹물 무한
    if (this.ink < CFG.ink.minStart) {
      UI.cursorMsg('먹물 부족!', PAL.red3); Sfx.noInk(); return;
    }
    this.cam.x = Math.round(this.cam.x); this.cam.y = Math.round(this.cam.y);   // 그리는 동안 화면 고정
    const w = {x: p.x + this.cam.x, y: p.y + this.cam.y};
    const base = Math.min(this.ink, CFG.ink.strokeBase);   // 획마다 기본 먹물 (취소하면 돌려받음)
    this.ink -= base;
    this.stroke = {pts: [w], dry: [], spent: base, broke: false, camX: this.cam.x, camY: this.cam.y, lastT: performance.now(), speed: 0};
    const g = this.strokeLayer.getContext('2d'); g.clearRect(0, 0, W, H);
    this.preview = null; this.previewT = 0;
    Sfx.brushStart();
  },
  extendStroke(list) {
    const s = this.stroke; if (!s) return;
    const g = this.strokeLayer.getContext('2d');
    const size = ABIL.thick.brush[this.abil.thick];
    const stamp = brushStamp(g, PAL.ink, PAL.ink2, size), dry = dryStamp(g, PAL.ink3);
    let moved = 0;
    for (const sp of list) {
      const p = {x: sp.x + s.camX, y: sp.y + s.camY};
      if (!s.broke) {
        const last = s.pts[s.pts.length - 1], d = Math.hypot(p.x - last.x, p.y - last.y);
        if (d < 1) continue;
        const cost = this.state === 'practice' ? 0 : d * CFG.ink.costPerPx;
        let q = p;
        if (this.ink < cost) {                       // 먹물이 떨어짐: 남은 만큼만 긋고 획은 유지
          const f = this.ink / cost;
          q = {x: last.x + (p.x - last.x) * f, y: last.y + (p.y - last.y) * f};
          s.spent += this.ink; this.ink = 0; s.broke = true;
          s.dry.push(q, p);
          UI.cursorMsg('먹물이 다 떨어졌다', PAL.cream);
        } else { this.ink -= cost; s.spent += cost; }
        s.pts.push(q); moved += d;
        plotLine(last.x - s.camX, last.y - s.camY, q.x - s.camX, q.y - s.camY, stamp);
        if (s.broke) plotLine(q.x - s.camX, q.y - s.camY, p.x - s.camX, p.y - s.camY, dry);
      } else {
        const last = s.dry[s.dry.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) < 2) continue;
        s.dry.push(p);
        plotLine(last.x - s.camX, last.y - s.camY, p.x - s.camX, p.y - s.camY, dry);   // 마른 붓 자국
      }
    }
    // 붓 소리: 그리는 속도에 따라
    const now = performance.now(), dtm = Math.max(1, now - s.lastT);
    s.speed = lerp(s.speed, moved / dtm * 1000, 0.5); s.lastT = now;
    Sfx.brushSpeed(s.broke ? 0 : s.speed);
  },
  finishStroke() {
    const s = this.stroke; if (!s) return;
    this.stroke = null; Sfx.brushStop();
    const res = Recognizer.analyze(s.pts, this.recOpts());
    if (Shoot.on) Shoot.fixRec(res);                 // 촬영 모드 자동 획: 의도한 모양으로 바로잡음
    if (this.debug) this.logStroke(s.pts, res);
    if (this.state === 'practice') { this.practiceResult(s.pts, res); return; }
    if (res.type === 'none') {                       // 클릭만 했거나 너무 짧은 선: 아무 일도 없으니 쓴 먹물을 돌려받음
      this.ink = Math.min(this.inkMax(), this.ink + s.spent);
      return;
    }
    const out = Talismans.cast(res);
    this.lastRec = {res, out, t: 2.5};
  },
  // 그리기 연습: 결과를 기록하고 획을 부적 색으로 잠시 보여 줌
  practiceResult(pts, res) {
    const pr = this.practice, t = res.type !== 'none' ? SHAPE_TO_TALISMAN[res.type] : null;
    const color = {slash: [PAL.white, PAL.cream], seal: [PAL.red, PAL.red2], rope: [PAL.Y, PAL.y], thunder: [PAL.J, PAL.j], bomb: [PAL.e, PAL.t]}[t] || [PAL.ink3, PAL.inkWash];
    const img = renderStroke(res.poly || pts, color[0], color[1], 3, !!res.closed);
    pr.results.unshift({res, t, img, age: 0});
    if (pr.results.length > 4) pr.results.pop();
    if (t) { if (!pr.done[t]) Sfx.levelUp(); pr.done[t] = true; Sfx.pick(); } else Sfx.fizzle();
  },
  // 일시정지 등으로 획 취소: 쓴 먹물을 돌려받음
  cancelStroke() {
    const s = this.stroke; if (!s) return;
    this.ink = Math.min(this.inkMax(), this.ink + s.spent);
    this.stroke = null; Sfx.brushStop();
  },
  logStroke(pts, res) {
    const rec = {at: new Date().toISOString(), lenient: this.settings.lenient, type: res.type, closedBy: res.closedBy || null,
      round: res.round != null ? +res.round.toFixed(3) : null, corners: res.corners ?? null, reversals: res.reversals ?? null,
      turnDeg: res.turnDeg != null ? Math.round(res.turnDeg) : null,
      pts: pts.map(p => [+(p.x - pts[0].x).toFixed(1), +(p.y - pts[0].y).toFixed(1)])};
    this.debugLog.push(rec);
    if (this.debugLog.length > 300) this.debugLog.shift();
    Store.set('debugStrokes', this.debugLog);
  },
  exportDebugLog() {
    const blob = new Blob([JSON.stringify(this.debugLog, null, 1)], {type: 'application/json'});
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'stroke-log.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },

  // ---------- 일시정지
  openPause() {
    if (this.state === 'pause') return;
    this.cancelStroke();
    this.menu = {page: 'main', from: this.state};
    this.state = 'pause';
    UI.resetSel();
  },
  closePause() { if (this.state === 'pause') { this.state = this.menu.from; UI.resetSel(); } },
  toTitle() {
    Music.stop(0.5); this.titleMusic = false; this.cancelStroke(); this.newRun(); this.resetAct(); this.practice = null; this.state = 'title'; UI.resetSel();
    if (Sfx.ctx) this.startTitleMusic();             // 버튼을 누른 입력으로 돌아온 것이므로 바로 타이틀 음악
  },

  // ---------- 입력
  // 타이틀 음악: 사용자가 처음 클릭하거나 키를 누른 순간부터 (브라우저 자동 재생 제한)
  startTitleMusic() {
    if (this.titleMusic) return;
    if (this.state === 'title' || (this.state === 'pause' && this.menu.from === 'title')) { this.titleMusic = true; Music.request('title', true, 0.5, 0.5, Music.fading ? 0.5 : 0); }
  },
  onKey(code) {
    this.startTitleMusic();
    const st = this.state;
    if (code === 'F2') { if (this.dev) this.debug = !this.debug; return; }
    if (code === 'KeyH' && this.dev) { this.hideDev = !this.hideDev; return; }
    if (code === 'KeyC' && this.dev && (st === 'play' || st === 'intro')) { Shoot.toggle(); return; }   // 촬영 모드 켜고 끄기 (부적 소개 화면에서 켜면 막 제목 글자 없이 시작)
    if (Shoot.on && st === 'play' && /^(Digit|Numpad)[0-8]$/.test(code)) { Shoot.scene(+code.slice(-1)); return; }   // 장면 연출   // 녹화용: 개발자 표시 숨기기/보이기 (개발자 모드에서만)
    if (st === 'title') {
      if (code === 'Space' || code === 'Enter' || code === 'NumpadEnter') { Sfx.ui(); UI.activate(); }
      else UI.navKey(code);
    } else if (st === 'intro') {
      if (code === 'Escape') this.openPause();
      else if (code === 'Space' || code === 'Enter') this.beginPlay();
    } else if (st === 'play') {
      if (code === 'Escape' || code === 'Space') this.openPause();
      else if (this.dev && this.debug) this.debugKey(code);
    } else if (st === 'levelup') {
      if (code === 'Escape') this.openPause();                    // 레벨업 화면에서는 ESC만 메뉴
      else if (code === 'Digit1' || code === 'Numpad1') this.choose(0);
      else if (code === 'Digit2' || code === 'Numpad2') this.choose(1);
      else if (code === 'Digit3' || code === 'Numpad3') this.choose(2);
      else if (code === 'Enter') UI.activate();
      else UI.navKey(code);
    } else if (st === 'pause') {
      if (code === 'Escape') {
        if (this.menu.from === 'title') { this.state = 'title'; UI.resetSel(); }
        else if (this.menu.page !== 'main') { this.menu.page = 'main'; UI.resetSel(); }
        else this.closePause();
      }
      else if (code === 'Space' && this.menu.page === 'main') this.closePause();
      else if (code === 'Enter' || code === 'Space') UI.activate();
      else UI.navKey(code);
    } else if (st === 'story') {
      if (code === 'Escape') this.openPause();
      else if (code === 'Space' || code === 'Enter' || code === 'NumpadEnter') Story.advance();
    } else if (st === 'practice') {
      if (code === 'Escape') { this.cancelStroke(); this.toTitle(); }
      else if (code === 'KeyR' && this.practice) { this.practice.results = []; }
    } else if (st === 'dead' || st === 'clear') {
      if (code === 'Enter' || code === 'Space') UI.activate(); else UI.navKey(code);
    }
  },
  debugKey(code) {
    if (code === 'KeyK') { this.pendingLevels++; this.level++; }
    if (code === 'KeyB') {                          // 보스 직전으로 (무한 모드는 다음 보스 3초 전)
      const at = this.act === ENDLESS ? this.nextBoss : this.actCfg().bossAt;
      if (isFinite(at)) this.t = Math.max(this.t, at - 3);
    }
    if (code === 'KeyN' && !this.bossDefeated) {      // 이 막 바로 끝내기
      if (Boss.alive()) Boss.debugKill(); else { this.bossSpawned = true; this.onBossDefeated(); }
    }
    const devMsg = (t, c) => { if (!this.hideDev) UI.cursorMsg(t, c); };   // 녹화 중에는 시험용 키 안내도 숨김
    if (code === 'KeyG') { this.god = !this.god; devMsg(this.god ? '무적 켬' : '무적 끔', PAL.gold); }
    if (code === 'KeyL') this.exportDebugLog();
    if (code === 'KeyI') this.ink = this.inkMax();
    if (code === 'KeyV') Events.start(['parade', 'goblin', 'challenge'][(this._evK = ((this._evK ?? -1) + 1) % 3)]);   // 돌발 사건 차례로
    if (code === 'KeyX') Events.spawnElite();                                                                       // 정예 요괴
    if (code === 'KeyE') {                           // 다음 진화 재료를 최대로 + 레벨업 (진화 카드 확인용)
      const e = EVOLUTIONS.find(v => !this.evo[v.id] && v.needs.every(n => {
        const a = ABILITIES.find(x => x.id === n); return !a.needs || this.unlocked.includes(a.needs); }));
      if (e) { for (const n of e.needs) this.abil[n] = ABIL_MAX; this.pendingLevels++; this.level++; devMsg(`${e.name} 재료 최대`, PAL.gold); }
      else devMsg('이 막에서 얻을 진화가 없음', PAL.gold);
    }
  },
  onPointerDown(p) {
    this.startTitleMusic();
    if (Shoot.on && Shoot.drawing) return;           // 촬영 모드가 자동으로 그리는 중에는 실제 마우스를 무시 (획이 뒤섞이지 않게)
    if (this.state === 'play') this.startStroke(p);
    else if (this.state === 'practice') { if (!UI.click(p)) this.startStroke(p); }
    else if (this.state === 'story') Story.advance();
    else if (this.state === 'intro') this.beginPlay();
    else UI.click(p);
  },
  onPointerMove(list) { if (Shoot.on && Shoot.drawing) return; if (this.stroke && (this.state === 'play' || this.state === 'practice')) this.extendStroke(list); },
  onPointerUp() { if (Shoot.on && Shoot.drawing) return; if (this.stroke && (this.state === 'play' || this.state === 'practice')) this.finishStroke(); },
  onBlur() { if (this.state === 'play' || this.state === 'levelup') this.openPause(); },

  // ---------- 업데이트
  update(dt) {
    this.realTime += dt;
    // 레벨업·게임 중 메뉴: 페이드아웃하며 멈춤. 타이틀·스토리에서 연 메뉴는 그 음악을 그대로 둠
    Music.setPaused(this.state === 'levelup' || (this.state === 'pause' && this.menu.from !== 'title' && this.menu.from !== 'story'));
    Music.tick();
    UI.update(dt);
    if (this.banner) { this.banner.t += dt; if (this.banner.t > this.banner.life) this.banner = null; }
    if (this.state === 'play') this.updatePlay(dt);
    else if (this.state === 'levelup') this.choiceT += dt;
    else if (this.state === 'intro') this.introT += dt;
    else if (this.state === 'dead') { this.deadT += dt; FX.update(dt, dt); }
    else if (this.state === 'clear' || this.state === 'title') FX.update(dt, dt);
    else if (this.state === 'practice') this.updatePractice(dt);
    else if (this.state === 'story') Story.update(dt);
    if (this.lastRec) { this.lastRec.t -= dt; if (this.lastRec.t <= 0) this.lastRec = null; }
  },
  updatePractice(dt) {
    if (!this.practice) return;
    for (const r of this.practice.results) r.age += dt;
    if (this.stroke && (this.previewT -= dt) <= 0) {
      this.previewT = 0.1;
      const res = this.stroke.pts.length > 3 ? Recognizer.analyze(this.stroke.pts, this.recOpts()) : null;
      this.preview = res && res.type !== 'none' ? SHAPE_TO_TALISMAN[res.type] : null;
    }
  },
  updatePlay(dt) {
    if (Shoot.on && Shoot.frozen(dt)) return;        // 촬영 모드 히트스톱: 화면을 잠깐 멈춤
    Shoot.update(dt);                                // 촬영 모드: 장면 시간표, 자동으로 그리기
    const drawing = !!this.stroke;
    const slow = drawing ? (Shoot.on && Shoot.drawing ? Shoot.slowMul() : ABIL.focus.slow[this.abil.focus]) : 1;      // 그리는 동안 시간 감속 (촬영 모드 자동 그리기는 더 느리게)
    const wdt = dt * slow;
    this.t += wdt; this.time += wdt;

    // 플레이어 이동 (그리는 동안 50%)
    const P = this.player, ax = Input.axis();
    P.moving = !!(ax.x || ax.y);
    if (P.moving) {
      const L = Math.hypot(ax.x, ax.y);
      const sp = CFG.player.speed * (1 + 0.05 * this.util.speed) * (drawing ? CFG.player.drawMoveMul : 1);
      P.x += ax.x / L * sp * dt; P.y += ax.y / L * sp * dt;
      if (ax.x) P.face = ax.x;
      P.dir = ax.x ? 'side' : ax.y < 0 ? 'up' : 'down';      // 좌우가 섞이면 옆모습
    }
    P.animT += dt;
    const top = SPR.hero.spec.h + 2;               // 머리가 맵 밖으로 나가지 않게
    P.x = clamp(P.x, 20, CFG.world.w - 20); P.y = clamp(P.y, top, CFG.world.h - 14);
    if (drawing) {                                // 그리는 동안 화면이 고정되므로 화면 밖으로 못 나감
      P.x = clamp(P.x, this.cam.x + 10, this.cam.x + W - 10); P.y = clamp(P.y, this.cam.y + top, this.cam.y + H - 6);
    }
    if (P.inv > 0) P.inv -= wdt;

    // 먹물: 그리지 않을 때만 회복
    if (!drawing) this.ink = Math.min(this.inkMax(), this.ink + CFG.ink.regen * (1 + 0.1 * this.util.regen + ABIL.inkflow.regen[this.abil.inkflow || 0]) * dt);

    if (!Shoot.on) { this.updateSpawns(wdt); Events.update(wdt, this); }   // 촬영 모드에서는 평소 요괴·사건이 안 나옴
    EN.update(wdt, P.x, P.y - 6, () => this.hurtPlayer());     // 일반 요괴는 발밑 작은 원으로 (떼로 몰려도 너무 자주 맞지 않게)
    if (Shoot.on) Shoot.keepOut();                   // 촬영 모드: 요괴가 주인공 몸에 겹치지 않게
    Boss.update(wdt, () => this.hurtPlayer());
    Hazards.update(wdt, P);
    Talismans.update(wdt);
    Talismans.updateGuard(wdt, this.time);
    const range = this.bossDefeated ? 9999 : CFG.orb.pickup + ABIL.magnet.range[this.abil.magnet];
    const soulMul = 1 + ABIL.soulgain.per * (this.abil.soulgain || 0);   // 혼 거두기
    Orbs.update(wdt, P, range, v => this.gainXp(v * soulMul, v));
    HealItems.update(wdt, P);
    SoulBell.update(wdt, P);
    EN.compact();
    Orbs.merge(this.cam.x, this.cam.y);
    FX.update(wdt, dt);

    // 카메라: 그리는 동안 고정, 평소엔 부드럽게 따라감
    if (!drawing) {
      const tx = clamp(P.x - W / 2, 0, CFG.world.w - W), ty = clamp(P.y - heroMid() - H / 2, 0, CFG.world.h - H);
      const k = 1 - Math.exp(-dt * 7);
      this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k;
    }
    // 그리는 중 미리보기 (몇 프레임마다 인식)
    if (drawing && (this.previewT -= dt) <= 0) {
      this.previewT = 0.1;
      const res = this.stroke.pts.length > 3 ? Recognizer.analyze(this.stroke.pts, this.recOpts()) : null;
      if (res && Shoot.on) Shoot.fixRec(res);
      this.preview = res ? Talismans.resolve(res, this.unlocked) : null;
    }

    if (this.pendingLevels > 0 && !drawing && this.state === 'play' && !Shoot.on) this.openLevelUp();
    if (this.bossDefeated && (this.restT -= dt) <= 0 && this.state === 'play') {
      this.cancelStroke();
      this.state = 'clear'; UI.resetSel();
      this.result = this.act >= LAST_ACT ? this.submitRecords(true) : null;   // 엔딩: 기록 저장
      if (this.act < LAST_ACT) this.saveRun(this.act + 1);          // 다음 막 시작 전 상태를 저장 (타이틀의 "이어하기")
      else Store.set('run', null);                                  // 엔딩을 보면 저장한 진행은 끝
      if (this.act >= LAST_ACT) this.startStory('ending', () => { this.state = 'clear'; UI.resetSel(); });   // 엔딩 장면 → 결과
    }
  },

  // ---------- 그리기
  render(g) {
    const st = this.state;
    if (st === 'title') { UI.drawTitle(g); return; }
    if (st === 'practice') { UI.drawPractice(g); return; }
    if (st === 'story' || (st === 'pause' && this.menu.from === 'story')) {   // 스토리 장면 (메뉴는 그 위에)
      Story.draw(g);
      if (st === 'pause') UI.drawOverlay(g);
      else Input.drawTouch(g);
      return;
    }
    if (st === 'pause' && this.menu.from === 'title') { UI.drawOverlay(g); return; }   // 타이틀에서 연 설정
    const sh = FX.S.shake > 0.5 ? FX.S.shake : 0;
    const ox = sh ? Math.round(rand(-sh, sh) * 0.5) : 0, oy = sh ? Math.round(rand(-sh, sh) * 0.5) : 0;
    const cx = Math.round(this.cam.x) - ox, cy = Math.round(this.cam.y) - oy;
    Background.draw(g, Math.round(this.cam.x), Math.round(this.cam.y));
    Hazards.drawStains(g, cx, cy);
    Talismans.drawMarks(g, cx, cy, this.time);
    Boss.drawUnder(g, cx, cy, this.realTime);
    // 그리는 동안 화면이 살짝 어두워짐 (정신 집중일수록 더)
    if (this.stroke) { g.fillStyle = `rgba(20,18,30,${Shoot.on && Shoot.drawing ? Shoot.darkness() : ABIL.focus.dark[this.abil.focus]})`; g.fillRect(0, 0, W, H); }
    HealItems.draw(g, cx, cy, this.realTime);
    SoulBell.draw(g, cx, cy, this.realTime);
    Events.draw(g, cx, cy, this.realTime);
    Orbs.draw(g, cx, cy, this.realTime);
    EN.draw(g, cx, cy, this.realTime);
    this.drawPlayer(g, cx, cy);
    Boss.draw(g, cx, cy, this.realTime);
    Hazards.drawShots(g, cx, cy, this.realTime);
    Talismans.drawGuard(g, cx, cy, this.time);
    Talismans.drawEffects(g, cx, cy);
    if (Shoot.on) Shoot.drawFx(g, cx, cy);
    FX.drawCuts(g, cx, cy);                          // 일필 두 동강 조각
    FX.drawSparks(g, cx, cy);                        // 뇌부 스파크
    FX.drawParticles(g, cx, cy);
    Boss.drawOver(g, cx, cy, this.realTime);
    if (this.stroke) this.drawStroke(g, ox, oy);
    Background.drawVignette(g);
    if (st === 'play' || st === 'levelup' || st === 'pause') UI.drawPointers(g, cx, cy, this.realTime);   // 약초·보물 화살표
    FX.drawTexts(g, cx, cy);
    if (this.debug && !this.hideDev) UI.drawDebug(g, cx, cy);
    if (this.dev && !this.hideDev && this.lastError) drawText(g, `오류: ${this.lastError.msg} (${this.lastError.where})`.slice(0, 90), 4, H - 12, 'small', PAL.red3, 'left', PAL.ink);
    if (FX.S.flash > 0) { g.globalAlpha = Math.min(0.35, FX.S.flash); g.fillStyle = FX.S.flashColor; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
    if (st !== 'intro') UI.drawHud(g);
    UI.drawOverlay(g);
    Input.drawTouch(g);
    UI.drawCursor(g);
  },
  drawPlayer(g, cx, cy) {
    const P = this.player;
    if (this.state === 'dead') return;
    if (P.inv > 0 && ((P.inv * 16) | 0) % 2) return;            // 무적 시간 깜빡임
    const spec = SPR.hero.spec, sx = P.x - cx, sy = P.y - cy;
    const sw = Math.max(14, Math.round(spec.w * 0.45));
    g.fillStyle = 'rgba(28,26,36,0.4)'; g.fillRect(Math.round(sx - sw / 2), Math.round(sy - 1), sw, 2);
    // 걷기 그림이 있으면 그것을, 없으면 방향 그림을 통통 튀게
    const walk = P.dir + 'Walk', hasWalk = !!spec.anims[walk];
    const anim = P.moving && hasWalk ? walk : P.dir;
    const bob = P.moving && !hasWalk && ((P.animT * 8) | 0) % 2 ? -1 : 0;
    drawSprite(g, 'hero', anim, P.animT, sx, sy + bob, P.dir === 'side' && P.face < 0, null);
  },

  // 지금 그리고 있는 먹선 (화면 고정 레이어) + 시작점 표시
  drawStroke(g, ox, oy) {
    const s = this.stroke;
    g.drawImage(this.strokeLayer, ox, oy);
    const st = s.pts[0], sx = Math.round(st.x - s.camX + ox), sy = Math.round(st.y - s.camY + oy);
    // 시작점으로 돌아오면 닫힌 도형 → 가까워지면 붉은 원으로 알려줌
    const m = Input.mouse, len = Recognizer.pathLen(s.pts);
    const near = len > 75 && Math.hypot(m.x - sx, m.y - sy) < Math.max(this.recOpts().closeGap, len * this.recOpts().closeGapRatio);
    const blink = ((this.realTime * 6) | 0) % 2;
    pxRect(g, sx - 2, sy - 2, 5, 5, PAL.ink); pxRect(g, sx - 1, sy - 1, 3, 3, near ? PAL.red3 : PAL.red);
    const r = near ? 7 : 5 + blink;
    g.fillStyle = near ? PAL.red3 : PAL.red;
    for (const [dx, dy] of [[-r, 0], [r, 0], [0, -r], [0, r]]) g.fillRect(sx + dx - 1, sy + dy - 1, 2, 2);
    if (near) pxCircle(g, sx, sy, 9, PAL.red3);
  },
};
