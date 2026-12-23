// Kiểm thử nhanh toàn hệ thống Bưu Điện Náo Loạn: khởi động máy chủ trên CSDL tạm, kiểm tra trang, tài khoản, bộ kiện hàng mẫu,
// 8 dạng nhiệm vụ → lô hàng, nhập Excel / Word, một buổi chơi trọn vẹn (chuẩn bị → phân loại → giao nhầm, sửa lại → kiểm đếm →
// chuyến xe cuối → danh hiệu), không lộ cổng đúng trước khi kiện giao xong, tạm dừng, kết nối lại, khóa phòng, phân quyền,
// báo cáo, xuất tệp, tự luyện.
// Chạy: npm test
'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { io } = require('socket.io-client');

const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://localhost:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-'));
let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('  ĐẠT  ', name); } else { fail++; console.log('  LỖI  ', name, extra); } };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
function client() {
  const c = { cookie: '' };
  c.http = async (p, opts = {}) => {
    const isForm = opts.body instanceof FormData;
    const r = await fetch(BASE + p, { method: opts.method || 'GET', headers: { ...(isForm ? {} : { 'Content-Type': 'application/json' }), cookie: c.cookie }, body: opts.body ? (isForm ? opts.body : JSON.stringify(opts.body)) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    const ct = r.headers.get('content-type') || '';
    return { status: r.status, ct, headers: r.headers, data: ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) };
  };
  return c;
}
const until = async (fn, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn()) return true; await sleep(60); } return false; };
const connect = async (extra = {}) => { const s = io(BASE, { transports: ['websocket'], forceNew: true, ...extra }); await new Promise(r => s.on('connect', r)); return s; };
const emit = (s, ev, arg) => new Promise((res) => { const t = setTimeout(() => res({ error: 'timeout' }), 6000); s.emit(ev, arg, (r) => { clearTimeout(t); res(r); }); });

let P;
// học sinh kiểm thử (chỉ dùng trong kiểm thử – phòng thật không bao giờ có học sinh ảo)
class Kid {
  constructor(name) { this.name = name; this.self = null; this.phase = null; this.final = null; this.leak = []; this.notices = []; this.tallies = []; this.kicked = null; this.last = 0; this.doneIds = new Set(); }
  async join(code, extra = {}) {
    this.s = await connect(); this.wire();
    const r = await emit(this.s, 'player:join', { code, name: this.name, look: { avatar: 'toc', color: 1 }, ...extra });
    if (r.ok) { this.key = r.key; this.id = r.playerId; this.code = code; }
    return r;
  }
  async rejoin() { this.s.close(); this.s = await connect(); this.wire(); return emit(this.s, 'player:join', { code: this.code, key: this.key }); }
  wire() {
    this.s.on('self', d => {
      this.self = d; const st = d.station;
      if (st) for (const it of st.queue) if (!it.done && (it.correct || it.explanation)) this.leak.push('queue:' + it.id);
      if (st && st.phase === 'brief' && st.queue.some(it => it.text)) this.leak.push('brief-text');
    });
    this.s.on('phase', d => { this.phase = d; if (d.host) this.leak.push('host-data'); });
    this.s.on('notice', d => this.notices.push(d));
    this.s.on('tally', d => this.tallies.push(d));
    this.s.on('final', d => { this.final = d; });
    this.s.on('kicked', d => { this.kicked = d; });
  }
  get st() { return this.self && this.self.station; }
  async deliver(round, pid, gates) { const w = 270 - (Date.now() - this.last); if (w > 0) await sleep(w); this.last = Date.now(); const r = await emit(this.s, 'player:deliver', { round, pid, gates }); if (r.ok) { this.score = r.score; if (r.done) this.doneIds.add(pid); } return r; }
}
// đáp án đúng của một kiện (bài kiểm thử dùng cùng mô-đun lô hàng với máy chủ, tra theo nội dung)
function answerBook(questions) {
  const book = new Map();
  for (const q of questions) { const sh = P.toShipment(q); if (!sh) continue; for (const pc of sh.parcels) book.set(`${sh.head}||${pc.text}||${pc.image || ''}`, pc.ans); }
  return (ship, it) => book.get(`${ship.head}||${it.text}||${it.image || ''}`);
}

