# Gusto Caffè — Shopify Online Store 2.0 Theme Migration

Dieses Dokument beschreibt die vollständige Umstellung der interaktiven **Gusto Caffè** React/Vite/Three.js-Anwendung in ein installierbares **Shopify Online Store 2.0 Theme** für **gustocaffe.de** – ohne Headless-SPA und ohne `iframe`.

---

## 1. Architekturüberblick

| Bereich | Aufgabe | Speicherort |
| --- | --- | --- |
| **Wiederverwendbare Kernmodule** | Reine Geometrie (`POUCH_ASPECT`, `computePouchZ`), Mathematik/Animationen (`math.ts`), 3D-Stage (`threeStage.ts`), Canvas-Freistellung (`assetProcessor.ts`), `flyToCart.ts`, Shopify Ajax Cart Client (`shopifyCart.ts`) | `src/lib/` |
| **Theme Runtime (JavaScript & CSS)** | Storefront-Controller (Ajax Cart, Store- & Katalog-Modal, Predictive Search, Produktvarianten-Formulare) & 3D-Erlebnis-Controller (Hero, Inside-Story, Shop-Grid, 3er-Pack-Konfigurator, Theme-Editor-Hooks) | `src/theme/theme.ts`, `src/theme/experience.ts`, `src/theme/theme.css` |
| **Shopify OS 2.0 Theme (Liquid & JSON)** | Server-gerenderte HTML-Struktur, echte Shopify-Produktdaten, Metafelder, Übersetzungen, Theme-Einstellungen und JSON-Templates | `theme/` |
| **React-Vorschau (unverändert nutzbar)** | Ursprüngliche lokale Vorschau-App für Entwicklung/Tests | `src/App.tsx`, `src/components/` |
| **Build & Paketierung** | Kompiliert CSS & JS flach nach `theme/assets/`, kopiert Schriften/Fallback-Bilder, prüft Liquid/JSON/Assets und erstellt die ZIP-Datei | `scripts/build-theme.mjs` |

### Architekturentscheidungen im Detail
- **Keine leere SPA / kein Iframe:** Navigation, Hero-Typografie, Shop-Karten, 3er-Pack-Auswahl, Produktseiten, Kollektionen, Warenkorb, Suche und CMS-Seiten werden direkt über Liquid und JSON-Templates gerendert.
- **Eine einzige Warenkorb-Quelle:** Alle Warenkorb-Aktionen (`+` auf Shop-Karten, 3er-Pack-Konfigurator, Katalog-Modal, Produktformular, Drawer und `/cart`) laufen ausschließlich über einen gemeinsamen `ShopifyCartClient` gegen `window.Shopify.routes.root` (`/cart.js`, `/cart/add.js`, `/cart/change.js`).
- **Predictive Search & `/search`-Fallback:** Die Live-Suche im Katalog-Modal ruft `/search/suggest.json` mit gültigem Shopify-Limit (`resources[limit]=10`) auf, kennzeichnet Ergebnisse klar als Vorschläge („Vorschläge (max. 10)“) und verlinkt direkt auf die vollständige Store-Suche (`/search?q=...&type=product`).
- **3D-Stage nur auf der Startseite:** `gusto-experience.js` (inkl. `three`) wird in `theme/layout/theme.liquid` ausschließlich geladen, wenn `template.name == 'index'`. Unterseiten bleiben schlank.
- **Gezielte Theme-Editor-Events:** `shopify:section:unload` zerstört das WebGL-Canvas nur dann, wenn die Hero-Section (`[data-gusto-3d-root]`) selbst entladen wird; beim Neuladen oder Verschieben anderer Sections werden lediglich Section-Listener sauber erneuert.
- **Exakte Liquid-Bool-Filter (`allow_false: true`):** Alle booleschen Settings (`intro_enabled`, `autoplay_default`, `cutoutBackground`, `show_shipping_bar`) verwenden `| default: ..., allow_false: true`, damit `false` im Theme-Editor zuverlässig erhalten bleibt.
- **`flyToCart` erst nach Bestätigung:** Flug-Animation und Warenkorb-Badge-Bump starten erst nach erfolgreicher HTTP-200-Antwort von `/cart/add.js`. Bei 422-Bestandsfehlern wird direkt am jeweiligen Bereich eine Fehlermeldung eingeblendet.
- **Transparente PNGs, Rückseiten & keine Fake-Barcodes:** `assetProcessor.ts` erkennt bereits freigestellte PNGs anhand der Rand-Transparenz und unterstützt Shopify-CDN-Bilder per CORS-`fetch()`→`Blob`-Fallback. Ohne hinterlegtes Rückseitenbild (`custom.gusto_3d_back_image`) wird das Röstprofil prozedural gerendert – **ohne** synthetische Platzhalter-EANs; ein Barcode erscheint nur bei explizit hinterlegtem `custom.gusto_barcode` bzw. Theme-Setting.

