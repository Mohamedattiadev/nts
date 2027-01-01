'use strict';
// 202: the sample screens. Real: the app's CSS and icons. Made up: the notes and what the AI proposes for them.
// ?v= oneri-A | oneri-B | onizle-1 | onizle-2 | celiski-1 | celiski-2 | sonuc
Object.assign(I, { layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>', undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>' });
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], Q = new URLSearchParams(location.search), V = Q.get('v') || 'onizle-1', wait = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), ic = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
document.documentElement.dataset.theme = Q.get('theme') || 'light';
const ONE = V === 'onerilen', LAY = V === 'onizle-2' || (ONE && innerWidth < 700) ? 2 : 1, DIF = V === 'celiski-1' ? 1 : 2; // onerilen = the chosen way, start to end
const tell = t => { const c = $('#tell'); if (ONE) { c.hidden = false; c.textContent = t; } };

// the notes: each piece knows which line of the new note it went to
const N = {
  a: { d: '12 Kas', day: '12 Kasım Perşembe', h: '19:20', seg: [['Mutfak tadilatı: '], ['dolaplar beyaz mat olacak', 'dolap'], [', '], ['tezgâh meşe', 'tezgah'], ['. '], ['Bütçe 80 bin TL', 'butce'], ['.']] },
  b: { d: '20 Ara', day: '20 Aralık Pazar', h: '21:05', wa: true, seg: [['Mutfak bütçesi 95 bin oldu, fayans dahil', 'butce'], ['. '], ['Fayans açık gri', 'fayans'], [', '], ['dolaplar kulpsuz', 'dolap'], ['.']] },
  c: { d: '30 Ara', day: '30 Aralık Çarşamba', h: '12:40', seg: [["Murat Usta salı 10'da ölçüye geliyor", 'usta'], [', mutfak için. '], ['Tezgâhın altına iki çekmece daha istedik', 'tezgah'], ['.']] },
  x: { d: '18 Ara', day: '18 Aralık Cuma', h: '10:15', seg: [['السفر إلى القاهرة: '], ['جواز السفر والشاحن', 'bag'], ['.']] },
  y: { d: '28 Ara', day: '28 Aralık Pazartesi', h: '16:30', seg: [['للقاهرة: '], ['هدية لخالتي', 'bag'], ['، '], ['الفندق قرب المطار', 'otel'], ['.']] },
  m: { d: 'Dün', day: 'Dün', h: '18:10', seg: [['Mutfak alışverişi: pirinç, zeytinyağı, çay']] },
  k: { d: '29 Ara', day: '29 Aralık Salı', h: '09:00', seg: [['Kitap önerisi: Küçük Prens']] },
};
const txt = id => N[id].seg.map(s => s[0]).join('');
// what would become one note: a line = its name + the pieces; "dif" = the notes say different things (newest first)
const G = [
  { title: 'Mutfak tadilatı', ids: ['a', 'b', 'c'], why: 'aynı tadilat', lines: [
    { id: 'dolap', h: 'Dolaplar', p: [['a', 'beyaz mat'], ['b', 'kulpsuz']] }, { id: 'tezgah', h: 'Tezgâh', p: [['a', 'meşe'], ['c', 'altına iki çekmece daha']] }, { id: 'fayans', h: 'Fayans', p: [['b', 'açık gri']] },
    { id: 'usta', h: 'Murat Usta', p: [['c', "5 Ocak Salı 10:00'da ölçüye geliyor"]] }, { id: 'butce', h: 'Bütçe', dif: true, p: [['b', '95 bin TL, fayans dahil'], ['a', '80 bin TL']] }] },
  { title: 'السفر إلى القاهرة', ids: ['x', 'y'], why: 'aynı yolculuk', lines: [{ id: 'bag', h: 'الحقيبة', p: [['x', 'جواز السفر، الشاحن'], ['y', 'هدية لخالتي']] }, { id: 'otel', h: 'الفندق', p: [['y', 'قرب المطار']] }] },
];
let done = new Map(), skip = new Set(), cur = null; // cur = the group in the preview: { g, off: Set, pick: '', edit: {} }

