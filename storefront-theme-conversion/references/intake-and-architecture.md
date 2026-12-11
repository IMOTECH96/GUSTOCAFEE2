# الاستلام والمراجعة المعمارية وبنية Online Store 2.0

يغطي هذا المرجع المرحلة الأولى من التحويل: جرد الأدوات الفعلية، تشريح المشروع المصدري، تصميم بنية Shopify Online Store 2.0، ضبط حدود Schema وLiquid، وفصل مصدر التطوير عن حزمة القالب النهائية.

---

## 1. قائمة تدقيق المستودع وبيئة العمل (Pre-Flight Audit)

قبل كتابة أي سطر Liquid أو تعديل سكربت بناء، نفّذ الآتي:

1. **جرد الأدوات المتوفرة فعليًا**:
   - تحقّق من إصدارات `node`، مدير الحزم وملف القفل الفعلي (`package-lock.json` أو `bun.lock` أو `pnpm-lock.yaml` — لا تفترض وجود أحدهما دون فحص).
   - تحقّق من وجود `git` وسجل التعديلات، `vite` / `esbuild` / `tsc`، ومشغّل الاختبارات (`tsx` / `vitest` / `node --test`).
   - تحقّق من وجود أدوات Shopify والاختبار البصري: `shopify` CLI، `@shopify/theme-check-node`، `playwright` / `chromium`، وصلاحية الوصول إلى متجر اختبار.
   - دوّن كل أداة غائبة مع البديل الآمن وتأثيرها المباشر على بوابات القبول في `templates/test-report.md`.

2. **جرد المشروع المصدري**:
   - حدد نقاط الدخول (`index.html`, `src/main.tsx`, `src/App.tsx`) وملفات CSS العالمية (`src/index.css`, متغيرات `:root`, قواعد Tailwind).
   - احصر الخطوط (`@fontsource/*` أو خطوط محلية)، الصور الثابتة، الفيديوهات، ومكونات 3D/Canvas.
   - احصر كل مواضع التجارة التجريبية (Mock catalog, client-side cart state, hardcoded shipping/discounts, static promo chips, synthetic barcodes/IDs).
   - فرّق بين المنطق الصرف القابل لإعادة الاستخدام في المتصفح (الرياضيات، الهندسة، أدوات السلة) ومكونات React العرضية التي ستُترجم إلى Liquid + وحدات JS خفيفة دون حمل React نفسه إلى القالب إلا عند الضرورة القصوى.

3. **التمييز بين تعريفات المشروع المحلي وتعريفات المتجر**:
   - **تعريفات محلية**: سكربتات البناء (`scripts/build-theme.mjs`)، نقاط دخول JS/CSS، اختبارات الوحدة.
   - **تعريفات المتجر (Shopify Store Scope)**: المجموعات (`Collections`)، المنتجات والمتغيرات (`Products/Variants`)، تعريفات الميتافيلدز (`Metafield definitions`)، القوائم (`Navigation link_lists`)، والخصومات التلقائية (`Automatic Discounts`). لا يخلق القالب هذه الكيانات داخل المتجر، بل يقرؤها بأمان ويوفر حالات بديلة واضحة عند غيابها.

---

## 2. البنية القياسية لقالب Shopify Online Store 2.0

التزم بالهيكل الجذري الرسمي لقوالب Shopify (بدون مجلد تغليف خارجي داخل ملف الـ ZIP):

```text
theme/
├── assets/          # CSS وJS المجمعة، خطوط WOFF2، أيقونات أو صور أصلية لا تتغير عبر التاجر
├── config/
│   ├── settings_schema.json   # إعدادات القالب العامة فقط (الألوان، المجموعات المحورية، بيانات المتجر)
│   └── settings_data.json     # القيم الافتراضية الآمنة للمعاينة الأولية
├── layout/
│   └── theme.liquid           # الهيكل الموحد: content_for_header, content_for_layout, section groups
├── locales/
│   ├── en.default.json        # ملف اللغة الافتراضية الإلزامي (أو de.json إذا كان هو الافتراضي + en)
│   └── ...
├── sections/
│   ├── header-group.json      # Section group للرأس
│   ├── footer-group.json      # Section group للتذييل
│   └── *.liquid               # كل قسم مستقل وقابل لإعادة الترتيب عبر Theme Editor
├── snippets/                  # أجزاء قابلة لإعادة الاستخدام عبر {% render %} (الخطوط، البطاقات، الدرج، الجسر البياني)
└── templates/                 # قوالب JSON: index, product, collection, list-collections, cart, search, page, 404
```

### متطلبات `layout/theme.liquid` الأساسية
1. تضمين `{{ content_for_header }}` داخل `<head>` و`{{ content_for_layout }}` داخل `<main id="MainContent" role="main" tabindex="-1">`.
2. تمرير رابط الجذر الداعم لتعدد اللغات والأسواق:
   ```liquid
   root: (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || {{ routes.root_url | json }}
   ```
