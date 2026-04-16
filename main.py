import socket
import sys
import threading
import time
from pathlib import Path

# ── Patch OUTPUT_DIR before Flask app object is used ─────────────────────────
# When frozen by PyInstaller, app.py's __file__ resolves to sys._MEIPASS so
# BASE_DIR is already correct. We only redirect OUTPUT_DIR to a writable path.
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
    import logging
    try:
        flask_app.run(host='127.0.0.1', port=port, debug=False, use_reloader=False)
    except Exception:
        logging.exception('Flask server failed to start on port %d', port)
        raise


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
    _server_exc: list = []

    def _run_server() -> None:
        try:
            start_server(port)
        except Exception as exc:
            _server_exc.append(exc)

    t = threading.Thread(target=_run_server, daemon=True)
    t.start()
    try:
        wait_for_server(port)
    except RuntimeError as exc:
        if _server_exc:
            raise RuntimeError(f'Flask failed: {_server_exc[0]}') from _server_exc[0]
        raise
    webview.create_window(
        'Image Splitter',
        f'http://127.0.0.1:{port}',
        width=960,
        height=700,
        min_size=(640, 480),
        resizable=True,
    )
    webview.start()
