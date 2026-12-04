"use strict";
/* =========================================================================
   talismans.js — 부적 발동과 연출
   인식된 도형 → 부적: 열린 선 = 일필, 닫힌 도형 = 봉인진 (1막)
   2·3막 부적(뇌부, 금줄 결계, 폭부)은 해금 전이면 가까운 1막 부적으로 바뀐다.
   ========================================================================= */
const TALISMAN = {
  slash:   {name: '일필', shape: '직선·곡선', icon: 'iconSlash', act: 1, desc: '선에 닿은 요괴에게 피해. 거대 요괴에게 특히 잘 통한다'},
  seal:    {name: '봉인진', shape: '원', icon: 'iconSeal', act: 1, desc: '안에 갇힌 요괴에게 큰 피해 + 3초간 묶음. 수문장의 돌진도 끊는다'},
  thunder: {name: '뇌부', shape: '지그재그', icon: 'iconZig', act: 2, desc: '선 주변 넓게 번개 피해'},
  rope:    {name: '금줄 결계', shape: '사각형', icon: 'iconSquare', act: 2, desc: '안의 요괴를 3초간 멈춤'},
  bomb:    {name: '폭부', shape: '삼각형', icon: 'iconTri', act: 3, desc: '안의 요괴에게 피해 + 바깥까지 폭발'},
};
const SHAPE_TO_TALISMAN = {slash: 'slash', zigzag: 'thunder', circle: 'seal', square: 'rope', triangle: 'bomb'};

