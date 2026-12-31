// 189: every test with one command, here and on GitHub Actions (.github/workflows/test.yml). Needs no real account: servers are fakes.
//   node tools/test/all.mjs          everything (syntax + unit together, then the browser tests, 2 or 3 at a time)
//   node tools/test/all.mjs unit     only syntax + unit (a few seconds)
//   node tools/test/all.mjs browser  only the browser tests
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { availableParallelism, loadavg } from 'node:os';
import { extname, join, normalize } from 'node:path';
const ROOT = join(import.meta.dirname, '../..'), only = process.argv[2] || '', js = d => readdirSync(join(ROOT, d)).filter(f => /\.m?js$/.test(f)).map(f => join(d, f));
const UNIT = js('tools/test').filter(f => f.endsWith('.test.mjs')).map(f => [f]);
const BROWSER = ['d', 'm'].flatMap(v => [['tools/test/outage.e2e.mjs', v], ['tools/test/status.e2e.mjs', 'durum', v], ['tools/test/status.e2e.mjs', 'hafta', v]]).concat([['tools/test/status.e2e.mjs', 'bildirim']]); // desktop and phone apart: they run side by side
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { // the app's files, nothing else
  const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); try { const b = readFileSync(join(ROOT, p === '/' ? 'index.html' : p)); r.writeHead(200, { 'content-type': TYPE[extname(p)] || (p === '/' ? 'text/html' : 'application/octet-stream') }); r.end(b); } catch { r.writeHead(404); r.end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const env = { ...process.env, NTS_URL: `http://127.0.0.1:${srv.address().port}/` };
let bad = 0;
const run = (args, name = args.join(' ').replace('tools/test/', '')) => new Promise(done => {
  const t = Date.now(), c = spawn(process.execPath, args, { cwd: ROOT, env }); let out = ''; c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d);
  const late = setTimeout(() => { out += '\n3 dakikada bitmedi'; c.kill(); }, 180e3);
  c.on('close', code => { clearTimeout(late); if (code) bad++; console.log(`${code ? '✗' : '✓'} ${name} (${((Date.now() - t) / 1000).toFixed(1)} sn)`); if (code) console.log(out.trimEnd().replace(/^/gm, '    ')); done(); });
});
const pool = async (list, n) => { list = [...list]; await Promise.all(Array.from({ length: n }, async () => { for (let a; (a = list.shift());) await run(a); })); };
if (only !== 'browser') { await pool([...js('.'), ...js('bridge')].map(f => ['--check', f]), 4); await pool(UNIT, 4); }
if (only !== 'unit') await pool(BROWSER, loadavg()[0] > availableParallelism() ? 2 : 3); // a busy computer stays usable
srv.close(); console.log(bad ? `\n${bad} test kaldı` : '\nhepsi geçti'); process.exit(bad ? 1 : 0);
