// One place that finds Playwright and a browser, here and on GitHub Actions. PLAYWRIGHT=<index.mjs> and CHROME=<binary> win when set.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const ls = d => { try { return readdirSync(d); } catch { return []; } };
const found = () => { // any project next to this one that has it installed (pnpm or bun layout), newest name last
  const root = join(import.meta.dirname, '../../..'), out = [];
  for (const p of ls(root)) for (const store of ['.pnpm', '.bun']) for (const v of ls(join(root, p, 'node_modules', store)))
    if (/^playwright-core@\d+\.\d+\.\d+$/.test(v)) out.push(join(root, p, 'node_modules', store, v, 'node_modules/playwright-core/index.mjs'));
  return out.filter(existsSync).reverse();
};
async function load() {
  for (const p of [process.env.PLAYWRIGHT, 'playwright', 'playwright-core', ...found()]) if (p) try { return (await import(p)).chromium; } catch { }
  throw Error('Playwright not found: npm i --no-save playwright && npx playwright install chromium, or set PLAYWRIGHT=<path to index.mjs>');
}
const shells = () => { const d = join(homedir(), '.cache/ms-playwright'); return ls(d).filter(x => x.startsWith('chromium_headless_shell-')).sort().reverse()
  .map(x => join(d, x, 'chrome-headless-shell-linux64/chrome-headless-shell')); };
// full: the whole Chromium instead of the light headless shell (the shell refuses notifications)
export async function launch({ full, ...opt } = {}) {
  const chromium = await load();
  if (process.env.CHROME) return chromium.launch({ ...opt, executablePath: process.env.CHROME });
  if (full) opt = { ...opt, channel: 'chromium' };
  try { return await chromium.launch(opt); } catch (e) { // its own browser build is not downloaded: use one that is
    const x = [...(full ? [] : shells()), '/usr/bin/chromium', '/usr/bin/google-chrome-stable'].find(existsSync); if (!x) throw e;
    if (full) { delete opt.channel; opt.headless = false; opt.args = ['--headless=new', ...(opt.args || [])]; }
    return chromium.launch({ ...opt, executablePath: x });
  }
}
export const chromium = { launch }; // for scripts written as chromium.launch()
