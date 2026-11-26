"""Nhánh /giai — Mô phỏng hành trình khám phá quyển sách "Giải" (cinematic 3D book).

Nhánh độc lập, mọi thứ nằm trong thư mục này:
    templates/index.html        khung trang
    static/css/style.css        giao diện (sách 3D, khói, phim, photocard, puzzle, kết thúc)
    static/js/config.js         ★ nội dung các trang sách & cấu hình chương (sửa chữ ở đây)
    static/js/sound.js          âm thanh WebAudio tự tổng hợp (không cần file mp3)
    static/js/fx.js             bụi sao nền, khói, tia lửa
    static/js/scenes.js         cảnh đặc biệt: cuộn phim, photocard Jake, ghép tranh 3D, kết thúc
    static/js/main.js           quyển sách 3D & kịch bản hành trình
    static/images/              bìa trước / bìa sau (trích từ Giai.pdf)

Mật mã từng chương được kiểm tra ở server (không lộ trong mã nguồn trang).
"""
import hmac
from pathlib import Path

from flask import Blueprint, jsonify, render_template_string, request, url_for

BRANCH_DIR = Path(__file__).resolve().parent
TEMPLATE_FILE = BRANCH_DIR / "templates" / "index.html"
ROOT_IMAGES = BRANCH_DIR.parent / "static" / "images"

# ★ Mật mã của từng chương (chương 5 là chương kết, không cần mật mã)
CODES = {
    1: "1512",
    2: "15129",
    3: "1543",
    4: "1601",
}
# ★ Con số cuối cùng để mở khóa chiếc rương (chỉ gửi về khi đã giải xong chương 4)
FINALE_CODE = "333"

giai_bp = Blueprint(
    "giai",
    __name__,
    static_folder=str(BRANCH_DIR / "static"),
    static_url_path="/static",
)


def _mtime(path: Path) -> int:
    try:
        return path.stat().st_mtime_ns
    except OSError:
        return 0


def _asset_urls():
    """Tập hợp đường dẫn ảnh dùng chung từ các nhánh khác (không sao chép file)."""
    static_v = lambda name: url_for(  # noqa: E731
        "giai.static", filename=f"images/{name}", v=_mtime(BRANCH_DIR / "static" / "images" / name)
    )

    memories = []
    for i in range(1, 6):
        name = f"Chap2.{i}.jpg"
        memories.append(url_for("optimized_image", filename=name, w=960, v=_mtime(ROOT_IMAGES / name)))

    jake_front = jake_back = None
    try:
        from jake.app import find_image as jake_find_image

        jake_front = jake_find_image("front")
        jake_back = jake_find_image("back")
    except Exception:  # nhánh /jake không có -> cảnh photocard hiển thị khung dự phòng
        pass

    try:
        puzzle = url_for("co_ma_la_duoc.optimized_media", filename="lego-picture.webp", w=1400)
    except Exception:
        puzzle = url_for("optimized_image", filename="lego-picture.webp", w=1400)

    return {
        "coverFront": static_v("cover-front.jpg"),
        "coverBack": static_v("cover-back.jpg"),
        "memories": memories,
        "jakeFront": jake_front,
        "jakeBack": jake_back,
        "puzzle": puzzle,
        "verifyUrl": url_for("giai.verify"),
    }


@giai_bp.post("/api/verify")
def verify():
    data = request.get_json(silent=True) or {}
    try:
        chapter = int(data.get("chapter", 0))
    except (TypeError, ValueError):
        chapter = 0
    code = "".join(ch for ch in str(data.get("code", "")) if ch.isdigit())
    expected = CODES.get(chapter)
    ok = bool(expected) and hmac.compare_digest(code, expected)
    payload = {"ok": ok}
    if ok and chapter == max(CODES):
        payload["finale"] = FINALE_CODE
    response = jsonify(payload)
    response.headers["Cache-Control"] = "no-store"
    return response


@giai_bp.route("", strict_slashes=False)
@giai_bp.route("/")
def index():
    template_source = TEMPLATE_FILE.read_text(encoding="utf-8")
    return render_template_string(template_source, assets=_asset_urls())
