"use client";
import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { dayMonth, isLang, say, type Lang, type Vars } from "./i18n";
import type { Skill } from "./types";

interface WebApp {
  initData: string; colorScheme: "light" | "dark"; version: string;
  ready(): void; expand(): void; isVersionAtLeast(v: string): boolean;
  openLink(url: string): void; openTelegramLink(url: string): void;
  setHeaderColor(c: string): void; setBackgroundColor(c: string): void; setBottomBarColor?(c: string): void;
  enableClosingConfirmation(): void; disableClosingConfirmation(): void; disableVerticalSwipes?(): void;
  onEvent(e: string, f: () => void): void; offEvent(e: string, f: () => void): void;
  BackButton: { show(): void; hide(): void; onClick(f: () => void): void; offClick(f: () => void): void };
  HapticFeedback: { notificationOccurred(t: string): void; impactOccurred(style: string): void; selectionChanged(): void };
}
export const wa = () => (typeof window === "undefined" ? undefined : (window as unknown as { Telegram?: { WebApp?: WebApp } }).Telegram?.WebApp);

/* ---------- til va ko'rinish ---------- */

export type Theme = "auto" | "light" | "dark";
export interface Prefs { lang: Lang; theme: Theme; unsaved?: boolean }
const START: Prefs = { lang: "uz", theme: "auto" }, STORE = "vip-prefs"; // app/layout.tsx ham shu nomdan o'qiydi
let prefs = START;
if (typeof window !== "undefined") try {
  const p = JSON.parse(localStorage.getItem(STORE) ?? "{}");
  prefs = { lang: isLang(p.lang) ? p.lang : "uz", theme: p.theme === "light" || p.theme === "dark" ? p.theme : "auto", unsaved: !!p.unsaved };
} catch { /* xotira yopiq */ }

const subs = new Set<() => void>();
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const usePrefs = () => useSyncExternalStore(subscribe, () => prefs, () => START);
/** Ekrandagi matn: o'zbekchasi yoziladi, inglizcha tanlangan bo'lsa tarjimasi chiqadi */
export const tr = (text: string, v?: Vars) => say(prefs.lang, text, v);
/** Ikki tilda yozilgan matnning tanlangan tildagisi */
export const pick = (t: { uz: string; en: string }) => t[prefs.lang];
export const isDark = () => (prefs.theme === "auto" ? (wa()?.initData ? wa()!.colorScheme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches) : prefs.theme === "dark");
/** Telefonda "harakatni kamaytirish" yoqilgan */
export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function applyTheme() {
  const dark = isDark(), bg = dark ? "#0f1420" : "#f2f4f8", w = wa();
  document.documentElement.dataset.theme = dark ? "dark" : "light"; document.documentElement.lang = prefs.lang;
  if (!w?.initData || !w.isVersionAtLeast("6.1")) return;
  w.setHeaderColor(bg); w.setBackgroundColor(bg);
  if (w.isVersionAtLeast("7.10")) w.setBottomBarColor?.(bg);
}

/** Telegram yoki telefon mavzusi almashganda ham chaqiriladi */
export const refreshPrefs = () => put({});
function put(p: Partial<Prefs>) {
  prefs = { ...prefs, ...p };
  try { localStorage.setItem(STORE, JSON.stringify(prefs)); } catch { /* xotira yopiq */ }
  applyTheme(); subs.forEach((f) => f());
}
let saving: Promise<unknown> = Promise.resolve();
/** Hisobga ham yoziladi: boshqa qurilmada va bot xabarlarida shunday bo'ladi */
const savePrefs = () => (saving = saving.catch(() => {}).then(async () => {
  const { lang, theme } = prefs;
  await api("prefs", { lang, theme });
  if (prefs.lang === lang && prefs.theme === theme) put({ unsaved: false });
}));
/** Ilova ochilganda hisobdagi sozlama qo'llanadi. Internetsiz o'zgartirilgani bo'lsa, u serverga yuboriladi. */
export function syncPrefs({ lang, theme }: Prefs) {
  if (prefs.unsaved) savePrefs().catch(() => {}); else if (lang !== prefs.lang || theme !== prefs.theme) put({ lang, theme });
}

