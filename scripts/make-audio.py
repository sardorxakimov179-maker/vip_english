"""Listening audiolarini yaratadi (Kokoro, Apache-2.0). Faqat ishlab chiquvchi uchun.
Usage: python make-audio.py <kokoro-multi-lang-v1_0 dir> <listening.json> <out dir> <test id>"""
import json, sys, subprocess, tempfile, os
import numpy as np, sherpa_onnx, soundfile as sf
d, src, out, tid = sys.argv[1:5]
VOICE = dict(alice=20, emma=21, isabella=22, lily=23, daniel=24, george=26, lewis=27)
tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
    kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(model=d+'/model.onnx', voices=d+'/voices.bin',
        tokens=d+'/tokens.txt', data_dir=d+'/espeak-ng-data', lexicon=d+'/lexicon-gb-en.txt'), num_threads=1)))
test = next(t for t in json.load(open(src)) if t['id'] == tid)
parts = []
for who, text in test['script']:
    a = tts.generate(text, sid=VOICE[who], speed={'A1':0.78,'A2':0.85,'B1':0.92,'B2':0.95}.get(test['cefr'],1.0))
    parts += [np.array(a.samples, dtype='float32'), np.zeros(int(a.sample_rate*0.55), dtype='float32')]
with tempfile.TemporaryDirectory() as t:
    w = os.path.join(t, 'a.wav'); sf.write(w, np.concatenate(parts), a.sample_rate)
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',w,'-ac','1','-b:a','56k',f'{out}/{tid}.mp3'], check=True)
print(tid, round(sum(map(len, parts))/a.sample_rate), 's')
