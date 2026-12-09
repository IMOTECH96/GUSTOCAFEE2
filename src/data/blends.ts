export interface BlendAnalysisRow {
  label: string;
  value: string;
  bold?: boolean;
}

export interface CoffeeBlend {
  id: string;
  index: number;
  name: string;
  shortTag: string;
  color: string;
  price: number;
  weightGrams: number;
  roastSubtitle: string;
  ingredientsText: string;
  imageUrl: string;
  productUrl: string;
  bitIndex: number;
  analysis: BlendAnalysisRow[];
}

export const INITIAL_BLEND_INDEX = 1; // BORBONE BLU GRAN BAR (02)
export const BUNDLE_PRICE = 51.9;
export const BUNDLE_SAVINGS = 6.8;
export const FREE_SHIPPING_THRESHOLD = 100;
export const STANDARD_SHIPPING = 6.9;

export const HERO_VIDEO_URL =
  'https://www.gustocaffe.de/cdn/shop/videos/c/vp/e478c5ab59e4490ca44995535debd449/e478c5ab59e4490ca44995535debd449.HD-1080p-7.2Mbps-89126914.mp4?v=0';

export const STORE_VIDEO_URL =
  'https://www.gustocaffe.de/cdn/shop/videos/c/vp/e93c1973b09c496d93d1e21da6208f53/e93c1973b09c496d93d1e21da6208f53.HD-1080p-7.2Mbps-89127214.mp4?v=0';

export const STORE_VIDEO_POSTER =
  'https://www.gustocaffe.de/cdn/shop/files/preview_images/e93c1973b09c496d93d1e21da6208f53.thumbnail.0000000000_2500x.jpg?v=1784220488';

export const INGREDIENTS_SHEET_URL =
  '/src/assets/images/coffee_beans_sheet_1796557965297.jpg';

export const BLENDS: CoffeeBlend[] = [
  {
    id: 'borbone-rossa',
    index: 0,
    name: 'BORBONE ROSSA',
    shortTag: 'Kräftig & Intensiv',
    color: '#ee9c7c',
    price: 17.9,
    weightGrams: 1000,
    roastSubtitle: 'GRAN BAR · LINEA BAR NAPOLI',
    ingredientsText:
      'Kräftige neapolitanische Bar-Mischung (Miscela Rossa), dunkler Kakao, Röstnoten & dichte Crema.',
    imageUrl: '/src/assets/images/borbone_rossa_real_1796327018496.jpg',
    productUrl: 'https://www.gustocaffe.de/products/caffe-borbone-rossa-gran-bar-1kg',
    bitIndex: 0,
    analysis: [
      { label: 'Intensität', value: '9 / 10', bold: true },
      { label: 'Röstung', value: 'Dunkel', bold: true },
      { label: 'Arabica / Robusta', value: '40% / 60%' },
      { label: 'Säure', value: 'Gering' },
      { label: 'Körper', value: 'Voll & Würzig' },
      { label: 'Crema', value: 'Dicht & Samtig' },
      { label: 'System', value: 'Siebträger / Vollaut.' },
    ],
  },
  {
    id: 'borbone-blu',
    index: 1,
    name: 'BORBONE BLU',
    shortTag: 'Samtig & Ausgewogen',
    color: '#9fb0e3',
    price: 18.9,
    weightGrams: 1000,
    roastSubtitle: 'GRAN BAR · LINEA BAR NAPOLI',
    ingredientsText:
      'Die beliebte Linea Bar Mischung (60% Arabica / 40% Robusta): ausgewogen, samtige Crema & feine Kakaonoten.',
    imageUrl: '/src/assets/images/borbone_blu_real_1796327019644.jpg',
    productUrl: 'https://www.gustocaffe.de/products/caffe-borbone-blu-gran-bar-1kg',
    bitIndex: 1,
    analysis: [
      { label: 'Intensität', value: '8 / 10', bold: true },
      { label: 'Röstung', value: 'Mittel-Dunkel', bold: true },
      { label: 'Arabica / Robusta', value: '60% / 40%' },
      { label: 'Säure', value: 'Ausgewogen' },
      { label: 'Körper', value: 'Samtig & Rund' },
      { label: 'Crema', value: 'Goldbraun & Stabil' },
      { label: 'System', value: 'Espresso / Vollaut.' },
    ],
  },
  {
    id: 'crema-superiore',
    index: 2,
    name: 'CREMA SUPERIORE',
    shortTag: 'Reich & Cremig',
    color: '#e8c688',
    price: 19.9,
    weightGrams: 1000,
    roastSubtitle: 'SELECTION · 80% ARABICA / 20% ROBUSTA',
    ingredientsText:
      'Caffè Borbone Selection (80% Arabica / 20% Robusta): reichhaltig, cremig, Noten von Honig, Haselnuss & zarter Schokolade.',
    imageUrl: '/src/assets/images/borbone_crema_superiore_1796327019094.jpg',
    productUrl:
      'https://www.gustocaffe.de/products/caffe-borbone-crema-superiore-espressobohnen-80-arabica-20-robusta-1-kg',
    bitIndex: 2,
    analysis: [
      { label: 'Intensität', value: '7 / 10', bold: true },
      { label: 'Röstung', value: 'Mittel', bold: true },
      { label: 'Arabica / Robusta', value: '80% / 20%' },
      { label: 'Säure', value: 'Mild & Fein' },
      { label: 'Körper', value: 'Aromatisch & Cremig' },
      { label: 'Crema', value: 'Dicht & Goldbraun' },
      { label: 'System', value: 'Siebträger / Vollaut.' },
    ],
  },
  {
    id: 'borbone-arabica',
    index: 3,
    name: 'CENTO ARABICA',
    shortTag: 'Mild & Fruchtig',
    color: '#eb9c5a',
    price: 21.9,
    weightGrams: 1000,
    roastSubtitle: 'SELECTION · 100% ARABICA',
    ingredientsText:
      '100% erlesene Arabica-Bohnen (Caffè Borbone Selection): aromatisch, verfeinert, blumige Noten & elegante Fruchtsäure.',
    imageUrl: '/src/assets/images/borbone_arabica_real_1796327019074.jpg',
    productUrl:
      'https://www.gustocaffe.de/products/caffe-borbone-100-arabica-espressobohnen-mild-fruchtig-1-kg',
    bitIndex: 3,
    analysis: [
      { label: 'Intensität', value: '6 / 10', bold: true },
      { label: 'Röstung', value: 'Hell-Mittel', bold: true },
      { label: 'Arabica / Robusta', value: '100% / 0%' },
      { label: 'Säure', value: 'Fein & Fruchtig' },
      { label: 'Körper', value: 'Elegant & Klar' },
      { label: 'Crema', value: 'Zart & Aromatisch' },
      { label: 'System', value: 'Espresso / Filter' },
    ],
  },
  {
    id: 'crema-classica',
    index: 4,
    name: 'CREMA CLASSICA',
    shortTag: 'Harmonisch & Rund',
    color: '#c98c9b',
    price: 17.9,
    weightGrams: 1000,
    roastSubtitle: 'SELECTION · 50% ARABICA / 50% ROBUSTA',
    ingredientsText:
      '50% Arabica & 50% Robusta (Caffè Borbone Selection): perfekt ausbalanciert mit samtiger Crema & klassischem Espresso-Körper.',
    imageUrl: '/src/assets/images/borbone_crema_classica_1796327020970.jpg',
    productUrl:
      'https://www.gustocaffe.de/products/caffe-borbone-crema-classica-espressobohnen-50-arabica-50-robusta-1-kg',
    bitIndex: 4,
    analysis: [
      { label: 'Intensität', value: '8 / 10', bold: true },
      { label: 'Röstung', value: 'Mittel-Dunkel', bold: true },
      { label: 'Arabica / Robusta', value: '50% / 50%' },
      { label: 'Säure', value: 'Harmonisch' },
      { label: 'Körper', value: 'Ausgewogen & Voll' },
      { label: 'Crema', value: 'Haselnussbraun' },
      { label: 'System', value: 'Siebträger / Moka' },
    ],
  },
];

