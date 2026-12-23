// Màn hình trình chiếu – Bưu Điện Náo Loạn: trung tâm giao hàng toàn màn hình, robot điều phối Tem-Tem dẫn chương trình
// (giọng đọc tiếng Việt nếu máy có). Khi đang phân loại, màn hình lớn chỉ hiện các lô hàng và tiến độ cả lớp – KHÔNG lộ đáp án.
// Kiểm đếm cuối ca mới hiện cổng đúng, tỉ lệ đúng từng kiện và các nhầm lẫn thường gặp (ẩn danh).
// Cuối trận: đoàn xe xuất phát qua thành phố, rồi trao 4 danh hiệu.
import { io } from '/socket.io/socket.io.esm.min.js';
import * as P from './shared/post.mjs';
import { $, $$, esc, api, toast, icon, copyText, rich, renderMath, confirmBox, mediaHtml } from './common.js';
import { sfx, playMusic, audioSettings, setMuted, setVolume, ensureAudio, speak, stopSpeak, setVoice, hasVoice } from './audio.js';
import { avatarSvg, COLORS } from './art.js';
import { DepotStage, DOCK_COLORS } from './depot.js';

const code = new URLSearchParams(location.search).get('code');
if (!code) location.href = '/giao-vien';
let st = null, ph = null, offset = 0, info = null, roster = [], timerInt = null, lastTick = -1, sideSig = '', finalMusic = null;
const serverNow = () => Date.now() + offset;
const nameOf = (id) => st?.players.find(p => p.id === id)?.name || roster.find(p => p.id === id)?.name || '';

const stage = new DepotStage($('#stageCanvas'), { mode: 'host' });
function botRead(text, bubble = true) {
  const t = P.speakable(text); if (!t) return;
  if (bubble) stage.say(t.length > 130 ? t.slice(0, 127).replace(/\s+\S*$/, '') + '…' : t, Math.min(9000, 1500 + t.length * 55));
  speak(t, { onStart: () => { stage.bot.talkUntil = performance.now() + 60000; }, onEnd: () => { stage.bot.talkUntil = 0; } });
}

// ================= Kết nối & điều khiển âm thanh =================
const soundIco = () => { $('#bSound').innerHTML = icon(audioSettings.muted ? 'mute' : 'sound'); }; soundIco();
const voiceIco = () => { $('#bVoice').innerHTML = icon('mic'); $('#bVoice').classList.toggle('off', !audioSettings.voice); $('#bVoice').title = audioSettings.voice ? 'Giọng robot điều phối: bật' : 'Giọng robot điều phối: tắt'; }; voiceIco();
$('#bSound').onclick = () => { ensureAudio(); setMuted(!audioSettings.muted); soundIco(); if (audioSettings.muted) stopSpeak(); };
$('#bVoice').onclick = () => { setVoice(!audioSettings.voice); voiceIco(); if (audioSettings.voice && !hasVoice()) toast('Máy này chưa có giọng đọc tiếng Việt – robot sẽ nói bằng bong bóng chữ.', ''); };
$('#bVol').value = audioSettings.music; $('#bVol').oninput = (e) => { ensureAudio(); setVolume('music', +e.target.value); };
$('#bFull').innerHTML = icon('full'); $('#bFull').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); };
document.addEventListener('pointerdown', () => { ensureAudio(); if (ph) musicFor(ph); }, { once: true });

