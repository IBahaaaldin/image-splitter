(function () {
  'use strict';

  // ── Element references ──────────────────────────────────────────────────
  const dropZone    = document.getElementById('dropZone');
  const fileInput   = document.getElementById('fileInput');
  const previewArea = document.getElementById('previewArea');
  const previewWrap = document.getElementById('previewWrap');
  const previewImg  = document.getElementById('previewImg');
  const splitHandle = document.getElementById('splitHandle');
  const splitPill   = document.getElementById('splitPill');
  const controls    = document.getElementById('controls');
  const cutRange    = document.getElementById('cutRange');
  const cutDisplay  = document.getElementById('cutDisplay');
  const resultBanner = document.getElementById('resultBanner');
  const actionRow   = document.getElementById('actionRow');
  const splitBtn       = document.getElementById('splitBtn');
  const resetBtn       = document.getElementById('resetBtn');
  const outputPathRow  = document.getElementById('outputPathRow');
  const outputPath     = document.getElementById('outputPath');
  const radioPills     = document.querySelectorAll('.radio-pill');

  let currentFile = null;
  let keepSide = 'left';
  let isDraggingHandle = false;

  // ── Helpers ──────────────────────────────────────────────────────────────
  function showPanel(el) { el.hidden = false; }
  function hidePanel(el) { el.hidden = true; }

  function setPercent(pct) {
    pct = Math.max(10, Math.min(90, Math.round(pct)));
    cutRange.value = pct;
    cutDisplay.textContent = pct + '%';
    splitPill.textContent = pct + '%';
    splitHandle.style.left = pct + '%';
    splitHandle.setAttribute('aria-valuenow', pct);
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

  // ── File selection ────────────────────────────────────────────────────────
  function loadFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    currentFile = file;
    const url = URL.createObjectURL(file);
    previewImg.onload = function () { URL.revokeObjectURL(url); };
    previewImg.src = url;
    previewImg.alt = file.name;
    hidePanel(dropZone);
    showPanel(previewArea);
    showPanel(controls);
    showPanel(outputPathRow);
    showPanel(actionRow);
    hideResult();
    setPercent(50);
  }

  // Drop zone — click
  dropZone.addEventListener('click', function () { fileInput.click(); });
  dropZone.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
  });
  fileInput.addEventListener('change', function () {
    if (fileInput.files[0]) loadFile(fileInput.files[0]);
  });

  // Drop zone — drag-and-drop
  dropZone.addEventListener('dragover', function (e) {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });
  dropZone.addEventListener('dragleave', function (e) {
    if (!dropZone.contains(e.relatedTarget)) {
      dropZone.classList.remove('drag-over');
    }
  });
  dropZone.addEventListener('drop', function (e) {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file) loadFile(file);
  });

  // ── Split-line drag (mouse + touch) ───────────────────────────────────────
  function handlePosFromEvent(e) {
    const rect = previewWrap.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    return pct;
  }

  splitHandle.addEventListener('mousedown', function (e) {
    e.preventDefault();
    isDraggingHandle = true;
  });
  splitHandle.addEventListener('touchstart', function (e) {
    isDraggingHandle = true;
  }, { passive: true });

  document.addEventListener('mousemove', function (e) {
    if (!isDraggingHandle) return;
    setPercent(handlePosFromEvent(e));
  });
  document.addEventListener('touchmove', function (e) {
    if (!isDraggingHandle) return;
    setPercent(handlePosFromEvent(e));
  }, { passive: true });

  document.addEventListener('mouseup',    function () { isDraggingHandle = false; });
  document.addEventListener('touchend',   function () { isDraggingHandle = false; });
  document.addEventListener('touchcancel', function () { isDraggingHandle = false; });

  // Keyboard control for split handle
  splitHandle.addEventListener('keydown', function (e) {
    const cur = parseInt(cutRange.value, 10);
    if (e.key === 'ArrowLeft')  { e.preventDefault(); setPercent(cur - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); setPercent(cur + 1); }
  });

  // Range slider syncs with handle
  cutRange.addEventListener('input', function () {
    setPercent(parseInt(this.value, 10));
  });

  // ── Radio pills ────────────────────────────────────────────────────────────
  radioPills.forEach(function (pill) {
    pill.addEventListener('click', function () {
      radioPills.forEach(function (p) { p.classList.remove('active'); });
      pill.classList.add('active');
      keepSide = pill.dataset.value;
    });
  });

  // ── Reset ──────────────────────────────────────────────────────────────────
  resetBtn.addEventListener('click', function () {
    currentFile = null;
    fileInput.value = '';
    previewImg.src = '';
    previewImg.alt = '';
    hidePanel(previewArea);
    hidePanel(controls);
    hidePanel(outputPathRow);
    hidePanel(actionRow);
    hideResult();
    showPanel(dropZone);
    radioPills.forEach(function (p, i) {
      p.classList.toggle('active', i === 0);
    });
    keepSide = 'left';
  });

  // ── Split & Save ───────────────────────────────────────────────────────────
  splitBtn.addEventListener('click', async function () {
    if (!currentFile) return;

    splitBtn.disabled = true;
    splitBtn.textContent = 'Saving…';
    hideResult();

    const formData = new FormData();
    formData.append('image', currentFile);
    formData.append('cut_percent', cutRange.value);
    formData.append('keep_side', keepSide);
    formData.append('output_path', outputPath.value.trim());

    try {
      const res = await fetch('/split', { method: 'POST', body: formData });
      const data = await res.json();

      if (!res.ok || data.error) {
        showResult(
          '<div class="result-title">Something went wrong</div><div>' +
          escapeHtml(data.error || 'Unknown error') + '</div>',
          'error'
        );
      } else {
        const files = Array.isArray(data.files) ? data.files : [];
        const fileTags = files
          .map(function (f) { return '<code>' + escapeHtml(f.split('/').pop()) + '</code>'; })
          .join(' ');
        const dirHint = data.output_dir
          ? '<div style="margin-top:4px;font-size:0.78rem;color:#4b7a5a">→ ' + escapeHtml(data.output_dir) + '</div>'
          : '';
        showResult(
          '<div class="result-title">Saved successfully</div>' +
          '<div class="result-files">' + fileTags + dirHint + '</div>',
          'success'
        );
      }
    } catch (err) {
      showResult(
        '<div class="result-title">Network error</div>' +
        '<div>' + escapeHtml(err.message) + '</div>',
        'error'
      );
    } finally {
      splitBtn.disabled = false;
      splitBtn.textContent = 'Split & Save';
    }
  });

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

})();
