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
4. Ilovani yopib qayta oching. **Testlar** va **Guruhlar** bo'limlari chiqsa, tayyor. Shu paytda bot xabarlari ham o'zi sozlanadi: Profil'da "Bot: Ulangan" ko'rinadi.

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

## 8. 12 haftalik dastur: A1 dan C2 gacha
Har darajada 12 hafta bor, ya'ni taxminan 3 oylik ish. Hammasi bo'lib 6 daraja, 72 hafta.

**O'quvchi nima qiladi**
1. Birinchi kirganda darajasini tanlaydi va 1-haftadan boshlaydi.
2. Har haftada 9 ta ish bor: ikkita so'z uniti (40 ta yangi so'z), Grammar, Vocabulary, Reading, Listening, Speaking, Writing va haftalik test.
3. Haftadagi hamma ish bajarilsa, keyingi hafta ochiladi. Buning uchun so'zlarni kamida bir marta mashq qiladi, savolli ishlarda 60% oladi, Writing va Speaking'ni to'liq topshiradi. Natija past chiqsa, qayta ishlaydi.
4. Bir haftani 5-6 kunda, kuniga 1-2 ta ishdan qilish yetarli.

**Grammatika darslari**
Har bir grammatika mavzusi uzun matn bilan emas, qisqa dars bilan boshlanadi (5 daqiqacha). Dars kartochkalardan iborat:
1. Qiziqtiruvchi savol: o'quvchi avval o'zi taxmin qiladi.
2. Rangli formula: darak, inkor va so'roq. Masalan, `he, she, it + work + s`. Har misolni bosib eshitsa bo'ladi.
3. Qachon ishlatilishi, har biriga bitta misol.
4. YouTube video darslik. Xohlasa ko'radi, xohlasa o'tkazib yuboradi.
5. Ko'p uchraydigan xato va so'zlardan uchta gap tuzish.
6. Tinglab takrorlash: gapni eshitadi, o'z ovozini yozib, solishtiradi. Keyin mavzu bo'yicha o'zi gapiradi. Bu ovozlar hech qayerga yuborilmaydi, telefonning o'zida qoladi.

Darsdan keyin test boshlanadi. Uni ishlayotganda formula tepada turadi, uzun qoida "Batafsil qoida" ostida. Hamma formulalar **Mashqlar → Formulalar** da bitta ro'yxatda.

**Dars matnini o'zgartirish**
1. **Testlar** da grammatika mavzusini oching va **Darsni tahrirlash** ni bosing.
2. Kerakli qismni oching: savol, formula, qachon ishlatiladi, xato, gap tuzish yoki gapirish. Maydonlardagi matnni o'zgartiring.
3. Misoldagi so'zni bossangiz, rangi almashadi: sariq yordamchi so'z, pushti fe'l.
4. **Ko'rib chiqish** da dars o'quvchida qanday chiqishini ko'rasiz. Yoqsa, **Saqlash** ni bosing: shundan keyingina o'quvchilar ko'radi.
5. Yangi gap yozgan bo'lsangiz, tepada **Yangi gaplar ovozi** chiqadi. Mikrofonni bosib, gapni o'zingiz o'qing. Yozmasangiz, Android telefonlarda shu gap ovozsiz chiqadi.

Butunlay bo'sh qoldirilgan qism darsda chiqmaydi. Fikringiz o'zgarsa, shu sahifaning pastida **Darsni asl holiga qaytarish** bor. O'zingiz qo'shgan grammatika testiga ham **Dars yozish** orqali dars qo'shasiz.

**Videoni almashtirish:** **Testlar** da grammatika mavzusini oching, **Dars va video** joyiga YouTube havolasini qo'ying. Havolani YouTube'da **Ulashish → Havolani nusxalash** orqali olasiz. O'zingiz qo'shgan grammatika testiga ham video qo'yish mumkin. Videolar YouTube'da turadi: egasi videosini o'chirsa, ilovada ham ochilmaydi, shunda boshqasini qo'yasiz. Faqat C2 ning 9-haftasida video yo'q: aynan shu mavzuga mosi topilmadi.

