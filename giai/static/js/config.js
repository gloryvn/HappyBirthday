/* =====================================================================
   GIẢI — Nội dung quyển sách & kịch bản các chương
   ★ Muốn sửa chữ trên trang sách: sửa trong PAGES bên dưới.
   ★ Mật mã của từng chương nằm ở server: giai/app.py (CODES, FINALE_CODE).
   ===================================================================== */
window.GIAI_CONFIG = (function () {
  "use strict";

  const SIGN = "pupu’s gift";
  const AUTHOR = "-dphat";

  /* ---------- Nội dung từng trang (trích nguyên văn từ Giai.pdf) ---------- */
  // kind: "paper" (trang giấy) · "cover" (bìa trước) · "backcover" (bìa sau) · "endpaper" (giấy lót bìa)
  const PAGES = {
    1: { kind: "cover" },
    2: { kind: "endpaper" },
    3: { kind: "paper", cls: "pg--frontis", html: `
      <figure class="frontis"><img src="{{coverFront}}" alt="Giải — A personal gift" draggable="false"></figure>` },
    4: { kind: "paper", html: "" },
    5: { kind: "paper", cls: "pg--epigraph", html: `
      <blockquote class="epigraph">
        <p>“Một hành trình, một phần quà nho nhỏ.</p>
        <p>Tôi mong một ngày nào đó bạn sẽ một lần nữa</p>
        <p>đọc lại những dòng này ”</p>
      </blockquote>` },
    6: { kind: "paper", cls: "pg--toc", html: `
      <h2 class="pg-title pg-title--toc">Mục lục</h2>
      <p class="toc-row"><span>✾ Lời giới thiệu</span><i></i><b>6</b></p>
      <p class="toc-sep">- HÀNH TRÌNH TÌM KIẾM –</p>
      <p class="toc-row"><span>✾ Ngày sinh nhật</span><i></i><b>8</b></p>
      <p class="toc-row"><span>✾ Dấu vết thời gian</span><i></i><b>10</b></p>
      <p class="toc-row"><span>✾ Jake</span><i></i><b>16</b></p>
      <p class="toc-row"><span>✾ Có mã là được</span><i></i><b>18</b></p>
      <p class="toc-row"><span>✾ Tìm kiếm đích đến</span><i></i><b>20</b></p>` },
    7: { kind: "paper", cls: "pg--intro", html: `
      <div class="intro-top"><span class="big-quote">“</span><span class="nfc-box">NFC</span></div>
      <h2 class="pg-title pg-title--caps">LỜI GIỚI THIỆU</h2>
      <p>Những gì bạn đang thấy trước mắt, tôi đã lên ý tưởng cách đây khá lâu và quyết định dùng nó để làm một món quà cho ngày sinh nhật của bạn.</p>
      <p>Dù biết rằng sở thích của bạn là đọc sách, nhưng để chọn được một quyển sách mà bạn thực sự thích quả là không dễ dàng chút nào. Rút kinh nghiệm từ món quà “không bùng nổ” ở năm trước, tôi quyết định tự tay tạo ra thứ này. Mong rằng bạn sẽ thích nó.</p>
      <p>Món quà thật sự tôi dành cho bạn nằm trong một chiếc rương bị khóa. Và những gì bạn đang đọc là lời giải dùng để mở khóa chiếc rương ấy. Tôi mong rằng những câu chuyện do chính tay tôi xây dựng sẽ không quá dễ dàng đối với bạn và cũng như sẽ không làm cho bạn phát điên lên.</p>
      <p>Mọi câu chuyện, câu đố trong hành trình này đều được tôi cố gắng xây dựng từ những sở thích và những hoạt động xung quanh bạn, qua góc nhìn của riêng tôi.</p>
      <p>Có thể sẽ có những điều tôi chưa hiểu thật đúng về bạn. Vì vậy, nếu bắt gặp bất kỳ chi tiết nào chưa chính xác, hãy góp ý cho tôi nhé, để tôi không vô tình hiểu sai về bạn.</p>
      <p>Và cuối cùng, bởi mật khẩu được mã hóa dưới dạng những con số, nên mỗi câu đố sẽ được tôi xây dựng thành một hành trình giải mã mang đậm màu sắc toán học.</p>
      <p class="pg-end">Bắt đầu từ đây.</p>` },
    8: { kind: "paper", html: "" },
    9: { kind: "paper", html: `
      <p class="pg-date">180926</p>
      <h2 class="pg-title">1. Ngày Sinh Nhật</h2>
      <p class="pg-sub">“Happy birthday to you”.</p>
      <p>Tôi không biết mình nên phải mở đầu những câu đố này thế nào nữa, đầu tôi hoàn toàn trống rỗng khi viết ra những dòng này. Câu nói mà tôi nên nói nhất lúc này chỉ có thể là “Chúc mừng sinh nhật”.</p>
      <p class="pg-spaced">HAPPY&nbsp; BIRTHDAY&nbsp; TO&nbsp; YOU</p>
      <p>Tôi chợt nảy ra một quy ước đơn giản:</p>
      <div class="pg-grid"><span>A = 0</span><span>B = 2</span><span>C = 6</span><span>D = 12</span><span>E = 20</span></div>
      <div class="pg-grid pg-grid--3"><span>X = 552</span><span>Y = 600</span><span>Z = 650</span></div>
      <p>Khi đã tìm thấy quy luật, hãy cộng tất cả những giá trị mà nó dẫn đến.</p>
      <p>Nhưng đừng vội mừng. Đó vẫn chưa phải lời giải.</p>
      <p>Hãy giữ lại hai chữ số cuối cùng của con số vừa tìm được. Chúng sẽ là manh mối cho bước tiếp theo. Lấy chúng nhân với tổng của ngày và tháng sinh của bạn, rồi chia cho hiệu của ngày và tháng sinh.</p>
      <p>Cuối cùng, nhân kết quả với chữ số cuối cùng của tháng sinh.</p>
      <p>Nếu từng bước suy luận đều chính xác, một con số sẽ xuất hiện. Hãy ghi nhớ nó. Đó là</p>
      <p class="pg-clue">Manh mối đầu tiên</p>` },
    10: { kind: "paper", cls: "pg--congrats", html: `
      <h2 class="pg-title">Chúc Mừng!</h2>
      <p>Bạn đã vượt qua câu hỏi đầu tiên.</p>
      <p>Xin thứ lỗi nếu như câu hỏi này gây ra khó khăn cho bạn. Và mong bạn sẽ tận hưởng phần còn lại mà tôi đã chuẩn bị.</p>
      <p>Nhân dịp sinh nhật,</p>
      <p>Chúc bạn có một ngày thật vui vẻ, và đủ kiên nhẫn để tìm ra những điều đang được giấu ở phía sau.</p>
      <p class="pg-center pg-italic">Sinh nhật vui vẻ!</p>` },
    11: { kind: "paper", html: `
      <p class="pg-date">190926</p>
      <h2 class="pg-title">2. Dấu Vết Thời Gian</h2>
      <p class="pg-sub">Lấy ý tưởng từ một câu chuyện có thật!</p>
      <p><b>D-9:</b> Chỉ còn vài giờ nữa là ngày mới sẽ đến. Tôi ngồi lặng nhìn kim đồng hồ chậm rãi trôi qua từng giây, chỉ mong đêm nay chóng qua để ngày ấy mau đến.</p>
      <p><b>D-8:</b> Ngày mới bắt đầu, và trước mắt tôi là một ngày dài chuẩn bị cho hành trình đã mong chờ từ lâu.</p>
      <p>Ba ngày lặng lẽ trôi qua. Vậy mà trong suốt quãng thời gian ấy, chuyến đi sắp tới vẫn chưa một lần rời khỏi tâm trí tôi.</p>
      <p><b>D-4:</b> Tự thưởng cho mình bằng một ly sữa đậu nành. Chỉ một chút hương vị quen thuộc thôi cũng đủ khiến tôi háo hức hơn.</p>
      <p><b>D-3:</b> Em ấy nhìn tôi, như đang chờ một lời giải thích.</p>
      <p><b>D-2:</b> Nạp chút vị ngọt, chuẩn bị cho những ngày sắp tới. Mọi thứ dường như đã dần vào guồng, chỉ còn vài việc nhỏ cần hoàn tất trước khi lên đường.</p>
      <p><b>D-1:</b> Mọi thứ đã sẵn sàng. Ngày mai, tôi sẽ khởi hành. Sau những ngày bận rộn, tôi quyết định dành buổi chiều cuối cùng để tận hưởng một bộ phim. Dù sao thì hôm nay “anh ấy” cũng có mặt trên màn ảnh. Một lý do chẳng thể nào hợp lý hơn để tôi dành vài tiếng cuối cùng trước chuyến đi cho rạp phim.</p>
      <p class="pg-bi">D-Day: Ngày này cuối cùng đã đến. Tạm biệt và hẹn gặp lại.</p>
      <p class="pg-stars">***</p>` },
    12: { kind: "paper", html: `
      <p class="pg-bi">*Day-01: Cuối cùng cũng đến nơi…</p>
      <p>Bắt đầu hành trình</p>
      <p>Sau những ngày đếm ngược, cuối cùng tôi cũng đứng ở nơi mình đã mong trở lại từ rất lâu. Mọi thứ vừa quen thuộc, vừa có chút khác lạ, như một đứa trẻ trở về quê hương sau những tháng ngày xa xứ.</p>
      <p>Một ly sữa đậu nành. Hương vị nơi đây đúng là có một thứ gì đó rất khác biệt. Vẫn là vị ngọt quen thuộc, nhưng chẳng hiểu sao khi uống ở đây, nó lại khiến tôi nhớ đến rất nhiều điều.</p>
      <p>Buổi sáng bắt đầu bằng một vòng dạo quanh thành phố. Trời trong, nắng nhẹ, những mảng xanh trải dài trước mắt khiến tôi có cảm giác nơi này vẫn đang chậm rãi kể lại những câu chuyện cũ.</p>
      <p>Chiều, Vi vu trên những con đường lại đưa tôi đi qua những khung cảnh khác. Ngoài cửa kính là trời xanh, cây cối và những đoạn đường cứ nối tiếp nhau…</p>
      <p class="pg-bi">*Day-02: Khám phá</p>
      <p>Tôi nhớ lúc đó khoảng năm giờ hai mươi lăm sáng.</p>
      <p>Trời còn chưa hửng nắng hẳn, tôi đã có mặt trên đỉnh đồi. Cơn buồn ngủ tan biến ngay khoảnh khắc trước mắt mở ra một biển mây bồng bềnh phủ kín thung lũng phía dưới. Những mái nhà lồng nhấp nhô, lúc ẩn lúc hiện trong làn sương mờ. Phía chân trời, một vệt nắng cam hồng dần xuất hiện, báo hiệu một ngày mới đang bắt đầu.</p>
      <p>Trưa, tôi tìm đến một góc hồ nằm lọt thỏm giữa rừng thông. Mặt nước xanh trong, phẳng lặng phản chiếu những hàng cây nghiêng nghiêng bên bờ. Không tiếng còi xe, không sự vội vã, chỉ có tiếng gió len qua những tán lá.</p>
      <p class="pg-bi">Hơn bảy giờ tối.</p>
      <p>Tôi hòa mình vào nhịp sống chậm rãi của phố xá về đêm. Dạo bước qua những con đường nhỏ rực rỡ ánh đèn từ các quán xá hai bên, nhìn những dòng người thong thả đi bên nhau. Mùi thơm của đồ nướng len trong không khí. Một ngày nữa khép lại.</p>` },
    13: { kind: "paper", html: `
      <p class="pg-bi">*Day-03: Tận hưởng</p>
      <p>Sau hai ngày rong đuổi qua những khoảng trời bình yên, hôm nay tôi quyết định dành trọn thời gian nuông chiều vị giác.</p>
      <p>Nhìn những chiếc ly cạo sạch trơn chỉ còn vệt bơ xanh nhạt sót lại, tôi mới nhận ra mình đã mê mẩn cái vị béo ngậy, mát lạnh này đến nhường nào.</p>
      <p>Tối đến. Thành phố dường như lột xác. Những con đường trở nên đông đúc, náo nhiệt hơn. Tôi hòa vào dòng người đang đổ về Chợ Đêm Đà Lạt, bước chân nối tiếp bước chân giữa những dải ánh sáng trải dài.</p>
      <p>Tôi ngẩng đầu. Những chùm pháo hoa lần lượt bung nở giữa màn đêm, ánh sáng xuyên qua những vòm cây, nhuộm đỏ cả một khoảng trời. Dòng người đang bước đi cũng chậm lại. Từng người một ngước lên, những bước chân vốn vội vã bỗng dừng lại trước một khoảnh khắc.</p>
      <p>Đêm muộn. Rời xa sự náo nhiệt của phố xá, tôi trở về phòng với túi sữa mè đen nóng hổi trên tay. Hơi ấm tỏa ra qua lớp túi nilon mỏng giữa cái lạnh về đêm, nhấp từng ngụm thơm bùi, ngọt thanh…</p>
      <p>Đó chính là cái kết hoàn hảo nhất cho một ngày thứ ba tràn ngập sắc màu và cảm xúc.</p>
      <p class="pg-bi">*Day-04: Trở về</p>
      <p>Tôi nhìn Đà Lạt thêm một lần nữa. Tạm biệt và hẹn gặp lại!</p>
      <p class="pg-italic">Khép lại hành trình.</p>` },
    14: { kind: "paper", html: `
      <p>Nếu bạn thấy câu chuyện này quen thuộc... Thì đúng vậy.</p>
      <p>Những con đường ấy, những buổi sáng ấy, những món ăn, những khoảnh khắc tưởng chừng chẳng có gì đặc biệt...</p>
      <p>Bạn đã từng đi qua tất cả.</p>
      <p>Tôi nhặt từng mảnh nhỏ, đặt chúng cạnh nhau và viết lại thành câu chuyện này. Những gì bạn vừa đọc sẽ giúp bạn nhớ lại một chuyến đi đẹp, hãy quay lại những dấu vết bạn đã để lại trong hành trình ấy để tìm lời giải đáp.</p>
      <p>Hãy tìm chúng từ những gì bạn đã từng để lại cho tôi biết.</p>
      <p>Tôi cần năm thời khắc chính xác theo 24 giờ đến từng phút.</p>
      <ol class="pg-marks"><li><i>①</i> Rạp phim</li><li><i>②</i> Công viên Ánh Sáng</li><li><i>③</i> Vi vu Đà Lạt</li><li><i>④</i> Săn mây</li><li><i>⑤</i> Dạo đêm</li></ol>
      <p class="pg-bi">Ghi lại theo đúng dạng:</p>
      <p class="pg-center">HH:MM – DD/MM/YY</p>
      <p>Sau đó cộng tất cả các con số xuất hiện trong cột mốc lại với nhau.</p>
      <p>Ví dụ:</p>
      <p>Ta có: 15:12 – 16/01/2009</p>
      <p>⇒ 15:12 – 16/01/09 ⇒ 15 + 12 + 16 + 01 + 09 = 53</p>
      <p>Hãy tìm năm mốc thời gian. Bạn sẽ có năm con số tương ứng.</p>
      <p>Tôi đã xây dựng một công thức để liên kết tất cả những dấu vết lại với nhau.</p>` },
    15: { kind: "paper", cls: "pg--formula", html: `
      <p>Ta có hai biểu thức P và U như sau:</p>
      <div class="formula"><span class="f-var">P</span><span class="f-eq">=</span><span class="frac"><span class="num">(① + ⑤ − ① + ②)<sup>2</sup></span><span class="den">ngày sinh − tháng sinh</span></span></div>
      <div class="formula"><span class="f-var">U</span><span class="f-eq">=</span><span class="frac"><span class="num">ngày sinh + tháng sinh</span><span class="den">số cuối ngày sinh + số cuối tháng sinh + số cuối năm sinh</span></span></div>
      <p>Con số manh mối là PU.</p>` },
    16: { kind: "paper", cls: "pg--congrats", html: `
      <h2 class="pg-title">Chúc mừng!</h2>
      <p>Bạn đã vượt qua câu hỏi thứ hai.</p>
      <p>Những gì bạn vừa đọc có thể không hoàn toàn giống với những gì đã thực sự xảy ra.</p>
      <p>Tôi chỉ đơn giản là đi nhặt lại những mảnh ký ức đã nằm đâu đó quanh bạn, một nơi từng đi qua, một khoảnh khắc từng ghi lại, một câu chuyện tưởng chừng chẳng có gì đặc biệt, rồi đặt chúng cạnh nhau, sắp xếp lại và biến chúng thành câu chuyện.</p>
      <p>Nếu có điều gì không khớp với ký ức của bạn, hãy tạm bỏ qua.</p>
      <p>Và trước khi tiếp tục, tôi muốn dành cho bạn một điều đơn giản nhất: Chúc bạn có một sinh nhật thật vui.</p>
      <p>Mong tuổi mới của bạn sẽ có thêm thật nhiều chuyến đi, thật nhiều câu chuyện đáng nhớ và biết đâu, một ngày nào đó, chúng lại trở thành những mảnh ghép cho một câu chuyện khác.</p>
      <p>Còn bây giờ… hãy tiếp tục.</p>
      <p>Phần tiếp theo đang chờ bạn.</p>` },
    17: { kind: "paper", html: `
      <p class="pg-date">151126</p>
      <h2 class="pg-title">3. Jake</h2>
      <p>Còn một tháng nữa. Thật sự mà nói, kể từ câu hỏi trước đó, tôi vẫn chưa thể nghĩ ra thêm bất kỳ ý tưởng mới nào.</p>
      <p>Ngày hôm nay, 1-5-1-1. Có lẽ bốn con số này chẳng còn xa lạ gì với bạn, đúng vậy, mật khẩu điện thoại của bạn.</p>
      <p>Và có lẽ, ngay lúc này, tôi và bạn đang cùng nghĩ đến một cái tên: Jake.</p>
      <p class="pg-boxed">Jake (제이크) is a South Korean-Australian rapper and singer-songwriter under Belift Lab. He is a member of the boy group ENHYPEN.</p>
      <p>Trong câu hỏi này ẩn chứa một bí mật, và bí mật ấy được che giấu ngay phía sau lưng Jake.</p>` },
    18: { kind: "paper", cls: "pg--congrats", html: `
      <h2 class="pg-title">Chúc mừng!</h2>
      <p>Bạn đã vượt qua câu hỏi thứ ba.</p>
      <p>Có lẽ thử thách vừa rồi vẫn chưa đủ làm khó bạn nhỉ?</p>
      <p>Tôi biết thật không thoải mái chút nào khi phải đón sinh nhật trong một kì thi căng thẳng thế này.</p>
      <p>Nhưng đừng lo, hành trình này vẫn còn đó. Cứ thong thả nhé, hãy dành sự tập trung cho kỳ thi trước mắt. Những thử thách tiếp theo vẫn sẽ chờ bạn sau khi mọi chuyện đã hoàn thành!</p>
      <p>Cuối cùng, chúc bạn có một tuổi mới thật nhiều niềm vui, luôn giữ được sự tự tin, mạnh mẽ và nhiệt huyết. Chúc bạn vượt qua kỳ thi thật tốt, đạt được những kết quả xứng đáng với nỗ lực của mình.</p>` },
    19: { kind: "paper", html: `
      <p class="pg-date">201126</p>
      <h2 class="pg-title">4. Có mã là được</h2>
      <p>“Có mã là được”</p>
      <p>Đúng vậy! Trong câu hỏi này, bạn sẽ phải đi tìm “mã” của chính bản thân mình.</p>
      <p>Tôi đã chuẩn bị những mảnh ghép cho bạn. Chúc bạn may mắn!</p>` },
    20: { kind: "paper", cls: "pg--congrats", html: `
      <h2 class="pg-title">Chúc mừng!</h2>
      <p>Bạn đã vượt qua câu hỏi thứ tư.</p>
      <p>Bạn đã tìm được “mã” cho chính bạn, việc còn lại là chờ đợi “mã” tìm thấy bạn nữa mà thôi.</p>
      <p>Chúc bạn tuổi mới Mã đáo thành công nhé!</p>
      <p>Tiếp tục hành trình thôi nào.</p>` },
    21: { kind: "paper", html: `
      <p class="pg-date">241126</p>
      <h2 class="pg-title">5. Tìm kiếm đích đến</h2>
      <p>Tôi vẫn luôn tự mình tưởng tượng ra cảm xúc của bạn khi giải từng câu hỏi, từng chương mà tôi đã xây dựng nên. Và giờ đây, chúng ta đã đi đến chương cuối cùng của hành trình Giải, chỉ còn vài bước nữa thôi bạn có thể mở khóa phần quà cuối cùng mà tôi đã chuẩn bị.</p>
      <p>Hãy nhìn lại tất cả những gì bạn đã trải qua, từng câu hỏi, từng manh mối, tất cả đều dẫn về một nơi.</p>
      <p>Đích đến cuối cùng của toàn bộ hành trình này đang ở đâu? Bạn phải tìm kiếm nó.</p>
      <p>Tôi có một lưu ý nho nhỏ dành cho bạn trước khi bước vào chặng cuối:</p>
      <p class="pg-bullet">✾ Hãy để chiếc điện thoại trở thành “người dẫn đường” cho bạn. Đừng chỉ tìm kiếm bằng đôi mắt</p>
      <p class="pg-bullet">✾ Nếu màn hình vẫn chưa cho bạn câu trả lời, hãy thử tháo ốp lưng điện thoại ra.</p>
      <p class="pg-bullet">✾ Hãy thử tìm kiếm thật chậm. Biết đâu, dấu vết cuối cùng của hành trình đã ở bên bạn từ lúc bắt đầu.</p>
      <p>Cuối cùng, hãy tận hưởng cả hành trình này một cách trọn vẹn nhất!</p>` },
    22: { kind: "paper", html: "" },
    23: { kind: "backcover" },
    endBack: { kind: "endpaper" },
  };

  /* ---------- Kịch bản các chương ---------- */
  const CHAPTERS = [
    {
      id: 1, roman: "Chương một", title: "Ngày Sinh Nhật", date: "18 · 09 · 26",
      spreads: [[8, 9]], congrats: 10,
      codeLabel: "Manh mối đầu tiên",
      codeHint: "Nhập con số manh mối bạn đã tìm ra",
      scene: null,
    },
    {
      id: 2, roman: "Chương hai", title: "Dấu Vết Thời Gian", date: "19 · 09 · 26",
      spreads: [[10, 11], [12, 13], [14, 15]], congrats: 16,
      codeLabel: "Con số manh mối PU",
      codeHint: "Nhập con số bí mật của chương này",
      scene: "film",
    },
    {
      id: 3, roman: "Chương ba", title: "Jake", date: "15 · 11 · 26",
      spreads: [[16, 17]], congrats: 18,
      codeLabel: "Bí mật sau lưng Jake",
      codeHint: "Nhập con số bí mật của chương này",
      scene: "jake",
    },
    {
      id: 4, roman: "Chương bốn", title: "Có mã là được", date: "20 · 11 · 26",
      spreads: [[18, 19]], congrats: 20,
      codeLabel: "“Mã” của chính bạn",
      codeHint: "Nhập con số bí mật của chương này",
      scene: "puzzle",
    },
    {
      id: 5, roman: "Chương năm", title: "Tìm kiếm đích đến", date: "24 · 11 · 26",
      spreads: [[20, 21]], final: true,
    },
  ];

  /* ---------- Chương 2: năm mốc thời gian (khớp với 5 ảnh Chap2.1 → Chap2.5) ---------- */
  const MILESTONES = [
    {
      mark: "①", label: "Rạp phim", time: "15:45 – 16/06/26", note: "D-1 · Galaxy Bến Tre",
      parts: [15, 45, 16, 6, 26], sum: 108,
      excerpt: "“Dù sao thì hôm nay ‘anh ấy’ cũng có mặt trên màn ảnh. Một lý do chẳng thể nào hợp lý hơn cho vài tiếng cuối trước chuyến đi…”",
    },
    {
      mark: "②", label: "Công viên Ánh Sáng", time: "07:09 – 18/06/26", note: "Day-01 · Buổi sáng",
      parts: [7, 9, 18, 6, 26], sum: 66,
      excerpt: "“Trời trong, nắng nhẹ, những mảng xanh trải dài trước mắt khiến tôi có cảm giác nơi này vẫn đang chậm rãi kể lại những câu chuyện cũ.”",
    },
    {
      mark: "③", label: "Vi vu Đà Lạt", time: "16:43 – 18/06/26", note: "Day-01 · Buổi chiều",
      parts: [16, 43, 18, 6, 26], sum: 109,
      excerpt: "“Ngoài cửa kính là trời xanh, cây cối và những đoạn đường cứ nối tiếp nhau…”",
    },
    {
      mark: "④", label: "Săn mây", time: "05:25 – 19/06/26", note: "Day-02 · Bình minh",
      parts: [5, 25, 19, 6, 26], sum: 81,
      excerpt: "“Khoảng năm giờ hai mươi lăm sáng… trước mắt mở ra một biển mây bồng bềnh phủ kín thung lũng phía dưới.”",
    },
    {
      mark: "⑤", label: "Dạo đêm", time: "19:28 – 19/06/26", note: "Day-02 · Phố đêm",
      parts: [19, 28, 19, 6, 26], sum: 98,
      excerpt: "“Hơn bảy giờ tối. Dạo bước qua những con đường nhỏ rực rỡ ánh đèn từ các quán xá hai bên… Một ngày nữa khép lại.”",
    },
  ];

  return {
    sign: SIGN,
    author: AUTHOR,
    totalPages: 23,
    pages: PAGES,
    chapters: CHAPTERS,
    milestones: MILESTONES,
    jake: { startDate: "2024-02-06" },
    puzzle: {
      cols: 10, rows: 8,
      question: "Có mã là được, bạn đã tìm thấy chưa?",
    },
    finale: {
      eyebrow: "Hành trình Giải · Trọn vẹn",
      title: "Chúc mừng!",
      message: "Bạn đã hoàn thành xong toàn bộ chặng hành trình để tìm ra món quà bí mật.",
      codeLabel: "Con số cuối cùng để mở khóa chiếc rương",
      quote: "“Một hành trình, một phần quà nho nhỏ. Tôi mong một ngày nào đó bạn sẽ một lần nữa đọc lại những dòng này”",
    },
  };
})();
