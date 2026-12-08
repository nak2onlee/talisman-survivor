"use strict";
/* =========================================================================
   upgrades.js — 레벨업 능력, 유틸리티
   모든 능력은 눈에 보이는 변화가 있다 (먹선 굵기, 바닥에 남는 먹, 도는 부적 등).
   needs: 이 능력이 나오려면 해금돼 있어야 하는 부적
   ========================================================================= */
const ABILITIES = [
  {id: 'inkpot', name: '큰 먹통', icon: 'drop', needs: null,
    desc: lv => `먹물 최대량 +${ABIL.inkpot.max[lv] - ABIL.inkpot.max[lv - 1]}`},
  {id: 'inkflow', name: '먹 샘', icon: 'spring', needs: null,
    desc: lv => `먹물이 다시 차는 속도 +${Math.round(ABIL.inkflow.regen[lv] * 100)}% (그리지 않을 때)`},
  {id: 'soulgain', name: '혼 거두기', icon: 'soulUp', needs: null, max: Infinity,   // 레벨 제한 없음 (5레벨 뒤로는 유틸리티와 함께 나옴)
    desc: lv => `혼 구슬로 얻는 경험치 +${Math.round(ABIL.soulgain.per * lv * 100)}%` + (lv > SOULGAIN_SOFT ? ' (레벨 제한 없음)' : '')},
  {id: 'thick', name: '굵은 붓', icon: 'brush', needs: null,
    desc: () => '선의 공격 판정이 넓어지고 먹선이 굵어진다'},
  {id: 'linger', name: '잔먹', icon: 'wash', needs: null,
    desc: lv => `그린 선이 ${ABIL.linger.dur[lv]}초간 바닥에 번져 남아 닿는 요괴를 태운다`},
  {id: 'focus', name: '정신 집중', icon: 'eye', needs: null,
    desc: lv => `그리는 동안 요괴가 ${Math.round(ABIL.focus.slow[lv] * 100)}% 속도로 느려진다`},
  {id: 'magnet', name: '혼 끌어당김', icon: 'orb', needs: null,
    desc: () => '혼 구슬을 더 멀리서 끌어당긴다'},
  {id: 'sharp', name: '예리한 일필', icon: 'iconSlash', needs: 'slash',
    desc: lv => `일필 피해 ×${ABIL.sharp.mul[lv]}. 선을 따라 하얀 충격파가 퍼진다`},
  {id: 'sealup', name: '봉인진 강화', icon: 'iconSeal', needs: 'seal',
    desc: lv => `봉인진 피해 ×${ABIL.sealup.mul[lv]}, 범위 +${Math.round((ABIL.sealup.scale[lv] - 1) * 100)}%. 바깥에 두 번째 고리`},
  {id: 'guard', name: '수호 부적', icon: 'guard', needs: null,
    desc: lv => `주위를 도는 부적 ${ABIL.guard.count[lv]}장이 닿는 요괴를 자동 공격한다`},
  {id: 'engrave', name: '각인 봉인진', icon: 'engrave', needs: 'seal',
    desc: lv => `봉인진이 ${ABIL.engrave.dur[lv]}초간 바닥에 붉게 새겨져 들어오는 요괴를 태운다`},
  // 2·3막에서 해금되는 부적용 (1막에서는 나오지 않음)
  {id: 'chain', name: '연쇄 뇌부', icon: 'iconZig', needs: 'thunder',
    desc: lv => `뇌부에 맞은 요괴 ${ABIL.chain.origins[lv]}마리에서 번개가 갈라져 주변 요괴로 ${ABIL.chain.jumps[lv]}번 튄다`},
  {id: 'rope', name: '금줄 강화', icon: 'iconSquare', needs: 'rope',
    desc: lv => `금줄이 ${ABIL.rope.dur[lv]}초 더 멈추고, 멈춘 요괴가 받는 피해가 ${Math.round(ABIL.rope.vuln[lv] * 100)}% 더 늘어난다. 종이 술이 늘어난다`},
  {id: 'bomb', name: '폭부 강화', icon: 'iconTri', needs: 'bomb',
    desc: lv => `폭부 피해 ×${ABIL.bomb.mul[lv]}, 폭발이 ${ABIL.bomb.blast[lv] - ABIL.bomb.blast[lv - 1]}만큼 더 멀리 퍼진다`},
  // 부적 변형: 최대 3레벨, 부적의 동작 자체가 바뀜
  {id: 'echo', name: '되돌아 베기', icon: 'varEcho', needs: 'slash', max: 3, variant: true,
    desc: lv => `일필이 ${EVO_VARIANT_DELAY()}초 뒤 같은 자리를 ${ABIL.echo.count[lv]}번 더 벤다 (피해 ${Math.round(ABIL.echo.mul[lv] * 100)}%)`},
  {id: 'pull', name: '끌어당기는 금줄', icon: 'varPull', needs: 'rope', max: 3, variant: true,
    desc: lv => `금줄 바깥 가까이 있는 요괴까지 가운데로 끌어모아 멈춘다 (끌어오는 범위 ${['', '좁게', '보통', '넓게'][lv]})`},
  {id: 'burst', name: '터지는 봉인진', icon: 'varBurst', needs: 'seal', max: 3, variant: true,
    desc: lv => `봉인진 바깥으로 충격파가 퍼져 둘레의 요괴에게 피해 ${ABIL.burst.dmg[lv]} + 밀쳐낸다`},
  {id: 'splash', name: '먹물 터짐', icon: 'varSplash', needs: null, max: 3, variant: true,
    desc: lv => `쓰러진 요괴가 먹물로 터져 바로 옆 요괴에게 피해 ${ABIL.splash.dmg[lv]}. 그 요괴가 쓰러지면 또 터진다`},
];
const EVO_VARIANT_DELAY = () => ABIL.echo.delay;
const UTILITIES = [
  {id: 'dmg', name: '피해량 증가', icon: 'up', desc: () => '모든 피해 +10%', cap: Infinity},
  {id: 'speed', name: '이동 속도 증가', icon: 'feet', desc: () => '이동 속도 +5%', cap: 10},
  {id: 'regen', name: '먹물 회복 속도', icon: 'drop', desc: () => '먹물 자동 회복 +10%', cap: 10},
  {id: 'maxhp', name: '최대 체력 증가', icon: 'heart', desc: () => '최대 체력 +1, 즉시 1 회복', cap: Infinity},
  {id: 'heal', name: '체력 회복', icon: 'heart', desc: () => '최대 체력의 절반을 즉시 회복', cap: Infinity},
];
const ABIL_MAX = 5;
const SOULGAIN_SOFT = 5;          // 혼 거두기: 이 레벨까지는 일반 능력처럼, 그 뒤로는 유틸리티와 함께 나옴
const abilMax = a => a.max || ABIL_MAX;

