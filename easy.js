'use strict';
// 173–176 (owner's picks: design/ilk-acilis-choices.json). Easy = the plain screen a NEW browser starts with: one box in the middle,
// "Şimdi sor" after the first record, then only Akış · Sor · Pano; Galeri, Görevler, filters and Takvim open when there is something
// for them. Box = one box that says before sending whether it will save, ask or find. A browser that already has records keeps its
// screen; both can be turned on or off in Ayarlar → Görünüm. Rules without AI: guess.js. State: localStorage hn-easy, hn-box.
const Easy = {
  on: false, st: {}, th: 0, tried: new Set(),
  FILTERS: 20, // records before the filters and Takvim are worth a button
  read() { try { return JSON.parse(localStorage.getItem('hn-easy') || 'null'); } catch { return null; } },
  save() { try { localStorage.setItem('hn-easy', JSON.stringify(this.st)); } catch { } },
  // before the first drawing: is this a new person? (no records, never saw the old tour, not signed in, no bridge)
  async boot(older) {
    let st = this.read();
    if (!st) {
      let seen = true; try { seen = !!(localStorage.getItem('hn-tour') || localStorage.getItem('hn-tour-at')); } catch { }
      const few = S.items.length <= 5 && S.items.every(i => now() - (i.createdAt || 0) < 864e5); // the first thing may come from the share menu
      if (seen || !few || Cloud.on() || S.settings.bridgeToken || (await older()).length) return this.apply();
      st = { on: 1, auto: 1, t: now(), step: 'new', open: [] };
    }
    this.st = st; this.on = !!st.on; if (this.on) { this.save(); if (!['list', 'board', 'gallery', 'todo', 'cal'].includes(this.last())) S.view = 'list'; }
    this.apply();
  },
  last() { try { return localStorage.getItem('hn-view'); } catch { return null; } },
  apply() {
    const b = document.body.classList; if (!this.on) { b.remove('fresh', 'fresh-wa'); $('#tryit')?.remove(); $('#askit')?.remove(); } // turned off while the box stood in the middle
    b.toggle('easy', this.on); b.toggle('easy-f', !this.on || this.has('filters')); b.toggle('easy-nav', this.on && this.nav()); b.toggle('noai', this.noAi()); Box.apply(); this.size();
  },
  has(k) { return (this.st.open || []).includes(k); },
  nav() { return this.st.step === 'done'; },
  fresh() { return this.on && this.st.step === 'new'; },
  step(s) { if (this.st.step === s) return; this.st.step = s; this.save(); this.apply(); if (s === 'done') { $('#askit')?.remove(); this.grow(true); render(true); } },
  set(on) { // Ayarlar → Görünüm → Ekran
    if (on === this.on) return;
    this.on = on; this.st = { ...this.st, on: on ? 1 : 0, auto: 0, step: 'done', open: [] }; if (on) this.grow(true); this.save(); if (!on && S.view === 'askv') S.view = 'list'; this.apply(); render(true); setTimeout(fitHud, 60);
  },

  // ---- the tabs ----
  views() {
    if (!this.on) return VIEWS; const v = k => VIEWS.find(x => x[0] === k);
    return [['list', 'inbox', 'Akış'], ['askv', 'spark', 'Sor'], v('board'), ...(this.has('gallery') ? [v('gallery')] : []), ...(this.has('todo') ? [['todo', 'todo', 'Görevler']] : []), ...(this.has('filters') ? [v('cal')] : [])];
  },
  tabs() { // phone: the same tabs at the bottom, under the thumb
    let el = $('#tabs'); if (!this.on || !this.nav()) { if (el) el.hidden = true; return; }
    if (!el) { el = document.createElement('nav'); el.id = 'tabs'; el.className = 'tabs'; el.setAttribute('aria-label', 'Görünüm'); document.body.append(el); el.onclick = e => { const b = e.target.closest('[data-view]'); if (b) { setView(b.dataset.view); scrollTo(0, 0); } }; }
    const h = this.views().map(([v, i, l]) => `<button data-view="${v}" class="${v === this.glow ? 'newtab' : ''}">${ic(i)}<span>${l}</span></button>`).join(''); if (el._h !== h) { el.innerHTML = el._h = h; } el.hidden = false; this.mark(el);
  },
  mark(el = $('#tabs')) { if (el) for (const b of el.children) { const on = b.dataset.view === S.view; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); } },
  size() { // the height the tabs take: the box and everything that floats above it move up by it (not while the keyboard is open)
    const on = this.on && this.nav() && innerWidth < 900 && !document.body.classList.contains('typing'); this.th = on ? 58 : 0;
    const r = document.documentElement.style; r.setProperty('--tabs-h', this.th + 'px'); document.body.classList.toggle('tabs-off', !on);
    const c = $('#composer'), d = c?.closest('.dock'); if (c) { r.setProperty('--dock-h', c.offsetHeight + this.th + 'px'); r.setProperty('--dock-full', d.offsetHeight + this.th + 'px'); }
  },
  grow(quiet) { // something new to show → its tab appears, once
    if (!this.on || !this.nav()) return; const live = alive(), add = [], need = (k, f) => { if (!this.has(k) && f()) add.push(k); };
    need('gallery', () => live.some(i => fileKind(i) === 'image')); need('todo', () => live.some(i => i.todo)); need('filters', () => live.length >= this.FILTERS);
    if (!add.length) return; this.st.open = [...(this.st.open || []), ...add]; this.save(); this.apply(); setTimeout(fitHud, 60);
    const say = { gallery: 'İlk fotoğrafın geldi, Galeri açıldı', todo: 'İlk görevin oldu, Görevler açıldı', filters: 'Kayıtların çoğaldı: süzgeçler ve Takvim açıldı' }[add[0]];
    this.glow = { filters: 'cal' }[add[0]] || add[0]; setTimeout(() => { this.glow = ''; }, 4000); render(true);
    if (!quiet) setTimeout(() => toast(say, 4000, 'spark'), 1800);
  },

  // ---- the first 30 seconds ----
  TRY: ["yarın 10'da dişçi", 'Wifi şifresi: kumes2024', 'https://tr.wikipedia.org/wiki/Ekmek'],
  hello() {
    if (this.wa) return `<div class="hello"><h1>WhatsApp'tan getir</h1><ol class="steps"><li><b>1</b><span>WhatsApp'ta kendine yazdığın sohbeti aç</span></li><li><b>2</b><span>${/iPhone|iPad/.test(navigator.userAgent) ? 'Üstteki ada dokun' : '⋮ → Diğer'} → Sohbeti dışa aktar</span></li><li><b>3</b><span>Çıkan dosyayı burada seç</span></li></ol>
      <div class="row"><button class="btn primary" data-do="wa">${ic('chat', 'sm')}Dosyayı seç</button><button class="btn secondary" data-easy="back">Geri</button></div><p class="fine">Dosya bu cihazda okunur.</p></div>`;
    return `<div class="hello"><h1>Bir şey at</h1><p>Yazı, link, foto. Düzenlemek Nts'in işi.</p></div>`;
  },
  below() { // under the box while it stands in the middle
    let el = $('#tryit'); if (!this.fresh() || this.wa) { el?.remove(); return; } if (el) return;
    el = document.createElement('div'); el.id = 'tryit'; el.className = 'tryit';
    el.innerHTML = this.TRY.map(t => `<button data-try="${esc(t)}">${esc(t.replace('https://', ''))}</button>`).join('') + `<button class="wa" data-easy="wa">${ic('chat', 'sm')}WhatsApp'tan getir</button>`;
    $('#composer').closest('.dock').append(el);
  },
  draw(none) { // called at the end of every drawing
    if (!this.on) return; const b = document.body.classList, was = b.contains('fresh'), fresh = none && this.fresh(), dock = $('#composer').closest('.dock');
    if (was && !fresh) { // the first record: the box glides down to its usual place
      const a = dock.getBoundingClientRect().top; b.remove('fresh', 'fresh-wa'); $('#tryit')?.remove(); const z = dock.getBoundingClientRect().top;
      if (!reduced() && dock.animate) dock.animate([{ transform: `translate(-50%, ${a - z}px)` }, { transform: 'translate(-50%, 0)' }], { duration: 420, easing: Motion.EASE });
    } else b.toggle('fresh', fresh);
    b.toggle('fresh-wa', fresh && !!this.wa); this.below();
    if (!none) { if (this.st.step === 'new') this.step('saved'); if (this._of !== S.items || this._st !== this.st.step) { this._of = S.items; this._st = this.st.step; this.tick(); } }
    b.toggle('noai', this.noAi()); this.tabs(); if (this._v !== S.view) { this._v = S.view; Box.force = ''; updateSend(); } // the box says "Kayıtlarına sor…" on the Sor tab
  },
  offline() { return !S.bridgeOk; }, // no AI connected: guess.js stands in
  tick() { // new records: topics by rule until an AI organizes them, the question to try, tabs that became useful
    const t0 = this.st.t || 0, mine = S.items.filter(i => !i.deleted && !hid(i) && !i.sample && !i.parent && (i.createdAt || (i.source === 'whatsapp' ? i.updatedAt : 0) || 0) >= t0);
    if (this.offline()) { const l = mine.filter(i => i.pending && !(i.tags || []).length && i.source !== 'whatsapp' && !this.tried.has(i.id)); l.forEach(i => this.tried.add(i.id));
      const upd = l.map(i => [i, NtsGuess.topics([i.title, i.text, i.url, i.meta?.title].filter(Boolean).join(' '))]).filter(x => x[1].length).map(([i, tags]) => ({ ...i, tags })); if (upd.length) setTimeout(() => upsert(upd.map(u => ({ ...byId(u.id), tags: byId(u.id)?.tags?.length ? byId(u.id).tags : u.tags })).filter(u => u.id)), 350); }
    if (this.st.step === 'saved') { if (mine.length >= 3 && !mine.some(i => i.source === 'whatsapp')) this.step('done'); else this.offer(mine); }
    this.grow();
    if (!this.st.told && this.nav() && mine.length >= 3 && !Cloud.on()) { this.st.told = 1; this.save(); setTimeout(() => { if (!Cloud.on()) toast('Kayıtların yalnız bu cihazda', 9000, 'cloud', { label: 'Google ile gir', fn: () => Cloud.signIn() }); }, 5000); }
    if (this.st.auto && S.items.some(i => !i.deleted && i.createdAt && i.createdAt < t0 - 864e5 && i.type !== 'bridge' && i.type !== 'ghlink' && i.type !== 'vault')) this.set(false); // older records came (sign-in or a backup): a known user on a new device gets their usual screen
  },
  offer(mine) { // "Şimdi sor: dişçi ne zaman?"
    const l = [...mine].sort((a, b) => (b.createdAt || b.ts) - (a.createdAt || a.ts)), ask = i => NtsGuess.question({ type: i.type, title: titleOf(i), text: i.text, due: i.todo?.due }), own = l.find(x => x.source !== 'whatsapp');
    let q = own && ask(own); if (!q) for (const i of l.slice(0, 400)) { const line = (i.text || '').split('\n').find(t => { const p = NtsGuess.pair(t); return p && p[0].split(/\s+/).length <= 3 && p[1].length < 60; }); if (line) { q = NtsGuess.question({ text: line }); break; } } // WhatsApp: a line like "Wifi şifresi: …", also inside a conversation
    if (!q) { const i = l.find(x => !x.conv); q = i && ask(i); } if (!q) return this.step('done'); // nothing to try: the tabs come right away
    const dock = $('#composer').closest('.dock'); let el = $('#askit'); if (el?.dataset.say === q) return;
    clearTimeout(this._o); this._o = setTimeout(() => { if (this.st.step !== 'saved') return; el = $('#askit') || document.createElement('button'); el.id = 'askit'; el.className = 'askit'; el.dataset.say = q; el.innerHTML = `${ic('spark', 'sm')}<span>Şimdi sor: ${esc(q)}</span>`; dock.insertBefore(el, $('#composer')); this.size(); }, el ? 0 : 900);
  },
  // the answer when no AI is connected: found in the records themselves, the record under it
  reply(q) {
    const docs = alive().filter(i => i.type !== 'draw').sort((a, b) => b.ts - a.ts).slice(0, 3000).map(i => ({ id: i.id, type: i.type, title: titleOf(i), text: i.text, tags: i.tags, due: i.todo?.due, dueText: i.todo?.due ? dueInfo(i.todo.due)?.label : '' })), r = NtsGuess.pick(q, docs), i = r && byId(r.id);
    const head = `<div class="a-head">${ic('spark', 'sm')}<span class="q">${esc(q)}</span><button data-copy title="Cevabı kopyala" aria-label="Cevabı kopyala" style="margin-left:auto">${ic('copy', 'sm')}</button><button data-close title="Kapat" aria-label="Kapat" style="margin-left:0">${ic('x', 'sm')}</button></div>`, foot = this.noAi() ? '' : `<p class="fine">${esc(claudeOff())} Kayıtlarından arandı.</p>`;
    return head + (i ? `<div class="txt big" dir="auto">${esc(r.text)}</div><div class="group" data-open="${i.id}">${itemRow(i, { acts: false })}</div>` : `<div class="txt">Bunu kayıtlarında bulamadım.</div>`) + foot;
  },
  noAi() { return this.on && !S.bridgeOk && !S.settings.bridgeToken && !byId('bridge'); }, // never connected: don't wait for a bridge that isn't there
  answered() { if (this.on && this.st.step === 'saved') setTimeout(() => this.step('done'), 600); },

  askPage() { // the Sor tab
    const el = $('#askv'), qs = [...new Set(alive().filter(i => !i.conv && !i.parent && i.type !== 'draw').sort((a, b) => b.ts - a.ts).slice(0, 12).map(i => NtsGuess.question({ type: i.type, title: titleOf(i), text: i.text, due: i.todo?.due })))].slice(0, 3);
    const h = `<h3>Kayıtlarına sor</h3><p>Cevap yalnız senin attıklarından gelir, altında kaynağı durur.</p><div class="tryit">${qs.map(q => `<button data-say="${esc(q)}">${esc(q)}</button>`).join('')}</div>`; if (el._h !== h) el.innerHTML = el._h = h;
  },
  settings() { // two rows in Ayarlar → Görünüm
    const seg = (k, on, a, b) => `<div class="seg sm">${[[1, a], [0, b]].map(([v, l]) => `<button data-${k}="${v}" class="${!!v === on ? 'on' : ''}" aria-pressed="${!!v === on}">${l}</button>`).join('')}</div>`;
    return `<div class="set-line morn-line"><span>Ekran<small>Sade: Akış, Sor, Pano; gerisi ihtiyaç olunca açılır</small></span>${seg('easyon', this.on, 'Sade', 'Tam')}</div>
      <div class="set-line morn-line"><span>Kutu<small>Tek kutu: kaydet, sor, bul yazıdan anlaşılır</small></span>${seg('boxon', Box.on(), 'Tek kutu', 'Üç mod')}</div>`;
  },
  init() {
    document.addEventListener('click', e => {
      const t = e.target.closest?.('[data-try]'); if (t) { const inp = $('#input'); inp.value = t.dataset.try; autoGrow(); setTimeout(() => { if (inp.value === t.dataset.try) submitBox(); }, 350); return; } // seen in the box first, then sent
      const q = e.target.closest?.('[data-say]'); if (q) { $('#askit')?.remove(); $('#toast').hidden = true; return AI.ask(q.dataset.say); }
      const k = e.target.closest?.('[data-easy]')?.dataset.easy; if (k) { this.wa = k === 'wa'; render(true); return; }
      const s = e.target.closest?.('[data-easyon],[data-boxon]'); if (s) { 'easyon' in s.dataset ? this.set(s.dataset.easyon === '1') : Box.set(s.dataset.boxon === '1'); openSettings(); }
    });
    const inp = $('#input'); inp.addEventListener('focus', () => setTimeout(() => this.size())); inp.addEventListener('blur', () => setTimeout(() => this.size(), 60)); addEventListener('resize', () => this.size());
  },
};

