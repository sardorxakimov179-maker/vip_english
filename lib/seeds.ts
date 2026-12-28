import listening from "../content/listening.json";
import reading from "../content/reading.json";
import writing from "../content/writing.json";
import speaking from "../content/speaking.json";
import type { Cefr } from "./levels";
import type { Skill, Test, TestContent } from "./types";

type Raw = { id: string; cefr: string; title: string; level: string; minutes: number; script?: string[][] } & TestContent;

export function seedTests(): Test[] {
  const make = (skill: Skill, list: unknown) => (list as Raw[]).map(({ id, cefr, title, level, minutes, script, ...content }): Test => ({
    id, title, skill, cefr: cefr as Cefr, level, minutes, source: "seed", status: "published",
    content: script ? { ...content, audio: `/audio/${id}.mp3`, transcript: script.map((s) => s[1]).join("\n") } : content,
  }));
  return [...make("listening", listening), ...make("reading", reading), ...make("writing", writing), ...make("speaking", speaking)];
}
