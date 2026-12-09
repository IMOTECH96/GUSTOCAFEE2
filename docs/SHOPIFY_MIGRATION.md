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
- **3D-Stage nur auf der Startseite:** `gusto-experience.js` (inkl. `three`) wird in `theme/layout/theme.liquid` ausschließlich geladen, wenn `template.name == 'index'`. Unterseiten bleiben schlank.
- **`flyToCart` erst nach Bestätigung:** Flug-Animation und Warenkorb-Badge-Bump starten erst nach erfolgreicher HTTP-200-Antwort von `/cart/add.js`. Bei 422-Bestandsfehlern wird direkt am jeweiligen Bereich eine Fehlermeldung eingeblendet.
- **Transparente PNGs & CORS-Support:** `assetProcessor.ts` erkennt bereits freigestellte PNGs anhand der Rand-Transparenz und schneidet keine hellen Verpackungsränder weg; für Shopify-CDN-Bilder existiert ein CORS-`fetch()`→`Blob`-Fallback, sowie ein Marken-Platzhalter falls ein Bild blockiert ist.
- **Rückseiten-Texturen:** Wenn im Theme-Editor oder Metafeld `custom.gusto_3d_back_image` ein freigegebenes Rückseitenbild hinterlegt wird, maskiert `assetProcessor.ts` dieses sauber auf die vordere Beutel-Silhouette. Ohne hinterlegtes Rückseitenbild wird weiterhin das prozedurale Röstprofil auf der Rückseite gerendert.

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

# 2. Unit-Tests (Geometrie, Mathematik, Shopify Cart API)
npm test

# 3. TypeScript-Prüfung (ohne Dateien zu schreiben)
npm run lint

