'use strict';
// 187 + 188: is everything alive? The shared part (the page, the service worker and the tests use it) and the "Durum" row in Settings.
// Loaded before app.js; the page part uses its globals only when called.
const SB = { url: 'https://tsnlhzuhbteqgjvxobbx.supabase.co', key: 'sb_publishable_YCxHNSqoyvr40NvFyK2hpQ_VtkaLOwU' }; // public key (row rules protect the data)
const NtsHealth = {
  LATE: 3 * 864e5, // the backup runs once a day; three days without one is a problem
  // Does the server answer? 'up' | 'down' | 'offline'. A paused project answers 540 or has no address at all, so a failed call only
  // counts as "down" when our own site still answers (service worker only: on the page that request would come from the cache).
  async cloud(wait = 4000) {
    if (globalThis.navigator?.onLine === false) return 'offline';
    for (let k = 0; k < 2; k++) {
      try { const r = await fetch(SB.url + '/rest/v1/rpc/keepalive', { method: 'POST', headers: { apikey: SB.key, 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(20000) }); if (r.status < 500) return 'up'; } catch { }
      if (!k) await new Promise(r => setTimeout(r, wait));
    }
    try { await fetch('./manifest.webmanifest?ping=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(15000) }); return 'down'; } catch { return 'offline'; }
  },
  // The newest backup in the private repo, whichever device made it: { at, n } · null = none yet · 'auth' = login expired · undefined = could not ask
  async backup(link) {
    try {
      const r = await fetch(`https://api.github.com/repos/${link.repos[0]}/contents/son.json?ref=nts-yedek`, { cache: 'no-store', signal: AbortSignal.timeout(20000), headers: { authorization: 'Bearer ' + link.token, accept: 'application/vnd.github.raw' } });
      if (r.status === 404) return null; if (r.status === 401) return 'auth'; if (!r.ok) return undefined;
      return (await r.json()).last || null;
    } catch { return undefined; }
  },
  // cloud: 'up' | 'down' | …; downSince: ms or 0; backup: as above; linkedAt: when GitHub was connected (0 = not connected)
  problems({ cloud = 'up', downSince = 0, backup, linkedAt = 0 }, t = Date.now()) {
    const out = [], days = ms => Math.floor(ms / 864e5);
    if (cloud === 'down') { const d = downSince ? days(t - downSince) : 0; out.push({ k: 'cloud', t: d ? `Sunucu ${d} gündür cevap vermiyor` : 'Sunucu cevap vermiyor', d: 'Yazdıkların bu cihazda durur. Supabase projesi duraklamış olabilir.' }); }
    if (linkedAt && backup === 'auth') out.push({ k: 'backup', t: 'GitHub bağlantısı düşmüş', d: 'Yedek alınamıyor. Bilgisayarda Ayarlar\'dan yeniden bağla.' });
    else if (linkedAt && backup !== undefined) { const since = backup?.at || linkedAt; if (t - since >= this.LATE) out.push({ k: 'backup', t: backup ? `Son yedek ${days(t - since)} gün önce` : 'Hiç yedek alınmamış', d: 'Nts\'yi açık bırak; Ayarlar → Durum\'dan elle de alabilirsin.' }); }
    return out;
  },
};

// ---------- the page: one row in Settings that says it all, each part on its own line when opened ----------
const Status = {
  open: false,
  rows() {
    const out = [], v = Sync.view(), hm = ts => new Date(ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }), add = (k, lv, name, short, d, act = '') => out.push({ k, lv, name, short, d, act });
    const btn = (d, l) => `<button class="btn secondary sm" data-do="${d}">${l}</button>`;
    // cloud
    if (!Cloud.on() && !GH.ready()) add('cloud', 'warn', 'Bulut', 'giriş yok', 'Google ile girilmemiş: kayıtlar yalnız bu tarayıcıda.', btn('signin', 'Giriş yap'));
    else if (v.k === 'err') add('cloud', 'err', 'Bulut', 'sorun var', v.d, btn('sync', 'Yeniden dene'));
    else if (v.k === 'off') add('cloud', 'idle', 'Bulut', 'çevrimdışı', v.d);
    else add('cloud', 'ok', 'Bulut', Sync.st.at ? 'eşit ' + hm(Sync.st.at) : 'eşitleniyor', v.d);
    // backup
    const l = Repo.link(), s = Backup.st;
    if (!Backup.repo()) add('backup', 'idle', 'Yedek', 'kapalı', 'GitHub bağlanınca her gün kendiliğinden yedek alınır. Şimdilik elle indirebilirsin.', btn('export', 'Yedek indir'));
    else {
      const p = this.backupLate(), ago = s && Math.round((new Date(dayKey(now())) - new Date(s.day)) / 864e5), day = s && (ago <= 0 ? 'bugün ' + hm(s.at) : ago === 1 ? 'dün' : ago + ' gün önce');
      if (p) add('backup', 'err', 'Yedek', s ? day : 'hiç yok', Backup.err ? `Alınamadı: ${Backup.err}.` : s ? 'Her gün alınması gerekirdi.' : p.t + '.', btn('ghbackup', 'Şimdi yedekle'));
      else if (s?.few != null) add('backup', 'warn', 'Yedek', 'durdu', `Bu cihazda ${s.few}, yedekte ${s.n} kayıt var. Eksik bir cihaz dolu yedeğin üstüne yazmasın diye durdu.`, btn('move', 'Bak'));
      else add('backup', 'ok', 'Yedek', s ? day : 'ilk yedek birazdan', s ? `${s.n} kayıt GitHub\'da, son 7 gün saklanır.` : 'Birkaç dakika içinde kendiliğinden alınır.', btn('ghbackup', 'Şimdi yedekle'));
    }
    // bridge: on the phone a closed PC is normal, on the PC it means nobody organizes and nobody answers
    if (S.bridgeOk) add('bridge', 'ok', 'Köprü', aiName() + ' bağlı', S.via === 'relay' ? 'Bilgisayarındaki köprüye şifreli bağlı.' : 'Kayıtları düzenliyor, sorulara cevap veriyor.');
    else if (Easy.noAi()) add('bridge', 'idle', 'Yapay zekâ', 'bağlı değil', 'Nts onsuz da çalışır: kaydeder, bulur, kayıtlarından cevap verir. Bağlamak istersen: Gelişmiş → Köprü.'); // 174: a new user has no bridge, nothing is broken
    else if (onPhone()) add('bridge', 'idle', 'Köprü', 'bilgisayar kapalı', 'Bilgisayar açılınca kendiliğinden bağlanır.', btn('test', 'Yeniden dene'));
    else add('bridge', 'warn', 'Köprü', 'kapalı', `${aiName()} kayıtları düzenlemiyor ve Sor cevap vermiyor. Komutu terminale yapıştır.`, btn('copycmd', 'Komutu kopyala') + btn('test', 'Bağlan'));
    // files on GitHub
    if (l) {
      const wait = S.items.filter(i => i.type === 'file' && !i.deleted && !i.ghPath && !i.sbPath && !i.fileSynced && !i.fileSkip && now() - (i.createdAt || i.ts) > 864e5).length, bad = /GitHub 401/.test(Backup.err || '') || /GitHub/.test(Sync.st.phase === 'err' ? Sync.st.err : '');
      if (bad) add('github', 'err', 'Dosyalar', 'bağlantı düşmüş', 'GitHub cevap vermiyor ya da giriş süresi dolmuş.', BridgeLink.local() ? btn('ghconnect', 'Yeniden bağla') : '');
      else if (wait) add('github', 'warn', 'Dosyalar', `${wait} bekliyor`, `${wait} dosya bir günden uzun süredir gönderilemedi; yalnız bu cihazda.`, btn('sync', 'Şimdi gönder'));
      else add('github', 'ok', 'Dosyalar', 'GitHub bağlı', `${(l.repos || []).map(r => r.split('/')[1]).join(', ') || 'İlk dosyada repo açılır'}${S.repoKB ? ` · ${Math.round(S.repoKB / 1024)} MB` : ''}`);
    } else add('github', 'idle', 'Dosyalar', 'GitHub bağlı değil', 'Fotoğraf ve PDF\'ler yalnız bu cihazda durur.', BridgeLink.local() ? btn('ghconnect', 'GitHub\'ı bağla') : '');
    return out;
  },
  backupLate() { const l = Repo.link(); return Backup.repo() ? NtsHealth.problems({ backup: Backup.st || null, linkedAt: l.createdAt || l.ts }, now())[0] : null; },
  worst(rows) { return ['err', 'warn'].map(lv => rows.find(r => r.lv === lv)).find(Boolean) || null; },
  inner() {
    const rows = this.rows(), w = this.worst(rows), more = rows.filter(r => r.lv === 'err' || r.lv === 'warn').length - 1;
    return { lv: w?.lv || 'ok', html: `<summary class="set-row"><i class="st-dot" aria-hidden="true"></i><span>${w ? `${w.name}: ${esc(w.short)}${more > 0 ? ` <em>+${more}</em>` : ''}` : 'Her şey yolunda'}<small>${rows.map(r => `${r.name} ${esc(r.short)}`).join(' · ')}</small></span>${ic('chev', 'sm')}</summary>
      <ul class="st-list">${rows.map(r => `<li data-lv="${r.lv}"><i class="st-dot" aria-hidden="true"></i><div><b>${r.name} <span>${esc(r.short)}</span></b><small>${esc(r.d)}</small>${r.act ? `<div class="st-act">${r.act}</div>` : ''}</div></li>`).join('')}${this.bell()}</ul>` };
  },
  html() { const x = this.inner(); return `<details class="st-box" id="stBox" data-lv="${x.lv}"${this.open ? ' open' : ''}>${x.html}</details>`; },
  // 188: the phone looks once a day while Nts is closed (installed app on Android) and tells about a problem
  bell() {
    if (!onPhone() || !('Notification' in window)) return '';
    const p = Notification.permission, t = p === 'denied' ? ['Bildirim izni kapalı', 'Sorun olursa yalnız Nts açıkken görürsün. İzni telefonun ayarlarından açabilirsin.']
      : p !== 'granted' ? ['Sorun olursa haber ver', 'Sunucu ya da yedek durursa telefonuna bildirim gelir.']
      : this.bg ? ['Bildirim açık', 'Nts kapalıyken de günde bir kez bakılır.'] : ['Bildirim yalnız Nts açıkken', 'Kapalıyken de gelsin istersen Nts\'yi ana ekrana yükle (Android).'];
    return `<li data-lv="${p === 'granted' && this.bg ? 'ok' : 'idle'}"><i class="st-dot" aria-hidden="true"></i><div><b>${t[0]}</b><small>${t[1]}</small>${p === 'default' ? '<div class="st-act"><button class="btn secondary sm" data-stbell>Aç</button></div>' : ''}</div></li>`;
  },
  paint() { this._p ||= setTimeout(() => { this._p = 0; this.draw(); }, 300); }, // called often (every sync step): one draw for a burst
  draw() { // the row follows while Settings is open; the button on the main screen shows a red dot when something is broken
    const b = document.querySelector('#settingsBtn'); if (!b || !S.settings) return; const x = this.inner(), el = document.querySelector('#stBox');
    b.toggleAttribute('data-bad', x.lv === 'err');
    if (!el || el._h === x.html) return; const at = el.contains(document.activeElement) ? document.activeElement.dataset.do || 'sum' : ''; // a button pressed here keeps the focus over the redraw
    el._h = x.html; el.dataset.lv = x.lv; el.innerHTML = x.html;
    if (at) (el.querySelector(`[data-do="${at}"]`) || el.querySelector('summary')).focus({ preventScroll: true });
  },
  show() { this.open = true; openSettings(); document.querySelector('#stBox')?.scrollIntoView({ block: 'nearest' }); },
  async tick() { // Nts is open: say it once a day (the sync cloud already shows short hiccups)
    this.paint(); if (document.hidden || !navigator.onLine || (Lock.conf && !Crypt.key)) return;
    const day = dayKey(now()), p = [...(Sync.downDays() ? NtsHealth.problems({ cloud: 'down', downSince: Sync.down }, now()) : []), this.backupLate()].filter(Boolean)[0]; if (!p) return;
    const h = (await DB.get('kv', 'health')) || {}; if (h.said === day) return; await DB.put('kv', { ...h, said: day }, 'health');
    toast(p.t, 12000, 'cloud', { label: 'Bak', fn: () => this.show() });
  },
  async reg() { // the daily look with the app closed (sw.js); only an installed app on Android gets it
    try {
      const r = await navigator.serviceWorker?.ready; if (!r?.periodicSync || !onPhone() || Notification.permission !== 'granted') return;
      const p = await navigator.permissions?.query({ name: 'periodic-background-sync' }).catch(() => null); if (p && p.state !== 'granted') return;
      await r.periodicSync.register('nts-health', { minInterval: 12 * 3600e3 }); this.bg = true; this.paint();
    } catch { }
  },
  init() {
    document.addEventListener('click', async e => {
      if (e.target.closest('[data-stbell]')) { await Notification.requestPermission().catch(() => { }); await this.reg(); const el = $('#stBox'); if (el) this.draw(); }
    });
    document.addEventListener('toggle', e => { if (e.target.id === 'stBox') this.open = e.target.open; }, true);
    this.reg(); setTimeout(() => this.tick(), 75e3); setInterval(() => this.tick(), 3600e3); // after the first backup try (40 s)
  },
};
if (typeof module !== 'undefined' && module.exports) module.exports = { NtsHealth };
