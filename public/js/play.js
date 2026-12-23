// Thiết bị học sinh – Bưu Điện Náo Loạn: vào phòng không cần tài khoản, chọn nhân viên giao hàng.
// Mỗi ca: kiện hàng chạy trên băng chuyền của bàn phân loại riêng → đọc nhãn → kéo thả (hoặc chạm) vào đúng cổng / xe tải.
// Máy chủ chấm ngay. Giao nhầm: kiện quay về KHU KIỂM TRA để em sửa lại (số lần theo cài đặt); hết lượt thì robot giao giúp
// và cho xem cổng đúng + giải thích. Không ai bị loại. Đáp án chỉ được gửi về khi kiện hàng đã xử lý xong.
import { io } from '/socket.io/socket.io.esm.min.js';
import * as P from './shared/post.mjs';
import { $, $$, esc, api, toast, renderMath, icon, rich, mediaHtml } from './common.js';
import { sfx, playMusic, ensureAudio, audioSettings, setMuted, setVolume, setCalm } from './audio.js';
import { avatarSvg, itemSvg, COLORS } from './art.js';
import { DepotStage, drawParcel, DOCK_COLORS } from './depot.js';

const qs = new URLSearchParams(location.search);
let code = qs.get('code') || ''; const practice = qs.get('tuhoc') || qs.get('practice') || '';
let sock = null, myKey = null, me = null, ph = null, offset = 0, finalData = null, tallyData = null, scene = null;
let stn = null, curId = null, sel = new Set(), sending = false, lastTick = -1, roundSig = '', fbk = null, beltAt = 0, toldLoop = false;
const scanned = new Set();     // kiện bí mật đã quét (theo id)
const keyFor = (c) => `bd_key_${c}`;
const serverNow = () => Date.now() + offset;

const soundIcon = () => { $('#btnSound').innerHTML = icon(audioSettings.muted ? 'mute' : 'sound'); }; soundIcon();
$('#btnSettings').innerHTML = icon('settings');
$('#btnSound').onclick = () => { ensureAudio(); setMuted(!audioSettings.muted); soundIcon(); };
$('#btnSettings').onclick = openSettings;
$('#sheetX').onclick = () => $('#sheet').classList.add('hidden');

// ================= Tham gia =================
$('#inCode').value = code;
$('#btnCode').onclick = checkCode;
$('#inCode').addEventListener('keydown', e => { if (e.key === 'Enter') checkCode(); });
let roomInfo = null; let look = JSON.parse(localStorage.getItem('bd_look') || 'null') || { avatar: P.AVATAR_KEYS[Math.floor(Math.random() * P.AVATAR_KEYS.length)], color: Math.floor(Math.random() * COLORS.length) };
if (!P.AVATARS[look.avatar]) look.avatar = P.AVATAR_KEYS[0];
async function checkCode() {
  ensureAudio();
  code = $('#inCode').value.replace(/\D/g, '');
  if (code.length !== 6) return toast('Mã phòng gồm 6 chữ số', 'err');
  const r = await api(`/api/public/room/${code}`).catch(() => ({}));
  if (!r.exists) return toast('Không tìm thấy phòng. Kiểm tra lại mã nhé.', 'err');
  history.replaceState(null, '', `/play?code=${code}`);
  if (localStorage.getItem(keyFor(code))) return connect({ key: localStorage.getItem(keyFor(code)) });
  if (r.locked) return toast('Phòng đã khóa. Nhờ thầy cô mở khóa nhé.', 'err');
  roomInfo = r; showProfile();
}
function showProfile() {
  $('#stepCode').classList.add('hidden'); $('#stepHero').classList.remove('hidden');
  $('#roomTitle').textContent = roomInfo?.title || '';
  if (roomInfo?.requireStudentCode) { $('#codeLbl').textContent = 'Mã học sinh (bắt buộc)'; $('#inSid').placeholder = 'Nhập mã học sinh'; }
  $('#inName').value = $('#inName').value || localStorage.getItem('bd_name') || '';
  renderLook();
}
function renderLook() {
  $('#avGrid').innerHTML = P.AVATAR_KEYS.map(k => `<button type="button" class="av ${look.avatar === k ? 'on' : ''}" data-a="${k}">${avatarSvg(k, 58, COLORS[look.color])}<span>${esc(P.AVATARS[k].name)}</span><small>${esc(P.AVATARS[k].role || '')}</small></button>`).join('');
  $('#colGrid').innerHTML = COLORS.map((c, i) => `<button type="button" class="${look.color === i ? 'on' : ''}" data-c="${i}" style="background:${c}" aria-label="Màu ${i + 1}"></button>`).join('');
  $$('#avGrid .av').forEach(b => b.onclick = () => { look.avatar = b.dataset.a; sfx.select(); renderLook(); });
  $$('#colGrid button').forEach(b => b.onclick = () => { look.color = +b.dataset.c; sfx.select(); renderLook(); });
}
if (practice) api(`/api/practice/${encodeURIComponent(practice)}`).then(p => { roomInfo = { title: `Tự luyện: ${p.title}` }; showProfile(); }).catch(e => toast(e.message, 'err'));
else if (code.length === 6) checkCode();
$('#btnJoin').onclick = () => {
  ensureAudio();
  const name = $('#inName').value.trim(); if (!name) return toast('Em hãy nhập tên hoặc biệt danh nhé', 'err');
  if (roomInfo?.requireStudentCode && !$('#inSid').value.trim()) return toast('Em hãy nhập mã học sinh', 'err');
  localStorage.setItem('bd_name', name); localStorage.setItem('bd_look', JSON.stringify(look));
  if (practice) return connect({ solo: true, name, look, studentCode: $('#inSid').value.trim() });
  connect({ name, studentCode: $('#inSid').value.trim(), look });
};

