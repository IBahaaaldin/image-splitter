# Desktop App Packaging — Image Splitter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Package the Image Splitter Flask app as a fully standalone macOS `.app` that opens in its own native WKWebView window with no browser and no Python install required.

**Architecture:** `main.py` picks a free port, starts Flask in a daemon thread, waits for the server to respond, then opens a `pywebview` window. `ImageSplitter.spec` tells PyInstaller how to bundle everything. `build.sh` automates the whole build using a dedicated Python 3.12 venv (`.venv-build/`).

**Tech Stack:** Python 3.12 · Flask · Pillow · pywebview · PyInstaller · macOS WKWebView

---

## File Map

| File | Change |
|---|---|
| `main.py` | Create — entry point: port picker, BASE_DIR patch, Flask thread, server wait, pywebview window |
| `ImageSplitter.spec` | Create — PyInstaller bundle config with datas and hidden imports |
| `build.sh` | Create — build automation: `.venv-build/` + pip + pyinstaller |
| `requirements.txt` | Add `pywebview` |
| `tests/test_main.py` | Create — unit tests for `find_free_port` and `wait_for_server` |

---

### Task 1: main.py — entry point + tests

**Files:**
- Create: `main.py`
- Create: `tests/test_main.py`
- Modify: `requirements.txt`

- [ ] **Step 1: Install pywebview into the dev venv**

```bash
cd "/Users/bahaam/Desktop/Bahaa-Coding/Image splitter"
source .venv/bin/activate
pip install pywebview
```

Expected: `Successfully installed pywebview-...` (or already satisfied).

- [ ] **Step 2: Write the failing tests**

Create `tests/test_main.py`:

```python
import socket
import threading
import time

import pytest


def test_find_free_port_returns_int():
    from main import find_free_port
    port = find_free_port()
    assert isinstance(port, int)
    assert 1024 <= port <= 65535


def test_find_free_port_is_bindable():
    from main import find_free_port
    port = find_free_port()
    # The port should not be in use right after find_free_port releases it
    with socket.socket() as s:
        s.bind(('127.0.0.1', port))   # raises if occupied


def test_wait_for_server_success():
    from main import find_free_port, wait_for_server
    port = find_free_port()
    srv = socket.socket()
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind(('127.0.0.1', port))
    srv.listen(1)
    try:
        wait_for_server(port, timeout=2.0)   # must not raise
    finally:
        srv.close()


def test_wait_for_server_timeout():
    from main import find_free_port, wait_for_server
    port = find_free_port()
    # No server on this port — must raise within timeout
    with pytest.raises(RuntimeError, match='did not start'):
        wait_for_server(port, timeout=0.4)
```

