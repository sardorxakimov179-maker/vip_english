"use client";
/**
 * Yozilgan ovozni eshitish uchun tayyorlaydi: past ovozni ko'taradi, shovqinning past gumbirlashini oladi.
 * Asl yozuv bazada o'zgarmaydi. Telefon formatni ocholmasa, asl fayl qaytadi.
 */
export async function louder(blob: Blob): Promise<Blob> {
  try {
    const RATE = 24000, raw = await blob.arrayBuffer();
    const src = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(raw);
    const ch = src.getChannelData(0), frame = Math.round(src.sampleRate * 0.05), levels: number[] = [];
    // Bir qulog'i bo'sh stereo yozuvlar uchun eng baland kanal emas, hamma kanal yig'indisi olinadi
    const others = Array.from({ length: src.numberOfChannels - 1 }, (_, i) => src.getChannelData(i + 1));
    for (let i = 0; i + frame <= ch.length; i += frame) {
      let sum = 0;
      for (let j = i; j < i + frame; j++) { let v = ch[j]; for (const o of others) v += o[j]; sum += v * v; }
      levels.push(Math.sqrt(sum / frame));
    }
    // Gapirilgan qismning balandligi: jimjitlik hisobga olinmaydi
    const speech = levels.sort((a, b) => a - b)[Math.floor(levels.length * 0.85)] ?? 0;
    if (speech < 0.0005) return blob;
    const gain = Math.min(25, Math.max(1, 0.14 / speech));
    const ctx = new OfflineAudioContext(1, Math.ceil(src.duration * RATE), RATE);
    const node = ctx.createBufferSource(), cut = ctx.createBiquadFilter();
    node.buffer = src; cut.type = "highpass"; cut.frequency.value = 90;
    if (src.numberOfChannels > 1) {
      const split = ctx.createChannelSplitter(src.numberOfChannels);
      node.connect(split);
      for (let i = 0; i < src.numberOfChannels; i++) split.connect(cut, i);
    } else node.connect(cut);
    cut.connect(ctx.destination); node.start();
    const out = (await ctx.startRendering()).getChannelData(0);
    const wav = new DataView(new ArrayBuffer(44 + out.length * 2));
    const text = (at: number, s: string) => [...s].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)));
    text(0, "RIFF"); wav.setUint32(4, 36 + out.length * 2, true); text(8, "WAVEfmt "); wav.setUint32(16, 16, true);
    wav.setUint16(20, 1, true); wav.setUint16(22, 1, true); wav.setUint32(24, RATE, true); wav.setUint32(28, RATE * 2, true);
    wav.setUint16(32, 2, true); wav.setUint16(34, 16, true); text(36, "data"); wav.setUint32(40, out.length * 2, true);
    for (let i = 0; i < out.length; i++) {
      const v = out[i] * gain, a = Math.abs(v);
      // 0.7 dan baland joylar yumshoq cheklanadi, xirillamaydi
      const safe = a <= 0.7 ? v : Math.sign(v) * (0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28));
      wav.setInt16(44 + i * 2, safe * 32767, true);
    }
    return new Blob([wav.buffer], { type: "audio/wav" });
  } catch { return blob; }
}

/** Mikrofonni ochadi. Aks-sado filtri o'chiq: u iPhone'da ovozni juda pasaytirib yuborishi mumkin. */
export const openMic = () => navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
export const recorder = (stream: MediaStream) => new MediaRecorder(stream, { mimeType: ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t)), audioBitsPerSecond: 48000 });

/** Yozish paytida ovoz balandligini 0..1 oralig'ida bildirib turadi */
export function meter(stream: MediaStream, onLevel: (v: number) => void) {
  try {
    const ctx = new AudioContext(), an = ctx.createAnalyser(), buf = new Float32Array(1024);
    an.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(an); void ctx.resume();
    const t = setInterval(() => { an.getFloatTimeDomainData(buf); onLevel(ctx.state === "running" ? Math.sqrt(buf.reduce((s, x) => s + x * x, 0) / buf.length) : -1); }, 100);
    return () => { clearInterval(t); if (ctx.state !== "closed") void ctx.close().catch(() => {}); };
  } catch { return () => {}; }
}
