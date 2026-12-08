#!/usr/bin/env node
/* =========================================================================
   test-recognizer.js — 가짜 손그림으로 도형 인식률 측정
   사용법: node tools/test-recognizer.js [종류별 개수=300]
   - 새 인식기(src/js/recognizer.js)와 원본 프로토타입 인식기를 같은 데이터로 비교
   - 좌표는 640×360 기준. 프로토타입은 1280×720 기준이라 좌표를 2배로 넣는다.
   ========================================================================= */
const fs = require('fs');
const path = require('path');
const Recognizer = require('../src/js/recognizer.js');

const N = +process.argv[2] || 300;
let seed = 12345;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const rr = (a, b) => a + rnd() * (b - a);

// ---- 원본 프로토타입 인식 코드 (참고용, 수정하지 않고 잘라서 실행)
function loadOld() {
  const file = path.join(__dirname, '..', 'draw-survivors-prototype.html');
  if (!fs.existsSync(file)) return null;
  const src = fs.readFileSync(file, 'utf8');
  const a = src.indexOf('const R = (() =>'), b = src.indexOf('/* ======================= 3.');
  if (a < 0 || b < 0) return null;
  return new Function(src.slice(a, b) + '\nreturn analyzeStroke;')();
}
const oldAnalyze = loadOld();

// ---- 손그림 흉내: 낮은 주파수 흔들림 + 점마다 작은 떨림 + 불규칙한 점 간격
function humanize(fn, tEnd, opts = {}) {
  const wob = opts.wobble ?? 1.2, jit = opts.jitter ?? 0.35;
  const ph1 = rr(0, 6.28), ph2 = rr(0, 6.28), f1 = rr(1.5, 3), f2 = rr(3, 6);
  const pts = [];
  // 대략적인 길이로 점 간격(2~5px)을 정함
  let t = 0;
  const probe = fn(0); let prev = probe;
  while (t <= tEnd) {
    const p = fn(t);
    const w = wob * (Math.sin(t * f1 * 6.28 + ph1) * 0.7 + Math.sin(t * f2 * 6.28 + ph2) * 0.3);
    pts.push({x: p.x + w + rr(-jit, jit), y: p.y + w * 0.7 + rr(-jit, jit)});
    // 다음 t: 화면에서 약 2~5px 진행하도록
    let dt = 0.002, q = fn(Math.min(tEnd, t + dt));
    const step = opts.step ? rr(opts.step[0], opts.step[1]) : rr(2, 5);
    while (Math.hypot(q.x - p.x, q.y - p.y) < step && t + dt < tEnd) { dt *= 1.5; q = fn(Math.min(tEnd, t + dt)); }
    if (t >= tEnd) break;
    t = Math.min(tEnd, t + dt);
    prev = p;
  }
  return pts;
}
const cx = () => rr(200, 440), cy = () => rr(120, 240);

