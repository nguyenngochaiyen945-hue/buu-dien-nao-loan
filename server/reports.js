// Báo cáo kết quả Bưu Điện Náo Loạn: từng học sinh (kiện giao đúng, đúng ngay lần đầu, sửa đúng, giao nhầm, tỉ lệ chính xác),
// từng lô hàng (tỉ lệ đúng), từng kiện hàng (nhầm sang cổng nào nhiều nhất – kiến thức lớp còn nhầm lẫn), từng lượt giao;
// xuất Excel / CSV / PDF
'use strict';
const path = require('path');
const XLSX = require('xlsx');
const PDFDocument = require('pdfkit');
const { db } = require('./db');
const P = require('../public/js/shared/post.mjs');
const Q = require('./questions');

const plain = (s) => P.plain(s);
const js = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const taskName = (t) => P.TASKS[t]?.name || Q.TYPES[t] || t;

function buildReport(sessionId, teacherId) {
  const s = db.prepare('SELECT * FROM game_sessions WHERE id=? AND teacher_id=?').get(sessionId, teacherId);
  if (!s) return null;
  const settings = js(s.settings, {});
  const questions = js(s.questions_snapshot, []);
  const players = db.prepare('SELECT * FROM session_players WHERE session_id=? ORDER BY knowledge DESC, correct DESC, name').all(sessionId);
  const answers = db.prepare('SELECT * FROM answers WHERE session_id=? ORDER BY created_at').all(sessionId);
  const info = js(s.case_info || '{}', {}) || {};
  const titlesOf = new Map(); (info.titles || []).forEach(t => { if (!t.player) return; const a = titlesOf.get(t.player) || []; a.push(t.name); titlesOf.set(t.player, a); });
  const history = info.history || [];
  const totalParcels = history.reduce((a, h) => a + (h.ships || []).reduce((b, x) => b + (x.parcels || []).length, 0), 0);

  const students = players.map(p => {
    const d = js(p.race_detail || '{}', {}) || {};
    const look = js(p.hero || '{}', {}) || {};
    const delivered = p.correct || 0; const first = p.coins || 0; const fixed = p.popped || 0; const attempts = p.answered || 0;
    return {
      id: p.id, name: p.name, studentCode: p.student_code, avatar: look.avatar || '', avatarName: P.AVATARS[look.avatar]?.name || '',
      score: Math.round(p.knowledge || 0), delivered, first, fixed, wrong: p.wrong || 0, robot: p.energy || 0, missed: d.missed || 0, total: totalParcels,
      rate: totalParcels ? Math.round(delivered / totalParcels * 100) : 0, accuracy: attempts ? Math.round(first / attempts * 100) : 0, attempts,
      bestStreak: p.best_streak || 0, items: (d.items || []).map(k => P.ITEMS[k]?.name || k), titles: titlesOf.get(p.name) || [],
    };
  }).sort((a, b) => b.score - a.score || b.delivered - a.delivered).map((r, i) => ({ ...r, rank: i + 1 }));

  // thống kê từng lô hàng và từng kiện hàng
  const ships = []; const parcels = [];
  for (const h of history) for (const sh of h.ships || []) {
    const q = questions[sh.qi] || { type: sh.type, data: {} };
    ships.push({ number: sh.qi + 1, round: h.round, roundName: h.name || '', task: taskName(sh.type), text: plain(sh.text || q.data.text || ''), gates: (sh.gates || []).join(' | '), parcels: (sh.parcels || []).length,
      attempted: sh.stats.attempted, first: sh.stats.first, fixed: sh.stats.fixed, robot: sh.stats.robot, none: sh.stats.none, rate: sh.stats.rate, firstRate: sh.stats.firstRate, explanation: plain(sh.explanation || '') });
    for (const pc of sh.parcels || []) parcels.push({ number: sh.qi + 1, round: h.round, task: taskName(sh.type), text: plain(pc.text) || '(hình ảnh)', answer: pc.ansText, attempted: pc.attempted, first: pc.first, fixed: pc.fixed, robot: pc.robot, none: pc.none,
      rate: pc.rate, firstRate: pc.attempted ? Math.round(pc.first / pc.attempted * 100) : 0, confused: pc.confused ? `${pc.confused.label} (${pc.confused.n} lần)` : '', explanation: plain(sh.explanation || '') });
  }
  const confusions = parcels.filter(p => p.attempted && (p.rate < 70 || p.confused)).sort((a, b) => a.rate - b.rate).slice(0, 15);
  const pname = new Map(players.map(p => [p.id, p.name]));
  const detail = [];
  for (const a of answers) {
    const q = questions[a.q_index]; if (!q) continue; const sh = P.toShipment(q); if (!sh) continue;
    const list = js(a.answer, []) || [];
    for (const x of list) { const pc = sh.parcels[x.k]; if (!pc) continue;
      detail.push({ player: pname.get(a.player_id) || '', round: String(a.round).replace(/^v/, ''), number: a.q_index + 1, parcel: plain(pc.text).slice(0, 120) || '(hình ảnh)', correct: pc.ans.map(g => sh.gates[g]?.label).join(' + '),
        tries: (x.t || []).join(' → ') || '(chưa giao)', result: x.ok ? ((x.t || []).length === 1 ? 'Đúng ngay' : 'Sửa đúng') : (x.t || []).length ? 'Giao nhầm' : 'Chưa giao' }); }
  }
  const okAll = ships.reduce((x, e) => x + e.first + e.fixed, 0); const att = ships.reduce((x, e) => x + (e.attempted || 0), 0);
  const firstAll = ships.reduce((x, e) => x + e.first, 0);
  return {
    session: { id: s.id, code: s.code, title: s.set_title, created_at: s.created_at, started_at: s.started_at, ended_at: s.ended_at, status: s.status, minutes: settings.minutes },
    summary: { players: players.length, rounds: history.length, ships: ships.length, parcels: totalParcels, rate: att ? Math.round(okAll / att * 100) : 0, delivered: okAll, attempts: att,
      firstRate: att ? Math.round(firstAll / att * 100) : 0, fixed: students.reduce((a, b) => a + b.fixed, 0), wrong: students.reduce((a, b) => a + b.wrong, 0),
      avgScore: students.length ? Math.round(students.reduce((a, b) => a + b.score, 0) / students.length) : 0 },
    students, ships, parcels, confusions,
    rounds: history.map(h => ({ round: h.round, name: h.name || '', event: h.event ? (P.EVENTS[h.event]?.name || h.event) : '', items: (h.ships || []).map(c => `#${c.qi + 1} (${c.stats.rate}%)`).join(', ') })),
    game: { finished: s.status === 'ended' || !!info.summary, classTitle: info.summary ? info.summary.classTitle : '', titles: info.titles || [], trucks: info.summary ? info.summary.trucks || [] : [],
      settings: { minutes: settings.minutes, rounds: settings.rounds, sortSec: settings.sortSec, speed: P.SPEEDS[settings.speed]?.name || 'Vừa', maxTries: settings.maxTries, levels: (settings.levels || []).map(l => Q.LEVELS[l]), className: settings.className || '' } },
    detail,
  };
}

