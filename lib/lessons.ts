import data from "../content/lessons.json";
import type { LessonText } from "./lesson";

/** Grammatika mavzularining qisqa darslari, test ID'si bo'yicha */
export const LESSONS = data as unknown as Record<string, LessonText>;
