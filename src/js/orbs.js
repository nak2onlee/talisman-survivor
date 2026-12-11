"use strict";
/* =========================================================================
   orbs.js — 혼 구슬 (경험치 전용)
   가까이 가면 빨려오고, 바닥에 너무 많으면 화면 밖 구슬을 큰 구슬 하나로 합친다.
   ========================================================================= */
const Orbs = (() => {
  let list = [];
  let combo = 0, comboT = 0;

  // 막마다 혼의 양 배율 (CFG.acts[막].xpMul). muted: 보스 처치로 흩어지는 요괴는 혼을 남기지 않음
  function drop(x, y, value) {
    if (api.muted) return;
    const mul = (CFG.acts[Game.act] && CFG.acts[Game.act].xpMul) || 1;
    if (mul !== 1) value = Math.max(1, Math.round(value * mul));
    const dx = diffCfg().xp;                          // 난이도 배율: 소수 부분은 확률로 (1.35 → 1 또는 2, 평균 1.35)
    if (dx !== 1) { const v = value * dx; value = Math.floor(v) + (Math.random() < v - Math.floor(v) ? 1 : 0); }
    list.push({x: x + rand(-3, 3), y: y + rand(-3, 3), v: value, vx: rand(-20, 20), vy: rand(-30, -10), pull: false, t: 0});
  }
  // 구슬이 너무 많으면 화면 밖 구슬들을 하나로 합침 (성능 유지)
  function merge(cx, cy) {
    if (list.length <= CFG.orb.maxOnField) return;
    const off = list.filter(o => !o.pull && (o.x < cx - 20 || o.y < cy - 20 || o.x > cx + W + 20 || o.y > cy + H + 20));
    if (off.length < 2) return;
    let sum = 0, mx = 0, my = 0;
    for (const o of off) { sum += o.v; mx += o.x; my += o.y; o.gone = true; }
    list = list.filter(o => !o.gone);
    list.push({x: mx / off.length, y: my / off.length, v: sum, vx: 0, vy: 0, pull: false, t: 1});
  }
  function update(dt, p, range, onCollect) {
    if (comboT > 0) comboT -= dt; else combo = 0;
    for (const o of list) {
      o.t += dt;
      const py = p.y - (heroMid() >> 1);              // 발밑이 아니라 몸 아래쪽을 향해 (키 큰 주인공도 몸에 닿으면 줍게)
      const dx = p.x - o.x, dy = py - o.y, d = Math.hypot(dx, dy) || 1;
      if (!o.pull && d < range && o.t > 0.25) { o.pull = true; o.pt = 0; }
      let got = false;
      if (o.pull) {
        // 빨려오며 점점 빨라짐. 속도는 "끌려오기 시작한 뒤" 시간 기준 + 최대 속도 제한
        // (예전엔 바닥에 떨어진 뒤 시간 기준이라, 오래된 구슬이 너무 빨라 주인공을 지나쳐 맴돌았음)
        o.pt += dt;
        const step = Math.min(CFG.orb.pullMax, CFG.orb.pullSpeed + o.pt * CFG.orb.pullAccel) * dt;
        if (step >= d - CFG.orb.collect) got = true;     // 이번 프레임에 닿으면 지나치지 않고 바로 줍기
        else { o.x += dx / d * step; o.y += dy / d * step; }
      } else {
        o.x += o.vx * dt; o.y += o.vy * dt;
        o.vx *= Math.pow(0.85, dt * 60); o.vy = o.vy * Math.pow(0.85, dt * 60);
      }
      if (got || Math.hypot(p.x - o.x, py - o.y) < CFG.orb.collect) {
        o.gone = true;
        combo++; comboT = 0.5;
        Sfx.orb(combo);
        onCollect(o.v);
      }
    }
    if (list.some(o => o.gone)) list = list.filter(o => !o.gone);
  }
  function draw(g, cx, cy, t) {
    for (const o of list) {
      const sx = Math.round(o.x - cx), sy = Math.round(o.y - cy + Math.sin(t * 5 + o.x) * 1);
      if (sx < -8 || sy < -8 || sx > W + 8 || sy > H + 8) continue;
      const img = o.v >= 5 ? ICON.orbBig : ICON.orb;
      g.drawImage(img, sx - (img.width >> 1), sy - (img.height >> 1));
    }
  }
  // 혼부름 방울: 맵 전체의 구슬이 빨려 옴
  function pullAll() { for (const o of list) if (!o.pull) { o.pull = true; o.pt = 0.4; o.t = Math.max(o.t, 0.3); } return list.length; }
  const api = {muted: false, drop, merge, pullAll, update, draw, clear() { list = []; combo = 0; }, get count() { return list.length; }, get list() { return list; }};
  return api;
})();