function connect(data) {
  if (sock) sock.disconnect();
  sock = io({ transports: ['websocket', 'polling'], reconnectionDelay: 500, reconnectionDelayMax: 3000 });
  let first = true;
  sock.on('connect', () => {
    if (data.solo) {
      if (!first) { showOverlay(`<div class="panel post-panel center"><h2>Mất kết nối</h2><p>Buổi tự luyện đã dừng. Em hãy bắt đầu lại nhé.</p><button class="btn neon" onclick="location.reload()">Chơi lại</button></div>`); return; }
      sock.emit('solo:join', { practiceCode: practice, name: data.name, look: data.look, studentCode: data.studentCode }, (r) => { if (r.error) { toast(r.error, 'err'); return; } myKey = r.key; enterGame(); setTimeout(() => sock.emit('solo:start', null, () => {}), 1200); });
      first = false; return;
    }
    const payload = first ? { code, ...data } : { code, key: myKey };
    sock.emit('player:join', payload, (r) => {
      if (r.error) { if (data.key && first) { localStorage.removeItem(keyFor(code)); location.reload(); return; } toast(r.error, 'err'); return; }
      myKey = r.key; localStorage.setItem(keyFor(code), r.key); if (first) enterGame(); else toast('Đã kết nối lại – điểm và kiện hàng của em vẫn còn nguyên', 'ok');
      first = false;
    });
  });
  sock.on('disconnect', () => { if (ph?.phase !== 'ended') toast('Mất kết nối… đang thử kết nối lại', 'err'); });
  sock.on('kicked', (d) => { localStorage.removeItem(keyFor(code)); showOverlay(`<div class="panel post-panel center"><h2>Đã rời phòng</h2><p>${esc(d.reason)}</p><button class="btn neon" onclick="location.href='/play'">Tham gia lại</button></div>`); sock.disconnect(); });
  sock.on('phase', onPhase);
  sock.on('self', onSelf);
  sock.on('notice', onNotice);
  sock.on('tally', (d) => { tallyData = d; if (ph?.phase === 'tally') showTally(); });
  sock.on('final', (d) => { finalData = d; if (ph && ['convoy', 'results', 'ended'].includes(ph.phase)) phaseView(ph, false); });
}
function enterGame() {
  $('#joinView').classList.add('hidden'); $('#gameView').classList.remove('hidden'); playMusic('lobby');
  if (!scene) scene = new DepotStage($('#sceneCanvas'), { mode: 'phone' });
  requestAnimationFrame(beltLoop);
}

// ================= Dữ liệu cá nhân =================
function onSelf(s) {
  if (s.serverNow) offset = s.serverNow - Date.now();
  const first = !me; me = s; stn = s.station; renderStats();
  if (first && ph?.phase === 'lobby') showOverlay(lobbyHtml(), 'lobby');
  if (stn) { const sig = stn.round + '|' + stn.phase; if (sig !== roundSig) { roundSig = sig; if (stn.phase === 'sort') { curId = null; sel.clear(); fbk = null; } } }
  if (stn && ph && ['brief', 'sort'].includes(ph.phase)) renderStation();
}
function renderStats() {
  if (!me) return;
  $('#hStats').innerHTML = `<span class="chip-s" title="Điểm">${icon('star')}<b>${me.score}</b></span><span class="chip-s" title="Kiện giao đúng">${icon('box')}<b>${me.delivered}</b></span>${me.streak >= 2 ? `<span class="chip-s hot" title="Chuỗi giao đúng">${icon('bolt')}<b>${me.streak}</b></span>` : ''}`;
}

