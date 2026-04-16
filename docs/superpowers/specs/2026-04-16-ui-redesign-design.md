# Image Splitter — UI/UX Redesign Spec

**Date:** 2026-04-16
**Status:** Approved

---

## Overview

Redesign the Image Splitter from a single-file stdlib HTTP server into a professional Flask web app with a clean, minimal UI, drag-and-drop upload, live split-line preview, and a developer card crediting the author. The project structure is chosen to support future expansion into a richer local app.

---

## Project Structure

```
image-splitter/
├── app.py                  # Flask app — routes + image split logic only
├── requirements.txt        # flask, pillow
├── templates/
│   └── index.html          # Jinja2 template, full page HTML
├── static/
│   ├── style.css           # All styles
│   └── app.js              # Drag-drop, preview, split-line interaction
├── output/                 # Saved split files (gitignored)
└── docs/
    └── superpowers/specs/
        └── 2026-04-16-ui-redesign-design.md
```

---

## Backend: `app.py`

Replace `http.server.ThreadingHTTPServer` with Flask. Two routes:

- `GET /` — renders `templates/index.html` via `render_template()`
- `POST /split` — receives multipart form, splits image, returns JSON `{ files: [...] }`

The split logic (`_split_and_save`) stays identical to the current implementation — only the server scaffolding changes. The response from `POST /split` is JSON instead of a full HTML page rebuild, so the frontend can update the result banner without a page reload.

**Error handling:** Return `{ error: "..." }` with HTTP 400/500 on bad input or processing failure. The frontend displays this in the result banner.

---

## Frontend: `templates/index.html`

Single Jinja2 template. Loads `static/style.css` and `static/app.js`. No framework — vanilla HTML/CSS/JS only.

**Page structure:**

1. **Nav bar** — app icon + title on the left; GitHub, LinkedIn, Portfolio links on the right
2. **Hero** — bold headline ("Split images in seconds.") + one-line description
3. **Main card** — contains all interactive elements:
   - Drop zone (shown before upload)
   - Preview area with split-line handle (shown after file selected)
   - Controls row: range slider (cut position) + left/right radio pills
   - Result banner (shown after successful split)
   - Action row: "Split & Save" button, "Reset" button, output path hint
4. **Developer card** — below the main card, always visible

---

## Frontend: `static/style.css`

**Visual language:** Clean & Minimal
- Background: `#f5f5f5`
- Card/surface: `#ffffff`, `border: 1px solid #e5e5e5`, `border-radius: 16px`
- Primary text: `#111111`
- Muted text: `#666666`, `#999999`
- Primary action: `background: #111`, white text, `border-radius: 8px`
- No gradients, no shadows on interactive elements, no color accents
- Font: `ui-sans-serif, system-ui, -apple-system` stack

**Responsive:** Single-column on screens below 600px. Controls stack vertically, developer card stacks vertically.

---

## Frontend: `static/app.js`

Three interaction areas:

### 1. Drag-and-drop upload
- `dragover` / `drop` events on the drop zone
- Also handles `<input type="file">` click-to-browse
- On file selected: hide drop zone, show preview area, load image into `<img>` or `<canvas>`

### 2. Live split-line preview
- Overlay a vertical `div` (the handle) on top of the preview image
- Handle is draggable (`mousedown` / `mousemove` / `mouseup`, plus touch equivalents)
- Dragging the handle updates the range slider value and the percentage pill label in real time
- Moving the slider also repositions the handle

### 3. Form submission
- `fetch()` POST to `/split` with `FormData` (image file + cut_percent + keep_side)
- On success: show result banner with filenames, keep image/controls visible for another split
- On error: show error message in result banner
- Reset button: clears file input, hides preview, shows drop zone, clears result banner

---

## Developer Card

Always visible below the main card. Contains:
- Avatar: black circle with "B" initial (no external image dependency)
- Name: **Bahaa Mohammed**
- Role: Full-Stack Product Engineer · Dubai, UAE
- Links: GitHub (`https://github.com/IBahaaaldin`), LinkedIn (`https://www.linkedin.com/in/ibahaaaldin`), Portfolio (`https://ibahaaaldin.github.io/`)
- Badge: "Open Source · MIT License"

---

## `requirements.txt`

```
flask
pillow
```

No pinned versions in the base file. A `requirements-lock.txt` (or `pip freeze`) can be added later for deployment.

---

## `.gitignore`

Add:
```
output/
.venv/
__pycache__/
*.pyc
.superpowers/
```

---

## Out of Scope

- User authentication
- Cloud storage or remote uploads
- Image format conversion
- Horizontal splitting
- Batch processing
