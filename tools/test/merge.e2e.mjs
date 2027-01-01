// 202 in a real browser: the suggestion (note window, Toparla), the preview, merging, Kaynaklar, Ayır and "Geri al". The AI is a stand-in.
// Run: node tools/test/merge.e2e.mjs [akis|zeka] [d|m]   (needs a server, see all.mjs; SHOTS=dir saves pictures). No real server is called.
import assert from 'node:assert/strict';
import { launch } from './pw.mjs';
assert.match(process.argv[2] || '', /^(akis|zeka|)$/, 'unknown part'); assert.match(process.argv[3] || '', /^[dm]?$/);
const URL_ = process.env.NTS_URL || 'http://127.0.0.1:8790/', SHOTS = process.env.SHOTS, errs = [], part = k => !process.argv[2] || process.argv[2] === k, b = await launch();
const configs = [[false, 'light'], [false, 'dark'], [true, 'light'], [true, 'dark']].filter(([m]) => !process.argv[3] || process.argv[3] === (m ? 'm' : 'd'));
const NOTES = [['a', 'Mutfak tadilatı: dolaplar beyaz mat olacak, tezgâh meşe. Bütçe 80 bin TL.', 48], ['b', 'Mutfak bütçesi 95 bin oldu, fayans dahil. Fayans açık gri, dolaplar kulpsuz.', 10], ['c', "Murat Usta salı 10'da ölçüye geliyor, mutfak için. Tezgâhın altına iki çekmece daha istedik.", 2],
  ['x', 'السفر إلى القاهرة: جواز السفر والشاحن، الفندق محجوز', 14], ['y', 'للقاهرة هدية لخالتي، الفندق قرب المطار', 4], ['m', 'Mutfak alışverişi: pirinç, zeytinyağı, çay', 1], ['k', 'Kitap önerisi: Küçük Prens', 3]];
async function open(mobile, theme) {
  const c = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36' } : { viewport: { width: 1366, height: 768 } });
  await c.route(u => !/^(127\.0\.0\.1|localhost)$/.test(u.hostname) || u.port === '8787', r => r.abort()); await c.routeWebSocket(/realtime/, () => { });
  await c.addInitScript(th => { for (const [k, v] of Object.entries({ 'hn-theme': th, 'hn-tour': '1', 'hn-ai': '1', 'hn-view': 'list' })) localStorage.setItem(k, v); }, theme);
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(URL_, { waitUntil: 'load' }); await p.waitForFunction(() => S.loaded);
  await p.evaluate(async L => { AI.setOk = () => { }; const t = Date.now(); await upsert(L.map(([id, text, d]) => ({ id, type: 'note', text, ts: t - d * 864e5, tags: id === 'a' ? ['ev'] : [], source: 'manual', pending: false }))); setView('list'); }, NOTES); await p.waitForTimeout(400); return [p, c];
}
const shot = (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` }), rows = p => p.evaluate(() => [...document.querySelectorAll('#list .item')].map(x => x.dataset.id));
const until = async (p, what, fn, arg) => { try { await p.waitForFunction(fn, arg, { timeout: 9000 }); } catch { assert.fail(what); } await p.waitForTimeout(150); };
const shut = p => until(p, 'all windows closed', () => !document.querySelector('dialog[open]')), act = (p, k) => p.click(`#merge [data-mg="${k}"].btn`);
const fits = async (p, mobile, what) => { const r = await p.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].at(-1); return { w: Math.max(document.documentElement.scrollWidth - innerWidth, d.scrollWidth - d.clientWidth), small: [...d.querySelectorAll('button')].filter(x => x.offsetHeight && x.offsetHeight < 43).map(x => x.innerText + x.offsetHeight) }; }); assert.ok(r.w <= 0, what + ' sideways'); if (mobile) assert.deepEqual(r.small, [], what); };
const each = fn => Promise.all(configs.map(async ([mobile, theme]) => { const [p, c] = await open(mobile, theme), tag = (mobile ? 'm-' : 'd-') + theme; await fn(p, tag, mobile); await c.close(); console.log('ok', process.argv[2] || '', tag); }));

