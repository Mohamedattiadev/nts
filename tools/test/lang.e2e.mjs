// 205 in a real browser: the mic starts in the likeliest language and one tap corrects it, a voice note can be written out again in another
// language (and taken back), and Arabic text runs from the right everywhere. The mic, whisper and the bridge are fakes; no server is called.
// Run: node tools/test/lang.e2e.mjs [ara|not|yon] [d|m]   (needs a server, see all.mjs; SHOTS=dir saves pictures)
import assert from 'node:assert/strict';
import { launch } from './pw.mjs';
assert.match(process.argv[2] || '', /^(ara|not|yon|)$/, 'unknown part'); assert.match(process.argv[3] || '', /^[dm]?$/);
const URL_ = process.env.NTS_URL || 'http://127.0.0.1:8790/', SHOTS = process.env.SHOTS, errs = [], part = k => !process.argv[2] || process.argv[2] === k;
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36', b = await launch();
const configs = [[false, 'light'], [false, 'dark'], [true, 'light'], [true, 'dark']].filter(([m]) => !process.argv[3] || process.argv[3] === (m ? 'm' : 'd'));
async function open(mobile, theme) {
  const c = await b.newContext({ locale: 'tr-TR', ...(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: UA } : { viewport: { width: 1366, height: 768 } }) });
  await c.route(u => !/^(127\.0\.0\.1|localhost)$/.test(u.hostname) || u.port === '8787', r => r.abort()); await c.routeWebSocket(/realtime/, () => { });
  await c.addInitScript(t => {
    for (const [k, v] of Object.entries({ 'hn-tour': '1', 'hn-ai': '1', 'hn-view': 'list', 'hn-theme': t, 'hn-easy': JSON.stringify({ on: 0 }) })) if (localStorage.getItem(k) == null) localStorage.setItem(k, v);
    window.webkitSpeechRecognition = window.SpeechRecognition = class { start() { (window.heardIn ||= []).push(this.lang); window.rec = this; } stop() { setTimeout(() => this.onend?.(), 10); } abort() { this.stop(); } say(t, isFinal = true) { this.onresult?.({ results: [Object.assign([{ transcript: t }], { isFinal })] }); } };
  }, theme);
  const p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => errs.push(e.message)); await p.goto(URL_, { waitUntil: 'load' }); await p.waitForFunction(() => S.loaded); await p.waitForTimeout(400); return [p, c];
}
const shot = (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` }), wide = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const until = async (p, what, fn, arg) => { try { await p.waitForFunction(fn, arg, { timeout: 9000 }); } catch { assert.fail(what); } await p.waitForTimeout(150); };
const small = (p, s) => p.evaluate(([s, n]) => [...document.querySelectorAll(s)].filter(x => x.offsetHeight && x.offsetHeight < n).map(x => x.innerText), [s, 36]);
// a real tap at that place: the window under the message must not take it
const act = async (p, mobile) => { const r = await p.locator('#toast .t-act').boundingBox(), at = [r.x + r.width / 2, r.y + r.height / 2]; mobile ? await p.touchscreen.tap(...at) : await p.mouse.click(...at); };
const each = fn => Promise.all(configs.map(async ([mobile, theme]) => { const [p, c] = await open(mobile, theme), tag = (mobile ? 'm-' : 'd-') + theme; await fn(p, tag, mobile); await c.close(); console.log('ok', process.argv[2] || '', tag); }));

if (part('ara')) await each(async (p, tag, mobile) => {
  const chip = async () => (await p.innerText('#cHint [data-micn]')).replace(/\s+/g, ' '), langs = () => p.evaluate(() => window.heardIn);
  await p.evaluate(() => setMode('find')); await p.click('#micBtn'); await until(p, 'listening', () => window.rec);
  assert.deepEqual(await langs(), ['tr-TR']); assert.equal(await chip(), 'Otomatik · Türkçe'); assert.equal(await p.locator('#cHint button').count(), 1, 'one chip, not three'); assert.equal(await wide(p), 0);
  if (mobile) assert.deepEqual(await small(p, '#cHint button'), []); await shot(p, 'la-auto-' + tag);
  // wrong language: one tap, the misheard words go, and it listens again
  await p.evaluate(() => rec.say('vat iz dı vayfay', false)); assert.equal(await p.inputValue('#input'), 'vat iz dı vayfay');
  await p.click('#cHint [data-micn]'); await until(p, 'listens again', () => window.heardIn.length === 2); assert.deepEqual(await langs(), ['tr-TR', 'en-US']); assert.equal(await p.inputValue('#input'), ''); assert.equal(await chip(), 'English'); await shot(p, 'la-fixed-' + tag);
  await p.evaluate(() => rec.say('what is the wifi password')); assert.equal(await p.inputValue('#input'), 'what is the wifi password'); await p.evaluate(() => rec.stop()); await until(p, 'stopped', () => !Mic.on);
  // learned: the next time it starts there, also after a reload
  await p.fill('#input', ''); await p.click('#micBtn'); await until(p, 'third', () => window.heardIn.length === 3); assert.equal((await langs())[2], 'en-US'); assert.equal(await chip(), 'Otomatik · English');
  await p.evaluate(() => Mic.stop()); await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => S.loaded); assert.equal(await p.evaluate(() => Mic.guess()[0]), 'en');
  // the words already in the box say more than the last language; a tap while it switches, or stopping then, leaves nothing running
  assert.equal(await p.evaluate(() => Mic.guess('yarın toplantı var')[0]), 'tr');
  await p.evaluate(() => { setMode('find'); window.heardIn = []; Mic.start(); Mic.next(); Mic.stop(); }); await p.waitForTimeout(400); assert.deepEqual(await p.evaluate(() => [window.heardIn.length, Mic.on]), [1, false]);
});

if (part('not')) await each(async (p, tag, mobile) => {
  await p.evaluate(async () => {
    AI.health = async () => true; S.bridgeOk = true; AI.process = async () => { }; window.sent = []; window.reply = { ok: true, text: 'vat iz dı plen for tudey', lang: 'tr', auto: true };
    AI.call = async (path, body) => { if (path !== '/transcribe') throw Error(path); sent.push({ lang: body.lang, hint: body.hint }); await new Promise(r => setTimeout(r, 250)); return window.reply; };
    await Voice.save(new Blob([new Uint8Array(900)], { type: 'audio/webm' }), 4);
  });
  await until(p, 'written', () => alive()[0].tx === 1); assert.deepEqual(await p.evaluate(() => sent), [{ lang: 'auto', hint: 'tr' }], 'whisper is asked to find the language');
  const id = await p.evaluate(() => alive()[0].id), row = () => p.innerText('#sheet .d-vl'), text = () => p.evaluate(id => byId(id).text, id);
  await p.evaluate(id => openItem(id), id); await p.waitForSelector('#sheet .d-vl'); await p.waitForTimeout(500); assert.match(await row(), /Yazının dili: Türkçe\s+English\s+العربية/); assert.equal(await wide(p), 0); if (mobile) assert.deepEqual(await small(p, '.d-vl button'), []);
  await p.locator('.d-vl').scrollIntoViewIfNeeded(); await shot(p, 'lb-row-' + tag);
  await p.evaluate(() => { window.reply = { ok: true, text: 'What is the plan for today', lang: 'en' }; }); await p.click('.d-vl [data-vlang="en"]'); await until(p, 'says it works', () => /Yeniden yazılıyor/.test(document.querySelector('.d-vl')?.innerText));
  await until(p, 'rewritten', () => /English/.test(document.querySelector('.d-vl span')?.innerText)); assert.equal(await text(), 'What is the plan for today'); assert.match(await p.innerText('#sheet [data-ed]'), /What is the plan/); assert.equal((await p.evaluate(() => sent.at(-1))).lang, 'en'); await shot(p, 'lb-done-' + tag);
  await act(p, mobile); await until(p, 'taken back', id => byId(id).txLang === 'tr', id); assert.equal(await text(), 'vat iz dı plen for tudey');
  // a text changed by hand is not overwritten without asking
  await p.evaluate(async id => { await upsert([{ ...byId(id), text: 'Elle düzelttim' }]); openItem(id); }, id); await p.waitForTimeout(300); const n = await p.evaluate(() => sent.length);
  await p.click('.d-vl [data-vlang="en"]'); await until(p, 'asks first', () => /elle değiştirmişsin/.test(document.querySelector('#toast').innerText)); assert.equal(await text(), 'Elle düzelttim'); assert.equal(await p.evaluate(() => sent.length), n);
  await act(p, mobile); await until(p, 'done after asking', id => byId(id).text === 'What is the plan for today', id);
  assert.ok(await p.evaluate(() => document.querySelector('#sheet').open), 'the window stayed open');
  // typed in the window while whisper works: not lost
  await p.evaluate(() => { window.reply = { ok: true, text: 'Bugünün planı ne', lang: 'tr' }; AI.call = async () => { await new Promise(r => { window.finish = r; }); return window.reply; }; }); await p.click('.d-vl [data-vlang="tr"]'); await p.waitForFunction(() => window.finish); await p.click('#sheet .ned'); await p.keyboard.press('Control+End'); await p.keyboard.type(' ve sonrası'); await p.evaluate(() => finish());
  await until(p, 'finished', () => !/Yeniden yazılıyor/.test(document.querySelector('.d-vl')?.innerText)); assert.match(await text(), /ve sonrası/); await p.evaluate(async id => { AI.call = async () => window.reply; await upsert([{ ...byId(id), text: 'What is the plan for today', txH: fnv('What is the plan for today'), txLang: 'en' }]); openItem(id); }, id); await p.waitForTimeout(300);
  // nothing heard in that language, or the bridge can't: the text and the row stay
  await p.evaluate(() => { window.reply = { ok: true, text: '', lang: 'ar' }; }); await p.waitForTimeout(300); await p.click('.d-vl [data-vlang="ar"]'); await until(p, 'says so', () => /yazı aynı kaldı/.test(document.querySelector('#toast').innerText)); assert.equal(await text(), 'What is the plan for today');
  await p.evaluate(() => { window.reply = { ok: false, error: 'no-whisper' }; }); await p.click('.d-vl [data-vlang="ar"]'); await until(p, 'says no whisper', () => /whisper yok/.test(document.querySelector('#toast').innerText)); assert.equal(await p.evaluate(id => byId(id).tx, id), 1); assert.ok(await p.locator('.d-vl').isVisible());
});

// every visible text that starts with Arabic must run from the right (its own direction, or plaintext)
const wrong = p => p.evaluate(() => {
  const out = []; for (const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); w.nextNode();) {
    const t = w.currentNode.data.trim(), e = w.currentNode.parentElement; if (!/^[\u0600-\u06ff]{2}/.test(t) || !e.checkVisibility?.() || e.closest('button,[lang],script,style,textarea')) continue;
    const s = getComputedStyle(e); if (s.direction !== 'rtl' && s.unicodeBidi !== 'plaintext') out.push(`${e.tagName}.${e.className} ← ${e.parentElement.tagName}.${e.parentElement.className}: ${t.slice(0, 30)}`);
  } return [...new Set(out)];
});
if (part('yon')) await each(async (p, tag) => {
  await p.evaluate(async () => {
    const t = now(), mk = (id, o) => ({ id, type: 'note', ts: t, createdAt: t, tags: [], pending: false, ...o });
    await upsert([mk('a1', { text: '# قائمة المشتريات\nحليب و خبز للبيت\n- تفاح أحمر\n- جبن أبيض\n> لا تنسى الموعد\n\n| اسم | سعر |\n|---|---|\n| خبز | 20 |\n\nBu satır Türkçe.' }), mk('a2', { text: 'موعد الطبيب يوم الأحد', todo: { text: 'موعد الطبيب يوم الأحد', done: false, user: true } }),
      mk('a3', { type: 'link', url: 'https://example.com/a', title: 'وصفة الحساء', meta: { title: 'وصفة الحساء', description: 'طريقة سهلة لعمل الحساء في البيت' }, summary: 'طريقة عمل الحساء في البيت', highlights: [{ id: 'h', text: 'يضاف الملح في النهاية' }] })]);
    S.answerTest = true; render();
  });
  await p.waitForTimeout(400); const seen = {}; const look = async n => { await p.waitForTimeout(350); const w = await wrong(p); if (w.length) seen[n] = w; };
  await look('liste'); await shot(p, 'lc-list-' + tag); for (const v of ['todo', 'board']) { await p.evaluate(v => setView(v), v); await look(v); } await p.evaluate(() => setView('list'));
  for (const id of ['a1', 'a2', 'a3']) { await p.evaluate(id => openItem(id), id); await p.waitForTimeout(350); await look('kayıt ' + id); if (id !== 'a2') await shot(p, `lc-${id}-` + tag); await p.keyboard.press('Escape'); await p.waitForTimeout(400); }
  // the editor too: in the Arabic note the Turkish line starts at the left, the Arabic one at the right
  await p.evaluate(() => openItem('a1')); await p.waitForTimeout(400); const ends = await p.evaluate(() => { const n = document.querySelector('#sheet .ned'), o = n.getBoundingClientRect(); return ['Bu satır', 'حليب'].map(t => { const e = [...n.querySelectorAll('p')].find(x => x.textContent.includes(t)), r = document.createRange(); r.selectNodeContents(e); const q = r.getBoundingClientRect(); return q.left - o.left < o.right - q.right ? 'left' : 'right'; }); }); assert.deepEqual(ends, ['left', 'right']); assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#sheet .ned td')].map(x => getComputedStyle(x).direction + getComputedStyle(x).unicodeBidi)), ['rtlisolate', 'rtlisolate'], 'a number in an Arabic table stays in its column'); await shot(p, 'lc-ned-' + tag); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  // "Bağlantılı" in the window: each linked item has its own place (two things shared the class .rel-chip once, and all of them sat on one spot)
  await p.keyboard.press('Escape'); await p.waitForTimeout(400); const rel = await p.evaluate(async () => { const t = Date.now(); await upsert([{ ...byId('a1'), links: ['a2', 'a3'], lk: { a2: t, a3: t } }]); openItem('a1'); await new Promise(r => setTimeout(r, 500)); const s = document.querySelector('#sheet').getBoundingClientRect(); return [...document.querySelectorAll('#sheet .rel-chips .rel-chip')].map(b => { const r = b.getBoundingClientRect(); return [getComputedStyle(b).position, Math.round(r.x) + ',' + Math.round(r.y), r.left >= s.left && r.right <= s.right]; }); });
  assert.equal(rel.length, 2, JSON.stringify(rel)); assert.ok(rel.every(x => x[0] === 'static' && x[2]) && rel[0][1] !== rel[1][1], JSON.stringify(rel)); await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('dialog[open]')); await p.waitForTimeout(600);
  // the markdown itself: each block its own direction, the Turkish line stays from the left, list marks on the right
  const md = await p.evaluate(() => { const d = document.createElement('div'); d.className = 'doc md'; d.innerHTML = Docs.md(byId('a1').text); document.body.append(d); const g = s => getComputedStyle(d.querySelector(s)), r = { h: g('h2').direction, ul: g('ul').direction, pad: [g('ul').paddingRight, g('ul').paddingLeft], q: [g('blockquote').direction, g('blockquote').borderRightWidth], tb: g('table').direction, tr: g('p:last-of-type').direction }; d.remove(); return r; });
  assert.deepEqual([md.h, md.ul, md.q[0], md.tb, md.tr], ['rtl', 'rtl', 'rtl', 'rtl', 'ltr']); assert.ok(parseFloat(md.pad[0]) > 5 && md.pad[1] === '0px', md.pad.join()); assert.equal(md.q[1], '3px');
  // a box without its own direction takes it from what is typed
  await p.evaluate(() => setView('todo')); await p.waitForTimeout(300); const inp = p.locator('.t-add input').first(); await inp.click(); await inp.fill('اتصل بالبنك'); assert.equal(await inp.evaluate(e => getComputedStyle(e).direction), 'rtl'); await inp.fill('bankayı ara'); assert.equal(await inp.evaluate(e => getComputedStyle(e).direction), 'ltr');
  assert.deepEqual(seen, {}, 'Arabic text from the left: ' + JSON.stringify(seen, null, 1));
});
await b.close(); assert.deepEqual(errs, [], 'console errors'); console.log('lang: ok');
