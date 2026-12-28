import {
  brewCount,
  formatDate,
  methodsAz,
  methodsDialogOrder,
  minRatingLegend,
  ROAST_LABELS,
  ROAST_OPTIONS,
  SORT_OPTIONS,
} from './format';
import { BrewMethod } from './models';

function method(name: string, protectedMethod = false): BrewMethod {
  return {
    id: 1,
    name,
    iconKey: 'cup',
    predefined: false,
    protected: protectedMethod,
    position: null,
    brewCount: 0,
  };
}

describe('methodsAz', () => {
  it('sorts A-Z ignoring case with the protected Other last', () => {
    const sorted = methodsAz([
      method('Pour Over'),
      method('Other', true),
      method('chemex'),
      method('AeroPress'),
    ]).map((m) => m.name);

    expect(sorted).toEqual(['AeroPress', 'chemex', 'Pour Over', 'Other']);
  });
});

describe('methodsDialogOrder', () => {
  it('lists the predefined methods by position, then custom ones A-Z, then Other', () => {
    const predefined = (id: number, name: string, position: number): BrewMethod => ({
      id,
      name,
      iconKey: 'cup',
      predefined: true,
      protected: false,
      position,
      brewCount: 0,
    });
    const sorted = methodsDialogOrder([
      predefined(4, 'AeroPress', 4),
      method('chemex'),
      predefined(6, 'Cold Brew', 6),
      predefined(1, 'Espresso', 1),
      predefined(3, 'French Press', 3),
      predefined(5, 'Moka Pot', 5),
      predefined(2, 'Pour Over', 2),
      method('Other', true),
    ]).map((m) => m.name);

    expect(sorted).toEqual([
      'Espresso',
      'Pour Over',
      'French Press',
      'AeroPress',
      'Moka Pot',
      'Cold Brew',
      'chemex',
      'Other',
    ]);
  });
});

describe('formatDate', () => {
  it('formats a brew date as day, short month and year', () => {
    expect(formatDate('2026-10-28')).toBe('28 Oct 2026');
  });

  it('does not pad a single-digit day', () => {
    expect(formatDate('2026-11-01')).toBe('1 Nov 2026');
  });
});

describe('brewCount', () => {
  it('counts many brews with the plural', () => {
    expect(brewCount(41)).toBe('41 brews');
  });

  it('uses the singular for exactly one brew', () => {
    expect(brewCount(1)).toBe('1 brew');
  });

  it('uses the plural for zero brews', () => {
    expect(brewCount(0)).toBe('0 brews');
  });
});

describe('ROAST_LABELS', () => {
  it('maps each roast to its label', () => {
    expect(ROAST_LABELS).toEqual({ LIGHT: 'Light', MEDIUM: 'Medium', DARK: 'Dark' });
  });
});

describe('minRatingLegend', () => {
  it('names each minimum rating: Any rating, 2+ to 4+ beans and 5 beans only', () => {
    expect(minRatingLegend(null)).toBe('Any rating');
    expect(minRatingLegend(2)).toBe('2+ beans');
    expect(minRatingLegend(3)).toBe('3+ beans');
    expect(minRatingLegend(4)).toBe('4+ beans');
    expect(minRatingLegend(5)).toBe('5 beans only');
  });

  it('keeps 2 as 2+ beans and only 5 as beans only', () => {
    expect(minRatingLegend(2)).not.toBe('2 beans only');
    expect(minRatingLegend(4)).toBe('4+ beans');
    expect(minRatingLegend(4)).not.toBe('4 beans only');
  });
});

describe('filter options', () => {
  it('lists the four sort orders in order, with their labels', () => {
    expect(SORT_OPTIONS).toEqual([
      { value: 'NEWEST', label: 'Newest first' },
      { value: 'OLDEST', label: 'Oldest first' },
      { value: 'HIGHEST', label: 'Highest rated' },
      { value: 'LOWEST', label: 'Lowest rated' },
    ]);
  });

  it('lists the roasts Light, Medium and Dark, with the roast labels', () => {
    expect(ROAST_OPTIONS).toEqual([
      { value: 'LIGHT', label: 'Light' },
      { value: 'MEDIUM', label: 'Medium' },
      { value: 'DARK', label: 'Dark' },
    ]);
  });
});
