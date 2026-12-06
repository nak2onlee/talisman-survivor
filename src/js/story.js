"use strict";
/* =========================================================================
   story.js — 막 사이 스토리 장면 (프롤로그, 1막→2막, 2막→3막, 엔딩)
   그림 파일 없이 코드로 그린다. 삽화는 먹선이 한 획씩 그려지며 완성되고, 대사는 한 글자씩 나온다.
   - 스페이스바·클릭: 다음 대사 (글자가 나오는 중이면 그 줄을 바로 다 보여 줌)
   - ESC: 메뉴 (스토리 건너뛰기)
   대사 한 줄 = {who: 말하는 사람, dir: 지문 (괄호 속, 흐린 기울임), say: 대사, cue: 이 줄이 시작될 때 일어나는 연출}
   ========================================================================= */
const STORY = {
  prologue: {
    lines: [
      {dir: '촛불 하나 켜진 방, 누워 있는 스승. 창밖으로 마을을 둘러싼 결계가 희미하게 빛난다.'},
      {who: '백운', say: '"서연아… 내 먹이 다하면, 결계도 함께 사라질 게다."'},
      {who: '백운', say: '"놈들은 백 년을 기다렸다. 오늘 밤 내려올 게다."'},
      {who: '백운', say: '"붓을 들거라. 이제 네가… 마을을 지켜야 한다."'},
      {dir: '촛불이 꺼지고, 창밖의 결계가 금이 가며 부서진다', cue: 'break'},
      {who: '서연', say: '"…한 사람도 보내지 않을게요."'},
    ],
  },
  act1to2: {
    lines: [
      {dir: '쓰러진 수문장 뒤로, 산길을 따라 끝없이 이어진 요괴의 불빛.'},
      {who: '수문장', say: '"그 늙은이의 결계가… 백 년이나 우리를 막았지."'},
      {who: '수문장', say: '"이제 아무도 없다. 묵귀님께서 직접 내려오실 게다."'},
      {who: '수문장', say: '"깨진 결계의 먹도… 이미 그분이 삼켰다."'},
      {dir: '서연이 근원을 끊기 위해 산을 오르기 시작한다', cue: 'climb'},
    ],
  },
  act2to3: {
    lines: [
      {who: '그림자', dir: '스승의 목소리로', say: '"서연아… 왜 나를 베느냐."'},
      {who: '서연', say: '"스승님은 이런 걸 바라지 않으셨어요."'},
      {dir: '그림자가 흩어지며 마지막 먹 한 방울이 서연의 붓에 스며든다', cue: 'scatter'},
      {who: '서연', say: '"…같이 가요, 스승님. 끝내러."'},
    ],
  },
  ending: {
    lines: [
      {dir: '묵귀가 흩어진다', cue: 'dawn'},
      {who: '서연', dir: '붓을 바라보며', say: '"끝났어요, 스승님."'},
      {dir: '서연이 마을 경계에 서서 새 결계를 그린다', cue: 'barrier'},
      {who: '서연', say: '"이제부터는… 제가 지킬게요."'},
      {dir: '새 결계가 빛나고, 붉은 인장이 찍히며 끝', cue: 'seal'},
    ],
  },
};
const STORY_NAME_COLOR = {서연: PAL.red3, 백운: PAL.gold, 수문장: PAL.c, 그림자: PAL.U};

