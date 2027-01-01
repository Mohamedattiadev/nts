'use strict';
// 192b: records without a topic (imported, old, or saved while the AI was off) get one in the background, a few at a time.
// Only topics that already exist are used, nothing else in the record changes, and every topic given here can be taken back.
// The first half is plain logic (tests: tools/test/autotag.test.mjs), the second the work and its page in Settings.
//   i.atag = { t: [topics given here], at: when asked, off?: 1 taken back }   a record with atag is never asked about again
(function (root) {
  const Q = root.NtsQuery || (typeof require === 'function' ? require('./query.js') : null), fold = s => Q.fold(s).trim();
  const BATCH = 30, PER_DAY = 300, MIN = 3, FRESH = 10 * 60e3; // records a call · records a day · topics needed before it starts · a record you just touched is left alone
  const arr = a => Array.isArray(a) ? a : [];
  // names a camera or an app gives: they say nothing about the topic
  const PLAIN = new Set('img image images pxl dsc dscn dcim photo photos foto fotograf vid video videos aud ptt audio ses sesli voice recording rec kayit screenshot screen shot ekran goruntusu resmi whatsapp telegram signal instagram file files dosya document belge scan tarama unnamed untitled adsiz download indirilen mvimg kopya copy new yeni jpeg'.split(' '));
  const LETTERS = /\p{L}{3}/u, nameSays = n => fold(String(n || '').replace(/\.[^.]{1,5}$/, '')).split(/[^\p{L}\p{N}]+/u).some(w => LETTERS.test(w) && !/\d/.test(w) && !PLAIN.has(w));
  const isPic = i => /^image\//.test(i.mime || '') || /\.(jpe?g|png|webp|gif|heic|avif)$/i.test(i.fileName || '');
  const inside = i => [i.title !== i.fileName && i.title, i.text, i.content, i.ocr, arr(i.vtags).join(' '), i.summary].filter(Boolean).join(' ');

  // a record of yours that stands without a topic (photos inside a WhatsApp talk follow their talk, board headings are not records)
  const bare = i => ['note', 'link', 'file'].includes(i.type) && !arr(i.tags).length && !i.deleted && !i.priv && !i.pending && !i.parent && !i.sample && i.sticky !== 'text';
  // 'asked' | 'wait' (just touched, or a picture nobody has read yet) | 'mute' (nothing to go by) | 'go'
  function state(i, t) {
    if (i.atag) return 'asked'; if (t - (i.updatedAt || 0) < FRESH) return 'wait';
    if (i.type === 'link' || LETTERS.test(inside(i)) || i.type === 'file' && nameSays(i.fileName)) return 'go';
    return isPic(i) && i.ocr === undefined && i.vtags === undefined ? 'wait' : 'mute';
  }
  // what is sent: the start of each text, never the picture itself. Everything read from a file goes in `content`, because the bridge
  // takes two files with the same name and content for the same file
  const view = i => ({ id: i.id, type: i.type, ts: i.ts, archive: true, title: i.title || '', text: String(i.text || '').slice(0, 500), url: i.url, fileName: i.fileName, meta: i.meta,
    content: [arr(i.vtags).join(', '), i.ocr, i.content, !i.text && i.summary].filter(Boolean).join('\n').slice(0, 600) || undefined });
  // the topics in use, most used first: folded → as written
  function topics(items) {
    const n = new Map(), out = new Map(); for (const i of items) if (!i.deleted && !i.priv) for (const t of arr(i.tags)) n.set(t, (n.get(t) || 0) + 1);
    for (const [t] of [...n].sort((a, b) => b[1] - a[1]).slice(0, 80)) if (fold(t) && !out.has(fold(t))) out.set(fold(t), t); return out;
  }
  // the AI's words → at most two topics you already have; anything new is dropped
  const pick = (said, have) => [...new Set(arr(said).map(t => have.get(fold(String(t).replace(/^#/, '')))).filter(Boolean))].slice(0, 2);
  const own = i => i.deleted ? [] : arr(i.atag?.t).filter(t => arr(i.tags).includes(t)); // given here and still on the record
  const strip = (i, k) => { const t = arr(i.atag?.t).filter(x => !k.includes(x)); return { ...i, tags: arr(i.tags).filter(x => !k.includes(x)), atag: { ...i.atag, t, ...(t.length ? {} : { off: 1 }) } }; };
  // you removed the last topic by hand: it stays without one
  const hand = i => arr(i.tags).length ? i : { ...i, atag: { t: [], at: i.atag?.at || 0, off: 1 } };
  const rename = (i, map) => { // topics were merged: follow the new name, unless you had put that one yourself
    if (!i.atag) return i; const to = t => map.has(t) ? map.get(t) : t, was = arr(i.atag.t), mine = arr(i.tags).filter(t => !was.includes(t)).map(to); return { ...i, atag: { ...i.atag, t: [...new Set(was.map(to))].filter(t => t && !mine.includes(t)) } }; };
  const cost = list => Math.ceil(list.length / BATCH) * 2000 + list.reduce((n, i) => { const v = view(i); return n + 180 + Math.ceil((v.title.length + v.text.length + (v.content || '').length + (v.url || '').length) / 3.6); }, 0);
  // everything the work and the page need, in one pass
  function plan(items, t, hid = () => false) {
    const p = { bare: 0, go: [], wait: 0, none: 0, mute: 0, today: 0, done: 0, by: new Map(), last: [] }, d = new Date(t).setHours(0, 0, 0, 0);
    for (const i of items) {
      if (i.atag?.at >= d) p.today++;
      const o = own(i); if (o.length && !hid(i)) { p.done++; p.last.push(i); for (const x of o) p.by.set(x, (p.by.get(x) || 0) + 1); }
      if (!bare(i) || hid(i)) continue; p.bare++; const s = state(i, t);
      if (s === 'go') p.go.push(i); else if (s === 'asked') p.none++; else p[s]++;
    }
    p.go.sort((a, b) => !!a.archive - !!b.archive || b.ts - a.ts); // newest first, old chats last
    p.by = [...p.by].sort((a, b) => b[1] - a[1]); p.last = p.last.sort((a, b) => b.atag.at - a.atag.at || b.ts - a.ts).slice(0, 8); return p;
  }
  const api = { BATCH, PER_DAY, MIN, bare, state, view, topics, pick, own, strip, hand, rename, cost, plan };
  root.NtsAutoTag = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);

const AutoTag = {
  GAP: 120e3, SHARE: .5, // one call every two minutes; half of the day's token limit stays for new records
  seen: 0, till: 0, missed: new Set(),
  on: () => !S.settings.noAutoTag,
  here: () => BridgeLink.local(), // only the computer with the bridge works, so two devices never pay for the same records
  plan: () => NtsAutoTag.plan(S.items, now(), hid),
  hands() { return !document.hidden && S.view === 'board' && now() - this.seen < 120e3; }, // a new topic makes a card taller: not while you work on the board
  init() {
    for (const e of ['pointerdown', 'wheel', 'keydown']) addEventListener(e, () => { this.seen = now(); }, { passive: true, capture: true });
    setTimeout(() => this.tick(), 60e3); setInterval(() => this.tick(), this.GAP);
  },
  free() { return this.on() && S.bridgeOk && !S.aiBusy && now() >= Math.max(this.till, AI._limitTill || 0) && !S.items.some(i => i.pending && !i.deleted && !(S.settings.importHold && i.archive)); }, // new records go first
  async tick() {
    if (this.run || !S.loaded || !this.here() || Easy.noAi() || !this.free() || this.hands()) return; this.run = true;
    try { await (navigator.locks ? navigator.locks.request('nts-autotag', { ifAvailable: true }, l => l && this.batch()) : this.batch()); } // two windows: one works
    catch (e) { const lim = e.message === 'limit'; this.till = now() + (lim ? 30 : 10) * 60e3; this.full = lim; if (!lim) console.warn('autotag', e); }
    finally { this.run = false; this.draw(); }
  },
  async batch() {
    const p = this.plan(), have = NtsAutoTag.topics(S.items), list = p.go.filter(i => !this.missed.has(i.id)).slice(0, Math.max(0, Math.min(NtsAutoTag.BATCH, NtsAutoTag.PER_DAY - p.today)));
    if (!list.length || have.size < NtsAutoTag.MIN) return;
    const u = await AI.usage(); if (!u) return; // no meter, no spending
    this.full = !!u.cap && u.today >= u.cap * this.SHARE; if (this.full) { this.till = now() + 30 * 60e3; return; }
    if (!this.free()) return; this.tell(p.go.length);
    S.aiBusy = true; AI.dot(); let r; // one AI job at a time on the computer
    try { r = await AI.call('/organize', { items: list.map(NtsAutoTag.view), tags: [...have.values()], projects: [], auto: true }); } finally { S.aiBusy = false; AI.dot(); AI.kick(); }
    while (this.hands()) await new Promise(f => setTimeout(f, 3000));
    if (!this.on()) return; // switched off meanwhile
    const got = new Map((Array.isArray(r?.items) ? r.items : []).map(x => [x.id, x.tags])), at = now(), ch = [];
    for (const { id } of list) {
      const i = byId(id); if (!got.has(id)) { this.missed.add(id); continue; }
      if (!i || i.atag || hid(i) || !NtsAutoTag.bare(i)) continue; // changed while the AI was reading
      const t = NtsAutoTag.pick(got.get(id), have); ch.push({ ...i, tags: t, atag: { t, at } });
    }
    if (ch.length) await upsert(ch);
  },
  tell(n) { // said once: it changes records nobody touched
    if (S.settings.autoTagTold || document.hidden) return; S.settings.autoTagTold = true; DB.put('kv', S.settings, 'settings');
    toast(`${n} etiketsiz kayda arka planda konu bulunuyor`, 9000, 'hash', { label: 'Bak', fn: () => openSettings('autotag') });
  },
  async set(on) { if (on) { S.settings.noAutoTag = false; this.till = 0; } else S.settings.noAutoTag = true; await DB.put('kv', S.settings, 'settings'); this.draw(); if (on) setTimeout(() => this.tick(), 1500); },
  async undo(topic) { // one topic, or all of them (then it also stops)
    const old = new Map(), ch = [], was = this.on(); for (const i of S.items) { const k = NtsAutoTag.own(i).filter(t => !topic || t === topic); if (k.length) { old.set(i.id, k); ch.push(NtsAutoTag.strip(i, k)); } }
    if (!ch.length) return; if (!topic) await this.set(false); await upsert(ch); this.draw();
    toast(`${ch.length} kayıttan ${topic ? '#' + topic : 'eklenen konular'} kaldırıldı`, 9000, 'hash', { label: 'Vazgeç', fn: async () => {
      const back = [...old].map(([id, k]) => [byId(id), k]).filter(([i]) => i && !i.deleted).map(([i, k]) => ({ ...i, tags: [...new Set([...(i.tags || []), ...k])], atag: { t: [...new Set([...(i.atag?.t || []), ...k])], at: i.atag?.at || now() } }));
      await upsert(back); if (!topic && was) await this.set(true); this.draw();
    } });
  },

  // ---- Settings ----
  say(p) {
    if (!p.bare) return 'Etiketsiz kayıt yok'; if (!this.here()) return 'Bilgisayarda Nts açıkken sürer'; if (!this.on()) return 'Kapalı';
    if (!p.go.length) return p.wait ? 'Yeni değişenlere birazdan bakılır' : 'Bitti'; if (NtsAutoTag.topics(S.items).size < NtsAutoTag.MIN) return `En az ${NtsAutoTag.MIN} konun olunca başlar`;
    if (!S.bridgeOk) return 'Köprü kapalı, açılınca sürer'; if (p.today >= NtsAutoTag.PER_DAY) return 'Bugünlük tamam, yarın sürer';
    return this.full && now() < this.till ? 'Bugünkü token payı doldu, sonra sürer' : 'Arka planda sürüyor';
  },
  row() {
    if (Easy.noAi()) return ''; const p = this.plan(), n = x => x.toLocaleString('tr-TR');
    return `<button class="set-row" data-do="autotag">${ic('hash')}<span>Etiketsiz kayıtlar${p.bare ? `: ${n(p.bare)}` : ''}<small>${[this.say(p), p.done && `${n(p.done)} kayda konu eklendi`].filter(Boolean).join(' · ')}</small></span>${ic('chev', 'sm')}</button>`;
  },
  page: head => `${head('Etiketsiz kayıtlar', true)}<div class="at-page"></div>`,
  html() {
    const p = this.plan(), n = x => x.toLocaleString('tr-TR'), line = (l, d, v) => `<div class="set-line"><span>${l}${d ? `<small>${d}</small>` : ''}</span><b class="at-n">${v}</b></div>`;
    return `<p class="hint">Etiketi olmayan kayıtlara, zaten kullandığın konulardan uyanı eklenir. Yeni konu açılmaz, kaydın başka bir yeri değişmez.</p>
      <div class="set-sec"><div class="set-line"><span>Arka planda etiketle<small>${this.say(p)}</small></span>${this.here() ? `<label class="switch"><input type="checkbox" data-at="on" aria-label="Arka planda etiketle" ${this.on() ? 'checked' : ''}><span></span></label>` : ''}</div>
      ${p.go.length + p.wait ? line('Sırada', p.go.length ? `Tahminen ${kTok(NtsAutoTag.cost(p.go))} token, günde en çok ${NtsAutoTag.PER_DAY} kayıt` : '', n(p.go.length + p.wait)) : ''}
      ${p.today ? line('Bugün bakılan', '', n(p.today)) : ''}
      ${p.none ? line('Etiketsiz kalan', 'Hiçbir konuna uymadı ya da etiketini sen kaldırdın; yeniden bakılmaz', n(p.none)) : ''}
      ${p.mute ? line('Yazısı olmayan', 'Foto, ses ya da dosya: konuyu anlatan bir şey yok', n(p.mute)) : ''}</div>
      ${p.done ? `<div class="set-sec"><h4>Eklenen konular</h4>${p.by.slice(0, 12).map(([t, c]) => `<div class="set-line"><span dir="auto">#${esc(t)}<small>${n(c)} kayıt</small></span><button class="btn secondary sm" data-at="undo" data-t="${esc(t)}" aria-label="#${esc(t)} konusunu bu kayıtlardan geri al">Geri al</button></div>`).join('')}
        <div class="row"><button class="btn secondary" data-at="all">Hepsini geri al (${n(p.done)})</button></div>${this.here() ? '' : '<p class="hint">Yenileri de eklenmesin istersen bilgisayardaki Nts\'de buradan kapat.</p>'}</div>
      <div class="set-sec"><h4>Son eklenenler</h4>${p.last.map(i => `<button class="set-row" data-at="open" data-id="${esc(i.id)}"><span><span class="at-t" dir="auto">${esc(titleOf(i))}</span><small dir="auto">${NtsAutoTag.own(i).map(t => '#' + esc(t)).join(' ')}</small></span>${ic('chev', 'sm')}</button>`).join('')}</div>` : ''}`;
  },
  draw() { const el = document.querySelector('#menu[open] .at-page'); if (!el) return; const h = this.html(); if (el._h !== h) el.innerHTML = el._h = h; },
  bind(m) {
    const el = m.querySelector('.at-page'); this.draw(); if (!el._h) el.innerHTML = el._h = this.html(); // the window opens right after this
    el.onchange = e => { if (e.target.dataset.at === 'on') this.set(e.target.checked); };
    el.onclick = e => { const b = e.target.closest('button[data-at]'); if (!b) return; const k = b.dataset.at;
      if (k === 'undo') this.undo(b.dataset.t); else if (k === 'all') this.undo(); else if (k === 'open') { m.close(); setTimeout(() => openItem(b.dataset.id), 300); } };
  },
};