/** Foydalanuvchi sozlamani o'zgartirdi. `at` berilsa, yangi rang bosilgan joydan doira bo'lib yoyiladi. */
export function setPrefs(p: Partial<Prefs>, at?: { x: number; y: number }) {
  const change = () => put({ ...p, unsaved: true });
  setTimeout(() => savePrefs().catch(() => {}), 400);
  if (!at || still() || !document.startViewTransition) return change();
  const { x, y } = at, r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(() => flushSync(change)).ready.then(() => document.documentElement.animate(
    { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] }, { duration: 420, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" })).catch(() => {});
}

/* ---------- server ---------- */

function auth() {
  const d = wa()?.initData;
  if (d) return `tma ${d}`;
  if (process.env.NODE_ENV === "development") return `dev ${new URLSearchParams(location.search).get("dev") ?? "2"}`;
  return "";
}
export const inTelegram = () => auth() !== "";

async function request(url: string, init: RequestInit = {}) {
  let r: Response;
  try { r = await fetch(url, { ...init, headers: { ...init.headers, authorization: auth() } }); }
  catch { throw new Error(tr("Internet aloqasi yo'q. Ulanishni tekshirib, qayta urinib ko'ring.")); }
  if (!r.ok) {
    const j = await r.json().catch(() => null);
    throw Object.assign(new Error(tr(j?.key ?? j?.error ?? "Server javob bermadi. Birozdan keyin qayta urinib ko'ring.", j?.vars)), { status: r.status });
  }
  return r;
}

/** Yuklangan ro'yxatlar: orqaga qaytilganda ekran bo'sh turmaydi, yangisi orqa fonda keladi. Biror narsa o'zgartirilsa, tozalanadi. */
export const cache = new Map<string, { at: number; data: unknown }>();
let edits = 0;
/** Shu paytgacha nechta o'zgartirish bo'lgan: undan oldin so'ralgan ro'yxat eskirgan, u saqlab qo'yilmaydi */
export const changes = () => edits;
const READ = /^(home|course|tests?|units?|words|rating|lesson|formulas|group|student|assignment|archive|attempt|chat|cleanList|queue|\w+Prompt)$/;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function api<T = any>(action: string, input: object = {}, keepalive = false): Promise<T> {
  const r = await request("/api/rpc", { method: "POST", keepalive, headers: { "content-type": "application/json" }, body: JSON.stringify({ action, ...input }) });
  if (/^(start|save|check|lessonDone)$/.test(action)) cache.delete("home{}"); else if (!READ.test(action)) { edits++; cache.clear(); }
  return r.json();
}
export async function upload(url: string, blob: Blob) {
  if (blob.size > 4 * 1024 * 1024) throw new Error(tr("Fayl 4 MB dan katta. Qisqaroq yoki siqilgan audio tanlang."));
  return request(url, { method: "POST", body: blob, headers: { "content-type": blob.type || "audio/mpeg" } });
}
export const media = async (url: string) => (await request(url)).blob();

export async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const t = document.createElement("textarea");
    t.value = text; t.style.cssText = "position:fixed;opacity:0"; document.body.append(t); t.select();
    const ok = document.execCommand("copy"); t.remove(); return ok;
  }
}
export const openLink = (url: string) => { const w = wa(); if (w?.initData) w.openLink(url); else window.open(url, "_blank", "noopener"); };
export function share(url: string, text: string) {
  const link = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  const w = wa(); if (w?.initData) w.openTelegramLink(link); else window.open(link, "_blank", "noopener");
}

/* ---------- yozilishi ---------- */

export const SKILL: Record<Skill, string> = { grammar: "Grammar", vocabulary: "Vocabulary", listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking" };
export const SKILL_LIST: Skill[] = ["grammar", "vocabulary", "reading", "listening", "speaking", "writing"];
export function duration(s: number) {
  const m = Math.round(s / 60), h = Math.floor(m / 60);
  if (s > 0 && m < 1) return tr("1 daqiqadan kam");
  return [h && tr("{n} soat", { n: h }), (m % 60 || !h) && tr("{n} daqiqa", { n: m % 60 })].filter(Boolean).join(" ");
}
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const DAYS = { uz: ["Yak", "Dush", "Sesh", "Chor", "Pay", "Jum", "Shan"], en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] };
export const weekday = (d: string) => DAYS[prefs.lang][new Date(`${d}T12:00:00`).getDay()];
export function when(d: string | Date) {
  const x = new Date(d), t = `${String(x.getHours()).padStart(2, "0")}:${String(x.getMinutes()).padStart(2, "0")}`;
  const mid = (y: Date) => new Date(y.getFullYear(), y.getMonth(), y.getDate()).getTime();
  const diff = Math.round((mid(x) - mid(new Date())) / 864e5);
  return `${diff === 0 ? tr("bugun") : diff === 1 ? tr("ertaga") : diff === -1 ? tr("kecha") : dayMonth(prefs.lang, x.getDate(), x.getMonth())}, ${t}`;
}
/** Shu telefonda eslab qolinadigan belgi: yangi qiymat yoziladi, eskisi qaytadi */
export function remember(key: string, value: string) {
  try { const old = localStorage.getItem(key); localStorage.setItem(key, value); return old; } catch { return value; }
}
/** Telefon titrashi */
export const buzz = (t: "success" | "error" | "hold" | "tick") => { try { const h = wa()?.HapticFeedback; if (t === "hold") h?.impactOccurred("medium"); else if (t === "tick") h?.selectionChanged(); else h?.notificationOccurred(t); } catch { /* eski Telegram */ } };