const fmtDate = (t) => t ? new Date(t).toLocaleString('vi-VN', { timeZone: process.env.TZ_DISPLAY || 'Asia/Ho_Chi_Minh' }) : '';

function studentsTable(r) {
  return [['Hạng', 'Họ tên', 'Mã HS', 'Nhân vật', 'Điểm', 'Kiện giao đúng', 'Tổng số kiện', 'Tỉ lệ giao đúng (%)', 'Đúng ngay lần đầu', 'Sửa lại đúng', 'Lần giao nhầm', 'Robot giao giúp', 'Chưa giao', 'Độ chính xác (%)', 'Chuỗi đúng dài nhất', 'Danh hiệu', 'Trang bị'],
    ...r.students.map(p => [p.rank, p.name, p.studentCode, p.avatarName, p.score, p.delivered, p.total, p.rate, p.first, p.fixed, p.wrong, p.robot, p.missed, p.accuracy, p.bestStreak, p.titles.join(', '), p.items.join(', ')])];
}

function toXlsx(r) {
  const wb = XLSX.utils.book_new(); const g = r.game;
  const info = [['BÁO CÁO KẾT QUẢ – BƯU ĐIỆN NÁO LOẠN – GIAO HÀNG SIÊU TỐC'], [], ['Bộ câu hỏi', r.session.title], ['Mã phòng', r.session.code], ['Lớp', g.settings.className], ['Thời gian', fmtDate(r.session.started_at || r.session.created_at)],
    ['Số học sinh', r.summary.players], ['Số vòng', r.summary.rounds], ['Số lô hàng / kiện hàng', `${r.summary.ships} / ${r.summary.parcels}`], ['Tốc độ băng chuyền', g.settings.speed],
    ['Tỉ lệ giao đúng của lớp (%)', r.summary.rate], ['Đúng ngay lần đầu (%)', r.summary.firstRate], ['Số kiện sửa lại đúng', r.summary.fixed], ['Số lần giao nhầm', r.summary.wrong], ['Điểm trung bình', r.summary.avgScore], ['Danh hiệu tập thể', g.classTitle],
    [], ['Danh hiệu', 'Học sinh'], ...g.titles.map(t => [t.name, t.player]),
    [], ['Kiến thức lớp còn nhầm lẫn', 'Cổng đúng', 'Hay nhầm sang', 'Tỉ lệ đúng (%)', 'Giải thích'], ...r.confusions.map(c => [`#${c.number} ${c.text}`, c.answer, c.confused, c.rate, c.explanation])];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(info), 'Tổng quan');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(studentsTable(r)), 'Học sinh');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Số', 'Vòng', 'Dạng nhiệm vụ', 'Nội dung', 'Các cổng', 'Số kiện', 'Lượt xử lý', 'Đúng ngay', 'Sửa đúng', 'Robot giao giúp', 'Chưa giao', 'Tỉ lệ đúng (%)', 'Đúng lần đầu (%)', 'Giải thích'],
    ...r.ships.map(c => [c.number, `${c.round} – ${c.roundName}`, c.task, c.text, c.gates, c.parcels, c.attempted, c.first, c.fixed, c.robot, c.none, c.rate, c.firstRate, c.explanation])]), 'Lô hàng');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Lô', 'Vòng', 'Kiện hàng', 'Cổng đúng', 'Lượt xử lý', 'Đúng ngay', 'Sửa đúng', 'Robot giao giúp', 'Tỉ lệ đúng (%)', 'Hay nhầm sang'],
    ...r.parcels.map(c => [c.number, c.round, c.text, c.answer, c.attempted, c.first, c.fixed, c.robot, c.rate, c.confused])]), 'Kiện hàng');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Vòng', 'Tên vòng', 'Tình huống bất ngờ (giải trí)', 'Lô hàng (tỉ lệ đúng)'], ...r.rounds.map(x => [x.round, x.name, x.event, x.items])]), 'Các vòng');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Học sinh', 'Vòng', 'Lô', 'Kiện hàng', 'Cổng đúng', 'Các lần giao', 'Kết quả'],
    ...r.detail.map(d => [d.player, d.round, d.number, d.parcel, d.correct, d.tries, d.result])]), 'Chi tiết giao hàng');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

