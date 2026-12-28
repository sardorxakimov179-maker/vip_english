import { AppError } from "./db";

const MAX = 4 * 1024 * 1024; // Vercel bitta so'rovda 4.5 MB dan ko'p qabul qilmaydi

export async function readMedia(req: Request) {
  const mime = (req.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  // Ba'zi telefonlar ovoz yozuvini video/webm yoki video/mp4 deb belgilaydi
  if (!/^audio\/[\w.+-]+$|^video\/(webm|mp4)$/.test(mime)) throw new AppError("Faqat audio fayl yuklash mumkin.");
  if (Number(req.headers.get("content-length")) > MAX) throw new AppError("Fayl 4 MB dan katta. Kichikroq fayl tanlang.", 413);
  const data = Buffer.from(await req.arrayBuffer());
  if (!data.length) throw new AppError("Fayl bo'sh.");
  if (data.length > MAX) throw new AppError("Fayl 4 MB dan katta. Kichikroq fayl tanlang.", 413);
  return { mime: mime.replace("video/", "audio/"), data };
}

export function mediaResponse(r?: { mime: string; data: Buffer }) {
  if (!r) throw new AppError("Audio topilmadi.", 404);
  return new Response(new Uint8Array(r.data), { headers: { "content-type": r.mime, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" } });
}
