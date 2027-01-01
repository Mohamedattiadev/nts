// 205: the language of a text, and the language the mic should start with. Run: node tools/test/lang.test.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const L = createRequire(import.meta.url)('../../lang.js'); let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const of = (want, list) => list.forEach(t => eq(L.of(t), want, `${t} → ${want || 'not sure'}`));
of('tr', ['Yarın 10 da dişçi randevusu', 'yarin toplanti var', 'wifi şifresi neydi', 'süt ve ekmek al', 'IŞIKLAR AÇIK KALDI', 'bu hafta ne kaydettim', 'Ahmet aradı, akşam gelecek', 'poultrycare demosu için sunum hazırla', 'yem siparisi ne zaman gelir', 'The Crown dizisi çok güzelmiş, bu hafta bakalım']);
of('en', ['what is the wifi password', 'Buy milk and eggs tomorrow', 'Meeting with the supplier about feed prices', 'how to fix a broken pipe', 'I was thinking about moving', 'THE QUICK START GUIDE']);
of('ar', ['موعد الطبيب يوم الأحد', 'ما هي كلمة السر؟', 'اشتري حليب و خبز', 'كلمة سر الواي فاي wifi هي 1234']);
of('', ['', '   ', '12:30', 'https://youtu.be/the-and-of', 'kumes2024', 'Ahmet', 'Netflix', '#iş', '👍👍', 'a@b.com']); // not sure is an answer too
const first = c => L.pick(c)[0];
eq(L.pick({}).length, 3); eq(first({}), 'tr'); eq(first({ nav: ['en-US', 'tr'] }), 'en'); eq(first({ nav: ['de-DE'] }), 'tr'); eq(first({ nav: ['ar-EG'] }), 'ar');
eq(first({ nav: ['tr-TR'], last: 'en-US' }), 'en', 'the last one wins over the browser'); eq(first({ last: 'en', text: 'yarın toplantı var' }), 'tr', 'the words in the box win over the last one');
eq(first({ last: 'tr', keys: ['ش', 'ب', 'ك', 'ج'] }), 'ar', 'Arabic keyboard switched on'); eq(first({ nav: ['en-US'], keys: ['a', 'f', 'ş', 'ğ'], recent: ['yarın toplantı var'] }), 'tr');
const NOW = 1e12, notes = ['what is the plan for today', 'Buy milk and eggs', 'call the bank']; eq(first({ last: 'tr', lastAt: NOW - 1000, recent: notes, now: NOW }), 'tr', 'used a moment ago'); eq(first({ last: 'tr', lastAt: NOW - 30 * 864e5, recent: notes, now: NOW }), 'en', 'used a month ago, writes English since');
eq(L.pick({ last: 'ar', nav: ['en'] }), ['ar', 'en', 'tr'], 'the second tap is the second guess'); eq(L.code('fr-FR'), ''); eq(L.BCP.ar, 'ar-SA');
console.log(`lang: ${n} ok`);