// ---- the list behind (the app's own rows) ----
const row = id => `<div class="item" data-n="${id}"><div class="ico note">${ic(N[id].wa ? 'chat' : 'note')}</div><div class="body"><div class="title" dir="auto">${esc(txt(id))}</div><div class="meta"><span>${N[id].h}</span>${N[id].wa ? "<span>WhatsApp'tan</span>" : ''}</div></div></div>`;
const rowM = m => `<div class="item" data-m="${G.indexOf(m.g)}"><div class="ico note">${ic('note')}</div><div class="body"><div class="title" dir="auto">${esc(m.title)}</div><div class="meta"><span>şimdi</span><span class="mg-n">${ic('layers', 'sm')}${m.ids.length} nottan</span></div></div></div>`;
function list(fresh) {
  const gone = new Set([...done.values()].flatMap(m => m.ids)), days = new Map();
  for (const id of ONE ? ['m', 'c', 'k', 'b', 'a'] : ['m', 'c', 'k', 'y', 'b', 'x', 'a']) if (!gone.has(id)) { const d = N[id].day; days.set(d, [...(days.get(d) || []), id]); }
  $('#main').innerHTML = `<div class="list">${done.size ? `<div class="day">Bugün</div>${[...done.values()].reverse().map(m => `<div class="group${m.g === fresh ? ' in' : ''}">${rowM(m)}</div>`).join('')}` : ''}${[...days].map(([d, l]) => `<div class="day">${d}</div><div class="group">${l.map(row).join('')}</div>`).join('')}</div>`;
}
function say(t, act) { const el = $('#say'); el.innerHTML = `${ic('check', 'sm')}<span>${t}</span>${act ? `<button class="t-act">${act[0]}</button>` : ''}`; el.hidden = false; if (act) $('button', el).onclick = () => { el.hidden = true; act[1](); }; clearTimeout(say.t); say.t = setTimeout(() => el.hidden = true, act ? 9000 : 2500); }
const win = $('#win'), show = (cls, html) => { win.className = 'drawer modal ' + cls; win.innerHTML = `<div class="d-body" tabindex="-1">${html}</div>`; if (!win.open) win.showModal(); $('.d-body', win).focus({ preventScroll: true }); };
const head = (icn, t) => `<div class="d-head"><span class="type">${ic(icn, 'sm')}<span dir="auto">${t}</span></span><span class="sp"></span><button class="icon-btn" data-x aria-label="Kapat">${ic('x')}</button></div>`;
const left = () => G.filter(g => !done.has(g) && !skip.has(g));

// ---- 1. where the suggestion shows ----
function tidy() { // A: the "Toparla" window that is already there, one more section
  const l = left();
  show('narrow tidy', `${head('spark', 'Toparla')}<p class="hint td-lead">Nts kendi bakar, sen karar verirsin. Her adım geri alınır.</p>
    ${l.length ? `<section class="td-sec"><h3>${ic('layers', 'sm')}<span>Aynı konudaki notlar</span><span class="td-n">${l.length}</span></h3>${l.map(g => `<div class="td-row"><button class="td-go" data-look="${G.indexOf(g)}"><span class="td-ic note-c">${ic('note')}</span><span class="td-t"><b dir="auto">${esc(g.title)}</b><small>${g.ids.length} not · ${N[g.ids[0]].d} – ${N[g.ids.at(-1)].d}</small></span></button><span class="td-acts"><button class="btn sm primary" data-look="${G.indexOf(g)}">Bak</button><button class="btn sm ghost" data-keep="${G.indexOf(g)}">Kalsın</button></span></div>`).join('')}</section>`
      : `<div class="cl-empty td-empty">${ic('check', 'lg')}<b>Birleşecek not kalmadı</b></div>`}`);
}
function note(id) { // B: a quiet line in the note's own window
  const g = left().find(g => g.ids.includes(id)), n = N[id];
  show('narrow', `${head('note', 'Not')}<div class="d-top"><div class="mg-title" dir="auto">${esc(txt(id).split(/[:.,،]/)[0])}</div><div class="d-meta"><span>${n.day}, ${n.h}</span></div></div><div class="ned" dir="auto"><p class="mg-read">${esc(txt(id))}</p></div>
    ${g ? `<button class="mg-more" data-look="${G.indexOf(g)}">${ic('layers', 'sm')}<span>Aynı konuda ${g.ids.length - 1} notun daha var</span><span class="btn sm">Bak</span></button>` : ''}`);
}

