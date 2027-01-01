// 189: every test with one command, here and on GitHub Actions (.github/workflows/test.yml). Needs no real account: servers are fakes.
//   node tools/test/all.mjs          everything (syntax + unit together, then the browser tests, 2 or 3 at a time)
//   node tools/test/all.mjs unit     only syntax + unit (a few seconds)
//   node tools/test/all.mjs browser [d|m]  only the browser tests (d = desktop half, m = phone half)
//   node tools/test/all.mjs pick "lang.e2e.mjs not d" "easy.e2e.mjs ilk m"  only these
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { availableParallelism, freemem, loadavg } from 'node:os';
import { extname, join, normalize } from 'node:path';
const ROOT = join(import.meta.dirname, '../..'), only = process.argv[2] || '', js = d => readdirSync(join(ROOT, d)).filter(f => /\.m?js$/.test(f)).map(f => join(d, f));
const UNIT = js('tools/test').filter(f => f.endsWith('.test.mjs')).map(f => [f]);
const BROWSER = ['d', 'm'].flatMap(v => [['tools/test/outage.e2e.mjs', v], ['tools/test/status.e2e.mjs', 'durum', v], ['tools/test/status.e2e.mjs', 'hafta', v], ...['ilk', 'kutu', 'eski', 'ayar', 'wa'].map(k => ['tools/test/easy.e2e.mjs', k, v]), ...['ara', 'not', 'yon'].map(k => ['tools/test/lang.e2e.mjs', k, v]), ...['akis', 'zeka'].map(k => ['tools/test/merge.e2e.mjs', k, v]), ...['is', 'durur'].map(k => ['tools/test/autotag.e2e.mjs', k, v]), ...['1/4', '2/4', '3/4', '4/4'].map(k => ['tools/test/note.e2e.mjs', k, v]), ...['1/6', '2/6', '3/6', '4/6', '5/6', '6/6'].map(k => ['tools/test/stay.e2e.mjs', k, v]), ...['satir', 'uzun'].map(k => ['tools/test/box.e2e.mjs', k, v]), ['tools/test/find.e2e.mjs', 'ara', v]]).concat([['tools/test/status.e2e.mjs', 'bildirim']]); // desktop and phone apart: they run side by side
const half = process.argv[3], MINE = only === 'pick' ? process.argv.slice(3).map(x => x.split(' ')).map(([f, ...r]) => ['tools/test/' + f, ...r]) : BROWSER.filter(a => !half || (a.at(-1) === 'd' ? 'd' : 'm') === half);
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { // the app's files, nothing else
  const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); try { const b = readFileSync(join(ROOT, p === '/' ? 'index.html' : p)); r.writeHead(200, { 'content-type': TYPE[extname(p)] || (p === '/' ? 'text/html' : 'application/octet-stream') }); r.end(b); } catch { r.writeHead(404); r.end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const env = { ...process.env, NTS_URL: `http://127.0.0.1:${srv.address().port}/` };
let bad = 0;
// little memory left → browser tabs crash and good code looks broken: wait for room first (up to 90 s), and a crashed tab (never a wrong
// result) is tried once more, said out loud
const room = async () => { for (let k = 0; k < 30 && freemem() < 1.3e9; k++) await new Promise(r => setTimeout(r, 3000)); }, CRASH = /Target crashed|Unable to capture screenshot|Page crashed|ENOMEM/;
const run = (args, name = args.join(' ').replace('tools/test/', ''), again = false) => new Promise(done => {
  const t = Date.now(), c = spawn(process.execPath, args, { cwd: ROOT, env }); let out = ''; c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d);
  const late = setTimeout(() => { out += '\n3 dakikada bitmedi'; c.kill(); }, 180e3);
  c.on('close', async code => { clearTimeout(late); if (code && !again && CRASH.test(out)) { console.log(`↻ ${name}: bellek yetmedi, sekme çöktü; bir kez daha`); await room(); return done(run(args, name, true)); } if (code) bad++; console.log(`${code ? '✗' : '✓'} ${name} (${((Date.now() - t) / 1000).toFixed(1)} sn)`); if (code) console.log(out.trimEnd().replace(/^/gm, '    ')); done(); });
});
const pool = async (list, n) => { list = [...list]; await Promise.all(Array.from({ length: n }, async () => { for (let a; (a = list.shift());) { if (/e2e/.test(a[0])) await room(); await run(a); } })); };
if (only !== 'browser' && only !== 'pick') { await pool([...js('.'), ...js('bridge')].map(f => ['--check', f]), 4); await pool(UNIT, 4); }
if (only !== 'unit') await pool(MINE, freemem() < 1.5e9 ? 1 : loadavg()[0] > availableParallelism() ? 2 : 3); // a busy computer stays usable; with little memory left browser tabs crash ("Target crashed") and good code looks broken
srv.close(); console.log(bad ? `\n${bad} test kaldı` : '\nhepsi geçti'); process.exit(bad ? 1 : 0);
