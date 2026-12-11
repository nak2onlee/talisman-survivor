"use strict";
/* =========================================================================
   boss.js — 보스
   Boss: 지금 막의 보스로 연결해 주는 창구 (1막 돌탈 수문장, 2막 스승의 그림자 — boss2.js)
   모든 보스는 같은 모양을 따른다:
     spawn, update, hurt, ropeHit, draw, drawHud, alive, hittable, clear, b {x, y, r, hp, maxHp}

   1막 보스 "돌탈 수문장"
   패턴 ① 돌진: 바닥에 붉은 경고선을 그린 뒤 그 방향으로 돌진 → 끝나면 잠깐 빈틈
   패턴 ② 잡귀 소환: 팔을 들어 주위에 잡귀를 둥글게 부름 (금줄로 세우고 일필로)
   공략: 금줄로 가두면 돌진이 끊기고 오래 빈틈 → 일필로 벤다 (빈틈엔 피해 1.5배)
   ========================================================================= */
const Boss = (() => {
  let cur = null;
  const kinds = () => ({1: BossDoltal, 2: BossShadow, 3: BossMukgwi});
  return {
    spawn(act, px, py, hpMul = 1) { cur = kinds()[act] || BossDoltal; cur.spawn(px, py, hpMul); },
    update(dt, onTouch) { if (cur) cur.update(dt, onTouch); },
    hurt(dmg, quiet) { if (cur) cur.hurt(dmg, quiet); },
    ropeHit(dur) { if (cur) cur.ropeHit(dur); },
    draw(g, cx, cy, t) { if (cur) cur.draw(g, cx, cy, t); },
    drawUnder(g, cx, cy, t) { if (cur && cur.drawUnder) cur.drawUnder(g, cx, cy, t); },
    drawOver(g, cx, cy, t) { if (cur && cur.drawOver) cur.drawOver(g, cx, cy, t); },     // 묵귀의 먹물 원
    onSeal(poly) { return !!(cur && cur.onSeal && cur.onSeal(poly)); },                    // 묵귀의 핵 봉인
    drawHud(g) { if (cur) cur.drawHud(g); },
    alive() { return !!cur && cur.alive(); },
    hittable() { return !!cur && cur.alive() && (!cur.hittable || cur.hittable()); },   // 순간이동 중엔 맞지 않음
    clear() { BossDoltal.clear(); BossShadow.clear(); BossMukgwi.clear(); cur = null; },
    get b() { return cur ? cur.b : null; },
    get name() { return cur ? cur.name : ''; },
    // 디버그: 바로 쓰러뜨리기 (단계가 있는 보스도 끝까지)
    debugCore() { if (cur && cur.toCore) cur.toCore(); },                                      // 촬영 모드: 묵귀를 바로 3단계로
    debugKill() { if (!cur || !cur.b) return; if (cur.kill) cur.kill(); else { cur.b.hp = 1; cur.b.alpha = 1; cur.hurt(9999); } },
    // ---- 판정 타원 (스프라이트에 맞춘 것): {cx, cy, rx, ry}
    hitbox() { return cur && cur.b ? (cur.hitbox ? cur.hitbox() : {cx: cur.b.x, cy: cur.b.y, rx: cur.b.r, ry: cur.b.r}) : null; },
    // 선(일필·뇌부 등)이 판정 타원에 pad만큼 가까이 닿았나: 세로를 늘려 원으로 바꾼 뒤 거리 계산
    lineHit(line, pad) {
      const h = this.hitbox(); if (!h) return false;
      const k = h.rx / h.ry, pts = line.map(p => ({x: p.x, y: h.cy + (p.y - h.cy) * k}));
      return distToPolyline(h.cx, h.cy, pts) < h.rx + pad;
    },
    // 점이 판정 타원에서 pad 안에 있나
    pointHit(x, y, pad = 0) { const h = this.hitbox(); if (!h) return false; const ex = (x - h.cx) / (h.rx + pad), ey = (y - h.cy) / (h.ry + pad); return ex * ex + ey * ey < 1; },
    // 닫힌 도형(봉인진·금줄·폭부) 안에 몸 가운데가 들어갔나
    inside(poly) { const h = this.hitbox(); return !!h && pointInPoly(h.cx, h.cy, poly); },
  };
})();
// 스프라이트 크기에 대한 비율로 정한 판정 타원
function spriteHitbox(b, sprite, hit) {
  const sp = SPR[sprite].spec;
  return {cx: b.x, cy: b.y + sp.h * hit.oy, rx: sp.w * hit.rx, ry: sp.h * hit.ry};
}

// 화면 위쪽 보스 체력 막대 (모든 보스 공통)
function drawBossBar(g, name, f, color = PAL.red, hi = PAL.red3) {
  const bw = 220, x = (W - bw) / 2, y = 36;
  drawText(g, name, W / 2, y - 14, 'small', hi, 'center', PAL.ink);
  pxRect(g, x - 1, y - 1, bw + 2, 6, PAL.ink);
  pxRect(g, x, y, bw, 4, PAL.ink2);
  pxRect(g, x, y, Math.max(0, bw * f), 4, color);
  pxRect(g, x, y, Math.max(0, bw * f), 1, hi);
}

