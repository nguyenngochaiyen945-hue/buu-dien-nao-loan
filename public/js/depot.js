// Trung tâm giao hàng khổng lồ – đồ họa hoạt hình 2.5D vẽ hoàn toàn bằng Canvas (nguyên bản, không dùng ảnh hay emoji):
// tường kho có cửa sổ trời, giàn thép, đèn treo; máng nạp hàng + thang nâng; băng chuyền con lăn chạy thật; cổng quét mã;
// dãy cửa xuất hàng có xe tải lùi vào; robot điều phối Tem-Tem; nhân viên giao hàng đi lại bê kiện; xe nâng chạy qua lại;
// dãy bàn phân loại của học sinh ở tiền cảnh. Máy quay tự đổi góc theo diễn biến. Tình huống bất ngờ chỉ là hiệu ứng.
// Cuối trận: đoàn xe xuất phát, máy quay nhìn từ trên cao bám theo đoàn xe chạy qua thành phố hoạt hình.
import { audioSettings, sfx } from './audio.js';
import { avatarImage, COLORS } from './art.js';

export const W = 1600, H = 900;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const hr = (i, k = 0) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
export const shade = (hex, f) => {
  const n = parseInt(String(hex).slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (f >= 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; } else { r *= 1 + f; g *= 1 + f; b *= 1 + f; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
};
const rgba = (hex, a) => { const n = parseInt(String(hex).slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
function rr(c, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
const lin = (c, x0, y0, x1, y1, stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
function text(c, s, x, y, px, col = '#fff', align = 'center', w = 900, maxW = 0) {
  c.font = `${w} ${px}px "Baloo 2", system-ui, sans-serif`;
  if (maxW) { let p = px; while (p > 10 && c.measureText(s).width > maxW) { p -= 2; c.font = `${w} ${p}px "Baloo 2", system-ui, sans-serif`; } }
  c.fillStyle = col; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(s, x, y);
}
export const DOCK_COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#14b8a6'];
const PARCEL_COLORS = ['#d4a373', '#c08552', '#e9c46a', '#f4a261', '#90be6d', '#8ecae6', '#f28482', '#cdb4db', '#b5838d', '#ffb703'];

// ---------------- Kiện hàng (6 kiểu, nhiều cỡ và màu) ----------------
export function drawParcel(c, x, y, s, kind, col, rot = 0, o = {}) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s);
  if (o.golden) { c.shadowColor = '#fde047'; c.shadowBlur = 24; col = '#facc15'; }
  const dark = shade(col, -0.28), light = shade(col, 0.22);
  switch (kind % 6) {
    case 0: case 1: { // hộp bìa (vuông / dẹt) có mặt trên, băng dính, nhãn
      const w = kind % 6 ? 46 : 36, h = kind % 6 ? 24 : 32, d = 14;
      c.fillStyle = light; c.beginPath(); c.moveTo(-w / 2, -h / 2); c.lineTo(-w / 2 + d, -h / 2 - d * 0.7); c.lineTo(w / 2 + d, -h / 2 - d * 0.7); c.lineTo(w / 2, -h / 2); c.closePath(); c.fill();
      c.fillStyle = dark; c.beginPath(); c.moveTo(w / 2, -h / 2); c.lineTo(w / 2 + d, -h / 2 - d * 0.7); c.lineTo(w / 2 + d, h / 2 - d * 0.7); c.lineTo(w / 2, h / 2); c.closePath(); c.fill();
      c.fillStyle = col; c.fillRect(-w / 2, -h / 2, w, h);
      c.shadowBlur = 0;
      c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(-4, -h / 2, 8, h); c.beginPath(); c.moveTo(-4 + d * 0, -h / 2); c.lineTo(-4 + d, -h / 2 - d * 0.7); c.lineTo(4 + d, -h / 2 - d * 0.7); c.lineTo(4, -h / 2); c.fill();
      c.fillStyle = '#fff'; c.fillRect(-w / 2 + 4, h / 2 - 11, 14, 8); c.fillStyle = '#334155'; for (let i = 0; i < 5; i++) c.fillRect(-w / 2 + 5 + i * 2.6, h / 2 - 10, 1.3, 6);
      if (o.fragile) { c.fillStyle = '#ef4444'; c.fillRect(w / 2 - 14, -h / 2 + 3, 10, 6); }
      break;
    }
    case 2: { // phong bì dày
      c.fillStyle = col === '#d4a373' ? '#fef3c7' : light; rr(c, -26, -16, 52, 32, 4); c.fill(); c.strokeStyle = dark; c.lineWidth = 2; c.stroke();
      c.beginPath(); c.moveTo(-26, -16); c.lineTo(0, 4); c.lineTo(26, -16); c.stroke();
      c.fillStyle = '#ef4444'; c.fillRect(12, -12, 9, 9); break;
    }
    case 3: { // ống tròn dài
      c.fillStyle = col; rr(c, -30, -10, 60, 20, 10); c.fill(); c.fillStyle = dark; c.beginPath(); c.ellipse(30 - 4, 0, 5, 10, 0, 0, TAU); c.fill();
      c.fillStyle = light; c.fillRect(-26, -7, 52, 3); c.fillStyle = '#fff'; c.fillRect(-8, -10, 12, 20); break;
    }
    case 4: { // thùng tròn
      c.fillStyle = dark; c.beginPath(); c.ellipse(0, 12, 20, 8, 0, 0, TAU); c.fill(); c.fillStyle = col; c.fillRect(-20, -14, 40, 26);
      c.fillStyle = light; c.beginPath(); c.ellipse(0, -14, 20, 8, 0, 0, TAU); c.fill(); c.strokeStyle = dark; c.lineWidth = 2; c.beginPath(); c.moveTo(-20, -2); c.lineTo(20, -2); c.stroke(); break;
    }
    default: { // túi bưu phẩm buộc dây
      c.fillStyle = col; c.beginPath(); c.moveTo(-20, 16); c.quadraticCurveTo(-28, -6, -8, -14); c.lineTo(8, -14); c.quadraticCurveTo(28, -6, 20, 16); c.closePath(); c.fill();
      c.fillStyle = dark; c.fillRect(-9, -20, 18, 7); c.strokeStyle = '#7c2d12'; c.lineWidth = 2; c.beginPath(); c.moveTo(-9, -16); c.lineTo(9, -16); c.stroke();
      c.fillStyle = '#fff'; c.fillRect(-6, -2, 12, 9);
    }
  }
  if (o.golden) { c.shadowBlur = 0; c.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { const a = (o.t || 0) * 2 + i * 2.1; c.beginPath(); c.arc(Math.cos(a) * 30, Math.sin(a) * 22, 2.5, 0, TAU); c.fill(); } }
  if (o.mark) { c.lineWidth = 5; c.strokeStyle = o.mark === 'ok' ? '#22c55e' : '#ef4444'; c.beginPath(); if (o.mark === 'ok') { c.moveTo(-10, 0); c.lineTo(-2, 8); c.lineTo(12, -10); } else { c.moveTo(-9, -9); c.lineTo(9, 9); c.moveTo(9, -9); c.lineTo(-9, 9); } c.stroke(); }
  c.restore();
}

// ---------------- Xe tải giao hàng (nhìn chéo 3/4) ----------------
export function drawTruck(c, x, y, s, col, t, o = {}) {
  c.save(); c.translate(x, y); c.scale(s * (o.flip ? -1 : 1), s);
  const shake = o.engine ? Math.sin(t * 40) * 1.2 : 0; c.translate(0, shake);
  c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(0, 6, 120, 16, 0, 0, TAU); c.fill();
  // thùng hàng
  c.fillStyle = shade('#f8fafc', -0.05); c.beginPath(); c.moveTo(-110, -120); c.lineTo(-90, -138); c.lineTo(50, -138); c.lineTo(30, -120); c.closePath(); c.fill();
  c.fillStyle = '#e2e8f0'; c.fillRect(-110, -120, 140, 100);
  c.fillStyle = col; c.fillRect(-110, -70, 140, 22); c.fillStyle = shade(col, 0.3); c.fillRect(-110, -70, 140, 4);
  c.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 6; i++) c.fillRect(-104 + i * 22, -116, 2, 46);
  // cabin
  c.fillStyle = col; rr(c, 30, -96, 70, 76, 12); c.fill(); c.fillStyle = shade(col, -0.25); c.fillRect(30, -34, 70, 14);
  c.fillStyle = '#bae6fd'; rr(c, 46, -88, 46, 30, 6); c.fill(); c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.moveTo(52, -86); c.lineTo(66, -86); c.lineTo(56, -62); c.lineTo(48, -62); c.fill();
  // tài xế (đầu tròn nhỏ sau kính)
  c.fillStyle = '#f6c7a1'; c.beginPath(); c.arc(72, -70, 9, 0, TAU); c.fill(); c.fillStyle = col; c.fillRect(63, -82, 18, 6);
  c.fillStyle = '#1f2937'; c.beginPath(); c.arc(75, -70, 1.6, 0, TAU); c.fill();
  // đèn pha + còi
  c.fillStyle = o.lights ? '#fef08a' : '#fde68a'; c.beginPath(); c.arc(96, -42, 6, 0, TAU); c.fill();
  if (o.lights) { c.fillStyle = 'rgba(254,240,138,.25)'; c.beginPath(); c.moveTo(100, -46); c.lineTo(190, -70); c.lineTo(190, -10); c.closePath(); c.fill(); }
  // bánh xe quay
  [-80, -20, 70].forEach(wx => { c.fillStyle = '#111827'; c.beginPath(); c.arc(wx, -12, 17, 0, TAU); c.fill(); c.fillStyle = '#9ca3af'; c.beginPath(); c.arc(wx, -12, 7, 0, TAU); c.fill();
    c.strokeStyle = '#4b5563'; c.lineWidth = 2.5; const a = (o.roll || 0); for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(wx, -12); c.lineTo(wx + Math.cos(a + i * 2.1) * 13, -12 + Math.sin(a + i * 2.1) * 13); c.stroke(); } });
  // nhãn trên thùng
  if (o.label) { c.save(); if (o.flip) c.scale(-1, 1); text(c, o.label, o.flip ? 40 : -40, -96, 22, '#1e293b', 'center', 900, 130); if (o.count != null) text(c, `${o.count} kiện`, o.flip ? 40 : -40, -59, 15, '#fff', 'center', 800, 130); c.restore(); }
  // hàng xếp trong thùng (cửa sau mở)
  if (o.load) { for (let i = 0; i < Math.min(6, o.load); i++) drawParcel(c, -95 + (i % 3) * 16, -32 - Math.floor(i / 3) * 18, 0.42, i, PARCEL_COLORS[i % 10]); }
  c.restore();
}
// xe tải nhìn từ trên xuống (đoàn xe thành phố)
function drawTruckTop(c, x, y, ang, s, col, label, n, t) {
  c.save(); c.translate(x, y); c.rotate(ang); c.scale(s, s);
  c.fillStyle = 'rgba(0,0,0,.3)'; rr(c, -58, -20, 120, 46, 10); c.fill();
  c.fillStyle = '#f1f5f9'; rr(c, -60, -24, 84, 48, 6); c.fill(); c.fillStyle = col; c.fillRect(-60, -6, 84, 12);
  c.fillStyle = col; rr(c, 26, -21, 34, 42, 9); c.fill(); c.fillStyle = '#7dd3fc'; rr(c, 44, -16, 12, 32, 4); c.fill();
  c.fillStyle = '#fef08a'; c.beginPath(); c.arc(60, -14, 3.5, 0, TAU); c.arc(60, 14, 3.5, 0, TAU); c.fill();
  c.fillStyle = 'rgba(254,240,138,.18)'; c.beginPath(); c.moveTo(62, -18); c.lineTo(150, -46); c.lineTo(150, 46); c.lineTo(62, 18); c.fill();
  // đèn nháy nóc
  c.fillStyle = Math.sin(t * 10) > 0 ? '#f97316' : '#fde047'; c.beginPath(); c.arc(40, 0, 5, 0, TAU); c.fill();
  c.restore();
  if (label) { c.save(); c.translate(x, y - 46 * s); const w = Math.max(80, Math.min(300, label.length * 13 + 50)); c.fillStyle = rgba('#0f172a', 0.85); rr(c, -w / 2, -18, w, 36, 18); c.fill(); c.strokeStyle = col; c.lineWidth = 3; c.stroke(); text(c, n != null ? `${label} · ${n}` : label, 0, 1, 18, '#fff', 'center', 800, w - 16); c.restore(); }
}

// ---------------- Robot điều phối Tem-Tem (thiết kế nguyên bản: thân hòm thư đỏ, mặt màn hình, bánh xích) ----------------
// st: { mood: 'happy'|'wow'|'oops'|'proud'|'think'|'party', talk, jump, dance, wave, point }
export function drawDispatcher(c, x, y, s, t, st = {}) {
  const mood = st.mood || 'happy'; const dance = st.dance || 0;
  const bob = Math.sin(t * 3) * 3 * s - (st.jump || 0) * 40 * s - dance * Math.abs(Math.sin(t * 8)) * 16 * s;
  c.save(); c.translate(x, y);
  c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(0, 2 * s, 80 * s, 14 * s, 0, 0, TAU); c.fill();
  // bánh xích
  c.fillStyle = '#1f2937'; rr(c, -66 * s, -34 * s, 132 * s, 34 * s, 17 * s); c.fill();
  c.fillStyle = '#6b7280'; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc((-48 + i * 24) * s, -17 * s, 9 * s, 0, TAU); c.fill(); }
  c.strokeStyle = '#374151'; c.lineWidth = 3 * s; c.setLineDash([6 * s, 6 * s]); c.lineDashOffset = -t * 40 * (st.roll || 1); rr(c, -66 * s, -34 * s, 132 * s, 34 * s, 17 * s); c.stroke(); c.setLineDash([]);
  c.translate(0, bob); c.rotate(dance * Math.sin(t * 8) * 0.12 + (mood === 'oops' ? Math.sin(t * 20) * 0.04 : 0));
  // thân hòm thư đỏ, sọc xanh, khe thư
  c.fillStyle = lin(c, -60 * s, 0, 60 * s, 0, [[0, '#b91c1c'], [0.4, '#ef4444'], [1, '#991b1b']]);
  rr(c, -56 * s, -150 * s, 112 * s, 118 * s, 18 * s); c.fill();
  c.fillStyle = '#1d4ed8'; c.fillRect(-56 * s, -64 * s, 112 * s, 12 * s);
  c.fillStyle = '#7f1d1d'; rr(c, -26 * s, -96 * s, 52 * s, 9 * s, 4 * s); c.fill();
  c.fillStyle = '#fde047'; text(c, 'BƯU ĐIỆN', 0, -76 * s, 13 * s, '#fde047', 'center', 900);
  // tay: một tay cầm loa, một tay vẫy / chỉ
  const wave = st.wave ? Math.sin(t * 9) * 0.6 : 0;
  const aL = st.point ? -2.1 : -0.6 + dance * Math.sin(t * 8) * 1.2 + wave; const aR = 0.5 - dance * Math.sin(t * 8 + 1) * 1.2 + (mood === 'oops' ? -1.6 : 0);
  [[-1, aL], [1, aR]].forEach(([k, a]) => {
    c.save(); c.translate(k * 58 * s, -120 * s); c.rotate(k < 0 ? a : -a + Math.PI * 0);
    c.strokeStyle = '#9ca3af'; c.lineWidth = 9 * s; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(k * 40 * s, 34 * s); c.stroke();
    c.fillStyle = '#e5e7eb'; c.beginPath(); c.arc(k * 42 * s, 36 * s, 10 * s, 0, TAU); c.fill();
    if (k > 0) { c.fillStyle = '#facc15'; c.beginPath(); c.moveTo(42 * s, 30 * s); c.lineTo(72 * s, 16 * s); c.lineTo(72 * s, 56 * s); c.lineTo(42 * s, 42 * s); c.closePath(); c.fill(); c.fillStyle = '#a16207'; c.beginPath(); c.ellipse(72 * s, 36 * s, 5 * s, 20 * s, 0, 0, TAU); c.fill(); }
    c.restore();
  });
  // đầu: màn hình khuôn mặt
  c.fillStyle = '#e5e7eb'; rr(c, -48 * s, -232 * s, 96 * s, 82 * s, 20 * s); c.fill();
  c.fillStyle = '#0f172a'; rr(c, -40 * s, -224 * s, 80 * s, 64 * s, 14 * s); c.fill();
  const eye = mood === 'party' ? '#f472b6' : mood === 'oops' ? '#fb923c' : '#38bdf8';
  c.fillStyle = eye; c.strokeStyle = eye; c.lineWidth = 4 * s; c.lineCap = 'round';
  const blink = (t % 4) < 0.12;
  if (mood === 'happy' || mood === 'party' || mood === 'proud') { [-1, 1].forEach(k => { c.beginPath(); c.arc(k * 16 * s, -196 * s, 8 * s, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }); }
  else if (mood === 'wow') { [-1, 1].forEach(k => { c.beginPath(); c.arc(k * 16 * s, -198 * s, 8 * s, 0, TAU); c.fill(); }); }
  else if (mood === 'oops') { [-1, 1].forEach(k => { c.beginPath(); c.moveTo(k * 16 * s - 7 * s, -204 * s); c.lineTo(k * 16 * s + 7 * s, -192 * s); c.moveTo(k * 16 * s + 7 * s, -204 * s); c.lineTo(k * 16 * s - 7 * s, -192 * s); c.stroke(); }); }
  else { [-1, 1].forEach(k => { c.fillRect(k * 16 * s - 7 * s, blink ? -197 * s : -203 * s, 14 * s, blink ? 2 * s : 10 * s); }); }
  // miệng (nói thì nhấp nháy)
  const talk = st.talk ? Math.abs(Math.sin(t * 16)) : 0;
  if (mood === 'wow') { c.beginPath(); c.ellipse(0, -176 * s, 7 * s, 8 * s, 0, 0, TAU); c.fill(); }
  else if (mood === 'oops') { c.beginPath(); c.moveTo(-12 * s, -172 * s); for (let i = 0; i <= 6; i++) c.lineTo((-12 + i * 4) * s, (-172 + (i % 2 ? -4 : 0)) * s); c.stroke(); }
  else { c.beginPath(); c.ellipse(0, -178 * s, 13 * s, (3 + talk * 7 + (mood === 'party' ? 4 : 0)) * s, 0, 0, Math.PI); c.fill(); }
  // má hồng
  c.fillStyle = 'rgba(244,114,182,.5)'; c.beginPath(); c.ellipse(-28 * s, -180 * s, 6 * s, 4 * s, 0, 0, TAU); c.ellipse(28 * s, -180 * s, 6 * s, 4 * s, 0, 0, TAU); c.fill();
  // ăng-ten có con dấu xoay + đèn
  c.strokeStyle = '#9ca3af'; c.lineWidth = 4 * s; c.beginPath(); c.moveTo(0, -232 * s); c.lineTo(0, -256 * s); c.stroke();
  c.save(); c.translate(0, -262 * s); c.rotate(t * 2); c.fillStyle = '#fbbf24'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; const r = i % 2 ? 7 * s : 11 * s; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); c.restore();
  c.fillStyle = Math.sin(t * 6) > 0 ? '#ef4444' : '#fca5a5'; c.beginPath(); c.arc(0, -262 * s, 4 * s, 0, TAU); c.fill();
  c.restore();
}

// ---------------- Nhân viên giao hàng (NPC hài hước) ----------------
function drawWorker(c, x, y, s, t, col, st = {}) {
  const walk = st.walk ? Math.sin(t * 10) : 0; const fall = st.fall || 0;
  c.save(); c.translate(x, y); c.scale(st.flip ? -s : s, s);
  c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(0, 2, 26, 6, 0, 0, TAU); c.fill();
  c.rotate(-fall * 1.3);
  c.strokeStyle = '#1e3a8a'; c.lineWidth = 7; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-5, -30); c.lineTo(-5 - walk * 8, -2); c.moveTo(5, -30); c.lineTo(5 + walk * 8, -2); c.stroke();
  c.fillStyle = '#111827'; c.fillRect(-12 - walk * 8, -4, 12, 5); c.fillRect(0 + walk * 8, -4, 12, 5);
  c.fillStyle = col; rr(c, -15, -62, 30, 36, 8); c.fill(); c.fillStyle = '#1e40af'; c.fillRect(-15, -36, 30, 8);
  c.fillStyle = '#f6c7a1'; c.beginPath(); c.arc(0, -76, 14, 0, TAU); c.fill();
  c.fillStyle = col; c.beginPath(); c.arc(0, -80, 14, Math.PI, 0); c.fill(); c.fillRect(0, -82, 22, 5);
  c.fillStyle = '#1f2937'; c.beginPath(); c.arc(5, -76, 2.2, 0, TAU); c.arc(-4, -76, 2.2, 0, TAU); c.fill();
  c.strokeStyle = '#7f1d1d'; c.lineWidth = 2; c.beginPath(); if (fall > 0.3 || st.oops) c.arc(1, -66, 3, 0, TAU); else c.arc(1, -70, 5, 0.2, Math.PI - 0.2); c.stroke();
  if (st.carry != null && fall < 0.3) { drawParcel(c, 6, -64, 0.75, st.carry, PARCEL_COLORS[st.carry % 10]); c.strokeStyle = '#f6c7a1'; c.lineWidth = 5; c.beginPath(); c.moveTo(-10, -54); c.lineTo(-6, -62); c.moveTo(10, -54); c.lineTo(18, -62); c.stroke(); }
  c.restore();
}

