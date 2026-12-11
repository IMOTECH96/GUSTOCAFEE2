# Gusto Caffè — Shopify Online Store 2.0 Theme Migration

Dieses Dokument beschreibt die **Gusto Caffè** Shopify Online Store 2.0 Architektur für **gustocaffe.de** mit vollständig dynamischen Kollektionen, progressivem Textur-Loading und optionalem 2D/3D-Anzeigemodus.

---

## 1. Dynamische Kollektions-Architektur

| Bereich | Steuerung im Shopify Theme-Editor | Verhalten |
| --- | --- | --- |
| **Hero, Röstungs-Story & Shop-Grid** | *Theme-Einstellungen → Startseiten-Sortiment → `showcase_collection` & `showcase_limit` (1–24)* | Zeigt beliebige Shopify-Produkte direkt aus der gewählten Kollektion (0, 1, 3, 5, 10+ Produkte ohne Duplikate oder feste 5er-Grenzen). Bei leerer Kollektion erscheint ein sauberer Hinweis mit Katalog-Button. |
| **Darstellungsmodus (3D Beutel vs. 2D Produktbild)** | Global über `showcase_default_display_mode` oder pro Produkt via Metafeld `custom.gusto_display_mode` (`flat` / `pouch`), `custom.gusto_flat_card` (`true`) oder Produkt-Tag (`gusto-2d`, `no-3d`, `flat-card`) | Produkte im `flat`-Modus verwenden im Hero eine plane 2D-Präsentationskarte ohne Kaffeebeutel-Wölbung und im Shop-Grid ein klassisches Produktbild ohne Hintergrund-Cutout. |
| **3er-Pack Konfigurator (separat)** | *Theme-Einstellungen → Startseiten-Sortiment → `range_collection` & `range_limit` (1–16)* | Unabhängig von der Hero-Kollektion, sodass z. B. ESE-Maschinen im Hero gezeigt, aber vom 3er-Pack ausgeschlossen bleiben. Produkte mit `custom.gusto_bundle_eligible = false` werden automatisch übersprungen. |
| **Katalog-Modal (Gesamtsortiment)** | *Theme-Einstellungen → Katalog-Modal → `catalog_collections` (bis zu 50) + optionales Tab `Alle Produkte`* | Lädt über `/collections/<handle>/products.json?limit=24&page=N` (inkl. `/products.json`-Fallback für `all`) alle Produkte über die Schaltfläche **Mehr Produkte laden**, ohne festes 5-Produkt-Limit. |

---

## 2. Optionale Produkt-Metafelder (`custom.*`)

Alle Produktdaten (Titel, Preis, URL, Variante, Verfügbarkeit, Standard-Produktbild) kommen direkt vom Shopify-Produkt. Folgende Metafelder sind komplett optional:

- `custom.gusto_color` (Farbe als HEX, z. B. `#9fb0e3`; sonst automatische Farbpalette)
- `custom.gusto_display_title` (optionaler Kurztitel für Hero & Karte; sonst `product.title`)
- `custom.gusto_display_mode` (`pouch` für 3D-Beutel oder `flat` für normales 2D-Produktbild)
- `custom.gusto_flat_card` (Boolean `true` als Kurzform für `flat`)
- `custom.gusto_3d_front_image` (optionales freigestelltes Frontbild; sonst `product.featured_image`)
- `custom.gusto_3d_back_image` (optionales Rückseitenbild; sonst automatisch generiertes Info-/Röstprofil)
- `custom.gusto_cutout_bg` (Boolean; für `pouch` standardmäßig `true`, für `flat` standardmäßig `false`)
- `custom.gusto_roast_subtitle` (Untertitel auf der Rückseite; sonst `product.vendor`)
- `custom.gusto_ingredients` (Text auf der Rückseite; sonst gekürzte `product.description` / `product.type`)
- `custom.gusto_analysis` (zeilenweises Röst-/Datenprofil `Bezeichnung|Wert|bold`; sonst Marke/Kategorie/Variante)
- `custom.gusto_weight_label` (z. B. `1000 g`; sonst gewählte Variantenbezeichnung)
- `custom.gusto_1kg_variant_id` (explizite Varianten-ID für Direkt-Warenkorb)
- `custom.gusto_barcode` (echte GTIN/EAN; sonst `variant.barcode` oder ausgeblendet)
- `custom.gusto_bundle_eligible` (`false`, um einzelne Produkte in der `range_collection` auszuschließen)

---

## 3. Performance & Progressives Textur-Loading

- `src/lib/assetProcessor.ts` und `src/lib/threeStage.ts` laden und verarbeiten beim Öffnen **nur den aktiven Hero-Artikel sowie direkte Nachbarn** (`loadSingleBlendAsset`, `ThreePackStage.setBlendAsset`).
- Weitere Shop- und 3er-Pack-Texturen werden per `IntersectionObserver` gestaffelt und priorisiert nachgeladen (auf Smartphones mit reduzierter Canvas-Auflösung `420px` und Parallelität `1`), sodass auch bei großen Kollektionen kein initialer Block entsteht.

---

## 4. Build & Prüfung

```bash
npm test
npm run lint
npm run build:theme
```

Das fertig gepackte Theme liegt unter `dist-theme/gusto-caffe-shopify-theme.zip` (flache Root-Ordner `layout/`, `templates/`, `sections/`, `snippets/`, `assets/`, `config/`, `locales/`) und kann in Shopify unter **Onlineshop → Themes → ZIP-Datei hochladen** als unveröffentlichtes Theme getestet werden.