---

## 2. Build-Pipeline & Verifizierung

### Tool-Versionen (geprüft in dieser Umgebung)
- Node.js: `v22.23.5`
- npm: `10.9.9`
- Vite: `^8.3.0` + `@tailwindcss/vite` `^4.3.3`
- esbuild: `^0.25.0`
- TypeScript: `^7.0.2`
- Three.js: `^0.187.0`

### Wichtige Befehle
```bash
# 1. Shopify Theme bauen, statisch validieren & als ZIP verpacken
npm run build:theme

# 2. Unit-Tests (Geometrie, Mathematik, Shopify Cart API, Predictive Search, Varianten-Matching)
npm test

# 3. TypeScript-Prüfung (ohne Dateien zu schreiben)
npm run lint

# 4. React-Vorschau bauen (nur für lokale Entwicklungsumgebung)
npm run build
```

### Build-Ausgaben
1. **Ungepacktes Theme-Verzeichnis:** `theme/`
   - `theme/assets/` ist strikt flach (keine Unterordner): `gusto-theme.css`, `gusto-theme.js`, `gusto-experience.js`, 11× `.woff2`-Schriften (`Archivo Black`, `DM Mono`, `Inter`), 6× Standard-Fallback-`.jpg`-Bilder.
   - Keine Referenzen auf `@google/genai`, `express`, `/src/assets/`, synthetische Barcodes oder ungültige Predictive-Search-Limits (`resources[limit]=24`).
2. **Installierbare ZIP-Datei:** `dist-theme/gusto-caffe-shopify-theme.zip` (enthält direkt auf oberster Ebene `layout/`, `templates/`, `sections/`, `snippets/`, `assets/`, `config/`, `locales/`, ohne `node_modules` und ohne äußeren Überordner).

---

## 3. Deployment auf GitHub / Shopify (ohne Live-Veröffentlichung)

> **Wichtige Struktur-Regel für Shopify GitHub Integration:** In diesem Entwicklungs-Repo liegt das Shopify-Theme im Unterordner `theme/`, während Shopify bei einer direkten GitHub-Integration die Ordner `layout/`, `templates/`, `sections/` usw. **im Root des verknüpften Branches** erwartet.

1. **Option A – Direkter ZIP-Upload als unveröffentlichtes Theme (sofort nutzbar):**
   - Shopify Admin → **Onlineshop → Themes → Theme hinzufügen → ZIP-Datei hochladen**
   - `dist-theme/gusto-caffe-shopify-theme.zip` auswählen. Alle Theme-Ordner liegen in dieser ZIP-Datei bereits direkt auf oberster Ebene. Das Theme wird als **Entwurf / unveröffentlichtes Theme** installiert.
2. **Option B – Separater Shopify-Deploy-Branch per `git subtree`:**
   - Auf dem lokalen Git-Klon bzw. per GitHub Actions den Unterordner `theme/` sauber in den Root eines eigenen Branches (z. B. `shopify-theme`) spiegeln:
     ```bash
     git subtree split --prefix=theme -b shopify-theme
     git push origin shopify-theme --force
     ```
   - In Shopify Admin über **Theme aus GitHub verknüpfen** ausschließlich diesen `shopify-theme`-Branch als **unveröffentlichtes Preview-Theme** verbinden (nicht `main`).

---

## 4. Erforderliche Einrichtung im Shopify-Admin (`gustocaffe.de`)

Diese Punkte können technisch erst direkt im Store des Kunden vervollständigt werden:

1. **Die 5 Hauptprodukte verknüpfen** (*Theme-Einstellungen → 3D Sorten*):
   - Für Sorte 01–05 das jeweilige Shopify-Produkt auswählen (`blend_1_product` bis `blend_5_product`).
   - **Strikte Varianten-Zuordnung:**
     - Wenn eine explizite `variant_id` (`blend_X_variant_id` oder Metafeld `custom.gusto_1kg_variant_id`) angegeben ist, muss sie exakt zu diesem Produkt gehören – bei ungültiger ID erfolgt kein stiller Fallback, sondern ein Hinweis und ein Link auf die Produktseite.
     - Ohne explizite `variant_id` wird nur dann direkt verknüpft, wenn das Produkt genau **1** Variante besitzt oder genau **eine** Variante als `1 kg` / `1000g` erkannt wird. Bei mehreren `1 kg`-Treffern (z. B. Mahlgrad/Bohnen) oder fehlendem Treffer bleibt die Karte im Modus `Optionen wählen` und verlinkt zur Produktseite.
   - Optionale Produkt-Metafelder (`custom.*`):
     - `custom.gusto_color` (Farbe HEX)
     - `custom.gusto_roast_subtitle`
     - `custom.gusto_ingredients`
     - `custom.gusto_3d_front_image` (freigestelltes Frontbild)
     - `custom.gusto_3d_back_image` (freigegebenes Rückseitenbild)
     - `custom.gusto_1kg_variant_id`
     - `custom.gusto_barcode` (nur echte GTIN/EAN, bleibt sonst ausgeblendet)
