import { ParamMap, Params } from '@angular/router';
import { BrewMethod, BrewQuery, DEFAULT_QUERY, Roast, SortKey } from '../core/models';

export type FilterKey = 'q' | 'methodId' | 'roast' | 'minRating';

export interface ParsedQuery {
  query: BrewQuery;
  dropped: string[];
}

const SORT_KEYS: readonly SortKey[] = ['NEWEST', 'OLDEST', 'HIGHEST', 'LOWEST'];
const ROASTS: readonly Roast[] = ['LIGHT', 'MEDIUM', 'DARK'];
const INTEGER = /^\d+$/;

export function isFiltered(query: BrewQuery): boolean {
  return (
    query.q.trim() !== '' ||
    query.methodId !== null ||
    query.roast !== null ||
    query.minRating !== null
  );
}

// Returns the integer value of a param written as plain digits, or null when it isn't one.
function integerParam(raw: string): number | null {
  return INTEGER.test(raw) ? Number(raw) : null;
}

export function queryFromParams(params: ParamMap): ParsedQuery {
  const dropped: string[] = [];
  const query: BrewQuery = { ...DEFAULT_QUERY, q: params.get('q') ?? '' };

  const methodRaw = params.get('methodId');
  if (methodRaw !== null) {
    const methodId = integerParam(methodRaw);
    if (methodId !== null && methodId >= 1) {
      query.methodId = methodId;
    } else {
      dropped.push('methodId');
    }
  }

  const roastRaw = params.get('roast');
  if (roastRaw !== null) {
    const roast = ROASTS.find((value) => value === roastRaw);
    if (roast !== undefined) {
      query.roast = roast;
    } else {
      dropped.push('roast');
    }
  }

  const minRatingRaw = params.get('minRating');
  if (minRatingRaw !== null) {
    const minRating = integerParam(minRatingRaw);
    if (minRating !== null && minRating >= 2 && minRating <= 5) {
      query.minRating = minRating;
    } else {
      dropped.push('minRating');
    }
  }

  const sortRaw = params.get('sort');
  if (sortRaw !== null) {
    const sort = SORT_KEYS.find((key) => key === sortRaw);
    if (sort !== undefined) {
      query.sort = sort;
    } else {
      dropped.push('sort');
    }
  }

  const pageRaw = params.get('page');
  if (pageRaw !== null) {
    const page = integerParam(pageRaw);
    if (page !== null && page >= 1) {
      query.page = page;
    } else {
      dropped.push('page');
    }
  }

  return { query, dropped };
}

// A method that doesn't exist (for example a deleted one) is reset to All methods.
export function sanitizeQuery(query: BrewQuery, methods: BrewMethod[]): ParsedQuery {
  if (query.methodId === null || methods.some((method) => method.id === query.methodId)) {
    return { query, dropped: [] };
  }
  return { query: { ...query, methodId: null }, dropped: ['methodId'] };
}

// the "All" and "Any" options have the value '', which means no filter
export function noneToNull<T>(value: T | ''): T | null {
  throw new Error(`BREW-303: not implemented: noneToNull(${JSON.stringify(value)})`);
}

export function queryToParams(query: BrewQuery): Params {
  const params: Params = {};
  const q = query.q.trim();
  if (q !== '') {
    params['q'] = q;
  }
  if (query.methodId !== null) {
    params['methodId'] = query.methodId;
  }
  if (query.roast !== null) {
    params['roast'] = query.roast;
  }
  if (query.minRating !== null) {
    params['minRating'] = query.minRating;
  }
  if (query.sort !== DEFAULT_QUERY.sort) {
    params['sort'] = query.sort;
  }
  if (query.page !== 1) {
    params['page'] = query.page;
  }
  return params;
}