- [ ] **Step 3: Run tests — expect ImportError (main.py doesn't exist yet)**

```bash
cd "/Users/bahaam/Desktop/Bahaa-Coding/Image splitter"
source .venv/bin/activate
pytest tests/test_main.py -v
```

Expected: `ERROR` — `ModuleNotFoundError: No module named 'main'`

- [ ] **Step 4: Write main.py**

Create `main.py`:

```python
import socket
import sys
import threading
import time
from pathlib import Path

# ── Patch app module before Flask app object is used ─────────────────────────
# When frozen by PyInstaller, __file__ inside app.py resolves to sys._MEIPASS,
# so BASE_DIR is already correct. We only need to redirect OUTPUT_DIR to a
# writable location outside the read-only .app bundle.
import app as _app_module
if getattr(sys, 'frozen', False):
    _app_module.OUTPUT_DIR = Path.home() / 'Pictures' / 'Image Splitter'

from app import app as flask_app  # same cached module — patch is in effect


def find_free_port() -> int:
    """Bind to port 0 to get a free OS-assigned port, then release it."""
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


def start_server(port: int) -> None:
    flask_app.run(host='127.0.0.1', port=port, debug=False, use_reloader=False)


def wait_for_server(port: int, timeout: float = 10.0) -> None:
    """Poll until Flask accepts connections or timeout expires."""
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with socket.create_connection(('127.0.0.1', port), timeout=0.2):
                return
        except OSError:
            time.sleep(0.1)
    raise RuntimeError(f'Server did not start on port {port}')


if __name__ == '__main__':
    import webview

    port = find_free_port()
    t = threading.Thread(target=start_server, args=(port,), daemon=True)
    t.start()
    wait_for_server(port)
    webview.create_window(
        'Image Splitter',
        f'http://127.0.0.1:{port}',
        width=960,
        height=700,
        min_size=(640, 480),
        resizable=True,
    )
    webview.start()
```

- [ ] **Step 5: Run tests — expect all pass**

```bash
cd "/Users/bahaam/Desktop/Bahaa-Coding/Image splitter"
source .venv/bin/activate
pytest tests/test_main.py -v
```

Expected: `4 passed`

- [ ] **Step 6: Smoke-test the app runs in dev mode**

```bash
cd "/Users/bahaam/Desktop/Bahaa-Coding/Image splitter"
source .venv/bin/activate
python main.py
```

Expected: A native window titled "Image Splitter" opens showing the app. Close it to exit.

- [ ] **Step 7: Add pywebview to requirements.txt**

Edit `requirements.txt` to:

```
flask
pillow
pywebview
pytest
```

- [ ] **Step 8: Run existing backend tests to confirm no regressions**

```bash
cd "/Users/bahaam/Desktop/Bahaa-Coding/Image splitter"
source .venv/bin/activate
pytest tests/test_split.py tests/test_main.py -v
```

Expected: all 16 tests pass.

- [ ] **Step 9: Commit**

```bash
cd "/Users/bahaam/Desktop/Bahaa-Coding/Image splitter"
git add main.py tests/test_main.py requirements.txt
git commit -m "feat: add main.py entry point for pywebview desktop window"
```

---

### Task 2: PyInstaller spec + build script

**Files:**
- Create: `ImageSplitter.spec`
- Create: `build.sh`

- [ ] **Step 1: Verify python3.12 is available**

```bash
python3.12 --version
```

Expected: `Python 3.12.x`

If missing:
```bash
brew install python@3.12
```

- [ ] **Step 2: Write ImageSplitter.spec**

Create `ImageSplitter.spec`:

```python
# -*- mode: python ; coding: utf-8 -*-

block_cipher = None

a = Analysis(
    ['main.py'],
    pathex=[],
    binaries=[],
    datas=[
        ('templates', 'templates'),
        ('static', 'static'),
    ],
    hiddenimports=[
        'flask',
        'flask.templating',
        'PIL',
        'PIL.Image',
        'PIL.ImageFile',
        'werkzeug',
        'werkzeug.utils',
        'jinja2',
        'jinja2.ext',
        'webview',
        'webview.platforms.cocoa',
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name='Image Splitter',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch='universal2',
    codesign_identity=None,
    entitlements_file=None,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.zipfiles,
    a.datas,
    strip=False,
    upx=True,
    upx_exclude=[],
    name='Image Splitter',
)

app = BUNDLE(
    coll,
    name='Image Splitter.app',
    icon=None,
    bundle_identifier='com.bahaa.imagesplitter',
    info_plist={
        'NSHighResolutionCapable': True,
        'NSRequiresAquaSystemAppearance': False,
        'NSAppTransportSecurity': {
            'NSAllowsLocalNetworking': True,
        },
    },
)
```

Note: `NSAllowsLocalNetworking` is required so WKWebView can connect to `127.0.0.1` inside the bundle.

- [ ] **Step 3: Write build.sh**

Create `build.sh`:

```bash
#!/usr/bin/env bash
set -e

PYTHON="python3.12"
VENV=".venv-build"

# Check python3.12 is available
if ! command -v "$PYTHON" &>/dev/null; then
  echo "Error: $PYTHON not found. Run: brew install python@3.12"
  exit 1
fi

# Create build venv if needed
if [ ! -d "$VENV" ]; then
  echo "Creating build venv with $PYTHON..."
  "$PYTHON" -m venv "$VENV"
fi

source "$VENV/bin/activate"

echo "Installing dependencies..."
pip install --upgrade pip --quiet
pip install flask pillow werkzeug pywebview pyinstaller pyinstaller-hooks-contrib --quiet

echo "Building .app bundle..."
pyinstaller ImageSplitter.spec --noconfirm

echo ""
echo "✓ Done → dist/Image Splitter.app"
echo "  Drag it to /Applications to install."
```

- [ ] **Step 4: Make build.sh executable**

```bash
cd "/Users/bahaam/Desktop/Bahaa-Coding/Image splitter"
chmod +x build.sh
```

- [ ] **Step 5: Run the build**

```bash
cd "/Users/bahaam/Desktop/Bahaa-Coding/Image splitter"
bash build.sh
```

Expected output ends with:
```
✓ Done → dist/Image Splitter.app
  Drag it to /Applications to install.
```

This takes 1–3 minutes on first run.

- [ ] **Step 6: Verify the .app exists**

```bash
ls -la "/Users/bahaam/Desktop/Bahaa-Coding/Image splitter/dist/Image Splitter.app"
```

Expected: directory listing showing `Contents/`.

- [ ] **Step 7: Launch the built app and verify it works**

```bash
open "/Users/bahaam/Desktop/Bahaa-Coding/Image splitter/dist/Image Splitter.app"
```

Manual checks:
1. A native window titled "Image Splitter" opens (not a browser tab)
2. Drop zone is visible
3. Load an image → split works → "Split & Save" saves to `~/Pictures/Image Splitter/`
4. 📁 folder picker button opens the native macOS folder dialog
5. Closing the window exits the app fully

- [ ] **Step 8: Commit**

```bash
cd "/Users/bahaam/Desktop/Bahaa-Coding/Image splitter"
git add ImageSplitter.spec build.sh
git commit -m "feat: add PyInstaller spec and build.sh for macOS .app bundle"
```

---

## Self-Review

**Spec coverage:**

| Spec item | Task |
|---|---|
| `main.py` entry point with free port + daemon thread + pywebview | Task 1 |
| OUTPUT_DIR redirected to `~/Pictures/Image Splitter/` when frozen | Task 1 |
| `build.sh` with `.venv-build/` Python 3.12 venv | Task 2 |
| `ImageSplitter.spec` with `templates/`, `static/`, universal2, NSAllowsLocalNetworking | Task 2 |
| `pywebview` added to `requirements.txt` | Task 1 |
| No changes to `app.py` | ✓ (no app.py task) |

All spec requirements covered. ✓

**Placeholder scan:** No TBDs. All code complete. ✓

**Type consistency:**
- `find_free_port() -> int` used in tests and in `__main__` block. ✓
- `wait_for_server(port: int, timeout: float)` used in tests and in `__main__` block. ✓
- `start_server(port: int)` used only in `__main__` block, no cross-task reference. ✓
