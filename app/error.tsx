"use client";
import { tr } from "@/lib/client";

/** Ekran kutilmaganda buzilsa, oq sahifa o'rniga shu chiqadi */
export default function ErrorPage() {
  return <main className="app bare"><h1>{tr("Kutilmagan xato yuz berdi")}</h1><p>{tr("Yozgan javoblaringiz telefonda saqlangan. Ilovani qayta oching.")}</p>
    <button className="btn full" onClick={() => location.reload()}>{tr("Qayta ochish")}</button></main>;
}
