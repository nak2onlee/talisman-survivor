"use strict";
/* =========================================================================
   hazards.js — 먹물 탄과 먹 얼룩 (2막)
   - 먹물 탄: 먹물 요괴가 뱉음. 맞으면 체력 -1. 일필·뇌부 선이나 봉인진·금줄 안에 들면 지워진다.
   - 먹 얼룩: 먹물 탄이 떨어진 자리, 스승의 그림자가 흉내 낸 부적 자국.
     밟고 있으면 먹물이 빠져나간다 (체력은 깎지 않음).
   ========================================================================= */
const Hazards = (() => {
  let shots = [], stains = [];
  let drainMsgT = 0, draining = false;
  const blobCache = {};

  function shoot(x, y, vx, vy) {
    shots.push({x, y, vx, vy, t: 0});
    Sfx.spit();
  }
  /** 얼룩: 반지름 r, 지속 life초 */
  function stain(x, y, r, life) {
    if (stains.length >= CFG.hazard.maxStains) stains.shift();
    stains.push({x, y, r, t: life, max: life, seed: (Math.random() * 1000) | 0});
  }

  // 먹 얼룩 그림: 보랏빛 먹이 번진 둥근 자국 (반지름별로 몇 가지 모양을 캐시)
  function blob(r, seed) {
    const key = r + ':' + (seed % 4);
    if (blobCache[key]) return blobCache[key];
    const s = r * 2 + 6, c = makeCanvas(s, s), g = c.getContext('2d'), rnd = seeded(seed % 4 * 977 + r);
    const o = s / 2;
    const bumps = Array.from({length: 7}, () => rnd() * 0.25);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const dx = x + 0.5 - o, dy = (y + 0.5 - o) / 0.62, a = Math.atan2(dy, dx), d = Math.hypot(dx, dy);
      const edge = r * (0.85 + bumps[((a + Math.PI) / TAU * 7) | 0]);
      if (d < edge - 2) { g.fillStyle = (x + y) % 2 ? PAL.Q : PAL.ink; g.fillRect(x, y, 1, 1); }
      else if (d < edge) { if ((x + y) % 2 === 0) { g.fillStyle = PAL.q; g.fillRect(x, y, 1, 1); } }
    }
    // 튄 방울
    for (let k = 0; k < 5; k++) {
      const a = rnd() * TAU, d = r + 1 + rnd() * 3;
      g.fillStyle = PAL.Q; g.fillRect(Math.round(o + Math.cos(a) * d), Math.round(o + Math.sin(a) * d * 0.62), 1, 1);
    }
    return (blobCache[key] = c);
  }

  function update(dt, P) {
    const H = CFG.hazard;
    // 먹물 탄
    for (const s of shots) {
      if (s.gone) continue;                          // 수호 부적에 막힌 탄
      s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt;
      if (Math.hypot(P.x - s.x, P.y - 8 - s.y) < H.shotR + CFG.player.radius) {
        s.gone = true;
        Game.hurtPlayer();
        FX.burst(s.x, s.y, 10, [PAL.Q, PAL.ink, PAL.U], 50, 0.4);
      } else if (s.t > H.shotLife) {
        s.gone = true;
        stain(s.x, s.y + 4, H.shotStain.r, H.shotStain.life);           // 떨어진 자리에 얼룩
        FX.burst(s.x, s.y, 6, [PAL.Q, PAL.ink], 30, 0.3);
      }
    }
    if (shots.some(s => s.gone)) shots = shots.filter(s => !s.gone);
    // 먹 얼룩: 밟으면 먹물이 빠져나감
    draining = false;
    for (const st of stains) {
      st.t -= dt;
      const dx = (P.x - st.x) / st.r, dy = (P.y - 2 - st.y) / (st.r * 0.62);
      if (dx * dx + dy * dy < 1) draining = true;
    }
    stains = stains.filter(s => s.t > 0);
    if (draining) {
      Game.ink = Math.max(0, Game.ink - H.drain * dt);
      if (Math.random() < 0.5) FX.particle(P.x + rand(-6, 6), P.y - 4, rand(-10, 10), 25, 0.4, PAL.Q);   // 먹물이 발밑으로 흘러내림
      if ((drainMsgT -= dt) <= 0) { UI.cursorMsg('먹물이 빠져나간다!', PAL.U); drainMsgT = 2.5; }
    } else drainMsgT = Math.min(drainMsgT, 0.3);
  }

  // 일필·뇌부: 선 가까이의 먹물 탄을 지움
  function cutByLine(line, width) {
    let n = 0;
    for (const s of shots) if (!s.gone && distToPolyline(s.x, s.y, line) < width + H_R()) { s.gone = true; n++; FX.burst(s.x, s.y, 6, [PAL.white, PAL.Q], 40, 0.3); }
    if (n) shots = shots.filter(s => !s.gone);
    return n;
  }
  // 봉인진·금줄: 안의 먹물 탄을 지움
  function cutByPoly(poly) {
    let n = 0;
    for (const s of shots) if (!s.gone && pointInPoly(s.x, s.y, poly)) { s.gone = true; n++; FX.burst(s.x, s.y, 6, [PAL.red3, PAL.Q], 40, 0.3); }
    if (n) shots = shots.filter(s => !s.gone);
    return n;
  }
  const H_R = () => CFG.hazard.shotR;

  function drawStains(g, cx, cy) {
    for (const s of stains) {
      const sx = Math.round(s.x - cx), sy = Math.round(s.y - cy);
      if (sx < -40 || sy < -40 || sx > W + 40 || sy > H + 40) continue;
      if (s.t < 0.8 && ((s.t * 16) | 0) % 2) continue;                   // 마르며 깜빡임
      const img = blob(s.r, s.seed);
      g.globalAlpha = Math.min(1, 0.5 + s.t / s.max);
      g.drawImage(img, sx - (img.width >> 1), sy - (img.height >> 1));
      g.globalAlpha = 1;
    }
  }
  function drawShots(g, cx, cy, t) {
    for (const s of shots) {
      if (s.gone) continue;
      const sx = Math.round(s.x - cx), sy = Math.round(s.y - cy);
      if (sx < -10 || sy < -10 || sx > W + 10 || sy > H + 10) continue;
      g.fillStyle = 'rgba(28,26,36,0.35)'; g.fillRect(sx - 2, sy + 7, 5, 1);
      pxRect(g, sx - 3, sy - 2, 7, 5, PAL.ink); pxRect(g, sx - 2, sy - 3, 5, 7, PAL.ink);
      pxRect(g, sx - 2, sy - 2, 5, 5, ((t * 10) | 0) % 2 ? PAL.Q : PAL.q);
      pxRect(g, sx - 1, sy - 1, 1, 1, PAL.U);
      // 꼬리
      const L = Math.hypot(s.vx, s.vy) || 1;
      for (let k = 1; k <= 3; k++) { g.fillStyle = PAL.Q; g.fillRect(Math.round(sx - s.vx / L * (k * 3 + 2)), Math.round(sy - s.vy / L * (k * 3 + 2)), 1, 1); }
    }
  }
  function clear() { shots = []; stains = []; draining = false; }
  return {shoot, stain, update, cutByLine, cutByPoly, drawStains, drawShots, clear,
    get draining() { return draining; }, get shots() { return shots; }, get stains() { return stains; }};
})();