function toCsv(r) {
  const rows = studentsTable(r);
  const esc = (v) => { const s = String(v ?? ''); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '\ufeff' + rows.map(row => row.map(esc).join(',')).join('\r\n');
}

function toPdf(r, res) {
  const fonts = path.join(__dirname, '..', 'fonts');
  const doc = new PDFDocument({ size: 'A4', margin: 40, info: { Title: 'Báo cáo Bưu Điện Náo Loạn' } });
  doc.registerFont('R', path.join(fonts, 'DejaVuSans.ttf'));
  doc.registerFont('B', path.join(fonts, 'DejaVuSans-Bold.ttf'));
  doc.pipe(res);
  const W = doc.page.width - 80; const g = r.game;
  doc.font('B').fontSize(16).fillColor('#c2410c').text('BÁO CÁO KẾT QUẢ – BƯU ĐIỆN NÁO LOẠN', { align: 'center' });
  doc.moveDown(0.3).font('R').fontSize(10).fillColor('#333')
    .text(`Bộ câu hỏi: ${r.session.title}   •   Mã phòng: ${r.session.code}${g.settings.className ? '   •   Lớp: ' + g.settings.className : ''}`, { align: 'center' })
    .text(`Thời gian: ${fmtDate(r.session.started_at || r.session.created_at)}`, { align: 'center' });
  doc.moveDown(0.8);
  const box = (label, val, x, y) => { doc.roundedRect(x, y, 120, 46, 6).fillAndStroke('#fff7ed', '#fdba74'); doc.fillColor('#c2410c').font('B').fontSize(16).text(val, x, y + 6, { width: 120, align: 'center' }); doc.font('R').fontSize(8).fillColor('#555').text(label, x, y + 29, { width: 120, align: 'center' }); };
  const y0 = doc.y;
  box('Học sinh / Kiện hàng', `${r.summary.players} / ${r.summary.parcels}`, 40, y0); box('Tỉ lệ giao đúng', r.summary.rate + '%', 170, y0); box('Đúng ngay lần đầu', r.summary.firstRate + '%', 300, y0); box('Kiện sửa lại đúng', String(r.summary.fixed), 430, y0);
  doc.y = y0 + 60;
  const table = (headers, widths, rows) => {
    const draw = (cells, bold, fill) => {
      const y = doc.y; const h = Math.max(16, ...cells.map((c2, i) => doc.font(bold ? 'B' : 'R').fontSize(8).heightOfString(String(c2), { width: widths[i] - 6 }) + 6));
      if (y + h > doc.page.height - 50) { doc.addPage(); return draw(cells, bold, fill); }
      if (fill) doc.rect(40, y, W, h).fill(fill);
      let x = 40; cells.forEach((c2, i) => { doc.fillColor('#222').font(bold ? 'B' : 'R').fontSize(8).text(String(c2), x + 3, y + 3, { width: widths[i] - 6 }); x += widths[i]; });
      doc.y = y + h; return null;
    };
    draw(headers, true, '#ffedd5'); rows.forEach((r2, i) => draw(r2, false, i % 2 ? '#fff7ed' : null));
  };
  const head = (t) => { doc.font('B').fontSize(12).fillColor('#222').text(t, 40); doc.moveDown(0.3); };
  if (g.titles.length) { head('Danh hiệu'); table(['Danh hiệu', 'Học sinh'], [200, 315], g.titles.map(t => [t.name, t.player])); doc.moveDown(0.8); }
  if (r.confusions.length) { head('Kiến thức lớp còn nhầm lẫn'); table(['Kiện hàng', 'Cổng đúng', 'Hay nhầm sang', 'Đúng'], [190, 120, 150, 55], r.confusions.map(c => [c.text.slice(0, 160), c.answer, c.confused, c.rate + '%'])); doc.moveDown(0.8); }
  head('Kết quả từng học sinh');
  table(['#', 'Họ tên', 'Điểm', 'Giao đúng', 'Lần đầu', 'Sửa đúng', 'Nhầm', 'Chính xác', 'Danh hiệu'], [24, 130, 42, 50, 45, 45, 40, 50, 89],
    r.students.map(p => [p.rank, p.name, p.score, `${p.delivered}/${p.total}`, p.first, p.fixed, p.wrong, p.accuracy + '%', p.titles.join(', ')]));
  doc.moveDown(0.8); head('Thống kê từng lô hàng');
  table(['#', 'Vòng', 'Dạng', 'Nội dung', 'Đúng', 'Lần đầu'], [24, 36, 90, 275, 45, 45], r.ships.map(c => [c.number, c.round, c.task, c.text.slice(0, 200), c.rate + '%', c.firstRate + '%']));
  doc.end();
}

module.exports = { buildReport, toXlsx, toCsv, toPdf };
