// 173–176 in a real browser: a new person's first 30 seconds, the one box, the bottom tabs, and that an existing user's screen stays the same.
// Run: node tools/test/easy.e2e.mjs [ilk|kutu|eski|ayar|wa] [d|m]   (needs a server, see all.mjs; SHOTS=dir saves pictures). No real server is called.
import assert from 'node:assert/strict';
import { launch } from './pw.mjs';
assert.match(process.argv[2] || '', /^(ilk|kutu|eski|ayar|wa|)$/, 'unknown part'); assert.match(process.argv[3] || '', /^[dm]?$/); // a typo must not pass as "nothing failed"
const URL_ = process.env.NTS_URL || 'http://127.0.0.1:8790/', SHOTS = process.env.SHOTS, errs = [], part = k => !process.argv[2] || process.argv[2] === k, skip = m => process.argv[3] && process.argv[3] !== (m ? 'm' : 'd');
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36', b = await launch();
async function open(mobile, theme, ls = {}) {
  const c = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: UA } : { viewport: { width: 1366, height: 768 } });
  await c.route(u => !/^(127\.0\.0\.1|localhost)$/.test(u.hostname) || u.port === '8787', r => r.abort()); await c.routeWebSocket(/realtime/, () => { });
  await c.addInitScript(o => { if (!sessionStorage.t) { sessionStorage.t = 1; for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); } }, { 'hn-theme': theme, ...ls });
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(URL_, { waitUntil: 'load' }); await p.waitForFunction(() => S.loaded); await p.waitForTimeout(500); return [p, c];
}
const shot = (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` }), vis = (p, s) => p.locator(s).first().isVisible(), wide = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const small = p => p.evaluate(() => [...document.querySelectorAll('.dock button, .tabs button, .hello button')].filter(x => x.offsetHeight && x.offsetHeight < 43).map(x => x.innerText || x.title));
const type = async (p, t) => { await p.fill('#input', t); await p.waitForTimeout(450); }, btn = p => p.evaluate(() => document.querySelector('#saveBtn').innerText.trim());
// the hit count comes a moment after typing: wait for the word instead of a fixed time (a busy computer is slower)
const says = async (p, w) => { await p.waitForFunction(w => document.querySelector('#saveBtn').innerText.trim() === w, w, { timeout: 6000 }).catch(() => { }); assert.equal(await btn(p), w); };
// waits until it is true (up to 9 s): a fixed pause is too short on a busy computer
const until = async (p, what, fn, arg) => { try { await p.waitForFunction(fn, arg, { timeout: 9000 }); } catch { assert.fail(what); } await p.waitForTimeout(150); };
const tabsAre = (p, want) => until(p, 'tabs: ' + want, w => [...document.querySelectorAll(innerWidth < 900 ? '#tabs button' : '#viewSwitch button')].map(x => x.innerText.trim()).join() === w, want.join()), shown = (p, s) => p.locator(s).first().waitFor({ state: 'visible', timeout: 9000 }), gone = (p, s) => p.locator(s).first().waitFor({ state: 'hidden', timeout: 9000 });
const configs = [[false, 'light'], [false, 'dark'], [true, 'light'], [true, 'dark']].filter(([m]) => !skip(m));

if (part('ilk')) await Promise.all(configs.map(async ([mobile, theme]) => {
  const tag = (mobile ? 'm-' : 'd-') + theme, [p, c] = await open(mobile, theme);
  assert.ok(await vis(p, '.hello h1')); assert.equal(await p.locator('dialog[open]').count(), 0, 'no window at the start'); for (const s of ['.tour', '#settingsBtn .badge', '#rail', '#filterBtn', '.hud-c', '#modes', '#tabs']) assert.ok(!(await vis(p, s)), s + ' is hidden at the start');
  assert.equal(await wide(p), 0); if (mobile) assert.deepEqual(await small(p), []); await shot(p, 'ea-1-' + tag);
  await p.click('[data-easy="wa"]'); await shown(p, '.steps'); await shot(p, 'ea-wa-' + tag); await p.click('[data-easy="back"]'); await shown(p, '#tryit');
  // one tap: written, saved, organized, "Şimdi sor"
  await p.click('[data-try^="yarın"]'); await p.waitForSelector('#askit', { timeout: 9000 }); await until(p, 'topic', () => alive()[0].tags.length); await p.waitForTimeout(400);
  const it = await p.evaluate(() => { const i = alive()[0]; return { n: alive().length, due: !!i.todo?.due, tags: i.tags, ask: document.querySelector('#askit').innerText.trim(), row: document.querySelectorAll('#list .item').length, perm: Notification.permission }; });
  assert.deepEqual({ ...it, perm: 0 }, { n: 1, due: true, tags: ['sağlık'], ask: 'Şimdi sor: dişçi ne zaman?', row: 1, perm: 0 }); assert.ok(!(await vis(p, '.hello'))); await shot(p, 'ea-2-' + tag);
  const o = await p.evaluate(() => { const a = document.querySelector('#toast').getBoundingClientRect(), k = document.querySelector('#askit').getBoundingClientRect(); return document.querySelector('#toast').hidden || a.bottom <= k.top || a.top >= k.bottom; }); assert.ok(o, 'the toast does not cover the question'); assert.ok(!(await vis(p, '.l-jump')));
  await p.click('#askit'); await p.waitForSelector('#answer .big'); assert.equal(await p.innerText('#answer .big'), 'Yarın 10:00'); assert.ok(await vis(p, '#answer .item')); assert.ok(!/Claude/.test(await p.innerText('#answer')), 'no AI name when there is no AI');
  await tabsAre(p, ['Akış', 'Sor', 'Pano', 'Görevler']); assert.equal(await wide(p), 0); await shot(p, 'ea-3-' + tag);
  // every tab opens
  const nav = mobile ? '#tabs' : '#viewSwitch'; await p.click('#answer [data-close]'); await p.click(`${nav} [data-view="askv"]`); await shown(p, '#askv h3'); await until(p, 'placeholder', () => /Kayıtlarına sor/.test(document.querySelector('#input').placeholder)); await p.waitForTimeout(300); await shot(p, 'ea-4-' + tag);
  await p.click('#askv [data-say]'); await p.waitForSelector('#answer .big'); await p.click('#answer [data-close]');
  await p.click(`${nav} [data-view="board"]`); await until(p, 'one card on the board', () => document.querySelectorAll('.bcard').length === 1); await p.waitForTimeout(400); await shot(p, 'ea-5-' + tag);
  await p.click(`${nav} [data-view="todo"]`); await shown(p, '#todo'); await p.click(`${nav} [data-view="list"]`); await shown(p, '#list .item'); await p.waitForTimeout(300);
  // the box and the tabs don't cover each other, and the tabs leave while typing
  if (mobile) { const g = await p.evaluate(() => [document.querySelector('#composer').getBoundingClientRect().bottom, document.querySelector('#tabs').getBoundingClientRect().top]); assert.ok(g[0] <= g[1], g.join()); await p.focus('#input'); await gone(p, '#tabs'); await p.evaluate(() => document.activeElement.blur()); await shown(p, '#tabs'); }
  // a first photo opens Galeri, 20 records open the filters and Takvim; all stays after a reload
  await p.evaluate(async () => { const c = new OffscreenCanvas(60, 40); c.getContext('2d').fillRect(0, 0, 60, 40); await addFromInput({ files: [new File([await c.convertToBlob()], 'a.png', { type: 'image/png' })] }); }); await tabsAre(p, ['Akış', 'Sor', 'Pano', 'Galeri', 'Görevler']);
  await p.evaluate(async () => { for (let k = 0; k < 20; k++) await addFromInput({ text: 'Deneme notu ' + k }); }); await tabsAre(p, ['Akış', 'Sor', 'Pano', 'Galeri', 'Görevler', 'Takvim']); await shown(p, mobile ? '#filterBtn' : '#rail'); if (mobile) assert.ok(await p.evaluate(() => { const l = document.querySelector('#filterLbl'); return l.scrollWidth <= l.clientWidth + 1; }), 'the filter name is not cut'); assert.equal(await wide(p), 0); if (mobile) assert.deepEqual(await small(p), []); await shot(p, 'ea-6-' + tag);
  await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => S.loaded); await tabsAre(p, ['Akış', 'Sor', 'Pano', 'Galeri', 'Görevler', 'Takvim']); await p.waitForTimeout(1000); assert.ok(!(await vis(p, '.tour'))); assert.equal(await p.locator('dialog[open]').count(), 0);
  await c.close(); console.log('ok ilk', tag);
}));

if (part('kutu')) await Promise.all(configs.map(async ([mobile, theme]) => {
  const tag = (mobile ? 'm-' : 'd-') + theme, [p, c] = await open(mobile, theme, { 'hn-easy': JSON.stringify({ on: 1, auto: 1, t: Date.now() - 1000, step: 'done', open: [] }), 'hn-view': 'list' });
  await p.evaluate(async () => { for (const t of ['Yem siparişi: 40 çuval, perşembe gelir', 'Mercimek çorbası tarifi: soğanı önce kavur', 'Kitap önerisi: Küçük Prens']) await addFromInput({ text: t }); }); await p.waitForTimeout(500);
  await type(p, 'yem siparişi ne zaman gelir?'); await says(p, 'Sor'); await shot(p, 'eb-ask-' + tag); assert.equal(await wide(p), 0);
  await type(p, 'çorba'); await says(p, 'Bul'); await type(p, 'cuma 3te toplantı'); await says(p, 'Kaydet');
  // wrong guess: one tap changes it, and it is done as chosen
  await type(p, 'çorba'); await p.click('#cHint [data-force="note"]'); await says(p, 'Kaydet'); let n = await p.evaluate(() => alive().length); await p.press('#input', 'Enter'); await until(p, 'saved', n => alive().length === n, n + 1);
  // the choice holds for that text only
  await type(p, 'kitap'); await says(p, 'Bul'); await p.press('#input', 'Enter'); await until(p, 'found', () => !document.querySelector('#hits').hidden && /Küçük Prens/.test(document.querySelector('#hits').innerText)); assert.equal(await p.evaluate(() => S.mode), 'find'); await shot(p, 'eb-find-' + tag);
  await p.fill('#input', ''); await until(p, 'back to one box', () => S.mode === 'note'); assert.equal(await p.evaluate(() => alive().length), n + 1, 'searching saves nothing');
  // 215: a sentence with a #tag, in any order; the tag still narrows
  for (const [q, k] of [['bu hafta #kitap', 1], ['#yemek bugün', 2], ['bu hafta #yok', 0], ['bugün #kitap küçük', 1]]) { await p.evaluate(() => setMode('find')); await p.fill('#input', q); await until(p, `${q} → ${k}`, ([q, k]) => S.q.trim() === q && (S.loose ? 0 : S.hits?.size) === k, [q, k]); }
  await p.fill('#input', ''); await p.waitForTimeout(300);
  // Enter right after typing (before the hit count is ready) still does the right thing
  await p.fill('#input', 'yem siparişi ne zaman gelir?'); await p.press('#input', 'Enter'); await p.waitForSelector('#answer .txt'); assert.match(await p.innerText('#answer'), /perşembe gelir/); assert.equal(await p.inputValue('#input'), ''); assert.equal(await p.evaluate(() => alive().length), n + 1, 'asking saves nothing'); await shot(p, 'eb-ans-' + tag);
  await p.click('#answer .group'); await p.waitForSelector('#sheet[open]'); await p.waitForTimeout(600); await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('dialog[open]')); await p.waitForTimeout(200); // Escape during the opening is lost: the box stays covered
  if (!mobile) { await p.fill('#input', 'çay'); await p.focus('#input'); await p.waitForTimeout(400); const a = await btn(p); await p.keyboard.press('Tab'); assert.notEqual(await btn(p), a); assert.equal(await p.evaluate(() => document.activeElement.id), 'input'); await p.fill('#input', ''); await p.focus('#input'); await p.keyboard.press('Tab'); assert.notEqual(await p.evaluate(() => document.activeElement.id), 'input', 'an empty box lets Tab move on'); }
  await c.close(); console.log('ok kutu', tag);
}));

if (part('eski')) await Promise.all(configs.map(async ([mobile, theme]) => { // someone who already uses Nts: nothing changes
  const tag = (mobile ? 'm-' : 'd-') + theme, [p, c] = await open(mobile, theme, { 'hn-tour': '1', 'hn-ai': '1', 'hn-view': 'list' });
  await p.evaluate(async () => { await addFromInput({ text: 'eski kayıt' }); }); await p.waitForTimeout(400);
  assert.deepEqual(await p.evaluate(() => [Easy.on, Box.on(), document.body.classList.contains('easy'), [...document.querySelectorAll('#viewSwitch button')].map(x => x.dataset.view).join(), localStorage.getItem('hn-easy')]), [false, false, false, 'board,list,gallery,cal', null]);
  for (const s of ['#modes', '#viewSwitch', mobile ? '#filterBtn' : '#rail']) assert.ok(await vis(p, s), s); assert.ok(!(await vis(p, '#tabs'))); assert.equal(await p.getAttribute('#input', 'placeholder'), 'Not yaz…'); await shot(p, 'ec-' + tag);
  await p.focus('#input'); await p.keyboard.press('Tab'); assert.equal(await p.evaluate(() => S.mode), 'find'); await p.keyboard.press('Tab'); assert.equal(await p.evaluate(() => S.mode), 'ask');
  await c.close();
  // a known user on a new, empty browser: the plain screen goes away when the older records arrive
  const [q, d] = await open(mobile, theme); assert.equal(await q.evaluate(() => Easy.on), true); await q.evaluate(async () => { const t = Date.now() - 90 * 864e5; await upsert(Array.from({ length: 30 }, (_, k) => ({ id: 'o' + k, type: 'note', text: 'Eski ' + k, ts: t + k * 36e5, createdAt: t + k * 36e5, tags: [], pending: false }))); }); await until(q, 'the usual screen', () => !Easy.on && !document.body.classList.contains('fresh')); await shown(q, '#modes'); await d.close(); console.log('ok eski', tag);
}));

if (part('wa')) await Promise.all(configs.map(async ([mobile, theme]) => { // 181: the first thing is a WhatsApp chat
  const tag = (mobile ? 'm-' : 'd-') + theme, single = theme === 'light', [p, c] = await open(mobile, theme); await p.click('[data-easy="wa"]');
  const L = single ? ['12.03.2025 10:22 - Ben: Wifi şifresi: kumes2024', '14.08.2024 22:10 - Ben: Otel Kaş, Deniz Pansiyon', '03.05.2023 08:30 - Ben: Annemin ilacı sabah aç karnına'] : ['12.03.2025 10:22 - Ben: merhaba', '12.03.2025 10:24 - Ben: Wifi şifresi: kumes2024', '12.03.2025 10:25 - Ben: tamam']; // dark: one conversation only
  await p.setInputFiles('#waInput', { name: 'WhatsApp Sohbeti - Ben.txt', mimeType: 'text/plain', buffer: Buffer.from(L.join('\n')) }); await p.waitForSelector('#askit', { timeout: 9000 }); assert.equal((await p.innerText('#askit')).trim(), 'Şimdi sor: wifi şifresi neydi?'); assert.equal(await p.evaluate(() => alive().length), single ? 3 : 1);
  await p.click('#askit'); await p.waitForSelector('#answer .big'); assert.equal(await p.innerText('#answer .big'), 'kumes2024'); await tabsAre(p, ['Akış', 'Sor', 'Pano']); assert.equal(await p.locator('dialog[open]').count(), 0); await shot(p, 'ee-' + tag);
  await c.close(); console.log('ok wa', tag);
  // changed to the full screen while the box is still in the middle, and nothing askable in the chat → the tabs still come
  const [q, d] = await open(mobile, theme); if (single) { await q.evaluate(() => Easy.set(false)); await q.waitForTimeout(300); assert.deepEqual(await q.evaluate(() => [document.body.classList.contains('fresh'), !!document.querySelector('#tryit')]), [false, false]); assert.ok(await vis(q, '#modes')); }
  else { await q.setInputFiles('#waInput', { name: 'WhatsApp Sohbeti - Ben.txt', mimeType: 'text/plain', buffer: Buffer.from('12.03.2025 10:22 - Ben: merhaba\n12.03.2025 10:24 - Ben: tamam') }); await q.waitForFunction(() => Easy.nav(), null, { timeout: 9000 }); } await d.close();
}));

if (part('ayar')) await Promise.all(configs.map(async ([mobile, theme]) => {
  const tag = (mobile ? 'm-' : 'd-') + theme, [p, c] = await open(mobile, theme, { 'hn-tour': '1', 'hn-ai': '1', 'hn-view': 'list' }); await p.evaluate(() => openSettings()); await p.waitForTimeout(400);
  assert.ok(!(await vis(p, '#claudeBox'))); await shot(p, 'ed-1-' + tag); await p.click('.adv summary'); await p.waitForTimeout(300); assert.ok(await vis(p, '#claudeBox')); assert.match(await p.innerText('.adv'), /GitHub/); await p.locator('.adv').scrollIntoViewIfNeeded(); await p.evaluate(() => document.querySelector('.adv').scrollIntoView()); await p.waitForTimeout(200); await shot(p, 'ed-2-' + tag);
  await p.click('[data-boxon="1"]'); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => document.querySelector('details.adv').open), true, 'a redraw keeps Gelişmiş open'); assert.equal(await p.evaluate(() => Box.on() && !Easy.on), true);
  await p.click('[data-easyon="1"]'); await p.waitForTimeout(400); assert.equal(await p.evaluate(() => Easy.on), true); await p.click('[data-easyon="0"]'); await p.waitForTimeout(400); await p.click('[data-boxon="0"]'); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => document.querySelector('#menu .d-body').scrollWidth - document.querySelector('#menu .d-body').clientWidth), 0);
  await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('dialog[open]')); await p.waitForTimeout(200); assert.ok(await vis(p, '#modes')); assert.ok(await vis(p, '#viewSwitch')); assert.equal(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--tabs-h').trim()), '0px');
  await c.close(); console.log('ok ayar', tag);
}));
assert.deepEqual(errs, []); await b.close(); console.log('easy: tamam');
