// Nhân vật giao hàng nguyên bản (vẽ bằng SVG do mã nguồn tạo ra, không dùng biểu tượng cảm xúc) + trang bị, kiện hàng, xe tải nhỏ
import { AVATARS } from './shared/post.mjs';

const shade = (hex, f) => {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = f < 0 ? 0 : 255, p = Math.abs(f);
  r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
};
export { shade };
export const COLORS = ['#ff5fa2', '#3fa9f5', '#ffc83d', '#7ee06a', '#a855f7', '#ff7a3d', '#22d3c5', '#ff4b5c'];
// da, tóc, kiểu tóc, nét mặt riêng cho từng nhân vật
const LOOK = {
  toc: { skin: '#f6c7a1', hair: '#2b1b14', style: 'spike', face: 'grin' },
  na: { skin: '#ffd8b8', hair: '#5b3a1e', style: 'pony', face: 'smile' },
  bon: { skin: '#e7b48c', hair: '#1f1a17', style: 'short', face: 'proud' },
  mi: { skin: '#f3c29b', hair: '#7a4b22', style: 'bob', face: 'wink' },
  kiki: { skin: '#ffe0c4', hair: '#3b2a63', style: 'bun', face: 'smile' },
  bin: { skin: '#d9a07a', hair: '#141414', style: 'curly', face: 'grin' },
  ro: { skin: '#f0bf96', hair: '#8a3b12', style: 'short', face: 'proud' },
  suong: { skin: '#ffe3cc', hair: '#2a1a12', style: 'long', face: 'wink' },
};
function hairBack(st, H) {
  if (st === 'long') return `<path d="M22 52 Q20 92 34 98 L66 98 Q80 92 78 52 Z" fill="${H}"/>`;
  if (st === 'pony') return `<path d="M74 44 Q94 50 86 78 Q82 66 72 60 Z" fill="${H}"/>`;
  if (st === 'bob') return `<path d="M22 50 Q20 80 30 84 L70 84 Q80 80 78 50 Z" fill="${H}"/>`;
  return '';
}
function hairFront(st, H) {
  switch (st) {
    case 'spike': return `<path d="M24 46 L30 30 L36 40 L42 24 L50 38 L57 22 L63 38 L70 28 L74 44 Q50 34 24 46Z" fill="${H}"/>`;
    case 'curly': return `<g fill="${H}">${[26, 34, 42, 50, 58, 66, 74].map((x, i) => `<circle cx="${x}" cy="${38 - (i % 2) * 4}" r="8"/>`).join('')}</g>`;
    case 'bun': return `<circle cx="50" cy="20" r="10" fill="${H}"/><path d="M24 48 Q30 26 50 26 Q70 26 76 48 Q62 38 50 40 Q38 38 24 48Z" fill="${H}"/>`;
    case 'long': case 'bob': return `<path d="M23 50 Q28 26 50 26 Q72 26 77 50 Q66 40 56 42 Q50 34 44 42 Q32 40 23 50Z" fill="${H}"/>`;
    case 'pony': return `<path d="M24 48 Q30 26 50 26 Q72 26 76 46 Q60 36 42 40 Q30 42 24 48Z" fill="${H}"/>`;
    default: return `<path d="M24 46 Q30 28 50 28 Q70 28 76 46 Q64 38 50 38 Q36 38 24 46Z" fill="${H}"/>`;
  }
}
// mũ theo nghề: mũ bảo hiểm shipper, mũ lưỡi trai bưu tá, mũ bảo hộ thủ kho, tai nghe điều phối, mũ nồi kiểm hàng
function hat(kind, C) {
  switch (kind) {
    case 'helmet': return `<path d="M20 44 Q22 16 50 14 Q78 16 80 44 Q50 34 20 44Z" fill="${C}" stroke="${shade(C, -0.3)}" stroke-width="2"/><path d="M30 26 Q50 18 70 26" stroke="#fff" stroke-width="3" fill="none" opacity=".7"/><rect x="44" y="16" width="12" height="7" rx="3" fill="#fff" opacity=".8"/>`;
    case 'cap': return `<path d="M24 40 Q26 20 50 18 Q74 20 76 40 Z" fill="${C}" stroke="${shade(C, -0.3)}" stroke-width="2"/><path d="M60 40 Q84 38 90 44 Q76 46 58 44 Z" fill="${shade(C, -0.25)}"/><rect x="43" y="24" width="14" height="9" rx="2" fill="#fff"/><path d="M45 27 h10 M45 30 h7" stroke="${C}" stroke-width="1.5"/>`;
    case 'hard': return `<path d="M20 42 Q20 18 50 16 Q80 18 80 42 Z" fill="#facc15" stroke="#a16207" stroke-width="2"/><rect x="15" y="40" width="70" height="6" rx="3" fill="#eab308" stroke="#a16207" stroke-width="1.5"/><rect x="46" y="18" width="8" height="24" rx="3" fill="#fde047"/><circle cx="50" cy="31" r="4" fill="${C}"/>`;
    case 'headset': return `<path d="M22 54 Q20 18 50 18 Q80 18 78 54" stroke="#334155" stroke-width="5" fill="none"/><rect x="14" y="48" width="11" height="17" rx="4" fill="${C}" stroke="#334155" stroke-width="2"/><rect x="75" y="48" width="11" height="17" rx="4" fill="${C}" stroke="#334155" stroke-width="2"/><path d="M20 64 Q24 78 40 76" stroke="#334155" stroke-width="2.5" fill="none"/><circle cx="41" cy="76" r="3" fill="#334155"/>`;
    case 'beret': return `<ellipse cx="46" cy="28" rx="30" ry="12" fill="${C}" stroke="${shade(C, -0.3)}" stroke-width="2"/><circle cx="46" cy="16" r="3.5" fill="${shade(C, -0.3)}"/><path d="M64 32 l10 -2 l-2 8 Z" fill="#fde047"/>`;
  }
  return '';
}
const ITEM_SVG = {
  helmet: `<g transform="translate(2 4)"><path d="M2 20 Q2 2 18 2 Q34 2 34 20 Z" fill="#38bdf8" stroke="#0369a1" stroke-width="2"/><rect x="0" y="18" width="36" height="5" rx="2" fill="#0ea5e9"/></g>`,
  scanner: `<g transform="translate(66 64)"><rect x="0" y="0" width="22" height="13" rx="3" fill="#1f2937" stroke="#94a3b8" stroke-width="1.5"/><rect x="3" y="3" width="10" height="7" fill="#ef4444"/><path d="M8 13 l4 14 h6 l-4 -14Z" fill="#334155"/></g>`,
  badge: `<g transform="translate(30 84)"><rect x="0" y="0" width="16" height="12" rx="2" fill="#fff" stroke="#3b82f6" stroke-width="1.5"/><rect x="2" y="2" width="5" height="6" fill="#93c5fd"/><path d="M9 3h5 M9 6h5 M9 9h3" stroke="#3b82f6" stroke-width="1"/></g>`,
  cart: `<g transform="translate(0 74)"><path d="M2 4 h6 l4 14 h14 l3 -10 h-19" stroke="#475569" stroke-width="2.4" fill="none"/><rect x="11" y="2" width="13" height="10" fill="#d4a373" stroke="#92400e" stroke-width="1.2"/><circle cx="13" cy="22" r="2.6" fill="#1f2937"/><circle cx="24" cy="22" r="2.6" fill="#1f2937"/></g>`,
  star: `<g transform="translate(70 4)"><path d="M12 0 l3.6 7.6 8.4 1.2 -6 5.8 1.4 8.4 -7.4 -4 -7.4 4 1.4 -8.4 -6 -5.8 8.4 -1.2Z" fill="#facc15" stroke="#a16207" stroke-width="1.5"/></g>`,
  key: `<g transform="translate(76 80)"><circle cx="6" cy="6" r="5.5" fill="none" stroke="#f59e0b" stroke-width="3"/><path d="M10 10 l10 10 M16 16 l3 -3 M19 19 l3 -3" stroke="#f59e0b" stroke-width="3" stroke-linecap="round"/></g>`,
};
function face(kind) {
  const eyes = kind === 'wink'
    ? `<path d="M34 58 Q39 54 44 58" stroke="#1f1530" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="61" cy="58" rx="4.6" ry="5.4" fill="#1f1530"/><circle cx="62.6" cy="56" r="1.8" fill="#fff"/>`
    : `<ellipse cx="39" cy="58" rx="4.6" ry="5.4" fill="#1f1530"/><ellipse cx="61" cy="58" rx="4.6" ry="5.4" fill="#1f1530"/><circle cx="40.6" cy="56" r="1.8" fill="#fff"/><circle cx="62.6" cy="56" r="1.8" fill="#fff"/>`;
  const mouth = kind === 'grin' ? `<path d="M40 68 Q50 80 60 68 Z" fill="#7f1d1d"/><path d="M42 69 h16" stroke="#fff" stroke-width="2.5"/>`
    : kind === 'proud' ? `<path d="M42 70 Q50 75 58 69" stroke="#7f1d1d" stroke-width="3" fill="none" stroke-linecap="round"/>`
    : `<path d="M43 69 Q50 76 57 69 Q50 72 43 69Z" fill="#7f1d1d" stroke="#7f1d1d" stroke-width="2" stroke-linejoin="round"/>`;
  return eyes + mouth + `<ellipse cx="30" cy="66" rx="5.5" ry="3.5" fill="#fb7185" opacity=".45"/><ellipse cx="70" cy="66" rx="5.5" ry="3.5" fill="#fb7185" opacity=".45"/>`;
}
export function avatarSvg(key, size = 64, color, items = []) {
  const A = AVATARS[key] || AVATARS.toc; const Lk = LOOK[key] || LOOK.toc; const ring = color || '#ffffff';
  const S = Lk.skin, H = Lk.hair, C = A.color;
  const id = 'g' + key + (color || '').replace('#', '');
  // áo đồng phục giao hàng: áo khoác màu riêng, dây đeo túi chéo, logo kiện hàng
  const vest = `<path d="M16 104 Q18 82 38 78 L50 86 L62 78 Q82 82 84 104 Z" fill="${C}" stroke="${shade(C, -0.3)}" stroke-width="1.5"/><path d="M38 78 L50 86 L62 78 L58 76 L50 82 L42 76Z" fill="#fff"/><path d="M30 82 L68 104" stroke="#7c4a1e" stroke-width="5"/><rect x="60" y="88" width="14" height="11" rx="2" fill="#d4a373" stroke="#92400e" stroke-width="1.2"/><path d="M60 92 h14 M67 88 v11" stroke="#92400e" stroke-width="1"/>`;
  const acc = ['cart', 'badge', 'scanner', 'key', 'star'].filter(k => (items || []).includes(k)).map(k => ITEM_SVG[k]).join('');
  return `<svg class="av-svg" width="${size}" height="${size}" viewBox="0 0 100 104" aria-hidden="true"><defs><radialGradient id="${id}" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="${shade(S, 0.25)}"/><stop offset=".7" stop-color="${S}"/><stop offset="1" stop-color="${shade(S, -0.18)}"/></radialGradient></defs>`
    + `<circle cx="50" cy="54" r="48" fill="${ring}" opacity=".22"/>`
    + vest + hairBack(Lk.style, H)
    + `<ellipse cx="21" cy="60" rx="5" ry="7" fill="${S}"/><ellipse cx="79" cy="60" rx="5" ry="7" fill="${S}"/>`
    + `<ellipse cx="50" cy="56" rx="29" ry="28" fill="url(#${id})"/>`
    + hairFront(Lk.style, H) + face(Lk.face) + hat(A.hat, C) + acc + `</svg>`;
}
export function itemSvg(key, size = 36) {
  const body = ITEM_SVG[key] || ''; const box = { helmet: '0 2 40 30', scanner: '62 60 30 34', badge: '26 80 24 20', cart: '0 72 32 30', star: '68 2 28 28', key: '72 76 28 28' }[key] || '0 0 100 104';
  return `<svg width="${size}" height="${size}" viewBox="${box}" aria-hidden="true">${body}</svg>`;
}
const avImgCache = new Map();
export function avatarImage(key, color, items = []) {
  const k = key + '|' + (color || '') + '|' + items.join(','); if (avImgCache.has(k)) return avImgCache.get(k);
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(avatarSvg(key, 128, color, items).replace('class="av-svg" ', 'xmlns="http://www.w3.org/2000/svg" '));
  avImgCache.set(k, img); return img;
}
// khung canvas tự co giãn theo phần tử chứa
export function makeCanvas(el) {
  const cv = document.createElement('canvas'); cv.className = 'fx-canvas'; el.appendChild(cv);
  const ctx = cv.getContext('2d'); const st = { w: 0, h: 0, dpr: 1 };
  const fit = () => { const r = el.getBoundingClientRect(); st.dpr = Math.min(2, window.devicePixelRatio || 1); st.w = Math.max(1, r.width); st.h = Math.max(1, r.height); cv.width = Math.round(st.w * st.dpr); cv.height = Math.round(st.h * st.dpr); cv.style.width = st.w + 'px'; cv.style.height = st.h + 'px'; ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0); };
  new ResizeObserver(fit).observe(el); fit();
  return { cv, ctx, st };
}
