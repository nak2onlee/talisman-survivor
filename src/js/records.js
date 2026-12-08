"use strict";
/* =========================================================================
   records.js — 기록과 진화 도감 (브라우저 localStorage에 저장)
   저장이 안 되는 환경(사생활 보호 모드 등)에서도 게임은 그대로 동작한다 (Store가 실패를 삼킴).
   ========================================================================= */
const Records = (() => {
  const DEF = {bestScore: 0, mostKills: 0, bestReach: 0, bestReachAct: 0, bestCleared: false, endlessBest: 0, clears: 0, runs: 0};
  let r = Object.assign({}, DEF, Store.get('records', {}));
  let codex = Object.assign({}, Store.get('codex', {}));
  let abilCodex = Object.assign({}, Store.get('abilCodex', {}));
  let enemyCodex = Object.assign({}, Store.get('enemyCodex', {}));   // 적 도감: 요괴 id → 쓰러뜨린 수
  let enemySaveT = 0;   // 능력 도감: 능력 id → 지금까지 올려 본 최고 레벨
  const save = () => Store.set('records', r);

  /** 한 판이 끝났을 때 기록 반영. 반환: 새로 세운 기록 {score, kills, reach, endless} */
  function submit({score, kills, act, globalT, cleared = false, endless = false, endlessT = 0, diff = 'normal'}) {
    const nw = {};
    if (score > r.bestScore) { r.bestScore = score; nw.score = true; }
    if (kills > r.mostKills) { r.mostKills = kills; nw.kills = true; }
    if (!endless) {
      const reach = cleared ? 99999 : globalT;           // 엔딩을 본 판이 가장 멀리 간 판
      if (reach > r.bestReach) { r.bestReach = reach; r.bestReachAct = act; r.bestCleared = cleared; nw.reach = true; }
      if (cleared) { r.clears++; if (diff === 'easy') r.clearsEasy = (r.clearsEasy || 0) + 1; }
    } else if (endlessT > r.endlessBest) { r.endlessBest = endlessT; nw.endless = true; }
    r.runs++;
    save();
    return nw;
  }
  // "3막 8:12" 또는 "엔딩"
  function reachText() {
    if (r.bestCleared) return '엔딩까지';
    if (!r.bestReach) return '-';
    return `${(ACTS[r.bestReachAct] || ACTS[1]).name} ${fmtTime(r.bestReach)}`;
  }
  // 진화 도감: 처음 발견하면 true
  function discover(id) {
    if (codex[id]) return false;
    codex[id] = true; Store.set('codex', codex);
    return true;
  }
  // 능력 도감: 레벨업에서 고르면 기록 (최고 레벨). 처음이면 true
  function discoverAbil(id, lv) {
    const first = !abilCodex[id];
    if (first || lv > abilCodex[id]) { abilCodex[id] = lv; Store.set('abilCodex', abilCodex); }
    return first;
  }
  // 적 도감: 쓰러뜨릴 때마다 셈 (저장은 처음 잡았을 때 바로, 그 뒤로는 몇 초에 한 번)
  function killEnemy(id) {
    const first = !enemyCodex[id];
    enemyCodex[id] = (enemyCodex[id] || 0) + 1;
    const now = Date.now();
    if (first || now - enemySaveT > 3000) { enemySaveT = now; Store.set('enemyCodex', enemyCodex); }
    return first;
  }
  function flush() { Store.set('enemyCodex', enemyCodex); }
  return {submit, reachText, discover, discoverAbil, killEnemy, flush, get enemyCodex() { return enemyCodex; },
    get data() { return r; }, get codex() { return codex; }, get abilCodex() { return abilCodex; },
    get endlessUnlocked() { return true; }};   // 무한 모드는 처음부터 할 수 있음 (예전엔 엔딩을 봐야 열렸음)
})();

/* 적 도감에 나오는 요괴와 보스 (sprite: 그림 이름, weak: 잘 통하는 부적) */
const ENEMY_CODEX = [
  {id: 'jabgwi', sprite: 'jabgwi', name: '잡귀', from: '1막부터', weak: '아무 부적', desc: '약하고 수가 많다. 둘러싸이기 전에 크게 한 번에 쓸어 담자'},
  {id: 'giant', sprite: 'giant', name: '거대 요괴', from: '1막부터', weak: '일필 (두 배 피해)', desc: '너무 커서 도형 안에 다 들어가지 않는다. 쓰러뜨리면 가끔 약초를 떨군다'},
  {id: 'swarm', sprite: 'swarm', name: '떼거리 요괴', from: '2막부터', weak: '뇌부', desc: '작은 무리로 뭉쳐 다닌다. 뭉친 곳에 번개를 그어라'},
  {id: 'charger', sprite: 'charger', name: '돌진 요괴', from: '2막부터', weak: '금줄 결계', desc: '웅크렸다가 빠르게 달려든다. 웅크린 틈에 묶어라'},
  {id: 'spitter', sprite: 'spitter', name: '먹물 요괴', from: '2막부터', weak: '봉인진', desc: '거리를 두고 먹물을 뱉는다. 떨어진 먹물은 밟으면 먹이 빠지는 얼룩이 된다'},
  {id: 'shell', sprite: 'shell', name: '갑각 요괴', from: '3막부터', weak: '폭부', desc: '단단한 껍질은 폭발로만 깨진다. 다른 부적은 튕겨 나간다'},
  {id: 'goblin', sprite: 'goblin', name: '보물 도깨비', from: '돌발 사건', weak: '금줄로 붙잡기', desc: '금빛 도깨비. 15초 안에 잡으면 줍는 즉시 레벨이 오르는 보물 상자를 떨군다'},
  {id: 'chunk', sprite: 'chunk', name: '먹 덩어리', from: '묵귀 2단계', weak: '폭부', desc: '묵귀의 몸이 갈라지며 나온 껍질 덮인 먹. 모두 깨야 핵이 드러난다'},
  {id: 'boss1', sprite: 'boss', name: '돌탈 수문장', from: '1막 보스', weak: '금줄로 묶고 일필', desc: '마을 어귀를 지키던 돌탈. 돌진하고 잡귀를 불러낸다'},
  {id: 'boss2', sprite: 'shadow', name: '스승의 그림자', from: '2막 보스', weak: '금줄로 흉내를 끊기', desc: '스승의 먹을 삼켜 만든 요괴. 순간이동하며 스승의 일필과 봉인진을 흉내 내고, 먹 얼룩을 남긴다'},
  {id: 'boss3', sprite: 'mukgwi', name: '묵귀', from: '3막 보스', weak: '폭부, 감싸는 봉인진', desc: '백 년을 기다린 요괴왕. 번지는 먹 → 갈라지는 몸 → 드러난 핵. 핵은 봉인진으로만 봉인된다'},
];
const BOSS_CODEX_ID = {'돌탈 수문장': 'boss1', '스승의 그림자': 'boss2', '묵귀': 'boss3'};
