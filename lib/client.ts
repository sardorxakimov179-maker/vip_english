"use client";
import type { Skill } from "./types";

interface WebApp {
  initData: string; colorScheme: "light" | "dark"; version: string;
  ready(): void; expand(): void; isVersionAtLeast(v: string): boolean;
  openLink(url: string): void; openTelegramLink(url: string): void;
  setHeaderColor(c: string): void; setBackgroundColor(c: string): void;
  enableClosingConfirmation(): void; disableClosingConfirmation(): void; disableVerticalSwipes?(): void;
  onEvent(e: string, f: () => void): void; offEvent(e: string, f: () => void): void;
  BackButton: { show(): void; hide(): void; onClick(f: () => void): void; offClick(f: () => void): void };
  HapticFeedback: { notificationOccurred(t: string): void; impactOccurred(style: string): void };
}
export const wa = () => (typeof window === "undefined" ? undefined : (window as unknown as { Telegram?: { WebApp?: WebApp } }).Telegram?.WebApp);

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
  catch { throw new Error("Internet aloqasi yo'q. Ulanishni tekshirib, qayta urinib ko'ring."); }
  if (!r.ok) {
    const j = await r.json().catch(() => null);
    throw Object.assign(new Error(j?.error ?? "Server javob bermadi. Birozdan keyin qayta urinib ko'ring."), { status: r.status });
  }
  return r;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function api<T = any>(action: string, input: object = {}, keepalive = false): Promise<T> {
  return (await request("/api/rpc", { method: "POST", keepalive, headers: { "content-type": "application/json" }, body: JSON.stringify({ action, ...input }) })).json();
}
export async function upload(url: string, blob: Blob) {
  if (blob.size > 4 * 1024 * 1024) throw new Error("Fayl 4 MB dan katta. Qisqaroq yoki siqilgan audio tanlang.");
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

export const SKILL: Record<Skill, string> = { listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking" };
export const SKILL_LIST: Skill[] = ["listening", "reading", "writing", "speaking"];
export function duration(s: number) {
  const m = Math.round(s / 60);
  if (s > 0 && m < 1) return "1 daqiqadan kam";
  return m < 60 ? `${m} daqiqa` : `${Math.floor(m / 60)} soat${m % 60 ? ` ${m % 60} daqiqa` : ""}`;
}
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const MON = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
export const DAYS = ["Yak", "Dush", "Sesh", "Chor", "Pay", "Jum", "Shan"];
export function when(d: string | Date) {
  const x = new Date(d), t = `${String(x.getHours()).padStart(2, "0")}:${String(x.getMinutes()).padStart(2, "0")}`;
  const mid = (y: Date) => new Date(y.getFullYear(), y.getMonth(), y.getDate()).getTime();
  const diff = Math.round((mid(x) - mid(new Date())) / 864e5);
  return `${diff === 0 ? "bugun" : diff === 1 ? "ertaga" : diff === -1 ? "kecha" : `${x.getDate()}-${MON[x.getMonth()]}`}, ${t}`;
}