// the whole way without AI: note window → preview → one note → Kaynaklar → Ayır → undo
if (part('akis')) await each(async (p, tag, mobile) => {
  assert.equal((await rows(p)).length, 7); await p.evaluate(() => openItem('m')); await p.waitForTimeout(700); assert.equal(await p.locator('.mg-hint').count(), 0, 'the shopping list is another topic'); await p.keyboard.press('Escape'); await shut(p); await p.waitForTimeout(300);
  await p.evaluate(() => openItem('a')); await p.waitForSelector('.mg-hint'); assert.match(await p.innerText('.mg-hint'), /Aynı konuda 2 notun daha var/); await shot(p, 'mg-1-' + tag); await p.click('.mg-hint'); await p.waitForSelector('#merge .mg-lines'); await p.waitForTimeout(300);
  await fits(p, mobile, 'preview'); assert.equal(await p.inputValue('#merge .d-title'), 'Mutfak tadilatı'); assert.match(await p.innerText('#merge .mg-new'), /Yapay zekâ kapalı/); assert.match(await p.innerText('#merge .mg-old'), /Bütçe 80 bin TL/); await shot(p, 'mg-2-' + tag);
  // nothing changed so far; closing changes nothing
  assert.equal(await p.evaluate(() => S.items.some(i => i.into || i.from)), false);
  // an own correction stays when another line is swapped; a note left out takes its lines with it; two are needed
  await p.fill('#merge .mg-l[data-n="2"] .tx', 'Fayans koyu gri, dolaplar kulpsuz'); await p.click('#merge [data-mg="swap"]'); assert.match(await p.innerText('#merge .mg-lines'), /Bütçe 80 bin TL\s[\s\S]*Fayans koyu gri/); await p.click('#merge [data-mg="swap"]');
  await p.click('#merge [data-mg="off"][data-k="a"]'); assert.ok(!/80 bin|beyaz mat/.test(await p.innerText('#merge .mg-lines'))); await p.click('#merge [data-mg="off"][data-k="c"]'); assert.ok(await p.isDisabled('#merge [data-mg="go"]')); await p.click('#merge [data-mg="off"][data-k="a"]'); await p.click('#merge [data-mg="off"][data-k="c"]');
  await act(p, 'go'); await shut(p); await until(p, 'one note instead of three', () => document.querySelectorAll('#list .item').length === 5); await shot(p, 'mg-3-' + tag);
  const m = await p.evaluate(() => { const n = alive().find(i => i.from); return { id: n.id, text: n.text, title: titleOf(n), tags: n.tags, row: document.querySelector(`#list .item[data-id="${n.id}"]`).innerText, old: ['a', 'b', 'c'].map(k => [byId(k).into === n.id, byId(k).text.length, !!byId(k).deleted]) }; });
  assert.equal(m.title, 'Mutfak tadilatı'); assert.match(m.row, /3 nottan/); assert.deepEqual(m.tags, ['ev']); assert.match(m.text, /==\(\d+ \p{L}+(?: \d+)?: Bütçe 80 bin TL\)==/u); assert.match(m.text, /Fayans koyu gri, dolaplar kulpsuz/); assert.deepEqual(m.old, NOTES.slice(0, 3).map(n => [true, n[1].length, false]));
  // a word only the old note has still finds the one note, and only that
  assert.deepEqual(await p.evaluate(() => { S.searchOn = true; runSearch0('beyaz'); const r = S.items.filter(i => S.hits?.has(i.id) && !hid(i)).map(i => i.id); S.searchOn = false; S.hits = null; return r; }), [m.id]);
  // after a reload it is the same; its window shows the old notes, Ayır brings them back, Geri al joins them again
  await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => S.loaded); await until(p, 'still five', () => document.querySelectorAll('#list .item').length === 5); await p.evaluate(id => openItem(id), m.id); await p.waitForSelector('.mg-src'); assert.equal(await p.locator('.mg-src details').count(), 3); await p.click('.mg-src summary'); await p.waitForTimeout(250); await p.locator('.mg-src').scrollIntoViewIfNeeded(); await shot(p, 'mg-4-' + tag); await fits(p, false, 'note window');
  await p.click('[data-mg="apart"]'); await shut(p); await until(p, 'seven again', () => document.querySelectorAll('#list .item').length === 7); await p.click('#toast .t-act'); await until(p, 'joined again', () => document.querySelectorAll('#list .item').length === 5);
  // the one note in the trash → the old notes are back by themselves; out of the trash → one note again
  await p.evaluate(id => removeItem(byId(id)), m.id); await until(p, 'back from the trash', () => document.querySelectorAll('#list .item').length === 7); assert.match(await p.innerText('#toast'), /3 eski not listeye döndü/); await p.click('#toast .t-act'); await until(p, 'one note again', () => document.querySelectorAll('#list .item').length === 5);
});

