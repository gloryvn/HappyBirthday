/* ===== CẤU HÌNH NỘI DUNG & ÂM THANH — chỉ cần sửa file này ===== */
window.CMLD_CONFIG = {
  // ----- Âm thanh (Media Playback chuẩn web nghe nhạc: vượt chế độ im lặng trên điện thoại) -----
  sound: {
    enabled: true,
    music: "/static/audio/comaladuoc.mp3",
    musicVolume: 0.54,    // nhạc nền ấm áp vừa vặn để hiệu ứng nổi rõ hài hòa
    masterVolume: 1.0,    // giữ đủ lực đầu ra cho SFX qua Compressor + Safety Limiter
    ambient: false,       // tắt hộp nhạc tổng hợp nền khi đã có file nhạc mp3
    ambientVolume: 0.16,
    sfxVolume: 1.0        // hiệu ứng nút bấm, lật thẻ 3D, 80 mảnh ghép, vẽ bánh & gõ chữ
  },

  // ----- Màn 1: Trang chào mừng đầu tiên -----
  eyebrow: "Có mã là được",
  title: "CONGRATULATIONS!",
  message: "Chúc mừng bạn đã tìm được đến đây",
  continueLabel: "Tiếp tục",

  // ----- Màn 2: Bạn thật tuyệt vời! -----
  gift: {
    eyebrow: "Dành riêng cho bạn",
    title: "Bạn thật tuyệt vời!",
    text: [
      "Chính sự kiên nhẫn của bạn đã kết nối từng mảnh ghép tưởng chừng rời rạc thành một bức tranh trọn vẹn",
      "Và giờ, cùng ngắm lại bức tranh kỷ niệm vừa được tạo nên. ♡"
    ],
    continueLabel: "Tiếp tục",
    continueUrl: "",
    backLabel: "Xem lại"
  },

  // ----- Màn 3: Cùng xem lại nhé (80 mảnh puzzle + 3D Card ẩn nút Tiếp tục ở mặt sau) -----
  review: {
    eyebrow: "80 mảnh ghép · Một kỷ niệm",
    title: "Cùng xem lại nhé",
    cols: 10,
    rows: 8,
    image: "",
    assemblingText: "Đang ghép 80 mảnh ký ức...",
    hintPointer: "Kéo để xoay 3D · Chạm để lật mặt sau · Nhấp đúp để đặt lại",
    hintTouch: "Kéo để xoay 3D · Chạm để lật mặt sau",
    flipToBackLabel: "Lật mặt sau",
    flipToFrontLabel: "Xem mặt ảnh",
    replayLabel: "Ghép lại",
    backLabel: "Quay lại",

    // ★ Mặt sau của card ảnh: câu nói + nút "Tiếp tục" ẩn sau lưng thẻ
    cardBackHead: "✦",
    cardQuestion: "Có mã là được, bạn đã tìm thấy chưa?",
    cardQuestionSub: "",
    continueLabel: "Tiếp tục"
  },

  // ----- Màn 4: Chúc mừng sinh nhật (Vẽ bánh kem + hiệu ứng gõ lời chúc) -----
  birthday: {
    eyebrow: "Tuổi mới rực rỡ",
    title: "Chúc mừng sinh nhật",
    // Các đoạn lời chúc được hiệu ứng gõ chữ (typewriter) lần lượt đồng thời khi bánh kem được vẽ lên
    lines: [
      "Chúc mừng ! Bạn đã vượt qua câu hỏi thứ tư. Bạn đã tìm được “mã” cho chính bạn, việc còn lại là chờ đợi “mã” tìm thấy bạn nữa mà thôi.",
      "Chúc bạn tuổi mới Mã đáo thành công nhé !"
    ],
    typeSpeed: 36,        // tốc độ gõ mỗi ký tự (ms)
    replayLabel: "Xem lại",
    backLabel: "Quay lại",
    restartLabel: "Về đầu trang"
  }
};
