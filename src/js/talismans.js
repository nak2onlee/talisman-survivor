"use strict";
/* =========================================================================
   talismans.js — 부적 발동과 연출
   1막: 선 = 일필 (피해), 사각형 = 금줄 결계 (멈춤, 피해 없음)
   2막: 원 = 봉인진 (넓은 범위 큰 피해, 묶지 않음), 지그재그 = 뇌부 / 3막: 삼각형 = 폭부
   역할: 멈추는 것은 금줄만, 피해는 나머지. 금줄에 멈춘 요괴는 더 아프게 맞는다.
   해금 전인 부적은 해금된 것 중 가까운 부적으로 바뀐다 (닫힌 도형 → 봉인진 또는 금줄, 열린 선 → 일필).
   ========================================================================= */
const TALISMAN = {
  slash:   {name: '일필', shape: '직선·곡선', icon: 'iconSlash', act: 1, desc: '선에 닿은 요괴에게 피해. 거대 요괴에게 특히 잘 통한다'},
  rope:    {name: '금줄 결계', shape: '사각형', icon: 'iconSquare', act: 1, desc: '안의 요괴를 3초간 멈춤 (피해 없음). 멈춘 요괴는 25% 더 아프게 맞는다. 보스의 돌진과 부적도 끊는다'},
  seal:    {name: '봉인진', shape: '원', icon: 'iconSeal', act: 2, desc: '안에 갇힌 요괴에게 큰 피해. 넓게 둘러 한꺼번에 태운다 (묶지는 않음)'},
  thunder: {name: '뇌부', shape: '지그재그', icon: 'iconZig', act: 2, desc: '선 주변 넓게 번개 피해. 뭉쳐 다니는 떼거리 요괴를 한 번에 쓸어버린다'},
  bomb:    {name: '폭부', shape: '삼각형', icon: 'iconTri', act: 3, desc: '안의 요괴에게 피해 + 삼각형 바깥까지 폭발. 갑각 요괴의 껍질은 폭발로만 깨진다'},
};
const SHAPE_TO_TALISMAN = {slash: 'slash', zigzag: 'thunder', circle: 'seal', square: 'rope', triangle: 'bomb'};

// 금줄에 멈춘 대상이 받는 피해 배율
function ropeVulnMul() { return 1 + CFG.talisman.ropeVuln + ABIL.rope.vuln[Game.abil.rope || 0]; }

