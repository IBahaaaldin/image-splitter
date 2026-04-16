# Desktop App Packaging — Image Splitter

## Goal

Package the existing Flask + pywebview Image Splitter into a fully standalone macOS `.app` bundle that opens in its own native window with no browser, no Python install, and no venv required.

## Architecture

**Entry point (`main.py`):** Starts Flask on a random free port in a background daemon thread. Polls `http://127.0.0.1:<port>` until the server responds, then opens a `pywebview` window. When the window closes, the process exits cleanly.

**Build script (`build.sh`):** One-command build. Creates a dedicated Python 3.12 venv at `.venv-build/`, installs all app dependencies plus `pywebview` and `pyinstaller`, then invokes PyInstaller with `ImageSplitter.spec` to produce `dist/Image Splitter.app`.

**PyInstaller spec (`ImageSplitter.spec`):** Configures the bundle — sets app name, includes `templates/`, `static/`, and `output/` as data files, targets macOS `.app` format (not single-file executable).

**`app.py`:** No changes. The `osascript` folder picker subprocess works fine inside a bundled app.

---

## File Changes

| File | Change |
|---|---|
| `main.py` | New — entry point: free port, Flask thread, pywebview window |
| `ImageSplitter.spec` | New — PyInstaller bundle config with data files |
| `build.sh` | New — creates `.venv-build/`, installs deps, runs PyInstaller |
| `requirements.txt` | Add `pywebview` |

---

## Feature Specifications

### main.py

```python
import os
import socket
import sys
import threading
import time
from pathlib import Path

import webview

# ── Resolve bundle/dev root and patch app module before importing it ─────────
if getattr(sys, 'frozen', False):
    _bundle_dir = Path(sys._MEIPASS)
    _output_dir = Path.home() / 'Pictures' / 'Image Splitter'
else:
    _bundle_dir = Path(__file__).resolve().parent
    _output_dir = _bundle_dir / 'output'

import app as _app_module          # import module object first
_app_module.BASE_DIR   = _bundle_dir
_app_module.OUTPUT_DIR = _output_dir
from app import app as flask_app   # same cached module — patch is in effect


def find_free_port() -> int:
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


def start_server(port: int) -> None:
    flask_app.run(host='127.0.0.1', port=port, debug=False, use_reloader=False)


def wait_for_server(port: int, timeout: float = 10.0) -> None:
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with socket.create_connection(('127.0.0.1', port), timeout=0.2):
                return
        except OSError:
            time.sleep(0.1)
    raise RuntimeError(f'Server did not start on port {port}')


if __name__ == '__main__':
    port = find_free_port()
    t = threading.Thread(target=start_server, args=(port,), daemon=True)
    t.start()
    wait_for_server(port)
    webview.create_window(
        'Image Splitter',
        f'http://127.0.0.1:{port}',
        width=960, height=700,
        min_size=(640, 480),
        resizable=True,
    )
    webview.start()
```

### ImageSplitter.spec

PyInstaller spec that:
- Sets `name = 'Image Splitter'`
- Includes `datas`: `templates/ → templates`, `static/ → static`, `output/ → output`
- `windowed=True` (no terminal window)
- `console=False`
- `target_arch='universal2'` (runs natively on both Apple Silicon and Intel)
- Includes hidden imports: `flask`, `PIL`, `werkzeug`

### build.sh

```bash
#!/usr/bin/env bash
set -e

PYTHON="python3.12"
VENV=".venv-build"

# Create build venv if needed
if [ ! -d "$VENV" ]; then
  $PYTHON -m venv "$VENV"
fi

source "$VENV/bin/activate"
pip install --upgrade pip
pip install flask pillow werkzeug pywebview pyinstaller

pyinstaller ImageSplitter.spec --noconfirm

echo "Done → dist/Image Splitter.app"
```

---

## Data File Handling

Inside a PyInstaller bundle, `sys._MEIPASS` points to the directory where bundled data files are extracted. `app.py` computes `BASE_DIR` from `__file__`, which won't resolve correctly when frozen.

`main.py` patches `app.BASE_DIR` and `app.OUTPUT_DIR` **after** importing the module object but **before** the Flask app uses them. This requires no changes to `app.py`.

When frozen, output files default to `~/Pictures/Image Splitter/` (created on first save) rather than inside the read-only `.app` bundle.

Flask finds `templates/` and `static/` via the patched `BASE_DIR` which points to `sys._MEIPASS`.

---

## Build Output

```
dist/
  Image Splitter.app/
    Contents/
      MacOS/
        Image Splitter    ← the executable
      Resources/
        templates/
        static/
        output/
```

Drag `dist/Image Splitter.app` to `/Applications` to install.

---

## Prerequisites

- `python3.12` available via Homebrew (`brew install python@3.12`)
- macOS 12+ (for WKWebView)
