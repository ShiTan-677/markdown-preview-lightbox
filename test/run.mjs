// Headless end-to-end test for the lightbox, using the locally installed Chrome.
// Usage: npm install && npm test   (set CHROME_PATH to override the browser)
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = pathToFileURL(path.join(here, 'fixture.html')).href;
const shotDir = path.join(here, 'screenshots');
fs.mkdirSync(shotDir, { recursive: true });

const candidates = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].filter(Boolean);
const executablePath = candidates.find((p) => fs.existsSync(p));
if (!executablePath) throw new Error('Chrome not found; set CHROME_PATH');

let failures = 0;
function check(name, cond, extra = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
  if (!cond) failures++;
}
const near = (a, b, eps = 1) => Math.abs(a - b) <= eps;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--allow-file-access-from-files', ...(process.env.CI ? ['--no-sandbox'] : [])] });
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 800, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(fixture, { waitUntil: 'load' });
await page.waitForFunction(() => window.__markdownPreviewLightbox === true);
await page.waitForFunction(() => document.getElementById('big').naturalWidth === 2400);

// Read viewer geometry from the DOM.
async function state() {
  return page.evaluate(() => {
    const ov = document.querySelector('.mpl-overlay');
    if (!ov || !ov.isConnected) return { open: false };
    const c = ov.querySelector('.mpl-content');
    const m = /translate\(([-\d.e]+)px,\s*([-\d.e]+)px\) rotate\(([-\d.e]+)deg\) scale\(([-\d.e]+)\)/.exec(c.style.transform);
    const child = c.firstElementChild;
    const w = parseFloat(child.style.width);
    const h = parseFloat(child.style.height);
    const [x, y, rot, s] = m ? m.slice(1).map(Number) : [NaN, NaN, NaN, NaN];
    return {
      open: true, kind: child.tagName.toLowerCase(), w, h, scale: s, rot,
      cx: x + w / 2, cy: y + h / 2,
      pct: ov.querySelector('.mpl-pct').textContent,
      counter: ov.querySelector('.mpl-counter').textContent,
      navHidden: ov.querySelector('.mpl-nav').hidden,
      caption: ov.querySelector('.mpl-caption').textContent,
      pixelated: c.classList.contains('mpl-pixelated'),
      overflow: document.body.style.overflow,
    };
  });
}
async function wheel(opts) {
  await page.evaluate((o) => {
    const ev = new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: o.x, clientY: o.y,
      deltaX: o.dx || 0, deltaY: o.dy || 0, deltaMode: o.mode || 0, ctrlKey: !!o.ctrl });
    if (o.wheelDeltaY !== undefined) Object.defineProperty(ev, 'wheelDeltaY', { value: o.wheelDeltaY });
    document.elementFromPoint(o.x, o.y).dispatchEvent(ev);
  }, opts);
}
async function centerOf(sel) {
  return page.evaluate((s) => {
    document.querySelector(s).scrollIntoView({ block: 'center' });
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, sel);
}

// 1. Non-eligible targets do not open.
let p = await centerOf('#tiny');
await page.mouse.click(p.x, p.y);
check('tiny icon does not open', !(await state()).open);
await page.evaluate(() => document.querySelector('#linked').closest('a').addEventListener('click', (e) => e.preventDefault()));
p = await centerOf('#linked');
await page.mouse.click(p.x, p.y);
check('linked image does not open', !(await state()).open);

// 2. Click big image opens, fit-to-window.
p = await centerOf('#big');
await page.mouse.click(p.x, p.y);
await sleep(250);
let s = await state();
const availW = 1200 - 48, availH = 800 - 48 - 64 - 32; // toolbar + caption
const expectedFit = Math.min(1, availW / 2400, availH / 1600);
check('click opens overlay', s.open && s.kind === 'img');
check('natural size used', s.w === 2400 && s.h === 1600, `${s.w}x${s.h}`);
check('fit scale', near(s.scale, expectedFit, 0.001), `${s.scale} vs ${expectedFit}`);
check('counter shows 1 / 3', s.counter === '1 / 3', s.counter);
check('caption from alt', s.caption === 'Big raster chart', s.caption);
check('body scroll locked', s.overflow === 'hidden');
await page.screenshot({ path: path.join(shotDir, '01-open-fit.png') });

// 3. Pinch (ctrl+wheel) zooms around the cursor; the image point under the cursor stays put.
const before = await state();
const px = 800, py = 300;
const imgPt = (st) => ({ u: (px - st.cx) / st.scale, v: (py - st.cy) / st.scale });
const u0 = imgPt(before);
for (let i = 0; i < 10; i++) await wheel({ x: px, y: py, dy: -10, ctrl: true });
s = await state();
const u1 = imgPt(s);
check('pinch zoom in', s.scale > before.scale * 2, `${before.scale.toFixed(3)} -> ${s.scale.toFixed(3)}`);
check('zoom anchored at cursor', near(u0.u, u1.u, 0.5) && near(u0.v, u1.v, 0.5));

// 4. Trackpad two-finger scroll pans (wheelDeltaY === -3 * deltaY).
const b4 = await state();
await wheel({ x: px, y: py, dx: 30, dy: 40, wheelDeltaY: -120 });
s = await state();
check('trackpad scroll pans', near(s.cx, b4.cx - 30) && near(s.cy, b4.cy - 40) && near(s.scale, b4.scale, 1e-9));

// 5. Mouse wheel (wheelDeltaY not -3x deltaY) zooms.
const b5 = await state();
await wheel({ x: px, y: py, dy: 100, wheelDeltaY: -120 });
s = await state();
check('mouse wheel zooms out', s.scale < b5.scale, `${b5.scale.toFixed(3)} -> ${s.scale.toFixed(3)}`);
await wheel({ x: px, y: py, dy: 3, mode: 1 });
check('line-mode wheel zooms', (await state()).scale < s.scale);

// 6. Drag pans.
const b6 = await state();
await page.mouse.move(600, 350);
await page.mouse.down();
await page.mouse.move(650, 380, { steps: 5 });
await page.mouse.move(700, 420, { steps: 5 });
await page.mouse.up();
s = await state();
check('drag pans', near(s.cx, b6.cx + 100) && near(s.cy, b6.cy + 70), `${(s.cx - b6.cx).toFixed(1)},${(s.cy - b6.cy).toFixed(1)}`);
check('still open after drag', s.open);

// 7. Reset (0), then double-click toggles 100% <-> fit, and never reaches the preview's dblclick handler.
await page.keyboard.press('0');
await sleep(250);
s = await state();
check('key 0 resets to fit', near(s.scale, expectedFit, 0.001));
await page.mouse.click(600, 330, { count: 2 });
await sleep(250);
s = await state();
check('dblclick -> 100%', near(s.scale, 1, 1e-6), s.pct);
check('pixelated off at 100%', !s.pixelated);
await page.mouse.click(600, 330, { count: 2 });
await sleep(250);
s = await state();
check('dblclick again -> fit', near(s.scale, expectedFit, 0.001));
check('preview dblclick handler not triggered', (await page.evaluate(() => window.__previewDblClicks)) === 0);

// 8. Toolbar buttons.
await page.click('.mpl-btn-zoomIn');
await sleep(250);
check('zoom-in button', near((await state()).scale, expectedFit * 1.25, 0.001));
await page.click('.mpl-pct');
await sleep(250);
check('percent button -> 100%', (await state()).pct === '100%');
await page.click('.mpl-btn-rotR');
await sleep(250);
check('rotate right button', (await state()).rot === 90);
await page.keyboard.press('R');
await sleep(250);
check('R key rotates', (await state()).rot === 180);
await page.click('.mpl-btn-reset');
await sleep(250);
s = await state();
check('reset button -> rot 0 + fit', s.rot === 0 && near(s.scale, expectedFit, 0.001));
for (let i = 0; i < 40; i++) await wheel({ x: 600, y: 350, dy: -50, ctrl: true });
s = await state();
check('pixelated at high zoom', s.pixelated, s.pct);
await page.keyboard.press('0');
await sleep(250);

// 9. Arrow navigation through image, Mermaid SVG and second image.
await page.keyboard.press('ArrowRight');
await sleep(250);
s = await state();
check('ArrowRight -> mermaid svg', s.kind === 'svg' && s.counter === '2 / 3', `${s.kind} ${s.counter}`);
check('svg uses viewBox size', s.w === 800 && s.h === 300, `${s.w}x${s.h}`);
check('svg may upscale on fit', s.scale > 1, String(s.scale));
check('svg caption from aria-label', s.caption === 'Flow diagram');
await page.screenshot({ path: path.join(shotDir, '02-mermaid.png') });
await page.click('.mpl-btn-next');
await sleep(250);
s = await state();
check('next button -> third', s.counter === '3 / 3' && s.kind === 'img');
check('next disabled at end', await page.$eval('.mpl-btn-next', (b) => b.disabled));
await page.keyboard.press('ArrowLeft');
await page.keyboard.press('ArrowLeft');
await page.keyboard.press('ArrowLeft');
check('ArrowLeft clamps at first', (await state()).counter === '1 / 3');

// 10. Esc closes, focus/scroll restored.
await page.keyboard.press('Escape');
s = await state();
check('Esc closes', !s.open);
check('body scroll restored', (await page.evaluate(() => document.body.style.overflow)) === '');

// 11. Backdrop click closes (but not right after opening, as part of a double-click).
p = await centerOf('#second');
await page.mouse.click(p.x, p.y);
await sleep(500);
await page.mouse.click(30, 30);
check('backdrop click closes', !(await state()).open);
p = await centerOf('#second');
await page.mouse.click(p.x, p.y, { count: 2 });
s = await state();
check('double-click on preview image opens viewer and keeps it open', s.open && near(s.scale, 1, 1e-6), JSON.stringify(s));
check('that double-click does not reach the preview handler', (await page.evaluate(() => window.__previewDblClicks)) === 0);
await page.keyboard.press('Escape');

// 12. Mermaid click opens directly; works after the preview replaces .markdown-body.
p = await centerOf('.mermaid svg text');
await page.mouse.click(p.x, p.y);
s = await state();
check('click on mermaid text opens svg', s.open && s.kind === 'svg');
await page.keyboard.press('Escape');
await page.evaluate(() => {
  const old = document.querySelector('.markdown-body');
  const fresh = old.cloneNode(true);
  old.replaceWith(fresh);
  window.dispatchEvent(new CustomEvent('vscode.markdown.updateContent'));
});
await sleep(300);
p = await centerOf('#second');
await page.mouse.click(p.x, p.y);
s = await state();
check('works after preview re-render', s.open && s.counter === '3 / 3', JSON.stringify(s));
await page.keyboard.press('Escape');

// 13. Light/dark: SVG content gets the preview background behind it.
p = await centerOf('.mermaid svg');
await page.mouse.click(p.x, p.y);
const bg = await page.$eval('.mpl-content', (c) => c.style.background);
check('content background follows preview', /255, 255, 255/.test(bg), bg);
await page.keyboard.press('Escape');

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
