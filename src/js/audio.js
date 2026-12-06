"use strict";
/* =========================================================================
   audio.js — 효과음 (Web Audio로 코드에서 직접 합성, 파일 없음)
   브라우저 정책상 첫 클릭/키 입력 뒤에 소리가 켜진다.
   ========================================================================= */
const Sfx = (() => {
  let ac = null, master = null, noiseBuf = null;
  let volume = 0.7;
  const lastPlay = {};                       // 같은 소리가 너무 자주 겹치지 않게

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain(); master.gain.value = volume; master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function setVolume(v) { volume = v; if (master) master.gain.setTargetAtTime(v, ac.currentTime, 0.02); }
  const ok = (name, gap) => {
    if (!ac || volume <= 0) return false;
    const now = ac.currentTime;
    if (lastPlay[name] && now - lastPlay[name] < gap) return false;
    lastPlay[name] = now; return true;
  };

  // 음 하나: 파형, 주파수(시작→끝), 길이, 크기
  function tone(type, f0, f1, dur, vol, when = 0, attack = 0.005) {
    const t = ac.currentTime + when;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  // 잡음: 필터 종류, 주파수(시작→끝), 길이, 크기
  function noise(ftype, f0, f1, dur, vol, when = 0, q = 1) {
    const t = ac.currentTime + when;
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noiseBuf; src.loop = true;
    f.type = ftype; f.Q.value = q; f.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t, Math.random()); src.stop(t + dur + 0.02);
  }

  // ---- 붓 긁는 소리: 그리는 동안 계속 나고, 붓이 빠를수록 커짐
  let brushSrc = null, brushGain = null, brushFilter = null;
  function brushStart() {
    if (!ac || brushSrc) return;
    brushSrc = ac.createBufferSource(); brushSrc.buffer = noiseBuf; brushSrc.loop = true;
    brushFilter = ac.createBiquadFilter(); brushFilter.type = 'bandpass'; brushFilter.frequency.value = 2400; brushFilter.Q.value = 0.8;
    brushGain = ac.createGain(); brushGain.gain.value = 0;
    brushSrc.connect(brushFilter); brushFilter.connect(brushGain); brushGain.connect(master);
    brushSrc.start();
  }
  function brushSpeed(v) {                     // v: 초당 픽셀
    if (!brushGain) return;
    const k = Math.min(1, v / 500);
    brushGain.gain.setTargetAtTime(k * 0.16, ac.currentTime, 0.03);
    brushFilter.frequency.setTargetAtTime(1800 + k * 2200, ac.currentTime, 0.05);
  }
  function brushStop() {
    if (!brushSrc) return;
    const s = brushSrc, gn = brushGain;
    gn.gain.setTargetAtTime(0, ac.currentTime, 0.02);
    setTimeout(() => { try { s.stop(); } catch (e) { /* 이미 멈춤 */ } }, 120);
    brushSrc = brushGain = brushFilter = null;
  }

  const S = {
    slash() { if (!ok('slash', 0.05)) return; noise('bandpass', 4000, 900, 0.18, 0.35, 0, 1.5); tone('triangle', 880, 440, 0.12, 0.08); },
    seal() {
      if (!ok('seal', 0.05)) return;
      tone('sine', 196, 196, 0.9, 0.28); tone('sine', 294, 294, 0.7, 0.14, 0.01); tone('sine', 392, 390, 0.5, 0.08, 0.02);
      noise('lowpass', 500, 120, 0.25, 0.4);                         // 도장 찍는 둔탁한 소리
    },
    fizzle() { if (!ok('fizzle', 0.1)) return; noise('highpass', 3000, 2000, 0.08, 0.08); },
    kill() { if (!ok('kill', 0.035)) return; noise('bandpass', 1400, 300, 0.12, 0.22, 0, 2); tone('square', 320 + Math.random() * 120, 90, 0.09, 0.05); },
    hit() { if (!ok('hit', 0.03)) return; noise('bandpass', 2000, 800, 0.05, 0.12, 0, 3); },
    orb(combo = 0) { if (!ok('orb', 0.03)) return; const f = 900 * Math.pow(1.06, Math.min(combo, 16)); tone('sine', f, f * 1.5, 0.07, 0.09); },
    levelUp() {
      if (!ok('lv', 0.3)) return;
      [523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, f, 0.28, 0.13, i * 0.07));
      tone('sine', 1568, 1568, 0.5, 0.05, 0.28);
    },
    bell() { if (!ok('bell', 0.3)) return; [1568, 2093, 2637, 2093, 3136].forEach((f, i) => tone('triangle', f, f * 0.995, 0.5, 0.07, i * 0.07)); },
    heal() { if (!ok('heal', 0.1)) return; [523, 784, 1046].forEach((f, i) => tone('sine', f, f, 0.25, 0.1, i * 0.06)); },
    pick() { if (!ok('pick', 0.05)) return; tone('triangle', 660, 990, 0.12, 0.12); tone('sine', 1320, 1320, 0.2, 0.06, 0.06); },
    hurt() { if (!ok('hurt', 0.1)) return; tone('square', 220, 55, 0.25, 0.16); noise('lowpass', 900, 200, 0.2, 0.3); },
    ui() { if (!ok('ui', 0.04)) return; tone('square', 660, 660, 0.04, 0.05); },
    noInk() { if (!ok('noink', 0.25)) return; tone('square', 140, 110, 0.12, 0.08); },
    bossWarn() {
      if (!ok('warn', 1)) return;
      for (let i = 0; i < 3; i++) { tone('sawtooth', 70, 50, 0.5, 0.12, i * 0.45); noise('lowpass', 200, 60, 0.4, 0.4, i * 0.45); }
    },
    telegraph() { if (!ok('tele', 0.3)) return; tone('sawtooth', 110, 220, 0.8, 0.07); },
    charge() { if (!ok('charge', 0.3)) return; noise('bandpass', 300, 1200, 0.5, 0.35, 0, 1); tone('sawtooth', 90, 60, 0.5, 0.1); },
    thud() { if (!ok('thud', 0.15)) return; noise('lowpass', 300, 60, 0.35, 0.5); tone('sine', 80, 40, 0.3, 0.25); },
    summon() { if (!ok('summon', 0.5)) return; tone('sine', 300, 600, 0.5, 0.08); tone('sine', 450, 900, 0.5, 0.06, 0.1); },
    bossDie() {
      if (!ok('bdie', 1)) return;
      noise('lowpass', 1200, 40, 1.6, 0.6); tone('sine', 120, 30, 1.4, 0.3);
      [392, 523, 659].forEach((f, i) => tone('sine', f, f, 1.2, 0.08, 0.5 + i * 0.12));
    },
    // ---- 2막
    thunder() {
      if (!ok('thunder', 0.06)) return;
      noise('highpass', 6000, 1500, 0.12, 0.4);                       // 지직
      noise('lowpass', 900, 70, 0.6, 0.45, 0.03);                     // 우르릉
      tone('square', 1200, 300, 0.08, 0.05);
    },
    rope() {
      if (!ok('rope', 0.06)) return;
      noise('bandpass', 700, 500, 0.18, 0.3, 0, 4);                    // 새끼줄이 팽팽해지는 소리
      [880, 1175].forEach((f, i) => tone('triangle', f, f, 0.35, 0.07, 0.05 + i * 0.07));   // 방울
    },
    spit() { if (!ok('spit', 0.12)) return; noise('lowpass', 1200, 300, 0.12, 0.18); tone('sine', 260, 120, 0.1, 0.06); },
    teleport() { if (!ok('tp', 0.2)) return; tone('sine', 700, 120, 0.45, 0.09); noise('bandpass', 2500, 400, 0.4, 0.12, 0, 2); },
    appear() { if (!ok('appear', 0.2)) return; tone('sine', 150, 600, 0.3, 0.08); noise('bandpass', 400, 2400, 0.3, 0.12, 0, 2); },
    mimic() { if (!ok('mimic', 0.3)) return; tone('sawtooth', 130, 98, 0.9, 0.06); noise('bandpass', 1600, 1100, 0.8, 0.1, 0, 1); },
    mimicHit() { if (!ok('mimicHit', 0.1)) return; tone('sine', 98, 98, 0.7, 0.2); tone('sine', 139, 139, 0.6, 0.1, 0.01); noise('lowpass', 400, 90, 0.3, 0.35); },
    type() { if (!ok('type', 0.05)) return; tone('square', 1500 + Math.random() * 300, 1400, 0.025, 0.018); },   // 대사 글자
    block() { if (!ok('block', 0.08)) return; tone('square', 1300, 1100, 0.06, 0.06); tone('triangle', 2600, 2400, 0.1, 0.04, 0.01); },
    event() { if (!ok('event', 1)) return; [659, 880, 659, 988].forEach((f, i) => tone('triangle', f, f, 0.16, 0.09, i * 0.09)); },
    success() { if (!ok('success', 0.5)) return; [523, 659, 784, 1046, 1318].forEach((f, i) => tone('square', f, f, 0.14, 0.06, i * 0.06)); tone('sine', 1046, 1046, 0.6, 0.08, 0.3); },
    fail() { if (!ok('fail', 0.5)) return; [392, 330, 262].forEach((f, i) => tone('triangle', f, f, 0.2, 0.08, i * 0.12)); },
    bomb() { if (!ok('bomb', 0.08)) return; noise('lowpass', 2500, 60, 0.7, 0.6); tone('sine', 110, 35, 0.6, 0.35); noise('bandpass', 3000, 600, 0.25, 0.25, 0, 1); },
    roar() { if (!ok('roar', 1)) return; tone('sawtooth', 70, 40, 1.4, 0.16); tone('sawtooth', 105, 52, 1.3, 0.1, 0.05); noise('lowpass', 600, 80, 1.3, 0.4); },
    phase() { if (!ok('phase', 1)) return; noise('lowpass', 1800, 50, 1.2, 0.55); tone('sine', 60, 30, 1.2, 0.3); [330, 262, 196].forEach((f, i) => tone('triangle', f, f, 0.4, 0.08, 0.3 + i * 0.15)); },
    sealStep() { if (!ok('sealStep', 0.3)) return; [262, 392, 523, 784].forEach((f, i) => tone('sine', f, f, 0.8, 0.12, i * 0.08)); noise('lowpass', 600, 100, 0.4, 0.4); },
    evolve() {
      if (!ok('evolve', 1)) return;
      [392, 523, 659, 784, 1046, 1318].forEach((f, i) => tone('triangle', f, f, 0.5, 0.11, i * 0.07));
      tone('sine', 1568, 1568, 1.2, 0.06, 0.45); noise('highpass', 5000, 9000, 0.9, 0.08, 0.4);
      tone('sine', 98, 98, 1.0, 0.25); noise('lowpass', 500, 80, 0.5, 0.35);
    },
    brushStart, brushSpeed, brushStop,
  };
  // getter는 Object.assign으로 합치면 값으로 굳어 버리므로 defineProperties로 붙임
  S.init = init; S.setVolume = setVolume;
  return Object.defineProperties(S, {
    volume: {get: () => volume},
    outputGain: {get: () => master ? master.gain.value : null},   // 실제 출력 크기 (확인용)
    ctx: {get: () => ac},                                          // 배경음악도 같은 AudioContext로
  });
})();
