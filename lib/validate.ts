import { AppError } from "./db";
import type { Question, Skill, TestContent } from "./types";

export const SKILLS: Skill[] = ["listening", "reading", "writing", "speaking", "grammar", "vocabulary"];
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const list = (v: unknown) => (Array.isArray(v) ? v : []);

/** Editordan kelgan testni tozalaydi. `strict` bo'lsa, to'liqligini ham tekshiradi. */
export function cleanContent(skill: Skill, raw: TestContent, strict: boolean): TestContent {
  const need = (ok: unknown, msg: string, n = 0) => { if (strict && !ok) throw new AppError(msg, 400, { n }); };
  const tips = list(raw.tips).map((t) => text(t, 300)).filter(Boolean).slice(0, 6);
  if (skill === "writing") {
    const prompt = text(raw.prompt, 5000);
    need(prompt, "Writing topshirig'i matnini yozing.");
    const min = Number(raw.minWords), model = text(raw.model, 5000);
    return { prompt, task: raw.task === 1 ? 1 : 2, minWords: min > 0 && min <= 1000 ? Math.round(min) : 250, tips, ...(raw.table ? { table: raw.table } : {}), ...(model ? { model } : {}) };
  }
  const questions = list(raw.questions).slice(0, 60).map((x, i): Question => {
    const prompt = text(x?.prompt, 1000);
    need(prompt, "{n}-savol matni bo'sh.", i + 1);
    if (skill === "speaking") {
      const s = Number(x.seconds), p = Number(x.prep);
      return { prompt, seconds: s >= 10 && s <= 180 ? Math.round(s) : 60, ...(p > 0 ? { prep: Math.min(120, Math.round(p)) } : {}) };
    }
    const options = [...new Set(list(x.options).map((o) => text(o, 500)).filter(Boolean))].slice(0, 12);
    const answer = list(x.answer).map((a) => text(a, 500)).filter(Boolean).slice(0, 10);
    need(answer.length, "{n}-savolning to'g'ri javobi belgilanmagan.", i + 1);
    if (options.length) {
      need(options.length > 1, "{n}-savolda kamida 2 ta variant bo'lishi kerak.", i + 1);
      need(answer.length === 1 && options.includes(answer[0]), "{n}-savolning to'g'ri javobi variantlar ichida yo'q.", i + 1);
    }
    return { prompt, answer, explain: text(x.explain, 1000), ...(text(x.section, 500) ? { section: text(x.section, 500) } : {}), ...(options.length ? { options } : {}) };
  });
  need(questions.length, "Kamida bitta savol qo'shing.");
  if (skill === "speaking") return { questions, tips, cue: text(raw.cue, 2000) || undefined, part: raw.part };
  const passage = text(raw.passage, 20000), audio = text(raw.audio, 200), passageEn = skill === "grammar" ? text(raw.passageEn, 20000) : "";
  if (skill === "reading") need(passage, "Reading matnini kiriting.");
  if (skill === "listening") need(audio, "Listening uchun audio fayl yuklang.");
  return { questions, tips, ...(passage ? { passage } : {}), ...(passageEn ? { passageEn } : {}), ...(skill === "listening" && /^\/audio\/[\w-]+\.mp3$|^db$/.test(audio) ? { audio } : {}), ...(raw.transcript ? { transcript: text(raw.transcript, 20000) } : {}) };
}

/** O'quvchiga test topshirilmasdan oldin javoblar, audio matni va namuna yuborilmaydi. */
export function hideAnswers(c: TestContent): TestContent {
  const { transcript: _t, model: _m, ...rest } = c;
  return { ...rest, questions: c.questions?.map(({ answer: _a, explain: _e, ...x }) => x) };
}