2. **Katalog-Modal Kollektionen verknüpfen** (*Theme-Einstellungen → Katalog-Modal*):
   - Bis zu 5 Kollektionen (z. B. Sortiment/Alle, Bohnenkaffee, Kaffeepads, Kapseln, Kaffeemaschinen) verknüpfen; unbelegte Tabs bleiben automatisch ausgeblendet.
3. **3er-Pack-Preis & Rabattregel (Shopify Bundles vs. Automatische Rabatte):**
   - Der 3er-Pack-Konfigurator berechnet im Browser stets die **tatsächliche Preissumme** der 3 gewählten Shopify-Varianten und fügt sie als echte Positionen in den Warenkorb ein – ohne fingierten Zielpreis oder pauschale Ersparnis-Versprechen.
   - Falls ein Paketpreis oder Mengenrabatt gewünscht ist, stehen im Shopify-Admin zwei Wege offen:
     - **Automatische Rabatte** (*Rabatte → Automatische Rabatte*, z. B. ab 3 Stück ausgewählter Produkte): greifen nativ im Shopify-Warenkorb und Checkout; echte Abzüge erscheinen dann automatisch über `cart.total_discount` im Cart-Drawer und auf `/cart`.
     - **Shopify Bundles**: erzeugt ein echtes Bundle-Produkt mit eigener Varianten-ID, falls feste Bundle-SKUs benötigt werden.
4. **Versandkostenhinweis & Fortschrittsbalken:**
   - Der Fortschrittsbalken im Warenkorb-Drawer ist standardmäßig **deaktiviert** (`show_shipping_bar: false`), bis der exakte Schwellwert mit *Shopify Admin → Einstellungen → Versand und Zustellung* abgeglichen ist.
5. **Rechtliche Menüs & Store-Angaben prüfen:**
   - Unter *Onlineshop → Navigation* Menüs für Unterseiten und Rechtliches (Impressum, Datenschutz, AGB, Widerrufsbelehrung) verknüpfen.
   - Im Bereich *Store-Infos & Vor-Ort-Service* Öffnungszeiten, Telefonnummer, E-Mail, Shopify-gehostete Videos (`store_video`, `intro_video`) und – falls gewünscht – bestätigte Kundenbewertungen (`store_show_reviews`) prüfen.

---

## 5. Bekannte technische Abweichungen & Prüfgrenzen

- **Abschnitt-Reihenfolge des 3D-Übergangs:** Für die nahtlose 3D-Kamera-/Packungsreise (**Hero → Röstung-Story → Shop-Grid**) müssen auf der Startseite die Sections `gusto-hero`, `gusto-inside` und `gusto-shop` in dieser Reihenfolge aktiv sein. Wenn `gusto-inside` oder `gusto-shop` im Theme-Editor ausgeblendet werden, bleibt die 3D-Packung sicher im jeweiligen Ausgangszustand.
- **2D-Fallback ohne WebGL:** Erkennt der Browser kein WebGL oder tritt ein `webglcontextlost`-Ereignis auf, blendet `gusto-no-webgl` automatisch statische 2D-Produktbilder im Hero, in der Story und in den Shop-Karten ein.
- **Prüfgrenzen dieser Container-Umgebung:** Die offizielle Shopify-CLI (`shopify theme check`) sowie echte Storefront-, Checkout- und Theme-Editor-Tests gegen `gustocaffe.de` konnten in diesem Container nicht ausgeführt werden. Alle JSON-Dateien, Section-Schemas, Asset-Verweise, Snippet-Aufrufe, `allow_false: true`-Regeln, Übersetzungsschlüssel (`de.default.json` & `en.json`) sowie das Verbot synthetischer Barcodes wurden über `scripts/build-theme.mjs`, `npm test` und `npm run lint` verifiziert. Die abschließende Live-Prüfung erfolgt über den Upload von `dist-theme/gusto-caffe-shopify-theme.zip` als unveröffentlichtes Theme in Shopify Admin.
