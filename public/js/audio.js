// Âm thanh của Bưu Điện Náo Loạn – tổng hợp hoàn toàn bằng Web Audio API, không dùng tệp nhạc có sẵn (nguyên bản, viết riêng cho trò chơi):
// nhạc nền vui nhộn theo từng ca giao hàng, tiếng băng chuyền, động cơ, còi xe, máy quét mã, chuông giao hàng thành công,
// nhạc cao trào cho chuyến xe cuối cùng, hành khúc đoàn xe, nhạc chiến thắng và tiếng vỗ tay. Giọng robot điều phối dùng bộ đọc tiếng Việt có sẵn của trình duyệt.
const LS = 'bd_audio';
const saved = JSON.parse(localStorage.getItem(LS) || '{}');
export const audioSettings = {
  music: saved.music ?? 0.55, sfx: saved.sfx ?? 0.8, muted: saved.muted ?? false, voice: saved.voice ?? true,
  calm: saved.calm ?? (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches),
};
let ctx = null, master, comp, musicBus, sfxBus, noiseBuf, duck = 1;
function save() { localStorage.setItem(LS, JSON.stringify(audioSettings)); }
export function setCalm(v) { audioSettings.calm = !!v; save(); }
export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  ctx = new AC({ latencyHint: 'interactive' });
  master = ctx.createGain(); master.connect(ctx.destination);
  comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(master);
  musicBus = ctx.createGain(); sfxBus = ctx.createGain(); musicBus.connect(comp); sfxBus.connect(comp);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyVolumes(); if (pendingMood) { const m = pendingMood; pendingMood = null; playMusic(m); }
  return ctx;
}
export function applyVolumes() {
  if (!ctx) return;
  master.gain.value = audioSettings.muted ? 0 : 1;
  musicBus.gain.setTargetAtTime(audioSettings.music * 0.5 * duck, ctx.currentTime, 0.15);
  sfxBus.gain.value = audioSettings.sfx;
}
export function setVolume(kind, v) { audioSettings[kind] = v; applyVolumes(); save(); }
export function setMuted(m) { audioSettings.muted = m; applyVolumes(); save(); }
// giảm nhạc khi học sinh đang đọc câu hỏi
export function setDuck(on) { duck = on ? 0.3 : 1; applyVolumes(); }

// ---------------- Nhạc cụ tổng hợp ----------------
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
function tone(t, midi, dur, { type = 'triangle', vol = 0.2, bus = musicBus, att = 0.01, rel = 0.12, detune = 0, slide = 0, vib = 0 } = {}) {
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(hz(midi), t); o.detune.value = detune; if (slide) o.frequency.exponentialRampToValueAtTime(hz(midi + slide), t + dur);
  if (vib) { const l = ctx.createOscillator(); const lg = ctx.createGain(); l.frequency.value = 5.5; lg.gain.value = vib; l.connect(lg); lg.connect(o.detune); l.start(t); l.stop(t + dur + 0.05); }
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.setValueAtTime(vol, t + Math.max(att, dur - rel)); g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
function noise(t, dur, { vol = 0.2, f = 3000, q = 1, type = 'bandpass', bus = musicBus, fEnd } = {}) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = dur > 0.9; const bf = ctx.createBiquadFilter(); bf.type = type; bf.frequency.setValueAtTime(f, t); bf.Q.value = q; if (fEnd) bf.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(bf); bf.connect(g); g.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
function kick(t, v = 0.5, bus = musicBus) { const o = ctx.createOscillator(); const g = ctx.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.22); }
const snare = (t, v = 0.2) => { noise(t, 0.14, { vol: v, f: 2200, q: 0.8 }); tone(t, 55, 0.06, { type: 'triangle', vol: v * 0.5 }); };
const hat = (t, v = 0.07) => noise(t, 0.04, { vol: v, f: 8000, type: 'highpass' });
const brush = (t, v = 0.05) => noise(t, 0.12, { vol: v, f: 5000, q: 0.5 });
const timp = (t, n, v = 0.35) => { tone(t, n, 0.5, { type: 'sine', vol: v, slide: -2 }); noise(t, 0.08, { vol: v * 0.3, f: 300 }); };

