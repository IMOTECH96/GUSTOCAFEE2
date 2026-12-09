export type CatalogCategory =
  | 'Bohnenkaffee'
  | 'Kaffeepads'
  | 'Kapseln'
  | 'Kaffeemaschinen'
  | 'Zubehör';

export interface CatalogProduct {
  id: string;
  title: string;
  category: CatalogCategory;
  brand: 'Caffè Borbone' | 'Caffè Toraldo' | 'Didiesse' | 'Aroma' | 'Bialetti';
  price: number;
  url: string;
  imageUrl: string;
}

export const CATALOG_CATEGORIES: CatalogCategory[] = [
  'Bohnenkaffee',
  'Kaffeepads',
  'Kapseln',
  'Kaffeemaschinen',
  'Zubehör',
];

export const CATALOG_PRODUCTS: CatalogProduct[] = [
  // Bohnenkaffee (13)
  {
    id: 'caffe-borbone-blu-gran-bar-1kg',
    title: 'Caffè Borbone BLU Gran Bar 1Kg Espressobohnen',
    category: 'Bohnenkaffee',
    brand: 'Caffè Borbone',
    price: 18.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-blu-gran-bar-1kg',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/BLU-Gran-Bar-uniform_aaf6778b-98af-489d-a329-02963e79dd34.png?v=1775572212&width=600',
  },
  {
    id: 'caffe-borbone-oro-gran-bar-1kg',
    title: 'Caffè Borbone Oro Gran Bar 1Kg Espressobohnen',
    category: 'Bohnenkaffee',
    brand: 'Caffè Borbone',
    price: 19.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-oro-gran-bar-1kg',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/ORO-Gran-Bar-uniform_f962f9e8-e149-47e5-b67e-57f23e55e4a0.png?v=1775572214&width=600',
  },
  {
    id: 'caffe-borbone-rossa-gran-bar-1kg',
    title: 'Caffè Borbone Rossa Gran Bar 1Kg Espressobohnen',
    category: 'Bohnenkaffee',
    brand: 'Caffè Borbone',
    price: 17.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-rossa-gran-bar-1kg',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/ROSSA-Gran-Bar-uniform_f7788890-9965-47d8-aab3-06e2e8c076b2.png?v=1775572217&width=600',
  },
  {
    id: 'caffe-borbone-100-arabica-1kg',
    title: 'Caffè Borbone 100% Arabica – Espressobohnen, mild & fruchtig, 1 kg',
    category: 'Bohnenkaffee',
    brand: 'Caffè Borbone',
    price: 21.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-100-arabica-espressobohnen-mild-fruchtig-1-kg',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/105636-105636-caffe-borbone-100-arabica-bohnen.webp?v=1784271098&width=600',
  },
  {
    id: 'caffe-borbone-crema-superiore-1kg',
    title: 'Caffè Borbone Crema Superiore – 80% Arabica / 20% Robusta, 1 kg',
    category: 'Bohnenkaffee',
    brand: 'Caffè Borbone',
    price: 19.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-crema-superiore-espressobohnen-80-arabica-20-robusta-1-kg',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/105450-105450-caffeeborbone-crema-superiore-1000g-bohnen.webp?v=1784218870&width=600',
  },
  {
    id: 'caffe-borbone-crema-classica-1kg',
    title: 'Caffè Borbone Crema Classica – 50% Arabica / 50% Robusta, 1 kg',
    category: 'Bohnenkaffee',
    brand: 'Caffè Borbone',
    price: 17.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-crema-classica-espressobohnen-50-arabica-50-robusta-1-kg',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/105447-105447-caffeeborbone-crema-classica-1000g-bohnen.webp?v=1784219175&width=600',
  },
  {
    id: 'caffe-borbone-miscela-blu-intenso-1kg',
    title: 'Caffè Borbone Miscela Blu – Espressobohnen 60% Arabica / 40% Robusta, 1 kg',
    category: 'Bohnenkaffee',
    brand: 'Caffè Borbone',
    price: 18.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-miscela-blu-espressobohnen-60-arabica-40-robusta-1-kg',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/borbone-espresso-intenso-1kg.jpg?v=1784219255&width=600',
  },
  {
    id: 'caffe-borbone-miscela-top-1kg',
    title: 'Caffè Borbone Miscela Top – 85% Arabica / 15% Robusta, 1 kg',
    category: 'Bohnenkaffee',
    brand: 'Caffè Borbone',
    price: 21.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-miscela-top-espressobohnen-85-arabica-15-robusta-1-kg',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/miscela-top-1kg-728x800.webp?v=1784219351&width=600',
  },
  {
    id: 'caffe-borbone-rossa-vending-1kg',
    title: 'Caffè Borbone Rossa Vending 1Kg Espressobohnen',
    category: 'Bohnenkaffee',
    brand: 'Caffè Borbone',
    price: 16.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-rossa-vending-1kg',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/ROSSA-Vending-uniform_dcb4240b-a7f1-4117-bbc2-9e6f4e1f326e.png?v=1775572222&width=600',
  },
  {
    id: 'caffe-borbone-vending-blu-1kg',
    title: 'Caffè Borbone Vending BLU 1Kg Espressobohnen',
    category: 'Bohnenkaffee',
    brand: 'Caffè Borbone',
    price: 17.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-vending-blu-1kg',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/BLU-Vending-uniform_37394722-62a3-466c-bc18-bd89a1df5649.png?v=1775572220&width=600',
  },
  {
    id: 'toraldo-grani-bar-bluette-1kg',
    title: 'Toraldo Miscela Bar Bluette n40 - Espressobohnen 1kg',
    category: 'Bohnenkaffee',
    brand: 'Caffè Toraldo',
    price: 19.9,
    url: 'https://www.gustocaffe.de/products/toraldo-grani-bar-bluette-1kg',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/grani_bluette_720x720_7b82b9ca-fd72-46e8-b846-ec9f14e7249e.jpg?v=1777799531&width=600',
  },
  {
    id: 'toraldo-vending-rosa-1kg',
    title: 'Toraldo Linea Vending Rosa - Espressobohnen 1kg',
    category: 'Bohnenkaffee',
    brand: 'Caffè Toraldo',
    price: 17.9,
    url: 'https://www.gustocaffe.de/products/toraldo-vending-rosa-1kg',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/IMG-4961.png?v=1777811236&width=600',
  },
  {
    id: 'toraldo-vending-blu-1kg',
    title: 'Toraldo Linea Vending Blu - Espressobohnen 1kg',
    category: 'Bohnenkaffee',
    brand: 'Caffè Toraldo',
    price: 18.9,
    url: 'https://www.gustocaffe.de/products/toraldo-vending-blu-1kg',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/IMG-4962.png?v=1777811236&width=600',
  },

  // Kaffeepads ESE 44mm (10)
  {
    id: 'borbone-pads-blu-150',
    title: 'Caffè Borbone Miscela BLU Espressopads ESE 150 Stück',
    category: 'Kaffeepads',
    brand: 'Caffè Borbone',
    price: 22.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-miscela-blu-espressopads-ese',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/MOCKUP_CIALDA_blu24.png?v=1783243150&width=600',
  },
  {
    id: 'borbone-pads-rossa-150',
    title: 'Caffè Borbone Miscela Rossa Espressopads ESE 150 Stück',
    category: 'Kaffeepads',
    brand: 'Caffè Borbone',
    price: 21.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-miscela-rossa-espressopads-ese',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/MOCKUP_CIALDA_rossa24.png?v=1783243150&width=600',
  },
  {
    id: 'borbone-pads-oro-150',
    title: 'Caffè Borbone Miscela Oro Espressopads ESE 150 Stück',
    category: 'Kaffeepads',
    brand: 'Caffè Borbone',
    price: 23.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-miscela-oro-espressopads-ese',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/MOCKUP_CIALDA_oro24.png?v=1783243150&width=600',
  },
  {
    id: 'borbone-pads-nera-150',
    title: 'Caffè Borbone Miscela Nera Espressopads ESE 150 Stück',
    category: 'Kaffeepads',
    brand: 'Caffè Borbone',
    price: 20.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-miscela-nera-espressopads-ese',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/MOCKUP_CIALDA_nera24.png?v=1783243150&width=600',
  },
  {
    id: 'borbone-pads-dek-150',
    title: 'Caffè Borbone Miscela DEK Espressopads ESE 150 Stück',
    category: 'Kaffeepads',
    brand: 'Caffè Borbone',
    price: 22.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-miscela-dek-espressopads-ese',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/MOCKUP_CIALDA_dek24.png?v=1783243150&width=600',
  },
  {
    id: 'toraldo-cialde-crema-napoli-150',
    title: 'Toraldo Crema di Napoli ESE 44mm (150 Stück)',
    category: 'Kaffeepads',
    brand: 'Caffè Toraldo',
    price: 22.5,
    url: 'https://www.gustocaffe.de/products/toraldo-cialde-crema-di-napoli-150',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/cialde_crema_di_Napoli_maxi_casa_main_720x720_1__720x720_1da60930-6c01-4ceb-b980-bba275a87d9e.jpg?v=1777799255&width=600',
  },
  {
    id: 'toraldo-cialde-forte-cremoso-150',
    title: 'Toraldo Forte e Cremoso - ESE 44mm (150 Stück)',
    category: 'Kaffeepads',
    brand: 'Caffè Toraldo',
    price: 21.9,
    url: 'https://www.gustocaffe.de/products/toraldo-cialde-forte-cremoso-150',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/FEC_720x720_2__720x720_d08839ac-cccb-4af0-87ac-edfa13d4027b.jpg?v=1777799385&width=600',
  },
  {
    id: 'toraldo-cialde-cremosa-150',
    title: 'Toraldo Cremosa - ESE 44mm (150 Stück)',
    category: 'Kaffeepads',
    brand: 'Caffè Toraldo',
    price: 22.9,
    url: 'https://www.gustocaffe.de/products/toraldo-cialde-cremosa-150',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/Toraldo_miscela-cremosa_150-cialde_1__720x720_38d12b36-5715-4791-b671-8220f1ffaf08.jpg?v=1777799343&width=600',
  },
  {
    id: 'toraldo-cialde-deca-150',
    title: 'Toraldo Deca - entkoffeinierte Cialde ESE 44mm (150 Stück)',
    category: 'Kaffeepads',
    brand: 'Caffè Toraldo',
    price: 23.5,
    url: 'https://www.gustocaffe.de/products/toraldo-cialde-deca-150',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/Toraldo_miscela-deka_150-cialde_4__720x720_b2d8eb34-66b0-4ee5-8aa4-560c609d09e8.jpg?v=1777799404&width=600',
  },
  {
    id: 'toraldo-cialde-5-origini-150',
    title: 'Toraldo 5 Origini - 150 Cialde ESE 44mm',
    category: 'Kaffeepads',
    brand: 'Caffè Toraldo',
    price: 24.9,
    url: 'https://www.gustocaffe.de/products/toraldo-cialde-5-origini-150',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/cialde_origini_main_720x720_1__720x720_5d603403-f405-4c9c-a92b-1c50ebe5a12b.jpg?v=1777799428&width=600',
  },

  // Kapseln (20 — key systems: Respresso/Nespresso, Don Carlo/A Modo Mio, Lavazza Point, Dolce Gusto)
  {
    id: 'borbone-respresso-blu-100',
    title: 'Caffè Borbone Respresso Kapsel Miscela BLU 100 Stück (Nespresso®)',
    category: 'Kapseln',
    brand: 'Caffè Borbone',
    price: 19.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-respresso-blu',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/capsule-respresso-borbone-miscela-blu_01_1.jpg?v=1783244180&width=600',
  },
  {
    id: 'borbone-respresso-rossa-100',
    title: 'Caffè Borbone Respresso Kapsel Miscela Rossa 100 Stück (Nespresso®)',
    category: 'Kapseln',
    brand: 'Caffè Borbone',
    price: 18.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-respresso-rossa',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/capsule-respresso-borbone-miscela-rossa_01.jpg?v=1783244180&width=600',
  },
  {
    id: 'borbone-respresso-oro-100',
    title: 'Caffè Borbone Respresso Kapsel Miscela Oro 100 Stück (Nespresso®)',
    category: 'Kapseln',
    brand: 'Caffè Borbone',
    price: 20.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-respresso-oro',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/capsule-respresso-borbone-miscela-oro_01.jpg?v=1783244180&width=600',
  },
  {
    id: 'borbone-respresso-nera-100',
    title: 'Caffè Borbone Respresso Kapsel Miscela Nera 100 Stück (Nespresso®)',
    category: 'Kapseln',
    brand: 'Caffè Borbone',
    price: 18.5,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-respresso-nera',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/capsule-respresso-borbone-miscela-nera_01.jpg?v=1783244180&width=600',
  },
  {
    id: 'borbone-respresso-dek-100',
    title: 'Caffè Borbone Respresso Kapsel Miscela DEK 100 Stück (Nespresso®)',
    category: 'Kapseln',
    brand: 'Caffè Borbone',
    price: 20.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-respresso-dek',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/capsule-respresso-borbone-miscela-dek_01.jpg?v=1783244180&width=600',
  },
  {
    id: 'borbone-don-carlo-oro-100',
    title: 'Kaffeekapseln Caffè Borbone Oro Don Carlo 100 Stück (A Modo Mio®)',
    category: 'Kapseln',
    brand: 'Caffè Borbone',
    price: 21.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-oro-don-carlo-kapseln',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/ORO_3D.png?v=1783243781&width=600',
  },
  {
    id: 'borbone-don-carlo-blu-100',
    title: 'Kaffeekapseln Caffè Borbone BLU Don Carlo 100 Stück (A Modo Mio®)',
    category: 'Kapseln',
    brand: 'Caffè Borbone',
    price: 20.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-blu-don-carlo-kapseln',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/BLU_3D.png?v=1783243781&width=600',
  },
  {
    id: 'borbone-don-carlo-rossa-100',
    title: 'Kaffeekapseln Caffè Borbone Rossa Don Carlo 100 Stück (A Modo Mio®)',
    category: 'Kapseln',
    brand: 'Caffè Borbone',
    price: 19.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-rossa-don-carlo-kapseln',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/ROSSA_3D.png?v=1783243781&width=600',
  },
  {
    id: 'borbone-don-carlo-dek-100',
    title: 'Kaffeekapseln Caffè Borbone DEK Don Carlo 100 Stück (A Modo Mio®)',
    category: 'Kapseln',
    brand: 'Caffè Borbone',
    price: 21.5,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-dek-don-carlo-kapseln',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/DEK_3D.png?v=1783243781&width=600',
  },
  {
    id: 'borbone-point-blu-100',
    title: 'Caffè Borbone Kapseln BLU Lavazza Point 100 Stück',
    category: 'Kapseln',
    brand: 'Caffè Borbone',
    price: 22.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-kapseln-blu-lavazza-point',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/espresso-point_miscela-blu-CMYK.png?v=1783244591&width=600',
  },
  {
    id: 'borbone-point-rossa-100',
    title: 'Caffè Borbone Kapseln Rossa Lavazza Point 100 Stück',
    category: 'Kapseln',
    brand: 'Caffè Borbone',
    price: 21.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-kapseln-rossa-lavazza-point',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/espresso-point_miscela-rossa-CMYK.png?v=1783244591&width=600',
  },
  {
    id: 'borbone-dolce-gusto-oro-15',
    title: 'Caffè Borbone Miscela Oro 15 Kapseln (Dolce Gusto®)',
    category: 'Kapseln',
    brand: 'Caffè Borbone',
    price: 4.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-oro-15-kapseln-dolce-gusto',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/Capsula-Comp-Nescafe-ue-Dolce-Gusto-miscela-oro.png?v=1775505430&width=600',
  },
  {
    id: 'borbone-dolce-gusto-rossa-15',
    title: 'Caffè Borbone Miscela Rossa 15 Kapseln (Dolce Gusto®)',
    category: 'Kapseln',
    brand: 'Caffè Borbone',
    price: 4.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-rossa-15-kapseln-dolce-gusto',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/Capsula-Comp-Nescafe-ue-Dolce-Gusto-miscela-rossa.png?v=1775505433&width=600',
  },
  {
    id: 'toraldo-nespresso-forte-100',
    title: 'Toraldo Forte e Cremoso - 100 Nespresso-kompatible Kapseln',
    category: 'Kapseln',
    brand: 'Caffè Toraldo',
    price: 20.9,
    url: 'https://www.gustocaffe.de/products/toraldo-capsule-nespresso-forte-cremoso-100',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/107142b_720x720_30d4bbcc-19e4-4894-ad0c-bad00d37299c.jpg?v=1777799452&width=600',
  },
  {
    id: 'toraldo-nespresso-cremosa-100',
    title: 'Caffè Toraldo Cremosa – 100 Nespresso-kompatible Kapseln',
    category: 'Kapseln',
    brand: 'Caffè Toraldo',
    price: 20.9,
    url: 'https://www.gustocaffe.de/products/caffe-toraldo-cremosa-100-kapseln-kompatibel-mit-nespresso%C2%AE',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/Toraldo_Nespresso_Classico_Kapseln.webp?v=1784219680&width=600',
  },
  {
    id: 'borbone-point-nero-100',
    title: 'Caffè Borbone Kapseln Nero Lavazza Point 100 Stück',
    category: 'Kapseln',
    brand: 'Caffè Borbone',
    price: 21.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-kapseln-nero-lavazza-point',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/espresso-point_miscela-nera-CMYK.png?v=1783244591&width=600',
  },
  {
    id: 'borbone-point-dek-100',
    title: 'Caffè Borbone Kapseln DEK koffeinfrei Lavazza Point 100 Stück',
    category: 'Kapseln',
    brand: 'Caffè Borbone',
    price: 22.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-kapseln-dek-lavazza-point',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/espresso-point_miscela-dek-CMYK.png?v=1783244591&width=600',
  },
  {
    id: 'borbone-point-oro-100',
    title: 'Caffè Borbone Kapseln Oro Lavazza Point 100 Stück',
    category: 'Kapseln',
    brand: 'Caffè Borbone',
    price: 23.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-kapseln-oro-lavazza-point',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/espresso-point_miscela-oro-CMYK.png?v=1783244591&width=600',
  },
  {
    id: 'toraldo-amodomio-forte-100',
    title: 'Toraldo Forte e Cremoso - 100 Kapseln (Lavazza A Modo Mio®)',
    category: 'Kapseln',
    brand: 'Caffè Toraldo',
    price: 21.9,
    url: 'https://www.gustocaffe.de/products/toraldo-capsule-amodomio-forte-cremoso-100',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/107143_720x720_f38b4d0a-5339-4db7-9740-a9abf3fa446e.jpg?v=1777799476&width=600',
  },
  {
    id: 'toraldo-amodomio-cremosa-100',
    title: 'Caffè Toraldo Cremosa – 100 Kapseln (Lavazza A Modo Mio®)',
    category: 'Kapseln',
    brand: 'Caffè Toraldo',
    price: 21.9,
    url: 'https://www.gustocaffe.de/products/caffe-toraldo-cremosa-100-kapseln-kompatibel-mit-lavazza-a-modo-mio%C2%AE',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/Toraldo_a_modo_mio_Classica.webp?v=1784219577&width=600',
  },

  // Kaffeemaschinen (4)
  {
    id: 'aroma-iconica-padmaschine',
    title: 'Aroma Iconica - Premium Padmaschine ESE 44mm',
    category: 'Kaffeemaschinen',
    brand: 'Aroma',
    price: 329.0,
    url: 'https://www.gustocaffe.de/products/aroma-iconica-padmaschine',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/iconica-nero-matt.webp?v=1777799903&width=600',
  },
  {
    id: 'didiesse-frog-espressomaschine',
    title: 'Didiesse Kaffeepad Maschine Frog ESE 44mm',
    category: 'Kaffeemaschinen',
    brand: 'Didiesse',
    price: 139.0,
    url: 'https://www.gustocaffe.de/products/didiesse-frog-espressomaschine',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/ChatGPT_Image_14._Sept._2026_15_53_07_1.png?v=1789394039&width=600',
  },
  {
    id: 'didiesse-baby-frog',
    title: 'Didiesse Baby Frog ESE Pad Espressomaschine',
    category: 'Kaffeemaschinen',
    brand: 'Didiesse',
    price: 119.0,
    url: 'https://www.gustocaffe.de/products/didiesse-baby-frog-espressomaschine',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/BABY-FROG-ARANCIO_01.jpg?v=1775553463&width=600',
  },
  {
    id: 'toraldo-la-cremosa',
    title: 'Caffe Toraldo La Cremosa - Padmaschine ESE 44mm',
    category: 'Kaffeemaschinen',
    brand: 'Caffè Toraldo',
    price: 169.0,
    url: 'https://www.gustocaffe.de/products/toraldo-la-cremosa-padmaschine',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/707411-la-cremosa-bianca_720x720_2f264edd-9b76-4739-8186-0cfae6064f5c.jpg?v=1777799832&width=600',
  },

  // Zubehör (14 — representative selection + key items)
  {
    id: 'bialetti-moka-express-3',
    title: 'Bialetti Moka Express - Espressokocher 3 Tassen 130ml',
    category: 'Zubehör',
    brand: 'Bialetti',
    price: 26.9,
    url: 'https://www.gustocaffe.de/products/bialetti-moka-express-3-tassen',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/61iN9DF1xcL._AC_SX679.jpg?v=1777799228&width=600',
  },
  {
    id: 'espressotassen-set-6',
    title: 'Espressotassen-Set 6 Stk. Caffè Borbone',
    category: 'Zubehör',
    brand: 'Caffè Borbone',
    price: 34.9,
    url: 'https://www.gustocaffe.de/products/espressotassen-set-6-stk-borbone',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/servizio-da-6-tazzina_1.jpg?v=1783245191&width=600',
  },
  {
    id: 'cappuccinotassen-set-6',
    title: 'Cappuccinotassen Set 6 Stk. Caffè Borbone',
    category: 'Zubehör',
    brand: 'Caffè Borbone',
    price: 39.9,
    url: 'https://www.gustocaffe.de/products/cappuccinotassen-set-6-stk-borbone',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/servizio-da-6-tazza_cappuccino_1.jpg?v=1783245408&width=600',
  },
  {
    id: 'servierset-150',
    title: 'Caffè Borbone Servierset 150 (Becher, Zucker & Rührstäbchen)',
    category: 'Zubehör',
    brand: 'Caffè Borbone',
    price: 12.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-servierset-150',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/kit_accessori_150.jpg?v=1783245233&width=600',
  },
  {
    id: 'aufbewahrungshalter-frog',
    title: 'Servierset Aufbewahrungshalter für Didiesse Frog',
    category: 'Zubehör',
    brand: 'Didiesse',
    price: 24.9,
    url: 'https://www.gustocaffe.de/products/servierset-aufbewahrungshalter-frog',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/porta-accessori-frog-didiesDYMY55GqDsvXb.png?v=1775568577&width=600',
  },
  {
    id: 'padhalter-alu-frog',
    title: 'Padhalter aus Aluminium für Didiesse Frog – Ersatz & Zubehör',
    category: 'Zubehör',
    brand: 'Didiesse',
    price: 19.9,
    url: 'https://www.gustocaffe.de/products/padhalter-aus-aluminium-fur-didiesse-frog-kaffeepadhalter-ersatz-zubehor',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/frog.webp?v=1784218613&width=600',
  },
  {
    id: 'espressotassen-glas-6',
    title: 'Espressotassen aus Glas Caffè Borbone Gelb 6 Stück',
    category: 'Zubehör',
    brand: 'Caffè Borbone',
    price: 29.9,
    url: 'https://www.gustocaffe.de/products/espressotassen-glas-gelb-6stk',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/bicchierino-vetro-caffe-borbone-giallo_01DKH83B1QQKk9L.jpg?v=1775568580&width=600',
  },
  {
    id: 'borbone-pappbecher-50',
    title: 'Caffè Borbone Espressobecher aus Pappe, 50 Stück',
    category: 'Zubehör',
    brand: 'Caffè Borbone',
    price: 5.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-espressobecher-aus-pappe-einweg-kaffeebecher-50-stuck',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/borbonepappbecher.png?v=1784218458&width=600',
  },
  {
    id: 'borbone-kunststoffbecher-50',
    title: 'Caffè Borbone Espressobecher aus Kunststoff, 50 Stück',
    category: 'Zubehör',
    brand: 'Caffè Borbone',
    price: 4.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-espressobecher-einweg-kaffeebecher-aus-kunststoff-50-stuck',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/PlastikbecherBorbone.png?v=1784218222&width=600',
  },
  {
    id: 'espressotasse-glas-1',
    title: 'Espressotasse aus Glas Caffè Borbone Gelb 1 Stück',
    category: 'Zubehör',
    brand: 'Caffè Borbone',
    price: 5.9,
    url: 'https://www.gustocaffe.de/products/espressotasse-glas-gelb-1stk',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/bicchierino-vetro-caffe-borbone-giallo_01.jpg?v=1775568580&width=600',
  },
  {
    id: 'borbone-zuckertasse',
    title: 'Caffè Borbone große Zuckertasse mit Unterteller',
    category: 'Zubehör',
    brand: 'Caffè Borbone',
    price: 16.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-zuckertasse',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/tazzone.png?v=1775568578&width=600',
  },
  {
    id: 'borbone-schuerze',
    title: 'Caffè Borbone Schürze Dunkelblau',
    category: 'Zubehör',
    brand: 'Caffè Borbone',
    price: 18.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-schuerze',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/coprimacchia_1.jpg?v=1783245373&width=600',
  },
  {
    id: 'borbone-serviettenspender',
    title: 'Caffè Borbone Serviettenspender',
    category: 'Zubehör',
    brand: 'Caffè Borbone',
    price: 14.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-serviettenspender',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/portatovaglioli_1.jpg?v=1783245342&width=600',
  },
  {
    id: 'borbone-tablett',
    title: 'Caffè Borbone Bar-Tablett',
    category: 'Zubehör',
    brand: 'Caffè Borbone',
    price: 19.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-tablett',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/vassoio_1.jpg?v=1783245475&width=600',
  },
  {
    id: 'borbone-muenzteller',
    title: 'Caffè Borbone Münzteller',
    category: 'Zubehör',
    brand: 'Caffè Borbone',
    price: 12.9,
    url: 'https://www.gustocaffe.de/products/caffe-borbone-muenzteller',
    imageUrl:
      'https://cdn.shopify.com/s/files/1/1023/4085/4094/files/rendiresto_1.jpg?v=1783245307&width=600',
  },
];
