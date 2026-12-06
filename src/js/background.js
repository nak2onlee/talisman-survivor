"use strict";
/* =========================================================================
   background.js — 막별 배경
   1막 "밤의 마을 어귀": 어둡게 가라앉은 한지 위에 먹으로 그린 길·돌·풀·돌담·등불
   2막 "버려진 사찰": 금 간 박석 마당, 무너진 석탑, 흩어진 기와, 석등, 무너진 담
   3막 "묵귀의 골짜기": 먹물이 번진 어두운 골짜기, 먹 웅덩이, 바위, 마른 나무, 붉게 갈라진 틈
   맵 전체(1920×1080)를 막마다 한 번만 그려 두고 매 프레임 필요한 부분만 복사한다.
   ========================================================================= */
const Background = (() => {
  let world = null, vignette = null;
  const worlds = {};

  /** act 막의 배경으로 바꿈 (처음이면 그림) */
  function build(act = 1) {
    act = Math.min(act, 3);                       // 무한 모드는 3막 골짜기에서
    if (!worlds[act]) worlds[act] = act === 3 ? buildValley() : act === 2 ? buildTemple() : buildVillage();
    world = worlds[act];
    if (!vignette) vignette = buildVignette();
  }

  // 공통: 한지 바탕 + 섬유 결
  function paperBase(g, w, h, rnd, dot) {
    g.fillStyle = PAL.paper; g.fillRect(0, 0, w, h);
    for (let i = 0; i < w * h / 60; i++) dot(rnd() * w, rnd() * h, rnd() < 0.6 ? PAL.paper2 : PAL.paper3);
    for (let i = 0; i < w * h / 2500; i++) {
      let x = rnd() * w, y = rnd() * h;
      for (let k = 0; k < 8; k++) { dot(x, y, PAL.paperHi); x += 1; y += rnd() < 0.3 ? 1 : 0; }
    }
  }
  // 먹 외곽선 작은 돌
  function stoneFn(g) {
    return (x, y, s) => {
      x |= 0; y |= 0;
      g.fillStyle = PAL.ink2; g.fillRect(x, y, s + 2, s); g.fillRect(x + 1, y - 1, s, s + 2);
      g.fillStyle = PAL.C; g.fillRect(x + 1, y, s, s); g.fillStyle = PAL.c; g.fillRect(x + 1, y, Math.max(1, s - 1), 1);
    };
  }
  // 등불·석등 빛 번짐 (디더링 점)
  function glow(g, rnd, dot, x, y, r, n, inner, outer) {
    for (let k = 0; k < n; k++) {
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * r;
      if (((x + Math.cos(a) * d) | 0) % 2 === ((y + Math.sin(a) * d) | 0) % 2) dot(x + Math.cos(a) * d, y + Math.sin(a) * d, d < r * 0.45 ? inner : outer);
    }
  }

  function buildVillage() {
    const {w, h} = CFG.world;
    const world = makeCanvas(w, h);
    const g = world.getContext('2d'), rnd = seeded(20261204);
    const dot = (x, y, c, s = 1) => { g.fillStyle = c; g.fillRect(x | 0, y | 0, s, s); };

    paperBase(g, w, h, rnd, dot);
    // 얼룩 (어두운 땅)
    for (let i = 0; i < 70; i++) {
      const cx = rnd() * w, cy = rnd() * h, r = 20 + rnd() * 60;
      for (let k = 0; k < r * 6; k++) {
        const a = rnd() * TAU, d = Math.sqrt(rnd()) * r;
        dot(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.6, rnd() < 0.7 ? PAL.paper3 : PAL.paper4);
      }
    }
    // 마을로 이어지는 흙길 (아래 → 위, 가운데에서 갈라짐)
    const road = (pts, width) => {
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], L = Math.hypot(b.x - a.x, b.y - a.y);
        for (let s = 0; s < L; s += 2) {
          const x = lerp(a.x, b.x, s / L), y = lerp(a.y, b.y, s / L);
          for (let k = 0; k < width * 0.8; k++) {
            const ox = (rnd() - 0.5) * width * 2, oy = (rnd() - 0.5) * width * 2;
            if (ox * ox + oy * oy < width * width) dot(x + ox, y + oy, rnd() < 0.8 ? PAL.paper4 : PAL.paper3);
          }
        }
      }
    };
    road([{x: 960, y: 1090}, {x: 940, y: 820}, {x: 980, y: 560}, {x: 950, y: 300}, {x: 1000, y: -10}], 26);
    road([{x: 975, y: 560}, {x: 1300, y: 500}, {x: 1600, y: 560}, {x: 1930, y: 520}], 18);
    road([{x: 960, y: 640}, {x: 600, y: 700}, {x: 300, y: 640}, {x: -10, y: 680}], 18);

    const stone = stoneFn(g);
    for (let i = 0; i < 260; i++) stone(rnd() * w, rnd() * h, 1 + (rnd() * 3 | 0));
    // 풀 (먹으로 짧게 친 획)
    for (let i = 0; i < 900; i++) {
      const x = rnd() * w | 0, y = rnd() * h | 0, c = rnd() < 0.5 ? PAL.ink2 : PAL.inkWash;
      g.fillStyle = c; g.fillRect(x, y, 1, 2); g.fillRect(x - 1, y - 1, 1, 1); g.fillRect(x + 2, y - 1, 1, 2);
    }
    // 낙엽
    for (let i = 0; i < 160; i++) dot(rnd() * w, rnd() * h, rnd() < 0.5 ? PAL.red2 : PAL.M, 2);

    // 맵 가장자리 돌담
    const wallRow = (y0, horizontal, len) => {
      for (let i = 0; i < len; i += 7) {
        const s = 5 + (rnd() * 3 | 0);
        if (horizontal) stone(i, y0 + (rnd() * 3 | 0), s); else stone(y0 + (rnd() * 3 | 0), i, s);
      }
    };
    for (let k = 0; k < 3; k++) { wallRow(2 + k * 6, true, w); wallRow(h - 10 - k * 6, true, w); wallRow(2 + k * 6, false, h); wallRow(w - 10 - k * 6, false, h); }

    // 장승 한 쌍 (마을 어귀 표시) — 길 양옆, 바닥에 그려진 낮은 그림
    const jangseung = (x, y) => {
      g.fillStyle = PAL.ink; g.fillRect(x - 5, y - 26, 10, 30);
      g.fillStyle = PAL.A; g.fillRect(x - 4, y - 25, 8, 28);
      g.fillStyle = PAL.ink; g.fillRect(x - 3, y - 20, 2, 2); g.fillRect(x + 1, y - 20, 2, 2); g.fillRect(x - 2, y - 14, 4, 1);
      g.fillStyle = PAL.red; g.fillRect(x - 4, y - 25, 8, 3);
    };
    jangseung(900, 980); jangseung(1020, 980);

    // 밤: 전체를 차가운 남색으로 한 번 눌러 줌 (등불은 그 위에 그려서 빛나 보이게)
    g.fillStyle = 'rgba(26,28,52,0.24)'; g.fillRect(0, 0, w, h);

    // 등불 (붉은 빛 번짐은 디더링 점으로)
    // 아이템(약초·보물)과 헷갈리지 않게: 기둥에 매달린 키 큰 실루엣, 빨강 대신 바랜 한지색
    const lantern = (x, y) => {
      glow(g, rnd, dot, x, y, 26, 220, PAL.gold, PAL.c);
      g.fillStyle = PAL.ink; g.fillRect(x - 1, y + 4, 2, 16); g.fillRect(x - 4, y + 19, 8, 2);   // 나무 기둥과 받침
      g.fillRect(x - 5, y - 7, 10, 2);                                                            // 지붕
      g.fillRect(x - 4, y - 5, 8, 10);                                                            // 등 몸통 테두리
      g.fillStyle = PAL.c; g.fillRect(x - 3, y - 4, 6, 8);                                        // 바랜 한지
      g.fillStyle = PAL.y; g.fillRect(x - 3, y - 1, 6, 1); g.fillRect(x - 3, y + 2, 6, 1);        // 살
    };
    for (const [x, y] of [[880, 900], [1040, 900], [700, 640], [1250, 520], [960, 330], [400, 300], [1500, 820], [300, 900], [1650, 250]]) lantern(x, y);
    return world;
  }

  // ---------- 3막: 묵귀의 골짜기 (먹물이 번져 거의 검은 땅, 붉은 틈만 희미하게 빛남)
  function buildValley() {
    const {w, h} = CFG.world;
    const world = makeCanvas(w, h);
    const g = world.getContext('2d'), rnd = seeded(20261206);
    const dot = (x, y, c, s = 1) => { g.fillStyle = c; g.fillRect(x | 0, y | 0, s, s); };
    const stone = stoneFn(g);
    paperBase(g, w, h, rnd, dot);
    // 땅 전체를 먹으로 적심
    g.fillStyle = 'rgba(52,42,66,0.38)'; g.fillRect(0, 0, w, h);
    // 먹 웅덩이: 번진 가장자리
    const pool = (cx, cy, r) => {
      for (let k = 0; k < r * r * 1.4; k++) {
        const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * (0.8 + rnd() * 0.3);
        dot(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.6, d < r * 0.7 ? PAL.ink : rnd() < 0.5 ? PAL.Q : PAL.ink2);
      }
      for (let k = 0; k < 6; k++) dot(cx + (rnd() - 0.5) * r * 2.4, cy + (rnd() - 0.5) * r * 1.4, PAL.Q, 2);   // 튄 방울
      dot(cx - r * 0.3, cy - r * 0.15, PAL.U, 2);                                                         // 번들거림
    };
    for (let i = 0; i < 60; i++) pool(rnd() * w, rnd() * h, 8 + rnd() * 26);
    // 붉게 갈라진 땅 틈 (희미한 빛)
    const crack = (x, y, len) => {
      let a = rnd() * TAU;
      for (let k = 0; k < len; k++) {
        a += (rnd() - 0.5) * 0.8; x += Math.cos(a) * 2; y += Math.sin(a) * 2;
        dot(x, y, k % 5 ? PAL.red2 : PAL.red, 2);
        if (rnd() < 0.08) crack(x, y, len * 0.3 | 0);
      }
    };
    for (let i = 0; i < 26; i++) crack(rnd() * w, rnd() * h, 20 + rnd() * 30 | 0);
    // 바위 무더기
    for (let i = 0; i < 70; i++) {
      const x = rnd() * w, y = rnd() * h;
      for (let k = 0; k < 4; k++) stone(x + rnd() * 16, y + rnd() * 10, 3 + (rnd() * 6 | 0));
    }
    // 마른 나무 (먹 실루엣)
    const tree = (x, y) => {
      g.fillStyle = PAL.ink;
      g.fillRect(x, y - 30, 3, 32);
      const branch = (bx, by, a, L) => { for (let k = 0; k < L; k++) { bx += Math.cos(a); by += Math.sin(a); g.fillRect(bx | 0, by | 0, 2, 1); a += (rnd() - 0.5) * 0.3; if (k === (L * 0.6 | 0) && L > 6) branch(bx, by, a + (rnd() < 0.5 ? 0.7 : -0.7), L * 0.5 | 0); } };
      for (let k = 0; k < 4; k++) branch(x + 1, y - 18 - k * 4, -Math.PI / 2 + (k % 2 ? 0.8 : -0.8) + (rnd() - 0.5) * 0.3, 10 + rnd() * 8 | 0);
    };
    for (let i = 0; i < 22; i++) tree(rnd() * w | 0, rnd() * h | 0);
    // 맵 가장자리: 검은 절벽
    for (let k = 0; k < 4; k++) {
      for (let x = 0; x < w; x += 6) { stone(x, 2 + k * 7 + (rnd() * 3 | 0), 6 + (rnd() * 3 | 0)); stone(x, h - 12 - k * 7, 6 + (rnd() * 3 | 0)); }
      for (let y = 0; y < h; y += 6) { stone(2 + k * 7, y, 6 + (rnd() * 3 | 0)); stone(w - 12 - k * 7, y, 6 + (rnd() * 3 | 0)); }
    }
    // 밤: 보랏빛 검정으로 짙게
    g.fillStyle = 'rgba(30,22,44,0.22)'; g.fillRect(0, 0, w, h);
    // 도깨비불 (푸른 빛) 몇 개
    // 혼 구슬(푸른빛)과 헷갈리지 않게 보랏빛으로, 가운데 흰 점 없이 흐리게
    for (const [x, y] of [[420, 260], [1500, 300], [300, 820], [1600, 840], [960, 180], [960, 900]]) {
      glow(g, rnd, dot, x, y, 18, 110, PAL.U, PAL.q);
    }
    return world;
  }

  // ---------- 2막: 버려진 사찰 (먹빛이 더 짙고 보랏빛으로 가라앉은 밤)
  function buildTemple() {
    const {w, h} = CFG.world;
    const world = makeCanvas(w, h);
    const g = world.getContext('2d'), rnd = seeded(20261205);
    const dot = (x, y, c, s = 1) => { g.fillStyle = c; g.fillRect(x | 0, y | 0, s, s); };
    const stone = stoneFn(g);
    paperBase(g, w, h, rnd, dot);
    // 이끼 낀 땅 (짙은 얼룩)
    for (let i = 0; i < 90; i++) {
      const cx = rnd() * w, cy = rnd() * h, r = 20 + rnd() * 70;
      for (let k = 0; k < r * 6; k++) {
        const a = rnd() * TAU, d = Math.sqrt(rnd()) * r;
        dot(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.6, rnd() < 0.6 ? PAL.paper3 : rnd() < 0.5 ? PAL.paper4 : '#6f7a62');
      }
    }
    // 박석 마당: 금 가고 빠진 돌판
    const yard = {x0: 500, y0: 330, x1: 1420, y1: 820};
    // 돌판은 바탕과 비슷한 톤으로 낮게: 요괴가 묻히지 않게 이음매만 살짝 보임
    const slab = (x, y, sw, sh) => {
      g.fillStyle = '#7d7462'; g.fillRect(x, y, sw, sh);
      g.fillStyle = rnd() < 0.5 ? PAL.paper2 : '#9a8f79'; g.fillRect(x + 1, y + 1, sw - 2, sh - 2);
      g.fillStyle = PAL.paperHi; g.fillRect(x + 1, y + 1, Math.round((sw - 3) * rnd()), 1);
      if (rnd() < 0.2) {                            // 금
        let cx = x + 3 + rnd() * (sw - 6), cy = y + 1;
        g.fillStyle = PAL.paper4;
        while (cy < y + sh - 1) { g.fillRect(cx | 0, cy | 0, 1, 1); cy += 1; cx += rnd() < 0.5 ? -1 : 1; cx = clamp(cx, x + 1, x + sw - 2); }
      }
      if (rnd() < 0.3) for (let k = 0; k < 5; k++) dot(x + rnd() * sw, y + sh - 1 - rnd() * 3, '#6f7a62');   // 틈새 이끼
    };
    for (let y = yard.y0; y < yard.y1; y += 21) {
      const off = ((y - yard.y0) / 21) % 2 ? 16 : 0;
      for (let x = yard.x0 - off; x < yard.x1; x += 32) {
        const edge = Math.min(x - yard.x0, yard.x1 - x, y - yard.y0, yard.y1 - y);
        if (edge < 50 && rnd() < 0.5) continue;     // 가장자리는 듬성듬성 빠짐
        if (rnd() < 0.08) continue;                  // 빠진 돌
        slab(x, y, 31, 20);
      }
    }
    // 마당으로 오르는 돌길 (아래쪽)
    for (let y = yard.y1; y < h; y += 21) for (let x = 912; x < 1010; x += 32) if (rnd() < 0.8) slab(x + ((y / 21) % 2 ? 16 : 0), y, 31, 20);
    // 법당 터: 위쪽 기단과 주춧돌만 남음
    g.fillStyle = PAL.ink2; g.fillRect(700, 150, 520, 120);
    g.fillStyle = PAL.A; g.fillRect(702, 152, 516, 116);
    g.fillStyle = PAL.a; for (let x = 702; x < 1218; x += 2) g.fillRect(x, 266, 1, 2);
    for (let k = 0; k < 3; k++) { g.fillStyle = PAL.ink2; g.fillRect(900 + k * 4, 270 + k * 18, 120 - k * 8, 16); g.fillStyle = PAL.C; g.fillRect(901 + k * 4, 271 + k * 18, 118 - k * 8, 14); }   // 돌계단
    for (let x = 740; x <= 1180; x += 88) for (const y of [180, 236]) {       // 주춧돌
      g.fillStyle = PAL.ink; g.fillRect(x - 7, y - 5, 14, 11);
      g.fillStyle = PAL.c; g.fillRect(x - 6, y - 4, 12, 9); g.fillStyle = PAL.C; g.fillRect(x - 6, y + 2, 12, 3);
      if (rnd() < 0.4) { g.fillStyle = PAL.Z; g.fillRect(x - 4, y - 18, 8, 14); g.fillStyle = PAL.M; g.fillRect(x - 3, y - 17, 6, 12); }   // 부러진 기둥
    }
    // 무너진 석탑 (마당 가운데)
    const pagoda = (x, y) => {
      for (let k = 0; k < 3; k++) {
        const s = 46 - k * 12, yy = y - k * 14;
        g.fillStyle = PAL.ink; g.fillRect(x - s / 2 - 1, yy - 7, s + 2, 12);
        g.fillStyle = PAL.c; g.fillRect(x - s / 2, yy - 6, s, 4);
        g.fillStyle = PAL.C; g.fillRect(x - s / 2, yy - 2, s, 6);
        g.fillStyle = PAL.ink2; g.fillRect(x - s / 2 + 3, yy, s - 6, 1);
      }
      for (let k = 0; k < 8; k++) stone(x + 30 + rnd() * 30, y + rnd() * 20 - 10, 3 + (rnd() * 4 | 0));   // 떨어진 탑돌
    };
    pagoda(960, 560);
    // 깨진 기와 조각
    for (let i = 0; i < 140; i++) {
      const x = rnd() * w | 0, y = rnd() * h | 0, len = 4 + (rnd() * 4 | 0);
      g.fillStyle = PAL.ink; g.fillRect(x - 1, y - 1, len + 2, 4);
      g.fillStyle = PAL.ink3; g.fillRect(x, y, len, 2); g.fillStyle = PAL.ink2; g.fillRect(x, y + 1, len, 1);
    }
    for (let i = 0; i < 200; i++) stone(rnd() * w, rnd() * h, 1 + (rnd() * 3 | 0));
    // 웃자란 풀
    for (let i = 0; i < 1300; i++) {
      const x = rnd() * w | 0, y = rnd() * h | 0;
      if (x > yard.x0 + 40 && x < yard.x1 - 40 && y > yard.y0 + 30 && y < yard.y1 - 30 && rnd() < 0.85) continue;
      g.fillStyle = rnd() < 0.5 ? '#4b5545' : PAL.inkWash;
      g.fillRect(x, y, 1, 3); g.fillRect(x - 1, y - 1, 1, 2); g.fillRect(x + 2, y - 2, 1, 3);
    }
    for (let i = 0; i < 70; i++) dot(rnd() * w, rnd() * h, rnd() < 0.5 ? PAL.red2 : PAL.M, 2);
    // 무너진 흙담 + 기와 지붕 (가장자리)
    const wall = (x, y, horizontal, len) => {
      for (let i = 0; i < len; i += 10) {
        if (rnd() < 0.12) continue;                  // 무너진 틈
        const px = horizontal ? x + i : x, py = horizontal ? y : y + i;
        g.fillStyle = PAL.ink; g.fillRect(px, py, horizontal ? 11 : 16, horizontal ? 16 : 11);
        g.fillStyle = PAL.A; g.fillRect(px + 1, py + 1, horizontal ? 9 : 14, horizontal ? 14 : 9);
        g.fillStyle = PAL.ink2; g.fillRect(px + 1, py + 1, horizontal ? 9 : 4, horizontal ? 4 : 9);   // 기와
        if (rnd() < 0.3) stone(px + rnd() * 8, py + rnd() * 8, 2 + (rnd() * 3 | 0));
      }
    };
    wall(0, 2, true, w); wall(0, h - 18, true, w); wall(2, 0, false, h); wall(w - 18, 0, false, h);

    // 밤: 보랏빛으로 짙게 눌러 줌
    g.fillStyle = 'rgba(34,22,52,0.34)'; g.fillRect(0, 0, w, h);

    // 석등: 희미한 빛
    const lantern = (x, y) => {
      glow(g, rnd, dot, x, y - 4, 22, 160, PAL.gold, PAL.A);
      g.fillStyle = PAL.ink; g.fillRect(x - 5, y - 12, 11, 18);
      g.fillStyle = PAL.c; g.fillRect(x - 4, y - 11, 9, 3); g.fillRect(x - 3, y - 2, 7, 7);
      g.fillStyle = PAL.gold; g.fillRect(x - 2, y - 7, 5, 4);
      g.fillStyle = PAL.C; g.fillRect(x - 4, y + 4, 9, 2);
    };
    for (const [x, y] of [[520, 360], [1400, 360], [520, 800], [1400, 800], [960, 420], [300, 200], [1650, 900], [250, 900], [1700, 220]]) lantern(x, y);
    // 꺼진 촛대 자리의 붉은 부적 조각 (스승의 흔적)
    // 아이템과 헷갈리지 않게: 바닥에 납작하게 눌어붙은 바랜 종이 (밝은 색·테두리 없이)
    for (const [x, y] of [[760, 300], [1180, 640], [640, 720], [1300, 420]]) {
      g.fillStyle = PAL.paper4; g.fillRect(x - 5, y - 1, 10, 4); g.fillRect(x - 3, y - 2, 5, 1);
      g.fillStyle = PAL.r; g.fillRect(x - 2, y, 4, 1); g.fillRect(x - 1, y + 1, 1, 1);
      g.fillStyle = PAL.ink2; g.fillRect(x - 5, y + 3, 10, 1);
    }
    return world;
  }

  // 화면 가장자리를 어둡게 (밤 분위기). 체크무늬 디더링으로 단계 표현
  function buildVignette() {
    const c = makeCanvas(W, H), g = c.getContext('2d');
    const bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
    g.fillStyle = PAL.night;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = (x - W / 2) / (W / 2), dy = (y - H / 2) / (H / 2);
      const d = Math.sqrt(dx * dx * 0.8 + dy * dy * 1.1);
      const v = clamp((d - 0.62) / 0.6, 0, 1) * 16;
      if (bayer[y & 3][x & 3] < v) g.fillRect(x, y, 1, 1);
    }
    return c;
  }

  function draw(g, cx, cy) {
    g.drawImage(world, cx, cy, W, H, 0, 0, W, H);
  }
  function drawVignette(g) { g.globalAlpha = 0.55; g.drawImage(vignette, 0, 0); g.globalAlpha = 1; }
  return {build, draw, drawVignette};
})();
