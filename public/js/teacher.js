// Trang quản lý của giáo viên – Bưu Điện Náo Loạn: tài khoản, ngân hàng kiện hàng (soạn lô hàng, cổng giao hàng, nhập Excel/CSV/Word),
// kiểm tra bộ, tạo phòng (tốc độ băng chuyền, số vòng, thời gian, số lần giao, mức độ, tình huống), lịch sử và báo cáo xuất Excel/CSV/PDF
import { $, $$, esc, api, toast, modal, confirmBox, icon, rich, renderMath, TYPE_NAMES, LEVEL_NAMES, fmtTime, copyText } from './common.js';
import { openEditor, showPreview } from './qeditor.js';
import * as P from './shared/post.mjs';

const app = $('#app'); let me = null; let meta = null; let portraits = {};
const qRowText = (q) => rich(q.data.text || '', { inline: true });

import('./art.js').then(m => { P.AVATAR_KEYS.slice(0, 6).forEach((k, i) => { portraits[i] = m.avatarSvg(k, 120, ['#ff5fa2', '#3fa9f5', '#ffc83d', '#7ee06a', '#a855f7', '#ff7a3d'][i]); }); if (!me) renderAuth(); }).catch(() => {});

async function boot() {
  meta = await api('/api/meta');
  try { me = await api('/api/auth/me'); } catch { me = null; }
  window.addEventListener('hashchange', route);
  route();
}
function setNav(k) { $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === k)); }
function route() {
  document.querySelectorAll('.modal-back').forEach(m => m.remove());
  if (!me) return renderAuth();
  $('#topbar').classList.remove('hidden'); $('#who').textContent = me.name;
  const h = location.hash.slice(1) || 'bo-cau-hoi'; const [page, id] = h.split('/');
  loadActive();
  if (page === 'bo' && id) { setNav('bo'); return renderSet(+id); }
  if (page === 'lich-su') { setNav('lich'); return renderHistory(); }
  if (page === 'bao-cao' && id) { setNav('lich'); return renderReport(+id); }
  if (page === 'tai-khoan') { setNav('tai'); return renderAccount(); }
  setNav('bo'); renderSets();
}
$('#logout').onclick = async () => { await api('/api/auth/logout', { method: 'POST' }); location.hash = ''; location.reload(); };

async function loadActive() {
  try {
    const list = await api('/api/rooms/active');
    $('#activeRooms').innerHTML = list.length ? `<div class="active-banner"><div class="panel"><b>Phòng đang mở:</b>${list.map(r => `<a class="btn sm green" href="/trinh-chieu?code=${r.code}" target="_blank">${icon('play')} ${esc(r.title)} – mã ${r.code} (${r.players} HS)</a>`).join('')}</div></div>` : '';
  } catch { /* bỏ qua */ }
}

// ---------- đăng nhập / đăng ký ----------
function renderAuth(tab = 'login') {
  $('#topbar').classList.add('hidden'); $('#activeRooms').innerHTML = '';
  app.innerHTML = `<div class="auth-wrap">
    <div class="auth-hero"><div class="post-logo"><span class="l1">BƯU ĐIỆN</span><span class="l2">NÁO LOẠN</span><span class="l3">Giao hàng siêu tốc</span></div>
      <div class="heroes">${Object.keys(portraits).map(k => `${portraits[k]}`).join('')}</div>
      <p class="muted">Trò chơi ôn tập 5–7 phút cho cả lớp: mỗi học sinh một bàn phân loại trong trung tâm giao hàng khổng lồ. Kiện hàng mang nội dung bài học chạy trên băng chuyền, học sinh đọc nhãn rồi kéo thả vào đúng cổng – phân loại khái niệm, đúng/sai, ghép cặp, sắp xếp quy trình, điền khuyết, trắc nghiệm. Chấm ngay, có giải thích; giao nhầm thì sửa lại, không ai bị loại.</p></div>
    <div class="panel fancy"><div class="tabs"><button data-t="login" class="${tab === 'login' ? 'on' : ''}">Đăng nhập</button><button data-t="reg" class="${tab === 'reg' ? 'on' : ''}">Đăng ký giáo viên</button></div>
      <form id="authForm" class="stack">
        ${tab === 'reg' ? '<div><label class="f">Họ và tên</label><input class="input" name="name" required maxlength="80"></div><div><label class="f">Trường (không bắt buộc)</label><input class="input" name="school" maxlength="120"></div>' : ''}
        <div><label class="f">Email</label><input class="input" name="email" type="email" required autocomplete="email" autocapitalize="off" spellcheck="false"></div>
        <div><label class="f">Mật khẩu</label><div class="pw-wrap"><input class="input" name="password" id="pwIn" type="password" required minlength="6" autocomplete="${tab === 'reg' ? 'new-password' : 'current-password'}" autocapitalize="off" autocorrect="off" spellcheck="false"><button type="button" class="pw-eye" id="pwEye" aria-label="Hiện mật khẩu">Hiện</button></div><small class="muted" id="pwWarn"></small></div>
        <button class="btn gold lg" style="width:100%">${tab === 'reg' ? 'Tạo tài khoản' : 'Đăng nhập'}</button>
        <p class="muted small center">Học sinh không cần tài khoản – chỉ cần mã phòng. <a href="/play">Vào trang học sinh</a></p>
      </form></div></div>`;
  $$('.tabs button').forEach(b => b.onclick = () => renderAuth(b.dataset.t));
  $('#pwEye').onclick = () => { const i = $('#pwIn'); const show = i.type === 'password'; i.type = show ? 'text' : 'password'; $('#pwEye').textContent = show ? 'Ẩn' : 'Hiện'; };
  $('#pwIn').oninput = () => { $('#pwWarn').textContent = /[^\x20-\x7e]/.test($('#pwIn').value) ? 'Mật khẩu đang có chữ có dấu – kiểm tra bàn phím tiếng Việt (Telex/VNI) nếu không cố ý.' : ''; };
  $('#authForm').onsubmit = async (e) => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
    try { await api(tab === 'reg' ? '/api/auth/register' : '/api/auth/login', { method: 'POST', body: f }); me = await api('/api/auth/me'); toast(tab === 'reg' ? 'Chào mừng thầy cô! Hai bộ kiện hàng mẫu đã được tạo.' : 'Đăng nhập thành công', 'ok'); route(); }
    catch (err) { toast(err.message, 'err'); }
  };
}

