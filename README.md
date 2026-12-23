# BƯU ĐIỆN NÁO LOẠN – GIAO HÀNG SIÊU TỐC

Trò chơi ôn tập **5–7 phút** cho cả lớp (tối đa 60 học sinh). Cả lớp làm việc trong một trung tâm giao hàng khổng lồ. Mỗi học sinh có một **bàn phân loại** riêng. Kiện hàng mang nội dung bài học chạy trên băng chuyền. Học sinh đọc nhãn rồi **kéo thả (hoặc chạm)** kiện vào đúng **cổng giao hàng**.

Máy chủ chấm ngay và có giải thích. Kiện giao nhầm quay về **khu kiểm tra** để học sinh sửa lại. Không ai bị loại.

## Chương trình (mặc định 6 phút)

| Giai đoạn | Thời gian | Nội dung |
|---|---|---|
| Tham gia | ~60 giây | Quét QR / nhập mã, nhập tên, chọn nhân viên giao hàng |
| Giới thiệu | 15 giây | Robot điều phối Tem-Tem giới thiệu trung tâm, luật chơi và 3 vòng |
| 3 vòng | 3 × (5 giây chuẩn bị + 62 giây phân loại + 8 giây kiểm đếm) | **Khởi động** → **Bưu điện quá tải** (nhiều dạng xen kẽ) → **Giao hàng bí mật** (kiện niêm phong: hình ảnh, đoạn mã, tình huống) |
| Chuyến xe cuối cùng | 40 giây | Tất cả xe tải cùng xuất bến. Máy quay nhìn từ trên cao theo đoàn xe qua thành phố, có đèn, nhạc và pháo giấy |
| Danh hiệu | 20 giây | Vua giao hàng, Chuyên gia phân loại, Bậc thầy chính xác, Nhân viên xuất sắc |

Vòng chuyển sớm khi cả lớp đã giao xong.

**8 dạng nhiệm vụ.** Mỗi câu hỏi là một **lô hàng** gồm các kiện và các cổng:

- Phân loại khái niệm. Ví dụ: Bàn phím → Thiết bị vào. Phân loại được cả đoạn mã theo kết quả chạy.
- Đúng hay sai.
- Nhiều nhận định đúng/sai.
- Ghép cặp: câu hỏi – đáp án, hình ảnh – tên gọi.
- Sắp xếp quy trình: cổng là vị trí 1, 2, 3…
- Hoàn thành nội dung còn thiếu, có từ gây nhiễu.
- Trắc nghiệm: chọn một cổng.
- Nhiều đáp án: chọn nhiều cổng rồi xác nhận.

Giáo viên tự đặt tên cổng, thêm hình ảnh, công thức (KaTeX) và đoạn mã.

**Chấm điểm** (ưu tiên độ chính xác hơn tốc độ):

- Giao đúng ngay lần đầu được 100% điểm của kiện.
- Sửa đúng ở lần sau được 50%.
- Lô chỉ có 2 cổng thì không sửa lại. Nếu giao nhầm, robot giao hộ và học sinh xem giải thích.
- Cứ 3 kiện giao đúng thì nhận một vật phẩm trang trí.

**Tình huống bất ngờ** (chỉ để vui, không làm mất bài hay điểm):

- robot làm đổ thùng hàng;
- xe tải khổng lồ;
- kiện hàng bí mật màu vàng;
- băng chuyền đổi hướng;
- mưa kiện hàng.

Ngoài ra còn có thông báo **chuyến giao hàng đặc biệt cuối cùng** 15 giây trước khi hết vòng cuối.

## Tính năng chính

- **Giáo viên:**
  - Đăng ký và đăng nhập.
  - Ngân hàng kiện hàng: tạo, sửa, sao chép, sắp xếp; lọc theo môn, khối, chủ đề.
  - Nhập Excel / CSV / Word, có tệp Excel mẫu.
  - Xem trước lô hàng đúng như học sinh sẽ thấy.
  - Kiểm tra bộ và dự kiến các vòng.
- **Tạo phòng:**
  - Mã 6 số, link và mã QR (phóng to toàn màn hình).
  - Tùy chỉnh tốc độ băng chuyền (chậm / vừa / nhanh), số vòng, thời gian phân loại, số lô mỗi vòng, số lần giao, mức độ, tình huống, giọng nói robot, bảng xếp hạng, mã học sinh.
- **Màn trình chiếu:**
  - Trung tâm giao hàng Canvas 2.5D: băng chuyền, máy quét, cửa nhận hàng, xe tải, xe nâng, cần cẩu, thang nâng, nhân viên và robot Tem-Tem có biểu cảm.
  - Máy quay đổi góc theo sự kiện.
  - Theo dõi tiến độ từng lô theo thời gian thực.
  - Tạm dừng, tiếp tục, khóa phòng, thêm giờ, chuyển phần, kết thúc.
  - Thống kê kiện hay nhầm và cổng hay bị chọn nhầm.
- **Học sinh:**
  - Không cần tài khoản. Chọn nhân vật giao hàng và màu áo.
  - Kéo thả hoặc chạm để giao; có phản hồi và giải thích ngay.
  - Đếm số kiện giao đúng; tự kết nối lại khi rớt mạng.
  - Chạy tốt trên điện thoại, máy tính bảng, máy tính và máy chiếu.
- **Âm thanh** (tự soạn bằng WebAudio):
  - nhạc nhanh vui nhộn, nhạc cao trào khi xe cuối xuất bến, nhạc chiến thắng và tiếng vỗ tay;
  - tiếng băng chuyền, động cơ, còi xe, máy quét, giao hàng thành công;
  - giọng robot điều phối tiếng Việt;
  - nút tắt tiếng và chỉnh âm lượng.
