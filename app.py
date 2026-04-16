import io
from pathlib import Path

from flask import Flask, jsonify, render_template, request
from PIL import Image
from werkzeug.utils import secure_filename

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"

app = Flask(__name__, static_folder=str(STATIC_DIR), static_url_path="/static")

OUTPUT_DIR = BASE_DIR / "output"


def split_image(image_bytes: bytes, cut_percent: int) -> tuple[Image.Image, Image.Image]:
    """Split image bytes at cut_percent (10-90) and return (left, right) PIL Images."""
    cut_percent = max(10, min(90, cut_percent))
    with Image.open(io.BytesIO(image_bytes)) as img:
        img.load()
        width, height = img.size
        cut_x = max(1, min(width - 1, int(width * cut_percent / 100)))
        left = img.crop((0, 0, cut_x, height))
        right = img.crop((cut_x, 0, width, height))
        return left, right


@app.get("/")
def index():
    return render_template("index.html")


@app.post("/split")
def split():
    file = request.files.get("image")
    if not file or not file.filename:
        return jsonify({"error": "Please choose an image file."}), 400

    try:
        cut_percent = int(request.form.get("cut_percent", 50))
    except ValueError:
        cut_percent = 50

    keep_side = request.form.get("keep_side", "left")
    if keep_side not in {"left", "right"}:
        keep_side = "left"

    try:
        image_bytes = file.read()
        left_img, right_img = split_image(image_bytes, cut_percent)
    except Exception as exc:
        return jsonify({"error": f"Could not process image: {exc}"}), 500

    OUTPUT_DIR.mkdir(exist_ok=True)
    safe_name = secure_filename(file.filename) or "image"
    stem = Path(safe_name).stem
    suffix = Path(safe_name).suffix or ".png"

    if keep_side == "left":
        pairs = [("left", left_img), ("right", right_img)]
    else:
        pairs = [("right", right_img), ("left", left_img)]

    saved = []
    for label, img in pairs:
        out_path = OUTPUT_DIR / f"{stem}.{label}{suffix}"
        img.save(out_path)
        saved.append(out_path.name)

    return jsonify({"files": saved})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8000, debug=False)
