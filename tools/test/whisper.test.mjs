// 205: bridge/whisper.mjs: whisper finds the language, a doubtful answer is not taken, a chosen language is used as it is.
// whisper and ffmpeg are small fakes here (no model, no sound). Run: node tools/test/whisper.test.mjs
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dir = mkdtempSync(join(tmpdir(), 'whisper-')), bin = (n, s) => { writeFileSync(join(dir, n), '#!/bin/sh\n' + s); chmodSync(join(dir, n), 0o755); };
bin('ffmpeg', 'for a; do :; done; echo wav > "$a"\n');
// -dl: says on stderr what it "heard" (FAKE="fr 0.9") and stops, like the real one; else prints the text in the language it was told
bin('whisper-cli', `dl=; l=; t=; while [ $# -gt 0 ]; do case "$1" in -m) case "$2" in */tiny.bin) t=1;; esac;; -l) l=$2;; -dl) dl=1;; esac; shift; done
[ -n "$t" ] && { l=tiny; FAKE=$FAKE_TINY; }
echo "\${dl:+?}$l" >> "${dir}/calls"
set -- $FAKE; if [ -n "$dl" ]; then [ "$1" = fail ] && exit 1; echo "whisper_full_with_state: auto-detected language: $1 (p = $2)" >&2; exit 0; fi
echo " [00:00.000] text   in $l "`);
writeFileSync(join(dir, 'model.bin'), 'x'); process.env.PATH = dir + ':' + process.env.PATH; process.env.NTS_WHISPER_MODEL = join(dir, 'model.bin');
const { transcribe, heard } = await import('../../bridge/whisper.mjs'); let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const calls = () => { const c = readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n').join(' '); writeFileSync(join(dir, 'calls'), ''); return c; };
const go = (fake, o) => { process.env.FAKE = fake; return transcribe({ audio: 'AAAA', mime: 'audio/webm', dir, ...o }); };
try {
  eq(heard('x\nwhisper_full_with_state: auto-detected language: tr (p = 0.973421)\ny'), { lang: 'tr', p: .973421 }); eq(heard('nothing'), null);
  eq(await go('en 0.97', { lang: 'auto', hint: 'tr' }), { ok: true, text: 'text in en', lang: 'en', auto: true }, 'sure: taken, whatever the app expected'); eq(calls(), '?auto en', 'asked once, written once');
  for (const [fake, hint, want, why] of [['hy 0.21', 'tr', 'tr', 'a fourth language is not taken (the real one said this about Turkish)'], ['az 0.9', 'tr', 'tr', 'also when it is sure'], ['en 0.35', 'ar', 'ar', 'unsure: the expected one'], ['fa 0.8', '', 'tr', 'nothing expected'], ['en 0.35', '', 'en', 'unsure, nothing expected'], ['fail 0', 'ar', 'ar', 'the first step broke: still written']]) { eq((await go(fake, { lang: 'auto', hint })).lang, want, why); eq(calls(), '?auto ' + want, why); }
  eq(await go('en 0.99', { lang: 'ar', hint: 'tr' }), { ok: true, text: 'text in ar', lang: 'ar' }, 'chosen by hand: no guessing'); eq(calls(), 'ar');
  // the small model is asked first; the big one only when that is missing, unsure or hears a fourth language
  const quick = join(dir, 'tiny.bin'); process.env.NTS_WHISPER_QUICK = quick; eq((await go('en 0.97', { lang: 'auto', hint: 'tr' })).lang, 'en', 'not installed: as before'); eq(calls(), '?auto en');
  writeFileSync(quick, 'x'); for (const [small, big, want, seen, why] of [['ar 0.95', 'en 0.99', 'ar', '?tiny ar', 'sure: the big model only writes'], ['ar 0.50', 'ar 0.99', 'ar', '?tiny ?auto ar', 'unsure: the big one decides (a real Arabic clip)'], ['az 0.95', 'tr 0.9', 'tr', '?tiny ?auto tr', 'a fourth language'], ['fail', 'en 0.9', 'en', '?tiny ?auto en', 'it broke'], ['ar 0.5', 'hy 0.2', 'tr', '?tiny ?auto tr', 'nobody is sure: what the app expects']]) { process.env.FAKE_TINY = small; eq((await go(big, { lang: 'auto', hint: 'tr' })).lang, want, why); eq(calls(), seen, why); }
  eq((await go('en 0.9', { lang: 'ar' })).lang, 'ar'); eq(calls(), 'ar', 'chosen by hand: nobody is asked'); delete process.env.NTS_WHISPER_QUICK;
  eq(readdirSync(dir).filter(f => f.startsWith('voice-')), [], 'no sound file is left behind');
  process.env.NTS_WHISPER_MODEL = join(dir, 'none'); eq(await go('en 0.9', {}), { ok: false, error: 'no-whisper' });
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log(`whisper: ${n} ok`);
