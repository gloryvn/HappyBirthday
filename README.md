# Multi-branch Website — Thiệp sinh nhật & Photocard 3D

Website được phân nhánh theo đường dẫn (URL Routing) trên cùng một tên miền chính với các trang độc lập:

| Đường dẫn | Mô tả | Thư mục / File quản lý |
| --- | --- | --- |
| `/` (Root URL) | **Trang trắng hoàn toàn** — không hiển thị nội dung, không tiết lộ sự tồn tại của các nhánh con và không tự động chuyển hướng. | `app.py` (`root_blank`) |
| `/happybirthdaymain` | **Trang chào mừng và chúc mừng sinh nhật** (3 giai đoạn: hộp quà, bánh kem, album kỷ niệm & thư chúc mừng). | `templates/index.html`, `static/` |
| `/jake` | **Trang Photocard 3D của Jake** — giao diện, hình ảnh (`front`/`back`) và hiệu ứng xoay 3D hoàn toàn độc lập. | `jake/templates/index.html`, `jake/static/` |
| `/co-ma-la-duoc` | **Trang chúc mừng hoàn thành trò chơi "Tìm mã"** — CONGRATULATIONS!, hạt sáng lấp lánh, pháo giấy pastel, nút "Tiếp tục" mở màn "món quà nhỏ". Sửa chữ tại `co_ma_la_duoc/static/js/config.js`. | `co_ma_la_duoc/` |
| `/giai` | **Hành trình quyển sách "Giải" (3D Cinematic)** — Quyển sách 3D xoay mở đầu, lật từng trang qua 5 chương của `Giai.pdf` (mật mã chương 1–4, khói tan trang sách, cuộn phim 35mm 5 mốc thời gian, photocard 3D Jake, ghép tranh 3D 80 mảnh & khóa rương `333` ở bìa sau). | `giai/` |

## Chạy website

```bash
pip install -r requirements.txt
python app.py                     # mở http://127.0.0.1:5000
```

Các đường dẫn truy cập:
- Trang chủ (trắng hoàn toàn): `http://127.0.0.1:5000/`
- Nhánh sinh nhật: `http://127.0.0.1:5000/happybirthdaymain`
- Nhánh Photocard của Jake: `http://127.0.0.1:5000/jake`
- Nhánh Có mã là được: `http://127.0.0.1:5000/co-ma-la-duoc`
- Nhánh sách 3D "Giải": `http://127.0.0.1:5000/giai`

Mở trên điện thoại (cùng mạng Wi-Fi):

```bash
python app.py --host 0.0.0.0
python app.py --host 0.0.0.0 --https   # bật HTTPS tự ký nếu muốn dùng cảm biến xoay trên /jake
```

## Cá nhân hóa — chỉ sửa 1 file: `static/js/config.js`

| Muốn đổi | Chỗ sửa trong config.js |
| --- | --- |
| Tên người nhận | `name` |
| Số lần nhấn bánh | `taps` |
| Lời chúc phần hero | `heroText` |
| Bức thư lời chúc | `wishes` (mỗi phần tử = 1 đoạn) |
| Lời nhắn trong phong bì | `lastMessage` (giữ ngắn để vừa lá thư) |
| Ảnh kỷ niệm + caption | `photos` |
| Nhạc nền | `music` |
| Màu sắc chủ đạo | `colors` (pink / cream / cherry / gold) |
| Thông điệp các mốc nhấn bánh | `milestones` |

## Thêm ảnh kỷ niệm

1. Đặt ảnh vào `static/images/` (khuyên dùng `memory-01.jpg`, `memory-02.jpg`, ...).
2. Khai báo trong `config.js` → `photos`: `{ src: "static/images/memory-01.jpg", caption: "..." }`.

Ảnh chưa có file sẽ tự hiển thị ô trang trí pastel — website vẫn đẹp khi chưa thay ảnh.

Khi chạy bằng `python app.py`, ảnh được tự resize + nén WebP qua đường dẫn `/img/...?w=...`
và cache trong `instance/image-cache/`, giúp điện thoại tải nhanh hơn nhiều. Nếu mở trang
bằng Live Server, website tự quay về dùng ảnh gốc.

