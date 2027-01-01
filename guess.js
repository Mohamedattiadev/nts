'use strict';
// 173 + 175: small rules that work with no AI and no network (tests: tools/test/guess.test.mjs).
// what(text, ctx)   → 'note' | 'ask' | 'find' | '' : what the one box should do with this text. ctx.n = records that already hold these words
// topics(text)      → up to 2 topic words for a new record, used only until the AI organizes it
// question(item)    → the question a first-time user can ask about the record just made
// pick(q, docs)     → the record that answers, { id, text } or null. docs: [{ id, title, text, due, dueText, ts }] newest first
(function (root) {
  const W = root.NtsWhen || (typeof require === 'function' ? require('./when.js') : null), Q = root.NtsQuery || (typeof require === 'function' ? require('./query.js') : null);
  const fold = s => Q.fold(s), low = s => s.toLocaleLowerCase('tr');
  const LINK = /(https?:\/\/|www\.)\S+/i;
  // question forms query.js doesn't take as a question by themselves ("wifi şifresi neydi", "dişçi ne zaman")
  const ASK = /(^|\s)(ne zaman(di)?|ne kadar(di)?|neydi|nedir|neymis|kimdi|kimdir|neredeydi|nerdeydi|nerededir|hangisiydi|kacti|kac(inci)?|ne yazmistim|ne demistim)(\s|$)/;
  function what(text, ctx = {}) {
    const t = String(text || '').trim(); if (!t) return '';
    if (/^\?/.test(t)) return 'ask';
    if (LINK.test(t) || t.includes('\n') || t.length > 160) return 'note';
    if (/[?؟]$/.test(t) || Q.intent(t) === 'ask' || ASK.test(fold(t).replace(/[.,;!]+$/, ''))) return 'ask';
    if (/^\s*([-*•]|\d+[.)])\s/.test(t) || /[:;=]/.test(t) || W.remindOf(t)) return 'note';
    return ctx.n > 0 && t.split(/\s+/).length <= 2 ? 'find' : 'note';
  }

  const TOPIC = [['sağlık', /(^| )(disci|dis hekim|doktor|ilac|ilac\S*|randevu|hastane|eczane|tahlil|asi)/], ['ev', /(^| )(wifi|wi-fi|sifre|fatura|elektrik|dogalgaz|kira|aidat|tamir|modem)/], ['alışveriş', /(^| )(sut|ekmek|yumurta|market|pazar|alinacak|siparis|kargo)/],
    ['yemek', /(^| )(tarif|corba|kahve|yemek|borek|pilav|firin)/], ['iş', /(^| )(toplanti|sunum|musteri|rapor|teklif|proje|mail)/], ['kitap', /(^| )(kitap|roman|yazar)/], ['seyahat', /(^| )(otel|tatil|ucak|bilet|pansiyon|vize|pasaport)/], ['video', /youtu\.?be|vimeo|(^| )(video|film|dizi)/]];
  const topics = text => { const f = ' ' + fold(text); return TOPIC.filter(([, re]) => re.test(f)).slice(0, 2).map(x => x[0]); };

  // "Wifi şifresi: kumes2024" → ["Wifi şifresi", "kumes2024"]; a link or a clock is not a label
  const pair = t => { const m = /^([^:\n]{2,40}):\s+?(\S[^\n]*)$|^([^:\n\d]{2,40}):(?!\/\/)(\S[^\n]*)$/.exec(String(t || '').split('\n')[0].trim()); return m ? [(m[1] || m[3]).trim(), (m[2] || m[4]).trim()] : null; };
  function question(i) {
    const name = (i.title || i.text || '').split('\n')[0].trim(), p = pair(name);
    if (i.due) return `${low(short(name))} ne zaman?`;
    if (p) return `${low(p[0])} neydi?`;
    if (i.type === 'link') return 'kaydettiğim link neydi?';
    if (i.type === 'file') return 'son kaydettiğim dosya neydi?';
    return `${low(short(name))} için ne yazmıştım?`;
  }
  const short = t => { const w = t.replace(/[.,;!?…]+$/, '').split(/\s+/); return w.slice(0, 3).join(' '); };

  const NOISE = new Set('neydi nedir neymis zaman zamandi kadar kadardi kimdi kimdir neredeydi hangisiydi kacti yazmistim demistim kaydettigim kaydettim kayit kaydim yazdim not notum son sonuncu ilk gecen olan icin link dosya gun gunu saat tarih'.split(' '));
  const same = (a, b) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b.slice(0, Math.max(4, Math.min(b.length - 1, 5)))) || b.startsWith(a.slice(0, Math.max(4, Math.min(a.length - 1, 5))))));
  function pick(q, docs) {
    const cw = [...new Set(Q.content(q))].filter(w => !NOISE.has(w)), f = fold(q); let best = null;
    if (!cw.length) { // "son kaydettiğim link neydi?": the newest of that kind
      if (!/(^|\s)(son|kaydet\S*|yaz\S*)(\s|$)/.test(f)) return null;
      const k = /(^|\s)link/.test(f) ? 'link' : /(^|\s)(dosya|foto|resim)/.test(f) ? 'file' : null, d = docs.find(x => !k || x.type === k); return d ? { id: d.id, text: d.title } : null;
    }
    docs.forEach((d, r) => {
      const ws = fold(`${d.title || ''} ${d.text || ''} ${(d.tags || []).join(' ')}`).split(/[^\p{L}\p{N}]+/u).filter(Boolean), hit = cw.filter(c => ws.some(w => same(w, c))).length;
      if (hit < Math.max(1, Math.ceil(cw.length * .6))) return; const sc = hit / cw.length - r / (docs.length * 20) + (/(^|\s)ne zaman/.test(f) && d.due ? .2 : 0); if (!best || sc > best.sc) best = { d, sc };
    });
    if (!best) return null; const d = best.d, when = /(^|\s)(ne zaman|kacta|saat kac)/.test(f), line = String(d.text || '').split('\n').find(l => { const p = pair(l); return p && cw.some(c => fold(p[0]).split(/\s+/).some(w => same(w, c))); });
    if (d.dueText && (when || !line)) return { id: d.id, text: d.dueText };
    if (line) return { id: d.id, text: pair(line)[1] };
    const src = [{ id: d.id, texts: [d.text, d.title] }]; return { id: d.id, text: (Q.answer(q, src) || Q.answer(cw.join(' '), src))?.text || d.title };
  }
  const api = { what, topics, question, pick, pair };
  root.NtsGuess = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