const Talismans = (() => {
  let effects = [];     // 발동 순간의 연출 (짧게)
  let src = null;
  let noInk = 0;
  let blasts = [];       // 연쇄 폭부: 시간차로 터질 작은 폭발
  const SMALL_TYPES = [ETYPE.JABGWI, ETYPE.SWARM, ETYPE.CHARGER, ETYPE.SPITTER];   // 대봉인이 즉시 봉인하는 작은 요괴         // 이번 획에서 먹물 회복에 세지 않는 맞힘 (껍질·방패에 막힘, 이미 멈춘 요괴를 금줄로 다시 묶음)       // 지금 피해를 주는 부적 (분열 요괴: 봉인진으로 잡으면 갈라지지 않음)
  let splashQ = [];     // 먹물 터짐: 쓰러진 자리 (다음 업데이트에 터짐 → 연쇄)
  let echoes = [];      // 되돌아 베기: 잠시 뒤 다시 베는 선
  let splits = [];      // 분열: 다음 업데이트에 갈라져 나옴 (같은 획에 바로 다시 맞지 않게)
  let marks = [];       // 바닥에 남는 먹 (잔먹, 각인 봉인진) — 지속 피해

  // 인식 결과 → 실제 발동할 부적 (해금 안 된 것은 대체)
  function resolve(res, unlocked) {
    if (!res || res.type === 'none') return null;
    const t = SHAPE_TO_TALISMAN[res.type];
    if (unlocked.includes(t)) return t;
    if (res.closed) return ['seal', 'rope'].find(k => unlocked.includes(k)) || 'slash';
    return 'slash';
  }

  // ---- 피해 처리 (모든 공격이 이 함수를 거침)
  function dmgMul() { return 1 + 0.1 * Game.util.dmg; }
  // 금줄에 멈춘 요괴는 더 아프다 (기본 + 금줄 강화)
  const ropeVuln = i => EN.freeze[i] > 0 ? ropeVulnMul() : 1;
  function hurtEnemy(i, dmg, color = PAL.white, showNum = true) {
    if (EN.dead[i]) return false;
    if (EN.shell[i]) {                                               // 껍질: 폭부 폭발로만 깨짐
      if (src === 'bomb') {
        EN.shell[i] = 0;
        FX.text(EN.x[i], EN.y[i] - EN.r[i] - 12, '껍질 깨짐!', PAL.o, 'small', 0.8, -20);
        FX.burst(EN.x[i], EN.y[i], 12, [PAL.C, PAL.a, PAL.o], 80, 0.5, 2, 60);
        Sfx.thud();
      } else {
        if (EN.dmgT[i] <= 0) {
          EN.dmgT[i] = 0.4;
          FX.text(EN.x[i], EN.y[i] - EN.r[i] - 10, '튕김!', PAL.c, 'small', 0.6, -20);
          FX.burst(EN.x[i], EN.y[i], 4, [PAL.white, PAL.C], 50, 0.25);
          Sfx.block();
        }
        noInk++;
        return false;
      }
    }
    if (EN.elite[i] === AFFIX.SHIELD && EN.freeze[i] <= 0) {       // 방패: 금줄에 멈추기 전엔 막힘
      if (EN.dmgT[i] <= 0) {
        EN.dmgT[i] = 0.4;
        FX.text(EN.x[i], EN.y[i] - EN.r[i] - 10, '막힘!', AFFIX_INFO[AFFIX.SHIELD].color, 'small', 0.6, -20);
        FX.burst(EN.x[i], EN.y[i], 5, [PAL.white, AFFIX_INFO[AFFIX.SHIELD].color], 50, 0.25);
        Sfx.block();
      }
      noInk++;
      return false;
    }
    dmg *= dmgMul() * ropeVuln(i);
    EN.hp[i] -= dmg; EN.flash[i] = 0.1;
    if (showNum) FX.damage(EN.x[i], EN.y[i] - EN.r[i], dmg, color);
    if (EN.hp[i] <= 0) {
      EN.dead[i] = 1;
      const giant = EN.type[i] === ETYPE.GIANT, xp = EN.cfgOf(EN.type[i]).xp;
      FX.inkScatter(EN.x[i], EN.y[i], giant ? 26 : 6 + EN.r[i], false);
      if (giant) FX.shake(3);
      const elite = EN.elite[i], x = EN.x[i], y = EN.y[i];
      if (elite) {                                  // 정예: 큰 혼 + 약초
        Orbs.drop(x, y, CFG.elite.xp);
        if (Math.random() < CFG.elite.healChance * diffCfg().herb) HealItems.drop(x, y);
        FX.text(x, y - 22, `정예 ${AFFIX_INFO[elite].name} 퇴치!`, AFFIX_INFO[elite].color, 'bold', 1.2, -18);
        FX.burst(x, y, 24, [AFFIX_INFO[elite].color, PAL.white, PAL.gold], 90, 0.6); FX.shake(4);
        Game.score += 300;
        if (elite === AFFIX.SPLIT && src !== 'seal') splitInto(i);
      } else Orbs.drop(x, y, xp);
      if (EN.type[i] === ETYPE.GOBLIN) Events.dropTreasure(x, y);
      if (giant && !elite && Math.random() < CFG.heal.giantChance * diffCfg().herb) HealItems.drop(x, y);
      SoulBell.tryDrop(x, y, giant || !!elite);   // 무한 모드: 가끔 혼부름 방울
      if (EN.tag[i]) Events.onGone(EN.tag[i], i, true);
      if (Game.abil.splash && splashQ.length < 120) splashQ.push({x, y});
      Game.kills++; Game.score += giant ? 50 : 10 * xp;
      Records.killEnemy(ETYPE_NAME[EN.type[i]]);   // 적 도감
      Sfx.kill();
      return true;
    }
    Sfx.hit();
    return false;
  }
  // 분열: 작은 요괴 몇이 사방으로 튀어나옴
  function splitInto(i) {
    splits.push({x: EN.x[i], y: EN.y[i]});
    FX.text(EN.x[i], EN.y[i] - 8, '갈라졌다!', AFFIX_INFO[AFFIX.SPLIT].color, 'small', 0.8, -20);
  }
  function doSplits() {
    const type = Game.act >= 2 ? ETYPE.SWARM : ETYPE.JABGWI, n = CFG.elite.splitCount;
    for (const s of splits) for (let k = 0; k < n; k++) {
      const a = k / n * TAU + Math.random(), j = Game.spawnEnemy(type, s.x + Math.cos(a) * 6, s.y + Math.sin(a) * 6);
      if (j >= 0) { EN.vx[j] = Math.cos(a) * 160; EN.vy[j] = Math.sin(a) * 160; FX.burst(EN.x[j], EN.y[j], 4, [AFFIX_INFO[AFFIX.SPLIT].color, PAL.ink], 40, 0.3); }
    }
    splits = [];
  }
  function knock(i, fromX, fromY, power) {
    const dx = EN.x[i] - fromX, dy = EN.y[i] - fromY, d = Math.hypot(dx, dy) || 1;
    const k = EN.type[i] === ETYPE.GIANT ? 0.25 : EN.type[i] === ETYPE.CHARGER ? 0.6 : 1;
    EN.vx[i] += dx / d * power * k; EN.vy[i] += dy / d * power * k;
  }
  // 거대 요괴는 몸 전체, 묵귀의 먹 덩어리는 몸 대부분이 안에 들어가야 갇힘
  function insideSeal(i, poly) {
    const x = EN.x[i], y = EN.y[i];
    if (!pointInPoly(x, y, poly)) return false;
    if (EN.type[i] !== ETYPE.GIANT && EN.type[i] !== ETYPE.CHUNK) return true;
    const r = EN.r[i] * (EN.type[i] === ETYPE.GIANT ? 0.85 : 0.5);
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

  // 화염 먹 그림: 짙은 붉은 숯 줄 위로 주황 불길이 혀처럼 솟고 끝이 노랗다. 프레임마다 불길 높이가 다름
  function renderFire(line, size) {
    const pad = 14, b = bboxOf(line, pad);
    const x0 = Math.floor(b.x0), y0 = Math.floor(b.y0);
    const cv = makeCanvas(b.x1 - x0 + 1, b.y1 - y0 + 1), g = cv.getContext('2d');
    drawPixelPath(g, line, x0, y0, brushStamp(g, PAL.t, PAL.r, size + 2), false);           // 숯불 줄
    drawPixelPath(g, line, x0, y0, brushStamp(g, PAL.e, PAL.t, Math.max(1, size - 1)), false);
    const L = Recognizer.pathLen(line);
    let acc = 0, k = 1, next = 0;
    for (let d = 0; d < L; d += 3) {                 // 3px마다 불꽃 혀
      while (k < line.length - 1 && acc + Math.hypot(line[k].x - line[k - 1].x, line[k].y - line[k - 1].y) < d) { acc += Math.hypot(line[k].x - line[k - 1].x, line[k].y - line[k - 1].y); k++; }
      const a = line[k - 1], c = line[k], l = Math.hypot(c.x - a.x, c.y - a.y) || 1, f = Math.min(1, (d - acc) / l);
      const x = Math.round(a.x + (c.x - a.x) * f - x0 + rand(-1, 1)), y = Math.round(a.y + (c.y - a.y) * f - y0);
      const h = 3 + ((Math.random() * (size + 5)) | 0);
      g.fillStyle = PAL.e; g.fillRect(x, y - h, 2, h);
      g.fillStyle = PAL.o; g.fillRect(x, y - h, 1, Math.max(1, h >> 1));
      if (Math.random() < 0.3) { g.fillStyle = PAL.o; g.fillRect(x + (Math.random() < 0.5 ? -1 : 1), y - h - 2, 1, 1); }   // 튀는 불씨
    }
    return {cv, x: x0, y: y0};
  }

  // 선 부적(일필·뇌부)이 바닥에 남기는 자국: 잔먹(먹), 진화 "화염 먹"(불길)
  function trailMark(line, width) {
    const size = brushSize();
    // 짧은 선은 자국도 약하게, 자국 수는 제한 (짧은 획을 여러 번 그어 자국을 쌓는 것 방지)
    const T = CFG.trail, lenMul = clamp(Recognizer.pathLen(line) / T.fullLen, T.minMul, 1);
    const lines = marks.filter(m => m.line);
    if (lines.length >= T.maxMarks) { const old = lines[0]; old.t = Math.min(old.t, 0.3); }
    if (Game.evo.fire) {
      const F = EVO.fire;
      marks.push({kind: 'fire', line, width: width + F.extraWidth, dps: F.dps * lenMul, t: F.dur, max: F.dur, tick: 0,
        imgs: [renderFire(line, size), renderFire(line, size), renderFire(line, size)]});
      FX.alongLine(line, 24, PAL.o, 40, 0.5);
    } else if (Game.abil.linger) {
      const lv = Game.abil.linger;
      marks.push({kind: 'linger', line, width: width + 2, dps: ABIL.linger.dps[lv] * lenMul, t: ABIL.linger.dur[lv], max: ABIL.linger.dur[lv], tick: 0,
        img: renderStroke(line, PAL.inkWash, PAL.ink3, size + 2, false)});
    }
  }

  // ---- 보이는 효과만 (수치에는 영향 없음)
  // 촬영 모드 장면이 자기 연출을 따로 할 때는 겹치지 않게 끔
  const quietFx = () => typeof Shoot !== 'undefined' && Shoot.on && Shoot.quietText;
  // 일필에 쓰러진 요괴: 가장 가까운 선 조각의 방향으로 두 동강
  function halveFx(i, line) {
    if (quietFx()) return;
    const x = EN.x[i], y = EN.y[i];
    let best = 1e9, ux = 1, uy = 0;
    for (let k = 1; k < line.length; k++) {
      const a = line[k - 1], b = line[k], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1;
      const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / L2, 0, 1), ex = x - a.x - t * dx, ey = y - a.y - t * dy, d = ex * ex + ey * ey;
      if (d < best) { best = d; const L = Math.sqrt(L2); ux = dx / L; uy = dy / L; }
    }
    const flip = EN.mode[i] === MODE.MARCH ? EN.dirX[i] < 0 : x > Game.player.x;   // 그릴 때와 같은 방향
    FX.halve(ETYPE_NAME[EN.type[i]], 0, x, y, ux, uy, flip, EN.sc[i] || 1, EN.type[i] === ETYPE.GIANT);
  }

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
        else halveFx(i, line);                  // 보이는 효과만: 쓰러지면 두 동강
      } else if (wave && d < width + wave + r) {
        hits++;
        if (!hurtEnemy(i, waveDmg, PAL.cream)) knock(i, P.x, P.y, 140);
      }
    }
    if (Boss.hittable() && Boss.lineHit(line, width)) { Boss.hurt(dmg); hits++; }
    Hazards.cutByLine(line, width);
    const lvE = Game.abil.echo || 0;            // 되돌아 베기: 잠시 뒤 같은 자리를 다시 벰
    for (let k = 0; k < ABIL.echo.count[lvE]; k++) echoes.push({t: ABIL.echo.delay * (k + 1), line, width, dmg: dmg * ABIL.echo.mul[lvE]});

    // 연출: 하얗게 번쩍인 뒤 먹선으로 남았다가 사라짐
    const size = brushSize();
    effects.push({kind: 'slash', age: 0, life: 0.45 + lvS * 0.05,
      ink: renderStroke(line, PAL.ink, PAL.ink2, size, false),
      white: renderStroke(line, PAL.white, PAL.cream, size + (lvS ? 1 : 0), false)});
    if (lvS) {                                  // 예리한 일필: 선을 따라 섬광과 파동
      FX.alongLine(line, 20 + lvS * 12, PAL.white, 50 + lvS * 15, 0.4);
      effects.push({kind: 'wave', age: 0, life: 0.3, line, dist: wave + width});
    }
    trailMark(line, width);                     // 잔먹 / 화염 먹
    Sfx.slash();
    return hits;
  }

  // ---- 봉인진: 안에 갇힌 요괴에게 큰 피해 (묶지 않음, 즉사 없음)
  function castSeal(polyRaw) {
    src = 'seal';
    try { return castSealInner(polyRaw); } finally { src = null; }
  }
  function castSealInner(polyRaw) {
    const lvU = Game.abil.sealup;
    const poly = simplify(ABIL.sealup.scale[lvU] !== 1 ? scalePoly(polyRaw, ABIL.sealup.scale[lvU]) : polyRaw, 3);
    const dmg = CFG.talisman.sealDmg * ABIL.sealup.mul[lvU];
    const bb = bboxOf(poly, 20);
    let hits = 0;
    const great = !!Game.evo.great;              // 진화 "대봉인": 안의 일반 요괴는 즉시 봉인
    for (let i = 0; i < EN.n; i++) {
      const x = EN.x[i], y = EN.y[i];
      if (x < bb.x0 || x > bb.x1 || y < bb.y0 || y > bb.y1 || EN.dead[i]) continue;
      if (!insideSeal(i, poly)) continue;
      hits++;
      // 대봉인: 작은 일반 요괴만 즉시 봉인 (숫자 대신 먹으로 흩어짐). 큰 요괴·껍질·정예·도깨비는 큰 피해
      const small = great && !EN.elite[i] && SMALL_TYPES.includes(EN.type[i]);
      hurtEnemy(i, small ? EN.hp[i] * 10 + 999 : great ? dmg * EVO.great.bigMul : dmg, PAL.red3, !small);
    }
    if (Boss.onSeal(poly)) hits++;               // 묵귀의 핵: 거대 봉인진으로만
    else if (Boss.hittable() && Boss.inside(poly)) { Boss.hurt(dmg * (great ? EVO.great.bossMul : 1)); hits++; }
    const lvB = Game.abil.burst || 0;             // 터지는 봉인진: 바깥 고리로 충격파
    if (lvB) {
      const W2 = ABIL.burst.width[lvB], ring = poly.concat([poly[0]]), c = centroidOf(poly), bb2 = bboxOf(poly, W2 + 20);
      for (let i = 0; i < EN.n; i++) {
        const x = EN.x[i], y = EN.y[i];
        if (x < bb2.x0 || x > bb2.x1 || y < bb2.y0 || y > bb2.y1 || EN.dead[i] || pointInPoly(x, y, poly)) continue;
        if (distToPolyline(x, y, ring) > W2 + EN.r[i]) continue;
        hits++;
        if (!hurtEnemy(i, ABIL.burst.dmg[lvB], PAL.soul)) knock(i, c.x, c.y, ABIL.burst.knock[lvB]);
      }
      const R = Math.max(20, Math.sqrt(Recognizer.polyArea(poly) / Math.PI));
      effects.push({kind: 'greatSeal', age: 0, life: 0.45, imgs: [0.33, 0.66, 1].map(f => renderStroke(scalePoly(poly, 1 + W2 * f / R), PAL.soul, PAL.white, 1, true))});
    }
    if (great) {                                 // 붉은 진이 크게 번쩍임
      effects.push({kind: 'greatSeal', age: 0, life: 0.7, imgs: [1.15, 1.3, 1.45].map(k => renderStroke(scalePoly(poly, k), PAL.red3, PAL.red, 2, true))});
      FX.flash(0.3, PAL.red); FX.shake(hits >= 5 ? 7 : 4);
      FX.alongLine(poly, 40, PAL.red3, 70, 0.6);
    }
    Hazards.cutByPoly(poly);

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

  // ---- 뇌부: 지그재그 선을 따라 번개. 판정이 넓고, 연쇄 뇌부는 주변 요괴로 튄다
  // 번개 모양: 선을 따라 짧게 끊어 좌우로 흔든 꺾은선
  function jagged(a, b, step = 7, amp = 4) {
    const L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(2, Math.round(L / step));
    const nx = -(b.y - a.y) / (L || 1), ny = (b.x - a.x) / (L || 1), out = [];
    for (let k = 0; k <= n; k++) {
      const f = k / n, o = k === 0 || k === n ? 0 : rand(-amp, amp);
      out.push({x: a.x + (b.x - a.x) * f + nx * o, y: a.y + (b.y - a.y) * f + ny * o});
    }
    return out;
  }
  function jaggedLine(line, amp) {
    const out = [];
    for (let k = 1; k < line.length; k++) { const seg = jagged(line[k - 1], line[k], 6, amp); if (out.length) seg.shift(); out.push(...seg); }
    return out;
  }
  function boltImgs(pts, thick) {
    // 노란 번개 + 하얀 심. 두 가지 흔들림을 번갈아 보여 지직거리게
    return [0, 1].map(() => {
      const j = pts.length > 2 ? pts : jaggedLine(pts, 3);
      const p = jaggedLine(simplify(j, 5), 2);
      return {glow: renderStroke(p, PAL.j, PAL.gold, thick + 2, false), core: renderStroke(p, PAL.J, PAL.white, Math.max(1, thick - 1), false)};
    });
  }
  function castThunder(pts) {
    const line = simplify(pts, 3);
    const lvC = Game.abil.chain || 0;
    const width = CFG.talisman.thunderWidth + ABIL.thick.width[Game.abil.thick] + (brushSize() >> 1);
    const dmg = CFG.talisman.thunderDmg;
    const bb = bboxOf(line, width + 20);
    const hitList = [];
    for (let i = 0; i < EN.n; i++) {
      const x = EN.x[i], y = EN.y[i];
      if (x < bb.x0 || x > bb.x1 || y < bb.y0 || y > bb.y1 || EN.dead[i]) continue;
      if (distToPolyline(x, y, line) < width + EN.r[i]) {
        hitList.push(i);
        if (!quietFx()) FX.spark(x, y - 4, Math.random() * 0.06);   // 보이는 효과만: 맞은 요괴마다 작은 번개 스파크
        if (!hurtEnemy(i, dmg, PAL.J)) { EN.shock[i] = CFG.talisman.thunderShock; EN.interrupt(i); }
      }
    }
    let hits = hitList.length;
    if (Boss.hittable() && Boss.lineHit(line, width)) { Boss.hurt(dmg); hits++; }
    Hazards.cutByLine(line, width);

    const thick = brushSize() + (lvC >= 3 ? 1 : 0);
    effects.push({kind: 'bolt', age: 0, life: 0.45, imgs: boltImgs(line, thick)});
    // 연쇄 뇌부: 맞은 요괴 몇 마리에서 가까운 요괴로 번개가 튐 (나뭇가지처럼 갈라짐)
    if (lvC) {
      const jumps = ABIL.chain.jumps[lvC], cdmg = ABIL.chain.dmg[lvC], range = ABIL.chain.range;
      const done = new Set(hitList);
      const origins = hitList.length ? shuffle(hitList.slice()).slice(0, ABIL.chain.origins[lvC]).map(i => ({x: EN.x[i], y: EN.y[i]}))
        : [line[line.length - 1]];
      for (const o of origins) {
        let from = o;
        for (let k = 0; k < jumps; k++) {
          let best = -1, bd = range;
          for (let i = 0; i < EN.n; i++) {
            if (EN.dead[i] || done.has(i)) continue;
            const d = Math.hypot(EN.x[i] - from.x, EN.y[i] - from.y);
            if (d < bd) { bd = d; best = i; }
          }
          if (best < 0) break;
          done.add(best);
          const to = {x: EN.x[best], y: EN.y[best]};
          effects.push({kind: 'bolt', age: -k * 0.05, life: 0.35, imgs: boltImgs(jagged(from, to, 6, 4), Math.max(1, thick - 1))});
          if (!quietFx()) FX.spark(EN.x[best], EN.y[best] - 4, 0.04 + k * 0.05);
          if (!hurtEnemy(best, cdmg, PAL.J)) EN.shock[best] = CFG.talisman.thunderShock;
          hits++;
          from = to;
        }
      }
    }
    if (Game.evo.fire) trailMark(line, width * 0.5);   // 화염 먹: 번개 자국도 불길로
    FX.flash(0.12, PAL.J);
    FX.alongLine(line, 16 + lvC * 4, PAL.J, 60, 0.3);
    if (hits >= 6) FX.shake(3);
    Sfx.thunder();
    return hits;
  }

  // ---- 금줄 결계: 안의 요괴를 멈춤 (피해 없음). 금줄 강화: 더 오래 + 묶인 요괴가 받는 피해 증가
  function ropeImage(poly, lv) {
    const img = renderStroke(poly, PAL.y, PAL.Y, 2, true);
    const g = img.cv.getContext('2d'), ox = img.x, oy = img.y;
    // 꼬인 새끼줄 무늬
    const L = Recognizer.pathLen(poly.concat([poly[0]]));
    const at = d => {                                 // 둘레 d 위치의 점
      let acc = 0;
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k], b = poly[(k + 1) % poly.length], l = Math.hypot(b.x - a.x, b.y - a.y);
        if (acc + l >= d) { const f = (d - acc) / (l || 1); return {x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f}; }
        acc += l;
      }
      return poly[0];
    };
    g.fillStyle = PAL.M;
    for (let d = 0; d < L; d += 4) { const p = at(d); g.fillRect(Math.round(p.x - ox), Math.round(p.y - oy), 1, 1); }
    // 매달린 종이 술 (흰 종이 + 붉은 띠). 금줄 강화 레벨이 오를수록 많아짐
    const n = 4 + ABIL.rope.tassel[lv];
    for (let k = 0; k < n; k++) {
      const p = at((k + 0.5) / n * L), x = Math.round(p.x - ox), y = Math.round(p.y - oy);
      g.fillStyle = PAL.ink; g.fillRect(x - 2, y, 5, 7);
      g.fillStyle = PAL.white; g.fillRect(x - 1, y + 1, 3, 5);
      g.fillStyle = PAL.red; g.fillRect(x - 1, y + 3, 3, 1);
    }
    return img;
  }
  function castRope(polyRaw) {
    const lv = Game.abil.rope || 0, lvP = Game.abil.pull || 0;
    const poly = simplify(polyRaw, 3);
    const dur = CFG.talisman.ropeFreeze + ABIL.rope.dur[lv];
    const reach = ABIL.pull.reach[lvP], ring = poly.concat([poly[0]]), c = centroidOf(poly);
    const bb = bboxOf(poly, 20 + reach);
    let hits = 0;
    for (let i = 0; i < EN.n; i++) {
      const x = EN.x[i], y = EN.y[i];
      if (x < bb.x0 || x > bb.x1 || y < bb.y0 || y > bb.y1 || EN.dead[i]) continue;
      const inside = insideSeal(i, poly);
      if (!inside && !(reach && distToPolyline(x, y, ring) < reach)) continue;
      hits++;
      if (EN.freeze[i] > 0.5) noInk++;           // 이미 멈춘 요괴를 또 묶은 것은 먹물 회복에 안 셈 (같은 무리를 계속 묶어 먹을 버는 것 방지)
      EN.freeze[i] = Math.max(EN.freeze[i], dur); EN.interrupt(i);
      EN.vx[i] = EN.vy[i] = 0;
      if (lvP) {                                  // 끌어당기는 금줄: 가운데로 끌려감 (밀려나는 속도로 이동)
        const dx = c.x - x, dy = c.y - y, d = Math.hypot(dx, dy);
        const move = Math.max(0, d * ABIL.pull.strength[lvP] - 6);
        EN.vx[i] = dx / (d || 1) * move * 9; EN.vy[i] = dy / (d || 1) * move * 9;
      }
    }
    if (lvP) FX.alongLine(ring, 30, PAL.Y, -50, 0.4);
    if (Boss.hittable() && Boss.inside(poly)) { Boss.ropeHit(CFG.talisman.ropeBossFreeze + ABIL.rope.dur[lv] * 0.4); hits++; }
    Hazards.cutByPoly(poly);
    effects.push({kind: 'rope', age: 0, life: dur, img: ropeImage(poly, lv), flash: renderStroke(poly, PAL.white, PAL.cream, 2, true)});
    if (Game.evo.blade) {                       // 칼날 금줄: 묶어 둔 동안 안을 계속 벰
      marks.push({kind: 'blade', poly, ring, per: Recognizer.pathLen(ring), dps: EVO.blade.dps, t: dur, max: dur, tick: 0,
        img: renderStroke(poly, PAL.white, PAL.L, 1, true), glow: renderStroke(scalePoly(poly, 1.04), PAL.J, PAL.Y, 2, true)});
      const Rr = Math.max(16, Math.sqrt(Recognizer.polyArea(poly) / Math.PI));
      effects.push({kind: 'greatSeal', age: 0, life: 0.5, imgs: [1.06, 1.14, 1.22].map(k => renderStroke(scalePoly(poly, k), PAL.white, PAL.Y, 1, true))});
      const bb = bboxOf(poly, -4);                // 결계 안을 가로지르는 큰 X자 칼날
      for (const [a, b2] of [[{x: bb.x0, y: bb.y0}, {x: bb.x1, y: bb.y1}], [{x: bb.x1, y: bb.y0}, {x: bb.x0, y: bb.y1}]]) cutFx(a, b2, 3, 0.3);
      FX.alongLine(ring, 40, PAL.white, -60, 0.5);
      FX.flash(0.1, PAL.white); Sfx.slash();
    }
    if (hits >= 5) FX.shake(2);
    Sfx.rope();
    return hits;
  }

  // 고리를 따라 거리 d인 점
  function pointAlong(ring, per, d) {
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1], b = ring[i], l = Math.hypot(b.x - a.x, b.y - a.y);
      if (d <= l) { const f = d / (l || 1); return {x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f}; }
      d -= l;
    }
    return ring[ring.length - 1];
  }
  // 하얀 칼날 선 효과 (칼날 금줄)
  function cutFx(a, b, thick, life) {
    const line = [a, {x: (a.x + b.x) / 2 + rand(-1, 1), y: (a.y + b.y) / 2 + rand(-1, 1)}, b];
    effects.push({kind: 'cut', age: 0, life, img: renderStroke(line, PAL.white, PAL.J, thick, false), core: renderStroke(line, PAL.white, PAL.white, Math.max(1, thick - 1), false)});
  }
  // 연쇄 폭부의 작은 폭발 하나 (폭발이라 껍질도 깸)
  function chainBlast(bl) {
    const C = EVO.chainbomb;
    src = 'bomb';
    try {
      for (let i = 0; i < EN.n; i++) {
        if (EN.dead[i] || Math.hypot(EN.x[i] - bl.x, EN.y[i] - bl.y) > C.radius + EN.r[i]) continue;
        if (!hurtEnemy(i, bl.dmg, PAL.o)) knock(i, bl.x, bl.y, 120);
      }
      if (Boss.hittable() && Boss.pointHit(bl.x, bl.y, C.radius)) Boss.hurt(bl.dmg);
    } finally { src = null; }
    effects.push({kind: 'boom', age: 0, life: 0.45, x: bl.x, y: bl.y, r: C.radius});
    FX.burst(bl.x, bl.y, 22, [PAL.o, PAL.e, PAL.t, PAL.white], 110, 0.5, 2);
    for (let q = 0; q < 6; q++) FX.particle(bl.x + rand(-8, 8), bl.y + rand(-6, 6), rand(-15, 15), rand(-40, -15), rand(0.5, 0.9), pick([PAL.ink3, PAL.inkWash, PAL.ink2]));   // 먹 연기
    FX.shake(3); Sfx.thud();
    if (bl.last) { FX.flash(0.12, PAL.e); Sfx.bomb(); }
  }
  // ---- 폭부: 삼각형 안에 피해 → 그 자리에서 바깥으로 폭발 (갑각 요괴의 껍질을 깨는 유일한 방법)
  function castBomb(polyRaw) {
    src = 'bomb';
    try { return castBombInner(polyRaw); } finally { src = null; }
  }
  function castBombInner(polyRaw) {
    const T = CFG.talisman, lv = Game.abil.bomb || 0;
    const poly = simplify(polyRaw, 3), ring = poly.concat([poly[0]]), c = centroidOf(poly);
    const mul = ABIL.bomb.mul[lv], blast = T.bombBlast + ABIL.bomb.blast[lv];
    const bb = bboxOf(poly, blast + 20);
    let hits = 0;
    for (let i = 0; i < EN.n; i++) {
      const x = EN.x[i], y = EN.y[i];
      if (x < bb.x0 || x > bb.x1 || y < bb.y0 || y > bb.y1 || EN.dead[i]) continue;
      const inside = pointInPoly(x, y, poly);
      if (!inside && distToPolyline(x, y, ring) > blast + EN.r[i]) continue;
      hits++;
      const dmg = (inside ? T.bombDmg + T.bombBlastDmg : T.bombBlastDmg) * mul;   // 안은 두 번 맞음 (부적 + 폭발)
      if (!hurtEnemy(i, dmg, PAL.o)) knock(i, c.x, c.y, T.bombKnock);
    }
    if (Boss.hittable()) {
      const b = Boss.b;
      if (Boss.inside(poly) || Boss.lineHit(ring, blast)) { Boss.hurt((T.bombDmg + T.bombBlastDmg) * mul); hits++; }
    }
    Hazards.cutByPoly(poly);
    // 연출: 삼각형이 주황으로 번쩍 → 세 겹 폭발 고리 + 불꽃
    const R = Math.max(16, Math.sqrt(Recognizer.polyArea(poly) / Math.PI));
    effects.push({kind: 'seal', age: 0, life: 0.6, red: renderStroke(poly, PAL.e, PAL.t, brushSize() + 1, true, PAL.e), ink: renderStroke(poly, PAL.o, PAL.e, brushSize(), true)});
    effects.push({kind: 'greatSeal', age: 0, life: 0.5, imgs: [0.4, 0.75, 1].map(f => renderStroke(scalePoly(poly, 1 + blast * f / R), f < 1 ? PAL.o : PAL.e, PAL.t, 2, true))});
    for (let k = 0; k < 3; k++) FX.burst(c.x, c.y, 18, [PAL.o, PAL.e, PAL.t, PAL.white], 90 + k * 60, 0.6, 2);
    FX.alongLine(ring, 30, PAL.o, 90, 0.5);
    FX.flash(0.2, PAL.e); FX.shake(hits >= 4 ? 7 : 4);
    Sfx.bomb();
    if (Game.evo.chainbomb) {                   // 연쇄 폭부: 바깥으로 둥글게 작은 폭발이 차례로
      const C = EVO.chainbomb, a0 = Math.random() * TAU;
      for (let k = 0; k < C.count; k++) {
        const a = a0 + k / C.count * TAU, d = R + blast + C.out;
        const bl = {x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d * 0.8, t: 0.12 + k * C.gap, dmg: T.bombBlastDmg * mul * C.mul, last: k === C.count - 1};
        blasts.push(bl);
        effects.push({kind: 'fuse', age: 0, life: bl.t, from: {x: c.x, y: c.y}, to: {x: bl.x, y: bl.y}});   // 불씨가 날아가 터짐
      }
    }
    return hits;
  }

  /** 획 하나 발동. res: 인식 결과, 반환: {talisman, hits} */
  function cast(res) {
    const t = resolve(res, Game.unlocked);
    if (!t) { Sfx.fizzle(); return null; }
    noInk = 0;
    const pts = res.poly || res.line;
    const hits = t === 'seal' ? castSeal(res.poly) : t === 'rope' ? castRope(res.poly) : t === 'thunder' ? castThunder(res.line || res.poly)
      : t === 'bomb' ? castBomb(res.poly) : castSlash(res.line || res.poly);
    // 결과 글자는 도형 위쪽 (주인공·요괴를 가리지 않게)
    const bb = bboxOf(pts), c = {x: (bb.x0 + bb.x1) / 2, y: bb.y0 - 12};
    const name = TALISMAN[t].name, short = {seal: '봉인', rope: '결계', bomb: '폭발'}[t] || name;
    const color = {seal: PAL.red3, thunder: PAL.J, rope: PAL.Y, bomb: PAL.o}[t] || PAL.white;
    if (!(typeof Shoot !== 'undefined' && Shoot.quietText)) FX.text(c.x, c.y - 10, hits ? `${short} ×${hits}` : name, color, 'big', 1.0, -18);   // 촬영 장면이 따로 크게 띄울 때는 숨김
    // 한 획으로 여러 마리를 맞히면 먹물 회복 → "모아서 크게 그리기" 보상
    // 껍질·방패에 막힌 요괴처럼 실제로 통하지 않은 맞힘은 빼고 센다 (죽지 않는 요괴로 먹물을 무한히 버는 것 방지)
    const inkHits = Math.max(0, hits - noInk);
    if (inkHits >= CFG.ink.multiHitMin) {
      const gain = inkHits * CFG.ink.perHit;
      Game.ink = Math.min(Game.inkMax(), Game.ink + gain);
      if (!(typeof Shoot !== 'undefined' && Shoot.quietText)) FX.text(c.x, c.y + 6, `먹 +${Math.round(gain)}`, PAL.soul, 'small', 1.0, -14);
    }
    Game.stats.casts[t] = (Game.stats.casts[t] || 0) + 1;
    Events.onCast(t, hits);
    return {talisman: t, hits};
  }

  // ---- 바닥에 남은 먹의 지속 피해
  // 되돌아 베기: 같은 선을 푸르스름한 잔상으로 다시 벰
  function echoStrike(e) {
    const bb = bboxOf(e.line, e.width + 20);
    for (let i = 0; i < EN.n; i++) {
      const x = EN.x[i], y = EN.y[i];
      if (x < bb.x0 || x > bb.x1 || y < bb.y0 || y > bb.y1 || EN.dead[i]) continue;
      if (distToPolyline(x, y, e.line) < e.width + EN.r[i] && hurtEnemy(i, e.dmg * (EN.type[i] === ETYPE.GIANT ? CFG.talisman.slashGiantMul : 1), PAL.soul)) halveFx(i, e.line);
    }
    if (Boss.hittable() && Boss.lineHit(e.line, e.width)) Boss.hurt(e.dmg);
    const size = brushSize();
    effects.push({kind: 'slash', age: 0, life: 0.3, ink: renderStroke(e.line, PAL.soul3, PAL.soul2, size, false), white: renderStroke(e.line, PAL.soul, PAL.white, size, false)});
    FX.alongLine(e.line, 12, PAL.soul, 40, 0.3);
    Sfx.slash();
  }
  // 먹물 터짐: 쓰러진 자리 주변에 피해 (그 피해로 쓰러지면 또 터짐)
  function doSplash() {
    if (!splashQ.length) return;
    const lv = Game.abil.splash, R = ABIL.splash.radius[lv], dmg = ABIL.splash.dmg[lv];
    const q = splashQ; splashQ = [];
    for (const s of q.slice(0, 40)) {
      FX.inkScatter(s.x, s.y, 6, false);
      for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; FX.particle(s.x + Math.cos(a) * R * 0.6, s.y + Math.sin(a) * R * 0.4, Math.cos(a) * 40, Math.sin(a) * 30, 0.25, PAL.ink); }
      for (let i = 0; i < EN.n; i++) {
        if (EN.dead[i]) continue;
        const dx = EN.x[i] - s.x, dy = EN.y[i] - s.y;
        if (dx * dx + dy * dy < (R + EN.r[i]) * (R + EN.r[i])) hurtEnemy(i, dmg, PAL.ink3, false);
      }
    }
  }
  let bossBurnCd = 0, bossBurnN = 0;
  function update(dt) {
    if (bossBurnCd > 0) bossBurnCd -= dt;
    for (const e of echoes) if ((e.t -= dt) <= 0) echoStrike(e);
    for (const bl of blasts) if ((bl.t -= dt) <= 0) chainBlast(bl);
    if (blasts.length) blasts = blasts.filter(bl => bl.t > 0);
    echoes = echoes.filter(e => e.t > 0);
    doSplash();
    doSplits();
    for (const e of effects) e.age += dt;
    effects = effects.filter(e => e.age < e.life);
    for (const m of marks) {
      m.t -= dt; m.tick += dt;
      while (m.tick >= 0.25) {
        m.tick -= 0.25;
        const dmg = m.dps * 0.25;
        let cuts = 0;
        const bb = bboxOf(m.line || m.poly, 24);
        for (let i = 0; i < EN.n; i++) {
          const x = EN.x[i], y = EN.y[i];
          if (x < bb.x0 || x > bb.x1 || y < bb.y0 || y > bb.y1 || EN.dead[i]) continue;
          // 자국이 겹치면 피해도 겹치지만, 한 묶음(0.24초)에 최대 maxStack겹까지만
          if (EN.burnCd[i] <= 0) EN.burnN[i] = 0;
          if (EN.burnN[i] >= CFG.trail.maxStack) continue;
          const inside = m.line ? distToPolyline(x, y, m.line) < m.width + EN.r[i] : pointInPoly(x, y, m.poly);
          const col = m.kind === 'engrave' ? PAL.red3 : m.kind === 'fire' ? PAL.o : m.kind === 'blade' ? PAL.white : PAL.cream;
          if (inside) { if (EN.burnN[i]++ === 0) EN.burnCd[i] = 0.24; hurtEnemy(i, dmg, col);
            if (m.kind === 'blade' && cuts < 6) {       // 칼날 금줄: 요괴를 가로지르는 칼날 선
              cuts++;
              const a = rand(0, Math.PI), L = 13 + EN.r[i];
              cutFx({x: x - Math.cos(a) * L, y: y - 4 - Math.sin(a) * L}, {x: x + Math.cos(a) * L, y: y - 4 + Math.sin(a) * L}, 2, 0.22);
              FX.burst(x, y - 4, 6, [PAL.white, PAL.J, PAL.Y], 80, 0.25);
            } if (Math.random() < 0.3) FX.particle(x, y, rand(-10, 10), -30, 0.4, m.kind === 'linger' ? PAL.ink3 : col); }
        }
        if (cuts) Sfx.hit();
        if (bossBurnCd <= 0) bossBurnN = 0;
        if (Boss.hittable() && bossBurnN < CFG.trail.maxStack) {
          const b = Boss.b;
          const inside = m.line ? Boss.lineHit(m.line, m.width) : Boss.inside(m.poly);
          if (inside) { Boss.hurt(dmg, true); if (bossBurnN++ === 0) bossBurnCd = 0.24; }
        }
      }
    }
    // 화염 먹: 불씨가 선을 따라 피어오름
    for (const m of marks) if (m.kind === 'fire' && Math.random() < dt * 30) {
      const p = m.line[(Math.random() * m.line.length) | 0];
      FX.particle(p.x + rand(-3, 3), p.y + rand(-2, 2), rand(-6, 6), rand(-40, -20), rand(0.3, 0.7), pick([PAL.o, PAL.e, PAL.t]));
    }
    marks = marks.filter(m => m.t > 0);
  }

  // ---- 수호 부적: 주인공 주위를 돌며 닿는 요괴를 자동 공격
  let guardBossCd = 0, raijinT = 0;
  function guardPositions(t) {
    const lv = Game.abil.guard, n = ABIL.guard.count[lv], R = ABIL.guard.radius[lv], P = Game.player;
    const out = [];
    for (let k = 0; k < n; k++) {
      const a = t * 2.6 + k * TAU / n;
      out.push({x: P.x + Math.cos(a) * R, y: P.y - heroMid() + 4 + Math.sin(a) * R * 0.8, a});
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
      if (Boss.hittable() && guardBossCd <= 0 && Boss.pointHit(p.x, p.y, 4)) { Boss.hurt(dmg, true); guardBossCd = 0.45; }
      // 적이 쏜 먹물 탄에 닿으면 막아서 없앰
      for (const s of Hazards.shots) {
        if (s.gone) continue;
        const dx = s.x - p.x, dy = s.y - p.y, rr = CFG.hazard.shotR + 6;
        if (dx * dx + dy * dy < rr * rr) {
          s.gone = true;
          FX.burst(s.x, s.y, 8, [PAL.Y, PAL.white, PAL.Q], 60, 0.3);
          Sfx.block();
        }
      }
    }
    if (Game.evo.raijin && (raijinT -= dt) <= 0) { raijinT = EVO.raijin.every; raijinStrike(t); }
  }
  // ---- 진화 "뇌신 부적": 도는 부적 하나가 번쩍이며 근처 요괴 위로 번개 기둥을 내리꽂음
  // 뇌신 부적: 수호 부적 레벨만큼 번개 기둥. 줄기마다 다른 무리를 노림 (요괴가 적으면 같은 곳·보스에 겹쳐 떨어짐)
  function raijinStrike(t) {
    const R = EVO.raijin, P = Game.player, bolts = Math.max(1, Math.min(5, Game.abil.guard || 1));
    const near = [];
    for (let i = 0; i < EN.n; i++) { if (EN.dead[i]) continue; const d = Math.hypot(EN.x[i] - P.x, EN.y[i] - P.y); if (d < R.range) near.push([d, i]); }
    near.sort((a, b) => a[0] - b[0]);
    const used = [];
    const gp = guardPositions(t);
    for (let k = 0; k < bolts; k++) {
      let tx, ty, best = -1, bestN = -1;
      for (const [, i] of near.slice(0, 16)) {
        if (used.some(u => Math.hypot(EN.x[i] - u.x, EN.y[i] - u.y) < R.radius * 1.5)) continue;   // 이미 친 곳 근처는 피함
        if (EN.dead[i]) continue;
        let n = 0; for (const [, j] of near) if (!EN.dead[j] && Math.hypot(EN.x[j] - EN.x[i], EN.y[j] - EN.y[i]) < R.radius) n++;
        if (n > bestN) { bestN = n; best = i; }
      }
      if (best >= 0) { tx = EN.x[best]; ty = EN.y[best]; }
      else if (Boss.hittable() && Math.hypot(Boss.b.x - P.x, Boss.b.y - P.y) < R.range * 1.3) { const h = Boss.hitbox(); tx = h.cx + rand(-8, 8); ty = h.cy + rand(-8, 8); }
      else if (used.length) { const u = used[k % used.length]; tx = u.x + rand(-10, 10); ty = u.y + rand(-10, 10); }   // 남은 줄기는 친 곳에 겹쳐
      else return;
      used.push({x: tx, y: ty});
      raijinBolt(tx, ty, gp[k % Math.max(1, gp.length)], k);
    }
  }
  function raijinBolt(tx, ty, src, k) {
    const R = EVO.raijin;
    const hit = [];
    for (let i = 0; i < EN.n; i++) {
      if (EN.dead[i] || Math.hypot(EN.x[i] - tx, EN.y[i] - ty) > R.radius + EN.r[i]) continue;
      hit.push(i);
      if (!hurtEnemy(i, R.dmg, PAL.J)) EN.shock[i] = CFG.talisman.thunderShock;
    }
    if (Boss.hittable() && Boss.pointHit(tx, ty, R.radius)) Boss.hurt(R.dmg);
    // 곁가지 번개
    let from = {x: tx, y: ty};
    for (let c = 0; c < R.chain; c++) {
      let bi = -1, bd = 60;
      for (let i = 0; i < EN.n; i++) { if (EN.dead[i] || hit.includes(i)) continue; const d = Math.hypot(EN.x[i] - from.x, EN.y[i] - from.y); if (d < bd) { bd = d; bi = i; } }
      if (bi < 0) break;
      hit.push(bi);
      const to = {x: EN.x[bi], y: EN.y[bi]};
      effects.push({kind: 'bolt', age: -k * 0.04, life: 0.3, imgs: boltImgs(jagged(from, to, 6, 4), 2)});
      if (!hurtEnemy(bi, R.chainDmg, PAL.J)) EN.shock[bi] = CFG.talisman.thunderShock;
      from = to;
    }
    // 기둥: 화면 위에서 땅까지 굵은 번개 + 땅에 퍼지는 불꽃 + 쏜 부적에서 튀는 불꽃
    const top = {x: tx + rand(-12, 12), y: ty - 200};
    effects.push({kind: 'bolt', age: -k * 0.04, life: 0.4, imgs: boltImgs(jagged(top, {x: tx, y: ty}, 10, 6), 4)});   // 줄기마다 살짝 늦게
    effects.push({kind: 'ring', age: -k * 0.04, life: 0.35, x: tx, y: ty, r: R.radius});
    if (src) FX.burst(src.x, src.y, 8, [PAL.J, PAL.white], 50, 0.3);
    FX.burst(tx, ty, 16, [PAL.J, PAL.white, PAL.j], 90, 0.4);
    if (k === 0) { FX.flash(0.08, PAL.J); FX.shake(2); Sfx.thunder(); }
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
    for (const e of effects) {
      if (e.kind !== 'rope' || e.age < 0.12) continue;
      const left = e.life - e.age;
      if (left < 0.5 && ((left * 20) | 0) % 2) continue;
      g.drawImage(e.img.cv, e.img.x - cx, e.img.y - cy);
    }
    for (const m of marks) {
      if (m.t < 0.6 && ((m.t * 20) | 0) % 2) continue;                 // 흐려지며 깜빡임
      if (m.kind === 'fire') {                                         // 불길: 두 그림을 번갈아 일렁임
        const im = m.imgs[((t * 10) | 0) % m.imgs.length];
        g.drawImage(im.cv, im.x - cx, im.y - cy);
        continue;
      }
      if (m.kind === 'blade') {                                        // 칼날 금줄: 빛나는 테두리 + 테두리를 도는 칼날 빛
        g.globalAlpha = 0.45 + Math.sin(t * 10) * 0.25;
        g.drawImage(m.glow.cv, m.glow.x - cx, m.glow.y - cy);
        g.globalAlpha = 1;
        g.drawImage(m.img.cv, m.img.x - cx, m.img.y - cy);
        for (let q = 0; q < 4; q++) {
          const p = pointAlong(m.ring, m.per, ((t * 0.8 + q / 4) % 1) * m.per);
          g.fillStyle = PAL.white; g.fillRect(Math.round(p.x - cx) - 1, Math.round(p.y - cy) - 1, 3, 3);
          g.fillStyle = PAL.J; g.fillRect(Math.round(p.x - cx) - 2, Math.round(p.y - cy), 5, 1);
        }
        continue;
      }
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
  // 채운 원 (dither: 1이면 체크무늬로 반만)
  function disc(g, cx, cy, r, color, dither) {
    r = Math.round(r); if (r < 1) return;
    g.fillStyle = color;
    for (let y = -r; y <= r; y++) {
      const w = Math.floor(Math.sqrt(r * r - y * y));
      if (!dither) { g.fillRect(cx - w, cy + y, w * 2 + 1, 1); continue; }
      for (let x = -w; x <= w; x++) if (((x + y) & 1) === 0) g.fillRect(cx + x, cy + y, 1, 1);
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
      } else if (e.kind === 'bolt') {
        if (e.age < 0) continue;
        const im = e.imgs[((e.age * 30) | 0) % 2];
        if (e.age < 0.2) g.drawImage(im.glow.cv, im.glow.x - cx, im.glow.y - cy);
        g.drawImage(im.core.cv, im.core.x - cx, im.core.y - cy);
      } else if (e.kind === 'rope') {                // 금줄 자체는 drawMarks에서 요괴 아래에 그림. 여기는 처음 번쩍임만
        if (e.age < 0.12) g.drawImage(e.flash.cv, e.flash.x - cx, e.flash.y - cy);
      } else if (e.kind === 'greatSeal') {         // 대봉인: 진이 세 겹으로 커지며 번쩍
        const k = Math.min(2, (e.age / 0.12) | 0);
        if (((e.age * 24) | 0) % 2 === 0) for (let q = 0; q <= k; q++) g.drawImage(e.imgs[q].cv, e.imgs[q].x - cx, e.imgs[q].y - cy);
      } else if (e.kind === 'ring') {              // 번개 기둥이 떨어진 자리의 고리 (연쇄 폭부는 주황)
        if (e.age < 0) continue;
        pxCircle(g, Math.round(e.x - cx), Math.round(e.y - cy), Math.round(e.r * (0.5 + e.age / e.life * 0.6)), e.color || PAL.J);
      } else if (e.kind === 'fuse') {              // 연쇄 폭부: 터질 자리로 날아가는 불씨
        const f = Math.min(1, e.age / e.life), arc = Math.sin(f * Math.PI) * 14;
        for (let q = 0; q < 4; q++) {
          const ff = Math.max(0, f - q * 0.06), ar = Math.sin(ff * Math.PI) * 14;
          const x = Math.round(e.from.x + (e.to.x - e.from.x) * ff - cx), y = Math.round(e.from.y + (e.to.y - e.from.y) * ff - ar - cy);
          g.fillStyle = q ? (q < 2 ? PAL.o : PAL.e) : PAL.white; g.fillRect(x - (q ? 0 : 1), y - (q ? 0 : 1), q ? 1 : 3, q ? 1 : 3);
        }
        void arc;
      } else if (e.kind === 'boom') {              // 연쇄 폭부: 하얀 섬광 → 주황 불덩이 → 두 겹 고리
        const x = Math.round(e.x - cx), y = Math.round(e.y - cy), f = e.age / e.life;
        if (e.age < 0.05) disc(g, x, y, e.r * 0.7, PAL.white, 0);
        else if (e.age < 0.16) { disc(g, x, y, e.r * 0.85, PAL.o, 0); disc(g, x, y, e.r * 0.45, PAL.white, 1); }
        else disc(g, x, y, e.r * (0.85 - f * 0.6), PAL.e, 1);
        pxCircle(g, x, y, Math.round(e.r * (0.7 + f * 0.8)), PAL.o, 2);
        if (f > 0.2) pxCircle(g, x, y, Math.round(e.r * (0.5 + f * 0.6)), PAL.t, 1);
      } else if (e.kind === 'cut') {               // 칼날 금줄: 번쩍이는 칼날 선
        g.drawImage(e.img.cv, e.img.x - cx, e.img.y - cy);
        if (e.age < e.life * 0.5) g.drawImage(e.core.cv, e.core.x - cx, e.core.y - cy);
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
  function clear() { blasts = []; effects = []; marks = []; guardBossCd = 0; raijinT = 0; echoes = []; splashQ = []; splits = []; src = null; }
  return {resolve, cast, update, updateGuard, drawGuard, drawMarks, drawEffects, clear, hurtEnemy, knock};
})();