// ---------- danh sách bộ kiện hàng ----------
let filterState = { q: '', subject: '', grade: '', topic: '' };
async function renderSets() {
  const sets = await api('/api/sets');
  const uniq = (k) => [...new Set(sets.map(s => s[k]).filter(Boolean))].sort();
  app.innerHTML = `<div class="row between"><h1>Ngân hàng kiện hàng</h1><div class="row"><a class="btn ghost" href="/api/import/template">${icon('download')} Tải tệp Excel mẫu</a><button class="btn gold" id="newSet">${icon('plus')} Tạo bộ kiện hàng</button></div></div>
    <div class="filters"><input class="input" id="fQ" placeholder="Tìm theo tên, chủ đề, bài học..." value="${esc(filterState.q)}" style="flex:1">
      ${['subject', 'grade', 'topic'].map(k => `<select class="input" data-f="${k}"><option value="">${{ subject: 'Tất cả môn học', grade: 'Tất cả khối lớp', topic: 'Tất cả chủ đề' }[k]}</option>${uniq(k).map(v => `<option ${filterState[k] === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>`).join('')}</div>
    <div class="sets-grid" id="setsGrid"></div>`;
  const draw = () => {
    const f = filterState; const q = f.q.toLowerCase();
    const list = sets.filter(s => (!f.subject || s.subject === f.subject) && (!f.grade || s.grade === f.grade) && (!f.topic || s.topic === f.topic) && (!q || [s.title, s.topic, s.lesson, s.subject, s.description].join(' ').toLowerCase().includes(q)));
    $('#setsGrid').innerHTML = list.map(s => `<div class="panel set-card"><h3>${esc(s.title)}</h3><div class="tags">${s.subject ? `<span class="badge">${esc(s.subject)}</span>` : ''}${s.grade ? `<span class="badge">${esc(s.grade)}</span>` : ''}${s.topic ? `<span class="badge">${esc(s.topic)}</span>` : ''}${s.lesson ? `<span class="badge">${esc(s.lesson)}</span>` : ''}</div>
      <div class="muted small">${s.count} lô hàng • cập nhật ${fmtTime(s.updated_at)}</div>
      <div class="acts"><button class="btn sm green" data-play="${s.id}" ${s.count ? '' : 'disabled'}>${icon('play')} Tạo phòng chơi</button><a class="btn sm" href="#bo/${s.id}">${icon('edit')} Soạn</a><button class="icon-btn" data-dup="${s.id}" title="Sao chép">${icon('dup')}</button><button class="icon-btn danger" data-del="${s.id}" title="Xóa">${icon('trash')}</button></div></div>`).join('') || '<div class="empty panel">Chưa có bộ kiện hàng nào phù hợp.</div>';
    $$('[data-play]').forEach(b => b.onclick = () => api(`/api/sets/${b.dataset.play}`).then(full => roomSetup(+b.dataset.play, { ...full, count: full.questions.length })).catch(e => toast(e.message, 'err')));
    $$('[data-dup]').forEach(b => b.onclick = async () => { await api(`/api/sets/${b.dataset.dup}/duplicate`, { method: 'POST' }); toast('Đã sao chép bộ kiện hàng', 'ok'); renderSets(); });
    $$('[data-del]').forEach(b => b.onclick = async () => { if (await confirmBox('Xóa bộ này và toàn bộ kiện hàng bên trong? Lịch sử các buổi chơi vẫn được giữ.', 'Xóa')) { await api(`/api/sets/${b.dataset.del}`, { method: 'DELETE' }); toast('Đã xóa', 'ok'); renderSets(); } });
  };
  $('#fQ').oninput = (e) => { filterState.q = e.target.value; draw(); };
  $$('[data-f]').forEach(s => s.onchange = () => { filterState[s.dataset.f] = s.value; draw(); });
  $('#newSet').onclick = () => setMetaDialog(null);
  draw();
}
function setMetaDialog(set) {
  const s = set || {};
  const m = modal(`<header><h2>${set ? 'Thông tin bộ kiện hàng' : 'Tạo bộ kiện hàng mới'}</h2><button class="btn sm ghost" data-close>Đóng</button></header>
    <form id="smf" class="stack"><div><label class="f">Tên bộ *</label><input class="input" name="title" required value="${esc(s.title || '')}"></div>
    <div class="grid2"><div><label class="f">Môn học</label><input class="input" name="subject" list="subjects" value="${esc(s.subject || '')}"></div><div><label class="f">Khối lớp</label><input class="input" name="grade" list="grades" value="${esc(s.grade || '')}"></div>
    <div><label class="f">Chủ đề</label><input class="input" name="topic" value="${esc(s.topic || '')}"></div><div><label class="f">Bài học</label><input class="input" name="lesson" value="${esc(s.lesson || '')}"></div></div>
    <div><label class="f">Mô tả</label><textarea class="input" name="description" rows="2">${esc(s.description || '')}</textarea></div>
    <div class="row" style="justify-content:flex-end"><button class="btn gold">Lưu</button></div></form>
    <datalist id="subjects">${['Toán', 'Tin học', 'Khoa học tự nhiên', 'Vật lí', 'Hóa học', 'Sinh học', 'Công nghệ', 'Khoa học', 'Tự nhiên và Xã hội', 'Ngữ văn', 'Tiếng Anh', 'Lịch sử', 'Địa lí'].map(x => `<option>${x}</option>`).join('')}</datalist>
    <datalist id="grades">${[...Array(12)].map((_, i) => `<option>Lớp ${i + 1}</option>`).join('')}</datalist>`);
  $('#smf', m.el).onsubmit = async (e) => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
    try { if (set) { await api(`/api/sets/${set.id}`, { method: 'PUT', body: f }); m.close(); renderSet(set.id); } else { const r = await api('/api/sets', { method: 'POST', body: f }); m.close(); location.hash = `bo/${r.id}`; } toast('Đã lưu', 'ok'); }
    catch (err) { toast(err.message, 'err'); }
  };
}


// ---------- soạn bộ kiện hàng ----------
function rowBadges(q) {
  const d = q.data; const b = [];
  b.push(`<span class="task-chip">${esc(P.TASKS[q.type]?.short || q.type)}</span>`);
  const sh = P.toShipment(q);
  if (sh) b.push(`<span class="badge">${sh.gates.length} cổng · ${sh.parcels.length} kiện</span>`);
  if (d.round) b.push(`<span class="badge">Vòng ${d.round}: ${esc(P.roundInfo(d.round - 1).name)}</span>`);
  if (d.media) b.push('<span class="badge">có hình/video</span>');
  if (!d.explanation) b.push('<span class="badge warn-b">thiếu giải thích</span>');
  const issue = P.shipmentIssue(q); if (issue) b.push(`<span class="badge warn-b">${esc(issue)}</span>`);
  return b.join('');
}
async function renderSet(id) {
  let set;
  try { set = await api(`/api/sets/${id}`); } catch (e) { toast(e.message, 'err'); location.hash = 'bo-cau-hoi'; return; }
  const qs = set.questions; const nParcels = qs.reduce((a, q) => a + (P.toShipment(q)?.parcels.length || 0), 0);
  app.innerHTML = `<div class="row between"><div><a href="#bo-cau-hoi" class="muted">← Ngân hàng kiện hàng</a><h1 style="margin-top:4px">${esc(set.title)}</h1>
      <div class="row small">${[set.subject, set.grade, set.topic, set.lesson].filter(Boolean).map(x => `<span class="badge">${esc(x)}</span>`).join('')}<span class="muted">${qs.length} lô hàng • ${nParcels} kiện hàng</span></div></div>
    <div class="row"><button class="btn ghost" id="editMeta">${icon('edit')} Thông tin</button><button class="btn green" id="playSet" ${qs.length ? '' : 'disabled'}>${icon('play')} Tạo phòng chơi</button></div></div>
    <div class="panel" style="margin:14px 0"><div class="row">
      <button class="btn gold" id="addQ">${icon('box')} Thêm lô hàng</button>
      <button class="btn blue" id="impFile">${icon('upload')} Nhập Excel / CSV</button>
      <button class="btn blue" id="impWord">${icon('book')} Dán từ Word</button>
      <a class="btn ghost" href="/api/import/template">${icon('download')} Tệp Excel mẫu</a>
      <button class="btn ghost" id="bulkSet">Đặt điểm hàng loạt</button>
      <button class="btn ghost" id="practice">${icon('link')} Link tự học</button>
      <button class="btn purple" id="chkSet">${icon('check')} Kiểm tra bộ</button>
    </div></div>
    <div id="qList">${qs.length ? '' : '<div class="empty panel">Bộ chưa có lô hàng nào. Bấm “Thêm lô hàng” hoặc nhập từ Excel/Word.</div>'}</div>`;
  const list = $('#qList');
  list.innerHTML += qs.map((q, i) => `<div class="q-row" draggable="true" data-id="${q.id}"><span class="num" title="Kéo để đổi thứ tự">${i + 1}</span><div class="body"><div class="txt rich">${qRowText(q)}</div>
      <div class="row small" style="gap:6px;margin-top:4px"><span class="badge l${q.level}">${LEVEL_NAMES[q.level]}</span>${rowBadges(q)}<span class="muted">${q.points} điểm</span></div></div>
      <div class="acts"><button class="icon-btn" data-up="${i}" title="Lên">${icon('up')}</button><button class="icon-btn" data-dn="${i}" title="Xuống">${icon('down')}</button><button class="icon-btn" data-pv="${i}" title="Xem trước">${icon('eye')}</button><button class="icon-btn" data-ed="${i}" title="Sửa">${icon('edit')}</button><button class="icon-btn" data-cp="${q.id}" title="Sao chép">${icon('dup')}</button><button class="icon-btn danger" data-rm="${q.id}" title="Xóa">${icon('trash')}</button></div></div>`).join('');
  renderMath(list);
  const saveOrder = async (ids) => { await api(`/api/sets/${id}/order`, { method: 'PUT', body: { ids } }); renderSet(id); };
  const ids = qs.map(q => q.id);
  $$('[data-up]').forEach(b => b.onclick = () => { const i = +b.dataset.up; if (i > 0) { [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]]; saveOrder(ids); } });
  $$('[data-dn]').forEach(b => b.onclick = () => { const i = +b.dataset.dn; if (i < ids.length - 1) { [ids[i + 1], ids[i]] = [ids[i], ids[i + 1]]; saveOrder(ids); } });
  let dragId = null;
  $$('.q-row').forEach(r => {
    r.ondragstart = () => { dragId = +r.dataset.id; };
    r.ondragover = (e) => { e.preventDefault(); r.classList.add('drag-over'); };
    r.ondragleave = () => r.classList.remove('drag-over');
    r.ondrop = (e) => { e.preventDefault(); r.classList.remove('drag-over'); const to = ids.indexOf(+r.dataset.id); const from = ids.indexOf(dragId); if (from < 0 || from === to) return; ids.splice(from, 1); ids.splice(to, 0, dragId); saveOrder(ids); };
  });
  $$('[data-pv]').forEach(b => b.onclick = () => showPreview(qs[+b.dataset.pv]));
  $$('[data-ed]').forEach(b => b.onclick = () => openEditor({ question: qs[+b.dataset.ed], setId: id, onSaved: () => renderSet(id) }));
  $$('[data-cp]').forEach(b => b.onclick = async () => { await api(`/api/questions/${b.dataset.cp}/duplicate`, { method: 'POST' }); toast('Đã sao chép', 'ok'); renderSet(id); });
  $$('[data-rm]').forEach(b => b.onclick = async () => { if (await confirmBox('Xóa lô hàng này?', 'Xóa')) { await api(`/api/questions/${b.dataset.rm}`, { method: 'DELETE' }); renderSet(id); } });
  $('#editMeta').onclick = () => setMetaDialog(set);
  $('#playSet').onclick = () => roomSetup(id, { ...set, count: qs.length, questions: qs });
  $('#addQ').onclick = () => {
    const m = modal(`<header><h2>Chọn dạng nhiệm vụ cho lô hàng</h2><button class="btn sm ghost" data-close>Đóng</button></header><p class="muted small">Mỗi lô hàng gồm các kiện hàng (nội dung) và các cổng giao hàng (nhóm / đáp án). Học sinh kéo thả từng kiện vào đúng cổng.</p>
      <div class="type-grid">${P.TASK_KEYS.map(k => `<button data-t="${k}"><b>${esc(P.TASKS[k].name)}</b><small class="muted">${esc(TASK_HINT[k] || '')}</small></button>`).join('')}</div>`, { wide: true });
    $$('[data-t]', m.el).forEach(b => b.onclick = () => { m.close(); openEditor({ setId: id, question: null, type: b.dataset.t, onSaved: () => renderSet(id) }); });
  };
  $('#chkSet').onclick = () => postCheck(id);
  $('#impFile').onclick = () => importDialog(id, 'file');
  $('#impWord').onclick = () => importDialog(id, 'word');
  $('#bulkSet').onclick = () => {
    const m = modal(`<header><h2>Áp dụng cho tất cả</h2><button class="btn sm ghost" data-close>Đóng</button></header><div class="grid2"><div><label class="f">Điểm mỗi lô hàng (chia đều cho các kiện) – để trống nếu giữ nguyên</label><input class="input" id="bP" type="number" min="0"></div></div><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn gold" id="bOk">Áp dụng</button></div>`);
    $('#bOk', m.el).onclick = async () => { await api(`/api/sets/${id}/bulk-update`, { method: 'POST', body: { points: $('#bP', m.el).value } }); m.close(); toast('Đã cập nhật', 'ok'); renderSet(id); };
  };
  $('#practice').onclick = async () => {
    const enabled = !!set.practice_enabled;
    const m = modal(`<header><h2>Chế độ tự học</h2><button class="btn sm ghost" data-close>Đóng</button></header><p>Học sinh tự luyện một mình: phân loại lần lượt các kiện hàng của bộ, giao nhầm thì sửa lại và xem giải thích. Kết quả chỉ gửi cho thầy cô.</p>
      <label class="check"><input type="checkbox" id="pEn" ${enabled ? 'checked' : ''}> Bật link tự học cho bộ này</label><div id="pLink" style="margin-top:10px"></div><h3 style="margin-top:14px">Lượt tự học gần đây</h3><div id="pAtt" class="scroll" style="max-height:240px"></div>`);
    const show = async (en) => {
      const r = await api(`/api/sets/${id}/practice`, { method: 'POST', body: { enabled: en } }); set.practice_enabled = en ? 1 : 0;
      $('#pLink', m.el).innerHTML = en ? `<div class="row"><input class="input" readonly value="${esc(r.url)}" style="flex:1"><button class="btn sm gold" id="pCopy">Sao chép</button></div>` : '<p class="muted">Link đang tắt.</p>';
      const c = $('#pCopy', m.el); if (c) c.onclick = () => copyText(r.url).then(() => toast('Đã sao chép', 'ok'));
    };
    $('#pEn', m.el).onchange = (e) => show(e.target.checked);
    if (enabled) show(true);
    const att = await api(`/api/sets/${id}/practice-attempts`);
    $('#pAtt', m.el).innerHTML = att.length ? `<table class="tbl"><tr><th>Học sinh</th><th>Giao đúng</th><th>Điểm</th><th>Thời gian</th></tr>${att.map(a => `<tr><td>${esc(a.name)} ${a.student_code ? `<small class="muted">${esc(a.student_code)}</small>` : ''}</td><td>${a.correct}/${a.total}</td><td>${Math.round(a.knowledge)}</td><td>${fmtTime(a.created_at)}</td></tr>`).join('')}</table>` : '<p class="muted">Chưa có lượt tự học.</p>';
  };
}
const TASK_HINT = {
  dragdrop: 'Kiện hàng → nhóm (VD: Bàn phím → Thiết bị vào)', truefalse: 'Một nhận định: cổng Đúng / Sai', tfgroup: 'Nhiều nhận định, mỗi nhận định một kiện',
  match: 'Câu hỏi – đáp án, hình ảnh – tên gọi', order: 'Mỗi bước là một kiện, cổng là thứ tự 1, 2, 3…', fill: 'Câu có chỗ trống, cổng là các từ cần điền',
  single: 'Một kiện, chọn 1 cổng đúng', multiple: 'Một kiện, chọn nhiều cổng rồi xác nhận',
};

