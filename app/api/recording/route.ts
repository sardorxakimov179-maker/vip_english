import { authenticate, fail } from "@/lib/auth";
import { AppError, q } from "@/lib/db";
import { mediaResponse, readMedia } from "@/lib/media";

const ids = (req: Request) => {
  const p = new URL(req.url).searchParams, a = Number(p.get("attempt")), n = Number(p.get("question"));
  if (!Number.isSafeInteger(a) || !Number.isInteger(n) || n < 0 || n > 59) throw new AppError("Noto'g'ri so'rov.");
  return [a, n];
};
export async function POST(req: Request) {
  try {
    const me = await authenticate(req), [a, n] = ids(req);
    const { mime, data } = await readMedia(req);
    const r = await q(`insert into recordings(attempt_id,question,mime,data)
      select a.id,$2,$3,$4 from attempts a join tests t on t.id=a.test_id
      where a.id=$1 and a.user_id=$5 and a.status='in_progress' and t.skill='speaking' and $2 < jsonb_array_length(a.content->'questions')
      on conflict(attempt_id,question) do update set mime=$3,data=$4,created_at=now() returning question`, [a, n, mime, data, me.id]);
    if (!r.length) throw new AppError("Bu test allaqachon topshirilgan.", 409);
    return Response.json({});
  } catch (e) { return fail(e); }
}
export async function GET(req: Request) {
  try {
    const me = await authenticate(req), [a, n] = ids(req);
    const [r] = await q(`select r.mime,r.data from recordings r join attempts a on a.id=r.attempt_id
      where r.attempt_id=$1 and r.question=$2 and (a.user_id=$3 or $4)`, [a, n, me.id, me.role === "teacher"]);
    return mediaResponse(r);
  } catch (e) { return fail(e); }
}
