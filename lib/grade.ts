import type { Cefr } from "./levels";
import type { Mark, Question } from "./types";

/** Farq qilmaydi: katta-kichik harf, tinish belgisi, artikl, 1,500 va 1500, part-time va part time, 7pm va 7 pm */
export function normalize(s: string) {
  return s.toLowerCase().replace(/[’‘`ʻʼ]/g, "'").replace(/(\d)[, ](?=\d{3}(?!\d))/g, "$1").replace(/[£$€%.,!?;:"“”]/g, " ")
    .replace(/(\w)[-–—](?=\w)/g, "$1 ").replace(/(\d)(?=[a-z])/g, "$1 ").replace(/\s+/g, " ").trim().replace(/^(the|a|an) (?=.)/, "");
}

export function gradeAnswers(questions: Question[], answers: Record<string, string>) {
  const marks: Mark[] = questions.map((q, i) => {
    const given = String(answers[i] ?? "").trim();
    const ok = given !== "" && (q.answer ?? []).some((a) =>
      q.options ? a === given : normalize(a) === normalize(given));
    return { given, ok, answer: (q.answer ?? [])[0] ?? "", explain: q.explain ?? "" };
  });
  const correct = marks.filter((m) => m.ok).length;
  return { marks, correct, total: questions.length };
}

/** IELTS'da 40 savoldan olingan ball bo'yicha umumiy jadval. Qisqa testda faqat taxmin. */
// Oson testdan yuqori band chiqmasin: har daraja o'zi mos keladigan band bilan cheklanadi
const TOP: Record<Cefr, number | null> = { A1: null, A2: null, B1: 5, B2: 6.5, C1: 8, C2: 9 };
export function estimateBand(correct: number, total: number, cefr: Cefr) {
  const top = TOP[cefr];
  if (!total || top === null) return null;
  const raw = (correct / total) * 40;
  const table: [number, number][] = [[39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5],
    [23, 6], [19, 5.5], [15, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5]];
  return Math.min(top, table.find(([min]) => raw >= min)?.[1] ?? 2);
}

export const validBand = (n: unknown): n is number =>
  typeof n === "number" && n >= 0 && n <= 9 && Number.isInteger(n * 2);

export const wordCount = (s: string) => s.trim().split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).length;
