# سجل الفحص المحلي

الإصدار 0.1.0، البناء 1، البنك 1 على لينكس. يحدّد الالتزام الذي يضيف هذا السجل النسخة المحلية، ويمكن عرضه بأمر `git log -1 --format=%H -- CHECKS.md`. الوقت أدناه وقت جمع أدلة الفحص بالتوقيت العالمي.

- نجح تثبيت نظيف من ملف القفل في مجلد معزول باستخدام ذاكرة npm المحلية فقط مع تعطيل سكربتات التثبيت. ظهرت تحذيرات تقادم لتبعيات غير مباشرة، منها glob.
- نجح فحص التنسيق باستخدام Prettier وفحص الأنواع واختبارات جولة المئة والتدريب والمراجعة والتخزين المحاكى واللغة. أصلحنا انتظار تهيئة الشاشة داخل الاختبار والتحذير الخاص بمفاتيح عناصر المعادلة وأعدنا الفحص.
- نجح التجميع المحلي لكل نظام دون اتصال. البصمات تخص الحزم المجمعة هنا وقد تختلف عند إعادة التجميع.
- لم تُبنَ حزمة هاتف أصلية. لا يتوفر Xcode أو Java أو adb في مسار الخادم. لم تُختبر أجهزة أو محاكيات أو أداء فعلي أو تكبير الخط أو VoiceOver أو TalkBack أو جودة الصوت. لم يُنفذ فحص ثغرات مباشر أو فحص أذونات النسخة الأصلية أو النسخ الاحتياطي. لم يُشغّل سير العمل الخارجي.

## دليل الفحص والبصمات

```text
Fri Dec 18 03:06:15 UTC 2026

> qudrat-solo@0.1.0 check
> tsc --noEmit && jest --runInBand

PASS ./App.test.tsx
PASS ./reading.test.ts
PASS ./Formula.test.tsx
PASS ./engine.test.ts
PASS audio/scripts.test.ts

Test Suites: 5 passed, 5 total
Tests:       83 passed, 83 total
Snapshots:   0 total
Time:        4.596 s, estimated 5 s
Ran all test suites.
a6c66719d9c84ce226ee215e457fd39d6b62d429227b7cac0e71119a3e257d7e  bank.json
54c6e3749a22b05853f17a7116ee0d601958feb34d9e14d0837b9e7bbd6f8ea2  package-lock.json
cfc865b6f834cd9e937b8b2245f3302e197a9a220e1f546bcd3147e9b388f77d  dist/_expo/static/js/android/index-86186b4fc21db6f499f90d57fd412353.hbc
d2fbfd8067c1af72c8cdc2e577d14e50e12bcdfa22b54ae6e08aeb710a189bf6  dist/_expo/static/js/ios/index-e359bd719b1d8d033a16c6c5907d3d8f.hbc
```