const BossDoltal = (() => {
  let b = null;

  function spawn(px, py, hpMul = 1) {
    const C = CFG.boss, {w, h} = CFG.world;
    // 플레이어 위쪽 화면 밖에서 걸어 들어옴 (맵 위쪽 끝이면 아래쪽에서)
    const x = clamp(px, 60, w - 60);
    let y = py - H / 2 - C.r, dir = 1;
    if (y < 40) { y = py + H / 2 + 30; dir = -1; }
    b = {x, y: clamp(y, 30, h - 30), enterDir: dir, r: C.r, hp: C.hp * hpMul, maxHp: C.hp * hpMul, state: 'enter', t: 2.2, dirX: 0, dirY: 1, left: 0,
      flash: 0, freeze: 0, next: 2, anim: 0, pattern: 0, hurtSfx: 0};
    Sfx.bossWarn();
  }
  const alive = () => !!b && b.hp > 0;

  function choosePattern() {
    const P = Game.player, d = Math.hypot(P.x - b.x, P.y - b.y);
    b.pattern++;
    // 돌진 2번에 소환 1번 꼴. 너무 가까우면 소환
    if (d > 70 && b.pattern % 3 !== 0) {
      b.state = 'tele'; b.t = CFG.boss.telegraph;
      const dx = P.x - b.x, dy = P.y - b.y, L = Math.hypot(dx, dy) || 1;
      b.dirX = dx / L; b.dirY = dy / L; b.left = CFG.boss.chargeDist;
      Sfx.telegraph();
    } else {
      b.state = 'summon'; b.t = 0.7;
    }
  }

  function update(dt, onTouch) {
    if (!b) return;
    const C = CFG.boss, P = Game.player;
    b.anim += dt;
    if (b.flash > 0) b.flash -= dt;
    if (b.hurtSfx > 0) b.hurtSfx -= dt;
    if (b.freeze > 0) { b.freeze -= dt; touch(onTouch); return; }   // 금줄에 갇힘
    const half = b.hp < b.maxHp / 2;
    switch (b.state) {
      case 'enter': {                       // 천천히 걸어 들어옴
        b.y += 45 * b.enterDir * dt; b.t -= dt;
        if (b.t <= 0) { b.state = 'walk'; b.next = 1.5; }
        break;
      }
      case 'walk': {
        const dx = P.x - b.x, dy = P.y - b.y, d = Math.hypot(dx, dy) || 1;
        const sp = C.speed * (half ? 1.3 : 1);
        b.x += dx / d * sp * dt; b.y += dy / d * sp * dt;
        b.next -= dt;
        if (b.next <= 0) choosePattern();
        break;
      }
      case 'tele': {                        // 돌진 예고: 경고선이 깜빡임
        b.t -= dt * (half ? 1.25 : 1);
        if (b.t <= 0) { b.state = 'charge'; Sfx.charge(); }
        break;
      }
      case 'charge': {
        const step = C.chargeSpeed * dt;
        b.x += b.dirX * step; b.y += b.dirY * step; b.left -= step;
        if (Math.random() < 0.6) FX.particle(b.x + rand(-10, 10), b.y + b.r, -b.dirX * 30, -10, 0.4, PAL.C, 2);
        const {w, h} = CFG.world;
        const hitWall = b.x < b.r || b.y < b.r || b.x > w - b.r || b.y > h - b.r;
        if (b.left <= 0 || hitWall) {
          b.state = 'stun'; b.t = C.stun; FX.shake(5); Sfx.thud();
          FX.burst(b.x, b.y + b.r, 14, [PAL.C, PAL.A, PAL.ink2], 70, 0.5, 2, 80);
        }
        break;
      }
      case 'stun': {
        b.t -= dt;
        if (b.t <= 0) { b.state = 'walk'; b.next = C.patternGap[half ? 1 : 0]; }
        break;
      }
      case 'summon': {
        b.t -= dt;
        if (b.t <= 0) {
          const n = randi(C.summonCount[0], C.summonCount[1]) + (half ? 2 : 0);
          for (let k = 0; k < n; k++) {
            const a = k / n * TAU, x = b.x + Math.cos(a) * (b.r + 30), y = b.y + Math.sin(a) * (b.r + 30);
            Game.spawnEnemy(ETYPE.JABGWI, x, y);
            FX.burst(x, y, 5, [PAL.ink, PAL.ink3], 40, 0.4);
          }
          Sfx.summon();
          b.state = 'walk'; b.next = C.patternGap[half ? 1 : 0];
        }
        break;
      }
    }
    const {w, h} = CFG.world;
    b.x = clamp(b.x, b.r, w - b.r); b.y = clamp(b.y, b.r, h - b.r);
    touch(onTouch);
  }
  const hitbox = () => spriteHitbox(b, 'boss', CFG.boss.hit);
  function touch(onTouch) {
    const h = hitbox();
    if (b.freeze <= 0 && touchesPlayer(h.cx, h.cy, h.rx * 0.85, h.ry * 0.85)) onTouch(b);   // 몸에 닿으면 (가장자리는 조금 너그럽게)
  }

  // 피해. quiet = 지속 피해 (숫자를 작게, 소리 생략)
  function hurt(dmg, quiet) {
    if (!alive()) return;
    const stunned = b.state === 'stun' || b.freeze > 0;
    dmg *= (stunned ? CFG.boss.stunDmgMul : 1) * (1 + 0.1 * Game.util.dmg) * (b.freeze > 0 ? ropeVulnMul() : 1);
    b.hp -= dmg; b.flash = 0.1;
    FX.damage(b.x + rand(-8, 8), b.y - b.r - 6, dmg, stunned ? PAL.gold : PAL.white);
    if (!quiet && b.hurtSfx <= 0) { Sfx.hit(); b.hurtSfx = 0.08; }
    if (b.hp <= 0) die();
  }
  // 금줄에 갇힘: 피해는 없지만 돌진을 끊고 더 오래 묶임
  function ropeHit(dur) {
    if (!alive()) return;
    if (b.state === 'tele' || b.state === 'charge') {
      b.state = 'stun'; b.t = CFG.boss.stunInterrupted;
      FX.text(b.x, b.y - b.r - 18, '돌진 차단!', PAL.Y, 'bold', 1.2, -16);
      FX.shake(4);
    }
    b.freeze = Math.max(b.freeze, dur);
  }
  function die() {
    const x = b.x, y = b.y;
    Sfx.bossDie();
    FX.shake(10); FX.flash(0.5, PAL.white);
    FX.inkScatter(x, y, 90, true);
    FX.burst(x, y, 50, [PAL.C, PAL.A, PAL.red, PAL.ink], 140, 0.9, 2, 60);
    for (let k = 0; k < 8; k++) Orbs.drop(x + rand(-16, 16), y + rand(-16, 16), Math.round(CFG.boss.xp / 8));
    Game.kills++; Game.score += 1000;
    b = null;
    Game.onBossDefeated(x, y);
  }

  function draw(g, cx, cy, t) {
    if (!b) return;
    const sx = b.x - cx, sy = b.y - cy;
    // 돌진 예고선: 바닥에 붉은 점선이 깜빡임
    if (b.state === 'tele' && ((t * 12) | 0) % 2 === 0) {
      g.fillStyle = PAL.red;
      for (let s = 0; s < CFG.boss.chargeDist; s += 4) {
        const x = sx + b.dirX * s, y = sy + b.r * 0.6 + b.dirY * s;
        g.fillRect(Math.round(x - b.dirY * 8), Math.round(y + b.dirX * 8), 2, 2);
        g.fillRect(Math.round(x + b.dirY * 8), Math.round(y - b.dirX * 8), 2, 2);
      }
      drawText(g, '!', sx, sy - SPR.boss.spec.h * 0.72 - 16, 'big', PAL.red3, 'center', PAL.ink);
    }
    // 그림자
    g.fillStyle = 'rgba(28,26,36,0.4)';
    const sp = SPR.boss.spec, foot = sy + sp.h * 0.54, top = foot - sp.h;
    g.fillRect(Math.round(sx - sp.w * 0.38), Math.round(foot - 4), Math.round(sp.w * 0.76), 5);
    const anim = b.state === 'tele' || b.state === 'charge' ? 'charge' : b.state === 'summon' ? 'summon' : 'move';
    const shakeX = b.state === 'tele' ? (((t * 40) | 0) % 2 ? 1 : -1) : 0;
    const variant = b.flash > 0 ? 'flash' : b.freeze > 0 ? 'freeze' : null;
    drawSprite(g, 'boss', anim, b.anim, sx + shakeX, foot, Game.player.x < b.x, variant);
    if (b.freeze > 0) g.drawImage(ICON.rope, Math.round(sx - 3), Math.round(top - 8));
    if (b.state === 'stun') {                // 빈틈: 머리 위에 별
      for (let k = 0; k < 3; k++) {
        const a = t * 5 + k * TAU / 3;
        g.fillStyle = PAL.gold; g.fillRect(Math.round(sx + Math.cos(a) * 16), Math.round(top + 2 + Math.sin(a) * 4), 2, 2);
      }
    }
  }
  // 화면 위쪽 체력 막대
  function drawHud(g) { if (b) drawBossBar(g, '돌탈 수문장', b.hp / b.maxHp); }
  return {name: '돌탈 수문장', hitbox, spawn, update, hurt, ropeHit, draw, drawHud, alive, clear() { b = null; }, get b() { return b; }};
})();