// ---- 2. + 3. the preview ----
const parts = l => l.p.filter(([s]) => !cur.off.has(s)), dif = l => l.dif && parts(l).length > 1, no = s => cur.g.ids.indexOf(s) + 1;
function lineText(l) { const p = parts(l); if (!dif(l)) return p.map(x => x[1]).join(l.h.match(/[\u0600-\u06ff]/) ? '، ' : ', '); if (cur.pick === 'both') return p.map(([s, t]) => `${t} (${N[s].d})`).join(' / '); return (p.find(x => x[0] === cur.pick) || p[0])[1]; }
function difBox(l) {
  if (!dif(l)) return ''; const p = parts(l);
  if (DIF === 1) return `<div class="mg-dif" role="radiogroup" aria-label="${esc(l.h)}"><p>Notların farklı diyor. Hangisi?</p>${[...p.map(([s, t]) => [s, t, N[s].d]), ['both', 'İkisi de yazılsın', '']].map(([k, t, d]) => `<label><input type="radio" name="dif" value="${k}"${cur.pick === k ? ' checked' : ''}><span>${esc(t)}</span><small>${d}</small></label>`).join('')}</div>`;
  const o = p.find(x => x[0] !== (cur.pick || p[0][0])); return `<div class="mg-dif"><div class="row"><p>${N[o[0]].d} tarihli notta <b>${esc(o[1])}</b> yazıyor</p><button class="link-btn" data-swap="${o[0]}">Bunu kullan</button></div></div>`;
}
const waiting = () => DIF === 1 && !cur.pick && cur.g.lines.some(dif), shown = () => cur.g.lines.filter(l => parts(l).length).sort((a, b) => !!dif(b) - !!dif(a)); // what needs your eye comes first
const body = l => `<span class="tx" contenteditable="plaintext-only" spellcheck="false" data-t="${l.id}" dir="auto">${l.id in cur.edit ? esc(cur.edit[l.id]) : `<b>${esc(l.h)}:</b> ${DIF === 1 && dif(l) && !cur.pick ? '…' : esc(lineText(l))}`}</span>`;
function preview(tab = 'new', hit) {
  const { g } = cur, n = g.ids.length - cur.off.size;
  const foot = `<div class="mg-foot"><p>${n < 2 ? 'Birleşmesi için en az iki not gerekir.' : waiting() ? 'Önce bütçeyi seç.' : 'Eski notlar silinmez, yeni notun altında durur.'}</p><button class="btn secondary" data-x>Vazgeç</button><button class="btn primary" data-merge${n < 2 || waiting() ? ' disabled' : ''}>Birleştir</button></div>`;
  const title = `<h2 class="mg-title" contenteditable="plaintext-only" spellcheck="false" dir="auto">${esc(cur.title || g.title)}</h2>`;
  if (LAY === 1) show('mrg two', `${head('layers', `${n} not birleşince`)}<div class="seg mg-tabs"><button data-tab="new" class="${tab === 'new' ? 'on' : ''}">Yeni not</button><button data-tab="old" class="${tab === 'old' ? 'on' : ''}">Eski ${g.ids.length} not</button></div>
    <div class="mg-scroll"><div class="mg-two" data-tab="${tab}"><div class="mg-olds"><p class="mg-cap">Eski notların</p>${g.ids.map(id => `<article class="mg-old${cur.off.has(id) ? ' off' : ''}" data-old="${id}"><header><span class="mg-no">${no(id)}</span><span>${N[id].day}</span><button class="link-btn" data-off="${id}">${cur.off.has(id) ? 'Kat' : 'Ayrı kalsın'}</button></header><p class="mg-read" dir="auto">${N[id].seg.map(([t, k]) => k ? `<mark data-k="${k}">${esc(t)}</mark>` : esc(t)).join('')}</p></article>`).join('')}</div>
    <div class="mg-new"><p class="mg-cap">Yeni not</p>${title}${shown().map(l => `<div class="mg-line" data-l="${l.id}"><div>${body(l)}<span class="mg-nos">${parts(l).map(([s]) => `<button data-go="${s}" aria-label="${no(s)}. notta göster"><span class="mg-no">${no(s)}</span></button>`).join('')}</span></div>${difBox(l)}</div>`).join('')}</div></div></div>${foot}`);
  else show('mrg narrow', `${head('layers', `${n} not birleşince`)}<div class="mg-scroll pad"><div class="mg-who" role="group" aria-label="Birleşecek notlar">${g.ids.map(id => `<button data-off="${id}" aria-pressed="${!cur.off.has(id)}">${ic('check', 'sm')}${N[id].d}</button>`).join('')}</div>${title}${shown().map(l => `<div class="mg-line" data-l="${l.id}"><div>${body(l)}</div><ul class="mg-src">${parts(l).map(([s]) => `<li><time>${N[s].d}</time><q dir="auto">${esc(N[s].seg.find(x => x[1] === l.id)[0])}</q></li>`).join('')}</ul>${difBox(l)}</div>`).join('')}</div>${foot}`);
  if (ONE) { const t = document.createElement('p'); t.className = 'tell-in'; t.textContent = $('#tell').textContent; $('.d-head', win).after(t); }
  if (hit) light(hit);
}
function light(k) { $$('.mg-old mark').forEach(m => m.classList.toggle('hit', m.dataset.k === k)); $$('.mg-line').forEach(l => l.classList.toggle('on', l.dataset.l === k)); }
const look = g => { tell('2 / 3 · Solda yazdıkların, sağda tek not hâli. Beğenirsen "Birleştir"e bas.'.replace(/Solda.*hâli/, LAY === 2 ? 'Her satırın altında ne zaman ne yazdığın var' : '$&')); cur = { g, off: new Set(), pick: '', title: '', edit: {} }; preview(); };