async function main() {
  P = await import('../public/js/shared/post.mjs');
  const srv = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '../server/index.js')], { env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, DATABASE_URL: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  const sockets = [];
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch { } await sleep(150); }
    console.log('1. Máy chủ & trang');
    for (const p of ['/', '/giao-vien', '/play', '/tu-hoc', '/trinh-chieu', '/js/play.js', '/js/host.js', '/js/depot.js', '/js/art.js', '/js/audio.js', '/js/common.js', '/js/teacher.js', '/js/qeditor.js', '/js/solo.js', '/js/shared/post.mjs', '/css/post.css', '/css/style.css', '/img/icon.svg', '/vendor/katex/katex.min.css', '/socket.io/socket.io.esm.min.js']) {
      const r = await fetch(BASE + p); ok(r.ok, `Tải ${p}`, r.status);
    }
    for (const p of ['/js/labstage.js', '/js/shared/lab.mjs', '/css/lab.css', '/js/qrender.js']) ok((await fetch(BASE + p)).status === 404, `Không còn tệp cũ ${p}`);
    const idx = await (await fetch(BASE + '/')).text(); ok(idx.includes('BƯU ĐIỆN') && idx.includes('NÁO LOẠN') && !/Thí Nghiệm/i.test(idx), 'Trang chủ mang tên Bưu Điện Náo Loạn');
    for (const p of ['/giao-vien', '/play', '/trinh-chieu', '/tu-hoc']) { const t = await (await fetch(BASE + p)).text(); ok(/Bưu Điện|BƯU ĐIỆN/.test(t) && !/Thí Nghiệm|lab\.css/i.test(t), `Trang ${p} đúng tên trò chơi`); }
    const meta = await (await fetch(BASE + '/api/meta')).json();
    ok(P.TASK_KEYS.length === 8 && P.TASK_KEYS.every(t => meta.types[t]), 'Có đủ 8 dạng nhiệm vụ', Object.keys(meta.types));
    ok(Object.keys(meta.titles).length === 4 && Object.keys(meta.events).length === 5 && Object.keys(meta.speeds).length === 3 && meta.rounds.length === 3, 'Có 4 danh hiệu, 5 tình huống, 3 tốc độ băng chuyền, 3 vòng');
    ok(P.estimateSec() === 360, 'Thời lượng mặc định đúng 6 phút', P.estimateSec());

    console.log('2. Lô hàng: 8 dạng nhiệm vụ');
    const T = client(); const T2 = client();
    let r = await T.http('/api/sets'); ok(r.status === 401, 'Chưa đăng nhập không xem được bộ kiện hàng');
    r = await T.http('/api/auth/register', { method: 'POST', body: { name: 'Cô Lan', email: 'lan@truong.vn', password: 'matkhau123' } }); ok(r.status === 200, 'Đăng ký giáo viên');
    await T2.http('/api/auth/register', { method: 'POST', body: { name: 'Thầy Minh', email: 'minh@truong.vn', password: 'matkhau456' } });
    const pv = async (q) => (await T.http('/api/shipment-preview', { method: 'POST', body: q })).data;
    let x = await pv({ type: 'dragdrop', data: { text: '', categories: ['Thiết bị vào', 'Thiết bị ra', 'Vừa vào vừa ra'], items: [{ text: 'Bàn phím', cat: 0 }, { text: 'Loa', cat: 1 }, { text: 'Màn hình cảm ứng', cat: 2 }] } });
    ok(x.ok && x.shipment.gates.length === 3 && x.shipment.parcels.length === 3 && x.shipment.parcels[1].ans[0] === 1 && x.retry === 0.5, 'Phân loại: 3 cổng, 3 kiện, sửa đúng 50%');
    x = await pv({ type: 'truefalse', data: { text: 'Chuột là thiết bị ra', correct: false } });
    ok(x.ok && x.shipment.gates.length === 2 && x.shipment.parcels.length === 1 && x.shipment.gates[x.shipment.parcels[0].ans[0]].label === 'Sai' && x.retry === 0, 'Đúng/Sai: 2 cổng, không sửa lại');
    x = await pv({ type: 'tfgroup', data: { statements: [{ text: 'A', correct: true }, { text: 'B', correct: false }, { text: 'C', correct: true }] } });
    ok(x.ok && x.shipment.parcels.length === 3, 'Nhiều nhận định: mỗi nhận định một kiện');
    x = await pv({ type: 'match', data: { pairs: [{ left: '2 + 2', right: '4' }, { left: '3 × 3', right: '9' }, { left: '', image: 'https://example.com/a.png', right: 'Con mèo' }] } });
    ok(x.ok && x.shipment.gates.length === 3 && x.shipment.parcels[2].image, 'Ghép cặp có hình ảnh – tên');
    x = await pv({ type: 'order', data: { items: ['Bật máy', 'Đăng nhập', 'Mở phần mềm', 'Tắt máy'] } });
    ok(x.ok && x.shipment.ordered && x.shipment.gates.length === 4 && x.shipment.parcels.every((p, i) => p.ans[0] === i), 'Sắp xếp quy trình: cổng là vị trí');
    x = await pv({ type: 'fill', data: { text: 'Thiết bị [chuột] điều khiển con trỏ, [loa] phát âm thanh', distractors: ['máy in'] } });
    ok(x.ok && x.shipment.parcels.length === 2 && x.shipment.gates.length === 3, 'Điền khuyết: 2 chỗ trống + từ gây nhiễu');
    x = await pv({ type: 'single', data: { text: 'Thiết bị nào là thiết bị vào?', options: [{ text: 'Loa' }, { text: 'Micro' }, { text: 'Máy in' }], correct: 1 } });
    ok(x.ok && x.shipment.parcels.length === 1 && x.shipment.parcels[0].ans[0] === 1, 'Trắc nghiệm: một kiện, chọn một cổng');
    x = await pv({ type: 'multiple', data: { text: 'Chọn các thiết bị ra', options: [{ text: 'Loa' }, { text: 'Micro' }, { text: 'Máy in' }], correct: [0, 2] } });
    ok(x.ok && x.shipment.multi && x.shipment.parcels[0].ans.length === 2, 'Nhiều đáp án: chọn nhiều cổng');
    x = await pv({ type: 'dragdrop', data: { categories: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], items: [{ text: 'x', cat: 0 }, { text: 'y', cat: 1 }] } });
    ok(!x.ok && /Tối đa 6/.test(x.error), 'Từ chối quá 6 cổng', x.error);
    x = await pv({ type: 'fill', data: { text: 'Không có chỗ trống' } }); ok(!x.ok, 'Từ chối điền khuyết không có chỗ trống');
    x = await pv({ type: 'single', data: { text: 'Code: $x^2$ và ```print(1)```', options: [{ text: '1' }, { text: '2' }], correct: 0 } }); ok(x.ok && x.shipment.parcels[0].text.includes('$x^2$') && x.shipment.parcels[0].text.includes('```print(1)```'), 'Giữ nguyên công thức và đoạn mã', JSON.stringify(x).slice(0, 200));

    console.log('3. Bộ kiện hàng mẫu & kiểm tra bộ');
    r = await T.http('/api/sets'); const sets = r.data; ok(sets.length === 2 && sets.every(s => s.count > 0), 'Tài khoản mới có 2 bộ kiện hàng mẫu', sets.length);
    const sTin = sets.find(s => /Tin học/.test(s.title));
    r = await T.http(`/api/sets/${sTin.id}/post-check?rounds=3`); const chk = r.data;
    ok(chk.usable >= 8 && P.TASK_KEYS.every(k => chk.byType[k] > 0), 'Bộ Tin học dùng được, đủ 8 dạng nhiệm vụ', JSON.stringify(chk.byType));
    ok(chk.plan.length === 3 && chk.plan.map(p => p.name).join('|') === 'Khởi động|Bưu điện quá tải|Giao hàng bí mật' && chk.plan.every(p => p.parcels > 0), 'Kế hoạch 3 vòng đúng tên, vòng nào cũng có kiện', chk.plan.map(p => p.name + ':' + p.parcels));
    ok(new Set(chk.plan[1].items.map(i => i.type)).size >= 2, 'Vòng “Bưu điện quá tải” trộn nhiều dạng');
    r = await T2.http(`/api/sets/${sTin.id}`); ok(r.status >= 400 && !r.data.questions, 'Giáo viên khác không xem được bộ của cô Lan', r.status);
    r = await T.http(`/api/sets/${sTin.id}`); const qsTin = r.data.questions;

    console.log('4. Soạn, nhập Excel / Word');
    r = await T.http('/api/sets', { method: 'POST', body: { title: 'Bộ thử', subject: 'Tin học', grade: 'Lớp 6' } }); const myId = r.data.id; ok(myId, 'Tạo bộ mới');
    r = await T.http(`/api/sets/${myId}/questions`, { method: 'POST', body: { type: 'dragdrop', level: 1, points: 100, data: { text: 'Phân loại', categories: ['Vào', 'Ra'], items: [{ text: 'Bàn phím', cat: 0 }, { text: 'Loa', cat: 1 }], explanation: 'Giải thích' } } });
    ok(r.status === 200 && r.data.id, 'Thêm lô hàng thủ công');
    r = await T.http(`/api/sets/${myId}/questions`, { method: 'POST', body: { type: 'dragdrop', data: { categories: ['Một'], items: [{ text: 'x', cat: 0 }] } } }); ok(r.status >= 400, 'Từ chối lô thiếu cổng');
    const word = 'Câu 1: Phân loại thiết bị\nCổng: Thiết bị vào; Thiết bị ra; Vừa vào vừa ra\nKiện: Bàn phím => Thiết bị vào\nKiện: Máy in => Thiết bị ra\nKiện: Màn hình cảm ứng => Vừa vào vừa ra\nGiải thích: Thiết bị vào đưa dữ liệu vào.\n\nCâu 2: Chuột là thiết bị ra.\nĐáp án: Sai\n\nCâu 3: Thiết bị nào phát ra âm thanh?\nA. Micro\nB. Loa\nC. Bàn phím\nĐáp án: B\nVòng: 3';
    r = await T.http('/api/import/parse', { method: 'POST', body: { text: word } });
    ok(r.data.questions.length === 3 && !r.data.errors.length && r.data.questions[0].type === 'dragdrop' && r.data.questions[1].type === 'truefalse' && r.data.questions[2].type === 'single' && r.data.questions[2].data.round === 3, 'Dán từ Word: 3 lô hàng đúng dạng', JSON.stringify(r.data.errors));
    r = await T.http(`/api/sets/${myId}/questions/bulk`, { method: 'POST', body: { questions: r.data.questions } }); ok(r.data.added === 3, 'Thêm 3 lô từ Word');
    r = await T.http('/api/import/template'); ok(r.status === 200 && r.data.length > 3000 && /mau-nhap-buu-dien/.test(r.headers.get('content-disposition') || ''), 'Tải tệp Excel mẫu');
    const fd = new FormData(); fd.append('file', new Blob([r.data]), 'mau.xlsx');
    r = await T.http('/api/import/parse', { method: 'POST', body: fd });
    ok(r.data.questions.length >= 6 && !r.data.errors.length, 'Nhập lại tệp Excel mẫu không lỗi', `${r.data.questions?.length} ${JSON.stringify(r.data.errors).slice(0, 200)}`);
    const csv = 'Dạng,Nội dung,Cổng giao hàng,Kiện hàng,Giải thích\nPhân loại khái niệm,Thể của chất,Rắn; Lỏng; Khí,Nước đá => Rắn; Hơi nước => Khí; Sữa => Lỏng,Ba thể của chất\n';
    const fd2 = new FormData(); fd2.append('file', new Blob([csv], { type: 'text/csv' }), 'a.csv');
    r = await T.http('/api/import/parse', { method: 'POST', body: fd2 }); ok(r.data.questions.length === 1 && r.data.questions[0].data.items.length === 3, 'Nhập CSV UTF-8 tiếng Việt', JSON.stringify(r.data).slice(0, 200));

    console.log('5. Tạo phòng & vào phòng');
    r = await T.http('/api/rooms', { method: 'POST', body: { setId: sTin.id, settings: { rounds: 3, sortSec: 40, speed: 'fast', events: true, className: '6A<script>', maxTries: 2 } } });
    const code = r.data.code; ok(/^\d{6}$/.test(code), 'Tạo phòng có mã 6 số', JSON.stringify(r.data).slice(0, 120));
    r = await T.http(`/api/rooms/${code}/info`); ok(r.data.url?.endsWith('/play?code=' + code) && r.data.qr?.startsWith('data:image/png'), 'Phòng có link và mã QR');
    r = await T2.http(`/api/rooms/${code}/info`); ok(r.status >= 400, 'Giáo viên khác không lấy được mã QR phòng');
    r = await T2.http('/api/rooms', { method: 'POST', body: { setId: sTin.id } }); ok(r.status >= 400, 'Giáo viên khác không tạo phòng từ bộ của cô Lan');
    const host = await connect({ extraHeaders: { cookie: T.cookie } }); sockets.push(host);
    const hostPhases = []; let hstate = null; const fx = []; host.on('phase', d => hostPhases.push(d)); host.on('state', d => { hstate = d; }); host.on('fx', d => fx.push(d));
    ok((await emit(host, 'host:join', code)).ok, 'Giáo viên mở màn trình chiếu');
    const intruder = await connect({ extraHeaders: { cookie: T2.cookie } }); sockets.push(intruder);
    ok(!!(await emit(intruder, 'host:join', code)).error, 'Giáo viên khác không điều khiển được phòng');
    const anon = await connect(); sockets.push(anon); ok(!!(await emit(anon, 'host:start')).error, 'Học sinh không bấm được nút của giáo viên');
    ok(!!(await emit(host, 'host:start')).error, 'Không bắt đầu khi chưa có học sinh');
    const kids = ['An', 'Bình', 'Chi', 'Dũng'].map(n => new Kid(n));
    for (const k of kids) { const j = await k.join(code); sockets.push(k.s); ok(j.ok, `${k.name} vào phòng`, JSON.stringify(j)); }
    const bad = new Kid(''); ok(!!(await bad.join(code)).error, 'Không vào được khi để trống tên'); sockets.push(bad.s);
    const late = new Kid('Muộn');
    await emit(host, 'host:lock', true); ok(!!(await late.join(code)).error, 'Phòng khóa thì không vào thêm được'); sockets.push(late.s);
    await emit(host, 'host:lock', false);
    await until(() => hstate && hstate.players === 4 || hstate?.connected === 4, 3000);
    await until(() => kids.every(k => k.phase?.phase === 'lobby'), 3000);
    ok(kids[0].phase.className === '6Ascript' || !/[<>]/.test(kids[0].phase.className), 'Tên lớp được làm sạch', kids[0].phase.className);

    console.log('6. Buổi chơi');
    ok((await emit(host, 'host:start')).ok, 'Bắt đầu buổi chơi');
    await until(() => kids[0].phase?.phase === 'intro');
    ok(kids[0].phase.intro?.plan?.length === 3, 'Giới thiệu có kế hoạch 3 vòng');
    await sleep(900); ok((await emit(host, 'host:next')).ok, 'Giáo viên chuyển bước');
    const ans = answerBook(qsTin);
    let robotSeen = 0, fixedSeen = 0, leakResp = 0, multiSeen = 0, twoGate = 0, explained = 0;
    for (let round = 1; round <= 3; round++) {
      await until(() => kids.every(k => k.st?.round === round && k.st?.phase === 'brief') || kids[0].st?.phase === 'sort', 8000);
      if (round === 1) { ok(kids[0].st.queue.length > 0 && kids[0].st.queue.every(it => !it.text), 'Lúc chuẩn bị chưa thấy nội dung kiện'); r = await kids[0].deliver(1, kids[0].st.queue[0].id, [0]); ok(!!r.error, 'Không giao được khi băng chuyền chưa chạy'); }
      if (kids[0].st?.phase === 'brief') { await sleep(900); await emit(host, 'host:next'); }
      ok(await until(() => kids.every(k => k.st?.round === round && k.st?.phase === 'sort'), 8000), `Vòng ${round}: băng chuyền chạy`);
      const st0 = kids[0].st; const evBefore = kids[0].notices.filter(n => n.kind === 'event').length;
      if (kids[0].phase?.event) ok(await until(() => kids[0].notices.filter(n => n.kind === 'event').length > evBefore, 25000), `Vòng ${round}: tình huống bất ngờ “${kids[0].phase.event}” xuất hiện`);
      if (round === 3) ok(await until(() => kids[0].notices.some(n => n.kind === 'finalrun'), 30000), 'Thông báo chuyến giao hàng đặc biệt cuối cùng');
      if (round === 1) {
        ok(st0.queue.every(it => it.text || it.image) && st0.ships.every(s => s.gates.length >= 2), 'Kiện hàng có nhãn, lô có cổng');
        const o1 = kids[0].st.ships[0].gates.map(g => g.g).join(); const o2 = kids[1].st.ships[0].gates.map(g => g.g).join(); const o3 = kids[2].st.ships[0].gates.map(g => g.g).join();
        ok(kids[0].st.ships[0].task === 'Thứ tự' || o1 !== o2 || o2 !== o3 || kids[0].st.ships[0].gates.length <= 2, 'Thứ tự cổng xáo riêng cho từng bạn');
        r = await kids[0].deliver(2, st0.queue[0].id, [0]); ok(!!r.error, 'Từ chối giao sai vòng');
        r = await kids[0].deliver(1, 'giả-mạo', [0]); ok(!!r.error, 'Từ chối mã kiện giả');
        // tạm dừng
        ok((await emit(host, 'host:pause')).ok, 'Tạm dừng'); await until(() => kids[0].phase?.paused);
        r = await kids[0].deliver(1, st0.queue[0].id, [0]); ok(!!r.error, 'Đang tạm dừng thì không giao được');
        ok((await emit(host, 'host:resume')).ok, 'Tiếp tục'); await until(() => !kids[0].phase?.paused);
      }
      for (const [ki, k] of kids.entries()) {
        const st = k.st;
        for (const it of st.queue) {
          const ship = st.ships[it.si]; const right = ans(ship, it);
          if (!right) { ok(false, 'Tra được đáp án của kiện', it.text); continue; }
          if (ship.multi) multiSeen++;
          // Bình (1) và Chi (2) cố tình giao nhầm một lần; Dũng (3) bỏ qua vài kiện ở vòng 2
          if (ki === 3 && round === 2 && it.si === 0) continue;
          if ((ki === 1 || ki === 2) && (ki === 1 || it.si === 0)) {
            const wrongG = ship.gates.map(g => g.g).find(g => !right.includes(g));
            r = await k.deliver(round, it.id, [wrongG]);
            if (r.correctGates && !r.done) leakResp++;
            if (!r.done && r.explanation) leakResp++;
            if (ship.gates.length === 2) { twoGate++; if (r.done && r.correctGates && r.correctGates.join() === right.join()) robotSeen++; continue; }
            if (r.done) continue;
            r = await k.deliver(round, it.id, [wrongG]); if (r.error && /thử cổng này/.test(r.error)) fixedSeen += 0;
          }
          r = await k.deliver(round, it.id, ship.multi ? right : [right[0]]);
          if (!r.ok) { ok(false, 'Giao hàng', r.error); continue; }
          if (!r.correct) ok(false, 'Giao đúng cổng được chấm đúng', `${it.text} ${right}`);
          if (r.tries > 1 && r.correct) { fixedSeen++; if (r.points >= ship.pts) ok(false, 'Sửa đúng nhận ít điểm hơn', r.points + '/' + ship.pts); }
          if (r.explanation) explained++;
        }
      }
      if (round === 2) {
        // rớt mạng rồi vào lại bằng khóa: giữ điểm và kiện đã giao
        const before = kids[0].score; const doneBefore = kids[0].st.queue.filter(i => kids[0].doneIds.has(i.id)).length;
        const j = await kids[0].rejoin(); sockets.push(kids[0].s);
        ok(j.ok && j.playerId === kids[0].id, 'Kết nối lại giữ nguyên học sinh');
        await until(() => kids[0].st?.round === 2); ok(kids[0].self.score === before && doneBefore > 0 && kids[0].st.queue.filter(i => i.done).length === doneBefore, 'Kết nối lại giữ điểm và kiện đã giao', `${kids[0].self.score}/${before} ${doneBefore}`);
        await until(() => hstate?.round_?.ships?.length > 0, 2000);
        ok(hstate.round_.ships.every(s => s.progress && typeof s.progress.ok === 'number'), 'Màn chiếu theo dõi tiến độ từng lô');
        r = await emit(host, 'host:extend', 15); ok(r.ok, 'Thêm giờ');
        await sleep(300); await emit(host, 'host:next');
      }
      ok(await until(() => kids.every(k => k.tallies.length >= round), 15000), `Vòng ${round}: kiểm đếm`);
      if (round < 3) { await until(() => hostPhases.at(-1)?.phase === 'tally'); await sleep(900); await emit(host, 'host:next'); }
    }
    ok(leakResp === 0 && kids.every(k => k.leak.length === 0), 'Không lộ cổng đúng / giải thích trước khi kiện giao xong', `${leakResp} ${kids.map(k => k.leak.slice(0, 3)).join('|')}`);
    ok(fixedSeen > 0, 'Kiện giao nhầm được sửa lại', fixedSeen);
    ok(twoGate === 0 || robotSeen === twoGate, 'Lô 2 cổng: giao nhầm thì robot giao hộ và hiện cổng đúng', `${robotSeen}/${twoGate}`);
    ok(multiSeen > 0, 'Có lô nhiều đáp án (chọn nhiều cổng)');
    ok(explained > 0, 'Có giải thích sau khi giao');
    const tl = kids[1].tallies[0];
    ok(tl && tl.review && tl.review.every(v => v.correct !== undefined) && typeof tl.ok === 'number', 'Kiểm đếm cá nhân có ôn lại cổng đúng', JSON.stringify(tl).slice(0, 200));
    const htally = hostPhases.find(p => p.phase === 'tally')?.tally;
    ok(htally && htally.ships?.every(s => s.parcels.every(pc => 'ansText' in pc && 'rate' in pc)), 'Màn chiếu kiểm đếm: cổng đúng, tỉ lệ, kiện hay nhầm');
    ok(fx.some(f => f.type === 'deliver' && f.ok) && fx.some(f => f.type === 'event'), 'Màn chiếu nhận hiệu ứng giao hàng và tình huống', fx.filter(f => f.type === 'event').length);
    ok(kids[0].notices.some(n => n.kind === 'event') && kids[0].notices.some(n => n.kind === 'finalrun'), 'Học sinh thấy tình huống bất ngờ và chuyến giao đặc biệt cuối', kids[0].notices.map(n => n.key || n.kind).join());
    const scoreSum = kids[0].self.score; ok(scoreSum > 0 && Number.isInteger(scoreSum), 'Điểm hợp lệ');
    ok(await until(() => hostPhases.at(-1)?.phase === 'convoy', 15000), 'Chuyến xe cuối cùng');
    const cv = hostPhases.at(-1).convoy; ok(cv && cv.trucks?.length > 0 && typeof cv.rate === 'number', 'Đoàn xe có các xe tải và tỉ lệ giao đúng');
    await sleep(900); await emit(host, 'host:next');
    ok(await until(() => hostPhases.at(-1)?.phase === 'results' && kids.every(k => k.final), 10000), 'Trao danh hiệu');
    const res = hostPhases.at(-1).results;
    ok(res.titles.length >= 3 && res.titles.every(t => t.player?.name), 'Có danh hiệu cho học sinh', res.titles.map(t => t.name + ':' + t.player?.name).join());
    const king = res.titles.find(t => t.key === 'king'); ok(king && king.player.name === 'An', 'Vua giao hàng là bạn giao đúng hết ngay lần đầu', king?.player?.name);
    const prec = res.titles.find(t => t.key === 'precise'); ok(!prec || prec.player.accuracy >= 60, 'Bậc thầy chính xác có độ chính xác ≥ 60%');
    ok(kids[0].final.accuracy === 100 && kids[1].final.accuracy < 100 && kids[1].final.fixed > 0, 'Kết quả cá nhân: độ chính xác, số kiện sửa lại', JSON.stringify(kids[1].final).slice(0, 160));
    ok(kids[0].final.score > kids[1].final.score, 'Ưu tiên độ chính xác: đúng ngay được nhiều điểm hơn sửa lại');
    ok(!JSON.stringify(res.board || []).includes('"studentCode"'), 'Bảng kết quả không lộ mã học sinh');
    await emit(host, 'host:finish');

    console.log('7. Báo cáo & quyền riêng tư');
    r = await T.http('/api/sessions'); const sess = r.data[0]; ok(sess && sess.players === 4, 'Lịch sử có buổi chơi 4 học sinh');
    r = await T.http(`/api/sessions/${sess.id}/report`); const rep = r.data;
    ok(rep.students.length === 4 && rep.students[0].name === 'An' && rep.summary.rounds === 3 && rep.summary.fixed > 0, 'Báo cáo: học sinh, số vòng, kiện sửa lại', JSON.stringify(rep.summary));
    ok(rep.ships.length > 0 && rep.parcels.length > 0 && rep.detail.length > 0 && rep.confusions.length > 0, 'Báo cáo: theo lô, theo kiện, chi tiết, kiến thức còn nhầm');
    ok(rep.students.find(s => s.name === 'Bình').wrong > 0 && rep.students.find(s => s.name === 'An').accuracy === 100, 'Báo cáo đúng số lần giao nhầm và độ chính xác');
    for (const f of ['xlsx', 'csv', 'pdf']) { const e = await T.http(`/api/sessions/${sess.id}/export.${f}`); ok(e.status === 200 && e.data.length > 500, `Xuất ${f.toUpperCase()}`, e.status); }
    r = await T2.http(`/api/sessions/${sess.id}/report`); ok(r.status >= 400 && !r.data.students, 'Giáo viên khác không xem được báo cáo', r.status);
    r = await client().http(`/api/sessions/${sess.id}/export.csv`); ok(r.status === 401, 'Chưa đăng nhập không tải được báo cáo');

    console.log('8. Bắt buộc mã học sinh, mời rời phòng');
    r = await T.http('/api/rooms', { method: 'POST', body: { setId: myId, settings: { requireStudentCode: true, rounds: 1 } } }); const code2 = r.data.code;
    const e1 = new Kid('Em'); ok(!!(await e1.join(code2)).error, 'Thiếu mã học sinh thì không vào được'); sockets.push(e1.s);
    const e2 = new Kid('Em Hai'); ok((await e2.join(code2, { studentCode: 'HS02' })).ok, 'Có mã học sinh thì vào được'); sockets.push(e2.s);
    const h2 = await connect({ extraHeaders: { cookie: T.cookie } }); sockets.push(h2); await emit(h2, 'host:join', code2);
    await emit(h2, 'host:kick', e2.id); ok(await until(() => e2.kicked, 3000), 'Giáo viên mời học sinh rời phòng');

    console.log('9. Tự luyện');
    r = await T.http(`/api/sets/${myId}/practice`, { method: 'POST', body: { enabled: true } }); const pcode = (r.data.url || '').split('ma=')[1];
    ok(pcode, 'Bật link tự học');
    r = await client().http(`/api/practice/${pcode}`); ok(r.data.count === 4 && r.data.parcels >= 7, 'Trang tự học thấy số lô và số kiện', JSON.stringify(r.data));
    const solo = new Kid('Tự học'); solo.s = await connect(); solo.wire(); sockets.push(solo.s);
    r = await emit(solo.s, 'solo:join', { practiceCode: pcode, name: 'Tự học' }); ok(r.ok, 'Vào phòng tự học');
    r = await emit(solo.s, 'solo:start'); ok(!r?.error, 'Bắt đầu tự học');
    const qsMy = (await T.http(`/api/sets/${myId}`)).data.questions; const ansMy = answerBook(qsMy);
    let soloDone = 0;
    for (let round = 1; round <= 3; round++) {
      if (!(await until(() => solo.st?.round === round && solo.st?.phase === 'sort', 25000))) break;
      for (const it of solo.st.queue) { const ship = solo.st.ships[it.si]; const right = ansMy(ship, it); if (!right) continue; r = await solo.deliver(round, it.id, ship.multi ? right : [right[0]]); if (r.correct) soloDone++; }
    }
    ok(soloDone >= 7, 'Tự học: giao đúng toàn bộ kiện', soloDone);
    ok(await until(() => solo.final, 40000), 'Tự học: có kết quả cuối');
    ok(await until(() => solo.phase?.phase === 'results', 20000), 'Tự học: trao danh hiệu'); await sleep(300);
    r = await T.http(`/api/sets/${myId}/practice-attempts`); ok(r.data.length === 1 && r.data[0].name === 'Tự học', 'Thầy cô thấy lượt tự học', JSON.stringify(r.data));
    r = await T.http(`/api/sets/${myId}/practice`, { method: 'POST', body: { enabled: false } });
    r = await client().http(`/api/practice/${pcode}`); ok(r.status >= 400, 'Tắt link thì không vào tự học được');

    console.log('10. Xóa buổi chơi');
    await T2.http(`/api/sessions/${sess.id}`, { method: 'DELETE' }); r = await T.http(`/api/sessions/${sess.id}/report`); ok(r.status === 200 && r.data.students, 'Giáo viên khác không xóa được');
    r = await T.http(`/api/sessions/${sess.id}`, { method: 'DELETE' }); ok(r.status === 200, 'Xóa buổi chơi');
    r = await T.http(`/api/sessions/${sess.id}/report`); ok(r.status >= 400 && !r.data.students, 'Báo cáo đã xóa');
  } catch (e) { fail++; console.error(e); }
  finally {
    for (const s of sockets) try { s.close(); } catch { }
    srv.kill(); fs.rmSync(DATA, { recursive: true, force: true });
    if (/TypeError|ReferenceError|SyntaxError|RangeError/.test(log)) { console.log('--- nhật ký máy chủ có lỗi ---\n' + log.split('\n').filter(l => /TypeError|ReferenceError|SyntaxError|RangeError|    at /.test(l)).slice(0, 20).join('\n')); }
    console.log(`\nKết quả: ${pass} đạt, ${fail} lỗi`);
    process.exit(fail ? 1 : 0);
  }
}
main();
