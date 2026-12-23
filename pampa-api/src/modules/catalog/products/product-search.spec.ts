import { parseDeviceModels } from './device-models';
import {
  groupCases,
  searchProducts,
  type ProductSearchRow,
} from './product-search';

function row(
  name: string,
  extra: Partial<ProductSearchRow> = {},
): ProductSearchRow {
  return {
    id: name,
    name,
    code: 'X',
    isActive: true,
    category: 'Fundas',
    barcodes: [],
    variants: [],
    units: 1,
    ...extra,
  };
}

const rows = [
  row('Funda iPhone 16 - Soul', { variants: ['Azul', 'Rosa'] }),
  row('Funda iPhone 16 Pro Max - Soul', { variants: ['Negra y blanca'] }),
  row('Funda iPhone 16 Pro - Soul', { variants: ['Gris'] }),
  row('Funda iPhone 12 / 12 Pro'),
  row('Funda iPhone X'),
  row('Funda Samsung S24 Ultra', { variants: ['Masculina', 'Femenina'] }),
  row('Funda Samsung S24 FE', { code: 'FUNDA-SGS24FE' }),
  row('Funda Samsung S25'),
  row('Cable USB-C 1 m', {
    category: 'Cables',
    code: 'XAEA-MODX-0017',
    barcodes: ['2000000000163'],
  }),
  row('Funda genérica'),
];
const find = (search: string) =>
  searchProducts(rows, { search }).map((item) => item.name);

describe('parseDeviceModels', () => {
  it.each([
    ['FUNDA IPHONE 17 CASE PRO', ['iPhone 17']],
    ['funda iphone 15 xaea', ['iPhone 15']],
    ['Funda iPhone 17 - Xaea', ['iPhone 17']],
    ['Funda iPhone 16 ProMax', ['iPhone 16 Pro Max']],
    ['Funda iPhone 12 / 12 Pro', ['iPhone 12', 'iPhone 12 Pro']],
    ['Funda iPhone XR', ['iPhone XR']],
    ['Funda iPhone XS Max', ['iPhone XS Max']],
    ['Funda Samsung S22 Plus', ['Samsung S22 Plus']],
    ['Funda Samsung Galaxy S24+', ['Samsung S24 Plus']],
    ['Funda Samsung S21 FE', ['Samsung S21 FE']],
    ['Funda Samsung Z Flip 6', ['Samsung Z Flip 6']],
    ['Funda Moto G54 - Soul', ['Moto G54']],
    ['Funda silicona', []],
  ])('%s', (name, models) => {
    expect(parseDeviceModels(name).map((item) => item.model)).toEqual(models);
  });
});

describe('searchProducts', () => {
  it('puts the exact model first', () => {
    expect(find('iphone 16 pro')).toEqual([
      'Funda iPhone 16 Pro - Soul',
      'Funda iPhone 16 Pro Max - Soul',
    ]);
    expect(find('funda 16')[0]).toBe('Funda iPhone 16 - Soul');
  });

  it('ignores word order, plurals, accents and gender', () => {
    expect(find('soul fundas 16 promax negro')).toEqual([
      'Funda iPhone 16 Pro Max - Soul',
    ]);
    expect(find('generica')).toEqual(['Funda genérica']);
  });

  it('understands models written together', () => {
    expect(find('s24ultra')).toEqual(['Funda Samsung S24 Ultra']);
    expect(find('ip16pm')).toEqual(['Funda iPhone 16 Pro Max - Soul']);
    expect(find('s24fe')[0]).toBe('Funda Samsung S24 FE');
  });

  it('finds by variant, code and barcode', () => {
    expect(find('16 rosa')).toEqual(['Funda iPhone 16 - Soul']);
    expect(find('modx-0017')).toEqual(['Cable USB-C 1 m']);
    expect(find('MODX0017')).toEqual(['Cable USB-C 1 m']);
    expect(find('2000000000163')).toEqual(['Cable USB-C 1 m']);
  });

  it('does not match short numbers inside barcodes', () => {
    expect(find('16')).not.toContain('Cable USB-C 1 m');
  });

  it('returns nothing for unknown text', () => {
    expect(find('heladera')).toEqual([]);
    expect(find('---')).toEqual([]);
  });

  it('filters cases by exact model', () => {
    const names = (caseModel: string) =>
      searchProducts(rows, { caseBrand: 'iPhone', caseModel }).map(
        (item) => item.name,
      );
    expect(names('iPhone 16 Pro')).toEqual(['Funda iPhone 16 Pro - Soul']);
    expect(names('iPhone 12 Pro')).toEqual(['Funda iPhone 12 / 12 Pro']);
  });
});

describe('groupCases', () => {
  it('groups by brand and orders models from newest to oldest', () => {
    const groups = groupCases(rows);
    expect(groups.map((group) => [group.brand, group.products])).toEqual([
      ['iPhone', 5],
      ['Samsung', 3],
      ['Otras', 1],
    ]);
    expect(groups[0].models.map((item) => item.model)).toEqual([
      'iPhone 16',
      'iPhone 16 Pro',
      'iPhone 16 Pro Max',
      'iPhone 12',
      'iPhone 12 Pro',
      'iPhone X',
    ]);
  });
});