function importDialog(setId, mode) {
  const m = modal(`<header><h2>${mode === 'file' ? 'Nhập lô hàng từ Excel / CSV' : 'Dán nội dung từ Word'}</h2><button class="btn sm ghost" data-close>Đóng</button></header>
    ${mode === 'file' ? `<p class="muted">Dùng <a href="/api/import/template">tệp Excel mẫu</a>: mỗi dòng là một lô hàng với các cột Dạng, Nội dung, Cổng giao hàng, Kiện hàng, Đáp án, Từ gây nhiễu, Giải thích, Mức độ, Vòng, Điểm, Hình ảnh. Hỗ trợ .xlsx, .xls, .csv (UTF-8), .ods.</p><label class="btn blue">${icon('upload')} Chọn tệp<input type="file" id="impF" accept=".xlsx,.xls,.csv,.ods,.txt" hidden></label>`
      : `<p class="muted small">Mỗi lô bắt đầu bằng <b>Câu 1:</b> nội dung. Các dòng sau: <b>Cổng:</b> Thiết bị vào; Thiết bị ra · <b>Kiện:</b> Bàn phím => Thiết bị vào (mỗi dòng một kiện; ghép cặp: Vế trái => Vế phải) · trắc nghiệm dùng <b>A.</b> <b>B.</b> … và <b>Đáp án:</b> B · <b>Giải thích:</b> … · <b>Mức độ:</b> 1–3 · <b>Vòng:</b> 1–3.</p>
      <textarea class="input mono" id="impT" rows="12" placeholder="Câu 1: Phân loại thiết bị\nCổng: Thiết bị vào; Thiết bị ra; Vừa vào vừa ra\nKiện: Bàn phím => Thiết bị vào\nKiện: Màn hình => Thiết bị ra\nKiện: Màn hình cảm ứng => Vừa vào vừa ra\nGiải thích: Thiết bị vào đưa dữ liệu vào máy tính, thiết bị ra đưa kết quả ra.\n\nCâu 2: Chuột là thiết bị ra.\nĐáp án: Sai"></textarea><div class="row" style="justify-content:space-between;margin-top:8px"><label class="btn ghost">${icon('upload')} Hoặc chọn tệp Word (.docx)<input type="file" id="impF" accept=".docx,.txt" hidden></label><button class="btn blue" id="impParse">Phân tích</button></div>`}
    <div id="impRes" style="margin-top:12px"></div>`, { wide: true });
  const showRes = (r) => {
    const qs = r.questions;
    $('#impRes', m.el).innerHTML = `${r.errors.length ? `<div class="panel" style="border-color:var(--red)"><b>Có ${r.errors.length} lỗi:</b><ul>${r.errors.slice(0, 30).map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}
      <h3>Xem trước: ${qs.length} lô hàng hợp lệ (${qs.reduce((a, q) => a + (P.toShipment(q)?.parcels.length || 0), 0)} kiện)</h3><div class="scroll" style="max-height:320px">${qs.map((q, i) => `<div class="q-row"><span class="num">${i + 1}</span><div class="body"><div class="txt rich">${qRowText(q)}</div><div class="row small" style="gap:6px"><span class="badge l${q.level}">${LEVEL_NAMES[q.level]}</span>${rowBadges(q)}</div></div><button class="icon-btn" data-pvi="${i}">${icon('eye')}</button></div>`).join('')}</div>
      <div class="row" style="justify-content:flex-end;margin-top:10px;gap:8px">${qs.length ? `<button class="btn gold" id="impSave">Thêm ${qs.length} lô hàng vào bộ</button>` : ''}</div>`;
    renderMath($('#impRes', m.el));
    $$('[data-pvi]', m.el).forEach(b => b.onclick = () => showPreview(qs[+b.dataset.pvi]));
    const s = $('#impSave', m.el); if (s) s.onclick = async () => { try { const x = await api(`/api/sets/${setId}/questions/bulk`, { method: 'POST', body: { questions: qs } }); toast(`Đã thêm ${x.added} lô hàng`, 'ok'); m.close(); renderSet(setId); } catch (e) { toast(e.message, 'err'); } };
  };
  $('#impF', m.el).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; const fd = new FormData(); fd.append('file', f); try { showRes(await api('/api/import/parse', { method: 'POST', body: fd })); } catch (err) { toast(err.message, 'err'); } };
  if (mode !== 'file') $('#impParse', m.el).onclick = async () => { try { showRes(await api('/api/import/parse', { method: 'POST', body: { text: $('#impT', m.el).value } })); } catch (err) { toast(err.message, 'err'); } };
}

// ---------- kiểm tra bộ & tạo phòng ----------
async function postCheck(setId, { silent, rounds = 3, perRound = 0, speed = 'normal', sortSec = 62, levels = [], events = true } = {}) {
  let r; try { r = await api(`/api/sets/${setId}/post-check?rounds=${rounds}&perRound=${perRound}&speed=${speed}&sortSec=${sortSec}&events=${events ? 1 : 0}${levels.length ? `&levels=${levels.join(',')}` : ''}`); } catch (e) { toast(e.message, 'err'); return null; }
  if (silent) return r;
  const m = modal(`<header><h2>Kiểm tra bộ kiện hàng</h2><button class="btn sm ghost" data-close>Đóng</button></header>
    <div class="tiles"><div class="panel tile"><b>${r.usable}</b>lô hàng dùng được</div><div class="panel tile"><b>${r.parcels}</b>kiện hàng</div><div class="panel tile"><b>${Object.values(r.byType).filter(Boolean).length}/8</b>dạng nhiệm vụ</div><div class="panel tile"><b>${r.skipped.length}</b>lô chưa dùng được</div></div>
    <div class="row small" style="gap:6px;margin:8px 0">${P.TASK_KEYS.map(k => `<span class="badge ${r.byType[k] ? '' : 'warn-b'}">${esc(P.TASKS[k].short)}: ${r.byType[k] || 0}</span>`).join('')}</div>
    ${!r.usable ? '<div class="panel warn-box"><b>Cần ít nhất 1 lô hàng hợp lệ để tạo phòng.</b></div>' : r.unused.length ? `<div class="panel warn-box">${r.unused.length} lô hàng chưa được xếp vào vòng nào với cài đặt hiện tại (tăng số vòng, thời gian hoặc tốc độ băng chuyền để dùng thêm).</div>` : `<div class="panel ok-box">${icon('check')} Bộ kiện hàng sẵn sàng.</div>`}
    <h3>Dự kiến các vòng</h3><div class="plan-check">${r.plan.map(x => `<div class="r-${P.roundInfo(x.round - 1).key}"><b>Vòng ${x.round}: ${esc(x.name)}</b><small>${x.parcels} kiện · ${x.items.length} lô${x.event ? ` · tình huống: ${esc(P.EVENTS[x.event]?.name || x.event)}` : ''}</small>${x.items.map(it => `<div class="small">#${it.index} <span class="task-chip">${esc(P.TASKS[it.type]?.short || it.type)}</span> ${esc(it.text || '')}</div>`).join('')}</div>`).join('')}</div>
    ${r.skipped.length ? `<h3>Lô hàng chưa dùng được (${r.skipped.length})</h3><ul>${r.skipped.slice(0, 40).map(x => `<li>Lô <b>${x.index}</b> (${esc(TYPE_NAMES[x.type] || x.type)}): ${esc(x.reason)}</li>`).join('')}</ul>` : ''}`, { wide: true });
  renderMath(m.el); return r;
}
function roomSetup(setId, set) {
  const d = meta.defaults; const T = meta.timing || P.DEFAULTS;
  const sw = (k, label, desc = '') => `<div class="opt-line"><div><b>${label}</b>${desc ? `<div class="muted small">${desc}</div>` : ''}</div><label class="switch"><input type="checkbox" data-s="${k}" ${d[k] ? 'checked' : ''}><span></span></label></div>`;
  const num = (k, label, desc, min, max, step = 1) => `<div class="opt-line"><div><b>${label}</b><div class="muted small">${desc}</div></div><input class="input" type="number" data-n="${k}" value="${d[k]}" min="${min}" max="${max}" step="${step}" style="width:100px"></div>`;
  let chk = null; let timer = 0;
  const m = modal(`<header><h2>Tạo phòng: ${esc(set?.title || '')}</h2><button class="btn sm ghost" data-close>Đóng</button></header>
    <div class="room-setup">
      <div class="panel" id="chkBox"><span class="muted">Đang kiểm tra bộ kiện hàng…</span></div>
      <div class="muted small">Chương trình: vào phòng (${T.joinSec}s) → giới thiệu (${T.introSec}s) → mỗi vòng: chuẩn bị (${T.briefSec}s) → phân loại & giao hàng → kiểm đếm (${T.tallySec}s) → chuyến xe cuối cùng (${T.convoySec}s) → danh hiệu (${T.resultsSec}s). Cả lớp chơi cùng lúc, mỗi bạn một bàn phân loại; giao nhầm không bị loại, kiện quay về khu kiểm tra để sửa.</div>
      <label class="f">Thời lượng buổi chơi</label><div class="mode-cards four" id="minPick">
        ${[5, 6, 7].map(n => `<label><input type="radio" name="minutes" value="${n}" ${d.minutes === n ? 'checked' : ''}><b>${n} phút</b><span class="muted small">Gợi ý ${P.suggestRounds(n, d.sortSec)} vòng</span></label>`).join('')}
        <label><input type="radio" name="minutes" value="custom"><b>Tùy chỉnh</b><span class="muted small"><input class="input" type="number" id="minCustom" min="3" max="30" value="10" style="width:80px"> phút</span></label></div>
      <label class="f">Tốc độ băng chuyền</label><div class="mode-cards" id="speedPick">${Object.entries(P.SPEEDS).map(([k, v]) => `<label><input type="radio" name="speed" value="${k}" ${d.speed === k ? 'checked' : ''}><b>${esc(v.name)}</b><span class="muted small">kiện chạy qua cửa quét ~${v.sec} giây rồi vòng lại</span></label>`).join('')}</div>
      ${num('rounds', 'Số vòng giao hàng', `Mặc định ${T.rounds} vòng: ${P.ROUNDS.map(r => r.name).join(' → ')} (tối đa ${P.MAX_ROUNDS})`, 1, P.MAX_ROUNDS)}
      ${num('sortSec', 'Thời gian phân loại mỗi vòng (giây)', `Mặc định ${T.sortSec} giây`, 20, 300, 1)}
      ${num('perRound', 'Số lô hàng mỗi vòng', '0 = tự tính theo thời gian và tốc độ băng chuyền; hoặc nhập 1–10', 0, 10)}
      ${num('maxTries', 'Số lần giao tối đa mỗi kiện', 'Kiện giao nhầm quay lại khu kiểm tra để sửa (lần sửa đúng được 50% điểm; lô chỉ 2 cổng chỉ có 1 lần)', 1, 3)}
      <label class="f">Mức độ được dùng (bỏ trống = tất cả)</label><div class="row" id="lvPick">${[1, 2, 3].map(l => `<label class="check"><input type="checkbox" data-lv="${l}" ${(d.levels || []).includes(l) ? 'checked' : ''}> ${esc(LEVEL_NAMES[l])}</label>`).join('')}</div>
      <div class="panel warn-box" id="estBox"></div>
      <div class="opt-line"><div><b>Tên lớp trên màn trình chiếu</b><div class="muted small">Ví dụ 7A. Để trống nếu không muốn hiện.</div></div><input class="input" data-t="className" maxlength="20" placeholder="7A" style="width:120px"></div>
      ${sw('events', 'Tình huống bất ngờ', 'Robot làm đổ thùng, xe tải khổng lồ, kiện hàng bí mật, băng chuyền đổi hướng, mưa kiện hàng… chỉ để vui, không làm mất bài hay điểm')}
      ${sw('voice', 'Giọng nói robot điều phối', 'Đọc lời dẫn bằng giọng tiếng Việt có sẵn trên máy trình chiếu')}
      ${sw('showLeaderboard', 'Hiển thị bảng xếp hạng', 'Chỉ nêu nhóm dẫn đầu, không bao giờ nêu tên học sinh điểm thấp')}
      ${sw('requireStudentCode', 'Bắt buộc nhập mã học sinh')}
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn gold lg" id="mkRoom">${icon('play')} Tạo phòng & mở màn hình trình chiếu</button></div></div>`, { wide: true });
  const minutes = () => { const v = $$('[name=minutes]', m.el).find(r => r.checked)?.value; return v === 'custom' ? +$('#minCustom', m.el).value || 6 : +v; };
  const speed = () => $$('[name=speed]', m.el).find(r => r.checked)?.value || 'normal';
  const val = (k) => { const v = +$(`[data-n=${k}]`, m.el).value; return Number.isFinite(v) ? v : d[k]; };
  const levels = () => $$('[data-lv]', m.el).filter(c => c.checked).map(c => +c.dataset.lv);
  const est = () => {
    const n = val('rounds') || 1, s = val('sortSec') || T.sortSec;
    const sec = P.estimateSec(n, s); const min = minutes(); const warn = [];
    if (sec > min * 60 + 40) warn.push(`Với ${n} vòng × ${Math.round(P.roundSec(s))} giây, buổi chơi dài khoảng ${Math.round(sec / 60 * 10) / 10} phút, vượt ${min} phút. Nên dùng ${P.suggestRounds(min, s)} vòng.`);
    if (chk && chk.unused.length) warn.push(`${chk.unused.length} lô hàng chưa được xếp vào vòng nào (sẽ không xuất hiện).`);
    if (chk && !chk.usable) warn.push('Không có lô hàng nào dùng được với mức độ đã chọn.');
    $('#estBox', m.el).innerHTML = `<b>Dự kiến: khoảng ${Math.round(sec / 60 * 10) / 10} phút</b> (vào phòng ${T.joinSec}s, giới thiệu ${T.introSec}s, ${n} vòng × (chuẩn bị ${T.briefSec}s + phân loại ${s}s + kiểm đếm ${T.tallySec}s), chuyến xe cuối ${T.convoySec}s, danh hiệu ${T.resultsSec}s)${chk ? `<div>Băng chuyền: ${chk.plan.map(x => `vòng ${x.round} ${x.parcels} kiện`).join(' · ')}</div>` : ''}${warn.map(x => `<div class="warn">${esc(x)}</div>`).join('')}`;
  };
  const opts = () => ({ silent: true, rounds: val('rounds'), perRound: val('perRound'), speed: speed(), sortSec: val('sortSec'), levels: levels(), events: $('[data-s=events]', m.el).checked });
  const recheck = () => { clearTimeout(timer); timer = setTimeout(() => postCheck(setId, opts()).then(r => {
    chk = r; if (!r) return;
    $('#chkBox', m.el).innerHTML = `<b>${r.usable}</b> lô hàng dùng được · <b>${r.parcels}</b> kiện · ${Object.values(r.byType).filter(Boolean).length}/8 dạng nhiệm vụ${r.skipped.length ? ` · ${r.skipped.length} lô chưa dùng được` : ''} <button class="btn sm ghost" id="chkMore">Xem chi tiết</button>`;
    $('#chkMore', m.el).onclick = () => postCheck(setId, { ...opts(), silent: false });
    $('#mkRoom', m.el).disabled = !r.usable; $('#mkRoom', m.el).title = r.usable ? '' : 'Cần ít nhất 1 lô hàng';
    est();
  }), 250); };
  const sug = () => { $('[data-n=rounds]', m.el).value = P.suggestRounds(minutes(), val('sortSec')); est(); recheck(); };
  $$('[name=minutes]', m.el).forEach(r => r.onchange = sug);
  $('#minCustom', m.el).oninput = () => { $$('[name=minutes]', m.el).find(r => r.value === 'custom').checked = true; sug(); };
  $$('[data-n], [name=speed], [data-lv], [data-s=events]', m.el).forEach(i => i.addEventListener('change', () => { est(); recheck(); }));
  $$('[data-n]', m.el).forEach(i => i.addEventListener('input', est));
  $('[data-t=className]', m.el).value = localStorage.getItem('bd_class') || '';
  est(); recheck();
  $('#mkRoom', m.el).onclick = async () => {
    const settings = { minutes: minutes(), speed: speed(), levels: levels() };
    $$('[data-s]', m.el).forEach(c => { settings[c.dataset.s] = c.checked; });
    $$('[data-n]', m.el).forEach(c => { settings[c.dataset.n] = +c.value; });
    $$('[data-t]', m.el).forEach(c => { settings[c.dataset.t] = c.value.trim(); }); localStorage.setItem('bd_class', settings.className || '');
    const w = window.open('about:blank', '_blank');
    try { const r = await api('/api/rooms', { method: 'POST', body: { setId, settings } }); m.close(); const url = `/trinh-chieu?code=${r.code}`; if (w) w.location = url; else location.href = url; toast(`Đã tạo phòng ${r.code}`, 'ok'); loadActive(); }
    catch (e) { w?.close(); toast(e.message, 'err'); }
  };
}

// ---------- lịch sử ----------
async function renderHistory() {
  const list = await api('/api/sessions');
  app.innerHTML = `<h1>Lịch sử các buổi tổ chức</h1><div class="panel scroll"><table class="tbl"><tr><th>Thời gian</th><th>Bộ kiện hàng</th><th>Mã phòng</th><th>Học sinh</th><th>Trạng thái</th><th></th></tr>
    ${list.map(s => `<tr><td>${fmtTime(s.created_at)}</td><td>${esc(s.set_title)}</td><td>${s.code}</td><td>${s.players}</td><td>${s.live ? '<span class="badge l1">Đang mở</span>' : s.status === 'ended' ? '<span class="badge">Đã kết thúc</span>' : '<span class="badge">Chưa hoàn tất</span>'}</td>
      <td class="row" style="gap:4px;flex-wrap:nowrap">${s.live ? `<a class="btn sm green" href="/trinh-chieu?code=${s.code}" target="_blank">Trình chiếu</a>` : ''}<a class="btn sm" href="#bao-cao/${s.id}">${icon('report')} Báo cáo</a><button class="icon-btn danger" data-del="${s.id}">${icon('trash')}</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted">Chưa có buổi chơi nào.</td></tr>'}</table></div>`;
  $$('[data-del]').forEach(b => b.onclick = async () => { if (await confirmBox('Xóa vĩnh viễn buổi chơi và kết quả?', 'Xóa')) { await api(`/api/sessions/${b.dataset.del}`, { method: 'DELETE' }); renderHistory(); } });
}

// ---------- báo cáo ----------
async function renderReport(id) {
  let r; try { r = await api(`/api/sessions/${id}/report`); } catch (e) { toast(e.message, 'err'); return; }
  const s = r.summary, g = r.game, st = g.settings;
  const bins = Array(10).fill(0); r.students.filter(p => p.attempts).forEach(p => { bins[Math.min(9, Math.floor(p.accuracy / 10))]++; }); const bmax = Math.max(1, ...bins);
  const bar = (v) => `<div class="hbar" style="margin:0"><span class="b" style="width:70px"><i style="width:${v}%;background:${v >= 70 ? '#3ddc84' : v >= 40 ? '#ffd36b' : '#ff6b7a'}"></i></span>${v}%</div>`;
  app.innerHTML = `<div class="row between"><div><a href="#lich-su" class="muted">← Lịch sử</a><h1 style="margin-top:4px">Báo cáo: ${esc(r.session.title)}</h1><div class="muted">${fmtTime(r.session.started_at || r.session.created_at)} • mã ${r.session.code}${st.className ? ` • lớp ${esc(st.className)}` : ''} • ${st.rounds || '?'} vòng • băng chuyền ${esc(st.speed)} • ${st.sortSec}s/vòng${st.levels?.length ? ` • ${st.levels.map(esc).join(', ')}` : ''}</div></div>
    <div class="row"><a class="btn sm green" href="/api/sessions/${id}/export.xlsx">${icon('download')} Excel</a><a class="btn sm blue" href="/api/sessions/${id}/export.csv">${icon('download')} CSV</a><a class="btn sm red" href="/api/sessions/${id}/export.pdf">${icon('download')} PDF</a></div></div>
    <div class="tiles"><div class="panel tile"><b>${s.players}</b>học sinh</div><div class="panel tile"><b>${s.rounds}</b>vòng · ${s.ships} lô hàng</div><div class="panel tile"><b>${s.rate}%</b>kiện giao đúng (${s.delivered}/${s.attempts})</div><div class="panel tile"><b>${s.firstRate}%</b>đúng ngay lần đầu</div><div class="panel tile"><b>${s.fixed}</b>kiện sửa lại đúng · ${s.wrong} lần giao nhầm</div><div class="panel tile"><b>${s.avgScore}</b>điểm trung bình</div><div class="panel tile"><b style="font-size:1.05rem;line-height:1.25">${esc(g.classTitle || '-')}</b>danh hiệu tập thể</div></div>
    ${g.titles.length ? `<div class="panel" style="margin-top:14px"><h3>Danh hiệu</h3><div class="row">${g.titles.map(t => `<span class="badge gold">${esc(t.name)}: <b>${esc(t.player || '')}</b></span>`).join('')}</div></div>` : ''}
    <div class="grid2"><div class="panel"><h3>Phân bố độ chính xác của học sinh</h3><div class="chart-bars">${bins.map((v, i) => `<div class="c"><b>${v || ''}</b><i style="height:${v / bmax * 140}px"></i><span>${i * 10}-${i * 10 + 10}%</span></div>`).join('')}</div></div>
      <div class="panel"><h3>Kiến thức lớp còn nhầm lẫn – cần củng cố</h3>${r.confusions.length ? r.confusions.map(c => `<div class="conf-row"><div class="small"><b>#${c.number} ${esc(c.text.slice(0, 120))}</b> → cổng đúng: <b>${esc(c.answer)}</b> · ${c.rate}% đúng</div>${c.confused ? `<div class="small">Hay nhầm sang: ${esc(c.confused)}</div>` : ''}${c.explanation ? `<div class="small muted">${esc(c.explanation.slice(0, 220))}</div>` : ''}</div>`).join('') : '<p class="muted">Lớp phân loại đúng hầu hết các kiện hàng.</p>'}</div></div>
    <div class="panel scroll" style="margin-top:14px"><h3>Kết quả từng học sinh</h3><table class="tbl"><tr><th>#</th><th>Họ tên</th><th>Mã HS</th><th>Nhân vật</th><th>Điểm</th><th>Giao đúng</th><th>Đúng ngay</th><th>Sửa lại đúng</th><th>Giao nhầm</th><th>Robot giao hộ</th><th>Độ chính xác</th><th>Chuỗi</th><th>Danh hiệu</th></tr>
      ${r.students.map(p => `<tr><td>${p.rank}</td><td>${esc(p.name)}</td><td>${esc(p.studentCode || '')}</td><td class="small">${esc(p.avatarName)}</td><td><b>${p.score}</b></td><td>${p.delivered}/${p.total}</td><td>${p.first}</td><td>${p.fixed}</td><td>${p.wrong}</td><td>${p.robot}</td><td>${bar(p.accuracy)}</td><td>${p.bestStreak}</td><td class="small">${p.titles.map(t => `<span class="badge gold">${esc(t)}</span>`).join(' ')}</td></tr>`).join('') || '<tr><td colspan="13" class="muted">Chưa có học sinh.</td></tr>'}</table></div>
    <div class="panel scroll" style="margin-top:14px"><h3>Thống kê theo lô hàng</h3><table class="tbl"><tr><th>#</th><th>Vòng</th><th>Dạng</th><th>Nội dung</th><th>Cổng</th><th>Kiện</th><th>Đúng ngay</th><th>Sửa đúng</th><th>Robot</th><th>Tỉ lệ</th></tr>
      ${r.ships.map(c => `<tr><td>${c.number}</td><td>${c.round}</td><td class="small">${esc(c.task)}</td><td class="small">${esc(c.text.slice(0, 140))}</td><td class="small">${esc(c.gates)}</td><td>${c.parcels}</td><td>${c.first}</td><td>${c.fixed}</td><td>${c.robot}</td><td>${bar(c.rate)}</td></tr>`).join('') || '<tr><td colspan="10" class="muted">Chưa có lô hàng nào.</td></tr>'}</table></div>
    <div class="panel scroll" style="margin-top:14px;max-height:480px"><h3>Thống kê theo kiện hàng</h3><table class="tbl"><tr><th>#</th><th>Kiện hàng</th><th>Cổng đúng</th><th>Đúng ngay</th><th>Sửa đúng</th><th>Hay nhầm sang</th><th>Tỉ lệ</th></tr>
      ${r.parcels.map(c => `<tr><td>${c.number}</td><td class="small">${esc(c.text.slice(0, 140))}</td><td class="small"><b>${esc(c.answer)}</b></td><td>${c.first}</td><td>${c.fixed}</td><td class="small">${esc(c.confused)}</td><td>${bar(c.rate)}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Chưa có kiện hàng.</td></tr>'}</table></div>
    <div class="panel scroll" style="margin-top:14px"><h3>Các vòng</h3><table class="tbl"><tr><th>Vòng</th><th>Tên vòng</th><th>Tình huống</th><th>Lô hàng</th></tr>${r.rounds.map(x => `<tr><td>${x.round}</td><td>${esc(x.name)}</td><td class="small">${esc(x.event)}</td><td class="small">${esc(x.items)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Chưa có vòng nào.</td></tr>'}</table></div>
    <div class="panel scroll" style="margin-top:14px;max-height:480px"><h3>Chi tiết giao hàng <small class="muted">(cổng học sinh đã chọn theo thứ tự)</small></h3><table class="tbl"><tr><th>Học sinh</th><th>Vòng</th><th>#</th><th>Kiện hàng</th><th>Cổng đúng</th><th>Đã giao</th><th>Kết quả</th></tr>
      ${r.detail.slice(0, 600).map(x => `<tr><td>${esc(x.player)}</td><td>${esc(x.round)}</td><td>${x.number}</td><td class="small">${esc(x.parcel)}</td><td class="small">${esc(x.correct)}</td><td class="small">${esc(x.tries)}</td><td>${x.result === 'Đúng ngay' ? '<span class="badge l1">Đúng ngay</span>' : x.result === 'Sửa đúng' ? '<span class="badge l2">Sửa đúng</span>' : `<span class="badge warn-b">${esc(x.result)}</span>`}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Chưa có lượt giao hàng.</td></tr>'}</table>${r.detail.length > 600 ? `<p class="muted small">Hiển thị 600/${r.detail.length} dòng – tải Excel để xem đầy đủ.</p>` : ''}</div>`;
  renderMath(app);
}

// ---------- tài khoản ----------
function renderAccount() {
  app.innerHTML = `<h1>Tài khoản giáo viên</h1><div class="grid2"><form class="panel stack" id="pf"><h3>Thông tin</h3><div><label class="f">Email</label><input class="input" value="${esc(me.email)}" disabled></div><div><label class="f">Họ tên</label><input class="input" name="name" value="${esc(me.name)}"></div><div><label class="f">Trường</label><input class="input" name="school" value="${esc(me.school || '')}"></div><button class="btn gold">Lưu thông tin</button></form>
    <form class="panel stack" id="pw"><h3>Đổi mật khẩu</h3><div><label class="f">Mật khẩu hiện tại</label><input class="input" type="password" name="password" required></div><div><label class="f">Mật khẩu mới</label><input class="input" type="password" name="newPassword" minlength="6" required></div><button class="btn blue">Đổi mật khẩu</button></form></div>
    <div class="panel" style="margin-top:14px"><h3>Bảo vệ thông tin học sinh</h3><p class="muted">Học sinh không cần tài khoản. Hệ thống chỉ lưu họ tên, mã học sinh (nếu có) và kết quả giao hàng; chỉ giáo viên tạo phòng mới xem được báo cáo. Thầy cô có thể xóa vĩnh viễn một buổi chơi trong mục Lịch sử.</p></div>`;
  $('#pf').onsubmit = async (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); try { await api('/api/auth/me', { method: 'PUT', body: f }); me = await api('/api/auth/me'); toast('Đã lưu', 'ok'); route(); } catch (err) { toast(err.message, 'err'); } };
  $('#pw').onsubmit = async (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); try { await api('/api/auth/me', { method: 'PUT', body: f }); toast('Đã đổi mật khẩu', 'ok'); e.target.reset(); } catch (err) { toast(err.message, 'err'); } };
}

boot();
