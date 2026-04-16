# Image Splitter v2 — Enhanced Features Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add horizontal split, grid splitter, native folder picker, live piece preview, output format/quality, custom filename, recent folders, batch mode, and browser download to the existing Image Splitter Flask app.

**Architecture:** Backend gains a refactored `split_image()` (handles vertical/horizontal/grid), updated `/split` fields, and a new `/pick-folder` endpoint using tkinter. Frontend adds a frosted-glass mode switcher on the preview, per-mode controls, and canvas-powered live piece thumbnails. All changes are in the existing four files — no new modules.

**Tech Stack:** Python 3 · Flask · Pillow · tkinter (stdlib) · Vanilla JS (Canvas API) · CSS `backdrop-filter`

---

## File Map

| File | What changes |
|---|---|
| `app.py` | Refactor `split_image` for 3 modes; add format/quality/custom_name to `/split`; add `/pick-folder` |
| `tests/test_split.py` | Update signature in existing tests; add horizontal + grid tests |
| `templates/index.html` | Full replacement — adds mode switcher, h-handle, grid container, piece preview strip, format row, filename row, folder browse btn, recent pills, batch strip, download btn |
| `static/style.css` | Append new classes (frosted glass, grid lines, piece strip, format seg, preset btns, batch strip, recent pills) |
| `static/app.js` | Full replacement in 3 stages (Tasks 3 → 4 → 5) |

---

### Task 1: Backend — split modes, format/quality, /pick-folder

**Files:**
- Modify: `app.py`
- Modify: `tests/test_split.py`

- [ ] **Step 1: Write the failing tests**

Replace `tests/test_split.py` entirely:

```python
import io
import pytest
from PIL import Image
from app import split_image


def make_img(w, h, color=(128, 128, 128)):
    img = Image.new("RGB", (w, h), color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


# ── Vertical ────────────────────────────────────────────────────────────────

def test_vertical_default():
    pieces = split_image(make_img(200, 100), mode='vertical', cut_percent=50)
    assert len(pieces) == 2
    assert pieces[0].size == (100, 100)
    assert pieces[1].size == (100, 100)


def test_vertical_custom_percent():
    pieces = split_image(make_img(200, 100), mode='vertical', cut_percent=25)
    assert pieces[0].size == (50, 100)
    assert pieces[1].size == (150, 100)


def test_vertical_clamps_min():
    pieces = split_image(make_img(200, 100), mode='vertical', cut_percent=5)
    assert pieces[0].size == (20, 100)   # clamped to 10 %
    assert pieces[1].size == (180, 100)


def test_vertical_clamps_max():
    pieces = split_image(make_img(200, 100), mode='vertical', cut_percent=95)
    assert pieces[0].size == (180, 100)  # clamped to 90 %
    assert pieces[1].size == (20, 100)


# ── Horizontal ───────────────────────────────────────────────────────────────

def test_horizontal_default():
    pieces = split_image(make_img(200, 100), mode='horizontal', cut_percent=50)
    assert len(pieces) == 2
    assert pieces[0].size == (200, 50)   # top
    assert pieces[1].size == (200, 50)   # bottom


def test_horizontal_custom_percent():
    pieces = split_image(make_img(200, 100), mode='horizontal', cut_percent=25)
    assert pieces[0].size == (200, 25)
    assert pieces[1].size == (200, 75)


def test_horizontal_clamps_min():
    pieces = split_image(make_img(200, 100), mode='horizontal', cut_percent=5)
    assert pieces[0].size == (200, 10)   # clamped to 10 %
    assert pieces[1].size == (200, 90)


def test_horizontal_clamps_max():
    pieces = split_image(make_img(200, 100), mode='horizontal', cut_percent=95)
    assert pieces[0].size == (200, 90)   # clamped to 90 %
    assert pieces[1].size == (200, 10)


# ── Grid ─────────────────────────────────────────────────────────────────────

def test_grid_2x2():
    pieces = split_image(make_img(200, 100), mode='grid',
                         col_cuts=[50], row_cuts=[50])
    assert len(pieces) == 4
    assert pieces[0].size == (100, 50)  # top-left
    assert pieces[1].size == (100, 50)  # top-right
    assert pieces[2].size == (100, 50)  # bottom-left
    assert pieces[3].size == (100, 50)  # bottom-right


def test_grid_3x2():
    # 300 × 100 with col_cuts=[33,66], row_cuts=[50]
    # x_bounds: [0, 99, 198, 300]   y_bounds: [0, 50, 100]
    pieces = split_image(make_img(300, 100), mode='grid',
                         col_cuts=[33, 66], row_cuts=[50])
    assert len(pieces) == 6
    assert pieces[0].size == (99, 50)
    assert pieces[2].size == (102, 50)   # 300 - 198
    assert pieces[3].size == (99, 50)    # bottom-left same width


def test_grid_clamps_cuts():
    # col_cuts below 5 → clamped to 5 → x = int(200 * 5/100) = 10
    pieces = split_image(make_img(200, 100), mode='grid',
                         col_cuts=[3], row_cuts=[50])
    assert len(pieces) == 4
    assert pieces[0].width == 10


def test_grid_sorts_cuts():
    # unsorted cuts should be sorted before use
    pieces_sorted   = split_image(make_img(300, 100), mode='grid',
                                  col_cuts=[33, 66], row_cuts=[50])
    pieces_unsorted = split_image(make_img(300, 100), mode='grid',
                                  col_cuts=[66, 33], row_cuts=[50])
    assert [p.size for p in pieces_sorted] == [p.size for p in pieces_unsorted]
```

- [ ] **Step 2: Run tests — expect failures**

```bash
cd "/Users/bahaam/Desktop/Bahaa-Coding/Image splitter"
source .venv/bin/activate
pytest tests/test_split.py -v
```

Expected: multiple FAILED (old signature).

- [ ] **Step 3: Rewrite app.py**

```python
import io
import tkinter as tk
from pathlib import Path
from tkinter import filedialog

from flask import Flask, jsonify, render_template, request
from PIL import Image
from werkzeug.utils import secure_filename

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
    root = tk.Tk()
    root.withdraw()
    root.wm_attributes("-topmost", True)
    path = filedialog.askdirectory(title="Choose output folder")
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
```

- [ ] **Step 4: Run tests — expect all pass**

```bash
pytest tests/test_split.py -v
```

Expected: 13 PASSED.

- [ ] **Step 5: Commit**

```bash
git add app.py tests/test_split.py
git commit -m "feat: refactor split_image for vertical/horizontal/grid + format/quality + /pick-folder"
```

---

### Task 2: HTML + CSS — all new DOM elements and styles

**Files:**
- Modify: `templates/index.html`
- Modify: `static/style.css`

- [ ] **Step 1: Replace templates/index.html**

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Image Splitter</title>
  <link rel="stylesheet" href="{{ url_for('static', filename='style.css') }}">
