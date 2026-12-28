import { AppError, q } from "./db";
import { verifyInitData, type TgUser } from "./telegram";
import type { Role } from "./types";

export interface Me { id: string; name: string; role: Role }

export const teacherIds = () => (process.env.TEACHER_ID ?? "").split(/[\s,]+/).filter(Boolean);
export const fullName = (u: TgUser) => [u.first_name, u.last_name].filter(Boolean).join(" ").slice(0, 100) || "Nomsiz";

export async function saveUser(u: TgUser) {
  await q(`insert into users(id,name,username) values($1,$2,$3)
    on conflict(id) do update set name=$2, username=$3, last_seen=now()`, [u.id, fullName(u), u.username ?? null]);
}

export async function authenticate(req: Request): Promise<Me> {
  const header = req.headers.get("authorization") ?? "";
  let user: TgUser | null = null;
  if (process.env.NODE_ENV === "development" && header.startsWith("dev ")) {
    // Faqat kompyuterda sinash uchun. Vercel'da NODE_ENV doim "production" bo'ladi.
    const id = Number(header.slice(4));
    user = { id, first_name: id === 1 ? "Ustoz" : `O'quvchi ${id}` };
  } else if (header.startsWith("tma ")) {
    if (!process.env.BOT_TOKEN) throw new AppError("BOT_TOKEN Vercel'ga kiritilmagan.", 503);
    user = verifyInitData(header.slice(4), process.env.BOT_TOKEN);
  }
  if (!user) throw new AppError("Kirish muddati tugagan. Ilovani yopib, Telegram'dan qayta oching.", 401);
  await saveUser(user);
  return { id: String(user.id), name: fullName(user), role: teacherIds().includes(String(user.id)) ? "teacher" : "student" };
}

export function appUrl(req: Request) {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}` : new URL(req.url).origin;
}

export const fail = (e: unknown) => {
  if (e instanceof AppError) return Response.json({ error: e.message }, { status: e.status });
  console.error(e);
  return Response.json({ error: "Serverda xatolik yuz berdi. Birozdan keyin qayta urinib ko'ring." }, { status: 500 });
};
