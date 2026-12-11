"use strict";
/* =========================================================================
   enemies.js — 요괴
   1막: 잡귀, 거대 요괴 / 2막: 떼거리 요괴, 돌진 요괴, 먹물 요괴
   성능을 위해 객체 대신 Float32Array 배열에 저장하고,
   공간 분할 격자로 가까운 요괴끼리만 밀어내기 검사를 한다.
   ========================================================================= */
const ETYPE = {JABGWI: 0, GIANT: 1, SWARM: 2, CHARGER: 3, SPITTER: 4, GOBLIN: 5, SHELL: 6, CHUNK: 7};
const ETYPE_NAME = ['jabgwi', 'giant', 'swarm', 'charger', 'spitter', 'goblin', 'shell', 'chunk'];
const DRAW_ORDER = [ETYPE.SWARM, ETYPE.JABGWI, ETYPE.GOBLIN, ETYPE.SPITTER, ETYPE.SHELL, ETYPE.CHARGER, ETYPE.CHUNK, ETYPE.GIANT];   // 작은 것부터 (큰 것이 위)
const BOSS_TAG = 60000;     // 묵귀의 먹 덩어리 표시 (돌발 사건 번호와 겹치지 않게)
// 정예 특성
const AFFIX = {NONE: 0, SHIELD: 1, SPLIT: 2, HASTE: 3};
const AFFIX_INFO = [null,
  {name: '방패', color: '#9fd0ff', tip: '금줄로 세우면 방패가 풀린다'},
  {name: '분열', color: '#b48ce8', tip: '베면 갈라진다 · 봉인진으로 잡으면 그대로 쓰러진다'},
  {name: '질주', color: '#ff6a5a', tip: '빠르다 · 금줄로 세워라'}];
// 움직임 방식: 쫓아옴 / 정해진 방향으로 행진(요괴 행렬) / 달아남(보물 도깨비)
const MODE = {CHASE: 0, MARCH: 1, FLEE: 2};

// 돌진 요괴 / 먹물 요괴의 상태
const CH = {APPROACH: 0, WINDUP: 1, DASH: 2, RECOVER: 3};

