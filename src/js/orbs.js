"use strict";
/* =========================================================================
   orbs.js — 혼 구슬 (경험치 전용)
   가까이 가면 빨려오고, 바닥에 너무 많으면 화면 밖 구슬을 큰 구슬 하나로 합친다.
   ========================================================================= */
const Orbs = (() => {
  let list = [];
  let combo = 0, comboT = 0;

  function drop(x, y, value) {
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
      const dx = p.x - o.x, dy = p.y - 6 - o.y, d = Math.hypot(dx, dy) || 1;
      if (!o.pull && d < range && o.t > 0.25) o.pull = true;
      if (o.pull) {
        const sp = 140 + o.t * 160;                     // 빨려오며 점점 빨라짐
        o.x += dx / d * sp * dt; o.y += dy / d * sp * dt;
      } else {
        o.x += o.vx * dt; o.y += o.vy * dt;
        o.vx *= Math.pow(0.85, dt * 60); o.vy = o.vy * Math.pow(0.85, dt * 60);
      }
      if (d < CFG.orb.collect) {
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
  return {drop, merge, update, draw, clear() { list = []; combo = 0; }, get count() { return list.length; }, get list() { return list; }};
})();
