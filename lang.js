'use strict';
// 205: which language is this, and which one will the person speak next? tr · en · ar, no AI, no network (tests: tools/test/lang.test.mjs).
// of(text)   → 'tr' | 'en' | 'ar' | '' ('' = not sure, never a guess)
// pick(ctx)  → the three languages, likeliest first. ctx: { text, last, lastAt, recent: [texts], keys: [letters on the keyboard], nav: [browser languages] }
(function (root) {
  const ALL = ['tr', 'en', 'ar'];
  const W = {
    tr: 'bir ve bu şu için icin ile ne nasıl nasil neden niye var yok mı mi mu mü ama çok cok daha gibi kadar sonra önce once bugün bugun yarın yarin dün dun nerede nerde kim hangi olan olarak değil degil benim bana beni sana senin onun bizim al git gel lazım lazim gerek saat hafta ben sen biz siz hem veya yani evet hayır hayir tamam neydi nedir kaç kac şey sey',
    en: 'the and of to is are was were what how why when where who which this that these those for with from have has had not you your my me we our they their it its be been will would can could should do does did about at on in or an as by if but so just need buy call get there tomorrow today yesterday please',
  };
  const SET = Object.fromEntries(Object.entries(W).map(([k, v]) => [k, new Set(v.split(' '))]));
  const TR_END = /(l[ae]r[ıiuü]?|[ıiuü]yor(um|sun|uz|lar)?|[dt][ıiuü]m|[ae]c[ae][kğ]\S*|m[ae]k|d[ae]n|n[ıiuü]n)$/;
  function of(text) {
    const t = String(text || '').slice(0, 2000).replace(/https?:\/\/\S+|\S+@\S+|[#@]\S+/g, ' '), ar = (t.match(/[\u0620-\u064a\u0671-\u06d3]/g) || []).length, la = (t.match(/[a-zçğıöşü]/gi) || []).length;
    if (ar > la) return ar >= 2 ? 'ar' : '';
    const low = t.toLocaleLowerCase(/[ğşİı]/i.test(t) ? 'tr' : 'en'), ws = low.match(/[a-zçğıöşüâîû']+/g) || []; if (!ws.length) return '';
    let tr = Math.min(6, (low.match(/[ğşı]/g) || []).length * 2) + Math.min(2, (low.match(/[çöü]/g) || []).length), en = 0;
    for (const w of ws) { if (SET.tr.has(w)) tr += 1.5; else if (w.length > 5 && TR_END.test(w)) tr += 1; if (SET.en.has(w)) en += 1.5; else if (/^[a-z]+(ing|tion|ment|ness|ly|'s)$/.test(w) && w.length > 5) en += 1; if (/[wxq]/.test(w)) en += .5; }
    const a = Math.max(tr, en), b = Math.min(tr, en); return a >= 1.5 && a >= b * 1.5 ? (tr > en ? 'tr' : 'en') : '';
  }
  const code = l => { const k = String(l || '').slice(0, 2).toLowerCase(); return ALL.includes(k) ? k : ''; };
  function pick({ text = '', last = '', lastAt = 0, recent = [], keys = [], nav = [], now = Date.now() } = {}) {
    const s = { tr: .03, en: .02, ar: .01 }, add = (l, n) => { l = code(l); if (l) s[l] += n; }, k = keys.join('');
    add(of(text), 10); // what stands in the box right now
    add(last, !lastAt || now - lastAt < 3 * 864e5 ? 3 : 1.5); // the one used (or corrected to) last, weaker after three days
    const r = { tr: 0, en: 0, ar: 0 }; for (const t of recent) { const l = of(t); if (l) r[l]++; } const n = r.tr + r.en + r.ar; if (n) for (const l of ALL) s[l] += 2 * r[l] / n;
    if (/[\u0620-\u064a]/.test(k)) s.ar += 4; else if (/[ğş]/i.test(k)) s.tr += 1; // an Arabic layout is switched on for writing Arabic; a Latin one says little
    nav.map(code).filter(Boolean).slice(0, 2).forEach((l, i) => add(l, i ? .3 : 1));
    return [...ALL].sort((a, b) => s[b] - s[a]);
  }
  const api = { of, pick, code, ALL, NAME: { tr: 'Türkçe', en: 'English', ar: 'العربية' }, BCP: { tr: 'tr-TR', en: 'en-US', ar: 'ar-SA' } };
  root.NtsLang = api; if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  // ---------- in the page ----------
  // every text box takes the direction of what is typed (Arabic from the right), also the ones drawn later
  document.addEventListener('focusin', e => { const t = e.target; if ((t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && /^(text|search)$/.test(t.type))) && !t.hasAttribute('dir')) t.dir = 'auto'; });
  // the letters of the current keyboard layout (Chromium on a computer only; elsewhere nothing, and the other signs decide)
  api.keys = []; const look = () => navigator.keyboard?.getLayoutMap?.().then(m => { api.keys = ['KeyA', 'KeyF', 'Semicolon', 'BracketLeft'].map(k => m.get(k) || ''); }, () => { });
  look(); addEventListener('focus', look);
})(typeof globalThis !== 'undefined' ? globalThis : self);
