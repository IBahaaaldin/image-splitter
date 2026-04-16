# Enhanced Features Design — Image Splitter v2

## Goal

Extend the existing Image Splitter with horizontal split mode, a grid splitter, a native OS folder-picker, live piece preview thumbnails, output format selection, custom filename, recent-folder quick-picks, browser download, and batch mode.

## Architecture

**Backend (`app.py`):** Three changes — (1) refactor `split_image` to handle vertical, horizontal, and grid modes; (2) update `POST /split` to accept new fields; (3) add `GET /pick-folder` that opens a native tkinter folder-picker dialog and returns the selected path.

**Frontend:** All changes in `static/app.js` and `static/style.css`. Canvas API handles client-side cropping for live preview thumbnails and browser downloads. No new files needed — the app stays a single-page Flask app.

---

## Feature Specifications

### 1. Split Mode Switcher (frosted glass overlay)

Three icon buttons positioned absolutely in the **top-right corner of the preview area** using a frosted-glass panel (`backdrop-filter: blur`):

- **⬍ Vertical** — existing left/right split
- **⬌ Horizontal** — new top/bottom split
- **⊞ Grid** — new grid split

Clicking a button:
1. Sets the active mode (CSS `.on` class)
2. Repositions/rebuilds the drag handle(s) on the preview
3. Swaps the controls section below (vertical/horizontal show the slider + name-order pills; grid shows the preset picker)

The frosted glass panel is always visible once an image is loaded.

---

### 2. Horizontal Split Mode

Identical logic to vertical, rotated 90°:

- A **horizontal drag handle** (full-width bar) draggable top/bottom
- `cutRange` slider moves the handle (10–90%)
- Name-order pills say **Top first / Bottom first** instead of Left/Right
- Server receives `mode=horizontal`, `cut_percent=N`
- `split_image` crops `(0, 0, width, cut_y)` and `(0, cut_y, width, height)`
- Output filenames: `photo.top.jpg` and `photo.bottom.jpg`

---

### 3. Grid Splitter

**Controls (replaces slider + name-order when grid mode is active):**

Preset buttons: **2×2 · 3×2 · 3×3 · 4×2 · 4×3 · Custom**

Clicking a preset (e.g. 3×2):
- Spawns 2 evenly-spaced vertical lines + 1 evenly-spaced horizontal line on the preview
- Each line has a **drag knob** on its edge (same style as the existing split handle dots)
- Dragging a knob repositions that line (clamped 5–95%)
- Lines are sorted by position before sending to server

**Custom mode:**
- No lines start pre-placed
- User clicks on the **top or bottom edge** to add a vertical line (runs top→bottom at that X position)
- User clicks on the **left or right edge** to add a horizontal line (runs left→right at that Y position)
- Double-click on a line to remove it
- Same drag-to-reposition behaviour

**On the preview:** Each cell shows a number label (1, 2, 3…) in light gray, updating live as lines move.

**Server fields:** `mode=grid`, `col_cuts=33,66` (comma-separated percentages, ascending), `row_cuts=50`

**`split_image` for grid:** Iterate over column intervals × row intervals, crop each cell, return as a flat list ordered left-to-right, top-to-bottom.

**Output filenames:** `photo.1.jpg`, `photo.2.jpg`, … matching the numbered labels.

---

### 4. Native OS Folder Picker

**New endpoint:** `GET /pick-folder`

```python
import tkinter as tk
from tkinter import filedialog

@app.get("/pick-folder")
def pick_folder():
    root = tk.Tk()
    root.withdraw()
    root.wm_attributes("-topmost", True)
    path = filedialog.askdirectory(title="Choose output folder")
    root.destroy()
    if path:
        return jsonify({"path": path})
    return jsonify({"cancelled": True})
```

**Frontend:** A 📁 icon button sits at the right edge of the path input. Clicking it calls `GET /pick-folder`, and on success fills `outputPath.value` with the returned path and adds that path to the recent-folders list.

