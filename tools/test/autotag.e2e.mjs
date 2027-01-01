// 192b in a real browser: untagged records get a topic in the background, the page in Ayarlar, taking back, and every moment it must not work.
// Run: node tools/test/autotag.e2e.mjs [is|durur] [d|m]   (needs a server, see all.mjs; SHOTS=dir saves pictures). The AI is a stand-in.
import assert from 'node:assert/strict';
import { launch } from './pw.mjs';
assert.match(process.argv[2] || '', /^(is|durur|)$/, 'unknown part'); assert.match(process.argv[3] || '', /^[dm]?$/);
const URL_ = process.env.NTS_URL || 'http://127.0.0.1:8790/', SHOTS = process.env.SHOTS, errs = [], part = k => !process.argv[2] || process.argv[2] === k, b = await launch();
const configs = [[false, 'light'], [false, 'dark'], [true, 'light'], [true, 'dark']].filter(([m]) => !process.argv[3] || process.argv[3] === (m ? 'm' : 'd'));
async function open(mobile, theme) {
  const c = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36' } : { viewport: { width: 1366, height: 768 } });
  await c.route(u => !/^(127\.0\.0\.1|localhost)$/.test(u.hostname) || u.port === '8787', r => r.abort()); await c.routeWebSocket(/realtime/, () => { });
  await c.addInitScript(th => { for (const [k, v] of Object.entries({ 'hn-theme': th, 'hn-tour': '1', 'hn-ai': '1' })) localStorage.setItem(k, v); if (!localStorage.getItem('hn-view')) localStorage.setItem('hn-view', 'list'); }, theme);
  const p = await c.newPage(); p.setDefaultTimeout(12000); p.on('pageerror', e => errs.push(e.message)); await p.goto(URL_, { waitUntil: 'load' }); await p.waitForFunction(() => S.loaded); await stub(p);
  await p.evaluate(async () => {
    const t = Date.now(), D = 864e5, N = (id, text, d, x = {}) => ({ id, type: 'note', text, ts: t - d * D, tags: [], source: 'manual', pending: false, ...x });
    await upsert([N('w1', 'Sunum cuma günü', 1, { tags: ['iş'] }), N('w2', 'Rapor taslağı', 2, { tags: ['iş'] }), N('h1', 'Musluk tamiri', 3, { tags: ['ev'] }), N('s1', 'Tahlil sonucu', 4, { tags: ['sağlık'] }),
      N('u1', 'Müşteriye teklif gönder', 5), N('u2', 'Kira 12 bin TL, ayın beşinde', 6), N('u3', 'Diş hekimi: Bağdat Caddesi 12', 300), N('u4', 'Ay ışığı şiiri', 7), N('u5', 'دواء الضغط مرتين في اليوم', 8),
      N('mute', '👍', 9), N('priv', 'Gizli tutulan not', 10, { priv: true }), N('kid', 'Sohbetteki foto', 11, { parent: 'u1' }), N('bin', 'Silinmiş kira notu', 12, { deleted: true }), N('just', 'Şimdi yazılan kira notu', 0)]);
    for (const i of S.items) if (i.id !== 'just') i.updatedAt = t - D; await DB.putMany('items', S.items); render(true);
  });
  await p.waitForTimeout(300); return [p, c];
}
// the bridge: /organize answers like the AI would, with topics you don't have mixed in; the app's own clock never starts a round here
const stub = p => p.evaluate(() => {
  AI.setOk = () => { }; S.bridgeOk = true; window.asked = []; window.meter = { today: 1000, cap: 1e6 }; window.round = AutoTag.tick.bind(AutoTag); AutoTag.tick = () => { };
  const SAY = { u1: ['#İş', 'satış'], u2: ['finans', 'EV'], u3: ['saglik'], u4: ['edebiyat'], u5: ['sağlık', 'iş', 'ev'] };
  AI.call = async (path, body) => { if (path === '/usage') return window.meter; if (path !== '/organize') return {}; asked.push(body); await window.gate; if (window.broken) throw new Error(window.broken); return { items: body.items.filter(i => i.id !== window.skip).map(i => ({ id: i.id, title: 'BAŞKA', summary: 'BAŞKA', tags: SAY[i.id] || [] })) }; };
});
const tags = p => p.evaluate(() => Object.fromEntries(S.items.filter(i => /^(u\d|mute|priv|kid|bin|just)$/.test(i.id)).map(i => [i.id, (i.tags || []).join()]))), NONE = { u1: '', u2: '', u3: '', u4: '', u5: '', mute: '', priv: '', kid: '', bin: '', just: '' }, DONE = { ...NONE, u1: 'iş', u2: 'ev', u3: 'sağlık', u5: 'sağlık,iş' };
const shot = (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` }), round = p => p.evaluate(() => window.round()), asks = p => p.evaluate(() => asked.length);
const until = async (p, what, fn, arg) => { try { await p.waitForFunction(fn, arg, { timeout: 9000 }); } catch { assert.fail(what); } await p.waitForTimeout(150); };
// the message above an open window: the app itself looks where you tapped
const act = async p => { const r = await p.locator('#toast .t-act').boundingBox(); await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2); };
const fits = async (p, mobile, what) => { const r = await p.evaluate(() => { const d = document.querySelector('#menu'); return { w: Math.max(document.documentElement.scrollWidth - innerWidth, d.scrollWidth - d.clientWidth), small: [...d.querySelectorAll('button')].filter(x => x.offsetHeight && x.offsetHeight < 43).map(x => x.innerText + x.offsetHeight) }; }); assert.ok(r.w <= 0, what + ' sideways'); if (mobile) assert.deepEqual(r.small, [], what); };
const each = fn => Promise.all(configs.map(async ([mobile, theme]) => { const [p, c] = await open(mobile, theme), tag = (mobile ? 'm-' : 'd-') + theme; await fn(p, tag, mobile); await c.close(); console.log('ok', process.argv[2] || '', tag); }));

if (part('is')) await each(async (p, tag, mobile) => {
  await round(p); assert.deepEqual(await tags(p), DONE, 'only topics you have, only records it may touch');
  const a = await p.evaluate(() => asked[0]); assert.deepEqual(a.items.map(i => i.id), ['u1', 'u2', 'u4', 'u5', 'u3']); assert.deepEqual([...a.tags].sort(), ['ev', 'iş', 'sağlık']); assert.ok(!JSON.stringify(a).includes('Gizli'), 'a hidden record never leaves');
  assert.deepEqual(await p.evaluate(() => { const i = byId('u1'); return [i.title, i.summary, i.text, i.pending]; }), [undefined, undefined, 'Müşteriye teklif gönder', false], 'nothing else changes');
  assert.match(await p.innerText('#toast'), /etiketsiz kayda arka planda/); await round(p); assert.equal(await asks(p), 1, 'nobody is asked about twice');
  // Ayarlar: the row, the page, the numbers
  await p.click('#toast .t-act'); await p.waitForSelector('#menu[open] .at-page .set-line'); await p.waitForTimeout(350); const page = (await p.innerText('.at-page')).replace(/\s+/g, ' ');
  for (const re of [/Sırada 1 /, /Bugün bakılan 5/, /Etiketsiz kalan .*? 1 /, /Yazısı olmayan .*? 1 /, /#sağlık 2 kayıt/, /#iş 2 kayıt/, /#ev 1 kayıt/, /Hepsini geri al \(4\)/, /SON EKLENENLER/]) assert.match(page, re); await fits(p, mobile, 'page'); await shot(p, 'at-1-' + tag);
  await p.evaluate(() => { const d = document.querySelector('#menu .d-body'); d.scrollTop = d.scrollHeight; }); await shot(p, 'at-2-' + tag);
  await p.click('#menu [data-do="back"]'); await p.waitForSelector('#menu [data-do="autotag"]'); assert.match(await p.innerText('#menu [data-do="autotag"]'), /Etiketsiz kayıtlar: 3[\s\S]*4 kayda konu eklendi/); await p.locator('#menu [data-do="autotag"]').scrollIntoViewIfNeeded(); await shot(p, 'at-3-' + tag);
  // one topic back, and never mind; your own topics are not touched
  await p.click('#menu [data-do="autotag"]'); await p.click('.at-page [data-t="iş"]'); await until(p, 'iş taken back', () => !byId('u1').tags.length); assert.deepEqual(await tags(p), { ...DONE, u1: '', u5: 'sağlık' }); assert.equal(await p.evaluate(() => byId('w1').tags.join()), 'iş');
  await shot(p, 'at-4-' + tag); await act(p); await until(p, 'and back again', () => byId('u1').tags[0] === 'iş'); assert.equal((await tags(p)).u5.split(',').sort().join(), 'iş,sağlık');
  // all of it back: it also stops, also after a reload
  await p.click('.at-page [data-at="all"]'); await until(p, 'all taken back', () => !alive().some(i => NtsAutoTag.own(i).length)); assert.deepEqual(await tags(p), NONE); assert.equal(await p.isChecked('.at-page [data-at="on"]'), false); assert.match(await p.innerText('.at-page'), /Kapalı/); await shot(p, 'at-5-' + tag);
  await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => S.loaded); await stub(p); assert.deepEqual(await tags(p), NONE, 'saved'); await round(p); assert.equal(await asks(p), 0);
  // on again: what you took back is not asked about again
  await p.evaluate(() => openSettings('autotag')); await p.waitForSelector('.at-page [data-at="on"]', { state: 'attached' }); await p.waitForTimeout(350); await p.click('.at-page .switch'); await until(p, 'on', () => !S.settings.noAutoTag); await round(p); assert.equal(await asks(p), 0); assert.deepEqual(await tags(p), NONE);
  // a topic taken off by hand in the record's window stays off
  await p.evaluate(async () => { document.querySelector('#menu').close(); await upsert([{ ...byId('w2'), atag: undefined }]); }); await p.waitForTimeout(700); await p.evaluate(() => openItem('w2')); await p.waitForFunction(() => { const d = document.querySelector('#sheet'), y = d.open && d.getBoundingClientRect().top; const same = window._y === y && y !== false && !d.getAnimations({ subtree: true }).some(x => x.playState === 'running'); window._y = y; return same; }, null, { polling: 250 }); await p.hover('#sheet .d-tg'); await p.click('#sheet [data-untag="iş"]'); // the × shows when you point at the topic
    await until(p, 'off by hand', () => !byId('w2').tags.length); await p.evaluate(() => { byId('w2').updatedAt = 1; }); await round(p); assert.equal(await asks(p), 0);
});

if (part('durur')) await each(async (p, tag, mobile) => {
  const still = async (why, on, off) => { await p.evaluate(on); await round(p); assert.equal(await asks(p), 0, why); assert.deepEqual(await tags(p), NONE, why); await p.evaluate(off); };
  await still('new records go first', () => { byId('w1').pending = true; }, () => { byId('w1').pending = false; });
  await still('another AI job is running', () => { S.aiBusy = true; }, () => { S.aiBusy = false; });
  await still('the bridge is off', () => { S.bridgeOk = false; }, () => { S.bridgeOk = true; });
  await still('no meter, no spending', () => { window.was = meter; meter = null; }, () => { meter = was; });
  await still('half of the day\'s tokens are for new records', () => { meter = { today: 5e5, cap: 1e6 }; }, () => { meter = { today: 1000, cap: 1e6 }; if (!AutoTag.full) throw Error('not said'); AutoTag.till = 0; });
  await still('another device', () => { BridgeLink._l = BridgeLink.local; BridgeLink.local = () => false; }, () => { BridgeLink.local = BridgeLink._l; });
  await still('the day is full', () => { window.per = S.items; S.items = [...S.items, ...Array.from({ length: 300 }, (_, k) => ({ id: 'z' + k, type: 'note', text: 'x', ts: 1, tags: [], atag: { t: [], at: Date.now() } }))]; }, () => { S.items = per; });
  await still('fewer than three topics', () => { window.per = S.items; S.items = S.items.map(i => i.id === 's1' ? { ...i, tags: [] , atag: { t: [], at: 0 } } : i); }, () => { S.items = per; });
  // working on the board: nothing moves under your hands; a round that began before waits with its answer
  await p.evaluate(() => { AutoTag.seen = Date.now(); setView('board'); }); await p.waitForTimeout(500); await round(p); assert.equal(await asks(p), 0, 'on the board'); await p.evaluate(() => setView('list')); await p.waitForTimeout(300);
  await p.evaluate(() => { window.gate = new Promise(r => { window.answer = r; }); window.going = round(); }); await until(p, 'asked', () => asked.length === 1); await p.evaluate(() => { setView('board'); AutoTag.seen = Date.now() + 6e4; answer(); }); await p.waitForTimeout(1500); assert.deepEqual(await tags(p), NONE, 'the answer waits');
  // meanwhile you wrote a topic yourself and deleted another one: yours wins
  await p.evaluate(async () => { await upsert([{ ...byId('u1'), tags: ['benim'] }, { ...byId('u2'), deleted: true }]); setView('list'); await going; window.gate = null; AutoTag.seen = 0; }); assert.deepEqual(await tags(p), { ...DONE, u1: 'benim', u2: '' }); assert.equal(await p.evaluate(() => S.aiBusy), false);
  // errors: said to nobody, tried later, nothing half done; a record left out of the answer is not marked
  await p.evaluate(async () => { const t = Date.now() - 864e5; await upsert(['e1', 'e2'].map(id => ({ id, type: 'note', text: 'Elektrik kesintisi ' + id, ts: t, tags: [], pending: false }))); for (const k of ['e1', 'e2']) byId(k).updatedAt = t; window.broken = 'limit'; window.skip = 'e2'; });
  await round(p); assert.deepEqual(await p.evaluate(() => [asked.length, AutoTag.till > Date.now() + 25 * 6e4, S.aiBusy, byId('e1').atag]), [2, true, false, undefined]); await round(p); assert.equal(await asks(p), 2, 'waits');
  await p.evaluate(() => { AutoTag.till = 0; window.broken = ''; }); await round(p); assert.deepEqual(await p.evaluate(() => [asked.length, !!byId('e1').atag, byId('e2').atag]), [3, true, undefined]); await round(p); assert.equal(await asks(p), 3);
  // the phone: numbers and taking back, no switch
  await p.evaluate(() => { BridgeLink.local = () => false; openSettings('autotag'); }); await p.waitForSelector('#menu[open] .at-page .set-line'); await p.waitForTimeout(350); assert.equal(await p.locator('.at-page .switch').count(), 0); assert.match(await p.innerText('.at-page'), /Bilgisayarda Nts açıkken sürer[\s\S]*bilgisayardaki Nts'de buradan kapat/); await fits(p, mobile, 'phone page'); await shot(p, 'at-6-' + tag);
});
await b.close(); assert.deepEqual(errs, [], 'console errors'); console.log('autotag: ok');
