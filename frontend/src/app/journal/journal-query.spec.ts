import { convertToParamMap } from '@angular/router';
import { BrewMethod, DEFAULT_QUERY } from '../core/models';
import {
  isFiltered,
  noneToNull,
  queryFromParams,
  queryToParams,
  sanitizeQuery,
} from './journal-query';

function method(id: number): BrewMethod {
  return {
    id,
    name: `Method ${id}`,
    iconKey: 'cup',
    predefined: true,
    protected: false,
    position: id,
    brewCount: 0,
  };
}

const SEEDED_METHODS: BrewMethod[] = [1, 2, 3, 4, 5, 6, 7].map(method);

describe('filters in the URL', () => {
  it('reads methodId as a number, and roast and minRating from ?methodId=2&roast=LIGHT&minRating=4', () => {
    const { query } = queryFromParams(
      convertToParamMap({ methodId: '2', roast: 'LIGHT', minRating: '4' }),
    );
    expect(query.methodId).toBe(2);
    expect(query.roast).toBe('LIGHT');
    expect(query.minRating).toBe(4);
  });

  it('reads no method, roast or minimum rating when the params are absent', () => {
    const { query } = queryFromParams(convertToParamMap({}));
    expect(query.methodId).toBeNull();
    expect(query.roast).toBeNull();
    expect(query.minRating).toBeNull();
  });

  it('writes methodId as a number, and roast and minRating as they are', () => {
    expect(queryToParams({ ...DEFAULT_QUERY, methodId: 2, roast: 'LIGHT', minRating: 4 })).toEqual({
      methodId: 2,
      roast: 'LIGHT',
      minRating: 4,
    });
  });

  it('counts a method, roast or minimum rating as a filter, and the sort alone as none', () => {
    expect(isFiltered({ ...DEFAULT_QUERY, methodId: 2 })).toBe(true);
    expect(isFiltered({ ...DEFAULT_QUERY, roast: 'DARK' })).toBe(true);
    expect(isFiltered({ ...DEFAULT_QUERY, minRating: 2 })).toBe(true);
    expect(isFiltered({ ...DEFAULT_QUERY, sort: 'LOWEST' })).toBe(false);
  });
});

describe('queryFromParams', () => {
  it('reads page 2 from ?page=2', () => {
    expect(queryFromParams(convertToParamMap({ page: '2' })).query.page).toBe(2);
  });

  it('falls back to page 1 when page is not a number', () => {
    expect(queryFromParams(convertToParamMap({ page: 'abc' })).query.page).toBe(1);
  });

  it('gives page 1 when there are no params', () => {
    expect(queryFromParams(convertToParamMap({})).query.page).toBe(1);
  });

  it('reads the search from ?q=kenya', () => {
    expect(queryFromParams(convertToParamMap({ q: 'kenya' })).query.q).toBe('kenya');
  });

  it('reads the sort from ?sort=OLDEST', () => {
    expect(queryFromParams(convertToParamMap({ sort: 'OLDEST' })).query.sort).toBe('OLDEST');
  });

  it('reads an unknown sort as Newest first until the URL story', () => {
    expect(queryFromParams(convertToParamMap({ sort: 'FOO' })).query.sort).toBe('NEWEST');
  });
});

