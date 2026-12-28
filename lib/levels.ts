export const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type Cefr = (typeof LEVELS)[number];
export const isLevel = (v: unknown): v is Cefr => LEVELS.includes(v as Cefr);
export const LEVEL_INFO: Record<Cefr, { name: string; about: string }> = {
  A1: { name: "Boshlang'ich", about: "Endi boshladim, oddiy so'zlarni bilaman" },
  A2: { name: "Asosiy", about: "O'zim va kundalik hayot haqida gapira olaman" },
  B1: { name: "O'rta", about: "Tanish mavzularda bemalol tushunaman" },
  B2: { name: "O'rtadan yuqori", about: "Ko'p mavzuda erkin gaplashaman, IELTS'ga tayyorlanaman" },
  C1: { name: "Yuqori", about: "Murakkab matn va ma'ruzalarni tushunaman" },
  C2: { name: "Mukammal", about: "Deyarli ona tilimdek bilaman" },
};