const MOODS = {
  // phòng chờ: funk nhẹ, bass nảy, tiếng chuông cửa bưu điện
  lobby: { bpm: 104, chords: [[60, 64, 67, 72], [65, 69, 72, 76], [62, 65, 69, 72], [67, 71, 74, 77]], bass: [[36, 43], [41, 48], [38, 45], [43, 50]],
    mel: [[72, null, 76, null, 79, null, 76, null, 77, null, 76, null, 74, null, null, null], [77, null, 76, null, 74, null, 72, null, 69, null, 72, null, null, null, null, null], [74, null, 77, null, 81, null, 79, 77, null, 76, null, 74, 72, null, null, null], [71, null, 74, null, 79, null, 77, null, 74, null, 71, null, 67, null, null, null]] },
  // ca giao hàng: nhịp nhanh, bass móc, tiếng băng chuyền lạch cạch, kèn ngắn
  work: { bpm: 128, chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]], bass: [[33, 45], [29, 41], [31, 43], [28, 40]],
    mel: [[69, null, 72, 76, null, 74, 72, null, 69, null, 67, null, 69, null, null, null], [65, null, 69, 72, null, 74, 72, null, 69, null, 65, null, 67, null, null, null], [67, null, 71, 74, null, 76, 74, null, 71, null, 67, null, 71, 74, null, null], [68, null, 71, 76, null, 74, 71, null, 68, null, 64, null, 68, null, 71, null]] },
  // giao hàng bí mật: bass trầm bí ẩn, móc đàn lách tách
  secret: { bpm: 118, chords: [[57, 60, 64], [58, 62, 65], [55, 58, 62], [52, 56, 59]], bass: [[33, 40], [34, 41], [31, 38], [28, 35]],
    mel: [[76, null, null, 75, 76, null, 72, null, null, null, 69, null, 72, null, null, null], [77, null, null, 76, 74, null, 70, null, null, null, 74, null, 77, null, null, null], [74, null, null, 72, 70, null, 67, null, 70, null, 74, null, null, null, null, null], [71, null, 68, null, 71, null, 76, null, 75, null, 71, null, 68, null, null, null]] },
  // chuyến xe cuối cùng: cao trào, trống dồn, kèn đồng
  final: { bpm: 146, chords: [[57, 61, 64], [62, 66, 69], [59, 62, 66], [64, 68, 71]], bass: [[33, 45], [38, 50], [35, 47], [40, 52]],
    mel: [[76, 76, 81, null, 76, null, 81, 83, 85, null, 83, null, 81, null, 76, null], [78, 78, 81, null, 86, null, 85, 83, 81, null, 78, null, 74, null, null, null], [78, 78, 83, null, 78, null, 83, 85, 86, null, 85, null, 83, null, 78, null], [80, null, 83, null, 88, null, 86, 85, 83, null, 80, null, 76, null, null, null]] },
  // đoàn xe diễu hành qua thành phố: hành khúc vui
  convoy: { bpm: 120, chords: [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]], bass: [[36, 43], [41, 48], [43, 50], [36, 43]],
    mel: [[72, null, 72, 74, 76, null, 72, null, 79, null, 77, null, 76, null, 74, null], [77, null, 77, 79, 81, null, 77, null, 84, null, 81, null, 79, null, null, null], [79, null, 79, 81, 83, null, 79, null, 86, null, 84, null, 83, null, 81, null], [84, null, 83, null, 81, null, 79, null, 76, null, 74, null, 72, null, null, null]] },
};
MOODS.results = MOODS.convoy;
let currentMood = null, pendingMood = null, schedTimer = null, nextT = 0, step = 0, tempoK = 1;
export function setTempo(k) { tempoK = Math.max(0.6, Math.min(1.6, +k || 1)); }
export function playMusic(mood) {
  if (!ctx) { pendingMood = mood; return; }
  if (mood === currentMood) return;
  currentMood = mood; step = 0; nextT = ctx.currentTime + 0.1;
  clearInterval(schedTimer);
  if (!mood) return;
  schedTimer = setInterval(tick, 25);
}
export function hush(sec = 1.2) { if (!ctx) return; const t = ctx.currentTime; musicBus.gain.cancelScheduledValues(t); musicBus.gain.setTargetAtTime(0, t, 0.05); setTimeout(() => applyVolumes(), sec * 1000); }
export function stopMusic() { currentMood = null; clearInterval(schedTimer); }
export const musicMood = () => currentMood;
function tick() {
  const M = MOODS[currentMood] || MOODS.work; const bpm = M.bpm * tempoK;
  const spb = 60 / bpm / 4;
  while (nextT < ctx.currentTime + 0.15) { playStep(nextT, step, spb); nextT += spb; step++; }
}
function playStep(t, s, spb) {
  const m = currentMood; const M = MOODS[m] || MOODS.work; const bar = Math.floor(s / 16) % 4, i = s % 16; const ch = M.chords[bar];
  const mel = M.mel ? M.mel[bar][i] : null;
  if (m === 'lobby') {
    if (i % 8 === 0) kick(t, 0.28); if (i === 4 || i === 12) snare(t, 0.06); if (i % 2 === 1) hat(t, 0.03);
    if (i % 4 === 0 || i === 7 || i === 10) tone(t, M.bass[bar][i === 10 ? 1 : 0], spb * 1.5, { type: 'triangle', vol: 0.15 });
    if (i === 2 || i === 10) ch.forEach(n => tone(t, n, spb * 0.8, { type: 'square', vol: 0.014, att: 0.003, rel: 0.06 }));
    if (mel) { tone(t, mel, spb * 1.6, { type: 'triangle', vol: 0.06 }); tone(t, mel + 12, spb * 0.6, { type: 'sine', vol: 0.02 }); }
    if (s % 64 === 0) [88, 84].forEach((n, k) => tone(t + k * 0.18, n, 0.5, { type: 'sine', vol: 0.03 }));
    return;
  }
  if (m === 'work' || m === 'final') {
    const big = m === 'final';
    if (i % 4 === 0) kick(t, big ? 0.42 : 0.34); if (i === 4 || i === 12) snare(t, big ? 0.14 : 0.1); if (i % 2 === 1) hat(t, 0.04);
    if (big && i % 2 === 0 && i > 11) snare(t, 0.06);
    tone(t, M.bass[bar][(i >> 1) % 2], spb * 0.7, { type: 'sawtooth', vol: big ? 0.065 : 0.055 });
    // tiếng băng chuyền: lạch cạch đều theo phách con
    if (i % 2 === 0) noise(t, 0.025, { vol: 0.03, f: 1200 + (i % 4) * 300, q: 4 });
    if (i === 0 || i === 6 || i === 10) ch.forEach(n => { tone(t, n + 12, spb * 1.2, { type: 'sawtooth', vol: big ? 0.026 : 0.018, att: 0.005, rel: 0.07, detune: 5 }); });
    if (mel) { tone(t, mel, spb * 1.1, { type: 'square', vol: big ? 0.036 : 0.028, detune: 4 }); tone(t, mel + 12, spb * 0.8, { type: 'sine', vol: 0.03 }); }
    if (s % 64 === 60) noise(t, spb * 4, { vol: 0.05, f: 600, q: 0.8, fEnd: 5000 });
    return;
  }
  if (m === 'secret') {
    if (i % 4 === 0) kick(t, 0.28); if (i === 12) snare(t, 0.07); if (i % 4 === 2) hat(t, 0.03);
    if (i % 2 === 0) tone(t, M.bass[bar][(i >> 2) % 2], spb * 0.9, { type: 'square', vol: 0.04, att: 0.004, rel: 0.05 });
    if (i % 4 === 3) tone(t, ch[(s >> 2) % 3] + 24, spb * 0.4, { type: 'triangle', vol: 0.02 });
    if (mel) tone(t, mel, spb * 1.6, { type: 'sine', vol: 0.06, vib: 5 });
    if (i === 8 && bar % 2) tone(t, 96, 0.06, { type: 'sine', vol: 0.02 });
    return;
  }
  // convoy / results: hành khúc
  if (i % 4 === 0) kick(t, 0.36); if (i % 4 === 2) snare(t, 0.08); if (i === 14) snare(t, 0.06); if (i % 2 === 1) hat(t, 0.03);
  if (i % 4 === 0) tone(t, M.bass[bar][(i >> 2) % 2], spb * 3, { type: 'triangle', vol: 0.16 });
  if (i === 0 || i === 8) ch.forEach(n => { tone(t, n + 12, spb * 3, { type: 'sawtooth', vol: 0.02, att: 0.01 }); tone(t, n, spb * 3, { type: 'square', vol: 0.012 }); });
  if (mel) { tone(t, mel, spb * 1.4, { type: 'square', vol: 0.034, detune: 3 }); tone(t, mel + 12, spb, { type: 'sine', vol: 0.035 }); }
}