const Story = (() => {
  const CPS = 20;                 // 초당 글자 수
  const BOX = {x: 16, y: 262, w: 608, h: 88}, TEXT_W = 572, ROW_H = 16;
  let s = null, bg = null;

  // ---- 어두운 한지 바탕 (한 번만 그림)
  function buildBg() {
    const c = makeCanvas(W, H), g = c.getContext('2d'), rnd = seeded(77);
    g.fillStyle = '#2a2620'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H / 40; i++) { g.fillStyle = rnd() < 0.6 ? '#302b24' : '#25211c'; g.fillRect(rnd() * W | 0, rnd() * H | 0, 1, 1); }
    for (let i = 0; i < 220; i++) {                                     // 한지 섬유
      let x = rnd() * W, y = rnd() * H; g.fillStyle = '#3a342b';
      for (let k = 0; k < 7; k++) { g.fillRect(x | 0, y | 0, 1, 1); x += 1; y += rnd() < 0.3 ? 1 : 0; }
    }
    return c;
  }

  // ---- 시작·진행
  function start(id, onDone) {
    if (!bg) bg = buildBg();
    s = {id, lines: STORY[id].lines, li: -1, rows: [], chars: 0, total: 0, t: 0, lineT: 0, cue: {}, onDone, fadeOut: 0, rnd: seeded(id.length * 31 + 7)};
    SCENES[id].init && SCENES[id].init(s);
    next();
  }
  // 대사 한 줄을 화면 줄들로 나눔: 지문(기울임) 줄 → 대사 줄
  function layout(line) {
    const rows = [];
    if (line.dir) for (const t of wrap(`(${line.dir})`, 'body')) rows.push({t, dir: true});
    if (line.say) for (const t of wrap(line.say, 'body')) rows.push({t, dir: false});
    return rows;
  }
  function wrap(str, font) {
    const out = []; let cur = '';
    for (const word of str.split(' ')) {
      const t = cur ? cur + ' ' + word : word;
      if (textWidth(t, font) <= TEXT_W) { cur = t; continue; }
      if (cur) out.push(cur);
      cur = word;
    }
    if (cur) out.push(cur);
    return out;
  }
  function next() {
    s.li++;
    if (s.li >= s.lines.length) { finish(); return; }
    const line = s.lines[s.li];
    s.rows = layout(line); s.chars = 0; s.lineT = 0;
    s.total = s.rows.reduce((n, r) => n + r.t.length, 0);
    if (line.cue) { s.cue[line.cue] = 0; SCENES[s.id].onCue && SCENES[s.id].onCue(s, line.cue); }
  }
  function finish() {
    if (s.fadeOut) return;
    s.fadeOut = 0.001;                                               // 짧게 어두워진 뒤 다음으로
    Music.stop(1.0);                                                 // 스토리 음악 1초 페이드아웃
  }
  /** 스페이스바·클릭: 글자가 나오는 중이면 줄 전체, 다 나왔으면 다음 대사 */
  function advance() {
    if (!s || s.fadeOut) return;
    if (s.chars < s.total) { s.chars = s.total; return; }
    Sfx.ui();
    next();
  }
  function skip() { if (s) { const cb = s.onDone; s = null; cb && cb(); } }
  function cancel() { s = null; }                                  // 다음으로 넘어가지 않고 그만 (타이틀로 갈 때)

  function update(dt) {
    if (!s) return;
    s.t += dt; s.lineT += dt;
    for (const k in s.cue) s.cue[k] += dt;
    if (s.chars < s.total) {
      const before = s.chars | 0;
      s.chars = Math.min(s.total, s.chars + CPS * dt);
      if ((s.chars | 0) !== before && (s.chars | 0) % 2 === 0) Sfx.type();
    }
    SCENES[s.id].update && SCENES[s.id].update(s, dt);
    if (s.fadeOut) { s.fadeOut += dt; if (s.fadeOut > 0.5) skip(); }
  }

  // 쓰러진 수문장 그림: 보스 그림 첫 프레임을 시계 방향으로 90° 눕히고 어둡게 한 뒤 금을 그음
  function fallenGuardian() {
    const S = SPR.boss, w = S.spec.w, h = S.spec.h;
    const src = makeCanvas(w, h); src.getContext('2d').drawImage(S.sheet, 0, 0, w, h, 0, 0, w, h);
    const dark = tinted(src, '#120e1a', 0.38);
    const c = makeCanvas(h, w), g = c.getContext('2d');
    g.translate(h, 0); g.rotate(Math.PI / 2); g.drawImage(dark, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
    // 금 간 자국 (몸통을 가로지르는 꺾인 선)
    const crack = (pts, col) => { for (let k = 1; k < pts.length; k++) plotLine(pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1], (x, y) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); }); };
    const cx = c.width / 2, cy = c.height / 2;
    crack([[cx - 30, cy - 14], [cx - 24, cy - 4], [cx - 28, cy + 4], [cx - 20, cy + 14]], PAL.ink);
    crack([[cx - 6, cy - 16], [cx - 2, cy - 6], [cx - 8, cy + 2], [cx - 2, cy + 10], [cx - 6, cy + 18]], PAL.ink);
    crack([[cx + 10, cy - 12], [cx + 16, cy - 2], [cx + 12, cy + 8]], PAL.ink);
    return c;
  }

  // ---- 먹선이 그려지는 중인 꺾은선 (p: 0~1 진행)
  function inkLine(g, pts, p, color = PAL.ink, color2 = PAL.ink2, size = 2) {
    if (p <= 0 || pts.length < 2) return;
    const n = (pts.length - 1) * Math.min(1, p), stamp = brushStamp(g, color, color2, size);
    for (let i = 1; i <= Math.ceil(n); i++) {
      const a = pts[i - 1], b = pts[i], f = Math.min(1, n - (i - 1));
      plotLine(a.x, a.y, a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, stamp);
    }
  }
  const ease = (t, d) => clamp(t / d, 0, 1);
  const cueT = (s, k) => (k in s.cue ? s.cue[k] : -1);
  // 디더링 빛 번짐 (원). 4×4 바이어 행렬로 고르게 (줄무늬가 생기지 않게). maxY 아래로는 그리지 않음
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  function glowDisc(g, x, y, r, color, density, t, maxY = H) {
    g.fillStyle = color; x = Math.round(x); y = Math.round(y);
    for (let yy = -r; yy <= r; yy++) {
      const py = y + yy; if (py >= maxY) break;
      for (let xx = -r; xx <= r; xx++) {
        const d = Math.hypot(xx, yy) / r;
        if (d > 1) continue;
        const px = x + xx, v = (1 - d) * (1 - d * 0.3) * density;
        if ((BAYER[py & 3][px & 3] + 0.5) / 16 < v) g.fillRect(px, py, 1, 1);
      }
    }
  }
  function ellipsePts(cx, cy, rx, ry, n, a0 = -Math.PI / 2) { return Array.from({length: n + 1}, (_, i) => ({x: cx + Math.cos(a0 + i / n * TAU) * rx, y: cy + Math.sin(a0 + i / n * TAU) * ry})); }

  /* ===================== 장면별 그림 ===================== */
  const SCENES = {
    // ---------- 프롤로그: 촛불이 깜빡이다 꺼지고, 창밖 마을을 두른 붉은 결계에 금이 가며 부서짐
    prologue: {
      init(s) {
        const r = s.rnd;
        s.win = {x: 372, y: 36, w: 196, h: 150};
        s.roofs = Array.from({length: 7}, (_, k) => ({x: s.win.x + 14 + k * 26 + r() * 6, w: 16 + r() * 8, h: 6 + r() * 6}));
        s.cracks = Array.from({length: 7}, () => { const a = r() * TAU; let x = Math.cos(a), y = Math.sin(a); const pts = [{x, y}]; for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 0.5; y += (r() - 0.5) * 0.5 + 0.1; pts.push({x, y}); } return pts; });
        s.shards = Array.from({length: 14}, (_, k) => ({a0: k / 14 * TAU, a1: (k + 0.8) / 14 * TAU, vx: (r() - 0.5) * 30, vy: -10 - r() * 20}));
      },
      draw(g, s, t) {
        const W2 = s.win, brk = cueT(s, 'break');
        // 방: 바닥, 벽 기둥 (먹선이 그려지며 나타남)
        inkLine(g, [{x: 40, y: 214}, {x: 600, y: 214}], ease(t, 1.2), PAL.ink2, PAL.inkWash, 2);
        inkLine(g, [{x: 60, y: 20}, {x: 60, y: 214}], ease(t - 0.3, 0.8), PAL.ink2, PAL.inkWash, 3);
        inkLine(g, [{x: 340, y: 20}, {x: 340, y: 214}], ease(t - 0.4, 0.8), PAL.ink2, PAL.inkWash, 3);
        // 창: 밤하늘, 마을 지붕, 결계
        const wp = ease(t - 0.6, 1.2);
        if (wp > 0.5) {
          g.save(); g.beginPath(); g.rect(W2.x, W2.y, W2.w, W2.h); g.clip();
          g.fillStyle = '#16182a'; g.fillRect(W2.x, W2.y, W2.w, W2.h);
          for (let k = 0; k < 16; k++) { g.fillStyle = PAL.paperHi; g.fillRect(W2.x + (k * 53 % W2.w), W2.y + (k * 37 % 70) + 4, 1, 1); }   // 별
          g.fillStyle = '#0e0d16';
          for (const rf of s.roofs) { g.fillRect(rf.x, W2.y + W2.h - 22 - rf.h, rf.w, rf.h + 22); g.fillRect(rf.x - 3, W2.y + W2.h - 24 - rf.h, rf.w + 6, 3); }
          const ex = W2.x + W2.w / 2, ey = W2.y + W2.h - 30, rx = 84, ry = 26;
          if (brk < 0 || brk < 1.3) {                                   // 결계: 희미하게 맥박치는 붉은 원
            const pulse = 0.55 + Math.sin(t * 2.2) * 0.25;
            g.globalAlpha = pulse; inkLine(g, ellipsePts(ex, ey, rx, ry, 48), 1, PAL.red, PAL.red2, 2); g.globalAlpha = 1;
            if (brk >= 0) {                                             // 금이 감
              g.fillStyle = PAL.white;
              for (const c of s.cracks) {
                const n = Math.min(c.length, 1 + (brk / 0.9 * c.length) | 0);
                for (let i = 1; i < n; i++) plotLine(ex + c[i - 1].x * rx, ey + c[i - 1].y * ry, ex + c[i].x * rx, ey + c[i].y * ry, (x, y) => g.fillRect(x, y, 1, 1));
              }
            }
          } else {                                                      // 부서져 조각이 떨어짐
            const ft = brk - 1.3;
            if (ft < 0.15) { g.fillStyle = PAL.red3; g.fillRect(W2.x, W2.y, W2.w, W2.h); }
            g.globalAlpha = Math.max(0, 1 - ft / 2.2);
            for (const sh of s.shards) {
              const pts = Array.from({length: 4}, (_, i) => { const a = sh.a0 + (sh.a1 - sh.a0) * i / 3; return {x: ex + Math.cos(a) * rx + sh.vx * ft, y: ey + Math.sin(a) * ry + sh.vy * ft + 40 * ft * ft}; });
              inkLine(g, pts, 1, PAL.red, PAL.red2, 2);
            }
            g.globalAlpha = 1;
          }
          g.restore();
        }
        inkLine(g, [{x: W2.x, y: W2.y}, {x: W2.x + W2.w, y: W2.y}, {x: W2.x + W2.w, y: W2.y + W2.h}, {x: W2.x, y: W2.y + W2.h}, {x: W2.x, y: W2.y}], wp, PAL.ink, PAL.ink2, 3);
        if (wp >= 1) for (const f of [1 / 3, 2 / 3]) {                  // 창살
          plotLine(W2.x + W2.w * f, W2.y, W2.x + W2.w * f, W2.y + W2.h, brushStamp(g, PAL.ink, PAL.ink2, 2));
          plotLine(W2.x, W2.y + W2.h * f, W2.x + W2.w, W2.y + W2.h * f, brushStamp(g, PAL.ink, PAL.ink2, 2));
        }
        // 누워 있는 스승: 이불, 베개, 머리
        const fp = ease(t - 1.4, 1.0);
        if (fp > 0) {
          g.globalAlpha = fp;
          pxRect(g, 170, 196, 140, 14, '#d8cfbd'); pxRect(g, 170, 196, 140, 2, PAL.cream); pxRect(g, 200, 190, 110, 8, '#8a3a3a');   // 이불
          pxRect(g, 160, 192, 22, 8, PAL.cream);                                                                                     // 베개
          pxRect(g, 168, 184, 12, 10, '#c9a080'); pxRect(g, 166, 182, 14, 4, '#e8e4dc');                                             // 얼굴, 흰 머리
          g.globalAlpha = 1;
          inkLine(g, [{x: 160, y: 210}, {x: 312, y: 210}, {x: 312, y: 190}, {x: 200, y: 188}], fp, PAL.ink, PAL.ink2, 1);
        }
        // 촛불
        const cx = 110, cy = 182, out = brk >= 0 ? ease(brk, 0.5) : 0;
        pxRect(g, cx - 3, cy, 7, 30, PAL.cream); pxRect(g, cx - 3, cy, 7, 2, PAL.white); pxRect(g, cx - 6, cy + 30, 13, 3, PAL.A);
        if (out < 1) {
          const fl = ((t * 14) | 0) % 3, hgt = Math.round((7 + fl) * (1 - out));
          glowDisc(g, cx, cy - 6, Math.round(60 * (1 - out) + (fl - 1) * 3), PAL.gold, 0.35 * (1 - out), t);
          pxRect(g, cx - 1, cy - hgt, 3, hgt, PAL.o); pxRect(g, cx, cy - hgt - 2, 1, 3, PAL.J); pxRect(g, cx, cy - 3, 1, 2, PAL.white);
        } else {                                                        // 꺼진 뒤 연기
          for (let k = 0; k < 6; k++) { const ph = (brk * 0.8 + k * 0.17) % 1; g.fillStyle = PAL.ink3; g.fillRect(Math.round(cx + Math.sin(ph * 9 + k) * 3), Math.round(cy - 4 - ph * 40), 1, 2); }
        }
        if (out > 0) { g.fillStyle = `rgba(8,6,12,${0.45 * out})`; g.fillRect(0, 0, W, BOX.y - 4); }
      },
    },

    // ---------- 1막 → 2막: 산 실루엣을 따라 요괴 불빛이 줄지어 내려옴
    act1to2: {
      init(s) {
        const r = s.rnd, ridge = (base, amp, n, seed) => Array.from({length: n + 1}, (_, i) => ({x: i / n * W, y: base - Math.abs(Math.sin(i / n * Math.PI * (1.2 + seed))) * amp - r() * amp * 0.25}));
        s.ridges = [ridge(150, 90, 24, 0.3), ridge(185, 70, 20, 0.7), ridge(225, 40, 16, 1.1)];
        s.path = [{x: 470, y: 72}, {x: 430, y: 100}, {x: 488, y: 128}, {x: 400, y: 158}, {x: 452, y: 186}, {x: 350, y: 214}, {x: 300, y: 250}];
        s.lights = Array.from({length: 46}, (_, k) => ({off: k / 46, col: pick([PAL.o, PAL.red3, PAL.soul, PAL.gold])}));
      },
      draw(g, s, t) {
        // 하늘 (아래로 갈수록 붉은 기)
        for (let y = 0; y < BOX.y - 4; y += 4) { g.fillStyle = `rgb(${24 + y / 12 | 0},${22 + y / 30 | 0},${36})`; g.fillRect(0, y, W, 4); }
        const cols = ['#3a3546', '#2a2633', '#1a1822'];
        s.ridges.forEach((rd, k) => {
          const p = ease(t - k * 0.5, 1.2);
          if (p >= 1) { g.fillStyle = cols[k]; g.beginPath(); g.moveTo(0, H); rd.forEach(q => g.lineTo(q.x, q.y)); g.lineTo(W, H); g.closePath(); g.fill(); }
          inkLine(g, rd, p, PAL.ink, PAL.ink2, 2);
        });
        // 산길과 요괴 불빛 행렬
        const pp = ease(t - 1.4, 1.0);
        g.globalAlpha = 0.6; inkLine(g, s.path, pp, PAL.inkWash, PAL.ink3, 1); g.globalAlpha = 1;
        if (pp >= 1) {
          const seg = []; let L = 0;
          for (let i = 1; i < s.path.length; i++) { const d = Math.hypot(s.path[i].x - s.path[i - 1].x, s.path[i].y - s.path[i - 1].y); seg.push(d); L += d; }
          const at = f => { let d = f * L; for (let i = 0; i < seg.length; i++) { if (d <= seg[i]) { const a = s.path[i], b = s.path[i + 1], q = d / seg[i]; return {x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q}; } d -= seg[i]; } return s.path[s.path.length - 1]; };
          for (const l of s.lights) {
            const f = (l.off + (t - 2.4) * 0.025 + 1) % 1, p = at(f);
            if (((t * 8 + l.off * 40) | 0) % 5 === 0) continue;                  // 깜빡임
            glowDisc(g, p.x, p.y, 4, l.col, 0.5, t);
            g.fillStyle = PAL.white; g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
          }
          // 산을 오르는 서연 (작은 흰 저고리, 붉은 치마)
          const c = cueT(s, 'climb');
          if (c >= 0) { const p = at(Math.max(0, 1 - c * 0.05)); pxRect(g, p.x - 1, p.y - 5, 3, 3, PAL.white); pxRect(g, p.x - 1, p.y - 2, 3, 3, PAL.red); pxRect(g, p.x - 1, p.y - 7, 3, 2, PAL.ink); }
        }
        // 앞쪽: 쓰러진 돌탈 수문장 (1막 보스 그림을 옆으로 눕히고 어둡게, 금 간 돌)
        const sp = ease(t - 0.8, 1.0);
        if (sp > 0) {
          if (!s.fallen) s.fallen = fallenGuardian();
          const img = s.fallen, x = 150, y = 214;
          g.fillStyle = 'rgba(10,8,14,0.5)'; g.fillRect(x - img.width / 2 + 6, y + img.height / 2 - 30, img.width - 12, 5);   // 그림자
          g.globalAlpha = sp;
          g.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2));
          g.globalAlpha = 1;
          for (const [rx, ry, rs] of [[84, 232], [96, 238], [214, 236], [226, 230], [204, 240]].map(([a, b], k) => [a, b, 3 + (k % 3)])) {   // 부서진 돌 조각
            if (sp < 1) break;
            pxRect(g, rx - 1, ry - 1, rs + 2, rs + 1, PAL.ink); pxRect(g, rx, ry, rs, rs - 1, PAL.A); pxRect(g, rx, ry, rs, 1, PAL.C);
          }
        }
      },
    },

    // ---------- 2막 → 3막: 먹 얼룩(그림자)이 흩어지고 붓 끝 하나가 잠깐 빛남
    act2to3: {
      init(s) {
        const r = s.rnd;
        s.blobs = Array.from({length: 60}, () => { const a = r() * TAU, d = Math.sqrt(r()) * 70; return {x: 320 + Math.cos(a) * d * 1.2, y: 130 + Math.sin(a) * d * 0.8, r: 6 + r() * 14, vx: Math.cos(a) * (60 + r() * 80), vy: Math.sin(a) * (40 + r() * 60) - 20, ph: r() * 6}; });
      },
      draw(g, s, t) {
        const sc = cueT(s, 'scatter'), cx = 320, cy = 130;
        // 붓 (그림자 속에 있다가 드러남)
        const bx = cx, by = cy - 30;
        pxRect(g, bx - 2, by, 5, 56, '#6a4a2e'); pxRect(g, bx - 2, by, 2, 56, '#8a6440');
        pxRect(g, bx - 3, by + 56, 7, 4, PAL.ink3);
        const tipY = by + 60;
        for (let k = 0; k < 12; k++) pxRect(g, bx - 3 + (k < 6 ? 0 : 1) + (k % 3), tipY + k, Math.max(1, 6 - (k >> 1)), 1, PAL.ink);
        if (sc >= 0) {
          // 마지막 먹 한 방울이 떨어져 붓에 스며듦
          const dropT = sc - 1.0;
          if (dropT >= 0 && dropT < 0.6) { const y = 20 + dropT / 0.6 * (tipY - 20); pxRect(g, bx - 1, y - 3, 3, 4, PAL.ink); pxRect(g, bx, y - 5, 1, 2, PAL.ink); }
          // 붓 끝이 잠깐 빛남
          const gl = sc - 1.6;
          if (gl >= 0 && gl < 2.2) {
            const a = gl < 0.3 ? gl / 0.3 : Math.max(0, 1 - (gl - 0.3) / 1.9);
            glowDisc(g, bx, tipY + 8, Math.round(10 + a * 26), PAL.gold, 0.6 * a, t);
            if (a > 0.3) { g.fillStyle = PAL.J; for (let k = 0; k < 6; k++) { const ang = k / 6 * TAU + t; g.fillRect(Math.round(bx + Math.cos(ang) * (14 + a * 10)), Math.round(tipY + 8 + Math.sin(ang) * (14 + a * 10)), 1, 1); } }
            pxRect(g, bx - 1, tipY + 9, 3, 3, PAL.J);
          }
        }
        // 그림자 (먹 얼룩): 일렁이다가 흩어짐
        const ft = sc >= 0 ? sc : 0;
        for (const b of s.blobs) {
          const wob = Math.sin(t * 1.5 + b.ph) * 2;
          const x = b.x + b.vx * ft * 0.8, y = b.y + b.vy * ft * 0.8 + 30 * ft * ft;
          const r = Math.max(0, b.r * (1 - ft * 0.45) + wob * 0.3);
          if (r < 1) continue;
          const appear = ease(t - b.ph * 0.2, 0.8);
          g.globalAlpha = appear * Math.max(0, 1 - ft * 0.4);
          g.fillStyle = PAL.ink; g.beginPath(); g.arc(Math.round(x), Math.round(y), r, 0, TAU); g.fill();
          g.fillStyle = PAL.Q; g.fillRect(Math.round(x - r * 0.3), Math.round(y - r * 0.3), 2, 2);
          g.globalAlpha = 1;
        }
        // 그림자의 붉은 눈 (흩어지기 전)
        if (sc < 0 || sc < 0.6) { const a = sc < 0 ? 1 : 1 - sc / 0.6; g.globalAlpha = a; pxRect(g, cx - 16, cy - 14, 6, 2, PAL.O); pxRect(g, cx + 10, cy - 14, 6, 2, PAL.O); g.globalAlpha = 1; }
      },
    },

    // ---------- 엔딩: 먹구름이 걷히며 새벽빛, 붉은 결계 원이 다시 그려지고 붉은 인장이 찍힘
    ending: {
      init(s) {
        const r = s.rnd;
        s.clouds = Array.from({length: 26}, () => ({x: r() * W, y: 10 + r() * 120, r: 20 + r() * 34, dir: r() < 0.5 ? -1 : 1}));
        s.houses = Array.from({length: 9}, (_, k) => ({x: 190 + k * 30 + r() * 8, w: 20 + r() * 8, h: 10 + r() * 10}));
      },
      onCue(s, k) { if (k === 'seal') s.sealAt = s.t; },
      draw(g, s, t) {
        const dawn = cueT(s, 'dawn'), d = dawn >= 0 ? ease(dawn, 9) : 0;
        // 하늘: 밤 → 새벽 (위는 보랏빛, 지평선은 주홍)
        const mix = (a, b, f) => a.map((v, i) => Math.round(v + (b[i] - v) * f));
        for (let y = 0; y < BOX.y - 4; y += 3) {
          const f = y / (BOX.y - 4), night = mix([20, 18, 28], [30, 26, 44], f), day = mix([92, 78, 130], [236, 160, 104], f * f);
          const c = mix(night, day, d); g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; g.fillRect(0, y, W, 3);
        }
        if (d > 0) { glowDisc(g, 320, 222, Math.round(40 + d * 56), '#ffd89a', 0.55 * d, t, 226); }   // 해가 떠오르는 빛 (지평선 위로만)
        // 먹구름: 한 덩어리였다가 양옆으로 밀려나며 가늘어짐
        const thick = Math.max(0, 1 - d * 1.15);                         // 먹구름이 옅어지는 정도 (점점 성글게)
        if (thick > 0) for (const c of s.clouds) {
          const x = Math.round(c.x + c.dir * d * 220), y = Math.round(c.y - d * 20), r = Math.round(c.r * (1 + d * 0.3));
          if (thick >= 1) { g.fillStyle = '#1a1622'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); continue; }
          g.fillStyle = '#1a1622';
          for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) {
            if (xx * xx + yy * yy > r * r) continue;
            const px = x + xx, py = y + yy;
            if ((BAYER[py & 3][px & 3] + 0.5) / 16 < thick) g.fillRect(px, py, 1, 1);
          }
        }
        // 마을 실루엣
        g.fillStyle = d > 0.5 ? '#2a2233' : PAL.ink;
        g.fillRect(0, 226, W, BOX.y - 226);
        for (const h of s.houses) { g.fillRect(h.x, 226 - h.h, h.w, h.h); g.fillRect(h.x - 4, 223 - h.h, h.w + 8, 4); }
        // 새 결계: 붉은 원이 한 획으로 그려진 뒤 빛남
        const b = cueT(s, 'barrier');
        if (b >= 0) {
          const pts = ellipsePts(320, 226, 196, 34, 72, Math.PI);
          const p = ease(b, 2.2);
          inkLine(g, pts, p, PAL.red, PAL.red2, 3);
          if (p >= 1) { g.globalAlpha = 0.35 + Math.sin(t * 3) * 0.2; inkLine(g, ellipsePts(320, 226, 200, 37, 72, Math.PI), 1, PAL.red3, PAL.red, 1); g.globalAlpha = 1; }
          if (p < 1) { const q = pts[Math.min(pts.length - 1, Math.floor(p * (pts.length - 1)))]; pxRect(g, q.x - 1, q.y - 1, 3, 3, PAL.white); }   // 붓 끝
        }
        // 붉은 인장: 크게 떨어졌다가 쾅 찍힘
        const st = cueT(s, 'seal');
        if (st >= 0) {
          const k = st < 0.25 ? 1.8 - st / 0.25 * 0.8 : 1, size = Math.round(52 * k), x = 540 - size / 2, y = 64 - size / 2;
          g.globalAlpha = Math.min(1, st / 0.15);
          pxRect(g, x, y, size, size, PAL.red); pxFrame(g, x + 3, y + 3, size - 6, size - 6, PAL.white); pxFrame(g, x + 5, y + 5, size - 10, size - 10, PAL.red2);
          if (k === 1) { drawText(g, '서', 540, 47, 'big', PAL.white, 'center'); drawText(g, '연', 540, 65, 'big', PAL.white, 'center'); }
          g.globalAlpha = 1;
          if (st >= 0.25 && st < 0.4) { g.fillStyle = PAL.red3; for (let q = 0; q < 12; q++) { const a = q / 12 * TAU; g.fillRect(Math.round(540 + Math.cos(a) * 36), Math.round(64 + Math.sin(a) * 36), 2, 2); } }
        }
      },
      update(s) { const st = cueT(s, 'seal'); if (st >= 0.25 && !s.thud) { s.thud = true; Sfx.thud(); Sfx.seal(); } },
    },
  };

  // ---- 화면 그리기
  function draw(g) {
    if (!s) return;
    g.drawImage(bg, 0, 0);
    SCENES[s.id].draw(g, s, s.t);
    // 대사 상자
    pxRect(g, BOX.x, BOX.y, BOX.w, BOX.h, 'rgba(14,12,20,0.88)');
    pxFrame(g, BOX.x, BOX.y, BOX.w, BOX.h, PAL.paper4); pxFrame(g, BOX.x + 2, BOX.y + 2, BOX.w - 4, BOX.h - 4, '#3a342b');
    const line = s.lines[s.li];
    if (line && line.who) {
      const col = STORY_NAME_COLOR[line.who] || PAL.cream, w = textWidth(line.who, 'bold') + 16;
      pxRect(g, BOX.x + 10, BOX.y - 14, w, 18, PAL.ink); pxFrame(g, BOX.x + 10, BOX.y - 14, w, 18, col);
      drawText(g, line.who, BOX.x + 18, BOX.y - 11, 'bold', col);
    }
    let left = s.chars | 0, y = BOX.y + 14;
    for (const r of s.rows) {
      if (left <= 0) break;
      const str = r.t.slice(0, left); left -= r.t.length;
      if (r.dir) drawItalic(g, str, BOX.x + 18, y, 'body', PAL.paper3);
      else drawText(g, str, BOX.x + 18, y, 'body', PAL.cream);
      y += ROW_H;
    }
    if (s.chars >= s.total && ((s.t * 2.5) | 0) % 2) drawText(g, '▼', BOX.x + BOX.w - 20, BOX.y + BOX.h - 18, 'small', PAL.cream);
    drawText(g, '스페이스바·클릭: 다음 · ESC: 메뉴', BOX.x + BOX.w - 30, BOX.y + BOX.h - 16, 'small', PAL.paper4, 'right');
    // 시작할 때 어둠에서 밝아지고, 끝날 때 어두워짐
    const fade = s.fadeOut ? Math.min(1, s.fadeOut / 0.45) : Math.max(0, 1 - s.t / 0.6);
    if (fade > 0) { g.fillStyle = `rgba(0,0,0,${fade})`; g.fillRect(0, 0, W, H); }
  }
  // 기울임 글자: 아래 줄일수록 왼쪽으로 밀어 픽셀이 또렷한 기울임체로
  function drawItalic(g, str, x, y, font, color) {
    const img = textImage(str, font, color), h = img.cv.height;
    for (let r = 0; r < h; r++) g.drawImage(img.cv, 0, r, img.cv.width, 1, Math.round(x) - 1 + Math.floor((h - r) / 7), Math.round(y) - 1 + r, img.cv.width, 1);
  }

  return {start, advance, skip, cancel, update, draw, get active() { return !!s; }, get id() { return s && s.id; }};
})();
