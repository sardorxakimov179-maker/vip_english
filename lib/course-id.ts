import type { Cefr } from "./levels";

/** Dastur testining belgisi: b1-03-r = B1, 3-hafta, Reading; b1-exam = daraja imtihoni */
export const COURSE_ID = /^(a1|a2|b1|b2|c1|c2)-(?:(\d\d)-([gvrlswq])|exam)$/;

/** Hafta raqami, imtihonda `week` yo'q. O'qituvchi yoki AI tuzgan testlarda null. */
export function courseId(id: string) {
  const m = COURSE_ID.exec(id);
  return m && { level: m[1].toUpperCase() as Cefr, week: m[2] ? Number(m[2]) : null, quiz: m[3] === "q", exam: !m[2] };
}
/** Haftalik test va imtihon: javoblar faqat topshirgandan keyin tekshiriladi */
export const isFinal = (id: string) => { const c = courseId(id); return !!c && (c.quiz || c.exam); };

/** Ish bajarilgan sanaladigan natija va imtihondan o'tish chegarasi, foizda */
export const PASS = 60, EXAM_PASS = 75;
