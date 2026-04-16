# Image Splitter UI/UX Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild Image Splitter as a Flask app with a clean minimal UI, drag-and-drop upload, live split-line preview, and a developer card.

**Architecture:** Flask serves a single Jinja2 template with separate CSS/JS static files. `POST /split` returns JSON so the frontend can update the result banner without a full page reload. The image split logic from the original `image_splitter.py` is preserved verbatim inside `app.py`.

**Tech Stack:** Python 3, Flask, Pillow, vanilla HTML/CSS/JS (no frontend framework)

---

## File Map

| File | Action | Responsibility |
|---|---|---|
| `app.py` | Create | Flask routes + image split logic |
| `requirements.txt` | Modify | Add flask |
| `templates/index.html` | Create | Full page Jinja2 template |
| `static/style.css` | Create | All styles (minimal, clean) |
| `static/app.js` | Create | Drag-drop, preview, split-line, fetch submit |
| `.gitignore` | Create | Exclude output/, .venv/, __pycache__/ |
| `image_splitter.py` | Delete | Replaced by app.py |
| `tests/test_split.py` | Create | Unit tests for split logic |

---

## Task 1: Project scaffold — requirements, .gitignore, folder structure

**Files:**
- Modify: `requirements.txt`
- Create: `.gitignore`
- Create: `templates/` (empty dir with `.gitkeep`)
- Create: `static/` (empty dir with `.gitkeep`)
- Create: `tests/__init__.py`

- [ ] **Step 1: Update requirements.txt**

Replace entire file contents with:

```
flask
pillow
```

- [ ] **Step 2: Install new dependencies**

```bash
cd "image-splitter"
source .venv/bin/activate
pip install flask pillow
```

Expected: Flask installs alongside the existing Pillow.

- [ ] **Step 3: Create .gitignore**

Create `.gitignore` with:

```
output/
.venv/
__pycache__/
*.pyc
*.pyo
.DS_Store
.superpowers/
```

- [ ] **Step 4: Create folder structure**

```bash
mkdir -p templates static tests
touch tests/__init__.py
```

- [ ] **Step 5: Commit**

```bash
git add requirements.txt .gitignore tests/
git commit -m "chore: scaffold Flask project structure"
```

---

## Task 2: Flask app — routes and split logic

**Files:**
- Create: `app.py`
- Create: `tests/test_split.py`

- [ ] **Step 1: Write failing tests for split logic**

Create `tests/test_split.py`:

```python
import io
import pytest
from PIL import Image
from app import split_image


def make_image(width=200, height=100, color=(255, 0, 0)):
    img = Image.new("RGB", (width, height), color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_split_left_default():
    data = make_image(200, 100)
    left, right = split_image(data, cut_percent=50)
    assert left.size == (100, 100)
    assert right.size == (100, 100)


def test_split_custom_percent():
    data = make_image(200, 100)
    left, right = split_image(data, cut_percent=25)
    assert left.size == (50, 100)
    assert right.size == (150, 100)


def test_split_clamps_min():
    data = make_image(200, 100)
    left, right = split_image(data, cut_percent=5)   # below 10, should clamp to 10
    assert left.size[0] >= 1
    assert right.size[0] >= 1
    assert left.size[0] + right.size[0] == 200


def test_split_clamps_max():
    data = make_image(200, 100)
    left, right = split_image(data, cut_percent=95)  # above 90, should clamp to 90
    assert left.size[0] + right.size[0] == 200
```

- [ ] **Step 2: Run tests — verify they fail**

```bash
cd "image-splitter"
source .venv/bin/activate
pytest tests/test_split.py -v
```

Expected: `ImportError: cannot import name 'split_image' from 'app'`

- [ ] **Step 3: Create app.py**

```python
import io
import json
from pathlib import Path

from flask import Flask, jsonify, render_template, request
from PIL import Image

app = Flask(__name__)

BASE_DIR = Path(__file__).resolve().parent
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
    stem = Path(file.filename).stem
    suffix = Path(file.filename).suffix or ".png"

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
```

- [ ] **Step 4: Run tests — verify they pass**