**Keyingi darajaga chiqish**
- **Mashqlar** bo'limining pastida daraja imtihoni bor: 40 ta savol, 40 daqiqa. Kamida 75% to'g'ri bo'lsa, o'quvchi keyingi darajaga chiqadi va bot sizga xabar beradi.
- Imtihonni kuniga bir marta topshirish mumkin, savollar har safar boshqacha tushadi.
- Imtihon 12 hafta tugashini kutmaydi: bilimi yetadigan o'quvchi oldinroq topshirib, keyingi darajaga o'tadi.
- O'quvchi o'zi yuqori darajani tanlay olmaydi, pastiga tushishi mumkin.

**Siz nima qilasiz**
- Har o'quvchidan haftasiga 2 ta ish tekshirishga keladi: Writing va Speaking. Keyingi hafta ochilishi uchun baholashingiz kutilmaydi.
- **Guruhlar → guruh** da har o'quvchining darajasi va haftasi, **o'quvchi** sahifasida qaysi haftalari tugagani ko'rinadi. Darajasini shu yerda o'zingiz ham o'zgartirasiz.
- **Testlar** bo'limida mashqlar haftalarga ajratilgan. Istalganini uyga vazifa qilib berasiz, hali yopiq haftadagisini ham.
- O'zingiz qo'shgan testlar o'quvchida **Qo'shimcha mashqlar** bo'lib chiqadi.
- **Testlar → So'zlar** da ham unitlar hafta tartibida turadi, qo'shimchalari pastda alohida.

## 9. Test va so'z qo'shish
Bu qo'llanma ilovaning o'zida ham bor: **Testlar** bo'limining pastida **Qo'llanma**.

**Mashq ustidagi amallar.** Testlar bo'limida test yoki unitni **bosib turing** (kompyuterda sichqonchaning o'ng tugmasi yoki yonidagi uch nuqta ham bo'ladi). Shunday menyu chiqadi:
- **Tahrirlash**: nomi, savollari, javoblari yoki so'zlari o'zgaradi. Ilova bilan kelgan tayyor mashqlar ham tahrirlanadi. Ilova yangilansa ham, tahriringiz saqlanadi.
- **Asl holiga qaytarish**: tayyor mashqni xato tahrirlab qo'ysangiz, eski holi tiklanadi.
- **O'quvchilardan berkitish**: sizda ro'yxatda qoladi, o'quvchilar ko'rmaydi. Shu yerdan qayta ochasiz.
- **Arxivga olish**: ro'yxatdan ham olinadi. **Testlar → Arxiv** dan istalgan payt qaytarasiz. Avval berilgan vazifalar davom etadi.
- **O'chirish**: mashq va u bilan berilgan vazifalar o'chadi, topshirilgan ishlar natijasi qoladi. Tayyor mashqlarni Arxiv bo'limidan qaytarish mumkin, o'zingiz qo'shganini esa qaytarib bo'lmaydi.

**So'zlar (unitlar)**
1. **Testlar → So'zlar** ni oching, darajani tanlang va **yangi unit** ni bosing.
2. Har qatorga bitta so'z yozing: `apple - olma - I eat an apple.` Misol shart emas. Excel'dan ikki ustunni nusxalab qo'ysangiz ham bo'ladi.
3. AI ulangan bo'lsa, faqat inglizcha so'zlarni yozing: tarjima va misolni AI qo'shadi. Saqlashdan oldin tekshiring.
4. Tayyor unitni ham ochib o'zgartirish mumkin.

**Testlar**
1. **Yangi test** ni bosing: AI tuzadi, o'z testingiz matnidan yoki qo'lda yozasiz. Darajani tanlang.
2. Savollarni tekshirib, **Tasdiqlash** ni bosing. Shundan keyin o'quvchilar ko'radi.
3. Tayyor testni yangilash: uni bosib turing va **Tahrirlash** ni tanlang. Asliga tegmay, shunga o'xshashini tuzmoqchi bo'lsangiz, **Nusxa olish** ni bosing.

**Listening qo'shish**
1. **Testlar → Yangi test → Qo'lda yozaman** ni bosing, Skill'dan **Listening** ni tanlang, nom va daraja bering.
2. **Audio tanlash** orqali faylni yuklang (4 MB gacha).
3. **Savol qo'shish** ni bosib, savol, variantlar va to'g'ri javobni yozing, keyin **Tasdiqlash**.

**Vazifaga izoh:** vazifa berayotganda "Vazifada nimalar bor?" joyiga ishlarni tartib bilan qo'shing. O'quvchi ularni raqamli ro'yxat qilib ko'radi.

