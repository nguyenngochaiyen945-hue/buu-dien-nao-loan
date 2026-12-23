// Trình soạn lô hàng (Bưu Điện Náo Loạn): nội dung, cổng giao hàng, kiện hàng và cổng đúng, giải thích, vòng chơi.
// Hỗ trợ hình ảnh, công thức, đoạn mã; xem trước đúng như máy chủ sẽ chia kiện (POST /api/shipment-preview).
import { $, $$, esc, api, toast, modal, icon, rich, renderMath, mediaHtml, TYPE_NAMES } from './common.js';
import * as P from './shared/post.mjs';

const DEFAULTS = {
  dragdrop: () => ({ categories: ['Thiết bị vào', 'Thiết bị ra'], items: [{ text: '', cat: 0 }, { text: '', cat: 1 }, { text: '', cat: 0 }, { text: '', cat: 1 }] }),
  truefalse: () => ({ correct: true }),
  tfgroup: () => ({ statements: [{ text: '', correct: true }, { text: '', correct: false }, { text: '', correct: true }] }),
  match: () => ({ pairs: [{ left: '', right: '' }, { left: '', right: '' }, { left: '', right: '' }] }),
  order: () => ({ items: ['', '', '', ''] }),
  fill: () => ({ distractors: [] }),
  single: () => ({ options: [{ text: '' }, { text: '' }, { text: '' }, { text: '' }], correct: 0 }),
  multiple: () => ({ options: [{ text: '' }, { text: '' }, { text: '' }, { text: '' }], correct: [0] }),
};
const TEXT_LABEL = {
  dragdrop: 'Yêu cầu của lô hàng (không bắt buộc), ví dụ: Phân loại các thiết bị sau',
  truefalse: 'Nhận định (kiện hàng) – học sinh giao vào cổng Đúng hoặc Sai',
  tfgroup: 'Yêu cầu chung (không bắt buộc)',
  match: 'Yêu cầu (không bắt buộc), ví dụ: Ghép mỗi hình với tên gọi',
  order: 'Yêu cầu (không bắt buộc), ví dụ: Sắp xếp các bước của quy trình',
  fill: 'Câu có chỗ trống – đặt từ cần điền trong ngoặc vuông, ví dụ: Thiết bị [chuột] dùng để điều khiển con trỏ',
  single: 'Câu hỏi (kiện hàng)', multiple: 'Câu hỏi (kiện hàng) – học sinh chọn nhiều cổng rồi bấm xác nhận',
};

async function upload(file) {
  const fd = new FormData(); fd.append('file', file);
  return api('/api/upload', { method: 'POST', body: fd });
}

