// Shot Breakdown: the page's code (index: shot-breakdown.html).
// Nothing here stores or sends anything: the video, snapshots, thumbnails and results live
// only in this tab's memory and are gone when it closes.
if (window.top !== window.self) { document.documentElement.textContent = 'Open this page directly, not inside another site.'; throw new Error('framed'); }
{
const $ = id => document.getElementById(id);
const SAMPLE = 6;          // read the label every 6th frame; cuts are then pinned to the exact frame
const SCALE = 3;           // the label area is enlarged 3x before reading
const THUMB_W = 640;
const st = { file: null, snaps: [], snapIndex: 0, box: null, dbox: null, mode: 'shot', polarity: 1, stop: false, shots: [] };
window.__st = st; // for the automated checks in tests/

// ---------- 1. load ----------
const drop = $('drop');
$('pick').onclick = () => $('file').click();
$('change').onclick = () => $('file').click();
function setStep(n) { document.querySelectorAll('#steps li').forEach(li => { const k = +li.dataset.step; li.className = k === n ? 'on' : k < n ? 'done' : ''; }); }
function setInfo(name, rest) { const p = $('fileinfo'); p.textContent = ''; const b = document.createElement('strong'); b.textContent = name; p.append(b, rest); }
$('file').onchange = e => e.target.files[0] && load(e.target.files[0]);
drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) load(f); };
document.body.ondragover = e => e.preventDefault();
document.body.ondrop = e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) load(f); };

async function load(file) {
  forgetResults(); st.file = file;
  $('loaderr').style.color = 'var(--bad)';
  const err = t => { $('loaderr').textContent = t; $('s1').classList.remove('hide'); $('work').classList.add('hide'); };
  $('loaderr').textContent = `Opening ${file.name}…`;
  if (!('VideoDecoder' in window)) { err('This browser cannot decode video frames. Please use Chrome or Edge.'); return; }
  const v = document.createElement('video');
  v.muted = true; v.preload = 'auto'; v.src = URL.createObjectURL(file);
  try { await once(v, 'loadedmetadata'); } catch { err('This browser cannot open this video. Try an H.264 MP4.'); return; }
  st.snaps = [];
  for (let i = 1; i <= 9; i++) {
    v.currentTime = v.duration * i / 10;
    await once(v, 'seeked');
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0); st.snaps.push(c);
  }
  URL.revokeObjectURL(v.src);
  $('loaderr').textContent = '';
  setInfo(file.name, `${(file.size / 1e6).toFixed(0)} MB · ${v.videoWidth}×${v.videoHeight} · ${fmtTime(v.duration)}`);
  st.snapIndex = 0; st.preview = null; // readings were of the last video
  $('s1').classList.add('hide'); $('work').classList.remove('hide'); $('s4').classList.add('hide');
  const strip = $('strip'); strip.textContent = '';
  st.snaps.forEach((c, i) => { const b = document.createElement('button'), im = new Image();
    im.src = c.toDataURL('image/jpeg', 0.6); im.alt = ''; b.appendChild(im); b.setAttribute('aria-label', `Snapshot ${i + 1}`);
    b.onclick = () => { st.snapIndex = i; drawSnap(); readBox(); }; strip.appendChild(b); });
  setStep(2); $('status').textContent = ''; $('log').textContent = '';
  drawSnap(); readBox(); readDesc(); updateStart();
}
const once = (el, ev) => new Promise((res, rej) => { el.addEventListener(ev, res, { once: true }); el.addEventListener('error', rej, { once: true }); });
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

// ---------- 2. box ----------
const snap = $('snap'), sctx = snap.getContext('2d');
function drawSnap() {
  const src = st.snaps[st.snapIndex]; if (!src) return;
  snap.width = src.width; snap.height = src.height;
  sctx.drawImage(src, 0, 0);
  const W = snap.width, H = snap.height, boxes = [[st.box, '#ffd23f'], [st.dbox, '#4cc9f0']].filter(b => b[0]);
  if (boxes.length) { // dim all but the boxes
    sctx.fillStyle = 'rgba(0,0,0,.5)'; sctx.beginPath(); sctx.rect(0, 0, W, H);
    for (const [b] of boxes) sctx.rect(b.x * W, b.y * H, b.w * W, b.h * H);
    sctx.fill('evenodd');
  }
  for (const [b, colour] of boxes) { sctx.strokeStyle = colour; sctx.lineWidth = Math.max(2, W / 500); sctx.strokeRect(b.x * W, b.y * H, b.w * W, b.h * H); }
  $('snapno').textContent = `Snapshot ${st.snapIndex + 1} of ${st.snaps.length}`;
  [...$('strip').children].forEach((b, i) => b.classList.toggle('on', i === st.snapIndex));
}
let dragFrom = null;
const frac = e => { const r = snap.getBoundingClientRect(); return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) }; };
const clamp = v => Math.min(1, Math.max(0, v));
$('stage').onpointerdown = e => { dragFrom = frac(e); $('stage').setPointerCapture(e.pointerId); $('stagehint').classList.add('hide'); };
$('stage').onpointermove = e => { if (!dragFrom) return; const p = frac(e);
  const b = { x: Math.min(p.x, dragFrom.x), y: Math.min(p.y, dragFrom.y), w: Math.abs(p.x - dragFrom.x), h: Math.abs(p.y - dragFrom.y) };
  if (st.mode === 'desc') st.dbox = b; else st.box = b; drawSnap(); };
$('stage').onpointerup = () => { if (!dragFrom) return; dragFrom = null;
  const b = st.mode === 'desc' ? st.dbox : st.box;
  if (!(b && b.w > 0.005 && b.h > 0.005)) return;
  if (st.mode === 'desc') readDesc(true); else readBox(true); };
function setMode(m) {
  st.mode = m;
  $('modeShot').classList.toggle('on', m === 'shot'); $('modeShot').setAttribute('aria-pressed', m === 'shot');
  $('modeDesc').classList.toggle('on', m === 'desc'); $('modeDesc').setAttribute('aria-pressed', m === 'desc');
  $('drawwhat').textContent = m === 'desc' ? 'Drag a box over the description' : 'Drag a box over the shot number';
  $('stagehint').textContent = m === 'desc' ? 'Click and drag around the description: all its lines' : 'Click and drag around the shot number only';
  $('stagehint').classList.remove('hide');
  $('scard').classList.toggle('active', m === 'shot'); $('dcard').classList.toggle('active', m === 'desc');
  $('pickShot').setAttribute('aria-pressed', m === 'shot'); $('pickDesc').setAttribute('aria-pressed', m === 'desc');
  $('pickShot').textContent = m === 'shot' ? 'Selecting shot number' : 'Select shot number';
  $('pickDesc').textContent = m === 'desc' ? 'Selecting description' : (st.dbox ? 'Change description box' : 'Select description');
}
// each card's own button: draw that box next; bring the picture into view if it is off screen
const pick = m => { setMode(m); const r = $('stage').getBoundingClientRect();
  if (r.bottom < 80 || r.top > innerHeight - 80) $('stage').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }); };
$('pickShot').onclick = () => pick('shot');
$('pickDesc').onclick = () => pick('desc');
$('modeShot').onclick = () => setMode('shot');
$('modeDesc').onclick = () => setMode('desc');
$('dclear').onclick = () => { st.dbox = null; st.descPreview = null; $('dsome').classList.add('hide'); $('dnone').classList.remove('hide'); drawSnap(); setMode('shot'); };
$('prev').onclick = () => { if (!st.snaps.length) return; st.snapIndex = (st.snapIndex + st.snaps.length - 1) % st.snaps.length; drawSnap(); readBox(); readDesc(); };
$('next').onclick = () => { if (!st.snaps.length) return; st.snapIndex = (st.snapIndex + 1) % st.snaps.length; drawSnap(); readBox(); readDesc(); };
addEventListener('keydown', e => { if (/INPUT|TEXTAREA/.test(e.target.tagName)) return; if (e.key === 'ArrowLeft') $('prev').click(); if (e.key === 'ArrowRight') $('next').click(); });

