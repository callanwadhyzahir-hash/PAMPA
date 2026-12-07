/**
 * Official Apple accessories offered as a one-click starter catalog for Apple
 * shops. They become regular Products (stock by quantity, no serials) with
 * the official image from /public/apple-accessories/<slug>.webp.
 */

export interface AppleAccessory {
  slug: string;
  name: string;
  category: string;
  /** Short compatibility / spec line shown as the product description. */
  description: string;
}

export const ACCESSORY_CATEGORIES = [
  'Cargadores',
  'Cables y adaptadores',
  'Audio',
  'Teclados y mouse',
  'Accesorios para iPad',
  'AirTag',
] as const;

const A = (slug: string, name: string, category: (typeof ACCESSORY_CATEGORIES)[number], description: string): AppleAccessory => ({
  slug,
  name,
  category,
  description,
});

export const APPLE_ACCESSORIES: AppleAccessory[] = [
  A('adaptador-20w', 'Adaptador de corriente USB-C de 20 W', 'Cargadores', 'Carga rápida para iPhone, iPad y AirPods. Original Apple.'),
  A('adaptador-35w-dual', 'Adaptador de corriente compacto de 35 W con dos puertos USB-C', 'Cargadores', 'Carga dos equipos a la vez: iPhone, iPad, MacBook Air.'),
  A('adaptador-40w', 'Adaptador de corriente dinámico de 40 W (hasta 60 W)', 'Cargadores', 'Carga rápida para iPhone 17 y MacBook Air. Original Apple.'),
  A('adaptador-70w', 'Adaptador de corriente USB-C de 70 W', 'Cargadores', 'Para MacBook Air y MacBook Pro 14". Original Apple.'),
  A('adaptador-96w', 'Adaptador de corriente USB-C de 96 W', 'Cargadores', 'Para MacBook Pro. Original Apple.'),
  A('adaptador-140w', 'Adaptador de corriente USB-C de 140 W', 'Cargadores', 'Carga rápida para MacBook Pro 16". Original Apple.'),
  A('cargador-magsafe-1m', 'Cargador MagSafe (1 m)', 'Cargadores', 'Carga inalámbrica magnética para iPhone y AirPods.'),
  A('cargador-magsafe-2m', 'Cargador MagSafe (2 m)', 'Cargadores', 'Carga inalámbrica magnética para iPhone y AirPods. Cable de 2 m.'),
  A('cargador-watch-usbc', 'Cable de carga rápida magnética para Apple Watch a USB-C (1 m)', 'Cargadores', 'Compatible con todos los Apple Watch.'),
  A('cable-usbc-60w-1m', 'Cable de carga USB-C de 60 W (1 m)', 'Cables y adaptadores', 'Para iPhone 15 o posterior, iPad, Mac y AirPods con USB-C.'),
  A('cable-usbc-240w-2m', 'Cable de carga USB-C de 240 W (2 m)', 'Cables y adaptadores', 'Carga y datos para Mac, iPad y iPhone con USB-C.'),
  A('cable-usbc-lightning-1m', 'Cable de USB-C a Lightning (1 m)', 'Cables y adaptadores', 'Para iPhone 14 o anterior y accesorios Lightning.'),
  A('cable-magsafe-3', 'Cable de USB-C a MagSafe 3 (2 m)', 'Cables y adaptadores', 'Para MacBook Air y MacBook Pro con MagSafe 3.'),
  A('cable-thunderbolt-4', 'Cable Thunderbolt 4 (USB-C) Pro (1,8 m)', 'Cables y adaptadores', 'Transferencia de hasta 40 Gb/s y video 6K.'),
  A('adaptador-av-multipuerto', 'Adaptador multipuerto de USB-C a AV digital', 'Cables y adaptadores', 'HDMI 4K, USB-A y carga USB-C.'),
  A('adaptador-usbc-lightning', 'Adaptador de USB-C a Lightning', 'Cables y adaptadores', 'Usá tus accesorios Lightning con equipos USB-C.'),
  A('adaptador-usbc-35mm', 'Adaptador de USB-C a conector para auriculares de 3,5 mm', 'Cables y adaptadores', 'Para auriculares con cable en iPhone, iPad y Mac con USB-C.'),
  A('adaptador-lightning-35mm', 'Adaptador de Lightning a conector para auriculares de 3,5 mm', 'Cables y adaptadores', 'Para auriculares con cable en iPhone con Lightning.'),
  A('earpods-usbc', 'EarPods (USB-C)', 'Audio', 'Auriculares con micrófono y control remoto. Original Apple.'),
  A('earpods-lightning', 'EarPods con conector Lightning', 'Audio', 'Auriculares con micrófono y control remoto. Original Apple.'),
  A('magic-mouse', 'Magic Mouse (USB-C)', 'Teclados y mouse', 'Superficie Multi-Touch. Recargable.'),
  A('magic-trackpad', 'Magic Trackpad (USB-C)', 'Teclados y mouse', 'Gestos Multi-Touch y Force Touch.'),
  A('magic-keyboard', 'Magic Keyboard (USB-C)', 'Teclados y mouse', 'Teclado inalámbrico recargable para Mac, iPad y iPhone.'),
  A('magic-keyboard-touch-id', 'Magic Keyboard con Touch ID (USB-C)', 'Teclados y mouse', 'Para Mac con chip de Apple.'),
  A('magic-keyboard-touch-id-numerico', 'Magic Keyboard con Touch ID y teclado numérico (USB-C)', 'Teclados y mouse', 'Para Mac con chip de Apple.'),
  A('apple-pencil-pro', 'Apple Pencil Pro', 'Accesorios para iPad', 'Para iPad Pro (M4/M5), iPad Air (M2 o posterior) e iPad mini (A17 Pro).'),
  A('apple-pencil-usbc', 'Apple Pencil (USB-C)', 'Accesorios para iPad', 'Para todos los iPad con puerto USB-C.'),
  A('apple-pencil-2', 'Apple Pencil (2.ª generación)', 'Accesorios para iPad', 'Para iPad Pro 11"/12,9" anteriores, iPad Air 4/5 e iPad mini 6.'),
  A('magic-keyboard-ipad-pro-11', 'Magic Keyboard para iPad Pro 11" (M4/M5)', 'Accesorios para iPad', 'Teclado con trackpad y fila de teclas de función.'),
  A('magic-keyboard-ipad-pro-13', 'Magic Keyboard para iPad Pro 13" (M4/M5)', 'Accesorios para iPad', 'Teclado con trackpad y fila de teclas de función.'),
  A('magic-keyboard-ipad-air-11', 'Magic Keyboard para iPad Air 11" (M2 o posterior)', 'Accesorios para iPad', 'Teclado con trackpad para iPad Air 11".'),
  A('magic-keyboard-ipad-air-13', 'Magic Keyboard para iPad Air 13" (M2 o posterior)', 'Accesorios para iPad', 'Teclado con trackpad para iPad Air 13".'),
  A('magic-keyboard-folio-ipad', 'Magic Keyboard Folio para iPad (A16 y 10.ª gen.)', 'Accesorios para iPad', 'Teclado de dos piezas con trackpad.'),
  A('airtag', 'AirTag', 'AirTag', 'Encontrá tus cosas con la app Encontrar.'),
  A('airtag-4', 'AirTag (pack de 4)', 'AirTag', 'Cuatro AirTag para llaves, mochila, valija y más.'),
];

/** Product code used in PAMPA; also how already-added accessories are recognized. */
export function accessoryCode(accessory: AppleAccessory) {
  return `APL-${accessory.slug.toUpperCase()}`.slice(0, 50);
}

export function accessoryImage(accessory: AppleAccessory) {
  return `/apple-accessories/${accessory.slug}.webp`;
}