/* 진화: needs[0] 주 능력이 최대 레벨, needs[1] 짝 능력이 EVO_RULE.partnerLv 이상이면 레벨업 때 진화 카드가 나온다 */
const EVOLUTIONS = [
  {id: 'fire', name: '화염 먹', icon: 'evoFire', needs: ['linger', 'thick'],
    desc: () => `일필·뇌부의 선이 불길이 되어 ${EVO.fire.dur}초간 타오르며 닿는 요괴를 태운다`},
  {id: 'great', name: '대봉인', icon: 'evoSeal', needs: ['sealup', 'engrave'],
    desc: () => `봉인진 안의 작은 요괴(잡귀·떼거리·돌진·먹물 요괴)를 즉시 봉인한다. 큰 요괴·정예는 ${EVO.great.bigMul}배, 보스는 ${EVO.great.bossMul}배 피해`},
  {id: 'raijin', name: '뇌신 부적', icon: 'evoThunder', needs: ['chain', 'guard'],
    desc: () => `주위를 도는 부적 하나마다 ${EVO.raijin.every}초에 한 번 번개 기둥을 떨어뜨린다 (수호 부적 레벨 = 번개 수, 지금 ${Math.max(1, Game.abil.guard || 0)}줄기)`},
];
const EVOLUTIONS_MORE = [
  {id: 'blade', name: '칼날 금줄', icon: 'evoBlade', needs: ['rope', 'sharp'],
    desc: () => `금줄 결계가 묶어 둔 동안 안의 요괴를 칼날처럼 계속 벤다 (초당 ${EVO.blade.dps}, 멈춘 요괴라 더 아프게)`},
  {id: 'chainbomb', name: '연쇄 폭부', icon: 'evoBomb', needs: ['bomb', 'inkpot'],
    desc: () => `폭부가 터진 뒤 바깥으로 작은 폭발 ${EVO.chainbomb.count}번이 연달아 퍼진다 (껍질도 깬다)`},
];
EVOLUTIONS.push(...EVOLUTIONS_MORE);
const abilName = id => (ABILITIES.find(a => a.id === id) || {}).name || id;
// 이 능력이 재료인 진화 (아직 안 얻은 것)
const evoFor = (G, id) => EVOLUTIONS.find(e => e.needs.includes(id) && !G.evo[e.id]);
// 가진 능력이 더 자주 나오게 (빌드를 밀어주면 진화에 닿을 수 있게)
const OWNED_WEIGHT = 3;
const EVO_PATH_WEIGHT = 2.5;     // 짝 능력을 이미 가진 진화의 주 능력은 이만큼 더 (진화로 가는 길이 보이게)
function cardWeight(G, a) {
  let w = G.abil[a.id] > 0 ? OWNED_WEIGHT : 1;
  if (EVOLUTIONS.some(e => !G.evo[e.id] && e.needs[0] === a.id && G.abil[e.needs[1]] >= EVO_RULE.partnerLv)) w *= EVO_PATH_WEIGHT;
  return w;
}
function weightedPick(list, weight, n) {
  const pool = list.slice(), out = [];
  while (out.length < n && pool.length) {
    const total = pool.reduce((s, x) => s + weight(x), 0);
    let r = Math.random() * total, k = 0;
    while (k < pool.length - 1 && (r -= weight(pool[k])) > 0) k++;
    out.push(pool.splice(k, 1)[0]);
  }
  return out;
}

