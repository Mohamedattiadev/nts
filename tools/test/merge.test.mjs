// 202: which notes belong together, and that a merge neither invents nor loses anything. Run: node tools/test/merge.test.mjs
import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const M = createRequire(import.meta.url)('../../merge.js'), D = 864e5, T = Date.parse('2026-12-30T12:40:00'); let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; }, eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const note = (id, text, days = 0, x = {}) => ({ id, type: 'note', text, ts: T - days * D, tags: [], ...x });
const a = note('a', 'Mutfak tadilatı: dolaplar beyaz mat olacak, tezgâh meşe. Bütçe 80 bin TL.', 48, { tags: ['ev'], starred: true }), b = note('b', 'Mutfak bütçesi 95 bin oldu, fayans dahil. Fayans açık gri, dolaplar kulpsuz.', 10, { tags: ['ev', 'para'] }), c = note('c', "Murat Usta salı 10'da ölçüye geliyor, mutfak için. Tezgâhın altına iki çekmece daha istedik.", 0);
const rest = [note('m', 'Mutfak alışverişi: pirinç, zeytinyağı, çay', 1), note('k', 'Kitap önerisi: Küçük Prens', 2), note('y', 'Yem siparişi: 40 çuval, perşembe gelir', 3)], K = [a, b, c];

// ---- groups ----
const G = M.groups([...K, ...rest]); eq(G.length, 1); eq(G[0].ids, ['a', 'b', 'c'], 'oldest first, the shopping list stays out'); eq(G[0].title, 'Mutfak tadilatı');
eq(M.groups([a, b, c].map(i => ({ ...i, ...(i.id === 'b' ? { priv: true } : {}) }))).flatMap(g => g.ids).includes('b'), false, 'hidden records are never proposed');
for (const x of [{ into: 'z' }, { from: ['q'] }, { todo: { done: false } }, { deleted: true }, { parent: 'p' }, { conv: {} }, { sticky: true }, { voice: true }, { type: 'link' }]) ok(!M.fits({ ...a, ...x }), JSON.stringify(x));
ok(!M.fits({ ...a, text: a.text + '\n![](nts:1)' }) && !M.fits({ ...a, text: a.text + '\n| a | b |' }) && !M.fits({ ...a, text: '- [ ] ' + a.text }), 'pictures, tables and check lists are left alone');
eq(M.groups([a, { ...b, ts: a.ts + 400 * D }]), [], 'a year apart'); eq(M.groups([a, { ...a, id: 'a2' }]), [], 'the same text twice is a copy, not a topic');
eq(M.groups([note('1', 'Yarın sabah saat 10 toplantı var'), note('2', 'Yarın sabah saat 9 doktor var')]), [], 'time words are not a topic');
{ const g = M.groups([note('x', 'السفر إلى القاهرة: جواز السفر والشاحن، الفندق محجوز', 9), note('y', 'للقاهرة هدية لخالتي، الفندق قرب المطار', 2)]); eq(g.length, 1, 'Arabic'); eq(g[0].title, 'السفر إلى القاهرة'); }
{ const g = M.groups([note('x', 'Website redesign: new logo and pricing page', 9), note('y', 'Pricing page for the website needs three plans', 2)]); eq(g.length, 1, 'English'); eq(g[0].title, 'Website redesign'); }
{ const many = Array.from({ length: 12 }, (_, k) => note('n' + k, `Kümes havalandırma fanı arızası ${k} numara kablo`, k)), g = M.groups(many); ok(g.every(x => x.ids.length <= 5), 'at most five'); const ids = g.flatMap(x => x.ids); eq(ids.length, new Set(ids).size, 'a note is in one group only'); }
{ const syl = 'ka le mi to su re ba ne du ya çi gö şa pe lo zi fu te mo ri'.split(' '), word = x => syl[x % 20] + syl[(x * 7 + 3) % 20] + syl[((x / 20 | 0) * 3 + 1) % 20], big = Array.from({ length: 10000 }, (_, k) => note('z' + k, Array.from({ length: 12 }, (_, m) => word((k * 31 + m * m * 97 + (k % 13) * m) % 4000)).join(' '), k % 900));
  let t = performance.now(); big.forEach(i => M.groups([i])); const read = performance.now() - t; t = performance.now(); const g = M.groups(big), ms = performance.now() - t; ok(ms < 1200, `10k notes: ${ms | 0} ms`); console.log(`  10 bin not: sözcükler ${read | 0} ms (boş anlarda), gruplama ${ms | 0} ms, ${g.length} grup`); }

// ---- without AI: your own sentences ----
const L = M.local(K); eq(L.title, 'Mutfak tadilatı');
eq(L.lines.map(l => l.t), ['Dolaplar beyaz mat olacak, tezgâh meşe', 'Mutfak bütçesi 95 bin oldu, fayans dahil', 'Fayans açık gri, dolaplar kulpsuz', "Murat Usta salı 10'da ölçüye geliyor, mutfak için", 'Tezgâhın altına iki çekmece daha istedik']);
eq(L.lines[1].old, { id: 'a', q: 'Bütçe 80 bin TL.' }, 'the newer number is written, the older one stays beside it'); ok(L.lines.every(l => l.src.every(s => K.find(i => i.id === s.id).text.includes(s.q))), 'every line comes from a note');
eq(M.local([note('1', 'Logo mavi olsun\nYazı tipi ince', 3), note('2', 'logo mavi olsun!\nSlogan yok', 1)]).lines.map(l => [l.t, l.src.length]), [['Logo mavi olsun', 2], ['Yazı tipi ince', 1], ['Slogan yok', 1]], 'said twice, written once');
ok(!M.local([note('1', 'Servis ücreti 200 lira', 3), note('2', 'Servis saat 8 gibi geliyor', 1)]).lines.some(l => l.old), 'different things with numbers are no conflict');

