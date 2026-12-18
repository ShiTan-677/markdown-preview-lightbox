// Markdown Preview Lightbox
// Click an image / SVG / Mermaid diagram in the built-in Markdown preview to
// open a zoomable, pannable lightbox. Runs inside the preview webview.
// Zero dependencies. MIT License.
(function () {
  'use strict';

  if (window.__markdownPreviewLightbox) return;
  window.__markdownPreviewLightbox = true;

  // ---------------------------------------------------------------------------
  // Config
  // ---------------------------------------------------------------------------
  const MIN_IMG_SIZE = 24; // px, smaller rendered images (icons) are ignored
  const MIN_SVG_SIZE = 48; // px, smaller inline SVGs (icons) are ignored
  const BUTTON_ZOOM_STEP = 1.25;
  const OPEN_DBLCLICK_GUARD_MS = 400;
  const PIXELATED_FROM_SCALE = 4;
  const STAGE_PADDING = 24;
  const TOOLBAR_SPACE = 64; // bottom space reserved for the toolbar
  const CAPTION_SPACE = 32; // extra bottom space when a caption is shown

  const isZh = /^zh\b/i.test(navigator.language || '');
  const T = isZh
    ? {
        prev: '上一张 (←)', next: '下一张 (→)', zoomOut: '缩小 (-)', zoomIn: '放大 (+)',
        actual: '原始大小 100% (1)', reset: '适应窗口并重置 (0)', rotL: '向左旋转 (Shift+R)',
        rotR: '向右旋转 (R)', close: '关闭 (Esc)', dialog: '图片查看器',
      }
    : {
        prev: 'Previous (←)', next: 'Next (→)', zoomOut: 'Zoom out (-)', zoomIn: 'Zoom in (+)',
        actual: 'Actual size 100% (1)', reset: 'Fit & reset (0)', rotL: 'Rotate left (Shift+R)',
        rotR: 'Rotate right (R)', close: 'Close (Esc)', dialog: 'Image viewer',
      };

  const ICONS = {
    prev: '<path d="M15 18l-6-6 6-6"/>',
    next: '<path d="M9 18l6-6-6-6"/>',
    zoomOut: '<circle cx="11" cy="11" r="7"/><path d="M8 11h6M20 20l-4-4"/>',
    zoomIn: '<circle cx="11" cy="11" r="7"/><path d="M8 11h6M11 8v6M20 20l-4-4"/>',
    reset: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    rotL: '<path d="M3 12a9 9 0 1 0 2.64-6.36L3 8.27"/><path d="M3 3v5.27h5.27"/>',
    rotR: '<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8.27"/><path d="M21 3v5.27h-5.27"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
  };

  // ---------------------------------------------------------------------------
  // Eligibility
  // ---------------------------------------------------------------------------
  function outermostSvg(svg) {
    let s = svg;
    while (s.parentElement) {
      const up = s.parentElement.closest('svg');
      if (!up) break;
      s = up;
    }
    return s;
  }

  function isInsideOverlay(el) {
    return !!el.closest('.mpl-overlay');
  }

  function isEligibleImg(img) {
    if (!img.closest('.markdown-body') || isInsideOverlay(img)) return false;
    if (img.closest('a[href]')) return false; // keep links working
    const r = img.getBoundingClientRect();
    if (r.width < MIN_IMG_SIZE && r.height < MIN_IMG_SIZE) return false;
    return true;
  }

  function isMermaidSvg(svg) {
    return !!svg.closest('.mermaid, [class*="mermaid"]') || /^mermaid/i.test(svg.id || '');
  }

  function isEligibleSvg(svg) {
    if (!svg.closest('.markdown-body') || isInsideOverlay(svg)) return false;
    if (svg !== outermostSvg(svg)) return false;
    if (svg.closest('a[href], button, .katex, .MathJax, mjx-container, .code-copy')) return false;
    if (isMermaidSvg(svg)) return true;
    const r = svg.getBoundingClientRect();
    return r.width >= MIN_SVG_SIZE && r.height >= MIN_SVG_SIZE;
  }

  function isEligible(el) {
    if (el instanceof HTMLImageElement) return isEligibleImg(el);
    if (el instanceof SVGSVGElement) return isEligibleSvg(el);
    return false;
  }

  function targetFromEvent(target) {
    if (!(target instanceof Element)) return null;
    if (!target.closest('.markdown-body') || isInsideOverlay(target)) return null;
    const img = target.closest('img');
    if (img) return isEligibleImg(img) ? img : null;
    const svg = target.closest('svg');
    if (svg) {
      const outer = outermostSvg(svg);
      return isEligibleSvg(outer) ? outer : null;
    }
    return null;
  }

  function collectItems() {
    return Array.from(document.querySelectorAll('.markdown-body img, .markdown-body svg')).filter(isEligible);
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function el(tag, cls, attrs) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }

  function iconButton(name, title, onClick) {
    const b = el('button', 'mpl-btn mpl-btn-' + name, { type: 'button', title, 'aria-label': title });
    b.innerHTML =
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      ICONS[name] +
      '</svg>';
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick();
    });
    return b;
  }

  function previewBackground() {
    const pick = (node) => (node ? getComputedStyle(node).backgroundColor : '');
    const transparent = (c) => !c || c === 'transparent' || /rgba\(.*,\s*0\)$/.test(c);
    let c = pick(document.body);
    if (transparent(c)) c = pick(document.documentElement);
    if (transparent(c)) c = 'var(--vscode-editor-background, #ffffff)';
    return c;
  }

  // Chromium: precise (trackpad) deltas satisfy wheelDeltaY === -3 * deltaY.
  function isTrackpadWheel(e) {
    if (e.deltaMode !== 0) return false;
    if (e.deltaX !== 0 && !e.shiftKey) return true;
    const wd = e.wheelDeltaY;
    if (typeof wd === 'number' && wd !== 0) return wd === -3 * e.deltaY;
    return !Number.isInteger(e.deltaY) ? false : Math.abs(e.deltaY) < 50;
  }

  // ---------------------------------------------------------------------------
  // Viewer
  // ---------------------------------------------------------------------------
  let ui = null; // DOM refs, built lazily
  let st = null; // viewer state while open

  function buildUI() {
    const overlay = el('div', 'mpl-overlay', { role: 'dialog', 'aria-modal': 'true', 'aria-label': T.dialog, tabindex: '-1' });
    const stage = el('div', 'mpl-stage');
    const content = el('div', 'mpl-content');
    stage.appendChild(content);

    const caption = el('div', 'mpl-caption');

    const toolbar = el('div', 'mpl-toolbar', { role: 'toolbar' });
    const prev = iconButton('prev', T.prev, () => go(-1));
    const counter = el('span', 'mpl-counter');
    const next = iconButton('next', T.next, () => go(1));
    const navGroup = el('div', 'mpl-group mpl-nav');
    navGroup.append(prev, counter, next);

    const zoomOut = iconButton('zoomOut', T.zoomOut, () => zoomCenter(1 / BUTTON_ZOOM_STEP));
    const pct = el('button', 'mpl-btn mpl-pct', { type: 'button', title: T.actual, 'aria-label': T.actual });
    pct.addEventListener('click', (e) => {
      e.stopPropagation();
      actualSize();
    });
    const zoomIn = iconButton('zoomIn', T.zoomIn, () => zoomCenter(BUTTON_ZOOM_STEP));
    const zoomGroup = el('div', 'mpl-group');
    zoomGroup.append(zoomOut, pct, zoomIn);

    const rotL = iconButton('rotL', T.rotL, () => rotate(-90));
    const rotR = iconButton('rotR', T.rotR, () => rotate(90));
    const reset = iconButton('reset', T.reset, () => resetView(true));
    const viewGroup = el('div', 'mpl-group');
    viewGroup.append(rotL, rotR, reset);

    const close = iconButton('close', T.close, () => closeViewer());
    const closeGroup = el('div', 'mpl-group');
    closeGroup.append(close);

    toolbar.append(navGroup, zoomGroup, viewGroup, closeGroup);
    overlay.append(stage, caption, toolbar);

    // Keep every interaction inside the overlay away from the preview's own
    // document-level handlers (e.g. double-click-to-switch-to-editor).
    for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'contextmenu']) {
      overlay.addEventListener(type, (e) => e.stopPropagation());
    }
    toolbar.addEventListener('pointerdown', (e) => e.stopPropagation());
    toolbar.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); }, { passive: false });

    stage.addEventListener('wheel', onWheel, { passive: false });
    stage.addEventListener('pointerdown', onPointerDown);
    stage.addEventListener('pointermove', onPointerMove);
    stage.addEventListener('pointerup', onPointerUp);
    stage.addEventListener('pointercancel', onPointerUp);
    stage.addEventListener('dblclick', onDblClick);
    stage.addEventListener('dragstart', (e) => e.preventDefault());

    ui = { overlay, stage, content, caption, toolbar, prev, next, counter, navGroup, pct };
    return ui;
  }

  function openViewer(target) {
    if (!ui) buildUI();
    let items = collectItems();
    let index = items.indexOf(target);
    if (index < 0) {
      items = [target];
      index = 0;
    }
    st = {
      items, index, w: 1, h: 1, scale: 1, fit: 1, tx: 0, ty: 0, rot: 0, fitMode: true,
      raster: true, drag: null, openedAt: performance.now(),
      lastFocus: document.activeElement, bodyOverflow: document.body.style.overflow,
    };
    document.body.appendChild(ui.overlay);
    document.body.style.overflow = 'hidden';
    ui.overlay.classList.remove('mpl-closing');
    requestAnimationFrame(() => ui.overlay.classList.add('mpl-open'));
    ui.overlay.focus({ preventScroll: true });
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onResize);
    show(index);
  }

  function closeViewer() {
    if (!st) return;
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('resize', onResize);
    document.body.style.overflow = st.bodyOverflow;
    const lastFocus = st.lastFocus;
    st = null;
    ui.overlay.classList.remove('mpl-open');
    ui.overlay.remove();
    ui.content.replaceChildren();
    if (lastFocus && typeof lastFocus.focus === 'function') {
      try { lastFocus.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
    }
  }

  function show(index) {
    if (!st) return;
    st.index = clamp(index, 0, st.items.length - 1);
    const src = st.items[st.index];
    const content = ui.content;
    content.replaceChildren();
    content.style.background = previewBackground();
    st.rot = 0;

    let caption = '';
    if (src instanceof HTMLImageElement) {
      st.raster = !/\.svg(\?|#|$)/i.test(src.currentSrc || src.src);
      caption = src.getAttribute('alt') || src.getAttribute('title') || '';
      st.hasCaption = !!caption;
      const img = new Image();
      img.decoding = 'async';
      img.draggable = false;
      img.alt = src.alt || '';
      img.src = src.currentSrc || src.src;
      content.appendChild(img);
      const r = src.getBoundingClientRect();
      const setDims = (w, h) => {
        if (!st) return;
        st.w = w || r.width || 300;
        st.h = h || r.height || 150;
        img.style.width = st.w + 'px';
        img.style.height = st.h + 'px';
        resetView(false, true);
      };
      if (src.complete && src.naturalWidth > 0) {
        setDims(src.naturalWidth, src.naturalHeight);
      } else {
        setDims(r.width, r.height);
        img.addEventListener('load', () => {
          if (st && content.contains(img)) setDims(img.naturalWidth, img.naturalHeight);
        }, { once: true });
      }
    } else {
      st.raster = false;
      const r = src.getBoundingClientRect();
      const vb = src.viewBox && src.viewBox.baseVal;
      let w = vb && vb.width > 0 ? vb.width : r.width;
      let h = vb && vb.height > 0 ? vb.height : r.height;
      if (!(w > 0 && h > 0)) { w = 300; h = 150; }
      const clone = src.cloneNode(true);
      clone.setAttribute('width', String(w));
      clone.setAttribute('height', String(h));
      clone.style.maxWidth = 'none';
      clone.style.maxHeight = 'none';
      clone.style.width = w + 'px';
      clone.style.height = h + 'px';
      clone.style.cursor = '';
      content.appendChild(clone);
      const label = src.getAttribute('aria-label') || (src.querySelector('title') || {}).textContent || '';
      caption = label.trim();
      st.hasCaption = !!caption;
      st.w = w;
      st.h = h;
      resetView(false, true);
    }

    ui.caption.textContent = caption;
    ui.caption.hidden = !caption;
    const many = st.items.length > 1;
    ui.navGroup.hidden = !many;
    ui.counter.textContent = st.index + 1 + ' / ' + st.items.length;
    ui.prev.disabled = st.index === 0;
    ui.next.disabled = st.index === st.items.length - 1;
  }

  function go(delta) {
    if (!st) return;
    const i = st.index + delta;
    if (i < 0 || i >= st.items.length) return;
    show(i);
  }

  // ----- geometry ------------------------------------------------------------
  function bottomSpace() {
    return TOOLBAR_SPACE + (st && st.hasCaption ? CAPTION_SPACE : 0);
  }

  function viewport() {
    const W = ui.stage.clientWidth || window.innerWidth;
    const H = ui.stage.clientHeight || window.innerHeight;
    return { W, H, cx: W / 2, cy: (H - bottomSpace()) / 2 };
  }

  function computeFit() {
    const { W, H } = viewport();
    const availW = Math.max(40, W - STAGE_PADDING * 2);
    const availH = Math.max(40, H - STAGE_PADDING * 2 - bottomSpace());
    const turned = Math.abs(st.rot % 180) === 90;
    const w = turned ? st.h : st.w;
    const h = turned ? st.w : st.h;
    const f = Math.min(availW / w, availH / h);
    // Never upscale raster images on fit; vector graphics may grow (up to 4x).
    return st.raster ? Math.min(1, f) : Math.min(4, f);
  }

  function limits() {
    return { min: Math.min(st.fit, 1) * 0.2, max: Math.max(st.fit, 1) * 40 };
  }

  function apply(animate) {
    if (!st) return;
    const c = ui.content;
    c.classList.toggle('mpl-anim', !!animate);
    c.style.transform =
      'translate(' + (st.tx - st.w / 2) + 'px,' + (st.ty - st.h / 2) + 'px) ' +
      'rotate(' + st.rot + 'deg) scale(' + st.scale + ')';
    c.classList.toggle('mpl-pixelated', st.raster && st.scale >= PIXELATED_FROM_SCALE);
    ui.pct.textContent = Math.round(st.scale * 100) + '%';
  }

  function resetView(animate, keepRotation) {
    if (!st) return;
    if (!keepRotation) st.rot = 0;
    st.fit = computeFit();
    st.scale = st.fit;
    const { cx, cy } = viewport();
    st.tx = cx;
    st.ty = cy;
    st.fitMode = true;
    apply(animate);
  }

  function zoomTo(newScale, mx, my, animate) {
    if (!st) return;
    const { min, max } = limits();
    const s = clamp(newScale, min, max);
    const k = s / st.scale;
    st.tx = mx - (mx - st.tx) * k;
    st.ty = my - (my - st.ty) * k;
    st.scale = s;
    st.fitMode = false;
    apply(animate);
  }

  function zoomCenter(factor) {
    if (!st) return;
    const { cx, cy } = viewport();
    zoomTo(st.scale * factor, cx, cy, true);
  }

  function actualSize(mx, my) {
    if (!st) return;
    const { cx, cy } = viewport();
    zoomTo(1, mx == null ? cx : mx, my == null ? cy : my, true);
  }

  function rotate(deg) {
    if (!st) return;
    st.rot += deg;
    if (st.fitMode) {
      st.fit = computeFit();
      st.scale = st.fit;
      const { cx, cy } = viewport();
      st.tx = cx;
      st.ty = cy;
    }
    apply(true);
  }

  // ----- events --------------------------------------------------------------
  function onWheel(e) {
    if (!st) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey) {
      // Trackpad pinch (reported as ctrl+wheel) or Cmd/Ctrl + mouse wheel.
      const d = clamp(e.deltaY * (e.deltaMode === 1 ? 16 : 1), -60, 60);
      zoomTo(st.scale * Math.exp(-d * 0.01), e.clientX, e.clientY, false);
      return;
    }
    if (isTrackpadWheel(e)) {
      st.tx -= e.deltaX;
      st.ty -= e.deltaY;
      st.fitMode = false;
      apply(false);
      return;
    }
    const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 600 : 1;
    const d = clamp((e.deltaY || e.deltaX) * unit, -300, 300);
    zoomTo(st.scale * Math.exp(-d * 0.002), e.clientX, e.clientY, false);
  }

  function onPointerDown(e) {
    if (!st || e.button !== 0) return;
    st.drag = {
      id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY,
      moved: false, onBackdrop: !ui.content.contains(e.target),
    };
    try { ui.stage.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    st.lastDownOnContent = !st.drag.onBackdrop;
    ui.stage.classList.add('mpl-grabbing');
    e.preventDefault();
  }

  function onPointerMove(e) {
    const d = st && st.drag;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    d.x = e.clientX;
    d.y = e.clientY;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 4) d.moved = true;
    if (d.moved) {
      st.tx += dx;
      st.ty += dy;
      st.fitMode = false;
      apply(false);
    }
  }

  function onPointerUp(e) {
    const d = st && st.drag;
    if (!d || d.id !== e.pointerId) return;
    st.drag = null;
    ui.stage.classList.remove('mpl-grabbing');
    try { ui.stage.releasePointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    // Ignore the second click of the double-click that opened the viewer.
    const justOpened = performance.now() - st.openedAt < OPEN_DBLCLICK_GUARD_MS;
    if (e.type === 'pointerup' && !d.moved && d.onBackdrop && !justOpened) closeViewer();
  }

  function onDblClick(e) {
    e.preventDefault();
    e.stopPropagation();
    if (!st) return;
    if (performance.now() - st.openedAt < OPEN_DBLCLICK_GUARD_MS) return;
    // With pointer capture the dblclick target is the stage, so use where the
    // last pointerdown landed instead of e.target.
    if (!st.lastDownOnContent) return;
    const atFit = Math.abs(st.scale - st.fit) < 0.001;
    if (atFit) {
      const target = st.fit < 0.999 ? 1 : Math.min(st.fit * 2, limits().max);
      zoomTo(target, e.clientX, e.clientY, true);
    } else {
      resetView(true, true);
    }
  }

  function onKeyDown(e) {
    if (!st) return;
    if (e.metaKey || e.ctrlKey || e.altKey) {
      if (e.key === 'Escape') closeViewer();
      return;
    }
    let handled = true;
    switch (e.key) {
      case 'Escape': closeViewer(); break;
      case 'ArrowLeft': go(-1); break;
      case 'ArrowRight': go(1); break;
      case '+': case '=': zoomCenter(BUTTON_ZOOM_STEP); break;
      case '-': case '_': zoomCenter(1 / BUTTON_ZOOM_STEP); break;
      case '0': resetView(true); break;
      case '1': actualSize(); break;
      case 'r': case 'R': rotate(e.shiftKey ? -90 : 90); break;
      default: handled = false;
    }
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  function onResize() {
    if (!st) return;
    if (st.fitMode) {
      resetView(false, true);
    } else {
      st.fit = computeFit();
      apply(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Entry: a single delegated listener survives every preview re-render.
  // ---------------------------------------------------------------------------
  document.addEventListener('click', (e) => {
    if (st || e.button !== 0 || e.defaultPrevented) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const target = targetFromEvent(e.target);
    if (!target) return;
    e.preventDefault();
    e.stopPropagation();
    openViewer(target);
  });
})();
