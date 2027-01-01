// 187 / 188 / 191 in a real browser: the Durum row, the weekly card, and the phone's daily check with a notification. No real server is called.
// Run: python3 -m http.server 8790 --bind 127.0.0.1 &  then  node tools/test/status.e2e.mjs [durum|bildirim|hafta] [d|m]   (no word = all three, on desktop and phone; SHOTS=dir saves pictures)
import assert from 'node:assert/strict';
import { launch } from './pw.mjs';
assert.match(process.argv[2] || '', /^(durum|bildirim|hafta|)$/, 'unknown part'); assert.match(process.argv[3] || '', /^[dm]?$/); // a typo must not pass as "nothing failed"
const URL_ = process.env.NTS_URL || 'http://127.0.0.1:8790/', SHOTS = process.env.SHOTS, D = 864e5, errs = [], part = k => !process.argv[2] || process.argv[2] === k, skip = tag => process.argv[3] && process.argv[3] !== tag[0];
let b = await launch(); let net = { cloud: 200, son: { last: { at: Date.now() - 2 * 3600e3, n: 40 } } };
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36';
async function open(mobile, theme, at) {
  const c = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: UA } : { viewport: { width: 1366, height: 768 } });
  await c.route(/supabase\.co/, r => net.cloud ? r.fulfill({ status: net.cloud, json: r.request().url().includes('nts_items') ? [] : {} }) : r.abort('namenotresolved'));
  await c.route(/api\.github\.com/, r => r.request().url().includes('son.json') ? r.fulfill(net.son ? { json: net.son } : { status: 404, json: {} }) : r.fulfill({ status: 404, json: {} }));
  await c.routeWebSocket(/realtime/, () => { }); await c.route(/:8787\//, r => r.abort()); await c.route(/fonts\.g/, r => r.abort());
  await c.addInitScript(t => { for (const [k, v] of Object.entries({ 'hn-tour': '1', 'hn-ai': '1', 'hn-view': 'list', 'hn-theme': t })) localStorage.setItem(k, v); }, theme);
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); if (at) await p.clock.install({ time: at });
  await p.goto(URL_, { waitUntil: 'load' }); await p.waitForFunction(() => S.loaded); return [p, c];
}
const signIn = p => p.evaluate(async () => { const id = '00000000-0000-0000-0000-0000000000aa'; await Cloud.keep({ access_token: 'x', refresh_token: 'y', expires_in: 36e6, user: { id, email: 't@example.com' } }); await DB.put('kv', id, 'sb-uid'); await Cloud.run(); });
const link = { id: 'ghlink', type: 'ghlink', token: 'TOKEN', login: 't', repos: ['t/nts-files-1'], ts: Date.now() - 90 * D, createdAt: Date.now() - 90 * D, tags: [] };
const settle = p => p.evaluate(async () => { await Cloud.run(); do await new Promise(r => setTimeout(r, 60)); while (Cloud.busy); });
const shot = (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` });
const box = p => p.evaluate(() => { const e = document.querySelector('#stBox'); return { lv: e.dataset.lv, sum: e.querySelector('summary').innerText.trim(), li: Object.fromEntries([...e.querySelectorAll('li')].map(l => [l.querySelector('b').innerText.split(/\s/)[0], l.dataset.lv])), wide: document.documentElement.scrollWidth - innerWidth, small: [...e.querySelectorAll('button, summary')].filter(x => x.offsetHeight && x.offsetHeight < (innerWidth < 700 ? 44 : 28)).length }; });
if (part('durum')) for (const [mobile, theme] of [[false, 'light'], [false, 'dark'], [true, 'light'], [true, 'dark']]) {
  const tag = (mobile ? 'm-' : 'd-') + theme; if (skip(tag)) continue; net = { cloud: 200, son: { last: { at: Date.now() - 2 * 3600e3, n: 40 } } };
  const [p, c] = await open(mobile, theme);
  // not signed in: said plainly, no red dot on the main screen
  await p.evaluate(() => Status.show()); await p.waitForTimeout(350); let x = await box(p);
  assert.equal(x.lv, 'warn'); assert.match(x.sum, /^Bulut: giriş yok/); await shot(p, 'st-signedout-' + tag); await p.keyboard.press('Escape'); await p.waitForTimeout(700);
  // everything fine
  await signIn(p); await p.evaluate(async l => { await upsert([l]); await Backup.save({ day: dayKey(now()), at: now() - 36e5, n: 40 }); S.bridgeOk = true; AI.health = async () => true; AI.setOk = () => { }; }, link); await settle(p); // setOk: the real try made while the page opened can answer "closed" seconds later on a busy computer
  await p.evaluate(() => Status.show()); await p.waitForTimeout(700); x = await box(p); assert.equal(x.lv, 'ok', JSON.stringify(x)); assert.match(x.sum, /^Her şey yolunda/); assert.equal(x.wide, 0); assert.equal(x.small, 0); await shot(p, 'st-ok-' + tag);
  // the row follows while Settings is open: backup stops, the server too
  await p.evaluate(() => Backup.save({ day: dayKey(now() - 5 * 864e5), at: now() - 5 * 864e5, n: 40 })); await p.evaluate(() => { S.bridgeOk = false; AI.dot(); }); await p.waitForSelector('#stBox[data-lv=err]', { timeout: 9000 }); await p.waitForTimeout(100); x = await box(p);
  assert.equal(x.lv, 'err'); assert.match(x.sum, /^Yedek: 5 gün önce/); assert.equal(x.li.Köprü, mobile ? 'idle' : 'warn'); assert.ok(await p.evaluate(() => document.querySelector('#settingsBtn').hasAttribute('data-bad'))); await shot(p, 'st-late-' + tag);
  net.cloud = 540; await settle(p); await p.waitForFunction(() => [...document.querySelectorAll('#stBox li')].some(l => /^Bulut/.test(l.innerText.trim()) && l.dataset.lv === 'err'), null, { timeout: 9000 }); x = await box(p); assert.equal(x.li.Bulut, 'err'); assert.match(x.sum, /\+\d/);
  await p.keyboard.press('Escape'); await p.waitForTimeout(700);
  // Nts open: told once a day, "Bak" opens the row
  await p.evaluate(() => Status.tick()); assert.match(await p.innerText('#toast'), /Son yedek 5 gün önce/); await shot(p, 'st-toast-' + tag);
  await p.click('#toast button'); await p.waitForSelector('#stBox[open]'); await p.keyboard.press('Escape'); await p.waitForTimeout(700);
  await p.evaluate(() => { toast('x', 1); return Status.tick(); }); assert.ok(!/yedek/.test(await p.innerText('#toast')));
  await c.close(); console.log('ok durum', tag);
}
// 188: the service worker's daily look, Nts closed
if (part('bildirim')) {
  await b.close(); b = await launch({ full: true });
  net = { cloud: 540, son: { last: { at: Date.now() - 6 * D, n: 40 } } };
  const [p, c] = await open(true, 'light'); await c.grantPermissions(['notifications'], { origin: new URL(URL_).origin }); await signIn(p).catch(() => { }); await p.evaluate(async l => { await DB.put('items', l); await DB.del('kv', 'sync-down'); }, link);
  const cdp = await c.newCDPSession(p), regs = []; cdp.on('ServiceWorker.workerRegistrationUpdated', e => regs.push(...e.registrations)); await cdp.send('ServiceWorker.enable'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(600);
  const id = regs.at(-1).registrationId, origin = new URL(URL_).origin, seen = () => p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(n => [n.title, n.body, n.data?.view]));
  const fire = async want => { await cdp.send('ServiceWorker.dispatchPeriodicSyncEvent', { origin, registrationId: id, tag: 'nts-health' }); for (let k = 0; k < (want ? 40 : 5) && !(want && (await seen()).length); k++) await p.waitForTimeout(250); };
  await fire(true); let l = await seen(); assert.equal(l.length, 1, 'one notification'); assert.match(l[0][0], /Sunucu cevap vermiyor/); assert.match(l[0][1], /Son yedek 6 gün önce/); assert.equal(l[0][2], 'status');
  assert.ok(await p.evaluate(() => DB.get('kv', 'sync-down')), 'the day count starts');
  await p.evaluate(async () => { for (const n of await (await navigator.serviceWorker.ready).getNotifications()) n.close(); }); await fire(); assert.equal((await seen()).length, 0, 'once a day');
  await p.evaluate(() => DB.del('kv', 'health')); net = { cloud: 200, son: { last: { at: Date.now() - D, n: 40 } } }; await fire(); assert.equal((await seen()).length, 0, 'nothing wrong, nothing said');
  await c.close(); console.log('ok telefon bildirimi');
}
// 191: the weekly card: Sunday evening, once
if (part('hafta')) for (const [mobile, theme] of [[false, 'light'], [false, 'dark'], [true, 'light'], [true, 'dark']]) {
  const tag = (mobile ? 'm-' : 'd-') + theme; if (skip(tag)) continue; const T = new Date(2026, 11, 27, 19, 0).getTime(); net = { cloud: 200, son: null };
  const [p, c] = await open(mobile, theme, T);
  await p.evaluate(async T => {
    const D = 864e5, n = (id, d, x) => ({ id, type: 'note', text: id, title: id, ts: T - d * D, createdAt: T - d * D, tags: [], ...x });
    await DB.put('kv', { last: dayKey(T) }, 'morning');
    await upsert([n('Sunum taslağı ve grafikler', 1, { tags: ['iş'], starred: true }), n('مراجعة الدرس', 2, { tags: ['okul'] }), n('Kitap: Sapiens', 3, { tags: ['kitap', 'okul'] }), n('Geçen haftaki', 9), n('Müşteri notları', 2, { tags: ['iş'] }),
      n('g1', 2, { title: undefined, todo: { text: 'Elektrik faturasını öde', due: '2026-12-26' } }), n('g2', 1, { title: undefined, todo: { text: 'Hocaya e-posta yaz' } }), n('g3', 3, { todo: { text: 'Bitti', done: true, doneAt: T - D } }), n('gizli kayıt', 1, { priv: true })]);
  }, T);
  await p.clock.runFor(70e3); await p.waitForSelector('#morn.week.in'); const tx = await p.innerText('#morn'); await p.waitForTimeout(300); await shot(p, 'week-' + tag);
  assert.match(tx, /21–27 Aralık/); assert.match(tx, /7 kayıt · geçen haftadan 6 fazla/); assert.match(tx, /#iş 2/); assert.match(tx, /Elektrik faturasını öde/); assert.match(tx, /1 bitti/); assert.ok(!/gizli/i.test(tx));
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  await p.click('[data-wtag="iş"]'); await p.clock.runFor(1500); assert.equal(await p.inputValue('#input'), 'tarih:"bu hafta" #iş'); assert.equal(await p.evaluate(() => S.hits.size), 2);
  await p.evaluate(() => clearBox()); await p.clock.runFor(130e3); assert.equal(await p.locator('#morn').count(), 0, 'once a week'); await c.close(); console.log('ok hafta', tag);
}
await b.close(); assert.deepEqual(errs, []); console.log('hepsi geçti');