</head>
<body>

  <nav>
    <div class="nav-logo">
      <div class="nav-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="2"/>
          <line x1="12" y1="3" x2="12" y2="21"/>
        </svg>
      </div>
      <span class="nav-title">Image Splitter</span>
    </div>
    <div class="nav-links">
      <a href="https://github.com/IBahaaaldin" target="_blank" rel="noopener">
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.17 6.839 9.49.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.604-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.464-1.11-1.464-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.578 9.578 0 0 1 12 6.836a9.59 9.59 0 0 1 2.504.337c1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.202 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.741 0 .267.18.578.688.48C19.138 20.167 22 16.418 22 12c0-5.523-4.477-10-10-10z"/></svg>
        GitHub
      </a>
      <a href="https://www.linkedin.com/in/ibahaaaldin" target="_blank" rel="noopener">
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
        LinkedIn
      </a>
      <a href="https://ibahaaaldin.github.io/" target="_blank" rel="noopener">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
        Portfolio
      </a>
    </div>
  </nav>

  <main>
    <div class="hero">
      <h1>Split images <span>in seconds.</span></h1>
      <p>Upload any photo, choose a split mode, set the cut position, and save every piece instantly.</p>
    </div>

    <div class="card" id="mainCard">

      <!-- Batch strip: shown when >1 file is loaded -->
      <div class="batch-strip" id="batchStrip" hidden>
        <div class="batch-thumbs" id="batchThumbs"></div>
        <label class="batch-add" title="Add more images" tabindex="0" aria-label="Add more images">
          <input type="file" id="batchAddInput" accept="image/*" multiple hidden>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="8" y1="3" x2="8" y2="13"/><line x1="3" y1="8" x2="13" y2="8"/></svg>
        </label>
      </div>

      <!-- Drop zone -->
      <div class="drop-zone" id="dropZone" role="button" tabindex="0" aria-label="Upload image">
        <input type="file" id="fileInput" accept="image/*" multiple hidden>
        <div class="drop-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="16 16 12 12 8 16"/>
            <line x1="12" y1="12" x2="12" y2="21"/>
            <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"/>
          </svg>
        </div>
        <div class="drop-title">Drop your image here</div>
        <div class="drop-sub">or click to browse files</div>
        <div class="drop-formats">PNG · JPG · WEBP · BMP · TIFF</div>
      </div>

      <!-- Preview area -->
      <div class="preview-area" id="previewArea" hidden>
        <div class="preview-wrap" id="previewWrap">
          <img id="previewImg" alt="Preview" draggable="false">

          <!-- Vertical split handle -->
          <div class="split-handle" id="splitHandle" role="slider" aria-label="Split position" aria-valuemin="10" aria-valuemax="90" aria-valuenow="50" tabindex="0">
            <div class="split-pill" id="splitPill">50%</div>
          </div>

          <!-- Horizontal split handle (hidden by default) -->
          <div class="split-handle-h" id="splitHandleH" role="slider" aria-label="Horizontal split position" aria-valuemin="10" aria-valuemax="90" aria-valuenow="50" tabindex="0" hidden>
            <div class="split-pill-h" id="splitPillH">50%</div>
          </div>

          <!-- Grid lines overlay (hidden by default) -->
          <div class="grid-lines" id="gridLines" hidden></div>

          <!-- Frosted glass mode switcher (hidden until image loaded) -->
          <div class="mode-switcher" id="modeSwitcher" hidden>
            <button class="mode-btn active" data-mode="vertical" type="button" title="Vertical split" aria-label="Vertical split">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="2" stroke-width="1.5"/><line x1="8" y1="1" x2="8" y2="15"/></svg>
            </button>
            <button class="mode-btn" data-mode="horizontal" type="button" title="Horizontal split" aria-label="Horizontal split">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="2" stroke-width="1.5"/><line x1="1" y1="8" x2="15" y2="8"/></svg>
            </button>
            <button class="mode-btn" data-mode="grid" type="button" title="Grid split" aria-label="Grid split">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="2" stroke-width="1.5"/><line x1="8" y1="1" x2="8" y2="15"/><line x1="1" y1="8" x2="15" y2="8"/></svg>
            </button>
          </div>
        </div>
      </div>

      <!-- Live piece preview strip (hidden until image loaded) -->
      <div class="piece-preview" id="piecePreview" hidden>
        <div class="piece-preview-label">Preview pieces</div>
        <div class="pieces-row" id="piecesRow"></div>
      </div>

      <!-- Controls -->
      <div class="controls" id="controls" hidden>
        <!-- Cut position (vertical + horizontal modes) -->
        <div class="ctrl-group" id="cutGroup">
          <div class="ctrl-label">Cut position <span id="cutDisplay">50%</span></div>
          <input type="range" id="cutRange" min="10" max="90" value="50" aria-label="Cut position">
        </div>
        <!-- Name order — vertical -->
        <div class="ctrl-group" id="vNameGroup">
          <div class="ctrl-label" id="vNameLabel">Name first half</div>
          <div class="radio-row" id="vRadioRow" role="group" aria-labelledby="vNameLabel">
            <button class="radio-pill active" data-value="left" type="button">Left first</button>
            <button class="radio-pill" data-value="right" type="button">Right first</button>
          </div>
        </div>
        <!-- Name order — horizontal (hidden by default) -->
        <div class="ctrl-group" id="hNameGroup" hidden>
          <div class="ctrl-label" id="hNameLabel">Name first half</div>
          <div class="radio-row" id="hRadioRow" role="group" aria-labelledby="hNameLabel">
            <button class="radio-pill active" data-value="top" type="button">Top first</button>
            <button class="radio-pill" data-value="bottom" type="button">Bottom first</button>
          </div>
        </div>
        <!-- Grid preset controls (full-width, hidden by default) -->
        <div class="ctrl-group grid-full" id="gridControls" hidden>
          <div class="ctrl-label">Grid preset</div>
          <div class="grid-presets" id="gridPresets">
            <button class="preset-btn active" data-cols="2" data-rows="2" type="button">2×2</button>
            <button class="preset-btn" data-cols="3" data-rows="2" type="button">3×2</button>
            <button class="preset-btn" data-cols="3" data-rows="3" type="button">3×3</button>
            <button class="preset-btn" data-cols="4" data-rows="2" type="button">4×2</button>
            <button class="preset-btn" data-cols="4" data-rows="3" type="button">4×3</button>
            <button class="preset-btn" data-cols="0" data-rows="0" type="button">Custom</button>
          </div>
        </div>
      </div>

      <!-- Format row (hidden until image loaded) -->
      <div class="format-row" id="formatRow" hidden>
        <div>
          <div class="ctrl-label">Format</div>
          <div class="format-seg" role="group" aria-label="Output format">
            <button class="fmt-btn active" data-fmt="png" type="button">PNG</button>
            <button class="fmt-btn" data-fmt="jpg" type="button">JPG</button>
            <button class="fmt-btn" data-fmt="webp" type="button">WEBP</button>
          </div>
        </div>
        <div class="quality-group" id="qualityGroup" hidden>
          <div class="ctrl-label">Quality <span id="qualityDisplay">85%</span></div>
          <input type="range" id="qualityRange" min="10" max="100" value="85" aria-label="Output quality">
        </div>
      </div>

      <!-- Custom filename row (hidden until image loaded) -->
      <div class="custom-name-row" id="customNameRow" hidden>
        <label class="ctrl-label" for="customName">Output filename</label>
        <input type="text" id="customName" class="path-input" placeholder="Leave empty to use original filename">
        <div class="name-hint" id="nameHint"></div>
      </div>

      <!-- Output path row (hidden until image loaded) -->
      <div class="output-path-row" id="outputPathRow" hidden>
        <label class="ctrl-label" for="outputPath">Save to folder</label>
        <div class="path-wrap">
          <input type="text" id="outputPath" class="path-input" placeholder="Default: ./output  (click 📁 to browse)">
          <button class="path-browse-btn" id="browseBtn" type="button" title="Browse for folder" aria-label="Browse for folder">
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 5h6l2 2h8v10H2z"/></svg>
          </button>
        </div>
      </div>

      <!-- Recent folders (hidden until localStorage has entries) -->
      <div class="recent-row" id="recentRow" hidden>
        <span class="recent-label">Recent:</span>
        <div class="recent-pills" id="recentPills"></div>
      </div>

      <!-- Result banner -->
      <div class="result-banner" id="resultBanner" hidden role="alert"></div>

      <!-- Action row -->
      <div class="action-row" id="actionRow" hidden>
        <button class="btn-primary" id="splitBtn" type="button">Split &amp; Save</button>
        <button class="btn-download" id="downloadBtn" type="button">⬇ Download</button>
        <button class="btn-secondary" id="resetBtn" type="button">Reset</button>
        <span class="output-hint" id="pieceCountHint"></span>
      </div>

    </div>

    <!-- Developer card -->
    <div class="dev-card">
      <div class="dev-avatar" aria-hidden="true">B</div>
      <div class="dev-info">
        <div class="dev-name">Bahaa Mohammed</div>
        <div class="dev-role">Full-Stack Product Engineer · Dubai, UAE</div>
        <div class="dev-links">
          <a class="dev-link" href="https://github.com/IBahaaaldin" target="_blank" rel="noopener">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.17 6.839 9.49.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.604-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.464-1.11-1.464-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.578 9.578 0 0 1 12 6.836a9.59 9.59 0 0 1 2.504.337c1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.202 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.741 0 .267.18.578.688.48C19.138 20.167 22 16.418 22 12c0-5.523-4.477-10-10-10z"/></svg>
            GitHub
          </a>
          <a class="dev-link" href="https://www.linkedin.com/in/ibahaaaldin" target="_blank" rel="noopener">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
            LinkedIn
          </a>
          <a class="dev-link" href="https://ibahaaaldin.github.io/" target="_blank" rel="noopener">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
            Portfolio
          </a>
        </div>
      </div>
      <div class="dev-badge">
        <strong>Open Source</strong>
        MIT License
      </div>
    </div>
  </main>

  <script src="{{ url_for('static', filename='app.js') }}"></script>
