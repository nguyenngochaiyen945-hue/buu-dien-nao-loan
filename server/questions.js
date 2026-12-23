// Dạng nhiệm vụ của Bưu Điện Náo Loạn: chuẩn hóa dữ liệu giáo viên gửi lên, mã hóa mã kiện hàng, tạo văn bản đáp án.
// Mỗi câu hỏi được post.mjs chuyển thành một lô hàng (kiện hàng + cổng giao hàng).
'use strict';
const crypto = require('crypto');
const P = require('../public/js/shared/post.mjs');

// Khóa bí mật để mã hóa mã kiện hàng (học sinh không đoán được đáp án từ thứ tự kiện); lưu trong thư mục dữ liệu
function loadSecret() {
  if (process.env.TOKEN_SECRET) return process.env.TOKEN_SECRET;
  const fs = require('fs'); const path = require('path');
  const dir = process.env.DATA_DIR || path.join(__dirname, '..', 'data'); const file = path.join(dir, '.token-secret');
  try { return fs.readFileSync(file, 'utf8').trim(); } catch { }
  const s = crypto.randomBytes(24).toString('hex');
  try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, s, { mode: 0o600 }); } catch { }
  return s;
}
const SECRET = loadSecret();

const TYPES = {
  dragdrop: 'Phân loại khái niệm (kiện hàng → nhóm)',
  truefalse: 'Đúng hoặc sai',
  tfgroup: 'Nhiều nhận định đúng/sai',
  match: 'Ghép cặp (câu hỏi – đáp án, hình – tên)',
  order: 'Sắp xếp quy trình theo thứ tự',
  fill: 'Hoàn thành nội dung còn thiếu',
  single: 'Trắc nghiệm – chọn cổng giao hàng',
  multiple: 'Nhiều đáp án – chọn nhiều cổng',
};
const LEVELS = { 1: 'Nhận biết', 2: 'Thông hiểu', 3: 'Vận dụng' };

