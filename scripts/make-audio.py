"""Listening audiolarini yaratadi (Kokoro, Apache-2.0). Faqat ishlab chiquvchi uchun.
Usage: python make-audio.py <kokoro-multi-lang-v1_0 dir> <listening.json yoki course.json> <out dir> <test id> [vaqtlar.json]"""
import json, re, sys, subprocess, tempfile, os
import numpy as np, sherpa_onnx, soundfile as sf
d, src, out, tid = sys.argv[1:5]
# Whisper bilan sinalgan: heart 3, bella 2, michael 16, fable 25 eng tiniq. bf_emma va bf_isabella so'z oxirini buzadi.
VOICE = dict(alice=3, emma=3, isabella=2, lily=2, daniel=16, george=25, lewis=16)
data = json.load(open(src))
test = next(t for t in (data['tests'] if isinstance(data, dict) else data) if t['id'] == tid)
def engine(lexicon):
    return sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
        kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(model=d+'/model.onnx', voices=d+'/voices.bin',
            tokens=d+'/tokens.txt', data_dir=d+'/espeak-ng-data', lexicon=f'{d}/lexicon-{lexicon}-en.txt'), num_threads=1),
        silence_scale=1.0))  # odatdagi 0.2 pauzalarni yutib, gaplarni yopishtirib qo'yadi
accent = lambda who: 'us' if VOICE[who] < 20 else 'gb'
tts = {x: engine(x) for x in {accent(w) for w, _ in test['script']}}
# Har gap alohida o'qiladi, orasiga darajaga mos pauza qo'yiladi: (tezlik, gap orasi, gapiruvchi almashganda)
SPEED, GAP, TURN = {'A1': (0.85, 0.9, 1.2), 'A2': (0.9, 0.75, 1.0), 'B1': (0.95, 0.6, 0.9), 'B2': (0.97, 0.5, 0.8)}.get(test['cefr'], (1.0, 0.45, 0.75))

def sentences(text):
    out = []
    for s in re.split(r'(?<=[.!?])\s+', text.strip()):
        # Juda qisqa gap ("Yes.") yolg'iz o'qilsa buziladi, keyingisiga qo'shiladi
        if out and len(out[-1].split()) < 3: out[-1] += ' ' + s
        else: out.append(s)
    return out

def trim(x, rate):
    """Chetdagi sukutni oladi, lekin so'z boshi va oxiri kesilmasligi uchun zaxira qoldiradi"""
    loud = np.flatnonzero(np.abs(x) > 0.004)
    return x[max(0, loud[0] - int(rate*0.08)): loud[-1] + int(rate*0.15)]

rate = 24000
quiet = lambda sec: np.zeros(int(rate*sec), dtype='float32')
parts, marks, pos = [quiet(1)], [], rate
for who, text in test['script']:
    lines = sentences(text)
    for k, line in enumerate(lines):
        x = trim(np.array(tts[accent(who)].generate(line, sid=VOICE[who], speed=SPEED).samples, dtype='float32'), rate)
        marks.append((pos/rate, (pos+len(x))/rate, line))
        parts += [x, quiet(TURN if k == len(lines)-1 else GAP)]
        pos += len(x) + len(parts[-1])
if len(sys.argv) > 5: json.dump(marks, open(sys.argv[5], 'w'))
with tempfile.TemporaryDirectory() as t:
    w = os.path.join(t, 'a.wav'); sf.write(w, np.concatenate(parts), rate)
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',w,'-af','loudnorm=I=-17:TP=-1.5','-ar','24000','-ac','1','-b:a','48k',f'{out}/{tid}.mp3'], check=True)
print(tid, round(sum(map(len, parts))/rate), 's')