## Dây kỷ niệm tự chạy & lời chúc gõ chữ (`static/js/memories.js`, `static/css/memories.css`)

- **Hộp quà, Bánh kem 3 tầng, Phong bì & Lá thư vẽ từng nét:** thay các khối hình/icon phẳng bằng hình minh họa SVG nhiều lớp (ruy-băng thắt nơ nhiều cánh, bánh kem 3 tầng kem chảy kèm cherry & nến kẻ sọc, phong bì đóng dấu sáp hoa hồng & hoa văn đầu/cuối thư) tự phác thảo từng nét vẽ rồi mới loang màu chuyển sắc.
- Cuộn tới **Memories** → trang tự chạy: sợi dây kỷ niệm được vẽ dần, từng ảnh rơi xuống và được kẹp lên dây,
  camera tự đi theo. Xong sẽ cuộn mượt về ảnh đầu tiên để người xem tự lướt tiếp. Có nút **Bỏ qua ›**.
- Sau khi dây kỷ niệm chạy xong, khi người dùng tự cuộn, ảnh kỷ niệm gần điểm chính giữa màn hình nhất sẽ rung nhẹ gợi ý nhấp vào xem.
- Khi mở xem chi tiết ảnh (card 3D), thẻ tự xoay nhẹ qua lại để gợi ý chạm/kéo xem mặt sau (dừng mượt ngay khi người dùng tương tác).
- Cuộn tới **Birthday Wishes** → lời chúc hiện bằng hiệu ứng gõ chữ (chạm vào lá thư để hiện hết ngay).
- Replay đặt lại cả hai hiệu ứng. Xóa 2 file trên (và 2 dòng nạp trong `index.html`) để quay về bản cũ.

## Xem ảnh trên điện thoại

- Ảnh trong lightbox được co vừa đúng vùng nhìn thấy (kể cả tai thỏ / thanh địa chỉ), không bị
  thanh điều hướng hay nút đóng che lên ảnh.
- Nút `‹` `›` và bộ đếm nằm dưới ảnh; nút `×` ở góc trên bên phải.
- Vuốt ngang phần nền để đổi ảnh, kéo trên ảnh để xoay 3D, chạm để lật mặt sau.

## Nhạc nền

- Không bắt buộc. Đặt file MP3 vào `static/audio/birthday-music.mp3` (hoặc đổi tên trong `music`).
- Nhạc chỉ phát sau tương tác đầu tiên; nút 🔊 ở góc phải trên để bật/tắt.
- Âm hiệu ứng (nhấn bánh, chuông) được tạo bằng WebAudio, không cần file.

## Cấu trúc thư mục

```
├── app.py                  # server Flask tối giản (chỉ phục vụ trang)
├── templates/index.html    # cấu trúc trang + SVG bánh kem / hộp quà
├── static/
│   ├── css/style.css       # toàn bộ giao diện
│   ├── js/
│   │   ├── config.js       # ★ cấu hình tập trung — sửa file này
│   │   ├── main.js         # điều phối stage, phong bì, replay, âm thanh
│   │   ├── cake.js         # cơ chế nhấn bánh, bơm căng/thu nhỏ
│   │   ├── animations.js   # canvas: sao, confetti, pháo hoa, trái tim
│   │   └── gallery.js      # album Polaroid + Lightbox
│   ├── images/             # ảnh kỷ niệm
│   └── audio/              # nhạc nền (tùy chọn)
```

## Kiểm thử nhanh

- Mỗi lần chạm bánh chỉ tăng đúng 1 (dùng `pointerdown`, không dùng `click`); nhấn nhanh bất thường (<80ms) không được tính.
- Giữ tay trên bánh chỉ giữ bánh không xẹp; buông ra quá 250ms bánh xẹp dần — phải nhấn liên tục mới giữ được độ căng.
- Đạt đủ số lần nhấn → bánh phát sáng, nến phóng to và nút mở khóa trang chúc mừng mới xuất hiện.
- Replay đặt lại toàn bộ: kích thước bánh, phong bì, trạng thái nhạc.