// ================= Giai đoạn =================
let timerTick = null;
function onPhase(p) {
  if (p.serverNow) offset = p.serverNow - Date.now();
  const prev = ph; ph = p; const changed = !prev || prev.phase !== p.phase || prev.round !== p.round;
  phaseView(p, changed);
}
function phaseView(p, changed) {
  document.body.dataset.phase = p.phase; document.body.dataset.round = p.roundKey || '';
  $('#hRound').textContent = p.total && p.round && ['brief', 'sort', 'tally'].includes(p.phase) ? `Vòng ${Math.min(p.round, p.total)}/${p.total}` : '';
  $('#hPhase').textContent = p.paused ? 'Tạm dừng' : (['brief', 'sort', 'tally'].includes(p.phase) && p.roundName ? p.roundName : (P.PHASES[p.phase] || p.name || ''));
  clearInterval(timerTick); lastTick = -1;
  const tt = () => {
    const until = p.phase === 'sort' && stn?.until ? stn.until : p.until;
    const l = until && !p.paused ? Math.max(0, Math.ceil((until - serverNow()) / 1000)) : null;
    const show = l != null && ['lobby', 'intro', 'brief', 'sort', 'tally'].includes(p.phase);
    $('#hTimer').textContent = show ? `${l}s` : ''; $('#hTimer').classList.toggle('low', show && l <= 10 && p.phase === 'sort');
    if (show && l <= 5 && l > 0 && l !== lastTick && p.phase === 'sort') { lastTick = l; sfx.tick(); }
    const bar = $('#tBar'); if (bar && until) bar.style.width = `${Math.max(0, Math.min(100, (until - serverNow()) / (p.phase === 'sort' ? sortSpanMs : 5000) * 100))}%`;
  };
  tt(); timerTick = setInterval(tt, 250);
  const showScene = ['lobby', 'intro', 'convoy', 'results', 'ended'].includes(p.phase);
  $('#scene').classList.toggle('hidden', !showScene); scene?.setSleep(!showScene);
  if (scene && changed) scene.setPhase(p.phase, { round: p.round, total: p.total, roundKey: p.roundKey, roundName: p.roundName, convoy: p.convoy });
  $('#station').classList.toggle('hidden', !['brief', 'sort'].includes(p.phase) || p.paused);
  if (p.paused) { showOverlay(`<div class="panel post-panel center"><h2>${icon('pause')} Tạm dừng</h2><p>Thầy cô đang tạm dừng ca giao hàng. Kiện hàng và điểm của em vẫn được giữ nguyên.</p></div>`, 'pause'); playMusic('lobby'); return; }
  switch (p.phase) {
    case 'lobby': showOverlay(lobbyHtml(), 'lobby'); playMusic('lobby'); break;
    case 'intro': if (changed) sfx.fanfare(); showOverlay(introHtml(p), 'intro'); playMusic('lobby'); break;
    case 'brief': hideOverlay(); playMusic('work'); if (changed) { sfx.whoosh(); vibrate(25); } renderStation(); break;
    case 'sort': hideOverlay(); playMusic(p.roundKey === 'secret' ? 'secret' : 'work'); if (changed) { sfx.belt(); vibrate([30, 40, 30]); beltAt = performance.now(); sortSpanMs = Math.max(15000, (p.sort?.until || p.until) - serverNow()); } renderStation(); break;
    case 'tally': playMusic('lobby'); if (changed) sfx.reveal?.(); showTally(); break;
    case 'convoy': playMusic('final'); if (changed) { sfx.engine(2); setTimeout(() => { if (ph?.phase === 'convoy') playMusic('convoy'); }, 4800); } showConvoyCard(); break;
    case 'results': case 'ended': if (changed) { sfx.victory(); setTimeout(() => sfx.applause(2), 800); } playMusic('results'); if (finalData) showFinal(); else showOverlay(`<div class="panel post-panel center"><h2>Đang tổng kết…</h2></div>`, 'final'); break;
  }
}
let sortSpanMs = 62000;
function lobbyHtml() {
  const m = me;
  return `<div class="panel post-panel center lobby-card"><div class="me-av">${m ? avatarSvg(m.look.avatar, 92, COLORS[m.look.color ?? 0], m.items) : ''}</div>
    <h2>${m ? esc(m.name) : 'Đã vào ca'}</h2><p>Em đã nhận bàn phân loại! Khi băng chuyền chạy, hãy <b>đọc nhãn</b> từng kiện hàng rồi <b>kéo</b> (hoặc chạm) vào <b>đúng cổng</b>.</p>
    <div class="rule-mini"><span>${icon('target')} Đúng ngay lần đầu được nhiều điểm nhất</span><span>${icon('refresh')} Giao nhầm thì hàng quay về khu kiểm tra để sửa</span><span>${icon('heart')} Không ai bị loại</span></div>
    <p class="muted small">Chờ thầy cô mở cửa trung tâm giao hàng nhé…</p></div>`;
}
function introHtml(p) {
  const plan = (p.intro?.plan || []).map(x => `<li><b>Vòng ${x.round}: ${esc(x.name)}</b> – ${esc(x.desc || '')} <small>(${x.parcels} kiện)</small></li>`).join('');
  return `<div class="panel post-panel center intro-card"><h2>Giao hàng siêu tốc!</h2>
    <ol class="how"><li><b>Đọc nhãn</b> kiện hàng trên băng chuyền.</li><li><b>Kéo kiện</b> thả vào cổng đúng – hoặc chạm vào cổng.</li><li>Câu nhiều đáp án: <b>chọn nhiều cổng</b> rồi bấm <b>Giao hàng</b>.</li><li>Giao nhầm? Kiện về <b>khu kiểm tra</b> – em sửa lại được.</li></ol>
    ${plan ? `<ul class="plan-list">${plan}</ul>` : ''}</div>`;
}

