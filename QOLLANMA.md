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

**Kalitsiz, bepul yo'l:** ish yoki o'quvchi sahifasida **Bepul ChatGPT'da tekshirish** ni bosing. Matn nusxalanadi, uni ChatGPT'ga o'zingiz qo'yasiz. Mustaqillik belgilari ham AI'siz ishlaydi.

O'quvchilar orasida 18 yoshga to'lmaganlar bo'lsa, ota-onasidan rozilik oling: AI tekshiruvida insho va ovoz yozuvi OpenAI'ga yuboriladi. 13 yoshga to'lmaganlarning ishini AI bilan tekshirmang.

## 7. Boshlang
1. **Guruhlar → Yangi guruh** ni bosing.
2. **O'quvchilarni taklif qilish** orqali havolani yuboring. O'quvchi havolani bosib, **Start** bossa, guruhga qo'shiladi.
3. **Testlar** dan test tanlab, **Uyga vazifa qilib berish** ni bosing.

## 8. Test va so'z qo'shish
Bu qo'llanma ilovaning o'zida ham bor: **Testlar → Qanday qo'shish va yangilash kerak?**

**So'zlar (unitlar)**
1. **Testlar → So'zlar** ni oching, darajani tanlang va **yangi unit** ni bosing.
2. Har qatorga bitta so'z yozing: `apple - olma - I eat an apple.` Misol shart emas. Excel'dan ikki ustunni nusxalab qo'ysangiz ham bo'ladi.
3. AI ulangan bo'lsa, faqat inglizcha so'zlarni yozing: tarjima va misolni AI qo'shadi. Saqlashdan oldin tekshiring.
4. Tayyor unitni ham ochib o'zgartirish mumkin. **Asl holiga qaytarish** tugmasi eskisini tiklaydi.

**Testlar**
1. **Yangi test** ni bosing: AI tuzadi, o'z testingiz matnidan yoki qo'lda yozasiz. Darajani tanlang.
2. Savollarni tekshirib, **Tasdiqlash** ni bosing. Shundan keyin o'quvchilar ko'radi.
3. Tayyor testni yangilash: testni ochib, **Nusxa olib o'zgartirish** ni bosing. Eskisini **O'quvchilardan yashirish** mumkin.

**Listening qo'shish**
1. **Testlar → Yangi test → Qo'lda yozaman** ni bosing, Skill'dan **Listening** ni tanlang, nom va daraja bering.
2. **Audio tanlash** orqali faylni yuklang (4 MB gacha).
3. **Savol qo'shish** ni bosib, savol, variantlar va to'g'ri javobni yozing, keyin **Tasdiqlash**.

**Vazifaga izoh:** vazifa berayotganda "Vazifada nimalar bor?" joyiga ishlarni tartib bilan qo'shing. O'quvchi ularni raqamli ro'yxat qilib ko'radi.

**O'chirish**
- **Tozalash** bo'limida eski vazifa, unit va testlarni belgilab, birdan o'chirasiz.
- Topshirilganiga 3 oydan oshgan ishlar (javob, baho, ovoz) har kuni o'zi o'chadi, tekshirilmaganlari ham.
- O'zingiz qo'shgan test va unitni ochib, o'chirasiz. O'quvchilar ishlagan test o'chmaydi, uni **O'quvchilardan yashirish** mumkin.
- Tayyor test va unitlar ham shu tugma bilan yashiriladi.
- O'quvchini chiqarish: **Guruhlar → guruh → o'quvchi → Guruhdan chiqarish**.

## Botni boshqa ustozga berish
1. Ustoz botni ochib, **Profil** dagi Telegram ID raqamini sizga yuboradi.
2. Vercel'da `TEACHER_ID` qiymatini o'sha raqamga almashtiring va **Redeploy** qiling. Ikkalangiz ham o'qituvchi bo'lsangiz, raqamlarni vergul bilan yozing: `111,222`.
3. Vergul bilan yozilgan o'qituvchilar bir xil guruh, test va natijalarni ko'radi. Har biriga alohida kerak bo'lsa, alohida bot, Vercel loyihasi va baza ochiladi.

Kitobdan faqat foydalanishga haqqingiz bor so'z va testlarni kiriting. Ilovada kiritganlaringiz ochiq GitHub'ga chiqmaydi, bazada turadi.

## 9. O'quvchi o'zi ishlayaptimi?
- O'quvchi ChatGPT'ga faqat test topshirilgandan keyin o'ta oladi. Boshlangan testi bor paytda **ChatGPT** bo'limi yopiq.
- Javobga tayyor matn qo'yib bo'lmaydi.
- Har bir ish yonida belgi turadi: **Shubha yo'q**, **Tekshiring** yoki **Shubhali**. Ishni ochsangiz, sababi yozilgan.
- **Guruhlar → o'quvchi** sahifasida vaqt, ilovadan chiqishlar va **AI xulosasi** bor.
- Belgi isbot emas. Boshqa telefondan qarab, qo'lda ko'chirilganini ilova ko'ra olmaydi. Shubha bo'lsa, AI taklif qilgan og'zaki savollarni bering.

## 10. Nechta odam ishlata oladi?
- Sinovda 200 ta o'quvchi bir vaqtda ishlaganda ilova xatosiz ishlagan (kompyuterda sinalgan, Vercel'da emas).
- Bepul tarifda oylik chegaralar bor: Vercel'da 1 million so'rov, Neon'da 1 GB joy va taxminan 400 soat baza ishi.
- Ko'proq o'quvchi uchun avval Vercel Pro, keyin Neon'ning pullik tarifiga o'tasiz. Kodni o'zgartirish shart emas.

## Muammo chiqsa
- **"Baza ulanmagan"**: 3-qadamdagi Storage ulanmagan yoki Redeploy qilinmagan.
- **"BOT_TOKEN kiritilmagan"**: token qo'shilmagan yoki Redeploy qilinmagan.
- **"Kirish muddati tugagan"**: ilovani yopib qayta oching. Takrorlansa, Vercel'dagi token noto'g'ri.
- **O'qituvchi bo'limlari ko'rinmayapti**: `TEACHER_ID` raqamini Profil'dagi raqam bilan solishtiring.
- **Token birovga ko'rinib qolsa**: BotFather'da `/revoke` qiling va yangisini Vercel'ga kiriting.
