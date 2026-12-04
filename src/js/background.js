"use strict";
/* =========================================================================
   background.js — 1막 배경 "밤의 마을 어귀"
   어둡게 가라앉은 한지 위에 먹으로 그린 길·돌·풀·돌담·등불.
   맵 전체(1920×1080)를 한 번만 그려 두고 매 프레임 필요한 부분만 복사한다.
   ========================================================================= */
const Background = (() => {
  let world = null, vignette = null;

  function build() {
    const {w, h} = CFG.world;
    world = makeCanvas(w, h);
    const g = world.getContext('2d'), rnd = seeded(20261204);
    const dot = (x, y, c, s = 1) => { g.fillStyle = c; g.fillRect(x | 0, y | 0, s, s); };

    // 한지 바탕 + 섬유 결
    g.fillStyle = PAL.paper; g.fillRect(0, 0, w, h);
    for (let i = 0; i < w * h / 60; i++) dot(rnd() * w, rnd() * h, rnd() < 0.6 ? PAL.paper2 : PAL.paper3);
    for (let i = 0; i < w * h / 2500; i++) {
      let x = rnd() * w, y = rnd() * h;
      for (let k = 0; k < 8; k++) { dot(x, y, PAL.paperHi); x += 1; y += rnd() < 0.3 ? 1 : 0; }
    }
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

    // 먹 외곽선 작은 돌
    const stone = (x, y, s) => {
      x |= 0; y |= 0;
      g.fillStyle = PAL.ink2; g.fillRect(x, y, s + 2, s); g.fillRect(x + 1, y - 1, s, s + 2);
      g.fillStyle = PAL.C; g.fillRect(x + 1, y, s, s); g.fillStyle = PAL.c; g.fillRect(x + 1, y, Math.max(1, s - 1), 1);
    };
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
    const lantern = (x, y) => {
      for (let k = 0; k < 220; k++) {
        const a = rnd() * TAU, d = Math.sqrt(rnd()) * 26;
        if (((x + Math.cos(a) * d) | 0) % 2 === ((y + Math.sin(a) * d) | 0) % 2) dot(x + Math.cos(a) * d, y + Math.sin(a) * d, d < 12 ? PAL.gold : PAL.c);
      }
      g.fillStyle = PAL.ink; g.fillRect(x - 3, y - 4, 7, 9); g.fillStyle = PAL.red; g.fillRect(x - 2, y - 3, 5, 7);
      g.fillStyle = PAL.gold; g.fillRect(x - 1, y - 1, 3, 3);
    };
    for (const [x, y] of [[880, 900], [1040, 900], [700, 640], [1250, 520], [960, 330], [400, 300], [1500, 820], [300, 900], [1650, 250]]) lantern(x, y);

    vignette = buildVignette();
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