// 175: one box. While typing, the button says what will happen (Kaydet · Sor · Bul); the other two stand below, one tap changes it.
const Box = {
  force: '', ACT: { note: ['plus', 'Kaydet'], ask: ['spark', 'Sor'], find: ['search', 'Bul'] },
  on() { let v = null; try { v = localStorage.getItem('hn-box'); } catch { } return v == null ? Easy.on : v === '1'; },
  set(on) { try { localStorage.setItem('hn-box', on ? '1' : '0'); } catch { } this.apply(); },
  apply() { const on = this.on(); document.body.classList.toggle('onebox', on); if (on && S.mode !== 'note' && !$('#input').value) setMode('note'); updateSend(); },
  what(v) { // hits are counted a moment after typing stops: until then a "Bul" stays only while the words are the same
    if (this.force) return this.force; if (S.view === 'askv') return 'ask';
    const same = S.q.trim() === v; if (same) this.n = S.loose ? 0 : S.hits?.size || 0; return NtsGuess.what(v, { n: same || (this.n && v.startsWith(S.q.trim())) ? this.n : 0 });
  },
  ph() { return S.view === 'askv' ? 'Kayıtlarına sor…' : S.mode === 'note' ? 'Yaz, yapıştır ya da sor…' : ''; },
  send(v, busy) { // draws the button and the line under the box; false → the box has nothing to say, the usual drawing goes on
    const c = $('#composer'); if (!this.on() || busy || !v || S.mode !== 'note' || S.attach.length) { if (!v) this.force = ''; c.classList.remove('boxed'); return false; }
    const g = this.what(v), b = $('#saveBtn'), h = $('#cHint'), key = 'box' + g; c.classList.add('boxed'); b.disabled = false;
    if (b.dataset.k !== key) { b.dataset.k = key; b.classList.remove('round'); b.classList.toggle('ask', g === 'ask'); const [i, l] = this.ACT[g]; b.innerHTML = ic(i, 'sm') + `<span>${l}</span>`; b.setAttribute('aria-label', l); b.title = l + ' (Enter)'; c.classList.toggle('ask-mode', g === 'ask'); c.classList.remove('find-mode'); }
    if (h.dataset.k !== key) { h.dataset.k = key; h.hidden = false; h.innerHTML = Object.entries(this.ACT).filter(([k]) => k !== g).map(([k, [i, l]]) => `<button data-force="${k}" aria-label="${l} olsun">${ic(i, 'sm')}${l}</button>`).join('') + '<span class="muted muted-t">yanlışsa dokun</span>'; }
    return true;
  },
  submit(v) { // true → done here
    if (!this.on() || S.mode !== 'note' || S.attach.length || !v.trim()) return false;
    v = v.trim(); if (S.q.trim() !== v) { S.q = v; runSearch(); } const g = this.what(v), inp = $('#input'); this.force = '';
    if (g === 'note') return false; // the usual save()
    if (g === 'find') { setMode('find'); return true; }
    inp.value = ''; S.q = ''; runSearch(); autoGrow(); render(); AI.ask(v); return true;
  },
  typed() { this.force = ''; if (this.on() && S.mode !== 'note' && !$('#input').value.trim()) setMode('note'); },
  cycle(d) { const v = $('#input').value.trim(); if (!v || S.mode !== 'note' || S.attach.length) return false; const k = Object.keys(this.ACT); this.force = k[(k.indexOf(this.what(v)) + d + 3) % 3]; updateSend(); return true; },
  reset() { this.force = ''; if (this.on() && S.mode !== 'note') setMode('note'); },
  init() { $('#cHint').addEventListener('click', e => { const f = e.target.closest('[data-force]'); if (f) { this.force = f.dataset.force; updateSend(); $('#input').focus(); } }); },
};
