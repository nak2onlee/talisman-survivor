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
    queue = []; stopAuto(); fx = []; holdT = 0; quietText = false; herdOn = false;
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
  // expect: 의도한 모양 (circle·square·triangle). 닫힌 도형이 다른 닫힌 도형으로 읽히면 이것으로 바로잡음
  function draw(pts, dur, then, expect) {
    const G = Game;
    if (G.stroke) G.cancelStroke();
    if (G.ink < G.inkMax() * 0.6) G.ink = G.inkMax();
    const p0 = pts[0], cx = Math.round(G.cam.x), cy = Math.round(G.cam.y);
    G.startStroke({x: p0.x - cx, y: p0.y - cy});
    if (!G.stroke) return;
    auto = {pts, dur, t: 0, idx: 1, camX: G.stroke.camX, camY: G.stroke.camY, then, expect};
  }
  let expectNow = null;
  // 자동 획의 인식 결과 바로잡기 (game.js의 그리는 중 미리보기와 finishStroke에서 부름): 원을 그렸는데 사각형(금줄)으로 읽히는 일이 없게
  function fixRec(res) {
    const want = auto ? auto.expect : expectNow;     // 그리는 중 미리보기에도 씀
    if (!on || !want || !res || res.type === want) return;
    if (res.closed && res.poly) res.type = want;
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
      const then = auto.then; expectNow = auto.expect || null; auto = null;
      G.finishStroke(); expectNow = null;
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
  // arrive: 모든 무리가 닿기까지 걸리는 시간, small: 작은 요괴만 (잡귀·떼거리 섞어서, 거대 요괴 없이)
  function horde(total = 100, groups = 10, arrive = ARRIVE, small = false) {
    const c = P(), a0 = rand(0, TAU), per = Math.round(total / groups);
    for (let g = 0; g < groups; g++) {
      after(g * STAGGER, () => {
        const a = a0 + g / groups * TAU + rand(-0.18, 0.18);
        const gx = c.x + Math.cos(a) * rand(350, 400), gy = c.y + Math.sin(a) * rand(225, 255);   // 화면 바로 바깥
        for (let k = 0; k < per; k++) {
          const giant = !small && g % 3 === 1 && k === 0;                  // 무리 몇 개에 거대 요괴 하나씩
          const r = Math.sqrt(Math.random()) * (giant ? 10 : 26), b = Math.random() * TAU;
          const type = giant ? ETYPE.GIANT : small && k % 2 ? ETYPE.SWARM : ETYPE.JABGWI;
          const i = Game.spawnEnemy(type, gx + Math.cos(b) * r, gy + Math.sin(b) * r);
          if (i < 0) continue;
          // 광고용: 어느 방향에서 오든 거의 같은 때에 도착하게 거리에 맞춘 속도 (멈추지 않고 계속 조여 옴)
          const d = Math.hypot(EN.x[i] - c.x, EN.y[i] - c.y);
          EN.sp[i] = d / (arrive - g * STAGGER) * rand(0.96, 1.04);       // 늦게 나온 무리는 그만큼 빠르게 → 사방에서 한꺼번에 조여 옴
          if (giant) EN.hp[i] = EN.maxHp[i] = 8;                           // 봉인진 한 번에 봉인되게
        }
      });
    }
  }
  // 7번: 작은 요괴가 화면 밖 사방에서 들어와 화면 곳곳의 자리에 멈춰 화면을 채움 (travel초 동안)
  // 자리에 닿는 시각을 EN.stT에 적어 두고, 그때 멈춤 (SHOOT_TAG2)
  const SHOOT_TAG2 = 59002;
  function fillScreen(n, travel) {
    const c = body(), cam = Game.cam;
    for (let k = 0; k < n; k++) {
      let tx, ty;
      do { tx = cam.x + rand(24, W - 24); ty = cam.y + rand(30, H - 20); } while (Math.hypot(tx - c.x, ty - c.y) < 70);   // 주인공 둘레는 비움
      const a = Math.atan2(ty - c.y, tx - c.x) + rand(-0.3, 0.3);          // 주인공에서 그 자리 쪽 방향의 화면 밖에서 출발
      const sx = c.x + Math.cos(a) * rand(360, 420), sy = c.y + Math.sin(a) * rand(230, 270);
      const i = Game.spawnEnemy(k % 2 ? ETYPE.SWARM : ETYPE.JABGWI, sx, sy);
      if (i < 0) continue;
      const dx = tx - sx, dy = ty - sy, d = Math.hypot(dx, dy) || 1, T = travel * rand(0.85, 1);
      EN.tag[i] = SHOOT_TAG2; EN.mode[i] = MODE.MARCH; EN.dirX[i] = dx / d; EN.dirY[i] = dy / d; EN.sp[i] = d / T; EN.life[i] = 60; EN.stT[i] = clock + T;
      herdOn = true;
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
      if (e.kind === 'cut') {                         // 굵은 흰 베기 섬광 + 양옆으로 번지는 잔상
        const f = e.t / e.life;
        g.globalAlpha = Math.max(0, 1 - f);
        g.drawImage(e.glow.cv, e.glow.x - cx, e.glow.y - cy);
        if (f < 0.5) g.drawImage(e.core.cv, e.core.x - cx, e.core.y - cy);
        for (const s of [-1, 1]) for (const k of [1, 2]) {           // 잔상: 선이 양옆으로 밀려나며 흐려짐
          const o = k * (2 + f * 10) * s;
          g.globalAlpha = Math.max(0, (1 - f) * (0.5 / k));
          g.drawImage(e.core.cv, Math.round(e.core.x - cx + e.n.x * o), Math.round(e.core.y - cy + e.n.y * o));
        }
        g.globalAlpha = 1;
        continue;
      }
      if (e.kind === 'half') {                        // 두 동강: 선 양쪽 조각이 서로 반대로 미끄러지며 사라짐
        const f = Math.max(0, e.t) / e.life, ease = 1 - (1 - f) * (1 - f), slide = ease * 34, w = e.img.width, h = e.img.height;
        g.globalAlpha = e.t < 0 ? 1 : Math.max(0, 1 - f * f);
        for (const s of [-1, 1]) {
          g.save();
          const x = e.x - cx, y = e.y - cy;
          g.beginPath();                                 // 선 한쪽 반평면으로 자름
          g.moveTo(x - e.u.x * 300, y - e.u.y * 300); g.lineTo(x + e.u.x * 300, y + e.u.y * 300);
          g.lineTo(x + e.u.x * 300 + e.n.x * s * 300, y + e.u.y * 300 + e.n.y * s * 300); g.lineTo(x - e.u.x * 300 + e.n.x * s * 300, y - e.u.y * 300 + e.n.y * s * 300);
          g.closePath(); g.clip();
          const ox = e.u.x * s * slide + e.n.x * s * ease * 6, oy = e.u.y * s * slide + e.n.y * s * ease * 6 + ease * ease * 10;
          g.drawImage(e.img, Math.round(x - w / 2 + ox), Math.round(y - h / 2 + oy));
          g.restore();
        }
        g.globalAlpha = 1;
        continue;
      }
      if (e.t < 0) continue;
      if (e.kind === 'bolt') {                        // 지그재그 선 전체를 따라 크게 번쩍이는 번개 (여러 겹이 깜빡임)
        const f = e.t / e.life;
        if (((e.t * 30) | 0) % 2 && f > 0.3) continue;
        g.globalAlpha = Math.max(0, 1 - f * 0.8);
        g.drawImage(e.glow.cv, e.glow.x - cx, e.glow.y - cy);
        g.drawImage(e.core.cv, e.core.x - cx, e.core.y - cy);
        g.globalAlpha = 1;
        continue;
      }
      if (e.kind === 'spark') { g.drawImage(e.img.cv, e.img.x - cx, e.img.y - cy); continue; }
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

  // ---- 4번: 떼거리 무리 (SHOOT_TAG로 찾음 — 요괴 목록이 정리돼 번호가 바뀌어도 괜찮게)
  const SHOOT_TAG = 59001;
  let herdOn = false;                                    // 무리가 자리로 가는 중 (도착 x는 EN.stT에 적어 둠, 왼쪽으로만 움직임)
  function herdList() { const out = []; for (let i = 0; i < EN.n; i++) if (!EN.dead[i] && EN.tag[i] === SHOOT_TAG) out.push(i); return out; }
  function herdArrived() { const l = herdList(); return l.length ? l.filter(i => EN.sp[i] === 0).length / l.length : 0; }
  function herdBox() {
    const l = herdList(); if (!l.length) return null;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const i of l) { x0 = Math.min(x0, EN.x[i]); x1 = Math.max(x1, EN.x[i]); y0 = Math.min(y0, EN.y[i]); y1 = Math.max(y1, EN.y[i]); }
    return {x0, x1, y0, y1, ids: l};
  }
  // 매 프레임: 자리에 닿은 요괴는 멈추고 제자리에서 살짝 꿈틀거림
  function stepHerd() {
    if (!herdOn) return;
    for (let i = 0; i < EN.n; i++) {
      if (EN.dead[i] || EN.sp[i] <= 0) continue;
      if (EN.tag[i] === SHOOT_TAG && EN.x[i] <= EN.stT[i]) EN.sp[i] = 0;
      else if (EN.tag[i] === SHOOT_TAG2 && clock >= EN.stT[i]) { EN.sp[i] = 0; EN.mode[i] = MODE.CHASE; }   // 자리에 닿으면 그 자리에 멈춤
    }
  }
  // 지그재그가 끝난 순간: 선 전체를 따라 큰 번개, 맞은 요괴마다 작은 스파크, "뇌부 ×N"은 무리 위쪽에
  function thunderImpact(h, topY) {
    const r = Game.lastRec, line = r && r.res && r.res.line;
    if (line) for (let v = 0; v < 4; v++) {
      const jag = line.map((p, k) => k === 0 || k === line.length - 1 ? p : {x: p.x + rand(-5, 5), y: p.y + rand(-5, 5)});
      fx.push({kind: 'bolt', t: -v * 0.05, life: 0.5, glow: renderStroke(jag, PAL.J, PAL.j, 7, false), core: renderStroke(jag, PAL.white, PAL.white, 2, false)});
    }
    let hits = 0;
    for (const i of h.ids) {
      if (!EN.dead[i]) continue;
      hits++;
      const x = EN.x[i], y = EN.y[i];
      for (let k = 0; k < 3; k++) {                    // 작은 번개 스파크: 짧게 꺾인 선 세 갈래
        const a = rand(0, TAU), L = rand(8, 14), mid = {x: x + Math.cos(a) * L * 0.5 + rand(-3, 3), y: y + Math.sin(a) * L * 0.5 + rand(-3, 3)};
        fx.push({kind: 'spark', t: -rand(0, 0.12), life: 0.25, img: renderStroke([{x, y}, mid, {x: x + Math.cos(a) * L, y: y + Math.sin(a) * L}], PAL.white, PAL.J, 1, false)});
      }
      FX.burst(x, y, 6, [PAL.J, PAL.white, PAL.j], 90, 0.3);
    }
    // 그래도 남은 요괴에게는 0.12초 뒤 가장 가까운 쓰러진 자리에서 번개가 이어 튐
    const fallen = h.ids.filter(i => EN.dead[i]).map(i => ({x: EN.x[i], y: EN.y[i]}));
    after(0.12, () => {
      for (const i of herdList()) {
        let src = fallen[0] || body(), bd = 1e9;
        for (const q of fallen) { const d = Math.hypot(q.x - EN.x[i], q.y - EN.y[i]); if (d < bd) { bd = d; src = q; } }
        const to = {x: EN.x[i], y: EN.y[i]}, mid = {x: (src.x + to.x) / 2 + rand(-6, 6), y: (src.y + to.y) / 2 + rand(-6, 6)};
        fx.push({kind: 'bolt', t: 0, life: 0.3, glow: renderStroke([src, mid, to], PAL.J, PAL.j, 4, false), core: renderStroke([src, mid, to], PAL.white, PAL.white, 1, false)});
        FX.burst(to.x, to.y, 6, [PAL.J, PAL.white], 80, 0.3);
        Talismans.hurtEnemy(i, 999, PAL.J, false);   // 피해 숫자는 안 띄움
      }
    });
    FX.text((h.x0 + h.x1) / 2, topY - 30, `뇌부 ×${h.ids.length}`, PAL.J, 'huge', 1.5, -8, PAL.ink);   // 번개 꼭대기보다 위 (주인공과 무리 사이), 남은 것까지 다 맞음
    FX.flash(0.35, PAL.J); FX.shake(14); Sfx.thunder();
    herdOn = false;
  }

  // ---- 3번: 일필 베기 연출
  const norm = v => { const L = Math.hypot(v.x, v.y) || 1; return {x: v.x / L, y: v.y / L}; };
  let quietText = false, holdT = 0;
  // 점 p를 지나고 방향이 u인 직선을 화면 안쪽(여백 8)으로 자른 두 끝 (지금 카메라 기준)
  function screenLine(p, u) {
    const c = Game.cam, x0 = c.x + 8, x1 = c.x + W - 8, y0 = c.y + 8, y1 = c.y + H - 8;
    let lo = -1e9, hi = 1e9;
    for (const [pp, uu, a, b] of [[p.x, u.x, x0, x1], [p.y, u.y, y0, y1]]) {
      if (Math.abs(uu) < 1e-6) continue;
      let t1 = (a - pp) / uu, t2 = (b - pp) / uu; if (t1 > t2) [t1, t2] = [t2, t1];
      lo = Math.max(lo, t1); hi = Math.min(hi, t2);
    }
    // 걸어오는 쪽(오른쪽)에서 시작해 반대쪽으로 긋기
    return [{x: p.x + u.x * lo, y: p.y + u.y * lo}, {x: p.x + u.x * hi, y: p.y + u.y * hi}].sort((a, b) => b.x - a.x);
  }
  // 베이는 순간: 0.15초 히트스톱 → 굵은 흰 섬광과 잔상, 거대 요괴가 두 동강 나 미끄러지며 사라짐, 먹 파편, 큰 흔들림, "일필 ×N"
  function slashImpact(line, ids) {
    const a = line[0], b = line[1], u = norm({x: b.x - a.x, y: b.y - a.y}), n = {x: -u.y, y: u.x};
    holdT = 0.15;
    const glow = renderStroke(line, PAL.soul, PAL.soul2, 9, false), core = renderStroke(line, PAL.white, PAL.white, 4, false);
    fx.push({kind: 'cut', t: 0, life: 0.55, glow, core, n});
    let hits = 0;
    for (const i of ids) {
      if (!EN.dead[i] || EN.type[i] !== ETYPE.GIANT) continue;
      hits++;
      const S = SPR.giant, spec = S.spec, sc = 1.5, w = Math.round(spec.w * sc), h = Math.round(spec.h * sc);
      const img = makeCanvas(w, h), gg = img.getContext('2d');
      gg.imageSmoothingEnabled = false;
      if (EN.dirX[i] < 0) { gg.translate(w, 0); gg.scale(-1, 1); }
      gg.drawImage(S.sheet, 0, 0, spec.w, spec.h, 0, 0, w, h);
      fx.push({kind: 'half', t: 0, life: 0.7, img, x: EN.x[i], y: EN.y[i], u, n});
    }
    // 먹 파편: 선을 따라 양쪽으로
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    for (let k = 0; k < 160; k++) {
      const f = Math.random(), x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, side = Math.random() < 0.5 ? -1 : 1, sp = rand(60, 230);
      FX.particle(x, y, n.x * side * sp + u.x * rand(-40, 80), n.y * side * sp + u.y * rand(-40, 80), rand(0.4, 0.9), pick([PAL.ink, PAL.ink2, PAL.inkWash, PAL.white]), pick([1, 2, 2, 3]), 80);
    }
    void L;
    const mid = {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2};
    FX.text(mid.x, mid.y - 40, `일필 ×${hits}`, PAL.red3, 'huge', 1.5, -12, PAL.ink);   // 흰 섬광 위에서도 잘 보이게 붉은 글자 + 먹 그림자
    FX.flash(0.45, PAL.white); Sfx.slash();
    after(0, () => { FX.shake(22); Sfx.bossDie(); });          // 히트스톱이 풀리는 순간 크게 흔들림
  }
  // 히트스톱: 남은 시간이 있으면 이번 프레임은 멈춤
  function frozen(dt) { if (holdT > 0) { holdT -= dt; return true; } return false; }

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
        draw(circlePts(body(), e.rx, e.ry, 1.05), 2.1, () => sealImpact(e), 'circle');
      }, 14);
    },
    3() {
      // 거대 요괴 5마리(1.5배)가 화면 오른쪽에서 비스듬한 한 줄로 걸어옴. 줄은 주인공 옆(위쪽)을 지나가서 선이 몸을 지나지 않음
      const m = norm({x: -1, y: 0.3}), n = norm({x: -m.y, y: m.x}), A = {x: body().x + n.x * 88, y: body().y + n.y * 88};
      const ids = [];
      for (let k = 0; k < 5; k++) {
        const d = 150 + k * 60, i = Game.spawnEnemy(ETYPE.GIANT, A.x - m.x * d, A.y - m.y * d);
        if (i < 0) continue;
        EN.hp[i] = EN.maxHp[i] = 6; EN.sc[i] = 1.5; EN.r[i] *= 1.5;
        EN.mode[i] = MODE.MARCH; EN.dirX[i] = m.x; EN.dirY[i] = m.y; EN.sp[i] = 80; EN.life[i] = 30;
        ids.push(i);
      }
      const mid = ids[2];
      // 가운데 거대 요괴가 주인공 옆을 지날 때, 줄을 따라 화면 끝에서 끝까지 0.5초 만에 한 획
      when(() => !EN.dead[mid] && Math.hypot(EN.x[mid] - A.x, EN.y[mid] - A.y) < 30, () => {
        const line = screenLine({x: EN.x[mid], y: EN.y[mid]}, m);
        quietText = true;
        draw(linePts(line[0], line[1], 40), 0.5, () => { quietText = false; slashImpact(line, ids); });
      }, 8);
    },
    4() {
      // 화면 오른쪽 밖에서 넓게 퍼진 떼거리 요괴 45마리가 약 2초 동안 몰려와, 주인공 아래쪽(80px 넘게 떨어진 곳)에 가로로 긴 띠를 이루며 멈춤
      // (아래쪽이어야 "뇌부 ×N" 글자를 무리 위쪽 — 주인공과 무리 사이 — 에 띄워도 번개를 가리지 않음)
      const c = body(), band = {x0: c.x - 150, x1: c.x + 165, y0: c.y + 96, y1: c.y + 132};
      const travel = 2.2, enter = Game.cam.x + W + 24;        // 가장 앞 요괴가 화면 오른쪽 끝 바로 밖에서 출발
      for (let k = 0; k < 45; k++) {
        const tx = rand(band.x0, band.x1), ty = rand(band.y0, band.y1);
        const sx = enter + (tx - band.x0) * 0.9 + rand(0, 30), sy = ty + rand(-40, 40);   // 띠 모양을 유지한 채 오른쪽에서
        const i = Game.spawnEnemy(ETYPE.SWARM, sx, sy);
        if (i < 0) continue;
        const dx = tx - sx, dy = ty - sy, d = Math.hypot(dx, dy) || 1;
        EN.stT[i] = tx; herdOn = true;
        EN.tag[i] = SHOOT_TAG; EN.mode[i] = MODE.MARCH; EN.dirX[i] = dx / d; EN.dirY[i] = dy / d; EN.sp[i] = d / travel * rand(0.95, 1.05); EN.life[i] = 60;
      }
      // 거의 다 자리에 왔을 때 (또는 2.8초) 띠 위로 크게 지그재그 (꺾임 5번)
      when(() => herdArrived() >= 0.9, () => {
        const h = herdBox(); if (!h) return;
        const cx = (h.x0 + h.x1) / 2, w = Math.max(W * 0.52, h.x1 - h.x0 + 30), amp = 40;   // 가로로 넓어도 꺾임이 확실히 뾰족해야 지그재그로 인식됨 (얕으면 일필)
        const midY = Math.min(Math.max((h.y0 + h.y1) / 2, body().y + 80 + amp), Game.cam.y + H - 6 - amp);   // 위쪽 꺾임도 주인공에서 80px 넘게, 아래 꺾임은 화면 안
        quietText = true;
        const chain0 = Game.abil.chain; Game.abil.chain = 5;              // 이 장면에서만 연쇄 뇌부 5: 번개가 지그재그 사이의 요괴에게도 갈라져 튐
        draw(zigzagPts({x: cx, y: midY}, w, amp, 3), 0.9, () => { Game.abil.chain = chain0; quietText = false; thunderImpact(h, midY - amp); });
      }, 2.8);
    },
    5() {
      const c = P(); cluster(ETYPE.SHELL, 8, c.x + 115, c.y, 28);
      after(1.2, () => {
        const m = centroid(ETYPE.SHELL); if (!m) return;
        const s = 72; draw(polyPts([{x: m.x, y: m.y - s}, {x: m.x + s * 0.92, y: m.y + s * 0.55}, {x: m.x - s * 0.92, y: m.y + s * 0.55}], 16), 1.4, null, 'triangle');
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
        }, 'square');
      }, 12);
    },
    7() {
      // 처음에는 능력 없이: 작은 요괴 120마리가 화면 밖 사방에서 약 2초 만에 몰려와 화면을 채움
      const G = Game;
      for (const a of ABILITIES) G.abil[a.id] = 0;
      G.evo = {};
      fillScreen(120, 2.0);
      // 다 몰려오면 모든 능력·진화가 한꺼번에 켜짐 → 수호 부적이 돌고 뇌신 부적 번개가 떨어짐
      after(2.4, () => {
        for (const a of ABILITIES) G.abil[a.id] = isFinite(abilMax(a)) ? abilMax(a) : 5;
        G.abil.splash = 0;                                 // 먹물 터짐은 빼서, 진화 효과(뇌신 부적·화염 먹·대봉인)가 차례로 쓸어버리는 게 보이게
        for (const e of EVOLUTIONS) G.evo[e.id] = true;
        // 화염 먹: 무리를 가로지르는 일필이 불길로 타오름
        after(0.9, () => draw(linePts({x: P().x - 290, y: P().y + 70}, {x: P().x + 290, y: P().y - 100}), 0.6, () => {
          // 불길이 무리를 태우는 동안 두 번째 무리가 사방에서 몰려옴 → 마지막으로 대봉인이 크게 감싸 한꺼번에 봉인
          // (번개·수호 부적은 여기서 잠시 끔: 마지막 장면이 대봉인 하나로 또렷하게 보이게)
          after(0.4, () => { G.evo.raijin = false; G.abil.guard = 0; horde(70, 8, 1.8, true); });
          after(0.6, () => when(() => nearest() <= 80, () => { const e = enclose(); draw(circlePts(body(), Math.min(e.rx, 230), Math.min(e.ry, 128), 1.05), 1.6, null, 'circle'); }, 4));   // 화면 안에 들어오는 크기
        }));
      });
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
          draw(circlePts({x: Boss.b.x, y: Boss.b.y}, 64, 56), 1.6, () => seal(k + 1), 'circle');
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
    stepAuto(dt); stepFx(dt); stepHerd();
    Game.pendingLevels = 0;                             // 레벨업 화면이 촬영을 끊지 않게 (레벨 숫자는 오름)
    Game.player.hp = Game.player.maxHp;
  }

  return {toggle, scene, update, reset, drawFx, keepOut, frozen, fixRec, get quietText() { return quietText; }, slowMul, darkness, get on() { return on; }, get drawing() { return !!auto; }};
})();
