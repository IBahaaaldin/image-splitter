# Image Splitter

A local web app for uploading an image, dragging a split line to the exact position you want, and saving both halves as separate files.

Built by [Bahaa Mohammed](https://ibahaaaldin.github.io/) — Full-Stack Product Engineer · Dubai, UAE

## Features

- Drag-and-drop or click-to-browse file upload
- Live split-line preview — drag the handle or use the slider to set the cut position
- Saves both halves to the `output/` folder instantly
- Clean minimal UI, works entirely offline

## Run

1. Create and activate a virtual environment:

   ```bash
   python -m venv .venv
   source .venv/bin/activate   # Windows: .venv\Scripts\activate
   ```

2. Install dependencies:

   ```bash
   pip install -r requirements.txt
   ```

3. Start the app:

   ```bash
   python app.py
   ```

4. Open **http://127.0.0.1:8000** in your browser.

## Output

Both halves are saved to the `output/` folder next to `app.py`, named using the original filename plus `.left` and `.right` before the extension.

Example: `photo.jpg` → `photo.left.jpg` + `photo.right.jpg`

## Tech Stack

- Python 3 · Flask · Pillow
- Vanilla HTML / CSS / JS — no frontend framework