**O'chirish**
- Bittasini o'chirish: mashqni bosib turing va **O'chirish** ni tanlang.
- Ko'pini birdan: **Tozalash** bo'limida eski vazifa, unit va testlarni belgilab o'chirasiz. Tayyor va o'quvchilar ishlagan mashqlar arxivga tushadi.
- Topshirilganiga 3 oydan oshgan ishlar (javob, baho, ovoz) har kuni o'zi o'chadi, tekshirilmaganlari ham.
- O'quvchini chiqarish: **Guruhlar → guruh → o'quvchi → Guruhdan chiqarish**.

**Bitta o'quvchiga vazifa:** **Guruhlar → guruh → o'quvchi → Alohida vazifa berish**. Vazifa faqat shu o'quvchiga boradi.

**Guruh nomini o'zgartirish:** guruhni ochib, nomi yonidagi qalamchani bosing.

## 10. So'z o'yini va haftalik reyting
1. O'quvchi **Mashqlar → So'zlar va o'yin** ni ochib, unitni tanlaydi. So'zlarni yodlaydi, keyin **O'ynash** ni bosadi: 60 soniyada nechta so'z topsa, shuncha ball.
2. Har unitning o'z reytingi bor: natija chiqqanda o'quvchi o'z o'rnini darhol ko'radi.
3. **Haftalik reyting** hamma unitdagi eng yaxshi natijalarni qo'shadi. Ko'proq unit o'ynagan yuqoriga chiqadi.
4. Reyting har dushanba noldan boshlanadi. Ertalab bot o'tgan hafta g'oliblarini qatnashganlarga va sizga yozadi.
5. Siz reytingni **Guruhlar → Haftalik reyting** da, bitta unitnikini unit menyusidagi **O'yin natijalari** da ko'rasiz.

Reytingda faqat guruhga qo'shilgan o'quvchilar qatnashadi. O'quvchilar bir-birining familiyasini to'liq ko'rmaydi: "Aziza K." bo'lib chiqadi.

## 11. Bot logosi
Logo ilova bilan birga keladi: `public/logo.jpg`. Yangi versiya chiqqach, siz ilovani ochganingizda bot rasmi o'zi almashadi. Bir necha daqiqada almashmasa, qo'lda qo'yasiz:
1. **@BotFather** ga `/mybots` deb yozing va botingizni tanlang.
2. **Edit Bot → Edit Botpic** ni bosing.
3. Logoni fayl qilib emas, **rasm** qilib yuboring.

Keyin boshqa rasm qo'ysangiz, ilova unga tegmaydi.

## Yangi admin (o'qituvchi) qo'shish
Admin BotFather'da emas, **vercel.com** saytida qo'shiladi.

