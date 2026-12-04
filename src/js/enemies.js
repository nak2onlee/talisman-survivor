"use strict";
/* =========================================================================
   enemies.js — 요괴 (잡귀, 거대 요괴)
   성능을 위해 객체 대신 Float32Array 배열에 저장하고,
   공간 분할 격자로 가까운 요괴끼리만 밀어내기 검사를 한다.
   ========================================================================= */
const ETYPE = {JABGWI: 0, GIANT: 1};
const ETYPE_NAME = ['jabgwi', 'giant'];

const EN = (() => {
  const cap = CFG.enemy.max;
  const F = () => new Float32Array(cap);
  const A = {
    n: 0, cap,
    x: F(), y: F(), vx: F(), vy: F(), hp: F(), maxHp: F(), r: F(), sp: F(),
    flash: F(), bind: F(), guardCd: F(), ph: F(), dmgT: F(),
    type: new Uint8Array(cap), dead: new Uint8Array(cap),
  };
  const ARR = ['x', 'y', 'vx', 'vy', 'hp', 'maxHp', 'r', 'sp', 'flash', 'bind', 'guardCd', 'ph', 'dmgT', 'type', 'dead'];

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

  function spawn(type, x, y, t) {
    if (A.n >= cap) return -1;
    const c = type === ETYPE.GIANT ? CFG.enemy.giant : CFG.enemy.jabgwi;
    const i = A.n++;
    const min = t / 60;
    const hp = Math.floor(c.hp + (c.hpPerMin || 0) * min);
    A.x[i] = x; A.y[i] = y; A.vx[i] = 0; A.vy[i] = 0;
    A.hp[i] = A.maxHp[i] = hp;
    A.r[i] = c.r;
    A.sp[i] = (c.speed + (c.speedPerMin || 0) * min) * rand(0.85, 1.15);
    A.flash[i] = 0; A.bind[i] = 0; A.guardCd[i] = 0; A.ph[i] = Math.random() * 10; A.dmgT[i] = 0;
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
      if (A.bind[i] > 0) { A.bind[i] -= dt; continue; }
      const dx = px - A.x[i], dy = py - A.y[i], d = Math.hypot(dx, dy) || 1;
      A.x[i] += dx / d * A.sp[i] * dt; A.y[i] += dy / d * A.sp[i] * dt;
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
    // 그림자 먼저, 그다음 잡귀, 거대 요괴 순서 (큰 것이 위)
    g.fillStyle = 'rgba(28,26,36,0.35)';
    for (let i = 0; i < A.n; i++) {
      const sx = A.x[i] - cx, sy = A.y[i] - cy, r = A.r[i];
      if (sx < -40 || sy < -40 || sx > W + 40 || sy > H + 40) continue;     // 화면 밖은 그리지 않음
      g.fillRect(Math.round(sx - r * 0.8), Math.round(sy + r - 1), Math.round(r * 1.6), 2);
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < A.n; i++) {
        if (A.type[i] !== pass) continue;
        const sx = A.x[i] - cx, sy = A.y[i] - cy;
        if (sx < -40 || sy < -40 || sx > W + 40 || sy > H + 40) continue;
        const spec = SPRITE_SPECS[ETYPE_NAME[pass]];
        const bob = pass === 0 ? Math.round(Math.sin(A.ph[i] * 4) * 1) : 0;
        const variant = A.flash[i] > 0 ? 'flash' : A.bind[i] > 0 ? 'bind' : null;
        const jitter = A.bind[i] > 0 && A.bind[i] < 0.6 && ((t * 30) | 0) % 2 ? 1 : 0;   // 풀려나기 직전 떨림
        drawSprite(g, ETYPE_NAME[pass], 'move', A.ph[i], sx + jitter, sy + spec.h / 2 + bob, A.x[i] > Game.player.x, variant);
        if (A.bind[i] > 0) g.drawImage(ICON.bind, Math.round(sx - 2), Math.round(sy - spec.h / 2 - 3 + bob));
        // 거대 요괴는 체력 막대
        if (pass === 1 && A.hp[i] < A.maxHp[i]) {
          const bw = 20, f = A.hp[i] / A.maxHp[i];
          pxRect(g, sx - bw / 2 - 1, sy - spec.h / 2 - 5, bw + 2, 3, PAL.ink);
          pxRect(g, sx - bw / 2, sy - spec.h / 2 - 4, Math.max(1, bw * f), 1, PAL.red3);
        }
      }
    }
  }

  return Object.assign(A, {spawn, compact, clear, update, draw, buildGrid});
})();
