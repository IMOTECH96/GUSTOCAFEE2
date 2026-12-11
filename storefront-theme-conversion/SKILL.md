---
name: storefront-theme-conversion
description: منهجية هندسية تنفيذية لتحويل واجهات React/Vite/TypeScript/Three.js (وما يماثلها) إلى قوالب Shopify Online Store 2.0 أصلية قابلة للإدارة والاختبار والتسليم مع الحفاظ الكامل على الهوية البصرية والتجربة التفاعلية، وتطبيق بوابات تحقق صارمة تعتمد على الأدلة الفعلية.
---

# مهارة تحويل واجهات المتاجر والتجارب التفاعلية إلى قوالب Shopify Online Store 2.0

هذه المهارة إطار هندسي تنفيذي يحوّل مشروع واجهة ويب تفاعلية (React / Vite / TypeScript / Three.js / WebGL أو بنية مشابهة) إلى **قالب Shopify Online Store 2.0 أصلي** جاهز للرفع والمعاينة والتعديل عبر Shopify Theme Editor، مع استبدال جميع البيانات والسلال التجريبية ببيانات المتجر الفعلية (`Liquid` + `Cart Ajax API` + `Predictive Search API` + `Metafields`) دون التضحية بالتصميم أو الحركة أو تجربة 3D.

---

## 1. نطاق الاستخدام وحدوده

### متى تُستخدم هذه المهارة؟
- عند طلب تحويل نموذج واجهة ويب أو متجر تفاعلي إلى قالب Shopify Online Store 2.0 أصلي قابل للرفع عبر ZIP أو `shopify theme push`.
- عند وجود تجربة بصرية خاصة (Scroll storytelling، 3D/WebGL، حزم منتجات ديناميكية، نماذج متغيرات، درج سلة مخصص) يجب نقلها بدقة بدل استبدالها بقالب عام.
- عند الحاجة لتحديث قالب Shopify محوّل سابقًا لإزالة بيانات ثابتة وجعله ديناميكيًا بيد التاجر، أو لإجراء تدقيق جودة وتغليف قبل التسليم.

### متى لا تُستخدم هذه المهارة؟
- عند بناء واجهة Headless منفصلة عبر Storefront GraphQL API / Hydrogen خارج نظام قوالب Shopify.
- عند عرض التطبيق داخل `<iframe>` أو تضمين تطبيق React كامل يعتمد على سلة محلية وهمية.
- عند بناء قالب Shopify عام من الصفر دون مرجع تصميم أو واجهة قائمة.

---

## 2. المدخلات والمخرجات الإلزامية

### المدخلات المطلوبة عند البدء
1. مستودع المشروع المصدري (الكود، الخطوط، الأصول، البنية، الاختبارات القائمة).
2. تحديد الصفحات/القوالب المطلوبة (`index`, `product`, `collection`, `list-collections`, `cart`, `search`, `page`, `404`).
3. خريطة البيانات التجارية المطلوبة (المجموعات Collections، الميتافيلدز Metafields، منطق الباقات، قيود المتغيرات).
4. نطاق الوصول المتاح (بيئة محلية فقط أم متجر اختبار Test Store / `shopify` CLI / متصفح headless).

### المخرجات الإلزامية عند التسليم
1. مجلد قالب OS 2.0 كامل ومنظّم (`layout/`, `templates/`, `sections/`, `snippets/`, `assets/`, `config/`, `locales/`) مع سكربت بناء قابل للتكرار.
2. ملف `.zip` نظيف صالح للرفع المباشر إلى Shopify مع بصمة `SHA-256` ومقارنة تطابق (`diff`) مع مجلد القالب.
3. ملفات التحقق والتسليم المكتملة استنادًا إلى القوالب في `templates/`:
   - `acceptance-checklist.md`
   - `test-report.md` (بحالات صريحة: `PASS` / `FAIL` / `BLOCKED` / `NOT RUN`)
   - `regression-matrix.md`
   - `client-handoff.md`

---

## 3. حدود الصلاحيات والأمان والصدق الهندسي

- **عدم النشر أو التعديل المباشر دون إذن صريح**: لا تنشر القالب على المتجر الحي، ولا تعدّل بيانات منتجات أو ميتافيلدز أو خصومات متجر العميل دون تفويض صريح. الاختبار يتم على نسخة غير منشورة (Unpublished Theme) أو في بيئة محلية مع توثيق ما يتطلب إجراءً يدويًا من التاجر.
- **منع الأسرار في حزمة القالب**: لا تضع أي مفاتيح API خاصة، رموز وصول (Admin/Storefront tokens)، بيانات عملاء حقيقية، روابط `localhost`، أو مقتطفات `/src/` داخل مجلد `theme/` أو ملف `.zip`.
- **الصدق في حالات الاختبار (`PASS` / `FAIL` / `BLOCKED` / `NOT RUN`)**:
  - لا تكتب `PASS` إلا بعد تشغيل فعلي والتحقق من النتيجة في النطاق نفسه.
  - إذا غاب المتصفح (`Chromium`/`Playwright`) أو غاب الوصول إلى متجر Shopify أو `shopify` CLI، سجّل البوابة المرتبطة كـ `BLOCKED` أو `NOT RUN` مع ذكر السبب، ولا تستبدل الاختبار البصري أو اختبار المتجر باختبار وحدة رياضية.
