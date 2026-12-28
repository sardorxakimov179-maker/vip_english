"use client";
import { BarChart3, ClipboardCheck, Home, Library, MessageCircleQuestion, Trash2, User, Users } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { inTelegram, wa } from "@/lib/client";
import { Practice, Profile, StudentHome, StudentStats } from "./student";
import { ArchivePage, Assignment, Editor, Group, Groups, NewTest, StudentPage, TeacherHome, TeacherProfile, Tests, type Pupil } from "./teacher";
import { Guide, UnitPage } from "./units";
import { Game, UnitHome, Units, Words } from "./words";
import { RatingPage } from "./rating";
import type { Cefr } from "@/lib/levels";
import { Attempt } from "./attempt";
import { ChatScreen } from "./chat";
import { Clean } from "./clean";
import { ShellContext, Toast, ToastContext, useData, type View } from "./ui";
import type { Role } from "@/lib/types";

const TABS = {
  student: [["home", "Bosh sahifa", Home], ["practice", "Mashqlar", Library], ["stats", "Natijalar", BarChart3], ["chat", "ChatGPT", MessageCircleQuestion], ["profile", "Profil", User]],
  teacher: [["home", "Bosh sahifa", ClipboardCheck], ["tests", "Testlar", Library], ["groups", "Guruhlar", Users], ["clean", "Tozalash", Trash2], ["profile", "Profil", User]],
} as const;

export default function App() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    const w = wa();
    const theme = () => {
      const t = w?.initData ? w.colorScheme : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      document.documentElement.dataset.theme = t;
      const bg = t === "dark" ? "#0f1420" : "#f2f4f8";
      if (w?.initData && w.isVersionAtLeast("6.1")) { w.setHeaderColor(bg); w.setBackgroundColor(bg); }
    };
    theme();
    w?.ready(); w?.expand();
    if (w?.initData && w.isVersionAtLeast("7.7")) w.disableVerticalSwipes?.();
    w?.onEvent("themeChanged", theme);
    setOk(inTelegram());
    return () => w?.offEvent("themeChanged", theme);
  }, []);
  if (ok === null) return null;
  if (!ok) return <main className="app bare" style={{ justifyContent: "center" }}><h1>VIP English</h1><p>Bu ilova Telegram ichida ishlaydi. Telegram&apos;da botni ochib, “Ilova” tugmasini bosing.</p></main>;
  return <Root />;
}

function Root() {
  const { data, fallback } = useData<{ me: { name: string; id: string; role: Role } }>("home");
  if (!data) return <main className="app bare"><h1>VIP English</h1>{fallback}</main>;
  return <Main role={data.me.role} home={data} />;
}

function Main({ role, home }: { role: Role; home: unknown }) {
  // Ochilishda yuklangan ma'lumotni bosh sahifa bir marta ishlatadi, qayta so'ramaydi
  const first = useRef<unknown>(home);
  useEffect(() => { first.current = undefined; }, []);
  const [stack, setStack] = useState<View[]>([{ name: "home" }]);
  const [msg, setMsg] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const view = stack[stack.length - 1];
  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);
  const holds = useRef<(() => void)[]>([]), [held, setHeld] = useState(0);
  const press = useCallback(() => { const top = holds.current[holds.current.length - 1]; if (top) top(); else back(); }, [back]);
  const shell = useMemo(() => ({
    go: (v: View) => setStack((s) => [...s, v]), back,
    hold: (f: () => void) => { holds.current.push(f); setHeld((n) => n + 1); return () => { holds.current = holds.current.filter((x) => x !== f); setHeld((n) => n - 1); }; },
    tab: (name: string) => setStack([{ name }]),
    toast: (m: string) => { clearTimeout(timer.current); setMsg(m); timer.current = setTimeout(() => setMsg(""), 5000); },
  }), [back]);

  const deep = stack.length > 1;
  useEffect(() => { window.scrollTo(0, 0); }, [stack]);
  useEffect(() => {
    const b = wa()?.initData ? wa()?.BackButton : undefined;
    if (!b) return;
    b.onClick(press);
    if (deep || held) b.show(); else b.hide();
    return () => b.offClick(press);
  }, [deep, held, press]);

  const id = view.id as number;
  const page = role === "teacher" ? {
    home: <TeacherHome first={first.current} />, tests: <Tests forStudent={view.forStudent as Pupil | undefined} />, groups: <Groups />, clean: <Clean />, profile: <TeacherProfile />, group: <Group id={id} />,
    student: <StudentPage id={String(view.id)} group={view.group as { id: number; name: string } | undefined} />, assignment: <Assignment id={id} />, newTest: <NewTest forStudent={view.forStudent as Pupil | undefined} />, guide: <Guide />,
    unit: <UnitPage id={view.id as string | undefined} level={view.level as Cefr | undefined} />, archive: <ArchivePage />, rating: <RatingPage role={role} unit={view.unit as string | undefined} title={view.title as string | undefined} />,
    editor: <Editor key={String(view.id)} id={String(view.id)} edit={!!view.edit} forStudent={view.forStudent as Pupil | undefined} />, attempt: <Attempt id={id} role={role} />,
  }[view.name] : {
    home: <StudentHome first={first.current} />, practice: <Practice />, stats: <StudentStats />, chat: <ChatScreen />, profile: <Profile />, rating: <RatingPage role={role} />,
    units: <Units />, unit: <UnitHome id={String(view.id)} />, words: <Words unit={view.unit as string | undefined} />, game: <Game id={String(view.id)} />, attempt: <Attempt id={id} role={role} />,
  }[view.name];

  return (
    <ShellContext.Provider value={shell}><ToastContext.Provider value={msg}>
      <main className={`app${deep ? " bare" : ""}`} key={stack.length + view.name}>
        {deep && !wa()?.initData && <button className="link" onClick={press} style={{ alignSelf: "flex-start" }}>Orqaga</button>}
        {page}
      </main>
      {!deep && <nav className="nav" aria-label="Asosiy menyu"><div>{TABS[role].map(([name, label, I]) =>
        <button key={name} aria-current={view.name === name ? "page" : undefined} onClick={() => shell.tab(name)}><I size={22} aria-hidden />{label}</button>)}</div></nav>}
      <Toast />
    </ToastContext.Provider></ShellContext.Provider>
  );
}