/* =========================================================================
   체력 회복 약초 — 거대 요괴가 일정 확률로 떨어뜨림
   체력이 가득 차 있으면 줍지 않고 바닥에 남는다 (위급할 때 주우러 가도록)
   ========================================================================= */
const HealItems = (() => {
  let list = [];
  function drop(x, y) {
    if (list.length >= CFG.heal.maxOnField || (typeof Shoot !== 'undefined' && Shoot.on)) return;   // 촬영 모드에서는 약초가 안 떨어짐 (화면이 깔끔하게)
    list.push({x, y, vy: -60, z: 0, t: 0});
    FX.text(x, y - 18, '약초!', PAL.Y, 'small', 0.9, -20);
  }
  function update(dt, P) {
    for (const it of list) {
      it.t += dt;
      if (it.t < 0.5) { it.z = Math.max(0, it.z - it.vy * dt); it.vy += 240 * dt; if (it.z === 0 && it.vy > 0) it.vy = 0; }  // 툭 튀어나옴
      if (P.hp >= P.maxHp || it.t < 0.4) continue;
      if (Math.hypot(P.x - it.x, P.y - 6 - it.y) < CFG.heal.pickup + 4) {
        it.gone = true;
        P.hp = Math.min(P.maxHp, P.hp + CFG.heal.amount);
        Sfx.heal();
        FX.text(P.x, P.y - SPR.hero.spec.h - 2, `체력 +${CFG.heal.amount}`, PAL.red3, 'bold', 1.0, -22);
        FX.burst(P.x, P.y - heroMid(), 14, [PAL.red3, PAL.white, PAL.Y], 60, 0.6);
      }
    }
    if (list.some(i => i.gone)) list = list.filter(i => !i.gone);
  }
  function draw(g, cx, cy, t) {
    for (const it of list) {
      const sx = Math.round(it.x - cx), sy = Math.round(it.y - cy - it.z + Math.sin(t * 3 + it.x) * 1);
      if (sx < -10 || sy < -12 || sx > W + 10 || sy > H + 12) continue;
      g.fillStyle = 'rgba(28,26,36,0.35)'; g.fillRect(sx - 3, Math.round(it.y - cy) + 4, 7, 1);
      // 눈에 띄게: 붉은 점선 고리가 맥박치듯 커졌다 작아짐
      const ringR = 8 + Math.round((Math.sin(t * 4 + it.x) + 1) * 1.5), ringY = Math.round(it.y - cy) - 1;
      g.fillStyle = PAL.red3;
      for (let k = 0; k < 20; k++) {
        if (k % 4 === ((t * 8) | 0) % 4) continue;                      // 도는 점선
        const a = k / 20 * TAU;
        g.fillRect(Math.round(sx + Math.cos(a) * ringR), Math.round(ringY + Math.sin(a) * ringR * 0.6), 1, 1);
      }
      // 반짝임: 1초에 한 번 테두리가 하얗게
      const img = (t * 2 + it.x) % 2 < 0.25 ? ICON.herbShine : ICON.herb;
      g.drawImage(img, sx - (img.width >> 1), sy - img.height + 4);
    }
  }
  return {drop, update, draw, clear() { list = []; }, get count() { return list.length; }, get list() { return list; }};
})();

