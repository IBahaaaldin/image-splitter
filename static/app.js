(function () {
  'use strict';

  // ── Element references ──────────────────────────────────────────────────
  const dropZone       = document.getElementById('dropZone');
  const fileInput      = document.getElementById('fileInput');
  const batchAddInput  = document.getElementById('batchAddInput');
  const batchStrip     = document.getElementById('batchStrip');
  const batchThumbs    = document.getElementById('batchThumbs');
  const previewArea    = document.getElementById('previewArea');
  const previewWrap    = document.getElementById('previewWrap');
  const previewImg     = document.getElementById('previewImg');
  const splitHandle    = document.getElementById('splitHandle');
  const splitPill      = document.getElementById('splitPill');
  const splitHandleH   = document.getElementById('splitHandleH');
  const splitPillH     = document.getElementById('splitPillH');
  const gridLines      = document.getElementById('gridLines');
  const modeSwitcher   = document.getElementById('modeSwitcher');
  const modeBtns       = modeSwitcher.querySelectorAll('.mode-btn');
  const piecePreview   = document.getElementById('piecePreview');
  const piecesRow      = document.getElementById('piecesRow');
  const controls       = document.getElementById('controls');
  const cutGroup       = document.getElementById('cutGroup');
  const cutRange       = document.getElementById('cutRange');
  const cutDisplay     = document.getElementById('cutDisplay');
  const vNameGroup     = document.getElementById('vNameGroup');
  const hNameGroup     = document.getElementById('hNameGroup');
  const vRadioPills    = document.querySelectorAll('#vRadioRow .radio-pill');
  const hRadioPills    = document.querySelectorAll('#hRadioRow .radio-pill');
  const gridControlsEl = document.getElementById('gridControls');
  const gridPresets    = document.getElementById('gridPresets');
  const presetBtns     = gridPresets.querySelectorAll('.preset-btn');
  const formatRow      = document.getElementById('formatRow');
  const fmtBtns        = document.querySelectorAll('.fmt-btn');
  const qualityGroup   = document.getElementById('qualityGroup');
  const qualityRange   = document.getElementById('qualityRange');
  const qualityDisplay = document.getElementById('qualityDisplay');
  const customNameRow  = document.getElementById('customNameRow');
  const customName     = document.getElementById('customName');
  const nameHint       = document.getElementById('nameHint');
  const outputPathRow  = document.getElementById('outputPathRow');
  const outputPath     = document.getElementById('outputPath');
  const browseBtn      = document.getElementById('browseBtn');
  const recentRow      = document.getElementById('recentRow');
  const recentPills    = document.getElementById('recentPills');
  const resultBanner   = document.getElementById('resultBanner');
  const actionRow      = document.getElementById('actionRow');
  const splitBtn       = document.getElementById('splitBtn');
  const downloadBtn    = document.getElementById('downloadBtn');
  const resetBtn       = document.getElementById('resetBtn');
  const pieceCountHint = document.getElementById('pieceCountHint');

  // ── State ───────────────────────────────────────────────────────────────
  let currentFiles     = [];   // File[]
  let currentFileIdx   = 0;
  let currentMode      = 'vertical';
  let keepSideV        = 'left';
  let keepSideH        = 'top';
  let isDraggingV      = false;
  let isDraggingH      = false;
  let gridColCuts      = [];   // sorted %
  let gridRowCuts      = [];   // sorted %
  let draggingLine     = null; // {axis:'col'|'row', index:number}
  let isCustomGrid     = false;
  let outputFormat     = 'png';
  let outputQuality    = 85;
  let previewTimer     = null;

  // ── Helpers ─────────────────────────────────────────────────────────────
  function showPanel(el) { el.hidden = false; }
  function hidePanel(el) { el.hidden = true; }

  function setPercent(pct) {
    pct = Math.max(10, Math.min(90, Math.round(pct)));
    cutRange.value = pct;
    cutDisplay.textContent = pct + '%';
    if (currentMode === 'vertical') {
      splitHandle.style.left = pct + '%';
      splitHandle.setAttribute('aria-valuenow', pct);
      splitPill.textContent = pct + '%';
    } else {
      splitHandleH.style.top = pct + '%';
      splitHandleH.setAttribute('aria-valuenow', pct);
      splitPillH.textContent = pct + '%';
    }
    schedulePreviews();
  }

  function showResult(html, type) {
    resultBanner.className = 'result-banner ' + type;
    resultBanner.innerHTML = html;
    showPanel(resultBanner);
  }

  function hideResult() {
    hidePanel(resultBanner);
    resultBanner.className = 'result-banner';
    resultBanner.innerHTML = '';
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ── Mode switching ───────────────────────────────────────────────────────
  function switchMode(mode) {
    currentMode = mode;
    modeBtns.forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });
    splitHandle.hidden    = mode !== 'vertical';
    splitHandleH.hidden   = mode !== 'horizontal';
    gridLines.hidden      = mode !== 'grid';
    cutGroup.hidden       = mode === 'grid';
    vNameGroup.hidden     = mode !== 'vertical';
    hNameGroup.hidden     = mode !== 'horizontal';
    gridControlsEl.hidden = mode !== 'grid';
    if (mode === 'grid' && gridColCuts.length === 0 && gridRowCuts.length === 0) {
      applyGridPreset(2, 2);
    }
    schedulePreviews();
    updateNameHint();
    updatePieceCountHint();
  }

  modeBtns.forEach(function (btn) {
    btn.addEventListener('click', function () { switchMode(btn.dataset.mode); });
  });

  // ── File loading ─────────────────────────────────────────────────────────
  function loadFiles(files) {
    const imgs = Array.from(files).filter(function (f) {
      return f.type.startsWith('image/');
    });
    if (!imgs.length) return;

    currentFiles   = imgs;
    currentFileIdx = 0;
    loadFileAtIndex(0);

    if (imgs.length > 1) {
      renderBatchStrip();
      showPanel(batchStrip);
    } else {
      hidePanel(batchStrip);
    }
  }

  function loadFileAtIndex(idx) {
    currentFileIdx = idx;
    const file = currentFiles[idx];
    const url = URL.createObjectURL(file);
    previewImg.addEventListener('load', function onLoad() {
      previewImg.removeEventListener('load', onLoad);
      URL.revokeObjectURL(url);
      schedulePreviews();
    });
    previewImg.src = url;
    previewImg.alt = file.name;

    hidePanel(dropZone);
    showPanel(previewArea);
    showPanel(modeSwitcher);
    showPanel(controls);
    showPanel(piecePreview);
    showPanel(formatRow);
    showPanel(customNameRow);
    showPanel(outputPathRow);
    showPanel(actionRow);
    hideResult();
    setPercent(50);
    renderRecentPills();
    updateNameHint();
    updatePieceCountHint();

    // update active batch thumb
    if (currentFiles.length > 1) {
      document.querySelectorAll('.batch-thumb').forEach(function (el, i) {
        el.classList.toggle('active', i === idx);
      });
    }
  }

  function renderBatchStrip() {
    batchThumbs.innerHTML = '';
    currentFiles.forEach(function (file, i) {
      const div = document.createElement('div');
      div.className = 'batch-thumb' + (i === currentFileIdx ? ' active' : '');
      const img = document.createElement('img');
      img.src = URL.createObjectURL(file);
      img.alt = file.name;
      img.onload = function () { URL.revokeObjectURL(img.src); };
      div.appendChild(img);
      div.addEventListener('click', function () { loadFileAtIndex(i); });
      batchThumbs.appendChild(div);
    });
  }

  // Drop zone — click
  dropZone.addEventListener('click', function () { fileInput.click(); });
  dropZone.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
  });
  fileInput.addEventListener('change', function () {
    if (fileInput.files.length) loadFiles(fileInput.files);
  });
  batchAddInput.addEventListener('change', function () {
    if (batchAddInput.files.length) {
      const merged = Array.from(currentFiles).concat(Array.from(batchAddInput.files));
      loadFiles(merged);
    }
  });

  // Drop zone — drag-and-drop
  dropZone.addEventListener('dragover', function (e) {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });
  dropZone.addEventListener('dragleave', function (e) {
    if (!dropZone.contains(e.relatedTarget)) dropZone.classList.remove('drag-over');
  });
  dropZone.addEventListener('drop', function (e) {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    if (e.dataTransfer.files.length) loadFiles(e.dataTransfer.files);
  });

  // ── Vertical handle drag ─────────────────────────────────────────────────
  function posFromEventV(e) {
    const rect = previewWrap.getBoundingClientRect();
    const x = e.touches ? e.touches[0].clientX : e.clientX;
    return ((x - rect.left) / rect.width) * 100;
  }

  splitHandle.addEventListener('mousedown', function (e) { e.preventDefault(); isDraggingV = true; });
  splitHandle.addEventListener('touchstart', function () { isDraggingV = true; }, { passive: true });
  splitHandle.addEventListener('keydown', function (e) {
    const v = parseInt(cutRange.value, 10);
    if (e.key === 'ArrowLeft')  { e.preventDefault(); setPercent(v - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); setPercent(v + 1); }
  });

  // ── Horizontal handle drag ───────────────────────────────────────────────
  function posFromEventH(e) {
    const rect = previewWrap.getBoundingClientRect();
    const y = e.touches ? e.touches[0].clientY : e.clientY;
    return ((y - rect.top) / rect.height) * 100;
  }

  splitHandleH.addEventListener('mousedown', function (e) { e.preventDefault(); isDraggingH = true; });
  splitHandleH.addEventListener('touchstart', function () { isDraggingH = true; }, { passive: true });
  splitHandleH.addEventListener('keydown', function (e) {
    const v = parseInt(cutRange.value, 10);
    if (e.key === 'ArrowUp')   { e.preventDefault(); setPercent(v - 1); }
    if (e.key === 'ArrowDown') { e.preventDefault(); setPercent(v + 1); }
  });

  document.addEventListener('mousemove', function (e) {
    if (isDraggingV && currentMode === 'vertical')     { setPercent(posFromEventV(e)); return; }
    if (isDraggingH && currentMode === 'horizontal')   { setPercent(posFromEventH(e)); return; }
    if (draggingLine && currentMode === 'grid') {
      const rect = previewWrap.getBoundingClientRect();
      if (draggingLine.axis === 'col') {
        const pct = Math.max(5, Math.min(95, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
        gridColCuts[draggingLine.index] = pct;
      } else {
        const pct = Math.max(5, Math.min(95, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
        gridRowCuts[draggingLine.index] = pct;
      }
      renderGridLines();
      schedulePreviews();
    }
  });
  document.addEventListener('touchmove', function (e) {
    if (isDraggingV && currentMode === 'vertical')   { setPercent(posFromEventV(e)); return; }
    if (isDraggingH && currentMode === 'horizontal') { setPercent(posFromEventH(e)); return; }
    if (draggingLine && currentMode === 'grid') {
      const rect = previewWrap.getBoundingClientRect();
      const touch = e.touches[0];
      if (draggingLine.axis === 'col') {
        gridColCuts[draggingLine.index] = Math.max(5, Math.min(95,
          Math.round(((touch.clientX - rect.left) / rect.width) * 100)));
      } else {
        gridRowCuts[draggingLine.index] = Math.max(5, Math.min(95,
          Math.round(((touch.clientY - rect.top) / rect.height) * 100)));
      }
      renderGridLines();
      schedulePreviews();
    }
  }, { passive: true });

  function onDragEnd() {
    isDraggingV = false;
    isDraggingH = false;
    if (draggingLine) {
      gridColCuts.sort(function (a, b) { return a - b; });
      gridRowCuts.sort(function (a, b) { return a - b; });
      renderGridLines();
      schedulePreviews();
    }
    draggingLine = null;
  }
  document.addEventListener('mouseup',     onDragEnd);
  document.addEventListener('touchend',    onDragEnd);
  document.addEventListener('touchcancel', onDragEnd);

  cutRange.addEventListener('input', function () { setPercent(parseInt(this.value, 10)); });

  // ── Vertical radio pills ─────────────────────────────────────────────────
  vRadioPills.forEach(function (pill) {
    pill.addEventListener('click', function () {
      vRadioPills.forEach(function (p) { p.classList.remove('active'); });
      pill.classList.add('active');
      keepSideV = pill.dataset.value;
      updateNameHint();
    });
  });
  hRadioPills.forEach(function (pill) {
    pill.addEventListener('click', function () {
      hRadioPills.forEach(function (p) { p.classList.remove('active'); });
      pill.classList.add('active');
      keepSideH = pill.dataset.value;
      updateNameHint();
    });
  });

  // ── Grid mode ────────────────────────────────────────────────────────────
  presetBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      presetBtns.forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      applyGridPreset(parseInt(btn.dataset.cols, 10), parseInt(btn.dataset.rows, 10));
    });
  });

  function applyGridPreset(cols, rows) {
    isCustomGrid = (cols === 0 && rows === 0);
    if (!isCustomGrid) {
      gridColCuts = [];
      for (let i = 1; i < cols; i++) gridColCuts.push(Math.round(i * 100 / cols));
      gridRowCuts = [];
      for (let i = 1; i < rows; i++) gridRowCuts.push(Math.round(i * 100 / rows));
    }
    renderGridLines();
    schedulePreviews();
    updatePieceCountHint();
  }

  function renderGridLines() {
    gridLines.innerHTML = '';
    gridColCuts.forEach(function (pct, i) {
      const line = document.createElement('div');
      line.className = 'grid-line grid-line-v';
      line.style.left = pct + '%';
      const knob = document.createElement('div');
      knob.className = 'grid-knob';
      line.appendChild(knob);
      line.addEventListener('mousedown', function (e) { e.preventDefault(); draggingLine = { axis: 'col', index: i }; });
      line.addEventListener('touchstart', function () { draggingLine = { axis: 'col', index: i }; }, { passive: true });
      line.addEventListener('dblclick', function () {
        gridColCuts.splice(i, 1);
        renderGridLines(); schedulePreviews(); updatePieceCountHint();
      });
      gridLines.appendChild(line);
    });
    gridRowCuts.forEach(function (pct, i) {
      const line = document.createElement('div');
      line.className = 'grid-line grid-line-h';
      line.style.top = pct + '%';
      const knob = document.createElement('div');
      knob.className = 'grid-knob';
      line.appendChild(knob);
      line.addEventListener('mousedown', function (e) { e.preventDefault(); draggingLine = { axis: 'row', index: i }; });
      line.addEventListener('touchstart', function () { draggingLine = { axis: 'row', index: i }; }, { passive: true });
      line.addEventListener('dblclick', function () {
        gridRowCuts.splice(i, 1);
        renderGridLines(); schedulePreviews(); updatePieceCountHint();
      });
      gridLines.appendChild(line);
    });
    // cell number labels
    const cols = [0].concat(gridColCuts).concat([100]);
    const rows = [0].concat(gridRowCuts).concat([100]);
    let n = 1;
    for (let ri = 0; ri < rows.length - 1; ri++) {
      for (let ci = 0; ci < cols.length - 1; ci++) {
        const lbl = document.createElement('div');
        lbl.className = 'grid-cell-label';
        lbl.textContent = n++;
        lbl.style.left   = cols[ci] + '%';
        lbl.style.top    = rows[ri] + '%';
        lbl.style.width  = (cols[ci + 1] - cols[ci]) + '%';
        lbl.style.height = (rows[ri + 1] - rows[ri]) + '%';
        gridLines.appendChild(lbl);
      }
    }
  }

  // Custom grid: click near edges to add lines
  previewWrap.addEventListener('click', function (e) {
    if (currentMode !== 'grid' || !isCustomGrid) return;
    const rect = previewWrap.getBoundingClientRect();
    const relX  = e.clientX - rect.left;
    const relY  = e.clientY - rect.top;
    const zone  = 24;
    if (relY < zone || relY > rect.height - zone) {
      // top/bottom edge → add vertical line
      const pct = Math.max(5, Math.min(95, Math.round((relX / rect.width) * 100)));
      gridColCuts.push(pct);
      gridColCuts.sort(function (a, b) { return a - b; });
      renderGridLines(); schedulePreviews(); updatePieceCountHint();
    } else if (relX < zone || relX > rect.width - zone) {
      // left/right edge → add horizontal line
      const pct = Math.max(5, Math.min(95, Math.round((relY / rect.height) * 100)));
      gridRowCuts.push(pct);
      gridRowCuts.sort(function (a, b) { return a - b; });
      renderGridLines(); schedulePreviews(); updatePieceCountHint();
    }
  });

  // ── Canvas piece previews ─────────────────────────────────────────────────
  function schedulePreviews() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(drawPreviews, 120);
  }

  function getPieceBounds() {
    const pct = parseInt(cutRange.value, 10) / 100;
    if (currentMode === 'vertical') {
      return [{ x: 0, y: 0, w: pct, h: 1 }, { x: pct, y: 0, w: 1 - pct, h: 1 }];
    }
    if (currentMode === 'horizontal') {
      return [{ x: 0, y: 0, w: 1, h: pct }, { x: 0, y: pct, w: 1, h: 1 - pct }];
    }
    // grid
    const cx = [0].concat(gridColCuts.map(function (c) { return c / 100; })).concat([1]);
    const rx = [0].concat(gridRowCuts.map(function (r) { return r / 100; })).concat([1]);
    const pieces = [];
    for (let ri = 0; ri < rx.length - 1; ri++) {
      for (let ci = 0; ci < cx.length - 1; ci++) {
        pieces.push({ x: cx[ci], y: rx[ri], w: cx[ci + 1] - cx[ci], h: rx[ri + 1] - rx[ri] });
      }
    }
    return pieces;
  }

  function getPieceLabels() {
    if (currentMode === 'vertical') {
      return keepSideV === 'right' ? ['right', 'left'] : ['left', 'right'];
    }
    if (currentMode === 'horizontal') {
      return keepSideH === 'bottom' ? ['bottom', 'top'] : ['top', 'bottom'];
    }
    return getPieceBounds().map(function (_, i) { return String(i + 1); });
  }

  function drawPreviews() {
    if (!previewImg.naturalWidth) return;
    piecesRow.innerHTML = '';
    const iw = previewImg.naturalWidth;
    const ih = previewImg.naturalHeight;
    const THUMB_H = 68;
    const labels = getPieceLabels();

    getPieceBounds().forEach(function (piece, i) {
      const pw = Math.max(1, Math.round(iw * piece.w));
      const ph = Math.max(1, Math.round(ih * piece.h));
      const scale = THUMB_H / ph;
      const canvas = document.createElement('canvas');
      canvas.height = THUMB_H;
      canvas.width  = Math.max(1, Math.round(pw * scale));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(previewImg,
        piece.x * iw, piece.y * ih, pw, ph,
        0, 0, canvas.width, canvas.height
      );
      const wrap = document.createElement('div');
      wrap.className = 'piece-thumb';
      wrap.appendChild(canvas);
      const lbl = document.createElement('div');
      lbl.className = 'piece-thumb-label';
      lbl.textContent = labels[i];
      wrap.appendChild(lbl);
      piecesRow.appendChild(wrap);
    });
  }

  // ── Format / quality ─────────────────────────────────────────────────────
  fmtBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      fmtBtns.forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      outputFormat = btn.dataset.fmt;
      qualityGroup.hidden = (outputFormat === 'png');
      updateNameHint();
    });
  });
  qualityRange.addEventListener('input', function () {
    outputQuality = parseInt(this.value, 10);
    qualityDisplay.textContent = outputQuality + '%';
  });

  // ── Custom filename hint ─────────────────────────────────────────────────
  function updateNameHint() {
    if (!currentFiles.length) { nameHint.innerHTML = ''; return; }
    const file = currentFiles[currentFileIdx];
    const base = customName.value.trim() || file.name.replace(/\.[^.]+$/, '');
    const ext  = outputFormat === 'jpg' ? 'jpg' : outputFormat;
    const lbls = getPieceLabels();
    nameHint.innerHTML = '→ ' + lbls.slice(0, 3).map(function (l) {
      return '<code>' + escapeHtml(base + '.' + l + '.' + ext) + '</code>';
    }).join(' ') + (lbls.length > 3 ? ' …' : '');
  }

  customName.addEventListener('input', updateNameHint);

  function updatePieceCountHint() {
    const n = getPieceBounds().length;
    const fileN = currentFiles.length;
    if (!fileN) { pieceCountHint.textContent = ''; return; }
    if (fileN > 1) {
      pieceCountHint.textContent = fileN + ' images × ' + n + ' pieces = ' + (fileN * n) + ' files';
    } else {
      pieceCountHint.textContent = n + ' piece' + (n !== 1 ? 's' : '');
    }
  }

  // ── Folder picker + recent folders ──────────────────────────────────────
  const RECENT_KEY = 'splitter_recent_folders';

  function getRecentFolders() {
    try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); }
    catch (e) { return []; }
  }

  function addRecentFolder(path) {
    let list = getRecentFolders().filter(function (p) { return p !== path; });
    list.unshift(path);
    list = list.slice(0, 5);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  }

  function renderRecentPills() {
    const list = getRecentFolders();
    if (!list.length) { hidePanel(recentRow); return; }
    showPanel(recentRow);
    recentPills.innerHTML = '';
    list.forEach(function (path) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'recent-pill';
      pill.textContent = path.replace(/^\/Users\/[^/]+/, '~');
      pill.addEventListener('click', function () { outputPath.value = path; });
      recentPills.appendChild(pill);
    });
  }

  browseBtn.addEventListener('click', async function () {
    try {
      const res  = await fetch('/pick-folder');
      const data = await res.json();
      if (data.path) {
        outputPath.value = data.path;
        addRecentFolder(data.path);
        renderRecentPills();
      }
    } catch (err) {
      // silently ignore — user can still type the path
    }
  });

  // ── Reset ────────────────────────────────────────────────────────────────
  resetBtn.addEventListener('click', function () {
    currentFiles   = [];
    currentFileIdx = 0;
    currentMode    = 'vertical';
    keepSideV      = 'left';
    keepSideH      = 'top';
    gridColCuts    = [];
    gridRowCuts    = [];
    isCustomGrid   = false;
    outputFormat   = 'png';
    outputQuality  = 85;
    fileInput.value = '';
    previewImg.src  = '';
    previewImg.alt  = '';
    piecesRow.innerHTML = '';
    hidePanel(batchStrip);
    hidePanel(previewArea);
    hidePanel(modeSwitcher);
    hidePanel(controls);
    hidePanel(piecePreview);
    hidePanel(formatRow);
    hidePanel(customNameRow);
    hidePanel(outputPathRow);
    hidePanel(recentRow);
    hidePanel(actionRow);
    hideResult();
    showPanel(dropZone);
    vRadioPills.forEach(function (p, i) { p.classList.toggle('active', i === 0); });
    hRadioPills.forEach(function (p, i) { p.classList.toggle('active', i === 0); });
    fmtBtns.forEach(function (b) { b.classList.toggle('active', b.dataset.fmt === 'png'); });
    qualityGroup.hidden = true;
    qualityRange.value  = 85;
    qualityDisplay.textContent = '85%';
    customName.value    = '';
    nameHint.innerHTML  = '';
    pieceCountHint.textContent = '';
    modeBtns.forEach(function (b) { b.classList.toggle('active', b.dataset.mode === 'vertical'); });
    splitHandle.style.left = '50%';
    splitHandleH.style.top  = '50%';
    splitHandle.hidden = false;
    splitHandleH.hidden = true;
    gridLines.hidden    = true;
    presetBtns.forEach(function (b) {
      b.classList.toggle('active', b.dataset.cols === '2' && b.dataset.rows === '2');
    });
    cutRange.value = 50;
    cutDisplay.textContent = '50%';
  });

  // ── Split & Save ─────────────────────────────────────────────────────────
  splitBtn.addEventListener('click', async function () {
    if (!currentFiles.length) return;
    splitBtn.disabled = true;
    hideResult();

    const total = currentFiles.length;
    const allSaved = [];

    for (let i = 0; i < total; i++) {
      splitBtn.textContent = total > 1 ? ('Saving ' + (i + 1) + ' / ' + total + '…') : 'Saving…';
      const file     = currentFiles[i];
      const formData = new FormData();
      formData.append('image', file);
      formData.append('mode', currentMode);
      formData.append('cut_percent', cutRange.value);
      if (currentMode === 'grid') {
        formData.append('col_cuts', gridColCuts.join(','));
        formData.append('row_cuts', gridRowCuts.join(','));
      }
      if (currentMode !== 'grid') {
        const keepSide = currentMode === 'horizontal' ? keepSideH : keepSideV;
        formData.append('keep_side', keepSide);
      }
      formData.append('output_path', outputPath.value.trim());
      formData.append('format', outputFormat);
      formData.append('quality', outputQuality);
      formData.append('custom_name', customName.value.trim());

      try {
        const res  = await fetch('/split', { method: 'POST', body: formData });
        const data = await res.json();
        if (!res.ok || data.error) {
          showResult(
            '<div class="result-title">Error on ' + escapeHtml(file.name) + '</div>' +
            '<div>' + escapeHtml(data.error || 'Unknown error') + '</div>', 'error'
          );
          splitBtn.disabled = false;
          splitBtn.textContent = 'Split & Save';
          return;
        }
        allSaved.push({ files: data.files, dir: data.output_dir });
        if (data.output_dir) { addRecentFolder(data.output_dir); renderRecentPills(); }
      } catch (err) {
        showResult('<div class="result-title">Network error</div><div>' +
          escapeHtml(err.message) + '</div>', 'error');
        splitBtn.disabled = false;
        splitBtn.textContent = 'Split & Save';
        return;
      }
    }

    const allFiles = allSaved.reduce(function (acc, s) { return acc.concat(s.files); }, []);
    const dir      = allSaved[0] && allSaved[0].dir;
    const tags     = allFiles.slice(0, 6).map(function (f) {
      return '<code>' + escapeHtml(f.split('/').pop()) + '</code>';
    }).join(' ') + (allFiles.length > 6 ? ' …' : '');
    const dirHint  = dir
      ? '<div style="margin-top:4px;font-size:0.78rem;color:#4b7a5a">→ ' + escapeHtml(dir) + '</div>'
      : '';
    showResult('<div class="result-title">Saved ' + allFiles.length + ' file' +
      (allFiles.length !== 1 ? 's' : '') + '</div>' +
      '<div class="result-files">' + tags + dirHint + '</div>', 'success');

    splitBtn.disabled = false;
    splitBtn.textContent = 'Split & Save';
  });

  // ── Browser download ─────────────────────────────────────────────────────
  downloadBtn.addEventListener('click', function () {
    if (!currentFiles.length || !previewImg.naturalWidth) return;
    const iw     = previewImg.naturalWidth;
    const ih     = previewImg.naturalHeight;
    const labels = getPieceLabels();
    const ext    = outputFormat === 'jpg' ? 'jpg' : outputFormat;
    const mime   = outputFormat === 'jpg'  ? 'image/jpeg'
                 : outputFormat === 'webp' ? 'image/webp' : 'image/png';
    const q      = outputFormat !== 'png' ? outputQuality / 100 : undefined;

    currentFiles.forEach(function (file) {
      const base = customName.value.trim() || file.name.replace(/\.[^.]+$/, '');
      // We can only canvas-crop the currently displayed image;
      // for batch, load each file into a temporary Image element
      const tempImg = new Image();
      const objUrl  = URL.createObjectURL(file);
      tempImg.onload = function () {
        let delayOffset = 0;
        URL.revokeObjectURL(objUrl);
        const fw = tempImg.naturalWidth;
        const fh = tempImg.naturalHeight;
        getPieceBounds().forEach(function (piece, i) {
          const canvas = document.createElement('canvas');
          canvas.width  = Math.max(1, Math.round(fw * piece.w));
          canvas.height = Math.max(1, Math.round(fh * piece.h));
          canvas.getContext('2d').drawImage(tempImg,
            piece.x * fw, piece.y * fh, canvas.width, canvas.height,
            0, 0, canvas.width, canvas.height
          );
          const d = delayOffset;
          delayOffset += 100;
          setTimeout(function () {
            canvas.toBlob(function (blob) {
              if (!blob) return;
              const url = URL.createObjectURL(blob);
              const a   = document.createElement('a');
              a.href     = url;
              a.download = base + '.' + labels[i] + '.' + ext;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              URL.revokeObjectURL(url);
            }, mime, q);
          }, d);
        });
      };
      tempImg.src = objUrl;
    });
  });

})();