```bash
pytest tests/test_split.py -v
```

Expected:
```
test_split_left_default PASSED
test_split_custom_percent PASSED
test_split_clamps_min PASSED
test_split_clamps_max PASSED
4 passed
```

- [ ] **Step 5: Verify Flask server starts**

```bash
python app.py
```

Expected: `* Running on http://127.0.0.1:8000` (will 500 on `/` until template exists — that's fine)

Stop with Ctrl+C.

- [ ] **Step 6: Commit**

```bash
git add app.py tests/test_split.py
git commit -m "feat: Flask app with split logic and unit tests"
```

---

## Task 3: HTML template — full page structure

**Files:**
- Create: `templates/index.html`

- [ ] **Step 1: Create templates/index.html**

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
      <p>Upload any photo, drag the split line to the exact position you want, and save both halves instantly to your local output folder.</p>
    </div>

    <div class="card" id="mainCard">

      <!-- Drop zone -->
      <div class="drop-zone" id="dropZone" role="button" tabindex="0" aria-label="Upload image">
        <input type="file" id="fileInput" accept="image/*" hidden>
        <div class="drop-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="16 16 12 12 8 16"/>
            <line x1="12" y1="12" x2="12" y2="21"/>
            <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"/>
          </svg>
        </div>
        <div class="drop-title">Drop your image here</div>
        <div class="drop-sub">or click to browse files</div>
        <div class="drop-formats">PNG · JPG · WEBP · BMP · TIFF</div>
      </div>

      <!-- Preview area (hidden until file selected) -->
      <div class="preview-area" id="previewArea" hidden>
        <div class="preview-wrap" id="previewWrap">
          <img id="previewImg" alt="Preview" draggable="false">
          <div class="split-handle" id="splitHandle" role="slider" aria-label="Split position" aria-valuemin="10" aria-valuemax="90" aria-valuenow="50" tabindex="0">
            <div class="split-pill" id="splitPill">50%</div>
          </div>
        </div>
      </div>

      <!-- Controls (hidden until file selected) -->
      <div class="controls" id="controls" hidden>
        <div class="ctrl-group">
          <div class="ctrl-label">Cut position <span id="cutDisplay">50%</span></div>
          <input type="range" id="cutRange" min="10" max="90" value="50" aria-label="Cut position">
        </div>
        <div class="ctrl-group">
          <div class="ctrl-label">Name first half</div>
          <div class="radio-row" role="group" aria-label="First half name">
            <button class="radio-pill active" data-value="left" type="button">Left first</button>
            <button class="radio-pill" data-value="right" type="button">Right first</button>
          </div>
        </div>
      </div>

      <!-- Result banner (hidden until split completes) -->
      <div class="result-banner" id="resultBanner" hidden role="alert"></div>

      <!-- Action row (hidden until file selected) -->
      <div class="action-row" id="actionRow" hidden>
        <button class="btn-primary" id="splitBtn" type="button">Split &amp; Save</button>
        <button class="btn-secondary" id="resetBtn" type="button">Reset</button>
        <span class="output-hint">Saved to ./output/</span>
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

- [ ] **Step 2: Verify Flask can find the template**

```bash
python app.py &
curl -s http://127.0.0.1:8000 | grep "Image Splitter"
kill %1
```

Expected output: `<title>Image Splitter</title>`

- [ ] **Step 3: Commit**

```bash
git add templates/index.html
git commit -m "feat: add HTML template structure"
```

---

## Task 4: CSS — clean minimal styles

**Files:**
- Create: `static/style.css`

- [ ] **Step 1: Create static/style.css**

```css
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

body {
  font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  background: #f5f5f5;
  color: #111;
  min-height: 100vh;
  padding: 40px 16px 60px;
}

/* ── NAV ── */
nav {
  max-width: 760px;
  margin: 0 auto 36px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}
.nav-logo { display: flex; align-items: center; gap: 10px; }
.nav-icon {
  width: 32px; height: 32px;
  background: #111;
  border-radius: 8px;
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0;
}
.nav-icon svg { width: 18px; height: 18px; }
.nav-title { font-weight: 700; font-size: 1rem; letter-spacing: -0.02em; }
.nav-links { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; }
.nav-links a {
  font-size: 0.83rem; color: #666; text-decoration: none;
  display: flex; align-items: center; gap: 5px;
  transition: color 0.15s;
}
.nav-links a:hover { color: #111; }
.nav-links svg { width: 15px; height: 15px; }

/* ── HERO ── */
main { max-width: 760px; margin: 0 auto; }
.hero { margin-bottom: 24px; }
.hero h1 {
  font-size: clamp(1.8rem, 4vw, 2.8rem);
  font-weight: 800;
  letter-spacing: -0.04em;
  line-height: 1.1;
  margin-bottom: 10px;
}
.hero h1 span { color: #888; }
.hero p { font-size: 0.95rem; color: #666; line-height: 1.6; max-width: 52ch; }

/* ── CARD ── */
.card {
  background: #fff;
  border: 1px solid #e5e5e5;
  border-radius: 16px;
  overflow: hidden;
  margin-bottom: 16px;
}

/* ── DROP ZONE ── */
.drop-zone {
  border: 2px dashed #d4d4d4;
  border-radius: 10px;
  padding: 48px 24px;
  text-align: center;
  background: #fafafa;
  margin: 20px;
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s;
  outline: none;
}
.drop-zone:hover,
.drop-zone:focus,
.drop-zone.drag-over { border-color: #111; background: #f5f5f5; }
.drop-icon {
  width: 44px; height: 44px;
  background: #f0f0f0;
  border-radius: 10px;
  margin: 0 auto 14px;
  display: flex; align-items: center; justify-content: center;
}
.drop-icon svg { width: 22px; height: 22px; color: #666; }
.drop-title { font-weight: 600; font-size: 0.95rem; margin-bottom: 4px; }
.drop-sub { font-size: 0.82rem; color: #999; margin-bottom: 10px; }
.drop-formats {
  display: inline-block;
  padding: 3px 12px;
  background: #f0f0f0;
  border-radius: 999px;
  font-size: 0.75rem;
  color: #777;
  letter-spacing: 0.03em;
}

/* ── PREVIEW ── */
.preview-area { margin: 20px; border-radius: 10px; overflow: hidden; border: 1px solid #e5e5e5; }
.preview-wrap { position: relative; width: 100%; user-select: none; line-height: 0; }
.preview-wrap img { width: 100%; max-height: 380px; object-fit: contain; display: block; background: #f0f0f0; }
.split-handle {
  position: absolute;
  top: 0; bottom: 0;
  left: 50%;
  width: 3px;
  background: #111;
  transform: translateX(-50%);
  cursor: ew-resize;
  display: flex; align-items: center; justify-content: center;
  outline: none;
}
.split-handle::before,
.split-handle::after {
  content: '';
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  width: 22px; height: 22px;
  background: #111;
  border-radius: 50%;
  border: 3px solid #fff;
}
.split-handle::before { top: calc(50% - 28px); }
.split-handle::after  { top: calc(50% + 6px); }
.split-pill {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  background: #111;
  color: #fff;
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 0.72rem;
  font-weight: 700;
  white-space: nowrap;
  pointer-events: none;
}

/* ── CONTROLS ── */
.controls {
  padding: 16px 20px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  border-top: 1px solid #f0f0f0;
}
.ctrl-label {
  font-size: 0.8rem; font-weight: 600;
  margin-bottom: 8px;
  display: flex; justify-content: space-between; align-items: center;
}
.ctrl-label span { font-weight: 400; color: #888; }
input[type=range] {
  width: 100%; height: 4px;
  accent-color: #111;
  cursor: pointer;
}
.radio-row { display: flex; gap: 8px; }
.radio-pill {
  flex: 1;
  border: 1.5px solid #e5e5e5;
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 0.82rem; font-weight: 500;
  color: #555; background: transparent;
  cursor: pointer; text-align: center;
  transition: all 0.15s;
  font-family: inherit;
}
.radio-pill.active,
.radio-pill:hover { border-color: #111; }
.radio-pill.active { background: #111; color: #fff; }

/* ── RESULT BANNER ── */
.result-banner {
  margin: 0 20px 4px;
  border-radius: 10px;
  padding: 14px 16px;
  font-size: 0.88rem;
}
.result-banner.success {
  background: #f0fdf4; border: 1px solid #bbf7d0; color: #166534;
}
.result-banner.error {
  background: #fef2f2; border: 1px solid #fecaca; color: #991b1b;
}
.result-banner .result-title { font-weight: 700; margin-bottom: 4px; }
.result-banner .result-files { font-size: 0.8rem; color: #555; }
.result-banner .result-files code {
  font-family: ui-monospace, monospace;
  background: #f0f0f0;
  padding: 1px 5px;
  border-radius: 4px;
  margin-right: 6px;
}

/* ── ACTION ROW ── */
.action-row {
  padding: 16px 20px;
  border-top: 1px solid #f0f0f0;
  display: flex; gap: 10px; align-items: center; flex-wrap: wrap;
}
.btn-primary {
  background: #111; color: #fff; border: none;
  border-radius: 8px; padding: 11px 22px;
  font-size: 0.9rem; font-weight: 700;
  cursor: pointer; letter-spacing: -0.01em;
  font-family: inherit;
  transition: opacity 0.15s;
}
.btn-primary:hover { opacity: 0.85; }
.btn-primary:disabled { opacity: 0.4; cursor: not-allowed; }
.btn-secondary {
  background: transparent; color: #666;
  border: 1.5px solid #e5e5e5; border-radius: 8px;
  padding: 10px 18px; font-size: 0.88rem; font-weight: 500;
  cursor: pointer; font-family: inherit;
  transition: border-color 0.15s, color 0.15s;
}
.btn-secondary:hover { border-color: #111; color: #111; }
.output-hint { font-size: 0.78rem; color: #aaa; margin-left: 4px; }

/* ── DEVELOPER CARD ── */
.dev-card {
  background: #fff;
  border: 1px solid #e5e5e5;
  border-radius: 16px;
  padding: 20px;
  display: flex; align-items: center; gap: 16px;
  flex-wrap: wrap;
}
.dev-avatar {
  width: 52px; height: 52px;
  border-radius: 50%;
  background: #111;
  flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  font-size: 1.3rem; font-weight: 800; color: #fff;
}
.dev-info { flex: 1; min-width: 180px; }
.dev-name { font-weight: 700; font-size: 0.95rem; margin-bottom: 2px; }
.dev-role { font-size: 0.8rem; color: #888; margin-bottom: 10px; }
.dev-links { display: flex; gap: 8px; flex-wrap: wrap; }
.dev-link {
  display: inline-flex; align-items: center; gap: 5px;
  font-size: 0.78rem; font-weight: 500;
  padding: 4px 10px;
  border: 1px solid #e5e5e5; border-radius: 6px;
  color: #444; text-decoration: none;
  transition: border-color 0.15s, color 0.15s;
}
.dev-link:hover { border-color: #111; color: #111; }
.dev-link svg { width: 13px; height: 13px; }
.dev-badge { font-size: 0.72rem; color: #aaa; text-align: right; flex-shrink: 0; line-height: 1.7; }
.dev-badge strong { display: block; color: #888; font-size: 0.78rem; }

/* ── RESPONSIVE ── */
@media (max-width: 600px) {
  .controls { grid-template-columns: 1fr; }
  .dev-badge { text-align: left; }
  nav { gap: 8px; }
}
```

- [ ] **Step 2: Verify visually**

Start server with `python app.py`, open `http://127.0.0.1:8000`, confirm:
- White card on gray background
- Nav with logo and links
- Drop zone with dashed border
- Developer card at bottom

Stop server.

- [ ] **Step 3: Commit**

```bash
git add static/style.css
git commit -m "feat: add clean minimal CSS styles"
```

---

## Task 5: JavaScript — drag-and-drop, preview, split-line, fetch submit

**Files:**
- Create: `static/app.js`

- [ ] **Step 1: Create static/app.js**

```js
(function () {
  'use strict';

  // ── Element references ──────────────────────────────────────────────────
  const dropZone    = document.getElementById('dropZone');
  const fileInput   = document.getElementById('fileInput');
  const previewArea = document.getElementById('previewArea');
  const previewWrap = document.getElementById('previewWrap');
  const previewImg  = document.getElementById('previewImg');
  const splitHandle = document.getElementById('splitHandle');
  const splitPill   = document.getElementById('splitPill');
  const controls    = document.getElementById('controls');
  const cutRange    = document.getElementById('cutRange');
  const cutDisplay  = document.getElementById('cutDisplay');
  const resultBanner = document.getElementById('resultBanner');
  const actionRow   = document.getElementById('actionRow');
  const splitBtn    = document.getElementById('splitBtn');
  const resetBtn    = document.getElementById('resetBtn');
  const radioPills  = document.querySelectorAll('.radio-pill');

  let currentFile = null;
  let keepSide = 'left';
  let isDraggingHandle = false;

  // ── Helpers ──────────────────────────────────────────────────────────────
  function showPanel(el) { el.hidden = false; }
  function hidePanel(el) { el.hidden = true; }

  function setPercent(pct) {
    pct = Math.max(10, Math.min(90, Math.round(pct)));
    cutRange.value = pct;
    cutDisplay.textContent = pct + '%';
    splitPill.textContent = pct + '%';
    splitHandle.style.left = pct + '%';
    splitHandle.setAttribute('aria-valuenow', pct);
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

  // ── File selection ────────────────────────────────────────────────────────
  function loadFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    currentFile = file;
    const url = URL.createObjectURL(file);
    previewImg.onload = function () { URL.revokeObjectURL(url); };
    previewImg.src = url;
    hidePanel(dropZone);
    showPanel(previewArea);
    showPanel(controls);
    showPanel(actionRow);
    hideResult();
    setPercent(50);
  }

  // Drop zone — click
  dropZone.addEventListener('click', function () { fileInput.click(); });
  dropZone.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
  });
  fileInput.addEventListener('change', function () {
    if (fileInput.files[0]) loadFile(fileInput.files[0]);
  });

  // Drop zone — drag-and-drop
  dropZone.addEventListener('dragover', function (e) {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });
  dropZone.addEventListener('dragleave', function () {
    dropZone.classList.remove('drag-over');
  });
  dropZone.addEventListener('drop', function (e) {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file) loadFile(file);
  });

  // ── Split-line drag (mouse + touch) ───────────────────────────────────────
  function handlePosFromEvent(e) {
    const rect = previewWrap.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    return pct;
  }

  splitHandle.addEventListener('mousedown', function (e) {
    e.preventDefault();
    isDraggingHandle = true;
  });
  splitHandle.addEventListener('touchstart', function (e) {
    isDraggingHandle = true;
  }, { passive: true });

  document.addEventListener('mousemove', function (e) {
    if (!isDraggingHandle) return;
    setPercent(handlePosFromEvent(e));
  });
  document.addEventListener('touchmove', function (e) {
    if (!isDraggingHandle) return;
    setPercent(handlePosFromEvent(e));
  }, { passive: true });

  document.addEventListener('mouseup',  function () { isDraggingHandle = false; });
  document.addEventListener('touchend', function () { isDraggingHandle = false; });

  // Keyboard control for split handle
  splitHandle.addEventListener('keydown', function (e) {
    const cur = parseInt(cutRange.value, 10);
    if (e.key === 'ArrowLeft')  { e.preventDefault(); setPercent(cur - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); setPercent(cur + 1); }
  });

  // Range slider syncs with handle
  cutRange.addEventListener('input', function () {
    setPercent(parseInt(this.value, 10));
  });

  // ── Radio pills ────────────────────────────────────────────────────────────
  radioPills.forEach(function (pill) {
    pill.addEventListener('click', function () {
      radioPills.forEach(function (p) { p.classList.remove('active'); });
      pill.classList.add('active');
      keepSide = pill.dataset.value;
    });
  });

  // ── Reset ──────────────────────────────────────────────────────────────────
  resetBtn.addEventListener('click', function () {
    currentFile = null;
    fileInput.value = '';
    previewImg.src = '';
    hidePanel(previewArea);
    hidePanel(controls);
    hidePanel(actionRow);
    hideResult();
    showPanel(dropZone);
    radioPills.forEach(function (p, i) {
      p.classList.toggle('active', i === 0);
    });
    keepSide = 'left';
  });

  // ── Split & Save ───────────────────────────────────────────────────────────
  splitBtn.addEventListener('click', async function () {
    if (!currentFile) return;

    splitBtn.disabled = true;
    splitBtn.textContent = 'Saving…';
    hideResult();

    const formData = new FormData();
    formData.append('image', currentFile);
    formData.append('cut_percent', cutRange.value);
    formData.append('keep_side', keepSide);

    try {
      const res = await fetch('/split', { method: 'POST', body: formData });
      const data = await res.json();

      if (!res.ok || data.error) {
        showResult(
          '<div class="result-title">Something went wrong</div><div>' +
          escapeHtml(data.error || 'Unknown error') + '</div>',
          'error'
        );
      } else {
        const fileTags = data.files
          .map(function (f) { return '<code>' + escapeHtml(f) + '</code>'; })
          .join(' ');
        showResult(
          '<div class="result-title">Saved successfully</div>' +
          '<div class="result-files">' + fileTags + '</div>',
          'success'
        );
      }
    } catch (err) {
      showResult(
        '<div class="result-title">Network error</div>' +
        '<div>' + escapeHtml(err.message) + '</div>',
        'error'
      );
    } finally {
      splitBtn.disabled = false;
      splitBtn.textContent = 'Split & Save';
    }
  });

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

})();
```

- [ ] **Step 2: Verify manually**

Start server with `python app.py`, open `http://127.0.0.1:8000`, and test:

1. Drag an image onto the drop zone → preview appears with split handle at 50%
2. Drag the handle left/right → pill and slider update in sync
3. Move the range slider → handle repositions in sync
4. Click "Split & Save" → green success banner shows two filenames
5. Check `output/` folder — two files exist
6. Click Reset → drop zone reappears, preview clears

Stop server.

- [ ] **Step 3: Commit**

```bash
git add static/app.js
git commit -m "feat: drag-drop upload, live split preview, fetch submit"
```

---

## Task 6: Remove old file and final cleanup

**Files:**
- Delete: `image_splitter.py`
- Delete: `__pycache__/` (already gitignored)

- [ ] **Step 1: Delete image_splitter.py**

```bash
rm image_splitter.py
```

- [ ] **Step 2: Run tests one final time**

```bash
source .venv/bin/activate
pytest tests/ -v
```

Expected: 4 passed, 0 failed.

- [ ] **Step 3: Start the new server and do a final end-to-end check**

```bash
python app.py
```

Open `http://127.0.0.1:8000`. Confirm:
- Nav, hero, drop zone, developer card all visible
- Full upload → split → success flow works
- Reset works

Stop server.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore: remove legacy image_splitter.py, project complete"
```

---

## Self-Review Checklist

- [x] Task 1 covers `requirements.txt`, `.gitignore`, folder scaffold
- [x] Task 2 covers `app.py` with `split_image()` + Flask routes + unit tests
- [x] Task 3 covers `templates/index.html` with all elements from the spec
- [x] Task 4 covers `static/style.css` with all design tokens from the spec
- [x] Task 5 covers `static/app.js` with drag-drop, split handle, fetch submit, reset
- [x] Task 6 removes `image_splitter.py` and does final verification
- [x] `split_image()` function name consistent across Task 2 (definition) and tests
- [x] Element IDs in HTML (Task 3) match `document.getElementById` calls in JS (Task 5)
- [x] CSS classes in Task 4 (`.result-banner.success`, `.result-banner.error`) match JS usage in Task 5
- [x] `setPercent()` and `showResult()` used consistently throughout Task 5
- [x] Developer card links match Bahaa's actual URLs from spec
