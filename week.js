'use strict';
// 191: the weekly summary card. Same look and place as the morning brief (.morn), once a week: from Sunday 18:00 until Tuesday, the first
// time the app is open. Counts come from weekBrief() in db.js; nothing is sent to an AI. Uses app.js globals when called.
const Week = {
  on: () => !S.settings?.noWeek,
  async tick() {
    if (!this.on() || document.hidden || !S.loaded || (Lock.conf && !Crypt.key)) return; const w = weekSpan(now()); if (!w.auto) return;
    if (document.querySelector('dialog[open], .tour, #morn, #lock:not([hidden])')) return; // the morning brief or an open window first
    if ((await DB.get('kv', 'week')) === w.key) return; await DB.put('kv', w.key, 'week');
    const b = weekBrief(S.items, now()); if (b && b.n + b.openN >= 3) this.open(b); // an almost empty week says nothing
  },
  range(b) {
    const a = new Date(b.from), z = new Date(b.to - 1), f = (d, o) => d.toLocaleDateString('tr-TR', o), one = a.getMonth() === z.getMonth();
    return `${f(a, one ? { day: 'numeric' } : { day: 'numeric', month: 'long' })}–${f(z, { day: 'numeric', month: 'long' })}`;
  },
  open(b = weekBrief(S.items, now())) {
    Morning.close(true);
    const el = document.createElement('section'); el.id = 'morn'; el.className = 'morn week'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Haftalık özet');
    const row = (id, t, sub, cls = '') => `<li><button class="m-it ${cls}" data-mopen="${esc(id)}"><span dir="auto">${esc(t)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</button></li>`;
    const span = b || weekSpan(now()), head = `<header><span><b>${span.past ? 'Geçen haftan' : 'Bu haftan'}</b><small>${this.range(span)}</small></span><button class="m-x" aria-label="Kapat">${ic('x', 'sm')}</button></header>`;
    const diff = b ? b.n - b.before : 0, today = dayKey(now());
    el.innerHTML = !b ? head + '<p class="m-empty">Bu hafta kayıt yok, açık görev de yok.</p>' : `${head}
      <div class="m-sec"><h5>Kaydettiklerin <span>${b.n ? `${b.n} kayıt${b.before && diff ? ` · ${b.past ? 'önceki' : 'geçen'} haftadan ${Math.abs(diff)} ${diff > 0 ? 'fazla' : 'az'}` : ''}` : 'yok'}</span></h5>
        ${b.kindTxt.includes(',') ? `<p class="w-k">${esc(b.kindTxt)}</p>` : ''}
        ${b.tags.length ? `<div class="w-tags">${b.tags.map(([t, n]) => `<button data-wtag="${esc(t)}">#${esc(t)} <small>${n}</small></button>`).join('')}</div>` : ''}
        ${b.top.length ? `<ul>${b.top.map(i => row(i.id, i.title, 'önemli')).join('')}</ul>` : ''}</div>
      <div class="m-sec"><h5>Açık kalan görevler <span>${b.openN || 'yok'}${b.done ? ` · ${b.done} bitti` : ''}</span></h5>
        ${b.openN ? `<ul>${b.open.slice(0, 4).map(t => row(t.id, t.text, t.due ? dueInfo(t.due)?.label : 'tarihsiz', t.due && t.due.slice(0, 10) < today ? 'late' : '')).join('')}</ul>` : ''}</div>
      <footer>${b.openN ? `<button class="btn secondary" data-wgo="todo">${ic('todo', 'sm')}Görevler</button>` : ''}${b.n ? '<button class="btn secondary" data-wgo="all">Haftanın kayıtları</button>' : ''}</footer>`;
    document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('in'));
    el.addEventListener('click', e => {
      if (e.target.closest('.m-x')) return Morning.close();
      const o = e.target.closest('[data-mopen]'), g = e.target.closest('[data-wtag]'), w = e.target.closest('[data-wgo]')?.dataset.wgo; if (!o && !g && !w) return; Morning.close();
      if (o) return openItem(o.dataset.mopen);
      if (w === 'todo') return setView('todo');
      setMode('find'); const inp = $('#input'); const wk = b.past ? 'geçen hafta' : 'bu hafta'; inp.value = g ? `tarih:"${wk}" #${g.dataset.wtag}` : wk; /* a plain sentence and a #topic don't mix in the search language, the field form does */ inp.dispatchEvent(new Event('input', { bubbles: true }));
    });
    Morning.esc = e => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) Morning.close(); }; addEventListener('keydown', Morning.esc);
  },
  init() { setTimeout(() => this.tick(), 9000); setInterval(() => this.tick(), 60e3); },
};
