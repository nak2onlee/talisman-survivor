"use strict";
/* =========================================================================
   music.js — 배경음악
   ■ 곡: audio/<이름>.mp3 (빌드하면 HTML 안에 들어감). 곡마다 반복 구간을 정한다.
     playToEnd: true  → 처음부터 곡 끝까지 한 번 재생한 뒤, 반복 구간만 계속 반복 (1막)
     playToEnd: false → 처음부터 재생하다 반복 구간 끝에 닿으면 반복 시작으로 돌아감. 곡 끝 마무리는 안 틂 (2막)
     introEnd: 초     → 첫 재생은 그 시각까지 (반복 구간 끝을 지나서도 계속), 그 뒤로 반복 구간 (3막)
     구간이 넘어가는 곳(곡 끝 → 반복 시작, 반복 끝 → 반복 시작)마다 30ms 크로스페이드로 이어 붙인다.
   ■ 상황(막, 보스전) → 곡: MUSIC_PLAN. 보스 음악이 생기면 boss1: 'bgm_boss1'처럼 곡 이름만 넣으면 된다.
     같은 곡이 이어지는 상황이면 끊지 않고 그대로 재생한다.
   ■ 레벨업·일시정지: 0.3초 페이드아웃하며 멈추고, 돌아오면 멈춘 지점부터 0.3초 페이드인.
   브라우저 자동 재생 제한 때문에, 첫 클릭·키 입력 뒤 효과음과 같은 AudioContext로 재생한다.
   개발 중(src/index.html)에는 파일을 직접 불러오므로 로컬 서버로 열어야 들린다 (file://에서는 브라우저가 막음).
   ========================================================================= */
const MUSIC_TRACKS = {
  bgm_act1: {loop: [56.13, 114.65], playToEnd: true},     // 반복 구간 (초)
  bgm_act2: {loop: [83.85, 160.89], playToEnd: false},
  bgm_act3: {loop: [47.28, 136.37], introEnd: 192},       // 마무리 부분(192초 뒤)은 안 틂
  bgm_boss: {loop: [26.22, 76.93], playToEnd: false},     // 보스 셋 공통
  bgm_story: {loop: [75.19, 159.17], playToEnd: false},   // 타이틀 화면, 스토리 장면
};
// 상황 → 곡 이름. 다른 상황 이름을 쓰면 그 상황을 따라감. null = 음악 없음
const MUSIC_PLAN = {
  act1: 'bgm_act1',
  boss1: 'bgm_boss',       // 보스 셋 모두 같은 곡. 보스마다 다른 곡이 생기면 여기만 바꾸면 됨
  act2: 'bgm_act2', boss2: 'bgm_boss',
  act3: 'bgm_act3', boss3: 'bgm_boss',
  endless: 'bgm_act3', boss_endless: 'bgm_boss',   // 무한 모드는 3막 곡
  title: 'bgm_story', story: 'bgm_story',
};

