"use client";
/** Ekran kutilmaganda buzilsa, oq sahifa o'rniga shu chiqadi */
export default function ErrorPage() {
  return <main className="app bare"><h1>Kutilmagan xato yuz berdi</h1><p>Yozgan javoblaringiz telefonda saqlangan. Ilovani qayta oching.</p>
    <button className="btn full" onClick={() => location.reload()}>Qayta ochish</button></main>;
}
