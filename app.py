"""Website phân nhánh theo đường dẫn (URL Routing) — Flask server.

Các nhánh đường dẫn độc lập:
    /                   -> Trang trắng hoàn toàn (bảo mật & riêng tư, không chuyển hướng)
    /happybirthdaymain  -> Trang chào mừng và chúc mừng sinh nhật
    /jake               -> Trang Photocard 3D của Jake (nhánh độc lập trong thư mục jake/)
    /co-ma-la-duoc      -> Trang chúc mừng hoàn thành trò chơi "Tìm mã" (thư mục co_ma_la_duoc/)
    /giai               -> Hành trình quyển sách "Giải" — sách 3D cinematic (thư mục giai/)

Chạy:
    python app.py                                # http://127.0.0.1:5000
    python app.py --host 0.0.0.0                 # mở từ điện thoại cùng mạng Wi-Fi
    python app.py --host 0.0.0.0 --port 8000
    python app.py --host 0.0.0.0 --https         # bật HTTPS tự ký (cho cảm biến xoay trên /jake)
"""
import argparse
import threading
from pathlib import Path

from flask import Flask, Response, abort, render_template, request, send_file, send_from_directory, url_for

from co_ma_la_duoc.app import co_ma_la_duoc_bp
from giai.app import giai_bp
from jake.app import jake_bp

app = Flask(__name__)
app.register_blueprint(jake_bp, url_prefix="/jake")
app.register_blueprint(co_ma_la_duoc_bp, url_prefix="/co-ma-la-duoc")
app.register_blueprint(giai_bp, url_prefix="/giai")

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = (BASE_DIR / "static").resolve()
IMAGES_DIR = (STATIC_DIR / "images").resolve()
CACHE_DIR = BASE_DIR / "instance" / "image-cache"
IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}
MAX_WIDTH = 2000

BLANK_HTML = (
    "<!DOCTYPE html><html><head><meta charset=\"utf-8\">"
    "<title></title></head><body></body></html>"
)

try:
    from PIL import Image, ImageOps
except ImportError:  # Trang vẫn chạy bình thường nếu chưa cài Pillow.
    Image = ImageOps = None

_convert_lock = threading.Lock()


@app.route("/")
def root_blank():
    """Trang chủ (Root URL): hiển thị trang trắng hoàn toàn, không tiết lộ các nhánh con."""
    return Response(BLANK_HTML, mimetype="text/html; charset=utf-8")


@app.route("/happybirthdaymain", strict_slashes=False)
def happybirthdaymain():
    """Nhánh 1: Trang chào mừng và chúc mừng sinh nhật."""
    bgm_path = STATIC_DIR / "audio" / "happybirthdaymain.mp3"
    bgm_src = (
        url_for("static", filename="audio/happybirthdaymain.mp3", v=bgm_path.stat().st_mtime_ns)
        if bgm_path.is_file()
        else ""
    )
    return render_template("index.html", bgm_src=bgm_src)


@app.route("/happybirthdaymain/static/<path:filename>")
def birthday_scoped_static(filename):
    """Hỗ trợ đường dẫn tương đối static/... ngay cả khi truy cập /happybirthdaymain/ có dấu gạch chéo cuối."""
    return send_from_directory(STATIC_DIR, filename)


@app.route("/img/<path:filename>")
@app.route("/happybirthdaymain/img/<path:filename>")
def optimized_image(filename):
    """Trả ảnh đã resize + nén WebP, cache lại để lần sau gửi cực nhanh.

    Ví dụ: /img/memory-04.jpg?w=640
    Nếu không có Pillow, hoặc URL không hợp lệ, trả ảnh gốc như bình thường.
    """
    source = (IMAGES_DIR / filename).resolve()
    if not source.is_file() or not source.is_relative_to(IMAGES_DIR):
        abort(404)

    if Image is None or source.suffix.lower() not in IMAGE_SUFFIXES:
        return send_file(source, conditional=True, max_age=3600)

    try:
        width = int(request.args.get("w", "0"))
    except ValueError:
        width = 0
    width = min(max(width, 0), MAX_WIDTH)

    with Image.open(source) as probe:
        if width <= 0:
            return send_file(source, conditional=True, max_age=3600)
        # Không upscale: ảnh nhỏ hơn yêu cầu vẫn được nén WebP ở đúng kích thước gốc.
        target = min(width, probe.width)

    cached = CACHE_DIR / f"{source.stem}-{source.stat().st_mtime_ns}-{target}.webp"
    if not cached.exists():
        with _convert_lock:
            if not cached.exists():
                CACHE_DIR.mkdir(parents=True, exist_ok=True)
                temp = cached.with_suffix(f".{threading.get_ident()}.tmp")
                try:
                    with Image.open(source) as image:
                        image = ImageOps.exif_transpose(image)
                        image.thumbnail((target, target * 4), Image.Resampling.LANCZOS)
                        if image.mode not in ("RGB", "RGBA"):
                            has_alpha = "A" in image.getbands() or "transparency" in image.info
                            image = image.convert("RGBA" if has_alpha else "RGB")
                        image.save(temp, "WEBP", quality=82, method=6)
                    temp.replace(cached)
                except Exception:
                    # Ảnh lỗi/định dạng lạ: vẫn phục vụ ảnh gốc thay vì làm hỏng trang.
                    return send_file(source, conditional=True, max_age=3600)
                finally:
                    temp.unlink(missing_ok=True)

    response = send_file(
        cached,
        mimetype="image/webp",
        conditional=True,
        max_age=86400,
    )
    response.headers["Cache-Control"] = "public, max-age=86400"
    return response


@app.errorhandler(404)
def not_found(_error):
    """Không hiển thị thông tin gợi ý hay tiết lộ sự tồn tại của các trang con khi sai URL."""
    return Response(BLANK_HTML, status=404, mimetype="text/html; charset=utf-8")


@app.after_request
def add_headers(response):
    response.headers["X-Robots-Tag"] = "noindex, nofollow, noarchive"
    # Trong lúc phát triển, tránh trình duyệt giữ bản CSS/JS/ảnh cũ.
    if app.debug:
        response.headers["Cache-Control"] = "no-store"
    return response


def parse_args():
    parser = argparse.ArgumentParser(description="Multi-branch Website server")
    parser.add_argument("--host", default="127.0.0.1", help="mặc định 127.0.0.1")
    parser.add_argument("--port", type=int, default=5000)
    parser.add_argument("--debug", action="store_true")
    parser.add_argument(
        "--https",
        action="store_true",
        help="dùng chứng chỉ tự ký (DeviceOrientation trên /jake yêu cầu HTTPS trên điện thoại)",
    )
    return parser.parse_args()


if __name__ == "__main__":
    args = parse_args()
    app.run(
        host=args.host,
        port=args.port,
        debug=args.debug,
        ssl_context="adhoc" if args.https else None,
    )