- **Báo cáo:**
  - Điểm, kiện giao đúng, đúng ngay, sửa đúng, giao nhầm, độ chính xác, danh hiệu.
  - Thống kê theo lô và theo kiện; kiến thức lớp còn nhầm lẫn.
  - Chi tiết từng lần giao.
  - Xuất Excel / CSV / PDF.
- **Tự luyện:** link riêng cho học sinh tự phân loại một mình.

## Chạy trên máy tính

Yêu cầu **Node.js 22.13 trở lên**. Trò chơi dùng SQLite tích hợp sẵn nên không cần cài cơ sở dữ liệu.

```bash
npm install
```

```bash
npm start
```

Mở `http://localhost:3000`:

- **Giáo viên** vào `/giao-vien` và đăng ký, sau đó bấm **Tạo phòng chơi** để mở màn trình chiếu có mã QR.
- **Học sinh** quét mã QR, hoặc vào `/play` rồi nhập mã phòng.

## Đưa lên Internet

### Render + Neon (miễn phí)

1. Trên Render chọn **New → Blueprint** rồi chọn kho này. Tệp `render.yaml` đã cấu hình sẵn.
2. Dán chuỗi kết nối Neon vào biến `DATABASE_URL`. Có thể dùng chung cơ sở dữ liệu với các trò chơi khác vì dữ liệu nằm trong bảng `bd_files`.
3. Link có dạng `https://buu-dien-nao-loan.onrender.com`.

### Docker

```bash
docker build -t buu-dien-nao-loan .
```

```bash
docker run -d --name buu-dien-nao-loan -p 3000:3000 -v buudien-data:/data -e PUBLIC_URL=https://ten-mien-cua-ban.vn --restart unless-stopped buu-dien-nao-loan
```

### Biến môi trường

| Biến | Ý nghĩa | Mặc định |
|---|---|---|
| `PORT` | Cổng máy chủ | `3000` |
| `PUBLIC_URL` | Địa chỉ công khai để tạo link và mã QR | Tự nhận |
| `DATA_DIR` | Thư mục lưu CSDL và tệp tải lên | `./data` |
| `DB_FILE` | Tệp CSDL SQLite | `DATA_DIR/buudien.db` |
| `TOKEN_SECRET` | Khóa ký mã học sinh và mã kiện hàng | Tự tạo trong `DATA_DIR/.token-secret` |
| `DATABASE_URL` | PostgreSQL (Neon) để sao lưu khi dùng gói miễn phí | – |

## Kiểm thử

```bash
npm test
```

Kiểm thử nhanh (142 mục) bao gồm:

- 8 dạng nhiệm vụ chuyển thành lô hàng và cách chấm;
- tài khoản, phân quyền, nhập Excel/CSV/Word;
- vòng chơi: chuẩn bị → phân loại → giao nhầm, sửa lại → kiểm đếm → chuyến xe cuối → danh hiệu;
- không lộ cổng đúng trước khi kiện được giao xong;
- kết nối lại, tình huống bất ngờ không đổi điểm;
- báo cáo, xuất tệp, tự luyện, bảo vệ thông tin học sinh.

```bash
npm run loadtest -- http://localhost:3000 60
```

Kiểm thử tải: 60 học sinh mô phỏng chơi trọn buổi, có rớt mạng và kết nối lại. Học sinh mô phỏng chỉ dùng khi kiểm thử, không bao giờ xuất hiện trong phòng thật.

## Bảo mật & quyền riêng tư

- Máy chủ chấm điểm, giữ đáp án và kiểm soát thời gian.
  - Mã kiện hàng được ký HMAC.
  - Cổng đúng chỉ gửi xuống khi kiện đã giao xong.
  - Có chống gửi dồn dập.
- Chỉ giáo viên chủ phòng (đăng nhập bằng cookie httpOnly) mới điều khiển được phòng và xem báo cáo. Mật khẩu được băm bằng bcrypt.
- Học sinh chỉ cần nhập tên. Bảng xếp hạng chỉ hiển thị nhóm dẫn đầu, không nêu tên học sinh điểm thấp.
- Không có mua bán bằng tiền thật.

## Cấu trúc thư mục

```
server/
  index.js              API, trang, sự kiện thời gian thực, bộ kiện hàng mẫu
  questions.js          8 dạng nhiệm vụ, kiểm tra dữ liệu, mã kiện hàng
  importer.js           Nhập Excel / CSV / Word, tệp mẫu
  reports.js            Báo cáo, xuất Excel / CSV / PDF
  game/postroom.js      Luật chơi: vòng, bàn phân loại, giao hàng, sửa lại, tình huống, danh hiệu
  game/catalog.js       Cài đặt mặc định, xếp lô hàng vào các vòng
  persist.js            Sao lưu Neon
public/
  js/shared/post.mjs    Lô hàng, cổng, vòng, tình huống, nhân vật, danh hiệu – dùng chung trình duyệt và máy chủ
  js/depot.js           Trung tâm giao hàng Canvas 2.5D, robot Tem-Tem, máy quay, đoàn xe thành phố
  js/art.js             Nhân vật giao hàng và vật phẩm (SVG)
  js/play.js            Màn học sinh (bàn phân loại)
  js/host.js            Màn trình chiếu
  js/teacher.js         Trang giáo viên
  js/qeditor.js         Trình soạn lô hàng
  js/audio.js           Nhạc, hiệu ứng âm thanh WebAudio, giọng đọc
tests/
  smoke-test.js         Kiểm thử nhanh
  load-test.js          Kiểm thử tải
```
