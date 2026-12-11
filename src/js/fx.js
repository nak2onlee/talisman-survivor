"use strict";
/* =========================================================================
   fx.js — 손맛 연출: 픽셀 입자, 떠오르는 글자(데미지 숫자, "봉인 ×7"),
   화면 흔들림, 화면 번쩍임. 입자와 숫자는 오브젝트 풀로 재사용한다.
   ========================================================================= */
const FX = (() => {
  const parts = makePool(1400, () => ({x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, color: '#000', size: 1, grav: 0, drag: 0.9}));
  const texts = makePool(48, () => ({x: 0, y: 0, vy: 0, life: 0, max: 1, text: '', font: 'small', color: '#fff', shadow: null}));
  const S = {shake: 0, flash: 0, flashColor: PAL.red};
  // 일필에 베인 요괴의 두 동강 조각 (오브젝트 풀, 최대 32마리분 — 넘치면 가장 오래된 것을 덮어씀)
  // 한 프레임에 새로 만드는 수도 HALVE_PER_FRAME까지 (한꺼번에 수십 마리를 베어도 느려지지 않게. 나머지는 원래대로 먹으로만 흩어짐)
  const HALVE_PER_FRAME = 10;
  let halveBudget = HALVE_PER_FRAME;
  const cuts = makePool(32, () => ({name: '', frame: 0, x: 0, y: 0, ux: 1, uy: 0, flip: false, sc: 1, t: 0, life: 0.5}));
  // 뇌부에 맞은 요괴의 작은 번개 스파크 (오브젝트 풀, 최대 120개). 세 갈래 × 꺾인 점 2개를 미리 만든 배열에 담음
  const sparks = makePool(120, () => ({x: 0, y: 0, t: 0, life: 0.22, v: 0}));
  // 스파크 모양 8가지를 처음 한 번만 그려 두고 붙여 씀 (매 프레임 픽셀을 찍지 않게)
  let sparkImgs = null;
  function buildSparks() {
    sparkImgs = [];
    for (let v = 0; v < 8; v++) {
      const c = makeCanvas(32, 32), g = c.getContext('2d');
      for (const [col, sz] of [[PAL.J, 2], [PAL.white, 1]]) {
        g.fillStyle = col;
        const rnd = seeded(v * 131 + 7);
        for (let k = 0; k < 3; k++) {
          const a = (k / 3 + rnd() * 0.25) * TAU, L = 7 + rnd() * 7;
          const pts = [[0, 0], [Math.cos(a) * L * 0.5 + (rnd() - 0.5) * 5, Math.sin(a) * L * 0.5 + (rnd() - 0.5) * 5], [Math.cos(a) * L, Math.sin(a) * L]];
          for (let q = 1; q < 3; q++) {
            const [ax, ay] = pts[q - 1], [bx, by] = pts[q], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)));
            for (let m = 0; m <= n; m++) g.fillRect(Math.round(16 + ax + (bx - ax) * m / n), Math.round(16 + ay + (by - ay) * m / n), sz, sz);
          }
        }
      }
      sparkImgs.push(c);
    }
  }

  function particle(x, y, vx, vy, life, color, size = 1, grav = 0, drag = 0.9) {
    const p = parts.get();
    p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = p.max = life; p.color = color; p.size = size; p.grav = grav; p.drag = drag;
  }
  // 사방으로 튀는 입자
  function burst(x, y, n, colors, speed = 60, life = 0.5, size = 1, grav = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = speed * (0.3 + Math.random() * 0.9);
      particle(x, y, Math.cos(a) * s, Math.sin(a) * s, life * (0.6 + Math.random() * 0.6), pick(colors), size, grav);
    }
  }
  // 먹으로 흩어짐 (요괴 처치): 먹 점들이 위로 살짝 떠오르며 사라짐
  function inkScatter(x, y, n, red) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = 20 + Math.random() * 50;
      particle(x, y, Math.cos(a) * s, Math.sin(a) * s - 20, 0.4 + Math.random() * 0.5,
        red && Math.random() < 0.4 ? PAL.red : (Math.random() < 0.5 ? PAL.ink : PAL.ink2), Math.random() < 0.3 ? 2 : 1, -30, 0.88);
    }
  }
  // 선을 따라 입자 (일필 섬광, 충격파)
  function alongLine(pts, n, color, speed = 30, life = 0.35) {
    if (pts.length < 2) return;
    for (let i = 0; i < n; i++) {
      const k = (Math.random() * (pts.length - 1)) | 0, t = Math.random();
      const a = pts[k], b = pts[k + 1];
      const x = lerp(a.x, b.x, t), y = lerp(a.y, b.y, t);
      const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, side = Math.random() < 0.5 ? 1 : -1;
      particle(x, y, -dy / L * speed * side, dx / L * speed * side, life * (0.5 + Math.random() * 0.7), color, 1, 0, 0.86);
    }
  }
  function text(x, y, str, color, font = 'small', life = 0.7, vy = -28, shadow = PAL.ink) {
    const t = texts.get();
    t.x = x; t.y = y; t.text = str; t.color = color; t.font = font; t.life = t.max = life; t.vy = vy; t.shadow = shadow;
  }
  let dmgCount = 0;
  function damage(x, y, v, color = PAL.white) {
    if (dmgCount > 30) return;                 // 한 번에 너무 많이 뜨지 않게
    text(x + rand(-3, 3), y - 6, String(Math.max(1, Math.round(v))), color, 'small', 0.5, -36);
  }
  function shake(v) { S.shake = Math.max(S.shake, v); }
  function flash(v, color = PAL.red) { S.flash = Math.max(S.flash, v); S.flashColor = color; }

  // ---- 두 동강: 요괴 그림(name의 frame번째 칸)을 선 방향(ux,uy) 기준으로 갈라 양쪽으로 미끄러지며 사라지게
  function halve(name, frame, x, y, ux, uy, flip, sc = 1, big = false) {
    if (!SPR[name] || (halveBudget <= 0 && !big)) return;   // 큰 요괴는 언제나
    halveBudget--;
    const c = cuts.get();
    Object.assign(c, {name, frame, x, y, ux, uy, flip, sc, t: 0, life: 0.5});
  }
  // ---- 번개 스파크: (x, y)에서 세 갈래로 짧게 꺾인 선 (delay초 뒤 번쩍)
  function spark(x, y, delay = 0) {
    const s = sparks.get();
    s.x = x; s.y = y; s.t = -delay; s.life = 0.22; s.v = (Math.random() * 8) | 0;
  }
  function update(dt, realDt) {
    halveBudget = HALVE_PER_FRAME;
    for (const c of cuts.items) { if (!c.alive) continue; c.t += dt; if (c.t >= c.life) c.alive = false; }
    for (const s of sparks.items) { if (!s.alive) continue; s.t += dt; if (s.t >= s.life) s.alive = false; }
    for (const p of parts.items) {
      if (!p.alive) continue;
      p.life -= dt; if (p.life <= 0) { p.alive = false; continue; }
      const k = Math.pow(p.drag, dt * 60);
      p.vx *= k; p.vy = p.vy * k + p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    dmgCount = 0;
    for (const t of texts.items) {
      if (!t.alive) continue;
      t.life -= realDt; if (t.life <= 0) { t.alive = false; continue; }
      t.y += t.vy * realDt; t.vy *= Math.pow(0.9, realDt * 60);
      dmgCount++;
    }
    S.shake = Math.max(0, S.shake - realDt * 30);
    S.flash = Math.max(0, S.flash - realDt);
  }
  // 두 동강 조각 (요괴 위에, 파티클 아래에 그림)
  function drawCuts(g, cx, cy) {
    for (const c of cuts.items) {
      if (!c.alive) continue;
      const S2 = SPR[c.name], spec = S2.spec, f = c.t / c.life, ease = 1 - (1 - f) * (1 - f);
      const w = spec.w * c.sc, h = spec.h * c.sc, x = c.x - cx, y = c.y - cy;
      if (x < -w || y < -h || x > W + w || y > H + h) continue;
      const nx = -c.uy, ny = c.ux, slide = ease * (10 + w * 0.25), R = Math.max(w, h);
      g.globalAlpha = Math.max(0, 1 - f * f);
      for (const s of [-1, 1]) {
        g.save();
        g.beginPath();                                   // 선 한쪽 반평면으로 자름
        g.moveTo(x - c.ux * R, y - c.uy * R); g.lineTo(x + c.ux * R, y + c.uy * R);
        g.lineTo(x + c.ux * R + nx * s * R, y + c.uy * R + ny * s * R); g.lineTo(x - c.ux * R + nx * s * R, y - c.uy * R + ny * s * R);
        g.closePath(); g.clip();
        const ox = c.ux * s * slide + nx * s * ease * 3, oy = c.uy * s * slide + ny * s * ease * 3 + ease * ease * 6;   // 서로 반대로 미끄러지며 살짝 떨어짐
        g.translate(Math.round(x + ox), Math.round(y + oy));
        if (c.flip) g.scale(-1, 1);
        g.drawImage(S2.sheet, c.frame * spec.w, 0, spec.w, spec.h, Math.round(-w / 2), Math.round(-h / 2), Math.round(w), Math.round(h));
        g.restore();
      }
      g.globalAlpha = 1;
    }
  }
  // 번개 스파크: 미리 그려 둔 모양(흰 심 + 노란 테두리)을 붙임
  function drawSparks(g, cx, cy) {
    for (const s of sparks.items) {
      if (!s.alive || s.t < 0) continue;
      if (s.t > s.life * 0.6 && ((s.t * 40) | 0) % 2) continue;   // 사라질 때 깜빡임
      const x0 = Math.round(s.x - cx), y0 = Math.round(s.y - cy);
      if (x0 < -20 || y0 < -20 || x0 > W + 20 || y0 > H + 20) continue;
      if (!sparkImgs) buildSparks();
      g.drawImage(sparkImgs[s.v], x0 - 16, y0 - 16);
    }
  }
  function drawParticles(g, cx, cy) {
    for (const p of parts.items) {
      if (!p.alive) continue;
      if (p.life < p.max * 0.3 && ((p.life * 30) | 0) % 2) continue;      // 사라질 때 픽셀 깜빡임
      g.fillStyle = p.color;
      g.fillRect(Math.round(p.x - cx), Math.round(p.y - cy), p.size, p.size);
    }
  }
  function drawTexts(g, cx, cy) {
    for (const t of texts.items) {
      if (!t.alive) continue;
      if (t.life < 0.15 && ((t.life * 40) | 0) % 2) continue;
      drawText(g, t.text, t.x - cx, t.y - cy, t.font, t.color, 'center', t.shadow);
    }
  }
  function clear() { parts.clear(); texts.clear(); cuts.clear(); sparks.clear(); S.shake = 0; S.flash = 0; }
  const __count = () => ({cuts: cuts.items.filter(c => c.alive).length, sparks: sparks.items.filter(s => s.alive).length});   // 시험용
  return {particle, burst, inkScatter, alongLine, text, damage, shake, flash, halve, spark, __count, update, drawCuts, drawSparks, drawParticles, drawTexts, clear, S};
})();