- **عدم التعميم الأعمى**: لا تفرض أسماء منتجات أو أعداد خانات ثابتة من مشروع سابق على مشاريع جديدة.

---

## 4. جرد الأدوات المبدئي (Pre-Flight Tool Inventory)

قبل أي تعديل، افحص البيئة وسجّل توفر كل أداة وحدد المسار الأساسي والبديل:

| الفئة | الأداة الأساسية | البديل الآمن عند الغياب | حالة البوابة عند الغياب |
| :--- | :--- | :--- | :--- |
| بناء وحزم JS/CSS | `node`, `npm`/`bun`, `vite`, `esbuild` | فحص يدوي + إيقاف البناء إن غاب المجمع | Gate A = `FAIL` إذا تعذّر البناء |
| اختبارات الوحدة وDOM | `tsx --test` / `vitest` / `jsdom` | `node --test` أو DOM mock خفيف مع تسجيل القيد | Gate B/C تُسجَّل بوضوح |
| فحص Liquid وSchema | `shopify theme check` / `@shopify/theme-check-node` | `scripts/verify-theme-package.mjs` | Gate A يسجل Theme Check كـ `NOT RUN` |
| اختبار المتصفح واللقطات | `playwright` / `chromium` | فحص حسابات الـ DOM الحقيقية + طلب فحص بشري في متصفح فعلي | Gate D = `BLOCKED / NOT RUN` |
| التغليف وفحص ZIP | `python3` (`zipfile`) + `unzip` + `diff` + `sha256sum` | `scripts/verify-theme-package.mjs --zip` | إلزامي قبل أي تسليم |
| متجر الاختبار والنشر | `shopify` CLI + Test Store Access | تسليم ZIP للرفع اليدوي على نسخة غير منشورة | Gate E = `BLOCKED` |

---

## 5. مسار التنفيذ الهندسي (8 مراحل وبوابات عبور)

### المرحلة 1 — الفحص المبدئي وخريطة البنية
- اقرأ: [`references/intake-and-architecture.md`](./references/intake-and-architecture.md)
- افحص مستودع المصدر وحدد: نظام التصميم، الخطوط، الأصول، الأجزاء التفاعلية، والبيانات الوهمية.
- صمّم خريطة القالب (Templates, Sections, Section Groups, Snippets, Global Settings, Bundle Entries) وافصل ملفات المصدر عن مخرجات `theme/`.

### المرحلة 2 — خط الأساس البصري والهوية
- اقرأ: [`references/visual-preservation.md`](./references/visual-preservation.md)
- التقط لقطات أو قياسات مرجعية للتصميم الأصلي قبل التحويل (Desktop + Mobile + حالات الفتح/الإغلاق).
- ثبّت متغيرات CSS والألوان والخطوط (`@font-face` + تغطية المحارف والأوزان) و`prefers-reduced-motion`.

### المرحلة 3 — البيانات التجارية والتكامل مع Shopify
- اقرأ: [`references/commerce-and-catalog.md`](./references/commerce-and-catalog.md)
- استبدل كل بيانات البيع والشحن والخصم الوهمية ببيانات Shopify الحقيقية عبر Liquid وMetafields.
- اختبر التعددية (`0`, `1`, `2`, `3`, `5`, `10`, `24+`، مجموعة فارغة، منتج نافد) وأمّن نموذج المنتج (Variant binding خارج `<form>`) وCart Ajax API عبر `key` ومعالجة أخطاء `422`.

### المرحلة 4 — تجارب 3D وWebGL والأصول التفاعلية
- اقرأ: [`references/three-dimensional-experiences.md`](./references/three-dimensional-experiences.md)
- افصل طبقة البيانات عن محرك WebGL وعن منطق السلة.
- طبّق التحميل التدريجي للخامات، حدود `DPR` والدقة، مفاتيح الكاش القابلة للإبطال، بديل 2D عند غياب WebGL، التنظيف الكامل `dispose()`، ومنع الرسوم الوهمية مثل الباركود العشوائي.

### المرحلة 5 — دورة حياة Theme Editor
- اقرأ: [`references/theme-editor-lifecycle.md`](./references/theme-editor-lifecycle.md)
- اربط التهيئة والتدمير بأحداث `shopify:section:load` و`shopify:section:unload` و`shopify:section:reorder` و`shopify:block:select`.
- عطّل شاشات الترحيب الحاجبة داخل `request.design_mode` وتأكد من عدم تسرب المستمعات أو أقفال التمرير.

### المرحلة 6 — التجاوب والخطوط والأداء وإمكانية الوصول
- اقرأ: [`references/responsive-layout-and-typography.md`](./references/responsive-layout-and-typography.md) و[`references/performance-and-accessibility.md`](./references/performance-and-accessibility.md)
- تحقّق من الترابط التخطيطي في الهاتف (دون مواضع `absolute` متداخلة)، وراجع أسلاف العناصر المثبتة (`position: fixed`) لمنع فخ `transform` / `filter` / `backdrop-filter` / `contain`.
- طبّق ميزانيات الحزم، أبعاد الصور الصريحة (`width`/`height`)، ترتيب العناوين، وإرجاع التركيز في النوافذ المنبثقة.

