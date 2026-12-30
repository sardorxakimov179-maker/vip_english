"use client";
import { BarChart3, ClipboardCheck, Home, Library, MessageCircleQuestion, Trash2, User, Users } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { applyTheme, inTelegram, refreshPrefs, syncPrefs, tr, usePrefs, wa, type Prefs } from "@/lib/client";
import { key } from "@/lib/i18n";
import { Course, WeekPage } from "./course";
import { Profile, StudentHome, StudentStats, Welcome } from "./student";
import { ArchivePage, Assignment, Editor, Group, Groups, NewTest, StudentPage, TeacherHome, TeacherProfile, Tests, type Pupil } from "./teacher";
import { Guide, UnitPage } from "./units";
import { Game, UnitHome, Units, Words } from "./words";
import { RatingPage } from "./rating";
import type { Cefr } from "@/lib/levels";
import { Attempt } from "./attempt";
import { Formulas, Lesson } from "./lesson";
import { LessonEdit } from "./lesson-edit";
import { ChatScreen } from "./chat";
import { Clean } from "./clean";
import { LevelUp, Splash } from "./fx";
import { ShellContext, Toast, ToastContext, useData, type View } from "./ui";
import type { Role } from "@/lib/types";

const TABS = {
  student: [["home", key("Bosh sahifa"), Home], ["practice", key("Mashqlar"), Library], ["stats", key("Natijalar"), BarChart3], ["chat", "ChatGPT", MessageCircleQuestion], ["profile", key("Profil"), User]],
  teacher: [["home", key("Bosh sahifa"), ClipboardCheck], ["tests", key("Testlar"), Library], ["groups", key("Guruhlar"), Users], ["clean", key("Tozalash"), Trash2], ["profile", key("Profil"), User]],
} as const;

export default function App() {
  const [ok, setOk] = useState<boolean | null>(null);
  usePrefs(); // til yoki ko'rinish almashsa, hamma ekran qayta chiziladi
  useEffect(() => {
    const w = wa(), dark = matchMedia("(prefers-color-scheme: dark)");
    applyTheme();
    w?.ready(); w?.expand();
    if (w?.initData && w.isVersionAtLeast("7.7")) w.disableVerticalSwipes?.();
    w?.onEvent("themeChanged", refreshPrefs); dark.addEventListener("change", refreshPrefs);
    setOk(inTelegram());
    return () => { w?.offEvent("themeChanged", refreshPrefs); dark.removeEventListener("change", refreshPrefs); };
  }, []);
  if (ok === null) return <Splash />;
  if (!ok) return <main className="app bare" style={{ justifyContent: "center" }}><h1>VIP English</h1><p>{tr("Bu ilova Telegram ichida ishlaydi. Telegram'da botni ochib, “Ilova” tugmasini bosing.")}</p></main>;
  return <Root />;
}

interface HomeData { me: { name: string; id: string; role: Role } & Prefs; level?: Cefr | null }
function Root() {
  const { data, error, fallback, reload } = useData<HomeData>("home", {}, true);
  useLayoutEffect(() => { if (data) syncPrefs(data.me); }, [data]);
  if (!data) return error ? <main className="app bare"><h1>VIP English</h1>{fallback}</main> : <Splash />;
  return <Main role={data.me.role} home={data} reload={reload} />;
}

