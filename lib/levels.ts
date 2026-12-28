import { key } from "./i18n";

export const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type Cefr = (typeof LEVELS)[number];
export const isLevel = (v: unknown): v is Cefr => LEVELS.includes(v as Cefr);
export const LEVEL_INFO: Record<Cefr, { name: string; about: string }> = {
  A1: { name: key("Boshlang'ich"), about: key("Endi boshladim, oddiy so'zlarni bilaman") },
  A2: { name: key("Asosiy"), about: key("O'zim va kundalik hayot haqida gapira olaman") },
  B1: { name: key("O'rta"), about: key("Tanish mavzularda bemalol tushunaman") },
  B2: { name: key("O'rtadan yuqori"), about: key("Ko'p mavzuda erkin gaplashaman, IELTS'ga tayyorlanaman") },
  C1: { name: key("Yuqori"), about: key("Murakkab matn va ma'ruzalarni tushunaman") },
  C2: { name: key("Mukammal"), about: key("Deyarli ona tilimdek bilaman") },
};
