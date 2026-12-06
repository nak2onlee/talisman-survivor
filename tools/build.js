#!/usr/bin/env node
/* =========================================================================
   build.js — 개발용 파일들을 HTML 한 파일로 합친다
   사용법: node tools/build.js
   결과:   dist/talisman-survivor.html (제출용, 다른 파일 없이 혼자 동작)

   하는 일
   1) src/js 의 문자열 안에 쓰인 글자를 모아 갈무리 폰트를 서브셋 (tools/subset-fonts.py)
      → 대사나 메뉴 글자가 바뀌면 빌드만 다시 하면 된다. 글자가 같으면 서브셋은 건너뜀
   2) CSS, JS(index.html에 적힌 순서대로), 폰트(woff2 base64)를 HTML 안에 넣음
   3) sprites 폴더에 PNG가 있으면 data URL로 넣음 (임시 스프라이트 대신 사용)
   4) 갈무리 폰트의 SIL OFL 1.1 전문을 HTML 주석으로 넣음
   ========================================================================= */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {execFileSync} = require('child_process');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const BUILD = path.join(ROOT, 'build');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(DIST, 'talisman-survivor.html');
const read = f => fs.readFileSync(f, 'utf8');

// ---- index.html에서 BUILD 구역 찾기
const html = read(path.join(SRC, 'index.html'));
function region(name) {
  const re = new RegExp(`<!-- BUILD:${name} -->([\\s\\S]*?)<!-- /BUILD:${name} -->`);
  const m = html.match(re);
  if (!m) throw new Error(`index.html에 BUILD:${name} 구역이 없습니다`);
  return {all: m[0], body: m[1]};
}
const jsFiles = [...region('JS').body.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => path.join(SRC, m[1]));
const cssFiles = [...region('CSS').body.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map(m => path.join(SRC, m[1]));

// ---- 1) 글자 모으기: JS 문자열 리터럴 안의 글자만 (주석의 한글은 화면에 안 나오므로 제외)
function stringChars(code) {
  const out = new Set();
  let i = 0, st = 'code', quote = '';
  while (i < code.length) {
    const c = code[i], n = code[i + 1];
    if (st === 'code') {
      if (c === '/' && n === '/') { st = 'line'; i += 2; continue; }
      if (c === '/' && n === '*') { st = 'block'; i += 2; continue; }
      if (c === '"' || c === "'" || c === '`') { st = 'str'; quote = c; i++; continue; }
    } else if (st === 'line') { if (c === '\n') st = 'code'; }
    else if (st === 'block') { if (c === '*' && n === '/') { st = 'code'; i += 2; continue; } }
    else if (st === 'str') {
      if (c === '\\') { i += 2; continue; }
      if (c === quote) { st = 'code'; i++; continue; }
      out.add(c);
    }
    i++;
  }
  return out;
}
const chars = new Set();
for (let c = 0x20; c < 0x7f; c++) chars.add(String.fromCharCode(c));      // 영문·숫자·기호는 항상
for (const f of jsFiles) for (const ch of stringChars(read(f))) if (ch.codePointAt(0) >= 0x20) chars.add(ch);
for (const ch of '…·×→←↑↓◀▶「」') chars.add(ch);
const charText = [...chars].sort().join('');
const hash = crypto.createHash('sha1').update(charText).digest('hex');

fs.mkdirSync(BUILD, {recursive: true});
const charsFile = path.join(BUILD, 'chars.txt'), hashFile = path.join(BUILD, 'chars.sha1'), fontCss = path.join(BUILD, 'fonts.css');
const fresh = fs.existsSync(fontCss) && fs.existsSync(hashFile) && read(hashFile) === hash;
console.log(`글자 ${chars.size}자 (한글 ${[...chars].filter(c => c >= '가' && c <= '힣').length}자)`);
if (fresh) console.log('폰트 서브셋: 글자가 그대로라 건너뜀');
else {
  fs.writeFileSync(charsFile, charText);
  console.log('폰트 서브셋 만드는 중...');
  execFileSync('python3', [path.join(__dirname, 'subset-fonts.py'), charsFile, BUILD], {stdio: 'inherit'});
  fs.writeFileSync(hashFile, hash);
}

// ---- 2) 스프라이트 PNG
const sprites = {};
const spriteDir = path.join(ROOT, 'sprites');
if (fs.existsSync(spriteDir)) {
  for (const f of fs.readdirSync(spriteDir)) {
    if (!f.endsWith('.png')) continue;
    sprites[path.basename(f, '.png')] = 'data:image/png;base64,' + fs.readFileSync(path.join(spriteDir, f)).toString('base64');
    console.log(`스프라이트: sprites/${f} 넣음`);
  }
}

// ---- 2-1) 배경음악: audio/*.mp3 → 128kbps로 다시 인코딩 (ffmpeg가 있으면, 표지 그림·태그 제거) → base64
// 다시 인코딩한 파일은 build/audio에 두고, 원본이 바뀌었을 때만 새로 만든다. ffmpeg가 없으면 원본을 그대로 넣는다.
// music.js의 MUSIC_TRACKS를 읽어, 곡 끝까지 틀지 않는 곡(playToEnd: false)은 반복 구간 끝 직후에서 잘라 용량을 줄인다
const musicTracks = (() => {
  try {
    const src = read(path.join(SRC, 'js', 'music.js'));
    const m = src.match(/const MUSIC_TRACKS = (\{[\s\S]*?\n\});/);
    return m ? require('vm').runInNewContext('(' + m[1] + ')') : {};
  } catch (e) { return {}; }
})();
const audio = {};
const audioDir = path.join(ROOT, 'audio');
if (fs.existsSync(audioDir)) {
  const cacheDir = path.join(BUILD, 'audio');
  fs.mkdirSync(cacheDir, {recursive: true});
  for (const f of fs.readdirSync(audioDir)) {
    if (!/\.(mp3|ogg|m4a|wav)$/i.test(f)) continue;
    const name = path.basename(f).replace(/\.[^.]+$/, ''), src = path.join(audioDir, f);
    // 곡 끝까지 틀지 않는 곡은 쓰는 곳(첫 재생 끝·반복 구간 끝 중 늦은 쪽) 바로 뒤에서 자름
    const last = t => t && !t.playToEnd && t.loop ? Math.max(t.loop[1], t.introEnd || 0) : null;
    const t = musicTracks[name], cut = last(t) ? +(last(t) + 0.5).toFixed(2) : null;
    const cached = path.join(cacheDir, `${name}${cut ? '-' + cut : ''}.mp3`);   // 자르는 길이가 바뀌면 다시 만듦
    let file = src;
    try {
      if (!fs.existsSync(cached) || fs.statSync(cached).mtimeMs < fs.statSync(src).mtimeMs) {
        execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', src, '-map', '0:a', ...(cut ? ['-t', String(cut)] : []),
          '-c:a', 'libmp3lame', '-b:a', '128k', '-map_metadata', '-1', cached]);
      }
      file = cached;
    } catch (e) { console.log(`  (ffmpeg가 없어 audio/${f} 원본을 그대로 넣습니다)`); }
    const ext = path.extname(file).toLowerCase();
    const mime = {'.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.wav': 'audio/wav'}[ext];
    audio[name] = `data:${mime};base64,` + fs.readFileSync(file).toString('base64');
    console.log(`배경음악: audio/${f} 넣음 (${(fs.statSync(file).size / 1024).toFixed(0)} KB${cut ? `, ${cut}초 뒤는 안 쓰므로 잘라 냄` : ''})`);
  }
}