function circleLike({r, rx, ry, turns, rEnd = 1, flat = 0}) {
  const x0 = cx(), y0 = cy(), a0 = rr(0, 6.28), dir = rnd() < 0.5 ? 1 : -1;
  rx = rx ?? r; ry = ry ?? r;
  const rot = rr(0, 6.28), cr = Math.cos(rot), sr = Math.sin(rot);
  return humanize(t => {
    const a = a0 + dir * t * turns * 6.28, k = 1 + (rEnd - 1) * t;
    let ux = Math.cos(a), uy = Math.sin(a);
    if (flat) ux = Math.sign(ux) * Math.pow(Math.abs(ux), 1 - flat);      // 양옆이 납작
    const x = ux * rx * k, y = uy * ry * k;
    return {x: x0 + x * cr - y * sr, y: y0 + x * sr + y * cr};
  }, 1, {wobble: r ? Math.min(1.4, r * 0.03) : 1.2});
}
function polygon(n) {
  const r = rr(40, 90), x0 = cx(), y0 = cy(), rot = rr(0, 6.28), dir = rnd() < 0.5 ? 1 : -1;
  const vs = Array.from({length: n}, (_, i) => {
    const a = rot + dir * i * 6.28 / n, rj = r * rr(0.88, 1.1);
    return {x: x0 + Math.cos(a) * rj, y: y0 + Math.sin(a) * rj};
  });
  const over = rr(0, 0.12);                                                 // 살짝 넘겨 그리거나 못 닫음
  const end = n * (1 + rr(-0.04, over));
  return humanize(t => {
    const s = t * end, i = Math.floor(s), f = s - i;
    const a = vs[i % n], b = vs[(i + 1) % n];
    return {x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f};
  }, 1);
}
// 손그림 사각형: 모서리가 둥글고(cr = 반변 대비 반지름) 변이 살짝 볼록(bulge = 변 길이 대비)
function handSquare(cr, bulge) {
  const w = rr(50, 160), h = w * (rnd() < 0.3 ? rr(0.55, 0.8) : 1), x0 = cx(), y0 = cy(), rot = rr(-0.2, 0.2);
  const r = cr * Math.min(w, h) / 2, pts = [];
  const cs = [[w / 2 - r, -h / 2 + r, -Math.PI / 2], [w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, Math.PI / 2], [-w / 2 + r, -h / 2 + r, Math.PI]];
  for (const [ccx, ccy, a0] of cs) for (let k = 0; k <= 6; k++) { const a = a0 + k / 6 * Math.PI / 2; pts.push({x: ccx + Math.cos(a) * r, y: ccy + Math.sin(a) * r}); }
  const n = pts.length, start = rr(0, n), end = rr(0.97, 1.1), dir = rnd() < 0.5 ? 1 : -1, c = Math.cos(rot), sn = Math.sin(rot);
  return humanize(t => {
    const s = start + dir * t * end * n, i = Math.floor(s), f = s - i;
    const a = pts[((i % n) + n) % n], b = pts[(((i + 1) % n) + n) % n];
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1, side = L > r * 0.5 + 4 ? Math.sin(f * Math.PI) * bulge * L : 0;
    const x = a.x + (b.x - a.x) * f + (b.y - a.y) / L * side * -dir * -1, y = a.y + (b.y - a.y) * f - (b.x - a.x) / L * side * -dir * -1;
    return {x: x0 + x * c - y * sn, y: y0 + x * sn + y * c};
  }, 1);
}
function line() {
  const x0 = rr(100, 300), y0 = rr(80, 280), a = rr(0, 6.28), L = rr(50, 260);
  return humanize(t => ({x: x0 + Math.cos(a) * L * t, y: y0 + Math.sin(a) * L * t}), 1);
}
function curve() {
  const r = rr(60, 160), sweep = rr(0.6, 1.8), a0 = rr(0, 6.28), x0 = cx(), y0 = cy(), dir = rnd() < 0.5 ? 1 : -1;
  return humanize(t => ({x: x0 + Math.cos(a0 + dir * sweep * t) * r, y: y0 + Math.sin(a0 + dir * sweep * t) * r}), 1);
}
function zigzag() {
  const peaks = 3 + (rnd() * 3 | 0), wx = rr(12, 22), hy = rr(22, 40), rot = rr(-0.4, 0.4), x0 = rr(150, 300), y0 = cy();
  const vs = []; for (let i = 0; i <= peaks * 2; i++) vs.push({x: i * wx * rr(0.85, 1.15), y: (i % 2 ? -hy : 0) * rr(0.85, 1.1)});
  const cr = Math.cos(rot), sr = Math.sin(rot);
  return humanize(t => {
    const s = t * (vs.length - 1), i = Math.min(vs.length - 2, Math.floor(s)), f = s - i;
    const x = vs[i].x + (vs[i + 1].x - vs[i].x) * f, y = vs[i].y + (vs[i + 1].y - vs[i].y) * f;
    return {x: x0 + x * cr - y * sr, y: y0 + x * sr + y * cr};
  }, 1);
}

