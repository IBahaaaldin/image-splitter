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
