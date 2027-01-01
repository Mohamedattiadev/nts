'use strict';
// 202: notes about the same thing, written on different days → one note. Nts only proposes; nothing changes before "Birleştir".
// The old notes are never deleted: they get `into: <new id>`, leave the lists (hid() in app.js) and stand under the new note as "Kaynaklar".
// Trash the new note, or tap "Ayır", and they are back. The first half is plain logic (tests: tools/test/merge.test.mjs), the second the windows.
//   groups(items)        → [{ key, ids, title }]  which notes belong together (words only, on this device, no AI)
//   local(notes)         → plan made without AI: your sentences one under the other, repeats once
//   check(reply, notes)  → plan made from the AI's answer; what it made up is dropped, what it left out is put back
//   plan = { title, by: 'ai'|'local', out: [ids that turned out to be another topic], lines: [{ t, src: [{ id, q }], old?: { id, q } }] }   q = exact piece of the old note
(function (root) {
  const DAY = 864e5, MAX = 5, SPAN = 180 * DAY, MON = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  // letters as they are compared: case, accents, Turkish ı/İ and Arabic spelling variants don't count
  const flat = t => String(t || '').replace(/[İIı]/g, 'i').normalize('NFKD').toLowerCase().replace(/[\p{M}\u0640]/gu, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
  const key = t => flat(t).replace(/[^\p{L}\p{N}]+/gu, '');
  // the start of a word stands for the word (bütçe / bütçesi, tezgâh / tezgâhın, القاهرة / للقاهرة)
  const stem = w => /[\u0620-\u064a]/.test(w) ? (w = w.replace(/^[وف]?(?:ال|لل|بال|كال)(?=..)/, '')).length > 2 ? w.slice(0, 5) : '' : w.length > 3 ? w.slice(0, 5) : '';
  // words that say nothing about the topic: small words, time words, everyday verbs
  const STOP = new Set(flat(`için gibi kadar sonra önce bugün yarın sabah akşam öğlen gece saat hafta gelecek geçen şimdi bunu bunun buna şunu onun onlar benim senin bizim bana sana daha çok olarak olan olacak oldu olsun oluyor olur değil
    var yok lazım gerek gerekiyor yapılacak yapacak yapalım yaptım yapmak etmek edecek alacak alınacak almak gidecek gelecek geliyor geldi gitti verecek veriyor söyledi dedi istiyor isteyen konuştum konuşuldu bakılacak bakalım unutma hatırla
    pazartesi salı çarşamba perşembe cuma cumartesi pazar ocak şubat mart nisan mayıs haziran temmuz ağustos eylül ekim kasım aralık nasıl neden hangi nerede kimin bence belki mutlaka ayrıca yani veya ancak hepsi bazı birkaç tane bin milyon lira
    with from that this these those have will would should could about after before then than they them their there here what when where which into also just very more some need want today tomorrow morning evening week month year monday tuesday wednesday thursday friday saturday sunday note notes
    هذا هذه ذلك التي الذي على الى إلى عند بعد قبل اليوم غدا أمس كان كانت يكون نحن هناك لكن أيضا كل مع عن من في ما لا نعم صباحا مساء`).split(/\s+/).map(stem).filter(Boolean));
  const stems = t => { const out = new Set(); for (const w of flat(String(t || '').replace(/https?:\/\/\S+/g, ' ')).match(/\p{L}+/gu) || []) { const s = stem(w); if (s && !STOP.has(s)) out.add(s); } return out; };
  const nums = t => String(t || '').match(/\d+(?:[.,:]\d+)*/g) || [], urls = t => String(t || '').match(/https?:\/\/\S+/g) || [];
  const both = (a, b) => { const out = []; for (const x of a) if (b.has(x)) out.push(x); return out; };

  // ---------- which notes belong together ----------
  // plain notes only: no tasks, chats, hidden records, pictures or tables, nothing that is already part of a merge
  const fits = i => i && i.type === 'note' && !i.deleted && !i.into && !i.from && !i.parent && !i.conv && !i.sticky && !i.todo && !i.priv && !i.voice && !i.sample
    && (i.text || '').length >= 12 && i.text.length <= 1500 && !/!\[|```|^\s*\|.*\|\s*$|^\s*[-*]?\s*\[[ xX]\]/m.test(i.text);
  const memo = new WeakMap(), wordsOf = i => { let s = memo.get(i); if (!s) memo.set(i, s = stems((i.userTitle ? i.title + ' ' : '') + i.text)); return s; };
  function groups(items) {
    const L = items.filter(fits), by = new Map(), cap = Math.max(5, Math.ceil(L.length / 100)), pair = new Map(), near = new Map();
    L.forEach((i, n) => { for (const s of wordsOf(i)) { const l = by.get(s); if (l) l.push(n); else by.set(s, [n]); } });
    for (const l of by.values()) if (l.length > 1 && l.length <= cap) for (let x = 0; x < l.length; x++) for (let y = x + 1; y < l.length; y++) { const k = l[x] * L.length + l[y]; pair.set(k, (pair.get(k) || 0) + 1); } // a word found everywhere says nothing
    for (const [k, n] of pair) {
      if (n < 2) continue; const x = Math.floor(k / L.length), y = k % L.length, a = L[x], b = L[y]; if (Math.abs(a.ts - b.ts) > SPAN) continue;
      const s = n / Math.sqrt(wordsOf(a).size * wordsOf(b).size); if (s < .2 || key(a.text) === key(b.text)) continue; // the same text twice is "Kopyalar" (dedup.js)
      for (const [p, q] of [[x, y], [y, x]]) { const l = near.get(p); if (l) l.push([q, s]); else near.set(p, [[q, s]]); }
    }
    const sum = n => near.get(n).reduce((t, x) => t + x[1], 0), used = new Set(), out = [];
    for (const n of [...near.keys()].sort((a, b) => sum(b) - sum(a) || a - b)) { // everyone in a group is close to its middle one: no chains from topic to topic
      if (used.has(n)) continue; const l = near.get(n).filter(x => !used.has(x[0])).sort((a, b) => b[1] - a[1]).slice(0, MAX - 1).map(x => x[0]); if (!l.length) continue;
      const g = [n, ...l]; g.forEach(x => used.add(x)); const notes = g.map(x => L[x]).sort((a, b) => a.ts - b.ts);
      out.push({ key: 't:' + notes.map(i => i.id).sort().join(','), ids: notes.map(i => i.id), title: titleFor(notes) });
    }
    return out.sort((a, b) => b.ids.length - a.ids.length);
  }
  const up = t => t && /^[a-zçğıöşü]/.test(t) ? t[0].toLocaleUpperCase(/^i/.test(t) && !/[çğışöü]/i.test(t) && /\b(the|is|and|to|of)\b/i.test(t) ? 'en' : 'tr') + t.slice(1) : t;
  // "Mutfak tadilatı: …" gives its own name; otherwise the words the notes share, as written
  function titleFor(notes) {
    const S = notes.map(wordsOf), count = s => S.filter(x => x.has(s)).length;
    for (const i of notes) { const own = i.userTitle && i.title; if (own && own.length <= 60 && [...stems(own)].some(s => count(s) > 1)) return own.trim(); }
    for (const i of notes) { const h = i.text.match(/^\s*(?:#+\s*)?([^:\n.!?]{3,40}):/)?.[1]; if (h && [...stems(h)].some(s => count(s) > 1)) return up(h.trim()); }
    const top = Math.max(...[...new Set(S.flatMap(x => [...x]))].map(count)), seen = new Set(), out = [];
    for (const i of notes) for (const w of i.text.match(/\p{L}[\p{L}\p{M}]*/gu) || []) { const s = stem(flat(w)); if (s && !seen.has(s) && !STOP.has(s) && count(s) === top && top > 1) { seen.add(s); out.push(w); } }
    return up(out.slice(0, 2).join(' ')) || i0(notes[0].text);
  }
  const i0 = t => t.trim().split('\n')[0].slice(0, 40);

  // ---------- without AI ----------
  const clean = t => t.replace(/^\s*(?:[-*+•]|\d+[.)]|#{1,6})\s+/, '').trim();
  function sentences(text) { // exact pieces of the text, one per line or sentence
    const out = []; for (const row of String(text).split('\n')) for (const s of row.split(/(?<=\S{3}[.!?؟])\s+(?=\S)/)) { const t = clean(s); if (key(t)) out.push(t); } return out;
  }
  const bare = (t, title) => { const m = t.match(/^([^:\n]{2,40}):\s*(\S.*)$/s); return m && key(m[1]) === key(title) ? m[2] : t; }; // the title is not said again in the first line
  const line = (t, title) => up(bare(clean(t), title).replace(/(?<=\S)[.;,]$/, ''));
  // "bütçe 80 bin" ↔ "bütçesi 95 bin": the same thing with another number
  const UNIT = /(\d+(?:[.,]\d+)*)\s*(%|₺|\$|€|[\p{L}]+)/gu, units = t => [...flat(t).matchAll(UNIT)].map(m => [m[1], m[2].slice(0, 5)]);
  const clash = (a, b, common) => both(stems(a), stems(b)).some(s => !common.has(s)) && units(a).some(([n, u]) => units(b).some(([m, v]) => u === v && n !== m));
  function local(notes, title = titleFor(notes)) {
    const S = notes.map(wordsOf), common = new Set([...S[0]].filter(s => S.every(x => x.has(s)))), lines = [];
    for (const i of notes) for (const q of sentences(i.text)) {
      const k = key(q), src = { id: i.id, q }, same = lines.find(l => l.k === k || (k.length > 11 && l.k.includes(k))); if (same) { if (!same.src.some(s => s.id === i.id)) same.src.push(src); continue; }
      if (k === key(title)) continue;
      const c = lines.find(l => !l.old && l.src.every(s => s.id !== i.id) && clash(l.src[0].q, q, common)), l = { t: line(q, title), src: [src], k };
      if (c) { lines[lines.indexOf(c)] = { ...l, old: c.src[0] }; } else lines.push(l); // the newer one is written, the older one stays beside it
    }
    return { title, by: 'local', out: [], lines: lines.map(({ k, ...l }) => l) };
  }

  // ---------- with AI: trust nothing ----------
  // where a quote stands in the note, whatever its case, accents or spaces → the exact piece ('' = the note never said it)
  function find(text, q) {
    const k = key(q); if (k.length < 2) return ''; let s = ''; const at = []; let p = 0;
    for (const ch of text) { for (const c of key(ch)) { s += c; at.push([p, p + ch.length]); } p += ch.length; }
    const n = s.indexOf(k); return n < 0 ? '' : text.slice(at[n][0], at[n + k.length - 1][1]);
  }
  const DATE = /pazar|sali|carsamba|persembe|cuma|ocak|subat|mart|nisan|mayis|haziran|temmuz|agustos|eylul|ekim|kasim|aralik|bugun|yarin|hafta|gun|ay\b|aksam|sabah|monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|week|january|february|march|april|june|july|august|september|october|november|december|اليوم|غدا|الاحد|الاثنين|الثلاثاء|الاربعاء|الخميس|الجمعه|السبت/;
  // a line may only say what its quotes say: no new number (a weekday turned into a date is fine), and mostly their words
  function honest(t, qs) {
    const said = qs.join(' '), have = new Set(nums(said).flatMap(n => n.split(/[.,:]/))), dated = DATE.test(flat(said));
    for (const n of nums(t)) for (const d of n.split(/[.,:]/)) if (!have.has(d) && !have.has(String(+d)) && !(dated && (+d <= 31 || d === '00' || /^20\d\d$/.test(d)))) return false;
    const w = [...stems(t)], h = stems(said); return !w.length || w.filter(s => h.has(s) || flat(said).includes(s)).length >= w.length * .6;
  }
  function check(r, notes, title0 = titleFor(notes)) {
    const by = new Map(notes.map(i => [i.id, i])), lines = [], used = new Map(notes.map(i => [i.id, []]));
    const plain = t => clean(String(t || '').replace(/\*\*|__|==|`/g, '').replace(/\s+/g, ' ')); // no bold, no bullets: it should read like your own note
    for (const l of r?.lines || []) {
      const src = []; for (const s of l?.src || []) { const q = by.has(s?.id) && find(by.get(s.id).text, s.q); if (q) src.push({ id: s.id, q }); }
      if (!src.length) continue; let old = l.old && by.has(l.old.id) && find(by.get(l.old.id).text, l.old.q); old = old && !src.some(s => s.id === l.old.id && s.q === old) ? { id: l.old.id, q: old } : null;
      const t = plain(l.t), qs = src.map(s => s.q); lines.push({ t: up(t && honest(t, qs) ? t : qs.map(clean).join(', ')), src, ...(old ? { old } : {}) });
      for (const s of [...src, ...(old ? [old] : [])]) used.get(s.id).push(s.q);
    }
    if (!lines.length) return local(notes);
    const title = plain(r.title).slice(0, 60), T = title && honest(title, notes.map(i => i.text)) ? title : title0;
    // nothing may get lost: a sentence (or a number, or a link) no line took over is added as you wrote it
    for (const i of notes) { const took = used.get(i.id).join(' \n '), h = stems(took), k = key(took);
      const lost = q => { const body = bare(q, T), w = [...stems(body)].filter(s => !stems(T).has(s)); if (k.includes(key(body)) || (!w.length && !nums(body).length && !urls(body).length)) return false;
        return w.filter(s => !h.has(s)).length > w.length * .5 || nums(body).some(n => !took.includes(n)) || urls(body).some(u => !took.includes(u)); };
      for (const q of sentences(i.text)) { // half a sentence can be taken over and the other half not: looked at piece by piece
        const P = q.split(/(?<=[,;،])\s+/), L = P.filter(lost); if (!L.length) continue; for (const x of L.length === P.length ? [q] : L) lines.push({ t: line(x.replace(/[,;،]$/, ''), T), src: [{ id: i.id, q: x }] });
      } }
    const out = [...new Set((r.out || []).filter(id => by.has(id)))]; return { title: T, by: 'ai', out, lines };
  }

  // ---------- what the plan says while some notes stay out and some lines are swapped ----------
  const short = (ts, now = Date.now()) => { const d = new Date(ts), y = d.getFullYear(); return `${d.getDate()} ${MON[d.getMonth()]}${y !== new Date(now).getFullYear() && now - ts > 300 * DAY ? ' ' + y : ''}`; };
  // → [{ n, t, src, old }]: lines of left-out notes are gone; a line with one of its notes missing falls back to the other notes' own words
  function view(plan, off = new Set(), swap = new Set()) {
    return plan.lines.map((l, n) => {
      const src = l.src.filter(s => !off.has(s.id)), old = l.old && !off.has(l.old.id) ? l.old : null; if (!src.length && !old) return null;
      const t = !src.length ? line(old.q, plan.title) : src.length === l.src.length ? l.t : up(src.map(s => bare(clean(s.q), plan.title)).join(', ').replace(/[.;,]$/, ''));
      if (!src.length) return { n, t, src: [old], old: null }; if (!old) return { n, t, src, old: null };
      return swap.has(n) ? { n, t: line(old.q, plan.title), src: [old], old: src[0] } : { n, t, src, old };
    }).filter(Boolean);
  }
  const textOf = (lines, notes, now) => lines.map(l => l.t.trim() + (l.old ? ` ==(${short(notes.find(i => i.id === l.old.id).ts, now)}: ${clean(l.old.q).replace(/[.;,]$/, '').replace(/\n/g, ' ')})==` : '')).filter(Boolean).join('\n');
  // the new note and the old ones as they are saved
  function build(notes, { id, title, text, now = Date.now(), dev }) {
    const uni = f => [...new Set(notes.flatMap(i => i[f] || []))], ids = notes.map(i => i.id), links = uni('links').filter(x => !ids.includes(x)), first = f => notes.find(i => i[f])?.[f], n = { id, ts: now, createdAt: now, group: id, type: 'note', source: 'manual', title, userTitle: true, text, tags: uni('tags'), from: ids, pending: false, ...(dev ? { dev } : {}) };
    for (const f of ['boards', 'lists']) if (uni(f).length) n[f] = uni(f); for (const f of ['project', 'color', 'prio']) if (first(f)) n[f] = first(f);
    if (notes.some(i => i.starred)) n.starred = true; if (links.length) { n.links = links; n.lk = Object.fromEntries(links.map(x => [x, now])); }
    return { note: n, sources: notes.map(i => ({ ...i, into: id })) };
  }
  const api = { groups, local, check, view, textOf, build, titleFor, short, find, sentences, fits };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; } root.NtsMerge = api;

  // ---------- in the page (uses app.js's globals only when called) ----------
  const plans = new Map(); let of = null, all = [], cur = null;
  const UI = Object.assign(api, {
    all() { if (of !== S.items && !this.cold().length) { of = S.items; all = groups(S.items); } return all; }, // counted again only when the records changed; while words are still being read, the last answer
    cold: () => { const l = S.items.filter(i => fits(i) && !memo.has(i)); if (l.length > 300) return l; l.forEach(wordsOf); return []; },
    warm() { // thousands of notes: their words are read a few at a time while the page is idle (a phone would stand still for a second or two)
      return this._w ||= (async () => { for (let l; (l = this.cold()).length;) for (let n = 0; n < l.length;) await new Promise(r => (window.requestIdleCallback || setTimeout)(t => { const end = performance.now() + Math.max(4, Math.min(12, t?.timeRemaining?.() || 8)); while (n < l.length && performance.now() < end) wordsOf(l[n++]); r(); }, { timeout: 500 })); })().finally(() => { this._w = null; });
    },
    left() { const sk = Tidy.skips(); return this.all().filter(g => !sk.has(g.key)); },
    sources: i => S.items.filter(x => x.into === i.id && !x.deleted).sort((a, b) => a.ts - b.ts),
    // the quiet line in a note's own window; counted after the window stands, so opening stays quick
    fill(i, box) {
      if (!box) return; if (i.from) { box.innerHTML = this.sourcesHtml(i); return; } if (!fits(i)) return;
      (window.requestIdleCallback || setTimeout)(async () => { await this.warm(); if (!box.isConnected || $('#sheet').dataset.id !== i.id) return; const g = this.left().find(g => g.ids.includes(i.id)); if (!g) return;
        box.innerHTML = `<button class="d-quiet mg-hint" data-mg="look" data-k="${esc(g.key)}">${ic('layers', 'sm')}<span>Aynı konuda ${g.ids.length - 1} notun daha var</span><span class="mg-go">Bak</span></button>`; }, { timeout: 800 });
    },
    sourcesHtml(i) {
      const l = this.sources(i); if (!l.length) return '';
      return `<div class="field-label">Kaynaklar · ${l.length}</div><div class="mg-src">${l.map(s => `<details><summary>${ic('chev', 'sm')}<span class="t" dir="auto">${esc(titleOf(s))}</span><small>${short(s.ts)}</small></summary><div class="doc md" dir="auto">${Docs.md(s.text || '')}</div></details>`).join('')}</div>
        <button class="d-quiet" data-mg="apart" data-k="${esc(i.id)}">${ic('undo', 'sm')}<span>Ayır, eski notlar listeye dönsün</span></button>`;
    },
    row(g) { const n = g.ids.map(byId).filter(Boolean); return n.length > 1 ? Tidy.row({ ...n.at(-1), title: g.title, userTitle: true }, `${n.length} not · ${short(n[0].ts)} – ${short(n.at(-1).ts)}`, [['topic', 'Bak', 'secondary'], ['skip', 'Kalsın']], g.key) : ''; },

    async look(k) {
      const g = this.all().find(g => g.key === k); if (!g) return; const notes = g.ids.map(byId).filter(i => fits(i)); if (notes.length < 2) return;
      let d = $('#merge');
      if (!d) {
        d = document.createElement('dialog'); d.id = 'merge'; d.className = 'drawer modal mrg'; d.setAttribute('aria-label', 'Notları birleştir'); document.body.appendChild(d);
        d.addEventListener('close', () => { if (!d._fromBack && !Back._skip && history.state?.nts === d.id) { Back._skip = true; history.back(); } d._fromBack = false; cur = null; });
        d.addEventListener('click', e => this.click(e, d)); d.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') this.light(d, e.target.closest('.mg-l')?.dataset.n); });
        d.addEventListener('focusin', e => this.light(d, e.target.closest('.mg-l')?.dataset.n));
        d.addEventListener('input', e => { const l = e.target.closest?.('.mg-l'); if (l) cur.edit.set(+l.dataset.n, l.querySelector('.tx').innerText.replace(/\s*\n\s*/g, ' ')); else if (e.target.matches('.d-title')) { cur.title = e.target.value; fit(e.target); } });
      }
      const c = cur = { g, notes, plan: plans.get(k), off: new Set(), swap: new Set(), edit: new Map(), title: null };
      if (!c.plan && S.bridgeOk) { this.draw(); Back.open(d); let r = null;
        try { r = await AI.call('/merge', { notes: notes.map(i => ({ id: i.id, date: dayKey(i.ts), text: i.text })) }, 90000); } catch (e) { console.warn('merge', e.message); }
        if (r) { c.plan = check(r, notes, g.title); if (c.plan.by === 'ai') plans.set(k, c.plan); } else { c.plan = local(notes, g.title); c.why = 'Yapay zekâ cevap vermedi, cümlelerin olduğu gibi sıralandı.'; }
      } else if (!c.plan) { c.plan = local(notes, g.title); c.why = 'Yapay zekâ kapalı, cümlelerin olduğu gibi sıralandı.'; }
      if (cur !== c) return; c.off = new Set(c.plan.out); c.title = c.plan.title; this.draw(); Back.open(d);
    },
    draw() {
      const d = $('#merge'), c = cur, { notes, plan, off } = c, n = notes.length - off.size, V = plan ? c.v = view(plan, off, c.swap) : [], day = id => short(notes.find(i => i.id === id).ts), y = d.querySelector('.mg-body')?.scrollTop || 0;
      const marks = i => { // the old note with the pieces the new lines came from (they light up with their line)
        const at = V.flatMap(l => [...l.src, ...(l.old ? [l.old] : [])].filter(s => s.id === i.id).map(s => [i.text.indexOf(s.q), s.q.length, l.n])).filter(x => x[0] >= 0).sort((a, b) => a[0] - b[0]); let p = 0, h = '';
        for (const [s, len, k] of at) { if (s < p) continue; h += esc(i.text.slice(p, s)) + `<mark data-n="${k}">${esc(i.text.slice(s, s + len))}</mark>`; p = s + len; } return h + esc(i.text.slice(p));
      };
      const wrote = l => l.src.length === 1 && l.src[0].q.replace(/[.;,]$/, '').toLocaleLowerCase('tr') === l.t.toLocaleLowerCase('tr') ? `<small class="mg-w">${day(l.src[0].id)}</small>` : l.src.map(s => `<small class="mg-w">${day(s.id)} · <span dir="auto">${esc(clean(s.q))}</span></small>`).join('');
      const fresh = !plan ? `<div class="mg-wait" role="status"><p>Hazırlanıyor…</p><div class="skel" style="width:86%"></div><div class="skel" style="width:64%"></div><div class="skel" style="width:74%"></div></div>`
        : `<textarea class="d-title" rows="1" aria-label="Başlık" dir="auto">${esc(c.title)}</textarea><div class="mg-lines">${V.map(l => `<div class="mg-l" data-n="${l.n}"><div class="tx" contenteditable="plaintext-only" role="textbox" aria-label="Satır" spellcheck="false" dir="auto">${esc(c.edit.get(l.n) ?? l.t)}</div>${wrote(l)}${l.old ? `<div class="mg-old"><span dir="auto"><mark>${day(l.old.id)}: ${esc(clean(l.old.q))}</mark></span><button class="link-btn" data-mg="swap" data-k="${l.n}">Bunu kullan</button></div>` : ''}</div>`).join('')}</div>`;
      const say = !plan ? '' : n < 2 ? (plan.out.length ? 'Bu notlar farklı konularda görünüyor.' : 'Birleşmek için en az iki not gerekir.') : 'Eski notlar silinmez, yeni notun altında durur.';
      d.innerHTML = `<div class="d-body" tabindex="-1"><div class="d-head"><span class="type">${ic('layers', 'sm')}${n > 1 ? n + ' notu birleştir' : 'Birleştir'}</span><span class="sp"></span><button class="icon-btn" data-mg="x" title="Kapat (Esc)" aria-label="Kapat">${ic('x')}</button></div>
        <div class="mg-body"><section class="mg-new"><h3>Yeni not</h3>${fresh}${c.why ? `<p class="hint">${c.why}</p>` : ''}</section>
        <section class="mg-olds"><h3>Eski notların</h3>${notes.map(i => `<article class="${off.has(i.id) ? 'off' : ''}" data-id="${esc(i.id)}"><header><span>${fmtDay(dayKey(i.ts))}</span>${plan ? `<button class="link-btn" data-mg="off" data-k="${esc(i.id)}">${off.has(i.id) ? 'Bunu da kat' : 'Ayrı kalsın'}</button>` : ''}</header><p dir="auto">${marks(i)}</p></article>`).join('')}</section></div>
        <div class="mg-foot"><p>${say}</p><button class="btn secondary" data-mg="x">Vazgeç</button><button class="btn primary" data-mg="go"${plan && n > 1 ? '' : ' disabled'}>Birleştir</button></div></div>`;
      const t = d.querySelector('.d-title'); if (t) requestAnimationFrame(() => fit(t)); d.querySelector('.mg-body').scrollTop = y;
    },
    light(d, n) { for (const m of d.querySelectorAll('.mg-olds mark')) m.classList.toggle('on', n !== undefined && m.dataset.n === n); },
    click(e, d) {
      const b = e.target.closest('[data-mg]'), c = cur, k = b?.dataset.k; if (e.target === d || b?.dataset.mg === 'x') return d.close(); if (!b || !c?.plan) return;
      const drop = id => c.plan.lines.forEach((l, n) => { if ([...l.src, l.old || {}].some(s => s.id === id)) c.edit.delete(n); }); // a line that changes its source is written again, the other corrections stay
      if (b.dataset.mg === 'off') { c.off.has(k) ? c.off.delete(k) : c.off.add(k); drop(k); this.draw(); d.querySelector(`[data-mg="off"][data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true }); }
      else if (b.dataset.mg === 'swap') { const n = +k; c.swap.has(n) ? c.swap.delete(n) : c.swap.add(n); c.edit.delete(n); this.draw(); d.querySelector(`[data-mg="swap"][data-k="${n}"]`)?.focus({ preventScroll: true }); }
      else if (b.dataset.mg === 'go') this.save(d);
    },
    async save(d) {
      const c = cur; if (!c || c.busy) return; c.busy = true;
      const live = c.notes.filter(i => !c.off.has(i.id)).map(i => byId(i.id)).filter(i => fits(i) && i.text === c.notes.find(x => x.id === i.id).text); // changed or merged on another device meanwhile → look again
      if (live.length !== c.notes.length - c.off.size || live.length < 2) { d.close(); return toast('Notlardan biri bu arada değişti, yeniden bak', 4000, 'x'); }
      const text = textOf(c.v.map(l => ({ ...l, t: c.edit.get(l.n) ?? l.t })), c.notes), { note, sources } = build(live, { id: newId(), title: (c.title || '').trim() || c.plan.title, text, dev: deviceNow() });
      haptic(8); d.close(); await upsert([note, ...sources]); await closeUnder();
      toast(`${live.length} not birleşti`, 8000, 'check', { label: 'Geri al', fn: async () => { await Trash.purge([note]); await this.back(live); toast('Notlar yine ayrı', 1800, 'check'); } });
    },
    back: l => upsert(l.map(i => byId(i.id)).filter(Boolean).map(i => ({ ...i, into: null }))), // null, not undefined: the other devices have to hear it
    async apart(id) { // the merged note may have been edited since: it goes to the trash, not away
      const i = byId(id); if (!i) return; const l = this.sources(i), was = { ...i }; await upsert([{ ...i, deleted: true, deletedAt: now() }, ...l.map(s => ({ ...s, into: null }))]); await closeUnder();
      toast(`${l.length} not yine ayrı`, 8000, 'check', { label: 'Geri al', fn: async () => { await upsert([{ ...was, deleted: false, deletedAt: undefined }, ...l.map(s => ({ ...byId(s.id), into: id }))]); toast('Notlar yine tek not', 1800, 'check'); } });
    },
  });
  const fit = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
  // the window it was opened from (the note, Toparla) closes too; one at a time, each takes its own step out of the browser's history
  async function closeUnder() { for (const id of ['#sheet', '#tidy']) { const d = $(id); if (!d?.open) continue; for (let k = 0; Back._skip && k < 20; k++) await new Promise(r => setTimeout(r, 25)); d.close(); } }
  document.addEventListener('click', async e => {
    const b = e.target.closest?.('#sheet [data-mg]'); if (!b) return; await $('#sheet')._commit?.();
    if (b.dataset.mg === 'look') UI.look(b.dataset.k); else if (b.dataset.mg === 'apart') UI.apart(b.dataset.k);
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