1. Yangi ustoz Telegram'da botni ochib, **Start** va **Ilova** ni bosadi. **Profil** ning pastidagi **Telegram ID** raqamini sizga yuboradi.
2. O'zingizning raqamingizni ham oling: u ham sizning **Profil** ingizda turadi.
3. [vercel.com](https://vercel.com) ga kiring va **vip-english** loyihasini oching.
4. Chapdagi menyudan **Environment Variables** ga kiring (ko'rinmasa, **Settings** ichida). `TEACHER_ID` yonidagi uch nuqtani bosib, **Edit** ni tanlang.
5. Value joyiga ikkala raqamni vergul bilan yozing: `111,222`. Birinchisi o'zingizniki bo'lsin. Eski qiymat ko'rinmasa ham, ikkalasini qaytadan yozavering. **Save** ni bosing.
6. **Deployments** bo'limida eng yuqoridagi deploy yonidagi uch nuqtani bosib, **Redeploy** ni tanlang va 2–3 daqiqa kuting.
7. Yangi ustoz ilovani yopib, qayta ochadi. Pastda **Testlar** va **Guruhlar** chiqsa, tayyor.

- O'z raqamingizni o'chirib qo'ysangiz, ilova sizni o'quvchi deb biladi. Raqamni qayta yozib, **Redeploy** qilsangiz, hammasi tiklanadi: guruh va natijalar yo'qolmaydi.
- Adminni olib tashlash: `TEACHER_ID` dan uning raqamini o'chirib, **Redeploy** qiling.
- Hamma admin bir xil guruh, test va natijalarni ko'radi, o'zgartira va o'chira oladi. Faqat ishongan odamingizni qo'shing. Har ustozga alohida guruhlar kerak bo'lsa, alohida bot, Vercel loyihasi va baza ochiladi.
- Vercel'dagi **Members** yoki GitHub'dagi ruxsatlar bunga aloqador emas: ularni hech kimga bermang.

Kitobdan faqat foydalanishga haqqingiz bor so'z va testlarni kiriting. Ilovada kiritganlaringiz ochiq GitHub'ga chiqmaydi, bazada turadi.

## 12. O'quvchi o'zi ishlayaptimi?
- O'quvchi ChatGPT'ga faqat test topshirilgandan keyin o'ta oladi. Boshlangan testi bor paytda **ChatGPT** bo'limi yopiq.
- Javobga tayyor matn qo'yib bo'lmaydi.
- Har bir ish yonida belgi turadi: **Shubha yo'q**, **Tekshiring** yoki **Shubhali**. Ishni ochsangiz, sababi yozilgan.
- **Guruhlar → o'quvchi** sahifasida vaqt, ilovadan chiqishlar va **AI xulosasi** bor.
- Belgi isbot emas. Boshqa telefondan qarab, qo'lda ko'chirilganini ilova ko'ra olmaydi. Shubha bo'lsa, AI taklif qilgan og'zaki savollarni bering.

## 13. Nechta odam ishlata oladi?
- Sinovda 200 ta o'quvchi bir vaqtda ishlaganda ilova xatosiz ishlagan (kompyuterda sinalgan, Vercel'da emas).
- Bepul tarifda oylik chegaralar bor: Vercel'da 1 million so'rov, Neon'da 1 GB joy va taxminan 400 soat baza ishi.
- Ko'proq o'quvchi uchun avval Vercel Pro, keyin Neon'ning pullik tarifiga o'tasiz. Kodni o'zgartirish shart emas.

## 14. Til, tungi rejim va animatsiyalar
**Til va ko'rinish.** Har kim o'zi uchun tanlaydi, boshqalarga ta'sir qilmaydi:
- Yangi o'quvchi ilovani birinchi ochganda til, ko'rinish va darajani bitta ekranda tanlaydi.
- Keyin **Profil → Sozlamalar** da o'zgartiriladi: **O'zbekcha** yoki **English**, **Yorug'**, **Tungi** yoki **Avto** (Telegram qanday bo'lsa, shunday).
- Bosh sahifadagi oy yoki quyosh belgisi ham rejimni almashtiradi.
- Bot xabarlari ham tanlangan tilda keladi. Siz yozgan matnlar (guruh nomi, izoh, o'zingiz qo'shgan testlar) tarjima qilinmaydi.

**Darhol tekshirish.** Mashqlar bo'limidagi savolli ishlarda o'quvchi javobni belgilab, **Tekshirish** ni bosadi va to'g'riligini darhol biladi. Tekshirilgan javob o'zgarmaydi. Uyga vazifa, haftalik test va imtihonda bu tugma yo'q: natija topshirgandan keyin ko'rinadi.

**Animatsiyalar.** Daraja almashganda, javob to'g'ri chiqqanda, natija ochilganda va o'yinda ishlaydi. Telefonda "harakatni kamaytirish" yoqilgan bo'lsa, ular o'zi o'chadi.

**Bot stikerlari** faqat uchta joyda chiqadi: botni ochib **Start** bosganda yoki guruhga qo'shilganda, o'qituvchi qo'ygan baho o'quvchining maqsadiga yetganda yoki rekord bo'lganda, haftalik reytingda birinchi uch o'rinni olganda.

## Muammo chiqsa
- **"Baza ulanmagan"**: 3-qadamdagi Storage ulanmagan yoki Redeploy qilinmagan.
- **"BOT_TOKEN kiritilmagan"**: token qo'shilmagan yoki Redeploy qilinmagan.
- **"Kirish muddati tugagan"**: ilovani yopib qayta oching. Takrorlansa, Vercel'dagi token noto'g'ri.
- **O'qituvchi bo'limlari ko'rinmayapti**: `TEACHER_ID` raqamini Profil'dagi raqam bilan solishtiring.
- **Token birovga ko'rinib qolsa**: BotFather'da `/revoke` qiling va yangisini Vercel'ga kiriting.
