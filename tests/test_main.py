import socket
import pytest


def test_find_free_port_returns_int():
    from main import find_free_port
    port = find_free_port()
    assert isinstance(port, int)
    assert 1024 <= port <= 65535


def test_find_free_port_is_bindable():
    from main import find_free_port
    port = find_free_port()
    with socket.socket() as s:
        s.bind(('127.0.0.1', port))


def test_wait_for_server_success():
    import threading
    from main import find_free_port, wait_for_server
    port = find_free_port()
    srv = socket.socket()
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind(('127.0.0.1', port))
    srv.listen(1)

    def _accept():
        try:
            srv.accept()
        except OSError:
            pass

    threading.Thread(target=_accept, daemon=True).start()
    try:
        wait_for_server(port, timeout=2.0)
    finally:
        srv.close()


def test_wait_for_server_timeout():
    from main import find_free_port, wait_for_server
    port = find_free_port()
    with pytest.raises(RuntimeError, match='did not start'):
        wait_for_server(port, timeout=0.4)