// ================= Bàn phân loại =================
function pending() { return stn ? stn.queue.filter(it => !it.done) : []; }
function itemOf(id) { return stn?.queue.find(it => it.id === id); }
function shipOf(it) { return stn?.ships[it.si]; }
// chọn kiện kế tiếp: kiện mới trước, kiện ở khu kiểm tra (đã giao nhầm) sau
function pickNext(skipId) {
  const list = stn.queue; if (!list.length) return null;
  const start = Math.max(0, list.findIndex(x => x.id === skipId));
  const order = list.slice(start + 1).concat(list.slice(0, start + 1));
  return (order.find(x => !x.done && !x.tries.length && x.id !== skipId) || order.find(x => !x.done && x.id !== skipId) || order.find(x => !x.done) || null)?.id ?? null;
}
function renderStation() {
  const box = $('#station'); if (!stn) { box.innerHTML = `<div class="panel post-panel center"><h3>Đang chuẩn bị băng chuyền…</h3></div>`; return; }
  if (ph?.phase === 'brief' || stn.phase === 'brief') return renderBrief(box);
  if (!box.querySelector('#beltCv')) {
    box.innerHTML = `<div class="st-head r-${esc(stn.key)}"><b>${esc(stn.name)}</b><span>${esc(P.roundInfo(stn.round - 1).desc)}</span><div class="tbar"><i id="tBar"></i></div></div>
      <div class="belt-box"><canvas id="beltCv"></canvas><div class="belt-tag" id="beltTag"></div></div>
      <div id="parcelArea"></div><div id="gateArea" class="gates"></div><div id="queueArea" class="q-chips"></div>`;
  }
  if (!curId || !itemOf(curId) || (itemOf(curId).done && !(fbk && fbk.id === curId))) curId = pickNext(curId && itemOf(curId)?.done ? curId : null) ?? (pending()[0]?.id || null);
  renderParcel(); renderGates(); renderQueue();
}
function renderBrief(box) {
  box.innerHTML = `<div class="st-head r-${esc(stn.key)}"><b>Vòng ${stn.round}: ${esc(stn.name)}</b><span>${esc(P.roundInfo(stn.round - 1).desc)}</span><div class="tbar"><i id="tBar"></i></div></div>
    <div class="panel post-panel brief"><h3>${icon('book')} Đọc trước các lô hàng của ca này</h3>
      ${stn.ships.map((s, i) => `<div class="brief-ship"><span class="task-chip">${esc(s.task)}</span><div class="rich">${rich(s.head || 'Phân loại các kiện hàng vào đúng cổng')}</div>${s.media ? mediaHtml(s.media) : ''}
        <div class="gate-chips">${s.gates.map((g, k) => `<span style="--gc:${DOCK_COLORS[k % 6]}">${g.image ? `<img src="${esc(g.image)}" alt="">` : ''}${rich(g.label, { inline: true })}</span>`).join('')}</div>${s.multi ? `<small class="multi-note">${icon('check')} Mỗi kiện có thể thuộc nhiều cổng – chọn đủ rồi bấm Giao hàng</small>` : ''}</div>`).join('')}
      <p class="center muted">${stn.queue.length} kiện hàng đang trên đường tới. Băng chuyền sắp chạy!</p></div>`;
  renderMath(box);
}
function renderParcel() {
  const area = $('#parcelArea'); if (!area) return;
  const it = itemOf(curId);
  if (!it) {
    const ok = stn.queue.filter(x => x.ok).length;
    area.innerHTML = `<div class="parcel done-all"><h3>${icon('trophy')} Em đã xử lý hết ${stn.queue.length} kiện hàng!</h3><p>Giao đúng <b>${ok}</b>/${stn.queue.length} kiện. Chờ cả lớp hoàn thành ca này nhé.</p>${stn.queue.filter(x => !x.ok && x.done).length ? '<p class="muted small">Kiện robot giao giúp sẽ được giải thích ở phần kiểm đếm.</p>' : ''}</div>`;
    return;
  }
  const s = shipOf(it); const secretLock = stn.secret && !scanned.has(it.id) && !it.done && !it.tries.length;
  const f = fbk && fbk.id === it.id ? fbk : null;
  const tag = it.tries.length && !it.done ? `<div class="ret-tag">${icon('refresh')} Hàng trả về – khu kiểm tra · còn ${Math.max(0, s.maxTries - it.tries.length)} lần sửa</div>` : '';
  area.innerHTML = `<div class="parcel ${it.golden ? 'golden' : ''} ${secretLock ? 'sealed' : ''} ${f ? (f.correct ? 'res-ok' : f.done ? 'res-robot' : 'res-bad') : ''}" id="pCard" style="--pc:${['#d4a373', '#e9c46a', '#f4a261', '#90be6d', '#8ecae6', '#cdb4db'][it.si % 6]}">
    <div class="p-head"><span class="task-chip">${esc(s.task)}</span><small>Lô ${it.si + 1}</small>${it.golden ? `<span class="gold-chip">${icon('star')} Kiện vàng bí mật</span>` : ''}</div>
    ${s.head ? `<div class="p-q rich">${rich(s.head)}</div>` : ''}
    ${s.media && s.head ? `<div class="p-media">${mediaHtml(s.media)}</div>` : ''}
    <div class="p-label">${secretLock ? `<div class="seal"><b>KIỆN NIÊM PHONG</b><span>Quét mã để xem bên trong</span><button class="btn neon" id="btnScan">${icon('scan')} Quét mã</button></div>`
      : `<div class="barcode" aria-hidden="true"></div><div class="p-text rich">${it.image ? `<img class="p-img" src="${esc(it.image)}" alt="Hình kiện hàng">` : ''}${rich(it.text || '')}</div>${it.media ? `<div class="p-media">${mediaHtml(it.media)}</div>` : ''}`}</div>
    ${tag}
    ${f ? fbHtml(f, s) : (!secretLock ? `<div class="p-hint">${s.multi ? `${icon('check')} Chọn <b>tất cả</b> cổng đúng rồi bấm <b>Giao hàng</b>` : `${icon('truck')} Kéo kiện vào cổng đúng – hoặc chạm vào cổng`}</div>` : '')}
  </div>`;
  renderMath(area);
  $('#btnScan')?.addEventListener('click', () => { sfx.scan(); const card = $('#pCard'); card.classList.add('scanning'); setTimeout(() => { scanned.add(it.id); renderParcel(); renderGates(); }, 650); });
  if (!secretLock && !f && !s.multi) bindDrag($('#pCard'), it);
  $('#btnNext')?.addEventListener('click', () => { fbk = null; curId = pickNext(it.id); renderParcel(); renderGates(); renderQueue(); });
  beltAt = performance.now();
}
function fbHtml(f, s) {
  const gname = (gs) => (gs || []).map(g => s.gates.find(x => x.g === g)?.label || '').join(' + ');
  const exp = f.explanation ? `<div class="explain">${icon('book')}<div><b>Giải thích</b><span class="rich">${rich(f.explanation)}</span></div></div>` : '';
  if (f.correct) return `<div class="fb ok"><b>${icon('check')} ${esc(f.message)}</b><span class="pts">+${f.points} điểm</span>${f.item ? `<span class="item-won">${itemSvg(f.item, 26)} Nhận trang bị: ${esc(P.ITEMS[f.item]?.name || '')}</span>` : ''}${f.golden ? '<span class="item-won">Kiện vàng đã giao!</span>' : ''}</div>${exp}<button class="btn neon" id="btnNext">Kiện tiếp theo ${icon('next')}</button>`;
  if (f.done) return `<div class="fb robot"><b>${icon('x')} ${esc(f.message)}</b><span>Cổng đúng: <b class="rich">${rich(gname(f.correctGates), { inline: true })}</b></span></div>${exp}<button class="btn neon" id="btnNext">Kiện tiếp theo ${icon('next')}</button>`;
  return `<div class="fb bad"><b>${icon('x')} ${esc(f.message)}</b><span>Em đã giao vào: ${rich(gname(f.wrong), { inline: true })}</span></div><button class="btn gold" id="btnNext">${pending().length > 1 ? 'Để sau – kiện tiếp theo' : 'Sửa lại ngay'} ${icon('next')}</button>`;
}
function renderGates() {
  const area = $('#gateArea'); if (!area) return;
  const it = itemOf(curId); if (!it || it.done || (fbk && fbk.id === it.id && (fbk.correct || fbk.done))) { area.innerHTML = ''; return; }
  const s = shipOf(it); const lock = stn.secret && !scanned.has(it.id) && !it.tries.length;
  const tried = (g) => it.tries.some(t => !s.multi && t.length === 1 && t[0] === g);
  area.className = `gates n${Math.min(6, s.gates.length)} ${s.multi ? 'multi' : ''}`;
  area.innerHTML = s.gates.map((g, k) => `<button class="gate ${sel.has(g.g) ? 'on' : ''} ${tried(g.g) ? 'tried' : ''}" data-g="${g.g}" style="--gc:${DOCK_COLORS[k % 6]}" ${lock || tried(g.g) || sending ? 'disabled' : ''}>
      <span class="g-door"><i></i><i></i><i></i></span>${g.image ? `<img src="${esc(g.image)}" alt="">` : ''}<span class="g-lbl rich">${rich(g.label, { inline: true })}</span>${tried(g.g) ? '<em>Đã thử</em>' : ''}</button>`).join('')
    + (s.multi ? `<button class="btn neon send-multi" id="btnSend" ${!sel.size || lock || sending ? 'disabled' : ''}>${icon('truck')} Giao hàng (${sel.size} cổng)</button>` : '');
  renderMath(area);
  $$('#gateArea .gate').forEach(b => b.onclick = () => {
    const g = +b.dataset.g;
    if (s.multi) { if (sel.has(g)) sel.delete(g); else sel.add(g); sfx.select(); renderGates(); return; }
    deliver(it, [g], b);
  });
  $('#btnSend')?.addEventListener('click', () => deliver(it, [...sel], $('#btnSend')));
}
function renderQueue() {
  const area = $('#queueArea'); if (!area) return;
  area.innerHTML = `<small>Kiện hàng của em:</small>` + stn.queue.map((x, i) => `<button class="qc ${x.id === curId ? 'cur' : ''} ${x.ok ? 'ok' : x.done ? 'robot' : x.tries.length ? 'ret' : ''} ${x.golden ? 'gold' : ''}" data-id="${x.id}" title="${x.ok ? 'Đã giao đúng' : x.done ? 'Robot đã giao giúp' : x.tries.length ? 'Ở khu kiểm tra – cần sửa' : 'Chưa giao'}">${x.ok ? '✓' : x.done ? '•' : x.tries.length ? '↺' : i + 1}</button>`).join('');
  $$('#queueArea .qc').forEach(b => b.onclick = () => { const it = itemOf(b.dataset.id); if (!it) return; fbk = it.done ? fbk : null; curId = it.id; sel.clear(); sfx.grab(); renderParcel(); renderGates(); renderQueue(); });
}
// kéo kiện hàng thả vào cổng
function bindDrag(card, it) {
  if (!card) return;
  const handle = card.querySelector('.p-label') || card;
  handle.style.touchAction = 'none';
  let ghost = null, sx = 0, sy = 0, moved = false, over = null;
  handle.addEventListener('pointerdown', (e) => {
    if (sending || e.button > 0) return; sx = e.clientX; sy = e.clientY; moved = false; handle.setPointerCapture(e.pointerId);
    const move = (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moved && Math.hypot(dx, dy) > 8) { moved = true; sfx.grab(); ghost = document.createElement('div'); ghost.className = 'drag-ghost'; ghost.innerHTML = `<canvas width="120" height="90"></canvas><span>${esc(P.plain(it.text || 'Kiện hàng').slice(0, 40))}</span>`; document.body.appendChild(ghost); const c = ghost.querySelector('canvas').getContext('2d'); drawParcel(c, 60, 50, 1.2, it.si % 6, '#d4a373', 0, { golden: it.golden }); card.classList.add('lifted'); }
      if (!moved) return;
      ghost.style.transform = `translate(${ev.clientX - 60}px, ${ev.clientY - 60}px) rotate(${Math.max(-12, Math.min(12, dx / 20))}deg)`;
      ghost.style.visibility = 'hidden'; const el = document.elementFromPoint(ev.clientX, ev.clientY); ghost.style.visibility = '';
      const g = el && el.closest ? el.closest('.gate:not([disabled])') : null;
      if (g !== over) { over?.classList.remove('over'); over = g; over?.classList.add('over'); if (g) vibrate(8); }
    };
    const up = () => {
      handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up);
      card.classList.remove('lifted');
      if (ghost) { ghost.remove(); ghost = null; }
      if (over) { const g = +over.dataset.g; over.classList.remove('over'); const b = over; over = null; deliver(it, [g], b); } else if (moved) sfx.drop();
    };
    handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);
  });
}
function deliver(it, gates, btn) {
  if (sending || !stn) return;
  if (!gates.length) return toast('Em hãy chọn cổng giao hàng', 'err');
  sending = true; btn?.classList.add('busy');
  sock.emit('player:deliver', { round: stn.round, pid: it.id, gates }, (r) => {
    sending = false; btn?.classList.remove('busy');
    if (!r || r.error) { toast(r?.error || 'Chưa giao được, thử lại nhé', 'err'); renderGates(); return; }
    it.tries = it.tries.concat([gates]); it.ok = r.correct; it.done = r.done; if (r.done) { it.correct = r.correctGates || gates; it.explanation = r.explanation; }
    if (r.correct) it.pts = r.points;
    me.score = r.score; me.delivered = r.delivered; me.streak = r.streak; if (r.item) me.items = (me.items || []).concat(r.item); renderStats();
    sel.clear(); fbk = { id: it.id, ...r };
    if (r.correct) { sfx.deliver(); vibrate(30); flyTruck(btn); if (r.item) setTimeout(() => sfx.item(), 400); if (r.golden) burst('gold', `<b>KIỆN VÀNG!</b>`); }
    else if (r.done) { sfx.wrong(); vibrate([60, 40, 60]); }
    else { sfx.wrong(); setTimeout(() => sfx.returnBack(), 350); vibrate([60, 40, 60]); $('#pCard')?.classList.add('shake'); }
    renderParcel(); renderGates(); renderQueue();
    // giao đúng: tự chuyển sang kiện kế tiếp sau một nhịp ngắn (nếu không có lời giải thích dài)
    if (r.correct && !r.explanation) { const id = it.id; setTimeout(() => { if (fbk && fbk.id === id) { fbk = null; curId = pickNext(id); renderParcel(); renderGates(); renderQueue(); } }, 1300); }
  });
}
function flyTruck(btn) {
  if (!btn || audioSettings.calm) return; const r = btn.getBoundingClientRect(); const el = document.createElement('div'); el.className = 'fly-truck'; el.innerHTML = icon('truck'); el.style.left = r.left + r.width / 2 - 20 + 'px'; el.style.top = r.top + 4 + 'px'; document.body.appendChild(el); setTimeout(() => el.remove(), 1200);
}