// 사람이 대충 그린 다각형: 꼭짓점 vs (가운데 기준), 모서리 둥글기 cr(0~0.45, 변 길이 대비), 그리는 비율 end, 점 간격 step
function roughPoly(vs, {cr = 0, end = 1, step = null, wob = 1.2} = {}) {
  const x0 = cx(), y0 = cy(), rot = rr(-0.5, 0.5) + (rnd() < 0.5 ? 0 : Math.PI), c = Math.cos(rot), sn = Math.sin(rot);
  const n = vs.length, start = rnd() * n | 0, dir = rnd() < 0.5 ? 1 : -1, pts = [];
  // 둥근 모서리: 꼭짓점마다 앞뒤 변의 cr 지점을 이차 곡선으로 이음
  for (let k = 0; k < n; k++) {
    const i = ((start + dir * k) % n + n) % n, a = vs[((i - dir) % n + n) % n], b = vs[i], d = vs[((i + dir) % n + n) % n];
    const p0 = {x: b.x + (a.x - b.x) * cr, y: b.y + (a.y - b.y) * cr}, p2 = {x: b.x + (d.x - b.x) * cr, y: b.y + (d.y - b.y) * cr};
    for (let q = 0; q <= 4; q++) { const t = q / 4; pts.push({x: (1 - t) * (1 - t) * p0.x + 2 * (1 - t) * t * b.x + t * t * p2.x, y: (1 - t) * (1 - t) * p0.y + 2 * (1 - t) * t * b.y + t * t * p2.y}); }
  }
  pts.push(pts[0]);
  const segs = []; let L = 0; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); segs.push(l); L += l; }
  return humanize(t => {
    let d = t * end * L, i = 0;
    while (i < segs.length - 1 && d > segs[i]) { d -= segs[i]; i++; }
    const a = pts[i], b = pts[(i + 1) % pts.length], f = Math.min(1, d / (segs[i] || 1));
    const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
    return {x: x0 + x * c - y * sn, y: y0 + x * sn + y * c};
  }, 1, {step, wobble: wob});
}
const tri = (w, h) => [{x: 0, y: -h * 0.6}, {x: w / 2, y: h * 0.4}, {x: -w / 2, y: h * 0.4}];
const rect = (w, h) => [{x: -w / 2, y: -h / 2}, {x: w / 2, y: -h / 2}, {x: w / 2, y: h / 2}, {x: -w / 2, y: h / 2}];
const HARD = [
  ['삼각형: 둥근 모서리', 'triangle', () => { const w = rr(80, 170); return roughPoly(tri(w, w * rr(0.8, 1)), {cr: rr(0.12, 0.25)}); }],
  ['삼각형: 납작 (밑변이 김)', 'triangle', () => { const w = rr(110, 200); return roughPoly(tri(w, w * rr(0.4, 0.6))); }],
  ['삼각형: 덜 닫힘 (88~95%)', 'triangle', () => { const w = rr(80, 170); return roughPoly(tri(w, w * 0.9), {end: rr(0.88, 0.95)}); }],
  ['삼각형: 넘겨 그림 (110~125%)', 'triangle', () => { const w = rr(80, 170); return roughPoly(tri(w, w * 0.9), {end: rr(1.1, 1.25)}); }],
  ['삼각형: 빠르게 (점 듬성)', 'triangle', () => { const w = rr(80, 170); return roughPoly(tri(w, w * 0.9), {step: [8, 14]}); }],
  ['사각형: 길쭉 (2.5~3.5배)', 'square', () => { const w = rr(140, 240); return roughPoly(rect(w, w / rr(2.5, 3.5))); }],
  ['사각형: 덜 닫힘 (88~95%)', 'square', () => { const w = rr(70, 160); return roughPoly(rect(w, w * rr(0.7, 1)), {end: rr(0.88, 0.95)}); }],
  ['사각형: 넘겨 그림 (110~125%)', 'square', () => { const w = rr(70, 160); return roughPoly(rect(w, w * rr(0.7, 1)), {end: rr(1.1, 1.25)}); }],
  ['사각형: 빠르게 (점 듬성)', 'square', () => { const w = rr(70, 160); return roughPoly(rect(w, w * rr(0.7, 1)), {step: [8, 14]}); }],
  ['사각형: 흔들림 큼', 'square', () => { const w = rr(80, 160); return roughPoly(rect(w, w * rr(0.7, 1)), {wob: 3}); }],
  ['원: 빠르게 (점 듬성)', 'circle', () => { const pts = circleLike({r: rr(40, 90), turns: rr(1.0, 1.08)}); return pts.filter((_, i) => i % 3 === 0); }],
  ['원: 1.3~1.6바퀴', 'circle', () => circleLike({r: rr(40, 90), turns: rr(1.3, 1.6)})],
  ['사각형: 아주 길쭉 (4~7배)', 'square', () => { const w = rr(180, 300); return roughPoly(rect(w, w / rr(4, 7)), {wob: rr(1, 2.5)}); }],
  ['사각형: 아주 길쭉 + 덜 닫힘', 'square', () => { const w = rr(180, 300); return roughPoly(rect(w, w / rr(4, 7)), {end: rr(0.9, 0.97)}); }],
  ['오각형 화살표 (삼각형이면 안 됨)', 'notTriangle', () => { const w = rr(120, 220), h = w * rr(0.45, 0.65), tip = w * rr(0.18, 0.3); return roughPoly([{x: -w / 2, y: -h / 2}, {x: w / 2 - tip, y: -h / 2}, {x: w / 2, y: 0}, {x: w / 2 - tip, y: h / 2}, {x: -w / 2, y: h / 2}]); }],
  ['원: 아주 길쭉한 타원 (3~5배)', 'circle', () => { const r = rr(18, 30); return circleLike({rx: r * rr(3, 5), ry: r, turns: rr(0.98, 1.08)}); }],
];
const CASES = [
  ['직선', 'slash', line],
  ['곡선', 'slash', curve],
  ['지그재그', 'zigzag', zigzag],
  ['원 (깔끔)', 'circle', () => circleLike({r: rr(35, 90), turns: rr(1.0, 1.08)})],
  ['삼각형', 'triangle', () => polygon(3)],
  ['사각형', 'square', () => polygon(4)],
  ['사각형: 둥근 모서리', 'square', () => handSquare(rr(0.15, 0.4), 0)],
  ['사각형: 변이 볼록', 'square', () => handSquare(rr(0.05, 0.25), rr(0.03, 0.08))],
  ['원: 끝이 안쪽으로 말림', 'circle', () => circleLike({r: rr(35, 90), turns: rr(1.0, 1.12), rEnd: rr(0.72, 0.88)})],
  ['원: 끝이 바깥으로 벌어짐', 'circle', () => circleLike({r: rr(35, 90), turns: rr(1.0, 1.12), rEnd: rr(1.12, 1.3)})],
  ['원: 80~90%만 그림', 'circle', () => circleLike({r: rr(35, 90), turns: rr(0.8, 0.9)})],
  ['원: 작음 (반지름 20~30)', 'circle', () => circleLike({r: rr(20, 30), turns: rr(0.97, 1.08)})],
  ['원: 길쭉한 타원 (1.5~2배)', 'circle', () => { const r = rr(30, 60); return circleLike({rx: r * rr(1.5, 2), ry: r, turns: rr(0.98, 1.08)}); }],
  ['원: 양옆이 납작', 'circle', () => circleLike({r: rr(35, 80), turns: rr(0.98, 1.08), flat: rr(0.3, 0.5)})],
].concat(process.argv.includes('--easy') ? [] : HARD);

