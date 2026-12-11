"use strict";
/* =========================================================================
   boss3.js — 3막 최종 보스 "묵귀"
   ① 번지는 먹: 화면 가장자리부터 먹물이 번져 싸울 곳이 좁아진다. 먹물에 들어가면 먹물이 빠지고 체력이 깎인다.
      몸을 공격해 체력을 다 깎으면 ②로.
   ② 갈라지는 몸: 몸이 갈라지며 껍질 덮인 먹 덩어리 셋이 떨어져 나온다. 껍질은 폭부로만 깨진다.
      덩어리를 모두 없애면 ③으로.
   ③ 핵 봉인: 드러난 핵은 다른 공격이 안 통한다. 핵을 감싸는 봉인진을 세 번 그려야 소멸한다.
   ========================================================================= */
const BossMukgwi = (() => {
  let b = null, arena = null;
  const C = () => CFG.mukgwi;

  const sealsNeeded = () => diffCfg().mukSeals || C().core.seals;   // 난이도: 쉬움은 2번
  function spawn(px, py, hpMul = 1) {          // hpMul: 무한 모드에서 돌아올 때마다 커짐
    const S = C(), {w, h} = CFG.world;
    const ax = clamp(px, 340, w - 340), ay = clamp(py - 20, 220, h - 200);
    arena = {x: ax, y: ay, R: S.arena.start, hurtT: S.arena.hurtEvery, msgT: 0, dying: false};
    b = {x: ax, y: ay - 80 < 60 ? ay + 80 : ay - 80, r: S.r, hp: S.hp * hpMul, maxHp: S.hp * hpMul, hpMul, phase: 1, state: 'enter', t: 2.2, t0: 2.2, alpha: 0,
      volleyT: 3, summonT: 6, flash: 0, freeze: 0, hurtSfx: 0, anim: 0, sealed: 0, msgT: 0, wx: ax, wy: ay, phaseT: 0};
    Sfx.roar(); FX.shake(6);
    // 묵귀가 나타나며 주변 요괴를 먹으로 빨아들임 → 깨끗한 무대에서 결전 시작
    for (let i = 0; i < EN.n; i++) {
      if (EN.dead[i]) continue;
      const dx = b.x - EN.x[i], dy = b.y - EN.y[i], d = Math.hypot(dx, dy) || 1;
      for (let k = 0; k < 3; k++) FX.particle(EN.x[i], EN.y[i], dx / d * rand(80, 160), dy / d * rand(80, 160), 0.6, pick([PAL.Q, PAL.ink, PAL.U]));
      EN.dead[i] = 1;
    }
    Hazards.clear();
  }
  // 단계가 바뀔 때 숨 돌릴 약초 하나
  function breather() { const P = Game.player; HealItems.drop(P.x + rand(-30, 30), P.y - 10 + rand(-20, 20)); }
  const alive = () => !!b;
  const hittable = () => !!b && b.alpha > 0.5 && b.phase !== 2 && b.state !== 'split';

  // ---- 먹물 원 (싸울 곳): 가로가 긴 타원
  const inInk = (x, y) => { if (!arena) return false; const dx = (x - arena.x) / arena.R, dy = (y - arena.y) / (arena.R * 0.72); return dx * dx + dy * dy > 1; };
  function updateArena(dt) {
    if (!arena) return;
    const A = C().arena;
    if (arena.dying) { arena.R += 600 * dt; if (arena.R > 2200) arena = null; return; }
    const D = diffCfg(), amin = A.min + D.mukArenaPlus;
    const target = !b ? arena.R : b.phase === 1 ? amin : b.phase === 2 ? amin : A.p3 + D.mukArenaPlus;
    const speed = b && b.phase === 1 ? (A.start - amin) / (A.shrink * D.mukShrink) : 60;   // 난이도: 쉬움은 천천히 좁아짐
    if (b && b.state === 'enter') return;
    arena.R += clamp(target - arena.R, -speed * dt, speed * dt);
    // 먹물 속에 있으면 먹물이 빠지고, 잠시마다 체력이 깎임
    const P = Game.player;
    if (inInk(P.x, P.y - 6)) {
      Game.ink = Math.max(0, Game.ink - A.drain * dt);
      if (Math.random() < 0.5) FX.particle(P.x + rand(-6, 6), P.y - 4, rand(-10, 10), 25, 0.4, PAL.Q);
      if ((arena.hurtT -= dt) <= 0) { arena.hurtT = A.hurtEvery; Game.hurtPlayer(); }
      if ((arena.msgT -= dt) <= 0) { UI.cursorMsg('먹물에 잠겼다! 안으로!', PAL.U); arena.msgT = 2; }
    } else arena.hurtT = Math.min(arena.hurtT, 0.6);
  }

  // ---- 공격
  function volley(n, speed, fromX, fromY) {
    const a0 = Math.random() * TAU;
    for (let k = 0; k < n; k++) { const a = a0 + k / n * TAU; Hazards.shoot(fromX + Math.cos(a) * 14, fromY + Math.sin(a) * 10, Math.cos(a) * speed, Math.sin(a) * speed); }
  }
  function summon() {
    const S = C().summon;
    for (let k = 0; k < S.shells; k++) { const a = Math.random() * TAU; Game.spawnEnemy(ETYPE.SHELL, b.x + Math.cos(a) * 50, b.y + Math.sin(a) * 40); }
    for (let k = 0; k < S.swarm; k++) { const a = Math.random() * TAU; Game.spawnEnemy(ETYPE.SWARM, b.x + Math.cos(a) * 46, b.y + Math.sin(a) * 36); }
    FX.burst(b.x, b.y, 20, [PAL.Q, PAL.U, PAL.ink], 80, 0.5);
    Sfx.summon();
  }

  function update(dt, onTouch) {
    updateArena(dt);
    if (!b) return;
    const S = C(), P = Game.player;
    b.anim += dt; b.phaseT += dt;
    if (b.flash > 0) b.flash -= dt;
    if (b.hurtSfx > 0) b.hurtSfx -= dt;
    if (b.msgT > 0) b.msgT -= dt;
    if (b.freeze > 0) { b.freeze -= dt; touch(onTouch); return; }
    const half = b.hp < b.maxHp / 2;
    if (b.state === 'enter') {                      // 먹이 모여 모습을 드러냄
      b.t -= dt; b.alpha = 1 - Math.max(0, b.t / b.t0);
      for (let k = 0; k < 3; k++) { const a = Math.random() * TAU, r = rand(40, 90); FX.particle(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r * 0.7, -Math.cos(a) * r * 1.5, -Math.sin(a) * r, 0.6, PAL.Q); }
      if (b.t <= 0) { b.alpha = 1; b.state = 'idle'; }
      return;
    }
    if (b.state === 'split') {                      // ② 몸이 갈라지는 중
      b.t -= dt;
      if (Math.random() < 0.6) FX.particle(b.x + rand(-20, 20), b.y + rand(-20, 20), rand(-30, 30), rand(-40, 0), 0.5, pick([PAL.R, PAL.O, PAL.Q]));
      if (b.t <= 0) {
        b.state = 'idle';
        const n = S.chunks;
        for (let k = 0; k < n; k++) {
          const a = k / n * TAU + 0.5, i = Game.spawnEnemy(ETYPE.CHUNK, b.x + Math.cos(a) * (b.r + 14), b.y + Math.sin(a) * (b.r + 6));
          if (i >= 0) { EN.tag[i] = BOSS_TAG; EN.vx[i] = Math.cos(a) * 220; EN.vy[i] = Math.sin(a) * 160; }
        }
        FX.shake(8); Sfx.bomb();
      }
      return;
    }
    if (b.phase === 1 || b.phase === 2) {
      // 몸은 싸울 곳 가운데와 주인공 사이를 천천히 떠돎
      const tx = lerp(arena.x, P.x, 0.35), ty = lerp(arena.y, P.y, 0.35) - 40;
      const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy);
      if (d > 4 && b.phase === 1) { b.x += dx / d * S.speed * dt; b.y += dy / d * S.speed * dt; }
      b.volleyT -= dt;
      if (b.state === 'cast') {
        if ((b.t -= dt) <= 0) { volley(S.volley.shots[half ? 1 : 0] - (b.phase === 2 ? 4 : 0), S.volley.speed, b.x, b.y); b.state = 'idle'; }
      } else if (b.volleyT <= 0) { b.state = 'cast'; b.t = 0.6; b.volleyT = S.volley.every[half ? 1 : 0] * (b.phase === 2 ? 1.4 : 1); Sfx.telegraph(); }
      if (b.phase === 1 && (b.summonT -= dt) <= 0) { b.summonT = S.summon.every; summon(); }
      if (b.phase === 2 && EN.countTag(BOSS_TAG) === 0) startCore();
    } else if (b.phase === 3) {                     // ③ 핵: 싸울 곳 안을 떠돌며 가끔 먹물을 뿜음
      const K = S.core;
      if (b.coreStun > 0) b.coreStun -= dt;
      else {
        if (!b.wp || Math.hypot(b.wp.x - b.x, b.wp.y - b.y) < 6) { const a = Math.random() * TAU, r = Math.random() * arena.R * 0.45; b.wp = {x: arena.x + Math.cos(a) * r, y: arena.y + Math.sin(a) * r * 0.7}; }
        const dx = b.wp.x - b.x, dy = b.wp.y - b.y, d = Math.hypot(dx, dy) || 1;
        b.x += dx / d * K.speed * dt; b.y += dy / d * K.speed * dt;
        if ((b.volleyT -= dt) <= 0) { b.volleyT = K.volleyEvery; volley(8, 60, b.x, b.y); }
      }
      if (Math.random() < 0.4) FX.particle(b.x + rand(-8, 8), b.y + rand(-8, 8), 0, -20, 0.5, pick([PAL.Q, PAL.R]));
    }
    touch(onTouch);
  }
  // 1·2단계: 몸 (스프라이트에 맞춘 타원), 3단계: 핵 (작은 원)
  const hitbox = () => b.phase === 3 ? {cx: b.x, cy: b.y, rx: b.r, ry: b.r} : spriteHitbox(b, 'mukgwi', C().hit);
  function touch(onTouch) {
    if (b.phase !== 1 || b.alpha < 0.5) return;
    const h = hitbox();
    if (touchesPlayer(h.cx, h.cy, h.rx * 0.85, h.ry * 0.85)) onTouch(b);
  }

  // ---- 단계 전환
  function startSplit() {
    b.phase = 2; b.state = 'split'; b.t = 1.6; b.hp = 0; b.phaseT = 0;
    Sfx.phase(); FX.flash(0.4, PAL.R); FX.shake(10);
    breather();
    Game.banner = {text: '② 갈라지는 몸', sub: '껍질 덮인 먹 덩어리를 폭부로 깨뜨려라', t: 0, life: 3, color: PAL.R};
  }
  function startCore() {
    b.phase = 3; b.state = 'core'; b.r = C().core.r; b.volleyT = 2.5; b.coreStun = 1.2; b.phaseT = 0;
    FX.inkScatter(b.x, b.y, 80, true); FX.flash(0.4, PAL.white); FX.shake(8); Sfx.phase();
    breather();
    Game.banner = {text: '③ 핵 봉인', sub: `드러난 핵을 감싸는 봉인진을 ${sealsNeeded()}번 그려라`, t: 0, life: 3.2, color: PAL.red3};
  }

  // ---- 피해
  function hurt(dmg, quiet) {
    if (!hittable()) return;
    if (b.phase === 3) {                            // 핵은 봉인진으로만
      if (b.msgT <= 0) { b.msgT = 1.2; FX.text(b.x, b.y - 20, '핵은 봉인진으로만!', PAL.red3, 'small', 0.9, -18); Sfx.block(); }
      return;
    }
    dmg *= (1 + 0.1 * Game.util.dmg) * (b.freeze > 0 ? ropeVulnMul() : 1);
    b.hp -= dmg; b.flash = 0.1;
    FX.damage(b.x + rand(-16, 16), b.y - b.r - 14, dmg, PAL.white);
    if (!quiet && b.hurtSfx <= 0) { Sfx.hit(); b.hurtSfx = 0.08; }
    if (b.hp <= 0) startSplit();
  }
  function ropeHit(dur) { if (hittable() && b.phase === 1) b.freeze = Math.max(b.freeze, dur * 0.6); }
  // 봉인진이 핵을 감쌌는지 (거대해야 함). 처리했으면 true
  function onSeal(poly) {
    if (!b || b.phase !== 3 || !pointInPoly(b.x, b.y, poly)) return false;
    const K = C().core, r = Math.sqrt(Recognizer.polyArea(poly) / Math.PI);
    // 핵 그림이 선에 걸치지 않게 다 감쌌는지, 그리고 너무 작지 않은지
    const edge = distToPolyline(b.x, b.y, poly.concat([poly[0]]));
    if (edge < K.cover || r < K.minR) {
      FX.text(b.x, b.y - 24, edge < K.cover ? '핵을 다 감싸라!' : '조금 더 크게!', PAL.red3, 'bold', 1.0, -18); Sfx.block(); return true;
    }
    b.sealed++; b.coreStun = K.stun; b.flash = 0.2;
    FX.flash(0.3, PAL.red); FX.shake(6); Sfx.sealStep();
    FX.text(b.x, b.y - 26, `봉인 ${b.sealed} / ${sealsNeeded()}`, PAL.red3, 'big', 1.3, -16);
    if (b.sealed >= sealsNeeded()) die();
    return true;
  }
  function die() {
    const x = b.x, y = b.y;
    Sfx.bossDie(); FX.shake(14); FX.flash(0.7, PAL.white);
    for (let k = 0; k < 3; k++) FX.inkScatter(x, y, 80, true);
    FX.burst(x, y, 80, [PAL.R, PAL.O, PAL.white, PAL.gold, PAL.Q], 180, 1.2, 2, 30);
    for (let k = 0; k < 12; k++) Orbs.drop(x + rand(-20, 20), y + rand(-20, 20), Math.round(C().xp / 12));
    Game.kills++; Game.score += 5000;
    b = null;
    if (arena) arena.dying = true;
    Game.onBossDefeated(x, y);
  }

  // ---- 그리기
  function draw(g, cx, cy, t) {
    if (!b || b.alpha <= 0.02) return;
    const sx = b.x - cx, sy = b.y - cy;
    if (b.alpha < 1 && ((t * 30) | 0) % 3 >= Math.round(b.alpha * 3)) return;
    if (b.phase === 3) {
      const shake = b.coreStun > 0 ? (((t * 40) | 0) % 2 ? 1 : -1) : 0;
      pxCircle(g, sx, sy, 16 + (((t * 4) | 0) % 2), PAL.red3);                    // 맥박치는 붉은 고리
      for (let k = 0; k < b.sealed; k++) pxCircle(g, sx, sy, 20 + k * 4, PAL.red); // 이미 감긴 봉인 고리
      drawSprite(g, 'core', 'move', b.anim, sx + shake, sy + SPR.core.spec.h / 2, false, b.flash > 0 ? 'flash' : null);
      return;
    }
    const sp = SPR.mukgwi.spec, foot = sy + sp.h / 2, top = foot - sp.h;
    g.fillStyle = 'rgba(14,10,22,0.45)'; g.fillRect(Math.round(sx - sp.w * 0.4), Math.round(foot - 8), Math.round(sp.w * 0.8), 6);
    const anim = b.phase === 2 || b.state === 'split' ? 'split' : b.state === 'cast' ? 'cast' : 'move';
    const shakeX = b.state === 'split' || b.state === 'cast' ? (((t * 40) | 0) % 2 ? 1 : -1) : 0;
    const variant = b.flash > 0 ? 'flash' : b.freeze > 0 ? 'freeze' : null;
    drawSprite(g, 'mukgwi', anim, b.anim, sx + shakeX, foot + Math.round(Math.sin(b.anim * 1.6) * 2), Game.player.x < b.x, variant);
    if (b.state === 'cast') drawText(g, '!', sx, top - 20, 'big', PAL.red3, 'center', PAL.ink);
    if (b.phase === 2 && ((t * 3) | 0) % 2) drawText(g, '폭부로 덩어리를!', sx, top - 14, 'small', PAL.o, 'center', PAL.ink);
  }
  // 먹물 원 바깥을 덮는 먹 (화면 좌표, 줄마다 왼쪽·오른쪽만 칠함 → 빠름)
  function drawOver(g, cx, cy, t) {
    if (!arena) return;
    const R = arena.R, ry = R * 0.72;
    for (let y = 0; y < H; y += 2) {
      const wy = y + cy, dy = (wy - arena.y) / ry;
      g.fillStyle = 'rgba(14,10,22,0.9)';
      if (Math.abs(dy) >= 1) { g.fillRect(0, y, W, 2); continue; }
      const wob = Math.sin(wy * 0.09 + t * 2) * 4 + Math.sin(wy * 0.031 - t * 1.3) * 5;
      const half = R * Math.sqrt(1 - dy * dy) + wob;
      const left = Math.round(arena.x - half - cx), right = Math.round(arena.x + half - cx);
      if (left > 0) g.fillRect(0, y, left, 2);
      if (right < W) g.fillRect(right, y, W - right, 2);
      // 경계: 보랏빛 번짐
      g.fillStyle = PAL.Q;
      if (left > -6) g.fillRect(left, y + ((y >> 1) & 1), 4, 1);
      if (right < W + 6) g.fillRect(right - 4, y + ((y >> 1) & 1), 4, 1);
      if (((y + ((t * 20) | 0)) % 14) === 0) { g.fillStyle = PAL.U; g.fillRect(left + 2, y, 1, 1); g.fillRect(right - 3, y, 1, 1); }
    }
  }
  function drawHud(g) {
    if (!b) return;
    const S = C();
    if (b.phase === 1) drawBossBar(g, '묵귀 · ① 번지는 먹', Math.max(0, b.hp / b.maxHp), PAL.U, PAL.P);
    else if (b.phase === 2) drawBossBar(g, `묵귀 · ② 갈라지는 몸 (덩어리 ${EN.countTag(BOSS_TAG)})`, EN.countTag(BOSS_TAG) / S.chunks, PAL.o, PAL.e);
    else drawBossBar(g, `묵귀 · ③ 핵 봉인 ${b.sealed} / ${sealsNeeded()}`, 1 - b.sealed / sealsNeeded(), PAL.red, PAL.red3);
  }

  // 촬영 모드: 1·2단계를 건너뛰고 바로 핵 (먹물 원도 3단계 크기로)
  function toCore() { if (!b) return; b.alpha = 1; startCore(); if (arena) arena.R = C().arena.p3 + diffCfg().mukArenaPlus; }
  return {name: '묵귀', toCore, kill: () => b && die(), hitbox, spawn, update, hurt, ropeHit, onSeal, draw, drawOver, drawHud, alive, hittable,
    clear() { b = null; arena = null; }, get b() { return b; }, get arena() { return arena; }};
})();
