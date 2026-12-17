# الفحّام للنقل | Fahham 🚌

تطبيق حجز سرفيس الطلاب من **قرية بليون إلى مدينة إدلب** وبالعكس.
الطالب يحجز قبل بيوم، والسائق يرى ركاب اليوم التالي مفروزين ذكوراً/إناثاً وحسب أماكن النزول.

- **التقنيات:** HTML / CSS / JavaScript صرف (بدون إطار عمل) + Supabase + Capacitor (أندرويد) + PWA
- **الهوية:** أخضر صنوبري `#07332F`، زمردي `#0E7C66`، نعناعي `#D9F2E6`، رملي `#F6EBD9`، كهرماني `#FF7A45`
- **الأدوار:** مدير `admin` · سائق `driver` · راكب/طالب `passenger` (الافتراضي عند التسجيل)

## المزايا

- تسجيل الدخول **عبر Google/Gmail فقط** (Supabase Auth OAuth + PKCE). عند أول دخول
  تظهر شاشة «إكمال الملف» مرة واحدة لطلب رقم الهاتف (ليصل إليك السائق) والجنس
  (لفرز ذكور/إناث)، والاسم يأتي من Google مع إمكانية تعديله. لا حجز قبل إكمال
  الملف، وبعدها لا يُطلب مجدداً (قابل للتعديل من «حسابي»).
- الراكب: رحلات الغد افتراضياً، اختيار مكان الانطلاق والنزول، الجنس مُعبَّأ من الحساب وقابل للتعديل عند الحجز، عدد المقاعد، إلغاء قبل إغلاق الحجز (افتراضياً 21:00 مساء اليوم السابق)، صفحة «حجوزاتي».
- السائق: ركاب الغد لرحلاته المسندة، ملخص (الكل/ذكور/إناث)، فلترة بالجنس، فرز وتجميع حسب مكان النزول أو الانطلاق أو الجنس أو الاسم أو وقت الحجز، بحث بالاسم/الهاتف، تعليم «ركب/لم يحضر»، اتصال وواتساب.
- المدير: لوحة إحصاءات، إدارة الرحلات والأماكن والمستخدمين والأدوار، كل الحجوزات بفلاتر.
- **تصدير Excel (.xlsx) وPDF** (تقرير عربي RTL قابل للطباعة) يحترم الفلاتر والفرز الحاليين، مع عدّاد لكل مكان نزول.
- منع الحجز المكرر وتجاوز السعة ذرياً في قاعدة البيانات، وRLS دقيق لكل دور.

## التشغيل محلياً

```bash
cd Fahham
python3 -m http.server 8080
# افتح http://localhost:8080
```

قبل ربط Supabase يعمل التطبيق تلقائياً في **وضع المعاينة** ببيانات تجريبية
(رحلات غد وركاب ذكور وإناث) مع مبدّل دور للتجربة: راكب/سائق/مدير.

## إعداد Supabase (خطوة بخطوة)

1. أنشئ مشروعاً جديداً في [supabase.com](https://supabase.com) (المنطقة الأقرب: Frankfurt مثلاً).
2. من **SQL Editor** الصق محتوى [`supabase/schema.sql`](supabase/schema.sql) كاملاً واضغط **Run**
   (ينشئ الجداول والسياسات والدوال وبذرة الأماكن الافتراضية؛ إعادة تشغيله آمنة).
3. فعّل الدخول عبر Google:
   - في [Google Cloud Console](https://console.cloud.google.com) أنشئ مشروعاً، ثم
     **APIs & Services ← OAuth consent screen**: اسم التطبيق «الفحّام للنقل | Fahham»،
     ورابط الصفحة الرئيسية و`privacy.html` (لازمة لنشر الدخول للجميع)، ثم انشره (Production).
   - **Credentials ← Create OAuth client ID (Web application)**: أضف في
     Authorized redirect URIs رابط Supabase: `https://<project-ref>.supabase.co/auth/v1/callback`
   - في Supabase: **Authentication ← Sign In / Providers ← Google**: فعّله والصق
     Client ID وClient Secret.
   - في **Authentication ← URL Configuration**: ضع Site URL = رابط الموقع المنشور،
     وأضف Redirect URLs: رابط الموقع و`http://localhost:8080` للتجربة المحلية و`com.fahham.transport://login-callback` لتطبيق الأندرويد.
4. من **Project Settings ← API** انسخ **Project URL** و **anon public key**
   والصقهما في [`js/config.js`](js/config.js) مكان العناصر النائبة.
5. افتح التطبيق وادخل بحساب Google وأكمل ملفك برقم هاتفك، ثم رقِّ نفسك إلى مدير من SQL Editor:

   ```sql
   update public.profiles set role = 'admin' where phone = '9639xxxxxxxx';
   ```

   (استبدل الرقم برقمك بصيغة `9639...`).
6. من لوحة المدير: عدّل أماكن الانطلاق/النزول الافتراضية
   (نقطة انطلاق بليون الرئيسية، ساحة بليون، جامعة إدلب، مركز مدينة إدلب…)
   وأنشئ رحلات الغد وأسند السائقين (بعد ترقيتهم من صفحة المستخدمين).

> ملاحظة أمان: مفتاح `anon` عام بطبيعته وآمن للنشر في الواجهة؛ الحماية الحقيقية
> من سياسات RLS في `schema.sql`. لا تضع مفتاح `service_role` في التطبيق أبداً.

## تطبيق الأندرويد (APK)

- محلياً: `npm install && npm run cap:sync` ثم افتح `android/` في Android Studio،
  أو `./gradlew assembleDebug` داخل `android/`.
- عبر GitHub Actions: كل دفع إلى `main` يبني APK ويتيحه كـ Artifact
  (`.github/workflows/android-apk.yml`)، ودفع وسم إصدار `v1.0.0` مثلاً ينشر
  GitHub Release فيه `Fahham.apk` — فيصبح رابط التحميل الدائم:

  ```
  https://github.com/mohammadlap/Fahham/releases/latest/download/Fahham.apk
  ```

- لبناء نسخة Release موقّعة أضف أسرار المستودع:
  `ANDROID_KEYSTORE_BASE64` و`ANDROID_KEYSTORE_PASSWORD` و`ANDROID_KEY_ALIAS` و`ANDROID_KEY_PASSWORD`.
- معرّف التطبيق: `com.fahham.transport`.

## الروابط المتوقعة بعد النشر

- الموقع (GitHub Pages): `https://mohammadlap.github.io/Fahham/`
- تحميل APK الدائم: الرابط أعلاه.

## بنية المشروع

```
index.html            هيكل الصفحة
privacy.html          سياسة الخصوصية (لازمة لنشر Google OAuth)
css/style.css         الهوية والتصميم (موبايل أولاً، RTL)
js/config.js          إعدادات Supabase (URL + anon key)
js/db.js              طبقة البيانات: Supabase أو وضع المعاينة
js/app.js             الواجهة وكل الصفحات والأدوار
js/export.js          تصدير Excel / PDF
supabase/schema.sql   الجداول + RLS + دالة الحجز الذرية + البذرة
manifest.json         PWA
service-worker.js     عمل دون اتصال
android/              مشروع Capacitor
scripts/              البناء وتوليد الأيقونات
```
