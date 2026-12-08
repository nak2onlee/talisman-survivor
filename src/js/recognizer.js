"use strict";
/* =========================================================================
   recognizer.js — 한 획 도형 인식기 (머신러닝 없이 계산만으로)

   1) 닫힌 도형인지 확인
      ① 선이 자기 자신과 교차 → 교차점까지가 닫힌 도형 (작은 손떨림 고리는 무시)
      ② 끝점이 시작점 근처 → 끝점에서 가장 가까운 "앞부분" 점까지 잘라서 닫음
         (직선으로 이어 닫으면 꺾인 곳이 꼭짓점으로 잡혀서 나선형 원이 사각형이 됐음)
      ③ 누적 회전각 270° 이상 → 덜 닫혔어도 같은 방식으로 잘라서 닫음
   2) 닫힌 도형 → 64점으로 다시 뽑고, "실제로 뾰족하게 꺾인 점"만 꼭짓점으로 셈
      3개 = 삼각형, 4개 = 사각형, 그 외 = 원. (타원 양 끝처럼 완만한 곳은 꼭짓점 아님)
      꼭짓점이 뭉개진 손그림 사각형은, 가장 꼭 맞는 회전 상자를 얼마나 채우는지(사각형 ≈ 0.95, 원 ≈ 0.79)로 가린다
   3) 열린 선 → 직선도(시작-끝 거리 ÷ 길이) > 0.85 면 베기,
      아니면 급하게 반대로 꺾인 횟수가 3번 이상일 때만 지그재그
   판정에는 마우스의 정밀 좌표(소수점)를 그대로 쓴다.
   이 파일은 게임 코드에 의존하지 않아 Node에서도 테스트할 수 있다.
   ========================================================================= */
