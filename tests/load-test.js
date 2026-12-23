// Kiểm thử tải: 1 giáo viên + N học sinh mô phỏng chơi trọn Bưu Điện Náo Loạn qua HTTP và Socket.IO thật.
// Mỗi học sinh mô phỏng đọc kiện hàng, giao vào cổng (đúng/sai tùy may mắn), sửa lại kiện giao nhầm, một số bạn rớt mạng và
// kết nối lại. Kiểm tra: không lộ cổng đúng trước khi kiện giao xong, kiểm đếm sau mỗi vòng, kết quả cá nhân, danh hiệu, độ trễ.
// Chỉ dùng cho kiểm thử – các phòng chơi thực tế không bao giờ có học sinh ảo.
// Cách dùng: node tests/load-test.js [URL] [số học sinh]   (mặc định http://localhost:3000, 45)
// Biến môi trường: ROUNDS=3 SORT_SEC=40 SPEED=normal SMART=0.7
'use strict';
const { io } = require('socket.io-client');

const BASE = process.argv[2] || process.env.TEST_URL || 'http://localhost:3000';
const N = +(process.argv[3] || process.env.PLAYERS || 45);
const ROUNDS = +(process.env.ROUNDS || 3), SORT_SEC = +(process.env.SORT_SEC || 40), SPEED = process.env.SPEED || 'normal';
const SMART = +(process.env.SMART || 0.7);
const AGENT = process.env.HTTPS_AGENT ? require(process.env.HTTPS_AGENT) : null;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const lat = { act: [], join: [] };
const stats = { acts: 0, correct: 0, wrong: 0, fixed: 0, robot: 0, errors: [], reconnects: 0, phases: {}, finals: 0, tallies: 0, actErr: {}, leakChecks: 0, events: 0 };
let P = null; let BOOK = null;
let cookie = '';
async function http(path, opts = {}) {
  const r = await fetch(BASE + path, { method: opts.method || 'GET', headers: { 'Content-Type': 'application/json', cookie }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('json') ? await r.json() : await r.arrayBuffer();
  if (!r.ok) throw new Error(`${path}: ${data.error || r.status}`);
  return { status: r.status, data };
}
const sock = (extra = {}) => io(BASE, { transports: ['websocket'], forceNew: true, ...(AGENT ? { agent: AGENT } : {}), ...extra });
const emit = (s, ev, d) => new Promise(res => { const t = setTimeout(() => res({ error: 'timeout' }), 15000); s.emit(ev, d, (r) => { clearTimeout(t); res(r || {}); }); });
const errOf = (k, r) => { if (r && r.error) { const key = `${k}: ${r.error}`; stats.actErr[key] = (stats.actErr[key] || 0) + 1; } };
// tra cổng đúng theo nội dung kiện (học sinh ảo được “nhìn trộm” đề gốc – chỉ trong kiểm thử)
const answerOf = (ship, it) => BOOK.get(`${ship.head}||${it.text}||${it.image || ''}`);

class Bot {
  constructor(i, code) { this.i = i; this.code = code; this.s = null; this.key = null; this.self = null; this.phase = null; this.final = null; this.working = false; this.round = 0; }
  attach() {
    this.s = sock();
    this.s.on('self', d => { this.self = d; this.check(d); this.kick(); });
    this.s.on('phase', d => { this.phase = d; if (this.i === 0) stats.phases[d.phase] = (stats.phases[d.phase] || 0) + 1; if (d.host) stats.errors.push('học sinh nhận được dữ liệu của màn trình chiếu'); this.kick(); });
    this.s.on('tally', d => { stats.tallies++; if (!Array.isArray(d.review)) stats.errors.push('kiểm đếm thiếu phần ôn lại'); });
    this.s.on('notice', d => { if (d.kind === 'event' && this.i === 0) stats.events++; });
    this.s.on('final', d => { this.final = d; stats.finals++; });
    this.s.on('kicked', d => stats.errors.push('bị mời ra: ' + d.reason));
  }
  // kiện chưa giao xong thì không được biết cổng đúng hay lời giải
  check(d) {
    const st = d.station; if (!st) return;
    for (const it of st.queue) { if (it.done) continue; stats.leakChecks++; if (it.correct || it.explanation) stats.errors.push('lộ cổng đúng trước khi giao xong'); }
    if (st.phase === 'brief' && st.queue.some(it => it.text)) stats.errors.push('lộ nội dung kiện lúc chuẩn bị');
  }
  async join(name) {
    this.attach(); const t0 = Date.now();
    const r = await emit(this.s, 'player:join', { code: this.code, name, look: { avatar: pick(P.AVATAR_KEYS), color: this.i % 8 } });
    lat.join.push(Date.now() - t0);
    if (r.error) throw new Error('join: ' + r.error);
    this.key = r.key;
  }
  kick() {
    const st = this.self?.station; if (!st || st.phase !== 'sort' || st.closed || this.phase?.phase !== 'sort' || this.phase?.paused || this.working) return;
    this.working = true; this.work(st.round).finally(() => { this.working = false; });
  }
  async work(round) {
    await sleep(1500 + Math.random() * 3000);
    const pending = new Map();
    for (;;) {
      const st = this.self?.station; if (!st || st.round !== round || st.phase !== 'sort' || this.phase?.phase !== 'sort') return;
      const it = st.queue.find(x => !x.done && !pending.has(x.id) && !(x.tries || []).length) || st.queue.find(x => !x.done && !pending.has(x.id));
      if (!it) return;
      const ship = st.ships[it.si]; const right = answerOf(ship, it);
      if (!right) { stats.errors.push('không tra được kiện: ' + String(it.text).slice(0, 40)); pending.set(it.id, 1); continue; }
      const tried = new Set((it.tries || []).map(t => t.join()));
      let gates;
      if (Math.random() < SMART + (it.tries || []).length * 0.25) gates = ship.multi ? right : [right[0]];
      else { const g = ship.gates.map(x => x.g).filter(x => !right.includes(x) && !tried.has(String(x))); gates = g.length ? [pick(g)] : ship.multi ? right : [right[0]]; }
      if (tried.has(gates.join())) gates = ship.multi ? right : [right[0]];
      await sleep(900 + Math.random() * 2600); // thời gian đọc nhãn và kéo kiện
      if (this.self?.station?.round !== round || this.phase?.phase !== 'sort') return;
      const t0 = Date.now(); const r = await emit(this.s, 'player:deliver', { round, pid: it.id, gates }); lat.act.push(Date.now() - t0);
      if (r.error) { errOf('deliver', r); if (/không tìm thấy|đã được xử lý/i.test(r.error)) pending.set(it.id, 1); await sleep(400); continue; }
      stats.acts++;
      if (r.correct) { stats.correct++; if (r.tries > 1) stats.fixed++; } else { stats.wrong++; if (r.done) stats.robot++; }
      const isRight = gates.length === right.length && gates.every(g => right.includes(g));
      if (isRight !== r.correct) stats.errors.push('chấm sai: ' + String(it.text).slice(0, 40));
      if (!r.done && r.correctGates) stats.errors.push('lộ cổng đúng khi còn lượt sửa');
      if (r.done && !r.correctGates) stats.errors.push('giao xong nhưng không có cổng đúng');
      // cập nhật cục bộ (máy chủ không gửi lại toàn bộ bàn sau mỗi lần giao)
      it.tries = [...(it.tries || []), gates]; it.done = r.done; it.ok = r.correct;
      if (Math.random() < 0.03) { await this.reconnect(); return; }
    }
  }
  async reconnect() {
    this.s.disconnect(); await sleep(800 + Math.random() * 1500); this.attach();
    const rj = await emit(this.s, 'player:join', { code: this.code, key: this.key }); if (rj.error) stats.errors.push('kết nối lại thất bại: ' + rj.error); else stats.reconnects++;
  }
}
const BOTS = [];

const pct = (a, p) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
async function main() {
  P = await import('../public/js/shared/post.mjs');
  console.log(`Kiểm thử tải ${BASE} với ${N} học sinh, ${ROUNDS} vòng (phân loại ${SORT_SEC}s, băng chuyền ${SPEED})`);
  const email = `tai${Date.now()}@kiemthu.vn`;
  await http('/api/auth/register', { method: 'POST', body: { email, name: 'Giáo viên kiểm thử', password: 'kiemthu123' } });
  const sets = (await http('/api/sets')).data; const set = sets.find(s => /Tin học/.test(s.title)) || sets[0];
  const qs = (await http(`/api/sets/${set.id}`)).data.questions;
  BOOK = new Map(); for (const q of qs) { const sh = P.toShipment(q); if (sh) for (const pc of sh.parcels) BOOK.set(`${sh.head}||${pc.text}||${pc.image || ''}`, pc.ans); }
  const room = (await http('/api/rooms', { method: 'POST', body: { setId: set.id, settings: { rounds: ROUNDS, sortSec: SORT_SEC, speed: SPEED, className: 'Tải' } } })).data;
  const info = (await http(`/api/rooms/${room.code}/info`)).data;
  console.log('Phòng', room.code, '–', set.title, '–', info.url);
  const host = sock({ extraHeaders: { cookie } }); let hst = null, hph = null; let fx = 0;
  host.on('state', s => { hst = s; });
  host.on('phase', p => { hph = p; hph._t = Date.now(); });
  host.on('fx', () => fx++);
  await new Promise(r => host.on('connect', r)); const hj = await emit(host, 'host:join', room.code); if (hj.error) throw new Error(hj.error);
  const t0 = Date.now();
  await Promise.all([...Array(N)].map(async (_, i) => { await sleep(Math.random() * 4000); const b = new Bot(i, room.code); BOTS.push(b); try { await b.join('HS ' + (i + 1)); } catch (e) { stats.errors.push(e.message); } }));
  await sleep(1200);
  console.log(`${BOTS.length} học sinh vào phòng sau ${((Date.now() - t0) / 1000).toFixed(1)}s; màn chiếu thấy ${Array.isArray(hst?.players) ? hst.players.length : hst?.players} học sinh`);
  const st = await emit(host, 'host:start'); if (st.error) throw new Error(st.error);
  await sleep(1500); await emit(host, 'host:next');
  const tStart = Date.now(); let progressMax = 0;
  while (!['results', 'ended'].includes(hph?.phase) && Date.now() - tStart < (ROUNDS * (SORT_SEC + 20) + 120) * 1000) {
    await sleep(1000);
    for (const s of hst?.round_?.ships || []) progressMax = Math.max(progressMax, s.progress?.tried || 0);
    if (hph?.phase === 'convoy' && Date.now() - hph._t > 8000) await emit(host, 'host:next');
  }
  await sleep(2500);
  const mem = (await http('/health')).data;
  console.log('\nKẾT QUẢ');
  console.log(' Các pha (học sinh 1 thấy):', JSON.stringify(stats.phases));
  console.log(` Lần giao: ${stats.acts} (đúng ${stats.correct}, nhầm ${stats.wrong}, sửa đúng ${stats.fixed}, robot giao hộ ${stats.robot}); kết nối lại ${stats.reconnects}; kiểm tra lộ đáp án ${stats.leakChecks} lần; tình huống ${stats.events}`);
  console.log(` Màn chiếu: tối đa ${progressMax} lượt giao trong một lô; hiệu ứng ${fx}; kiểm đếm nhận được: ${stats.tallies}; kết quả cuối: ${stats.finals}/${N}`);
  console.log(` Độ trễ giao hàng: trung vị ${pct(lat.act, 0.5)}ms p95 ${pct(lat.act, 0.95)}ms tối đa ${Math.max(0, ...lat.act)}ms; vào phòng p95 ${pct(lat.join, 0.95)}ms`);
  console.log(' Tỉ lệ cả lớp:', hph?.results?.rate, '% –', hph?.results?.classTitle);
  console.log(' Danh hiệu:', JSON.stringify((hph?.results?.titles || []).map(t => `${t.name}: ${t.player?.name}`)));
  console.log(' Máy chủ:', JSON.stringify(mem));
  if (Object.keys(stats.actErr).length) console.log(' Thao tác bị chặn (đúng luật):', JSON.stringify(stats.actErr));
  const errs = [...new Set(stats.errors)];
  const okAll = !errs.length && stats.finals >= N && stats.tallies >= N * ROUNDS * 0.9 && (hph?.results?.titles?.length || 0) >= 3 && stats.correct > 0 && stats.fixed > 0 && pct(lat.act, 0.95) < 1500;
  console.log(errs.length ? ' LỖI: ' + errs.slice(0, 10).join(' | ') : ' Không có lỗi.');
  console.log(okAll ? '\nĐẠT' : '\nCHƯA ĐẠT');
  for (const b of BOTS) b.s?.disconnect(); host.disconnect();
  process.exit(okAll ? 0 : 1);
}
main().catch(e => { console.error(e); process.exit(1); });