// Toparla and the AI: what it says is checked, its answer is asked once, a failure falls back to your own sentences
if (part('zeka')) await each(async (p, tag, mobile) => {
  await p.evaluate(() => { S.bridgeOk = true; window.asked = []; AI.call = async (path, body) => { if (path !== '/merge') return {}; asked.push(body); await new Promise(r => setTimeout(r, 900)); if (window.broken) throw new Error('kapalı');
    return body.notes.length === 2 ? { title: 'السفر إلى القاهرة', out: [], lines: [{ t: 'جواز السفر والشاحن، هدية لخالتي', src: [{ id: 'x', q: 'جواز السفر والشاحن' }, { id: 'y', q: 'هدية لخالتي' }] }, { t: 'الفندق محجوز قرب المطار', src: [{ id: 'x', q: 'الفندق محجوز' }, { id: 'y', q: 'الفندق قرب المطار' }] }] }
      : { title: 'Mutfak tadilatı', out: [], lines: [{ t: 'Dolaplar beyaz mat, kulpsuz', src: [{ id: 'a', q: 'dolaplar beyaz mat olacak' }, { id: 'b', q: 'dolaplar kulpsuz' }] }, { t: 'Tezgâh meşe, altına iki çekmece daha', src: [{ id: 'a', q: 'tezgâh meşe' }, { id: 'c', q: 'Tezgâhın altına iki çekmece daha istedik' }] },
        { t: 'Bütçe 95 bin TL, fayans dahil', src: [{ id: 'b', q: 'Mutfak bütçesi 95 bin oldu, fayans dahil' }], old: { id: 'a', q: 'Bütçe 80 bin TL' } }, { t: 'Fayans açık gri', src: [{ id: 'b', q: 'Fayans açık gri' }] }, { t: 'Ada tezgâhı 12 bin TL', src: [{ id: 'a', q: 'ada tezgâhı istiyoruz' }] }] }; }; }); // leaves Murat Usta out and makes up an island: both are put right
  await p.evaluate(() => Tidy.open()); await p.waitForSelector('#tidy [data-ta="topic"]'); assert.match(await p.innerText('#tidy'), /Aynı konudaki notlar\s*2/); await p.waitForTimeout(300); await fits(p, mobile, 'Toparla'); await shot(p, 'mg-5-' + tag);
  const first = '#tidy .td-row:has-text("Mutfak") [data-ta="topic"]', ar = '#tidy .td-row:has-text("القاهرة") [data-ta="topic"]';
  await p.click(first); await p.waitForSelector('.mg-wait'); assert.ok(await p.isDisabled('#merge [data-mg="go"]')); await shot(p, 'mg-6-' + tag); await p.waitForSelector('#merge .mg-lines'); await p.waitForTimeout(200);
  const lines = await p.evaluate(() => [...document.querySelectorAll('#merge .tx')].map(x => x.innerText)); assert.ok(lines.some(t => /Murat Usta/.test(t)), 'left out by the AI, put back: ' + lines.join('|')); assert.ok(!lines.some(t => /Ada tezgâhı/.test(t)), 'made up, dropped'); assert.ok(!/Yapay zekâ/.test(await p.innerText('#merge .mg-new')));
  if (!mobile) { await p.hover('#merge .mg-l[data-n="1"]'); await p.waitForTimeout(200); assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.mg-olds mark.on')].map(x => x.textContent)), ['tezgâh meşe', 'Tezgâhın altına iki çekmece daha istedik']); } await shot(p, 'mg-7-' + tag);
  // closed and opened again: no second question to the AI; Vazgeç goes back to Toparla
  await act(p, 'x'); await until(p, 'back in Toparla', () => !document.querySelector('#merge').open && document.querySelector('#tidy').open); await p.waitForTimeout(400); await p.click(first); await p.waitForSelector('#merge .mg-lines'); assert.equal(await p.evaluate(() => asked.length), 1); await p.waitForTimeout(200);
  await act(p, 'go'); await shut(p); await until(p, 'merged', () => alive().filter(i => i.from).length === 1); await p.click('#toast .t-act'); await until(p, 'undone', () => alive().length === 7 && !S.items.some(i => i.into)); assert.equal(await p.evaluate(() => Trash.list().length), 0, 'undo leaves nothing in the trash');
  // Arabic from the right; the AI fails → own sentences and it says so; Kalsın → not proposed again
  await p.evaluate(() => { window.broken = true; Tidy.open(); }); await p.waitForSelector(ar); await p.waitForTimeout(400); await p.click(ar); await p.waitForSelector('#merge .mg-lines'); assert.match(await p.innerText('#merge .mg-new'), /cevap vermedi/); assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#merge .tx')).direction), 'rtl'); await act(p, 'x'); await p.waitForTimeout(500);
  await p.evaluate(() => { window.broken = false; }); await p.click(ar); await p.waitForSelector('#merge .mg-lines'); await p.waitForTimeout(300); await fits(p, mobile, 'Arabic'); await shot(p, 'mg-8-' + tag); await act(p, 'x'); await p.waitForTimeout(500);
  await p.click('#tidy .td-row:has-text("القاهرة") [data-ta="skip"]'); await until(p, 'one left', () => document.querySelectorAll('#tidy [data-ta="topic"]').length === 1);
});
await b.close(); assert.deepEqual(errs, [], 'console errors'); console.log('merge: ok');
