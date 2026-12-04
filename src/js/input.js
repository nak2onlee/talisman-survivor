"use strict";
/* =========================================================================
   input.js — 키보드·마우스 입력
   키는 글자(e.key)가 아니라 키 위치(e.code)로 받는다 → 한글 입력 상태에서도 WASD 동작
   ========================================================================= */
const Input = {
  keys: {},                          // e.code → 눌림 여부
  mouse: {x: W / 2, y: H / 2, inside: false, down: false},
  handler: null,                     // {onKey, onPointerDown, onPointerMove, onPointerUp, onBlur}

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
      Object.assign(this.mouse, p, {down: true, inside: true});
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
      this.handler.onPointerDown(p);
    });
    canvas.addEventListener('pointermove', e => {
      // 빠르게 움직일 때 브라우저가 묶어 둔 중간 점들도 모두 사용 (정밀한 판정)
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      const list = (evs.length ? evs : [e]).map(toGame);
      Object.assign(this.mouse, list[list.length - 1], {inside: true});
      this.handler.onPointerMove(list);
    });
    const up = e => {
      if (!this.mouse.down) return;
      this.mouse.down = false;
      this.handler.onPointerUp(toGame(e));
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', () => { if (!this.mouse.down) this.mouse.inside = false; });
    canvas.addEventListener('pointerenter', () => { this.mouse.inside = true; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('blur', () => { this.keys = {}; this.handler.onBlur(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.keys = {}; this.handler.onBlur(); } });
  },
  // 이동 입력 (-1~1)
  axis() {
    const k = this.keys;
    return {
      x: (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0),
      y: (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0),
    };
  },
};
