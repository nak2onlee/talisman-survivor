"use strict";
/* =========================================================================
   util.js — 공통 수학·기하·저장 도구
   ========================================================================= */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => (a + Math.random() * (b - a + 1)) | 0;
const pick = arr => arr[(Math.random() * arr.length) | 0];

// 고정 시드 난수 (배경처럼 매번 같아야 하는 곳에 사용)
function seeded(seed) {
  let s = seed % 2147483647; if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---- 기하
function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
function distToPolyline(x, y, line) {
  let best = 1e9;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b.x - a.x, dy = b.y - a.y;
    const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const ex = x - a.x - t * dx, ey = y - a.y - t * dy, d = ex * ex + ey * ey;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
function bboxOf(pts, pad = 0) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of pts) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
  return {x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad};
}
function centroidOf(pts) {
  let x = 0, y = 0; for (const p of pts) { x += p.x; y += p.y; }
  return {x: x / pts.length, y: y / pts.length};
}
// 다각형을 무게중심 기준으로 확대 (봉인진 강화)
function scalePoly(pts, s) {
  const c = centroidOf(pts);
  return pts.map(p => ({x: c.x + (p.x - c.x) * s, y: c.y + (p.y - c.y) * s}));
}

// ---- 오브젝트 풀: 미리 만들어 둔 객체를 재사용 (입자, 데미지 숫자)
function makePool(size, make) {
  const items = Array.from({length: size}, () => { const o = make(); o.alive = false; return o; });
  let cursor = 0;
  return {
    items,
    get() {                                   // 빈 자리가 없으면 가장 오래된 것을 덮어씀
      for (let k = 0; k < size; k++) {
        const o = items[cursor]; cursor = (cursor + 1) % size;
        if (!o.alive) { o.alive = true; return o; }
      }
      const o = items[cursor]; cursor = (cursor + 1) % size; o.alive = true; return o;
    },
    clear() { for (const o of items) o.alive = false; },
  };
}

// ---- 저장 (localStorage가 막힌 환경에서도 게임은 그대로 동작)
const Store = {
  get(key, def) {
    try { const v = localStorage.getItem('dsv.' + key); return v == null ? def : JSON.parse(v); } catch (e) { return def; }
  },
  set(key, v) { try { localStorage.setItem('dsv.' + key, JSON.stringify(v)); } catch (e) { /* 저장 불가 환경 */ } },
};

const fmtTime = s => { s = Math.max(0, Math.floor(s)); return `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; };
