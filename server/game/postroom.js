// Phòng chơi BƯU ĐIỆN NÁO LOẠN – GIAO HÀNG SIÊU TỐC
// Nhịp chơi: giới thiệu → (chuẩn bị ca → phân loại & giao hàng → kiểm đếm) × 3 vòng → chuyến xe cuối cùng → trao danh hiệu.
// Mỗi học sinh vận hành khu phân loại của riêng mình: kiện hàng (nội dung kiến thức) chạy trên băng chuyền, em kéo thả
// vào đúng cổng. Máy chủ chấm từng kiện; giao nhầm → kiện quay về khu kiểm tra để sửa lại. Không loại ai.
// Tình huống bất ngờ chỉ là hiệu ứng, không bao giờ làm mất câu trả lời hay điểm.
'use strict';
const crypto = require('crypto');
const { db } = require('../db');
const P = require('../../public/js/shared/post.mjs');
const Q = require('../questions');
const { sanitizeLook, DEFAULT_SETTINGS } = require('./catalog');

const now = () => Date.now();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const GRACE_MS = 1500;
const FINAL_RUN_MS = 15000;

const stmt = {
  insPlayer: db.prepare(`INSERT INTO session_players (session_id, player_key, name, student_code, hero, team, joined_at) VALUES (?,?,?,?,?,?,?)`),
  updPlayer: db.prepare(`UPDATE session_players SET name=?, hero=?, team=?, knowledge=?, correct=?, wrong=?, answered=?, total_time_ms=?, best_streak=?, coins=?, popped=?, gold=?, energy=?, race_detail=? WHERE id=?`),
  delPlayer: db.prepare(`DELETE FROM session_players WHERE id=?`),
  insAnswer: db.prepare(`INSERT OR REPLACE INTO answers (session_id, player_id, q_index, question_id, round, answer, ratio, is_correct, points, speed_bonus, time_ms, needs_grading, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`),
  sessStatus: db.prepare(`UPDATE game_sessions SET status=?, started_at=COALESCE(started_at, ?), ended_at=?, boss_defeated=? WHERE id=?`),
  sessCase: db.prepare('UPDATE game_sessions SET case_info=? WHERE id=?'),
};

// câu hỏi dùng được (tạo được lô hàng hợp lệ) – lọc theo mức độ nếu giáo viên giới hạn
function usableQuestions(questions, levels) {
  const list = []; const skipped = [];
  questions.forEach((q, i) => {
    const issue = P.shipmentIssue(q);
    if (issue) { skipped.push({ index: i + 1, type: q.type, reason: issue }); return; }
    if (levels && levels.length && !levels.includes(q.level || 1)) { skipped.push({ index: i + 1, type: q.type, reason: 'Mức độ không được chọn cho phòng này' }); return; }
    list.push(i);
  });
  return { list, skipped };
}
const parcelCount = (q) => P.toShipment(q).parcels.length;
const sortSecOf = (settings) => clamp(+settings.sortSec || P.DEFAULTS.sortSec, 20, 300);
// số kiện mục tiêu mỗi vòng: đủ thời gian đọc theo tốc độ băng chuyền
function budgetOf(settings, round) { return clamp(Math.round(sortSecOf(settings) / (P.beltSec(settings.speed, round) * 0.8)), 3, 18); }

// Kế hoạch các vòng: vòng 1 dễ (đúng/sai, ít cổng), vòng 2 xen kẽ, vòng 3 có hình ảnh / đoạn mã / vận dụng.
// Giáo viên có thể ghim câu hỏi vào một vòng (data.round). Thiếu câu hỏi thì dùng lại (xáo trộn lại kiện hàng).
function planRounds(questions, idx, settings, seed) {
  const r = P.rng(seed);
  const rounds = clamp(settings.rounds || P.DEFAULTS.rounds, 1, P.MAX_ROUNDS);
  const per = clamp(+settings.perRound || 0, 0, 10);
  const pinned = Array.from({ length: rounds }, () => []);
  const auto = [];
  for (const i of idx) { const rr = questions[i].data.round | 0; if (rr >= 1 && rr <= rounds) pinned[rr - 1].push(i); else auto.push(i); }
  // xếp theo độ khó (ổn định theo thứ tự giáo viên), rồi chia thành các khúc liên tiếp
  const sorted = auto.map((i, k) => ({ i, k, d: P.difficulty(questions[i]) + (rounds >= 3 && P.hasRich(questions[i]) ? 0.6 : 0) })).sort((a, b) => a.d - b.d || a.k - b.k).map(x => x.i);
  const chunks = Array.from({ length: rounds }, () => []);
  sorted.forEach((qi, k) => chunks[Math.min(rounds - 1, Math.floor(k * rounds / sorted.length))].push(qi));
  const uses = new Map();
  const plan = [];
  const evs = P.shuffled(P.EVENT_KEYS, r);
  for (let i = 0; i < rounds; i++) {
    const budget = budgetOf(settings, i + 1);
    const cand = [...pinned[i], ...chunks[i]];
    const qis = []; let n = 0;
    const take = (qi) => { qis.push(qi); n += parcelCount(questions[qi]); uses.set(qi, (uses.get(qi) || 0) + 1); };
    for (const qi of cand) { if (per ? qis.length >= per : (n >= budget && qis.length)) break; take(qi); }
    // thiếu kiện: lấy thêm câu ít được dùng nhất (ưu tiên câu chưa dùng)
    let guard = 0;
    while ((per ? qis.length < per : n < budget * 0.7) && idx.length && guard++ < 30) {
      const pool = idx.filter(qi => !qis.includes(qi)); if (!pool.length) break;
      pool.sort((a, b) => (uses.get(a) || 0) - (uses.get(b) || 0) || Math.abs(P.difficulty(questions[a]) - (i + 1)) - Math.abs(P.difficulty(questions[b]) - (i + 1)));
      take(pool[0]);
    }
    plan.push({ qis, parcels: n, budget, event: settings.events ? evs[i % evs.length] : null, eventAt: 0.25 + r() * 0.35, info: P.roundInfo(i) });
  }
  return plan;
}