let readSeq = 0;
// Reads the shot-number box on every snapshot. Some snapshots have no shot number (title
// cards, black): right after a box is drawn on one of those, show one that has.
async function readBox(justDrawn = false) {
  const seq = ++readSeq, src = st.snaps[st.snapIndex]; if (!src || !st.box) return;
  $('crop').src = grayToURL(cropGray(src, src.width, src.height));
  $('reads').textContent = 'reading…'; $('reads').className = '';
  const key = JSON.stringify(st.box);
  if (st.preview?.key !== key) {
    const crops = st.snaps.map(c => cropGray(c, c.width, c.height));
    // the label may be light on dark or dark on light: keep whichever gives more characters, over all snapshots
    const count = pol => crops.reduce((n, m) => n + mainRun(glyphs(m, pol)).length, 0);
    st.polarity = count(-1) > count(1) ? -1 : 1;
    const snaps = crops.map(m => ({ im: m, gs: mainRun(glyphs(m, st.polarity)) }));
    let codes = snaps.map(() => '');
    if (snaps.some(x => x.gs.length)) { const learned = await learnCharacters(snaps, 1); codes = snaps.map(x => x.gs.length ? learned.codeOf(x.ids, x.gs) : ''); }
    if (seq !== readSeq) return;
    st.preview = { key, codes: codes.map(t => /[A-Za-z0-9]/.test(t) ? t : '') }; // a stray speck is not a label
  }
  const codes = st.preview.codes, found = codes.filter(Boolean).length;
  if (justDrawn && !codes[st.snapIndex] && found) { // jump to the nearest snapshot that shows it
    const k = [...codes.keys()].sort((a, b) => Math.abs(a - st.snapIndex) - Math.abs(b - st.snapIndex)).find(i => codes[i]);
    st.snapIndex = k; drawSnap(); $('crop').src = grayToURL(cropGray(st.snaps[k], st.snaps[k].width, st.snaps[k].height)); readDesc();
  }
  const t = codes[st.snapIndex];
  if (t) { $('reads').textContent = t; $('reads').className = ''; }
  else if (found) { $('reads').textContent = `No shot number on this snapshot (read on ${found} of ${codes.length}): use ‹ › to see one`; $('reads').className = 'none'; }
  else { $('reads').textContent = 'No shot number in this box on any snapshot: drag the box again, around the shot number'; $('reads').className = 'none'; }
  updateStart();
}
// Start is ready once there is a shot-number box that reads on some snapshot
function updateStart() {
  const ok = !!st.box && !!st.preview?.codes.some(Boolean);
  $('start').disabled = !ok;
  $('starthint').textContent = !st.box ? 'First click Select shot number and drag a box around the shot number.'
    : ok ? '' : 'The shot-number box has no shot number in it yet.';
}

