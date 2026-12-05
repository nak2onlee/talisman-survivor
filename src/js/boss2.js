"use strict";
/* =========================================================================
   boss2.js — 2막 보스 "스승의 그림자"
   묵귀가 스승의 먹을 삼켜 만든 그림자. 스승의 모습으로 스승의 부적을 흉내 낸다.
   패턴 ① 순간이동: 먹으로 흩어졌다가 주인공 근처에 나타나, 곧바로 일필을 흉내 내 긋는다
   패턴 ② 봉인진 흉내: 주인공이 서 있던 자리에 원을 그린다 → 다 그리기 전에 밖으로 나가야 함
   흉내 낸 부적은 바닥에 먹 얼룩을 남기고, 밟으면 먹물이 빠져나간다.
   공략: 그리는 도중 봉인진·금줄로 가두면 붓이 끊겨 오래 빈틈 (빈틈엔 피해 1.5배)
   ========================================================================= */
const BossShadow = (() => {
  let b = null;
  const C = () => CFG.shadow;

  function spawn(px, py) {
    const {w, h} = CFG.world;
    let x = px, y = py - 150;
    if (y < 60) y = py + 150;
    b = {x: clamp(x, 60, w - 60), y: clamp(y, 60, h - 60), r: C().r, hp: C().hp, maxHp: C().hp,
      state: 'appear', t: 1.6, t0: 1.6, alpha: 0, next: 1.2, anim: 0, flash: 0, bind: 0, freeze: 0, hurtSfx: 0,
      pattern: 0, orbit: Math.random() < 0.5 ? 1 : -1, after: null,
      tx: 0, ty: 0, cx: 0, cy: 0, lines: [], prog: 0};
    Sfx.bossWarn();
  }
  const alive = () => !!b && b.hp > 0;
  const hittable = () => alive() && b.alpha > 0.5;
  const half = () => b.hp < b.maxHp / 2;
  const casting = () => b.state === 'circle' || b.state === 'aim' || b.state === 'slash';

  function toWalk() { b.state = 'walk'; b.next = C().patternGap[half() ? 1 : 0]; }
  function startStun(t) { b.state = 'stun'; b.t = t; b.lines = []; }

  // ---- 패턴 고르기: 순간이동(+일필 흉내)과 봉인진 흉내를 번갈아, 가끔 연달아
  function choosePattern() {
    b.pattern++;
    const tp = b.pattern % 2 === 1 ? Math.random() < 0.75 : Math.random() < 0.3;
    if (tp) startTeleport('slash');
    else startCircle();
  }
  function startTeleport(after) {
    const P = Game.player, {w, h} = CFG.world;
    // 주인공 둘레 80~120px 어딘가 (맵 안쪽)
    for (let k = 0; k < 12; k++) {
      const a = Math.random() * TAU, d = rand(80, 120);
      b.tx = P.x + Math.cos(a) * d; b.ty = P.y + Math.sin(a) * d * 0.8;
      if (b.tx > 40 && b.ty > 40 && b.tx < w - 40 && b.ty < h - 40) break;
    }
    b.tx = clamp(b.tx, 40, w - 40); b.ty = clamp(b.ty, 40, h - 40);
    b.state = 'fade'; b.t = b.t0 = C().fade * (half() ? 0.8 : 1); b.after = after;
    Sfx.teleport();
    FX.inkScatter(b.x, b.y, 18, false);
  }
  function startCircle() {
    const P = Game.player;
    b.state = 'circle'; b.cx = P.x; b.cy = P.y - 2; b.prog = 0;
    b.t = b.t0 = C().circleTime * (half() ? 0.85 : 1);
    Sfx.mimic();
  }
  function startAim() {
    const P = Game.player;
    const base = Math.atan2(P.y - 6 - b.y, P.x - b.x);
    const spread = half() ? [-1, -0.5, 0, 0.5, 1] : [-0.5, 0, 0.5];          // 선 사이로 비켜설 틈이 있게
    b.lines = spread.map(o => ({a: base + o}));
    b.state = 'aim'; b.t = b.t0 = C().slashAim;
  }

  function update(dt, onTouch) {
    if (!b) return;
    const S = C(), P = Game.player;
    b.anim += dt;
    if (b.flash > 0) b.flash -= dt;
    if (b.hurtSfx > 0) b.hurtSfx -= dt;
    if (b.bind > 0 || b.freeze > 0) {               // 봉인진·금줄에 갇힘
      b.bind -= dt; b.freeze -= dt;
      touch(onTouch); return;
    }
    switch (b.state) {
      case 'appear': {                              // 먹이 모여 모습을 드러냄
        b.t -= dt; b.alpha = 1 - Math.max(0, b.t / b.t0);
        if (Math.random() < 0.5) FX.particle(b.x + rand(-16, 16), b.y + rand(-20, 16), 0, -18, 0.4, PAL.Q);
        if (b.t <= 0) {
          b.alpha = 1;
          if (b.after === 'slash') startAim();
          else if (b.after === 'circle') startCircle();
          else toWalk();
          b.after = null;
        }
        break;
      }
      case 'walk': {                                // 거리를 두고 맴돎
        const dx = b.x - P.x, dy = b.y - P.y, d = Math.hypot(dx, dy) || 1;
        const a = Math.atan2(dy, dx) + b.orbit * 0.6 * dt;
        const tx = P.x + Math.cos(a) * S.keep, ty = P.y + Math.sin(a) * S.keep * 0.8;
        const mx = tx - b.x, my = ty - b.y, md = Math.hypot(mx, my) || 1;
        const sp = S.speed * (half() ? 1.3 : 1) * (d > 220 ? 2 : 1);
        if (md > 2) { b.x += mx / md * Math.min(md, sp * dt); b.y += my / md * Math.min(md, sp * dt); }
        if (Math.random() < 0.004) b.orbit *= -1;
        b.next -= dt;
        if (b.next <= 0) choosePattern();
        break;
      }
      case 'fade': {                                // 먹으로 흩어짐 → 다른 곳에 나타남
        b.t -= dt; b.alpha = Math.max(0, b.t / b.t0);
        if (Math.random() < 0.6) FX.particle(b.x + rand(-10, 10), b.y + rand(-18, 16), rand(-20, 20), -25, 0.5, PAL.Q);
        if (b.t <= 0) {
          b.x = b.tx; b.y = b.ty; b.alpha = 0;
          b.state = 'appear'; b.t = b.t0 = S.appear;
          Sfx.appear();
        }
        break;
      }
      case 'circle': {                              // 봉인진 흉내: 주인공이 있던 자리에 원을 그림
        b.t -= dt; b.prog = 1 - Math.max(0, b.t / b.t0);
        if (b.t <= 0) {
          const inside = Math.hypot(P.x - b.cx, (P.y - 2 - b.cy) / 0.8) < S.circleR;
          if (inside) Game.hurtPlayer();
          FX.shake(3); Sfx.mimicHit();
          // 원을 따라 먹 얼룩이 남음
          const n = 7;
          for (let k = 0; k < n; k++) {
            const a = k / n * TAU + rand(-0.15, 0.15);
            Hazards.stain(b.cx + Math.cos(a) * S.circleR, b.cy + Math.sin(a) * S.circleR * 0.8, randi(10, 13), S.stainLife);
          }
          ringFx(b.cx, b.cy, S.circleR);
          startStun(S.stun);
        }
        break;
      }
      case 'aim': {                                 // 일필 흉내 경고선
        b.t -= dt;
        if (b.t <= 0) { b.state = 'slash'; b.t = b.t0 = S.slashTime; b.prog = 0; Sfx.mimic(); }
        break;
      }
      case 'slash': {
        b.t -= dt; b.prog = 1 - Math.max(0, b.t / b.t0);
        const len = S.slashLen * b.prog;
        for (const l of b.lines) {
          const ex = b.x + Math.cos(l.a) * len, ey = b.y + Math.sin(l.a) * len;
          if (distToPolyline(P.x, P.y - 6, [{x: b.x, y: b.y}, {x: ex, y: ey}]) < S.hitWidth + CFG.player.radius) Game.hurtPlayer();
        }
        if (b.t <= 0) {
          Sfx.mimicHit(); FX.shake(2);
          for (const l of b.lines) {
            for (let d = 30; d < S.slashLen; d += 38) {
              Hazards.stain(b.x + Math.cos(l.a) * d + rand(-3, 3), b.y + Math.sin(l.a) * d + rand(-3, 3), randi(7, 10), S.stainLife);
            }
          }
          startStun(S.stun * 0.8);
        }
        break;
      }
      case 'stun': {
        b.t -= dt;
        if (b.t <= 0) toWalk();
        break;
      }
    }
    const {w, h} = CFG.world;
    b.x = clamp(b.x, 24, w - 24); b.y = clamp(b.y, 30, h - 24);
    touch(onTouch);
  }
  function ringFx(x, y, r) {
    for (let k = 0; k < 28; k++) {
      const a = k / 28 * TAU;
      FX.particle(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, Math.cos(a) * 20, Math.sin(a) * 20 - 10, 0.5, k % 2 ? PAL.Q : PAL.U);
    }
  }
  function touch(onTouch) {
    if (b.alpha < 0.5 || b.bind > 0 || b.freeze > 0) return;
    const P = Game.player, d = Math.hypot(P.x - b.x, P.y - 4 - b.y);
    if (d < b.r + CFG.player.radius) onTouch(b);
  }

  // ---- 피해
  function hurt(dmg, quiet) {
    if (!hittable()) return;
    const stunned = b.state === 'stun' || b.bind > 0 || b.freeze > 0;
    dmg *= (stunned ? C().stunDmgMul : 1) * (1 + 0.1 * Game.util.dmg) * (b.freeze > 0 ? 1 + ABIL.rope.vuln[Game.abil.rope || 0] : 1);
    b.hp -= dmg; b.flash = 0.1;
    FX.damage(b.x + rand(-8, 8), b.y - 26, dmg, stunned ? PAL.gold : PAL.white);
    if (!quiet && b.hurtSfx <= 0) { Sfx.hit(); b.hurtSfx = 0.08; }
    if (b.hp <= 0) die();
  }
  // 그리는 도중 가두면 붓이 끊김
  function cut(color) {
    if (!casting()) return false;
    startStun(C().stunInterrupted);
    FX.text(b.x, b.y - 36, '부적 차단!', color, 'bold', 1.2, -16);
    FX.shake(4);
    FX.inkScatter(b.x, b.y, 20, false);
    return true;
  }
  function sealHit(dmg) {
    cut(PAL.red3);
    hurt(dmg);
    if (!alive()) return;
    b.bind = Math.max(b.bind, CFG.talisman.sealBossBind);
  }
  function ropeHit(dur) {
    if (!hittable()) return;
    cut(PAL.Y);
    b.freeze = Math.max(b.freeze, dur);
  }
  function die() {
    const x = b.x, y = b.y;
    Sfx.bossDie();
    FX.shake(10); FX.flash(0.5, PAL.white);
    FX.inkScatter(x, y, 90, false);
    FX.burst(x, y, 60, [PAL.Q, PAL.U, PAL.q, PAL.ink, PAL.white], 140, 1.0, 2, 30);
    for (let k = 0; k < 10; k++) Orbs.drop(x + rand(-16, 16), y + rand(-16, 16), Math.round(C().xp / 10));
    Game.kills++; Game.score += 2000;
    b = null;
    Game.onBossDefeated(x, y);
  }

  // ---- 그리기
  // 바닥에 그리는 것 (흉내 낸 부적, 경고선, 순간이동 자리) — 요괴보다 아래
  function drawUnder(g, cx, cy, t) {
    if (!b) return;
    const S = C();
    if (b.state === 'fade' || (b.state === 'appear' && b.alpha < 0.5)) {   // 나타날 자리: 보랏빛 소용돌이
      const x = Math.round((b.state === 'fade' ? b.tx : b.x) - cx), y = Math.round((b.state === 'fade' ? b.ty : b.y) - cy);
      g.fillStyle = PAL.U;
      for (let k = 0; k < 10; k++) {
        const a = t * 6 + k / 10 * TAU, r = 6 + (k % 3) * 3;
        g.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.6), 2, 1);
      }
    }
    if (b.state === 'circle') {
      const x = b.cx - cx, y = b.cy - cy, R = S.circleR;
      // 경고: 원 전체 자리를 붉은 점선으로 깜빡여 보여 줌
      if (((t * 10) | 0) % 2) pxDashCircleE(g, x, y, R, PAL.red, t * 3);
      // 붓으로 그려 나가는 그림자 먹
      const n = Math.max(2, Math.round(64 * b.prog));
      const stamp = brushStamp(g, PAL.Q, PAL.U, 3);
      let px = x + R, py = y;
      for (let k = 1; k <= n; k++) {
        const a = k / 64 * TAU, nx = x + Math.cos(a) * R, ny = y + Math.sin(a) * R * 0.8;
        plotLine(px, py, nx, ny, stamp); px = nx; py = ny;
      }
      pxRect(g, px - 2, py - 2, 4, 4, PAL.U);                   // 붓 끝
    }
    if (b.state === 'aim' || b.state === 'slash') {
      const x0 = b.x - cx, y0 = b.y - cy;
      if (b.state === 'aim' && ((t * 14) | 0) % 2 === 0) {
        g.fillStyle = PAL.red;
        for (const l of b.lines) for (let d = 14; d < S.slashLen; d += 6) g.fillRect(Math.round(x0 + Math.cos(l.a) * d), Math.round(y0 + Math.sin(l.a) * d), 2, 2);
      }
      if (b.state === 'slash') {
        const stamp = brushStamp(g, PAL.Q, PAL.U, 3), len = S.slashLen * b.prog;
        for (const l of b.lines) plotLine(x0, y0, x0 + Math.cos(l.a) * len, y0 + Math.sin(l.a) * len, stamp);
      }
    }
  }
  // 타원 점선 (원근감: 세로 0.8)
  function pxDashCircleE(g, x, y, r, color, phase) {
    g.fillStyle = color;
    const n = Math.round(r * 0.9);
    for (let k = 0; k < n; k++) {
      if ((k + ((phase * 4) | 0)) % 3 === 0) continue;
      const a = k / n * TAU;
      g.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.8), 2, 1);
    }
  }
  function draw(g, cx, cy, t) {
    if (!b || b.alpha <= 0.02) return;
    const sx = b.x - cx, sy = b.y - cy;
    const hover = Math.round(Math.sin(b.anim * 2.4) * 1.5);
    g.fillStyle = 'rgba(28,26,36,0.4)';
    g.fillRect(Math.round(sx - 10), Math.round(sy + 18), 20, 3);
    // 반투명은 픽셀 느낌이 깨지므로, 사라지는 동안은 깜빡이는 빈도로 표현
    if (b.alpha < 1 && ((t * 30) | 0) % 3 >= Math.round(b.alpha * 3)) return;
    const anim = casting() ? 'cast' : 'move';
    const variant = b.flash > 0 ? 'flash' : b.bind > 0 ? 'bind' : b.freeze > 0 ? 'freeze' : null;
    const shakeX = b.state === 'aim' || (b.state === 'circle' && b.prog > 0.7) ? (((t * 40) | 0) % 2 ? 1 : -1) : 0;
    drawSprite(g, 'shadow', anim, b.anim, sx + shakeX, sy + 20 + hover, Game.player.x < b.x, variant);
    if (b.bind > 0) g.drawImage(ICON.bind, Math.round(sx - 2), Math.round(sy - 27));
    else if (b.freeze > 0) g.drawImage(ICON.rope, Math.round(sx - 3), Math.round(sy - 28));
    if (b.state === 'aim' || b.state === 'circle') drawText(g, '!', sx, sy - 46, 'big', PAL.red3, 'center', PAL.ink);
    if (b.state === 'stun') {
      for (let k = 0; k < 3; k++) {
        const a = t * 5 + k * TAU / 3;
        g.fillStyle = PAL.gold; g.fillRect(Math.round(sx + Math.cos(a) * 10), Math.round(sy - 25 + Math.sin(a) * 3), 2, 2);
      }
    }
  }
  function drawHud(g) { if (b) drawBossBar(g, '스승의 그림자', b.hp / b.maxHp, PAL.U, PAL.P); }

  return {name: '스승의 그림자', spawn, update, hurt, sealHit, ropeHit, draw, drawUnder, drawHud, alive, hittable,
    clear() { b = null; }, get b() { return b; }};
})();