// ---- with AI: nothing invented, nothing lost ----
const good = { title: 'Mutfak tadilatı', out: [], lines: [
  { t: 'Dolaplar beyaz mat, kulpsuz', src: [{ id: 'a', q: 'dolaplar beyaz mat olacak' }, { id: 'b', q: 'dolaplar kulpsuz' }] }, { t: 'Tezgâh meşe, altına iki çekmece daha', src: [{ id: 'a', q: 'tezgah meşe' }, { id: 'c', q: 'Tezgâhın altına iki çekmece daha istedik' }] },
  { t: 'Fayans açık gri', src: [{ id: 'b', q: 'Fayans açık gri' }] }, { t: "Murat Usta 5 Ocak Salı 10:00'da ölçüye geliyor", src: [{ id: 'c', q: "Murat Usta salı 10'da ölçüye geliyor" }] },
  { t: 'Bütçe 95 bin TL, fayans dahil', src: [{ id: 'b', q: 'Mutfak bütçesi 95 bin oldu, fayans dahil' }], old: { id: 'a', q: 'Bütçe 80 bin TL' } }] }, P = M.check(good, K);
eq(P.lines.map(l => l.t), good.lines.map(l => l.t), 'a good answer is taken as it is, nothing is added'); eq(P.lines[1].src[0].q, 'tezgâh meşe', 'the quote is the exact piece of the note'); eq(P.by, 'ai');
const bad = (l, m) => M.check({ ...good, lines: [l, ...good.lines.slice(1)] }, K).lines;
eq(bad({ t: 'Dolaplar 12 bin TL', src: [{ id: 'a', q: 'dolaplar beyaz mat olacak' }] })[0].t, 'Dolaplar beyaz mat olacak', 'a number nobody wrote → your own words');
eq(bad({ t: 'Harika bir mutfak projesi sizi bekliyor', src: [{ id: 'a', q: 'dolaplar beyaz mat olacak' }] })[0].t, 'Dolaplar beyaz mat olacak', 'other words → your own words');
eq(bad({ t: '**Dolaplar:** beyaz mat', src: [{ id: 'a', q: 'dolaplar beyaz mat olacak' }] })[0].t, 'Dolaplar: beyaz mat', 'no bold'); ok(!bad({ t: 'Ada tezgâhı olacak', src: [{ id: 'a', q: 'ada tezgâhı istiyoruz' }] }).some(l => /Ada/.test(l.t)), 'a quote that is in no note → the line is dropped');
ok(!bad({ t: 'x', src: [{ id: 'yok', q: 'dolaplar' }] }).some(l => l.t === 'x'), 'unknown note'); { const t = bad({ t: '', src: [] }).map(l => l.t).join('|'); ok(/beyaz mat/.test(t) && /kulpsuz/.test(t), 'what the answer left out is put back: ' + t); }
{ const u = note('u', 'Fayans için https://ornek.com/gri adresi, 42 metrekare', 1), t = M.check(good, [...K, u]).lines.map(l => l.t).join('|'); ok(/ornek\.com/.test(t) && /42/.test(t), 'a link and a number are never lost'); }
eq(M.check({ lines: [] }, K).by, 'local'); eq(M.check(null, K).by, 'local'); eq(M.check({ ...good, title: 'Hayalindeki ev' }, K).title, 'Mutfak tadilatı', 'a made-up title'); eq(M.check({ ...good, out: ['c', 'yok'] }, K).out, ['c']);

// ---- leaving one out, swapping, saving ----
eq(M.view(P, new Set(['a'])).map(l => [l.t, !!l.old]), [['Dolaplar kulpsuz', false], ['Tezgâhın altına iki çekmece daha istedik', false], ['Fayans açık gri', false], [P.lines[3].t, false], [P.lines[4].t, false]], 'without the first note: its words and the conflict are gone');
eq(M.view(P, new Set(['b'])).at(-1), { n: 4, t: 'Bütçe 80 bin TL', src: [{ id: 'a', q: 'Bütçe 80 bin TL' }], old: null }); { const v = M.view(P, new Set(), new Set([4])).at(-1); eq([v.t, v.old.id], ['Bütçe 80 bin TL', 'b'], 'swapped'); }
const text = M.textOf(M.view(P), K, T); eq(text.split('\n').at(-1), 'Bütçe 95 bin TL, fayans dahil ==(12 Kas: Bütçe 80 bin TL)=='); ok(!/\*\*|^[-•]|[\u{1F300}-\u{1FAFF}]/mu.test(text), 'plain lines');
const B = M.build(K, { id: 'new', title: P.title, text, now: T }); eq(B.note.from, ['a', 'b', 'c']); eq(B.note.tags, ['ev', 'para']); eq(B.note.starred, true); eq(B.sources.map(s => [s.id, s.into, s.text]), K.map(i => [i.id, 'new', i.text]), 'the old notes keep every letter');
eq(M.build([{ ...a, links: ['b', 'q'] }, b], { id: 'n', title: 't', text: 'x', now: 5 }).note.links, ['q']); ok(!M.fits(B.note) && !M.fits(B.sources[0]), 'neither side is proposed again');
console.log(`merge: ${n} ok`);
