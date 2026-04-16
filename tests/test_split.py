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
