// 171: the server disappears for days, then comes back; and the daily GitHub backup. Fake Supabase + fake GitHub, no real data.
// Run: python3 -m http.server 8790 --bind 127.0.0.1 &  then  node tools/test/outage.e2e.mjs [d|m]   (d = desktop, m = phone, no word = both; SHOTS=dir saves pictures)
import assert from 'node:assert/strict';
import { launch } from './pw.mjs';
const URL_ = process.env.NTS_URL || 'http://127.0.0.1:8790/', SHOTS = process.env.SHOTS;
const rows = new Map(); let mode = 'up', seq = 0; const errs = [];
const git = { obj: new Map(), refs: new Map(), n: 0, down: false };
const put = o => { const sha = 'sha' + ++git.n; git.obj.set(sha, o); return sha; };
async function fake(ctx) {
  await ctx.route(/supabase\.co/, r => {
    if (mode === 'gone') return r.abort('namenotresolved');
    if (mode === '540') return r.fulfill({ status: 540, body: 'Project paused' });
    const u = new URL(r.request().url()), m = r.request().method();
    if (u.pathname.includes('nts_heavy')) return r.fulfill({ status: 404, body: '{"code":"PGRST205"}' });
    if (u.pathname.endsWith('/nts_items') && m === 'GET') { const gt = u.searchParams.get('synced_at').slice(3); return r.fulfill({ json: [...rows.values()].filter(x => x.synced_at > gt).sort((a, b) => a.synced_at.localeCompare(b.synced_at)) }); }
    if (u.pathname.endsWith('/nts_items') && m === 'POST') { for (const x of JSON.parse(r.request().postData())) rows.set(x.id, { ...x, synced_at: new Date(Date.UTC(2026, 0, 1) + ++seq * 1000).toISOString() }); return r.fulfill({ status: 201, body: '' }); }
    return r.fulfill({ json: {} });
  });
  await ctx.route(/api\.github\.com/, r => {
    const q = r.request(), m = q.method(), p = new URL(q.url()).pathname.replace('/repos/t/nts-files-1/git/', ''), b = q.postData() ? JSON.parse(q.postData()) : null;
    if (git.down) return r.fulfill({ status: 500, json: {} });
    if (m === 'GET' && p.startsWith('ref/heads/')) { const s = git.refs.get(p.slice(4)); return s ? r.fulfill({ json: { object: { sha: s } } }) : r.fulfill({ status: 404, json: {} }); }
    if (m === 'GET' && p.startsWith('commits/')) return r.fulfill({ json: { tree: { sha: git.obj.get(p.slice(8)).tree } } });
    if (m === 'GET' && p.startsWith('trees/')) return r.fulfill({ json: { tree: Object.entries(git.obj.get(p.slice(6))).map(([path, sha]) => ({ path, sha })) } });
    if (m === 'GET' && p.startsWith('blobs/')) return r.fulfill({ body: git.obj.get(p.slice(6)), contentType: 'application/octet-stream' });
    if (m === 'POST' && p === 'blobs') return r.fulfill({ status: 201, json: { sha: put(Buffer.from(b.content, 'base64')) } });
    if (m === 'POST' && p === 'trees') { const t = { ...(b.base_tree ? git.obj.get(b.base_tree) : {}) }; for (const f of b.tree) t[f.path] = f.sha || put(Buffer.from(f.content)); return r.fulfill({ status: 201, json: { sha: put(t) } }); }
    if (m === 'POST' && p === 'commits') return r.fulfill({ status: 201, json: { sha: put({ tree: b.tree, parents: b.parents }) } });
    if (m === 'POST' && p === 'refs') { git.refs.set(b.ref.replace('refs/', ''), b.sha); return r.fulfill({ status: 201, json: {} }); }
    if (m === 'PATCH') { git.refs.set(p.replace('refs/', ''), b.sha); return r.fulfill({ json: {} }); }
    if (m === 'DELETE') { git.refs.delete(p.replace('refs/', '')); return r.fulfill({ status: 204, body: '' }); }
    return r.fulfill({ status: 404, json: {} });
  });
  await ctx.routeWebSocket(/realtime/, () => { }); await ctx.route(/:8787\/|fonts\.g/, r => r.abort());
}
const b = await launch();
const mk = async (mobile, theme) => {
  const c = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 768 } });
  await fake(c); await c.addInitScript(t => { localStorage.setItem('hn-tour', '1'); localStorage.setItem('hn-ai', '1'); localStorage.setItem('hn-theme', t); localStorage.setItem('hn-view', 'list'); }, theme);
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL_, { waitUntil: 'load' }); await p.waitForFunction(() => S.loaded); return p;
};
const signIn = p => p.evaluate(async () => { const id = '00000000-0000-0000-0000-0000000000aa'; await Cloud.keep({ access_token: 'x', refresh_token: 'y', expires_in: 36e6, user: { id, email: 't@example.com' } }); await DB.put('kv', id, 'sb-uid'); await Cloud.run(); });
const note = (id, text, days = 0) => ({ id, type: 'note', text, title: text, ts: Date.now() - days * 864e5, createdAt: Date.now(), tags: [] });
const link = { id: 'ghlink', type: 'ghlink', token: 'SECRET-TOKEN', login: 't', repos: ['t/nts-files-1'], ts: 1, tags: [] };
const settle = p => p.evaluate(async () => { await Cloud.run(); do await new Promise(r => setTimeout(r, 60)); while (Cloud.busy); }); // run() returns at once when a sync is already going: wait for that one too
const shot = (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` });
for (const [mobile, theme] of [[false, 'light'], [false, 'dark'], [true, 'light'], [true, 'dark']]) {
  const tag = (mobile ? 'm-' : 'd-') + theme; if (process.argv[2] && process.argv[2] !== tag[0]) continue; rows.clear(); git.obj.clear(); git.refs.clear(); mode = 'up';
  const p = await mk(mobile, theme); await signIn(p);
  await p.evaluate(l => upsert(l), [link, ...Array.from({ length: 6 }, (_, k) => note('old' + k, 'Eski not ' + k, 40 + k * 9)), note('a', 'Bugünkü not')]); await settle(p);
  assert.equal(rows.size, 8);
  // look back: three old ones, the same after a redraw, opens on tap
  const lb = () => p.evaluate(() => [...document.querySelectorAll('.lb-i')].map(x => x.dataset.lb));
  const l1 = await lb(); assert.equal(l1.length, 3); await p.evaluate(() => render(true)); assert.deepEqual(await lb(), l1); await shot(p, 'lookback-' + tag);
  // the server is gone: edits stay here, survive a restart, nothing is lost
  for (const down of ['gone', '540']) {
    mode = down; await p.evaluate(async d => { await upsert([{ ...byId('a'), text: 'kesintide ' + d }, { id: 'n' + d, type: 'note', text: 'yeni ' + d, ts: Date.now(), createdAt: Date.now(), tags: [] }]); }, down); await settle(p);
    const v = await p.evaluate(() => Sync.view()); assert.equal(v.k, 'err'); assert.match(v.d, /ulaşılamıyor/); assert.ok(!v.bk);
  }
  await p.evaluate(() => DB.put('kv', Date.now() - 3.2 * 864e5, 'sync-down'));
  await p.reload(); await p.waitForFunction(() => S.loaded && Sync.st.phase === 'err');
  await p.waitForFunction(() => Sync.st.n === 3); const v = await p.evaluate(() => Sync.view()); assert.match(v.d, /3 gündür/); assert.ok(v.bk);
  await p.click('#syncBtn'); await p.waitForSelector('[data-sy=bk]'); await p.waitForTimeout(250); await shot(p, 'outage-' + tag); await p.keyboard.press('Escape');
  // the backup works while Supabase is down
  assert.equal(await p.evaluate(() => Backup.run()), true); assert.equal(await p.evaluate(() => Backup.run()), false, 'once a day');
  const raw = [...git.obj.values()].filter(Buffer.isBuffer); assert.ok(!(await p.evaluate(async a => (await Promise.all(a.map(x => Backup.gunzip(Uint8Array.from(x)).catch(() => '')))).join(''), raw.map(x => [...x]))).includes('SECRET-TOKEN'), 'no token in the backup');
  await p.evaluate(() => openSettings('move')); await p.waitForTimeout(400); await p.evaluate(() => document.querySelector('[data-do=ghrestore]').scrollIntoView({ block: 'center' })); await shot(p, 'backup-' + tag);
  // back: everything waiting goes up, the message clears
  mode = 'up'; await settle(p); await p.waitForFunction(() => Sync.view().k === 'ok');
  assert.equal(rows.get('a').data.text, 'kesintide 540'); assert.ok(rows.has('ngone') && rows.has('n540')); assert.equal(await p.evaluate(() => DB.get('kv', 'sync-down')), undefined);
  // a new device with few records does not replace the full copy, and restore brings everything back
  if (tag === 'd-light') {
    mode = 'gone'; const q = await mk(false, theme); await q.evaluate(async l => { await upsert(l); }, [link, note('z', 'tek not')]);
    await q.evaluate(async () => { const r = await Backup.remote(); r.meta.last.day = '2000-01-01'; Backup.remote = async () => r; }); // as if the last one was another day
    assert.equal(await q.evaluate(() => Backup.run()), false); assert.equal(await q.evaluate(() => Backup.st.few), 2 - 1);
    const r = await q.evaluate(() => Backup.restore()); assert.equal(r.n, 9); assert.equal(await q.evaluate(() => byId('old3')?.text + byId('a').text), 'Eski not 3kesintide 540');
    git.down = true; await assert.rejects(q.evaluate(() => Backup.run(true)), /GitHub 500/); git.down = false; assert.equal(await q.evaluate(() => Backup.busy), false);
    assert.equal(await q.evaluate(() => Backup.run(true)), true); assert.equal(git.obj.get([...git.refs.values()][0]).parents.length, 0);
    await q.evaluate(() => Backup.drop()); assert.equal(git.refs.size, 0); await q.context().close();
  }
  // app lock on: the copy in the repo is encrypted
  if (tag === 'd-dark') { await p.evaluate(async () => { Crypt.key = (await Crypt.derive('test')).key; await Backup.run(true); }); const c = git.obj.get([...git.refs.values()][0]), t = git.obj.get(c.tree), f = Object.keys(t).find(x => x.startsWith('gun-')); assert.equal(git.obj.get(t[f]).subarray(0, 4).toString(), 'HNE1'); }
  await p.context().close(); console.log('ok', tag);
}
await b.close(); assert.deepEqual(errs, []); console.log('hepsi geçti');
