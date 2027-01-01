// 192b: which records are asked about, what is sent, that no new topic gets in, and that taking back leaves your own topics. Run: node tools/test/autotag.test.mjs
import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const A = createRequire(import.meta.url)('../../autotag.js'), T = Date.parse('2027-01-01T18:00:00'), D = 864e5; let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; }, eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const note = (id, text, x = {}) => ({ id, type: 'note', text, ts: T - D, updatedAt: T - D, tags: [], pending: false, ...x }), file = (id, fileName, x = {}) => note(id, '', { type: 'file', fileName, ...x }), pic = (id, x = {}) => file(id, 'IMG_2031.jpg', { mime: 'image/jpeg', ...x });

// ---- who is asked about ----
ok(A.bare(note('a', 'Fatura'))); ok(A.bare({ ...note('a', 'Fatura'), tags: undefined }), 'an old record without the field');
for (const x of [{ tags: ['ev'] }, { deleted: true }, { priv: true }, { pending: true }, { parent: 'p' }, { sample: true }, { sticky: 'text' }, { type: 'draw' }, { type: 'vault' }, { type: 'boards' }]) ok(!A.bare(note('a', 'Fatura', x)), JSON.stringify(x));
ok(A.bare(note('a', 'Fatura', { sticky: 'note' })));
const st = (i, s, m) => eq(A.state(i, T), s, m || JSON.stringify(i));
st(note('a', 'Elektrik faturası'), 'go'); st(note('a', 'فاتورة الكهرباء'), 'go'); st(note('a', '👍 12'), 'mute'); st(note('a', 'Fatura', { updatedAt: T - 60e3 }), 'wait', 'you just wrote it'); st(note('a', 'Fatura', { atag: { t: [], at: T - 90 * D } }), 'asked');
st({ ...note('a', ''), type: 'link', url: 'https://x.com/a/1' }, 'go');
st(pic('p'), 'wait', 'nobody has read the picture yet'); st(pic('p', { ocr: '', vtags: [] }), 'mute'); st(pic('p', { ocr: '', vtags: ['kedi', 'bahçe'] }), 'go'); st(pic('p', { ocr: 'Fatura No 12' }), 'go');
for (const f of ['PTT-20261201-WA0003.opus', 'VID_2026.mp4', 'WhatsApp Image 2026-12-01 at 10.11.12.jpeg', 'Ekran görüntüsü 2026.pdf', 'dosya (1).zip', 'a8f3c9de12.bin']) st(file('f', f, { title: f, ocr: '', vtags: [] }), 'mute', f);
for (const f of ['Kira sözleşmesi.docx', 'fatura-ekim-2026.pdf', 'فاتورة.pdf']) st(file('f', f), 'go', f);

// ---- what is sent ----
const v = A.view(pic('p', { title: 'Bahçe', ocr: 'x'.repeat(900), vtags: ['kedi'], image: 'AAAA', priv: undefined, summary: 'özet' }));
ok(!('image' in v) && !('ocr' in v), 'never the picture'); ok(v.content.startsWith('kedi\n') && v.content.length <= 600, 'what was seen in it, short'); eq(v.archive, true); eq(A.view(note('a', 'y'.repeat(2000))).text.length, 500);
ok(A.view(pic('p', { ocr: 'bir' })).content !== A.view(pic('q', { ocr: 'iki' })).content, 'two pictures with one name are not the same file for the bridge');

// ---- only topics you have ----
const have = A.topics([note('1', '', { tags: ['iş', 'ev'] }), note('2', '', { tags: ['iş'] }), note('3', '', { tags: ['Sağlık'] }), note('4', '', { tags: ['gizlikonu'], priv: true }), note('5', '', { tags: ['silinmiş'], deleted: true })]);
eq([...have.values()], ['iş', 'ev', 'Sağlık'], 'most used first; hidden and deleted records give no topics');
eq(A.pick(['#IŞ', 'finans'], have), ['iş'], 'a new topic is dropped'); eq(A.pick(['saglik'], have), ['Sağlık']); eq(A.pick(['iş', 'İş', 'ev', 'sağlık'], have), ['iş', 'ev'], 'two at most, each once'); eq(A.pick(['seyahat'], have), []); eq(A.pick(undefined, have), []); eq(A.pick([null, 3], have), []);

// ---- the plan: order, counts, the day ----
const items = [note('new', 'Kira', { ts: T - D }), note('old', 'Aidat', { ts: T - 400 * D }), note('chat', 'Aile sohbeti', { ts: T - 2 * D, archive: true }), note('no', 'Şiir', { atag: { t: [], at: T - D } }), pic('mute', { ocr: '', vtags: [] }), pic('wait'),
  note('did', 'Mutfak', { tags: ['ev'], atag: { t: ['ev'], at: T - 3600e3 } }), note('mine', 'Rapor', { tags: ['iş'] }), note('took', 'Rapor 2', { tags: ['iş'], atag: { t: ['ev'], at: T - 2 * D } }), note('hid', 'Gizli', { into: 'm' })];
const p = A.plan(items, T, i => !!i.into); eq(p.go.map(i => i.id), ['new', 'old', 'chat'], 'newest first, old chats last'); eq([p.bare, p.wait, p.none, p.mute, p.today, p.done], [6, 1, 1, 1, 1, 1]); eq(p.by, [['ev', 1]], 'a topic you removed by hand no longer counts'); eq(p.last.map(i => i.id), ['did']);
eq(A.plan([note('a', 'x', { tags: ['ev'], atag: { t: [], at: 0, off: 1 } })], T).today, 0);

// ---- taking back ----
const did = note('d', 'Mutfak', { tags: ['ev', 'para', 'benim'], atag: { t: ['ev', 'para'], at: T } });
eq(A.own(did), ['ev', 'para']); let s = A.strip(did, ['ev']); eq([s.tags, s.atag], [['para', 'benim'], { t: ['para'], at: T }]); s = A.strip(s, ['para']); eq([s.tags, s.atag], [['benim'], { t: [], at: T, off: 1 }], 'your own topic stays'); eq(did.tags.length, 3, 'the record itself is not touched');
s = A.strip(note('e', 'Mutfak', { tags: ['ev'], atag: { t: ['ev'], at: T - D } }), ['ev']); eq(A.state(s, T), 'asked', 'taken back: never asked again');
eq(A.state(A.hand(note('h', 'Mutfak')), T), 'asked', 'you emptied it by hand: it stays empty'); eq(A.hand(did), did);
eq(A.rename(did, new Map([['ev', 'yuva'], ['para', '']])).atag.t, ['yuva'], 'topics merged later can still be taken back'); eq(A.rename(note('x', 'y'), new Map()).atag, undefined); eq(A.rename(did, new Map([['ev', 'benim']])).atag.t, ['para'], 'merged into a topic you put yourself: that one is yours');
eq(A.own(note('b', 'x', { tags: ['ev'], atag: 'bozuk' })), [], 'a broken backup breaks nothing'); eq(A.own(note('b', 'x', { tags: ['ev'], atag: { t: 'ev' } })), []);
ok(A.cost(Array.from({ length: 300 }, (_, k) => note('n' + k, 'Elektrik faturası '.repeat(20)))) < 150e3, 'a full day stays small'); eq(A.cost([]), 0);
console.log(`autotag: ${n} ok`);