const Talismans = (() => {
  let effects = [];     // 발동 순간의 연출 (짧게)
  let marks = [];       // 바닥에 남는 먹 (잔먹, 각인 봉인진) — 지속 피해

  // 인식 결과 → 실제 발동할 부적 (해금 안 된 것은 대체)
  function resolve(res, unlocked) {
    if (!res || res.type === 'none') return null;
    const t = SHAPE_TO_TALISMAN[res.type];
    if (unlocked.includes(t)) return t;
    return res.closed ? 'seal' : 'slash';
  }

  // ---- 피해 처리 (모든 공격이 이 함수를 거침)
  function dmgMul() { return 1 + 0.1 * Game.util.dmg; }
  function hurtEnemy(i, dmg, color = PAL.white) {
    if (EN.dead[i]) return false;
    dmg *= dmgMul();
    EN.hp[i] -= dmg; EN.flash[i] = 0.1;
    FX.damage(EN.x[i], EN.y[i] - EN.r[i], dmg, color);
    if (EN.hp[i] <= 0) {
      EN.dead[i] = 1;
      const giant = EN.type[i] === ETYPE.GIANT;
      FX.inkScatter(EN.x[i], EN.y[i], giant ? 26 : 9, EN.bind[i] > 0);
      if (giant) FX.shake(3);
      Orbs.drop(EN.x[i], EN.y[i], giant ? CFG.enemy.giant.xp : CFG.enemy.jabgwi.xp);
      if (giant && Math.random() < CFG.heal.giantChance) HealItems.drop(EN.x[i], EN.y[i]);
      Game.kills++; Game.score += giant ? 50 : 10;
      Sfx.kill();
      return true;
    }
    Sfx.hit();
    return false;
  }
  function knock(i, fromX, fromY, power) {
    const dx = EN.x[i] - fromX, dy = EN.y[i] - fromY, d = Math.hypot(dx, dy) || 1;
    const k = EN.type[i] === ETYPE.GIANT ? 0.25 : 1;
    EN.vx[i] += dx / d * power * k; EN.vy[i] += dy / d * power * k;
  }
  // 거대 요괴는 몸 전체가 안에 들어가야 봉인됨
  function insideSeal(i, poly) {
    const x = EN.x[i], y = EN.y[i];
    if (!pointInPoly(x, y, poly)) return false;
    if (EN.type[i] !== ETYPE.GIANT) return true;
    const r = EN.r[i] * 0.85;
    return pointInPoly(x + r, y, poly) && pointInPoly(x - r, y, poly) && pointInPoly(x, y + r, poly) && pointInPoly(x, y - r, poly);
  }
  // 판정용으로 점 수를 줄인 선
  function simplify(pts, minD) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) if (Math.hypot(pts[i].x - out[out.length - 1].x, pts[i].y - out[out.length - 1].y) >= minD) out.push(pts[i]);
    if (out[out.length - 1] !== pts[pts.length - 1]) out.push(pts[pts.length - 1]);
    return out;
  }
  const brushSize = () => ABIL.thick.brush[Game.abil.thick];

  // ---- 일필: 선에 닿은 요괴에게 피해
  function castSlash(pts) {
    const line = simplify(pts, 3);
    const lvS = Game.abil.sharp;
    const width = CFG.talisman.slashWidth + ABIL.thick.width[Game.abil.thick] + (brushSize() >> 1);
    const dmg = CFG.talisman.slashDmg * ABIL.sharp.mul[lvS];
    const wave = ABIL.sharp.wave[lvS], waveDmg = ABIL.sharp.waveDmg[lvS];
    const bb = bboxOf(line, width + wave + 20);
    const P = Game.player;
    let hits = 0;
    for (let i = 0; i < EN.n; i++) {
      const x = EN.x[i], y = EN.y[i];
      if (x < bb.x0 || x > bb.x1 || y < bb.y0 || y > bb.y1 || EN.dead[i]) continue;
      const d = distToPolyline(x, y, line), r = EN.r[i];
      if (d < width + r) {
        hits++;
        const giant = EN.type[i] === ETYPE.GIANT;
        if (!hurtEnemy(i, dmg * (giant ? CFG.talisman.slashGiantMul : 1), giant ? PAL.gold : PAL.white)) knock(i, P.x, P.y, 90);
      } else if (wave && d < width + wave + r) {
        hits++;
        if (!hurtEnemy(i, waveDmg, PAL.cream)) knock(i, P.x, P.y, 140);
      }
    }
    if (Boss.alive() && distToPolyline(Boss.b.x, Boss.b.y, line) < width + Boss.b.r) { Boss.hurt(dmg); hits++; }

    // 연출: 하얗게 번쩍인 뒤 먹선으로 남았다가 사라짐
    const size = brushSize();
    effects.push({kind: 'slash', age: 0, life: 0.45 + lvS * 0.05,
      ink: renderStroke(line, PAL.ink, PAL.ink2, size, false),
      white: renderStroke(line, PAL.white, PAL.cream, size + (lvS ? 1 : 0), false)});
    if (lvS) {                                  // 예리한 일필: 선을 따라 섬광과 파동
      FX.alongLine(line, 20 + lvS * 12, PAL.white, 50 + lvS * 15, 0.4);
      effects.push({kind: 'wave', age: 0, life: 0.3, line, dist: wave + width});
    }
    if (Game.abil.linger) {                     // 잔먹: 바닥에 번진 먹이 남아 지속 피해
      const lv = Game.abil.linger;
      marks.push({kind: 'linger', line, width: width + 2, dps: ABIL.linger.dps[lv], t: ABIL.linger.dur[lv], max: ABIL.linger.dur[lv], tick: 0,
        img: renderStroke(line, PAL.inkWash, PAL.ink3, size + 2, false)});
    }
    Sfx.slash();
    return hits;
  }

  // ---- 봉인진: 안에 갇힌 요괴에게 큰 피해 + 3초간 묶음 (즉사 없음)
  function castSeal(polyRaw) {
    const lvU = Game.abil.sealup;
    const poly = simplify(ABIL.sealup.scale[lvU] !== 1 ? scalePoly(polyRaw, ABIL.sealup.scale[lvU]) : polyRaw, 3);
    const dmg = CFG.talisman.sealDmg * ABIL.sealup.mul[lvU];
    const bb = bboxOf(poly, 20);
    let hits = 0;
    for (let i = 0; i < EN.n; i++) {
      const x = EN.x[i], y = EN.y[i];
      if (x < bb.x0 || x > bb.x1 || y < bb.y0 || y > bb.y1 || EN.dead[i]) continue;
      if (!insideSeal(i, poly)) continue;
      hits++;
      if (!hurtEnemy(i, dmg, PAL.red3)) EN.bind[i] = CFG.talisman.sealBind;
    }
    if (Boss.alive() && pointInPoly(Boss.b.x, Boss.b.y, poly)) { Boss.sealHit(dmg); hits++; }

    const size = brushSize();
    effects.push({kind: 'seal', age: 0, life: 1.0,
      red: renderStroke(poly, PAL.red, PAL.red2, size + 1, true, PAL.red),
      ink: renderStroke(poly, PAL.ink, PAL.ink2, size, true)});
    if (lvU) effects.push({kind: 'ring2', age: 0, life: 0.9, img: renderStroke(scalePoly(poly, 1.12), PAL.red3, PAL.red, 1, true)});
    if (Game.abil.engrave) {                    // 각인 봉인진: 바닥에 붉게 새겨져 들어오는 요괴를 태움
      const lv = Game.abil.engrave;
      marks.push({kind: 'engrave', poly, dps: ABIL.engrave.dps[lv], t: ABIL.engrave.dur[lv], max: ABIL.engrave.dur[lv], tick: 0,
        img: renderStroke(poly, PAL.red2, PAL.red, 1, true, PAL.red2)});
    }
    if (hits) FX.flash(0.12);
    if (hits >= 5) FX.shake(4);
    Sfx.seal();
    return hits;
  }

  /** 획 하나 발동. res: 인식 결과, 반환: {talisman, hits} */
  function cast(res) {
    const t = resolve(res, Game.unlocked);
    if (!t) { Sfx.fizzle(); return null; }
    const hits = t === 'seal' ? castSeal(res.poly) : castSlash(res.line || res.poly);
    // 결과 글자는 도형 위쪽 (주인공·요괴를 가리지 않게)
    const pts = res.poly || res.line, bb = bboxOf(pts), c = {x: (bb.x0 + bb.x1) / 2, y: bb.y0 - 12};
    const name = TALISMAN[t].name;
    FX.text(c.x, c.y - 10, hits ? `${t === 'seal' ? '봉인' : name} ×${hits}` : name, t === 'seal' ? PAL.red3 : PAL.white, 'big', 1.0, -18);
    // 한 획으로 여러 마리를 맞히면 먹물 회복 → "모아서 크게 그리기" 보상
    if (hits >= CFG.ink.multiHitMin) {
      const gain = hits * CFG.ink.perHit;
      Game.ink = Math.min(Game.inkMax(), Game.ink + gain);
      FX.text(c.x, c.y + 6, `먹 +${Math.round(gain)}`, PAL.soul, 'small', 1.0, -14);
    }
    Game.stats.casts[t] = (Game.stats.casts[t] || 0) + 1;
    return {talisman: t, hits};
  }

  // ---- 바닥에 남은 먹의 지속 피해
  function update(dt) {
    for (const e of effects) e.age += dt;
    effects = effects.filter(e => e.age < e.life);
    for (const m of marks) {
      m.t -= dt; m.tick += dt;
      while (m.tick >= 0.25) {
        m.tick -= 0.25;
        const dmg = m.dps * 0.25;
        const bb = bboxOf(m.line || m.poly, 24);
        for (let i = 0; i < EN.n; i++) {
          const x = EN.x[i], y = EN.y[i];
          if (x < bb.x0 || x > bb.x1 || y < bb.y0 || y > bb.y1 || EN.dead[i]) continue;
          const inside = m.kind === 'linger' ? distToPolyline(x, y, m.line) < m.width + EN.r[i] : pointInPoly(x, y, m.poly);
          if (inside) { hurtEnemy(i, dmg, m.kind === 'engrave' ? PAL.red3 : PAL.cream); if (Math.random() < 0.3) FX.particle(x, y, rand(-10, 10), -30, 0.4, m.kind === 'engrave' ? PAL.red3 : PAL.ink3); }
        }
        if (Boss.alive()) {
          const b = Boss.b;
          const inside = m.kind === 'linger' ? distToPolyline(b.x, b.y, m.line) < m.width + b.r : pointInPoly(b.x, b.y, m.poly);
          if (inside) Boss.hurt(dmg, true);
        }
      }
    }
    marks = marks.filter(m => m.t > 0);
  }

  // ---- 수호 부적: 주인공 주위를 돌며 닿는 요괴를 자동 공격
  let guardBossCd = 0;
  function guardPositions(t) {
    const lv = Game.abil.guard, n = ABIL.guard.count[lv], R = ABIL.guard.radius[lv], P = Game.player;
    const out = [];
    for (let k = 0; k < n; k++) {
      const a = t * 2.6 + k * TAU / n;
      out.push({x: P.x + Math.cos(a) * R, y: P.y - 10 + Math.sin(a) * R * 0.8, a});
    }
    return out;
  }
  function updateGuard(dt, t) {
    if (!Game.abil.guard) return;
    const lv = Game.abil.guard, dmg = ABIL.guard.dmg[lv];
    if (guardBossCd > 0) guardBossCd -= dt;
    for (const p of guardPositions(t)) {
      for (let i = 0; i < EN.n; i++) {
        if (EN.dead[i] || EN.guardCd[i] > 0) continue;
        const dx = EN.x[i] - p.x, dy = EN.y[i] - p.y, rr = EN.r[i] + 4;
        if (dx * dx + dy * dy < rr * rr) {
          EN.guardCd[i] = 0.45;
          if (!hurtEnemy(i, dmg, PAL.gold)) knock(i, Game.player.x, Game.player.y, 70);
          FX.burst(p.x, p.y, 3, [PAL.Y, PAL.red], 40, 0.25);
        }
      }
      if (Boss.alive() && guardBossCd <= 0 && Math.hypot(Boss.b.x - p.x, Boss.b.y - p.y) < Boss.b.r + 4) { Boss.hurt(dmg, true); guardBossCd = 0.45; }
    }
  }
  function drawGuard(g, cx, cy, t) {
    if (!Game.abil.guard) return;
    for (const p of guardPositions(t)) {
      const img = ICON.guard;
      g.drawImage(img, Math.round(p.x - cx - img.width / 2), Math.round(p.y - cy - img.height / 2 + Math.sin(t * 8 + p.a) * 1));
    }
  }

  // ---- 그리기
  function drawMarks(g, cx, cy, t) {
    for (const m of marks) {
      if (m.t < 0.6 && ((m.t * 20) | 0) % 2) continue;                 // 흐려지며 깜빡임
      if (m.kind === 'engrave') {
        g.globalAlpha = 0.65 + Math.sin(t * 6) * 0.2;
        g.drawImage(m.img.cv, m.img.x - cx, m.img.y - cy);
        g.globalAlpha = 1;
      } else {
        g.globalAlpha = 0.75;
        g.drawImage(m.img.cv, m.img.x - cx, m.img.y - cy);
        g.globalAlpha = 1;
      }
    }
  }
  function drawEffects(g, cx, cy) {
    for (const e of effects) {
      const left = e.life - e.age;
      if (left < 0.2 && ((left * 30) | 0) % 2) continue;
      if (e.kind === 'slash') {
        const img = e.age < 0.09 ? e.white : e.ink;
        g.drawImage(img.cv, img.x - cx, img.y - cy);
      } else if (e.kind === 'seal') {
        // 먹선 → 붉은 인주색으로 깜빡이며 바뀜
        const img = e.age < 0.3 && ((e.age * 20) | 0) % 2 ? e.ink : e.red;
        g.drawImage(img.cv, img.x - cx, img.y - cy);
      } else if (e.kind === 'ring2') {
        if (e.age > 0.12) g.drawImage(e.img.cv, e.img.x - cx, e.img.y - cy);
      } else if (e.kind === 'wave') {
        // 선 양쪽으로 퍼지는 하얀 파동 (선을 위아래로 밀어 그린 점선)
        const off = (e.age / e.life) * e.dist;
        g.fillStyle = PAL.white;
        for (let k = 1; k < e.line.length; k += 2) {
          const a = e.line[k - 1], b = e.line[k], dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
          const nx = -dy / L * off, ny = dx / L * off;
          g.fillRect(Math.round(a.x + nx - cx), Math.round(a.y + ny - cy), 1, 1);
          g.fillRect(Math.round(a.x - nx - cx), Math.round(a.y - ny - cy), 1, 1);
        }
      }
    }
  }
  function clear() { effects = []; marks = []; guardBossCd = 0; }
  return {resolve, cast, update, updateGuard, drawGuard, drawMarks, drawEffects, clear, hurtEnemy, knock};
})();
