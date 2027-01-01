'use strict';
// 219 (sahip: "başka böyle hatalar var mı"): what you are reading does not slide away, what you were writing is not lost,
// and the second click of a double click does not fall on what was behind a window that has just closed.
const Keep = {
  ROWS: { list: '#list .item[data-id]', gallery: '#gallery .tile[data-id]' }, kept: {}, last: '',
  sig: () => JSON.stringify([S.filter, S.listFrom || 0, S.folder || '', S.sortPrio || '', S.searchOn ? S.q : '']),
  // ---- the place you are reading at: the rows on the screen and how high they stand
  top(e) { let y = 0; for (; e; e = e.offsetParent) y += e.offsetTop; return y - scrollY; }, // where it will stand, not where a running animation shows it
  mark(v) {
    if (!this.ROWS[v] || scrollY < 60) return null; const rows = [];
    for (const e of document.querySelectorAll(this.ROWS[v])) { const h = e.offsetHeight, y = h && this.top(e); if (!h || y + h < 90) continue; if (y > innerHeight || rows.length > 30) break; rows.push([e.dataset.id, y]); }
    return rows.length ? { v, rows } : null;
  },
  put(m) { // the first of those rows that is still there goes back to its height (a deleted one is skipped)
    for (const [id, top] of m?.rows || []) { const e = document.querySelector(`${this.ROWS[m.v].split(' ')[0]} [data-id="${CSS.escape(id)}"]`); if (!e?.getClientRects().length) continue;
      const d = this.top(e) - top; if (Math.abs(d) > 1) scrollBy({ top: d, behavior: 'instant' }); return; }
  },
  spots: new Map(),
  before() { const g = this.sig(), was = this.last, here = this.view === S.view, same = g === was && here; this.last = g;
    if (here && !same) { // a search starts: remember the page under it; the search is cleared: that page again, at the same rows
      const q = JSON.parse(was || '[]')[4]; if (!q && S.searchOn) this.spots.set(was, this.mark(S.view)); else if (q && !S.searchOn) { const m = this.spots.get(g); this.spots.clear(); return m || null; } }
    return same ? this.mark(S.view) : null; }, // only when new data redraws the same page
  after(m) { const from = this.view; this.view = S.view;
    const g = this.again; if (g) { if (S.loaded || g.v !== S.view) this.again = null; if (g.v === S.view && g.sig === this.sig()) { this.hold(g.m); return true; } } // after a reload: the last 60 days are drawn first, an older row comes a moment later
    if (m) { this.put(m); const y = scrollY; requestAnimationFrame(() => Math.abs(scrollY - y) < 3 && this.put(m)); // rows off the screen get their real height a frame later (content-visibility)
      return m.rows.every(([id]) => byId(id) && !byId(id).deleted); } // true: nothing on the screen went away → no gliding rows
    const k = from !== S.view && this.kept[S.view]; if (k && k.sig === this.sig()) this.hold(k.m); },
  hold(m) { this.put(m); let y = scrollY; const again = () => { if (Math.abs(scrollY - y) < 3) { this.put(m); y = scrollY; } else y = -1e9; }; requestAnimationFrame(again); setTimeout(again, 250); document.fonts?.ready.then(() => requestAnimationFrame(again)); }, // heights settle a little later; a hand that scrolled meanwhile wins
  leave(v) { if (this.ROWS[v]) this.kept[v] = { m: this.mark(v), sig: this.last }; }, // list → board → list: the same rows again
  // ---- the same page again after a reload (30 minutes, this window only): the board's camera, or the rows of the list
  place: {
    K: 'hn-place', seen: null, // the rows as they stood when the scrolling stopped: while a page is closing the browser answers with guessed row heights
    note() { this.seen = null; clearTimeout(this.t); this.t = setTimeout(() => { if (Keep.ROWS[S.view] && !document.hidden) this.seen = { g: S.view + Keep.sig(), m: Keep.mark(S.view) }; }, 200); },
    save() { if (!S.loaded) return; try { sessionStorage.setItem(this.K, JSON.stringify({ t: now(), v: S.view, sig: Keep.sig(), limit: S.limit, m: this.seen?.g === S.view + Keep.sig() ? this.seen.m : Keep.mark(S.view), b: S.view === 'board' ? Board.stay() : null })); } catch { } },
    load() { let d = null; try { d = JSON.parse(sessionStorage.getItem(this.K) || 'null'); } catch { } if (!d || now() - d.t > 18e5 || d.v !== S.view) return;
      if (d.b) Board.back(d.b); else if (d.m && d.sig === Keep.sig()) { history.scrollRestoration = 'manual'; S.limit = Math.min(1500, Math.max(S.limit, d.limit || 0)); Keep.again = { v: d.v, m: d.m, sig: d.sig }; } },
  },
  // ---- Nts open in two windows: what one writes, the other takes over at once. Before, the other kept its old copy and wrote it back over the new text
  tabs: {
    ids: new Set(), all: false,
    init() {
      if (!('BroadcastChannel' in window)) return; const ch = new BroadcastChannel('nts-items'), put = DB.putMany, clear = DB.clear;
      DB.putMany = async (st, v) => { const r = await put(st, v); if (st === 'items' && v.length) ch.postMessage(v.length > 300 ? { all: 1 } : { ids: v.map(i => i.id) }); return r; };
      DB.clear = async st => { const r = await clear(st); if (st === 'items') ch.postMessage({ gone: 1 }); return r; };
      ch.onmessage = e => { const d = e.data || {}; if (d.gone) return setTimeout(() => location.reload(), 1500); // everything was deleted there: not written back from here
        if (d.all) this.all = true; for (const id of d.ids || []) this.ids.add(id); clearTimeout(this.t); this.t = setTimeout(() => this.take(), 40); };
    },
    async take() {
      if (!S.loaded || (Lock.conf && !Crypt.key)) { this.t = setTimeout(() => this.take(), S.loaded ? 2000 : 300); return; } // still starting, or locked
      const all = this.all, ids = [...this.ids]; this.all = false; this.ids.clear();
      this.adopt(all ? await DB.all('items') : (await Promise.all(ids.map(id => DB.get('items', id)))).filter(Boolean));
    },
    adopt(list) { // only what is newer there
      const add = list.filter(x => { const l = byId(x.id); return !l || (x.updatedAt || 0) > (l.updatedAt || 0); }); if (!add.length) return 0;
      const map = new Map(S.items.map(i => [i.id, i])); for (const x of add) { indexItem(x); map.set(x.id, x); }
      S.items = [...map.values()]; runSearch(); render(); AI.dot(); return add.length;
    },
  },
  // ---- the half-written text in the box: kept on this device for 12 hours, until it is sent or wiped
  draft: {
    K: 'hn-draft', ready: false,
    soon() { if (!this.ready) return; clearTimeout(this.t); this.t = setTimeout(() => this.now(), 300); },
    now() { if (!this.ready) return; clearTimeout(this.t); const v = S.mode === 'note' ? $('#input').value : ''; try { v.trim() && v.length < 50000 ? localStorage.setItem(this.K, JSON.stringify({ v, t: now() })) : localStorage.removeItem(this.K); } catch { } },
    load() { this.ready = true; const inp = $('#input'); if (inp.value || S.mode !== 'note') return; try { const d = JSON.parse(localStorage.getItem(this.K) || 'null'); if (d?.v && now() - d.t < 12 * 36e5) { inp.value = d.v; autoGrow(); } } catch { } },
  },
  // ---- the page can go away before the database has written: until it has, the same words also stand here, and the next start puts them back
  late: {
    K: 'hn-late',
    set(id, ch) { const k = now() + ':' + id; try { localStorage.setItem(this.K, JSON.stringify({ k, id, ch, t: now() })); } catch { } return k; },
    done(k) { try { if (JSON.parse(localStorage.getItem(this.K) || 'null')?.k === k) localStorage.removeItem(this.K); } catch { } },
    load() { let d = null; try { d = JSON.parse(localStorage.getItem(this.K) || 'null'); localStorage.removeItem(this.K); } catch { }
      const i = d && byId(d.id); if (i && !i.deleted && (i.updatedAt || 0) < d.t) upsert([{ ...i, ...d.ch }]); }, // written in time, or changed since: nothing to do
  },
  // ---- an open record window saves while you write and when the page is left, not only when it is closed
  win() { const d = $('#sheet'); clearTimeout(this._w); if (!d.open || d._closing) return; d._commit?.(true); },
  init() {
    this.place.load(); this.tabs.init(); addEventListener('scroll', () => this.place.note(), { passive: true });
    const sh = $('#sheet'), out = () => { this.draft.now(); this.win(); this.place.save(); };
    sh.addEventListener('input', () => { clearTimeout(this._w); this._w = setTimeout(() => this.win(), 500); });
    sh.addEventListener('close', () => { clearTimeout(this._w); if (this.stale) { this.stale = false; S.items = [...S.items]; runSearch(); render(); } }); // those saves did not redraw the page behind the window
    addEventListener('pagehide', out); document.addEventListener('visibilitychange', () => document.hidden && out());
    let hit = null; // the last click inside a window
    for (const ev of ['pointerdown', 'mousedown', 'click', 'dblclick']) addEventListener(ev, e => {
      if (!hit || e.timeStamp - hit.t > 450 || Math.hypot(e.clientX - hit.x, e.clientY - hit.y) > 14) return;
      if (!hit.d.open || hit.d._closing) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
    addEventListener('click', e => { const d = e.detail && e.target.closest?.('dialog'); hit = d ? { t: e.timeStamp, x: e.clientX, y: e.clientY, d } : null; }, true);
  },
};
