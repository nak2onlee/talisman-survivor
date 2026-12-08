"use strict";
/* =========================================================================
   ui.js — 화면 UI
   HUD, 커서 옆 먹물 방울 게이지, 그리는 중 부적 미리보기,
   타이틀 / 부적 해금 안내 / 레벨업 카드 / 일시정지 메뉴 / 죽었을 때 / 막 완료
   버튼은 매 프레임 그릴 때 목록을 만들고, 클릭과 키보드(↑↓, Enter, ←→)가 같은 목록을 쓴다.
   ========================================================================= */
const UI = (() => {
  let buttons = [], sel = 0, msg = null, lastMouse = {x: -1, y: -1};

  function resetSel() { sel = 0; }
  function update(dt) {
    if (msg) { msg.t -= dt; if (msg.t <= 0) msg = null; }
    // 마우스를 움직이면 마우스 아래 버튼을 선택
    const m = Input.mouse;
    if (m.x !== lastMouse.x || m.y !== lastMouse.y) {
      lastMouse = {x: m.x, y: m.y};
      const i = buttons.findIndex(b => !b.disabled && m.x >= b.x && m.x < b.x + b.w && m.y >= b.y && m.y < b.y + b.h);
      if (i >= 0) sel = i;
    }
  }
  function cursorMsg(text, color) { msg = {text, color, t: 1.1}; }

  // ---------- 버튼
  function addButton(b) { buttons.push(Object.assign({disabled: false}, b)); return buttons.length - 1; }
  function click(p) {
    for (const b of buttons) {
      if (b.disabled || p.x < b.x || p.x >= b.x + b.w || p.y < b.y || p.y >= b.y + b.h) continue;
      if (b.clickAt) b.clickAt(p.x);          // 슬라이더: 누른 위치에 따라 (◀ 줄이기, ▶ 키우기, 눈금 칸 = 그 크기로)
      else if (b.action) b.action();
      Sfx.ui();
      return true;
    }
    return false;
  }
  function activate() {
    const b = buttons[sel];
    if (!b || b.disabled) return;
    if (b.action) { b.action(); Sfx.ui(); } else if (b.adjust) { b.adjust(1); Sfx.ui(); }
  }
  function navKey(code) {
    if (!buttons.length) return;
    const step = d => {
      let i = sel;
      for (let k = 0; k < buttons.length; k++) { i = (i + d + buttons.length) % buttons.length; if (!buttons[i].disabled) break; }
      sel = i; Sfx.ui();
    };
    const horizontal = Game.state === 'levelup';
    if (code === 'ArrowUp' || code === 'KeyW') step(-1);
    else if (code === 'ArrowDown' || code === 'KeyS') step(1);
    else if (code === 'ArrowLeft' || code === 'KeyA') { const b = buttons[sel]; if (b && b.adjust) { b.adjust(-1); Sfx.ui(); } else if (horizontal) step(-1); }
    else if (code === 'ArrowRight' || code === 'KeyD') { const b = buttons[sel]; if (b && b.adjust) { b.adjust(1); Sfx.ui(); } else if (horizontal) step(1); }
  }
  function drawButton(g, i) {
    const b = buttons[i], on = i === sel && !b.disabled;
    pxRect(g, b.x, b.y, b.w, b.h, b.disabled ? PAL.paper3 : on ? PAL.red : PAL.cream);
    pxFrame(g, b.x, b.y, b.w, b.h, PAL.ink);
    if (on) { pxRect(g, b.x + 3, b.y + b.h / 2 - 1, 2, 2, PAL.cream); }
    drawText(g, b.label, b.x + b.w / 2, b.y + Math.round((b.h - 12) / 2), 'body', b.disabled ? PAL.paper4 : on ? PAL.white : PAL.ink, 'center');
  }
  // 버튼 세로 목록
  function buttonList(g, items, cx, y, w = 150, h = 18, gap = 5) {
    for (const it of items) { const i = addButton(Object.assign({x: Math.round(cx - w / 2), y, w, h}, it)); drawButton(g, i); y += h + gap; }
    return y;
  }

  // ---------- 공통 그림
  function panel(g, x, y, w, h) {
    x = Math.round(x); y = Math.round(y);
    pxRect(g, x + 2, y + 2, w, h, 'rgba(10,8,14,0.5)');
    pxRect(g, x, y, w, h, PAL.cream);
    pxFrame(g, x, y, w, h, PAL.ink);
    pxFrame(g, x + 2, y + 2, w - 4, h - 4, PAL.paper2);
    for (const [cx, cy] of [[x + 4, y + 4], [x + w - 7, y + 4], [x + 4, y + h - 7], [x + w - 7, y + h - 7]]) pxRect(g, cx, cy, 3, 3, PAL.red);
  }
  function dim(g, a = 0.55, color = '20,18,30') { g.fillStyle = `rgba(${color},${a})`; g.fillRect(0, 0, W, H); }
  function wrap(str, font, maxW) {
    const lines = []; let cur = '';
    for (const word of str.split(' ')) {
      const t = cur ? cur + ' ' + word : word;
      if (textWidth(t, font) <= maxW) { cur = t; continue; }
      if (cur) lines.push(cur);
      if (textWidth(word, font) <= maxW) { cur = word; continue; }
      cur = '';                                 // 긴 낱말은 글자 단위로 나눔
      for (const ch of word) { if (textWidth(cur + ch, font) > maxW) { lines.push(cur); cur = ch; } else cur += ch; }
    }
    if (cur) lines.push(cur);
    return lines;
  }
  function paragraph(g, str, x, y, maxW, font = 'small', color = PAL.ink, lh = 12, align = 'left') {
    for (const line of wrap(str, font, maxW)) { drawText(g, line, x, y, font, color, align); y += lh; }
    return y;
  }
  function icon2x(g, img, x, y) { g.drawImage(img, Math.round(x), Math.round(y), img.width * 2, img.height * 2); }

  // ---------- HUD
  function drawHud(g) {
    const G = Game, P = G.player;
    // 경험치 막대 (맨 위)
    const need = CFG.xpNeed(G.level);
    pxRect(g, 0, 0, W, 4, PAL.ink);
    pxRect(g, 0, 0, Math.round(W * Math.min(1, G.xp / need)), 3, PAL.soul2);
    pxRect(g, 0, 0, Math.round(W * Math.min(1, G.xp / need)), 1, PAL.soul);
    // 체력
    for (let i = 0; i < P.maxHp; i++) g.drawImage(i < P.hp ? ICON.heart : ICON.heartEmpty, 6 + i * 9, 8);
    drawText(g, `Lv ${G.level}`, 8 + P.maxHp * 9, 7, 'small', PAL.cream, 'left', PAL.ink);
    // 작은 먹물 막대 (주 표시는 커서 옆 먹물 방울)
    const ix = 18, iy = 20, iw = 44, f = G.ink / G.inkMax();
    drawText(g, '먹', 6, iy - 3, 'small', PAL.cream, 'left', PAL.ink);
    pxRect(g, ix, iy, iw + 2, 5, PAL.ink);
    pxRect(g, ix + 1, iy + 1, iw, 3, PAL.paper3);
    pxRect(g, ix + 1, iy + 1, Math.round(iw * f), 3, f <= CFG.ink.lowRatio ? PAL.red : PAL.ink2);
    // 얻은 진화
    EVOLUTIONS.filter(e => G.evo[e.id]).forEach((e, k) => g.drawImage(abilIcon(e.icon), 6 + k * 12, 30));
    // 시간, 처치 수
    drawText(g, G.act === ENDLESS ? `무한 ${fmtTime(G.t)}` : fmtTime(G.globalT()), W / 2, 7, 'body', PAL.cream, 'center', PAL.ink);
    if (G.diff === 'easy') drawText(g, '쉬움', W / 2, 22, 'small', PAL.soul, 'center', PAL.ink);
    drawText(g, `처치 ${G.kills}`, W - 6, 7, 'small', PAL.cream, 'right', PAL.ink);
    if (G.god) drawText(g, '무적', W - 6, 19, 'small', PAL.gold, 'right', PAL.ink);
    Boss.drawHud(g);
    Events.drawHud(g);
    // 큰 안내 문구 (막 제목, 보스 등장)
    const bn = G.state === 'play' ? G.banner : null;
    if (bn) {
      const fadeIn = Math.min(1, bn.t / 0.25), left = bn.life - bn.t;
      if (!(left < 0.4 && ((left * 20) | 0) % 2)) {
        const y = 96;
        if (fadeIn >= 1 || ((bn.t * 30) | 0) % 2) {
          drawText(g, bn.text, W / 2, y, bn.small ? 'bold' : 'huge', bn.color, 'center', PAL.ink);
          if (bn.sub) drawText(g, bn.sub, W / 2, y + (bn.small ? 16 : 36), 'body', PAL.cream, 'center', PAL.ink);
        }
      }
    }
  }

  // ---------- 커서 옆 먹물 방울 (평소 흐리게, 그리는 동안 선명, 20% 이하 깜빡임)
  const dropCache = {};
  function drawCursor(g) {
    const G = Game, m = Input.mouse;
    if (G.state === 'play') {
      const drawing = !!G.stroke;
      const ratio = G.ink / G.inkMax(), low = ratio <= CFG.ink.lowRatio;
      const h = 11 + G.abil.inkpot;                   // 큰 먹통: 방울이 커짐
      const shape = dropCache[h] || (dropCache[h] = dropShape(h));
      const x = Math.round((m.inside ? m.x : 16) + 7), y = Math.round((m.inside ? m.y : H - 30) + 5);
      let alpha = drawing ? 1 : 0.55;
      if (low && ((G.realTime * 5) | 0) % 2) alpha *= 0.35;
      g.globalAlpha = alpha;
      const filled = Math.round(ratio * shape.h);
      shape.rows.forEach(([a, b], yy) => pxRect(g, x + a - 1, y + yy - 1, b - a + 3, 3, PAL.ink));   // 외곽선
      shape.rows.forEach(([a, b], yy) => {
        const isFilled = yy >= shape.h - filled;
        pxRect(g, x + a, y + yy, b - a + 1, 1, isFilled ? (low ? PAL.red : PAL.ink2) : PAL.cream);
      });
      if (filled > 2) pxRect(g, x + shape.rows[shape.h - 3][0] + 1, y + shape.h - 3, 1, 1, PAL.white);
      g.globalAlpha = 1;
      // 그리는 중: 지금 인식된 부적을 작은 아이콘으로
      if (drawing && G.preview) {
        const img = ICON[TALISMAN[G.preview].icon];
        pxRect(g, x + shape.w + 3, y - 2, img.width + 2, img.height + 2, PAL.cream);
        g.drawImage(img, x + shape.w + 4, y - 1);
      }
    }
    if (msg) {
      const x = m.inside ? m.x : W / 2, y = m.inside ? m.y + 20 : H / 2;
      if (!(msg.t < 0.3 && ((msg.t * 20) | 0) % 2)) drawText(g, msg.text, x, y, 'bold', msg.color, 'center', PAL.ink);
    }
  }

  // ---------- 타이틀
  const titleCircle = Array.from({length: 80}, (_, i) => {
    const a = -Math.PI / 2 + i / 79 * TAU * 1.04;
    return {x: W / 2 + Math.cos(a) * 92 + Math.sin(i * 0.7) * 1.2, y: 112 + Math.sin(a) * 70};
  });
  function drawTitle(g) {
    buttons = [];
    Background.draw(g, CFG.world.w / 2 - W / 2, CFG.world.h * 0.72 - H / 2 - 20);
    dim(g, 0.6);
    // 먹으로 원을 그리고 붉게 바뀌는 봉인진 (4초마다 반복)
    const t = Game.realTime % 4, n = Math.min(titleCircle.length, Math.floor(t / 1.6 * titleCircle.length));
    if (n > 1) {
      const red = t > 1.8 && !(t < 2 && ((t * 20) | 0) % 2);
      const stamp = brushStamp(g, red ? PAL.red : PAL.ink, red ? PAL.red2 : PAL.ink2, 3);
      for (let i = 1; i < n; i++) plotLine(titleCircle[i - 1].x, titleCircle[i - 1].y, titleCircle[i].x, titleCircle[i].y, stamp);
    }
    drawText(g, '그리기 서바이버', W / 2, 86, 'huge', PAL.cream, 'center', PAL.ink);
    drawText(g, '견습 봉인술사 서연, 붓으로 마을을 지키다', W / 2, 126, 'body', PAL.paperHi, 'center', PAL.ink);
    const page = p => () => { Game.menu = {page: p, from: 'title'}; Game.state = 'pause'; resetSel(); };
    const open = Records.endlessUnlocked;
    // 두 줄: 왼쪽 (시작하기, 무한 모드, 그리기 연습), 오른쪽 (기록, 진화 도감, 설정)
    const cols = [
      [{label: '시작하기', action: () => { Game.menu = {page: 'diff', from: 'title', target: 'story'}; Game.state = 'pause'; resetSel(); }},
       {label: open ? '무한 모드' : '무한 모드 (엔딩 후)', disabled: !open, action: () => { Game.menu = {page: 'diff', from: 'title', target: 'endless'}; Game.state = 'pause'; resetSel(); }},
       {label: '그리기 연습', action: () => Game.startPractice()}],
      [{label: '기록', action: page('records')}, {label: '도감', action: page('codex')}, {label: '설정', action: page('settings')}]];
    const saved = Game.savedRun;                                   // 저장한 진행이 있으면 위에 "이어하기" (첫 번째로 선택됨)
    if (saved) buttonList(g, [{label: `이어하기 · ${ACTS[saved.next].name}부터 (Lv ${saved.level})`, action: () => Game.continueRun()}], W / 2, 164, 314, 18, 6);
    cols.forEach((col, c) => buttonList(g, col, W / 2 + (c ? 82 : -82), 192, 150, 18, 6));
    const R = Records.data;
    if (R.runs) drawText(g, `최고 점수 ${R.bestScore} · 최다 처치 ${R.mostKills} · 최고 도달 ${Records.reachText()}` + (open ? ` · 무한 ${fmtTime(R.endlessBest)}` : ''),
      W / 2, 272, 'small', PAL.gold, 'center', PAL.ink);
    drawText(g, Input.touch ? '화면 왼쪽을 눌러 이동 · 오른쪽에 손가락으로 그려서 부적 발동' : 'WASD 이동 · 마우스 왼쪽 버튼을 누른 채 그려서 부적 발동', W / 2, 290, 'small', PAL.paperHi, 'center', PAL.ink);
    drawText(g, 'Galmuri by quiple, SIL Open Font License 1.1', W / 2, H - 14, 'small', PAL.paper2, 'center');
    drawText(g, `v${GAME_VERSION}`, 6, H - 14, 'small', PAL.paper2, 'left');
    if (Game.dev) drawText(g, '개발자 모드', W - 6, H - 14, 'small', PAL.red3, 'right');
  }

  // ---------- 부적 해금 안내 (막 시작)
  const demoLine = Array.from({length: 40}, (_, i) => ({x: 30 + i * 2.6 + Math.sin(i / 6) * 4, y: 66 - i * 1.2 + Math.sin(i / 4) * 2}));
  const demoCircle = Array.from({length: 50}, (_, i) => { const a = -Math.PI / 2 + i / 49 * TAU * 1.03; return {x: 85 + Math.cos(a) * 36, y: 46 + Math.sin(a) * 28}; });
  // 지그재그: 꼭짓점 사이를 잘게 나눈 점
  const demoZig = (() => {
    const v = [[22, 64], [50, 26], [72, 68], [98, 24], [122, 66], [146, 30]], out = [];
    for (let k = 1; k < v.length; k++) for (let i = 0; i < 8; i++) out.push({x: lerp(v[k - 1][0], v[k][0], i / 8), y: lerp(v[k - 1][1], v[k][1], i / 8)});
    out.push({x: 146, y: 30});
    return out;
  })();
  const demoSquare = (() => {
    const v = [[44, 14], [128, 16], [126, 80], [42, 78], [44, 16]], out = [];
    for (let k = 1; k < v.length; k++) for (let i = 0; i < 12; i++) out.push({x: lerp(v[k - 1][0], v[k][0], i / 12), y: lerp(v[k - 1][1], v[k][1], i / 12)});
    out.push({x: 44, y: 16});
    return out;
  })();
  const DEMOS = {
    slash: {pts: demoLine, ghosts: [[52, 46], [95, 34], [70, 66]], sprite: 'jabgwi', done: 'flash', vanish: true, color: PAL.white},
    seal: {pts: demoCircle, ghosts: [[70, 40], [95, 52], [84, 30]], sprite: 'jabgwi', done: 'flash', vanish: true, closed: true, color: PAL.red},
    thunder: {pts: demoZig, ghosts: [[40, 40], [60, 52], [86, 44], [110, 50], [132, 42], [74, 34]], sprite: 'swarm', done: 'shock', vanish: true, color: PAL.J},
    bomb: {pts: (() => {                         // 삼각형
      const v = [[86, 10], [140, 80], [32, 80], [86, 12]], out = [];
      for (let k = 1; k < v.length; k++) for (let i = 0; i < 14; i++) out.push({x: lerp(v[k - 1][0], v[k][0], i / 14), y: lerp(v[k - 1][1], v[k][1], i / 14)});
      return out;
    })(), ghosts: [[86, 52], [70, 64], [106, 64], [140, 40], [30, 40]], sprite: 'shell', done: 'flash', vanish: true, closed: true, color: PAL.e, color2: PAL.o},
    rope: {pts: demoSquare, ghosts: [[66, 54], [100, 40], [84, 30]], sprite: 'jabgwi', done: 'freeze', closed: true, color: PAL.Y, color2: PAL.y},
  };
  function demoCard(g, x, y, key) {
    const D = DEMOS[key], pts = D.pts, closed = !!D.closed;
    const w = 190, h = 186, T = TALISMAN[key];
    panel(g, x, y, w, h);
    // 그림 시연 영역
    const ax = x + 10, ay = y + 10;
    pxRect(g, ax, ay, w - 20, 92, PAL.paper);
    pxFrame(g, ax, ay, w - 20, 92, PAL.paper3);
    const t = Game.introT % 3.2, n = Math.min(pts.length, Math.floor(t / 1.4 * pts.length));
    const done = n >= pts.length;
    // 요괴 몇 마리
    const spec = SPRITE_SPECS[D.sprite];
    for (const [gx, gy] of D.ghosts) {
      const variant = done && t < 2.8 ? D.done : null;
      if (!(done && D.vanish && t > 2.0)) drawSprite(g, D.sprite, 'move', Game.introT + gx, ax + gx, ay + gy + spec.h / 2, gx > 80, variant);
    }
    if (n > 1) {
      // 다 그리면 부적 색으로 바뀜 (닫힌 도형은 깜빡이다 바뀌고, 열린 선은 번쩍인 뒤 먹으로)
      const lit = closed ? done && !(t < 1.7 && ((t * 20) | 0) % 2) : done && t < 1.55;
      const stamp = brushStamp(g, lit ? D.color : PAL.ink, lit ? (D.color2 || (closed ? PAL.red2 : D.color)) : PAL.ink2, 2);
      for (let i = 1; i < n; i++) plotLine(ax + pts[i - 1].x, ay + pts[i - 1].y, ax + pts[i].x, ay + pts[i].y, stamp);
    }
    if (!done) {                             // 붓 끝
      const p = pts[Math.max(0, n - 1)];
      pxRect(g, ax + p.x - 1, ay + p.y - 1, 3, 3, PAL.red);
    }
    g.drawImage(ICON[T.icon], x + 12, y + 110);
    drawText(g, T.name, x + 28, y + 109, 'bold', PAL.ink);
    drawText(g, `그리는 모양: ${T.shape}`, x + w - 12, y + 111, 'small', PAL.ink2, 'right');
    paragraph(g, T.desc, x + 12, y + 128, w - 24, 'small', PAL.ink, 12);
  }
  function drawIntro(g) {
    dim(g, 0.7);
    drawText(g, `${ACTS[Game.act].name} · ${ACTS[Game.act].place}`, W / 2, 18, 'huge', PAL.cream, 'center', PAL.ink);
    drawText(g, '새 부적을 익혔다', W / 2, 54, 'body', PAL.red3, 'center', PAL.ink);
    const act = ACTS[Game.act], keys = act.newTalismans;
    if (keys.length === 1) demoCard(g, W / 2 - 95, 76, keys[0]);        // 새 부적이 하나면 가운데에
    else { demoCard(g, W / 2 - 200, 76, keys[0]); demoCard(g, W / 2 + 10, 76, keys[1]); }
    const lines = Game.act === 1 ? ['WASD 이동 · 마우스 왼쪽 버튼을 누른 채 그리기 · 그리는 동안 시간이 느려진다', ...act.hints] : act.hints;
    lines.forEach((l, i) => drawText(g, l, W / 2, 274 + i * 13, 'small', PAL.cream, 'center', PAL.ink));
    drawText(g, 'ESC/스페이스바 일시정지', W / 2, 274 + lines.length * 13, 'small', PAL.cream, 'center', PAL.ink);
    if (((Game.introT * 2) | 0) % 2 === 0) drawText(g, '클릭하거나 스페이스바를 눌러 시작', W / 2, 318, 'bold', PAL.white, 'center', PAL.ink);
  }

  // ---------- 레벨업 카드 3장
  function drawLevelUp(g) {
    dim(g, 0.6);
    const G = Game, appear = Math.min(1, G.choiceT / 0.25);
    drawText(g, '레벨 업!', W / 2, 30, 'huge', PAL.gold, 'center', PAL.ink);
    drawText(g, `Lv ${G.level - G.pendingLevels + 1} — 능력 하나를 고르세요`, W / 2, 66, 'body', PAL.cream, 'center', PAL.ink);
    const cw = 160, ch = 178, gap = 14, x0 = W / 2 - (cw * 3 + gap * 2) / 2;
    G.choices.forEach((c, i) => {
      const x = x0 + i * (cw + gap), y = 90 + Math.round((1 - appear) * 40);
      const bi = addButton({x, y, w: cw, h: ch, action: () => G.choose(i)});
      const on = bi === sel;
      panel(g, x, y - (on ? 3 : 0), cw, ch);
      const yy = y - (on ? 3 : 0), evo = c.kind === 'evo';
      if (evo) {                                  // 진화 카드: 금빛 테두리가 반짝임
        const glow = ((G.realTime * 6) | 0) % 2 ? PAL.gold : PAL.o;
        pxFrame(g, x + 1, yy + 1, cw - 2, ch - 2, glow); pxFrame(g, x + 2, yy + 2, cw - 4, ch - 4, glow);
      }
      if (c.def.variant) pxFrame(g, x + 2, yy + 2, cw - 4, ch - 4, PAL.U);   // 부적 변형: 보랏빛 테두리
      if (on) { pxFrame(g, x - 1, yy - 1, cw + 2, ch + 2, PAL.red); pxFrame(g, x - 2, yy - 2, cw + 4, ch + 4, PAL.red); }
      const d = c.def, img = abilIcon(d.icon);
      pxRect(g, x + cw / 2 - 16, yy + 12, 32, 32, evo ? PAL.ink : PAL.paper);
      pxFrame(g, x + cw / 2 - 16, yy + 12, 32, 32, evo ? PAL.gold : PAL.ink);
      icon2x(g, img, x + cw / 2 - img.width, yy + 28 - img.height);
      drawText(g, d.name, x + cw / 2, yy + 52, 'bold', PAL.ink, 'center');
      let sub;
      if (evo) sub = '진화!';
      else if (c.kind === 'abil') { const lv = G.abil[d.id]; sub = (d.variant ? '부적 변형 · ' : '') + (lv === 0 ? '새 능력' : `Lv ${lv} → ${lv + 1}`); }
      else sub = '유틸리티';
      drawText(g, sub, x + cw / 2, yy + 68, evo ? 'bold' : 'small', d.variant ? PAL.U : evo || (c.kind === 'abil' && G.abil[d.id] === 0) ? PAL.red : PAL.ink2, 'center');
      const lvNext = c.kind === 'abil' ? G.abil[d.id] + 1 : 1;
      paragraph(g, d.desc(lvNext), x + cw / 2, yy + 86, cw - 20, 'small', PAL.ink, 13, 'center');
      if (evo) {                                  // 재료 두 능력
        const [a, b] = d.needs.map(n => abilIcon(ABILITIES.find(v => v.id === n).icon));
        g.drawImage(a, x + cw / 2 - 22 - (a.width >> 1), yy + ch - 30); drawText(g, '+', x + cw / 2 - 6, yy + ch - 31, 'small', PAL.ink2, 'center');
        g.drawImage(b, x + cw / 2 + 10 - (b.width >> 1), yy + ch - 30);
      } else if (c.kind === 'abil') {             // 이 능력이 진화 재료면 짝과 결과를 알려 줌
        const e = evoFor(G, d.id);
        if (e) drawText(g, `★ +${abilName(e.needs.find(n => n !== d.id))} → ${e.name}`, x + cw / 2, yy + ch - 38, 'small', PAL.red, 'center');
      }
      // 레벨 점 (최대 5)
      if (c.kind === 'abil') { const mx = abilMax(d); for (let k = 0; k < mx; k++) pxRect(g, x + cw / 2 - mx * 4.5 + 1 + k * 9, yy + ch - 22, 6, 6, k < lvNext ? (k === lvNext - 1 ? PAL.red : PAL.ink2) : PAL.paper3); }
      drawText(g, `[${i + 1}]`, x + cw - 8, yy + ch - 16, 'small', PAL.ink3, 'right');
    });
    drawText(g, '1·2·3 키 또는 클릭으로 선택 · ESC 메뉴', W / 2, 286, 'small', PAL.cream, 'center', PAL.ink);
  }

  // ---------- 일시정지 메뉴
  function back() { if (Game.menu.from === 'title') { Game.state = 'title'; resetSel(); } else { Game.menu.page = 'main'; resetSel(); } }
  // 일시정지 메뉴 오른쪽: 지금까지 고른 능력 (진화 → 능력 → 부적 변형 → 유틸리티)
  function drawOwned(g, x, y, w, h) {
    const G = Game;
    panel(g, x, y, w, h);
    drawText(g, '고른 능력', x + w / 2, y + 10, 'big', PAL.ink, 'center');
    drawText(g, `Lv ${G.level}`, x + w - 10, y + 16, 'small', PAL.ink3, 'right');
    const rows = [];
    for (const e of EVOLUTIONS) if (G.evo[e.id]) rows.push({icon: e.icon, name: e.name, lv: '진화', frame: PAL.gold, fill: PAL.ink, color: PAL.gold});
    for (const a of ABILITIES) if (G.abil[a.id] > 0 && !a.variant) rows.push({icon: a.icon, name: a.name, lv: `${G.abil[a.id]}/${abilMax(a)}`, max: G.abil[a.id] >= abilMax(a)});
    for (const a of ABILITIES) if (G.abil[a.id] > 0 && a.variant) rows.push({icon: a.icon, name: a.name, lv: `${G.abil[a.id]}/${abilMax(a)}`, max: G.abil[a.id] >= abilMax(a), frame: PAL.U});
    let ty = y + 38;
    if (!rows.length) drawText(g, '아직 고른 능력이 없다', x + w / 2, ty + 20, 'body', PAL.ink3, 'center');
    const colW = (w - 24) / 2, rowH = 19, perCol = Math.max(1, Math.floor((h - 76) / rowH));
    rows.slice(0, perCol * 2).forEach((r, k) => {
      const cx = Math.round(x + 10 + Math.floor(k / perCol) * (colW + 4)), cy = ty + (k % perCol) * rowH;
      const img = abilIcon(r.icon);
      pxRect(g, cx, cy, 20, 20, r.fill || PAL.paper); pxFrame(g, cx, cy, 20, 20, r.frame || PAL.ink);
      g.drawImage(img, cx + 10 - (img.width >> 1), cy + 10 - (img.height >> 1));
      drawText(g, r.name, cx + 25, cy + 4, 'body', PAL.ink);
      drawText(g, r.lv, cx + colW - 4, cy + 5, 'small', r.color || (r.max ? PAL.red : PAL.ink2), 'right');
    });
    if (rows.length > perCol * 2) drawText(g, `외 ${rows.length - perCol * 2}개`, x + w - 10, y + h - 30, 'small', PAL.ink3, 'right');
    // 유틸리티: 한 줄로
    const U = G.util, parts = [];
    if (U.dmg) parts.push(`피해 +${U.dmg * 10}%`);
    if (U.speed) parts.push(`이동 +${U.speed * 5}%`);
    if (U.regen) parts.push(`먹물 회복 +${U.regen * 10}%`);
    if (U.maxhp) parts.push(`최대 체력 +${U.maxhp}`);
    if (U.heal) parts.push(`체력 회복 ${U.heal}번`);
    pxRect(g, x + 10, y + h - 22, w - 20, 1, PAL.paper3);
    drawText(g, parts.length ? parts.join(' · ') : '유틸리티 없음', x + w / 2, y + h - 16, 'small', parts.length ? PAL.ink2 : PAL.ink3, 'center');
  }
  // 도감 위쪽 탭: 능력 / 진화
  // 도감 칸 안에 요괴 그림 (첫 프레임, box 안에 맞춤). 못 찾은 요괴는 검은 그림자
  const silCache = {};
  function codexSprite(g, name, cx, cy, box, dark) {
    const S = SPR[name]; if (!S) return;
    const {w, h} = S.spec, k = Math.min(2, box / Math.max(w, h));
    const img = dark ? (silCache[name] || (silCache[name] = tinted(S.sheet, PAL.ink2))) : S.sheet;
    g.drawImage(img, 0, 0, w, h, Math.round(cx - w * k / 2), Math.round(cy - h * k / 2), Math.round(w * k), Math.round(h * k));
  }
  function codexTabs(g, cur) {
    [['abil', '능력 도감'], ['evo', '진화 도감'], ['enemy', '적 도감']].forEach(([id, label], k) => {
      const x = W / 2 - 186 + k * 126, y = 22, w = 118, h = 20, on = id === cur;
      const i = addButton({x, y, w, h, label, action: () => { if (!on) { Game.menu.tab = id; resetSel(); } }});
      pxRect(g, x, y, w, h, on ? PAL.red : i === sel ? PAL.paperHi : PAL.cream); pxFrame(g, x, y, w, h, on ? PAL.red2 : i === sel ? PAL.red : PAL.ink);
      drawText(g, label, x + w / 2, y + 4, 'body', on ? PAL.white : PAL.ink, 'center');
    });
  }
  function drawPause(g) {
    const G = Game, page = G.menu.page;
    if (G.menu.from === 'title') { drawTitleBg(g); } else dim(g, 0.6);
    if (page === 'main' && G.menu.from === 'story') {               // 스토리 중 메뉴
      panel(g, W / 2 - 110, 78, 220, 160);
      drawText(g, '일시정지', W / 2, 92, 'big', PAL.ink, 'center');
      buttonList(g, [
        {label: '계속하기', action: () => G.closePause()},
        {label: '스토리 건너뛰기', action: () => { G.state = 'story'; Music.stop(0.5); Story.skip(); }},
        {label: '설정', action: () => { G.menu.page = 'settings'; resetSel(); }},
        {label: '타이틀로', action: () => { Story.cancel(); G.toTitle(); }},
      ], W / 2, 118);
      drawText(g, 'ESC: 계속하기', W / 2, 220, 'small', PAL.ink3, 'center');
    } else if (page === 'main') {
      const mx = G.menu.from === 'title' ? W / 2 : 168;            // 게임 중: 왼쪽 메뉴, 오른쪽 지금까지 고른 능력
      if (G.menu.from !== 'title') drawOwned(g, 296, 34, 316, 292);
      panel(g, mx - 110, 58, 220, 220);
      drawText(g, '일시정지', mx, 72, 'big', PAL.ink, 'center');
      buttonList(g, [
        {label: '계속하기', action: () => G.closePause()},
        {label: '부적 안내', action: () => { G.menu.page = 'guide'; resetSel(); }},
        {label: '진화 안내', action: () => { G.menu.page = 'evo'; resetSel(); }},
        {label: '설정', action: () => { G.menu.page = 'settings'; resetSel(); }},
        {label: '이 막 처음부터', action: () => G.restartAct()},
        {label: '타이틀로', action: () => G.toTitle()},
      ], mx, 98);
      drawText(g, 'ESC·스페이스바: 계속하기', mx, 258, 'small', PAL.ink3, 'center');
    } else if (page === 'guide') {
      panel(g, W / 2 - 230, 26, 460, 306);
      drawText(g, '부적 안내', W / 2, 38, 'big', PAL.ink, 'center');
      let y = 62;
      for (const key of Object.keys(TALISMAN)) {
        const T = TALISMAN[key], open = G.unlocked.includes(key);
        pxRect(g, W / 2 - 214, y, 24, 24, PAL.paper); pxFrame(g, W / 2 - 214, y, 24, 24, PAL.ink);
        g.drawImage(open ? ICON[T.icon] : ICON.iconLock, W / 2 - 207, y + 6);
        if (open) {
          drawText(g, T.name, W / 2 - 182, y, 'bold', PAL.ink);
          drawText(g, `그리는 모양: ${T.shape}`, W / 2 + 214, y + 1, 'small', PAL.red, 'right');
          paragraph(g, T.desc, W / 2 - 182, y + 15, 390, 'small', PAL.ink2, 11);
        } else {
          drawText(g, '???', W / 2 - 182, y, 'bold', PAL.ink3);
          drawText(g, `${T.act}막에서 해금`, W / 2 - 182, y + 15, 'small', PAL.ink3);
        }
        y += 42;
      }
      buttonList(g, [{label: '뒤로', action: back}], W / 2, 300, 120);
    } else if (page === 'diff') {                                    // 난이도 고르기 (시작하기·무한 모드)
      panel(g, W / 2 - 200, 40, 400, 270);
      drawText(g, G.menu.target === 'endless' ? '무한 모드 · 난이도' : '난이도', W / 2, 52, 'big', PAL.ink, 'center');
      const go = d => () => { if (G.menu.target === 'endless') G.startEndless(false, d); else G.startNewGame(d); };
      const opts = [
        ['easy', '쉬움', '처음 하거나 편하게 이야기를 보고 싶다면', ['체력 하트 +2, 맞은 뒤 무적 시간이 길다', '요괴가 적게, 느리게 나오고 체력이 낮다 (혼은 더 많이)', '보스 체력 70%, 약초가 자주 떨어진다', '묵귀: 먹물 원이 천천히 좁아지고 핵 봉인 2번']],
        ['normal', '보통', '원래 난이도', ['기획한 그대로의 난이도']],
      ];
      let y = 82;
      opts.forEach(([id, name, sub, lines]) => {
        const h = id === 'easy' ? 92 : 50;
        const i = addButton({x: W / 2 - 180, y, w: 360, h, label: name, action: go(id)});
        const on = i === sel;
        pxRect(g, W / 2 - 180, y, 360, h, on ? PAL.paperHi : PAL.cream); pxFrame(g, W / 2 - 180, y, 360, h, on ? PAL.red : PAL.ink);
        drawText(g, name, W / 2 - 168, y + 6, 'bold', on ? PAL.red : PAL.ink);
        drawText(g, sub, W / 2 + 168, y + 8, 'small', PAL.ink3, 'right');
        lines.forEach((l, k) => drawText(g, '· ' + l, W / 2 - 168, y + 26 + k * 15, 'small', PAL.ink2));
        y += h + 8;
      });
      buttonList(g, [{label: '뒤로', action: back}], W / 2, 280, 120);
    } else if (page === 'records') {
      panel(g, W / 2 - 170, 50, 340, 250);
      drawText(g, '기록', W / 2, 62, 'big', PAL.ink, 'center');
      const R = Records.data;
      const rows = [['최고 점수', `${R.bestScore}`], ['최다 처치 수', `${R.mostKills}`], ['최고 도달', Records.reachText()],
        ['무한 모드 최장 생존', Records.endlessUnlocked ? fmtTime(R.endlessBest) : '엔딩을 보면 열림'], ['엔딩을 본 횟수', R.clearsEasy ? `${R.clears} (쉬움 ${R.clearsEasy})` : `${R.clears}`], ['플레이한 판', `${R.runs}`]];
      let y = 92;
      for (const [k, v] of rows) {
        drawText(g, k, W / 2 - 140, y, 'body', PAL.ink2); drawText(g, v, W / 2 + 140, y, 'body', PAL.ink, 'right');
        pxRect(g, W / 2 - 140, y + 15, 280, 1, PAL.paper2); y += 22;
      }
      drawText(g, '기록은 이 브라우저에 저장됩니다', W / 2, 232, 'small', PAL.ink3, 'center');
      buttonList(g, [{label: '뒤로', action: back}], W / 2, 266, 120);
    } else if (page === 'codex' && G.menu.tab === 'enemy') {       // 도감: 적 탭
      panel(g, W / 2 - 250, 14, 500, 332);
      codexTabs(g, 'enemy');
      const C = Records.enemyCodex, found = ENEMY_CODEX.filter(e => C[e.id]).length;
      drawText(g, `발견 ${found} / ${ENEMY_CODEX.length} · 한 번이라도 쓰러뜨린 요괴가 기록된다`, W / 2, 52, 'small', PAL.ink2, 'center');
      const colW = 236, rowH = 36, perCol = Math.ceil(ENEMY_CODEX.length / 2);
      let selE = null;
      ENEMY_CODEX.forEach((e, k) => {
        const x = W / 2 - 240 + Math.floor(k / perCol) * (colW + 8), y = 64 + (k % perCol) * rowH;
        const n = C[e.id] || 0, got = n > 0;
        const i = addButton({x, y, w: colW, h: rowH - 3, label: e.name, action: () => {}});
        if (i === sel) { selE = e; pxRect(g, x, y, colW, rowH - 3, PAL.paperHi); pxFrame(g, x, y, colW, rowH - 3, PAL.red); }
        pxRect(g, x + 2, y + 1, 31, 31, got ? PAL.paper2 : PAL.paper3); pxFrame(g, x + 2, y + 1, 31, 31, got ? (e.id.startsWith('boss') ? PAL.red : PAL.ink) : PAL.ink3);
        codexSprite(g, e.sprite, x + 17, y + 16, 29, !got);
        drawText(g, got ? e.name : '???', x + 39, y + 4, 'body', got ? PAL.ink : PAL.ink3);
        drawText(g, e.from, x + 39, y + 19, 'small', PAL.ink3);
        if (got) drawText(g, `${n >= 10000 ? Math.floor(n / 1000) + '천' : n}마리`, x + colW - 6, y + 12, 'small', PAL.ink2, 'right');
      });
      const by = 64 + perCol * rowH + 2;
      pxRect(g, W / 2 - 240, by, 480, 1, PAL.paper3);
      if (selE && C[selE.id]) {
        drawText(g, `잘 통하는 부적: ${selE.weak}`, W / 2 - 236, by + 4, 'small', PAL.red2);
        paragraph(g, selE.desc, W / 2 - 236, by + 16, 472, 'small', PAL.ink2, 11);
      } else drawText(g, selE ? '아직 쓰러뜨리지 못한 요괴' : '칸을 고르면 설명이 나온다', W / 2, by + 8, 'small', PAL.ink3, 'center');
      buttonList(g, [{label: '뒤로', action: back}], W / 2, 318, 120);
    } else if (page === 'codex' && G.menu.tab !== 'evo') {         // 도감: 능력 탭
      panel(g, W / 2 - 250, 14, 500, 332);
      codexTabs(g, 'abil');
      const list = ABILITIES, found = list.filter(a => Records.abilCodex[a.id]).length;
      drawText(g, `발견 ${found} / ${list.length} · 레벨업에서 한 번이라도 고른 능력이 기록된다`, W / 2, 52, 'small', PAL.ink2, 'center');
      const colW = 236, rowH = 25, perCol = Math.ceil(list.length / 2);
      let selDef = null;
      list.forEach((a, k) => {
        const x = W / 2 - 240 + Math.floor(k / perCol) * (colW + 8), y = 66 + (k % perCol) * rowH;
        const lv = Records.abilCodex[a.id] || 0, got = lv > 0;
        const i = addButton({x, y, w: colW, h: rowH - 3, action: () => {}});
        const on = i === sel;
        if (on) { selDef = a; pxRect(g, x, y, colW, rowH - 3, PAL.paperHi); pxFrame(g, x, y, colW, rowH - 3, PAL.red); }
        pxRect(g, x + 2, y + 1, 20, 20, got ? PAL.paper : PAL.paper2); pxFrame(g, x + 2, y + 1, 20, 20, got ? (a.variant ? PAL.U : PAL.ink) : PAL.ink3);
        const img = got ? abilIcon(a.icon) : ICON.iconLock;
        g.drawImage(img, x + 12 - (img.width >> 1), y + 11 - (img.height >> 1));
        drawText(g, got ? a.name : '???', x + 28, y + 5, 'body', got ? PAL.ink : PAL.ink3);
        const where = a.needs ? `${TALISMAN[a.needs].name} 해금 뒤` : '1막부터';
        drawText(g, got ? `최고 Lv ${lv}/${abilMax(a)}` : where, x + colW - 6, y + 6, 'small', got ? (lv >= abilMax(a) ? PAL.red : PAL.ink2) : PAL.ink3, 'right');
      });
      // 고른 칸의 설명 (키보드·마우스로 고르면 바뀜)
      const by = 66 + perCol * rowH + 2;
      pxRect(g, W / 2 - 240, by, 480, 1, PAL.paper3);
      if (selDef) {
        const lv = Records.abilCodex[selDef.id] || 0;
        paragraph(g, lv ? `${selDef.name}${selDef.variant ? ' (부적 변형)' : ''} · Lv ${lv}: ${selDef.desc(lv)}` : '아직 고른 적 없는 능력. 레벨업 카드에서 고르면 기록된다',
          W / 2 - 236, by + 6, 472, 'small', lv ? PAL.ink2 : PAL.ink3, 11);
      } else drawText(g, '칸을 고르면 설명이 나온다', W / 2, by + 8, 'small', PAL.ink3, 'center');
      buttonList(g, [{label: '뒤로', action: back}], W / 2, 318, 120);
    } else if (page === 'codex') {                                  // 도감: 진화 탭
      panel(g, W / 2 - 250, 14, 500, 332);
      codexTabs(g, 'evo');
      const found = EVOLUTIONS.filter(e => Records.codex[e.id]).length;
      drawText(g, `발견 ${found} / ${EVOLUTIONS.length} · 주 능력을 최대로, 짝 능력을 함께 가지면 진화한다`, W / 2, 52, 'small', PAL.ink2, 'center');
      let y = 68;
      for (const e of EVOLUTIONS) {                                 // 한 줄: 이름 + 재료(오른쪽), 아래에 설명
        const got = Records.codex[e.id], [m, p] = e.needs.map(n => ABILITIES.find(a => a.id === n));
        pxRect(g, W / 2 - 236, y, 24, 24, got ? PAL.ink : PAL.paper); pxFrame(g, W / 2 - 236, y, 24, 24, got ? PAL.gold : PAL.ink3);
        g.drawImage(got ? abilIcon(e.icon) : ICON.iconLock, W / 2 - 229, y + 7);
        drawText(g, got ? e.name : '???', W / 2 - 204, y, 'bold', got ? PAL.ink : PAL.ink3);
        drawText(g, got ? `${m.name} 최대 + ${p.name}` : '재료: ??? + ???', W / 2 + 236, y + 2, 'small', got ? PAL.red2 : PAL.ink3, 'right');
        paragraph(g, got ? e.desc() : '아직 발견하지 못한 진화. 어떤 두 능력을 함께 키우면 나타난다', W / 2 - 204, y + 15, 440, 'small', got ? PAL.ink2 : PAL.ink3, 11);
        y += 49;
      }
      buttonList(g, [{label: '뒤로', action: back}], W / 2, 318, 120);
    } else if (page === 'evo') {
      panel(g, W / 2 - 250, 14, 500, 332);
      drawText(g, '진화 안내', W / 2, 24, 'big', PAL.ink, 'center');
      drawText(g, '주 능력을 최대(Lv 5)로 올리고 짝 능력을 가지고 있으면, 다음 레벨업에 진화 카드가 나온다', W / 2, 50, 'small', PAL.ink2, 'center');
      let y = 68;
      for (const e of EVOLUTIONS) {
        const [m, p] = e.needs.map(n => ABILITIES.find(a => a.id === n)), got = G.evo[e.id];
        const known = got || G.abil[m.id] > 0 || G.abil[p.id] > 0;          // 재료를 하나라도 가져 봤으면 공개
        pxRect(g, W / 2 - 236, y, 24, 24, got ? PAL.ink : PAL.paper); pxFrame(g, W / 2 - 236, y, 24, 24, got ? PAL.gold : PAL.ink);
        g.drawImage(known ? abilIcon(e.icon) : ICON.iconLock, W / 2 - 229, y + 7);
        drawText(g, known ? e.name : '???', W / 2 - 204, y, 'bold', known ? PAL.ink : PAL.ink3);
        const lv = n => `Lv ${G.abil[n.id]}`;
        drawText(g, (got ? '얻음 · ' : '') + `${m.name} 최대 (${lv(m)}) + ${p.name} (${lv(p)})`, W / 2 + 236, y + 2, 'small', got ? PAL.red : known ? PAL.red2 : PAL.ink3, 'right');
        if (known) paragraph(g, e.desc(), W / 2 - 204, y + 15, 440, 'small', PAL.ink2, 11);
        y += 49;
      }
      buttonList(g, [{label: '뒤로', action: back}], W / 2, 318, 120);
    } else if (page === 'settings') {
      panel(g, W / 2 - 170, 40, 340, 270);
      drawText(g, '설정', W / 2, 52, 'big', PAL.ink, 'center');
      const S = G.settings, x = W / 2 - 150, w = 300;
      let y = 82;
      const slider = (label, key, disabled) => {
        // 위치: ◀ [x+140, x+164)  눈금 10칸 [x+166, x+266)  ▶ [x+266, x+292)
        const set = v => { S[key] = clamp(v, 0, 10); G.saveSettings(); };
        const i = addButton({x, y, w, h: 22, disabled,
          adjust: d => set(S[key] + d),
          clickAt: px => {
            const rx = px - x;
            if (rx >= 140 && rx < 165) set(S[key] - 1);
            else if (rx >= 165 && rx < 266) set(rx < 170 ? 0 : Math.min(10, Math.floor((rx - 166) / 10) + 1));
            else if (rx >= 266) set(S[key] + 1);
          }});
        const on = i === sel && !disabled;
        pxRect(g, x, y, w, 22, on ? PAL.paperHi : PAL.cream); pxFrame(g, x, y, w, 22, on ? PAL.red : PAL.paper3);
        drawText(g, label, x + 8, y + 5, 'body', disabled ? PAL.ink3 : PAL.ink);
        if (!disabled && S[key] === 0) drawText(g, '끔', x + 128, y + 5, 'body', PAL.red, 'right');
        drawText(g, '◀', x + 148, y + 5, 'body', disabled ? PAL.ink3 : PAL.red);
        for (let k = 0; k < 10; k++) pxRect(g, x + 166 + k * 10, y + 7, 8, 8, k < S[key] ? (disabled ? PAL.paper3 : PAL.ink2) : PAL.paper2);
        drawText(g, '▶', x + 272, y + 5, 'body', disabled ? PAL.ink3 : PAL.red);
        y += 28;
      };
      const toggle = (label, key, help, onChange) => {
        const i = addButton({x, y, w, h: 22, action: () => { S[key] = !S[key]; G.saveSettings(); if (onChange) onChange(S[key]); }});
        const on = i === sel;
        pxRect(g, x, y, w, 22, on ? PAL.paperHi : PAL.cream); pxFrame(g, x, y, w, 22, on ? PAL.red : PAL.paper3);
        drawText(g, label, x + 8, y + 5, 'body', PAL.ink);
        const v = key === 'debug' ? G.debug : S[key];
        pxRect(g, x + w - 52, y + 4, 44, 14, v ? PAL.red : PAL.paper3);
        drawText(g, v ? '켬' : '끔', x + w - 30, y + 5, 'body', v ? PAL.white : PAL.ink2, 'center');
        y += 24;
        if (help) { y = paragraph(g, help, x + 8, y, w - 16, 'small', PAL.ink3, 11) + 4; }
      };
      slider('효과음 크기', 'sfx', false);
      slider('배경음 크기', 'bgm', false);
      toggle('너그러운 판정', 'lenient', '덜 닫힌 원이나 삐뚤어진 도형도 더 쉽게 인정한다. 터치패드로 할 때 추천');
      // 디버그 모드는 설정에 저장하지 않음 (F2로도 켜고 끔). 개발자 모드에서만 보임
      if (G.dev) {
      const i = addButton({x, y, w, h: 22, action: () => { G.debug = !G.debug; }});
      const on = i === sel;
      pxRect(g, x, y, w, 22, on ? PAL.paperHi : PAL.cream); pxFrame(g, x, y, w, 22, on ? PAL.red : PAL.paper3);
      drawText(g, '디버그 모드 (F2)', x + 8, y + 5, 'body', PAL.ink);
      pxRect(g, x + w - 52, y + 4, 44, 14, G.debug ? PAL.red : PAL.paper3);
      drawText(g, G.debug ? '켬' : '끔', x + w - 30, y + 5, 'body', G.debug ? PAL.white : PAL.ink2, 'center');
      y += 24;
      y = paragraph(g, '그린 선과 인식 결과를 기록한다. 플레이 중 L 키로 기록을 파일로 내보낸다', x + 8, y, w - 16, 'small', PAL.ink3, 11);
      }
      buttonList(g, [{label: '뒤로', action: back}], W / 2, 280, 120);
    }
  }
  function drawTitleBg(g) {
    Background.draw(g, CFG.world.w / 2 - W / 2, CFG.world.h * 0.72 - H / 2 - 20);
    dim(g, 0.7);
  }

  // ---------- 결과 화면 (막 완료 · 엔딩 · 쓰러짐 · 무한 모드 종료)
  // rows: [이름, 값 또는 그리는 함수, 새 기록?]
  function resultPanel(g, o) {
    const G = Game;
    panel(g, W / 2 - 190, 24, 380, 312);
    drawText(g, o.title, W / 2, 34, 'huge', o.titleColor, 'center', o.titleShadow || null);
    drawText(g, o.sub, W / 2, 70, 'body', o.subColor || PAL.ink2, 'center');
    let y = 94;
    const casts = () => {                       // 그린 부적: 아이콘 + 횟수
      let x = W / 2 + 150;
      for (const k of G.unlocked.slice().reverse()) {
        const n = String(G.stats.casts[k] || 0), img = ICON[TALISMAN[k].icon];
        x -= textWidth(n, 'body'); drawText(g, n, x, y, 'body', PAL.ink);
        x -= img.width + 3; g.drawImage(img, x, y + 2);
        x -= 12;
      }
    };
    for (const [k, v, isNew] of o.rows.concat([['그린 부적', casts]])) {
      drawText(g, k, W / 2 - 150, y, 'body', PAL.ink2);
      if (typeof v === 'function') v();
      else {
        drawText(g, v, W / 2 + 150, y, 'body', PAL.ink, 'right');
        if (isNew && ((G.realTime * 3) | 0) % 3) drawText(g, '새 기록!', W / 2 + 150 - textWidth(v, 'body') - 8, y + 2, 'small', PAL.red, 'right');
      }
      pxRect(g, W / 2 - 150, y + 15, 300, 1, PAL.paper2);
      y += 19;
    }
    drawText(g, '고른 능력', W / 2 - 150, y + 4, 'body', PAL.ink2);
    let x = W / 2 - 150; y += 22;
    const owned = ABILITIES.filter(a => G.abil[a.id] > 0);
    if (!owned.length) drawText(g, '없음', x, y + 4, 'small', PAL.ink3);
    for (const e of EVOLUTIONS.filter(v => G.evo[v.id])) {      // 진화는 금빛 칸
      const img = abilIcon(e.icon);
      pxRect(g, x, y, 20, 20, PAL.ink); pxFrame(g, x, y, 20, 20, PAL.gold);
      g.drawImage(img, x + 10 - (img.width >> 1), y + 10 - (img.height >> 1));
      x += 24;
    }
    for (const a of owned) {
      if (x > W / 2 + 130) break;                 // 칸이 넘치면 생략
      const img = abilIcon(a.icon);
      pxRect(g, x, y, 20, 20, PAL.paper); pxFrame(g, x, y, 20, 20, a.variant ? PAL.U : PAL.ink);
      g.drawImage(img, x + 10 - (img.width >> 1), y + 10 - (img.height >> 1));
      drawText(g, String(G.abil[a.id]), x + 19, y + 12, 'small', PAL.red, 'right');
      x += 24;
    }
    if (o.footer) drawText(g, o.footer, W / 2, 254, 'small', o.footerColor || PAL.ink3, 'center');
    const n = o.items.length, gap = 8, total = n >= 3 ? 348 : 300, bw = Math.floor((total - gap * (n - 1)) / n);
    o.items.forEach((it, k) => { const bi = addButton(Object.assign({x: W / 2 - total / 2 + k * (bw + gap), y: 276, w: bw, h: 20}, it)); drawButton(g, bi); });
  }
  function drawDead(g) {
    const G = Game, a = Math.min(0.75, G.deadT * 0.8);
    dim(g, a, '40,10,16');
    if (G.deadT < 0.8) return;
    const nr = (G.result && G.result.newRec) || {};
    if (G.act === ENDLESS) {
      resultPanel(g, {title: '무한 모드 종료', titleColor: PAL.U, sub: `끝나지 않는 밤을 ${fmtTime(G.t)} 버텼다`,
        rows: [['버틴 시간', fmtTime(G.t), nr.endless], ['처치 수', `${G.kills}`, nr.kills], ['도달 레벨', `Lv ${G.level}`], ['점수', `${G.score}`, nr.score]],
        footer: `무한 모드 최장 생존 ${fmtTime(Records.data.endlessBest)}`,
        items: [{label: '다시 도전', action: () => G.startEndless(false)}, {label: '타이틀로', action: () => G.toTitle()}]});
      return;
    }
    resultPanel(g, {title: '서연이 쓰러졌다', titleColor: PAL.red3, sub: `${ACTS[G.act].name} · ${ACTS[G.act].place}`,
      rows: [['도달', `${ACTS[G.act].name} ${fmtTime(G.globalT())}`, nr.reach], ['처치 수', `${G.kills}`, nr.kills], ['도달 레벨', `Lv ${G.level}`], ['점수', `${G.score}`, nr.score]],
      footer: '"이 막 처음부터"는 막을 시작할 때의 레벨과 능력으로 다시 한다',
      items: [{label: '이 막 처음부터', action: () => G.restartAct()}, {label: '처음부터', action: () => G.startNewGame()}, {label: '타이틀로', action: () => G.toTitle()}]});
  }
  function drawClear(g) {
    const G = Game;
    dim(g, 0.65);
    const final = G.act >= LAST_ACT, next = G.act + 1, nr = (G.result && G.result.newRec) || {};
    const rows = [['처치 수', `${G.kills}`, nr.kills], ['생존 시간', fmtTime(G.globalT())], ['도달 레벨', `Lv ${G.level}`], ['점수', `${G.score}`, nr.score]];
    if (!final) {
      resultPanel(g, {title: `${ACTS[G.act].name} 완료`, titleColor: PAL.red, sub: ACTS[G.act].clear, rows,
        footer: `다음: ${ACTS[next].name} 「${ACTS[next].place}」 · 진행 상황을 저장했다 (타이틀의 "이어하기")`,
        items: [{label: `${ACTS[next].name}으로`, action: () => G.nextAct(next)}, {label: '저장하고 타이틀로', action: () => G.toTitle()}]});
      return;
    }
    const firstClear = Records.data.clears === 1;
    resultPanel(g, {title: '새벽', titleColor: PAL.gold, titleShadow: PAL.ink, sub: firstClear ? '무한 모드가 열렸다!' : ACTS[G.act].clear,
      subColor: firstClear ? PAL.red : PAL.ink2, rows,
      footer: '서연: "끝났어요, 스승님. 이제부터는… 제가 지킬게요."', footerColor: PAL.red2,
      items: [{label: '무한 모드로 계속', action: () => G.startEndless(true)}, {label: '처음부터', action: () => G.startNewGame()}, {label: '타이틀로', action: () => G.toTitle()}]});
  }

  // ---------- 그리기 연습
  const SHAPE_NAME = {slash: '직선·곡선', zigzag: '지그재그', circle: '원', square: '사각형', triangle: '삼각형'};
  const PRACTICE = [
    ['slash', '한 번에 쭉 긋기'], ['rope', '모서리를 또렷하게 네 번 꺾기'], ['seal', '시작점으로 돌아와 닫기'],
    ['thunder', '크게 세 번 이상 꺾기'], ['bomb', '모서리 셋, 시작점으로 닫기']];
  function drawPractice(g) {
    buttons = [];
    const G = Game, pr = G.practice;
    Background.draw(g, Math.round(G.cam.x), Math.round(G.cam.y));
    dim(g, 0.35);
    // 지난 획들 (최근 것이 진함)
    pr.results.slice().reverse().forEach((r, k, arr) => {
      const newest = k === arr.length - 1;
      g.globalAlpha = newest ? 1 : 0.35;
      g.drawImage(r.img.cv, r.img.x - G.cam.x, r.img.y - G.cam.y);
      g.globalAlpha = 1;
    });
    if (G.stroke) G.drawStroke(g, 0, 0);
    drawText(g, '그리기 연습', 14, 8, 'big', PAL.cream, 'left', PAL.ink);
    drawText(g, '요괴 없이 마음껏 그려 보세요 · 먹물은 줄지 않습니다 · R 지우기 · ESC 돌아가기', 14, 30, 'small', PAL.paperHi, 'left', PAL.ink);
    // 오른쪽: 부적 다섯 가지 체크
    const px = W - 182, py = 50;
    panel(g, px, py, 172, 196);
    drawText(g, `그려 본 부적 ${Object.keys(pr.done).length} / 5`, px + 86, py + 10, 'bold', PAL.ink, 'center');
    PRACTICE.forEach(([k, tip], n) => {
      const T = TALISMAN[k], y = py + 32 + n * 32, ok = pr.done[k];
      g.drawImage(ICON[T.icon], px + 12, y + 2);
      drawText(g, `${T.name} · ${T.shape}`, px + 28, y, 'small', ok ? PAL.ink : PAL.ink2);
      drawText(g, tip, px + 28, y + 12, 'small', PAL.ink3);
      if (ok) { pxRect(g, px + 150, y + 6, 2, 2, PAL.red); pxRect(g, px + 152, y + 8, 2, 2, PAL.red); for (let q = 0; q < 4; q++) pxRect(g, px + 154 + q * 2, y + 6 - q * 2, 2, 2, PAL.red); }
    });
    // 아래: 마지막 인식 결과
    const last = pr.results[0];
    panel(g, 10, H - 78, 400, 68);
    if (!last) drawText(g, '마우스 왼쪽 버튼을 누른 채 도형을 그려 보세요', 24, H - 52, 'body', PAL.ink2);
    else {
      const res = last.res;
      if (!last.t) {
        drawText(g, '인식 실패', 24, H - 70, 'bold', PAL.red);
        drawText(g, res.len != null && res.len < CFG.rec.minLen ? '선이 너무 짧습니다' : '모양을 알 수 없습니다', 24, H - 54, 'small', PAL.ink2);
      } else {
        const T = TALISMAN[last.t];
        g.drawImage(ICON[T.icon], 22, H - 68);
        drawText(g, `${SHAPE_NAME[res.type]} → ${T.name}`, 38, H - 70, 'bold', PAL.ink);
        const d = [];
        if (res.closed) {
          d.push(`닫힘: ${{cross: '교차', gap: '끝점이 가까움', turn: '한 바퀴 돎'}[res.closedBy] || '-'}`);
          d.push(`꼭짓점 ${res.corners}`); d.push(`둥근 정도 ${res.round.toFixed(2)}`); if (res.fill != null) d.push(`상자 채움 ${res.fill.toFixed(2)}`);
        } else { d.push(`직선도 ${(res.straightness || 0).toFixed(2)}`); d.push(`반대로 꺾임 ${res.reversals || 0}번`); }
        drawText(g, d.join(' · '), 24, H - 54, 'small', PAL.ink2);
      }
      drawText(g, '원은 모서리 없이 둥글게, 사각형은 모서리를 또렷하게 꺾으면 잘 구분된다', 24, H - 38, 'small', PAL.ink3);
    }
    // 버튼
    const S = G.settings;
    const b1 = addButton({x: W - 182, y: 254, w: 172, h: 18, label: `너그러운 판정: ${S.lenient ? '켬' : '끔'}`, action: () => { S.lenient = !S.lenient; G.saveSettings(); }});
    drawButton(g, b1);
    const b2 = addButton({x: W - 182, y: 278, w: 172, h: 18, label: '지우기 (R)', action: () => { pr.results = []; }});
    drawButton(g, b2);
    const b3 = addButton({x: W - 182, y: 302, w: 172, h: 18, label: '돌아가기 (ESC)', action: () => G.toTitle()});
    drawButton(g, b3);
    // 그리는 중: 커서 옆에 지금 인식된 부적
    if (G.stroke && G.preview) { const m = Input.mouse, img = ICON[TALISMAN[G.preview].icon]; pxRect(g, m.x + 8, m.y + 4, img.width + 2, img.height + 2, PAL.cream); g.drawImage(img, m.x + 9, m.y + 5); }
    if (sel >= buttons.length) sel = Math.max(0, buttons.length - 1);
  }

  // ---------- 상태별 덮개 화면
  function drawOverlay(g) {
    buttons = [];
    const st = Game.state;
    if (st === 'intro') drawIntro(g);
    else if (st === 'levelup') drawLevelUp(g);
    else if (st === 'pause') drawPause(g);
    else if (st === 'dead') drawDead(g);
    else if (st === 'clear') drawClear(g);
    if (sel >= buttons.length) sel = Math.max(0, buttons.length - 1);
  }

  // ---------- 디버그 표시: 마지막 획의 인식 과정
  function drawDebug(g, cx, cy) {
    const G = Game, r = G.lastRec;
    // 판정 범위: 요괴·보스 = 초록, 주인공이 맞는 곳 = 하늘색
    for (let i = 0; i < EN.n; i++) if (EN.r[i] >= 7) pxCircle(g, EN.x[i] - cx, EN.y[i] - cy, EN.r[i], '#5fe05f');
    const bh = Boss.hitbox(); if (bh) pxEllipse(g, bh.cx - cx, bh.cy - cy, bh.rx, bh.ry, '#5fe05f');
    const hb = playerHitbox(); pxEllipse(g, hb.x - cx, hb.y - cy, hb.rx, hb.ry, '#40e0ff');                 // 보스에 맞는 범위
    pxCircle(g, G.player.x - cx, G.player.y - 6 - cy, CFG.player.radius, '#ffe040');                             // 일반 요괴·탄에 맞는 범위
    if (r && r.res) {
      const res = r.res;
      if (res.ring) { g.fillStyle = PAL.soul; for (const p of res.ring) g.fillRect(Math.round(p.x - cx), Math.round(p.y - cy), 1, 1); }
      if (res.cornerPts) for (const p of res.cornerPts) pxRect(g, p.x - cx - 2, p.y - cy - 2, 5, 5, PAL.red3);
    }
    const lines = [
      `FPS ${G.fps || 0} · 요괴 ${EN.n} · 구슬 ${Orbs.count} · 약초 ${HealItems.count}`,
      r && r.res ? `인식: ${r.res.type}${r.res.closedBy ? ` (닫힘: ${r.res.closedBy})` : ''}` : '인식: -',
      r && r.res && r.res.round != null ? `둥근 정도 ${r.res.round.toFixed(2)} · 꼭짓점 ${r.res.corners}` : '',
      r && r.res && r.res.reversals != null ? `반대로 꺾임 ${r.res.reversals} · 직선도 ${(r.res.straightness || 0).toFixed(2)}` : '',
      r && r.res && r.res.turnDeg != null ? `누적 회전 ${Math.round(r.res.turnDeg)}° · 길이 ${Math.round(r.res.len)}` : '',
      `K 레벨업 · B 보스 · N 막 끝 · G 무적 · I 먹물 · E 진화 · V 사건 · X 정예`,
    ].filter(Boolean);
    pxRect(g, 4, 28, 250, lines.length * 11 + 4, 'rgba(10,8,14,0.7)');
    lines.forEach((l, i) => drawText(g, l, 7, 30 + i * 11, 'small', PAL.soul));
  }

  // 주인공 둘레의 화살표: 가장 가까운 약초(체력이 닳았을 때만)와 보물 상자(줍으면 바로 레벨업)를 가리킴
  function drawPointers(g, cx, cy, t) {
    const G = Game, P = G.player, px = P.x, py = P.y - heroMid();
    const nearest = list => { let best = null, bd = 1e9; for (const it of list) { if (it.gone) continue; const d = Math.hypot(it.x - px, it.y - py); if (d < bd) { bd = d; best = it; } } return best && {it: best, d: bd}; };
    const targets = [];
    if (P.hp < P.maxHp) { const h = nearest(HealItems.list); if (h) targets.push({...h, color: PAL.red3, edge: PAL.red2}); }
    const tr = nearest(Events.treasures); if (tr) targets.push({...tr, color: PAL.gold, edge: PAL.B});
    for (const {it, d, color, edge} of targets) {
      if (d < 44) continue;                                          // 바로 옆이면 안 그림
      const a = Math.atan2(it.y - py, it.x - px), R = 34 + Math.sin(t * 6) * 2;
      const ax = Math.round(px - cx + Math.cos(a) * R), ay = Math.round(py - cy + Math.sin(a) * R * 0.8);
      // 작은 삼각형 화살표 (테두리 + 속)
      const tri = (s, col) => {                                     // 픽셀 단위로 찍음 (흐릿한 테두리 없이)
        const v = [[Math.cos(a) * s, Math.sin(a) * s], [Math.cos(a + 2.4) * s * 0.8, Math.sin(a + 2.4) * s * 0.8], [Math.cos(a - 2.4) * s * 0.8, Math.sin(a - 2.4) * s * 0.8]];
        const side = (p, q, x, y) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
        g.fillStyle = col;
        for (let y = -s; y <= s; y++) for (let x = -s; x <= s; x++) {
          const d1 = side(v[0], v[1], x, y), d2 = side(v[1], v[2], x, y), d3 = side(v[2], v[0], x, y);
          if ((d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0)) g.fillRect(ax + x, ay + y, 1, 1);
        }
      };
      tri(8, edge); tri(6, color);
    }
  }
  return {drawPointers, update, cursorMsg, click, activate, navKey, resetSel, drawHud, drawCursor, drawTitle, drawOverlay, drawDebug, drawPractice,
    get buttons() { return buttons; }};
})();
