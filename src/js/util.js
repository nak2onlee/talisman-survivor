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

/* ---------- 개발자 모드: 비밀 문구를 아는 사람만 디버그 모드·시험 기능을 쓴다
   주소 끝에 ?dev=<비밀 문구>를 붙여 한 번 열면 그 브라우저에 기억된다 (?dev=off로 해제).
   코드에는 문구가 아니라 SHA-256 해시만 들어 있다. 문구를 바꾸려면 DEV_HASH만 바꾸면 된다
   (터미널: printf %s '새 문구' | sha256sum). 한 파일짜리 게임이라 코드를 고칠 줄 아는 사람까지 막지는 못한다. */
const DEV_HASH = '7730a0e5572b99343917435aa5f2f61a146153bd84a510db6e2981844d42b232';
function sha256hex(str) {
  const K = [], H = [], isPrime = n => { for (let f = 2; f * f <= n; f++) if (n % f === 0) return false; return true; };
  for (let n = 2, c = 0; c < 64; n++) if (isPrime(n)) { if (c < 8) H[c] = (Math.pow(n, 1 / 2) * 2 ** 32) | 0; K[c++] = (Math.pow(n, 1 / 3) * 2 ** 32) | 0; }
  const bytes = Array.from(new TextEncoder().encode(str)), bitLen = bytes.length * 8;
  bytes.push(0x80); while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bitLen >>> (i * 8)) & 255);
  const r = (x, n) => (x >>> n) | (x << (32 - n)), w = new Array(64);
  for (let o = 0; o < bytes.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = (bytes[o + i * 4] << 24) | (bytes[o + i * 4 + 1] << 16) | (bytes[o + i * 4 + 2] << 8) | bytes[o + i * 4 + 3];
    for (let i = 16; i < 64; i++) {
      const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
// 주소의 ?dev=를 읽어 개발자 모드를 켜거나 끄고, 비밀 문구는 주소창에서 지운다
function checkDevMode() {
  const m = location.search.match(/[?&]dev=([^&]*)/);
  if (m) {
    const v = decodeURIComponent(m[1]);
    if (v === 'off') Store.set('dev', false);
    else if (sha256hex(v) === DEV_HASH) Store.set('dev', true);
    try { history.replaceState(null, '', location.pathname + location.search.replace(/([?&])dev=[^&]*&?/, '$1').replace(/[?&]$/, '') + location.hash); } catch (e) { /* file:// 등 */ }
  }
  return Store.get('dev', false) === true;
}
