# VIP English'ni ishga tushirish

Kompyuterdan qilish qulayroq. Tokenlarni hech kimga yubormang, GitHub'ga ham yozmang: ularni faqat Vercel'ga kiritasiz.

## 1. Botni oching
1. Telegram'da **@BotFather** ni oching (ko'k belgisi borini).
2. `/newbot` deb yozing, bot nomini bering, keyin `bot` bilan tugaydigan username bering.
3. BotFather uzun **token** beradi. Uni 3-qadamda Vercel'ga qo'yasiz.

## 2. Loyihani Vercel'ga ulang
1. [vercel.com](https://vercel.com) ga kirib, **Continue with GitHub** ni bosing.
2. **Add New → Project** ni bosing.
3. Ro'yxatdan **vip_english** ni topib, **Import** ni bosing. Ko'rinmasa, GitHub ruxsatini sozlash havolasini bosib, shu repo'ga ruxsat bering.
4. Hech narsani o'zgartirmay **Deploy** ni bosing. Tugagach, `https://...vercel.app` manzil chiqadi. Uni saqlab qo'ying.

## 3. Bazani va tokenni qo'shing
1. Loyihada **Storage** bo'limini oching, **Neon** (Postgres) bazasini yarating va loyihaga ulang. `DATABASE_URL` o'zi qo'shiladi.
2. **Settings → Environment Variables** ni oching.
3. **Key** ga `BOT_TOKEN`, **Value** ga BotFather bergan tokenni qo'yib, **Save** ni bosing.
4. **Deployments** bo'limida eng yuqoridagi deploy yonidagi uch nuqtani bosib, **Redeploy** ni tanlang. Har safar o'zgaruvchi qo'shsangiz, shuni qiling.

## 4. Manzilni botga ulang
1. @BotFather'ga `/mybots` deb yozing va botingizni tanlang.
2. **Bot Settings → Menu Button → Configure menu button** ni bosing.
3. Vercel bergan `https://...vercel.app` manzilni yuboring, keyin tugma nomi uchun `Ilova` deb yozing.

## 5. O'zingizni o'qituvchi qiling
1. O'qituvchi Telegram'da botni ochib, **Start** va **Ilova** tugmalarini bosadi. Ilova uni hozircha o'quvchi deb biladi.
2. Ilovada **Profil** ni ochadi. Pastda **Telegram ID** raqami turadi.
3. Vercel'da yana **Environment Variables** ga kiring: Key `TEACHER_ID`, Value o'sha raqam. Saqlab, **Redeploy** qiling.
4. Ilovani yopib qayta oching. **Testlar** va **Guruhlar** bo'limlari chiqsa, tayyor. Shu paytda bot xabarlari ham o'zi sozlanadi: Profil'da "Bot: Ishlayapti" ko'rinadi.

## 6. AI'ni ulang (ixtiyoriy)
AI'siz ham ilova ishlaydi: tayyor testlar, qo'lda test yozish va qo'lda baholash.
1. [platform.openai.com](https://platform.openai.com) da hisob oching va balansga ozgina mablag' qo'ying. ChatGPT Plus obunasi bu yerda hisobga o'tmaydi.
2. Xarajat limiti qo'ying va **API keys** bo'limida yangi kalit yarating.
3. Vercel'ga Key `OPENAI_API_KEY`, Value o'sha kalit qilib kiriting va **Redeploy** qiling.
4. Ilova kuniga ko'pi bilan 30 ta AI so'rovi yuboradi. O'zgartirish uchun `AI_DAILY_LIMIT` ga boshqa son kiriting.

O'quvchilar orasida 18 yoshga to'lmaganlar bo'lsa, ota-onasidan rozilik oling: AI tekshiruvida insho va ovoz yozuvi OpenAI'ga yuboriladi. 13 yoshga to'lmaganlarning ishini AI bilan tekshirmang.

## 7. Boshlang
1. **Guruhlar → Yangi guruh** ni bosing.
2. **O'quvchilarni taklif qilish** orqali havolani yuboring. O'quvchi havolani bosib, **Start** bossa, guruhga qo'shiladi.
3. **Testlar** dan test tanlab, **Uyga vazifa qilib berish** ni bosing.

## Muammo chiqsa
- **"Baza ulanmagan"**: 3-qadamdagi Storage ulanmagan yoki Redeploy qilinmagan.
- **"BOT_TOKEN kiritilmagan"**: token qo'shilmagan yoki Redeploy qilinmagan.
- **"Kirish muddati tugagan"**: ilovani yopib qayta oching. Takrorlansa, Vercel'dagi token noto'g'ri.
- **O'qituvchi bo'limlari ko'rinmayapti**: `TEACHER_ID` raqamini Profil'dagi raqam bilan solishtiring.
- **Token birovga ko'rinib qolsa**: BotFather'da `/revoke` qiling va yangisini Vercel'ga kiriting.