class PostRoom {
  constructor({ io, code, sessionId, teacherId, setTitle, questions, settings, solo = false }) {
    this.io = io; this.code = code; this.sessionId = sessionId; this.teacherId = teacherId; this.setTitle = setTitle; this.solo = solo;
    this.settings = { ...DEFAULT_SETTINGS, ...settings };
    this.questions = questions;
    this.ships = questions.map(q => (P.shipmentIssue(q) ? null : P.toShipment(q)));
    this.usable = usableQuestions(questions, this.settings.levels).list;
    this.seed = crypto.randomInt(1, 2 ** 31);
    this.rounds = clamp(this.settings.rounds || P.DEFAULTS.rounds, 1, P.MAX_ROUNDS);
    this.plan = planRounds(questions, this.usable, this.settings, this.seed);
    this.players = new Map(); this.byKey = new Map();
    this.phase = 'lobby'; this.phaseAt = now(); this.phaseUntil = 0; this.locked = false; this.paused = false; this.pausedAt = 0; this.pausedRemain = -1;
    this.createdAt = now(); this.lastActivity = now(); this.timer = null; this.timerFn = null; this.timerAt = 0;
    this.round = 0; this.cur = null; this.history = []; this.results = null;
    this.leaderboardVisible = this.settings.showLeaderboard;
    this.slowTimer = setInterval(() => this.slowTick(), 500); this.slowTimer.unref?.();
  }
  get rid() { return `room:${this.code}`; }
  get hostRoom() { return `host:${this.code}`; }
  dbOn() { return !!this.sessionId; }
  sortMs() { return (this.solo ? Math.max(90, sortSecOf(this.settings)) : sortSecOf(this.settings)) * 1000; }
  connectedPlayers() { return [...this.players.values()].filter(p => p.connected); }
  qkey(p, qi) { return `${this.seed}:${p.key}:${qi}:${this.round}`; }

