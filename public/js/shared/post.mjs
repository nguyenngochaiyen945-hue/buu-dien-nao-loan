// BƯU ĐIỆN NÁO LOẠN – GIAO HÀNG SIÊU TỐC: dữ liệu và luật dùng chung cho trình duyệt và máy chủ.
// Mỗi câu hỏi của giáo viên trở thành một LÔ HÀNG gồm các KIỆN HÀNG (nội dung kiến thức) và các CỔNG GIAO HÀNG (địa chỉ / nhóm).
// Học sinh kéo thả (hoặc chạm) từng kiện vào đúng cổng. Máy chủ chấm; kiện giao nhầm quay về khu kiểm tra để sửa lại.

// ---------------- Thời gian ----------------
export const DEFAULTS = {
  joinSec: 60, introSec: 15, rounds: 3, briefSec: 5, sortSec: 62, tallySec: 8, convoySec: 40, resultsSec: 20, minutes: 6,
  speed: 'normal', perRound: 0, maxTries: 2,
};
export const MAX_ROUNDS = 5;
export const roundSec = (sort = DEFAULTS.sortSec) => DEFAULTS.briefSec + sort + DEFAULTS.tallySec;
export const estimateSec = (rounds = DEFAULTS.rounds, sort) => DEFAULTS.joinSec + DEFAULTS.introSec + rounds * roundSec(sort) + DEFAULTS.convoySec + DEFAULTS.resultsSec;
export function suggestRounds(minutes = 6, sort) {
  const play = minutes * 60 - DEFAULTS.joinSec - DEFAULTS.introSec - DEFAULTS.convoySec - DEFAULTS.resultsSec;
  return clamp(Math.round(play / roundSec(sort)), 1, MAX_ROUNDS);
}
export const PHASES = {
  lobby: 'Phòng chờ', intro: 'Giới thiệu trung tâm giao hàng', brief: 'Chuẩn bị ca giao hàng', sort: 'Phân loại & giao hàng', tally: 'Kiểm đếm',
  convoy: 'Chuyến xe cuối cùng', results: 'Trao danh hiệu', ended: 'Đã kết thúc',
};
// Tốc độ băng chuyền: số giây một kiện hàng chạy qua cửa quét trước khi vòng lại cuối hàng (không bị trừ điểm)
export const SPEEDS = {
  slow: { name: 'Chậm', sec: 14 },
  normal: { name: 'Vừa', sec: 10 },
  fast: { name: 'Nhanh', sec: 7 },
};
export const ROUNDS = [
  { key: 'warmup', name: 'Khởi động', desc: 'Phân loại các kiện hàng đơn giản.', belt: 1.15 },
  { key: 'rush', name: 'Bưu điện quá tải', desc: 'Nhiều loại kiến thức xuất hiện xen kẽ trên cùng một băng chuyền.', belt: 0.95 },
  { key: 'secret', name: 'Giao hàng bí mật', desc: 'Kiện hàng niêm phong: quét mã để xem hình ảnh, đoạn mã, tình huống.', belt: 1.25 },
];
export const roundInfo = (i) => ROUNDS[Math.min(i, ROUNDS.length - 1)] || ROUNDS[0];
export const beltSec = (speed, round) => Math.round((SPEEDS[speed] || SPEEDS.normal).sec * roundInfo(round - 1).belt * 10) / 10;
// điểm: đúng ngay lần đầu 100%, sửa đúng ở lần 2: 50% (lô chỉ 2 cổng thì sửa lại không có điểm vì chỉ còn một lựa chọn)
export const retryFactor = (gates) => (gates >= 3 ? 0.5 : 0);

// ---------------- Tình huống bất ngờ (chỉ giải trí, không đổi đáp án hay điểm) ----------------
export const EVENTS = {
  spill: { name: 'Robot làm đổ thùng hàng', line: 'Ối! Robot vấp chân, thùng hàng đổ tung tóe! Đừng lo, các kiện của em vẫn an toàn.' },
  giant: { name: 'Xe tải khổng lồ', line: 'Xe tải bỗng phình to thành xe giao hàng khổng lồ!' },
  secret: { name: 'Kiện hàng bí mật', line: 'Một kiện hàng bí mật màu vàng vừa xuất hiện! Quét mã để mở nhé.' },
  reverse: { name: 'Băng chuyền đổi hướng', line: 'Cảnh báo! Băng chuyền đổi hướng chạy ngược lại!' },
  rain: { name: 'Mưa kiện hàng', line: 'Mưa kiện hàng! Hàng từ trên trời rơi xuống băng chuyền!' },
};
export const EVENT_KEYS = Object.keys(EVENTS);
export const FINAL_RUN = { name: 'Chuyến xe cuối cùng', line: 'Chuyến xe cuối cùng sắp xuất phát! Cả trung tâm tăng tốc nào!' };

