import course from "../content/course.json";
import type { Cefr } from "./levels";
import type { Skill, Test, TestContent } from "./types";

type Raw = { id: string; cefr: string; title: string; minutes: number; skill: string; script?: string[][] } & TestContent;

/** Ilova bilan kelgan testlar: 12 haftalik dastur, hafta va ko'nikma tartibida */
export function seedTests(): Test[] {
  return (course.tests as unknown as Raw[]).map(({ id, cefr, title, minutes, script, skill, ...content }): Test => ({
    id, title, skill: skill as Skill, cefr: cefr as Cefr, level: "", minutes, source: "seed", status: "published",
    content: script ? { ...content, audio: `/audio/${id}.mp3`, transcript: script.map((s) => s[1]).join("\n") } : content,
  }));
}