---

### 5. Recent Output Folders

Stored in `localStorage` under the key `"splitter_recent_folders"` as a JSON array of strings (max 5, newest first).

Updated whenever the user saves successfully or picks a folder.

Rendered as clickable pills below the path input: clicking a pill fills the input. Duplicates are de-duped (move to front).

---

### 6. Live Split Preview Thumbnails

After an image loads and whenever a handle moves (debounced ~150 ms), use the **Canvas API** to draw cropped sections of the image and update `<img>` thumbnails in a "Preview pieces" strip below the controls.

- One thumbnail per piece (2 for vertical/horizontal, N for grid)
- Thumbnails show actual pixel crops — not placeholders
- Strip is always visible once an image is loaded
- For grid mode with many pieces (>6), wrap to two rows

---

### 7. Output Format Selector

A segmented control (pill group): **PNG · JPG · WEBP**

When JPG is selected, a **quality slider** (10–100, default 85) appears inline.

Form fields sent: `format=jpg`, `quality=85`

Server passes `format` and `quality` to `img.save()`:
- PNG: `img.save(path)` (lossless, ignores quality)
- JPG: `img.save(path, quality=quality, optimize=True)`
- WEBP: `img.save(path, quality=quality)`

Output suffix follows the chosen format (`.png`, `.jpg`, `.webp`) regardless of the original file extension.

---

### 8. Custom Output Filename

A text input with placeholder "Leave empty to use original filename".

If non-empty, its value is used as the base name (sanitized with `secure_filename`). If empty, the original filename stem is used (existing behaviour).

A hint line below the input previews the output names live, e.g.:
> → will save as `my-photo.left.jpg` and `my-photo.right.jpg`

---

### 9. Batch Mode

The file input gains `multiple` attribute. When multiple files are dropped or selected:

- A **batch strip** appears at the top of the card — one thumbnail per file, scrollable horizontally
- The first file is auto-selected (highlighted border); clicking a thumbnail switches the preview to that file
- All settings (mode, cut, format, filename template, output path) apply to **all files**
- "Split & Save" processes every file in sequence, POSTing once per file; a progress indicator ("2 / 3…") shows in the button
- The result banner summarises total files saved

Single-file behaviour is unchanged (no strip shown for one file).

---

### 10. Browser Download

A **"⬇ Download"** button sits next to "Split & Save" in the action row.

Clicking it uses the Canvas API to crop the pieces client-side and triggers one `<a download>` per piece (sequentially, 100 ms apart to avoid browser blocking). No server call is made.

For batch mode with multiple images, each image's pieces are downloaded in sequence.

---

## Data Flow Summary

```
User loads image(s)
  → batch strip appears (if >1)
  → preview thumbnail updates
  → live piece preview updates (canvas crop)

User adjusts mode / handles / settings
  → live piece preview re-renders (debounced)
  → filename hint updates

Split & Save
  → for each file: POST /split {image, mode, cut_percent|col_cuts+row_cuts,
                                keep_side, output_path, format, quality, custom_name}
  → server splits, saves, returns {files, output_dir}
  → result banner shows; recent folders updated

Download
  → canvas crops all pieces client-side
  → sequential <a download> triggers

Pick folder
  → GET /pick-folder → tkinter dialog → {path}
  → fills input, updates recent folders
```

---

## File Changes

| File | Change |
|---|---|
| `app.py` | Refactor `split_image` for 3 modes; update `/split` fields; add `/pick-folder` |
| `static/app.js` | Mode switcher, horizontal handle, grid lines, canvas preview, batch strip, format/filename controls, folder picker, download |
| `static/style.css` | Frosted glass panel, batch strip, piece preview strip, format row, grid knobs, recent pills |
| `templates/index.html` | New DOM elements for all above; `multiple` on file input |
| `requirements.txt` | No changes (tkinter is stdlib) |
