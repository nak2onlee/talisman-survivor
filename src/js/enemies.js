"use strict";
/* =========================================================================
   enemies.js — 요괴
   1막: 잡귀, 거대 요괴 / 2막: 떼거리 요괴, 돌진 요괴, 먹물 요괴
   성능을 위해 객체 대신 Float32Array 배열에 저장하고,
   공간 분할 격자로 가까운 요괴끼리만 밀어내기 검사를 한다.
   ========================================================================= */
const ETYPE = {JABGWI: 0, GIANT: 1, SWARM: 2, CHARGER: 3, SPITTER: 4};
const ETYPE_NAME = ['jabgwi', 'giant', 'swarm', 'charger', 'spitter'];
const DRAW_ORDER = [ETYPE.SWARM, ETYPE.JABGWI, ETYPE.SPITTER, ETYPE.CHARGER, ETYPE.GIANT];   // 작은 것부터 (큰 것이 위)

// 돌진 요괴 / 먹물 요괴의 상태
const CH = {APPROACH: 0, WINDUP: 1, DASH: 2, RECOVER: 3};

const EN = (() => {
  const cap = CFG.enemy.max;
  const F = () => new Float32Array(cap);
  const A = {
    n: 0, cap,
    x: F(), y: F(), vx: F(), vy: F(), hp: F(), maxHp: F(), r: F(), sp: F(),
    flash: F(), bind: F(), freeze: F(), shock: F(), guardCd: F(), ph: F(), dmgT: F(),
    stT: F(), dirX: F(), dirY: F(),
    type: new Uint8Array(cap), dead: new Uint8Array(cap), st: new Uint8Array(cap),
  };
  const ARR = ['x', 'y', 'vx', 'vy', 'hp', 'maxHp', 'r', 'sp', 'flash', 'bind', 'freeze', 'shock', 'guardCd', 'ph', 'dmgT',
    'stT', 'dirX', 'dirY', 'type', 'dead', 'st'];

  // ---- 공간 분할 격자
  const CELL = 32;
  const gw = Math.ceil(CFG.world.w / CELL) + 1, gh = Math.ceil(CFG.world.h / CELL) + 1;
  const cellStart = new Int32Array(gw * gh + 1), cellItems = new Int32Array(cap), cellOf = new Int32Array(cap);
  function cellIndex(x, y) { return clamp((y / CELL) | 0, 0, gh - 1) * gw + clamp((x / CELL) | 0, 0, gw - 1); }
  function buildGrid() {
    cellStart.fill(0);
    for (let i = 0; i < A.n; i++) { const c = cellIndex(A.x[i], A.y[i]); cellOf[i] = c; cellStart[c + 1]++; }
    for (let c = 0; c < gw * gh; c++) cellStart[c + 1] += cellStart[c];
    const fill = cellStart.slice(0, gw * gh);
    for (let i = 0; i < A.n; i++) cellItems[fill[cellOf[i]]++] = i;
  }

  const cfgOf = type => CFG.enemy[ETYPE_NAME[type]];
  /** t: 게임 전체 시간(초) — 체력과 속도가 시간에 따라 오른다 */
  function spawn(type, x, y, t) {
    if (A.n >= cap) return -1;
    const c = cfgOf(type);
    const i = A.n++;
    const min = t / 60;
    const hp = Math.floor(c.hp + (c.hpPerMin || 0) * min);
    A.x[i] = x; A.y[i] = y; A.vx[i] = 0; A.vy[i] = 0;
    A.hp[i] = A.maxHp[i] = hp;
    A.r[i] = c.r;
    A.sp[i] = (c.speed + (c.speedPerMin || 0) * min) * rand(0.85, 1.15);
    A.flash[i] = 0; A.bind[i] = 0; A.freeze[i] = 0; A.shock[i] = 0; A.guardCd[i] = 0; A.ph[i] = Math.random() * 10; A.dmgT[i] = 0;
    A.st[i] = CH.APPROACH; A.dirX[i] = 0; A.dirY[i] = 0;
    A.stT[i] = type === ETYPE.SPITTER ? rand(1, c.fireEvery) : rand(0.5, 1.5);
    A.type[i] = type; A.dead[i] = 0;
    return i;
  }
  // 죽은 요괴를 배열 끝의 요괴로 채워서 지움
  function compact() {
    let i = 0;
    while (i < A.n) {
      if (A.dead[i]) {
        const last = --A.n;
        if (i !== last) for (const k of ARR) A[k][i] = A[k][last];
      } else i++;
    }
  }
  function clear() { A.n = 0; }
  function count(type) { let k = 0; for (let i = 0; i < A.n; i++) if (A.type[i] === type && !A.dead[i]) k++; return k; }
  // 묶임·멈춤 상태 (봉인진, 금줄 결계) — 움직이지 않고 닿아도 피해 없음
  const held = i => A.bind[i] > 0 || A.freeze[i] > 0;
  // 돌진 중 묶이면 돌진이 끊김
  function interrupt(i) {
    if (A.type[i] === ETYPE.CHARGER && (A.st[i] === CH.WINDUP || A.st[i] === CH.DASH)) { A.st[i] = CH.RECOVER; A.stT[i] = cfgOf(ETYPE.CHARGER).recover; }
    if (A.type[i] === ETYPE.SPITTER && A.st[i] === CH.WINDUP) { A.st[i] = CH.APPROACH; A.stT[i] = cfgOf(ETYPE.SPITTER).fireEvery; }
  }

  /* 종류별 움직임. 반환값 없음, 위치를 직접 바꿈 */
  function moveChaser(i, dx, dy, d, dt) {
    let sp = A.sp[i];
    if (A.type[i] === ETYPE.SWARM) {                  // 떼거리: 좌우로 살랑이며 몰려옴
      const w = Math.sin(A.ph[i] * 5) * 0.5;
      A.x[i] += (dx / d - dy / d * w) * sp * dt; A.y[i] += (dy / d + dx / d * w) * sp * dt;
      return;
    }
    A.x[i] += dx / d * sp * dt; A.y[i] += dy / d * sp * dt;
  }
  function moveCharger(i, dx, dy, d, dt) {
    const c = CFG.enemy.charger;
    A.stT[i] -= dt;
    switch (A.st[i]) {
      case CH.APPROACH:
        A.x[i] += dx / d * A.sp[i] * dt; A.y[i] += dy / d * A.sp[i] * dt;
        if (d < c.range && A.stT[i] <= 0) {          // 몸을 웅크리고 방향을 정함 (경고)
          A.st[i] = CH.WINDUP; A.stT[i] = c.windup; A.dirX[i] = dx / d; A.dirY[i] = dy / d;
        }
        break;
      case CH.WINDUP:
        if (A.stT[i] <= 0) { A.st[i] = CH.DASH; A.stT[i] = c.dashTime; }
        break;
      case CH.DASH:
        A.x[i] += A.dirX[i] * c.dashSpeed * dt; A.y[i] += A.dirY[i] * c.dashSpeed * dt;
        if (Math.random() < 0.3) FX.particle(A.x[i], A.y[i] + 5, -A.dirX[i] * 20, -8, 0.3, PAL.f);
        if (A.stT[i] <= 0) { A.st[i] = CH.RECOVER; A.stT[i] = c.recover; }
        break;
      case CH.RECOVER:
        A.x[i] += dx / d * A.sp[i] * 0.3 * dt; A.y[i] += dy / d * A.sp[i] * 0.3 * dt;
        if (A.stT[i] <= 0) { A.st[i] = CH.APPROACH; A.stT[i] = rand(0.3, 0.9); }
        break;
    }
  }
  function moveSpitter(i, dx, dy, d, dt) {
    const c = CFG.enemy.spitter, sp = A.sp[i];
    // 거리 유지: 멀면 다가오고, 가까우면 물러나고, 그 사이면 옆으로 돎
    if (d > c.keepMax) { A.x[i] += dx / d * sp * dt; A.y[i] += dy / d * sp * dt; }
    else if (d < c.keepMin) { A.x[i] -= dx / d * sp * dt; A.y[i] -= dy / d * sp * dt; }
    else { const s = (i & 1) ? 1 : -1; A.x[i] += -dy / d * sp * 0.5 * s * dt; A.y[i] += dx / d * sp * 0.5 * s * dt; }
    A.stT[i] -= dt;
    if (A.st[i] === CH.APPROACH) {
      if (A.stT[i] <= 0) {
        if (d < 260) { A.st[i] = CH.WINDUP; A.stT[i] = c.windup; }
        else A.stT[i] = 0.5;                            // 너무 멀면 조금 뒤에 다시
      }
    } else if (A.stT[i] <= 0) {                       // 퉤: 주인공 쪽으로 먹물 탄
      Hazards.shoot(A.x[i], A.y[i] - 3, dx / d * c.shotSpeed, dy / d * c.shotSpeed);
      A.st[i] = CH.APPROACH; A.stT[i] = c.fireEvery * rand(0.85, 1.15);
    }
  }

  /* 이동 + 밀어내기 + 플레이어 접촉. dt는 감속이 반영된 시간 */
  function update(dt, px, py, onTouch) {
    for (let i = 0; i < A.n; i++) {
      if (A.dead[i]) continue;
      A.ph[i] += dt;
      if (A.flash[i] > 0) A.flash[i] -= dt;
      if (A.guardCd[i] > 0) A.guardCd[i] -= dt;
      if (A.dmgT[i] > 0) A.dmgT[i] -= dt;
      // 밀려남
      A.x[i] += A.vx[i] * dt; A.y[i] += A.vy[i] * dt;
      const k = Math.pow(0.85, dt * 60); A.vx[i] *= k; A.vy[i] *= k;
      if (A.bind[i] > 0) A.bind[i] -= dt;
      if (A.freeze[i] > 0) A.freeze[i] -= dt;
      if (held(i)) continue;
      if (A.shock[i] > 0) { A.shock[i] -= dt; continue; }   // 감전: 잠깐 멈칫
      const dx = px - A.x[i], dy = py - A.y[i], d = Math.hypot(dx, dy) || 1;
      const ty = A.type[i];
      if (ty === ETYPE.CHARGER) moveCharger(i, dx, dy, d, dt);
      else if (ty === ETYPE.SPITTER) moveSpitter(i, dx, dy, d, dt);
      else moveChaser(i, dx, dy, d, dt);
      if (d < A.r[i] + CFG.player.radius) onTouch(i);
    }
    // 서로 겹치지 않게 살짝 밀어냄
    buildGrid();
    for (let i = 0; i < A.n; i++) {
      const cx = clamp((A.x[i] / CELL) | 0, 0, gw - 1), cy = clamp((A.y[i] / CELL) | 0, 0, gh - 1);
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const gx = cx + ox, gy = cy + oy;
        if (gx < 0 || gy < 0 || gx >= gw || gy >= gh) continue;
        const c = gy * gw + gx;
        for (let s = cellStart[c]; s < cellStart[c + 1]; s++) {
          const j = cellItems[s];
          if (j <= i) continue;
          const dx = A.x[j] - A.x[i], dy = A.y[j] - A.y[i], rr = A.r[i] + A.r[j] - 1;
          const d2 = dx * dx + dy * dy;
          if (d2 >= rr * rr || d2 === 0) continue;
          const d = Math.sqrt(d2), push = (rr - d) * 0.5;
          const wi = A.r[j] / (A.r[i] + A.r[j]), wj = 1 - wi;           // 큰 요괴는 덜 밀림
          const nx = dx / d, ny = dy / d;
          A.x[i] -= nx * push * wi; A.y[i] -= ny * push * wi;
          A.x[j] += nx * push * wj; A.y[j] += ny * push * wj;
        }
      }
    }
    const {w, h} = CFG.world;
    for (let i = 0; i < A.n; i++) { A.x[i] = clamp(A.x[i], 8, w - 8); A.y[i] = clamp(A.y[i], 8, h - 8); }
  }

  function draw(g, cx, cy, t) {
    // 그림자 먼저
    g.fillStyle = 'rgba(28,26,36,0.35)';
    for (let i = 0; i < A.n; i++) {
      const sx = A.x[i] - cx, sy = A.y[i] - cy, r = A.r[i];
      if (sx < -40 || sy < -40 || sx > W + 40 || sy > H + 40) continue;     // 화면 밖은 그리지 않음
      g.fillRect(Math.round(sx - r * 0.8), Math.round(sy + r - 1), Math.round(r * 1.6), 2);
    }
    // 돌진 요괴의 경고: 웅크린 동안 달려들 방향에 붉은 점선
    const cc = CFG.enemy.charger, len = cc.dashSpeed * cc.dashTime;
    for (let i = 0; i < A.n; i++) {
      if (A.type[i] !== ETYPE.CHARGER || A.st[i] !== CH.WINDUP || held(i)) continue;
      const sx = A.x[i] - cx, sy = A.y[i] - cy;
      if (sx < -160 || sy < -160 || sx > W + 160 || sy > H + 160) continue;
      if (((t * 14) | 0) % 2) continue;
      g.fillStyle = PAL.red;
      for (let s = 10; s < len; s += 6) g.fillRect(Math.round(sx + A.dirX[i] * s), Math.round(sy + 4 + A.dirY[i] * s), 2, 2);
    }
    for (const type of DRAW_ORDER) {
      const name = ETYPE_NAME[type], spec = SPRITE_SPECS[name];
      for (let i = 0; i < A.n; i++) {
        if (A.type[i] !== type) continue;
        const sx = A.x[i] - cx, sy = A.y[i] - cy;
        if (sx < -40 || sy < -40 || sx > W + 40 || sy > H + 40) continue;
        let anim = 'move', bob = 0, jitter = 0;
        if (type === ETYPE.JABGWI) bob = Math.round(Math.sin(A.ph[i] * 4) * 1);
        else if (type === ETYPE.SWARM) bob = Math.round(Math.sin(A.ph[i] * 9) * 1);
        else if (type === ETYPE.CHARGER) {
          if (A.st[i] === CH.WINDUP && !held(i)) { anim = 'windup'; jitter = ((t * 30) | 0) % 2 ? 1 : -1; }
          else if (A.st[i] === CH.DASH && !held(i)) anim = 'dash';
        } else if (type === ETYPE.SPITTER && A.st[i] === CH.WINDUP && !held(i)) anim = 'spit';
        const variant = A.flash[i] > 0 ? 'flash' : A.shock[i] > 0 && ((t * 24) | 0) % 2 ? 'shock' : A.bind[i] > 0 ? 'bind' : A.freeze[i] > 0 ? 'freeze' : null;
        const holdT = Math.max(A.bind[i], A.freeze[i]);
        if (holdT > 0 && holdT < 0.6 && ((t * 30) | 0) % 2) jitter = 1;   // 풀려나기 직전 떨림
        if (A.shock[i] > 0) jitter = ((t * 40) | 0) % 2 ? 1 : -1;
        const faceLeft = type === ETYPE.CHARGER && A.st[i] === CH.DASH ? A.dirX[i] < 0 : A.x[i] > Game.player.x;
        drawSprite(g, name, anim, A.ph[i], sx + jitter, sy + spec.h / 2 + bob, faceLeft, variant);
        if (A.bind[i] > 0) g.drawImage(ICON.bind, Math.round(sx - 2), Math.round(sy - spec.h / 2 - 3 + bob));
        else if (A.freeze[i] > 0) g.drawImage(ICON.rope, Math.round(sx - 3), Math.round(sy - spec.h / 2 - 3 + bob));
        // 체력이 많은 요괴는 체력 막대
        if ((type === ETYPE.GIANT || type === ETYPE.CHARGER || type === ETYPE.SPITTER) && A.hp[i] < A.maxHp[i]) {
          const bw = type === ETYPE.GIANT ? 20 : 12, f = A.hp[i] / A.maxHp[i];
          pxRect(g, sx - bw / 2 - 1, sy - spec.h / 2 - 5, bw + 2, 3, PAL.ink);
          pxRect(g, sx - bw / 2, sy - spec.h / 2 - 4, Math.max(1, bw * f), 1, PAL.red3);
        }
      }
    }
  }

  return Object.assign(A, {spawn, compact, clear, count, update, draw, buildGrid, held, interrupt, cfgOf});
})();
