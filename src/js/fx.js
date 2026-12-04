"use strict";
/* =========================================================================
   fx.js — 손맛 연출: 픽셀 입자, 떠오르는 글자(데미지 숫자, "봉인 ×7"),
   화면 흔들림, 화면 번쩍임. 입자와 숫자는 오브젝트 풀로 재사용한다.
   ========================================================================= */
const FX = (() => {
  const parts = makePool(1400, () => ({x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, color: '#000', size: 1, grav: 0, drag: 0.9}));
  const texts = makePool(48, () => ({x: 0, y: 0, vy: 0, life: 0, max: 1, text: '', font: 'small', color: '#fff', shadow: null}));
  const S = {shake: 0, flash: 0, flashColor: PAL.red};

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

  function update(dt, realDt) {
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
  function clear() { parts.clear(); texts.clear(); S.shake = 0; S.flash = 0; }
  return {particle, burst, inkScatter, alongLine, text, damage, shake, flash, update, drawParticles, drawTexts, clear, S};
})();
