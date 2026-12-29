import { wordCount } from "./grade";
import { say, type Lang, type Vars } from "./i18n";
import { isAuto, type Integrity, type Signals, type Skill } from "./types";

const KEYS = ["away", "awaySec", "pastes", "typed", "bulk", "uploads", "resumed"] as const;

/** Telefondan kelgan yangi belgilarni avvalgilariga qo'shadi */
export function addSignals(old: Partial<Signals> | null, delta: unknown): Signals {
  const d = (delta && typeof delta === "object" ? delta : {}) as Record<string, unknown>;
  const out = { v: 1 } as Signals;
  for (const k of KEYS) {
    const n = Number(d[k]);
    out[k] = Math.min(1e6, (old?.[k] ?? 0) + (n > 0 && Number.isFinite(n) ? Math.min(Math.round(n), 1e5) : 0));
  }
  return out;
}

interface Work { skill: Skill; seconds: number; signals: Partial<Signals> | null; essay?: string | null; correct?: number | null; total?: number | null }

/**
 * Ish mustaqil bajarilganini ko'rsatuvchi belgilar. Bu isbot emas: boshqa telefondan qarab
 * yozilgan matnni ilova ko'rmaydi, qo'ng'iroq kelgani uchun chiqish esa aybsiz bo'lishi mumkin.
 * Kuzatuvdan oldingi eski ishlar uchun null.
 */
export function assess(w: Work, lang: Lang = "uz"): Integrity | null {
  const s = w.signals;
  if (s?.v !== 1) return null;
  const reasons: string[] = [];
  let points = 0;
  const flag = (p: number, text: string, v?: Vars) => { points += p; reasons.push(say(lang, text, v)); };
  const mins = Math.max(1, Math.round((s.awaySec ?? 0) / 60));

  if (s.pastes) flag(s.pastes > 1 ? 3 : 2, "Tayyor matn qo'yishga {n} marta uringan", { n: s.pastes });
  if ((s.away ?? 0) >= 3 || (s.awaySec ?? 0) >= 60) flag((s.away ?? 0) >= 6 || (s.awaySec ?? 0) >= 300 ? 2 : 1, "Ish paytida ilovadan {n} marta chiqqan, jami {mins} daqiqacha", { n: s.away ?? 0, mins });
  if (s.uploads) flag(1, "{n} ta javobni ilovada yozmay, tayyor fayl qilib yuklagan", { n: s.uploads });

  if (w.skill === "writing") {
    const text = w.essay ?? "", words = wordCount(text);
    if (words >= 25) {
      const wpm = Math.round(words / Math.max(w.seconds / 60, 0.25));
      if (wpm > 50) flag(3, "Juda tez yozilgan: daqiqasiga {n} so'z", { n: wpm });
      else if (wpm > 35) flag(2, "Tez yozilgan: daqiqasiga {n} so'z", { n: wpm });
      if ((s.typed ?? 0) < text.length * 0.6) flag(3, "Matnning katta qismi harfma-harf terilmagan");
    }
  } else if (isAuto(w.skill) && w.total) {
    // Grammar va so'z savollari qisqa: ularga matn o'qish shart emas
    if (w.seconds < w.total * (w.skill === "reading" || w.skill === "listening" ? 5 : 3) && (w.correct ?? 0) / w.total >= 0.8) flag(2, "Juda tez va deyarli xatosiz: {total} savolga {n} soniya", { total: w.total, n: w.seconds });
  }
  return { level: points >= 3 ? "risk" : points > 0 ? "check" : "ok", reasons };
}