// ---------------- Xe nâng ----------------
function drawForklift(c, x, y, s, t, o = {}) {
  c.save(); c.translate(x, y); c.scale(o.flip ? -s : s, s); c.rotate(o.tip || 0);
  c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(0, 2, 60, 9, 0, 0, TAU); c.fill();
  c.fillStyle = '#f59e0b'; rr(c, -46, -56, 70, 44, 8); c.fill(); c.fillStyle = '#b45309'; c.fillRect(-46, -20, 70, 8);
  c.strokeStyle = '#374151'; c.lineWidth = 4; c.strokeRect(-36, -96, 40, 40);
  c.fillStyle = '#f6c7a1'; c.beginPath(); c.arc(-16, -72, 10, 0, TAU); c.fill(); c.fillStyle = '#facc15'; c.beginPath(); c.arc(-16, -76, 10, Math.PI, 0); c.fill();
  c.fillStyle = '#4b5563'; c.fillRect(26, -100, 6, 92); const lift = o.lift || 0; c.fillRect(30, -18 - lift * 40, 34, 5);
  if (o.cargo) for (let i = 0; i < 2; i++) drawParcel(c, 46, -34 - lift * 40 - i * 22, 0.55, i, PARCEL_COLORS[(i + 3) % 10]);
  [-30, 14].forEach(wx => { c.fillStyle = '#111827'; c.beginPath(); c.arc(wx, -10, 11, 0, TAU); c.fill(); c.fillStyle = '#9ca3af'; c.beginPath(); c.arc(wx, -10, 4, 0, TAU); c.fill(); });
  c.fillStyle = Math.sin(t * 8) > 0 ? '#f97316' : '#fde047'; c.beginPath(); c.arc(-16, -100, 5, 0, TAU); c.fill();
  c.restore();
}

