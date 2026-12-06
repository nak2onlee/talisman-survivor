"use strict";
/* =========================================================================
   main.js — 시작, 화면 확대, 게임 루프
   640×360 캔버스를 정수배로 확대한다 (1280×720에서 2배, 1920×1080에서 3배).
   정수배로는 화면이 너무 많이 남는 작은 창에서는 화면에 맞춰 늘린다. (image-rendering: pixelated)
   ========================================================================= */
(() => {
  const cv = document.getElementById('game');
  const ctx = cv.getContext('2d', {alpha: false});
  ctx.imageSmoothingEnabled = false;

  function fit() {
    const dpr = window.devicePixelRatio || 1;
    const sDev = Math.min(innerWidth * dpr / W, innerHeight * dpr / H);     // 기기 픽셀 기준 배율
    const si = Math.floor(sDev);
    const s = si >= 1 && si / sDev >= 0.85 ? si : sDev;                     // 정수배가 85% 이상 채우면 정수배
    cv.style.width = (W * s / dpr) + 'px';
    cv.style.height = (H * s / dpr) + 'px';
  }
  addEventListener('resize', fit); fit();

  // 폰트가 준비된 뒤 시작 (픽셀 글자 캐시가 대체 글꼴로 만들어지지 않게)
  async function loadFonts() {
    try {
      await Promise.race([
        Promise.all(Object.values(FONTS).map(f => document.fonts.load(`${f.size}px "${f.family}"`, '가A1'))),
        new Promise(r => setTimeout(r, 3000)),
      ]);
    } catch (e) { /* 폰트 API가 없으면 그대로 진행 */ }
    fontsReady = true;
  }

  let paused = /[?&]test/.test(location.search);        // 자동 테스트용: 루프 대신 step()으로 진행
  let last = performance.now(), acc = 0, frames = 0, fpsT = 0;
  // 오류가 나도 게임이 멈추지 않게: 다음 프레임을 먼저 예약하고, 오류는 기록만 해 둔다
  // (기록은 localStorage 'dsv.errors'에 최근 10개. 개발자 모드에서는 화면 아래에 표시)
  function report(where, e) {
    const rec = {at: new Date().toISOString(), where, msg: String(e && e.message || e), stack: String(e && e.stack || '').split('\n').slice(0, 6).join(' / '),
      state: Game.state, act: Game.act, t: +(Game.t || 0).toFixed(1), boss: Boss.alive() ? Boss.name : null};
    const list = Store.get('errors', []); list.push(rec); while (list.length > 10) list.shift(); Store.set('errors', list);
    Game.lastError = rec; console.error('[오류]', rec);
  }
  let errCount = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000; last = now;
    if (dt > 0.25) dt = 0.25;                               // 탭 전환 등으로 멈췄다 돌아온 경우
    if (!paused) {
      acc += dt;
      while (acc >= STEP) {
        acc -= STEP;
        try { Game.update(STEP); } catch (e) { if (errCount++ < 20) report('update', e); }
      }
    }
    try { Game.render(ctx); } catch (e) { if (errCount++ < 20) report('render', e); }
    if (Input.touch && innerHeight > innerWidth) {          // 휴대폰을 세로로 들고 있으면: 가로로 돌려 달라고
      ctx.fillStyle = 'rgba(11,10,16,0.85)'; ctx.fillRect(0, 0, W, H);
      drawText(ctx, '화면을 가로로 돌려 주세요', W / 2, H / 2 - 10, 'big', PAL.cream, 'center');
    }
    frames++; fpsT += dt;
    if (fpsT >= 1) { Game.fps = frames; frames = 0; fpsT = 0; }
  }

  async function boot() {
    buildTempSprites();
    await Promise.all([loadFonts(), loadSpriteOverrides()]);
    Game.init();
    Music.load();                                          // 배경음악은 뒤에서 풀어 둠 (기다리지 않음)
    Input.attach(cv, Game);
    requestAnimationFrame(t => { last = t; frame(t); });
  }
  boot();

  // ---- 자동 테스트용 (게임 플레이에는 영향 없음)
  window.__game = {
    Game, EN, Boss, Orbs, Recognizer, Input,
    step(n = 1) { for (let i = 0; i < n; i++) Game.update(STEP); Game.render(ctx); },
    advance(n = 1) { for (let i = 0; i < n; i++) Game.update(STEP); },     // 그리지 않고 진행 (빠른 테스트)
    setPaused(v) { paused = v; },
    // 화면 좌표 점 목록으로 획 하나를 그린 것처럼 처리
    stroke(pts) {
      Game.onPointerDown(pts[0]);
      for (let i = 1; i < pts.length; i++) Game.onPointerMove([pts[i]]);
      Game.onPointerUp(pts[pts.length - 1]);
      return Game.lastRec && Game.lastRec.res;
    },
  };
})();