### المرحلة 7 — الاختبار القائم على الأدلة وبوابات العبور
- اقرأ: [`references/testing-and-evidence.md`](./references/testing-and-evidence.md)
- نفّذ البوابات الست بالترتيب:
  - **Gate A**: الفحص الساكن، Liquid/Schema، ونظافة الحزمة (`scripts/verify-theme-package.mjs` + `theme-check`).
  - **Gate B**: اختبارات المنطق الصرف (الرياضيات، التعددية، الحسابات، حدود البحث).
  - **Gate C**: اختبارات تكامل DOM الحقيقي (تبديل المتغيرات، حساب التفاف العنوان، السلة).
  - **Gate D**: اختبار المتصفح الحقيقي ولقطات Desktop/Mobile على الرئيسية والصفحات الفرعية.
  - **Gate E**: اختبار متجر Shopify غير المنشور (تعديل Theme Editor، سلة حقيقية، أخطاء المخزون).
  - **Gate F**: مصفوفة الانحدار (`templates/regression-matrix.md`).
- **قاعدة الإيقاف**: لا تنتقل لمرحلة التسليم مع وجود `FAIL` في Gate A/B/C أو بدون توثيق صريح لحالة Gate D/E.

### المرحلة 8 — التغليف والتحقق النهائي والتسليم
- اقرأ: [`references/packaging-and-handoff.md`](./references/packaging-and-handoff.md)
- ابنِ حزمة `.zip` من مسار نظيف، وتحقّق من غياب المجلد المغلف الخارجي، وتطابق الملفات (`diff -rq`)، وبصمة `SHA-256`.
- املأ جميع قوالب التسليم تحت `templates/` وسلم الحزمة مع خطة تراجع آمنة وقائمة تنظيف البيانات التجريبية.

---

## 6. خريطة المراجع والقوالب والسكربتات

| الملف | متى تقرؤه أو تستخدمه؟ |
| :--- | :--- |
| [`references/intake-and-architecture.md`](./references/intake-and-architecture.md) | عند بدء المشروع لتدقيق المستودع وبناء هيكل OS 2.0 وضبط حدود Schema والحزم |
| [`references/visual-preservation.md`](./references/visual-preservation.md) | قبل نقل CSS/الخطوط/الحركات لضمان التطابق البصري وتغطية المحارف |
| [`references/commerce-and-catalog.md`](./references/commerce-and-catalog.md) | عند ربط المنتجات، المجموعات، الميتافيلدز، المتغيرات، البحث التنبؤي، والسلة |
| [`references/three-dimensional-experiences.md`](./references/three-dimensional-experiences.md) | عند تحويل أي تجربة Three.js / WebGL / Canvas تفاعلية وربطها ببيانات المتجر |
| [`references/theme-editor-lifecycle.md`](./references/theme-editor-lifecycle.md) | عند بناء تهيئة JavaScript داخل أقسام Shopify ودعم Design Mode |
| [`references/responsive-layout-and-typography.md`](./references/responsive-layout-and-typography.md) | عند معالجة تخطيط الهاتف، الالتفاف متعدد الأسطر، وفخاخ `position: fixed` |
| [`references/performance-and-accessibility.md`](./references/performance-and-accessibility.md) | قبل التغليف لضبط ميزانيات JS/CSS، LCP، أمان XSS، وإمكانية الوصول WCAG AA |
| [`references/testing-and-evidence.md`](./references/testing-and-evidence.md) | لتخطيط وتنفيذ Gates A–F وتوثيق الأدلة دون مبالغة أو تلفيق |
| [`references/packaging-and-handoff.md`](./references/packaging-and-handoff.md) | عند تجهيز الـ `.zip` النهائي ودليل التاجر وخطة التراجع |
| [`references/project-lessons.md`](./references/project-lessons.md) | لمراجعة الأخطاء الواقعية المستخلصة من حالة دراسة Gusto Caffè (سجل دروس فقط، لا قواعد عامة جامدة) |
| [`templates/acceptance-checklist.md`](./templates/acceptance-checklist.md) | قائمة فحص التوقيع النهائي قبل تسليم أي قالب |
| [`templates/test-report.md`](./templates/test-report.md) | قالب تقرير الاختبارات اليومي/النهائي ببوابات الأدلة الرسمية |
| [`templates/client-handoff.md`](./templates/client-handoff.md) | قالب التسليم الرسمي للعميل والتاجر |
| [`templates/regression-matrix.md`](./templates/regression-matrix.md) | مصفوفة إعادة الاختبار عند إصلاح أي عطل مرتبط بملفات أخرى |
| [`scripts/verify-theme-package.mjs`](./scripts/verify-theme-package.mjs) | سكربت فحص ساكن آمن بدون إنترنت لمجلد القالب وحزمة `.zip` وأحجام الأصول |
