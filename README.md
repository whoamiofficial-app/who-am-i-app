# من أكون · who am i

تطبيق أندرويد لمكتبة فيديوهات عن علم النفس، أنماط الاضطرابات الشخصية وعلاجها، الانعكاسات، التشافي والتعافي من العلاقات السامة، وفك التعلق.
مع أقسام لحجز الجلسات والإعلان، ومنطقة مشرفة محمية بكلمة سر.

An Android app: a curated video library on psychology, personality-disorder patterns, reflections, healing from toxic relationships and detaching, with session booking, advertising, and a passphrase-protected moderator area.

## المحتوى / Content

- 51 فيديو عربي (وبعض الفيديوهات الإنجليزية من متخصصين) موزعة على 5 أقسام، مع قسم يجمع مقاطع تيك توك.
- الفيديوهات تُعرض من يوتيوب داخل التطبيق، وملكيتها لأصحابها. التطبيق لا ينزّل أو يعيد نشر أي فيديو.
- Videos are shown as YouTube embeds and remain the property of their creators.


## التحميل / Download

نزّل ملف `who-am-i-1.0.apk` من صفحة الإصدارات (Releases) وثبّته على أندرويد 5 أو أحدث.
Android may warn that the app is from an unknown source; allow installation for your browser or file manager once.

## لقطات / Screenshots

| | |
|---|---|
| ![home](docs/screenshots/home.png) | ![video](docs/screenshots/video.png) |
| ![sessions](docs/screenshots/sessions.png) | ![ads](docs/screenshots/ads.png) |
| ![tiktok](docs/screenshots/tiktok.png) | ![settings](docs/screenshots/settings.png) |



## نسخة الويب / Web version

<https://whoamiofficial-app.github.io/who-am-i-app/>

نفس المحتوى يفتح في متصفح الموبايل (سفاري أو كروم) من غير تثبيت، ومن الممكن إضافته للشاشة الرئيسية.
On the web, comments, saved bookings and ad requests live in that browser on that device, and the moderator passphrase is set and kept locally in that browser. Nothing is sent to a server.

## الأقسام / Sections

- مكتبة الفيديوهات: 51 فيديو في 5 أقسام مع بحث، وقسم تيك توك.
- احجز جلسة: دعم نفسي، استشارة فردية، جلسة توعية.
- أعلن معنا: ثلاث باقات وطلب إعلان.
- الإعدادات: منطقة المشرفة المحمية بكلمة سر.

## البناء / Build

المشروع لا يستخدم Gradle. البناء بأدوات أندرويد الرسمية مباشرة:

```bash
# يحتاج: JDK 17، build-tools 34، platform 35 (android.jar)
APP_NAME="من أكون" APP_TAGLINE="وعي · شفاء · تحرر · اكتشاف الذات" bash app/build.sh
```

- `app/` : كود التطبيق (AndroidManifest, res, java, assets/www)
- `app/assets/www` : واجهة التطبيق (HTML/CSS/JS) تخدم محليًا من داخل التطبيق
- `app/tools/make_catalog.py` : يبني كتالوج الفيديوهات من نتائج البحث ويتحقق من كل فيديو
- `app/build.sh` : aapt2 ← javac ← d8 ← zipalign ← apksigner

## الأمان / Security

كلمة سر المشرفة تُنشأ عند أول فتح لمنطقة المشرفة، وتُخزَّن كـ PBKDF2-SHA256 (150,000 دورة + salt عشوائي) في تخزين التطبيق الخاص فقط. لا توجد كلمة سر مكتوبة داخل الكود أو داخل الـ APK.

The moderator passphrase is set on first use and stored only as a salted PBKDF2-SHA256 hash in app-private storage. There is no hardcoded password anywhere in the source or the APK.

## البيانات / Data

كل التعليقات وطلبات الحجز والإعلانات تُحفظ على جهاز المستخدم فقط. لا يوجد سيرفر مشترك بعد، لذلك لا تصل تعليقات الأجهزة الأخرى إلى المشرفة، وطلبات الحجز تُرسل بالبريد من داخل التطبيق.

## التوقيع / Signing

الـ APK موقّع بمفتاح خاص لا يُرفع إلى المستودع. أي تحديث مستقبلي لازم يُوقَّع بنفس المفتاح.
