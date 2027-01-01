// 173 + 175: what the one box understands, the topics and answers that need no AI. Run: node tools/test/guess.test.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const G = createRequire(import.meta.url)('../../guess.js'); let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const W = (want, list, ctx) => list.forEach(t => eq(G.what(t, ctx), want, `${t} → ${want}`));
W('', ['', '  ']);
W('ask', ['yem siparişi ne zaman gelir?', 'wifi şifresi neydi', 'dişçi ne zaman', 'kira ne kadardı?', 'fatura ödendi mi', 'kaç sensör var', '?dün ne yazdım', 'what did I save', 'Annemin ilacı nedir', 'متى الموعد؟']);
W('note', ["yarın 10'da dişçi", 'Wifi şifresi: kumes2024', 'https://youtu.be/ekmek', 'https://ornek.com/ne-zaman?x=1', 'süt al\nekmek al', '- süt al', 'Annem aradı, akşam uğrayacağım', 'the man who came yesterday was nice', 'cuma 3te toplantı', 'çorba']);
W('note', ["yarın 10'da dişçi", 'Annemin yeni telefon numarası lazım'], { n: 4 });
W('find', ['çorba', 'yem siparişi'], { n: 2 });
eq(G.topics("yarın 10'da dişçi"), ['sağlık']); eq(G.topics('Wifi şifresi: kumes2024'), ['ev']); eq(G.topics('https://youtu.be/abc'), ['video']); eq(G.topics('Bugün hava güzel'), []); eq(G.topics('masif ahşap'), []);
eq(G.pair('Wifi şifresi: kumes2024'), ['Wifi şifresi', 'kumes2024']); eq(G.pair('https://a.com'), null); eq(G.pair('saat 10:30 toplantı'), null);
eq(G.question({ type: 'note', text: 'dişçi', due: '2027-01-02T10:00' }), 'dişçi ne zaman?'); eq(G.question({ type: 'note', text: 'Wifi şifresi: kumes2024' }), 'wifi şifresi neydi?'); eq(G.question({ type: 'link', title: 'x' }), 'kaydettiğim link neydi?');
const docs = [{ id: 'l', type: 'link', title: 'Evde ekmek yapımı' }, { id: 'd', type: 'note', title: 'dişçi', text: 'dişçi', due: 'x', dueText: 'Yarın 10:00' }, { id: 'w', type: 'note', title: 'Wifi şifresi: kumes2024', text: 'Wifi şifresi: kumes2024' },
  { id: 'c', type: 'note', title: 'Toplantı notları', text: 'Toplantı notları\nBütçe onaylandı.\nSunum cuma günü.' }, { id: 'k', type: 'note', title: '12 Mart · 3 mesaj', text: 'Kapıcı numarası: 0555\nKira: 14.500 TL' }];
const A = (q, id, text) => eq(G.pick(q, docs), id && { id, text }, q);
A('dişçi ne zaman?', 'd', 'Yarın 10:00'); A('wifi şifresi neydi?', 'w', 'kumes2024'); A('kaydettiğim link neydi?', 'l', 'Evde ekmek yapımı'); A('kira ne kadardı?', 'k', '14.500 TL'); A('sunum hangi gün?', 'c', 'Sunum cuma günü.'); A('pasaportum nerede?', null);
// the question the app offers must always find its own record
for (const x of [docs[0], docs[1], docs[2], { id: 'n', type: 'note', title: 'Annem aradı akşam uğrayacağım', text: 'Annem aradı akşam uğrayacağım' }]) eq(G.pick(G.question(x), [x, ...docs.filter(d => d !== x)])?.id, x.id, G.question(x));
for (const x of docs.slice(0, 3)) eq(G.what(G.question(x)), 'ask');
console.log(`guess: ${n} ok`);
