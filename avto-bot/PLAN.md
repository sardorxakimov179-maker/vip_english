# AVTO BOT: reja

Belgilangan vaqtda kanal, guruh va obunachilarga o'zi xabar yuboradigan Telegram bot va uning telefondagi boshqaruv paneli (Mini App: Telegram ichida ochiladigan ilova).

Oxirgi yangilanish: 2026-12-29. Hozirgi holat: **1-bosqich, reja tasdiqlanishi kutilmoqda. Kod hali yozilmagan.**

## Bosqichlar

| | Bosqich | Holati |
|---|---|---|
| 1 | Savollar va reja | Reja tayyor, tasdiq kutilmoqda |
| 2 | Tayyorgarlik: GitHub, BotFather, Cloudflare | Boshlanmagan |
| 3 | `/start` ga javob beradigan eng oddiy bot internetda | Boshlanmagan |
| 4 | Belgilangan vaqtda avtomatik yuborish | Boshlanmagan |
| 5 | Mini App paneli (5a asosiy, 5b qo'shimcha funksiyalar) | Boshlanmagan |
| 6 | To'liq sinov va tuzatish | Boshlanmagan |
| 7 | GitHub'ga saqlash va o'zbekcha qo'llanma | Boshlanmagan |

## Bot nima qiladi

### Asosiy qism
- **Botga yozib yuborish.** Egasi botga istalgan xabarni yozadi, bot "Qayerga?" deb so'raydi: kanal, guruh yoki obunachilar. Keyin "Hozir" yoki "Vaqtini belgilash" tanlanadi.
- **Yangi xabar (panelda).** Matn, rasm, havolali tugma.
- **Vaqt.** Bir marta, har kuni yoki haftaning tanlangan kunlari. Vaqt Toshkent bo'yicha.
- **Ro'yxat.** Tahrirlash, to'xtatish, davom ettirish, o'chirish.
- **"Avval o'zimga sinov yuborish" tugmasi.**
- **Statistika.** Obunachilar, yuborilgan, yetib bormagan (sababi bilan).
- **Ko'rinish.** O'zbekcha, telefonga mos, Telegram'ning yorug' va qorong'i rejimiga o'zi moslashadi.

### Egasi tanlagan qo'shimchalar
1. **Kontent-kalendar.** Oy ko'rinishida qaysi kuni nima chiqadi, qaysi kun bo'sh.
2. **Shablon va imzo.** Tayyor postlar saqlanadi, post tagiga imzo o'zi qo'shiladi.
3. **Albom, video, so'rovnoma.** Viktorina ham.
4. **Avto-o'chirish va qadash.** Reklama vaqti tugagach o'chadi yoki chat tepasiga qadaladi.
5. **Konkurs.** Tugma bilan qatnashish, a'zolikni tekshirish, tasodifiy g'olib.
6. **Guruh yordamchisi.** Yangi a'zoni kutib olish, begona reklama havolasini o'chirish.
7. **Premium emoji to'plami.** Original, harakatlanuvchi emojilar yasaladi va bot nomidan to'plam qilib chiqariladi.

### Hozircha qo'shilmaydi (keyin so'ralsa bo'ladi)
AI post yozuvchi, tugma bosilishini sanash.

## Qayerda ishlaydi

**Tanlov: Cloudflare Workers + D1 + Cron Triggers + Queues, bepul tarif.** Kompyuter o'chiq bo'lsa ham ishlaydi.

- *Workers*: kodimiz ishlaydigan joy.
- *D1*: ma'lumotlar bazasi, ya'ni obunachilar va postlar ro'yxati.
- *Cron Triggers*: har daqiqada botni uyg'otadigan budilnik.
- *Queues*: navbat, xabarlar shoshmasdan, tartib bilan ketadi.

### Bepul tarif chegaralari (2026-12-29 da tekshirildi)

| Nima | Bepul chegara | Bizga yetadimi |
|---|---|---|
| So'rovlar | kuniga 100 000 | Ha. Juda faol guruhda har xabar bitta so'rov bo'ladi, kuzatamiz |
| Bir ishga tushishda protsessor vaqti | 10 ms | Tor joy: ishni mayda bo'laklarga bo'lamiz |
| Bir ishga tushishda tashqi so'rov | 50 | Shuning uchun bir bo'lakda 20-25 kishi |
| Cron | 5 ta | Bizga 1 ta kerak |
| D1 o'qish / yozish | kuniga 5 000 000 / 100 000 qator | Ha. Oshsa, o'sha kuni baza xato qaytaradi, 00:00 UTC da (Toshkentda 05:00) yangilanadi |
| D1 hajmi | bitta baza 500 MB | Ha |
| Queues | kuniga 10 000 amal | Hisobda 10 000 kishiga bir marta tarqatish taxminan 1 500 amal |

Xulosa: hisob bo'yicha 10 000 obunachiga kuniga bir-ikki marta yuborish bepul tarifga sig'adi. **Bu hisob, hali sinov emas**, 6-bosqichda soxta obunachilar bilan tekshiriladi. Sig'masa, pullik tarif oyiga kamida 5 dollar. Egasidan so'ramasdan ulanmaydi.

Nega Vercel emas: bepul tarifida budilnik kuniga faqat bir marta ishlaydi.

Manbalar: [Workers chegaralari](https://developers.cloudflare.com/workers/platform/limits/), [D1 chegaralari](https://developers.cloudflare.com/d1/platform/limits/), [D1 narxi](https://developers.cloudflare.com/d1/platform/pricing/), [Queues bepul tarifda](https://developers.cloudflare.com/changelog/post/2026-02-04-queues-free-plan/), [Workers narxi](https://developers.cloudflare.com/workers/platform/pricing/), [Vercel cron](https://vercel.com/docs/cron-jobs/usage-and-pricing). Sahifalar qidiruv orqali o'qildi, to'g'ridan-to'g'ri ochilmadi: 2-bosqichda Cloudflare panelidagi raqamlar bilan yana solishtiriladi.

## Telegram qoidalari va ularning ta'siri

| Qoida | Bizda qanday bo'ladi |
|---|---|
| Soniyasiga hammaga jami 30 tagacha, bitta chatga 1 ta, guruhga daqiqasiga 20 ta xabar | Navbat 20-25 tezlikda yuboradi |
| 429 xato: "kuting" | Telegram aytgan soniya kutiladi, keyin qayta uriniladi |
| Bot premium emojini shaxsiy chat va guruhga faqat egasida Telegram Premium bo'lsa yubora oladi | Bot Premium bor akkauntdan ochilishi **shart** |
| Kanalga premium emoji faqat Fragment'dan pullik username olgan botga ruxsat | Bunday post vaqti kelganda egasiga keladi, u kanalga qo'lda uzatadi. Oddiy emojili postni bot kanalga o'zi chiqaradi |
| Rasm yoki video ostidagi matn 1 024 belgigacha, rasmsiz matn 4 096 belgigacha | Panel belgilarni sanab, oshsa ogohlantiradi |
| Albomda 2-10 ta fayl, tugma qo'yib bo'lmaydi | Tugma kerak bo'lsa, albomdan keyin alohida xabar bo'lib chiqadi |
| Xabar yuborilganidan keyin 48 soat ichida o'chirilishi mumkin | Avto-o'chirish eng ko'pi 47 soat. Uzoqroq reklamada bot "o'chiring" deb eslatadi |

Manbalar: [Bot API](https://core.telegram.org/bots/api), [Bot API o'zgarishlari](https://core.telegram.org/bots/api-changelog), [Bots FAQ](https://core.telegram.org/bots/faq).

## Xavfsizlik va ishonchlilik
- **Faqat rasmiy Bot API.** Shaxsiy akkaunt orqali hech narsa yuborilmaydi.
- **Kimga boradi.** Faqat `/start` bosganlarga va bot admin qilingan kanal yoki guruhlarga. `/stop` bosgan yoki botni bloklagan odam ro'yxatdan chiqadi.
- **Panelga faqat egasi kiradi.** Server har so'rovda Telegram imzosini (initData) va Telegram ID'ni tekshiradi.
- **Token.** Kodga, chatga, GitHub'ga yozilmaydi. Egasi uni Cloudflare'dagi Settings → Variables and Secrets bo'limiga o'zi kiritadi, turi "Secret".
- **Ikki marta ketmaslik.** Har bo'lak yuborishdan oldin bazada band qilinadi. Yuborish paytida aloqa uzilib, Telegram javobi kelmasa, xabar yetgan-yetmagani noma'lum bo'ladi: bunday xabar qayta yuborilmaydi, statistikada "noaniq" deb turadi.
- **Rasmlar.** Telegram serverida saqlanadi, alohida pullik ombor kerak emas.

## Har bosqichda nima bo'ladi

**2. Tayyorgarlik.** Kompyuterga dastur o'rnatilmaydi. Har biri alohida qadam:
- [ ] GitHub'da alohida **yopiq** repo (VIP English'ga aralashmaydi), bu fayl ham o'sha yerga ko'chadi
- [ ] BotFather'da yangi bot, Premium bor akkauntdan (VIP English boti ishlatilmaydi)
- [ ] Cloudflare'da bepul akkaunt (karta so'rasa, kiritilmaydi)

**3. Eng oddiy bot.**
- [ ] Cloudflare repoga ulanadi, kod o'zgarsa o'zi yangilanadi
- [ ] Token va Telegram ID maxfiy joyga kiritiladi
- [ ] `/start` va `/stop` ishlaydi

**4. Avtomatik yuborish.**
- [ ] Baza, budilnik, navbat
- [ ] Botga yozib yuborish: joy va vaqt tanlash
- [ ] 429 da kutish, ikki marta ketmaslik, bloklaganlarni chiqarish

**5a. Asosiy panel.**
- [ ] Kirishni tekshirish, yangi xabar, vaqt, ro'yxat, sinov yuborish, statistika

**5b. Qo'shimchalar, bittadan.**
- [ ] Shablon va imzo
- [ ] Kontent-kalendar
- [ ] Albom, video, so'rovnoma
- [ ] Avto-o'chirish va qadash
- [ ] Premium emoji to'plami
- [ ] Konkurs
- [ ] Guruh yordamchisi

**6. To'liq sinov.**
- [ ] 10 000 soxta obunachi bilan tezlik va bepul chegaralar (haqiqiy odamlarga yuborilmaydi)
- [ ] Xatolar: 429, bloklangan bot, uzilgan aloqa, takroriy uyg'onish
- [ ] Egasining telefonida haqiqiy kanal va guruhda sinov

**7. Yakun.**
- [ ] O'zbekcha qo'llanma, hammasi GitHub'da

## Kelishilgan tartib
- Har bosqich va har qadamdan keyin to'xtab, egasi "davom" deyishi kutiladi.
- Pullik xizmat va ma'lumot o'chirish faqat egasi rozi bo'lsa.
- Sinalmagan narsa "tayyor" deyilmaydi.