</body>
</html>
```

- [ ] **Step 2: Append new classes to static/style.css**

Append to the end of `static/style.css`:

```css
/* ── MODE SWITCHER (frosted glass) ── */
.mode-switcher {
  position: absolute;
  top: 10px; right: 10px;
  display: flex; gap: 4px;
  background: rgba(255, 255, 255, 0.72);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border: 1px solid rgba(255, 255, 255, 0.9);
  border-radius: 12px;
  padding: 5px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.10);
  z-index: 10;
}
.mode-btn {
  width: 30px; height: 30px;
  border-radius: 8px;
  border: none;
  background: transparent;
  color: #666;
  cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  padding: 0;
  transition: background 0.15s, color 0.15s;
}
.mode-btn:hover { background: rgba(0,0,0,0.06); color: #111; }
.mode-btn.active { background: #111; color: #fff; }
.mode-btn svg { width: 16px; height: 16px; pointer-events: none; }

/* ── HORIZONTAL SPLIT HANDLE ── */
.split-handle-h {
  position: absolute;
  left: 0; right: 0;
  top: 50%;
  height: 3px;
  background: #111;
  transform: translateY(-50%);
  cursor: ns-resize;
  display: flex; align-items: center; justify-content: center;
  outline: none;
}
.split-handle-h:focus-visible { outline: 3px solid #111; outline-offset: 2px; }
.split-handle-h::before,
.split-handle-h::after {
  content: '';
  position: absolute;
  top: 50%; transform: translateY(-50%);
  width: 22px; height: 22px;
  background: #111;
  border-radius: 50%;
  border: 3px solid #fff;
}
.split-handle-h::before { left: calc(50% - 28px); }
.split-handle-h::after  { left: calc(50% + 6px); }
.split-pill-h {
  position: absolute;
  left: 12px; top: 50%;
  transform: translateY(-50%);
  background: #111; color: #fff;
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 0.72rem; font-weight: 700;
  white-space: nowrap;
  pointer-events: none;
}

/* ── GRID LINES OVERLAY ── */
.grid-lines {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.grid-line {
  position: absolute;
  background: #111;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.35);
  pointer-events: all;
  cursor: grab;
}
.grid-line:active { cursor: grabbing; }
.grid-line-v { top: 0; bottom: 0; width: 2px; transform: translateX(-50%); }
.grid-line-h { left: 0; right: 0; height: 2px; transform: translateY(-50%); }
.grid-knob {
  position: absolute;
  width: 18px; height: 18px;
  background: #111;
  border-radius: 50%;
  border: 2.5px solid #fff;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
  pointer-events: none;
}
/* knob on top edge of vertical line */
.grid-line-v .grid-knob { top: 8px; left: 50%; transform: translateX(-50%); }
/* knob on right edge of horizontal line */
.grid-line-h .grid-knob { right: 8px; top: 50%; transform: translateY(-50%); }
.grid-cell-label {
  position: absolute;
  display: flex; align-items: center; justify-content: center;
  font-size: 0.72rem; font-weight: 700;
  color: rgba(0, 0, 0, 0.22);
  pointer-events: none;
  user-select: none;
}

/* ── PIECE PREVIEW STRIP ── */
.piece-preview { border-top: 1px solid #f0f0f0; padding: 12px 20px 14px; }
.piece-preview-label {
  font-size: 0.8rem; font-weight: 600; color: #444;
  margin-bottom: 10px;
}
.pieces-row { display: flex; gap: 8px; flex-wrap: wrap; }
.piece-thumb {
  position: relative;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid #e5e5e5;
  background: #f0f0f0;
  flex-shrink: 0;
}
.piece-thumb canvas { display: block; height: 68px; width: auto; }
.piece-thumb-label {
  position: absolute;
  bottom: 4px; left: 50%;
  transform: translateX(-50%);
  background: rgba(0,0,0,0.5);
  color: #fff;
  border-radius: 999px;
  padding: 1px 7px;
  font-size: 0.65rem; font-weight: 700;
  white-space: nowrap;
  pointer-events: none;
}

/* ── FORMAT ROW ── */
.format-row {
  padding: 0 20px 16px;
  display: flex; gap: 24px; align-items: flex-end;
  flex-wrap: wrap;
  border-top: 1px solid #f0f0f0;
}
.format-seg {
  display: inline-flex;
  background: #f0f0f0;
  border-radius: 999px;
  padding: 3px; gap: 2px;
}
.fmt-btn {
  padding: 5px 14px;
  border-radius: 999px;
  border: none;
  background: transparent;
  font-size: 0.78rem; font-weight: 600;
  color: #888;
  cursor: pointer;
  font-family: inherit;
  transition: background 0.15s, color 0.15s, box-shadow 0.15s;
}
.fmt-btn.active {
  background: #111; color: #fff;
  box-shadow: 0 1px 4px rgba(0,0,0,0.18);
}
.quality-group { flex: 1; min-width: 140px; }
.quality-group input[type=range] { width: 100%; accent-color: #111; height: 3px; }

/* ── CUSTOM FILENAME ROW ── */
.custom-name-row { padding: 0 20px 16px; }
.name-hint { font-size: 0.72rem; color: #aaa; margin-top: 5px; }
.name-hint code {
  font-family: ui-monospace, monospace;
  background: #f0f0f0;
  padding: 1px 5px;
  border-radius: 4px;
  margin-right: 4px;
}

/* ── PATH WRAP + BROWSE BUTTON ── */
.path-wrap { position: relative; }
.path-browse-btn {
  position: absolute;
  right: 8px; top: 50%;
  transform: translateY(-50%);
  width: 28px; height: 28px;
  border: none; background: transparent;
  cursor: pointer; padding: 0;
  display: flex; align-items: center; justify-content: center;
  color: #aaa;
  border-radius: 6px;
  transition: color 0.15s, background 0.15s;
}
.path-browse-btn:hover { color: #111; background: #f0f0f0; }
.path-browse-btn svg { width: 16px; height: 16px; }
.path-input { padding-right: 40px; }

/* ── RECENT FOLDERS ── */
.recent-row {
  padding: 0 20px 14px;
  display: flex; gap: 6px; align-items: center; flex-wrap: wrap;
}
.recent-label { font-size: 0.72rem; color: #ccc; flex-shrink: 0; }
.recent-pill {
  font-size: 0.72rem;
  padding: 3px 10px;
  border: 1px solid #e5e5e5;
  border-radius: 999px;
  color: #888;
  background: #fafafa;
  cursor: pointer;
  white-space: nowrap;
  font-family: ui-monospace, monospace;
  transition: border-color 0.15s, color 0.15s;
}
.recent-pill:hover { border-color: #111; color: #111; }

/* ── DOWNLOAD BUTTON ── */
.btn-download {
  background: transparent; color: #555;
  border: 1.5px solid #e5e5e5; border-radius: 8px;
  padding: 10px 16px; font-size: 0.88rem; font-weight: 500;
  cursor: pointer; font-family: inherit;
  transition: border-color 0.15s, color 0.15s;
}
.btn-download:hover { border-color: #111; color: #111; }

/* ── GRID PRESET BUTTONS ── */
.grid-presets { display: flex; gap: 6px; flex-wrap: wrap; }
.preset-btn {
  border: 1.5px solid #e5e5e5;
  border-radius: 8px;
  padding: 6px 12px;
  font-size: 0.8rem; font-weight: 600;
  color: #777; background: transparent;
  cursor: pointer; font-family: inherit;
  transition: border-color 0.15s, background 0.15s, color 0.15s;
}
.preset-btn:hover { border-color: #111; }
.preset-btn.active { background: #111; color: #fff; border-color: #111; }

/* ── GRID FULL WIDTH in controls grid ── */
.grid-full { grid-column: 1 / -1; }

/* ── BATCH STRIP ── */
.batch-strip {
  border-bottom: 1px solid #f0f0f0;
  padding: 10px 14px;
  display: flex; gap: 8px; align-items: center;
  overflow-x: auto;
}
.batch-thumbs { display: flex; gap: 8px; align-items: center; }
.batch-thumb {
  width: 54px; height: 44px;
  border-radius: 8px;
  border: 2px solid #e5e5e5;
  overflow: hidden;
  cursor: pointer;
  flex-shrink: 0;
  position: relative;
  transition: border-color 0.15s;
}
.batch-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.batch-thumb.active { border-color: #111; }
.batch-add {
  width: 44px; height: 44px;
  border-radius: 8px;
  border: 2px dashed #d4d4d4;
  display: flex; align-items: center; justify-content: center;
  cursor: pointer; flex-shrink: 0; color: #ccc;
  transition: border-color 0.15s, color 0.15s;
}
.batch-add:hover { border-color: #111; color: #111; }
.batch-add svg { width: 16px; height: 16px; }
```

- [ ] **Step 3: Verify the page loads without JS errors**

```bash
# kill any running server first
pkill -f "python app.py" 2>/dev/null; sleep 1
cd "/Users/bahaam/Desktop/Bahaa-Coding/Image splitter"
source .venv/bin/activate
python app.py &
sleep 1
open http://127.0.0.1:8000
```

Expected: page loads, drop zone visible, no console errors, new hidden elements in DOM.

- [ ] **Step 4: Commit**

```bash
cd "/Users/bahaam/Desktop/Bahaa-Coding/Image splitter"
git add templates/index.html static/style.css
git commit -m "feat: add HTML + CSS for all new UI elements (mode switcher, grid, preview strip, format, batch)"
```

---

### Task 3: JS Phase 1 — state, mode switcher, vertical + horizontal modes

**Files:**
- Modify: `static/app.js` (complete replacement)

- [ ] **Step 1: Replace static/app.js with Phase 1**

```javascript
(function () {
  'use strict';

  // ── Element references ──────────────────────────────────────────────────
  const dropZone       = document.getElementById('dropZone');
  const fileInput      = document.getElementById('fileInput');
  const batchAddInput  = document.getElementById('batchAddInput');
  const batchStrip     = document.getElementById('batchStrip');
  const batchThumbs    = document.getElementById('batchThumbs');
  const previewArea    = document.getElementById('previewArea');
  const previewWrap    = document.getElementById('previewWrap');
  const previewImg     = document.getElementById('previewImg');
  const splitHandle    = document.getElementById('splitHandle');
  const splitPill      = document.getElementById('splitPill');
  const splitHandleH   = document.getElementById('splitHandleH');
  const splitPillH     = document.getElementById('splitPillH');
  const gridLines      = document.getElementById('gridLines');
  const modeSwitcher   = document.getElementById('modeSwitcher');
  const modeBtns       = modeSwitcher.querySelectorAll('.mode-btn');
  const piecePreview   = document.getElementById('piecePreview');
  const piecesRow      = document.getElementById('piecesRow');
  const controls       = document.getElementById('controls');
  const cutGroup       = document.getElementById('cutGroup');
  const cutRange       = document.getElementById('cutRange');
  const cutDisplay     = document.getElementById('cutDisplay');
  const vNameGroup     = document.getElementById('vNameGroup');
  const hNameGroup     = document.getElementById('hNameGroup');
  const vRadioPills    = document.querySelectorAll('#vRadioRow .radio-pill');
  const hRadioPills    = document.querySelectorAll('#hRadioRow .radio-pill');
  const gridControlsEl = document.getElementById('gridControls');
  const gridPresets    = document.getElementById('gridPresets');
  const presetBtns     = gridPresets.querySelectorAll('.preset-btn');
  const formatRow      = document.getElementById('formatRow');
  const fmtBtns        = document.querySelectorAll('.fmt-btn');
  const qualityGroup   = document.getElementById('qualityGroup');
  const qualityRange   = document.getElementById('qualityRange');
  const qualityDisplay = document.getElementById('qualityDisplay');
  const customNameRow  = document.getElementById('customNameRow');
  const customName     = document.getElementById('customName');
  const nameHint       = document.getElementById('nameHint');
  const outputPathRow  = document.getElementById('outputPathRow');
  const outputPath     = document.getElementById('outputPath');
  const browseBtn      = document.getElementById('browseBtn');
  const recentRow      = document.getElementById('recentRow');
  const recentPills    = document.getElementById('recentPills');
  const resultBanner   = document.getElementById('resultBanner');
  const actionRow      = document.getElementById('actionRow');
  const splitBtn       = document.getElementById('splitBtn');
  const downloadBtn    = document.getElementById('downloadBtn');
  const resetBtn       = document.getElementById('resetBtn');
  const pieceCountHint = document.getElementById('pieceCountHint');

  // ── State ───────────────────────────────────────────────────────────────
  let currentFiles     = [];   // File[]
  let currentFileIdx   = 0;
  let currentMode      = 'vertical';
  let keepSideV        = 'left';
  let keepSideH        = 'top';
  let isDraggingV      = false;
  let isDraggingH      = false;
  let gridColCuts      = [];   // sorted %
  let gridRowCuts      = [];   // sorted %
  let draggingLine     = null; // {axis:'col'|'row', index:number}
  let isCustomGrid     = false;
  let outputFormat     = 'png';
  let outputQuality    = 85;
  let previewTimer     = null;

  // ── Helpers ─────────────────────────────────────────────────────────────
  function showPanel(el) { el.hidden = false; }
  function hidePanel(el) { el.hidden = true; }

  function setPercent(pct) {
    pct = Math.max(10, Math.min(90, Math.round(pct)));
    cutRange.value = pct;
    cutDisplay.textContent = pct + '%';
    if (currentMode === 'vertical') {
      splitHandle.style.left = pct + '%';
      splitHandle.setAttribute('aria-valuenow', pct);
      splitPill.textContent = pct + '%';
    } else {
      splitHandleH.style.top = pct + '%';
      splitHandleH.setAttribute('aria-valuenow', pct);
      splitPillH.textContent = pct + '%';
    }
    schedulePreviews();
  }

  function showResult(html, type) {
    resultBanner.className = 'result-banner ' + type;
    resultBanner.innerHTML = html;
    showPanel(resultBanner);
  }

  function hideResult() {
    hidePanel(resultBanner);
    resultBanner.className = 'result-banner';
    resultBanner.innerHTML = '';
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ── Mode switching ───────────────────────────────────────────────────────
  function switchMode(mode) {
    currentMode = mode;
    modeBtns.forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });
    splitHandle.hidden    = mode !== 'vertical';
    splitHandleH.hidden   = mode !== 'horizontal';
    gridLines.hidden      = mode !== 'grid';
    cutGroup.hidden       = mode === 'grid';
    vNameGroup.hidden     = mode !== 'vertical';
    hNameGroup.hidden     = mode !== 'horizontal';
    gridControlsEl.hidden = mode !== 'grid';
    if (mode === 'grid' && gridColCuts.length === 0 && gridRowCuts.length === 0) {
      applyGridPreset(2, 2);
    }
    schedulePreviews();
    updateNameHint();
    updatePieceCountHint();
  }

  modeBtns.forEach(function (btn) {
    btn.addEventListener('click', function () { switchMode(btn.dataset.mode); });
  });

  // ── File loading ─────────────────────────────────────────────────────────
  function loadFiles(files) {
    const imgs = Array.from(files).filter(function (f) {
      return f.type.startsWith('image/');
    });
    if (!imgs.length) return;

    currentFiles   = imgs;
    currentFileIdx = 0;
    loadFileAtIndex(0);

    if (imgs.length > 1) {
      renderBatchStrip();
      showPanel(batchStrip);
    } else {
      hidePanel(batchStrip);
    }
  }

  function loadFileAtIndex(idx) {
    currentFileIdx = idx;
    const file = currentFiles[idx];
    const url = URL.createObjectURL(file);
    previewImg.onload = function () { URL.revokeObjectURL(url); schedulePreviews(); };
    previewImg.src = url;
    previewImg.alt = file.name;

    hidePanel(dropZone);
    showPanel(previewArea);
    showPanel(modeSwitcher);
    showPanel(controls);
    showPanel(piecePreview);
    showPanel(formatRow);
    showPanel(customNameRow);
    showPanel(outputPathRow);
    showPanel(actionRow);
    hideResult();
    setPercent(50);
    renderRecentPills();
    updateNameHint();
    updatePieceCountHint();

    // update active batch thumb
    if (currentFiles.length > 1) {
      document.querySelectorAll('.batch-thumb').forEach(function (el, i) {
        el.classList.toggle('active', i === idx);
      });
    }
  }

  function renderBatchStrip() {
    batchThumbs.innerHTML = '';
    currentFiles.forEach(function (file, i) {
      const div = document.createElement('div');
      div.className = 'batch-thumb' + (i === currentFileIdx ? ' active' : '');
      const img = document.createElement('img');
      img.src = URL.createObjectURL(file);
      img.alt = file.name;
      img.onload = function () { URL.revokeObjectURL(img.src); };
      div.appendChild(img);
      div.addEventListener('click', function () { loadFileAtIndex(i); });
      batchThumbs.appendChild(div);
    });
  }

  // Drop zone — click
  dropZone.addEventListener('click', function () { fileInput.click(); });
  dropZone.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
  });
  fileInput.addEventListener('change', function () {
    if (fileInput.files.length) loadFiles(fileInput.files);
  });
  batchAddInput.addEventListener('change', function () {
    if (batchAddInput.files.length) {
      const merged = Array.from(currentFiles).concat(Array.from(batchAddInput.files));
      loadFiles(merged);
    }
  });

  // Drop zone — drag-and-drop
  dropZone.addEventListener('dragover', function (e) {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });
  dropZone.addEventListener('dragleave', function (e) {
    if (!dropZone.contains(e.relatedTarget)) dropZone.classList.remove('drag-over');
  });
  dropZone.addEventListener('drop', function (e) {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    if (e.dataTransfer.files.length) loadFiles(e.dataTransfer.files);
  });

  // ── Vertical handle drag ─────────────────────────────────────────────────
  function posFromEventV(e) {
    const rect = previewWrap.getBoundingClientRect();
    const x = e.touches ? e.touches[0].clientX : e.clientX;
    return ((x - rect.left) / rect.width) * 100;
  }

  splitHandle.addEventListener('mousedown', function (e) { e.preventDefault(); isDraggingV = true; });
  splitHandle.addEventListener('touchstart', function () { isDraggingV = true; }, { passive: true });
  splitHandle.addEventListener('keydown', function (e) {
    const v = parseInt(cutRange.value, 10);
    if (e.key === 'ArrowLeft')  { e.preventDefault(); setPercent(v - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); setPercent(v + 1); }
  });

  // ── Horizontal handle drag ───────────────────────────────────────────────
  function posFromEventH(e) {
    const rect = previewWrap.getBoundingClientRect();
    const y = e.touches ? e.touches[0].clientY : e.clientY;
    return ((y - rect.top) / rect.height) * 100;
  }

  splitHandleH.addEventListener('mousedown', function (e) { e.preventDefault(); isDraggingH = true; });
  splitHandleH.addEventListener('touchstart', function () { isDraggingH = true; }, { passive: true });
  splitHandleH.addEventListener('keydown', function (e) {
    const v = parseInt(cutRange.value, 10);
    if (e.key === 'ArrowUp')   { e.preventDefault(); setPercent(v - 1); }
    if (e.key === 'ArrowDown') { e.preventDefault(); setPercent(v + 1); }
  });

  document.addEventListener('mousemove', function (e) {
    if (isDraggingV && currentMode === 'vertical')     { setPercent(posFromEventV(e)); return; }
    if (isDraggingH && currentMode === 'horizontal')   { setPercent(posFromEventH(e)); return; }
    if (draggingLine && currentMode === 'grid') {
      const rect = previewWrap.getBoundingClientRect();
      if (draggingLine.axis === 'col') {
        const pct = Math.max(5, Math.min(95, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
        gridColCuts[draggingLine.index] = pct;
      } else {
        const pct = Math.max(5, Math.min(95, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
        gridRowCuts[draggingLine.index] = pct;
      }
      renderGridLines();
      schedulePreviews();
    }
  });
  document.addEventListener('touchmove', function (e) {
    if (isDraggingV && currentMode === 'vertical')   { setPercent(posFromEventV(e)); return; }
    if (isDraggingH && currentMode === 'horizontal') { setPercent(posFromEventH(e)); return; }
    if (draggingLine && currentMode === 'grid') {
      const rect = previewWrap.getBoundingClientRect();
      const touch = e.touches[0];
      if (draggingLine.axis === 'col') {
        gridColCuts[draggingLine.index] = Math.max(5, Math.min(95,
          Math.round(((touch.clientX - rect.left) / rect.width) * 100)));
      } else {
        gridRowCuts[draggingLine.index] = Math.max(5, Math.min(95,
          Math.round(((touch.clientY - rect.top) / rect.height) * 100)));
      }
      renderGridLines();
      schedulePreviews();
    }
  }, { passive: true });

  document.addEventListener('mouseup',     function () { isDraggingV = false; isDraggingH = false; draggingLine = null; });
  document.addEventListener('touchend',    function () { isDraggingV = false; isDraggingH = false; draggingLine = null; });
  document.addEventListener('touchcancel', function () { isDraggingV = false; isDraggingH = false; draggingLine = null; });

  cutRange.addEventListener('input', function () { setPercent(parseInt(this.value, 10)); });

  // ── Vertical radio pills ─────────────────────────────────────────────────
  vRadioPills.forEach(function (pill) {
    pill.addEventListener('click', function () {
      vRadioPills.forEach(function (p) { p.classList.remove('active'); });
      pill.classList.add('active');
      keepSideV = pill.dataset.value;
      updateNameHint();
    });
  });
  hRadioPills.forEach(function (pill) {
    pill.addEventListener('click', function () {
      hRadioPills.forEach(function (p) { p.classList.remove('active'); });
      pill.classList.add('active');
      keepSideH = pill.dataset.value;
      updateNameHint();
    });
  });

  // ── Grid mode ────────────────────────────────────────────────────────────
  presetBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      presetBtns.forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      applyGridPreset(parseInt(btn.dataset.cols, 10), parseInt(btn.dataset.rows, 10));
    });
  });

  function applyGridPreset(cols, rows) {
    isCustomGrid = (cols === 0 && rows === 0);
    if (!isCustomGrid) {
      gridColCuts = [];
      for (let i = 1; i < cols; i++) gridColCuts.push(Math.round(i * 100 / cols));
      gridRowCuts = [];
      for (let i = 1; i < rows; i++) gridRowCuts.push(Math.round(i * 100 / rows));
    }
    renderGridLines();
    schedulePreviews();
    updatePieceCountHint();
  }

  function renderGridLines() {
    gridLines.innerHTML = '';
    gridColCuts.forEach(function (pct, i) {
      const line = document.createElement('div');
      line.className = 'grid-line grid-line-v';
      line.style.left = pct + '%';
      const knob = document.createElement('div');
      knob.className = 'grid-knob';
      line.appendChild(knob);
      line.addEventListener('mousedown', function (e) { e.preventDefault(); draggingLine = { axis: 'col', index: i }; });
      line.addEventListener('touchstart', function () { draggingLine = { axis: 'col', index: i }; }, { passive: true });
      line.addEventListener('dblclick', function () {
        gridColCuts.splice(i, 1);
        renderGridLines(); schedulePreviews(); updatePieceCountHint();
      });
      gridLines.appendChild(line);
    });
    gridRowCuts.forEach(function (pct, i) {
      const line = document.createElement('div');
      line.className = 'grid-line grid-line-h';
      line.style.top = pct + '%';
      const knob = document.createElement('div');
      knob.className = 'grid-knob';
      line.appendChild(knob);
      line.addEventListener('mousedown', function (e) { e.preventDefault(); draggingLine = { axis: 'row', index: i }; });
      line.addEventListener('touchstart', function () { draggingLine = { axis: 'row', index: i }; }, { passive: true });
      line.addEventListener('dblclick', function () {
        gridRowCuts.splice(i, 1);
        renderGridLines(); schedulePreviews(); updatePieceCountHint();
      });
      gridLines.appendChild(line);
    });
    // cell number labels
    const cols = [0].concat(gridColCuts).concat([100]);
    const rows = [0].concat(gridRowCuts).concat([100]);
    let n = 1;
    for (let ri = 0; ri < rows.length - 1; ri++) {
      for (let ci = 0; ci < cols.length - 1; ci++) {
        const lbl = document.createElement('div');
        lbl.className = 'grid-cell-label';
        lbl.textContent = n++;
        lbl.style.left   = cols[ci] + '%';
        lbl.style.top    = rows[ri] + '%';
        lbl.style.width  = (cols[ci + 1] - cols[ci]) + '%';
        lbl.style.height = (rows[ri + 1] - rows[ri]) + '%';
        gridLines.appendChild(lbl);
      }
    }
  }

  // Custom grid: click near edges to add lines
  previewWrap.addEventListener('click', function (e) {
    if (currentMode !== 'grid' || !isCustomGrid) return;
    const rect = previewWrap.getBoundingClientRect();
    const relX  = e.clientX - rect.left;
    const relY  = e.clientY - rect.top;
    const zone  = 24;
    if (relY < zone || relY > rect.height - zone) {
      // top/bottom edge → add vertical line
      const pct = Math.max(5, Math.min(95, Math.round((relX / rect.width) * 100)));
      gridColCuts.push(pct);
      gridColCuts.sort(function (a, b) { return a - b; });
      renderGridLines(); schedulePreviews(); updatePieceCountHint();
    } else if (relX < zone || relX > rect.width - zone) {
      // left/right edge → add horizontal line
      const pct = Math.max(5, Math.min(95, Math.round((relY / rect.height) * 100)));
      gridRowCuts.push(pct);
      gridRowCuts.sort(function (a, b) { return a - b; });
      renderGridLines(); schedulePreviews(); updatePieceCountHint();
    }
  });

  // ── Canvas piece previews ─────────────────────────────────────────────────
  function schedulePreviews() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(drawPreviews, 120);
  }

  function getPieceBounds() {
    const pct = parseInt(cutRange.value, 10) / 100;
    if (currentMode === 'vertical') {
      return [{ x: 0, y: 0, w: pct, h: 1 }, { x: pct, y: 0, w: 1 - pct, h: 1 }];
    }
    if (currentMode === 'horizontal') {
      return [{ x: 0, y: 0, w: 1, h: pct }, { x: 0, y: pct, w: 1, h: 1 - pct }];
    }
    // grid
    const cx = [0].concat(gridColCuts.map(function (c) { return c / 100; })).concat([1]);
    const rx = [0].concat(gridRowCuts.map(function (r) { return r / 100; })).concat([1]);
    const pieces = [];
    for (let ri = 0; ri < rx.length - 1; ri++) {
      for (let ci = 0; ci < cx.length - 1; ci++) {
        pieces.push({ x: cx[ci], y: rx[ri], w: cx[ci + 1] - cx[ci], h: rx[ri + 1] - rx[ri] });
      }
    }
    return pieces;
  }

  function getPieceLabels() {
    if (currentMode === 'vertical') {
      return keepSideV === 'right' ? ['right', 'left'] : ['left', 'right'];
    }
    if (currentMode === 'horizontal') {
      return keepSideH === 'bottom' ? ['bottom', 'top'] : ['top', 'bottom'];
    }
    return getPieceBounds().map(function (_, i) { return String(i + 1); });
  }

  function drawPreviews() {
    if (!previewImg.naturalWidth) return;
    piecesRow.innerHTML = '';
    const iw = previewImg.naturalWidth;
    const ih = previewImg.naturalHeight;
    const THUMB_H = 68;
    const labels = getPieceLabels();

    getPieceBounds().forEach(function (piece, i) {
      const pw = Math.max(1, Math.round(iw * piece.w));
      const ph = Math.max(1, Math.round(ih * piece.h));
      const scale = THUMB_H / ph;
      const canvas = document.createElement('canvas');
      canvas.height = THUMB_H;
      canvas.width  = Math.max(1, Math.round(pw * scale));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(previewImg,
        piece.x * iw, piece.y * ih, pw, ph,
        0, 0, canvas.width, canvas.height
      );
      const wrap = document.createElement('div');
      wrap.className = 'piece-thumb';
      wrap.appendChild(canvas);
      const lbl = document.createElement('div');
      lbl.className = 'piece-thumb-label';
      lbl.textContent = labels[i];
      wrap.appendChild(lbl);
      piecesRow.appendChild(wrap);
    });
  }

  // ── Format / quality ─────────────────────────────────────────────────────
  fmtBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      fmtBtns.forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      outputFormat = btn.dataset.fmt;
      qualityGroup.hidden = (outputFormat === 'png');
      updateNameHint();
    });
  });
  qualityRange.addEventListener('input', function () {
    outputQuality = parseInt(this.value, 10);
    qualityDisplay.textContent = outputQuality + '%';
  });

  // ── Custom filename hint ─────────────────────────────────────────────────
  function updateNameHint() {
    if (!currentFiles.length) { nameHint.innerHTML = ''; return; }
    const file = currentFiles[currentFileIdx];
    const base = customName.value.trim() || file.name.replace(/\.[^.]+$/, '');
    const ext  = outputFormat === 'jpg' ? 'jpg' : outputFormat;
    const lbls = getPieceLabels();
    nameHint.innerHTML = '→ ' + lbls.slice(0, 3).map(function (l) {
      return '<code>' + escapeHtml(base + '.' + l + '.' + ext) + '</code>';
    }).join(' ') + (lbls.length > 3 ? ' …' : '');
  }

  customName.addEventListener('input', updateNameHint);

  function updatePieceCountHint() {
    const n = getPieceBounds().length;
    const fileN = currentFiles.length;
    if (!fileN) { pieceCountHint.textContent = ''; return; }
    if (fileN > 1) {
      pieceCountHint.textContent = fileN + ' images × ' + n + ' pieces = ' + (fileN * n) + ' files';
    } else {
      pieceCountHint.textContent = n + ' piece' + (n !== 1 ? 's' : '');
    }
  }

  // ── Folder picker + recent folders ──────────────────────────────────────
  const RECENT_KEY = 'splitter_recent_folders';

  function getRecentFolders() {
    try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); }
    catch (e) { return []; }
  }

  function addRecentFolder(path) {
    let list = getRecentFolders().filter(function (p) { return p !== path; });
    list.unshift(path);
    list = list.slice(0, 5);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  }

  function renderRecentPills() {
    const list = getRecentFolders();
    if (!list.length) { hidePanel(recentRow); return; }
    showPanel(recentRow);
    recentPills.innerHTML = '';
    list.forEach(function (path) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'recent-pill';
      pill.textContent = path.replace(/^\/Users\/[^/]+/, '~');
      pill.addEventListener('click', function () { outputPath.value = path; });
      recentPills.appendChild(pill);
    });
  }

  browseBtn.addEventListener('click', async function () {
    try {
      const res  = await fetch('/pick-folder');
      const data = await res.json();
      if (data.path) {
        outputPath.value = data.path;
        addRecentFolder(data.path);
        renderRecentPills();
      }
    } catch (err) {
      // silently ignore — user can still type the path
    }
  });

  // ── Reset ────────────────────────────────────────────────────────────────
  resetBtn.addEventListener('click', function () {
    currentFiles   = [];
    currentFileIdx = 0;
    currentMode    = 'vertical';
    keepSideV      = 'left';
    keepSideH      = 'top';
    gridColCuts    = [];
    gridRowCuts    = [];
    isCustomGrid   = false;
    outputFormat   = 'png';
    outputQuality  = 85;
    fileInput.value = '';
    previewImg.src  = '';
    previewImg.alt  = '';
    piecesRow.innerHTML = '';
    hidePanel(batchStrip);
    hidePanel(previewArea);
    hidePanel(modeSwitcher);
    hidePanel(controls);
    hidePanel(piecePreview);
    hidePanel(formatRow);
    hidePanel(customNameRow);
    hidePanel(outputPathRow);
    hidePanel(recentRow);
    hidePanel(actionRow);
    hideResult();
    showPanel(dropZone);
    vRadioPills.forEach(function (p, i) { p.classList.toggle('active', i === 0); });
    hRadioPills.forEach(function (p, i) { p.classList.toggle('active', i === 0); });
    fmtBtns.forEach(function (b) { b.classList.toggle('active', b.dataset.fmt === 'png'); });
    qualityGroup.hidden = true;
    qualityRange.value  = 85;
    qualityDisplay.textContent = '85%';
    customName.value    = '';
    nameHint.innerHTML  = '';
    pieceCountHint.textContent = '';
    modeBtns.forEach(function (b) { b.classList.toggle('active', b.dataset.mode === 'vertical'); });
    splitHandle.style.left = '50%';
    splitHandle.hidden = false;
    splitHandleH.hidden = true;
    gridLines.hidden    = true;
    presetBtns.forEach(function (b) {
      b.classList.toggle('active', b.dataset.cols === '2' && b.dataset.rows === '2');
    });
    cutRange.value = 50;
    cutDisplay.textContent = '50%';
  });

  // ── Split & Save ─────────────────────────────────────────────────────────
  splitBtn.addEventListener('click', async function () {
    if (!currentFiles.length) return;
    splitBtn.disabled = true;
    hideResult();

    const total = currentFiles.length;
    const allSaved = [];

    for (let i = 0; i < total; i++) {
      splitBtn.textContent = total > 1 ? ('Saving ' + (i + 1) + ' / ' + total + '…') : 'Saving…';
      const file     = currentFiles[i];
      const formData = new FormData();
      formData.append('image', file);
      formData.append('mode', currentMode);
      formData.append('cut_percent', cutRange.value);
      if (currentMode === 'grid') {
        formData.append('col_cuts', gridColCuts.join(','));
        formData.append('row_cuts', gridRowCuts.join(','));
      }
      const keepSide = currentMode === 'horizontal' ? keepSideH : keepSideV;
      formData.append('keep_side', keepSide);
      formData.append('output_path', outputPath.value.trim());
      formData.append('format', outputFormat);
      formData.append('quality', outputQuality);
      formData.append('custom_name', customName.value.trim());

      try {
        const res  = await fetch('/split', { method: 'POST', body: formData });
        const data = await res.json();
        if (!res.ok || data.error) {
          showResult(
            '<div class="result-title">Error on ' + escapeHtml(file.name) + '</div>' +
            '<div>' + escapeHtml(data.error || 'Unknown error') + '</div>', 'error'
          );
          splitBtn.disabled = false;
          splitBtn.textContent = 'Split & Save';
          return;
        }
        allSaved.push({ files: data.files, dir: data.output_dir });
        if (data.output_dir) { addRecentFolder(data.output_dir); renderRecentPills(); }
      } catch (err) {
        showResult('<div class="result-title">Network error</div><div>' +
          escapeHtml(err.message) + '</div>', 'error');
        splitBtn.disabled = false;
        splitBtn.textContent = 'Split & Save';
        return;
      }
    }

    const allFiles = allSaved.reduce(function (acc, s) { return acc.concat(s.files); }, []);
    const dir      = allSaved[0] && allSaved[0].dir;
    const tags     = allFiles.slice(0, 6).map(function (f) {
      return '<code>' + escapeHtml(f.split('/').pop()) + '</code>';
    }).join(' ') + (allFiles.length > 6 ? ' …' : '');
    const dirHint  = dir
      ? '<div style="margin-top:4px;font-size:0.78rem;color:#4b7a5a">→ ' + escapeHtml(dir) + '</div>'
      : '';
    showResult('<div class="result-title">Saved ' + allFiles.length + ' file' +
      (allFiles.length !== 1 ? 's' : '') + '</div>' +
      '<div class="result-files">' + tags + dirHint + '</div>', 'success');

    splitBtn.disabled = false;
    splitBtn.textContent = 'Split & Save';
  });

  // ── Browser download ─────────────────────────────────────────────────────
  downloadBtn.addEventListener('click', function () {
    if (!currentFiles.length || !previewImg.naturalWidth) return;
    const iw     = previewImg.naturalWidth;
    const ih     = previewImg.naturalHeight;
    const labels = getPieceLabels();
    const file   = currentFiles[currentFileIdx];
    const base   = customName.value.trim() || file.name.replace(/\.[^.]+$/, '');
    const ext    = outputFormat === 'jpg' ? 'jpg' : outputFormat;
    const mime   = outputFormat === 'jpg'  ? 'image/jpeg'
                 : outputFormat === 'webp' ? 'image/webp' : 'image/png';
    const q      = outputFormat !== 'png' ? outputQuality / 100 : undefined;

    getPieceBounds().forEach(function (piece, i) {
      const canvas = document.createElement('canvas');
      canvas.width  = Math.max(1, Math.round(iw * piece.w));
      canvas.height = Math.max(1, Math.round(ih * piece.h));
      canvas.getContext('2d').drawImage(previewImg,
        piece.x * iw, piece.y * ih, canvas.width, canvas.height,
        0, 0, canvas.width, canvas.height
      );
      setTimeout(function () {
        canvas.toBlob(function (blob) {
          const url = URL.createObjectURL(blob);
          const a   = document.createElement('a');
          a.href     = url;
          a.download = base + '.' + labels[i] + '.' + ext;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }, mime, q);
      }, i * 150);
    });
  });

})();
```

- [ ] **Step 2: Start the server and test all three modes**

```bash
pkill -f "python app.py" 2>/dev/null; sleep 1
cd "/Users/bahaam/Desktop/Bahaa-Coding/Image splitter"
source .venv/bin/activate
python app.py &
sleep 1
open http://127.0.0.1:8000
```

Manual checks:
1. Load an image → mode switcher appears top-right of preview
2. Click ⬌ → horizontal handle appears, slider still works
3. Click ⊞ → grid lines appear (2×2 default), piece numbers shown
4. Click a preset (3×2) → 3 cols × 2 rows rendered
5. "Custom" preset → click near top edge of preview → vertical line added
6. Live piece preview thumbnails update as you drag handles
7. PNG/JPG/WEBP format buttons → quality slider appears for JPG/WEBP
8. Custom filename input → hint updates live
9. 📁 button → native OS folder picker opens, fills the path input
10. Load 2 images → batch strip appears, clicking thumbnail switches preview
11. ⬇ Download → files download in browser

- [ ] **Step 3: Run backend tests**

```bash
pytest tests/test_split.py -v
```

Expected: 13 PASSED.

- [ ] **Step 4: Commit**

```bash
git add static/app.js
git commit -m "feat: complete JS rewrite — mode switcher, horizontal/grid split, canvas previews, format, batch, download, folder picker"
```

---

## Self-Review

**Spec coverage check:**

| Spec item | Task |
|---|---|
| Split mode switcher (frosted glass) | Task 2 HTML + Task 3 JS |
| Horizontal split mode | Task 1 backend + Task 3 JS |
| Grid splitter (presets + drag) | Task 1 backend + Task 2 HTML + Task 3 JS |
| Native OS folder picker | Task 1 `/pick-folder` + Task 3 JS |
| Recent output folders | Task 2 HTML/CSS + Task 3 JS |
| Live piece preview thumbnails | Task 2 HTML/CSS + Task 3 JS |
| Output format selector | Task 1 backend + Task 2 HTML/CSS + Task 3 JS |
| Custom output filename | Task 1 backend + Task 2 HTML/CSS + Task 3 JS |
| Batch mode | Task 2 HTML/CSS + Task 3 JS |
| Browser download | Task 2 HTML/CSS + Task 3 JS |

All 10 features covered. ✓

**Placeholder scan:** No TBDs. All code is complete. ✓

**Type consistency:**
- `split_image(image_bytes, mode, cut_percent, col_cuts, row_cuts)` → consistent across Task 1 and Task 3 FormData
- `gridColCuts` / `gridRowCuts` → consistent across `renderGridLines`, `getPieceBounds`, FormData send
- `keepSideV` / `keepSideH` → consistent across radio pills, `getPieceLabels`, FormData send
- `outputFormat` / `outputQuality` → consistent across format buttons, quality slider, FormData send, download handler
✓
