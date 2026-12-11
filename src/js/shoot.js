"use strict";
/* =========================================================================
   shoot.js — 광고 영상 촬영 모드 (개발자 모드에서만)
   C: 촬영 모드 켜고 끄기. 켜면 무적 + 개발자 표시 숨김 + 평소의 요괴·사건·레벨업 화면이 멈춤.
   0: 화면의 요괴·효과를 지우고 처음 상태로.  1~8: 장면 연출 (부적은 사람이 그리듯 자동으로 그려짐)
     1 잡귀 떼 포위 · 2 큰 봉인진으로 한꺼번에 봉인 · 3 거대 요괴 둘을 일필로 베기 · 4 떼거리를 뇌부로
     5 갑각 요괴를 폭부로 · 6 돌탈 수문장을 금줄로 묶고 일필 · 7 모든 능력·진화로 쓸어버리기 · 8 묵귀 핵 봉인
   ========================================================================= */
const Shoot = (() => {
  let on = false, queue = [], auto = null, saved = null, valley = false;

  // ---- 켜고 끄기
  function toggle() { if (on) disable(); else enable(); }
  function enable() {
    const G = Game;
    saved = {abil: Object.assign({}, G.abil), evo: Object.assign({}, G.evo), util: Object.assign({}, G.util), god: G.god, hideDev: G.hideDev,
      hp: G.player.hp, maxHp: G.player.maxHp};
    on = true; G.god = true; G.hideDev = true;
    reset();
  }
  function disable() {
    const G = Game;
    on = false; queue = []; stopAuto();
    if (saved) {
      Object.assign(G, {abil: saved.abil, evo: saved.evo, util: saved.util, god: saved.god, hideDev: saved.hideDev});
      Object.assign(G.player, {hp: saved.hp, maxHp: saved.maxHp});
    }
    if (valley) { valley = false; Background.build(G.act); }
    G.resetAct();                                       // 평소 막으로 (시간·등장표 처음부터)
    UI.cursorMsg('촬영 모드 끔', PAL.gold);
  }

  // ---- 0: 처음 상태 (요괴·효과 지우기, 능력은 켰을 때 그대로, 부적 다섯 가지 모두 사용)
  function reset() {
    const G = Game;
    queue = []; stopAuto(); fx = [];
    G.resetAct();
    if (saved) { G.abil = Object.assign({}, saved.abil); G.evo = Object.assign({}, saved.evo); }
    if (valley) { valley = false; Background.build(G.act); }
    G.unlocked = ['slash', 'rope', 'seal', 'thunder', 'bomb'];
    G.banner = null; G.player.hp = G.player.maxHp; G.ink = G.inkMax();
  }

  // ---- 시간표: after(초, 할 일). 실제 시간으로 셈 (그리는 동안 느려지는 것과 상관없이)
  let clock = 0;
  function after(sec, fn) { queue.push({at: clock + sec, fn}); }
  // cond가 참이 될 때까지 0.05초마다 확인 (limit초 지나면 그냥 진행)
  function when(cond, fn, limit = 10) {
    const end = clock + limit;
    const check = () => { if (cond() || clock >= end) fn(); else after(0.05, check); };
    check();
  }

  // ---- 자동으로 그리기: 월드 좌표 점들을 dur초 동안 사람이 그리듯 (처음·끝은 천천히)
  function draw(pts, dur, then) {
    const G = Game;
    if (G.stroke) G.cancelStroke();
    if (G.ink < G.inkMax() * 0.6) G.ink = G.inkMax();
    const p0 = pts[0], cx = Math.round(G.cam.x), cy = Math.round(G.cam.y);
    G.startStroke({x: p0.x - cx, y: p0.y - cy});
    if (!G.stroke) return;
    auto = {pts, dur, t: 0, idx: 1, camX: G.stroke.camX, camY: G.stroke.camY, then};
  }
  function stopAuto() { if (auto) { auto = null; if (Game.stroke) Game.cancelStroke(); } }
  function stepAuto(dt) {
    const G = Game;
    if (!auto) return;
    if (!G.stroke) { auto = null; return; }           // 다른 이유로 끊김
    auto.t += dt;
    G.ink = G.inkMax();                                // 자동으로 그리는 동안 먹물이 모자라 끊기지 않게
    const f = Math.min(1, auto.t / auto.dur), e = f * f * (3 - 2 * f);   // 부드럽게 빨라졌다 느려짐
    const n = auto.pts.length, target = Math.max(auto.idx, Math.min(n, Math.ceil(e * n)));
    if (target > auto.idx) {
      const list = auto.pts.slice(auto.idx, target).map(p => ({x: p.x - auto.camX, y: p.y - auto.camY}));
      G.extendStroke(list);
      Object.assign(Input.mouse, list[list.length - 1], {inside: true});   // 붓 커서도 따라감
      auto.idx = target;
    }
    if (f >= 1) {
      const then = auto.then; auto = null;
      G.finishStroke();
      if (then) then();
    }
  }

  // ---- 모양 (월드 좌표, 손떨림 조금)
  const wob = () => rand(-1.2, 1.2);
  function circlePts(c, rx, ry, turns = 1.06) {
    const a0 = rand(0, TAU), pts = [];
    for (let k = 0; k <= 80; k++) { const a = a0 + k / 80 * TAU * turns; pts.push({x: c.x + Math.cos(a) * rx + wob(), y: c.y + Math.sin(a) * ry + wob()}); }
    return pts;
  }
  function linePts(a, b, n = 24) { const pts = []; for (let k = 0; k <= n; k++) pts.push({x: a.x + (b.x - a.x) * k / n + wob(), y: a.y + (b.y - a.y) * k / n + wob()}); return pts; }
  function polyPts(vs, per = 12) {
    const pts = [];
    for (let k = 0; k < vs.length; k++) { const a = vs[k], b = vs[(k + 1) % vs.length]; for (let i = 0; i < per; i++) pts.push({x: a.x + (b.x - a.x) * i / per + wob(), y: a.y + (b.y - a.y) * i / per + wob()}); }
    pts.push({x: vs[0].x + 2, y: vs[0].y + 1});
    return pts;
  }
  function zigzagPts(c, w, amp, peaks = 5) {
    const vs = []; for (let k = 0; k <= peaks * 2; k++) vs.push({x: c.x - w / 2 + w * k / (peaks * 2), y: c.y + (k % 2 ? -amp : amp)});
    const pts = []; for (let k = 1; k < vs.length; k++) for (let i = 0; i < 6; i++) pts.push({x: vs[k - 1].x + (vs[k].x - vs[k - 1].x) * i / 6 + wob(), y: vs[k - 1].y + (vs[k].y - vs[k - 1].y) * i / 6 + wob()});
    pts.push(vs[vs.length - 1]);
    return pts;
  }
  const P = () => Game.player;
  const body = () => ({x: P().x, y: P().y - 8});
  function centroid(type) {
    let x = 0, y = 0, n = 0;
    for (let i = 0; i < EN.n; i++) if (!EN.dead[i] && (type == null || EN.type[i] === type)) { x += EN.x[i]; y += EN.y[i]; n++; }
    return n ? {x: x / n, y: y / n, n} : null;
  }

  // ---- 1번: 화면 밖 사방에서 여러 무리가 시간차로 몰려옴 (잡귀 위주 + 거대 요괴 몇)
  const ARRIVE = 4.0;          // 1번: 시작부터 모든 무리가 주인공 곁에 닿기까지 (초)
  const STAGGER = 0.12;        //      무리가 차례로 나타나는 간격
  const MIN_R = 50;            // 요괴가 들어오지 못하는 주인공 둘레 (게임 화면 픽셀)
  function horde(total = 100, groups = 10) {
    const c = P(), a0 = rand(0, TAU), per = Math.round(total / groups);
    for (let g = 0; g < groups; g++) {
      after(g * STAGGER, () => {
        const a = a0 + g / groups * TAU + rand(-0.18, 0.18);
        const gx = c.x + Math.cos(a) * rand(350, 400), gy = c.y + Math.sin(a) * rand(225, 255);   // 화면 바로 바깥
        for (let k = 0; k < per; k++) {
          const giant = g % 3 === 1 && k === 0;                            // 무리 몇 개에 거대 요괴 하나씩
          const r = Math.sqrt(Math.random()) * (giant ? 10 : 26), b = Math.random() * TAU;
          const i = Game.spawnEnemy(giant ? ETYPE.GIANT : ETYPE.JABGWI, gx + Math.cos(b) * r, gy + Math.sin(b) * r);
          if (i < 0) continue;
          // 광고용: 어느 방향에서 오든 거의 같은 때에 도착하게 거리에 맞춘 속도 (멈추지 않고 계속 조여 옴)
          const d = Math.hypot(EN.x[i] - c.x, EN.y[i] - c.y);
          EN.sp[i] = d / (ARRIVE - g * STAGGER) * rand(0.96, 1.04);       // 늦게 나온 무리는 그만큼 빠르게 → 사방에서 한꺼번에 조여 옴
          if (giant) EN.hp[i] = EN.maxHp[i] = 8;                           // 봉인진 한 번에 봉인되게
        }
      });
    }
  }
  // 가장 가까운 요괴까지 거리 (주인공 몸 가운데에서)
  function nearest() {
    const c = body(); let best = Infinity;
    for (let i = 0; i < EN.n; i++) if (!EN.dead[i]) best = Math.min(best, Math.hypot(EN.x[i] - c.x, EN.y[i] - c.y));
    return best;
  }
  // 요괴 무리 전체를 넉넉히 감싸는 타원 (가로로 조금 길게, 화면 안쪽으로)
  function enclose() {
    const c = body(), q = 1.3; let E = 0;
    for (let i = 0; i < EN.n; i++) if (!EN.dead[i]) E = Math.max(E, Math.hypot((EN.x[i] - c.x) / q, EN.y[i] - c.y) + EN.r[i]);
    const ry = clamp(E + 30, 80, 168);
    return {rx: Math.min(ry * q, 300), ry, c};
  }
  // 요괴가 주인공 둘레 MIN_R 안으로 못 들어오게 밀어냄 (그 거리에서 서로 밀치며 꿈틀거림)
  function keepOut() {
    const c = body();
    for (let i = 0; i < EN.n; i++) {
      if (EN.dead[i]) continue;
      const m = MIN_R + Math.max(0, EN.r[i] - 6), dx = EN.x[i] - c.x, dy = EN.y[i] - c.y, d = Math.hypot(dx, dy);
      if (d < m) { const k = d > 0.01 ? m / d : 1; EN.x[i] = c.x + (d > 0.01 ? dx * k : m); EN.y[i] = c.y + (d > 0.01 ? dy * k : 0); }
    }
  }
  // 원이 닫히는 순간: 크게 흔들림 + 짧은 흰 번쩍임 + 바깥으로 퍼지는 충격파 고리 + 먹 파편
  function sealImpact(e) {
    FX.shake(18); FX.flash(0.55, PAL.white);
    for (let k = 0; k < 3; k++) fx.push({kind: 'shock', t: -k * 0.08, life: 0.6, x: e.c.x, y: e.c.y, rx: e.rx, ry: e.ry});
    for (let k = 0; k < 90; k++) {
      const a = k / 90 * TAU, x = e.c.x + Math.cos(a) * e.rx, y = e.c.y + Math.sin(a) * e.ry, sp = rand(80, 220);
      FX.particle(x, y, Math.cos(a) * sp, Math.sin(a) * sp * 0.8, rand(0.4, 0.9), pick([PAL.ink, PAL.ink2, PAL.inkWash, PAL.red2]), pick([1, 2, 2, 3]), 60);
    }
    for (let k = 0; k < 4; k++) FX.burst(e.c.x, e.c.y, 30, [PAL.red3, PAL.white, PAL.ink], 160 + k * 60, 0.7, 2);
    Sfx.bossDie();
  }
  // 촬영 모드 전용 효과 (충격파 고리)
  let fx = [];
  function drawFx(g, cx, cy) {
    for (const e of fx) {
      if (e.t < 0) continue;
      const f = e.t / e.life, k = 1 + f * 0.9, a = 1 - f;
      g.globalAlpha = Math.max(0, a);
      for (let w = 0; w < 3; w++) {
        const rx = e.rx * k + w, ry = e.ry * k + w;
        g.fillStyle = w === 1 ? PAL.white : PAL.soul;
        const n = Math.round(rx * 0.9);
        for (let q = 0; q < n; q++) { const t = q / n * TAU; g.fillRect(Math.round(e.x + Math.cos(t) * rx - cx), Math.round(e.y + Math.sin(t) * ry - cy), 2, 2); }
      }
      g.globalAlpha = 1;
    }
  }
  function stepFx(dt) { for (const e of fx) e.t += dt; fx = fx.filter(e => e.t < e.life); }
  // 그리는 동안 감속·어두워짐: 촬영 모드에서 자동으로 그릴 때는 더 확실하게
  const slowMul = () => 0.04, darkness = () => 0.5;   // 거의 멈춘 것처럼

  // ---- 요괴 부르기
  function ring(n = 40, R = 150) {
    const c = P();
    for (let k = 0; k < n; k++) { const a = k / n * TAU + rand(-0.05, 0.05), r = R * rand(0.95, 1.1); Game.spawnEnemy(ETYPE.JABGWI, c.x + Math.cos(a) * r * 1.25, c.y + Math.sin(a) * r * 0.85); }
  }
  function cluster(type, n, cx, cy, spread, hp) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * spread;
      const i = Game.spawnEnemy(type, cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8);
      if (i >= 0 && hp) EN.hp[i] = EN.maxHp[i] = hp;
    }
  }

  // ---- 장면
  const SCENES = {
    1() { horde(); },
    2() {
      // 포위가 없으면 먼저 부르고, 요괴가 충분히 가까이 모이면 그 무리를 감싸는 큰 봉인진을 그림
      if (!centroid() || centroid().n < 30) horde();
      when(() => nearest() <= 72, () => {
        const e = enclose();
        draw(circlePts(body(), e.rx, e.ry, 1.05), 2.1, () => sealImpact(e));
      }, 14);
    },
    3() {
      const c = P(), g1 = Game.spawnEnemy(ETYPE.GIANT, c.x - 85, c.y - 55), g2 = Game.spawnEnemy(ETYPE.GIANT, c.x + 85, c.y + 35);
      for (const i of [g1, g2]) if (i >= 0) EN.hp[i] = EN.maxHp[i] = 6;     // 한 번에 베이게
      after(1.2, () => {
        if (EN.dead[g1] || EN.dead[g2]) return;
        const a = {x: EN.x[g1], y: EN.y[g1] - 10}, b = {x: EN.x[g2], y: EN.y[g2] - 10}, dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
        draw(linePts({x: a.x - dx / L * 55, y: a.y - dy / L * 55}, {x: b.x + dx / L * 55, y: b.y + dy / L * 55}), 0.55);
      });
    },
    4() {
      const c = P(); cluster(ETYPE.SWARM, 18, c.x + 120, c.y - 10, 34);
      after(1.1, () => { const m = centroid(ETYPE.SWARM); if (m) draw(zigzagPts({x: m.x, y: m.y - 4}, 170, 26), 1.0); });
    },
    5() {
      const c = P(); cluster(ETYPE.SHELL, 8, c.x + 115, c.y, 28);
      after(1.2, () => {
        const m = centroid(ETYPE.SHELL); if (!m) return;
        const s = 72; draw(polyPts([{x: m.x, y: m.y - s}, {x: m.x + s * 0.92, y: m.y + s * 0.55}, {x: m.x - s * 0.92, y: m.y + s * 0.55}], 16), 1.4);
      });
    },
    6() {
      Boss.spawn(1, P().x, P().y, 3);                   // 이 장면에서는 쓰러지지 않게 넉넉한 체력
      // 돌진해 오는 도중에, 수문장이 갈 자리를 금줄로 감싸 돌진을 끊고 → 일필로 벰
      when(() => Boss.b && Boss.b.state === 'charge', () => {
        const B = Boss.b; if (!B) return;
        const h = Boss.hitbox(), c = {x: h.cx + B.dirX * 45, y: h.cy + B.dirY * 45}, r = Math.max(h.rx, h.ry) + 28;
        draw(polyPts([{x: c.x - r, y: c.y - r}, {x: c.x + r, y: c.y - r}, {x: c.x + r, y: c.y + r}, {x: c.x - r, y: c.y + r}], 12), 0.9, () => {
          after(0.35, () => { if (!Boss.b) return; const h2 = Boss.hitbox(); draw(linePts({x: h2.cx - 90, y: h2.cy - 70}, {x: h2.cx + 90, y: h2.cy + 60}), 0.5); });
        });
      }, 12);
    },
    7() {
      const G = Game;
      for (const a of ABILITIES) G.abil[a.id] = isFinite(abilMax(a)) ? abilMax(a) : 5;
      for (const e of EVOLUTIONS) G.evo[e.id] = true;
      ring(50, 140); const c = P(); cluster(ETYPE.SWARM, 14, c.x - 150, c.y - 40, 30); cluster(ETYPE.SWARM, 14, c.x + 150, c.y + 40, 30);
      after(2.4, () => draw(circlePts(body(), 150, 110), 1.8, () => {
        after(0.8, () => { ring(40, 170); });
        after(2.2, () => draw(linePts({x: P().x - 170, y: P().y + 40}, {x: P().x + 170, y: P().y - 50}), 0.6));
      }));
    },
    8() {
      const G = Game;
      if (!valley) { valley = true; Background.build(3); }
      Boss.spawn(3, P().x, P().y);
      after(2.6, () => { Boss.debugCore(); seal(0); });
      function seal(k) {
        if (k >= 3) return;
        after(k ? 1.2 : 1.4, () => {
          if (!Boss.b || Boss.b.phase !== 3) return;
          draw(circlePts({x: Boss.b.x, y: Boss.b.y}, 64, 56), 1.6, () => seal(k + 1));
        });
      }
    },
  };
  function scene(n) {
    if (!on) return;
    if (n === 0) { reset(); return; }
    if (SCENES[n]) SCENES[n]();
  }

  // ---- 매 프레임 (게임 중일 때)
  function update(dt) {
    if (!on) return;
    clock += dt;
    for (const q of queue.slice()) if (clock >= q.at) { queue.splice(queue.indexOf(q), 1); q.fn(); }
    stepAuto(dt); stepFx(dt);
    Game.pendingLevels = 0;                             // 레벨업 화면이 촬영을 끊지 않게 (레벨 숫자는 오름)
    Game.player.hp = Game.player.maxHp;
  }

  return {toggle, scene, update, reset, drawFx, keepOut, slowMul, darkness, get on() { return on; }, get drawing() { return !!auto; }};
})();
