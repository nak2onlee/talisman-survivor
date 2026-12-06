"use strict";
/* =========================================================================
   pixel.js — 픽셀아트 렌더링 도구
   - 팔레트 (한지·먹·인주)
   - 브레젠햄 먹선 + 붓 도장
   - 문자열 → 스프라이트, 하얀 번쩍임/붉은 묶임 색 변형 캐싱
   - 픽셀 글자: 갈무리 폰트를 오프스크린에 그린 뒤 반투명 픽셀을 없애 또렷하게
   ========================================================================= */
const PAL = {
  // 한지 (밤이라 어둡게 가라앉은 톤)
  paper: '#a59a83', paper2: '#988d77', paper3: '#8b816c', paper4: '#7a715f', paperHi: '#b8ad95',
  // 먹
  ink: '#1c1a24', ink2: '#3a3546', ink3: '#5a5468', inkWash: '#4a4556',
  // 인주 (붉은 강조)
  red: '#c8323c', red2: '#8e1f2a', red3: '#e0565a',
  // UI
  white: '#f4efe4', cream: '#e9dfc7', gold: '#e2b866', soul: '#cfe8ff', soul2: '#8fb8e0', soul3: '#5d7fb0',
  night: '#14121c', nightBlue: '#1e2236',
  // 스프라이트 팔레트 (문자 한 글자 = 색 하나)
  K: '#1b1b2a', H: '#2a2438', h: '#4a3f63', S: '#f2c9a0', s: '#d9a37e', E: '#1b1b2a',
  W: '#f4efe4', w: '#c9c0ad', R: '#c8323c', r: '#8e1f2a', B: '#7a5230', I: '#111111',
  N: '#2e3350', n: '#1f2238', Y: '#e8d9a8', y: '#c9b57a',
  G: '#6b6478', g: '#8d869a', L: '#b5aec0', D: '#3d3848', P: '#d6cfe0', O: '#e0565a', V: '#9a4ad0', T: '#cfe8ff',
  A: '#7e7462', a: '#5f574a', C: '#9c9180', c: '#b9ae9a', M: '#4c4538', Z: '#2b2620', X: '#e2b866',
  // 2막: 그림자 먹(보라빛 검정), 멧돼지 털, 번개
  Q: '#2a2238', q: '#463a5e', U: '#7a64a8', F: '#6e4430', f: '#9a6440', J: '#fff6b0', j: '#f0d860',
  // 진화: 화염 먹
  e: '#f07a28', o: '#ffd04a', t: '#b8341c',
};

function makeCanvas(w, h) {
  const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  return c;
}

// ---- 브레젠햄 선: 칸을 하나씩 찍음
function plotLine(x0, y0, x1, y1, stamp) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, guard = 0;
  for (;;) {
    stamp(x0, y0);
    if ((x0 === x1 && y0 === y1) || ++guard > 4000) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

// ---- 붓 도장: size×size 먹 + 위치마다 고정된 번진 점 (깜빡이지 않게)
function brushStamp(g, color, color2, size) {
  const off = (size - 1) >> 1;
  return (x, y) => {
    g.fillStyle = color; g.fillRect(x - off, y - off, size, size);
    const n = ((x * 73 + y * 151) % 13 + 13) % 13;
    if (n === 0) { g.fillStyle = color2; g.fillRect(x - off + size, y - off, 1, 1); }
    else if (n === 6) { g.fillStyle = color2; g.fillRect(x - off - 1, y - off + 1, 1, 1); }
  };
}
// 마른 붓 자국: 몇 칸마다 하나씩만 찍음
function dryStamp(g, color) {
  let k = 0;
  return (x, y) => { if ((k++ % 3) === 0) { g.fillStyle = color; g.fillRect(x, y, 1, 1); } };
}

function drawPixelPath(g, pts, ox, oy, stamp, closed) {
  for (let i = 1; i < pts.length; i++) plotLine(pts[i - 1].x - ox, pts[i - 1].y - oy, pts[i].x - ox, pts[i].y - oy, stamp);
  if (closed && pts.length > 2) {
    const a = pts[pts.length - 1], b = pts[0];
    plotLine(a.x - ox, a.y - oy, b.x - ox, b.y - oy, stamp);
  }
}

// 4×4 점무늬 타일 (색마다 한 번만 만듦)
const ditherTiles = {};
function ditherTile(color) {
  if (ditherTiles[color]) return ditherTiles[color];
  const c = makeCanvas(4, 4), g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 1, 1); g.fillRect(2, 2, 1, 1);
  return (ditherTiles[color] = c);
}

/* 완성된 획을 오프스크린 캔버스에 한 번만 그려 둠 (월드 좌표 → 캔버스)
   반환: {cv, x, y} — x, y는 캔버스 왼쪽 위의 월드 좌표 */
function renderStroke(pts, color, color2, size, closed, fill) {
  const b = bboxOf(pts, size + 3);
  const x = Math.floor(b.x0), y = Math.floor(b.y0);
  const cv = makeCanvas(b.x1 - x + 1, b.y1 - y + 1), g = cv.getContext('2d');
  if (fill) {                                   // 안쪽 채움: 점무늬(디더링) 패턴으로 반투명 느낌
    g.save(); g.beginPath();
    pts.forEach((p, i) => i ? g.lineTo(Math.round(p.x - x), Math.round(p.y - y)) : g.moveTo(Math.round(p.x - x), Math.round(p.y - y)));
    g.closePath(); g.clip();
    g.fillStyle = g.createPattern(ditherTile(fill), 'repeat');
    g.fillRect(0, 0, cv.width, cv.height);
    g.restore();
  }
  drawPixelPath(g, pts, x, y, brushStamp(g, color, color2, size), closed);
  return {cv, x, y};
}

