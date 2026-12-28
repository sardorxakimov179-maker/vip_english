import { AppError } from "./db";
import type { Question, Skill, TestContent } from "./types";

export const SKILLS: Skill[] = ["listening", "reading", "writing", "speaking"];
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const list = (v: unknown) => (Array.isArray(v) ? v : []);

/** Editordan kelgan testni tozalaydi. `strict` bo'lsa, to'liqligini ham tekshiradi. */
export function cleanContent(skill: Skill, raw: TestContent, strict: boolean): TestContent {
  const need = (ok: unknown, msg: string) => { if (strict && !ok) throw new AppError(msg); };
  const tips = list(raw.tips).map((t) => text(t, 300)).filter(Boolean).slice(0, 6);
  if (skill === "writing") {
    const prompt = text(raw.prompt, 5000);
    need(prompt, "Writing topshirig'i matnini yozing.");
    const min = Number(raw.minWords);
    return { prompt, task: raw.task === 1 ? 1 : 2, minWords: min > 0 && min <= 1000 ? Math.round(min) : 250, tips, ...(raw.table ? { table: raw.table } : {}) };
  }
  const questions = list(raw.questions).slice(0, 60).map((x, i): Question => {
    const prompt = text(x?.prompt, 1000);
    need(prompt, `${i + 1}-savol matni bo'sh.`);
    if (skill === "speaking") {
      const s = Number(x.seconds), p = Number(x.prep);
      return { prompt, seconds: s >= 10 && s <= 180 ? Math.round(s) : 60, ...(p > 0 ? { prep: Math.min(120, Math.round(p)) } : {}) };
    }
    const options = [...new Set(list(x.options).map((o) => text(o, 500)).filter(Boolean))].slice(0, 12);
    const answer = list(x.answer).map((a) => text(a, 500)).filter(Boolean).slice(0, 10);
    need(answer.length, `${i + 1}-savolning to'g'ri javobi belgilanmagan.`);
    if (options.length) {
      need(options.length > 1, `${i + 1}-savolda kamida 2 ta variant bo'lishi kerak.`);
      need(answer.length === 1 && options.includes(answer[0]), `${i + 1}-savolning to'g'ri javobi variantlar ichida yo'q.`);
    }
    return { prompt, answer, explain: text(x.explain, 1000), ...(text(x.section, 500) ? { section: text(x.section, 500) } : {}), ...(options.length ? { options } : {}) };
  });
  need(questions.length, "Kamida bitta savol qo'shing.");
  if (skill === "speaking") return { questions, tips, cue: text(raw.cue, 2000) || undefined, part: raw.part };
  const passage = text(raw.passage, 20000), audio = text(raw.audio, 200);
  if (skill === "reading") need(passage, "Reading matnini kiriting.");
  if (skill === "listening") need(audio, "Listening uchun audio fayl yuklang.");
  return { questions, tips, ...(passage ? { passage } : {}), ...(skill === "listening" && /^\/audio\/[\w-]+\.mp3$|^db$/.test(audio) ? { audio } : {}), ...(raw.transcript ? { transcript: text(raw.transcript, 20000) } : {}) };
}

/** O'quvchiga test topshirilmasdan oldin javoblar va audio matni yuborilmaydi. */
export function hideAnswers(c: TestContent): TestContent {
  const { transcript: _t, ...rest } = c;
  return { ...rest, questions: c.questions?.map(({ answer: _a, explain: _e, ...x }) => x) };
}