export const TITLES = {
  king: { name: 'Vua giao hàng', desc: 'Giao đúng nhiều kiện hàng nhất' },
  sorter: { name: 'Chuyên gia phân loại', desc: 'Phân loại đúng ngay lần đầu nhiều nhất' },
  precise: { name: 'Bậc thầy chính xác', desc: 'Tỉ lệ giao đúng cao nhất' },
  star: { name: 'Nhân viên xuất sắc', desc: 'Sửa lại đúng nhiều kiện giao nhầm nhất' },
};
export function classTitle(rate) {
  if (rate >= 0.85) return 'Trung tâm giao hàng năm sao';
  if (rate >= 0.65) return 'Đội giao hàng siêu tốc';
  if (rate >= 0.4) return 'Bưu điện đang lên hạng';
  return 'Nhân viên tập sự nhiệt huyết';
}
export const MC_LINES = {
  intro: 'Xin chào các nhân viên giao hàng! Đọc nhãn kiện hàng, kéo vào đúng cổng, xe tải sẽ chở đi. Giao nhầm thì hàng quay về khu kiểm tra để sửa lại. Bắt đầu thôi!',
  brief: ['Ca giao hàng mới bắt đầu! Đọc kỹ nhãn nhé!', 'Hàng về rồi! Mỗi kiện một địa chỉ!', 'Kiện hàng bí mật đến rồi! Quét mã trước khi phân loại!'],
  sort: ['Băng chuyền chạy!', 'Chính xác quan trọng hơn nhanh!', 'Đọc nhãn, chọn cổng, giao hàng!'],
  good: ['Giao chuẩn địa chỉ!', 'Xe tải đã nhận hàng!', 'Tuyệt vời, đúng cổng!', 'Nhân viên mẫu mực!'],
  bad: ['Ối, nhầm địa chỉ rồi! Hàng về khu kiểm tra.', 'Sai cổng! Đọc lại nhãn nhé.', 'Hàng bị trả về! Thử lại nào.'],
  tally: 'Kiểm đếm cuối ca! Xem lại các kiện giao nhầm nhé.',
  convoy: 'Tất cả xe tải chở hàng giao đúng chuẩn bị xuất phát! Đoàn xe lên đường!',
};

// ---------------- Nhân vật giao hàng ----------------
export const AVATARS = {
  toc: { name: 'Tí Tốc', role: 'Shipper xe máy', color: '#ef4444', hat: 'helmet' },
  na: { name: 'Bé Na', role: 'Bưu tá', color: '#22c55e', hat: 'cap' },
  bon: { name: 'Bon', role: 'Thủ kho', color: '#f59e0b', hat: 'hard' },
  mi: { name: 'Mi', role: 'Lái xe tải', color: '#3b82f6', hat: 'cap' },
  kiki: { name: 'Kiki', role: 'Điều phối viên', color: '#a855f7', hat: 'headset' },
  bin: { name: 'Bin', role: 'Shipper xe đạp', color: '#06b6d4', hat: 'helmet' },
  ro: { name: 'Rô', role: 'Lái xe nâng', color: '#f97316', hat: 'hard' },
  suong: { name: 'Sương', role: 'Kiểm hàng', color: '#ec4899', hat: 'beret' },
};
export const AVATAR_KEYS = Object.keys(AVATARS);
export const ITEMS = {
  helmet: { name: 'Mũ bảo hộ' }, scanner: { name: 'Máy quét mã' }, badge: { name: 'Thẻ nhân viên' },
  cart: { name: 'Xe đẩy hàng' }, star: { name: 'Huy hiệu ngôi sao' }, key: { name: 'Chìa khóa xe tải vàng' },
};
export const ITEM_ORDER = ['helmet', 'scanner', 'badge', 'cart', 'star', 'key'];
export const ITEM_EVERY = 3; // mỗi 3 kiện giao đúng nhận một trang bị