3. تحميل CSS قبل المحتوى عبر `{{ 'theme.css' | asset_url | stylesheet_tag }}` (تجنّب `preload` غير مبرر يسبب تحذيرات Theme Check).
4. تحميل سكربتات JS مع `defer` حصريًا: `<script src="{{ 'theme.js' | asset_url }}" defer></script>`، وفصل سكربتات التجارب الثقيلة (مثل Three.js) لتحميلها فقط في القوالب التي تستخدمها (`{%- if template.name == 'index' -%}`) أو عند وجود القسم المعني.
5. إظهار صنف تشخيصي للـ Design Mode على `<body>`: `{% if request.design_mode %} shopify-design-mode{% endif %}`.

---

## 3. حدود منصة Shopify الصارمة (مراجَعة عبر وثائق shopify.dev — 2026-12-11)

عدم احترام هذه الحدود يؤدي إلى رفض رفع الـ ZIP أو سقوط ملفات معينة بصمت و ظهور `404` عند المعاينة:

| القيد / المواصفة | الحد المعتمد في Shopify | أثر التجاوز وكيفية التحقق |
| :--- | :--- | :--- |
| **`name` في `{% schema %}`** (للقسم، الـ `blocks[]`، والـ `presets[]`) | **25 حرفًا كحد أقصى** | رفض القسم أو عدم ظهوره في المتجر رغم نجاح البناء المحلي. افحص الطول بعد فك مفاتيح الترجمة `t:...`. |
| **`Predictive Search API`** (`resources[limit]`) | بين **`1` و`10`** فقط (الافتراضي `10`) | خطأ HTTP `422` أو رفض الطلب. اقسر القيمة دائمًا بـ `clamp(limit, 1, 10)` قبل الإرسال. |
| **فلتر `default` في Liquid مع القيم المنطقية** | يعامل `false` و`nil` كقيمة فارغة | إذا مرّرت `false` لإعداد افتراضه `true` دون `allow_false: true` سيُتجاهل الإيقاف! اكتب دائمًا: `\| default: true, allow_false: true` أو `\| default: false, allow_false: true`. |
| **حدود Metafields** | Namespace: `2–20` حرفًا، Key: `3–255` حرفًا، JSON: حتى `128 KB` (قيمة عامة حتى `2 MB`) | رفض التعريف أو اقتطاع البيانات. |
| **قوالب JSON (`templates/*.json`)** | كل `type` داخل `"sections"` يجب أن يطابق ملفًا فعليًا في `sections/<type>.liquid` بدون لاحقة `.liquid` | فشل المعاينة أو اختفاء الصفحة (`404` على الرئيسية إذا سقط `index.json` أو أحد أقسامه). |
| **أبعاد الصور (`<img>`)** | إلزامية `width` و`height` صريحين في وسوم `<img>` | تحذير/خطأ `ImgWidthAndHeight` في Theme Check وتدهور CLS. |
| **عدد المنتجات في الحلقات** | حلقة Liquid على مجموعة دون `paginate` تتوقف افتراضيًا عند `50` منتجًا | استخدم `limit` منطقي في أقسام المعاينة، و`{% paginate %}` في قوالب `collection` و`search`. |

---

## 4. فصل مسارات البناء ونظافة الحزم (Build & Bundle Hygiene)

1. **لا تجمع React/Vite HMR داخل القالب**:
   - استخدم Tailwind CSS عبر ملف إدخال مخصص للقالب (`src/theme/theme.css`) يحدّد `@source "../../theme/**/*.liquid"` و`@source "./**/*.ts"` حتى تخرج الفئات المستخدمة في Liquid فقط بحجم مضغوط صغير.
   - اجمع JS عبر `esbuild` أو Rollup/Vite بصيغة `iife` أو `esm` نظيفة لكل نقطة دخول (`theme.js` عام، و`experience.js` اختياري للتجارب التفاعلية/3D).
2. **فحص نظافة المخرجات آليًا بعد كل بناء**:
   - تحقق من خلو مجلد `assets/` وملفات `.liquid`/`.json` من أي إشارات إلى `/src/`، `localhost`، `127.0.0.1`، `/@vite/`، مفاتيح أو بيئات تطوير، أو مكتبات مستوردة عن طريق الخطأ (مثل SDKs خادمية أو عملاء ذكاء اصطناعي غير مطلوبين).
3. **إدارة GitHub مقابل ملف ZIP**:
   - افصل بين مصدر الكود وملفات التسليم. إذا أُدير القالب عبر ربط GitHub المباشر مع Shopify أو عبر رفع ZIP يدوي، حافظ على أن يكون مجلد `theme/` متزامنًا دائمًا مع ناتج البناء الأخير، ولا ترفع تعديلات على `src/` دون إعادة توليد `theme/` ثم إعادة تغليف الـ `.zip`.