const Music = (() => {
  const XF = 0.03, FADE = 0.3, AHEAD = 1.0;
  const buffers = {};
  let ac = null, out = null, volume = 0.4;
  let cur = null;          // {track, gain, segs, nextAt, playing, paused}
  let pending = null;      // 곡을 다 불러오기 전에 들어온 요청

  // ---- 불러오기: 빌드한 HTML은 base64, 개발 중에는 ../audio/<이름>.mp3
  async function load() {
    const data = window.__AUDIO_DATA || {};
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) return;
    for (const name of Object.keys(MUSIC_TRACKS)) {
      try {
        let ab = null;
        if (data[name]) {
          const bin = atob(data[name].slice(data[name].indexOf(',') + 1)), u = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
          ab = u.buffer;
        } else if (!window.__BUILT) {
          const r = await fetch(`../audio/${name}.mp3`);
          if (r.ok) ab = await r.arrayBuffer();
        }
        if (!ab) continue;
        const oc = new OAC(2, 1, 48000);          // 사용자 입력 전에도 미리 풀어 둘 수 있게 오프라인 컨텍스트로
        buffers[name] = await new Promise((res, rej) => oc.decodeAudioData(ab, res, rej));
        console.info(`[music] ${name} 준비 (${buffers[name].duration.toFixed(1)}초)`);
      } catch (e) { console.warn(`[music] ${name}을 불러오지 못함`, e); }
    }
    if (pending) { const p = pending; pending = null; request(p.key, p.force); }
  }

  function ensure() {
    if (ac) return true;
    ac = Sfx.ctx;
    if (!ac) return false;
    out = ac.createGain(); out.gain.value = volume; out.connect(ac.destination);
    return true;
  }
  // 상황 이름 → 곡 이름 (null = 음악 없음)
  function resolve(key) {
    for (let k = 0, v = key; k < 6; k++) {
      if (!(v in MUSIC_PLAN)) return v;
      v = MUSIC_PLAN[v];
      if (v == null) return null;
    }
    return null;
  }

  // ---- 재생 구간 하나: T(컨텍스트 시각)에 곡의 from~to를 재생. 앞뒤 30ms는 서서히 (크로스페이드)
  function seg(T, from, to, phase, xfIn) {
    const src = ac.createBufferSource(), g = ac.createGain(), dur = to - from;
    src.buffer = buffers[cur.track];
    src.connect(g); g.connect(cur.gain);
    if (xfIn) { g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(1, T + XF); } else g.gain.setValueAtTime(1, T);
    g.gain.setValueAtTime(1, T + dur - XF); g.gain.linearRampToValueAtTime(0, T + dur);
    src.start(T, from, dur);
    cur.segs.push({src, T, from, to, phase});
    const now = ac.currentTime;
    cur.segs = cur.segs.filter(s => s.T + (s.to - s.from) > now - 1);
  }
  // phase: 'intro'(처음 한 번, 곡 끝까지) / 'loop'(반복 구간). pos: 곡 안의 위치(초)
  // fadeIn: false/0 = 바로, true = 0.3초, 숫자 = 그 초만큼 서서히. delay: 몇 초 뒤에 시작 (앞 곡이 다 줄어든 뒤 등)
  function startAt(phase, pos, fadeIn, delay = 0) {
    const T = MUSIC_TRACKS[cur.track], [ls, le] = T.loop, len = buffers[cur.track].duration;
    const now = ac.currentTime + 0.03 + delay, fin = fadeIn === true ? FADE : +fadeIn || 0;
    cur.gain = ac.createGain();               // 이어 재생마다 새 음량 마디 (멈추며 사라지는 소리와 섞이지 않게)
    cur.gain.connect(out);
    if (fin) { cur.gain.gain.setValueAtTime(0, now); cur.gain.gain.linearRampToValueAtTime(1, now + fin); }
    else cur.gain.gain.setValueAtTime(1, now);
    // 첫 재생이 끝나는 곳: introEnd가 있으면 그 시각, playToEnd면 곡 끝, 아니면 반복 구간 끝
    let end = phase !== 'intro' ? le : T.introEnd ? Math.min(T.introEnd, len) : T.playToEnd ? len : le;
    if (pos >= end - XF * 2) { phase = 'loop'; pos = ls; end = le; }
    cur.segs = [];
    seg(now, pos, end, phase, false);
    cur.nextAt = now + (end - pos) - XF;      // 다음 구간은 30ms 겹쳐서 시작
    cur.playing = true;
  }
  // 매 프레임: 다음 반복 구간을 미리 예약
  function tick() {
    if (!cur || !cur.playing || !ac) return;
    const [ls, le] = MUSIC_TRACKS[cur.track].loop;
    if (cur.nextAt < ac.currentTime) cur.nextAt = ac.currentTime + 0.05;   // 탭을 오래 가렸다 돌아온 경우
    while (ac.currentTime > cur.nextAt - AHEAD) {
      seg(cur.nextAt, ls, le, 'loop', true);
      cur.nextAt += (le - ls) - XF;
    }
  }
  // 지금 들리는 위치
  function position() {
    const now = ac.currentTime;
    for (let i = cur.segs.length - 1; i >= 0; i--) {
      const s = cur.segs[i];
      if (now >= s.T) return {phase: s.phase, pos: Math.min(s.to, s.from + (now - s.T))};
    }
    return cur.segs.length ? {phase: cur.segs[0].phase, pos: cur.segs[0].from} : {phase: 'intro', pos: 0};
  }
  // 지금 소리를 dur초 동안 줄이고 멈춤 (기본 0.3초)
  let lastFadeEnd = 0;
  function fadeOutNow(dur = FADE) {
    const now = ac.currentTime, g = cur.gain.gain;
    lastFadeEnd = Math.max(lastFadeEnd, now + dur);
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + dur);
    for (const s of cur.segs) { try { s.src.stop(now + dur + 0.02); } catch (e) { /* 이미 멈춤 */ } }
    cur.segs = [];
    cur.playing = false;
  }

  // ---- 바깥에서 쓰는 것
  /** 상황에 맞는 곡. 같은 곡이 이미 나오고 있으면 그대로 이어감. force: 처음부터 다시
      fadeOut: 앞 곡을 줄이는 시간, fadeIn: 새 곡을 키우는 시간, delay: 새 곡을 몇 초 뒤에 시작 */
  function request(key, force = false, fadeOut = FADE, fadeIn = 0, delay = 0) {
    const track = resolve(key);
    if (!track) { stop(fadeOut); return; }
    if (!buffers[track]) { pending = {key, force}; return; }   // 아직 불러오는 중
    if (!ensure()) return;
    if (cur && cur.track === track && !force) { if (!cur.playing && !cur.paused) startAt('intro', 0, false); return; }
    if (cur && cur.playing) fadeOutNow(fadeOut);
    cur = {track, gain: null, segs: [], nextAt: 0, playing: false, paused: null};
    startAt('intro', 0, fadeIn, delay);
  }
  /** 레벨업·일시정지: true면 페이드아웃하며 멈춤, false면 멈춘 지점부터 페이드인 */
  function setPaused(p) {
    if (!cur || !ac) return;
    if (p && cur.playing) { cur.paused = position(); fadeOutNow(); }
    else if (!p && !cur.playing && cur.paused) { const q = cur.paused; cur.paused = null; startAt(q.phase, q.pos, true); }
  }
  function stop(fadeOut = FADE) {
    pending = null;
    if (!cur) return;
    if (cur.playing) fadeOutNow(fadeOut);
    cur = null;
  }
  function setVolume(v) { volume = v; if (out) out.gain.setTargetAtTime(v, ac.currentTime, 0.03); }

  // 시험·디버그용: 곡의 특정 위치로 건너뛰기, 예약된 구간 보기
  function seek(phase, pos) { if (cur && cur.playing) { fadeOutNow(); startAt(phase, pos, false); } }
  const debugSegs = () => cur ? cur.segs.map(s => ({T: +s.T.toFixed(3), from: +s.from.toFixed(3), to: +s.to.toFixed(3), phase: s.phase})) : [];

  return {load, request, setPaused, stop, setVolume, tick, seek, debugSegs,
    get fading() { return !!(ac && lastFadeEnd > ac.currentTime); },     // 앞 곡이 아직 줄어드는 중인가
    get track() { return cur && cur.track; }, get playing() { return !!(cur && cur.playing); },
    get position() { return cur && ac && cur.segs.length ? position() : null; }, get ready() { return Object.keys(buffers); }};
})();
