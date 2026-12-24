# Image Splitter

![A photo of a lamp being cut into four pieces](preview.webp)

A fast, modern tool for splitting images — available as a **web app** and a **native macOS desktop app**.

Split any photo vertically, horizontally, or into a custom grid. Preview every piece live, pick your output format, and save or download instantly.

Built by [Bahaa Mohammed](https://ibahaaaldin.github.io/) · Full-Stack Developer · Dubai, UAE

---

## Features

### Split Modes
- **Vertical** — split left / right with a draggable handle
- **Horizontal** — split top / bottom with a draggable handle
- **Grid** — split into a grid using quick presets (2×2, 3×2, 3×3, 4×2, 4×3) or a fully custom layout. Each grid line is draggable; in Custom mode click any edge of the image to add a line, double-click to remove it.

### Live Piece Preview
Thumbnails of every resulting piece update in real time as you drag handles — rendered client-side with the Canvas API, no server round-trip.

### Output Options
- **Format:** PNG · JPG · WEBP
- **Quality slider** for JPG and WEBP (10–100%)
- **Custom filename** — set your own base name; a live hint previews the exact output filenames before you save

### Save & Download
- **Split & Save** — saves pieces to a folder on disk; pick the destination with the native macOS folder picker (📁 button)
- **⬇ Download** — downloads pieces directly to your Downloads folder using the Canvas API, no server call needed

### Batch Mode
Load multiple images at once — a scrollable thumbnail strip appears at the top. All settings (mode, cut position, format, filename, output path) apply to every image. "Split & Save" processes all files in sequence with a live progress counter.

### Recent Folders
The last 5 output folders are saved in `localStorage` and shown as clickable pills below the path input for quick re-use.

---

## Running the Web App

**Requirements:** Python 3.9+

```bash
git clone https://github.com/IBahaaaldin/image-splitter.git
cd image-splitter

python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate

pip install -r requirements.txt
python app.py
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser.

---

## macOS Desktop App

The app can also run as a standalone native window (no browser tab) using pywebview.

### Run from source

```bash
source .venv/bin/activate
python main.py
```

### Build a distributable `.app`

> **Requires:** Python 3.12 — install via Homebrew: `brew install python@3.12`

```bash
bash build.sh
```

Output: `dist/Image Splitter.app`

Drag it to `/Applications` or your Desktop to install. Double-click to launch.

> **Sharing with others:** The app is ad-hoc signed (not notarized). Recipients need to right-click → **Open** on first launch to bypass macOS Gatekeeper.
>
> **Architecture:** Built for Apple Silicon (arm64). Intel Mac support requires rebuilding with a universal Python from [python.org](https://www.python.org/downloads/macos/).

---

## Project Structure

```
image-splitter/
├── app.py               # Flask backend — split_image(), /split, /pick-folder
├── main.py              # Desktop entry point — Flask thread + pywebview window
├── build.sh             # One-command build script → dist/Image Splitter.app
├── ImageSplitter.spec   # PyInstaller bundle configuration
├── AppIcon.icns         # macOS app icon
├── requirements.txt
├── templates/
│   └── index.html       # Single-page UI
├── static/
│   ├── app.js           # All frontend logic (mode switcher, canvas, batch, download)
│   └── style.css        # Styles (frosted glass, grid lines, piece preview strip)
├── tests/
│   ├── test_split.py    # Backend split logic — 12 tests
│   └── test_main.py     # Desktop entry point — 4 tests
└── output/              # Default save location (web mode)
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Python 3 · Flask · Pillow · Werkzeug |
| Frontend | Vanilla JS · Canvas API · CSS `backdrop-filter` |
| Desktop | pywebview (WKWebView) · PyInstaller |
| Tests | pytest |

---

## Running Tests

```bash
source .venv/bin/activate
pytest tests/ -v
```

---

## Output Filenames

Files are named using the original filename (or your custom name) plus a label:

| Mode | Example output |
|---|---|
| Vertical | `photo.left.jpg` · `photo.right.jpg` |
| Horizontal | `photo.top.jpg` · `photo.bottom.jpg` |
| Grid (2×2) | `photo.1.jpg` · `photo.2.jpg` · `photo.3.jpg` · `photo.4.jpg` |

The output suffix always matches the chosen format (`.png`, `.jpg`, or `.webp`) regardless of the original file extension.

---

## License

MIT