// ---------- xem trước lô hàng ----------
function shipHtml(sh, retry) {
  const gl = (g) => `${sh.gates[g]?.image ? `<img src="${esc(sh.gates[g].image)}" style="max-height:28px;vertical-align:middle"> ` : ''}${esc(sh.gates[g]?.label || '')}`;
  return `<div class="ship-prev">
    ${sh.head ? `<div class="rich">${rich(sh.head)}</div>` : ''}${sh.media ? mediaHtml(sh.media) : ''}
    <div class="gate-chips">${sh.gates.map((g, i) => `<span style="--gc:${['#f97316', '#3b82f6', '#22c55e', '#a855f7', '#ef4444', '#eab308'][i % 6]}">${g.image ? `<img src="${esc(g.image)}">` : ''}${esc(g.label)}</span>`).join('')}</div>
    <div class="pv-parcels">${sh.parcels.map(p => `<div><span class="rich">${p.image ? `<img src="${esc(p.image)}" style="max-height:40px;vertical-align:middle"> ` : ''}${rich(p.text || '', { inline: true })}</span><span>→</span><b>${p.ans.map(gl).join(' + ')}</b></div>`).join('')}</div>
    <small class="muted">${sh.gates.length} cổng · ${sh.parcels.length} kiện${sh.multi ? ' · chọn nhiều cổng rồi xác nhận' : ''} · giao nhầm ${retry ? `được sửa lại (lần sửa đúng nhận ${Math.round(retry * 100)}% điểm)` : 'không có lần sửa vì chỉ có 2 cổng (robot sẽ giao hộ kiện đúng)'}</small></div>`;
}
export async function showPreview(q) {
  const m = modal(`<header><h2>Xem trước lô hàng</h2><button class="btn sm ghost" data-close>Đóng</button></header><div class="row small muted" style="margin-bottom:8px"><span class="badge l${q.level}">${['', 'Nhận biết', 'Thông hiểu', 'Vận dụng'][q.level] || ''}</span><span class="task-chip">${esc(P.TASKS[q.type]?.name || q.type)}</span><span>${q.points} điểm</span></div><div id="pvBox"><span class="muted">Đang chuẩn bị…</span></div><div id="pvExp" style="margin-top:10px"></div>`, { wide: true });
  try {
    const r = await api('/api/shipment-preview', { method: 'POST', body: q });
    if (!r.ok) { $('#pvBox', m.el).innerHTML = `<p class="err">${esc(r.error)}</p>`; return; }
    $('#pvBox', m.el).innerHTML = shipHtml(r.shipment, r.retry);
    if (q.data.explanation) $('#pvExp', m.el).innerHTML = `<div class="rv-exp">${icon('bulb')} <b>Giải thích:</b> ${rich(q.data.explanation)}</div>`;
    renderMath(m.el);
  } catch (e) { $('#pvBox', m.el).innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}

// ---------- trình soạn ----------
export function openEditor({ question = null, setId, onSaved, type = 'dragdrop' }) {
  let q = question ? JSON.parse(JSON.stringify(question)) : { type, level: 1, points: 100, time_limit: 60, data: { text: '', explanation: '', media: null, round: 0, ...DEFAULTS[type]() } };
  if (!DEFAULTS[q.type]) { q.type = 'dragdrop'; q.data = { ...q.data, ...DEFAULTS.dragdrop() }; }
  const m = modal(`<header><h2>${question ? 'Sửa lô hàng' : 'Thêm lô hàng'}</h2><button class="btn sm ghost" data-close>Đóng</button></header><div id="edBody"></div><div id="edPv" style="margin-top:12px"></div>
    <div class="row" style="justify-content:flex-end;margin-top:14px;position:sticky;bottom:-18px;background:rgba(23,37,84,.97);padding:10px 0"><button class="btn ghost" id="edPrev">${icon('eye')} Xem trước</button><button class="btn ghost" data-close>Hủy</button><button class="btn green" id="edSave">${icon('check')} Lưu</button></div>`, { wide: true });
  const body = $('#edBody', m.el);

  const draw = () => {
    const d = q.data; const t = q.type;
    body.innerHTML = `
      <div class="grid3">
        <div><label class="f">Dạng nhiệm vụ</label><select class="input" id="eType">${P.TASK_KEYS.map(k => `<option value="${k}" ${k === t ? 'selected' : ''}>${esc(P.TASKS[k].name)}</option>`).join('')}</select></div>
        <div><label class="f">Mức độ</label><select class="input" id="eLevel"><option value="1">Nhận biết</option><option value="2">Thông hiểu</option><option value="3">Vận dụng</option></select></div>
        <div class="row" style="gap:8px;flex-wrap:nowrap"><div class="grow"><label class="f">Vòng</label><select class="input" id="eRound"><option value="0">Tự động</option>${P.ROUNDS.map((r, i) => `<option value="${i + 1}" ${d.round === i + 1 ? 'selected' : ''}>${i + 1}. ${esc(r.name)}</option>`).join('')}</select></div><div class="grow"><label class="f">Điểm cả lô</label><input class="input" type="number" id="ePoints" min="0" max="10000" value="${q.points}"></div></div>
      </div>
      <div style="margin-top:12px"><label class="f">${esc(TEXT_LABEL[t] || 'Nội dung')}</label>
        <div class="row" style="gap:6px;margin-bottom:6px"><button class="icon-btn" data-ins="math">Chèn công thức $x^2$</button><button class="icon-btn" data-ins="block">Công thức khối $$…$$</button><button class="icon-btn" data-ins="code">Chèn đoạn mã</button><button class="icon-btn" data-ins="bold">In đậm</button></div>
        <textarea class="input" id="eText" rows="3">${esc(d.text || '')}</textarea></div>
      <div class="row" style="margin-top:8px"><label class="f" style="margin:0">Hình ảnh / âm thanh / video của lô (không bắt buộc)</label>
        <label class="btn sm ghost">${icon('upload')} Tải tệp lên<input type="file" id="eFile" accept="image/*,audio/*,video/*" hidden></label>
        <input class="input" id="eUrl" placeholder="hoặc dán đường dẫn https://..." style="flex:1;min-width:200px" value="${esc(d.media?.url || '')}">
        ${d.media ? `<button class="icon-btn danger" id="eRmMedia">${icon('trash')} Gỡ</button>` : ''}</div>
      ${d.media ? `<div class="qmedia">${mediaHtml(d.media)}</div>` : ''}
      <div class="panel" style="margin-top:12px;background:rgba(0,0,0,.18)" id="eSpecific"></div>
      <div style="margin-top:12px"><label class="f">Giải thích (hiện cho học sinh ngay sau khi giao và trong phần kiểm đếm)</label><textarea class="input" id="eExp" rows="2">${esc(d.explanation || '')}</textarea></div>
      <div class="row" style="margin-top:8px"><label class="check"><input type="checkbox" id="eShuffle" ${d.shuffle !== false ? 'checked' : ''}> Xáo trộn thứ tự cổng cho mỗi học sinh</label></div>`;
    $('#eLevel', body).value = q.level;
    drawSpecific();
    $('#eType', body).onchange = (e) => {
      collect(); const nt = e.target.value; const keep = { text: q.data.text, explanation: q.data.explanation, media: q.data.media, round: q.data.round, shuffle: q.data.shuffle };
      const opts = q.data.options; q.type = nt; q.data = { ...keep, ...DEFAULTS[nt]() };
      if (opts && ['single', 'multiple'].includes(nt)) q.data.options = opts;
      draw();
    };
    $$('[data-ins]', body).forEach(b => b.onclick = () => {
      const ta = $('#eText', body); const s = ta.selectionStart, e = ta.selectionEnd; const sel = ta.value.slice(s, e);
      const ins = { math: `$${sel || 'x^2 + 1'}$`, block: `$$${sel || '\\frac{a}{b}'}$$`, code: `\n\`\`\`\n${sel || 'print("Xin chào")'}\n\`\`\`\n`, bold: `**${sel || 'chữ đậm'}**` }[b.dataset.ins];
      ta.setRangeText(ins, s, e, 'end'); ta.focus();
    });
    $('#eFile', body).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { collect(); toast('Đang tải lên...'); const r = await upload(f); q.data.media = { type: r.type, url: r.url }; toast('Đã tải lên', 'ok'); draw(); } catch (err) { toast(err.message, 'err'); } };
    $('#eUrl', body).onchange = (e) => { collect(); const u = e.target.value.trim(); if (!u) q.data.media = null; else { const type = /\.(mp3|wav|ogg|m4a)(\?|$)/i.test(u) ? 'audio' : /\.(mp4|webm|mov)(\?|$)/i.test(u) ? 'video' : 'image'; q.data.media = { type, url: u }; } draw(); };
    const rm = $('#eRmMedia', body); if (rm) rm.onclick = () => { collect(); q.data.media = null; draw(); };
  };

  const imgBtn = (key, i, url) => `<label class="icon-btn" title="Hình ảnh">${url ? `<img src="${esc(url)}" style="height:22px;border-radius:4px">` : icon('camera')}<input type="file" accept="image/*" data-img="${key}:${i}" hidden></label>${url ? `<button class="icon-btn" data-noimg="${key}:${i}" title="Gỡ hình">${icon('x')}</button>` : ''}`;
  const row = (inner, i) => `<div class="row" style="gap:6px;margin-bottom:6px;flex-wrap:nowrap" data-row="${i}">${inner}<button class="icon-btn" data-mv="${i}" title="Lên">${icon('up')}</button><button class="icon-btn danger" data-del="${i}" title="Xóa">${icon('trash')}</button></div>`;
  const max = (n, lim, what) => { if (n >= lim) { toast(`Tối đa ${lim} ${what}`, 'err'); return true; } return false; };
  function drawSpecific() {
    const box = $('#eSpecific', body); const d = q.data; const t = q.type;
    const listOps = (arr, min = 1) => {
      $$('[data-del]', box).forEach(b => b.onclick = () => { collect(); if (arr().length <= min) return toast(`Cần ít nhất ${min}`, 'err'); arr().splice(+b.dataset.del, 1); fixCorrect(); drawSpecific(); });
      $$('[data-mv]', box).forEach(b => b.onclick = () => { collect(); const i = +b.dataset.mv; const a = arr(); if (i > 0) { [a[i - 1], a[i]] = [a[i], a[i - 1]]; if (t === 'single' && (d.correct === i || d.correct === i - 1)) d.correct = d.correct === i ? i - 1 : i; if (t === 'multiple') d.correct = d.correct.map(c => c === i ? i - 1 : c === i - 1 ? i : c); } drawSpecific(); });
    };
    if (t === 'single' || t === 'multiple') {
      const multi = t === 'multiple';
      box.innerHTML = `<label class="f">Cổng giao hàng (phương án) – đánh dấu ${multi ? 'các cổng' : 'cổng'} đúng. Tối đa ${P.MAX_GATES} cổng.</label>` + d.options.map((o, i) => row(`<input type="${multi ? 'checkbox' : 'radio'}" name="corr" data-c="${i}" ${multi ? (d.correct.includes(i) ? 'checked' : '') : d.correct === i ? 'checked' : ''} style="width:22px;height:22px;accent-color:#3ddc84"><b>${i + 1}</b><input class="input" data-o="${i}" value="${esc(o.text)}" placeholder="Cổng ${i + 1}">${imgBtn('o', i, o.image)}`, i)).join('') + `<button class="btn sm ghost" id="addOpt">${icon('plus')} Thêm cổng</button>`;
      $('#addOpt', box).onclick = () => { collect(); if (max(d.options.length, P.MAX_GATES, 'cổng')) return; d.options.push({ text: '' }); drawSpecific(); };
      listOps(() => d.options, 2);
    } else if (t === 'truefalse') {
      box.innerHTML = `<label class="f">Cổng đúng của nhận định</label><div class="row"><label class="check"><input type="radio" name="tf" value="1" ${d.correct ? 'checked' : ''}> Đúng</label><label class="check"><input type="radio" name="tf" value="0" ${!d.correct ? 'checked' : ''}> Sai</label></div><p class="muted small">Lô 2 cổng: giao nhầm thì robot giao hộ, học sinh xem giải thích.</p>`;
    } else if (t === 'tfgroup') {
      box.innerHTML = `<label class="f">Các nhận định – mỗi nhận định là một kiện hàng, giao vào cổng Đúng hoặc Sai (tối đa ${P.MAX_PARCELS})</label>` + d.statements.map((s, i) => row(`<b>${i + 1}</b><input class="input" data-s="${i}" value="${esc(s.text)}" placeholder="Nhận định ${i + 1}"><select class="input" data-sc="${i}" style="width:90px"><option value="1" ${s.correct ? 'selected' : ''}>Đúng</option><option value="0" ${!s.correct ? 'selected' : ''}>Sai</option></select>`, i)).join('') + `<button class="btn sm ghost" id="addSt">${icon('plus')} Thêm nhận định</button>`;
      $('#addSt', box).onclick = () => { collect(); if (max(d.statements.length, P.MAX_PARCELS, 'nhận định')) return; d.statements.push({ text: '', correct: true }); drawSpecific(); };
      listOps(() => d.statements);
    } else if (t === 'fill') {
      const blanks = [...(d.text || '').matchAll(/\[([^\[\]]+)\]/g)].map(x => x[1]);
      box.innerHTML = `<label class="f">Các chỗ trống (mỗi chỗ trống là một kiện, các từ cần điền là cổng)</label>${blanks.length ? blanks.map((b, i) => `<div><span class="badge gold">(${i + 1})</span> ${b.split('|').map(esc).join(' <span class="muted">hoặc</span> ')}</div>`).join('') : '<p class="muted">Chưa có chỗ trống. Hãy viết từ cần điền trong ngoặc vuông ngay trong nội dung.</p>'}
        <label class="f" style="margin-top:10px">Từ gây nhiễu – thêm cổng sai (mỗi dòng một từ, tối đa 5)</label><textarea class="input" id="eDis" rows="2" placeholder="bàn phím\nloa">${esc((d.distractors || []).join('\n'))}</textarea>`;
    } else if (t === 'match') {
      box.innerHTML = `<label class="f">Các cặp: vế trái là kiện hàng (chữ hoặc hình), vế phải là cổng (tối đa ${P.MAX_GATES} cặp)</label>` + d.pairs.map((p, i) => row(`<input class="input" data-pl="${i}" value="${esc(p.left)}" placeholder="Kiện: câu hỏi / mô tả">${imgBtn('p', i, p.image)}<span>→</span><input class="input" data-pr="${i}" value="${esc(p.right)}" placeholder="Cổng: đáp án / tên">`, i)).join('') + `<button class="btn sm ghost" id="addPair">${icon('plus')} Thêm cặp</button>`;
      $('#addPair', box).onclick = () => { collect(); if (max(d.pairs.length, P.MAX_GATES, 'cặp')) return; d.pairs.push({ left: '', right: '' }); drawSpecific(); };
      listOps(() => d.pairs, 2);
    } else if (t === 'dragdrop') {
      box.innerHTML = `<label class="f">Cổng giao hàng (nhóm) – tối đa ${P.MAX_GATES}</label>` + d.categories.map((c, i) => `<div class="row" style="gap:6px;margin-bottom:6px;flex-wrap:nowrap"><b>${i + 1}</b><input class="input" data-cat="${i}" value="${esc(c)}"><button class="icon-btn danger" data-delc="${i}" title="Xóa">${icon('trash')}</button></div>`).join('') + `<button class="btn sm ghost" id="addCat">${icon('plus')} Thêm cổng</button>
        <label class="f" style="margin-top:12px">Kiện hàng và cổng đúng – tối đa ${P.MAX_PARCELS} kiện (có thể dùng hình ảnh hoặc đoạn mã)</label>` + d.items.map((it, i) => row(`<input class="input" data-it="${i}" value="${esc(it.text)}" placeholder="Kiện ${i + 1}">${imgBtn('i', i, it.image)}<select class="input" data-itc="${i}" style="width:180px">${d.categories.map((c, ci) => `<option value="${ci}" ${it.cat === ci ? 'selected' : ''}>${esc(c || `Cổng ${ci + 1}`)}</option>`).join('')}</select>`, i)).join('') + `<button class="btn sm ghost" id="addIt">${icon('plus')} Thêm kiện</button>`;
      $('#addCat', box).onclick = () => { collect(); if (max(d.categories.length, P.MAX_GATES, 'cổng')) return; d.categories.push(`Cổng ${d.categories.length + 1}`); drawSpecific(); };
      $('#addIt', box).onclick = () => { collect(); if (max(d.items.length, P.MAX_PARCELS, 'kiện')) return; d.items.push({ text: '', cat: 0 }); drawSpecific(); };
      $$('[data-delc]', box).forEach(b => b.onclick = () => { collect(); const ci = +b.dataset.delc; if (d.categories.length <= 2) return toast('Cần ít nhất 2 cổng', 'err'); d.categories.splice(ci, 1); d.items.forEach(it => { if (it.cat === ci) it.cat = 0; else if (it.cat > ci) it.cat--; }); drawSpecific(); });
      listOps(() => d.items);
    } else if (t === 'order') {
      box.innerHTML = `<label class="f">Các bước theo ĐÚNG thứ tự – mỗi bước là một kiện, cổng là vị trí 1, 2, 3… (tối đa ${P.MAX_GATES})</label>` + d.items.map((it, i) => row(`<span class="badge gold">${i + 1}</span><input class="input" data-ord="${i}" value="${esc(it)}">`, i)).join('') + `<button class="btn sm ghost" id="addOrd">${icon('plus')} Thêm bước</button>`;
      $('#addOrd', box).onclick = () => { collect(); if (max(d.items.length, P.MAX_GATES, 'bước')) return; d.items.push(''); drawSpecific(); };
      listOps(() => d.items, 2);
    }
    $$('[data-img]', box).forEach(inp => inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return; collect(); const [k, i] = inp.dataset.img.split(':');
      try { toast('Đang tải lên...'); const r = await upload(f); if (r.type !== 'image') throw new Error('Chỉ dùng tệp hình ảnh'); listOf(k)[+i].image = r.url; drawSpecific(); } catch (e) { toast(e.message, 'err'); }
    });
    $$('[data-noimg]', box).forEach(b => b.onclick = () => { collect(); const [k, i] = b.dataset.noimg.split(':'); listOf(k)[+i].image = ''; drawSpecific(); });
  }
  const listOf = (k) => ({ o: q.data.options, p: q.data.pairs, i: q.data.items }[k]);
  function fixCorrect() {
    const d = q.data;
    if (q.type === 'single') d.correct = Math.min(d.correct, d.options.length - 1);
    if (q.type === 'multiple') d.correct = d.correct.filter(i => i < d.options.length);
  }
  function collect() {
    const d = q.data; const g = (s) => $(s, body);
    q.level = +g('#eLevel').value; q.points = +g('#ePoints').value; d.round = +g('#eRound').value; d.text = g('#eText').value; d.explanation = g('#eExp').value; d.shuffle = g('#eShuffle').checked;
    const t = q.type;
    if (t === 'single' || t === 'multiple') { $$('[data-o]', body).forEach(i => { d.options[+i.dataset.o].text = i.value; }); if (t === 'multiple') d.correct = $$('[data-c]', body).filter(c => c.checked).map(c => +c.dataset.c); else { const c = $$('[data-c]', body).find(c => c.checked); d.correct = c ? +c.dataset.c : 0; } }
    if (t === 'truefalse') d.correct = $$('[name=tf]', body).find(r => r.checked)?.value === '1';
    if (t === 'tfgroup') { $$('[data-s]', body).forEach(i => { d.statements[+i.dataset.s].text = i.value; }); $$('[data-sc]', body).forEach(s => { d.statements[+s.dataset.sc].correct = s.value === '1'; }); }
    if (t === 'fill' && g('#eDis')) d.distractors = g('#eDis').value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 5);
    if (t === 'match') { $$('[data-pl]', body).forEach(i => { d.pairs[+i.dataset.pl].left = i.value; }); $$('[data-pr]', body).forEach(i => { d.pairs[+i.dataset.pr].right = i.value; }); }
    if (t === 'dragdrop') { $$('[data-cat]', body).forEach(i => { d.categories[+i.dataset.cat] = i.value; }); $$('[data-it]', body).forEach(i => { d.items[+i.dataset.it].text = i.value; }); $$('[data-itc]', body).forEach(s => { d.items[+s.dataset.itc].cat = +s.value; }); }
    if (t === 'order') $$('[data-ord]', body).forEach(i => { d.items[+i.dataset.ord] = i.value; });
  }
  const cleaned = () => {
    const c = JSON.parse(JSON.stringify(q)); const d = c.data;
    if (d.options) d.options = d.options.filter(o => o.text.trim() || o.image);
    if (d.statements) d.statements = d.statements.filter(s => s.text.trim());
    if (d.pairs) d.pairs = d.pairs.filter(p => (p.left.trim() || p.image) && p.right.trim());
    if (c.type === 'order') d.items = d.items.filter(s => s.trim());
    if (c.type === 'dragdrop') d.items = d.items.filter(s => s.text.trim() || s.image);
    return c;
  };
  // xem trước trực tiếp ngay dưới trình soạn
  let pvT = null;
  const livePreview = () => { clearTimeout(pvT); pvT = setTimeout(async () => {
    collect(); const box = $('#edPv', m.el);
    try { const r = await api('/api/shipment-preview', { method: 'POST', body: cleaned() }); box.innerHTML = r.ok ? `<label class="f">Học sinh sẽ thấy</label>${shipHtml(r.shipment, r.retry)}` : `<div class="ship-prev"><span class="err">${esc(r.error)}</span></div>`; renderMath(box); } catch { /* bỏ qua */ }
  }, 450); };
  draw(); livePreview();
  body.addEventListener('input', (e) => { if (e.target.id === 'eText' && q.type === 'fill') { clearTimeout(pvT); setTimeout(() => { collect(); drawSpecific(); }, 300); } livePreview(); });
  body.addEventListener('change', livePreview);
  body.addEventListener('click', (e) => { if (e.target.closest('button')) livePreview(); });
  $('#edPrev', m.el).onclick = () => { collect(); showPreview(cleaned()); };
  $('#edSave', m.el).onclick = async () => {
    collect(); const c = cleaned();
    try {
      const saved = question?.id ? await api(`/api/questions/${question.id}`, { method: 'PUT', body: c }) : await api(`/api/sets/${setId}/questions`, { method: 'POST', body: c });
      toast('Đã lưu lô hàng', 'ok'); m.close(); onSaved && onSaved(saved);
    } catch (e) { toast(e.message, 'err'); }
  };
}
void TYPE_NAMES;