// ---- 4. after "Birleştir" ----
function result() { // what will be saved: the lines as they stand on the screen (your own corrections included)
  const lines = shown().map(l => { const el = $(`[data-t="${l.id}"]`), d = dif(l) && cur.pick !== 'both' && DIF === 2 ? parts(l).find(x => x[1] !== lineText(l)) : null; return { t: el.textContent.trim(), old: d && `${N[d[0]].d}: ${d[1]}` }; });
  return { g: cur.g, title: $('.mg-title', win).textContent.trim() || cur.g.title, lines, ids: cur.g.ids.filter(i => !cur.off.has(i)) };
}
async function merge() {
  const m = result(); win.close(); $$('#main .item').filter(r => m.ids.includes(r.dataset.n)).forEach(r => r.classList.add('out')); await wait(230);
  done.set(m.g, m); list(m.g); tell('3 / 3 · Üç not tek not oldu, en üstte. Açınca eskileri altında görürsün, "Ayır" geri getirir.'.replace('Üç', m.ids.length === 2 ? 'İki' : 'Üç')); scrollTo({ top: 0, behavior: 'smooth' }); say(`${m.ids.length} not birleşti`, ['Geri al', () => apart(m.g)]);
}
function apart(g) { const n = done.get(g).ids.length; done.delete(g); if (win.open) win.close(); list(); start(); if (!ONE) say(`${n} not yine ayrı`); }
function start() { if (!ONE) return; tell('1 / 3 · Mutfak tadilatı hakkında farklı günlerde 3 not yazmışsın. Aşağıdaki "Bak"a bas.'); ask(); }
function ask() { if (left().includes(G[0])) { say('Mutfak tadilatı hakkında 3 notun var', ['Bak', () => look(G[0])]); clearTimeout(say.t); } }
function merged(g) {
  const m = done.get(g);
  show('narrow', `${head('note', 'Not')}<div class="d-top"><div class="mg-title" dir="auto">${esc(m.title)}</div><div class="d-meta"><span>Bugün</span><span class="d-dot">·</span><span>${m.ids.length} nottan</span></div></div>
    <div class="ned" dir="auto">${m.lines.map(l => `<p class="mg-read" dir="auto">${esc(l.t)}${l.old ? ` <mark>(${esc(l.old)})</mark>` : ''}</p>`).join('')}</div>
    <div class="field-label">Kaynaklar · ${m.ids.length}</div><div class="mg-srcs">${m.ids.map(id => `<details><summary>${ic('chev', 'sm')}<span class="t" dir="auto">${esc(txt(id))}</span><small>${N[id].d}</small></summary><p class="mg-read" dir="auto">${esc(txt(id))}</p></details>`).join('')}</div>
    <button class="d-quiet" data-apart="${G.indexOf(g)}">${ic('undo', 'sm')}<span>Ayır, eski notlar listeye dönsün</span></button>`);
}

