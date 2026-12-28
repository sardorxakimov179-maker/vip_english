"use client";
import { Moon, Sun, SunMoon } from "lucide-react";
import { buzz, isDark, setPrefs, tr, usePrefs, type Theme } from "@/lib/client";
import type { Lang } from "@/lib/i18n";
import { Seg } from "./ui";

const LANGS: [Lang, string][] = [["uz", "O'zbekcha"], ["en", "English"]]; // til nomi o'z tilida turadi
const at = (e: React.MouseEvent) => { const r = e.currentTarget.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };

export const LangPick = () => <Seg label={tr("Til")} value={usePrefs().lang} options={LANGS} onChange={(lang) => setPrefs({ lang })} />;
export const ThemePick = () => <Seg<Theme> label={tr("Ko'rinish")} value={usePrefs().theme} onChange={(theme, e) => setPrefs({ theme }, at(e))}
  options={[["light", <><Sun size={18} aria-hidden />{tr("Yorug'")}</>], ["dark", <><Moon size={18} aria-hidden />{tr("Tungi")}</>], ["auto", <><SunMoon size={18} aria-hidden />{tr("Avto")}</>]]} />;

/** Bosh sahifadagi tugma: bir bosishda yorug' yoki tungi */
export function ThemeButton() {
  usePrefs();
  const dark = isDark(), I = dark ? Sun : Moon;
  return <button className="icon-btn theme" aria-label={dark ? tr("Yorug' rejim") : tr("Tungi rejim")} onClick={(e) => { buzz("tick"); setPrefs({ theme: dark ? "light" : "dark" }, at(e)); }}><I key={String(dark)} size={22} aria-hidden /></button>;
}

export const Settings = () => <section className="card stack" style={{ gap: 16 }}><h2>{tr("Sozlamalar")}</h2>
  <div className="field">{tr("Til")}<LangPick /><small>{tr("Bot xabarlari ham shu tilda keladi.")}</small></div>
  <div className="field">{tr("Ko'rinish")}<ThemePick /><small>{tr("Avto: Telegram qanday bo'lsa, shunday.")}</small></div></section>;