// ================= Băng chuyền (canvas) =================
const beltFx = { shake: 0, rain: [] };
function beltLoop() {
  requestAnimationFrame(beltLoop);
  const cv = $('#beltCv'); if (!cv || !stn || ph?.phase !== 'sort' || document.hidden) return;
  const r = cv.getBoundingClientRect(); const dpr = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  const c = cv.getContext('2d'); const w = cv.width / dpr, h = cv.height / dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const now = performance.now(); const t = now / 1000; const dir = stn.reverse ? -1 : 1;
  const span = (stn.belt || 10) * 1000; const it = itemOf(curId);
  // kiện chạy qua cửa quét; hết thời gian thì vòng lại cuối băng (không trừ điểm)
  const busy = sending || (fbk && fbk.id === curId) || sel.size || (it && it.tries.length) || document.querySelector('.drag-ghost');
  if (busy) beltAt = Math.max(beltAt, now - span * 0.5);
  let k = (now - beltAt) / span;
  if (k >= 1 && it && !it.done && pending().length > 1 && !busy) { const nx = pickNext(it.id); if (nx && nx !== it.id) { curId = nx; sel.clear(); renderParcel(); renderGates(); renderQueue(); if (!toldLoop) { toldLoop = true; toast('Kiện hàng vòng lại cuối băng chuyền – không bị trừ điểm. Em có thể chạm số kiện để chọn lại.', ''); } } beltAt = now; k = 0; }
  k = Math.min(1, k);
  beltFx.shake = Math.max(0, beltFx.shake - 0.02);
  c.save(); if (beltFx.shake > 0 && !audioSettings.calm) c.translate((Math.random() - 0.5) * 8 * beltFx.shake, 0);
  c.fillStyle = '#fde68a'; c.fillRect(0, 0, w, h);
  const by = h * 0.62;
  c.fillStyle = '#1f2937'; c.fillRect(0, by - 14, w, 28); c.fillStyle = '#475569'; c.fillRect(0, by + 14, w, 8);
  const off = (t * 60 * dir) % 24; c.strokeStyle = '#4b5563'; c.lineWidth = 2; for (let x = off - 24; x < w + 24; x += 24) { c.beginPath(); c.moveTo(x, by - 13); c.lineTo(x - 3, by + 13); c.stroke(); }
  c.fillStyle = 'rgba(250,204,21,.9)'; for (let x = 30; x < w; x += 90) { c.beginPath(); c.moveTo(x + 9 * dir, by + 18); c.lineTo(x - 5 * dir, by + 14); c.lineTo(x - 5 * dir, by + 22); c.fill(); }
  // cửa quét
  const sx = w / 2; c.fillStyle = '#0ea5e9'; c.fillRect(sx - 46, by - 74, 10, 70); c.fillRect(sx + 36, by - 74, 10, 70); c.fillRect(sx - 50, by - 82, 100, 12);
  const sy = by - 66 + ((Math.sin(t * 3) + 1) / 2) * 52; c.strokeStyle = 'rgba(239,68,68,.85)'; c.lineWidth = 2; c.beginPath(); c.moveTo(sx - 36, sy); c.lineTo(sx + 36, sy); c.stroke();
  // khu kiểm tra
  const nRet = stn.queue.filter(x => !x.done && x.tries.length).length;
  c.fillStyle = 'rgba(250,204,21,.6)'; c.fillRect(w - 64, 6, 58, 34); c.strokeStyle = '#a16207'; c.lineWidth = 2; c.strokeRect(w - 64, 6, 58, 34);
  c.fillStyle = '#713f12'; c.font = '800 10px "Baloo 2", system-ui'; c.textAlign = 'center'; c.fillText('KIỂM TRA', w - 35, 18); c.font = '900 14px "Baloo 2", system-ui'; c.fillText(String(nRet), w - 35, 34);
  // kiện hàng hiện tại
  if (it) {
    const x = dir > 0 ? lerp(-30, w + 30, k) : lerp(w + 30, -30, k); const px = it.tries.length || busy ? sx : x;
    drawParcel(c, px, by - 26 + Math.sin(t * 8) * 1.5, 1.15, it.si % 6, ['#d4a373', '#e9c46a', '#f4a261', '#90be6d', '#8ecae6', '#cdb4db'][it.si % 6], 0, { golden: it.golden, t, mark: it.done ? (it.ok ? 'ok' : 'bad') : null });
  }
  // các kiện còn lại xếp hàng phía sau
  const rest = pending().filter(x => x.id !== curId).slice(0, 6);
  rest.forEach((x, i) => drawParcel(c, dir > 0 ? 30 + i * 34 : w - 30 - i * 34, by - 20, 0.55, x.si % 6, '#c08552', 0, { golden: x.golden, t }));
  // mưa kiện / đổ thùng
  beltFx.rain = beltFx.rain.filter(p => p.y < h + 30); for (const p of beltFx.rain) { p.vy += 0.4; p.y += p.vy; p.x += p.vx; p.r += 0.1; drawParcel(c, p.x, p.y, 0.5, p.k, p.col, p.r); }
  c.restore();
  const tag = $('#beltTag'); if (tag) { const done = stn.queue.filter(x => x.done).length; tag.textContent = `${stn.reverse ? 'Băng chuyền chạy ngược! · ' : ''}Đã xử lý ${done}/${stn.queue.length} kiện`; }
}
const lerp = (a, b, k) => a + (b - a) * k;
function onNotice(n) {
  if (n.kind === 'event') {
    toast(n.text, 'ok');
    if (n.key === 'spill' || n.key === 'rain') { beltFx.shake = 1; for (let i = 0; i < (n.key === 'rain' ? 16 : 8); i++) beltFx.rain.push({ x: Math.random() * 360, y: -20 - Math.random() * 60, vx: (Math.random() - 0.5) * 2, vy: Math.random() * 2, k: i % 6, col: ['#d4a373', '#e9c46a', '#f4a261', '#90be6d'][i % 4], r: 0 }); sfx[n.key](); }
    if (n.key === 'giant') { sfx.giant(); burst('fun', '<b>XE TẢI KHỔNG LỒ!</b>'); }
    if (n.key === 'reverse') { sfx.reverse(); burst('warn', '<b>BĂNG CHUYỀN CHẠY NGƯỢC!</b>'); if (stn) stn.reverse = true; }
    if (n.key === 'secret') { sfx.magic(); burst('gold', '<b>KIỆN HÀNG BÍ MẬT!</b>'); }
  } else if (n.kind === 'finalrun') { sfx.horn(); burst('warn', `<b>CHUYẾN XE CUỐI CÙNG!</b><small>Giao nốt các kiện hàng nào</small>`); playMusic('final'); vibrate([40, 40, 40]); }
  else toast(n.text, '');
}

