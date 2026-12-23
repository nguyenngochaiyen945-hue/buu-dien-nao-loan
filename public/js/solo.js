// Chế độ tự luyện: một học sinh tự phân loại các kiện hàng của bộ đề (máy chủ chấm, không có bạn ảo, không lưu vào lịch sử lớp)
import { $, esc, api } from './common.js';

const code = new URLSearchParams(location.search).get('ma') || '';
const main = $('#main');
async function start() {
  let d; try { d = await api(`/api/practice/${encodeURIComponent(code)}`); } catch (e) { main.innerHTML = `<div class="panel post-panel center"><h2>Không mở được bài tự luyện</h2><p>${esc(e.message)}</p></div>`; return; }
  main.innerHTML = `<div class="panel post-panel stack center"><h2>${esc(d.title)}</h2><p class="muted">${d.count} lô hàng · ${d.parcels} kiện hàng${[d.subject, d.grade].filter(Boolean).length ? ' • ' + esc([d.subject, d.grade].filter(Boolean).join(' • ')) : ''}</p>
    <p>Robot điều phối Tem-Tem đã xếp sẵn kiện hàng lên băng chuyền. Em đọc nhãn, kéo kiện vào đúng cổng. Giao nhầm thì kiện quay về khu kiểm tra để em sửa lại!</p>
    <a class="btn neon xl" href="/play?tuhoc=${encodeURIComponent(code)}">Bắt đầu tự luyện</a>
    <p class="muted small">Không cần tài khoản. Kết quả chỉ gửi cho thầy cô đã chia sẻ đường link này.</p></div>`;
}
start();
