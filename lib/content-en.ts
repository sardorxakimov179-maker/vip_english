import en from "../content/en.json";
import type { Mark, Question, TestContent } from "./types";

// Faqat serverda ishlatiladi: izohlarda javoblar bor, ular topshirishdan oldin telefonga bormasin
const D = en as Record<string, string>;
const say = (s: string) => D[s] ?? s;

/** "1–3-savollar. To'g'ri javobni tanlang." kabi ko'rsatma */
export function section(s: string) {
  const m = /^(\d+)(?:–(\d+))?-savol(?:lar)?\. (.+)$/.exec(s);
  return m && D[m[3]] ? `Question${m[2] ? `s ${m[1]}–${m[2]}` : ` ${m[1]}`}. ${D[m[3]]}` : say(s);
}

/** Tayyor testdagi ko'rsatma, qoida, maslahat va izohlar inglizchada. O'qituvchi yoki AI yozganlari o'zicha qoladi. */
export function inEnglish<T extends { content: TestContent; marks: Mark[] | null }>(a: T): T {
  const q = (x: Question): Question => ({ ...x, ...(x.section ? { section: section(x.section) } : {}), ...(x.explain ? { explain: say(x.explain) } : {}) });
  return { ...a, content: { ...a.content, ...(a.content.passageEn ? { passage: a.content.passageEn } : {}), tips: a.content.tips?.map(say), questions: a.content.questions?.map(q) }, marks: a.marks?.map((m) => ({ ...m, explain: say(m.explain) })) ?? null };
}
