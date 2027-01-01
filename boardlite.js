'use strict';
// 168 (sahip: "uzaklaşınca kalite düşse, fotoğraf gibi olsun, zaten uzaktan anlaşılmıyor"): below LITE zoom the board stops keeping
// hundreds of real cards in the page and paints them on ONE canvas instead — a plain card box, its picture when there is one,
// two grey lines for the words. Drawn per frame from Board.M (a few ms for thousands of cards); the real cards come back when you
// zoom in. Day heads, cluster shapes and titles stay as they are.
const BoardLite = {
  LITE: .4, // below 40 % the words are not readable anyway
  rows: new WeakMap(), imgs: new Map(), asked: new Set(), // id → Image (thumbnails already made on this device)
  zooming: false, // 170: while a zoom is moving every card is painted (one canvas); the real cards come back when it rests (180 ms)
  on() { const c = S.cam; return S.view === 'board' && !!c && (c.k < this.LITE || (this.zooming && !reduced() && Board.M?.size > 40)) && (c.k >= Board.FAR || Board.mode() === 'topic'); },
  cv() {
    if (this._cv) return this._cv;
    const c = document.createElement('canvas'); c.className = 'board-lite'; c.setAttribute('aria-hidden', 'true');
    $('#board').insertBefore(c, $('#plane').nextSibling); return this._cv = c;
  },
  colors() {
    if (this._col && this._th === document.documentElement.dataset.theme) return this._col;
    const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim();
    this._th = document.documentElement.dataset.theme;
    return this._col = { card: v('--surface') || '#fff', line: v('--line') || '#ddd', ink: v('--line-2') || '#ccc', pic: v('--surface-2') || '#eee', text: v('--text') || '#111',
      link: v('--t-link'), note: v('--t-note'), file: v('--t-file'), image: v('--t-img'), video: v('--t-img'), audio: v('--t-file'), pdf: v('--t-file'), chat: v('--t-note'),
      mark: Object.fromEntries(COLORS.map(([c]) => [c, v('--c-' + c)])), dark: this._th === 'dark', font: getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif' };
  },
  // 219: a note keeps its own colour and its words from far away (every one was yellow, and a text without paper was not there at all)
  note(g, i, X, Y, W, H, k, col) {
    const own = col.mark[i.color], big = i.sticky === 'text', s = (i.fs || (big ? 20 : 15)) * k, lh = s * (big ? 1.45 : 1.5), pad = (big ? 4 : 14) * k;
    if (!big) { const r = Math.max(1, 4 * k); g.beginPath(); g.roundRect(X, Y, W, H, [r, r, 14 * k, r]); g.fillStyle = col.card; g.fill(); g.globalAlpha = col.dark ? .22 : .3; g.fillStyle = own || col.mark.yellow; g.fill(); g.globalAlpha = 1; }
    if (s < 1 || !i.text) return; const f = (px, b = big) => `${b ? 600 : 400} ${px}px ${col.font}`, max = big ? 420 : W / k - 28;
    let rows = this.rows.get(i); // cut into lines once, at full size (an edited note is a new object)
    if (!rows) { rows = []; g.font = f(s / k);
      for (const l0 of i.text.split('\n')) { const l = l0.replace(/^\s*(#{1,3} |- \[[ x]\] |> )/, '').replace(/^\s*[-*] /, '• ').replace(/\*\*|__|~~|`/g, '').trim().slice(0, 200); if (!l || rows.length > 11) continue;
        let row = ''; for (const w of l.split(' ')) { if (row && g.measureText(row + ' ' + w).width > max) { rows.push(row); row = w; } else row = row ? row + ' ' + w : w; } rows.push(row); }
      rows = rows.map(t => ({ t, w: g.measureText(t).width, rtl: /^[^a-z\u00c0-\u024f]*[\u0590-\u08ff]/i.test(t) })); this.rows.set(i, rows); }
    g.save(); if (!big && s >= 5) { g.beginPath(); g.rect(X, Y, W, H); g.clip(); } g.fillStyle = big && own ? own : col.text; g.font = f(s); g.textBaseline = 'top'; g.textAlign = 'left'; let y = Y + (big ? 2 : 12) * k;
    for (const { t, w, rtl } of rows) { if (!big && y + s > Y + H) break; const x = rtl && !big ? X + W - pad - w * k : X + pad;
      if (s < 5) { g.globalAlpha = .55; g.fillRect(x, y + s * .25, Math.min(max, w) * k, Math.max(1, s * .45)); } // too small to read: a line where the words are
      else { g.direction = rtl ? 'rtl' : 'ltr'; g.fillText(t, x, y); } y += lh; }
    g.restore();
  },
  draw() {
    const on = this.on(), c = this._cv;
    if (!on) { if (c && !c.hidden) { c.hidden = true; } return; }
    const cv = this.cv(), [w, h] = Board.size(), dpr = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
    cv.hidden = false;
    const g = cv.getContext('2d'), { k, x: ox, y: oy } = S.cam, col = this.colors(), want = [];
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const x1 = -ox / k - 300, y1 = -oy / k - 300, x2 = (w - ox) / k + 300, y2 = (h - oy) / k + 300, r = Math.max(2, 10 * k);
    for (const m of Board.M.values()) {
      if (m.x > x2 || m.x + m.w < x1 || m.y > y2 || m.y + m.h < y1) continue;
      const X = m.x * k + ox, Y = m.y * k + oy, W = m.w * k, H = (m.auto ? m.h : Board.est(m.i)) * k;
      if (m.i.sticky) { this.note(g, m.i, X, Y, W, H, k, col); continue; }
      g.fillStyle = col.card; g.beginPath(); g.roundRect(X, Y, W, H, r); g.fill();
      g.strokeStyle = col.line; g.lineWidth = 1; g.stroke(); const mk = col.mark[m.i.color]; if (mk) { g.fillStyle = g.strokeStyle = mk; g.globalAlpha = .06; g.fill(); g.globalAlpha = .38; g.stroke(); g.globalAlpha = 1; } // 219: its colour, as close up
      let ty = Y + 8 * k;
      if (!hasVisual(m.i)) { // 169: an empty box says what it holds — its kind's icon in its kind's colour, big enough to see from afar
        const kd = this.kind(m.i), s = Math.min(W, H) * (k > .45 ? .22 : .42); if (s > 5) { const ix = k > .45 ? X + 12 * k : X + (W - s) / 2, iy = k > .45 ? Y + H - s - 10 * k : Y + (H - s) / 2;
          g.save(); g.translate(ix, iy); g.scale(s / 24, s / 24); g.strokeStyle = col[kd] || col.ink; g.lineWidth = 2; g.lineCap = g.lineJoin = 'round'; for (const p of this.icon(kd)) g.stroke(p); g.restore(); }
        if (k <= .45) continue; }
      if (hasVisual(m.i)) {
        const ph = (BoardPic.h ? BoardPic.h(m.i) : 132) * k, im = this.imgs.get(m.i.id);
        g.save(); g.beginPath(); g.roundRect(X, Y, W, ph, [r, r, 0, 0]); g.clip();
        if (im?.complete && im.naturalWidth) { const s = Math.max(W / im.naturalWidth, ph / im.naturalHeight); g.drawImage(im, X + (W - im.naturalWidth * s) / 2, Y, im.naturalWidth * s, im.naturalHeight * s); }
        else { g.fillStyle = col.pic; g.fillRect(X, Y, W, ph); if (!this.asked.has(m.i.id)) want.push(m.i); }
        g.restore(); ty = Y + ph + 8 * k;
      }
      if (k > .45) { g.fillStyle = col.text; g.font = `600 ${13 * k}px system-ui, sans-serif`; g.save(); g.beginPath(); g.rect(X, ty, W - 8 * k, 40 * k); g.clip(); g.fillText(titleOf(m.i).slice(0, 60), X + 12 * k, ty + 14 * k, W - 24 * k); g.restore(); } // near: the real title
      else if (k > .06) { g.fillStyle = col.ink; const lh = Math.max(1, 7 * k); g.fillRect(X + 12 * k, ty + 4 * k, W * .7, lh); g.fillRect(X + 12 * k, ty + 16 * k, W * .45, lh); }
    }
    for (const i of want.slice(0, 12)) this.load(i);
  },
  kind(i) {
    if (i.conv) return 'chat';
    if (i.type === 'link') { const e = Rich.embed(i); return e && ['yt', 'vimeo', 'insta', 'tiktok'].includes(e.k) ? 'video' : e?.k === 'spotify' ? 'audio' : 'link'; }
    if (i.type === 'file') { const k = fileKind(i); return k === 'text' ? 'note' : ['image', 'video', 'audio', 'pdf'].includes(k) ? k : 'file'; }
    return 'note';
  },
  paths: new Map(),
  icon(n) { // the app's own icon (24×24 svg markup in I) as canvas paths
    let p = this.paths.get(n); if (p) return p; p = []; const src = (typeof I !== 'undefined' && I[n]) || '';
    for (const m of src.matchAll(/\sd="([^"]+)"/g)) p.push(new Path2D(m[1]));
    for (const m of src.matchAll(/<circle[^>]*cx="([\d.]+)"[^>]*cy="([\d.]+)"[^>]*r="([\d.]+)"/g)) { const c = new Path2D(); c.arc(+m[1], +m[2], +m[3], 0, 7); p.push(c); }
    for (const m of src.matchAll(/<rect[^>]*x="([\d.]+)"[^>]*y="([\d.]+)"[^>]*width="([\d.]+)"[^>]*height="([\d.]+)"/g)) { const c = new Path2D(); c.rect(+m[1], +m[2], +m[3], +m[4]); p.push(c); }
    this.paths.set(n, p); return p;
  },
  load(i) {
    this.asked.add(i.id); // asked once
    Prev.thumb(i).then(u => { if (!u) return; const im = new Image(); im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.onload = () => { this.imgs.set(i.id, im); this.soon(); }; im.src = u; }, () => { });
  },
  soon() { if (this._q) return; this._q = requestAnimationFrame(() => { this._q = 0; this.draw(); }); },
};