/* =========================================================================
   혼부름 방울 (무한 모드): 요괴를 잡으면 가끔 떨어진다. 주우면 맵에 흩어진 혼 구슬이 모두 빨려 온다.
   무당이 흩어진 혼을 부를 때 흔드는 방울. 무한 모드 보스를 쓰러뜨리면 반드시 하나 떨어진다.
   ========================================================================= */
const SoulBell = (() => {
  let list = [], cd = 0;
  function drop(x, y, force = false) {
    if (typeof Shoot !== 'undefined' && Shoot.on) return;   // 촬영 모드: 드롭 아이템 없음
    if (list.length || (!force && cd > 0)) return;
    list.push({x, y, vy: -70, z: 0, t: 0});
    cd = CFG.bell.cooldown;
    FX.text(x, y - 20, '혼부름 방울!', PAL.gold, 'small', 1.1, -20);
    FX.burst(x, y - 6, 12, [PAL.gold, PAL.o, PAL.white], 60, 0.5);
  }
  // 요괴가 쓰러질 때 (무한 모드에서만)
  function tryDrop(x, y, big) {
    if (Game.act !== ENDLESS || list.length || cd > 0) return;
    if (Math.random() < (big ? CFG.bell.giantChance : CFG.bell.chance)) drop(x, y);
  }
  function update(dt, P) {
    if (cd > 0) cd -= dt;
    for (const it of list) {
      it.t += dt;
      if (it.t < 0.5) { it.z = Math.max(0, it.z - it.vy * dt); it.vy += 240 * dt; if (it.z === 0 && it.vy > 0) it.vy = 0; }
      if (it.t > CFG.bell.life) { it.gone = true; continue; }
      if (it.t > 0.4 && Math.hypot(P.x - it.x, P.y - 6 - it.y) < CFG.bell.pickup + 4) {
        it.gone = true;
        const n = Orbs.pullAll();
        Sfx.bell(); FX.flash(0.25, PAL.soul);
        FX.text(P.x, P.y - SPR.hero.spec.h - 4, n ? `혼이 모여든다 ×${n}` : '방울 소리가 울린다', PAL.soul, 'bold', 1.4, -20);
        FX.burst(P.x, P.y - heroMid(), 26, [PAL.soul, PAL.soul2, PAL.gold, PAL.white], 110, 0.8);
      }
    }
    if (list.some(i => i.gone)) list = list.filter(i => !i.gone);
  }
  function draw(g, cx, cy, t) {
    for (const it of list) {
      const left = CFG.bell.life - it.t;
      if (left < 5 && ((t * 8) | 0) % 2) continue;                   // 사라지기 전 깜빡임
      let sx = Math.round(it.x - cx), sy = Math.round(it.y - cy - it.z + Math.sin(t * 4 + it.x) * 1.5);
      if (sx < -6 || sy < -6 || sx > W + 6 || sy > H + 6) {           // 화면 밖: 가장자리에 금빛 표시
        const ex = clamp(sx, 6, W - 6), ey = clamp(sy, 6, H - 6);
        g.fillStyle = PAL.gold; g.fillRect(ex - 2, ey - 2, 5, 5); g.fillStyle = PAL.ink; g.fillRect(ex - 1, ey - 1, 3, 3);
        g.fillStyle = PAL.gold; g.fillRect(ex, ey, 1, 1);
        continue;
      }
      g.fillStyle = 'rgba(28,26,36,0.35)'; g.fillRect(sx - 4, Math.round(it.y - cy) + 5, 9, 1);
      // 혼빛 고리가 퍼져 나감
      const ringR = 6 + ((t * 10) % 8), ringY = Math.round(it.y - cy) - 2;
      g.fillStyle = PAL.soul2;
      for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; g.fillRect(Math.round(sx + Math.cos(a) * ringR), Math.round(ringY + Math.sin(a) * ringR * 0.6), 1, 1); }
      const img = (t * 2 + it.x) % 2 < 0.25 ? ICON.bellShine : ICON.bell;
      g.drawImage(img, sx - (img.width >> 1), sy - img.height + 4);
    }
  }
  return {drop, tryDrop, update, draw, clear() { list = []; cd = 0; }, get count() { return list.length; }, get list() { return list; }};
})();
