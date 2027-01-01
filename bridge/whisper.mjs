// 95a + 205: voice notes → text on this computer (whisper.cpp, no cloud): ffmpeg makes 16 kHz mono wav, whisper writes it out.
// lang 'auto' (the usual): whisper is first asked only for the language (-dl), then writes the text once. It knows ~100 languages and
// guesses badly on short notes, so an answer that is not tr/en/ar, or an unsure one, is not taken: `hint` is, the language the app expects.
// Nearly all the time goes into listening (half a minute of sound at a time, however short the note), and asking the big model for the
// language is a second listening: the smallest model (ggml-tiny.bin, 75 MB, when it is there) is asked first, the big one only if it is unsure.
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const OURS = /^(tr|en|ar)$/, SURE = .6, QUICK_SURE = .8;
const MODELS = () => process.env.NTS_WHISPER_MODEL ? [process.env.NTS_WHISPER_MODEL] : ['ggml-small.bin', 'ggml-medium.bin', 'ggml-base.bin'].map(f => join(homedir(), '.local', 'share', 'whisper', f));
const QUICK = () => process.env.NTS_WHISPER_MODEL ? process.env.NTS_WHISPER_QUICK || '' : join(homedir(), '.local', 'share', 'whisper', 'ggml-tiny.bin');
const has = cmd => new Promise(ok => execFile('which', [cmd], e => ok(!e)));
const run = (cmd, args, ms) => new Promise((ok, no) => execFile(cmd, args, { timeout: ms, maxBuffer: 8e6 }, (e, out, err) => e ? no(new Error(String(err || e.message).slice(-300))) : ok({ out: String(out), err: String(err) })));
// "whisper_full_with_state: auto-detected language: tr (p = 0.973421)" → { lang: 'tr', p: 0.97 }
export const heard = err => { const m = /auto-detected language:\s*([a-z]{2,3})\s*\(p\s*=\s*([\d.]+)\)/.exec(String(err || '')); return m ? { lang: m[1], p: +m[2] } : null; };
const clean = out => out.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();

export async function transcribe({ audio, mime = '', lang = '', hint = '', dir }) {
  const bin = (await has('whisper-cli')) ? 'whisper-cli' : (await has('whisper.cpp')) ? 'whisper.cpp' : null, model = MODELS().find(f => existsSync(f));
  if (!bin || !model) return { ok: false, error: 'no-whisper' };
  const id = randomBytes(6).toString('hex'), src = join(dir, `voice-${id}.${/mp4|m4a|aac/.test(mime) ? 'm4a' : /ogg/.test(mime) ? 'ogg' : 'webm'}`), wav = join(dir, `voice-${id}.wav`);
  writeFileSync(src, Buffer.from(audio, 'base64'));
  try {
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-ar', '16000', '-ac', '1', wav], 60000);
    let l = OURS.test(lang) ? lang : ''; const auto = !l;
    if (auto) { // without -np: it would also hide the line with the answer. If this step fails, the expected language is still a good answer
      const ask = m => run(bin, ['-m', m, '-dl', '-l', 'auto', '-t', '4', '-f', wav], 120000).then(r => heard(r.err + r.out), () => null), quick = QUICK(), exp = OURS.test(hint) ? hint : '';
      let h = quick && existsSync(quick) ? await ask(quick) : null; if (!h || !OURS.test(h.lang) || h.p < QUICK_SURE) h = await ask(model);
      l = h && OURS.test(h.lang) && (h.p >= SURE || !exp) ? h.lang : exp || 'tr';
    }
    const r = await run(bin, ['-m', model, '-l', l, '-nt', '-np', '-t', '4', '-bs', '2', '-bo', '2', '-f', wav], 600000);
    return { ok: true, text: clean(r.out), lang: l, ...(auto ? { auto } : {}) };
  } finally { for (const f of [src, wav]) try { unlinkSync(f); } catch { } }
}