// góc máy quay trong kho (toạ độ thế giới 1600×900)
const SHOTS = {
  wide: { x: 800, y: 450, z: 1 },
  belt: { x: 820, y: 540, z: 1.55 },
  docks: { x: 1000, y: 330, z: 1.45 },
  robot: { x: 300, y: 600, z: 1.8 },
  stations: { x: 990, y: 790, z: 1.6 },
  chute: { x: 230, y: 380, z: 1.7 },
  ceiling: { x: 800, y: 260, z: 1.4 },
  inspect: { x: 1420, y: 640, z: 1.8 },
};

// ---------------- Thành phố cho đoàn xe (nhìn từ trên cao) ----------------
const ROUTE = [[0, 700], [1600, 700], [1600, 300], [2800, 300], [2800, 1100], [4400, 1100], [4400, 700], [5600, 700]];
const routeLen = (() => { let L = 0; for (let i = 1; i < ROUTE.length; i++) L += Math.hypot(ROUTE[i][0] - ROUTE[i - 1][0], ROUTE[i][1] - ROUTE[i - 1][1]); return L; })();
function routeAt(d) {
  d = clamp(d, 0, routeLen);
  for (let i = 1; i < ROUTE.length; i++) { const [x0, y0] = ROUTE[i - 1], [x1, y1] = ROUTE[i]; const L = Math.hypot(x1 - x0, y1 - y0); if (d <= L) { const k = d / L; return { x: lerp(x0, x1, k), y: lerp(y0, y1, k), a: Math.atan2(y1 - y0, x1 - x0) }; } d -= L; }
  const n = ROUTE.length - 1; return { x: ROUTE[n][0], y: ROUTE[n][1], a: 0 };
}
// khối nhà theo lưới 400×400, đường chạy giữa các khối
const CITY = (() => {
  const blocks = [];
  for (let bx = -1; bx < 15; bx++) for (let by = -1; by < 4; by++) {
    const x = bx * 400 + 30, y = by * 400 + 330; const k = hr(bx * 7 + by * 31, 3);
    const kind = k < 0.16 ? 'park' : k < 0.24 ? 'pond' : 'houses';
    const houses = [];
    if (kind === 'houses') for (let i = 0; i < 4; i++) { const hx = x + 20 + (i % 2) * 170, hy = y + 20 + Math.floor(i / 2) * 160; houses.push({ x: hx, y: hy, w: 120 + hr(bx, i) * 40, h: 110 + hr(by, i) * 30, roof: ['#ef4444', '#f97316', '#3b82f6', '#a855f7', '#14b8a6', '#eab308', '#ec4899'][Math.floor(hr(bx + i, by) * 7)], tall: hr(i, bx * by) > 0.75 }); }
    blocks.push({ x, y, w: 340, h: 340, kind, houses, seed: k });
  }
  return blocks;
})();

