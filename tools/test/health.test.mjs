// 187 / 188 / 191: tests for the health check (health.js) and the weekly summary + morning brief (db.js). Run: node tools/test/health.test.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url), { NtsHealth: H } = req('../../health.js'), { weekBrief, weekSpan, morningBrief } = req('../../db.js');
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.log('FAIL', name, '\n ', e.message); process.exitCode = 1; } }, ta = async (name, fn) => { try { await fn(); n++; } catch (e) { console.log('FAIL', name, '\n ', e.message); process.exitCode = 1; } };
const D = 864e5, T = new Date(2026, 11, 27, 20, 0).getTime(); // Sunday 27 Dec 2026, 20:00
const keys = o => H.problems(o, T).map(x => x.k);

t('all fine', () => assert.deepEqual(keys({ cloud: 'up', backup: { at: T - D, n: 5 }, linkedAt: T - 90 * D }), []));
t('server down', () => { const p = H.problems({ cloud: 'down', downSince: T - 3.2 * D }, T); assert.equal(p[0].t, 'Sunucu 3 gündür cevap vermiyor'); });
t('server down, first time', () => assert.equal(H.problems({ cloud: 'down', downSince: T }, T)[0].t, 'Sunucu cevap vermiyor'));
t('backup 2 days old is fine', () => assert.deepEqual(keys({ backup: { at: T - 2 * D }, linkedAt: 1 }), []));
t('backup 4 days old', () => assert.equal(H.problems({ backup: { at: T - 4 * D }, linkedAt: 1 }, T)[0].t, 'Son yedek 4 gün önce'));
t('never backed up, just connected', () => assert.deepEqual(keys({ backup: null, linkedAt: T - D }), []));
t('never backed up for a week', () => assert.deepEqual(keys({ backup: null, linkedAt: T - 7 * D }), ['backup']));
t('GitHub not asked (no network) is not a problem', () => assert.deepEqual(keys({ backup: undefined, linkedAt: 1 }), []));
t('GitHub not connected', () => assert.deepEqual(keys({ backup: null, linkedAt: 0 }), []));
t('login expired', () => assert.match(H.problems({ backup: 'auth', linkedAt: 1 }, T)[0].t, /GitHub/));

// the server check: what counts as down
const real = globalThis.fetch, fake = f => { globalThis.fetch = async u => { const r = f(String(u)); if (!r) throw new TypeError('Failed to fetch'); return { status: r, ok: r < 400, json: async () => ({ last: { at: 5, n: 2 } }) }; }; };
const sup = u => /supabase/.test(u);
await ta('200 is up', async () => { fake(() => 200); assert.equal(await H.cloud(0), 'up'); });
await ta('401 still means the server is there', async () => { fake(() => 401); assert.equal(await H.cloud(0), 'up'); });
await ta('540 paused', async () => { fake(u => sup(u) ? 540 : 200); assert.equal(await H.cloud(0), 'down'); });
await ta('address gone, our site answers', async () => { fake(u => sup(u) ? 0 : 200); assert.equal(await H.cloud(0), 'down'); });
await ta('nothing answers = no internet', async () => { fake(() => 0); assert.equal(await H.cloud(0), 'offline'); });
await ta('one hiccup is not down', async () => { let k = 0; fake(() => k++ ? 200 : 503); assert.equal(await H.cloud(0), 'up'); });
const L = { repos: ['me/nts-files-1'], token: 'x' };
await ta('backup states', async () => { fake(() => 200); assert.deepEqual(await H.backup(L), { at: 5, n: 2 }); fake(() => 404); assert.equal(await H.backup(L), null); fake(() => 401); assert.equal(await H.backup(L), 'auth'); fake(() => 503); assert.equal(await H.backup(L), undefined); fake(() => 0); assert.equal(await H.backup(L), undefined); });
globalThis.fetch = real;

// the week
const at = (d, h = 12) => new Date(2026, 11, d, h).getTime(), note = (id, ts, x = {}) => ({ id, type: 'note', text: id, ts, tags: [], ...x });
t('Sunday evening: this week', () => { const w = weekSpan(at(27, 18)); assert.equal(w.key, '2026-12-21'); assert.ok(w.auto && !w.past); });
t('Sunday noon: not yet', () => assert.equal(weekSpan(at(27, 12)).auto, false));
t('Monday and Tuesday: the week that ended', () => { for (const d of [28, 29]) { const w = weekSpan(at(d, 9)); assert.equal(w.key, '2026-12-21'); assert.ok(w.auto && w.past); } });
t('Wednesday: this week, not by itself', () => { const w = weekSpan(at(30, 9)); assert.equal(w.key, '2026-12-28'); assert.equal(w.auto, false); });
t('the week of a new year', () => { const w = weekSpan(new Date(2027, 0, 3, 19).getTime()); assert.equal(w.key, '2026-12-28'); assert.equal(new Date(w.to).getDate(), 4); });
const items = [
  note('a', at(22), { tags: ['iş'] }), note('b', at(23), { tags: ['iş', 'okul'] }), { id: 'c', type: 'link', url: 'https://x.y', title: 'Yazı', ts: at(24), tags: [], starred: true },
  note('gizli', at(24), { priv: true }), note('silindi', at(24), { deleted: true }), note('önce', at(15)), note('parça', at(24), { parent: 'a' }),
  note('g1', at(22), { todo: { text: 'Rapor yaz' } }), note('g2', at(1), { todo: { text: 'Fatura', due: '2026-12-26' } }), note('g3', at(1), { todo: { text: 'Uzak', due: '2027-02-01' } }), note('g4', at(1), { todo: { text: 'Eski, tarihsiz' } }),
  note('g5', at(2), { todo: { text: 'Bitti', done: true, doneAt: at(25) } }), note('g6', at(23), { priv: true, todo: { text: 'Gizli görev' } }),
];
t('week counts', () => {
  const b = weekBrief(items, T); assert.equal(b.n, 4); assert.equal(b.before, 1); assert.deepEqual(b.tags, [['iş', 2], ['okul', 1]]); assert.deepEqual(b.top.map(x => x.id), ['c']); assert.equal(b.done, 1);
  assert.deepEqual(b.open.map(x => x.id), ['g2', 'g1']); assert.equal(b.kindTxt, '2 not, 1 link, 1 görev');
});
t('hidden records never show', () => assert.ok(!/gizli/i.test(JSON.stringify(weekBrief(items, T)))));
t('empty week', () => assert.equal(weekBrief([], T), null));
t('morning brief: hidden records stay out', () => {
  const b = morningBrief([note('Doktor sonucu', at(26), { priv: true }), note('Gizli iş', at(1), { priv: true, todo: { text: 'Gizli iş', due: '2026-12-27' } }), note('Açık', at(26))], T);
  assert.equal(b.n, 1); assert.equal(b.tasks.length, 0); assert.ok(!/Gizli|Doktor/.test(JSON.stringify(b)));
});
t('morning brief as before', () => { const b = morningBrief([note('a', at(26)), { id: 'l', type: 'link', url: 'u', ts: at(26), tags: [] }], T); assert.equal(b.head, 'Dün 2 kayıt (1 not, 1 link) · bugün görev yok'); });
console.log(`health: ${n} ok`);