type Move = "tab" | "in" | "out";
function Main({ role, home, reload }: { role: Role; home: HomeData; reload(): Promise<void> }) {
  const [{ stack, move, dir }, setNav] = useState<{ stack: View[]; move: Move; dir: number }>({ stack: [{ name: "home" }], move: "tab", dir: 0 });
  const [msg, setMsg] = useState("");
  const [level, setLevel] = useState<{ from?: Cefr; to: Cefr }>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const view = stack[stack.length - 1], welcome = role === "student" && !home.level;
  // Orqaga qaytilganda sahifa qolgan joyidan ochiladi
  const depth = useRef(1), tops = useRef<number[]>([]), top = useRef(0), moving = useRef(false);
  const back = useCallback(() => { if (depth.current < 2) return; depth.current--; moving.current = true; top.current = tops.current.pop() ?? 0; setNav((n) => ({ stack: n.stack.slice(0, -1), move: "out", dir: -1 })); }, []);
  const holds = useRef<(() => void)[]>([]), [held, setHeld] = useState(0);
  const press = useCallback(() => { const last = holds.current[holds.current.length - 1]; if (last) last(); else back(); }, [back]);
  const shell = useMemo(() => {
    const at = (name: string) => TABS[role].findIndex(([n]) => n === name);
    return {
      go: (v: View) => { depth.current++; tops.current.push(moving.current ? top.current : window.scrollY); moving.current = true; top.current = 0; setNav((n) => ({ stack: [...n.stack, v], move: "in", dir: 1 })); }, back,
      hold: (f: () => void) => { holds.current.push(f); setHeld((n) => n + 1); return () => { holds.current = holds.current.filter((x) => x !== f); setHeld((n) => n - 1); }; },
      tab: (name: string) => { depth.current = 1; tops.current = []; top.current = 0; setNav((n) => ({ stack: [{ name }], move: "tab", dir: Math.sign(at(name) - at(n.stack[0].name)) })); },
      toast: (m: string) => { clearTimeout(timer.current); setMsg(m); timer.current = setTimeout(() => setMsg(""), 5000); },
      levelUp: (to: Cefr, from?: Cefr) => setLevel({ to, from }),
    };
  }, [back, role]);

  const deep = stack.length > 1;
  useLayoutEffect(() => { moving.current = false; window.scrollTo(0, top.current); }, [stack]);
  useEffect(() => {
    const b = wa()?.initData ? wa()?.BackButton : undefined;
    if (!b) return;
    b.onClick(press);
    if (deep || held) b.show(); else b.hide();
    return () => b.offClick(press);
  }, [deep, held, press]);
  const { hold } = shell;
  useEffect(() => (level ? hold(() => setLevel(undefined)) : undefined), [level, hold]);

  const id = view.id as number;
  const page = welcome ? <Welcome me={home.me} onDone={reload} /> : role === "teacher" ? {
    home: <TeacherHome />, tests: <Tests forStudent={view.forStudent as Pupil | undefined} />, groups: <Groups />, clean: <Clean />, profile: <TeacherProfile />, group: <Group id={id} />,
    student: <StudentPage id={String(view.id)} group={view.group as { id: number; name: string } | undefined} />, assignment: <Assignment id={id} />, newTest: <NewTest forStudent={view.forStudent as Pupil | undefined} />, guide: <Guide />,
    unit: <UnitPage id={view.id as string | undefined} level={view.level as Cefr | undefined} />, archive: <ArchivePage />, rating: <RatingPage role={role} unit={view.unit as string | undefined} title={view.title as string | undefined} />,
    editor: <Editor key={String(view.id)} id={String(view.id)} edit={!!view.edit} forStudent={view.forStudent as Pupil | undefined} />, attempt: <Attempt id={id} role={role} />, lesson: <Lesson id={String(view.id)} preview />, lessonEdit: <LessonEdit id={String(view.id)} />,
  }[view.name] : {
    home: <StudentHome />, practice: <Course />, week: <WeekPage level={view.level as Cefr} n={view.n as number} />, stats: <StudentStats />, chat: <ChatScreen />, profile: <Profile />, rating: <RatingPage role={role} />,
    units: <Units />, unit: <UnitHome id={String(view.id)} />, words: <Words unit={view.unit as string | undefined} />, game: <Game id={String(view.id)} />, attempt: <Attempt id={id} role={role} />,
    lesson: <Lesson id={String(view.id)} assignment={view.assignment as number | undefined} />, formulas: <Formulas level={view.level as Cefr} />,
  }[view.name];
  const now = TABS[role].findIndex(([n]) => n === view.name);

  return (
    <ShellContext.Provider value={shell}><ToastContext.Provider value={msg}>
      <main className={`app${deep || welcome ? " bare" : ""}`} key={welcome ? "welcome" : stack.length + view.name} data-move={move} style={{ "--dx": `${dir * 28}px` } as CSSProperties} inert={!!level}>
        {deep && !wa()?.initData && <button className="link" onClick={press} style={{ alignSelf: "flex-start" }}>{tr("Orqaga")}</button>}
        {page}
      </main>
      {!deep && !welcome && <nav className="nav" aria-label={tr("Asosiy menyu")} inert={!!level}><div style={{ "--i": now } as CSSProperties}><i aria-hidden />{TABS[role].map(([name, label, I]) =>
        <button key={name} aria-current={view.name === name ? "page" : undefined} onClick={() => shell.tab(name)}><I size={22} aria-hidden />{tr(label)}</button>)}</div></nav>}
      {level && <LevelUp {...level} onClose={() => setLevel(undefined)} />}
      <Toast />
    </ToastContext.Provider></ShellContext.Provider>
  );
}