const Upgrades = {
  // 진화할 수 있는 것 (재료 두 능력이 모두 최대)
  readyEvos(G) { return EVOLUTIONS.filter(e => !G.evo[e.id] && G.abil[e.needs[0]] >= EVO_RULE.mainLv && G.abil[e.needs[1]] >= EVO_RULE.partnerLv); },
  // 선택지 3장: 진화가 준비됐으면 첫 장은 진화. 나머지는 올릴 수 있는 능력 중 무작위(가진 능력은 3배 잘 나옴),
  // 모자라면 유틸리티로 채움
  roll(G, unlocked) {
    const out = this.readyEvos(G).slice(0, 1).map(e => ({kind: 'evo', def: e}));
    const can = ABILITIES.filter(a => (!a.needs || unlocked.includes(a.needs)) && G.abil[a.id] < abilMax(a)
      && !(a.id === 'soulgain' && G.abil.soulgain >= SOULGAIN_SOFT));      // 5레벨 넘은 혼 거두기는 다른 능력을 밀어내지 않게 아래 유틸리티 쪽에서
    for (const a of weightedPick(can, a => cardWeight(G, a), 3 - out.length)) out.push({kind: 'abil', def: a});
    if (out.length < 3) {
      const utils = UTILITIES.filter(u => G.util[u.id] < u.cap && (u.id !== 'heal' || G.player.hp < G.player.maxHp)).map(u => ({kind: 'util', def: u}));
      if (G.abil.soulgain >= SOULGAIN_SOFT) utils.push({kind: 'abil', def: ABILITIES.find(a => a.id === 'soulgain')});   // 유틸리티와 함께 계속 나옴
      for (const c of shuffle(utils)) { if (out.length >= 3) break; out.push(c); }
    }
    return out;
  },
  apply(G, choice) {
    const id = choice.def.id;
    if (choice.kind === 'evo') {
      G.evo[id] = true;
      G.picks.push('evo:' + id);
      Game.onEvolve(choice.def);
    } else if (choice.kind === 'abil') {
      G.abil[id]++;
      G.picks.push(id);
      if (id === 'inkpot') G.ink = Math.min(Game.inkMax(), G.ink + (ABIL.inkpot.max[G.abil[id]] - ABIL.inkpot.max[G.abil[id] - 1]));
    } else {
      G.util[id]++;
      if (id === 'maxhp') { G.player.maxHp++; G.player.hp = Math.min(G.player.maxHp, G.player.hp + 1); }
      if (id === 'heal') G.player.hp = Math.min(G.player.maxHp, G.player.hp + Math.ceil(G.player.maxHp / 2));
    }
  },
};