// ---------------- Hiệu ứng âm thanh ----------------
const now = () => ctx.currentTime;
const S = (fn) => (...a) => { if (!ctx || audioSettings.muted) return; try { fn(...a); } catch { /* bỏ qua */ } };
const T = (t, n, d, o) => tone(t, n, d, { bus: sfxBus, ...o });
const N = (t, d, o) => noise(t, d, { bus: sfxBus, ...o });
export const sfx = {
  select: S(() => T(now(), 84, 0.05, { type: 'triangle', vol: 0.07 })),
  tick: S(() => T(now(), 96, 0.03, { type: 'sine', vol: 0.06 })),
  page: S(() => N(now(), 0.12, { vol: 0.05, f: 3000, q: 0.7 })),
  whoosh: S(() => N(now(), 0.5, { vol: 0.18, f: 400, q: 0.8, fEnd: 4000 })),
  // nhặt kiện hàng lên (giấy bìa sột soạt)
  grab: S(() => { const t = now(); N(t, 0.08, { vol: 0.12, f: 900, q: 0.9 }); T(t, 67, 0.06, { type: 'triangle', vol: 0.05 }); }),
  // kiện hàng rơi xuống băng chuyền
  drop: S(() => { const t = now(); kick(t, 0.35, sfxBus); N(t, 0.1, { vol: 0.12, f: 700, q: 0.8 }); }),
  // máy quét mã vạch: bíp
  scan: S(() => { const t = now(); T(t, 98, 0.08, { type: 'square', vol: 0.06 }); T(t + 0.1, 98, 0.12, { type: 'square', vol: 0.06 }); N(t, 0.25, { vol: 0.03, f: 6000, type: 'highpass' }); }),
  // giao đúng: chuông quầy + máy in nhãn
  deliver: S(() => { const t = now(); [84, 88, 91].forEach((n, i) => T(t + i * 0.06, n, 0.3, { type: 'sine', vol: 0.12 })); for (let i = 0; i < 5; i++) N(t + 0.2 + i * 0.03, 0.02, { vol: 0.05, f: 3500, q: 2 }); }),
  // giao nhầm: còi xe tải "bíp bíp" trầm + tiếng lò xo
  wrong: S(() => { const t = now(); [0, 0.18].forEach(d => { T(t + d, 55, 0.14, { type: 'square', vol: 0.06 }); T(t + d, 58, 0.14, { type: 'square', vol: 0.04 }); }); T(t + 0.4, 55, 0.3, { type: 'sine', vol: 0.1, slide: 10, vib: 40 }); }),
  // kiện quay về khu kiểm tra
  returnBack: S(() => { const t = now(); T(t, 79, 0.35, { type: 'sine', vol: 0.08, slide: -12 }); N(t, 0.3, { vol: 0.06, f: 1500, q: 1, fEnd: 600 }); }),
  // băng chuyền khởi động
  belt: S(() => { const t = now(); T(t, 40, 1.2, { type: 'sawtooth', vol: 0.05, slide: 7 }); for (let i = 0; i < 10; i++) N(t + i * 0.1, 0.03, { vol: 0.06, f: 1400, q: 5 }); }),
  // động cơ xe tải nổ máy
  engine: S((dur = 1.6) => { const t = now(); T(t, 31, dur, { type: 'sawtooth', vol: 0.09, slide: 9 }); T(t, 38, dur, { type: 'square', vol: 0.03, slide: 9 }); N(t, dur, { vol: 0.06, f: 300, q: 1.5, fEnd: 700 }); }),
  horn: S(() => { const t = now(); [[64, 0], [64, 0.25]].forEach(([n, d]) => { T(t + d, n, 0.2, { type: 'sawtooth', vol: 0.06 }); T(t + d, n + 4, 0.2, { type: 'sawtooth', vol: 0.05 }); }); }),
  // cảnh báo đổi hướng băng chuyền
  reverse: S(() => { const t = now(); for (let i = 0; i < 4; i++) T(t + i * 0.3, 91, 0.15, { type: 'square', vol: 0.06 }); }),
  // robot làm đổ thùng
  spill: S(() => { const t = now(); for (let i = 0; i < 6; i++) { kick(t + i * 0.09 + Math.random() * 0.03, 0.3, sfxBus); N(t + i * 0.09, 0.12, { vol: 0.1, f: 500 + i * 120, q: 0.8 }); } T(t + 0.7, 72, 0.5, { type: 'sine', vol: 0.08, slide: -12, vib: 30 }); }),
  giant: S(() => { const t = now(); T(t, 48, 1.1, { type: 'square', vol: 0.06, slide: -12 }); N(t, 1, { vol: 0.1, f: 200, q: 0.6, fEnd: 1500 }); kick(t + 1, 0.7, sfxBus); }),
  rain: S(() => { const t = now(); for (let i = 0; i < 14; i++) { const tt = t + i * 0.08; kick(tt, 0.18, sfxBus); T(tt, 72 + (i * 7) % 14, 0.06, { type: 'triangle', vol: 0.04 }); } }),
  magic: S(() => { const t = now(); for (let i = 0; i < 10; i++) T(t + i * 0.04, 84 + (i * 5) % 14, 0.12, { type: 'sine', vol: 0.06 }); }),
  item: S(() => { const t = now(); [72, 76, 79, 84, 88].forEach((n, i) => T(t + i * 0.06, n, 0.16, { vol: 0.12 })); }),
  start: S(() => { const t = now(); [60, 64, 67, 72].forEach((n, i) => T(t + i * 0.1, n, 0.25, { type: 'square', vol: 0.07 })); }),
  correct: S(() => { const t = now(); [72, 76, 79, 84].forEach((n, i) => T(t + i * 0.08, n, 0.22, { vol: 0.16 })); }),
  encourage: S(() => { const t = now(); [67, 71, 74].forEach((n, i) => T(t + i * 0.09, n, 0.2, { type: 'sine', vol: 0.1 })); }),
  fanfare: S(() => { const t = now(); [[67, 0, 0.18], [72, 0.18, 0.18], [76, 0.36, 0.18], [79, 0.54, 0.6]].forEach(([n, d, l]) => { T(t + d, n, l, { type: 'sawtooth', vol: 0.07 }); T(t + d, n - 12, l, { type: 'square', vol: 0.04 }); }); }),
  victory: S(() => { const t = now(); const mel = [[72, 0.15], [72, 0.15], [72, 0.15], [76, 0.45], [74, 0.15], [76, 0.15], [79, 0.8]]; let d = 0; for (const [n, l] of mel) { T(t + d, n, l, { type: 'square', vol: 0.07 }); T(t + d, n - 12, l, { type: 'triangle', vol: 0.08 }); d += l; } }),
  boing: S(() => T(now(), 55, 0.4, { type: 'sine', vol: 0.2, slide: 14, vib: 60 })),
  pop: S(() => { const t = now(); N(t, 0.05, { vol: 0.2, f: 2500, q: 1 }); T(t, 90, 0.05, { type: 'sine', vol: 0.06, slide: -12 }); }),
  confetti: S(() => { const t = now(); for (let i = 0; i < 8; i++) N(t + i * 0.05, 0.06, { vol: 0.12, f: 3000 + i * 400, q: 1.5 }); }),
  applause: S((dur = 2.2) => { const t = now(); for (let i = 0; i < dur * 60; i++) N(t + Math.random() * dur, 0.04, { vol: 0.05 + Math.random() * 0.06, f: 1800 + Math.random() * 2000, q: 1 }); }),
};

