'use strict';
// 172: the sample screens. Real: the app's CSS, icons and date reading (when.js). Faked: the AI (small rules below) and the WhatsApp file.
const $ = s => document.querySelector(s), Q = new URLSearchParams(location.search), V = Q.get('v') || 'A', now = () => Date.now(), wait = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), ic = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const fold = s => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, ''), words = s => fold(s).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2);
document.documentElement.dataset.theme = Q.get('theme') || 'light';
const KW = [['sağlık', /disci|doktor|ilac|randevu|hastane/, 'heart'], ['ev', /wifi|sifre|fatura|elektrik|kira|sut|ekmek|market/, 'folder'], ['video', /youtu|video|film/, 'image'], ['yemek', /tarif|corba|kahve|yemek/, 'book'], ['iş', /toplanti|sunum|musteri|rapor/, 'folder'], ['kitap', /kitap|oku/, 'book'], ['seyahat', /otel|tatil|ucak|bilet/, 'folder']];
const COL = { sağlık: 'red', ev: 'green', video: 'purple', yemek: 'yellow', iş: 'blue', kitap: 'orange', seyahat: 'blue' };
const items = []; let view = 'flow', opened = [];

// ---- the pretend AI ----
function organize(text) {
  const url = text.match(/https?:\/\/\S+/)?.[0], r = NtsWhen.remindOf(text), k = KW.filter(([, re]) => re.test(fold(text))).slice(0, 2).map(x => x[0]);
  const t = r ? r.text : url && /youtu/.test(url) ? 'Evde ekmek yapımı, 12 dakika' : url ? new URL(url).hostname.replace(/^www\./, '') : text;
  return { title: t.charAt(0).toLocaleUpperCase('tr') + t.slice(1), due: r?.due, tags: k, url };
}
const dueTxt = d => { const x = new Date(d), n = new Date(), day = Math.round((new Date(x.getFullYear(), x.getMonth(), x.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5); return `${day === 0 ? 'Bugün' : day === 1 ? 'Yarın' : x.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })}${d.includes('T') ? ' ' + d.slice(11, 16) : ''}`; };
const question = i => i.due ? `${i.title.toLocaleLowerCase('tr')} ne zaman?` : i.url ? 'kaydettiğim video neydi?' : /:/.test(i.text) ? `${i.text.split(':')[0].toLocaleLowerCase('tr')} neydi?` : `${words(i.text).slice(0, 2).join(' ')} için ne yazmıştım?`;
function find(q) { const w = words(q).filter(x => !/^(neydi|zaman|hangi|nerede|nasil|yazmistim|icin|kaydettigim|gecen)$/.test(x)); return items.map(i => [w.filter(x => words(i.text + ' ' + i.title + ' ' + i.tags.join(' ')).some(y => y.startsWith(x.slice(0, 5)))).length, i]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).map(x => x[1]); }
function reply(q) { const i = find(q)[0]; return !i ? { t: 'Bunu kayıtlarında bulamadım.' } : { i, t: i.due ? dueTxt(i.due) + '.' : /:/.test(i.text) && !i.url ? i.text.split(':').slice(1).join(':').trim() : i.title }; }
// what the one box understood (175)
function guess(t) {
  t = t.trim(); if (!t) return ''; if (/https?:\/\//.test(t) || t.includes('\n')) return 'save';
  if (/\?$/.test(t) || /(^|\s)(ne zaman|nerede|neydi|nedir|kim|kaç|hangi|nasıl|ne kadar|ne yazmıştım|when|where|what|who|how|متى|أين|ما|كم)(\s|$)/i.test(t)) return 'ask';
  if (NtsWhen.remindOf(t) || /[:;]/.test(t)) return 'save';
  return words(t).length <= 2 && words(t).length && find(t).length ? 'find' : 'save';
}

// ---- drawing (the app's own row, chip and answer markup) ----
const chip = t => `<span class="tg" style="--tc:var(--c-${COL[t] || 'blue'})">${ic((KW.find(k => k[0] === t) || [, , 'hash'])[2], 'sm')}${esc(t)}</span>`;
const row = (i, src) => `<div class="item"><div class="ico ${i.url ? 'link' : 'note'}">${ic(i.url ? 'link' : i.pic ? 'image' : 'note')}</div><div class="body"><div class="title" dir="auto">${esc(i.busy ? i.text : i.title)}</div><div class="meta"><span>${i.when || 'az önce'}</span>${i.busy ? `<span class="pend">${ic('spark', 'sm')}düzenleniyor</span>` : `${i.due ? `<span class="m-todo">${ic('todo', 'sm')}${dueTxt(i.due)}</span>` : ''}${i.wa && src ? `<span>WhatsApp'tan</span>` : ''}${i.tags.map(chip).join('')}`}</div></div></div>`;
function flow() { let h = '', d = ''; for (const i of items) { const k = i.day || 'Bugün'; if (k !== d) h += `<div class="day">${k}</div>`; d = k; h += `<div class="group${i.fresh ? ' in' : ''}">${row(i)}</div>`; } return `<div class="list">${h}</div>`; }
function draw() {
  if (V === 'B' && view === 'flow') return; const m = $('#main');
  m.innerHTML = view === 'pano' ? `<div class="pano">${items.map(i => `<div class="group">${row(i)}</div>`).join('')}</div>` : view === 'gal' ? '<div class="gal"><i></i><i></i><i></i></div>' : view === 'todo' ? `<div class="list"><div class="day">Görevler</div>${items.filter(i => i.due).map(i => `<div class="group">${row(i)}</div>`).join('') || '<p class="later">Görev yok</p>'}</div>` : view === 'ask' ? `<div class="empty" style="padding-top:26vh"><h3>Kayıtlarına sor</h3><p>Cevap yalnız senin attıklarından gelir, altında kaynağı durur.</p><div class="tryit">${items.slice(0, 2).map(i => `<button data-say="${esc(question(i))}">${esc(question(i))}</button>`).join('')}</div></div>` : flow();
  items.forEach(i => i.fresh = false);
}
const NAV = () => [...(V.startsWith('N') ? [['flow', 'inbox', 'Akış'], ['ask', 'spark', 'Sor'], ['pano', 'board', 'Pano']] : V === 'B' ? [['flow', 'chat', 'Sohbet'], ['list', 'inbox', 'Akış'], ['pano', 'board', 'Pano']] : [['flow', 'inbox', 'Akış'], ['pano', 'board', 'Pano']]), ...opened];
function nav(fresh) {
  const small = innerWidth < 700, b = NAV().map(([v, i, l]) => `<button data-v="${v}" class="${v === view ? 'on' : ''}${v === fresh ? ' newtab' : ''}" aria-label="${l}">${ic(i, small && V === 'N2' ? '' : 'sm')}${small && V !== 'N2' && NAV().length > 3 && v !== view ? '' : `<span>${l}</span>`}</button>`).join('');
  if (V === 'N2' && small) { let t = $('#tabs'); if (!t) { t = document.createElement('nav'); t.id = 'tabs'; t.className = 'tabs'; document.body.append(t); document.body.classList.add('has-tabs'); } t.innerHTML = b; $('#top').hidden = true; } else { $('#seg').innerHTML = b; $('#top').hidden = false; $('#top').classList.remove('off'); }
}
function go(v) { view = v; $('#answer').hidden = true; if (V === 'B') { $('#chat').hidden = v !== 'flow'; $('#main2').hidden = v === 'flow'; if (v !== 'flow') { const keep = $('#main'); $('#main2').innerHTML = v === 'pano' ? `<div class="pano">${items.map(i => `<div class="group">${row(i)}</div>`).join('')}</div>` : flow(); void keep; } } else draw(); $('#input').placeholder = v === 'ask' ? 'Kayıtlarına sor…' : 'Yaz, yapıştır ya da sor…'; nav(); scrollTo(0, 0); }
function say(t, act) { const el = $('#say'); el.innerHTML = `<span>${t}</span>${act ? `<button class="t-act">${act[0]}</button>` : ''}`; el.hidden = false; if (act) el.querySelector('button').onclick = () => { el.hidden = true; act[1](); }; clearTimeout(say.t); say.t = setTimeout(() => el.hidden = true, 6000); }
const answerHtml = (q, r) => `<div class="a-head">${ic('spark', 'sm')}<span class="q" style="color:inherit">${esc(q)}</span><button data-close aria-label="Kapat">${ic('x', 'sm')}</button></div><div class="big" dir="auto">${esc(r.t)}</div>${r.i ? `<div class="group">${row(r.i, true)}</div>` : ''}`;

// ---- actions ----
const add = (text, x = {}) => { const i = { text, title: text, tags: [], ...x }; items.unshift(i); return i; };
async function save(text) {
  const i = add(text, { busy: true, fresh: true }), first = items.filter(x => !x.old).length === 1; $('#answer').hidden = true; clearAsk();
  if (V === 'B') { bub('me', esc(text)); await wait(350); const c = bub('nts card', `<div class="group">${row(i)}</div>`); await wait(1100); Object.assign(i, organize(text), { busy: false }); c.innerHTML = `<div class="group">${row(i)}</div>`; if (first) { await wait(700); bub('nts', `Kaydettim. Unuttuğunda bana sor:<br><button class="askit" data-say="${esc(question(i))}">${ic('spark', 'sm')}${esc(question(i))}</button>`); nav(); } return i; }
  if (document.body.classList.contains('fresh')) settle(); draw(); await wait(1200); Object.assign(i, organize(text), { busy: false }); draw();
  if (first && 'AC'.includes(V)) { await wait(700); $('#above').innerHTML = `<button class="askit" data-say="${esc(question(i))}">${ic('spark', 'sm')}Şimdi sor: ${esc(question(i))}</button>`; }
  return i;
}
async function ask(q) {
  clearAsk(); const r = reply(q);
  if (V === 'B') { bub('me', esc(q)); await wait(700); bub('nts', `<b>${esc(r.t)}</b>`); if (r.i) bub('nts card', `<div class="group">${row(r.i, true)}</div>`); return; }
  const a = $('#answer'); a.hidden = false; a.innerHTML = `<div class="a-head">${ic('spark', 'sm')}<span>Bakıyor…</span></div>`; await wait(700); a.innerHTML = answerHtml(q, r); if ('AC'.includes(V)) nav();
}
function search(q) { clearAsk(); const l = find(q), a = $('#answer'); a.hidden = false; a.innerHTML = `<div class="a-head">${ic('search', 'sm')}<span class="q" style="color:inherit">${l.length} kayıt · ${esc(q)}</span><button data-close aria-label="Kapat">${ic('x', 'sm')}</button></div><div class="group">${l.slice(0, 3).map(i => row(i)).join('')}</div>`; }
const clearAsk = () => { $('#above').innerHTML = ''; }, ACT = { save: ['plus', 'Kaydet'], ask: ['spark', 'Sor'], find: ['search', 'Bul'] };
let force = '';
function typed() {
  const inp = $('#input'), t = inp.value, g = force || (view === 'ask' ? 'ask' : guess(t)), s = $('#send'), h = $('#hint'); s.disabled = !t.trim();
  if (V === 'K1' && t.trim()) { // says it before: the button carries the word, one tap changes it
    s.className = 'send' + (g === 'ask' ? ' ask' : ''); s.innerHTML = ic(ACT[g][0]) + ACT[g][1]; $('#composer').classList.toggle('ask-mode', g === 'ask');
    h.hidden = false; h.innerHTML = Object.entries(ACT).filter(([k]) => k !== g).map(([k, [i, l]]) => `<button data-force="${k}">${ic(i, 'sm')}${l}</button>`).join('') + '<span class="muted">yanlışsa dokun</span>';
  } else { s.className = 'send round'; s.innerHTML = ic('up'); h.hidden = true; $('#composer').classList.remove('ask-mode'); }
  inp.style.height = 'auto'; if (t) inp.style.height = Math.min(120, inp.scrollHeight) + 'px'; // after the button got its word: it takes width
}
async function submit(text = $('#input').value.trim()) {
  if (!text) return; const g = force || (view === 'ask' ? 'ask' : guess(text)); force = ''; $('#input').value = ''; typed(); $('#below').hidden = true;
  if (g === 'save') { const i = await save(text); if (V === 'K2') say('Kaydedildi', ['Sor olsun', () => { items.splice(items.indexOf(i), 1); draw(); ask(text); }]); }
  else if (g === 'ask') { await ask(text); if (V === 'K2') say('Soru olarak anladım', ['Kaydet olsun', () => { $('#answer').hidden = true; save(text); }]); }
  else { search(text); if (V === 'K2') say('Kayıtlarında aradım', ['Kaydet olsun', () => { $('#answer').hidden = true; save(text); }]); }
}
function settle() { // the box glides from the middle to its usual place
  const d = $('#composer'), a = d.getBoundingClientRect().top; document.body.classList.remove('fresh'); $('.hello')?.remove(); $('#below').hidden = true; const b = d.getBoundingClientRect().top;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) d.animate([{ transform: `translateY(${a - b}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
}
function bub(cls, html) { const b = document.createElement('div'); b.className = 'bub ' + cls; b.innerHTML = html; $('#chat').append(b); scrollTo({ top: 1e6, behavior: 'smooth' }); return b; }

// ---- starts ----
const TRY = ["yarın 10'da dişçi", 'Wifi şifresi: kumes2024', 'https://youtu.be/ekmek'];
const tries = () => { $('#below').hidden = false; $('#below').innerHTML = TRY.map(t => `<button data-say="${esc(t)}">${esc(t.replace('https://', ''))}</button>`).join(''); };
const OLD = [['Yem siparişi: 40 çuval, perşembe gelir', 'Bugün', '09:12', ['iş']], ['Mercimek çorbası tarifi: soğanı önce kavur', 'Dün', '21:40', ['yemek']], ['Elektrik faturasını öde', 'Dün', '18:05', ['ev']], ['Kitap önerisi: Küçük Prens', '24 Aralık Perşembe', '11:20', ['kitap']]];
const WA = [['Wifi şifresi: kumes2024', '14 Mart 2025', '10:22', ['ev']], ['Otel: Kaş, Deniz Pansiyon, 2 gece 3.400 TL', '2 Ağustos 2024', '22:10', ['seyahat']], ['https://youtu.be/ekmek', '19 Kasım 2023', '20:45', ['video']], ['Annemin ilacı: sabah aç karnına', '3 Mayıs 2023', '08:30', ['sağlık']]];
const seed = (l, x) => l.forEach(([t, day, when, tags]) => items.push({ text: t, title: /youtu/.test(t) ? 'Evde ekmek yapımı, 12 dakika' : t, url: /^http/.test(t) ? t : undefined, day, when, tags, old: true, ...x }));
function hello(h, p) { document.body.classList.add('fresh'); const d = document.createElement('div'); d.className = 'hello'; d.innerHTML = `<h1>${h}</h1><p>${p}</p>`; document.body.append(d); tries(); }
const plain = () => hello('Bir şey at', 'Yazı, link, foto. Düzenlemek Nts\'in işi.');
function bring(step = 0) {
  let s = $('.start'); if (!s) { s = document.createElement('div'); s.className = 'start'; document.body.append(s); } $('#dock').hidden = true;
  if (!step) s.innerHTML = `<h1>Kendine yazdıkların zaten WhatsApp'ta</h1><p>Sohbeti getir, yıllardır attıkların tek kutudan bulunsun.</p><button class="btn primary" data-step="1">${ic('chat', 'sm')}WhatsApp sohbetini getir</button><button class="btn secondary" data-step="x">Boş başla</button>`;
  else if (step === 1) s.innerHTML = `<h1>Üç dokunuş</h1><ol class="steps"><li><b>1</b><span>WhatsApp'ta kendine yazdığın sohbeti aç</span></li><li><b>2</b><span>⋮ → Diğer → Sohbeti dışa aktar</span></li><li><b>3</b><span>Paylaş listesinden Nts'yi seç</span></li></ol><button class="btn primary" data-step="2">Örnek dosyayla dene</button>`;
  else { s.innerHTML = '<div class="num">0</div><p>kayıt okunuyor, hiçbiri cihazından çıkmıyor</p><div class="bar"><i></i></div>'; const T0 = performance.now(), n = s.querySelector('.num'), b = s.querySelector('i'); (function f(t) { const k = Math.min(1, Math.max(0, (t - T0) / 1600)); n.textContent = Math.round(1284 * k).toLocaleString('tr-TR'); b.style.width = k * 100 + '%'; k < 1 ? requestAnimationFrame(f) : setTimeout(done, 350); })(T0); }
  function done() { s.remove(); $('#dock').hidden = false; seed(WA, { wa: true }); draw(); nav(); say('1.284 kayıt geldi · 3 yıl'); $('#above').innerHTML = `<button class="askit" data-say="wifi şifresi neydi?">${ic('spark', 'sm')}Şimdi sor: wifi şifresi neydi?</button>`; }
}
$('#setb').innerHTML = ic('settings', 'sm'); $('#plus').innerHTML = ic('plus', 'sm');
if (V === 'A') plain();
else if (V === 'B') { $('#main').innerHTML = '<div class="chat" id="chat"></div><div id="main2" hidden></div>'; bub('nts', 'Merhaba. WhatsApp\'ta kendine yazdığın gibi buraya at; ben düzenlerim, sorunca bulurum.'); tries(); $('#dock').insertBefore($('#below'), $('#composer')); }
else if (V === 'C') bring();
else { seed(OLD); if (V.startsWith('N')) items[2].due = NtsWhen.dueStr(now() + 864e5).slice(0, 10); draw(); nav(); }
typed();
new ResizeObserver(() => document.documentElement.style.setProperty('--dock-full', $('#dock').offsetHeight + (document.body.classList.contains('has-tabs') ? 54 : 0) + 'px')).observe($('#dock')); // as in the app: the toast sits above the box

// ---- wiring ----
$('#input').addEventListener('input', () => { force = ''; typed(); });
$('#input').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } });
$('#send').onclick = () => submit();
document.addEventListener('click', e => {
  const s = e.target.closest('[data-say]'); if (s) { const t = s.dataset.say; if (s.closest('.empty')) return submit(t); if (guess(t) === 'ask') { ask(t); return; } $('#input').value = t; typed(); setTimeout(() => submit(), 350); return; }
  const f = e.target.closest('[data-force]'); if (f) { force = f.dataset.force; typed(); $('#input').focus(); return; }
  if (e.target.closest('[data-close]')) { $('#answer').hidden = true; return; }
  const v = e.target.closest('[data-v]'); if (v) return go(v.dataset.v);
  const st = e.target.closest('[data-step]')?.dataset.step; if (st === 'x') { $('.start').remove(); $('#dock').hidden = false; plain(); } else if (st) bring(+st);
});
// the page around the sample: theme, and "what happens after a while" (174)
const GROW = { gal: ['gal', 'grid', 'Galeri', 'İlk fotoğrafın geldi, Galeri açıldı'], todo: ['todo', 'todo', 'Görevler', 'İlk görevin oldu, Görevler açıldı'] };
addEventListener('message', e => {
  if (e.data?.theme) document.documentElement.dataset.theme = e.data.theme;
  if (e.data?.type) { $('#input').value = e.data.type; force = ''; typed(); }
  const g = GROW[e.data?.grow]; if (g && !opened.some(o => o[0] === g[0])) { opened.push(g.slice(0, 3)); nav(g[0]); say(g[3]); }
});
addEventListener('resize', () => { if (!$('#top').classList.contains('off') || $('#tabs')) nav(); });