const Recognizer = (() => {
  const DEFAULTS = {
    minLen: 20, loopMinLen: 75, loopMinArea: 625,
    closeGap: 22, closeGapRatio: 0.12, closeTurnDeg: 270, headRatio: 0.35,
    cornerDeg: 60, straight: 0.85, zigzagTurns: 3, zigzagDeg: 80, nearCloseRatio: 0.22, nearCloseTurnDeg: 215, triFill: 0.66, triMaxFill: 0.72,
    squareFill: 0.88, squareFillCorners: 0.84,
  };
  const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  function pathLen(p) { let d = 0; for (let i = 1; i < p.length; i++) d += dist(p[i - 1], p[i]); return d; }
  function polyArea(p) {
    let s = 0;
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; }
    return Math.abs(s) / 2;
  }
  const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

  // 열린 선을 n개 점으로 고르게 다시 뽑기
  function resample(pts, n) {
    const L = pathLen(pts);
    if (L === 0 || pts.length < 2) return Array.from({length: n}, () => ({x: pts[0].x, y: pts[0].y}));
    const I = L / (n - 1), out = [{x: pts[0].x, y: pts[0].y}];
    let D = 0, prev = pts[0];
    for (let i = 1; i < pts.length && out.length < n; i++) {
      const cur = pts[i];
      let d = dist(prev, cur);
      while (d > 0 && D + d >= I && out.length < n) {
        const t = (I - D) / d, q = {x: prev.x + t * (cur.x - prev.x), y: prev.y + t * (cur.y - prev.y)};
        out.push(q); prev = q; d = dist(prev, cur); D = 0;
      }
      D += d; prev = cur;
    }
    const last = pts[pts.length - 1];
    while (out.length < n) out.push({x: last.x, y: last.y});
    return out;
  }
  // 닫힌 도형(마지막 점 → 첫 점 연결 포함)을 n개 점으로
  function resampleClosed(pts, n) { return resample(pts.concat([pts[0]]), n + 1).slice(0, n); }

  // 고리 모양으로 이웃 평균 (손떨림 완화)
  function smoothRing(p) {
    const n = p.length;
    return p.map((q, i) => {
      const a = p[(i - 1 + n) % n], b = p[(i + 1) % n];
      return {x: (a.x + 2 * q.x + b.x) / 4, y: (a.y + 2 * q.y + b.y) / 4};
    });
  }

  // 점 사이 간격이 minD 이상이 되도록 솎아내기 (교차 검사 속도용)
  function decimate(pts, minD) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) if (dist(out[out.length - 1], pts[i]) >= minD) out.push(pts[i]);
    out.push(pts[pts.length - 1]);
    return out;
  }

  function segIntersect(a, b, c, d) {
    const den = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
    if (Math.abs(den) < 1e-9) return null;
    const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / den;
    const u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / den;
    return (t > 0 && t < 1 && u > 0 && u < 1) ? {x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y)} : null;
  }

  // 누적 회전각 (부호 있음: 시계/반시계가 섞인 S자는 상쇄됨)
  function totalTurn(pts, len) {
    const n = Math.max(12, Math.min(72, Math.round(len / 6)));
    const p = resample(pts, n);
    let sum = 0, prevA = null;
    for (let i = 1; i < p.length; i++) {
      const dx = p[i].x - p[i - 1].x, dy = p[i].y - p[i - 1].y;
      if (dx === 0 && dy === 0) continue;
      const a = Math.atan2(dy, dx);
      if (prevA !== null) sum += wrap(a - prevA);
      prevA = a;
    }
    return sum;
  }

  // ① 자기 교차로 생긴 고리 찾기 (가장 늦게 그린 선분 기준)
  function findSelfLoop(pts, o) {
    const p = decimate(pts, 2);
    for (let j = p.length - 1; j >= 3; j--) {
      for (let i = 0; i < j - 2; i++) {
        const hit = segIntersect(p[i], p[i + 1], p[j - 1], p[j]);
        if (!hit) continue;
        const cand = [hit].concat(p.slice(i + 1, j));
        if (pathLen(cand) + dist(cand[cand.length - 1], hit) > o.loopMinLen && polyArea(cand) > o.loopMinArea) return cand;
      }
    }
    return null;
  }

  // ②③ 끝점에서 가장 가까운 앞부분 점까지 잘라서 닫기
  function trimClose(pts, len, o) {
    const end = pts[pts.length - 1];
    let acc = 0, best = 0, bestD = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      if (i > 0) acc += dist(pts[i - 1], pts[i]);
      if (acc > len * o.headRatio) break;
      const d = dist(pts[i], end);
      if (d < bestD) { bestD = d; best = i; }
    }
    return pts.slice(best);
  }

  // 뾰족한 꼭짓점 찾기: 앞뒤 k칸 떨어진 점을 잇는 방향이 cornerDeg 이상 꺾인 곳 (고리 모양)
  function findCorners(ring, k, minDeg, minSep) {
    const n = ring.length, ang = new Array(n);
    // i번 점과 i+1번 점 "사이"의 꺾임: 들어오는 방향 (i-k → i), 나가는 방향 (i+1 → i+1+k)
    // 꼭짓점이 두 샘플 사이에 걸려도 각도가 반으로 나뉘지 않음
    for (let i = 0; i < n; i++) {
      const a = ring[(i - k + n) % n], b = ring[i], c = ring[(i + 1) % n], d = ring[(i + 1 + k) % n];
      ang[i] = Math.abs(wrap(Math.atan2(d.y - c.y, d.x - c.x) - Math.atan2(b.y - a.y, b.x - a.x))) * 180 / Math.PI;
    }
    const cand = [];
    for (let i = 0; i < n; i++) {
      if (ang[i] >= minDeg && ang[i] >= ang[(i - 1 + n) % n] && ang[i] >= ang[(i + 1) % n]) cand.push(i);
    }
    cand.sort((a, b) => ang[b] - ang[a]);
    const picked = [];
    for (const i of cand) {                      // 가까이 붙은 후보는 하나로 (seam 근처 이중 꺾임 등)
      if (picked.every(j => { const d = Math.abs(i - j); return Math.min(d, n - d) >= minSep; })) picked.push(i);
    }
    return {idx: picked, ang};
  }

  // 도형이 가장 꼭 맞는 (회전한) 상자를 얼마나 채우는지: 사각형 ≈ 0.95~1, 원·타원 ≈ 0.785, 삼각형 ≈ 0.5
  // 모서리가 둥글거나 변이 볼록한 손그림 사각형도 높게 나와서, 꼭짓점 수만 볼 때보다 훨씬 안정적이다
  function boxFill(ring, area) { return boxInfo(ring, area).fill; }
  function boxInfo(ring, area) {
    let best = Infinity, bw = 0, bh = 0;
    for (let deg = 0; deg < 90; deg += 3) {
      const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of ring) { const x = p.x * c - p.y * s, y = p.x * s + p.y * c; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const a2 = (x1 - x0) * (y1 - y0);
      if (a2 < best) { best = a2; bw = x1 - x0; bh = y1 - y0; }
    }
    return {fill: area / (best || 1), thin: Math.min(bw, bh) / (Math.max(bw, bh) || 1)};
  }

  function classifyClosed(loop, o) {
    const ring = smoothRing(resampleClosed(loop, 64));
    const area = polyArea(ring);
    let per = 0; for (let i = 0; i < ring.length; i++) per += dist(ring[i], ring[(i + 1) % ring.length]);
    const round = 4 * Math.PI * area / (per * per || 1);
    const box = boxInfo(ring, area), fill = box.fill;
    // 아주 길쭉한 도형: 짧은 변의 두 꼭짓점이 하나로 뭉치지 않게 더 촘촘히 보고 찾음
    const fine = box.thin < 0.4 ? smoothRing(resampleClosed(loop, 160)) : null;
    const c = fine ? findCorners(fine, 3, o.cornerDeg, 4) : findCorners(ring, 4, o.cornerDeg, 7);
    if (fine) c.idx = c.idx.map(i => Math.round(i * ring.length / fine.length) % ring.length);
    const corners = c.idx.length;
    let name = 'circle';
    // 삼각형은 상자를 절반쯤만 채움 (≈0.5). 꼭짓점 3개가 잡혀도 상자를 꽉 채우면 (오각형 화살표 등) 삼각형이 아님
    if (corners === 3 && round < 0.8 && fill < o.triMaxFill) name = 'triangle';
    else if (corners === 4 && round < 0.9) name = 'square';
    // 꼭짓점이 뭉개져도 상자를 꽉 채우면 사각형 (모서리가 둥글거나 변이 볼록한 손그림)
    else if (fill >= o.squareFill || (fill >= o.squareFillCorners && corners >= 3 && corners <= 5)) name = 'square';
    // 모서리가 둥글어 꼭짓점이 잘 안 잡힌 삼각형: 상자를 절반쯤만 채움 (삼각형 ≈ 0.5, 원 ≈ 0.79)
    else if (fill <= o.triFill && corners <= 3) name = 'triangle';
    return {name, round, corners, fill, ring, cornerPts: c.idx.map(i => ring[i])};
  }

  // 급하게 반대로 꺾인 횟수 (열린 선)
  function countReversals(pts, len, o) {
    const n = Math.max(16, Math.min(96, Math.round(len / 4)));
    const p = resample(pts, n), k = 2;
    const ang = new Array(n).fill(0);
    for (let i = k; i < n - k - 1; i++) {           // 점 i와 i+1 사이의 꺾임 (findCorners와 같은 방식)
      const a = p[i - k], b = p[i], c = p[i + 1], d = p[i + 1 + k];
      ang[i] = Math.abs(wrap(Math.atan2(d.y - c.y, d.x - c.x) - Math.atan2(b.y - a.y, b.x - a.x))) * 180 / Math.PI;
    }
    // 지그재그는 꺾이는 방향이 번갈아 바뀜 (덜 닫힌 사각형처럼 한쪽으로만 꺾이면 세지 않음)
    const sideOf = i => { const a = p[i - k], b = p[i], c = p[i + 1], d = p[i + 1 + k]; return Math.sign(wrap(Math.atan2(d.y - c.y, d.x - c.x) - Math.atan2(b.y - a.y, b.x - a.x))); };
    let count = 0, lastI = -99, lastSide = 0;
    const peaks = [];
    for (let i = k; i < n - k - 1; i++) {
      if (ang[i] >= o.zigzagDeg && ang[i] >= ang[i - 1] && ang[i] >= ang[i + 1] && i - lastI >= 3) {
        const side = sideOf(i);
        if (side === lastSide) continue;
        count++; lastI = i; lastSide = side; peaks.push(p[i]);
      }
    }
    return {count, peaks};
  }

  /** 한 획 분석. pts: [{x,y}...] (정밀 좌표), opts: 기준값 덮어쓰기 */
  function analyze(pts, opts) {
    const o = Object.assign({}, DEFAULTS, opts || {});
    if (!pts || pts.length < 3) return {type: 'none'};
    const len = pathLen(pts);
    if (len < o.minLen) return {type: 'none', len};

    const turn = totalTurn(pts, len), turnDeg = Math.abs(turn) * 180 / Math.PI;
    let loop = null, closedBy = null;
    if (len > o.loopMinLen) {
      loop = findSelfLoop(pts, o);
      if (loop) closedBy = 'cross';
      if (!loop) {
        const gap = dist(pts[0], pts[pts.length - 1]);
        if (gap < Math.max(o.closeGap, len * o.closeGapRatio)) { loop = trimClose(pts, len, o); closedBy = 'gap'; }
        else if (turnDeg >= o.closeTurnDeg) { loop = trimClose(pts, len, o); closedBy = 'turn'; }
        // 거의 다 그리고 조금 덜 닫은 도형 (삼각형의 마지막 변을 덜 그음 등): 많이 돌았고 끝이 꽤 가까움
        else if (turnDeg >= o.nearCloseTurnDeg && gap < len * o.nearCloseRatio) { loop = pts.slice(); closedBy = 'near'; }
        if (loop && (loop.length < 3 || polyArea(loop) <= o.loopMinArea || pathLen(loop) <= o.loopMinLen)) { loop = null; closedBy = null; }
      }
    }
    if (loop) {
      const r = classifyClosed(loop, o);
      return {type: r.name, closed: true, closedBy, poly: loop, len, turnDeg, round: r.round, corners: r.corners, fill: r.fill,
        ring: r.ring, cornerPts: r.cornerPts};
    }
    const straightness = dist(pts[0], pts[pts.length - 1]) / len;
    if (straightness > o.straight) return {type: 'slash', closed: false, line: pts, len, turnDeg, straightness, reversals: 0};
    const rv = countReversals(pts, len, o);
    return {type: rv.count >= o.zigzagTurns ? 'zigzag' : 'slash', closed: false, line: pts, len, turnDeg, straightness,
      reversals: rv.count, cornerPts: rv.peaks};
  }

  return {analyze, resample, resampleClosed, pathLen, polyArea, DEFAULTS};
})();

if (typeof module !== 'undefined') module.exports = Recognizer;
