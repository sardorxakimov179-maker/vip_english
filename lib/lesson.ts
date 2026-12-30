/** Dars matni ikki tilda: o'zbekcha va inglizcha */
export interface Two { uz: string; en: string }
/** Formula bo'lagi: s ega, h yordamchi so'z, v fe'l, o qolgani. Uchinchisi o'zbekcha so'zning inglizchasi. */
export type Part = ["s" | "h" | "v" | "o", string, string?];
/** `ex` ichida *yordamchi so'z* va _fe'l_ ajratib ko'rsatiladi */
export interface Form { sign?: "+" | "-" | "?"; tab?: Two; parts: Part[]; ex: string; tr: string }
export interface Video { id: string; title?: string; by?: string; lang?: "uz" | "en" }
/** Tayyor darslarda hamma qism bor. O'qituvchi bo'sh qoldirgan qism darsda chiqmaydi. */
export interface LessonText {
  hook?: { ask: Two; options: string[]; answer: string; why: Two };
  forms: Form[]; uses: (Two & { ex: string; tr: string })[];
  slip?: { wrong: string; right: string; why: Two };
  build: { uz: string; answers: string[]; words: string[] }[];
  speak?: Two & { sample: string }; video?: Video;
}

export const plain = (s: string) => s.replace(/[*_]/g, "");
/** Misolning ovozi: fayl nomi gapning o'zidan chiqadi (scripts/make-say.py ham shunday hisoblaydi) */
export function sayId(text: string) {
  let h = 0x811c9dc5;
  for (const c of plain(text)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}
export const sayUrl = (text: string) => `/audio/say/${sayId(text)}.mp3`;
/** Darsda eshittiriladigan hamma gaplar */
export const spoken = (l: LessonText) => [...new Set([...l.forms.map((f) => f.ex), ...l.uses.map((u) => u.ex), l.slip?.right ?? "", ...l.build.map((b) => b.answers[0]), l.speak?.sample ?? ""].map(plain).filter(Boolean))];

/** Dasturdagi grammatika mashqi: oldidan dars ochiladi */
export const isLesson = (id: string) => /^[abc][12]-\d\d-g$/.test(id);

/** YouTube havolasidan video belgisi. Havola noto'g'ri bo'lsa, null. */
export function youtubeId(url: string) {
  const s = url.trim(), m = /^(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:shorts\/|embed\/|live\/|watch\?(?:[^#\s]*&)?v=))([\w-]{11})(?![\w-])/.exec(s);
  return m?.[1] ?? (/^[\w-]{11}$/.test(s) ? s : null);
}