// ---- 문자열 스프라이트: 한 글자 = 한 픽셀, '.'은 투명
function spriteFromRows(rows) {
  const w = Math.max(...rows.map(r => r.length)), h = rows.length;
  const c = makeCanvas(w, h), g = c.getContext('2d');
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const k = row[x];
      if (k !== '.' && k !== ' ' && PAL[k]) { g.fillStyle = PAL[k]; g.fillRect(x, y, 1, 1); }
    }
  });
  return c;
}
// 여러 프레임을 가로로 이어 붙인 시트로
function sheetFromFrames(frames) {
  const w = frames[0].width, h = frames[0].height;
  const c = makeCanvas(w * frames.length, h), g = c.getContext('2d');
  frames.forEach((f, i) => g.drawImage(f, i * w, 0));
  return c;
}
// 색 변형: 원래 모양을 유지한 채 단색(실루엣) 또는 색 덧씌우기
function tinted(img, color, alpha = 1) {
  const c = makeCanvas(img.width, img.height), g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = alpha; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  return c;
}
// 외곽선 (스프라이트 둘레 1픽셀)
function outlined(img, color) {
  const c = makeCanvas(img.width + 2, img.height + 2), g = c.getContext('2d');
  const sil = tinted(img, color);
  for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2]]) g.drawImage(sil, dx, dy);
  g.drawImage(img, 1, 1);
  return c;
}

/* ---- 픽셀 글자
   갈무리는 em당 픽셀 수가 정해져 있다: Galmuri9=10px, Galmuri11=12px, Galmuri14=15px.
   그 크기(또는 정수배)로만 그리고, 오프스크린에서 반투명 픽셀을 정리해 캐싱한다. */
const FONTS = {
  small: {family: 'Galmuri9', size: 10, asc: 10},
  body:  {family: 'Galmuri11', size: 12, asc: 12},
  bold:  {family: 'Galmuri11Bold', size: 12, asc: 12},
  big:   {family: 'Galmuri14', size: 15, asc: 15},
  huge:  {family: 'Galmuri14', size: 30, asc: 30},
};
const textCache = new Map();
let fontsReady = false;
function textImage(str, font, color) {
  const key = font + '|' + color + '|' + str;
  let img = textCache.get(key);
  if (img) return img;
  const f = FONTS[font];
  const probe = makeCanvas(1, 1).getContext('2d');
  probe.font = `${f.size}px "${f.family}", monospace`;
  const w = Math.ceil(probe.measureText(str).width) + 2, h = Math.ceil(f.size * 1.4) + 2;
  const c = makeCanvas(w, h), g = c.getContext('2d');
  g.font = probe.font; g.fillStyle = color; g.textBaseline = 'alphabetic';
  g.fillText(str, 1, 1 + f.asc);
  try {                                          // 반투명 가장자리 → 완전 불투명 또는 투명
    const d = g.getImageData(0, 0, w, h), a = d.data;
    for (let i = 3; i < a.length; i += 4) a[i] = a[i] >= 110 ? 255 : 0;
    g.putImageData(d, 0, 0);
  } catch (e) { /* 읽기 불가 환경이면 그대로 */ }
  img = {cv: c, w: w - 2, h: f.size};
  if (fontsReady) {                              // 폰트 로드 전 결과는 캐싱하지 않음
    if (textCache.size > 600) textCache.delete(textCache.keys().next().value);
    textCache.set(key, img);
  }
  return img;
}
/* 글자 그리기. align: 'left'|'center'|'right', y는 글자 윗변 기준.
   shadow: 1픽셀 아래에 그림자 색 */
function drawText(g, str, x, y, font = 'body', color = PAL.white, align = 'left', shadow = null) {
  str = String(str);
  const img = textImage(str, font, color);
  let dx = Math.round(x) - 1;
  if (align === 'center') dx = Math.round(x - img.w / 2) - 1;
  else if (align === 'right') dx = Math.round(x - img.w) - 1;
  const dy = Math.round(y) - 1;
  if (shadow) { const s = textImage(str, font, shadow); g.drawImage(s.cv, dx, dy + 1); g.drawImage(s.cv, dx + 1, dy + 1); }
  g.drawImage(img.cv, dx, dy);
  return img.w;
}
function textWidth(str, font = 'body') { return textImage(String(str), font, '#000').w; }

// ---- 픽셀 도형 도우미
function pxRect(g, x, y, w, h, color) { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
function pxFrame(g, x, y, w, h, color) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  g.fillStyle = color; g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1); g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h);
}
// 픽셀 원 (테두리) — 중점 원 알고리즘
function pxCircle(g, cx, cy, r, color, size = 1) {
  cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r);
  if (r <= 0) return;
  g.fillStyle = color;
  let x = r, y = 0, err = 1 - r;
  while (x >= y) {
    for (const [a, b] of [[x, y], [y, x], [-y, x], [-x, y], [-x, -y], [-y, -x], [y, -x], [x, -y]]) g.fillRect(cx + a, cy + b, size, size);
    y++;
    if (err < 0) err += 2 * y + 1; else { x--; err += 2 * (y - x) + 1; }
  }
}
// 타원 테두리 (판정 범위 표시 등)
function pxEllipse(g, cx, cy, rx, ry, color) {
  g.fillStyle = color;
  const n = Math.max(16, Math.round((rx + ry) * 2));
  for (let k = 0; k < n; k++) { const a = k / n * TAU; g.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1); }
}
// 점선 원 (경고 표시 등)
function pxDashCircle(g, cx, cy, r, color, phase = 0) {
  const n = Math.max(12, Math.round(r * 0.9));
  g.fillStyle = color;
  for (let i = 0; i < n; i++) {
    if (((i + phase) | 0) % 3 === 2) continue;
    const a = i / n * TAU;
    g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
  }
}
