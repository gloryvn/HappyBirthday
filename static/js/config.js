/* ===== CẤU HÌNH TẬP TRUNG — chỉ cần sửa file này ===== */
const CONFIG = {
  name: "pu pu",                        // tên người được chúc
  taps: 50,                             // số lần nhấn bánh
  colors: { pink: "#ffc2d4", cream: "#fff8ef", cherry: "#d6264f", gold: "#e6c27a" },
  // ----- Âm thanh (Web Audio: nghe được cả khi điện thoại bật chế độ im lặng) -----
  sound: {
    music: "",                 // đường dẫn file mp3 nền (ví dụ "static/audio/nhac.mp3"); để "" = nhạc dịu dàng tự tổng hợp
    musicVolume: .28,
    sfxVolume: .5,             // tiếng tương tác (nhấn bánh, hiệu ứng)
    ambient: true,             // âm thanh tự phát: chime lấp lánh ngẫu nhiên, không cần thao tác
    ambientVolume: .13,
    ambientMinDelay: 7000,     // ms — khoảng nghỉ ngắn nhất giữa các chime
    ambientMaxDelay: 16000     // ms — khoảng nghỉ dài nhất
  },

  // ----- Giai đoạn 1: Màn hình chào -----
  welcomeText: "Hey! Someone special has a birthday today...",
  welcomeSub: "I have something special for you!",
  openLabel: "Open Your Surprise",

  // ----- Giai đoạn 2: Bánh kem -----
  cakeTitle: "Happy Birthday!",
  cakeHint: "Make a wish and tap the cake!",
  milestones: { 10: "Keep going!", 25: "Halfway there!", 40: "Almost there!" },
  tapWishes: [
    "Tuổi mới thật rực rỡ nhé! ✨",
    "Luôn tươi cười mỗi ngày nha! 😊",
    "Mọi điều ước sớm thành hiện thực! 🌟",
    "Gặp thật nhiều may mắn! 🍀",
    "Luôn an yên và hạnh phúc! 💖",
    "Xinh đẹp và rạng rỡ mãi nhé! 🌸",
    "Mỗi ngày đều là ngày vui! 🎈",
    "Nhiều năng lượng tích cực! ⚡",
    "Thành công với mọi dự định! 🎯",
    "Mãi yêu đời và lạc quan! 🌷",
    "Ăn ngon ngủ ngon mỗi ngày! 🍰",
    "Luôn được yêu thương ngập tràn! 💕",
    "Bình an trong từng khoảnh khắc! 🕊️",
    "Bước sang tuổi mới thật tỏa sáng! 💎",
    "Có thật nhiều kỉ niệm đẹp! 📸",
    "Học giỏi, làm tốt mọi việc! 📚",
    "Mọi khó khăn đều hóa nhẹ tênh! 🍃",
    "Gặt hái nhiều niềm vui mới! 🌻",
    "Thêm tuổi mới thêm duyên dáng! 🎀",
    "Tự tin bước trên con đường riêng! 🚀",
    "Gia đình luôn bình an, sum vầy! 🏡",
    "Nụ cười luôn nở trên môi! 🌼",
    "Mọi chuyến đi đều thuận lợi! ✈️",
    "Một năm tràn ngập bất ngờ ngọt ngào! 🎁",
    "Luôn vững vàng trước mọi thử thách! 🌿",
    "Sống trọn từng phút giây! ⏳",
    "Được làm những điều mình thích! 🎨",
    "Đón nhận ngập tràn yêu thương! 💌",
    "May mắn mỉm cười mỗi sớm mai! ☀️",
    "Trái tim luôn ấm áp! 🔥",
    "Tài lộc và may mắn gõ cửa! 💰",
    "Những giấc mơ đều chắp cánh! 🌙",
    "Khỏe mạnh và tràn đầy sức sống! 🍓",
    "Luôn là phiên bản tuyệt vời nhất! 👑",
    "Một ngày sinh nhật thật ấm áp! 🎂",
    "Được bao bọc bởi những điều ngọt ngào! 🍭",
    "Vui vẻ không chút âu lo! 🌈",
    "Gặp gỡ những người bạn tuyệt vời! 👭",
    "Những điều tốt đẹp nhất sẽ đến! 🌠",
    "Thêm nhiều chuyến phiêu lưu mới! 🧭",
    "Yêu bản thân nhiều hơn nữa! 🧸",
    "Luôn có người đồng hành sẻ chia! 🤝",
    "Tâm hồn mãi trong trẻo, hồn nhiên! 🌺",
    "Hạnh phúc giản đơn mỗi ngày! ☕",
    "Bứt phá mọi giới hạn! 🏆",
    "Tuổi mới thật nhiều trải nghiệm hay! 🎡",
    "Một đời bình an, không sóng gió! 🌊",
    "Nụ cười rạng ngời như nắng sớm! 🌤️",
    "Vạn sự như ý, tỷ sự như mơ! 🎇",
    "Happy Birthday to you! 🎉"
  ],
  doneTitle: "Welcome!",
  doneSub: "Your birthday surprise is ready!",
  revealLabel: "REVEAL MY SURPRISE",

  // ----- Giai đoạn 3: Trang chúc mừng -----
  heroText: "Today is all about you. May your life always be filled with happiness, laughter and beautiful moments.",
  wishes: [
    "Chúc bạn có một tuổi mới thật rực rỡ!",
    "Mong rằng mỗi ngày trôi qua đều mang đến cho bạn những niềm vui mới, những cơ hội tuyệt vời và thật nhiều điều đáng nhớ.",
    "Chúc bạn luôn giữ được nụ cười trên môi, sự tự tin trong trái tim và nhiệt huyết để theo đuổi những điều mình yêu thích.",
    "Hy vọng rằng mọi ước mơ của bạn, dù lớn lao hay giản dị, đều sẽ từng bước trở thành hiện thực.",
    "Hãy luôn hạnh phúc, luôn tỏa sáng và trở thành phiên bản tuyệt vời nhất của chính mình nhé!"
  ],
  lastMessage: [                        // giữ ngắn (khoảng 6–8 dòng) để vừa lá thư
    "Cảm ơn vì đã luôn là một phần đẹp đẽ trong những ngày của mình.",
    "Chúc bạn thật nhiều yêu thương. 💖"
  ],
  finalTitle: "Once again, Happy Birthday!",
  finalSub: "May your next chapter be even more beautiful.",
  replayLabel: "Replay the Surprise",

  photos: [                             // thêm/bớt tuỳ ý (6–12 ảnh), đặt file vào static/images
    { src: "static/images/memory-01.jpg", caption: "A moment to remember.", note: "Ảnh này tui chụp nè, nhìn lại vẫn thấy ưng phết !" },
    { src: "static/images/memory-02.jpg", caption: "Little things, big memories.", note: "Chăm chú quá chừng" },
    { src: "static/images/memory-03.jpg", caption: "One of my favorite days.", note: "Mẫu ảnh đầu tiên. Thế mà bị chê :(" },
    { src: "static/images/memory-04.jpg", caption: "Forever in our memories.", note: "Bông hoa đẹp nhất" },
    { src: "static/images/memory-05.jpg", caption: "Smiles worth keeping.", note: "Tuổi mới vẫn cứ mãi xinh thế này nha" },
    { src: "static/images/memory-06.jpg", caption: "Just us being us.", note: "Chúng ta..." }
  ]
};
