"use strict";
/* =========================================================================
   records.js — 기록과 진화 도감 (브라우저 localStorage에 저장)
   저장이 안 되는 환경(사생활 보호 모드 등)에서도 게임은 그대로 동작한다 (Store가 실패를 삼킴).
   ========================================================================= */
const Records = (() => {
  const DEF = {bestScore: 0, mostKills: 0, bestReach: 0, bestReachAct: 0, bestCleared: false, endlessBest: 0, clears: 0, runs: 0};
  let r = Object.assign({}, DEF, Store.get('records', {}));
  let codex = Object.assign({}, Store.get('codex', {}));
  let abilCodex = Object.assign({}, Store.get('abilCodex', {}));   // 능력 도감: 능력 id → 지금까지 올려 본 최고 레벨
  const save = () => Store.set('records', r);

  /** 한 판이 끝났을 때 기록 반영. 반환: 새로 세운 기록 {score, kills, reach, endless} */
  function submit({score, kills, act, globalT, cleared = false, endless = false, endlessT = 0}) {
    const nw = {};
    if (score > r.bestScore) { r.bestScore = score; nw.score = true; }
    if (kills > r.mostKills) { r.mostKills = kills; nw.kills = true; }
    if (!endless) {
      const reach = cleared ? 99999 : globalT;           // 엔딩을 본 판이 가장 멀리 간 판
      if (reach > r.bestReach) { r.bestReach = reach; r.bestReachAct = act; r.bestCleared = cleared; nw.reach = true; }
      if (cleared) r.clears++;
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
  return {submit, reachText, discover, discoverAbil,
    get data() { return r; }, get codex() { return codex; }, get abilCodex() { return abilCodex; },
    get endlessUnlocked() { return r.clears > 0; }};
})();