export const STORE_INFO = {
  brand: 'Gusto Caffè',
  owner: 'Inhaber: Davide De Falco',
  tagline: 'Der Geschmack Italiens. Die Qualität starker Marken.',
  street: 'Rudolf-Diesel-Str. 1/1',
  city: '71732 Tamm bei Ludwigsburg',
  address: 'Rudolf-Diesel-Str. 1/1 · 71732 Tamm',
  serviceArea: 'Vor-Ort-Service & Gastronomie-Lieferung im Großraum Ludwigsburg',
  landline: '07141 9569405',
  phone: '0172 2684650',
  email: 'info@gustocaffe.de',
  vatId: 'DE311595625',
  hours: [
    { day: 'Mo – Fr', time: '10:30–13:00 & 14:30–19:00' },
    { day: 'Samstag', time: '10:30–18:00' },
    { day: 'Sonntag', time: 'Geschlossen' },
  ],
  rating: { score: '4,8', count: 61 },
  facebookUrl: 'https://www.facebook.com/GustoCaffeLB/',
  instagramUrl: 'https://www.instagram.com/gustocaffe.caffeborbone/',
  shippingSummary: 'Versand €6,90 · Kostenlos ab €100 · Lieferzeit 1–3 Werktage · 14 Tage Widerruf',
  testimonials: [
    {
      initial: 'A',
      name: 'Alessandro Vergari',
      role: 'Restaurantbetreiber',
      quote:
        'Top Qualität und zuverlässiger Service. Unsere Gäste lieben den Kaffee – genau so muss es sein.',
    },
    {
      initial: 'M',
      name: 'Michael Schmid',
      role: 'Büro & Firmenkunde',
      quote:
        'Schnelle Lieferung, kompetente Beratung und hervorragender Kaffee. GustoCaffè ist für uns der perfekte Partner.',
    },
    {
      initial: 'D',
      name: 'Dennis Proß',
      role: 'Cafébetreiber aus der Region',
      quote:
        'Die Kaffeemaschine läuft einwandfrei und der Service ist immer erreichbar. Absolut empfehlenswert.',
    },
  ],
};
