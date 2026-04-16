import io
from pathlib import Path

from flask import Flask, jsonify, render_template, request
from PIL import Image
from werkzeug.utils import secure_filename

try:
    import tkinter as tk
    from tkinter import filedialog
    _TKINTER_AVAILABLE = True
except ImportError:
    _TKINTER_AVAILABLE = False

BASE_DIR   = Path(__file__).resolve().parent
OUTPUT_DIR = BASE_DIR / "output"

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 50 * 1024 * 1024  # 50 MB


def split_image(
    image_bytes: bytes,
    mode: str = 'vertical',
    cut_percent: int = 50,
    col_cuts: list[int] | None = None,
    row_cuts: list[int] | None = None,
) -> list[Image.Image]:
    """Return list of PIL Images.

    vertical   → [left, right]
    horizontal → [top, bottom]
    grid       → cells left-to-right, top-to-bottom
    """
    with Image.open(io.BytesIO(image_bytes)) as img:
        img.load()
        w, h = img.size

        if mode == 'horizontal':
            cut_percent = max(10, min(90, cut_percent))
            cut_y = max(1, min(h - 1, int(h * cut_percent / 100)))
            return [img.crop((0, 0, w, cut_y)), img.crop((0, cut_y, w, h))]

        if mode == 'grid':
            cc = sorted(max(5, min(95, c)) for c in (col_cuts or [50]))
            rc = sorted(max(5, min(95, r)) for r in (row_cuts or [50]))
            xs = [0] + [int(w * c / 100) for c in cc] + [w]
            ys = [0] + [int(h * r / 100) for r in rc] + [h]
            return [
                img.crop((x0, y0, x1, y1))
                for y0, y1 in zip(ys, ys[1:])
                for x0, x1 in zip(xs, xs[1:])
            ]

        # vertical (default)
        cut_percent = max(10, min(90, cut_percent))
        cut_x = max(1, min(w - 1, int(w * cut_percent / 100)))
        return [img.crop((0, 0, cut_x, h)), img.crop((cut_x, 0, w, h))]


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/pick-folder")
def pick_folder():
    if not _TKINTER_AVAILABLE:
        return jsonify({"error": "tkinter not available on this system"}), 503
    root = tk.Tk()
    root.withdraw()
    root.wm_attributes("-topmost", True)
    try:
        path = filedialog.askdirectory(title="Choose output folder")
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500
    finally:
        root.destroy()
    if path:
        return jsonify({"path": path})
    return jsonify({"cancelled": True})


def _parse_cuts(raw: str) -> list[int]:
    result = []
    for part in raw.split(","):
        try:
            result.append(int(part.strip()))
        except ValueError:
            pass
    return result


@app.post("/split")
def split():
    file = request.files.get("image")
    if not file or not file.filename:
        return jsonify({"error": "Please choose an image file."}), 400

    mode = request.form.get("mode", "vertical")
    if mode not in {"vertical", "horizontal", "grid"}:
        mode = "vertical"

    try:
        cut_percent = int(request.form.get("cut_percent", 50))
    except ValueError:
        cut_percent = 50

    col_cuts = _parse_cuts(request.form.get("col_cuts", ""))
    row_cuts = _parse_cuts(request.form.get("row_cuts", ""))
    keep_side = request.form.get("keep_side", "left")
    if mode == "vertical" and keep_side not in {"left", "right"}:
        keep_side = "left"
    elif mode == "horizontal" and keep_side not in {"top", "bottom"}:
        keep_side = "top"

    raw_path = request.form.get("output_path", "").strip()
    out_dir  = Path(raw_path).expanduser().resolve() if raw_path else OUTPUT_DIR

    fmt = request.form.get("format", "png").lower()
    if fmt not in {"png", "jpg", "webp"}:
        fmt = "png"
    try:
        quality = max(1, min(100, int(request.form.get("quality", 85))))
    except ValueError:
        quality = 85

    custom_name = request.form.get("custom_name", "").strip()

    try:
        pieces = split_image(file.read(), mode=mode, cut_percent=cut_percent,
                             col_cuts=col_cuts, row_cuts=row_cuts)
    except Exception as exc:
        return jsonify({"error": f"Could not process image: {exc}"}), 500

    try:
        out_dir.mkdir(parents=True, exist_ok=True)
    except Exception as exc:
        return jsonify({"error": f"Cannot create output folder: {exc}"}), 500

    if custom_name:
        stem = Path(secure_filename(custom_name)).stem or "image"
    else:
        stem = Path(secure_filename(file.filename) or "image").stem

    suffix = f".{fmt}"

    if mode == "vertical":
        labels = ["right", "left"] if keep_side == "right" else ["left", "right"]
    elif mode == "horizontal":
        labels = ["bottom", "top"] if keep_side == "bottom" else ["top", "bottom"]
    else:
        labels = [str(i + 1) for i in range(len(pieces))]

    save_kw: dict = {}
    if fmt == "jpg":
        save_kw = {"quality": quality, "optimize": True}
    elif fmt == "webp":
        save_kw = {"quality": quality}

    saved = []
    for label, img in zip(labels, pieces):
        out_path = out_dir / f"{stem}.{label}{suffix}"
        img.save(out_path, **save_kw)
        saved.append(str(out_path))

    return jsonify({"files": saved, "output_dir": str(out_dir)})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8000, debug=False)
