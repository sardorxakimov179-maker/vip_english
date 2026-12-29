"""Darslardagi misollarni ovozlashtiradi (Kokoro, Apache-2.0): content/lessons.json -> public/audio/say/<id>.mp3. Faqat ishlab chiquvchi uchun.
Usage: python make-say.py <kokoro-multi-lang-v1_0 dir> <lessons.json> <out dir> [qism/jami]   Tayyor fayllar qayta yaratilmaydi."""
import json, os, re, subprocess, sys
import numpy as np, sherpa_onnx
d, src, out = sys.argv[1:4]
part, total = map(int, (sys.argv[4] if len(sys.argv) > 4 else '1/1').split('/'))
plain = lambda s: re.sub(r'[*_]', '', s)

def say_id(text):  # lib/lesson.ts dagi sayId bilan bir xil
    h = 0x811c9dc5
    for c in text: h = ((h ^ ord(c)) * 0x01000193) & 0xffffffff
    return f'{h:08x}'

jobs, seen = [], set()
for n, (lid, l) in enumerate(json.load(open(src)).items()):
    texts = [f['ex'] for f in l['forms']] + [u['ex'] for u in l['uses']] + [l['slip']['right']] + [b['answers'][0] for b in l['build']] + [l['speak']['sample']]
    for t in map(plain, texts):
        if t not in seen: seen.add(t); jobs.append((n, lid, t))

rate, SPEED = 24000, dict(a1=0.85, a2=0.88, b1=0.92, b2=0.95, c1=0.98, c2=0.98)
VOICES = [3, 16, 2]  # heart, michael, bella: whisper bilan sinalgan eng tiniq ovozlar
tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
    kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(model=d+'/model.onnx', voices=d+'/voices.bin', tokens=d+'/tokens.txt',
        data_dir=d+'/espeak-ng-data', lexicon=f'{d}/lexicon-us-en.txt'), num_threads=1), silence_scale=1.0))
quiet = lambda sec: np.zeros(int(rate*sec), dtype='float32')

def trim(x):
    loud = np.flatnonzero(np.abs(x) > 0.004)
    return x[max(0, loud[0] - int(rate*0.06)): loud[-1] + int(rate*0.14)]

def lines(text):
    """Suhbat ("— Gap. — Javob.") ikki ovozda, oddiy matn gapma-gap o'qiladi"""
    for turn, t in enumerate(x for x in re.split(r'\s*— ', text) if x):
        k, buf = [], ''
        for s in re.split(r'(?<=[.!?])\s+', t):
            buf = f'{buf} {s}'.strip()
            if len(buf.split()) >= 3: k.append(buf); buf = ''
        if buf: k = k[:-1] + [f'{k[-1]} {buf}'] if k else [buf]
        for s in k: yield turn, s

for i, (n, lid, text) in enumerate(jobs):
    path = f'{out}/{say_id(text)}.mp3'
    if i % total != part - 1 or os.path.exists(path): continue
    v = VOICES[n % 3]; two = (v, 16 if v != 16 else 3); xs = [quiet(.05)]
    for turn, s in lines(text):
        s = s.replace('“', '').replace('”', '').replace('…', '.')
        xs += [trim(np.array(tts.generate(s, sid=two[turn % 2], speed=SPEED[lid[:2]]).samples, dtype='float32')), quiet(.35)]
    x = np.concatenate(xs[:-1] + [quiet(.12)])
    a = np.abs(x); x = x * min(0.11 / np.sqrt(np.mean(x[a > 0.01] ** 2)), 0.95 / a.max())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-', '-b:a', '40k', path], input=x.astype('float32').tobytes(), check=True)
print(part, 'tayyor')