export class DepotStage {
  constructor(canvas, o = {}) {
    this.cv = canvas; this.c = canvas.getContext('2d'); this.mode = o.mode || 'host';
    this.phase = 'lobby'; this.round = 0; this.total = 3; this.roundKey = 'warmup';
    this.cam = { ...SHOTS.wide }; this.shot = 'wide'; this.shotUntil = 0; this.home = 'wide';
    this.bot = { mood: 'happy', moodUntil: 0, talkUntil: 0, jump: 0, dance: 0, wave: 0, point: 0 };
    this.docks = ['Cổng 1', 'Cổng 2', 'Cổng 3', 'Cổng 4']; this.dockLoad = [0, 0, 0, 0]; this.giant = { i: -1, at: 0 };
    this.belt = { off: 0, speed: 1, dir: 1, reverseAt: 0 };
    this.items = []; this.flyers = []; this.spill = []; this.parts = []; this.smoke = []; this.secretAt = 0; this.finalAt = 0;
    this.roster = []; this.stationPulse = new Map(); this.spawnT = 0; this.progress = 0; this.progressShown = 0;
    this.workers = [0, 1, 2].map(i => ({ x: 400 + i * 380, y: 668 + i * 6, dir: i % 2 ? -1 : 1, carry: i, col: ['#f97316', '#22c55e', '#3b82f6'][i], fall: 0, fallUntil: 0 }));
    this.fork = { x: 700, dir: 1, tip: 0, lift: 0 };
    this.convoy = null; this.fade = 0; this.fadeTo = 0; this.banner = null; this.say_ = null; this.shake = 0; this.flash = 0; this.panel = 0; this.alarm = 0;
    this.t0 = performance.now(); this.lastNow = this.t0;
    this.resize(); this._rs = () => this.resize(); addEventListener('resize', this._rs);
    const loop = () => { this.loop(); this.raf = requestAnimationFrame(loop); }; loop();
  }
  destroy() { cancelAnimationFrame(this.raf); removeEventListener('resize', this._rs); }
  resize() { const r = this.cv.getBoundingClientRect(); const dpr = Math.min(this.mode === 'phone' ? 1.5 : 2, devicePixelRatio || 1); this.cv.width = Math.max(1, r.width * dpr); this.cv.height = Math.max(1, r.height * dpr); this.bg = null; }
  setSleep(v) { this.sleep = !!v; if (!v) this.lastNow = performance.now(); }
  setPanel(f) { this.panel = clamp(+f || 0, 0, 0.5); }
  setRoster(list) { this.roster = (list || []).slice(0, 60); }
  setProgress(p) { this.progress = clamp(p || 0, 0, 1); }
  setDocks(labels) { const L = (labels || []).filter(Boolean).slice(0, 6); if (!L.length) return; if (L.join('|') === this.docks.join('|')) return; this.docks = L; this.dockLoad = L.map(() => 0); this.bg = null; }
  setShot(s, ms = 0) { if (!SHOTS[s]) return; if (audioSettings.calm && ms && s !== this.home) return; this.shot = s; this.shotUntil = ms ? performance.now() + ms : 0; }
  setHome(s) { this.home = s; if (!this.shotUntil) this.shot = s; }
  mood(m, ms = 1800) { this.bot.mood = m; this.bot.moodUntil = performance.now() + ms; }
  say(text, ms = 4200) { this.say_ = { text: String(text || '').slice(0, 150), until: performance.now() + ms }; this.bot.talkUntil = performance.now() + Math.min(ms, 600 + String(text).length * 55); }
  banner_(text, color = '#facc15', ms = 2600, sub = '') { this.banner = { text, sub, color, at: performance.now(), until: performance.now() + ms }; }
  setReverse(on) { const d = on ? -1 : 1; if (d !== this.belt.dir) { this.belt.dir = d; this.belt.reverseAt = performance.now(); } }
  setPhase(ph, info = {}) {
    const prev = this.phase; this.phase = ph; this.round = info.round || this.round; this.total = info.total || this.total; if (info.roundKey) this.roundKey = info.roundKey;
    const n = performance.now();
    if (ph !== 'convoy' && this.convoy) { this.convoy = null; }
    if (ph === 'lobby') { this.setHome('wide'); this.belt.speed = 0.5; }
    if (ph === 'intro') { this.setHome('wide'); this.setShot('robot', 5200); this.mood('party', 2500); this.bot.wave = n + 3500; this.belt.speed = 0.8; }
    if (ph === 'brief') { this.setHome('belt'); this.setShot('chute', 2400); this.belt.speed = 0.3; this.setReverse(false); this.finalAt = 0; this.dockLoad = this.dockLoad.map(() => 0); this.giant = { i: -1, at: 0 }; this.mood('think', 2500);
      const name = info.roundName || ''; this.banner_(`VÒNG ${this.round}: ${name.toUpperCase()}`, this.roundKey === 'secret' ? '#c084fc' : this.roundKey === 'rush' ? '#fb923c' : '#4ade80', 3000); }
    if (ph === 'sort') { this.setHome('wide'); this.setShot('belt', 2000); this.belt.speed = this.roundKey === 'rush' ? 1.6 : 1.15; if (prev !== 'sort') { sfx.belt(); this.mood('happy'); } }
    if (ph === 'tally') { this.setHome('docks'); this.belt.speed = 0.25; this.mood('proud', 3000); this.setShot('docks', 0); }
    if (ph === 'convoy') this.startConvoy(info.convoy || {});
    if (ph === 'results' || ph === 'ended') { this.setHome('wide'); this.bot.dance = 1; this.mood('party', 1e9); this.confetti(160); setTimeout(() => this.confetti(120), 1600); this.belt.speed = 0.6; }
    else if (ph !== 'convoy') this.bot.dance = 0;
  }
  // ---------- sự kiện từ máy chủ ----------
  fx(e) {
    const n = performance.now();
    if (e.type === 'join') { this.dropParcel(true); }
    if (e.type === 'deliver') this.onDeliver(e);
    if (e.type === 'event') this.event(e.key, e.line);
    if (e.type === 'finalrun') { this.finalAt = n; this.alarm = 1; this.banner_('CHUYẾN XE CUỐI CÙNG!', '#f87171', 3200, 'Còn 15 giây – giao nốt kiện hàng nào!'); this.setShot('docks', 2600); this.mood('wow', 2000); sfx.horn(); }
  }
  dockIndex(label) { const i = this.docks.indexOf(label); return i >= 0 ? i : Math.abs([...String(label)].reduce((a, ch) => a * 31 + ch.charCodeAt(0) | 0, 7)) % this.docks.length; }
  stationPos(i, n) { const per = Math.min(n, 30); const row = Math.floor(i / per), col = i % per; const span = 1080; const x = 470 + (per <= 1 ? span / 2 : col * span / (per - 1)); return { x, y: 800 + row * 62 }; }
  onDeliver(e) {
    const n = performance.now(); const idx = this.roster.findIndex(r => r.id === e.id); const from = idx >= 0 ? this.stationPos(idx, this.roster.length) : { x: 470 + Math.random() * 1080, y: 820 };
    if (idx >= 0) this.stationPulse.set(e.id, { at: n, ok: e.ok });
    if (e.ok) {
      const di = this.dockIndex(e.gate); const d = this.dockPos(di);
      this.flyers.push({ x0: from.x, y0: from.y - 30, x1: d.x - 30, y1: d.y - 40, at: n, dur: 900, kind: Math.floor(Math.random() * 6), col: PARCEL_COLORS[Math.floor(Math.random() * 10)], dock: di, golden: e.golden });
      if (!this._lastOk || n - this._lastOk > 650) { sfx.deliver(); this._lastOk = n; }
      if (e.golden) { this.banner_('KIỆN VÀNG ĐÃ GIAO!', '#facc15', 2000); this.burst(d.x, d.y - 80, '#fde047', 30); }
    } else {
      this.flyers.push({ x0: from.x, y0: from.y - 30, x1: 1430, y1: 640, at: n, dur: 800, kind: Math.floor(Math.random() * 6), col: PARCEL_COLORS[Math.floor(Math.random() * 10)], dock: -1, wrong: true });
      if (!this._lastBad || n - this._lastBad > 1200) { this._lastBad = n; if (Math.random() < 0.5) this.mood('oops', 900); }
    }
  }
  event(key, line) {
    const n = performance.now(); this.banner_(line || 'Bất ngờ!', '#f472b6', 3600); this.mood('wow', 2400); this.bot.jump = 1;
    if (key === 'spill') { this.fork.tip = 0.001; this.setShot('belt', 3800); sfx.spill(); for (let i = 0; i < 16; i++) this.spill.push({ x: this.fork.x + 40, y: 600, vx: (Math.random() - 0.3) * 9, vy: -6 - Math.random() * 8, rot: 0, vr: (Math.random() - 0.5) * 0.4, kind: i, col: PARCEL_COLORS[i % 10], at: n, ground: 640 + Math.random() * 90 });
      this.workers.forEach((w, i) => { if (i < 2) { w.fall = 0.01; w.fallUntil = n + 2600; } }); setTimeout(() => this.mood('oops', 2400), 500); }
    if (key === 'giant') { this.giant = { i: Math.floor(Math.random() * this.docks.length), at: n }; this.setShot('docks', 4200); sfx.giant(); setTimeout(() => sfx.horn(), 1000); }
    if (key === 'secret') { this.secretAt = n; this.setShot('ceiling', 4200); sfx.magic(); setTimeout(() => sfx.scan(), 1600); }
    if (key === 'reverse') { this.setReverse(true); this.alarm = 1; this.setShot('belt', 3400); sfx.reverse(); }
    if (key === 'rain') { this.setShot('wide', 3000); sfx.rain(); for (let i = 0; i < 26; i++) setTimeout(() => this.dropParcel(false, true), i * 90); }
  }
  dropParcel(join = false, rain = false) {
    if (this.items.length > 40) return;
    const rev = this.belt.dir < 0;
    if (rain) { this.items.push({ x: 300 + Math.random() * 900, y: -40, vy: 0, state: 'fall', kind: Math.floor(Math.random() * 6), col: PARCEL_COLORS[Math.floor(Math.random() * 10)], s: 0.7 + Math.random() * 0.5, rot: Math.random() }); return; }
    this.items.push({ x: rev ? 1180 : 160, y: rev ? 540 : 300, vy: 0, state: rev ? 'belt' : 'chute', k: 0, kind: Math.floor(Math.random() * 6), col: PARCEL_COLORS[Math.floor(Math.random() * 10)], s: 0.7 + Math.random() * 0.45, rot: 0, join });
  }
  startConvoy(info) {
    const trucks = (info.trucks || []).slice(0, 7); const list = trucks.length ? trucks : [{ label: 'Hàng của lớp', n: info.delivered || 0 }];
    this.convoy = { at: performance.now(), list: list.map((t, i) => ({ ...t, col: DOCK_COLORS[i % 6] })), stage: 'depot', delivered: info.delivered || 0, rate: info.rate || 0, title: info.classTitle || '' };
    this.setHome('docks'); this.setShot('docks', 0); this.mood('party', 1e9); this.bot.dance = 1;
    this.banner_('ĐOÀN XE XUẤT PHÁT!', '#facc15', 3200, `${this.convoy.delivered} kiện hàng giao đúng`); sfx.engine(2.2); setTimeout(() => sfx.horn(), 900); setTimeout(() => sfx.horn(), 1500);
  }
  burst(x, y, col, n = 18) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU; const v = 3 + Math.random() * 7; this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 4, life: 1, col: i % 3 ? col : '#ffffff', r: 3 + Math.random() * 4, star: i % 4 === 0 }); } }
  confetti(n = 120, world = true) { const cols = ['#f472b6', '#facc15', '#38bdf8', '#4ade80', '#a78bfa', '#fb923c']; for (let i = 0; i < n; i++) this.parts.push({ x: 800 + (Math.random() - 0.5) * 1500, y: -40 - Math.random() * 400, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3, life: 3, col: cols[i % 6], r: 4 + Math.random() * 5, conf: true, rot: Math.random() * 6, screen: !world }); }
  puff(x, y, col, n = 6) { for (let i = 0; i < n; i++) this.smoke.push({ x: x + (Math.random() - 0.5) * 30, y, vx: (Math.random() - 0.5) * 1, vy: -0.4 - Math.random() * 0.8, r: 8 + Math.random() * 10, life: 1, col }); }

  // ---------- vòng lặp ----------
  loop() {
    const now = performance.now(); const dt = Math.min(0.05, (now - this.lastNow) / 1000); this.lastNow = now; const t = (now - this.t0) / 1000;
    const c = this.c; const cw = this.cv.width, ch = this.cv.height; if (!cw || !ch) return;
    if (document.hidden || this.sleep) return;
    if (this.shotUntil && now > this.shotUntil) { this.shotUntil = 0; this.shot = this.home; }
    if (this.bot.moodUntil && now > this.bot.moodUntil) { this.bot.mood = this.bot.dance ? 'party' : 'happy'; this.bot.moodUntil = 0; }
    this.bot.jump = Math.max(0, this.bot.jump - dt * 2.2); this.shake = Math.max(0, this.shake - dt * 1.6); this.flash = Math.max(0, this.flash - dt * 1.8); this.alarm = Math.max(0, this.alarm - dt * 0.25);
    this.progressShown = lerp(this.progressShown, this.progress, 1 - Math.pow(0.1, dt));
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (this.convoy && this.convoy.stage === 'city') { this.drawCity(c, t, now, dt, cw, ch); }
    else {
      const target = SHOTS[this.shot] || SHOTS.wide; const k = 1 - Math.pow(0.05, dt);
      const aspect = cw / ch; const viewW = Math.min(1600, 900 * aspect) / target.z;
      this.cam.x = lerp(this.cam.x, target.x + this.panel * viewW / 2 + (this.shot === 'wide' && this.phase === 'lobby' ? Math.sin(t * 0.15) * 40 : 0), k); this.cam.y = lerp(this.cam.y, target.y, k); this.cam.z = lerp(this.cam.z, target.z, k);
      if (this.panel && this.cam.z < 1.18) this.cam.z = lerp(this.cam.z, 1.18, k); // chừa chỗ cho bảng bên phải mà không lộ mép cảnh
      const sc = Math.max(cw / W, ch / H) * this.cam.z; const sh = this.shake * 12;
      { const hw = cw / 2 / sc, hh = ch / 2 / sc; this.cam.x = hw * 2 >= W ? W / 2 : clamp(this.cam.x, hw, W - hw); this.cam.y = hh * 2 >= H ? H / 2 : clamp(this.cam.y, hh, H - hh); } // không để lộ ngoài trung tâm
      c.fillStyle = '#fef3c7'; c.fillRect(0, 0, cw, ch);
      c.setTransform(sc, 0, 0, sc, cw / 2 - this.cam.x * sc + (Math.random() - 0.5) * sh * sc, ch / 2 - this.cam.y * sc + (Math.random() - 0.5) * sh * sc);
      this.draw(c, t, now, dt);
      c.setTransform(1, 0, 0, 1, 0, 0);
      this.drawSay(c, now, cw, ch, sc);
      this.drawBannerScreen(c, now, cw, ch);
      if (this.convoy && this.convoy.stage === 'depot' && now - this.convoy.at > 4200) { this.convoy.stage = 'fadeout'; this.convoy.fadeAt = now; }
      if (this.convoy && this.convoy.stage === 'fadeout') { const k2 = (now - this.convoy.fadeAt) / 700; c.fillStyle = `rgba(15,23,42,${clamp(k2, 0, 1)})`; c.fillRect(0, 0, cw, ch); if (k2 >= 1) { this.convoy.stage = 'city'; this.convoy.cityAt = now; sfx.engine(1.4); } }
    }
    this.drawScreenParts(c, dt, cw, ch);
    if (this.flash > 0) { c.fillStyle = `rgba(255,255,240,${this.flash * 0.5})`; c.fillRect(0, 0, cw, ch); }
    if (this.alarm > 0 && !audioSettings.calm) { const a = (Math.sin(t * 12) * 0.5 + 0.5) * this.alarm * 0.22; c.fillStyle = `rgba(239,68,68,${a})`; c.fillRect(0, 0, cw, 10 * (cw / 1000)); c.fillRect(0, ch - 10 * (cw / 1000), cw, 10 * (cw / 1000)); }
  }
  // nền tĩnh vẽ một lần (tường, cửa sổ, giàn thép, sàn) để nhẹ máy
  buildBg() {
    const k = 1.25; const cv = document.createElement('canvas'); cv.width = W * k; cv.height = H * k; const c = cv.getContext('2d'); c.scale(k, k);
    c.fillStyle = lin(c, 0, 0, 0, 440, [[0, '#fde68a'], [1, '#fcd9a8']]); c.fillRect(0, 0, W, 440);
    // cửa sổ trời
    for (let i = 0; i < 7; i++) { const x = 60 + i * 225; c.fillStyle = lin(c, 0, 30, 0, 150, [[0, '#7dd3fc'], [1, '#e0f2fe']]); rr(c, x, 34, 170, 110, 10); c.fill(); c.strokeStyle = '#92400e'; c.lineWidth = 6; c.stroke(); c.beginPath(); c.moveTo(x + 85, 34); c.lineTo(x + 85, 144); c.moveTo(x, 89); c.lineTo(x + 170, 89); c.lineWidth = 4; c.stroke();
      c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.ellipse(x + 50, 70, 28, 10, 0, 0, TAU); c.ellipse(x + 70, 66, 20, 9, 0, 0, TAU); c.fill(); }
    // giàn thép
    c.strokeStyle = '#64748b'; c.lineWidth = 8; c.beginPath(); c.moveTo(0, 18); c.lineTo(W, 18); c.stroke(); c.lineWidth = 4; for (let x = 0; x < W; x += 80) { c.beginPath(); c.moveTo(x, 18); c.lineTo(x + 40, 0); c.lineTo(x + 80, 18); c.stroke(); }
    // biển hiệu lớn
    c.fillStyle = '#1d4ed8'; rr(c, 520, 158, 560, 70, 18); c.fill(); c.strokeStyle = '#facc15'; c.lineWidth = 6; c.stroke();
    text(c, 'BƯU ĐIỆN NÁO LOẠN', 800, 186, 40, '#fff', 'center', 900); text(c, 'TRUNG TÂM GIAO HÀNG SIÊU TỐC', 800, 214, 15, '#fde047', 'center', 800);
    // vạch tường dưới
    c.fillStyle = '#f59e0b'; c.fillRect(0, 410, W, 30); for (let x = 0; x < W; x += 40) { c.fillStyle = '#1f2937'; c.beginPath(); c.moveTo(x, 440); c.lineTo(x + 20, 410); c.lineTo(x + 36, 410); c.lineTo(x + 16, 440); c.fill(); }
    // sàn: gạch phối cảnh
    c.fillStyle = lin(c, 0, 440, 0, 900, [[0, '#cbd5e1'], [1, '#94a3b8']]); c.fillRect(0, 440, W, 460);
    c.strokeStyle = 'rgba(71,85,105,.25)'; c.lineWidth = 2; for (let y = 470; y < 900; y += 36 + (y - 440) * 0.08) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    for (let i = -12; i <= 12; i++) { c.beginPath(); c.moveTo(800 + i * 70, 440); c.lineTo(800 + i * 150, 900); c.stroke(); }
    // vạch vàng an toàn
    c.fillStyle = '#facc15'; c.fillRect(0, 672, W, 7); c.fillRect(0, 748, W, 7);
    // khu kiểm tra
    c.fillStyle = 'rgba(250,204,21,.25)'; c.fillRect(1340, 590, 200, 110); c.strokeStyle = '#ca8a04'; c.lineWidth = 4; c.setLineDash([12, 8]); c.strokeRect(1340, 590, 200, 110); c.setLineDash([]);
    text(c, 'KHU KIỂM TRA', 1440, 604, 15, '#854d0e', 'center', 900);
    this.bg = cv;
  }
  dockPos(i) { const n = this.docks.length; const x0 = 480, x1 = 1540; const x = n <= 1 ? (x0 + x1) / 2 : x0 + i * (x1 - x0) / (n - 1); return { x, y: 430 }; }
  draw(c, t, now, dt) {
    if (!this.bg) this.buildBg();
    c.drawImage(this.bg, 0, 0, W, H);
    this.drawLights(c, t);
    this.drawDocks(c, t, now, dt);
    this.drawChute(c, t);
    this.drawBelt(c, t, dt, now);
    this.drawSecret(c, t, now);
    this.drawFloorLife(c, t, now, dt);
    drawDispatcher(c, 250, 760, this.mode === 'phone' ? 0.95 : 1.02, t, { mood: this.bot.mood, talk: now < this.bot.talkUntil, jump: this.bot.jump, dance: this.bot.dance, wave: now < this.bot.wave, point: this.phase === 'brief' ? 1 : 0 });
    this.drawStations(c, t, now);
    this.drawFlyers(c, now, t);
    this.drawSmoke(c, dt); this.drawParts(c, dt);
  }
  drawLights(c, t) {
    for (let i = 0; i < 5; i++) { const x = 180 + i * 310; c.strokeStyle = '#475569'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, 18); c.lineTo(x, 70); c.stroke();
      c.fillStyle = '#334155'; c.beginPath(); c.moveTo(x - 30, 90); c.lineTo(x - 16, 70); c.lineTo(x + 16, 70); c.lineTo(x + 30, 90); c.fill();
      c.fillStyle = this.finalAt ? (Math.sin(t * 10 + i) > 0 ? 'rgba(248,113,113,.25)' : 'rgba(254,240,138,.12)') : 'rgba(254,240,138,.12)'; c.beginPath(); c.moveTo(x - 30, 90); c.lineTo(x - 140, 440); c.lineTo(x + 140, 440); c.lineTo(x + 30, 90); c.fill(); }
  }
  drawDocks(c, t, now, dt) {
    const n = this.docks.length;
    for (let i = 0; i < n; i++) {
      const { x, y } = this.dockPos(i); const col = DOCK_COLORS[i % 6]; const w = Math.min(190, 1000 / n);
      // cửa cuốn
      c.fillStyle = '#334155'; c.fillRect(x - w / 2, y - 150, w, 150); c.fillStyle = '#1e293b'; c.fillRect(x - w / 2 + 8, y - 142, w - 16, 142);
      c.fillStyle = col; c.fillRect(x - w / 2, y - 178, w, 30);
      // biển tên cổng
      c.fillStyle = '#fff'; rr(c, x - w / 2 + 4, y - 212, w - 8, 36, 10); c.fill(); c.strokeStyle = col; c.lineWidth = 4; c.stroke();
      text(c, this.docks[i], x, y - 194, 19, '#0f172a', 'center', 900, w - 18);
      // xe tải lùi vào cửa (nhìn từ đuôi xe)
      const g = this.giant.i === i ? ease(Math.min(1, (now - this.giant.at) / 900)) * (now - this.giant.at < 9000 ? 1 : Math.max(0, 1 - (now - this.giant.at - 9000) / 900)) : 0;
      if (this.giant.i === i && now - this.giant.at > 9900) this.giant.i = -1;
      const conv = this.convoy && this.convoy.stage !== 'city' ? Math.max(0, (now - this.convoy.at - 1500 - i * 220) / 2500) : 0;
      const s = (Math.min(1.05, w / 170) * 0.78) * (1 + g * 0.75 + Math.sin(now / 90) * g * 0.02);
      c.save(); c.translate(x, y + 40 + conv * conv * 500); c.scale(s, s);
      // đuôi thùng xe
      c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(0, 4, 90, 14, 0, 0, TAU); c.fill();
      c.fillStyle = '#e2e8f0'; rr(c, -80, -150, 160, 140, 8); c.fill(); c.fillStyle = col; c.fillRect(-80, -150, 160, 16);
      c.fillStyle = '#475569'; c.fillRect(-72, -130, 144, 106);
      const load = Math.min(9, this.dockLoad[i] || 0); for (let j = 0; j < load; j++) drawParcel(c, -48 + (j % 3) * 46, -40 - Math.floor(j / 3) * 30, 0.75, j, PARCEL_COLORS[(j + i) % 10]);
      c.fillStyle = '#111827'; c.fillRect(-84, -16, 168, 10);
      [-58, 58].forEach(wx => { c.fillStyle = '#111827'; rr(c, wx - 16, -10, 32, 24, 6); c.fill(); });
      c.fillStyle = Math.sin(t * 6 + i) > 0 || conv ? '#ef4444' : '#7f1d1d'; c.fillRect(-78, -30, 14, 10); c.fillRect(64, -30, 14, 10);
      if (g > 0.4) text(c, 'XE KHỔNG LỒ', 0, -166, 18, '#b91c1c', 'center', 900);
      c.restore();
      if (conv > 0 && conv < 1.4 && Math.random() < 0.3) this.puff(x + 50, y + 30 + conv * conv * 500, '#94a3b8', 1);
    }
  }
  drawChute(c, t) {
    // thang nâng + máng trượt nạp hàng
    c.fillStyle = '#64748b'; c.fillRect(50, 160, 18, 420); c.fillRect(150, 160, 18, 420);
    for (let y = 180; y < 580; y += 40) { c.strokeStyle = '#94a3b8'; c.lineWidth = 3; c.beginPath(); c.moveTo(68, y); c.lineTo(150, y + 40); c.stroke(); }
    const ly = 520 - ((t * 60) % 340); c.fillStyle = '#f59e0b'; c.fillRect(64, ly, 90, 12); drawParcel(c, 108, ly - 18, 0.8, 0, PARCEL_COLORS[3]);
    c.fillStyle = '#cbd5e1'; c.beginPath(); c.moveTo(120, 270); c.lineTo(250, 470); c.lineTo(290, 470); c.lineTo(170, 270); c.closePath(); c.fill(); c.strokeStyle = '#64748b'; c.lineWidth = 4; c.stroke();
    c.fillStyle = '#ef4444'; rr(c, 90, 230, 110, 46, 10); c.fill(); text(c, 'NHẬN HÀNG', 145, 253, 15, '#fff', 'center', 900);
  }
  drawBelt(c, t, dt, now) {
    const y = 540, x0 = 230, x1 = 1300; const dir = this.belt.dir; this.belt.off += dt * 70 * this.belt.speed * dir;
    // chân đỡ
    c.fillStyle = '#475569'; for (let x = x0 + 30; x < x1; x += 150) c.fillRect(x, y + 20, 12, 70);
    // mặt băng (2.5D)
    c.fillStyle = '#1f2937'; c.beginPath(); c.moveTo(x0, y - 22); c.lineTo(x1, y - 22); c.lineTo(x1 + 20, y + 10); c.lineTo(x0 - 20, y + 10); c.closePath(); c.fill();
    c.fillStyle = '#475569'; c.fillRect(x0 - 20, y + 10, x1 - x0 + 40, 14);
    c.strokeStyle = '#4b5563'; c.lineWidth = 3; for (let x = x0 + ((this.belt.off % 30) + 30) % 30; x < x1; x += 30) { c.beginPath(); c.moveTo(x, y - 20); c.lineTo(x - 4, y + 9); c.stroke(); }
    // mũi tên hướng chạy
    const rev = now - this.belt.reverseAt < 1500 && !audioSettings.calm ? (Math.sin(now / 80) > 0 ? 1 : 0.3) : 1;
    c.fillStyle = `rgba(250,204,21,${0.85 * rev})`; for (let x = x0 + 60; x < x1 - 40; x += 160) { c.beginPath(); c.moveTo(x + 18 * dir, y + 17); c.lineTo(x - 10 * dir, y + 11); c.lineTo(x - 10 * dir, y + 23); c.fill(); }
    // con lăn hai đầu
    [x0 - 10, x1 + 10].forEach(xx => { c.fillStyle = '#9ca3af'; c.beginPath(); c.arc(xx, y - 6, 16, 0, TAU); c.fill(); c.strokeStyle = '#4b5563'; c.lineWidth = 3; c.beginPath(); c.moveTo(xx, y - 6); c.lineTo(xx + Math.cos(this.belt.off / 16) * 14, y - 6 + Math.sin(this.belt.off / 16) * 14); c.stroke(); });
    // cổng quét mã
    const sx = 760; c.fillStyle = '#0ea5e9'; c.fillRect(sx - 70, y - 140, 16, 150); c.fillRect(sx + 54, y - 140, 16, 150); rr(c, sx - 76, y - 160, 152, 30, 10); c.fill();
    text(c, 'MÁY QUÉT', sx, y - 145, 15, '#fff', 'center', 900);
    const sy = y - 120 + ((Math.sin(t * 3) + 1) / 2) * 100; c.strokeStyle = 'rgba(239,68,68,.9)'; c.lineWidth = 3; c.shadowColor = '#ef4444'; c.shadowBlur = 10; c.beginPath(); c.moveTo(sx - 54, sy); c.lineTo(sx + 54, sy); c.stroke(); c.shadowBlur = 0;
    // kiện hàng chạy trên băng
    this.spawnT -= dt * (this.phase === 'sort' ? (this.roundKey === 'rush' ? 1.8 : 1.1) : 0.45);
    if (this.spawnT <= 0) { this.spawnT = 1; this.dropParcel(); }
    for (const it of this.items) {
      if (it.state === 'chute') { it.k += dt * 1.4; it.x = lerp(150, 260, ease(it.k)); it.y = lerp(280, 520, it.k); it.rot = 0.5 * (1 - it.k); if (it.k >= 1) { it.state = 'belt'; it.y = 520; it.rot = 0; } }
      else if (it.state === 'belt') { it.x += dt * 70 * this.belt.speed * dir; it.y = 520; if (!it.target && Math.random() < dt * 0.5 && it.x > 480 && it.x < 1280) { it.target = Math.floor(Math.random() * this.docks.length); }
        if (it.target != null) { const d = this.dockPos(it.target); if (Math.abs(it.x - d.x) < 20) { it.state = 'push'; it.k = 0; it.sx = it.x; it.sy = it.y; it.tx = d.x; it.ty = d.y - 40; } }
        if (it.x > x1 + 20 || it.x < x0 - 30) it.dead = true; }
      else if (it.state === 'push') { it.k += dt * 1.8; it.x = lerp(it.sx, it.tx, it.k); it.y = lerp(it.sy, it.ty, it.k) - Math.sin(it.k * Math.PI) * 60; it.s *= 1 - dt * 0.4; if (it.k >= 1) { it.dead = true; if (this.phase === 'sort') this.dockLoad[it.target] = (this.dockLoad[it.target] || 0) + 0.2; } }
      else if (it.state === 'fall') { it.vy += dt * 900; it.y += it.vy * dt; it.rot += dt * 4; if (it.y > 520 && it.x > x0 && it.x < x1 && it.vy > 0) { it.state = 'belt'; it.y = 520; it.rot = 0; } else if (it.y > 700) { it.dead = true; this.burst(it.x, 700, '#d4a373', 5); } }
      drawParcel(c, it.x, it.y, it.s, it.kind, it.col, it.rot);
    }
    this.items = this.items.filter(i => !i.dead);
    // cần gạt chuyển hướng (tay đẩy) trước mỗi cổng
    for (let i = 0; i < this.docks.length; i++) { const d = this.dockPos(i); const push = this.items.some(it => it.state === 'push' && it.target === i && it.k < 0.3); c.fillStyle = DOCK_COLORS[i % 6]; c.save(); c.translate(d.x, y + 18); c.rotate(push ? -0.6 : 0); c.fillRect(-4, -36, 8, 36); c.restore(); }
  }
  drawSecret(c, t, now) {
    if (!this.secretAt) return; const k = (now - this.secretAt) / 5200; if (k > 1) { this.secretAt = 0; return; }
    const y = lerp(-60, 420, ease(Math.min(1, k * 1.8))) - (k > 0.8 ? (k - 0.8) * 2000 : 0);
    c.strokeStyle = '#475569'; c.lineWidth = 4; c.beginPath(); c.moveTo(800, 0); c.lineTo(800, y - 40); c.stroke();
    c.fillStyle = '#64748b'; c.fillRect(780, y - 48, 40, 12);
    c.fillStyle = 'rgba(253,224,71,.3)'; c.beginPath(); c.arc(800, y, 70 + Math.sin(t * 6) * 8, 0, TAU); c.fill();
    drawParcel(c, 800, y, 1.6, 0, '#facc15', Math.sin(t * 3) * 0.1, { golden: true, t });
    text(c, 'KIỆN HÀNG BÍ MẬT', 800, y + 60, 22, '#a16207', 'center', 900);
    if (Math.random() < 0.3) this.burst(800 + (Math.random() - 0.5) * 80, y, '#fde047', 2);
  }
  drawFloorLife(c, t, now, dt) {
    // xe nâng chạy qua lại phía trước băng chuyền
    const f = this.fork;
    if (f.tip > 0) { f.tip = Math.min(1, f.tip + dt * 3); if (f.tip >= 1) { f.tip = -1; f.tipAt = now; } }
    if (f.tip < 0 && now - f.tipAt > 2200) f.tip = 0;
    if (f.tip === 0) { f.x += f.dir * dt * 90; if (f.x > 1260) f.dir = -1; if (f.x < 440) f.dir = 1; }
    f.lift = (Math.sin(t * 0.8) + 1) / 2;
    drawForklift(c, f.x, 655, 0.9, t, { flip: f.dir < 0, tip: f.tip > 0 ? f.tip * 0.3 : f.tip < 0 ? 0.3 : 0, lift: f.lift, cargo: f.tip === 0 });
    // thùng đổ tung toé
    for (const p of this.spill) { if (p.y < p.ground) { p.vy += dt * 30; p.x += p.vx; p.y += p.vy; p.rot += p.vr; } else { p.y = p.ground; p.vx *= 0.9; if (Math.abs(p.vy) > 3) { p.vy = -p.vy * 0.35; p.y -= 1; } else p.vy = 0; } const age = now - p.at; c.globalAlpha = age > 6000 ? Math.max(0, 1 - (age - 6000) / 800) : 1; drawParcel(c, p.x, p.y, 0.9, p.kind, p.col, p.rot); c.globalAlpha = 1; }
    this.spill = this.spill.filter(p => now - p.at < 6800);
    // nhân viên giao hàng bê kiện đi lại
    for (const w of this.workers) {
      if (w.fall > 0) { w.fall = Math.min(1, w.fall + dt * 4); if (now > w.fallUntil) w.fall = 0; }
      else { w.x += w.dir * dt * (this.phase === 'sort' ? 70 : 40); if (w.x > 1300) { w.dir = -1; w.carry = (w.carry + 1) % 6; } if (w.x < 360) { w.dir = 1; w.carry = (w.carry + 2) % 6; } }
      drawWorker(c, w.x, w.y, 1.05, t + w.x * 0.01, w.col, { walk: w.fall === 0, flip: w.dir < 0, carry: w.carry, fall: w.fall });
    }
  }
  drawStations(c, t, now) {
    const n = this.roster.length; if (!n) { if (this.mode !== 'phone') { c.fillStyle = 'rgba(15,23,42,.65)'; rr(c, 560, 790, 860, 60, 30); c.fill(); text(c, this.phase === 'lobby' ? 'Quét mã QR để nhận bàn phân loại của em!' : 'Bàn phân loại của học sinh', 990, 820, 24, '#fff', 'center', 800); } return; }
    const per = Math.min(n, 30); const sz = clamp(1080 / per - 6, 26, 64);
    // bàn dài
    c.fillStyle = '#92400e'; c.fillRect(430, 790, 1160, 12 + (n > 30 ? 62 : 0)); c.fillStyle = '#b45309'; c.fillRect(430, 784, 1160, 8);
    this.roster.forEach((r, i) => {
      const p = this.stationPos(i, n); const pulse = this.stationPulse.get(r.id); const pk = pulse ? Math.max(0, 1 - (now - pulse.at) / 700) : 0;
      const yy = p.y - 6 - pk * 14;
      if (pk > 0) { c.fillStyle = pulse.ok ? `rgba(74,222,128,${pk * 0.6})` : `rgba(248,113,113,${pk * 0.6})`; c.beginPath(); c.arc(p.x, yy - sz / 2, sz * 0.75, 0, TAU); c.fill(); }
      const img = avatarImage(r.avatar, COLORS[r.color ?? 0], r.items || []);
      c.globalAlpha = r.connected === false ? 0.4 : 1;
      if (img.complete && img.naturalWidth) c.drawImage(img, p.x - sz / 2, yy - sz, sz, sz * 1.04);
      c.globalAlpha = 1;
      if (sz >= 40) text(c, String(r.name || '').slice(0, 10), p.x, p.y + 12, 12, '#fff', 'center', 800);
    });
  }
  drawFlyers(c, now, t) {
    for (const f of this.flyers) {
      const k = (now - f.at) / f.dur; if (k >= 1) { f.dead = true; if (f.dock >= 0) { this.dockLoad[f.dock] = (this.dockLoad[f.dock] || 0) + 1; const d = this.dockPos(f.dock); this.burst(d.x, d.y - 60, DOCK_COLORS[f.dock % 6], 6); } continue; }
      const x = lerp(f.x0, f.x1, ease(k)), y = lerp(f.y0, f.y1, ease(k)) - Math.sin(k * Math.PI) * (f.wrong ? 90 : 200);
      drawParcel(c, x, y, 0.8 - k * 0.2, f.kind, f.col, k * 6, { golden: f.golden, t, mark: k > 0.5 ? (f.wrong ? 'bad' : 'ok') : null });
    }
    this.flyers = this.flyers.filter(f => !f.dead).slice(-60);
  }
  // ---------- đoàn xe qua thành phố (nhìn từ trên cao) ----------
  drawCity(c, t, now, dt, cw, ch) {
    const cv = this.convoy; const el = (now - cv.cityAt) / 1000; const travel = 30; const spacing = 170;
    const lead = Math.min(routeLen, (el / travel) * routeLen); const fin = lead >= routeLen - 1;
    if (fin && !cv.finAt) { cv.finAt = now; this.banner_('GIAO HÀNG THÀNH CÔNG!', '#4ade80', 4000, cv.title); sfx.victory(); setTimeout(() => sfx.applause(3), 500); this.confetti(160, false); }
    const P0 = routeAt(lead - spacing * (cv.list.length - 1) / 2); const z = (this.mode === 'phone' ? 0.6 : 0.95) * Math.max(cw / W, ch / H);
    if (!cv.cam) cv.cam = { x: P0.x, y: P0.y };
    cv.cam.x = lerp(cv.cam.x, P0.x + 120, 1 - Math.pow(0.1, dt)); cv.cam.y = lerp(cv.cam.y, P0.y, 1 - Math.pow(0.1, dt));
    const dusk = clamp(el / travel, 0, 1);
    c.fillStyle = '#86efac'; c.fillRect(0, 0, cw, ch);
    c.setTransform(z, 0, 0, z, cw / 2 - cv.cam.x * z, ch / 2 - cv.cam.y * z);
    const vx0 = cv.cam.x - cw / 2 / z - 100, vx1 = cv.cam.x + cw / 2 / z + 100, vy0 = cv.cam.y - ch / 2 / z - 100, vy1 = cv.cam.y + ch / 2 / z + 100;
    // đường (lưới)
    c.fillStyle = '#475569';
    for (let gx = -400; gx < 6400; gx += 400) if (gx > vx0 - 60 && gx < vx1) c.fillRect(gx - 30, vy0, 60, vy1 - vy0);
    for (let gy = -100; gy < 1900; gy += 400) if (gy + 40 > vy0 && gy - 40 < vy1) c.fillRect(vx0, gy - 30, vx1 - vx0, 60);
    // vạch giữa đường theo lộ trình
    c.strokeStyle = '#fde047'; c.lineWidth = 4; c.setLineDash([24, 20]); c.beginPath(); ROUTE.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); c.setLineDash([]);
    // khối nhà, công viên, hồ
    for (const b of CITY) {
      if (b.x > vx1 || b.x + b.w < vx0 || b.y > vy1 || b.y + b.h < vy0) continue;
      c.fillStyle = b.kind === 'houses' ? '#e5e7eb' : '#4ade80'; rr(c, b.x, b.y, b.w, b.h, 18); c.fill();
      if (b.kind === 'park') { for (let i = 0; i < 9; i++) { const tx = b.x + 40 + hr(i, b.seed * 9) * 260, ty = b.y + 40 + hr(i + 3, b.seed * 7) * 260; c.fillStyle = '#15803d'; c.beginPath(); c.arc(tx, ty, 26, 0, TAU); c.fill(); c.fillStyle = '#22c55e'; c.beginPath(); c.arc(tx - 6, ty - 6, 16, 0, TAU); c.fill(); } }
      else if (b.kind === 'pond') { c.fillStyle = '#38bdf8'; c.beginPath(); c.ellipse(b.x + 170, b.y + 170, 130, 90, 0.3, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.ellipse(b.x + 140 + Math.sin(t) * 10, b.y + 150, 30, 6, 0, 0, TAU); c.fill(); }
      else for (const h of b.houses) {
        c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(h.x + 10, h.y + 10, h.w, h.h);
        c.fillStyle = h.roof; c.fillRect(h.x, h.y, h.w, h.h); c.fillStyle = shade(h.roof, 0.2); c.fillRect(h.x, h.y, h.w, h.h / 2);
        c.strokeStyle = shade(h.roof, -0.3); c.lineWidth = 3; c.beginPath(); c.moveTo(h.x, h.y + h.h / 2); c.lineTo(h.x + h.w, h.y + h.h / 2); c.stroke();
        if (h.tall) { c.fillStyle = '#fef9c3'; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) c.fillRect(h.x + 14 + i * 34, h.y + h.h / 2 + 10 + j * 22, 18, 12); }
        // người dân vẫy tay ở mép nhà gần đường
        const px = h.x + h.w / 2, py = h.y + h.h + 12; const wave = Math.sin(t * 8 + h.x) * 4; c.fillStyle = h.roof; c.beginPath(); c.arc(px, py, 7, 0, TAU); c.fill(); c.fillStyle = '#f6c7a1'; c.beginPath(); c.arc(px, py - 2, 4.5, 0, TAU); c.fill(); c.strokeStyle = '#f6c7a1'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(px + 5, py); c.lineTo(px + 10, py - 8 + wave); c.stroke();
      }
    }
    // đèn đường + đèn giao thông dọc lộ trình
    for (let d = 100; d < routeLen; d += 260) { const p = routeAt(d); if (p.x < vx0 || p.x > vx1 || p.y < vy0 || p.y > vy1) continue; const nx = -Math.sin(p.a) * 46, ny = Math.cos(p.a) * 46; c.fillStyle = `rgba(254,240,138,${0.2 + dusk * 0.4})`; c.beginPath(); c.arc(p.x + nx, p.y + ny, 26, 0, TAU); c.arc(p.x - nx, p.y - ny, 26, 0, TAU); c.fill(); c.fillStyle = '#fde047'; c.beginPath(); c.arc(p.x + nx, p.y + ny, 6, 0, TAU); c.arc(p.x - nx, p.y - ny, 6, 0, TAU); c.fill(); }
    for (let i = 1; i < ROUTE.length - 1; i++) { const [x, y] = ROUTE[i]; c.fillStyle = '#1f2937'; rr(c, x + 40, y - 70, 22, 50, 6); c.fill(); const green = lead > (i * routeLen / ROUTE.length) - 500; c.fillStyle = green ? '#374151' : '#ef4444'; c.beginPath(); c.arc(x + 51, y - 58, 7, 0, TAU); c.fill(); c.fillStyle = green ? '#22c55e' : '#374151'; c.beginPath(); c.arc(x + 51, y - 34, 7, 0, TAU); c.fill(); }
    // đích đến: quảng trường có cổng chào
    const [ex, ey] = ROUTE[ROUTE.length - 1]; c.fillStyle = '#fde68a'; c.beginPath(); c.arc(ex, ey, 200, 0, TAU); c.fill(); c.strokeStyle = '#f59e0b'; c.lineWidth = 10; c.stroke();
    c.fillStyle = '#ef4444'; c.fillRect(ex - 230, ey - 16, 30, 32); c.fillRect(ex - 230, ey - 140, 30, 32); text(c, 'KHO NHẬN HÀNG CỦA THÀNH PHỐ', ex, ey - 230, 34, '#7c2d12', 'center', 900);
    // đoàn xe
    cv.list.forEach((tr, i) => { const d = lead - i * spacing; if (d < -50) return; const p = routeAt(Math.max(0, d)); drawTruckTop(c, p.x, p.y, p.a, 1.15, tr.col, String(tr.label).slice(0, 26), tr.n, t + i); if (Math.random() < 0.2 && d < routeLen - 1) this.puff(p.x - Math.cos(p.a) * 70, p.y - Math.sin(p.a) * 70, '#cbd5e1', 1); });
    this.drawSmoke(c, dt);
    // pháo hoa ở đích
    if (cv.finAt && Math.random() < 0.12) this.burst(ex + (Math.random() - 0.5) * 500, ey - 100 - Math.random() * 300, ['#f472b6', '#facc15', '#38bdf8', '#4ade80'][Math.floor(Math.random() * 4)], 26);
    this.drawParts(c, dt, true);
    c.setTransform(1, 0, 0, 1, 0, 0);
    // trời chạng vạng dần + đèn thành phố
    c.fillStyle = `rgba(30,27,75,${dusk * 0.28})`; c.fillRect(0, 0, cw, ch);
    if (now - cv.cityAt < 700) { c.fillStyle = `rgba(15,23,42,${1 - (now - cv.cityAt) / 700})`; c.fillRect(0, 0, cw, ch); }
    const u = Math.min(cw / 1600, ch / 900) * (this.mode === 'phone' ? 1.6 : 1);
    c.save(); c.scale(u, u); const bw = cw / u; const by0 = this.mode === 'phone' ? 175 : 92; c.fillStyle = 'rgba(15,23,42,.8)'; rr(c, bw / 2 - 330, by0, 660, 64, 32); c.fill(); text(c, fin ? 'ĐÃ ĐẾN KHO THÀNH PHỐ!' : `ĐOÀN XE GIAO HÀNG · ${cv.delivered} kiện đúng · ${cv.rate}%`, bw / 2, by0 + 32, 28, '#fde047', 'center', 900, 620); c.restore();
    this.drawBannerScreen(c, now, cw, ch);
  }
  drawSmoke(c, dt) {
    this.smoke = this.smoke.filter(p => p.life > 0).slice(-120);
    for (const p of this.smoke) { p.x += p.vx * dt * 60; p.y += p.vy * dt * 60; p.r += dt * 14; p.life -= dt * 0.6; c.fillStyle = rgba(p.col.startsWith('#') ? p.col : '#cbd5e1', Math.max(0, p.life) * 0.4); c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill(); }
  }
  drawParts(c, dt, world = false) {
    const list = this.parts.filter(p => !p.screen);
    for (const p of list) {
      p.x += p.vx * dt * 60; p.y += p.vy * dt * 60; if (p.conf) { p.rot += dt * 5; p.vx += Math.sin(p.rot) * 0.05; } else p.vy += 0.25 * dt * 60; p.life -= dt * (p.conf ? 0.3 : 1.1);
      c.save(); c.translate(p.x, p.y); c.globalAlpha = clamp(p.life, 0, 1); c.fillStyle = p.col;
      if (p.conf) { c.rotate(p.rot); c.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); } else if (p.star) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2; const r = i % 2 ? p.r * 0.45 : p.r * 1.4; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); } else { c.beginPath(); c.arc(0, 0, p.r, 0, TAU); c.fill(); }
      c.restore();
    }
    this.parts = this.parts.filter(p => p.life > 0 && p.y < (world ? 4000 : 1100)).slice(-500);
  }
  // pháo giấy theo toạ độ màn hình (dùng khi đang ở cảnh thành phố)
  drawScreenParts(c, dt, cw, ch) {
    const u = cw / 1600;
    for (const p of this.parts) { if (!p.screen) continue; p.x += p.vx * dt * 60; p.y += p.vy * dt * 60; p.rot += dt * 5; p.life -= dt * 0.3; c.save(); c.translate(p.x * u, p.y * u); c.rotate(p.rot); c.globalAlpha = clamp(p.life, 0, 1); c.fillStyle = p.col; c.fillRect(-p.r * u, -p.r * u / 2, p.r * 2 * u, p.r * u); c.restore(); }
  }
  // bong bóng lời thoại của robot điều phối
  drawSay(c, now, cw, ch, sc) {
    if (!this.say_ || now > this.say_.until) return; const s = this.say_.text;
    const u = Math.max(0.55, Math.min(1.6, Math.min(cw / 1600, ch / 900) * 1.25)); const fs = 25 * u, lh = 33 * u, pad = 20 * u;
    c.font = `800 ${fs}px "Baloo 2", system-ui, sans-serif`; const maxW = Math.min(440 * u, cw * (1 - this.panel) - 60);
    const words = s.split(' '); const lines = []; let cur = '';
    for (const w of words) { const tt = cur ? cur + ' ' + w : w; if (c.measureText(tt).width > maxW && cur) { lines.push(cur); cur = w; } else cur = tt; } if (cur) lines.push(cur);
    const show = lines.slice(0, this.mode === 'phone' ? 2 : 4); const bw = Math.max(...show.map(l => c.measureText(l).width)) + pad * 2; const bh = show.length * lh + pad * 1.2;
    const hx = cw / 2 + (290 - this.cam.x) * sc, hy = ch / 2 + (520 - this.cam.y) * sc;
    const right = cw * (1 - this.panel) - 16; const top = this.mode === 'phone' ? 6 : Math.max(84, ch * 0.1);
    const x = Math.max(16, Math.min(right - bw, hx + 30 * u)); const y = Math.max(top, Math.min(ch - bh - (this.mode === 'phone' ? 6 : 90), hy - bh - 40 * u));
    c.save(); c.shadowColor = 'rgba(0,0,0,.3)'; c.shadowBlur = 16; c.fillStyle = 'rgba(255,255,255,.97)'; rr(c, x, y, bw, bh, 20 * u); c.fill(); c.restore();
    const tx = Math.max(x + 24 * u, Math.min(x + bw - 40 * u, hx)); if (hx > -40 && hy < ch + 40) { c.fillStyle = 'rgba(255,255,255,.97)'; c.beginPath(); c.moveTo(tx, y + bh - 2); c.lineTo(Math.max(8, Math.min(cw - 8, hx)) - 4, Math.min(ch - 10, y + bh + 30 * u)); c.lineTo(tx + 30 * u, y + bh - 2); c.fill(); }
    c.fillStyle = '#dc2626'; c.font = `900 ${14 * u}px "Baloo 2", system-ui, sans-serif`; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('ROBOT ĐIỀU PHỐI TEM-TEM', x + pad, y + pad * 0.75);
    show.forEach((l, i) => text(c, l, x + pad, y + pad * 0.6 + lh * 0.55 + i * lh + 8 * u, fs, '#1e293b', 'left', 800));
  }
  drawBannerScreen(c, now, cw, ch) { if (!this.banner) return; const u = Math.min(cw / 1600, ch / 900) * (this.mode === 'phone' ? 1.5 : 1); c.save(); c.scale(u, u); c.translate((cw / u - 1600) / 2, (ch / u - 900) / 2 - 80); this.drawBanner(c, now); c.restore(); }
  drawBanner(c, now) {
    const b = this.banner; if (!b || now > b.until) return; const k = (now - b.at) / 400; const out = (b.until - now) / 300; const s = Math.min(1, ease(k)) * Math.min(1, out);
    c.save(); c.translate(800, 300); c.scale(s, s); c.rotate(-0.025); c.fillStyle = 'rgba(15,23,42,.92)'; rr(c, -580, -54, 1160, b.sub ? 140 : 108, 54); c.fill(); c.strokeStyle = b.color; c.lineWidth = 6; c.stroke();
    text(c, b.text, 0, 0, 46, b.color, 'center', 900, 1080); if (b.sub) text(c, b.sub, 0, 54, 26, '#fff', 'center', 800, 1060); c.restore();
  }
}