// ---- wiring ----
document.addEventListener('click', e => {
  const t = s => e.target.closest(s); let x;
  if (e.target === win || t('[data-x]')) return win.close();
  if ((x = t('[data-look]'))) return look(G[x.dataset.look]);
  if ((x = t('[data-keep]'))) { skip.add(G[x.dataset.keep]); return tidy(); }
  if ((x = t('[data-tab]')) && x.tagName === 'BUTTON') return preview(x.dataset.tab);
  if ((x = t('[data-off]'))) { const s = x.dataset.off; cur.off.has(s) ? cur.off.delete(s) : cur.off.add(s); if (cur.pick === s) cur.pick = ''; cur.g.lines.forEach(l => { if (l.p.some(y => y[0] === s)) delete cur.edit[l.id]; }); return preview($('.mg-two')?.dataset.tab); }
  if ((x = t('[data-go]'))) { const k = x.closest('.mg-line').dataset.l; if (innerWidth < 700) preview('old', k); light(k); return $(`[data-old="${x.dataset.go}"]`).scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  if ((x = t('[data-swap]'))) { cur.pick = x.dataset.swap; delete cur.edit[x.closest('.mg-line').dataset.l]; return preview(); }
  if (t('[data-merge]')) return merge();
  if ((x = t('[data-apart]'))) return apart(G[x.dataset.apart]);
  if ((x = t('[data-m]'))) return merged(G[x.dataset.m]);
  if ((x = t('.item[data-n]'))) return note(x.dataset.n);
  if ((x = t('.mg-line'))) return light(x.dataset.l);
});
document.addEventListener('change', e => { if (e.target.name === 'dif') { cur.pick = e.target.value; delete cur.edit[e.target.closest('.mg-line').dataset.l]; const y = $('.mg-scroll').scrollTop; preview(); $('.mg-scroll').scrollTop = y; $(`[name="dif"][value="${cur.pick}"]`).focus(); } });
document.addEventListener('input', e => { if (e.target.matches('.mrg .mg-title')) cur.title = e.target.textContent; else if (e.target.dataset?.t) cur.edit[e.target.dataset.t] = e.target.textContent; });
addEventListener('pointerover', e => { const l = e.pointerType === 'mouse' && e.target.closest?.('.mg-line'); if (l) light(l.dataset.l); });
win.addEventListener('close', () => { if (ONE && !done.size) start(); if (V === 'oneri-A' && left().length && !done.size) say(`Toparlanacak ${left().length} şey var`, ['Toparla', tidy]); });
addEventListener('message', e => { if (e.data?.theme) document.documentElement.dataset.theme = e.data.theme; });

list();
if (V === 'oneri-A') tidy();
else if (V === 'oneri-B') note('a');
else if (ONE) start();
else if (V === 'sonuc') { look(G[0]); const m = result(); win.close(); done.set(G[0], m); list(); merged(G[0]); }
else look(G[0]);