const socket = io({ transports: ['websocket', 'polling'] });
socket.on('connect', () => socket.emit('host:join', code, (r) => { if (r?.error) { toast(r.error, 'err'); setTimeout(() => { location.href = '/giao-vien'; }, 2000); } }));
socket.on('disconnect', () => toast('Mất kết nối máy chủ – đang kết nối lại…', 'err'));
api(`/api/rooms/${code}/info`).then(r => { info = r; $('#qrImg').src = r.qr; $('#qrBig').src = r.qr; $('#joinHost').textContent = r.url.replace(/^https?:\/\//, '').replace(/\?.*/, ''); $('#bigCode').textContent = r.code; $('#qrCode2').textContent = r.code; $('#tCode').textContent = r.code; }).catch(e => toast(e.message, 'err'));
$('#bQrBig').onclick = () => $('#qrFull').classList.remove('hidden');
$('#qrFull').onclick = () => $('#qrFull').classList.add('hidden');
$('#bCopy').onclick = () => { if (info) copyText(info.url).then(() => toast('Đã sao chép đường link', 'ok')); };

socket.on('state', (s) => {
  const prevN = st?.players.length || 0; st = s;
  $('#tPlayers').textContent = s.connectedCount; $('#tDel').textContent = s.delivered;
  if (s.players.length > prevN && s.phase === 'lobby') sfx.pop();
  renderLobby(); renderControls();
  stage.setRoster(s.players.map(p => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color, items: p.items, connected: p.connected })));
  if (['brief', 'sort'].includes(s.phase) && s.round_) { setDocks(s.round_); renderSide(s.round_); }
});
socket.on('roster', (l) => { roster = l; renderLobby(); });
socket.on('phase', (p) => { const prev = ph; ph = p; offset = p.serverNow - Date.now(); onPhase(p, prev); });
socket.on('fx', (e) => {
  stage.fx(e);
  if (e.type === 'join') feed(`${e.name} đã nhận bàn phân loại`, 'ok');
  else if (e.type === 'event') { feed(e.line, 'event'); botRead(e.line, false); }
  else if (e.type === 'finalrun') { feed(e.line, 'event'); botRead(e.line, false); playMusic('final'); }
  else if (e.type === 'deliver' && e.golden && e.ok) feed('Một kiện hàng vàng bí mật vừa được giao đúng!', 'ok');
});

// ================= Giai đoạn =================
function musicFor(p) {
  if (p.paused) return playMusic('lobby');
  const key = p.roundKey;
  const m = { lobby: 'lobby', intro: 'lobby', brief: 'work', sort: key === 'secret' ? 'secret' : 'work', tally: 'lobby', convoy: finalMusic || 'final', results: 'results', ended: 'results' }[p.phase] ?? null;
  playMusic(m);
}
function setDocks(h) { const seen = []; for (const s of h.ships) for (const g of s.gates) if (!seen.includes(g) && seen.length < 6) seen.push(g); stage.setDocks(seen); }
function onPhase(p, prev) {
  const changed = !prev || prev.phase !== p.phase || prev.round !== p.round;
  document.body.dataset.phase = p.phase; document.body.dataset.round = p.roundKey || '';
  $('#tPhase').textContent = p.paused ? 'Tạm dừng' : (P.PHASES[p.phase] || p.name || '');
  $('#tRound').textContent = p.total && p.round && ['brief', 'sort', 'tally'].includes(p.phase) ? `Vòng ${Math.min(p.round, p.total)}/${p.total} · ${p.roundName || ''}` : '';
  ['lobby', 'intro', 'side', 'results'].forEach(id => $('#' + id).classList.add('hidden'));
  if (p.host) setDocks(p.host);
  if (changed) stage.setPhase(p.phase, { round: p.round, total: p.total, roundKey: p.roundKey, roundName: p.roundName, convoy: p.convoy });
  stage.setPanel(['brief', 'sort', 'tally'].includes(p.phase) ? 0.36 : 0);
  if (changed && p.phase === 'convoy') { finalMusic = 'final'; setTimeout(() => { finalMusic = 'convoy'; if (ph?.phase === 'convoy') playMusic('convoy'); }, 4800); }
  if (p.phase !== 'convoy') finalMusic = null;
  musicFor(p);
  clearInterval(timerInt); lastTick = -1;
  const tick = () => {
    const l = p.until && !p.paused ? Math.max(0, Math.ceil((p.until - serverNow()) / 1000)) : null;
    const show = l != null && !['ended', 'convoy'].includes(p.phase);
    $('#tTimerBox').classList.toggle('hidden', !show); $('#tTimer').textContent = l ?? '';
    $('#tTimerBox').classList.toggle('low', show && l <= 10 && p.phase === 'sort');
    if (show && l <= 5 && l > 0 && l !== lastTick && p.phase === 'sort') { lastTick = l; sfx.tick(); }
  };
  tick(); timerInt = setInterval(tick, 250);
  renderControls();
  if (p.paused) stage.say('Tạm dừng một chút nhé, các nhân viên giao hàng!', 3000);
  switch (p.phase) {
    case 'lobby': $('#lobby').classList.remove('hidden'); renderLobby(); if (changed) stage.say('Chào mừng đến Bưu Điện Náo Loạn! Quét mã QR để nhận bàn phân loại nhé.', 6000); break;
    case 'intro': showIntro(p); if (changed) { sfx.fanfare(); setTimeout(() => botRead(P.MC_LINES.intro), 600); } break;
    case 'brief': case 'sort':
      $('#side').classList.remove('hidden'); sideSig = '';
      if (p.host) renderSide(p.host);
      if (changed && p.phase === 'brief') setTimeout(() => botRead(`Vòng ${p.round}: ${p.roundName}. ${P.MC_LINES.brief[(p.round - 1) % P.MC_LINES.brief.length]}`), 400);
      if (changed && p.phase === 'sort') { sfx.start(); botRead(p.sort?.line || 'Băng chuyền chạy!'); }
      break;
    case 'tally': $('#side').classList.remove('hidden'); if (p.tally) { showTally(p.tally); if (changed) readTally(p.tally); } break;
    case 'convoy': if (changed) setTimeout(() => botRead(p.convoy?.line || P.MC_LINES.convoy), 500); break;
    case 'results': case 'ended': showResults(p.results); if (changed && p.phase === 'results') { sfx.victory(); setTimeout(() => sfx.applause(2.5), 900); readTitles(p.results); } break;
  }
}
function showIntro(p) {
  const plan = (p.intro?.plan || []).map(x => `<div class="pl-step r-${esc(P.roundInfo(x.round - 1).key)}"><b>${x.round}</b><span>${esc(x.name)}</span><small>${x.parcels} kiện · ${x.shipments} lô</small>${x.event ? `<i>${esc(P.EVENTS[x.event]?.name || '')}</i>` : ''}</div>`).join('');
  $('#intro').classList.remove('hidden');
  $('#intro').innerHTML = `<div class="panel post-panel intro-panel"><h2>Giao hàng siêu tốc!</h2>
    <div class="rules4"><div>${icon('book')}<b>Đọc nhãn</b> kiện hàng trên băng chuyền</div><div>${icon('truck')}<b>Kéo thả</b> (hoặc chạm) kiện vào đúng cổng / xe tải</div><div>${icon('refresh')}<b>Giao nhầm?</b> Hàng quay về khu kiểm tra để em sửa lại</div><div>${icon('target')}<b>Chính xác</b> quan trọng hơn nhanh: đúng ngay lần đầu được nhiều điểm nhất</div></div>
    <p class="center">Không ai bị loại. Mỗi bạn một bàn phân loại riêng, thứ tự kiện hàng khác nhau.</p>
    ${plan ? `<div class="plan-row">${plan}</div>` : ''}</div>`;
}
// bảng bên phải khi đang phân loại: các lô hàng của ca + tiến độ cả lớp (không lộ đáp án)
function renderSide(h) {
  const sig = JSON.stringify([ph?.phase, h.round, h.doneP, h.ships.map(s => [s.progress.ok, s.progress.done, s.progress.tried])]);
  if (sig === sideSig) return; sideSig = sig;
  let ok = 0, tot = 0;
  const conn = Math.max(1, st?.connectedCount || 1);
  $('#side').innerHTML = `<div class="side-head"><b>${esc(h.name)} · Vòng ${h.round}</b><span>${esc(P.roundInfo(h.round - 1).desc)}</span></div>
    <div class="side-list">${h.ships.map((s, i) => { const pr = s.progress; ok += pr.ok; tot += pr.total;
      return `<div class="ship-card"><div class="sc-top"><span class="task-chip">${esc(s.task)}</span><small>Lô ${i + 1} · ${s.parcels} kiện</small></div>
        <div class="sc-q rich">${rich(s.head || '')}</div>
        <div class="gate-chips">${s.gates.map((g) => `<span style="--gc:${DOCK_COLORS[stage.dockIndex(g) % 6]}">${rich(g, { inline: true })}</span>`).join('')}</div>
        ${ph?.phase === 'sort' ? `<div class="sc-prog"><div><b>${pr.ok}</b><small>kiện giao đúng</small></div><div><b>${pr.first}</b><small>đúng ngay</small></div><div><b>${pr.wrong}</b><small>lượt giao nhầm</small></div></div><div class="st-prog"><i style="width:${pr.total ? pr.ok / pr.total * 100 : 0}%"></i></div>` : ''}
      </div>`; }).join('')}</div>
    ${ph?.phase === 'sort' ? `<div class="side-foot">${icon('users')} <b>${h.doneP}</b>/${conn} bạn đã xử lý xong tất cả kiện</div>` : `<div class="side-foot">${icon('box')} Băng chuyền sắp chạy – chuẩn bị nào!</div>`}`;
  renderMath($('#side'));
  stage.setProgress(tot ? ok / tot : 0);
}
// kiểm đếm cuối ca: cổng đúng của từng kiện, tỉ lệ đúng, nhầm lẫn thường gặp, giải thích
function showTally(t) {
  $('#side').innerHTML = `<div class="side-head"><b>Kiểm đếm cuối ca · Vòng ${t.round}</b><span>${esc(t.name)} – xem lại kiện hàng và cổng đúng</span></div>
    <div class="side-list">${t.ships.map(s => `<div class="ship-card tally"><div class="sc-top"><span class="task-chip">${esc(P.TASKS[s.type]?.short || '')}</span><b class="rate ${s.stats.rate >= 70 ? 'good' : s.stats.rate >= 40 ? 'mid' : 'low'}">${s.stats.rate}%</b></div>
      <div class="sc-q rich small">${rich(s.text || '')}</div>
      <div class="tally-list">${s.parcels.map(pc => `<div class="tl ${pc.rate >= 70 ? 'ok' : 'no'}"><span class="rich">${pc.image ? `<img src="${esc(pc.image)}" alt="">` : ''}${rich(pc.text || '', { inline: true })}</span><i>→</i><b class="rich">${rich(pc.ansText, { inline: true })}</b><em>${pc.attempted ? pc.rate + '%' : '–'}</em>${pc.confused ? `<small class="conf">Hay nhầm sang: ${esc(pc.confused.label)}</small>` : ''}</div>`).join('')}</div>
      ${s.explanation ? `<div class="rv-exp">${icon('book')} <span class="rich">${rich(s.explanation)}</span></div>` : ''}</div>`).join('')}</div>`;
  renderMath($('#side'));
}
function readTally(t) {
  let ok = 0, n = 0; let worst = null;
  for (const s of t.ships) { ok += s.stats.first + s.stats.fixed; n += s.stats.attempted; for (const pc of s.parcels) if (pc.confused && (!worst || pc.rate < worst.rate)) worst = pc; }
  const rate = n ? Math.round(ok / n * 100) : 0; const lines = rate >= 70 ? P.MC_LINES.good : P.MC_LINES.bad;
  let msg = `${P.MC_LINES.tally} Cả lớp giao đúng ${rate} phần trăm kiện hàng. ${rate >= 70 ? lines[t.round % lines.length] : 'Cùng xem lại các kiện hay nhầm nhé!'}`;
  if (worst) msg += ` Kiện ${P.speakable(worst.text).slice(0, 60)} đúng ra phải về ${P.speakable(worst.ansText)}.`;
  setTimeout(() => botRead(msg), 900);
}
function showResults(r) {
  if (!r) return;
  $('#results').classList.remove('hidden');
  const who = (p) => p ? `<div class="who">${avatarSvg(p.avatar, 66, COLORS[p.color ?? 0], p.items)}<b>${esc(p.name)}</b><small>${p.delivered} kiện đúng · ${p.accuracy}% chính xác</small></div>` : '<div class="who"><small>Chưa có</small></div>';
  $('#results').innerHTML = `<div class="panel post-panel res-panel"><small class="muted">Danh hiệu của trung tâm${r.className ? ` – lớp ${esc(r.className)}` : ''}</small><h2>${esc(r.classTitle)}</h2>
    <div class="big-rate"><b>${r.rate}%</b><span>kiện hàng giao đúng địa chỉ · ${r.totals.delivered} kiện · ${r.players} nhân viên</span></div>
    <div class="titles4">${r.titles.map((t, i) => `<div class="t4" style="--d:${i * 0.35}s">${icon('trophy')}<h3>${esc(t.name)}</h3>${who(t.player)}<p>${esc(t.desc)}</p></div>`).join('')}</div>
    <div class="res-cols"><div><h3>Bảng vàng giao hàng</h3>${(r.board || []).slice(0, 8).map((p, i) => `<div class="rteam" style="--tc:${COLORS[p.color ?? 0]}"><b>${i + 1}</b>${avatarSvg(p.avatar, 26, COLORS[p.color ?? 0])}<span>${esc(p.name)}</span><i>${p.delivered} kiện · ${p.accuracy}%</i><em>${p.score}</em></div>`).join('') || '<p class="muted">Chưa có điểm</p>'}</div>
    <div><h3>Cùng xem lại</h3>${(r.missed || []).slice(0, 5).map(m => `<div class="miss"><b class="rich">${rich(m.text || '', { inline: true })} → ${rich(m.ansText || '', { inline: true })}</b>${m.confused ? `<span>Hay nhầm sang: ${esc(m.confused.label)}</span>` : ''}<i>${m.rate}% đúng</i></div>`).join('') || '<p class="muted">Cả lớp không có kiện nào bị nhầm nhiều. Tuyệt vời!</p>'}</div></div></div>`;
  renderMath($('#results'));
}
function readTitles(r) {
  if (!r) return;
  const parts = r.titles.map(t => `${t.name}: ${t.player ? t.player.name : ''}`);
  setTimeout(() => botRead(`Xin chúc mừng các nhân viên giao hàng! ${parts.join('. ')}.`), 1400);
}
function renderLobby() {
  if (!st || st.phase !== 'lobby') return;
  const list = st.players;
  $('#plTitle').textContent = list.length ? `${list.length} nhân viên giao hàng đã vào ca` : 'Đang chờ các nhân viên giao hàng…';
  $('#estTxt').textContent = `${st.total} vòng · khoảng ${Math.round(st.estimateSec / 60)} phút`;
  $('#plist').innerHTML = list.map(p => `<button class="pl ${p.connected ? '' : 'off'}" data-id="${p.id}">${avatarSvg(p.avatar, 40, COLORS[p.color ?? 0], p.items)}<span>${esc(p.name)}</span></button>`).join('');
  $$('#plist .pl').forEach(b => b.onclick = async () => { if (await confirmBox(`Mời ${nameOf(+b.dataset.id)} ra khỏi phòng?`, 'Mời ra')) socket.emit('host:kick', +b.dataset.id); });
}
function feed(text, kind = '') {
  const f = $('#feed'); const top = f.firstElementChild;
  if (top && top.dataset.t === text && !top.classList.contains('out')) { const n = (+top.dataset.n || 1) + 1; top.dataset.n = n; top.textContent = `${text} ×${n}`; return; }
  const el = document.createElement('div'); el.className = 'feed-item ' + kind; el.textContent = text; el.dataset.t = text;
 f.prepend(el); while (f.children.length > 4) f.lastChild.remove();
  setTimeout(() => el.classList.add('out'), 5200); setTimeout(() => el.remove(), 6000);
}
function renderControls() {
  if (!st) return; const p = st.phase; const live = ['intro', 'brief', 'sort', 'tally', 'convoy'].includes(p);
  $('#cStart').classList.toggle('hidden', p !== 'lobby'); $('#cStart').disabled = st.players.length < 1 || st.usableCount < 1;
  $('#cStart').title = st.players.length < 1 ? 'Chưa có học sinh nào trong phòng' : st.usableCount < 1 ? 'Bộ câu hỏi chưa có kiện hàng dùng được' : '';
  $('#cLock').textContent = st.locked ? 'Mở khóa phòng' : 'Khóa phòng';
  $('#cLock').classList.toggle('hidden', ['results', 'ended'].includes(p));
  $('#cPause').classList.toggle('hidden', !['brief', 'sort', 'tally', 'convoy'].includes(p)); $('#cPause').textContent = st.paused ? 'Tiếp tục' : 'Tạm dừng';
  $('#cNext').classList.toggle('hidden', !live && p !== 'results');
  $('#cNext').textContent = { results: 'Kết thúc buổi chơi', intro: 'Bỏ qua giới thiệu', brief: 'Chạy băng chuyền ngay', sort: 'Kết thúc ca này', tally: 'Ca tiếp theo', convoy: 'Trao danh hiệu' }[p] || 'Bỏ qua bước này';
  $('#cExtend').classList.toggle('hidden', p !== 'sort' || st.paused);
  $('#cBoard').classList.toggle('hidden', p === 'lobby' || p === 'ended'); $('#cBoard').textContent = st.leaderboardVisible ? 'Ẩn xếp hạng trên máy HS' : 'Hiện xếp hạng trên máy HS';
  $('#cEnd').classList.toggle('hidden', !live || p === 'convoy');
  $('#cReport').classList.toggle('hidden', !['results', 'ended'].includes(p));
}
const Hx = (ev, arg) => new Promise(res => socket.emit(ev, arg, (r) => { if (r?.error) toast(r.error, 'err'); res(r); }));
$('#cStart').onclick = () => { ensureAudio(); Hx('host:start'); };
$('#cLock').onclick = () => Hx('host:lock', !st?.locked);
$('#cPause').onclick = () => Hx(st?.paused ? 'host:resume' : 'host:pause');
$('#cNext').onclick = () => Hx('host:next');
$('#cExtend').onclick = () => Hx('host:extend', 15);
$('#cBoard').onclick = () => Hx('host:leaderboard', !st?.leaderboardVisible);
$('#cEnd').onclick = async () => { if (await confirmBox('Kết thúc sớm? Điểm các em đã có được giữ nguyên, các vòng còn lại sẽ bỏ qua và chuyển sang chuyến xe cuối cùng.', 'Kết thúc')) Hx('host:end'); };
$('#cReport').onclick = () => { if (st?.sessionId) window.open(`/giao-vien#bao-cao/${st.sessionId}`, '_blank'); };
// tự ẩn bớt thanh điều khiển khi không dùng chuột
let idleT = null; const wake = () => { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => document.body.classList.add('idle'), 6000); };
['pointermove', 'keydown'].forEach(e => addEventListener(e, wake)); wake();