// ================= Kiểm đếm, đoàn xe, kết quả =================
function showTally() {
  const d = tallyData;
  if (!d || d.round !== ph?.round) { showOverlay(`<div class="panel post-panel center"><h2>Kiểm đếm cuối ca</h2><p class="muted">Xem màn hình lớn nhé!</p></div>`, 'tally'); return; }
  const lb = ph.leaderboard;
  showOverlay(`<div class="panel post-panel center tally-card"><small class="muted">Kiểm đếm cuối ca · Vòng ${d.round}</small><h2>${esc(d.name)}</h2>
    <div class="t-big"><b>${d.ok}</b><span>/${d.total} kiện giao đúng</span></div>
    <div class="fstats"><span>Đúng ngay <b>${d.first}</b></span><span>Sửa đúng <b>${d.fixed}</b></span><span>Robot giao giúp <b>${d.robot}</b></span>${d.none ? `<span>Chưa giao <b>${d.none}</b></span>` : ''}<span>Điểm ca này <b>+${d.points}</b></span></div>
    ${d.review?.length ? `<h3>Kiện cần nhớ lại</h3><div class="rv-list">${d.review.map(x => `<div class="rv"><div class="rich">${x.image ? `<img src="${esc(x.image)}" alt="">` : ''}${rich(x.text || '', { inline: true })}</div><div>→ <b class="rich">${rich(x.correct, { inline: true })}</b>${x.wrong ? ` <small class="no">(em chọn: ${rich(x.wrong, { inline: true })})</small>` : ''}</div>${x.explanation ? `<small class="muted rich">${rich(x.explanation, { inline: true })}</small>` : ''}</div>`).join('')}</div>` : `<p class="ok-txt">${icon('trophy')} Tuyệt vời! Không có kiện nào bị nhầm.</p>`}
    ${lb?.length ? `<h3>Bảng xếp hạng</h3><div class="mini-lb">${lb.map(x => `<div class="${x.id === me?.id ? 'me' : ''}"><b>${x.rank}</b>${avatarSvg(x.avatar, 24, COLORS[x.color ?? 0])}<span>${esc(x.name)}</span><em>${x.score}</em></div>`).join('')}</div>` : ''}</div>`, 'tally');
  renderMath($('#ov'));
}
function showConvoyCard() {
  const d = finalData;
  showOverlay(`<div class="convoy-card"><b>${icon('truck')} Đoàn xe xuất phát!</b>${d ? `<span>Xe của em chở <b>${d.delivered}</b> kiện hàng giao đúng</span>` : '<span>Các xe tải chở kiện hàng giao đúng đang lên đường</span>'}</div>`, 'convoy');
}
function showFinal() {
  const d = finalData; if (!d) return;
  showOverlay(`<div class="panel post-panel center final-card"><div class="me-av">${avatarSvg(d.avatar, 100, COLORS[d.color ?? 0], d.items)}</div>
    <h2>${esc(d.name)}</h2>
    ${d.titles?.length ? `<div class="titles">${d.titles.map(t => `<span class="title-badge">${icon('trophy')} ${esc(t)}</span>`).join('')}</div>` : ''}
    <div class="fstats"><span>Điểm <b>${d.score}</b></span><span>Hạng <b>${d.rank}</b>/${d.players}</span><span>Giao đúng <b>${d.delivered}</b>/${d.total}</span><span>Đúng ngay <b>${d.first}</b></span><span>Sửa đúng <b>${d.fixed}</b></span><span>Chính xác <b>${d.accuracy}%</b></span>${d.golden ? `<span>Kiện vàng <b>${d.golden}</b></span>` : ''}</div>
    ${d.items?.length ? `<div class="items">${d.items.map(k => `<span>${itemSvg(k, 20)} ${esc(P.ITEMS[k]?.name || k)}</span>`).join('')}</div>` : ''}
    ${d.rounds?.length ? `<h3>Nhật ký giao hàng</h3><div class="fx-list">${d.rounds.map(x => `<div class="fx-row ${x.ok === x.total ? 'ok' : ''}"><i></i><span>Vòng ${x.round}: ${esc(x.name)}</span><b>${x.ok}/${x.total}</b></div>`).join('')}</div>` : ''}
    <p class="muted">${esc(d.classTitle || '')} · Cả lớp giao đúng ${d.classRate}%</p>
    ${practice ? `<button class="btn neon" onclick="location.reload()">Luyện tiếp</button>` : ''}</div>`, 'final');
}
function burst(kind, html) { const b = $('#burst'); b.className = 'burst ' + kind; b.innerHTML = html; void b.offsetWidth; b.classList.add('show'); clearTimeout(burst.t); burst.t = setTimeout(() => b.classList.add('hidden'), 1900); }
function showOverlay(html, cls = '') { const o = $('#ov'); o.className = 'overlay ' + cls; o.innerHTML = html; o.classList.remove('hidden'); o.scrollTop = 0; }
function hideOverlay() { $('#ov').classList.add('hidden'); }
function vibrate(ms) { try { if (!audioSettings.calm) navigator.vibrate?.(ms); } catch { /* bỏ qua */ } }
function openSettings() {
  const s = audioSettings; $('#sheet').classList.remove('hidden');
  $('#sheetBody').innerHTML = `<h2>Cài đặt</h2>
    <label class="f">Âm lượng nhạc nền</label><input type="range" min="0" max="1" step="0.05" value="${s.music}" id="stMusic">
    <label class="f">Âm lượng hiệu ứng</label><input type="range" min="0" max="1" step="0.05" value="${s.sfx}" id="stSfx">
    <label class="tog"><input type="checkbox" id="stCalm" ${s.calm ? 'checked' : ''}> Giảm hiệu ứng nhấp nháy và rung</label>`;
  $('#stMusic').oninput = (e) => { ensureAudio(); setVolume('music', +e.target.value); };
  $('#stSfx').oninput = (e) => { ensureAudio(); setVolume('sfx', +e.target.value); sfx.select(); };
  $('#stCalm').onchange = (e) => { setCalm(e.target.checked); document.body.classList.toggle('calm', e.target.checked); };
}
document.body.classList.toggle('calm', !!audioSettings.calm);