// ---------------- Dạng nhiệm vụ ----------------
export const TASKS = {
  dragdrop: { name: 'Phân loại khái niệm', short: 'Phân loại' },
  truefalse: { name: 'Đúng hay sai', short: 'Đúng/Sai' },
  tfgroup: { name: 'Nhiều nhận định đúng/sai', short: 'Đúng/Sai' },
  match: { name: 'Ghép cặp (câu hỏi – đáp án, hình – tên)', short: 'Ghép cặp' },
  order: { name: 'Sắp xếp quy trình', short: 'Thứ tự' },
  fill: { name: 'Hoàn thành nội dung còn thiếu', short: 'Điền khuyết' },
  single: { name: 'Trắc nghiệm – chọn cổng', short: 'Trắc nghiệm' },
  multiple: { name: 'Nhiều đáp án – chọn nhiều cổng', short: 'Nhiều đáp án' },
};
export const TASK_KEYS = Object.keys(TASKS);
export const MAX_GATES = 6;
export const MAX_PARCELS = 10;

function parseBlanks(text) {
  const blanks = [];
  const display = String(text || '').replace(/\[([^\[\]]+)\]/g, (_, inner) => { blanks.push(inner.split('|').map(s => s.trim()).filter(Boolean)); return `{{${blanks.length - 1}}}`; });
  return { display, blanks };
}
const norm = (s) => foldVN(s);

// Lô hàng từ một câu hỏi (dữ liệu đã chuẩn hóa ở máy chủ). Trả về cả đáp án – CHỈ dùng ở máy chủ và trình soạn của giáo viên.
// { kind, head, gates:[{label,image}], parcels:[{text,image,code,ans:[gateIndex]}], multi, ordered }
export function toShipment(q) {
  const d = q.data || {}; const t = q.type;
  const head = d.text || ''; const media = d.media || null;
  const P = (text, ans, extra = {}) => ({ text: String(text || ''), image: extra.image || '', ans });
  switch (t) {
    case 'truefalse':
      return { kind: t, head: '', media: null, gates: [{ label: 'Đúng' }, { label: 'Sai' }], parcels: [{ ...P(head, [d.correct ? 0 : 1]), media }] };
    case 'tfgroup':
      return { kind: t, head, media, gates: [{ label: 'Đúng' }, { label: 'Sai' }], parcels: (d.statements || []).slice(0, MAX_PARCELS).map(s => P(s.text, [s.correct ? 0 : 1])) };
    case 'single': case 'multiple': {
      const opts = (d.options || []).slice(0, MAX_GATES);
      const ans = t === 'multiple' ? (d.correct || []).filter(i => i < opts.length) : [Math.min(d.correct | 0, opts.length - 1)];
      return { kind: t, head: '', media: null, multi: t === 'multiple', gates: opts.map(o => ({ label: o.text || '', image: o.image || '' })), parcels: [{ ...P(head, ans), media }] };
    }
    case 'dragdrop': {
      const cats = (d.categories || []).slice(0, MAX_GATES);
      return { kind: t, head, media, gates: cats.map(c => ({ label: c })), parcels: (d.items || []).filter(it => it.cat < cats.length).slice(0, MAX_PARCELS).map(it => P(it.text, [it.cat], { image: it.image })) };
    }
    case 'match': {
      const pairs = (d.pairs || []).slice(0, MAX_GATES);
      return { kind: t, head, media, gates: pairs.map(p => ({ label: p.right })), parcels: pairs.map((p, i) => P(p.left, [i], { image: p.image })) };
    }
    case 'order': {
      const items = (d.items || []).slice(0, MAX_GATES);
      return { kind: t, head, media, ordered: true, gates: items.map((_, i) => ({ label: `Bước ${i + 1}` })), parcels: items.map((s, i) => P(s, [i])) };
    }
    case 'fill': {
      const { display, blanks } = parseBlanks(d.text);
      const labels = []; const key = new Map();
      const add = (s) => { const k = norm(s); if (!k || key.has(k) || labels.length >= MAX_GATES) return key.get(k); key.set(k, labels.length); labels.push(s); return labels.length - 1; };
      const ansIdx = blanks.slice(0, MAX_PARCELS).map(b => add(b[0]));
      for (const x of (d.distractors || [])) add(x);
      const parcels = blanks.slice(0, MAX_PARCELS).map((b, i) => {
        const shown = display.replace(/\{\{(\d+)\}\}/g, (_, k) => (+k === i ? '【 ? 】' : '…'));
        const ok = labels.map((l, gi) => (b.some(a => norm(a) === norm(l)) ? gi : -1)).filter(gi => gi >= 0);
        return P(shown, ok.length ? ok : [ansIdx[i]]);
      });
      return { kind: t, head: blanks.length > 1 ? 'Chọn từ còn thiếu cho chỗ 【 ? 】' : '', media, gates: labels.map(l => ({ label: l })), parcels };
    }
  }
  return null;
}
// Kiểm tra một lô hàng dùng được trong trò chơi; trả về lý do nếu không
export function shipmentIssue(q) {
  if (!TASKS[q.type]) return 'Dạng câu hỏi chưa dùng được trong Bưu Điện';
  const s = toShipment(q);
  if (!s) return 'Không tạo được lô hàng';
  if (s.gates.length < 2) return 'Cần ít nhất 2 cổng giao hàng';
  if (!s.parcels.length) return 'Chưa có kiện hàng nào';
  if (s.gates.some(g => !String(g.label).trim() && !g.image)) return 'Có cổng chưa đặt tên';
  if (s.parcels.some(p => !p.ans.length)) return 'Có kiện hàng chưa có cổng đúng';
  if (q.type === 'fill' && s.gates.length < 2) return 'Điền khuyết: thêm từ gây nhiễu để có ít nhất 2 cổng';
  return '';
}
export const isGated = (gates, ans) => Array.isArray(ans) && ans.length > 0;
// So khớp lựa chọn của học sinh với đáp án (lô nhiều đáp án: phải chọn đủ và đúng tất cả các cổng)
export function checkDelivery(parcel, chosen, multi) {
  const a = [...new Set(parcel.ans)].sort((x, y) => x - y);
  const c = [...new Set((Array.isArray(chosen) ? chosen : [chosen]).map(Number).filter(Number.isInteger))].sort((x, y) => x - y);
  if (!c.length) return false;
  if (multi) return a.length === c.length && a.every((v, i) => v === c[i]);
  return c.length === 1 && a.includes(c[0]);
}
// độ khó ước lượng để xếp vào vòng (1: dễ … 3: khó / có hình ảnh, đoạn mã, tình huống)
export function difficulty(q) {
  const d = q.data || {}; let s = q.level || 1;
  if (d.media || /```|\$/.test(d.text || '') || (d.items || []).some(it => it.image) || (d.pairs || []).some(p => p.image)) s += 1.2;
  if (q.type === 'multiple' || q.type === 'order' || q.type === 'fill') s += 0.5;
  if (q.type === 'truefalse') s -= 0.5;
  return s;
}
export const hasRich = (q) => { const d = q.data || {}; return !!(d.media || /```/.test(d.text || '') || (d.items || []).some(it => it.image || /```|`/.test(it.text)) || (d.pairs || []).some(p => p.image)); };