// ---------- description ----------
let descSeq = 0;
async function readDesc(justDrawn = false) {
  const seq = ++descSeq, src = st.snaps[st.snapIndex]; if (!src || !st.dbox) return;
  $('dnone').classList.add('hide'); $('dsome').classList.remove('hide');
  const im = cropGray(src, src.width, src.height, st.dbox);
  $('dcrop').src = grayToURL(im);
  $('dreads').textContent = 'reading…'; $('dreads').className = '';
  let t;
  try { t = await readText(im); }
  catch (e) { if (seq === descSeq) { $('dreads').textContent = 'Could not read this box: ' + e.message; $('dreads').className = 'none'; } return; }
  if (seq !== descSeq) return;
  if (!t && justDrawn) { // drawn on a snapshot without it: show the nearest one that has it
    const order = [...st.snaps.keys()].sort((a, b) => Math.abs(a - st.snapIndex) - Math.abs(b - st.snapIndex));
    for (const k of order) { const c = st.snaps[k], m = cropGray(c, c.width, c.height, st.dbox), r = await readText(m);
      if (seq !== descSeq) return;
      if (r) { st.snapIndex = k; drawSnap(); $('dcrop').src = grayToURL(m); t = r; readBox(); break; } }
  }
  if (t) { $('dreads').textContent = t; $('dreads').className = ''; }
  else { $('dreads').textContent = justDrawn ? 'No description in this box on any snapshot: drag the box again, around the description' : 'No description on this snapshot'; $('dreads').className = 'none'; }
}
// The text in a box, line by line, with its spaces, as written. Text is told from picture by
// shape: characters are separate blobs not touching the box edge, of a text-like size.
async function readText(im) {
  const { w, h, g } = im;
  let best = null;
  // the rows of letters are found on a half-size copy (quicker), then read at full size
  const sw = w >> 1, shh = h >> 1, sg = new Uint8Array(sw * shh);
  for (let y = 0; y < shh; y++) for (let xx = 0; xx < sw; xx++) { const j = 2 * y * w + 2 * xx; sg[y * sw + xx] = (g[j] + g[j + 1] + g[j + w] + g[j + w + 1]) >> 2; }
  const small = { w: sw, h: shh, g: sg };
  for (const pol of [1, -1]) for (const thr of [...new Set([otsu(sg), 140, pol === 1 ? 200 : 80, pol === 1 ? 230 : 50])]) { // light text on a bright picture needs a high level
    const on = pol === 1 ? i => sg[i] > thr : i => sg[i] < thr, keep = textBlobs(small, on);
    if (keep.n && (!best || keep.score > best.score)) best = { ...keep, pol };
  }
  if (!best) return '';
  // back to full size: the strips, and the letters' pixels (each small pixel is 2 x 2)
  best.bands = best.bands.map(([y0, y1, x0, x1, px]) => [y0 * 2, y1 * 2 + 1, x0 * 2, x1 * 2 + 1,
    px.flatMap(i => { const j = 2 * Math.floor(i / sw) * w + 2 * (i % sw); return [j, j + 1, j + w, j + w + 1]; })]);
  // the reader gets the strips of the box where rows of letters are, as they look (dark text on
  // light), and nothing of the rest of the picture
  const pad = 24, cv = document.createElement('canvas'); cv.width = w + 2 * pad; cv.height = h + 2 * pad;
  const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height);
  const id = x.getImageData(pad, pad, w, h);
  // each strip stretched from its own background (white) to its letters (black)
  const median = a => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
  for (const [y0, y1, x0, x1, px] of best.bands) {
    const inText = new Set(px), tx = median(px.map(j => g[j])), back = [];
    for (let y = Math.max(0, y0); y <= Math.min(h - 1, y1); y += 2) for (let xx = Math.max(0, x0); xx <= Math.min(w - 1, x1); xx += 2) if (!inText.has(y * w + xx)) back.push(g[y * w + xx]);
    const bg = back.length ? median(back) : (best.pol === 1 ? 0 : 255), span = tx - bg || 1;
    for (let y = Math.max(0, y0); y <= Math.min(h - 1, y1); y++) for (let xx = Math.max(0, x0); xx <= Math.min(w - 1, x1); xx++) {
      // only text-coloured pixels come out dark: half-way shades (lights, faces) stay light
      const j = y * w + xx, r = (g[j] - bg) / span, v = Math.round(255 * (1 - Math.min(1, Math.max(0, (r - 0.45) / 0.35))));
      id.data[j * 4] = id.data[j * 4 + 1] = id.data[j * 4 + 2] = v; }
  }
  x.putImageData(id, pad, pad);
  const { data } = await (await textWorker()).recognize(cv, {}, { text: true, blocks: true });
  // keep the words the reader is sure of; a line of only unsure words is picture, not text
  const out = [];
  for (const bl of data.blocks || []) for (const pa of bl.paragraphs) for (const ln of pa.lines) {
    const ws = ln.words.filter(wd => wd.text.trim());
    // sure: read with confidence, or a real word (letters and digits, 3 or more) where text meets picture
    const sure = wd => (wd.confidence >= 55 && /[A-Za-z0-9&]/.test(wd.text)) ||
      (wd.confidence >= 20 && /^[A-Za-z0-9][A-Za-z0-9'-]{1,}[^A-Za-z0-9]{0,3}$/.test(wd.text));
    let i0 = 0, i1 = ws.length - 1;
    while (i0 <= i1 && !sure(ws[i0])) i0++;
    while (i1 >= i0 && !sure(ws[i1])) i1--;
    // words of one line of text are close together; one far off at either end is the picture
    const lh = ws.length ? [...ws.map(wd => wd.bbox.y1 - wd.bbox.y0)].sort((a, b) => a - b)[ws.length >> 1] : 0;
    const far = (a, b) => b.bbox.x0 - a.bbox.x1 > lh * 2.5;
    for (let moved = true; moved && i0 < i1;) { moved = false;
      const left = ws.slice(i0, i1 + 1).reduce((t, wd) => t + wd.text.length, 0);
      if (far(ws[i1 - 1], ws[i1]) && ws[i1].text.length * 2 < left) { i1--; moved = true; while (i1 >= i0 && !sure(ws[i1])) i1--; }
      else if (far(ws[i0], ws[i0 + 1]) && ws[i0].text.length * 2 < left) { i0++; moved = true; while (i0 <= i1 && !sure(ws[i0])) i0++; } }
    if (i0 > i1) continue;
    const kept = ws.slice(i0, i1 + 1);
    const conf = kept.reduce((t, wd) => t + wd.confidence * wd.text.length, 0) / kept.reduce((t, wd) => t + wd.text.length, 0);
    if (conf < 65 || (kept.map(wd => wd.text).join('').match(/[A-Za-z0-9]/g) || []).length < 2) continue;
    // the line as written, with its spaces, from the first word kept to the last
    const t = ln.text.replace(/\s+$/, ''); let from = 0, start = -1, end = 0;
    for (const wd of ws.slice(0, i1 + 1)) { const k = t.indexOf(wd.text, from); if (k < 0) continue; if (wd === kept[0]) start = k; from = end = k + wd.text.length; }
    out.push((start >= 0 ? t.slice(start, end) : kept.map(wd => wd.text).join(' ')).replace(/[^A-Za-z0-9)%&]+$/, '').replace(/^[^A-Za-z0-9(#]+/, ''));
  }
  return out.join('\n');
}
function otsu(g) {
  const hist = new Array(256).fill(0); for (const v of g) hist[v]++;
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, thr = 128;
  for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = g.length - wB; if (!wF) break;
    sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; thr = t; } }
  return thr;
}
// The pixels of the text in a box: letters are blobs of about one size standing side by side
// in rows. Shapes of the picture (lights, faces, a crowd) seldom line up so; they are left out.
function textBlobs(im, on) {
  const { w, h } = im, lab = new Uint8Array(w * h), blobs = [];
  for (let i = 0; i < w * h; i++) if (on(i) && !lab[i]) {
    const stack = [i], px = []; lab[i] = 1; let x0 = w, x1 = 0, y0 = h, y1 = 0;
    while (stack.length) { const j = stack.pop(), x = j % w, y = (j / w) | 0; px.push(j);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const k of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, y > 0 ? j - w : -1, y < h - 1 ? j + w : -1])
        if (k >= 0 && !lab[k] && on(k)) { lab[k] = 1; stack.push(k); } }
    if (px.length >= 3) blobs.push({ px, x0, x1, y0, y1, bh: y1 - y0 + 1, bw: x1 - x0 + 1 });
  }
  const inside = blobs.filter(b => b.x0 > 0 && b.y0 > 0 && b.x1 < w - 1 && b.y1 < h - 1);
  // letter-sized blobs: not tiny, not wider than tall by much, not a solid disc or block
  const cand = inside.filter(b => b.bh >= 5 && b.bh < h * 0.8 && b.bw <= b.bh * 1.6 &&
    (b.px.length / (b.bw * b.bh) <= 0.72 || b.bw <= b.bh * 0.35));
  cand.sort((a, b) => a.x0 - b.x0);
  const up = cand.map((_, i) => i), root = i => up[i] === i ? i : (up[i] = root(up[i]));
  const hs0 = cand.map(b => b.bh).sort((a, b) => a - b), maxH = hs0.length ? hs0[Math.floor(hs0.length * 0.95)] : 0;
  for (let i = 0; i < cand.length; i++) { const a = cand[i];
    for (let j = i + 1; j < cand.length && cand[j].x0 <= a.x1 + maxH; j++) { const b = cand[j];
      const big = Math.max(a.bh, b.bh), small = Math.min(a.bh, b.bh);
      const overlap = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) + 1, gap = b.x0 - a.x1;
      if (small >= big * 0.55 && overlap >= small * 0.5 && gap <= big * 0.9) up[root(j)] = root(i); } }
  const rows = new Map(); cand.forEach((b, i) => { const r = root(i); if (!rows.has(r)) rows.set(r, []); rows.get(r).push(b); });
  const lines = [...rows.values()].filter(r => {
    if (r.length < 3) return false;
    const hs = r.map(b => b.bh).sort((a, b) => a - b);
    return hs[Math.floor(hs.length * 0.8)] <= hs[Math.floor(hs.length * 0.2)] * 2.2; // one size of letter
  });
  if (!lines.length) return { n: 0 };
  const letters = lines.flat();
  // each row of letters, with room above and below for accents, descenders and line spacing
  // (and a little to each side: letters touching the picture are not in the row, but are in the strip)
  const bands = lines.map(r => { const y0 = Math.min(...r.map(b => b.y0)), y1 = Math.max(...r.map(b => b.y1)), hh = y1 - y0 + 1;
    return [Math.round(y0 - hh * 0.3), Math.round(y1 + hh * 0.3), Math.round(Math.min(...r.map(b => b.x0)) - hh * 3), Math.round(Math.max(...r.map(b => b.x1)) + hh * 3), r.flatMap(b => b.px)]; }).sort((a, b) => a[0] - b[0]);
  const merged = []; for (const b of bands) { const m = merged.at(-1);
    if (m && b[0] <= m[1]) { m[1] = Math.max(m[1], b[1]); m[2] = Math.min(m[2], b[2]); m[3] = Math.max(m[3], b[3]); m[4] = m[4].concat(b[4]); } else merged.push(b); }
  return { n: letters.length, bands: merged, score: letters.length };
}
let textW = null;
async function textWorker() {
  textW ??= (async () => { const w = await Tesseract.createWorker('eng', 1, TESS);
    await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' }); return w; })();
  return textW;
}
// the description of each shot: read on a few of its frames, the most common reading wins
async function readDescriptions(shots, ims, progress) {
  for (let k = 0; k < shots.length; k++) {
    const sh = shots[k], frames = [...ims.keys()].filter(n => n >= sh.first && n <= sh.last);
    // the same words read on most frames win; of their readings, the one with the fewest odd marks
    const reads = []; for (const n of frames) reads.push(await readText(ims.get(n)));
    const key = t => t.replace(/[^A-Za-z0-9]/g, '').toUpperCase(), odd = t => (t.match(/[^A-Za-z0-9 \n&\-.,'\/()]/g) || []).length;
    // (a frame where nothing could be read does not outvote one that was)
    const said = reads.filter(t => key(t)), votes = new Map(); for (const t of said) votes.set(key(t), (votes.get(key(t)) || 0) + 1);
    // a part of the line read on one frame ("OUT SIGNBOARD 2") also speaks for the whole line read on another
    // (and a line read with picture bits stuck to it speaks for the line without them)
    const score = k => votes.get(k) + 0.5 * [...votes].reduce((t, [o, n]) => t + (o !== k && (k.includes(o) || o.includes(k)) ? n : 0), 0);
    const win = [...votes.keys()].sort((a, b) => score(b) - score(a) || b.length - a.length)[0];
    const spell = new Map(); for (const t of said.filter(t => key(t) === win)) spell.set(t, (spell.get(t) || 0) + 1);
    sh.desc = [...spell].sort((a, b) => b[1] - a[1] || odd(a[0]) - odd(b[0]) || b[0].length - a[0].length)[0]?.[0] || '';
    progress(k + 1, shots.length);
  }
}

// ---------- image helpers ----------
const work = document.createElement('canvas'), wctx = work.getContext('2d', { willReadFrequently: true });
function cropPixels(W, H, b = st.box) {
  const sx = Math.round(b.x * W), sy = Math.round(b.y * H);
  return { sx, sy, sw: Math.max(1, Math.round(b.w * W)), sh: Math.max(1, Math.round(b.h * H)) };
}
// the box, enlarged 3x, as grey values
function cropGray(src, W, H, box = st.box) {
  const { sx, sy, sw, sh } = cropPixels(W, H, box), w = sw * SCALE, h = sh * SCALE;
  work.width = w; work.height = h;
  wctx.imageSmoothingEnabled = true; wctx.imageSmoothingQuality = 'high';
  wctx.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
  const d = wctx.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
  return { w, h, g };
}
function grayToURL(im, maxW = 600) {
  const c = document.createElement('canvas'), k = Math.min(1, maxW / im.w); c.width = Math.round(im.w * k); c.height = Math.round(im.h * k);
  const t = document.createElement('canvas'); t.width = im.w; t.height = im.h;
  const id = t.getContext('2d').createImageData(im.w, im.h);
  for (let i = 0; i < im.g.length; i++) { id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = im.g[i]; id.data[i * 4 + 3] = 255; }
  t.getContext('2d').putImageData(id, 0, 0);
  c.getContext('2d').drawImage(t, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}

// ---------- finding characters ----------
// Characters are blobs of text-coloured pixels of about the same height on one line.
function glyphs(im, polarity) {
  const { w, h, g } = im, thr = 140, lab = new Int32Array(w * h).fill(-1), cs = [];
  const on = polarity === 1 ? i => g[i] > thr : i => g[i] < 255 - thr;
  for (let i = 0; i < w * h; i++) if (on(i) && lab[i] < 0) {
    const stack = [i], c = { x0: w, x1: 0, y0: h, y1: 0, px: [] }; lab[i] = cs.length;
    while (stack.length) {
      const j = stack.pop(), x = j % w, y = (j / w) | 0; c.px.push(j);
      if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
      if (x > 0 && lab[j - 1] < 0 && on(j - 1)) { lab[j - 1] = cs.length; stack.push(j - 1); }
      if (x < w - 1 && lab[j + 1] < 0 && on(j + 1)) { lab[j + 1] = cs.length; stack.push(j + 1); }
      if (y > 0 && lab[j - w] < 0 && on(j - w)) { lab[j - w] = cs.length; stack.push(j - w); }
      if (y < h - 1 && lab[j + w] < 0 && on(j + w)) { lab[j + w] = cs.length; stack.push(j + w); }
    }
    cs.push(c);
  }
  const ok = cs.filter(c => c.x0 > 0 && c.y0 > 0 && c.x1 < w - 1 && c.y1 < h - 1 && c.px.length >= 4);
  if (!ok.length) return [];
  const hs = ok.map(c => c.y1 - c.y0 + 1).sort((a, b) => a - b), H = hs[Math.floor(hs.length * 0.75)];
  const mids = ok.filter(c => c.y1 - c.y0 + 1 >= H * 0.7).map(c => (c.y0 + c.y1) / 2).sort((a, b) => a - b), ym = mids[mids.length >> 1];
  return ok.filter(c => {
    const ch = c.y1 - c.y0 + 1, cw = c.x1 - c.x0 + 1;
    const tall = ch >= H * 0.55 && ch <= H * 1.3 && Math.abs((c.y0 + c.y1) / 2 - ym) < H * 0.4 && cw < H * 1.2;
    const under = ch <= H * 0.3 && cw >= H * 0.3 && c.y0 > ym && c.y1 < ym + H * 0.9;
    c.under = under; return tall || under;
  }).sort((a, b) => a.x0 - b.x0);
}
// keep only the main run of characters, dropping specks separated from it by a wide gap
function mainRun(gs) {
  if (gs.length < 2) return gs;
  const hs = gs.filter(c => !c.under).map(c => c.y1 - c.y0 + 1).sort((a, b) => a - b), H = hs[hs.length >> 1] || 10;
  const groups = [[gs[0]]];
  for (let i = 1; i < gs.length; i++) { if (gs[i].x0 - gs[i - 1].x1 > H * 0.9) groups.push([gs[i]]); else groups.at(-1).push(gs[i]); }
  return groups.sort((a, b) => b.length - a.length)[0];
}
// Where the label has a space: a gap clearly wider than the usual gap between letters.
// Returns the set of i with a space between gs[i] and gs[i + 1].
function spacesOf(gs) {
  const sp = new Set(); if (gs.length < 3) return sp;
  const hs = gs.filter(c => !c.under).map(c => c.y1 - c.y0 + 1).sort((a, b) => a - b), H = hs[hs.length >> 1] || 10;
  const ws = gs.filter(c => !c.under).map(c => c.x1 - c.x0 + 1).sort((a, b) => a - b), Wm = ws[ws.length >> 1] || H / 2;
  const raw = gs.slice(1).map((c, i) => c.under || gs[i].under ? null : c.x0 - gs[i].x1 - 1);
  const known = raw.filter(g => g != null).sort((a, b) => a - b), usual = known[Math.floor(known.length * 0.4)] ?? 0;
  // In fonts where every character has a slot of the same width, a narrow one (1, I) leaves
  // wide gaps beside it that are not spaces: take that padding off before judging a gap.
  const pad = c => Math.max(0, (Wm - (c.x1 - c.x0 + 1)) / 2);
  raw.forEach((g, i) => {
    if (g == null) return;
    const adj = g - pad(gs[i]) - pad(gs[i + 1]);
    if (adj - usual > H * 0.08 && adj > usual * 1.8) sp.add(i);
  });
  return sp;
}
const NW = 14, NH = 22; // a 10x16 grid could not tell Impact's 6 from its 0
function shape(im, c) { // a small normalised bitmap of one character, for grouping identical ones
  const set = new Set(c.px), cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1, b = new Uint8Array(NW * NH);
  for (let y = 0; y < NH; y++) for (let x = 0; x < NW; x++)
    b[y * NW + x] = set.has((c.y0 + Math.floor((y + 0.5) * ch / NH)) * im.w + c.x0 + Math.floor((x + 0.5) * cw / NW)) ? 1 : 0;
  return { b, ar: cw / ch, hr: 0, holes: holesOf(set, c, im.w) };
}
// The enclosed holes of a character, in any font: R has one at the top and H none, 6 one low
// down and 0 a tall one, G none and 0 one, B two. Returns [{ y, h }] (centre, height; 0..1).
function holesOf(set, c, imw) {
  const W = c.x1 - c.x0 + 1, H = c.y1 - c.y0 + 1, w = W + 2, h = H + 2; // a blank border all round
  const ink = new Uint8Array(w * h), seen = new Uint8Array(w * h);
  for (const j of set) ink[(Math.floor(j / imw) - c.y0 + 1) * w + (j % imw - c.x0 + 1)] = 1;
  const fill = start => { const st = [start]; seen[start] = 1; let n = 0, y0 = h, y1 = 0;
    while (st.length) { const i = st.pop(), x = i % w, y = (i / w) | 0; n++; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && !seen[i - 1] && !ink[i - 1]) { seen[i - 1] = 1; st.push(i - 1); }
      if (x < w - 1 && !seen[i + 1] && !ink[i + 1]) { seen[i + 1] = 1; st.push(i + 1); }
      if (y > 0 && !seen[i - w] && !ink[i - w]) { seen[i - w] = 1; st.push(i - w); }
      if (y < h - 1 && !seen[i + w] && !ink[i + w]) { seen[i + w] = 1; st.push(i + w); } }
    return { n, y0, y1 }; };
  fill(0); // the outside
  const holes = [];
  for (let i = 0; i < w * h; i++) if (!seen[i] && !ink[i]) holes.push(fill(i));
  return holes.filter(o => o.n >= W * H * 0.012).sort((a, b) => a.y0 - b.y0)
    .map(o => ({ y: ((o.y0 + o.y1) / 2 - 1) / H, h: (o.y1 - o.y0 + 1) / H }));
}
const shapeDist = (a, b) => { let d = 0; for (let i = 0; i < a.b.length; i++) d += a.b[i] ^ b.b[i];
  d += Math.abs(a.ar - b.ar) * 40 + Math.abs(a.hr - b.hr) * 40;
  if (a.holes.length !== b.holes.length) return d + 60; // a different number of holes: a different character
  a.holes.forEach((o, i) => { const q = b.holes[i]; d += Math.abs(o.y - q.y) * 80 + Math.abs(o.h - q.h) * 80; });
  return d; };
// One character on white, drawn within the height of its line (ly0..ly1) so that a short
// letter stays short: a lowercase a cropped on its own looks like a d.
function renderChar(im, c, S, pad, ly0 = c.y0, ly1 = c.y1) {
  const top = Math.min(ly0, c.y0), bot = Math.max(ly1, c.y1);
  const cw = c.x1 - c.x0 + 1, ch = bot - top + 1, cv = document.createElement('canvas');
  cv.width = Math.ceil(cw * S) + 2 * pad; cv.height = Math.ceil(ch * S) + 2 * pad;
  const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#000';
  for (const j of c.px) x.fillRect(pad + (j % im.w - c.x0) * S, pad + (((j / im.w) | 0) - top) * S, Math.max(1, S), Math.max(1, S));
  return cv;
}
function renderLine(im, gs, pad = 20) {
  const x0 = Math.min(...gs.map(c => c.x0)), x1 = Math.max(...gs.map(c => c.x1)), y0 = Math.min(...gs.map(c => c.y0)), y1 = Math.max(...gs.map(c => c.y1));
  const cv = document.createElement('canvas'); cv.width = x1 - x0 + 1 + 2 * pad; cv.height = y1 - y0 + 1 + 2 * pad;
  const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#000';
  for (const c of gs) for (const j of c.px) x.fillRect(pad + j % im.w - x0, pad + ((j / im.w) | 0) - y0, 1, 1);
  return cv;
}

// ---------- reading characters (Tesseract) ----------
const here = p => new URL(p, location.href).href;
const TESS = { workerPath: here('lib/worker.min.js'), corePath: here('lib/'), langPath: here('lib/'),
  cacheMethod: 'none', workerBlobURL: false }; // 'none': the model is not saved in the browser
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
let lineW = null, charW = null;
async function lineWorker() {
  lineW ??= (async () => { const w = await Tesseract.createWorker('eng', 1, TESS);
    await w.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: LETTERS + '_-.' }); return w; })();
  return lineW;
}
async function charWorker() {
  charW ??= (async () => { const w = await Tesseract.createWorker('eng', 1, TESS);
    await w.setParameters({ tessedit_pageseg_mode: '10', tessedit_char_whitelist: LETTERS }); return w; })();
  return charW;
}

// Group identical-looking characters across many labels, then read a few of each group
// with Tesseract, one character at a time and as whole labels, and take the majority.
// samples: [{ im, gs }]. Groups seen fewer than minN times are left unread.
async function learnCharacters(samples, minN) {
  const groups = [];
  const classify = (im, c, learn, line) => {
    if (c.under) return '_';
    const s = shape(im, c); let best = -1, bd = 1e9;
    for (let i = 0; i < groups.length; i++) { const d = shapeDist(s, groups[i].rep); if (d < bd) { bd = d; best = i; } }
    if (bd > 22) { if (!learn) return null; groups.push({ rep: s, members: [], n: 0 }); best = groups.length - 1; }
    if (learn) { const g = groups[best]; g.n++; if (g.members.length < 6) g.members.push({ im, c, ly0: line?.ly0 ?? c.y0, ly1: line?.ly1 ?? c.y1 }); }
    return best;
  };
  for (const s of samples) {
    const tall = s.gs.filter(c => !c.under), hs = tall.map(c => c.y1 - c.y0 + 1).sort((a, b) => a - b), Hl = hs[Math.floor(hs.length * 0.75)] || 0;
    const caps = tall.filter(c => c.y1 - c.y0 + 1 >= Hl * 0.9); // the line's full-height characters
    s.ly0 = caps.length ? Math.min(...caps.map(c => c.y0)) : 0; s.ly1 = caps.length ? Math.max(...caps.map(c => c.y1)) : 0;
    s.ids = s.gs.map(c => classify(s.im, c, true, s));
  }
  const cw = await charWorker(), lw = await lineWorker();
  for (let gi = 0; gi < groups.length; gi++) { // each group, one character at a time
    const g = groups[gi]; g.v = {};
    if (g.n < minN) continue;
    for (const cfgs of [[[1, 12], [1, 40], [2, 12]], [[2, 30], [3, 30], [1, 80], [4, 40], [0.5, 20]]]) {
      for (const [S, pad] of cfgs) for (const m of g.members.slice(0, 5)) {
        const { data } = await cw.recognize(renderChar(m.im, m.c, S, pad, m.ly0, m.ly1)); const ch = data.text.trim()[0];
        if (ch) g.v[ch] = (g.v[ch] || 0) + 1;
      }
      if (Object.keys(g.v).length) break;
    }
  }
  // second opinion: whole labels, lined up with what the characters read so far, so that one
  // character more or less in the reading (a dropped _) does not lose the rest
  const best = g => Object.entries(g.v).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '?';
  const lines = new Set();
  groups.forEach((g, gi) => { if (g.n >= minN) samples.filter(s => s.ids.includes(gi)).slice(0, 6).forEach(s => lines.add(s)); });
  for (const s of lines) {
    const { data } = await lw.recognize(renderLine(s.im, s.gs)); const t = data.text.replace(/\s/g, '');
    const guess = s.ids.map(i => i === '_' ? '_' : i == null ? '?' : best(groups[i])).join('');
    for (const [p, q] of align(guess, t)) {
      const id = s.ids[p]; if (typeof id !== 'number' || /[OoIl]/.test(t[q])) continue;
      const g = groups[id]; if (g.n >= minN) g.v[t[q]] = (g.v[t[q]] || 0) + 3;
    }
  }
  for (const g of groups) {
    if (g.n < minN) { g.label = '?'; continue; }
    g.votes = Object.entries(g.v).sort((a, b) => b[1] - a[1]);
    g.label = g.votes.length ? g.votes[0][0] : '?';
  }
  distinctLabels(groups);
  fixLookalikes(groups, samples);
  const codeOf = (ids, gs) => { const sp = gs ? spacesOf(gs) : new Set();
    return ids.map((i, k) => (i === '_' ? '_' : i == null ? '?' : groups[i].label) + (sp.has(k) ? ' ' : '')).join(''); };
  return { groups, classify, codeOf };
}

// Read one label character by character (for the preview; the shot finding learns them
// from the whole video instead). l/I and O between digits become 1 and 0.
async function readChars(im, gs) {
  const w = await charWorker(), out = [];
  for (const c of gs) {
    if (c.under) { out.push('_'); continue; }
    let ch = '';
    for (const [S, pad] of [[1, 12], [1, 40], [2, 12], [2, 30], [3, 30], [1, 80], [4, 40], [0.5, 20], [1.5, 24], [0.75, 16]]) {
      const { data } = await w.recognize(renderChar(im, c, S, pad)); ch = data.text.trim()[0] || '';
      if (ch) break;
    }
    out.push(ch || '?');
  }
  const dig = x => /[0-9]/.test(x || '');
  return out.map((ch, i) => /^[lI|]$/.test(ch) && (dig(out[i - 1]) || dig(out[i + 1])) ? '1'
    : /^[Oo]$/.test(ch) && (dig(out[i - 1]) || dig(out[i + 1])) ? '0' : ch).join('');
}

// ---------- decoding every frame (WebCodecs) ----------
// Calls onFrame(frame, n) for every frame in display order; n counts from 0.
async function decodeAll(file, onFrame, progress) {
  const mp4 = MP4Box.createFile(), queue = [];
  let track = null, decoder = null, n = 0, failure = null, total = 0;
  mp4.onError = e => failure = new Error('Could not read this video file: ' + e);
  mp4.onReady = info => { track = info.videoTracks[0]; };
  mp4.onSamples = (id, user, samples) => { for (const s of samples) queue.push(s); };
  const start = async () => {
    if (!track) throw new Error('No video track in this file.');
    total = track.nb_samples;
    const trak = mp4.getTrackById(track.id);
    let description;
    for (const e of trak.mdia.minf.stbl.stsd.entries) {
      const box = e.avcC || e.hvcC || e.vpcC || e.av1C;
      if (box) { const ds = new DataStream(undefined, 0, DataStream.BIG_ENDIAN); box.write(ds); description = new Uint8Array(ds.buffer, 8); }
    }
    const config = { codec: track.codec, codedWidth: track.video.width, codedHeight: track.video.height, description };
    const sup = await VideoDecoder.isConfigSupported(config);
    if (!sup.supported) throw new Error(`This browser cannot decode this video (${track.codec}). Convert it to H.264 MP4 and try again.`);
    decoder = new VideoDecoder({
      output: f => { try { onFrame(f, n++); } finally { f.close(); } if (n % 30 === 0) progress(n, total); },
      error: e => failure = e
    });
    decoder.configure(config);
    mp4.setExtractionOptions(track.id, null, { nbSamples: 100 });
    mp4.start();
  };
  const drain = async () => {
    while (queue.length) {
      if (failure) throw failure;
      if (st.stop) throw new Error('Stopped.');
      while (decoder.decodeQueueSize > 12) await new Promise(r => decoder.addEventListener('dequeue', r, { once: true }));
      const s = queue.shift();
      decoder.decode(new EncodedVideoChunk({ type: s.is_sync ? 'key' : 'delta', timestamp: 1e6 * s.cts / s.timescale,
        duration: 1e6 * s.duration / s.timescale, data: s.data }));
      mp4.releaseUsedSamples(track.id, s.number + 1);
    }
  };
  const CH = 8 << 20;
  let started = false;
  for (let off = 0; off < file.size; off += CH) {
    const buf = await file.slice(off, off + CH).arrayBuffer(); buf.fileStart = off;
    mp4.appendBuffer(buf);
    if (failure) throw failure;
    if (track && !started) { started = true; await start(); }
    if (started) await drain();
  }
  mp4.flush();
  if (!started) { started = true; await start(); }
  await drain();
  await decoder.flush();
  decoder.close();
  if (failure) throw failure;
  return n;
}

// ---------- 3. find the shots ----------
function say(t) { const l = $('log'); l.textContent += t + '\n'; l.scrollTop = l.scrollHeight; }
function status(t) { $('status').textContent = t; }
$('stop').onclick = () => { st.stop = true; };
$('start').onclick = async () => {
  if (!st.box) { updateStart(); return; }
  st.stop = false; $('log').textContent = '';
  $('start').disabled = true; $('stop').classList.remove('hide'); $('bar').classList.remove('hide'); setStep(3);
  $('s4').classList.add('hide');
  try { await findShots(); }
  catch (e) { status(e.message); say(e.stack || e.message); }
  finally { $('stop').classList.add('hide'); $('bar').classList.add('hide'); updateStart(); }
};

async function findShots() {
  const t0 = performance.now(), pol = st.polarity;
  // pass 1: every 6th frame, find the characters in the box
  status('Reading the shot number through the video…');
  const samples = []; let W = 0, H = 0;
  const frames = await decodeAll(st.file, (f, n) => {
    if (n % SAMPLE) return;
    W = f.displayWidth; H = f.displayHeight; if (n === SAMPLE) st.fps = 1e6 * SAMPLE / (f.timestamp - st.t0); if (n === 0) st.t0 = f.timestamp;
    const im = cropGray(f, W, H), gs = mainRun(glyphs(im, pol));
    samples.push({ n, im: { w: im.w, h: im.h }, gs });
  }, (n, t) => { $('bar').value = n / t * 0.6; status(`Reading the shot number… frame ${n} of ${t}`); });
  say(`Pass 1: ${frames} frames, ${samples.length} read (${((performance.now() - t0) / 1000).toFixed(0)} s)`);

  // group identical characters, then read a few of each group
  status('Learning the characters…');
  const { groups, classify, codeOf } = await learnCharacters(samples, 2);
  say(`Learned ${groups.filter(g => g.n >= 2).length} characters: ${groups.filter(g => g.n >= 2).map(g => g.label).join(' ')}`);
  const raw0 = samples.map(s => s.ids.length ? codeOf(s.ids, s.gs) : null);
  const spelling = new Map(); // code without spaces -> {spelled: count}
  for (const c of raw0) if (c) { const k = c.replace(/ /g, ''), m = spelling.get(k) || {}; m[c] = (m[c] || 0) + 1; spelling.set(k, m); }
  const canon = c => { if (!c) return c; const m = spelling.get(c.replace(/ /g, '')); return m ? Object.entries(m).sort((a, b) => b[1] - a[1])[0][0] : c; };
  // A reading is a shot number only if it looks like one: mostly readable, and about as long as
  // the usual one. Specks or a title graphic in the box ("?I") are no shot number.
  const len = c => (c.match(/[A-Za-z0-9]/g) || []).length, lens = {};
  for (const c of raw0) if (c && !/\?/.test(c)) lens[len(c)] = (lens[len(c)] || 0) + 1;
  const usualLen = +(Object.entries(lens).sort((a, b) => b[1] - a[1])[0]?.[0] || 0);
  const raw = raw0.map(c => c && len(c) >= Math.max(3, usualLen * 0.6) ? canon(c) : null);
  const codes = smooth(raw);
  // a stretch without a number inside one shot (a flash) is that shot; between two shots it is no shot
  for (let i = 1; i < codes.length; i++) if (codes[i] == null && codes[i - 1] != null) {
    let q = i; while (q < codes.length && codes[q] == null) q++;
    if (q < codes.length && codes[q] === codes[i - 1]) for (let k = i; k < q; k++) codes[k] = codes[q];
    i = q;
  }

  // where the code changes between two samples, pin the cut in pass 2
  // each change: i = first sample showing the new code, p = last sample surely showing the old one
  const changes = [];
  for (let i = 1; i < codes.length; i++) {
    if (codes[i] === codes[i - 1]) continue;
    if (codes[i] == null && codes[i - 1] != null) { // a short unreadable gap between two shots:
      let q = i; while (q < codes.length && codes[q] == null) q++; // the cut is somewhere in it
      if (q < codes.length && q - i <= 3 && codes[q] !== codes[i - 1]) {
        for (let k = i; k < q; k++) codes[k] = codes[i - 1];
        changes.push({ i: q, p: i - 1 }); i = q; continue;
      }
    }
    changes.push({ i, p: i - 1 });
  }
  const want = new Map(); // frame -> what to do with it
  for (const c of changes) for (let f = samples[c.p].n + 1; f < samples[c.i].n; f++) want.set(f, 'read');
  // approximate shots, for the middle frame thumbnails
  const approx = [];
  let s0 = 0;
  for (const i of [...changes.map(c => c.i), codes.length]) { approx.push({ code: codes[s0], a: samples[s0].n, b: i < codes.length ? samples[i].n - 1 : frames - 1 }); s0 = i; }
  for (const sh of approx) want.set(Math.round((sh.a + sh.b) / 2), (want.get(Math.round((sh.a + sh.b) / 2)) === 'read' ? 'both' : 'thumb'));
  const dbox = st.dbox, descWant = new Set(), descIms = new Map();
  if (dbox) for (const sh of approx) for (const q of [0.15, 0.32, 0.5, 0.68, 0.85]) descWant.add(Math.round(sh.a + (sh.b - sh.a) * q));
  for (const n of descWant) if (!want.has(n)) want.set(n, 'desc');

  status('Pinning each cut to the exact frame…');
  const exact = new Map(), thumbs = new Map();
  const t1 = performance.now();
  // reads the label of a frame, and keeps a JPEG of it if asked
  const grab = (wanted, progress) => { const pending = [];
    return decodeAll(st.file, (f, n) => {
      const job = wanted.get(n); if (!job) return;
      if (dbox && (descWant.has(n) || job === 'thumb' || job === 'both')) descIms.set(n, cropGray(f, f.displayWidth, f.displayHeight, dbox));
      if (job === 'desc') return;
      const im = cropGray(f, f.displayWidth, f.displayHeight), gs = mainRun(glyphs(im, pol));
      exact.set(n, gs.length ? canon(codeOf(gs.map(c => classify(im, c, false)), gs)) : null);
      if (job === 'thumb' || job === 'both') {
        const k = THUMB_W / f.displayWidth, c = new OffscreenCanvas(THUMB_W, Math.round(f.displayHeight * k));
        c.getContext('2d').drawImage(f, 0, 0, c.width, c.height);
        pending.push(c.convertToBlob({ type: 'image/jpeg', quality: 0.85 }).then(b => thumbs.set(n, b)));
      }
    }, progress).then(() => Promise.all(pending)); };
  await grab(want, (n, t) => { $('bar').value = 0.6 + n / t * 0.35; status(`Pinning cuts and taking thumbnails… frame ${n} of ${t}`); });
  say(`Pass 2: ${((performance.now() - t1) / 1000).toFixed(0)} s`);

  const starts = [{ f: 0, code: codes[0] }];
  if (approx.length !== changes.length + 1) throw new Error('internal: shots out of step');
  for (const { i, p } of changes) {
    // The cut is right after the last frame still showing the old number. Where frames near
    // the cut are unreadable (a flash, a dissolve), that holds better than the first frame
    // read as the new number, which depends on how well those frames happen to decode.
    let cut = samples[i].n, lastOld = -1, firstNew = -1; // samples[i] already shows the new code
    for (let f = samples[p].n + 1; f < samples[i].n; f++) {
      const c = exact.get(f); if (c == null) continue;
      const dOld = editDistance(c, codes[p]), dNew = editDistance(c, codes[i]);
      if (dOld < dNew && dOld <= 2) lastOld = f;
      else if (dNew < dOld && firstNew < 0) firstNew = f;
    }
    if (lastOld >= 0 && (firstNew < 0 || firstNew > lastOld)) cut = lastOld + 1;
    else if (firstNew >= 0) cut = firstNew;
    starts.push({ f: cut, code: codes[i] });
  }
  // Frames with no shot number in the box (black leader, title cards, slates) are no shot:
  // they end the shot before them and are counted in none.
  st.shots = [];
  starts.forEach((s, j) => {
    if (!s.code) return;
    const end = (j + 1 < starts.length ? starts[j + 1].f : frames) - 1;
    const ap = approx[j], mid = Math.round((ap.a + ap.b) / 2);
    const lab = samples.find(x => x.n >= s.f && x.n <= end && x.gs.length);
    st.shots.push({ code: s.code, frames: end - s.f + 1, first: s.f, last: end, mid, label: lab ? labelURL(lab) : '' });
  });
  if (!st.shots.length) throw new Error('No shot numbers found in the box in this video. Check the box is around the shot number (‹ › to look at other snapshots), then Start again.');
  // The thumbnail must show this shot's own number. Where the first guess of the middle
  // frame is outside the exact shot, or shows another number, take the exact middle again.
  const nearest = read => st.shots.reduce((best, o) => editDistance(read, o.code) < editDistance(read, best) ? o.code : best, st.shots[0].code);
  const showsCode = sh => sh.mid >= sh.first && sh.mid <= sh.last && thumbs.has(sh.mid) &&
    (exact.get(sh.mid) == null || nearest(exact.get(sh.mid)) === sh.code);
  const retake = st.shots.filter(sh => !showsCode(sh));
  if (retake.length) {
    status(`Retaking ${retake.length} thumbnails from the exact middle of their shots…`);
    const again = new Map();
    for (const sh of retake) { sh.mid = Math.round((sh.first + sh.last) / 2); again.set(sh.mid, 'thumb'); }
    await grab(again, (n, t) => { $('bar').value = 0.95 + n / t * 0.05; });
  }
  for (const sh of st.shots) {
    sh.thumb = thumbs.get(sh.mid);
    sh.thumbCode = exact.get(sh.mid) ?? null;    // the number read on the thumbnail itself
  }
  say(`Thumbnails: ${st.shots.length}, ${retake.length} retaken from the exact middle.`);
  st.withDesc = !!dbox;
  if (dbox) {
    await readDescriptions(st.shots, descIms, (k, t) => status(`Reading descriptions… ${k} of ${t}`));
    descIms.clear();
  }
  const geo = x => x.gs.map(c => [c.x0, c.x1, c.y1 - c.y0 + 1, c.under ? 1 : 0]);
  st.debug = { codes, raw, sampleFrames: samples.map(x => x.n), exact: [...exact],
    geometry: samples.filter(x => x.gs.length).filter((_, k) => k % 25 === 0).map(x => ({ n: x.n, code: codeOf(x.ids, x.gs), g: geo(x) })),
    groups: groups.map(g => ({ label: g.label, n: g.n, votes: g.votes })),
    groupDist: groups.map(a => groups.map(b => Math.round(shapeDist(a.rep, b.rep)))),
    shots: st.shots.map(s => ({ code: s.code, frames: s.frames, first: s.first, mid: s.mid, thumbCode: s.thumbCode, desc: s.desc })) };
  showResults();
  status(`Done in ${((performance.now() - t0) / 1000).toFixed(0)} s: ${st.shots.length} shots.`);
  $('bar').value = 1;
}

// l/I/| and 1, O/o and 0 look alike: a character that mostly sits next to digits is a digit
// Two groups that look clearly different are different characters (6 and 0, G and 0, C and G).
// Where two share a label, the one with the weaker claim to it takes its next reading.
function distinctLabels(groups) {
  for (let round = 0; round < 3; round++) {
    let changed = false;
    const read = groups.filter(g => g.votes?.length && g.label !== '?');
    for (const a of read) for (const b of read) {
      if (a === b || a.label !== b.label || shapeDist(a.rep, b.rep) < 34) continue;
      const share = g => (g.votes.find(v => v[0] === g.label)?.[1] || 0) / g.votes.reduce((t, v) => t + v[1], 0);
      const weak = share(a) * a.n < share(b) * b.n ? a : b;
      const used = new Set(read.filter(g => g !== weak && shapeDist(g.rep, weak.rep) >= 34).map(g => g.label));
      const next = weak.votes.find(v => !used.has(v[0]));
      if (next && next[0] !== weak.label) { weak.label = next[0]; changed = true; }
    }
    if (!changed) break;
  }
}
function fixLookalikes(groups, samples) {
  const isDigit = i => typeof i === 'number' && /[0-9]/.test(groups[i]?.label || '');
  groups.forEach((g, gi) => {
    const to = /^[lI|i]$/.test(g.label) ? '1' : /^[Oo]$/.test(g.label) ? '0' : null;
    if (!to) return;
    let digits = 0, other = 0;
    for (const s of samples) s.ids.forEach((id, p) => {
      if (id !== gi) return;
      for (const q of [p - 1, p + 1]) if (q >= 0 && q < s.ids.length) { if (isDigit(s.ids[q])) digits++; else other++; }
    });
    if (digits > other) g.label = to;
  });
}
// Pairs [i, j] of a[i] and b[j] lined up by the fewest edits (matches and substitutions).
function align(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : 0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  const out = []; let i = a.length, j = b.length;
  while (i > 0 && j > 0) {
    if (d[i][j] === d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) { out.push([i - 1, j - 1]); i--; j--; }
    else if (d[i][j] === d[i - 1][j] + 1) i--; else j--;
  }
  return out.reverse();
}
function editDistance(a, b) {
  a = a || ''; b = b || '';
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

// a picture of the label as read, for checking by eye
function labelURL(s) { return grayToURL({ w: s.im.w, h: s.im.h, g: glyphMask(s) }, 260); }
function glyphMask(s) { const g = new Uint8Array(s.im.w * s.im.h); for (const c of s.gs) for (const j of c.px) g[j] = 255; return g; }

// Clean up misread labels in the sampled codes (as in video_shots_to_sheet.py).
function smooth(codes) {
  const c = codes.slice();
  for (let i = 1; i < c.length - 1; i++) if (c[i] !== c[i - 1] && c[i - 1] === c[i + 1]) c[i] = c[i - 1];
  const len = {}; for (const x of c) if (x) len[x.length] = (len[x.length] || 0) + 1;
  const usual = +(Object.entries(len).sort((a, b) => b[1] - a[1])[0]?.[0] || 0);
  for (let i = 0; i < c.length; i++) if (c[i] && (c[i].length < usual * 0.6 || /\?/.test(c[i]) && c[i].replace(/\?/g, '').length < usual * 0.6)) c[i] = null;
  const runs = [];
  for (const x of c) { if (runs.length && runs.at(-1)[0] === x) runs.at(-1)[1]++; else runs.push([x, 1]); }
  runs.forEach((r, i) => {
    const prev = runs[i - 1]?.[0], next = runs[i + 1]?.[0];
    // a label read with characters missing (EP01_SH05, P01_SH035) is the neighbour it is part of;
    // a longer one (EP01_SH037a next to EP01_SH037) is a real shot and stays
    if (r[0] && r[0].length < usual) { for (const n of [prev, next]) if (n && n !== r[0] && n.includes(r[0])) { r[0] = n; break; } }
    if (r[0] == null && prev && prev === next) r[0] = prev;
    else if (r[0] && r[1] <= 2 && prev && next && prev === next && r[0] !== prev) r[0] = prev;
  });
  const out = []; for (const [x, n] of runs) for (let k = 0; k < n; k++) out.push(x);
  return out;
}

// ---------- 4. results ----------
function thumbMismatch(sh) { return sh.thumbCode != null && sh.thumbCode !== sh.code && editDistance(sh.thumbCode, sh.code) > 1; }

const shown = new Map(); // thumbnail Blob -> its object URL, so each is made once and freed
function thumbURL(b) { if (!shown.has(b)) shown.set(b, URL.createObjectURL(b)); return shown.get(b); }
function forgetResults() { for (const u of shown.values()) URL.revokeObjectURL(u); shown.clear(); st.shots = []; st.debug = null; $('rows').textContent = ''; }
function showResults() {
  $('s4').classList.remove('hide'); setStep(4); $('table').classList.toggle('nodesc', !st.withDesc);
  const len = {}; for (const s of st.shots) len[s.code.length] = (len[s.code.length] || 0) + 1;
  const usual = +(Object.entries(len).sort((a, b) => b[1] - a[1])[0]?.[0] || 0);
  const tb = $('rows'); tb.textContent = '';
  let flagged = 0;
  st.shots.forEach((sh, i) => {
    const tr = document.createElement('tr'), why = reasons(sh, usual);
    if (why.length) { tr.className = 'flag'; flagged++; }
    const td = () => tr.appendChild(document.createElement('td'));
    td().textContent = i + 1;
    const a = td(); if (sh.label) { const im = new Image(); im.className = 'lab'; im.src = sh.label; im.alt = 'Label as read'; a.appendChild(im); }
    const b = td(), inp = document.createElement('input'); inp.type = 'text'; inp.className = 'shotcode'; inp.value = sh.code; inp.id = 'code-' + i;
    inp.setAttribute('aria-label', `Shot number of row ${i + 1}`); inp.oninput = () => { sh.code = inp.value.trim(); }; b.appendChild(inp);
    if (why.length) { const w = document.createElement('span'); w.className = 'why'; w.textContent = why.join(' · '); b.appendChild(w); }
    const c = td(); c.className = 'frames'; c.textContent = sh.frames;
    const sm = document.createElement('small'); sm.textContent = `${fmtTime(sh.frames / (st.fps || 24))} · from frame ${sh.first + 1}`; c.appendChild(sm);
    const d = td(); if (sh.thumb) { const im = new Image(); im.className = 'thumb'; im.src = thumbURL(sh.thumb); im.alt = 'Thumbnail of ' + sh.code; d.appendChild(im); }
    const dd = td(); dd.className = 'dcol';
    if (st.withDesc) { const ta = document.createElement('textarea'); ta.className = 'desc'; ta.id = 'desc-' + i; ta.value = sh.desc || '';
      ta.rows = Math.max(2, (sh.desc || '').split('\n').length); ta.setAttribute('aria-label', `Description of row ${i + 1}`);
      ta.oninput = () => { sh.desc = ta.value; }; dd.appendChild(ta); }
    const e = td(); if (i > 0) { const btn = document.createElement('button'); btn.className = 'join'; btn.textContent = 'Join to row above';
      btn.onclick = () => { const up = st.shots[i - 1]; up.frames += sh.frames; up.last = sh.last; up.desc ||= sh.desc; st.shots.splice(i, 1); showResults(); }; e.appendChild(btn); }
    tb.appendChild(tr);
  });
  const total = st.shots.reduce((t, s) => t + s.frames, 0);
  const stats = [[st.shots.length, 'shots'], [total.toLocaleString(), 'frames'], [fmtTime(total / (st.fps || 24)), 'running time'], [flagged, 'to check']];
  const box = $('stats'); box.textContent = '';
  stats.forEach(([v, l], k) => { const d = document.createElement('div'); d.className = 'stat' + (k === 3 && flagged ? ' warn' : ''); const b = document.createElement('b'); b.textContent = v;
    const sp = document.createElement('span'); sp.textContent = l; d.append(b, sp); box.appendChild(d); });
}
function reasons(sh, usual) {
  const r = [];
  if (/\?/.test(sh.code)) r.push('some characters unreadable');
  else if (sh.code.length !== usual) r.push('different length from the other shot numbers');
  if (sh.frames < SAMPLE) r.push('very short shot');
  if (thumbMismatch(sh)) r.push(`thumbnail reads ${sh.thumbCode}`);
  return r;
}
function finalRows() { // join neighbouring rows with the same shot number
  const out = [];
  for (const s of st.shots) { const up = out.at(-1); if (up && up.code === s.code) { up.frames += s.frames; up.desc ||= s.desc; } else out.push({ ...s }); }
  return out;
}
$('copy').onclick = async () => {
  const cell = v => /[\t\n"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; // spreadsheets paste this as one cell
  const t = [['Shot #', 'Frame Count', ...(st.withDesc ? ['Description'] : [])].join('\t'),
    ...finalRows().map(r => [r.code, r.frames, ...(st.withDesc ? [cell(r.desc || '')] : [])].join('\t'))].join('\n');
  try { await navigator.clipboard.writeText(t); $('copy').textContent = 'Copied'; setTimeout(() => $('copy').textContent = 'Copy as text', 1500); }
  catch { $('copy').textContent = 'Copy failed'; }
};
// the sheet as it will be saved: the same rows and columns, before anything is downloaded
$('xlsx').onclick = () => {
  if (!st.shots.length) return;
  const rows = finalRows(), t = $('xpsheet'); t.textContent = '';
  const cols = ['A', 'B', 'C', ...(st.withDesc ? ['D'] : [])], widths = [130, 90, 248, 330];
  const head = t.createTHead().insertRow(); head.appendChild(document.createElement('th'));
  cols.forEach((c, k) => { const th = document.createElement('th'); th.textContent = c; th.style.minWidth = widths[k] + 'px'; head.appendChild(th); });
  const body = t.createTBody();
  const line = (n, cells, cls) => { const tr = body.insertRow(); if (cls) tr.className = cls;
    const th = document.createElement('th'); th.className = 'rn'; th.textContent = n; tr.appendChild(th);
    cells.forEach(c => { const td = tr.insertCell(); if (c && c.nodeType) td.appendChild(c); else if (c != null) td.textContent = c; }); return tr; };
  line(1, ['Shot #', 'Frame Count', 'Thumbnail', ...(st.withDesc ? ['Description'] : [])], 'h');
  rows.forEach((r, i) => {
    let im = null; if (r.thumb) { im = new Image(); im.src = thumbURL(r.thumb); im.alt = 'Thumbnail of ' + r.code; }
    const tr = line(i + 2, [r.code, r.frames, im, ...(st.withDesc ? [r.desc || ''] : [])]);
    tr.cells[2].className = 'n'; if (st.withDesc) tr.cells[4].className = 'd';
  });
  const joined = st.shots.length - rows.length;
  $('xpinfo').textContent = `${rows.length} shots${joined ? ` (${joined} neighbouring rows with the same number joined)` : ''} · saved as “${st.file.name.replace(/\.[^.]+$/, '')} shots.xlsx”`;
  $('xprev').showModal(); $('xpsave').focus();
};
$('xpback').onclick = () => $('xprev').close();
$('xpsave').onclick = async () => {
  if (!st.shots.length) return;
  $('xprev').close();
  const rows = finalRows(), wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Shots');
  ws.columns = [{ header: 'Shot #', width: 18 }, { header: 'Frame Count', width: 12 }, { header: 'Thumbnail', width: 34 },
    ...(st.withDesc ? [{ header: 'Description', width: 44 }] : [])];
  ws.getRow(1).font = { bold: true }; ws.views = [{ state: 'frozen', ySplit: 1 }];
  const cellW = 240, cellH = 135;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], row = ws.addRow(st.withDesc ? [r.code, r.frames, null, r.desc || ''] : [r.code, r.frames]);
    row.height = cellH * 0.75; row.alignment = { vertical: 'middle' };
    if (st.withDesc) row.getCell(4).alignment = { vertical: 'middle', wrapText: true }; // line breaks as in the video
    if (!r.thumb) continue;
    const buf = await r.thumb.arrayBuffer(), bmp = await createImageBitmap(r.thumb);
    const k = Math.min((cellW - 4) / bmp.width, (cellH - 4) / bmp.height);
    const id = wb.addImage({ buffer: buf, extension: 'jpeg' });
    // Both corners inside its cell, given in exact units (EMU, 9525 a pixel), so it keeps the
    // video's shape: the library's fractions of a column are not real widths, and its
    // one-corner form carries a setting outside the file format that strict readers reject.
    const iw = Math.round(bmp.width * k), ih = Math.round(bmp.height * k), px = 9525;
    ws.addImage(id, { tl: { nativeCol: 2, nativeColOff: 2 * px, nativeRow: i + 1, nativeRowOff: 2 * px },
      br: { nativeCol: 2, nativeColOff: (2 + iw) * px, nativeRow: i + 1, nativeRowOff: (2 + ih) * px }, editAs: 'oneCell' });
  }
  const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const name = st.file.name.replace(/\.[^.]+$/, '') + ' shots.xlsx';
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  removeVideo(`Excel file saved: ${name}. The video and everything taken from it have been removed from this page.`);
};
// Forget the video and all that came from it: snapshots, label images, thumbnails, results.
// (The original file on the computer's disk is the person's own; a web page cannot delete it.)
function removeVideo(message) {
  st.stop = true; forgetResults();
  $('xpsheet').textContent = ''; if ($('xprev').open) $('xprev').close();
  st.file = null; st.snaps = []; st.snapIndex = 0; st.box = null; st.dbox = null; st.preview = null; st.withDesc = false;
  updateStart();
  $('dsome').classList.add('hide'); $('dnone').classList.remove('hide'); $('dcrop').removeAttribute('src'); setMode('shot');
  $('file').value = '';
  const c = $('snap'); c.width = c.height = 0;
  $('crop').removeAttribute('src'); $('strip').textContent = ''; $('reads').textContent = '–';
  $('fileinfo').textContent = ''; $('status').textContent = ''; $('log').textContent = '';
  $('bar').classList.add('hide'); $('stop').classList.add('hide'); $('start').disabled = false;
  $('stagehint').classList.remove('hide');
  $('work').classList.add('hide'); $('s4').classList.add('hide'); $('s1').classList.remove('hide');
  setStep(1); $('loaderr').style.color = 'var(--ok)'; $('loaderr').textContent = message;
  scrollTo(0, 0);
}

// Installable and usable offline (served over https only; the desktop app has its own files)
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  // a newer version took over: show it, unless a video is open (never lose work)
  let had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !st.file) location.reload(); had = true; });
}
let installPrompt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; $('install').classList.remove('hide'); });
$('install').onclick = async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; $('install').classList.add('hide'); };
addEventListener('appinstalled', () => $('install').classList.add('hide'));
}
