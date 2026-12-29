import names from "../content/names.json";
import { EN as TEXTS } from "./en";

/** Ekran matnlari, dasturdagi hafta va unit nomlari */
export const EN: Record<string, string> = { ...names.en, ...TEXTS };

export type Lang = "uz" | "en";
export type Vars = Record<string, string | number>;
export const isLang = (v: unknown): v is Lang => v === "uz" || v === "en";

/** Keyin tarjima qilinadigan matnni belgilaydi: test shu orqali inglizchasi borligini tekshiradi */
export const key = (s: string) => s;

/**
 * Matnning kaliti uning o'zbekchasi, inglizchasi lib/en.ts da. Lug'atda yo'q matn (masalan, o'qituvchi yozgan nom) o'zicha qaytadi.
 * {nom} o'rniga qiymat qo'yiladi. Inglizchasi "birlik|ko'plik" bo'lsa, {n} ga qarab tanlanadi.
 */
export function say(lang: Lang, text: string, v: Vars = {}) {
  let s = text;
  if (lang === "en" && Object.hasOwn(EN, text)) { const [one, many = one] = EN[text].split("|"); s = Number(v.n) === 1 ? one : many; }
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (Object.hasOwn(v, k) ? String(v[k]) : m));
}

const MONTHS = {
  uz: ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
export const dayMonth = (lang: Lang, day: number, month: number) => `${day}${lang === "uz" ? "-" : " "}${MONTHS[lang][month]}`;