// ---- 3) 합치기
const safeScript = s => s.replace(/<\/script/gi, '<\\/script');
const js = jsFiles.map(f => `/* ===== ${path.relative(SRC, f)} ===== */\n${read(f)}`).join('\n');
const css = cssFiles.map(read).join('\n');
const license = read(path.join(ROOT, 'fonts', 'LICENSE.txt'));
if (license.includes('-->')) throw new Error('LICENSE.txt에 HTML 주석을 끝내는 문자열이 있습니다');
const builtAt = new Date().toISOString();

let out = html
  .replace(region('FONTS').all, `<style>\n${read(fontCss)}</style>`)
  .replace(region('CSS').all, `<style>\n${css}</style>`)
  .replace(region('JS').all,
    `<script>window.__BUILT = true; window.__SPRITE_DATA = ${JSON.stringify(sprites)}; window.__AUDIO_DATA = ${JSON.stringify(audio)};</script>\n` +
    `<script>\n"use strict";\n${safeScript(js)}\n</script>`)
  .replace('<head>', `<head>\n<!--\n그리기 서바이버 — 빌드 ${builtAt}\n\n` +
    `이 파일에 들어 있는 갈무리(Galmuri) 폰트의 라이선스:\nGalmuri by quiple (Lee Minseo), SIL Open Font License 1.1\n\n${license}\n-->`);

fs.mkdirSync(DIST, {recursive: true});
fs.writeFileSync(OUT, out);
const kb = n => (n / 1024).toFixed(1) + ' KB';
console.log(`\n완성: ${path.relative(ROOT, OUT)} (${kb(Buffer.byteLength(out))})`);
console.log(`  JS ${kb(Buffer.byteLength(js))} · 폰트 ${kb(fs.statSync(fontCss).size)} · 스프라이트 ${Object.keys(sprites).length}개 · 배경음악 ${Object.keys(audio).length}곡`);
