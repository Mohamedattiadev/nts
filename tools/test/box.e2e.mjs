// The box is one row: recording (time, İptal), listening (language) and the chips stand beside the buttons; text that doesn't fit there gets
// the whole width above them, until the box is empty again. Run: node tools/test/box.e2e.mjs [satir|uzun] [d|m]   (needs a server, see all.mjs)
import assert from 'node:assert/strict';
import { launch } from './pw.mjs';
assert.match(process.argv[2] || '', /^(satir|uzun|)$/, 'unknown part'); assert.match(process.argv[3] || '', /^[dm]?$/);
const URL_ = process.env.NTS_URL || 'http://127.0.0.1:8790/', SHOTS = process.env.SHOTS, errs = [], part = k => !process.argv[2] || process.argv[2] === k;
const b = await launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const configs = [[false, 'light'], [false, 'dark'], [true, 'light'], [true, 'dark']].filter(([m]) => !process.argv[3] || process.argv[3] === (m ? 'm' : 'd'));
async function open(mobile, theme, box = 0) {
  const c = await b.newContext({ locale: 'tr-TR', permissions: ['microphone'], ...(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 768 } }) });
  await c.route(u => !/^(127\.0\.0\.1|localhost)$/.test(u.hostname) || u.port === '8787', r => r.abort()); await c.routeWebSocket(/realtime/, () => { });
  await c.addInitScript(([t, box]) => {
    for (const [k, v] of Object.entries({ 'hn-tour': '1', 'hn-ai': '1', 'hn-view': 'list', 'hn-theme': t, 'hn-easy': JSON.stringify({ on: 0 }), 'hn-box': box ? '1' : '0' })) if (localStorage.getItem(k) == null) localStorage.setItem(k, v);
    window.webkitSpeechRecognition = window.SpeechRecognition = class { start() { window.rec = this; } stop() { setTimeout(() => this.onend?.(), 10); } abort() { this.stop(); } say(t) { this.onresult?.({ results: [Object.assign([{ transcript: t }], { isFinal: false })] }); } };
  }, [theme, box]);
  const p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => errs.push(e.message)); await p.goto(URL_, { waitUntil: 'load' }); await p.waitForFunction(() => S.loaded); await p.waitForTimeout(400); return [p, c];
}
const shot = (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` });
const until = async (p, what, fn, arg) => { try { await p.waitForFunction(fn, arg, { timeout: 9000 }); } catch { assert.fail(what); } await p.waitForTimeout(150); };
// measured when the chips have slid in (0.18 s, 3 px): on a busy computer that is later than a fixed pause
const box = p => p.evaluate(async () => { await Promise.all(document.querySelector('#cHint').getAnimations().map(a => a.finished.catch(() => { }))); const r = s => { const e = document.querySelector(s), q = e?.getBoundingClientRect(); return q?.height ? { l: q.left, r: q.right, t: q.top, b: q.bottom, w: q.width, h: q.height, y: q.top + q.height / 2 } : null; };
  const c = r('#composer'); return { c, text: r('#input'), plus: r('.composer label'), mode: r('.m-b'), act: r('#micBtn') || r('#saveBtn'), hint: [...document.querySelectorAll('#cHint button, #cHint b, #cHint .mic-live')].map(e => e.getBoundingClientRect()).filter(q => q.width).map(q => ({ l: q.left, r: q.right, y: q.top + q.height / 2 })), tall: document.querySelector('#composer').classList.contains('tall'), wide: document.documentElement.scrollWidth - innerWidth, vh: innerHeight }; });
// +, mode, chips and the mic/send button: one line, in this order, nothing over another or outside the box
const oneRow = (x, what) => { const all = [x.plus, x.mode, ...x.hint.slice().sort((a, b) => a.l - b.l), x.act].filter(Boolean); for (const e of all) { assert.ok(Math.abs(e.y - x.plus.y) < 3, `${what}: not on the row (${Math.round(e.y)} / ${Math.round(x.plus.y)})`); assert.ok(e.l >= x.c.l && e.r <= x.c.r, what + ': outside the box'); }
  const last = Math.max(...x.hint.map(h => h.r), x.mode?.r || 0); assert.ok(last <= x.act.l + 1, what + ': runs under the button'); assert.equal(x.wide, 0, what + ': sideways'); };
const each = fn => Promise.all(configs.map(async ([mobile, theme]) => { const tag = (mobile ? 'm-' : 'd-') + theme; await fn(tag, mobile, theme); console.log('ok', process.argv[2] || '', tag); }));

if (part('satir')) await each(async (tag, mobile, theme) => {
  const [p, c] = await open(mobile, theme); assert.equal(await p.locator('#empty button').count(), 2, 'the empty screen: one button, one link'); await shot(p, 'ba-empty-' + tag);
  const rest = await box(p); oneRow(rest, 'at rest');
  await p.click('#micBtn'); await until(p, 'recording', () => document.querySelector('#vTime')?.textContent === '0:01'); let x = await box(p); await shot(p, 'ba-rec-' + tag);
  oneRow(x, 'recording'); assert.equal(x.hint.length, 3, 'the dot, the time, İptal'); assert.equal(x.c.h, rest.c.h, 'the box does not grow'); assert.equal(x.act.l, rest.act.l, 'the mic stays under the finger');
  await p.click('[data-vx]'); await until(p, 'thrown away', () => !document.querySelector('#composer.recording') && document.querySelector('#cHint').hidden); assert.equal(await p.evaluate(() => alive().length), 0); x = await box(p); assert.equal(x.text.w, rest.text.w, 'the text field is back');
  await p.click('#micBtn'); await until(p, 'recording again', () => document.querySelector('#vTime')?.textContent === '0:01'); await p.click('#micBtn'); await until(p, 'the second tap saves', () => alive().length === 1 && alive()[0].voice >= 1);
  await p.evaluate(async () => { for (const t of ['Yem siparişi perşembe', 'Yem siparişi 40 çuval']) await addFromInput({ text: t, files: [] }); render(); });
  await p.fill('#input', 'yem siparişi ne zaman?'); await until(p, 'chip', () => document.querySelector('#cHint [data-mode="ask"]')); oneRow(await box(p), 'a question'); await shot(p, 'ba-chip-' + tag);
  await p.evaluate(() => { document.querySelector('#cHint').dataset.k = ''; S.hits = new Map([[1, 1], [2, 1], [3, 1]]); updateSend(); }); x = await box(p); assert.equal(x.hint.length, 2); oneRow(x, 'two chips'); await shot(p, 'ba-two-' + tag);
  await p.fill('#input', ''); await p.evaluate(() => setMode('find')); await p.click('#micBtn'); await until(p, 'listening', () => window.rec && document.querySelector('[data-micn]')); x = await box(p); oneRow(x, 'listening'); assert.equal(x.c.h, rest.c.h); assert.equal(await p.getAttribute('#input', 'placeholder'), 'Dinliyorum…');
  await p.evaluate(() => window.rec.say('geçen hafta konuştuğumuz yem siparişi')); await until(p, 'heard', () => document.querySelector('#input').value.length > 20); oneRow(await box(p), 'heard'); await shot(p, 'ba-heard-' + tag); await c.close();
  const [q, d] = await open(mobile, theme, 1); await q.fill('#input', 'Yarın'); await until(q, 'one box', () => document.querySelectorAll('#cHint [data-force]').length === 2); oneRow(await box(q), 'one box'); await shot(q, 'ba-one-' + tag);
  await q.fill('#input', 'Yarın sabah kümesteki sensörlerin pillerini değiştir, sonra fotoğraflarını müşteriye gönder'); await q.waitForTimeout(400); oneRow(await box(q), 'one box, longer'); await shot(q, 'ba-one2-' + tag); await d.close();
});

if (part('uzun')) await each(async (tag, mobile, theme) => {
  const [p, c] = await open(mobile, theme), rest = await box(p), LINE = 'Bugün müşteriyle uzun bir görüşme yaptık, önce kümesteki nem sorununu konuştuk. ', LONG = LINE.repeat(20) + '\n\n- teklif hazırla\n- fotoğrafları gönder\n\nhttps://ornek.com/' + 'a'.repeat(160) + '\nson satır';
  await p.fill('#input', 'Yem al'); await p.waitForTimeout(300); let x = await box(p); assert.ok(!x.tall); assert.equal(x.c.h, rest.c.h, 'short text: one row');
  await p.fill('#input', LINE.trim()); await p.waitForTimeout(300); x = await box(p); assert.ok(x.tall); assert.ok(x.text.w > x.c.w * .9, 'the text has the whole width'); assert.ok(x.text.b <= x.plus.t + 1, 'above the buttons'); oneRow(x, 'longer'); await shot(p, 'bu-mid-' + tag);
  await p.evaluate(() => toast('Deneme bildirimi', 2500)); await until(p, 'message', () => document.querySelector('#toast').getBoundingClientRect().height > 20); assert.ok(await p.evaluate(() => document.querySelector('#toast').getBoundingClientRect().bottom <= document.querySelector('#composer').getBoundingClientRect().top), 'a message does not cover the text');
  await p.fill('#input', LONG); await p.waitForTimeout(300); x = await box(p); oneRow(x, 'long'); assert.ok(x.text.h <= x.vh * .4 + 1, 'at most 40 % of the screen'); assert.ok(x.c.t > 60); assert.ok(await p.evaluate(() => { const t = document.querySelector('#input'); return t.scrollHeight > t.clientHeight && t.scrollWidth <= t.clientWidth; }), 'scrolls down, never sideways'); await shot(p, 'bu-long-' + tag);
  // writing in the middle: the text stays where the eye is
  const mid = await p.evaluate(() => { const t = document.querySelector('#input'); t.focus(); t.setSelectionRange(500, 500); t.scrollTop = 60; return t.scrollTop; }); await p.keyboard.type(' ekleme', { delay: 30 }); await p.waitForTimeout(200);
  const now = await p.evaluate(() => { const t = document.querySelector('#input'); return [t.scrollTop, t.value.slice(500, 507), t.selectionStart]; }); assert.deepEqual(now.slice(1), [' ekleme', 507]); assert.ok(Math.abs(now[0] - mid) < 45, `jumped ${mid} → ${now[0]}`);
  // the phone's keyboard (or a small window) leaves little height: the whole box is still on the screen
  const size = p.viewportSize(); await p.setViewportSize({ width: size.width, height: 400 }); await p.waitForTimeout(400); x = await box(p); assert.ok(x.c.t >= 0 && x.c.b <= 400, `off the screen: ${x.c.t} ${x.c.b}`); oneRow(x, 'small screen'); await shot(p, 'bu-small-' + tag); await p.setViewportSize(size); await p.waitForTimeout(300);
  await p.fill('#input', 'Yem'); await p.waitForTimeout(200); assert.ok((await box(p)).tall, 'does not jump back while writing'); await p.fill('#input', ''); await p.waitForTimeout(200); x = await box(p); assert.ok(!x.tall); assert.equal(x.c.h, rest.c.h, 'empty: one row again');
  const AR = 'اجتماع الفريق غدا صباحا في المكتب مع المدير والموظفين الجدد، لا تنس إحضار التقرير الشهري والصور'; await p.fill('#input', AR); await p.waitForTimeout(300); x = await box(p); assert.ok(x.tall); oneRow(x, 'arabic'); await shot(p, 'bu-ar-' + tag);
  await p.fill('#input', LONG); await p.waitForTimeout(200); await p.click('#saveBtn'); await until(p, 'saved', () => alive().length === 1); const got = await p.evaluate(() => { const i = alive()[0]; return [i.title, i.text, i.body, i.note].filter(Boolean).join('\n'); }); assert.ok(got.includes('son satır') && got.includes('- teklif hazırla'), 'nothing of the text is lost');
  x = await box(p); assert.ok(!x.tall); assert.equal(x.c.h, rest.c.h, 'after saving: one row'); assert.equal(x.wide, 0); await shot(p, 'bu-saved-' + tag); await c.close();
});
await b.close(); assert.deepEqual(errs, []); console.log('box: tamam');
