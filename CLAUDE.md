# VIP English

Loyiha nomi: **VIP English**. Telegram Mini App: bitta o'qituvchi, uning guruhlari, uyga vazifalar va IELTS mashqlari (Listening, Reading, Writing, Speaking).
Egasi dasturlashni bilmaydi: u bilan o'zbekcha, sodda tilda, qadamma-qadam gaplashing.

## Qat'iy qoidalar
- Repo **ochiq**. Token, kalit, baza manzilini kodga, commitga yoki chatga yozmang va egasidan chatda so'ramang. Ular faqat Vercel → Settings → Environment Variables'da turadi.
- Vercel token ishlatilmaydi. Deploy faqat GitHub repo Vercel'ga ulangani orqali bo'ladi.
- Testlar original bo'lsin. Cambridge, 4000 Essential English Words kabi kitoblar yoki boshqa platformalardan matn, savol, so'z ro'yxati, audio ko'chirilmaydi. O'qituvchi o'zi haqqi bor materialni ilova ichida kiritadi.
- O'quvchida faqat ChatGPT'ga tashqi havola bor: alohida bo'limda va topshirilgan ish natijasida. Boshlangan test bor paytda u yopiq (`chat` amali serverda tekshiradi), test ekranida AI tugmasi bo'lmasin. Ichki AI faqat o'qituvchi amallari uchun, kunlik limit bilan. AI tahlili va kuzatuv belgilari o'quvchiga yuborilmaydi.
- Mustaqillik belgilari isbot emas: matnlarda ayblov ohangi bo'lmasin.
- O'quvchilar orasida 18 yoshga to'lmaganlar bo'lishi mumkin deb hisoblang. Shu sababli ichki AI uchun Gemini API ishlatilmaydi (shartlari taqiqlaydi).

## Texnologiya
Next.js (App Router), TypeScript, Postgres (`pg`), oddiy CSS. Ichki AI: OpenAI API (`lib/ai.ts`).

