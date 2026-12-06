"use strict";
/* =========================================================================
   input.js — 키보드·마우스 입력
   키는 글자(e.key)가 아니라 키 위치(e.code)로 받는다 → 한글 입력 상태에서도 WASD 동작
   ========================================================================= */
const Input = {
  keys: {},                          // e.code → 눌림 여부
  mouse: {x: W / 2, y: H / 2, inside: false, down: false},
  handler: null,                     // {onKey, onPointerDown, onPointerMove, onPointerUp, onBlur}
  // ---- 모바일 (터치): 화면 왼쪽(40%)을 누르면 그 자리에 조이스틱, 나머지 손가락으로 그리기. ESC 대신 일시정지 버튼
  touch: false,                      // 터치로 한 번이라도 누르면 켜짐
  stick: {id: null, bx: 0, by: 0, x: 0, y: 0},
  drawId: null,                      // 지금 그리는 손가락
  STICK_R: 30,                       // 조이스틱 반지름 (게임 픽셀)
  pauseBtn: {x: W - 26, y: 24, w: 20, h: 20},
  stickZone: p => p.x < W * 0.4,
  inPause(p) { const b = this.pauseBtn; return p.x >= b.x - 4 && p.x < b.x + b.w + 4 && p.y >= b.y - 4 && p.y < b.y + b.h + 4; },

  attach(canvas, handler) {
    this.handler = handler;
    const toGame = e => {
      const b = canvas.getBoundingClientRect();
      return {x: (e.clientX - b.left) * W / b.width, y: (e.clientY - b.top) * H / b.height};
    };
    addEventListener('keydown', e => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      Sfx.init();
      const first = !this.keys[e.code];
      this.keys[e.code] = true;
      if (first && !e.repeat) this.handler.onKey(e.code, e);
    });
    addEventListener('keyup', e => { this.keys[e.code] = false; });
    canvas.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      Sfx.init();
      const p = toGame(e);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
      if (e.pointerType === 'touch') {
        this.touch = true;
        const st = Game.state;
        if ((st === 'play' || st === 'story') && this.inPause(p)) { this.handler.onKey('Escape'); return; }   // 일시정지 버튼
        if (st === 'play' && this.stick.id === null && this.stickZone(p)) {                                     // 조이스틱
          Object.assign(this.stick, {id: e.pointerId, bx: p.x, by: p.y, x: p.x, y: p.y});
          return;
        }
        if (this.drawId !== null) return;                     // 두 번째 그리는 손가락은 무시
        this.drawId = e.pointerId;
      }
      Object.assign(this.mouse, p, {down: true, inside: true});
      this.handler.onPointerDown(p);
    });
    canvas.addEventListener('pointermove', e => {
      if (e.pointerId === this.stick.id) { const p = toGame(e); this.stick.x = p.x; this.stick.y = p.y; return; }
      if (e.pointerType === 'touch' && this.drawId !== e.pointerId) return;
      // 빠르게 움직일 때 브라우저가 묶어 둔 중간 점들도 모두 사용 (정밀한 판정)
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      const list = (evs.length ? evs : [e]).map(toGame);
      Object.assign(this.mouse, list[list.length - 1], {inside: true});
      this.handler.onPointerMove(list);
    });
    const up = e => {
      if (e.pointerId === this.stick.id) { this.stick.id = null; return; }
      if (e.pointerType === 'touch') { if (this.drawId !== e.pointerId) return; this.drawId = null; }
      if (!this.mouse.down) return;
      this.mouse.down = false;
      this.handler.onPointerUp(toGame(e));
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', () => { if (!this.mouse.down) this.mouse.inside = false; });
    canvas.addEventListener('pointerenter', () => { this.mouse.inside = true; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('blur', () => { this.keys = {}; this.stick.id = null; this.drawId = null; this.handler.onBlur(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.keys = {}; this.handler.onBlur(); } });
  },
  // 이동 입력 (-1~1)
  axis() {
    const k = this.keys;
    let x = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
    let y = (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0);
    const s = this.stick;
    if (s.id !== null) {                                       // 조이스틱: 가운데 조금은 무시, 끝까지 밀면 최고 속도
      const dx = s.x - s.bx, dy = s.y - s.by, d = Math.hypot(dx, dy);
      if (d > 4) { const m = Math.min(1, (d - 4) / (this.STICK_R - 4)); x = dx / d * m; y = dy / d * m; }
    }
    return {x, y};
  },
  // 조이스틱·일시정지 버튼 그리기 (터치로 할 때만)
  drawTouch(g) {
    if (!this.touch) return;
    const st = Game.state;
    if (st === 'play' || st === 'story') {
      const b = this.pauseBtn;
      g.fillStyle = 'rgba(20,18,28,0.55)'; g.fillRect(b.x, b.y, b.w, b.h);
      g.fillStyle = PAL.cream; g.fillRect(b.x + 6, b.y + 5, 3, 10); g.fillRect(b.x + 11, b.y + 5, 3, 10);
    }
    if (st !== 'play') return;
    const s = this.stick, R = this.STICK_R, on = s.id !== null;
    const bx = on ? s.bx : 44, by = on ? s.by : H - 48;      // 안 누를 때는 왼쪽 아래에 흐리게 (여기를 누르라는 표시)
    const ring = (cx, cy, r, col) => { g.fillStyle = col; for (let k = 0; k < 40; k++) { const a = k / 40 * TAU; g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 2, 2); } };
    g.globalAlpha = on ? 0.8 : 0.35;
    ring(bx, by, R, PAL.cream);
    let kx = bx, ky = by;
    if (on) { const dx = s.x - s.bx, dy = s.y - s.by, d = Math.hypot(dx, dy) || 1, m = Math.min(d, R); kx = bx + dx / d * m; ky = by + dy / d * m; }
    g.fillStyle = PAL.cream; g.fillRect(Math.round(kx) - 8, Math.round(ky) - 8, 16, 16);
    g.fillStyle = PAL.ink2; g.fillRect(Math.round(kx) - 6, Math.round(ky) - 6, 12, 12);
    g.globalAlpha = 1;
  },
};
