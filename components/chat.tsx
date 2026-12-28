"use client";
import { MessageCircleQuestion } from "lucide-react";
import { useState } from "react";
import { api, copy, openLink, tr } from "@/lib/client";
import { key } from "@/lib/i18n";
import type { Skill } from "@/lib/types";
import { Item, Sheet, useData, useRun, useShell } from "./ui";

interface Open { id: number; title: string; skill: Skill }
const TAIL = key("Shuni o'zbek tilida, sodda qilib tushuntirib bering.");

async function send(text: string, toast: (m: string) => void) {
  const ok = await copy(text);
  toast(ok ? tr("Savol nusxalandi. ChatGPT'ga qo'yib yuboring.") : tr("Nusxalanmadi. Savolni belgilab, qo'lda nusxalang."));
  if (ok) openLink("https://chatgpt.com/");
}

function Blocked({ open }: { open: Open[] }) {
  const { go } = useShell();
  return <section className="stack"><p className="note warn">{tr("Boshlangan testingiz bor. ChatGPT'dan so'rash uchun avval uni o'zingiz ishlab, topshiring.")}</p>
    <div className="list">{open.map((a) => <Item key={a.id} skill={a.skill} title={a.title} sub={tr("Davom ettirish")} onClick={() => go({ name: "attempt", id: a.id })} />)}</div></section>;
}

/** Avval server tekshiradi: boshlangan test bo'lmasa, savol oynasi ochiladi */
export function AskChat({ text, label, className = "link small", disabled }: { text: string; label: string; className?: string; disabled?: boolean }) {
  const { toast } = useShell();
  const [busy, run] = useRun();
  const [open, setOpen] = useState<Open[]>();
  const [body, setBody] = useState("");
  return <>
    <button className={className} disabled={busy || disabled} onClick={() => run(async () => { const r = await api<{ open: Open[] }>("chat"); setBody(`${text}\n\n${tr(TAIL)}`); setOpen(r.open); })}><MessageCircleQuestion size={18} aria-hidden />{label}</button>
    {open && <Sheet title={tr("ChatGPT'dan so'rash")} onClose={() => setOpen(undefined)}>
      {open.length ? <Blocked open={open} /> : <>
        <label className="field">{tr("Savolingiz")}<textarea rows={7} value={body} onChange={(e) => setBody(e.target.value)} /></label>
        <p className="small mute">{tr("Savol nusxalanadi va ChatGPT ochiladi. Uni o'sha yerga qo'yib yuboring, keyin Telegram'ga qayting.")}</p>
        <button className="btn full" onClick={() => void send(body, toast)}>{tr("Nusxalash va ChatGPT'ni ochish")}</button></>}
    </Sheet>}
  </>;
}

/** O'quvchi: Profil yonidagi ChatGPT ekrani */
export function ChatScreen() {
  const { data, fallback } = useData<{ open: Open[] }>("chat");
  const [text, setText] = useState("");
  return <>
    <div className="tight"><h1>{tr("ChatGPT'dan so'rash")}</h1><p className="mute">{tr("Tushunmagan qoida yoki so'zni so'rang. Test paytida bu bo'lim yopiq bo'ladi.")}</p></div>
    {!data ? fallback : data.open.length ? <Blocked open={data.open} /> : <>
      <label className="field">{tr("Savolingiz")}<textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("Masalan: Present Perfect va Past Simple farqi nimada?")} /></label>
      <AskChat className="btn full" text={text.trim()} disabled={!text.trim()} label={tr("Davom etish")} />
      <p className="small mute">{tr("ChatGPT alohida xizmat. Undan foydalanish uchun kamida 13 yosh kerak, 18 yoshgacha ota-ona roziligi bilan.")}</p></>}
  </>;
}
