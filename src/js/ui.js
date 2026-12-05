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
    drawText(g, fmtTime(G.globalT()), W / 2, 7, 'body', PAL.cream, 'center', PAL.ink);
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
    buttonList(g, [
      {label: '시작하기', action: () => Game.startNewGame()},
      {label: '설정', action: () => { Game.menu = {page: 'settings', from: 'title'}; Game.state = 'pause'; resetSel(); }},
    ], W / 2, 206);
    drawText(g, 'WASD 이동 · 마우스 왼쪽 버튼을 누른 채 그려서 부적 발동', W / 2, 270, 'small', PAL.paperHi, 'center', PAL.ink);
    drawText(g, 'Galmuri by quiple, SIL Open Font License 1.1', W / 2, H - 14, 'small', PAL.paper2, 'center');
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
  function drawPause(g) {
    const G = Game, page = G.menu.page;
    if (G.menu.from === 'title') { drawTitleBg(g); } else dim(g, 0.6);
    if (page === 'main') {
      panel(g, W / 2 - 110, 58, 220, 220);
      drawText(g, '일시정지', W / 2, 72, 'big', PAL.ink, 'center');
      buttonList(g, [
        {label: '계속하기', action: () => G.closePause()},
        {label: '부적 안내', action: () => { G.menu.page = 'guide'; resetSel(); }},
        {label: '진화 안내', action: () => { G.menu.page = 'evo'; resetSel(); }},
        {label: '설정', action: () => { G.menu.page = 'settings'; resetSel(); }},
        {label: '이 막 처음부터', action: () => G.restartAct()},
        {label: '타이틀로', action: () => G.toTitle()},
      ], W / 2, 98);
      drawText(g, 'ESC·스페이스바: 계속하기', W / 2, 258, 'small', PAL.ink3, 'center');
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
    } else if (page === 'evo') {
      panel(g, W / 2 - 230, 40, 460, 270);
      drawText(g, '진화 안내', W / 2, 52, 'big', PAL.ink, 'center');
      drawText(g, '주 능력을 최대(Lv 5)로 올리고 짝 능력을 가지고 있으면, 다음 레벨업에 진화 카드가 나온다', W / 2, 76, 'small', PAL.ink2, 'center');
      let y = 98;
      for (const e of EVOLUTIONS) {
        const [m, p] = e.needs.map(n => ABILITIES.find(a => a.id === n)), got = G.evo[e.id];
        const known = got || G.abil[m.id] > 0 || G.abil[p.id] > 0;          // 재료를 하나라도 가져 봤으면 공개
        pxRect(g, W / 2 - 214, y, 24, 24, got ? PAL.ink : PAL.paper); pxFrame(g, W / 2 - 214, y, 24, 24, got ? PAL.gold : PAL.ink);
        g.drawImage(known ? abilIcon(e.icon) : ICON.iconLock, W / 2 - 207, y + 7);
        drawText(g, known ? e.name : '???', W / 2 - 182, y, 'bold', known ? PAL.ink : PAL.ink3);
        if (got) drawText(g, '얻음', W / 2 + 214, y + 1, 'small', PAL.red, 'right');
        const lv = n => `Lv ${G.abil[n.id]}`;
        drawText(g, `${m.name} 최대 (${lv(m)}) + ${p.name} (${lv(p)})`, W / 2 - 182, y + 15, 'small', known ? PAL.red2 : PAL.ink3);
        if (known) paragraph(g, e.desc(), W / 2 - 182, y + 28, 390, 'small', PAL.ink2, 11);
        y += 62;
      }
      buttonList(g, [{label: '뒤로', action: back}], W / 2, 284, 120);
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
      slider('배경음 크기 (준비 중)', 'bgm', true);
      toggle('너그러운 판정', 'lenient', '덜 닫힌 원이나 삐뚤어진 도형도 더 쉽게 인정한다. 터치패드로 할 때 추천');
      // 디버그 모드는 설정에 저장하지 않음 (F2로도 켜고 끔)
      const i = addButton({x, y, w, h: 22, action: () => { G.debug = !G.debug; }});
      const on = i === sel;
      pxRect(g, x, y, w, 22, on ? PAL.paperHi : PAL.cream); pxFrame(g, x, y, w, 22, on ? PAL.red : PAL.paper3);
      drawText(g, '디버그 모드 (F2)', x + 8, y + 5, 'body', PAL.ink);
      pxRect(g, x + w - 52, y + 4, 44, 14, G.debug ? PAL.red : PAL.paper3);
      drawText(g, G.debug ? '켬' : '끔', x + w - 30, y + 5, 'body', G.debug ? PAL.white : PAL.ink2, 'center');
      y += 24;
      y = paragraph(g, '그린 선과 인식 결과를 기록한다. 플레이 중 L 키로 기록을 파일로 내보낸다', x + 8, y, w - 16, 'small', PAL.ink3, 11);
      buttonList(g, [{label: '뒤로', action: back}], W / 2, 280, 120);
    }
  }
  function drawTitleBg(g) {
    Background.draw(g, CFG.world.w / 2 - W / 2, CFG.world.h * 0.72 - H / 2 - 20);
    dim(g, 0.7);
  }

  // ---------- 죽었을 때 / 1막 완료
  function drawDead(g) {
    const G = Game, a = Math.min(0.75, G.deadT * 0.8);
    dim(g, a, '40,10,16');
    if (G.deadT < 0.8) return;
    drawText(g, '서연이 쓰러졌다', W / 2, 90, 'huge', PAL.red3, 'center', PAL.ink);
    drawText(g, `${ACTS[G.act].name} ${fmtTime(G.globalT())} · 처치 ${G.kills} · Lv ${G.level}`, W / 2, 132, 'body', PAL.cream, 'center', PAL.ink);
    buttonList(g, [
      {label: '이 막 처음부터', action: () => G.restartAct()},
      {label: '처음부터', action: () => G.startNewGame()},
    ], W / 2, 170, 160, 20, 8);
    drawText(g, '"이 막 처음부터"는 막을 시작할 때의 레벨과 능력으로 다시 한다', W / 2, 236, 'small', PAL.paperHi, 'center', PAL.ink);
  }
  function drawClear(g) {
    const G = Game;
    dim(g, 0.65);
    panel(g, W / 2 - 190, 24, 380, 312);
    const final = G.act >= LAST_ACT;
    drawText(g, final ? '새벽' : `${ACTS[G.act].name} 완료`, W / 2, 34, 'huge', final ? PAL.gold : PAL.red, 'center', final ? PAL.ink : null);
    drawText(g, ACTS[G.act].clear, W / 2, 70, 'body', PAL.ink2, 'center');
    // 그린 부적: 이름 대신 아이콘 + 횟수 (부적이 4개가 되면 이름으로는 줄에 다 안 들어감)
    const casts = () => {
      let x = W / 2 + 150;
      for (const k of G.unlocked.slice().reverse()) {
        const n = String(G.stats.casts[k] || 0), img = ICON[TALISMAN[k].icon];
        x -= textWidth(n, 'body'); drawText(g, n, x, y, 'body', PAL.ink);
        x -= img.width + 3; g.drawImage(img, x, y + 2);
        x -= 12;
      }
    };
    const rows = [['처치 수', `${G.kills}`], ['생존 시간', fmtTime(G.globalT())], ['도달 레벨', `Lv ${G.level}`], ['점수', `${G.score}`],
      ['그린 부적', casts]];
    let y = 94;
    for (const [k, v] of rows) {
      drawText(g, k, W / 2 - 150, y, 'body', PAL.ink2);
      if (typeof v === 'function') v(); else drawText(g, v, W / 2 + 150, y, 'body', PAL.ink, 'right');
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
      const img = abilIcon(a.icon);
      pxRect(g, x, y, 20, 20, PAL.paper); pxFrame(g, x, y, 20, 20, PAL.ink);
      g.drawImage(img, x + 10 - (img.width >> 1), y + 10 - (img.height >> 1));
      drawText(g, String(G.abil[a.id]), x + 19, y + 12, 'small', PAL.red, 'right');
      x += 24;
    }
    const next = G.act + 1;
    let items;
    if (next <= LAST_ACT) {
      drawText(g, `다음: ${ACTS[next].name} 「${ACTS[next].place}」 · 체력을 절반 회복하고 이어서 한다`, W / 2, 254, 'small', PAL.ink3, 'center');
      items = [{label: `${ACTS[next].name}으로`, action: () => G.startAct(next)}, {label: '타이틀로', action: () => G.toTitle()}];
    } else {
      drawText(g, '서연: "끝났어요, 스승님. 이제부터는… 제가 지킬게요."', W / 2, 254, 'small', PAL.red2, 'center');
      items = [{label: '처음부터 다시', action: () => G.startNewGame()}, {label: '타이틀로', action: () => G.toTitle()}];
    }
    items.forEach((it, i) => { const bi = addButton(Object.assign({x: W / 2 - 150 + i * 160, y: 276, w: 140, h: 20}, it)); drawButton(g, bi); });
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

  return {update, cursorMsg, click, activate, navKey, resetSel, drawHud, drawCursor, drawTitle, drawOverlay, drawDebug,
    get buttons() { return buttons; }};
})();
