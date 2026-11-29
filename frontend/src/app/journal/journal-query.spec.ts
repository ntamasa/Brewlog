import { convertToParamMap } from '@angular/router';
import { DEFAULT_QUERY } from '../core/models';
import { isFiltered, queryFromParams, queryToParams } from './journal-query';

describe('filters in the URL', () => {
  it('reads methodId as a number, and roast and minRating from ?methodId=2&roast=LIGHT&minRating=4', () => {
    const query = queryFromParams(
      convertToParamMap({ methodId: '2', roast: 'LIGHT', minRating: '4' }),
    );
    expect(query.methodId).toBe(2);
    expect(query.roast).toBe('LIGHT');
    expect(query.minRating).toBe(4);
  });

  it('reads no method, roast or minimum rating when the params are absent', () => {
    const query = queryFromParams(convertToParamMap({}));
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
    expect(queryFromParams(convertToParamMap({ page: '2' })).page).toBe(2);
  });

  it('falls back to page 1 when page is not a number', () => {
    expect(queryFromParams(convertToParamMap({ page: 'abc' })).page).toBe(1);
  });

  it('gives page 1 when there are no params', () => {
    expect(queryFromParams(convertToParamMap({})).page).toBe(1);
  });

  it('reads the search from ?q=kenya', () => {
    expect(queryFromParams(convertToParamMap({ q: 'kenya' })).q).toBe('kenya');
  });

  it('reads the sort from ?sort=OLDEST', () => {
    expect(queryFromParams(convertToParamMap({ sort: 'OLDEST' })).sort).toBe('OLDEST');
  });

  it('reads an unknown sort as Newest first until the URL story', () => {
    expect(queryFromParams(convertToParamMap({ sort: 'FOO' })).sort).toBe('NEWEST');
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