const EN = (() => {
  const cap = CFG.enemy.max;
  const F = () => new Float32Array(cap);
  const A = {
    n: 0, cap,
    x: F(), y: F(), vx: F(), vy: F(), hp: F(), maxHp: F(), r: F(), sp: F(),
    flash: F(), bind: F(), freeze: F(), shock: F(), guardCd: F(), burnCd: F(), ph: F(), dmgT: F(),   // burnCd: 바닥 자국 피해 묶음 시간
    stT: F(), dirX: F(), dirY: F(), life: F(), sc: F(),   // sc: 그림 크기 배율 (보통 1, 촬영 모드에서 키움)
    type: new Uint8Array(cap), dead: new Uint8Array(cap), st: new Uint8Array(cap),
    elite: new Uint8Array(cap), mode: new Uint8Array(cap), tag: new Uint16Array(cap),   // tag: 돌발 사건 번호 (0 = 없음)
    shell: new Uint8Array(cap), burnN: new Uint8Array(cap),   // burnN: 이번 묶음에 겹쳐 받은 자국 수 (최대 trail.maxStack)                    // 1 = 껍질 있음 (갑각 요괴, 먹 덩어리): 폭발로만 깨짐
  };
  const ARR = ['x', 'y', 'vx', 'vy', 'hp', 'maxHp', 'r', 'sp', 'flash', 'bind', 'freeze', 'shock', 'guardCd', 'burnCd', 'ph', 'dmgT',
    'stT', 'dirX', 'dirY', 'life', 'sc', 'type', 'dead', 'st', 'elite', 'mode', 'tag', 'shell', 'burnN'];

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
    const D = diffCfg();
    const hp = Math.max(1, Math.floor((c.hp + (c.hpPerMin || 0) * min) * D.enemyHp));   // 난이도: 요괴 체력
    A.x[i] = x; A.y[i] = y; A.vx[i] = 0; A.vy[i] = 0;
    A.hp[i] = A.maxHp[i] = hp;
    A.r[i] = c.r;
    A.sp[i] = (c.speed + (c.speedPerMin || 0) * min) * rand(0.85, 1.15)
      * (type === ETYPE.JABGWI || type === ETYPE.SWARM || type === ETYPE.CHARGER || type === ETYPE.SPITTER ? D.smallSpeed : 1);   // 난이도: 작은 요괴 속도
    A.flash[i] = 0; A.bind[i] = 0; A.freeze[i] = 0; A.shock[i] = 0; A.guardCd[i] = 0; A.burnCd[i] = 0; A.burnN[i] = 0; A.ph[i] = Math.random() * 10; A.dmgT[i] = 0;
    A.st[i] = CH.APPROACH; A.dirX[i] = 0; A.dirY[i] = 0;
    A.stT[i] = type === ETYPE.SPITTER ? rand(1, c.fireEvery) : rand(0.5, 1.5);
    A.type[i] = type; A.dead[i] = 0;
    A.elite[i] = 0; A.mode[i] = MODE.CHASE; A.tag[i] = 0; A.life[i] = 0; A.sc[i] = 1;
    A.shell[i] = type === ETYPE.SHELL || type === ETYPE.CHUNK ? 1 : 0;
    return i;
  }
  // 정예로 만들기: 체력 ↑, 특성
  function makeElite(i, affix) {
    const E = CFG.elite;
    A.elite[i] = affix;
    A.hp[i] = A.maxHp[i] = Math.round(A.maxHp[i] * E.hpMul);
    if (affix === AFFIX.HASTE) A.sp[i] *= E.hasteMul;
  }
  // 보상 없이 사라짐 (행렬이 맵 밖으로, 도깨비가 달아남)
  function vanish(i) {
    if (A.dead[i]) return;
    A.dead[i] = 1;
    FX.burst(A.x[i], A.y[i], 8, [PAL.ink3, PAL.inkWash], 40, 0.4);
    if (A.tag[i]) Events.onGone(A.tag[i], i, false);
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
  function update(dt, px, py, onTouch, prx = CFG.player.radius, pry = CFG.player.radius) {
    // 주인공 범위(타원)와 요괴 원이 겹쳤나
    const touching = (i, dx, dy) => { const ex = dx / (A.r[i] + prx), ey = dy / (A.r[i] + pry); return ex * ex + ey * ey < 1; };
    for (let i = 0; i < A.n; i++) {
      if (A.dead[i]) continue;
      A.ph[i] += dt;
      if (A.flash[i] > 0) A.flash[i] -= dt;
      if (A.guardCd[i] > 0) A.guardCd[i] -= dt;
      if (A.burnCd[i] > 0) A.burnCd[i] -= dt;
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
      if (A.mode[i] === MODE.MARCH) {                  // 행렬: 정해진 방향으로 곧장, 맵 밖으로 나가면 사라짐
        A.x[i] += A.dirX[i] * A.sp[i] * dt; A.y[i] += A.dirY[i] * A.sp[i] * dt;
        if ((A.life[i] -= dt) <= 0) vanish(i);
        else if (touching(i, dx, dy)) onTouch(i);
        continue;
      }
      if (A.mode[i] === MODE.FLEE) {                   // 도깨비: 주인공 반대쪽으로 지그재그로 달아남
        const wob = Math.sin(A.ph[i] * 3) * 0.7, ax = -dx / d - dy / d * wob, ay = -dy / d + dx / d * wob, L = Math.hypot(ax, ay) || 1;
        // 화면 밖으로는 못 나감 (쫓아갈 수 있게): 화면 가장자리에 붙으면 가장자리를 따라 미끄러짐
        const c = Game.cam, m = 28, x0 = Math.max(m, c.x + m), x1 = Math.min(CFG.world.w - m, c.x + W - m);
        const y0 = Math.max(m, c.y + m + 20), y1 = Math.min(CFG.world.h - m, c.y + H - m);
        let mx = ax / L, my = ay / L;
        if ((A.x[i] < x0 && mx < 0) || (A.x[i] > x1 && mx > 0)) mx = 0;
        if ((A.y[i] < y0 && my < 0) || (A.y[i] > y1 && my > 0)) my = 0;
        if (!mx && !my) { mx = Math.sign(c.x + W / 2 - A.x[i]) * 0.3; my = Math.sign(dy) * -1 || 1; }    // 구석에 몰리면 옆으로 빠져나감
        A.x[i] = clamp(A.x[i], x0 - 4, x1 + 4); A.y[i] = clamp(A.y[i], y0 - 4, y1 + 4);
        const sp = A.sp[i] * (d < 120 ? 1 : 0.55);
        A.x[i] += mx * sp * dt; A.y[i] += my * sp * dt;
        if (Math.random() < 0.3) FX.particle(A.x[i], A.y[i] + 4, 0, -10, 0.3, PAL.gold);
        if ((A.life[i] -= dt) <= 0) { FX.text(A.x[i], A.y[i] - 14, '달아났다…', PAL.gold, 'small', 1.0, -16); vanish(i); }
        continue;
      }
      if (A.elite[i] === AFFIX.HASTE && Math.random() < 0.4) FX.particle(A.x[i] + rand(-4, 4), A.y[i] + rand(-4, 4), 0, 0, 0.25, AFFIX_INFO[AFFIX.HASTE].color);
      if (ty === ETYPE.CHARGER) moveCharger(i, dx, dy, d, dt);
      else if (ty === ETYPE.SPITTER) moveSpitter(i, dx, dy, d, dt);
      else moveChaser(i, dx, dy, d, dt);
      if (touching(i, dx, dy)) onTouch(i);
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
    for (let i = 0; i < A.n; i++) if (A.mode[i] !== MODE.MARCH) { A.x[i] = clamp(A.x[i], 8, w - 8); A.y[i] = clamp(A.y[i], 8, h - 8); }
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
        else if ((type === ETYPE.SHELL || type === ETYPE.CHUNK) && !A.shell[i]) anim = 'broken';
        const variant = A.flash[i] > 0 ? 'flash' : A.shock[i] > 0 && ((t * 24) | 0) % 2 ? 'shock' : A.bind[i] > 0 ? 'bind' : A.freeze[i] > 0 ? 'freeze' : null;
        const holdT = Math.max(A.bind[i], A.freeze[i]);
        if (holdT > 0 && holdT < 0.6 && ((t * 30) | 0) % 2) jitter = 1;   // 풀려나기 직전 떨림
        if (A.shock[i] > 0) jitter = ((t * 40) | 0) % 2 ? 1 : -1;
        const faceLeft = type === ETYPE.CHARGER && A.st[i] === CH.DASH ? A.dirX[i] < 0 : A.mode[i] === MODE.FLEE ? A.x[i] < Game.player.x
          : A.mode[i] === MODE.MARCH ? A.dirX[i] < 0 : A.x[i] > Game.player.x;
        if (A.elite[i]) drawEliteAura(g, i, sx, sy, spec, t);
        if (type === ETYPE.GOBLIN) {                   // 보물 도깨비: 금빛 고리 + 이름표 (작아서 놓치지 않게)
          pxCircle(g, sx, sy + 2, 10 + (((t * 6) | 0) % 2), PAL.gold);
          drawText(g, '보물', sx, Math.round(sy - spec.h / 2 - 15), 'small', PAL.gold, 'center', PAL.ink);
        }
        if (A.sc[i] !== 1) {                         // 크기 배율: 가운데를 기준으로 키워 그림
          g.save(); g.translate(Math.round(sx), Math.round(sy)); g.scale(A.sc[i], A.sc[i]);
          drawSprite(g, name, anim, A.ph[i], jitter, spec.h / 2 + bob, faceLeft, variant);
          g.restore();
        } else drawSprite(g, name, anim, A.ph[i], sx + jitter, sy + spec.h / 2 + bob, faceLeft, variant);
        if (A.bind[i] > 0) g.drawImage(ICON.bind, Math.round(sx - 2), Math.round(sy - spec.h / 2 - 3 + bob));
        else if (A.freeze[i] > 0) g.drawImage(ICON.rope, Math.round(sx - 3), Math.round(sy - spec.h / 2 - 3 + bob));
        if (A.elite[i]) drawEliteTag(g, i, sx, sy, spec, t);
        // 체력이 많은 요괴는 체력 막대
        if ((type === ETYPE.GIANT || type === ETYPE.CHARGER || type === ETYPE.SPITTER || type === ETYPE.GOBLIN || type >= ETYPE.SHELL || A.elite[i]) && A.hp[i] < A.maxHp[i]) {
          const bw = type === ETYPE.GIANT || type === ETYPE.CHUNK ? Math.max(20, Math.round(spec.w * 0.45)) : 12, f = A.hp[i] / A.maxHp[i];
          pxRect(g, sx - bw / 2 - 1, sy - spec.h / 2 - 5, bw + 2, 3, PAL.ink);
          pxRect(g, sx - bw / 2, sy - spec.h / 2 - 4, Math.max(1, bw * f), 1, PAL.red3);
        }
      }
    }
  }

  // 정예: 발밑에 특성 색으로 맥박치는 고리 + 방패 요괴는 몸을 감싸는 방패 고리
  function drawEliteAura(g, i, sx, sy, spec, t) {
    const info = AFFIX_INFO[A.elite[i]], r = Math.round(spec.w * 0.55 + Math.sin(t * 6 + i) * 1.5);
    g.fillStyle = info.color;
    for (let k = 0; k < 24; k++) {
      if ((k + ((t * 10) | 0)) % 3 === 0) continue;
      const a = k / 24 * TAU;
      g.fillRect(Math.round(sx + Math.cos(a) * r), Math.round(sy + spec.h / 2 - 1 + Math.sin(a) * r * 0.35), 2, 1);
    }
  }
  function drawEliteTag(g, i, sx, sy, spec, t) {
    const info = AFFIX_INFO[A.elite[i]];
    if (A.elite[i] === AFFIX.SHIELD && A.freeze[i] <= 0) {       // 방패: 몸 둘레를 도는 육각 점선
      g.fillStyle = info.color;
      const R = spec.w * 0.62;
      for (let k = 0; k < 18; k++) {
        if (k % 3 === 2) continue;
        const a = k / 18 * TAU + t * 1.5;
        g.fillRect(Math.round(sx + Math.cos(a) * R), Math.round(sy + Math.sin(a) * R * 0.85), 2, 2);
      }
    }
    drawText(g, info.name, sx, Math.round(sy - spec.h / 2 - 16), 'small', info.color, 'center', PAL.ink);
  }
  function countTag(tag) { let k = 0; for (let i = 0; i < A.n; i++) if (A.tag[i] === tag && !A.dead[i]) k++; return k; }
  function countElite() { let k = 0; for (let i = 0; i < A.n; i++) if (A.elite[i] && !A.dead[i]) k++; return k; }

  return Object.assign(A, {spawn, compact, clear, count, countTag, countElite, update, draw, buildGrid, held, interrupt, cfgOf, makeElite, vanish});
})();