describe('strict URL parsing (R8, R9)', () => {
  it('keeps every valid param from ?q=kenya&roast=LIGHT&minRating=4&sort=HIGHEST&page=2 and drops none', () => {
    const result = queryFromParams(
      convertToParamMap({ q: 'kenya', roast: 'LIGHT', minRating: '4', sort: 'HIGHEST', page: '2' }),
    );
    expect(result).toEqual({
      query: {
        q: 'kenya',
        methodId: null,
        roast: 'LIGHT',
        minRating: 4,
        sort: 'HIGHEST',
        page: 2,
      },
      dropped: [],
    });
  });

  it('reads each sort of NEWEST, OLDEST, HIGHEST, LOWEST and each roast of LIGHT, MEDIUM, DARK, and drops none', () => {
    for (const sort of ['NEWEST', 'OLDEST', 'HIGHEST', 'LOWEST'] as const) {
      const result = queryFromParams(convertToParamMap({ sort }));
      expect(result.query.sort).toBe(sort);
      expect(result.dropped).toEqual([]);
    }
    for (const roast of ['LIGHT', 'MEDIUM', 'DARK'] as const) {
      const result = queryFromParams(convertToParamMap({ roast }));
      expect(result.query.roast).toBe(roast);
      expect(result.dropped).toEqual([]);
    }
  });

  it('resets an unknown roast to All roasts, keeps the method, and names roast as dropped', () => {
    const result = queryFromParams(convertToParamMap({ roast: 'FOO', methodId: '9' }));
    expect(result.query.roast).toBeNull();
    expect(result.query.methodId).toBe(9);
    expect(result.dropped).toEqual(['roast']);
  });

  it('resets a minRating of 1 to Any rating and names minRating as dropped', () => {
    const result = queryFromParams(convertToParamMap({ minRating: '1' }));
    expect(result.query.minRating).toBeNull();
    expect(result.dropped).toEqual(['minRating']);
  });

  it('resets a minRating of 7 to Any rating and names minRating as dropped', () => {
    const result = queryFromParams(convertToParamMap({ minRating: '7' }));
    expect(result.query.minRating).toBeNull();
    expect(result.dropped).toEqual(['minRating']);
  });

  it('resets an unknown sort to Newest first and names sort as dropped', () => {
    const result = queryFromParams(convertToParamMap({ sort: 'X' }));
    expect(result.query.sort).toBe('NEWEST');
    expect(result.dropped).toEqual(['sort']);
  });

  it('resets page 0 to page 1 and names page as dropped', () => {
    const result = queryFromParams(convertToParamMap({ page: '0' }));
    expect(result.query.page).toBe(1);
    expect(result.dropped).toEqual(['page']);
  });

  it('resets a methodId that is not a number to All methods and names methodId as dropped', () => {
    const result = queryFromParams(convertToParamMap({ methodId: 'abc' }));
    expect(result.query.methodId).toBeNull();
    expect(result.dropped).toEqual(['methodId']);
  });
});

describe('sanitizeQuery (R9)', () => {
  it('keeps a method that exists among the methods and drops none', () => {
    expect(sanitizeQuery({ ...DEFAULT_QUERY, methodId: 3 }, SEEDED_METHODS)).toEqual({
      query: { ...DEFAULT_QUERY, methodId: 3 },
      dropped: [],
    });
  });

  it('resets a method that does not exist to All methods and names methodId as dropped', () => {
    expect(sanitizeQuery({ ...DEFAULT_QUERY, methodId: 9 }, SEEDED_METHODS)).toEqual({
      query: { ...DEFAULT_QUERY, methodId: null },
      dropped: ['methodId'],
    });
  });
});

describe('queryToParams', () => {
  it('writes page 2 as the page param', () => {
    expect(queryToParams({ ...DEFAULT_QUERY, page: 2 })).toEqual({ page: 2 });
  });

  it('omits the page param for the default query', () => {
    expect(queryToParams(DEFAULT_QUERY)).toEqual({});
  });

  it('writes the search trimmed as the q param', () => {
    expect(queryToParams({ ...DEFAULT_QUERY, q: '  kenya ' })).toEqual({ q: 'kenya' });
  });

  it('omits the q param when the search is blank after trimming', () => {
    expect(queryToParams({ ...DEFAULT_QUERY, q: '   ' })).toEqual({});
  });

  it('omits the sort param for Newest first', () => {
    expect(queryToParams({ ...DEFAULT_QUERY, sort: 'NEWEST' })).toEqual({});
  });
});

describe('noneToNull', () => {
  it('turns the no-filter value "" into null', () => {
    expect(noneToNull('')).toBeNull();
  });

  it('keeps every other value as it is, including 0, 4 and DARK', () => {
    expect(noneToNull(4)).toBe(4);
    expect(noneToNull(0)).toBe(0);
    expect(noneToNull('DARK')).toBe('DARK');
  });
});