# 4. React-Vorschau bauen (nur für lokale Entwicklungsumgebung)
npm run build
```

### Build-Ausgaben
1. **Ungepacktes Theme-Verzeichnis:** `theme/`
   - `theme/assets/` ist strikt flach (keine Unterordner): `gusto-theme.css` (51 KB), `gusto-theme.js` (28.4 KB), `gusto-experience.js` (591.2 KB), 11× `.woff2`-Schriften (`Archivo Black`, `DM Mono`, `Inter`), 6× Standard-Fallback-`.jpg`-Bilder.
   - Keine Referenzen auf `@google/genai`, `express` oder `/src/assets/` in den gebauten Theme-Bundles.
2. **Installierbare ZIP-Datei:** `dist-theme/gusto-caffe-shopify-theme.zip` (54 Dateien; enthält direkt auf oberster Ebene `layout/`, `templates/`, `sections/`, `snippets/`, `assets/`, `config/`, `locales/`, ohne `node_modules` und ohne äußeren Überordner).

---

## 3. Deployment auf GitHub / Shopify (ohne Live-Veröffentlichung)

> **Hinweis zur Git-Umgebung:** In diesem Container existiert kein `.git`-Verzeichnis und kein Remote-Repository. Nachfolgend die Schritte für das lokale/CI-Repository:

1. **Installation als unveröffentlichtes Theme (ZIP-Upload):**
   - Shopify Admin → **Onlineshop → Themes → Theme hinzufügen → ZIP-Datei hochladen**
   - `dist-theme/gusto-caffe-shopify-theme.zip` auswählen. Das Theme wird ausschließlich als **Entwurf / unveröffentlichtes Theme** installiert.
2. **GitHub-Branch-Integration (empfohlen für laufende Pflege):**
   - Den Inhalt des Ordners `theme/` auf einen eigenen Deploy-Branch (z. B. `shopify-theme`) pushen, sodass `layout/`, `templates/`, `sections/`, `snippets/`, `assets/`, `config/`, `locales/` direkt im Root dieses Branches liegen.
   - In Shopify Admin über **Theme aus GitHub verknüpfen** diesen Branch als **unveröffentlichtes Preview-Theme** verbinden.

---

## 4. Erforderliche Einrichtung im Shopify-Admin (`gustocaffe.de`)

Diese Punkte können technisch erst direkt im Live-Store des Kunden vervollständigt werden:

1. **Die 5 Hauptprodukte verknüpfen** (*Theme-Einstellungen → 3D Sorten*):
   - Für Sorte 01–05 das jeweilige Shopify-Produkt auswählen (`blend_1_product` bis `blend_5_product`).
   - Hat ein Produkt mehrere Varianten (z. B. `250g`, `500g`, `1 kg`), sucht `gusto-blends-data.liquid` automatisch nach `1 kg` / `1000g`. Ist keine eindeutige `1 kg`-Variante erkennbar, sollte entweder:
     - die exakte `variant_id` in `blend_X_variant_id` bzw. im Metafeld `custom.gusto_1kg_variant_id` eingetragen werden, oder
     - die Karte verlinkt bewusst auf die Produktseite (`Optionen wählen`), anstatt stillschweigend eine falsche Variante in den Warenkorb zu legen.
   - Optionale Produkt-Metafelder (`custom.*`):
     - `custom.gusto_color` (Farbe HEX)
     - `custom.gusto_roast_subtitle`
     - `custom.gusto_ingredients`
     - `custom.gusto_3d_front_image` (freigestelltes Frontbild)
     - `custom.gusto_3d_back_image` (freigegebenes Rückseitenbild)
     - `custom.gusto_1kg_variant_id`
2. **Katalog-Modal Kollektionen verknüpfen** (*Theme-Einstellungen → Katalog-Modal*):
   - Bis zu 5 Kollektionen (z. B. Sortiment/Alle, Bohnenkaffee, Kaffeepads, Kapseln, Kaffeemaschinen) verknüpfen; unbelegte Tabs bleiben automatisch ausgeblendet.
3. **3er-Pack-Preis & Rabattregel einrichten:**
   - Standardmäßig fügt der 3er-Pack-Konfigurator die 3 gewählten Varianten als echte Positionen zum regulären Shopify-Preis hinzu (`bundle_discount_active: false`), sodass keine irreführenden Fantasierabatte versprochen werden.
   - Soll ein echter Paket-Rabatt gelten: In Shopify Admin unter **Rabatte → Automatische Rabatte** (z. B. *Mindestmenge 3 Stück der ausgewählten Sorten → Fester Rabatt / Festpreis*) oder mit **Shopify Bundles** einrichten und erst danach in der Section **Gusto 3er-Pack Konfigurator** die Option **`3er-Pack Rabatt ist im Shopify-Admin aktiv`** einschalten sowie den **`bundle_target_price_cents`** und den Aktions-Chip im Header entsprechend pflegen.
4. **Versandkostenhinweis & Fortschrittsbalken:**
   - Der Fortschrittsbalken im Warenkorb-Drawer ist standardmäßig **deaktiviert** (`show_shipping_bar: false`), bis der exakte Schwellwert mit *Shopify Admin → Einstellungen → Versand und Zustellung* abgeglichen ist.
5. **Rechtliche Menüs & Store-Angaben prüfen:**
   - Unter *Onlineshop → Navigation* Menüs für Unterseiten und Rechtliches (Impressum, Datenschutz, AGB, Widerrufsbelehrung) verknüpfen.
   - Im Bereich *Store-Infos & Vor-Ort-Service* Öffnungszeiten, Telefonnummer, E-Mail, Shopify-gehostete Videos (`store_video`, `intro_video`) und – falls gewünscht – bestätigte Kundenbewertungen (`store_show_reviews`) prüfen.

---

## 5. Bekannte technische Abweichungen & Hinweise

- **Abschnitt-Reihenfolge des 3D-Übergangs:** Für die nahtlose 3D-Kamera-/Packungsreise (**Hero → Röstung-Story → Shop-Grid**) müssen auf der Startseite die Sections `gusto-hero`, `gusto-inside` und `gusto-shop` in dieser Reihenfolge aktiv sein. Wenn `gusto-inside` oder `gusto-shop` im Theme-Editor ausgeblendet werden, bleibt die 3D-Packung sicher im jeweiligen Ausgangszustand.
- **2D-Fallback ohne WebGL:** Erkennt der Browser kein WebGL oder tritt ein `webglcontextlost`-Ereignis auf, blendet `gusto-no-webgl` automatisch statische 2D-Produktbilder im Hero, in der Story und in den Shop-Karten ein.
- **Shopify Theme Check CLI:** Die offizielle `@shopify/cli` / `shopify theme check` war in dieser Container-Umgebung nicht vorinstalliert. Alle JSON-Dateien, Section-Schemas, Asset-Verweise, Snippet-Aufrufe und Übersetzungsschlüssel (`de.default.json` & `en.json`) wurden durch die automatisierte Validierung in `scripts/build-theme.mjs` vollständig geprüft. Eine zusätzliche Prüfung mit `shopify theme check` wird beim Pushen in das Ziel-Repository empfohlen.