  // ---------------- Người chơi ----------------
  newPlayer({ name, studentCode, look }) {
    const key = crypto.randomBytes(18).toString('base64url');
    let id;
    if (this.dbOn()) id = Number(stmt.insPlayer.run(this.sessionId, key, name, studentCode || '', JSON.stringify(look), -1, now()).lastInsertRowid);
    else id = this.players.size + 1;
    const p = {
      id, key, name, studentCode: studentCode || '', look, socketId: null, connected: false, leftAt: 0, joinedAt: now(),
      score: 0, delivered: 0, first: 0, fixed: 0, wrong: 0, robot: 0, attempts: 0, missed: 0, streak: 0, bestStreak: 0, items: [], golden: 0, log: [],
    };
    this.players.set(p.id, p); this.byKey.set(key, p);
    return p;
  }
  persist(p) {
    if (!this.dbOn()) return;
    stmt.updPlayer.run(p.name, JSON.stringify(p.look), -1, Math.round(p.score), p.delivered, p.wrong, p.attempts, 0, p.bestStreak, p.first, p.fixed, p.items.length, p.robot,
      JSON.stringify({ items: p.items, missed: p.missed, golden: p.golden, log: p.log.slice(-200) }).slice(0, 14000), p.id);
  }
  persistAll() { if (!this.dbOn()) return; db.exec('BEGIN'); try { for (const p of this.players.values()) this.persist(p); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); console.error(e); } }

  join(socket, { name, studentCode, look, key }) {
    this.lastActivity = now();
    let p = key ? this.byKey.get(key) : null;
    if (!p) {
      if (this.phase === 'ended') return { error: 'Trò chơi đã kết thúc.' };
      if (this.locked) return { error: 'Phòng đã khóa. Hãy nhờ giáo viên mở khóa.' };
      name = String(name || '').replace(/[<>]/g, '').trim().slice(0, 40);
      if (!name) return { error: 'Vui lòng nhập tên hoặc biệt danh.' };
      if (P.hasBadWords(name)) return { error: 'Tên có từ ngữ không phù hợp, em đặt tên khác nhé.' };
      if (this.settings.requireStudentCode && !String(studentCode || '').trim()) return { error: 'Vui lòng nhập mã học sinh.' };
      if (this.players.size >= (this.solo ? 1 : 200)) return { error: 'Phòng đã đủ người chơi.' };
      p = this.newPlayer({ name, studentCode: String(studentCode || '').trim().slice(0, 30), look: sanitizeLook(look) });
    }
    if (p.socketId && p.socketId !== socket.id) {
      const old = this.io.sockets.sockets.get(p.socketId);
      if (old) { old.emit('kicked', { reason: 'Em vừa vào từ thiết bị khác.' }); old.leave(this.rid); old.data.playerId = null; }
    }
    p.socketId = socket.id; p.connected = true; p.leftAt = 0;
    socket.join(this.rid); socket.data.room = this.code; socket.data.playerId = p.id;
    this.fx({ type: 'join', id: p.id, name: p.name, avatar: p.look.avatar, color: p.look.color });
    this.pushState(); this.pushRoster(); this.sendSelf(p);
    return { ok: true, key: p.key, playerId: p.id };
  }
  leave(socket) {
    const p = this.players.get(socket.data.playerId);
    if (p && p.socketId === socket.id) { p.connected = false; p.leftAt = now(); this.pushState(); this.maybeAdvance(); }
  }
  kick(id) {
    const p = this.players.get(id); if (!p) return;
    const s = p.socketId && this.io.sockets.sockets.get(p.socketId);
    if (s) { s.emit('kicked', { reason: 'Giáo viên đã mời em rời phòng (có thể do tên chưa phù hợp). Hãy tham gia lại.' }); s.leave(this.rid); s.data.playerId = null; }
    this.players.delete(id); this.byKey.delete(p.key);
    if (this.phase === 'lobby' && this.dbOn()) stmt.delPlayer.run(id);
    this.pushState(); this.pushRoster(); this.maybeAdvance();
  }
  setLook(p, look) {
    if (!['lobby', 'intro'].includes(this.phase)) return { error: 'Chỉ đổi nhân vật khi đang ở phòng chờ.' };
    p.look = sanitizeLook(look); this.persist(p); this.pushState(); this.pushRoster(); this.sendSelf(p);
    return { ok: true };
  }

  // ---------------- Hẹn giờ ----------------
  schedule(ms, fn) { clearTimeout(this.timer); this.timerFn = fn; this.timerAt = now() + ms; this.timer = setTimeout(() => { this.timer = null; if (!this.paused) fn(); }, ms); }
  unschedule() { clearTimeout(this.timer); this.timer = null; this.timerFn = null; this.timerAt = 0; }
  go(phase, ms, fn, extra) {
    this.phase = phase; this.phaseAt = now(); this.phaseUntil = ms ? now() + ms : 0; this.lastActivity = now();
    if (ms) this.schedule(ms, fn); else this.unschedule();
    this.broadcastPhase(extra); this.broadcastSelves(); this.pushState(true);
  }

  // ---------------- Điều khiển của giáo viên ----------------
  start() {
    if (this.phase !== 'lobby') return;
    if (!this.players.size) return { error: 'Chưa có học sinh nào tham gia.' };
    if (!this.usable.length) return { error: 'Bộ câu hỏi chưa có lô hàng dùng được.' };
    if (this.dbOn()) stmt.sessStatus.run('running', now(), null, 0, this.sessionId);
    this.persistAll(); this.saveCase();
    this.go('intro', (this.solo ? 5 : P.DEFAULTS.introSec) * 1000, () => this.startRound(), { intro: { startAt: now() + 300, rounds: this.rounds, plan: this.planPublic(), line: P.MC_LINES.intro } });
  }
  planPublic() { return this.plan.map((x, i) => ({ round: i + 1, name: x.info.name, desc: x.info.desc, event: x.event, shipments: x.qis.length, parcels: x.parcels, tasks: x.qis.map(qi => this.questions[qi].type) })); }
  pause() {
    if (this.paused || !['brief', 'sort', 'tally', 'convoy'].includes(this.phase)) return;
    this.paused = true; this.pausedAt = now(); this.pausedRemain = this.timerAt ? Math.max(0, this.timerAt - now()) : -1; clearTimeout(this.timer);
    this.broadcastPhase(); this.broadcastSelves(); this.pushState(true);
  }
  resume() {
    if (!this.paused) return;
    const dur = now() - this.pausedAt; this.paused = false;
    if (this.phaseUntil) this.phaseUntil += dur;
    const c = this.cur;
    if (c) { if (c.until) c.until += dur; if (c.eventTime) c.eventTime += dur; if (c.finalAt) c.finalAt += dur; for (const s of c.st.values()) s.pausedMs = (s.pausedMs || 0) + dur; }
    if (this.timerFn && this.pausedRemain >= 0) this.schedule(this.pausedRemain, this.timerFn);
    this.broadcastPhase(); this.broadcastSelves(); this.pushState(true);
  }
  setLock(v) { this.locked = !!v; this.pushState(true); }
  next() {
    if (this.paused) return { error: 'Trò chơi đang tạm dừng.' };
    if (now() - this.phaseAt < 800) return { error: 'Vừa chuyển bước, vui lòng bấm lại sau giây lát.' };
    if (['lobby', 'ended'].includes(this.phase)) return;
    if (this.phase === 'results') return this.finish();
    const fn = this.timerFn; this.unschedule(); if (fn) fn();
  }
  extend(sec) {
    if (!this.phaseUntil || !this.timerFn || this.paused || this.phase !== 'sort') return;
    const ms = (+sec || 15) * 1000; this.phaseUntil += ms; if (this.cur) { this.cur.until += ms; if (this.cur.finalAt) this.cur.finalAt += ms; }
    this.schedule(this.phaseUntil - now(), this.timerFn); this.broadcastPhase(); this.broadcastSelves();
  }
  end() {
    if (['lobby', 'results', 'ended'].includes(this.phase)) return;
    this.paused = false;
    if (this.phase === 'convoy') return this.toResults();
    if (this.cur && !this.cur.closed) this.closeRound(true);
    return this.startConvoy();
  }
  finish() {
    this.unschedule(); this.phase = 'ended'; this.phaseUntil = 0; this.persistAll();
    if (this.dbOn()) stmt.sessStatus.run('ended', now(), now(), this.results && this.results.rate >= 70 ? 1 : 0, this.sessionId);
    this.broadcastPhase(); this.pushState(true);
  }
  destroy() { clearInterval(this.slowTimer); clearTimeout(this.timer); }

  // ---------------- Vòng giao hàng ----------------
  startRound() {
    if (this.round >= this.rounds) return this.startConvoy();
    this.round++;
    const plan = this.plan[this.round - 1];
    this.cur = { round: this.round, info: plan.info, event: plan.event, qis: plan.qis, st: new Map(), start: now(), sortStart: 0, until: 0, closed: false,
      eventDone: false, eventTime: 0, finalAt: 0, finalDone: false, belt: P.beltSec(this.settings.speed, this.round), reverse: false, golden: false };
    const lines = P.MC_LINES.brief;
    this.go('brief', (this.solo ? 3 : P.DEFAULTS.briefSec) * 1000, () => this.startSort(),
      { brief: { round: this.round, name: plan.info.name, desc: plan.info.desc, line: lines[(this.round - 1) % lines.length], shipments: plan.qis.length, parcels: plan.parcels } });
  }
  startSort() {
    const c = this.cur; if (!c || c.closed) return;
    const ms = this.sortMs(); const t = now();
    c.sortStart = t; c.until = t + ms;
    if (c.event && !this.solo) c.eventTime = t + ms * (this.plan[c.round - 1].eventAt || 0.4);
    if (c.round === this.rounds && !this.solo && ms > FINAL_RUN_MS * 2) c.finalAt = c.until - FINAL_RUN_MS;
    const lines = P.MC_LINES.sort;
    this.go('sort', ms + GRACE_MS, () => this.closeRound(), { sort: { round: c.round, until: c.until, belt: c.belt, line: lines[(c.round - 1) % lines.length] } });
  }
  // Trạng thái khu phân loại của một học sinh: hàng đợi kiện (xáo trộn riêng), thứ tự cổng riêng, kết quả từng kiện
  stOf(p) {
    const c = this.cur; if (!c) return null;
    let s = c.st.get(p.id);
    if (!s) {
      const r = P.rng(P.hashSeed(this.seed, p.id, c.round));
      const ships = c.qis.map((qi, si) => {
        const sh = this.ships[qi]; const q = this.questions[qi];
        const gateOrder = sh.ordered || q.data.shuffle === false ? sh.gates.map((_, g) => g) : P.shuffled(sh.gates.map((_, g) => g), r);
        const pts = Math.max(5, Math.round((q.points || 100) / sh.parcels.length));
        return { qi, si, gateOrder, pts, order: P.shuffled(sh.parcels.map((_, k) => k), r) };
      });
      // vòng “Bưu điện quá tải”: kiện của các lô xen kẽ nhau; các vòng khác: hết lô này đến lô khác
      let queue;
      if (c.info.key === 'rush' && ships.length > 1) { queue = []; const lists = ships.map(s2 => s2.order.map(k => ({ si: s2.si, k }))); let more = true; while (more) { more = false; for (const l of lists) if (l.length) { queue.push(l.shift()); more = true; } } }
      else queue = ships.flatMap(s2 => s2.order.map(k => ({ si: s2.si, k })));
      s = { ships, queue, res: new Map(), golden: null };
      for (const it of queue) it.id = Q.tok(this.qkey(p, c.qis[it.si]), 'P', `${it.si}.${it.k}`);
      c.st.set(p.id, s);
    }
    return s;
  }
  maxTries(sh) { return sh.gates.length <= 2 ? 1 : clamp(+this.settings.maxTries || 2, 1, 3); }
  resOf(s, it) { let r = s.res.get(it.id); if (!r) { r = { tries: [], ok: false, pts: 0, done: false, at: 0 }; s.res.set(it.id, r); } return r; }

  // Học sinh giao một kiện vào cổng (hoặc nhiều cổng với câu nhiều đáp án)
  deliver(p, { round, pid, gates } = {}) {
    const c = this.cur;
    if (!c || c.closed || this.phase !== 'sort' || this.paused) return { error: this.phase === 'brief' ? 'Băng chuyền sắp chạy, chờ chút nhé!' : 'Chưa đến lúc giao hàng.' };
    if (round !== c.round) return { error: 'Ca giao hàng đã thay đổi.' };
    const t = now(); if (t > c.until + GRACE_MS) return { error: 'Đã hết giờ giao hàng.' };
    if (p._lastAct && t - p._lastAct < 250) return { error: 'Thao tác quá nhanh.' };
    p._lastAct = t;
    const s = this.stOf(p); const it = s.queue.find(x => x.id === pid);
    if (!it) return { error: 'Không tìm thấy kiện hàng này.' };
    const qi = c.qis[it.si]; const sh = this.ships[qi]; const q = this.questions[qi]; const parcel = sh.parcels[it.k]; const ship = s.ships[it.si];
    const r = this.resOf(s, it);
    if (r.done) return { error: 'Kiện hàng này đã được xử lý.' };
    let chosen = (Array.isArray(gates) ? gates : [gates]).map(Number).filter(g => Number.isInteger(g) && g >= 0 && g < sh.gates.length);
    chosen = [...new Set(chosen)];
    if (!chosen.length) return { error: 'Em hãy chọn cổng giao hàng.' };
    if (!sh.multi && chosen.length !== 1) return { error: 'Mỗi kiện chỉ giao vào một cổng.' };
    if (r.tries.some(x => x.length === chosen.length && x.every(g => chosen.includes(g)))) return { error: 'Em đã thử cổng này rồi – hãy chọn cổng khác nhé!' };
    const ok = P.checkDelivery(parcel, chosen, sh.multi);
    r.tries.push(chosen); p.attempts++;
    const max = this.maxTries(sh); const k = r.tries.length - 1;
    let item = null; let golden = false;
    if (ok) {
      const factor = k === 0 ? 1 : P.retryFactor(sh.gates.length);
      r.ok = true; r.done = true; r.pts = Math.round(ship.pts * factor); r.at = t;
      p.score += r.pts; p.delivered++; if (k === 0) p.first++; else p.fixed++;
      p.streak++; p.bestStreak = Math.max(p.bestStreak, p.streak);
      if (p.delivered % P.ITEM_EVERY === 0) { const nx = P.ITEM_ORDER.find(x => !p.items.includes(x)); if (nx) { p.items.push(nx); item = nx; } }
      if (s.golden === it.id) { golden = true; p.golden++; }
    } else {
      p.wrong++; p.streak = 0;
      if (r.tries.length >= max) { r.done = true; p.robot++; }
    }
    p.log.push({ r: c.round, qi, k: it.k, ok: ok ? 1 : 0, t: r.tries.length, pts: ok ? r.pts : 0, g: chosen });
    this.fx({ type: 'deliver', ok, first: ok && k === 0, id: p.id, avatar: p.look.avatar, color: p.look.color, si: it.si, gate: ok ? sh.gates[chosen[0]].label : '', golden, done: r.done });
    this.lastActivity = t;
    this.pushState(); this.maybeAdvance();
    const lines = ok ? P.MC_LINES.good : P.MC_LINES.bad;
    return {
      ok: true, correct: ok, points: ok ? r.pts : 0, tries: r.tries.length, left: r.done ? 0 : max - r.tries.length, done: r.done, item, golden,
      wrong: ok ? null : chosen, correctGates: r.done ? parcel.ans : null,
      explanation: r.done || ok ? q.data.explanation || '' : '', score: Math.round(p.score), delivered: p.delivered, streak: p.streak,
      message: ok ? (k === 0 ? lines[(p.delivered + it.k) % lines.length] : 'Sửa đúng rồi! Kiện hàng lên xe tải.') : r.done ? 'Robot kiểm hàng đã giao giúp kiện này. Xem cổng đúng và lời giải thích nhé!' : lines[p.wrong % lines.length],
    };
  }
  playerDone(p) { const c = this.cur; const s = c && c.st.get(p.id); if (!s) return false; return s.queue.every(it => s.res.get(it.id)?.done); }
  maybeAdvance() {
    const c = this.cur; if (!c || c.closed || this.paused || this.phase !== 'sort') return;
    const live = this.connectedPlayers(); if (!live.length) return;
    if (live.every(p => this.playerDone(p)) && this.timerAt - now() > 3500) this.schedule(2500, () => this.closeRound());
  }
  closeRound(silent) {
    const c = this.cur; if (!c || c.closed) return;
    c.closed = true; this.unschedule();
    const ships = c.qis.map((qi, si) => {
      const sh = this.ships[qi]; const q = this.questions[qi];
      const parcels = sh.parcels.map((pc, k) => ({ k, text: pc.text, image: pc.image || '', ans: pc.ans, ansText: pc.ans.map(g => sh.gates[g].label).join(' + '), first: 0, fixed: 0, robot: 0, none: 0, attempted: 0, wrongTo: {} }));
      const st = { first: 0, fixed: 0, robot: 0, none: 0, total: 0 };
      for (const p of this.players.values()) {
        const s = c.st.get(p.id); let okN = 0, pts = 0; const detail = [];
        for (let k = 0; k < sh.parcels.length; k++) {
          const it = s && s.queue.find(x => x.si === si && x.k === k); const r = it && s.res.get(it.id); const pc = parcels[k];
          st.total++;
          if (!r || !r.tries.length) { pc.none++; st.none++; p.missed++; detail.push({ k, t: [], ok: 0 }); continue; }
          pc.attempted++;
          if (r.ok) { if (r.tries.length === 1) { pc.first++; st.first++; } else { pc.fixed++; st.fixed++; } okN++; pts += r.pts; } else { pc.robot++; st.robot++; }
          for (const tr of r.tries) { if (P.checkDelivery(sh.parcels[k], tr, sh.multi)) continue; const lab = tr.map(g => sh.gates[g].label).join(' + '); pc.wrongTo[lab] = (pc.wrongTo[lab] || 0) + 1; }
          detail.push({ k, t: r.tries.map(tr => tr.map(g => sh.gates[g].label).join(' + ')), ok: r.ok ? 1 : 0 });
        }
        if (s && this.dbOn()) { try { stmt.insAnswer.run(this.sessionId, p.id, qi, q.id || null, `v${c.round}.${si + 1}`, JSON.stringify(detail).slice(0, 6000), sh.parcels.length ? okN / sh.parcels.length : 0, okN === sh.parcels.length ? 1 : 0, pts, 0, 0, 0, now()); } catch (e) { console.error(e); } }
      }
      for (const pc of parcels) { const w = Object.entries(pc.wrongTo).sort((a, b) => b[1] - a[1])[0]; pc.confused = w ? { label: w[0], n: w[1] } : null; pc.rate = pc.attempted ? Math.round((pc.first + pc.fixed) / pc.attempted * 100) : 0; delete pc.wrongTo; }
      const att = st.total - st.none;
      return { qi, si, type: q.type, text: q.data.text, head: sh.head, media: q.data.media || null, gates: sh.gates.map(g => g.label), explanation: q.data.explanation || '', parcels,
        stats: { ...st, attempted: att, rate: att ? Math.round((st.first + st.fixed) / att * 100) : 0, firstRate: att ? Math.round(st.first / att * 100) : 0 } };
    });
    const summary = { round: c.round, name: c.info.name, event: c.event, ships };
    this.history.push(summary);
    for (const p of this.players.values()) this.toPlayer(p, 'tally', this.tallyFor(p, c, summary));
    this.persistAll(); this.saveCase();
    if (silent) return;
    this.go('tally', (this.solo ? 10 : P.DEFAULTS.tallySec) * 1000, () => this.startRound(), { tally: this.tallyPublic(summary) });
  }
  // sổ kiểm hàng của một học sinh: kiện giao nhầm / chưa giao kèm cổng đúng và giải thích
  tallyFor(p, c, summary) {
    const s = c.st.get(p.id); let ok = 0, first = 0, fixed = 0, robot = 0, none = 0, pts = 0; const review = [];
    summary.ships.forEach((shp, si) => {
      const sh = this.ships[shp.qi];
      sh.parcels.forEach((pc, k) => {
        const it = s && s.queue.find(x => x.si === si && x.k === k); const r = it && s.res.get(it.id);
        if (r && r.ok) { ok++; pts += r.pts; if (r.tries.length === 1) first++; else fixed++; return; }
        if (r && r.tries.length) robot++; else none++;
        if (review.length < 8) review.push({ text: pc.text, image: pc.image || '', correct: pc.ans.map(g => sh.gates[g].label).join(' + '), wrong: r && r.tries.length ? r.tries[0].map(g => sh.gates[g].label).join(' + ') : '', explanation: this.questions[shp.qi].data.explanation || '' });
      });
    });
    return { round: c.round, name: c.info.name, ok, first, fixed, robot, none, total: ok + robot + none, points: pts, score: Math.round(p.score), review };
  }
  tallyPublic(summary) {
    return { round: summary.round, name: summary.name, ships: summary.ships.map(s => ({ text: s.text, type: s.type, gates: s.gates, stats: s.stats,
      parcels: s.parcels.map(pc => ({ text: pc.text, image: pc.image, ansText: pc.ansText, rate: pc.rate, confused: pc.confused, attempted: pc.attempted })), explanation: s.explanation })) };
  }

  // ---------------- Chuyến xe cuối cùng & danh hiệu ----------------
  classRate() { let ok = 0, n = 0; for (const h of this.history) for (const s of h.ships) { ok += s.stats.first + s.stats.fixed; n += s.stats.attempted; } return n ? ok / n : 0; }
  trucks() {
    const map = new Map();
    for (const h of this.history) for (const s of h.ships) for (const pc of s.parcels) { const n = pc.first + pc.fixed; if (!n) continue; map.set(pc.ansText, (map.get(pc.ansText) || 0) + n); }
    return [...map.entries()].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n).slice(0, 8);
  }
  missedList() {
    const out = [];
    for (const h of this.history) for (const s of h.ships) for (const pc of s.parcels) if (pc.attempted && pc.rate < 60) out.push({ text: pc.text, image: pc.image, ansText: pc.ansText, rate: pc.rate, confused: pc.confused, explanation: s.explanation, round: h.round });
    return out.sort((a, b) => a.rate - b.rate).slice(0, 8);
  }
  startConvoy() {
    this.unschedule();
    this.results = this.buildResults();
    this.persistAll(); this.saveCase();
    for (const p of this.players.values()) this.toPlayer(p, 'final', this.personalFinal(p));
    this.go('convoy', (this.solo ? 8 : P.DEFAULTS.convoySec) * 1000, () => this.toResults(), { convoy: { trucks: this.results.trucks, delivered: this.results.totals.delivered, rate: this.results.rate, classTitle: this.results.classTitle, line: P.MC_LINES.convoy } });
  }
  toResults() {
    this.unschedule();
    if (!this.results) this.results = this.buildResults();
    if (this.solo && this.onSoloDone) for (const p of this.players.values()) this.onSoloDone(p);
    this.go('results', (this.solo ? 90 : P.DEFAULTS.resultsSec) * 1000, () => this.finish(), { results: this.results });
  }
  card(p) { return { id: p.id, name: p.name, avatar: p.look.avatar, color: p.look.color, items: p.items, score: Math.round(p.score), delivered: p.delivered, first: p.first, fixed: p.fixed, wrong: p.wrong, attempts: p.attempts, accuracy: this.accuracy(p) }; }
  accuracy(p) { const tried = p.delivered + p.robot; return tried ? Math.round(p.first / Math.max(1, p.attempts) * 100) : 0; }
  awardTitles() {
    const ps = [...this.players.values()];
    const rules = [
      ['king', p => p.delivered * 1000 + p.score, p => p.delivered > 0],
      ['sorter', p => p.first * 1000 + p.score / 100, p => p.first > 0],
      ['precise', p => this.accuracy(p) * 1000 + p.delivered, p => this.accuracy(p) >= 60 && p.delivered >= Math.min(4, Math.max(1, this.maxDelivered() / 2))],
      ['star', p => p.fixed * 1000 + p.delivered, p => p.fixed > 0],
    ];
    const used = new Set(); const out = [];
    for (const [key, score, ok] of rules) {
      const cands = ps.filter(ok).sort((a, b) => score(b) - score(a));
      const pick = cands.find(p => !used.has(p.id)) || cands[0];
      if (!pick) continue; used.add(pick.id);
      out.push({ key, name: P.TITLES[key].name, desc: P.TITLES[key].desc, player: this.card(pick) });
    }
    return out;
  }
  maxDelivered() { let m = 0; for (const p of this.players.values()) m = Math.max(m, p.delivered); return m; }
  buildResults() {
    const ps = [...this.players.values()];
    const ranked = ps.slice().sort((a, b) => b.score - a.score || b.delivered - a.delivered).filter(p => p.score > 0);
    const rate = Math.round(this.classRate() * 100);
    return { titles: this.awardTitles(), top: ranked.slice(0, 3).map(p => this.card(p)), board: ranked.slice(0, 10).map(p => this.card(p)),
      rate, classTitle: P.classTitle(this.classRate()), trucks: this.trucks(), missed: this.missedList(),
      players: ps.length, rounds: this.history.length, className: this.settings.className || '',
      totals: { delivered: ps.reduce((s, p) => s + p.delivered, 0), first: ps.reduce((s, p) => s + p.first, 0), fixed: ps.reduce((s, p) => s + p.fixed, 0), wrong: ps.reduce((s, p) => s + p.wrong, 0), robot: ps.reduce((s, p) => s + p.robot, 0), parcels: this.history.reduce((s, h) => s + h.ships.reduce((a, x) => a + x.parcels.length, 0), 0) } };
  }
  personalFinal(p) {
    const r = this.results || this.buildResults();
    const rank = [...this.players.values()].sort((a, b) => b.score - a.score || b.delivered - a.delivered).findIndex(x => x.id === p.id) + 1;
    const total = this.history.reduce((s, h) => s + h.ships.reduce((a, x) => a + x.parcels.length, 0), 0);
    return { ...this.card(p), rank, players: this.players.size, total, robot: p.robot, missed: p.missed, golden: p.golden, bestStreak: p.bestStreak,
      titles: r.titles.filter(x => x.player && x.player.id === p.id).map(x => x.name), classTitle: r.classTitle, classRate: r.rate,
      rounds: this.history.map(h => { const mine = p.log.filter(x => x.r === h.round); const ok = mine.filter(x => x.ok).length; const n = h.ships.reduce((a, x) => a + x.parcels.length, 0); return { round: h.round, name: h.name, ok, total: n }; }) };
  }
  saveCase() {
    if (!this.dbOn()) return;
    stmt.sessCase.run(JSON.stringify({
      history: this.history.map(h => ({ round: h.round, name: h.name, event: h.event, ships: h.ships.map(s => ({ qi: s.qi, type: s.type, text: s.text, gates: s.gates, explanation: s.explanation, stats: s.stats,
        parcels: s.parcels.map(pc => ({ k: pc.k, text: pc.text, ansText: pc.ansText, first: pc.first, fixed: pc.fixed, robot: pc.robot, none: pc.none, attempted: pc.attempted, rate: pc.rate, confused: pc.confused })) })) })),
      plan: this.planPublic(), summary: this.results ? { rate: this.results.rate, classTitle: this.results.classTitle, trucks: this.results.trucks } : null,
      titles: this.results ? this.results.titles.map(t => ({ key: t.key, name: t.name, player: t.player ? t.player.name : '' })) : null,
      seed: this.seed, className: this.settings.className || '' }), this.sessionId);
  }

  slowTick() {
    const c = this.cur;
    if (c && !c.closed && !this.paused && this.phase === 'sort') {
      const t = now();
      if (c.eventTime && !c.eventDone && t >= c.eventTime) {
        c.eventDone = true; const ev = P.EVENTS[c.event];
        if (c.event === 'reverse') c.reverse = true;
        if (c.event === 'secret') { c.golden = true; for (const p of this.players.values()) { const s = this.stOf(p); const open = s.queue.filter(it => !s.res.get(it.id)?.done); if (open.length) s.golden = open[open.length > 1 ? 1 : 0].id; this.sendSelf(p); } }
        if (ev) { this.fx({ type: 'event', key: c.event, line: ev.line }); this.io.to(this.rid).emit('notice', { kind: 'event', key: c.event, text: ev.line }); }
        if (c.event === 'reverse') this.broadcastSelves();
      }
      if (c.finalAt && !c.finalDone && t >= c.finalAt) {
        c.finalDone = true;
        this.fx({ type: 'finalrun', line: P.FINAL_RUN.line, until: c.until });
        this.io.to(this.rid).emit('notice', { kind: 'finalrun', text: P.FINAL_RUN.line, until: c.until });
      }
    }
    if (this._stateDirty) this.pushState(true);
  }

  // ---------------- Gửi dữ liệu ----------------
  toPlayer(p, ev, data) { if (p && p.socketId) this.io.to(p.socketId).emit(ev, data); }
  fx(ev) { this.io.to(this.hostRoom).emit('fx', ev); }
  leaderboard(limit = 10) { return [...this.players.values()].sort((a, b) => b.score - a.score || b.delivered - a.delivered).slice(0, limit).filter(p => p.score > 0).map((p, i) => ({ rank: i + 1, id: p.id, name: p.name, avatar: p.look.avatar, color: p.look.color, score: Math.round(p.score), delivered: p.delivered })); }
  // khu phân loại của một học sinh: các lô (cổng theo thứ tự riêng) và hàng đợi kiện – KHÔNG có đáp án của kiện chưa xử lý
  stationView(p) {
    const c = this.cur;
    if (!c || !['brief', 'sort', 'tally'].includes(this.phase)) return null;
    const s = this.stOf(p);
    const ships = s.ships.map(sp => { const sh = this.ships[sp.qi]; const q = this.questions[sp.qi];
      return { si: sp.si, type: q.type, task: P.TASKS[q.type]?.short || '', head: sh.head, media: sh.head ? sh.media || null : null, multi: !!sh.multi, ordered: !!sh.ordered, pts: sp.pts, maxTries: this.maxTries(sh),
        gates: sp.gateOrder.map(g => ({ g, label: sh.gates[g].label, image: sh.gates[g].image || '' })) }; });
    const showAll = this.phase !== 'brief';
    const queue = s.queue.map(it => { const sh = this.ships[c.qis[it.si]]; const pc = sh.parcels[it.k]; const r = s.res.get(it.id);
      const o = { id: it.id, si: it.si, text: showAll ? pc.text : '', image: showAll ? pc.image || '' : '', media: showAll && pc.media ? pc.media : null, tries: r ? r.tries : [], ok: r ? r.ok : false, done: r ? r.done : false, pts: r ? r.pts : 0, golden: s.golden === it.id };
      if (r && r.done) { o.correct = pc.ans; o.explanation = this.questions[c.qis[it.si]].data.explanation || ''; }
      return o; });
    return { round: c.round, total: this.rounds, name: c.info.name, key: c.info.key, phase: this.phase, until: this.phase === 'sort' ? c.until : this.phaseUntil, closed: c.closed,
      belt: c.belt, reverse: c.reverse, secret: c.info.key === 'secret', solo: this.solo, ships, queue };
  }
  phasePayload(extra = {}) {
    const base = {
      phase: this.phase, name: P.PHASES[this.phase] || '', round: this.round, total: this.rounds,
      until: this.phaseUntil, serverNow: now(), paused: this.paused, solo: this.solo, title: this.setTitle, className: this.settings.className || '',
      roundName: this.cur ? this.cur.info.name : '', roundKey: this.cur ? this.cur.info.key : '', event: this.cur ? this.cur.event : null,
      leaderboard: this.leaderboardVisible ? this.leaderboard(5) : null,
    };
    if (this.phase === 'tally' && this.history.length) base.tally = this.tallyPublic(this.history[this.history.length - 1]);
    if (['convoy', 'results', 'ended'].includes(this.phase) && this.results) base.results = this.results;
    return { ...base, ...extra };
  }
  broadcastPhase(extra = {}) {
    const pl = this.phasePayload(extra);
    this.io.to(this.rid).emit('phase', pl);
    this.io.to(this.hostRoom).emit('phase', { ...pl, host: this.hostRound() });
  }
  selfPayload(p) {
    return { id: p.id, name: p.name, look: p.look, score: Math.round(p.score), delivered: p.delivered, first: p.first, fixed: p.fixed, wrong: p.wrong, streak: p.streak, items: p.items, serverNow: now(), station: this.stationView(p) };
  }
  sendSelf(p) { if (p.socketId) this.io.to(p.socketId).emit('self', this.selfPayload(p)); }
  broadcastSelves() { for (const p of this.players.values()) this.sendSelf(p); }
  rosterPayload() { return [...this.players.values()].map(p => ({ id: p.id, name: p.name, avatar: p.look.avatar, color: p.look.color, items: p.items, connected: p.connected })); }
  pushRoster() { if (this._rosterTimer) return; this._rosterTimer = setTimeout(() => { this._rosterTimer = null; this.io.to(this.hostRoom).emit('roster', this.rosterPayload()); }, 400); }
  // màn trình chiếu: tiến độ cả lớp theo từng lô và các nhầm lẫn thường gặp (ẩn danh, không lộ đáp án khi đang giao)
  hostRound() {
    const c = this.cur; if (!c) return null;
    const live = [...this.players.values()];
    const ships = c.qis.map((qi, si) => {
      const sh = this.ships[qi]; const q = this.questions[qi]; let ok = 0, first = 0, wrong = 0, done = 0, tried = 0; const total = sh.parcels.length * live.length;
      const conf = new Map();
      for (const p of live) { const s = c.st.get(p.id); if (!s) continue;
        for (const it of s.queue) { if (it.si !== si) continue; const r = s.res.get(it.id); if (!r || !r.tries.length) continue; tried++; if (r.ok) { ok++; if (r.tries.length === 1) first++; } if (r.done) done++;
          for (const tr of r.tries) if (!P.checkDelivery(sh.parcels[it.k], tr, sh.multi)) { wrong++; const key = `${it.k}|${tr.join(',')}`; conf.set(key, (conf.get(key) || 0) + 1); } } }
      const top = [...conf.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([key, n]) => { const [k, g] = key.split('|'); return { text: P.plain(sh.parcels[+k].text).slice(0, 90), wrong: g.split(',').map(x => sh.gates[+x]?.label).join(' + '), n }; });
      return { si, qi, type: q.type, task: P.TASKS[q.type]?.short || '', head: P.plain(sh.head || q.data.text).slice(0, 140), gates: sh.gates.map(g => g.label), parcels: sh.parcels.length,
        progress: { ok, first, wrong, done, tried, total }, confusion: c.closed || this.phase !== 'sort' ? top : top.map(x => ({ ...x, text: x.text })) };
    });
    let doneP = 0; for (const p of live) if (p.connected && this.playerDone(p)) doneP++;
    return { round: c.round, name: c.info.name, key: c.info.key, event: c.event, until: c.until, closed: c.closed, sortStart: c.sortStart, belt: c.belt, finalAt: c.finalAt, ships, doneP };
  }
  hostState() {
    const players = [...this.players.values()].map(p => ({ id: p.id, name: p.name, avatar: p.look.avatar, color: p.look.color, items: p.items, connected: p.connected, score: Math.round(p.score), delivered: p.delivered, first: p.first, fixed: p.fixed, wrong: p.wrong, done: this.cur ? this.playerDone(p) : false }));
    return {
      code: this.code, sessionId: this.sessionId, setTitle: this.setTitle, settings: this.settings, phase: this.phase, paused: this.paused, locked: this.locked,
      round: this.round, total: this.rounds, players, connectedCount: this.connectedPlayers().length, usableCount: this.usable.length, plan: this.planPublic(),
      leaderboard: this.leaderboard(10), leaderboardVisible: this.leaderboardVisible,
      history: this.history.map(h => ({ round: h.round, name: h.name, ships: h.ships.map(s => ({ text: P.plain(s.text).slice(0, 100), rate: s.stats.rate, first: s.stats.first, attempted: s.stats.attempted })) })),
      delivered: players.reduce((a, p) => a + p.delivered, 0),
      estimateSec: P.estimateSec(this.rounds, sortSecOf(this.settings)), round_: this.hostRound(),
    };
  }
  pushState(immediate) {
    if (!immediate) { this._stateDirty = true; return; }
    this._stateDirty = false; this.io.to(this.hostRoom).emit('state', this.hostState());
  }
}

module.exports = { PostRoom, usableQuestions, planRounds };
