"use strict";
/* =========================================================================
   events.js — 돌발 사건과 정예 요괴
   막 중간에 가끔 상황이 바뀐다 (보스 등장 직전·보스전에는 없음).
   ① 요괴 행렬: 요괴가 한 줄로 화면을 가로지름 → 길게 한 획으로 베면 소탕 보너스
   ② 보물 도깨비: 금빛 도깨비가 달아남 → 금줄로 붙잡아 쓰러뜨리면 보물 (바로 레벨업)
   ③ 한 획 도전: 정해진 시간 안에 한 획으로 N마리 이상 맞히기 → 먹물 가득 + 혼 보너스
   정예 요괴: 특성(방패·분열·질주)이 붙은 강한 요괴가 가끔 나옴. 특성마다 답이 되는 부적이 있다.
   ========================================================================= */
const Events = (() => {
  let next = 0, cur = null, last = null, seq = 0, eliteNext = 0;
  let treasures = [];
  const actIdx = () => Math.min(Game.act, 3) - 1;
  const KINDS = ['parade', 'goblin', 'challenge'];

  function reset() {
    next = CFG.events.first; cur = null; last = null; treasures = [];
    eliteNext = CFG.elite.first[actIdx()];
  }

  // ---------- 매 프레임
  function update(dt, G) {
    updateTreasures(dt, G.player);
    if (G.bossDefeated) { cur = null; return; }
    if (!G.bossSpawned && G.t >= eliteNext) {
      spawnElite(G);
      const gap = CFG.elite.gap[actIdx()];
      eliteNext = G.t + rand(gap[0], gap[1]);
    }
    if (cur) {
      cur.t += dt; TYPES[cur.kind].update(cur, dt, G);
      // 안전장치: 사건 요괴가 다른 이유로 사라져(묵귀가 빨아들임 등) 끝나지 않으면 시간이 지나 끝냄
      if (cur && cur.t > (cur.kind === 'goblin' ? CFG.events.goblin.life + 1 : 40)) {
        if (cur.kind === 'goblin') { cur.done = true; TYPES.goblin.update(cur, dt, G); } else abort();
      }
      return;
    }
    const quiet = G.actCfg().bossAt - CFG.events.quietBeforeBoss;
    if (!G.bossSpawned && G.t >= next && G.t < quiet) start(G, pick(KINDS.filter(k => k !== last)));
  }
  function start(G, kind) {
    last = kind;
    cur = {kind, t: 0, tag: ++seq};
    TYPES[kind].start(cur, G);
    Sfx.event();
  }
  // 보스가 나오면 진행 중인 사건은 조용히 끝냄 (사건 요괴는 사라짐). 무한 모드에서 사건 중에 보스가 나오는 경우
  function abort() {
    if (!cur) return;
    const tag = cur.tag; cur = null;
    for (let i = 0; i < EN.n; i++) if (!EN.dead[i] && EN.tag[i] === tag) EN.vanish(i);
    next = Game.t + rand(CFG.events.gap[0], CFG.events.gap[1]);
  }
  function finish(ok, text, sub) {
    const G = Game;
    G.banner = {text, sub, t: 0, life: 2.2, color: ok ? PAL.gold : PAL.paperHi, small: true};
    if (ok) Sfx.success(); else Sfx.fail();
    cur = null;
    next = G.t + rand(CFG.events.gap[0], CFG.events.gap[1]);
  }
  // 보너스 혼: 주인공 바로 옆에 큰 구슬
  function bonusOrb(v) { const P = Game.player; Orbs.drop(P.x + rand(-14, 14), P.y - 20 + rand(-8, 8), v); }

  // ---------- 사건 종류
  const TYPES = {
    // ① 요괴 행렬
    parade: {
      start(e, G) {
        const C = CFG.events.parade, P = G.player, cam = G.cam;
        const n = randi(C.count[0], C.count[1]);
        const horizontal = Math.random() < 0.65, dir = Math.random() < 0.5 ? 1 : -1, side = Math.random() < 0.5 ? 1 : -1;
        let x0, y0, dx, dy;
        if (horizontal) {
          dx = dir; dy = 0;
          x0 = dir > 0 ? cam.x - 30 : cam.x + W + 30;
          y0 = clamp(P.y - 14 + side * rand(48, 78), cam.y + 40, cam.y + H - 30);
        } else {
          dx = 0; dy = dir;
          y0 = dir > 0 ? cam.y - 30 : cam.y + H + 30;
          x0 = clamp(P.x + side * rand(60, 100), cam.x + 40, cam.x + W - 40);
        }
        const span = (horizontal ? W : H) + 60;
        const type = G.act >= 2 ? [ETYPE.JABGWI, ETYPE.SWARM] : [ETYPE.JABGWI];
        for (let k = 0; k < n; k++) {
          const i = EN.spawn(pick(type), x0 - dx * k * C.spacing + rand(-2, 2) * dy, y0 - dy * k * C.spacing + rand(-2, 2) * dx, G.globalT());
          if (i < 0) break;
          EN.mode[i] = MODE.MARCH; EN.dirX[i] = dx; EN.dirY[i] = dy; EN.sp[i] = C.speed; EN.tag[i] = e.tag;
          EN.life[i] = (span + k * C.spacing) / C.speed;
        }
        Object.assign(e, {total: n, killed: 0, gone: 0, x0, y0, dx, dy, span});
        G.banner = {text: '요괴 행렬!', sub: '줄지어 지나가는 요괴를 길게 한 획으로 베어라', t: 0, life: 2.4, color: PAL.red3, small: true};
      },
      update(e) {
        if (e.killed + e.gone >= e.total) {
          const ok = e.killed >= e.total * CFG.events.parade.clearRatio;
          if (ok) bonusOrb(CFG.events.parade.bonusXp);
          finish(ok, ok ? `행렬 소탕! ${e.killed}/${e.total}` : '행렬이 지나갔다', ok ? '보너스 혼을 얻었다' : `${e.killed}/${e.total} 처치`);
        }
      },
      gone(e, killed) { if (killed) e.killed++; else e.gone++; },
      hud(e) { return {name: '요괴 행렬', text: `${e.killed} / ${e.total}`, f: e.killed / e.total, goal: CFG.events.parade.clearRatio}; },
      draw(g, e, cx, cy, t) {
        if (e.t > 2.2) return;                                    // 처음 잠깐: 지나갈 길을 붉은 화살표로 (깜빡이며 밝기만 바뀜)
        g.fillStyle = ((t * 8) | 0) % 2 ? PAL.red3 : PAL.red;
        const len = e.span + 60;
        for (let s = 0; s < len; s += 10) {
          const x = Math.round(e.x0 + e.dx * s - cx), y = Math.round(e.y0 + e.dy * s - cy);
          g.fillRect(x, y, 3, 2);
          if (s % 60 === 0) { g.fillRect(x - e.dy * 3 - e.dx * 3, y - e.dx * 3 - e.dy * 3, 2, 2); g.fillRect(x + e.dy * 3 - e.dx * 3, y + e.dx * 3 - e.dy * 3, 2, 2); }
        }
      },
    },

    // ② 보물 도깨비
    goblin: {
      start(e, G) {
        const P = G.player, cam = G.cam;
        // 화면 안, 주인공 반대편 가장자리 근처
        const x = P.x - cam.x < W / 2 ? cam.x + W - 70 : cam.x + 70, y = clamp(P.y + rand(-80, 80), cam.y + 50, cam.y + H - 30);
        const i = EN.spawn(ETYPE.GOBLIN, clamp(x, 40, CFG.world.w - 40), clamp(y, 40, CFG.world.h - 40), G.globalT());
        if (i < 0) { cur = null; return; }
        EN.mode[i] = MODE.FLEE; EN.life[i] = CFG.events.goblin.life; EN.tag[i] = e.tag;
        FX.burst(EN.x[i], EN.y[i], 16, [PAL.gold, PAL.o, PAL.white], 60, 0.5);
        Object.assign(e, {done: false, caught: false});
        G.banner = {text: '보물 도깨비!', sub: '금줄로 붙잡아 쓰러뜨리면 보물을 떨군다', t: 0, life: 2.4, color: PAL.gold, small: true};
      },
      update(e) { if (e.done) finish(e.caught, e.caught ? '보물 도깨비를 잡았다!' : '보물 도깨비가 달아났다', e.caught ? '보물 상자를 주워라' : ''); },
      gone(e, killed) { e.done = true; e.caught = killed; },
      hud(e) { const L = CFG.events.goblin.life; return {name: '보물 도깨비', text: `${Math.max(0, Math.ceil(L - e.t))}초`, f: Math.max(0, 1 - e.t / L), timer: true}; },
    },

    // ③ 한 획 도전
    challenge: {
      start(e, G) {
        const C = CFG.events.challenge, P = G.player, k = actIdx();
        const need = C.need[k], n = C.pack[k];
        // 무리: 주인공에게서 조금 떨어진 곳에 빽빽하게
        const a = Math.random() * TAU;
        const cx = clamp(P.x + Math.cos(a) * 120, 60, CFG.world.w - 60), cy = clamp(P.y + Math.sin(a) * 90, 60, CFG.world.h - 60);
        const type = G.act >= 2 ? ETYPE.SWARM : ETYPE.JABGWI;
        for (let q = 0; q < n; q++) {
          const r = Math.sqrt(Math.random()) * 26, b = Math.random() * TAU;
          const i = G.spawnEnemy(type, cx + Math.cos(b) * r, cy + Math.sin(b) * r);
          if (i >= 0) FX.burst(EN.x[i], EN.y[i], 3, [PAL.ink, PAL.ink3], 30, 0.3);
        }
        Object.assign(e, {need, best: 0, won: false});
        G.banner = {text: '한 획 도전!', sub: `${C.time}초 안에 한 획으로 ${need}마리 이상 맞혀라`, t: 0, life: 2.4, color: PAL.soul, small: true};
      },
      update(e) {
        if (e.won) { Game.ink = Game.inkMax(); bonusOrb(CFG.events.challenge.bonusXp); finish(true, `도전 성공! 한 획 ${e.best}마리`, '먹물이 가득 차고 보너스 혼을 얻었다'); }
        else if (e.t >= CFG.events.challenge.time) finish(false, '도전 실패', `최고 ${e.best}마리`);
      },
      cast(e, t, hits) { e.best = Math.max(e.best, hits); if (hits >= e.need) e.won = true; },
      hud(e) { const T = CFG.events.challenge.time; return {name: '한 획 도전', text: `최고 ${e.best} / ${e.need} · ${Math.max(0, Math.ceil(T - e.t))}초`, f: Math.max(0, 1 - e.t / T), timer: true}; },
    },
  };

  // ---------- 다른 모듈에서 부르는 것
  function onGone(tag, i, killed) { if (cur && cur.tag === tag && TYPES[cur.kind].gone) TYPES[cur.kind].gone(cur, killed); }
  function onCast(t, hits) { if (cur && TYPES[cur.kind].cast) TYPES[cur.kind].cast(cur, t, hits); }

  // ---------- 정예 요괴
  function spawnElite(G) {
    if (EN.countElite() >= CFG.elite.maxAlive[actIdx()]) return;
    const type = G.act >= 2 ? pick([ETYPE.GIANT, ETYPE.CHARGER, ETYPE.SPITTER]) : ETYPE.GIANT;
    const affixes = type === ETYPE.SPITTER || type === ETYPE.CHARGER ? [AFFIX.SHIELD, AFFIX.SPLIT] : [AFFIX.SHIELD, AFFIX.SPLIT, AFFIX.HASTE];   // 돌진·먹물 요괴는 질주 없음
    const affix = pick(affixes), p = G.offscreenPos(50);
    const i = G.spawnEnemy(type, p.x, p.y);
    if (i < 0) return;
    EN.makeElite(i, affix);
    const info = AFFIX_INFO[affix];
    if (!G.banner) G.banner = {text: `정예 요괴: ${info.name}`, sub: info.tip, t: 0, life: 2.4, color: info.color, small: true};
  }

  // ---------- 보물 상자 (보물 도깨비가 떨굼): 주우면 바로 레벨업
  function dropTreasure(x, y) { if (Shoot.on) return; treasures.push({x, y, t: 0, z: 0, vy: -70}); }
  function updateTreasures(dt, P) {
    for (const it of treasures) {
      it.t += dt;
      if (it.t < 0.6) { it.z = Math.max(0, it.z - it.vy * dt); it.vy += 260 * dt; if (it.z === 0 && it.vy > 0) it.vy = 0; }
      if (Math.random() < dt * 8) FX.particle(it.x + rand(-6, 6), it.y - 6 + rand(-4, 4), 0, -20, 0.5, pick([PAL.gold, PAL.o, PAL.white]));
      if (it.t > 0.5 && Math.hypot(P.x - it.x, P.y - 6 - it.y) < 16) {
        it.gone = true;
        const need = CFG.xpNeed(Game.level) - Game.xp;
        Game.gainXp(need);
        FX.text(P.x, P.y - SPR.hero.spec.h - 4, '보물! 레벨 업', PAL.gold, 'bold', 1.4, -20);
        FX.burst(P.x, P.y - heroMid(), 30, [PAL.gold, PAL.o, PAL.white], 110, 0.8);
        Sfx.pick();
      }
    }
    if (treasures.some(i => i.gone)) treasures = treasures.filter(i => !i.gone);
  }

  // ---------- 그리기
  function draw(g, cx, cy, t) {
    for (const it of treasures) {
      const img = ICON.chest, sx = Math.round(it.x - cx), sy = Math.round(it.y - cy - it.z + Math.sin(t * 4) * 1);
      g.fillStyle = 'rgba(28,26,36,0.4)'; g.fillRect(sx - 5, Math.round(it.y - cy) + 4, 11, 2);
      if (((t * 4) | 0) % 2) pxCircle(g, sx, sy - 3, 10, PAL.gold);
      g.drawImage(img, sx - (img.width >> 1), sy - img.height + 3);
    }
    if (cur && TYPES[cur.kind].draw) TYPES[cur.kind].draw(g, cur, cx, cy, t);
  }
  // 화면 위쪽: 지금 사건의 목표와 진행
  function drawHud(g) {
    if (!cur || !TYPES[cur.kind].hud) return;
    const h = TYPES[cur.kind].hud(cur), bw = 160, x = (W - bw) / 2, y = 34;
    drawText(g, `${h.name} · ${h.text}`, W / 2, y - 13, 'small', PAL.gold, 'center', PAL.ink);
    pxRect(g, x - 1, y - 1, bw + 2, 5, PAL.ink);
    pxRect(g, x, y, bw, 3, PAL.ink2);
    pxRect(g, x, y, Math.round(bw * clamp(h.f, 0, 1)), 3, h.timer ? PAL.gold : PAL.soul2);
    if (h.goal) pxRect(g, x + Math.round(bw * h.goal), y - 2, 1, 7, PAL.white);   // 소탕 목표선
  }

  return {reset, update, abort, start: k => start(Game, k), spawnElite: () => spawnElite(Game), onGone, onCast, dropTreasure, draw, drawHud,
    get cur() { return cur; }, get treasures() { return treasures; }};
})();