- **12 haftalik dastur.** Matni `content/course/{a1..c2}.txt` da, `node scripts/build-course.mjs` undan `content/course.json`, `content/words.json` va `content/names.json` ni yig'adi (bu uchalasini qo'lda tahrirlamang; format skript boshida yozilgan). 6 daraja × 12 hafta, haftada 2 ta unit va 7 ta test. Test ID'si: `a1-01-g` (g grammar, v vocabulary, r reading, l listening, s speaking, w writing, q haftalik test), imtihon `a1-exam`. Topshiriq turlari IELTS'ning rasmiy formatidan, matnlari original.
- **Grammatika darslari.** Har `*-g` testidan oldin qisqa dars ochiladi (`components/lesson.tsx`, `useOpen()` `ui.tsx` da): savol, formula, qachon ishlatiladi, video, xato, gap tuzish, takrorlash, gapirish. Matni `content/lessons/{a1..c2}.txt` da, `node scripts/build-lessons.mjs` undan `content/lessons.json` ni yig'adi (format skript boshida). Matnlar juda qisqa bo'lsin: egasi uzun qoidadan shikoyat qilgan. Testning uzun qoidasi (`passage`) faqat "Batafsil qoida" ostida chiqadi.
- Dars gaplarining ovozi `public/audio/say/<sayId>.mp3`, nomi gapning o'zidan chiqadi (`lib/lesson.ts`). Gap o'zgarsa: `python scripts/make-say.py <kokoro papkasi> content/lessons.json public/audio/say` (faqat yetishmaganini yaratadi), ortiqcha fayllarni o'chiring. `tests/core.test.ts` ikkalasini ham tekshiradi.
- Dars tahriri (`components/lesson-edit.tsx`, `lib/lesson-edit.ts`): o'qituvchi yozgani `tests.lesson` da (null = `content/lessons.json` dagisi), `lessonOf()` tanlaydi. `toDraft` darsni maydonlarga, `fromDraft` maydonlarni darsga aylantiradi va tekshiradi (brauzer ham, server ham). O'qituvchi qismni bo'sh qoldirishi mumkin, shuning uchun `hook`, `slip`, `speak` bo'lmasligi mumkin. O'z grammatika testida ham dars bo'ladi (`HAS_LESSON`).
- Yangi gapning tayyor ovozi yo'q: o'qituvchi yozgani `voices` jadvalida (`/api/say`), yozilmagani telefonning o'z ovozida. Android'dagi Telegram (WebView) `speechSynthesis` ni bilmaydi, u yerda tugma chiqmaydi. Hech bir darsda qolmagan gapning ovozi `dropVoices` da o'chadi.
- Video: darsda `y` qatori (tayyor), `tests.video` da o'qituvchiniki (null tayyori, bo'sh satr videosiz). Faqat YouTube'ning o'z pleyeri orqali ko'rsatiladi, yuklab olinmaydi. O'quvchining darsdagi ovozi serverga yuborilmaydi. `lessons` jadvali: dars tugatilgani; vaqti `activity` ga qo'shiladi.
- `lib/course-id.ts`: ID qoidasi, o'tish chegaralari (`PASS` 60, `EXAM_PASS` 75). `lib/course.ts`: haftalarning ochilishi, imtihon (savollar har safar bankdan tasodifiy, kuniga bir marta), keyingi daraja. Natija `progress` jadvalida (eng yaxshi foiz): `attempts` 3 oyda tozalangani uchun yo'l unga bog'lanmasin. `users.top`: o'quvchi yetgan eng yuqori daraja, o'zi undan yuqorini tanlay olmaydi. Uyga vazifa hafta qulfiga qaramaydi.
- **Savol sifati.** Reading va Listening'da savollar matndagi tartibda turadi, to'g'ri javob uzunligidan bilinmasin, noto'g'ri variantlar ham ishonarli va grammatik jihatdan to'g'ri bo'lsin. Tartib, uzunlik va True/False nisbatini `tests/core.test.ts` tekshiradi.
- Dasturdan oldingi 50 ta test olib tashlangan: `lib/db.ts` ishlatilmaganini bazadan o'chiradi, vazifasi yoki natijasi borini arxivda qoldiradi. Shu eski natijalar uchun `public/audio/l-*.mp3` va `content/en.json` dagi izohlari saqlanadi, 2027-yil apreldan keyin o'chirsa bo'ladi.
- `content/words-base.json`: dasturdan tashqari 21 ta unit (qo'lda tahrirlanadi, keyin `build-course.mjs`). Unitning `n` maydoni: dasturdagi raqami, qo'shimchasida yo'q.
- `lib/words.ts`: unitlar. O'qituvchi qo'shgani yoki tahrirlagani `units` jadvalida, tayyor unitni ID bo'yicha almashtiradi. Holatlari: `hidden`, `archived`, `deleted` (faqat tayyor unitda, `restore` qaytaradi).
- Test holatlari: `status` = `draft`, `published`, `hidden`, `deleted`; `archived` alohida ustun. O'quvchiga ochiqligi `lib/actions.ts` dagi `OPEN` bilan tekshiriladi. Tayyor test joyida tahrirlansa, `edited=true` bo'ladi va `content` yangilanganda ustidan yozilmaydi; `testReset` aslini tiklaydi.
- `lib/rating.ts`, `components/rating.tsx`: haftalik reyting (dushanbadan, Toshkent vaqti). `scores` jadvalida har o'quvchining har unitdagi haftalik eng yaxshi natijasi. O'yin `components/words.tsx` da, ballni server qayta sanaydi. Ismlar faqat o'qituvchi va guruhdagi o'quvchilarga ko'rinadi, o'quvchiga familiya qisqartirilgan holda. Dushanba xabarini cron yuboradi (`announceWeek`).
- Ikki til: matn kodda o'zbekcha yoziladi, shu matnning o'zi kalit. Brauzerda `tr("...")`, serverda `say(lang, ...)` va `html(lang, ...)`, fayl boshidagi ro'yxatlarda `key("...")`. Inglizchasi `lib/en.ts` da, tayyor testlarning bo'lim nomi, maslahat va izohlariniki `content/en.json` da, hafta, unit va dastur testlari nomlariniki `content/names.json` da (o'zi yig'iladi). Grammatika qoidasining inglizchasi testning `passageEn` maydonida. Yangi matn yozilsa, inglizchasini ham qo'shing: `tests/i18n.test.ts` etishmaganini va ortiqchasini topadi. Bir xil so'z ikki ma'noda kelsa, boshqa so'z tanlang.
- Til va ko'rinish `users.lang`, `users.theme` da, brauzerda `vip-prefs` da (`lib/client.ts`, `components/settings.tsx`). `app/layout.tsx` dagi `LOOK` sahifa chizilishidan oldin rangni qo'yadi.
- `components/fx.tsx`: animatsiyalar (konfetti, uchqun, halqa, daraja almashishi, tojli qahramon). Hammasi "harakatni kamaytirish" yoqilganda o'chishi kerak: CSS dagisi `globals.css` oxirida, koddagisi `still()` bilan.
- `scripts/make-stickers.mjs` → `public/stickers/*.tgs`: botning o'z stikerlari. O'zgartirilsa, `lib/bot.ts` dagi `STICKERS` sonini oshiring. Faqat uch joyda ishlatiladi (start va guruhga qo'shilish, maqsad yoki rekord bahosi, haftaning birinchi uch o'rni): egasi hamma joyga stiker qo'yib bachkana qilmaslikni so'ragan.
- `check` amali: mashqda bitta javobni darhol tekshiradi va qulflaydi (`attempts.checked`). To'g'ri javobning o'zini yubormaydi, uyga vazifa, haftalik test va imtihonda ishlamaydi.
- `useData(amal, kirish, true)`: ro'yxat ekranlari oxirgi yuklanganini darhol ko'rsatadi, yangisi orqa fonda keladi. Yangi o'qish amali qo'shilsa, `lib/client.ts` dagi `READ` ga yozing, aks holda har chaqiruvda kesh tozalanadi.
- `lib/audio.ts`: yozilgan ovozni eshitishda balandlatadi, yozishda balandlik ko'rsatkichi. `echoCancellation` o'chiq bo'lsin (iPhone'da ovozni pasaytiradi).
- `lib/integrity.ts`: mustaqillik belgilari (ilovadan chiqish, matn qo'yish, yozish tezligi). Belgilar `attempts.signals` da.
- `content` o'zgarsa, keyingi ishga tushishda bazaga o'zi yoziladi (o'qituvchi tahrirlagan testlardan tashqari).
- `public/audio`: Listening audiolari. `scripts/make-audio.py` bilan yaratiladi (Kokoro, Apache-2.0; sherpa-onnx **1.12.26**, chunki 2.x noma'lum so'zlarni jimgina tashlab ketadi; `silence_scale=1.0` shart, aks holda gaplar yopishadi).
- `lib/actions.ts`: barcha server amallari va ruxsatlar. `student` va `teacher` ro'yxatlari alohida.
- `lib/db.ts`: sxema. Jadvallar birinchi so'rovda yaratiladi. `create table if not exists` mavjud jadvalga ustun qo'shmaydi: yangi ustun uchun `alter table ... add column if not exists` yozing.
- `lib/auth.ts`, `lib/telegram.ts`: Telegram imzosini tekshirish. O'qituvchi `TEACHER_ID` orqali aniqlanadi.
- `lib/bot.ts`: o'qituvchi ilovani ochganda webhook, menyu tugmasi va bot rasmi (`public/logo.jpg`) avtomatik sozlanadi. Rasm almashtirilsa, `LOGO` sonini oshiring.
- `app/api/cron`: har kuni 09:00 (Toshkent) eslatma, dushanba kuni reyting xabari, 60 kundan eski baholangan ovozlarni o'chirish.
- `lib/clean.ts`: topshirilganiga 3 oydan oshgan ishlarni cron har kuni o'chiradi (egasi so'ragan, tekshirilmaganlari ham). `components/clean.tsx`: o'qituvchining Tozalash bo'limi.
- Vazifa izohi (`assignments.note`): har qatorda bitta ish, o'quvchiga raqamli ro'yxat bo'lib chiqadi.
- `components/`: ekranlar. `ui.tsx` da umumiy qismlar: `HoldItem` va `Menu` (bosib turilganda chiqadigan amallar), `Sheet`, `Unsaved` (saqlanmagan o'zgarishni so'raydi), `useKept` (filtrlar joyida turadi).

Muhim: topshirilmagan testda to'g'ri javob, izoh, namuna javob va audio matni o'quvchiga yuborilmaydi (`hideAnswers`). Dars vaqtini server cheklaydi.

## Ishga tushirish va tekshirish
```bash
npm install
npm run typecheck && npm test && npm run build
DATABASE_URL=postgres://... TEACHER_ID=1 npm run dev
```
Dev rejimida Telegram'siz ochish: `/?dev=1` (o'qituvchi), `/?dev=2` (o'quvchi). Productionda bu yo'l ishlamaydi.

## Deploy tartibi
1. O'zgarish `main` branchga tushadi, Vercel o'zi deploy qiladi.
2. Baza: Vercel → Storage → Neon (Postgres), `DATABASE_URL` o'zi qo'shiladi.
3. O'zgaruvchilar: `BOT_TOKEN`, `TEACHER_ID` majburiy; `OPENAI_API_KEY`, `AI_DAILY_LIMIT` (odatda 30), `CRON_SECRET`, `AI_MODEL`, `AI_TRANSCRIBE_MODEL` ixtiyoriy. O'zgartirilgandan keyin Redeploy kerak.
4. Manzil BotFather orqali botga ulanadi.

Egasi uchun to'liq qo'llanma: `QOLLANMA.md`. Sozlash qadamlari o'zgarsa, uni ham yangilang.

## Namuna
Egasi goprep.gg'dan ilhomlanishni so'ragan. Undan faqat bo'limlar g'oyasi olingan: kunlik reja, so'zlar, o'yin, tahlil, statistika. To'liq 4 qismli mock hali qilinmagan.