const isCircle = n => n === 'circle';
function run(analyze, scale) {
  const rows = [];
  for (const [label, want, gen] of CASES) {
    seed = 1000 + label.length * 7919;                 // 두 인식기에 같은 데이터
    const counts = {};
    let ok = 0, t0 = process.hrtime.bigint();
    for (let i = 0; i < N; i++) {
      let pts = gen();
      if (scale !== 1) pts = pts.map(p => ({x: p.x * scale, y: p.y * scale}));
      const r = analyze(pts);
      const got = r.type === 'none' ? 'none' : r.type;
      counts[got] = (counts[got] || 0) + 1;
      if (got === want || (want === 'notTriangle' && got !== 'triangle')) ok++;
    }
    const ms = Number(process.hrtime.bigint() - t0) / 1e6 / N;
    rows.push({label, want, rate: ok / N, counts, ms});
  }
  return rows;
}

const NAMES = {slash: '베기', zigzag: '지그재그', circle: '원', triangle: '삼각형', square: '사각형', none: '무시'};
const fmtMiss = (counts, want) => Object.entries(counts).filter(([k]) => k !== want).sort((a, b) => b[1] - a[1])
  .map(([k, v]) => `${NAMES[k] || k} ${v}`).join(', ') || '-';

const newRows = run(pts => Recognizer.analyze(pts), 1);
const lenRows = run(pts => Recognizer.analyze(pts, {closeGap: 34, closeGapRatio: 0.2, closeTurnDeg: 235, cornerDeg: 68}), 1);
const oldRows = oldAnalyze ? run(oldAnalyze, 2) : null;

console.log(`\n도형 인식률 (종류별 ${N}개, 640×360 기준 가짜 손그림)\n`);
console.log('| 그린 모양 | 원본 프로토타입 | 새 인식기 | 새 인식기 (너그러운 판정) | 새 인식기 주요 오인식 | 획당 시간 |');
console.log('| --- | --- | --- | --- | --- | --- |');
newRows.forEach((r, i) => {
  const o = oldRows ? (oldRows[i].rate * 100).toFixed(1) + '%' : '-';
  console.log(`| ${r.label} | ${o} | ${(r.rate * 100).toFixed(1)}% | ${(lenRows[i].rate * 100).toFixed(1)}% | ${fmtMiss(r.counts, r.want)} | ${r.ms.toFixed(3)}ms |`);
});
const minRate = Math.min(...newRows.map(r => r.rate));
process.exitCode = minRate < 0.85 ? 1 : 0;