/* 능력 아이콘 (카드에 표시). ICON에 없는 것은 여기서 코드로 그림 */
const ABIL_ICON_ROWS = {
  soulUp: ['...KKK...', '..KTTTK..', '.KTTWTTK.', '.KTWWWTK.', 'KTTTWTTTK', '.KTTWTTK.', '.KTTWTTK.', '..KTTTK..', '...KKK...'],
  spring: ['....K....', '...KTK...', '...KTK...', '..KTWTK..', '.KTWWWTK.', '.KTTWTTK.', '.KTTWTTK.', '..KTTTK..', '...KKK...'],
  drop: ['....K....', '...KIK...', '...KIK...', '..KIIIK..', '.KIWIIIK.', '.KIWIIIK.', '.KIIIIIK.', '..KIIIK..', '...KKK...'],
  brush: ['.......KK', '......KBK', '.....KBK.', '....KBK..', '...KBK...', '..KKK....', '.KIIK....', 'KIIK.....', 'KK.......'],
  wash: ['.........', '.........', '..D.D..D.', '.DDDDDDD.', 'DIIIIIIID', '.DDIIIDD.', '..D.DD.D.', '.........', '.........'],
  eye: ['.........', '..KKKKK..', '.K.....K.', 'K..KKK..K', 'K..KIK..K', 'K..KKK..K', '.K.....K.', '..KKKKK..', '.........'],
  engrave: ['..RRRRR..', '.R.....R.', 'R..RRR..R', 'R.R...R.R', 'R.R.O.R.R', 'R.R...R.R', 'R..RRR..R', '.R.....R.', '..RRRRR..'],
  up: ['....K....', '...KRK...', '..KRRRK..', '.KRRRRRK.', 'KKKRRRKKK', '..KRRRK..', '..KRRRK..', '..KRRRK..', '..KKKKK..'],
  // 부적 변형
  varEcho: ['.......KK', '......KIK', '..U..KIK.', '.U..KIK..', 'U..KIK...', '..KIK..U.', '.KIK..U..', 'KIK..U...', 'KK.......'],
  varPull: ['KKKKKKKKK', 'KY.....YK', 'KY.R.R.YK', 'KY..R..YK', 'KYRRORRYK', 'KY..R..YK', 'KY.R.R.YK', 'KY.....YK', 'KKKKKKKKK'],
  varBurst: ['R...R...R', '.R.....R.', '...RRR...', '..R...R..', 'R.R.O.R.R', '..R...R..', '...RRR...', '.R.....R.', 'R...R...R'],
  varSplash: ['.I.....I.', 'I..I.I..I', '...III...', '.IIIIIII.', '..IIWII..', '.IIIIIII.', '...III...', 'I..I.I..I', '.I.....I.'],
  feet: ['.........', '..KK.....', '.KWWK....', '.KWWK.KK.', '..KK.KWWK', '.....KWWK', '......KK.', '.........', '.........'],
  // 진화
  evoFire: ['....o....', '...oe....', '..oee.o..', '..eeteo..', '.oettteo.', '.etttote.', '.ettooote', '..etoote.', '...eeee..'],
  evoSeal: ['..XRRRX..', '.RRXXXRR.', 'XRX.R.XRX', 'RX.RRR.XR', 'RXRRXRRXR', 'RX.RRR.XR', 'XRX.R.XRX', '.RRXXXRR.', '..XRRRX..'],
  evoBlade: ['YYYYYYYYY', 'YW.....WY', 'Y.W...W.Y', 'Y..W.W..Y', 'Y...W...Y', 'Y..W.W..Y', 'Y.W...W.Y', 'YW.....WY', 'YYYYYYYYY'],
  evoBomb: ['....o....', '...oeo...', '..oetoe..', '..e.t.e..', '.oe.t.eo.', '.e..o..e.', 'oe.....eo', 'eeeeeeeee', '.o.e.e.o.'],
  evoThunder: ['.KKKKKKK.', '.KYYYJYK.', '.KYYJJYK.', '.KYJJYYK.', '.KJJJJYK.', '.KYYJJYK.', '.KYJJYYK.', '.KYJYYYK.', '.KKKKKKK.'],
};
function abilIcon(key) {
  if (ICON[key]) return ICON[key];
  if (ABIL_ICON_ROWS[key]) { ICON[key] = spriteFromRows(ABIL_ICON_ROWS[key]); return ICON[key]; }
  return ICON.iconLock;
}