const str = (v, max = 5000) => (v == null ? '' : String(v)).slice(0, max);
const clampInt = (v, lo, hi, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const okUrl = (u) => { u = str(u, 1000).trim(); return /^(\/uploads\/|\/mau\/|https?:\/\/)/.test(u) ? u : ''; };

function normMedia(m) {
  if (!m || !m.url) return null;
  const type = ['image', 'audio', 'video'].includes(m.type) ? m.type : 'image';
  const url = okUrl(m.url);
  return url ? { type, url } : null;
}
function parseBlanks(text) {
  const blanks = [];
  const display = String(text || '').replace(/\[([^\[\]]+)\]/g, (_, inner) => { blanks.push(inner.split('|').map(s => s.trim()).filter(Boolean)); return `{{${blanks.length - 1}}}`; });
  return { display, blanks };
}

// Chuẩn hoá dữ liệu câu hỏi do giáo viên gửi lên. Ném lỗi tiếng Việt nếu sai.
function normalizeQuestion(input) {
  const type = input.type;
  if (!TYPES[type]) throw new Error('Dạng nhiệm vụ không hợp lệ');
  const d = input.data || {};
  const out = { type, level: clampInt(input.level, 1, 3, 1), points: clampInt(input.points, 0, 10000, 100), time_limit: clampInt(input.time_limit, 5, 3600, 30) };
  const data = {
    text: str(d.text, 10000),
    media: normMedia(d.media),
    explanation: str(d.explanation, 10000),
    round: clampInt(d.round, 0, 3, 0), // 0 = tự xếp vòng theo độ khó
    shuffle: d.shuffle !== false,
  };
  const needText = !['dragdrop', 'match', 'order', 'tfgroup'].includes(type);
  if (needText && !data.text.trim()) throw new Error(type === 'fill' ? 'Điền khuyết: hãy nhập câu có chỗ trống' : 'Nội dung kiện hàng không được để trống');
  const opts = (arr) => (Array.isArray(arr) ? arr : []).map(o => ({
    text: str(typeof o === 'string' ? o : o && o.text, 500),
    image: typeof o === 'object' && o && o.image ? okUrl(o.image) : '',
  })).filter(o => o.text.trim() || o.image);

  switch (type) {
    case 'single': {
      data.options = opts(d.options);
      if (data.options.length < 2) throw new Error('Cần ít nhất 2 cổng (phương án)');
      if (data.options.length > P.MAX_GATES) throw new Error(`Tối đa ${P.MAX_GATES} cổng giao hàng`);
      data.correct = clampInt(d.correct, 0, data.options.length - 1, 0);
      break;
    }
    case 'multiple': {
      data.options = opts(d.options);
      if (data.options.length < 2) throw new Error('Cần ít nhất 2 cổng (phương án)');
      if (data.options.length > P.MAX_GATES) throw new Error(`Tối đa ${P.MAX_GATES} cổng giao hàng`);
      data.correct = [...new Set((d.correct || []).map(Number).filter(i => i >= 0 && i < data.options.length))].sort();
      if (!data.correct.length) throw new Error('Đánh dấu ít nhất một cổng đúng');
      break;
    }
    case 'truefalse': data.correct = d.correct === true || d.correct === 'true'; break;
    case 'tfgroup': {
      data.statements = (d.statements || []).map(s => ({ text: str(s.text, 1000), correct: !!s.correct })).filter(s => s.text.trim());
      if (data.statements.length < 1) throw new Error('Cần ít nhất 1 nhận định');
      if (data.statements.length > P.MAX_PARCELS) throw new Error(`Tối đa ${P.MAX_PARCELS} nhận định mỗi lô hàng`);
      break;
    }
    case 'fill': {
      const { blanks } = parseBlanks(data.text);
      if (!blanks.length) throw new Error('Điền khuyết: đặt đáp án trong ngoặc vuông, ví dụ: Thủ đô của Việt Nam là [Hà Nội]');
      data.distractors = (Array.isArray(d.distractors) ? d.distractors : String(d.distractors || '').split(/\n|;/)).map(x => str(x, 200).trim()).filter(Boolean).slice(0, 5);
      break;
    }
    case 'match': {
      data.pairs = (d.pairs || []).map(p => ({ left: str(p.left, 500), right: str(p.right, 200), image: okUrl(p.image) })).filter(p => (p.left.trim() || p.image) && p.right.trim());
      if (data.pairs.length < 2) throw new Error('Cần ít nhất 2 cặp');
      if (data.pairs.length > P.MAX_GATES) throw new Error(`Tối đa ${P.MAX_GATES} cặp (mỗi vế phải là một cổng)`);
      if (!data.text.trim()) data.text = 'Ghép mỗi kiện hàng với cổng tương ứng';
      break;
    }
    case 'dragdrop': {
      data.categories = (d.categories || []).map(c => str(c, 120)).filter(c => c.trim());
      if (data.categories.length < 2) throw new Error('Cần ít nhất 2 cổng phân loại');
      if (data.categories.length > P.MAX_GATES) throw new Error(`Tối đa ${P.MAX_GATES} cổng phân loại`);
      data.items = (d.items || []).map(it => ({ text: str(it.text, 500), image: okUrl(it.image), cat: clampInt(it.cat, 0, data.categories.length - 1, 0) })).filter(it => it.text.trim() || it.image);
      if (data.items.length < 2) throw new Error('Cần ít nhất 2 kiện hàng');
      if (data.items.length > P.MAX_PARCELS) throw new Error(`Tối đa ${P.MAX_PARCELS} kiện hàng mỗi lô`);
      if (!data.text.trim()) data.text = 'Phân loại các kiện hàng vào đúng cổng';
      break;
    }
    case 'order': {
      data.items = (d.items || []).map(s => str(typeof s === 'string' ? s : s.text, 500)).filter(s => s.trim());
      if (data.items.length < 2) throw new Error('Cần ít nhất 2 bước');
      if (data.items.length > P.MAX_GATES) throw new Error(`Tối đa ${P.MAX_GATES} bước`);
      if (!data.text.trim()) data.text = 'Sắp xếp các bước theo đúng thứ tự';
      break;
    }
  }
  out.data = data;
  const issue = P.shipmentIssue(out);
  if (issue) throw new Error(issue);
  return out;
}

function tok(qkey, kind, i) {
  return crypto.createHmac('sha256', SECRET).update(`${qkey}|${kind}|${i}`).digest('base64url').slice(0, 10);
}

// Văn bản đáp án (báo cáo, tổng kết)
function answerText(q) {
  const s = P.toShipment(q); if (!s) return '';
  return s.parcels.map(p => `${P.plain(p.text).slice(0, 80) || '(hình ảnh)'} → ${p.ans.map(i => s.gates[i]?.label).join(' + ')}`).join('; ');
}

module.exports = { TYPES, LEVELS, normalizeQuestion, answerText, parseBlanks, tok };
