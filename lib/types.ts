import type { Cefr } from "./levels";

export type Skill = "listening" | "reading" | "writing" | "speaking" | "grammar" | "vocabulary";
/** Javoblari avtomatik tekshiriladigan turlar. Writing va Speaking'ni o'qituvchi baholaydi. */
export const isAuto = (s: Skill) => s !== "writing" && s !== "speaking";
export type Role = "teacher" | "student";

export interface Question {
  section?: string;
  prompt: string;
  options?: string[];
  answer?: string[];
  explain?: string;
  /** Speaking */
  seconds?: number;
  prep?: number;
}
export interface TableData { caption: string; head: string[]; rows: string[][] }
export interface TestContent {
  /** Reading matni yoki Grammar qoidasi */
  passage?: string;
  /** Qoidaning inglizchasi */
  passageEn?: string;
  audio?: string;
  transcript?: string;
  questions?: Question[];
  prompt?: string;
  table?: TableData;
  task?: number;
  minWords?: number;
  /** Writing: namuna javob, topshirilgandan keyin ko'rinadi */
  model?: string;
  /** Imtihon: har bo'limdan nechta savol tushadi */
  pick?: number[];
  part?: number;
  cue?: string;
  tips?: string[];
}
export interface Test {
  id: string; title: string; skill: Skill; cefr: Cefr; level: string; minutes: number;
  source: "seed" | "ai" | "own"; status: "draft" | "published" | "hidden"; archived?: boolean; edited?: boolean; content: TestContent;
}
export interface Mark { given: string; ok: boolean; answer: string; explain: string }
export interface AiReview {
  band: number;
  criteria: { name: string; band: number; comment: string }[];
  errors: { wrong: string; right: string; why: string }[];
  summary: string;
  /** Faqat o'qituvchiga: mustaqillik haqida */
  authorship?: string;
  questions?: string[];
  transcript?: string;
}
/** Ish qanday bajarilgani haqidagi belgilar */
export interface Signals { v: 1; away: number; awaySec: number; pastes: number; typed: number; bulk: number; uploads: number; resumed: number }
export interface Integrity { level: "ok" | "check" | "risk"; reasons: string[] }
export interface AiReport { at: string; summary: string; independence: string; strengths: string[]; weaknesses: string[]; advice: string[]; questions: string[] }
