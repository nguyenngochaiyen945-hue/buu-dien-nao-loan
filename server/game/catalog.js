// Danh mục trò chơi: nhân vật giao hàng và thiết lập mặc định của phòng
'use strict';
const C = require('../../public/js/shared/post.mjs');

const LOOKS = {
  avatars: Object.fromEntries(Object.entries(C.AVATARS).map(([k, v]) => [k, v.name])),
  colors: ['#ff5fa2', '#3fa9f5', '#ffc83d', '#7ee06a', '#a855f7', '#ff7a3d', '#22d3c5', '#ff4b5c'],
};
function sanitizeLook(l) {
  l = l && typeof l === 'object' ? l : {};
  const idx = (v, n, d) => { v = Math.floor(+v); return Number.isFinite(v) ? Math.max(0, Math.min(n - 1, v)) : d; };
  return { avatar: Object.prototype.hasOwnProperty.call(C.AVATARS, l.avatar) ? l.avatar : 'toc', color: idx(l.color, LOOKS.colors.length, 0) };
}

const DEFAULT_SETTINGS = {
  minutes: 6,                // thời lượng dự kiến
  rounds: 3,                 // số vòng giao hàng (mỗi vòng: chuẩn bị 5 s → phân loại 62 s → kiểm đếm 8 s)
  sortSec: 62,               // thời gian phân loại mỗi vòng
  speed: 'normal',           // tốc độ băng chuyền: slow / normal / fast
  perRound: 0,               // số lô hàng (câu hỏi) mỗi vòng; 0 = tự tính theo tốc độ băng chuyền
  maxTries: 2,               // số lần giao tối đa cho mỗi kiện (lô 2 cổng: 1 lần)
  levels: [],                // giới hạn mức độ (rỗng = mọi mức độ)
  events: true,              // tình huống bất ngờ (chỉ giải trí)
  className: '',
  voice: true,               // robot điều phối nói bằng giọng tiếng Việt trên màn chiếu
  showLeaderboard: true,
  requireStudentCode: false,
};

module.exports = { LOOKS, sanitizeLook, DEFAULT_SETTINGS };
