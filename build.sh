#!/usr/bin/env bash
set -e

PYTHON="python3.12"
VENV=".venv-build"

if ! command -v "$PYTHON" &>/dev/null; then
  echo "Error: $PYTHON not found. Run: brew install python@3.12"
  exit 1
fi

if [ ! -d "$VENV" ]; then
  echo "Creating build venv with $PYTHON..."
  "$PYTHON" -m venv "$VENV"
fi

source "$VENV/bin/activate"
pip install --upgrade pip --quiet
pip install flask pillow werkzeug pywebview pyinstaller pyinstaller-hooks-contrib --quiet

echo "Building .app bundle..."
pyinstaller ImageSplitter.spec --noconfirm

if [ ! -d "dist/Image Splitter.app" ]; then
  echo "Error: Failed to create dist/Image Splitter.app"
  exit 1
fi

echo ""
echo "Done → dist/Image Splitter.app"
echo "  Drag it to /Applications to install."