// ---------------- Tiện ích ----------------
export function hashSeed(...xs) { let h = 2166136261; for (const x of xs) { const s = String(x); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= 0x9e37; } return h >>> 0; }
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function shuffled(arr, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
export const speakable = (s) => String(s || '').replace(/\$[^$]*\$/g, ' công thức ').replace(/```[\s\S]*?```/g, ' đoạn mã ').replace(/[*_`#>\[\]{}【】]/g, '').replace(/\s+/g, ' ').trim();
export const plain = (s) => String(s || '').replace(/```[\s\S]*?```/g, m => m.replace(/```\w*\n?/g, '').trim()).replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
export function foldVN(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
const BAD_EXACT = ['lồn', 'cặc', 'buồi', 'địt', 'đụ', 'đéo', 'đếch', 'đĩ', 'óc chó', 'mặt lồn', 'con chó', 'thằng chó', 'đồ chó', 'ngu như', 'mẹ mày', 'bố mày', 'chết mẹ', 'vãi lồn', 'cứt'];
const BAD_FOLD = ['dm', 'dmm', 'dcm', 'dkm', 'dmcs', 'vl', 'vcl', 'vkl', 'clgt', 'cmm', 'cmn', 'dit', 'loz', 'lozz', 'fuck', 'fck', 'shit', 'bitch', 'dume', 'duma', 'dmay', 'ditme', 'occho', 'oc cho'];
export function hasBadWords(s) {
  const low = ' ' + String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';
  if (BAD_EXACT.some(w => low.includes(' ' + w + ' '))) return true;
  const f = ' ' + foldVN(s) + ' ';
  return BAD_FOLD.some(w => f.includes(' ' + w + ' '));
}
