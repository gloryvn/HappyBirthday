"""Nhánh /co-ma-la-duoc — Trang chúc mừng hoàn thành thử thách ghép Puzzle & quét mã QR.

Nhánh hoàn toàn độc lập: giao diện, script, ảnh và cấu hình nằm trọn trong thư mục này.
    templates/index.html                 cấu trúc 3 màn hình
    static/css/style.css                 giao diện tông hồng pastel · trắng kem
    static/js/config.js                  ★ cấu hình chữ, lời dẫn và câu hỏi mặt sau thẻ
    static/js/main.js                    hiệu ứng hạt sáng, cánh hoa, 80 mảnh puzzle & 3D card
    static/images/lego-picture.webp      ảnh ghép 80 mảnh & mặt trước 3D Gallery Card
"""
import threading
from pathlib import Path

from flask import Blueprint, abort, render_template_string, request, send_file, url_for

try:
    from PIL import Image, ImageOps
except ImportError:
    Image = ImageOps = None

BRANCH_DIR = Path(__file__).resolve().parent
TEMPLATE_FILE = BRANCH_DIR / "templates" / "index.html"
IMAGES_DIR = (BRANCH_DIR / "static" / "images").resolve()
FALLBACK_IMAGES_DIR = (BRANCH_DIR.parent / "static" / "images").resolve()
ROOT_AUDIO_DIR = (BRANCH_DIR.parent / "static" / "audio").resolve()
BGM_FILE = "comaladuoc.mp3"
CACHE_DIR = BRANCH_DIR / "instance" / "image-cache"
IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}
MAX_WIDTH = 1600

_convert_lock = threading.Lock()

co_ma_la_duoc_bp = Blueprint(
    "co_ma_la_duoc",
    __name__,
    static_folder=str(BRANCH_DIR / "static"),
    static_url_path="/static",
)


def _resolve_image(filename: str):
    """Tìm ảnh trong thư mục ảnh của nhánh (fallback sang static/images gốc nếu cần)."""
    for base in (IMAGES_DIR, FALLBACK_IMAGES_DIR):
        candidate = (base / filename).resolve()
        if candidate.is_file() and candidate.is_relative_to(base):
            return candidate
    return None


@co_ma_la_duoc_bp.get("/media/<path:filename>")
def optimized_media(filename):
    """Phục vụ ảnh đã nén WebP + cache theo mtime để tải nhanh và mượt trên điện thoại."""
    source = _resolve_image(filename)
    if source is None:
        abort(404)

    if Image is None or source.suffix.lower() not in IMAGE_SUFFIXES:
        return send_file(source, conditional=True, max_age=3600)

    try:
        width = int(request.args.get("w", "1400"))
    except ValueError:
        width = 1400
    width = min(max(width, 320), MAX_WIDTH)

    with Image.open(source) as probe:
        target = min(width, probe.width)

    mtime_ns = source.stat().st_mtime_ns
    cached = CACHE_DIR / f"{source.stem}-{mtime_ns}-{target}.webp"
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
                        image.save(temp, "WEBP", quality=86, method=5)
                    temp.replace(cached)
                except Exception:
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


@co_ma_la_duoc_bp.route("", strict_slashes=False)
@co_ma_la_duoc_bp.route("/")
def index():
    puzzle_src = _resolve_image("lego-picture.webp")
    puzzle_url = (
        url_for(
            "co_ma_la_duoc.optimized_media",
            filename="lego-picture.webp",
            w=1400,
            v=puzzle_src.stat().st_mtime_ns,
        )
        if puzzle_src is not None
        else url_for("co_ma_la_duoc.static", filename="images/lego-picture.webp")
    )
    bgm_path = ROOT_AUDIO_DIR / BGM_FILE
    bgm_src = (
        url_for("static", filename=f"audio/{BGM_FILE}", v=bgm_path.stat().st_mtime_ns)
        if bgm_path.is_file()
        else ""
    )
    template_source = TEMPLATE_FILE.read_text(encoding="utf-8")
    return render_template_string(template_source, puzzle_image=puzzle_url, bgm_src=bgm_src)
