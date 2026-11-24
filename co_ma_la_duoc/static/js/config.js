/* ===== CẤU HÌNH NỘI DUNG — chỉ cần sửa file này ===== */
window.CMLD_CONFIG = {
  // ----- Màn 1: Chúc mừng vượt qua thử thách ghép Puzzle & quét mã QR -----
  eyebrow: "Có mã là được",
  title: "CONGRATULATIONS!",
  // Cho phép thẻ <em> để nhấn nhẹ chữ (in nghiêng, màu hồng đậm)
  message: "Chúc mừng bạn đã ghép trọn các mảnh <em>puzzle</em> và quét thành công mã <em>QR</em> bí mật!",
  continueLabel: "Tiếp tục",

  // ----- Màn 2: Bạn thật tuyệt vời! -----
  gift: {
    eyebrow: "Dành riêng cho bạn",
    title: "Bạn thật tuyệt vời!",
    text: [
      "Từng mảnh puzzle nhỏ bé được ghép lại bằng sự kiên nhẫn đã ghép nên chiếc mã QR mở ra cánh cửa này.",
      "Và giờ, cùng ngắm lại bức tranh kỷ niệm vừa được tạo nên từ những mảnh ghép ấy nhé. ♡"
    ],
    continueLabel: "Tiếp tục",
    // Để trống "" → bấm "Tiếp tục" sẽ chuyển sang màn 3 "Cùng xem lại nhé" (80 mảnh ghép + thẻ 3D).
    continueUrl: "",
    backLabel: "Xem lại"
  },

  // ----- Màn 3: Cùng xem lại nhé (80 mảnh puzzle ghép thành lego-picture.webp + 3D Gallery Card) -----
  review: {
    eyebrow: "80 mảnh ghép · Một kỷ niệm",
    title: "Cùng xem lại nhé",
    // Số cột x số hàng = 10 x 8 = 80 mảnh ghép khớp hoàn hảo
    cols: 10,
    rows: 8,
    // Để trống "" để dùng ảnh mặc định lego-picture.webp đã tối ưu sẵn
    image: "",
    assemblingText: "Đang ghép 80 mảnh ký ức...",
    hintPointer: "Kéo để xoay 3D · Chạm để lật mặt sau · Nhấp đúp để đặt lại",
    hintTouch: "Kéo để xoay 3D · Chạm để lật xem câu hỏi mặt sau",
    flipToBackLabel: "Lật xem câu hỏi",
    flipToFrontLabel: "Xem mặt ảnh",
    replayLabel: "Ghép lại",
    backLabel: "Quay lại",

    // ★ Câu hỏi hiển thị ở mặt sau thẻ 3D (chỉnh sửa trực tiếp tại đây)
    cardBackHead: "✦  Câu hỏi dành cho bạn  ✦",
    cardQuestion: "Bạn có nhớ khoảnh khắc trong bức ảnh này được chụp ở đâu và vào dịp nào không?",
    cardQuestionSub: "Hãy giữ câu trả lời của riêng bạn — điều bất ngờ đẹp nhất vẫn còn ở phía trước ♡"
  }
};
