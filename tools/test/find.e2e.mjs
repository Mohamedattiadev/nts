// The search window shows the results and nothing else until "Daha fazla"; a pressed button's tip doesn't come back; "Tarihe git" stands
// beside the day's name, not on the first card. Run: node tools/test/find.e2e.mjs [ara] [d|m]   (needs a server, see all.mjs; SHOTS=dir saves pictures)
import assert from 'node:assert/strict';
import { launch } from './pw.mjs';
assert.match(process.argv[2] || '', /^(ara|)$/, 'unknown part'); assert.match(process.argv[3] || '', /^[dm]?$/);
const URL_ = process.env.NTS_URL || 'http://127.0.0.1:8790/', SHOTS = process.env.SHOTS, errs = [];
const b = await launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const configs = [[false, 'light'], [false, 'dark'], [true, 'light'], [true, 'dark']].filter(([m]) => !process.argv[3] || process.argv[3] === (m ? 'm' : 'd'));
await Promise.all(configs.map(async ([mobile, theme]) => {
  const c = await b.newContext({ locale: 'tr-TR', permissions: ['microphone'], ...(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 768 } }) }), tag = (mobile ? 'm-' : 'd-') + theme;
  await c.route(u => !/^(127\.0\.0\.1|localhost)$/.test(u.hostname) || u.port === '8787', r => r.abort()); await c.routeWebSocket(/realtime/, () => { });
  await c.addInitScript(t => { for (const [k, v] of Object.entries({ 'hn-tour': '1', 'hn-ai': '1', 'hn-view': 'list', 'hn-theme': t, 'hn-easy': JSON.stringify({ on: 0 }) })) if (localStorage.getItem(k) == null) localStorage.setItem(k, v); }, theme);
  const p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => errs.push(e.message)); await p.goto(URL_, { waitUntil: 'load' }); await p.waitForFunction(() => S.loaded); await p.waitForTimeout(400);
  const until = async (what, fn, arg) => { try { await p.waitForFunction(fn, arg, { timeout: 9000 }); } catch { assert.fail(what); } await p.waitForTimeout(250); };
  const shot = n => SHOTS && p.screenshot({ path: `${SHOTS}/fi-${n}-${tag}.png` });
  const parts = () => p.evaluate(() => [...document.querySelectorAll('#hits > *')].filter(e => e.offsetHeight > 0).map(e => e.className.split(' ')[0]));
  const ask = async q => { await p.evaluate(() => setMode('find')); await p.fill('#input', q); await until('searched ' + q, q => S.q.trim() === q && !document.querySelector('#hits').hidden && document.querySelector('.f-cnt'), q); };
  await p.evaluate(async () => { for (const t of ['Yem siparişi perşembe', 'Yem siparişi 40 çuval, parası ödendi', ...Array.from({ length: 30 }, (_, k) => `Kümes ölçümü ${k + 1}: nem normal`)]) await addFromInput({ text: t, files: [] }); render(); }); await p.waitForTimeout(400);

  const day = await p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(); return { btn: r('[data-ljump]').bottom, card: r('#list .item').top, h: r('[data-ljump]').height }; }); assert.ok(day.btn <= day.card - 2, `"Tarihe git" on the card: ${day.btn} ${day.card}`); if (mobile) assert.ok(day.h >= 44);

  await ask('yem siparişi'); assert.deepEqual(await parts(), ['f-head', 'f-grid'], 'two results: the results, nothing else'); assert.equal(await p.innerText('.f-cnt'), '2 kayıt'); await shot('few');
  const w = await p.evaluate(() => [document.querySelector('.f-tile').offsetWidth, document.querySelector('.f-grid').offsetWidth]); assert.ok(w[0] > w[1] * .44, 'few results are big');
  await p.click('[data-fmore]'); await until('more', () => document.querySelectorAll('.f-more button').length >= 4); await shot('more'); const more = await p.innerText('.f-more'); for (const t of ['Anlamca da ara', 'ile ara', 'Sayfada gör', 'Aramayı sabitle', 'Arama dili']) assert.ok(more.includes(t), t); assert.ok((await parts()).includes('f-chips'));
  if (mobile) assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#hits button')].filter(x => x.offsetHeight && x.offsetHeight < 44).map(x => x.innerText)), []);
  await p.click('.f-more [data-qhelp]'); await until('help', () => document.querySelector('.f-hlp .f-help')); await p.click('[data-fmore]'); await until('closed', () => !document.querySelector('.f-more').offsetHeight); assert.deepEqual(await parts(), ['f-head', 'f-grid'], 'all of it goes away again');
  await ask('geçen hafta yem siparişi'); assert.ok((await p.innerText('.f-head')).includes('Geçen hafta'), 'what was understood is a chip'); await shot('chip');
  await ask('kümes ölçümü'); assert.deepEqual(await parts(), ['f-head', 'f-chips', 'f-grid', 'h-foot']); await shot('many'); assert.equal(await p.innerText('.h-foot'), '30 kaydın hepsini gör'); await p.click('.h-foot [data-all]'); await until('on the page', () => document.querySelector('#hits').classList.contains('qchip'));
  await p.click('#hits [data-clear]'); await ask('zzqqxx'); assert.ok((await p.innerText('#hits')).includes('ile ara'), 'nothing found: what to try is in sight'); assert.equal(await p.innerText('.f-cnt'), 'Kayıt yok'); await shot('none');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  if (!mobile) { // the tip: seen on hover, gone with the press, and it stays away while the pointer is still there
    await p.fill('#input', ''); await p.evaluate(() => setMode('note')); await p.mouse.move(5, 400); await p.waitForTimeout(400); await p.hover('#micBtn'); await until('tip', () => !document.querySelector('.tip').hidden); await p.mouse.down(); await p.mouse.up(); await until('recording', () => /^0:0[1-9]/.test(document.querySelector('#vTime')?.textContent));
    assert.ok(await p.evaluate(() => document.querySelector('.tip').hidden), 'the old tip came back'); await shot('tip'); await p.mouse.move(600, 300); await p.hover('[data-vx]'); await p.click('[data-vx]'); await p.mouse.move(600, 300); await p.waitForTimeout(400); await p.hover('#micBtn'); await until('the tip works again', () => !document.querySelector('.tip').hidden); }
  await c.close(); console.log('ok', process.argv[2] || '', tag);
}));
await b.close(); assert.deepEqual(errs, []); console.log('find: tamam');