// ---------------- Giọng đọc tiếng Việt của robot điều phối ----------------
// Dùng bộ đọc văn bản có sẵn của trình duyệt (không gửi dữ liệu ra ngoài). Không có giọng tiếng Việt thì robot chỉ "nói" bằng bong bóng chữ.
let viVoice = null;
function pickVoice() { if (typeof speechSynthesis === 'undefined') return; const vs = speechSynthesis.getVoices(); viVoice = vs.find(v => /^vi/i.test(v.lang)) || null; }
if (typeof speechSynthesis !== 'undefined') { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
export const hasVoice = () => !!viVoice;
export function setVoice(on) { audioSettings.voice = !!on; save(); if (!on && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); }
export function speak(text, { onStart, onEnd, rate = 1.08, pitch = 1.25 } = {}) {
  if (typeof speechSynthesis === 'undefined' || !viVoice || audioSettings.muted || !audioSettings.voice || !text) { onEnd && setTimeout(onEnd, Math.min(6000, 900 + String(text || '').length * 55)); return false; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(String(text).slice(0, 400)); u.voice = viVoice; u.lang = viVoice.lang; u.rate = rate; u.pitch = pitch; u.volume = Math.min(1, 0.4 + audioSettings.sfx * 0.6);
  u.onstart = () => { setDuck(true); onStart && onStart(); }; u.onend = u.onerror = () => { setDuck(false); onEnd && onEnd(); };
  speechSynthesis.speak(u); return true;
}
export function stopSpeak() { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); setDuck(false); }
