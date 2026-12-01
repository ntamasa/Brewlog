import { ParamMap, Params } from '@angular/router';
import { BrewQuery, DEFAULT_QUERY, Roast, SortKey } from '../core/models';

export type FilterKey = 'q' | 'methodId' | 'roast' | 'minRating';

const SORT_KEYS: readonly SortKey[] = ['NEWEST', 'OLDEST', 'HIGHEST', 'LOWEST'];

export function isFiltered(query: BrewQuery): boolean {
  return (
    query.q.trim() !== '' ||
    query.methodId !== null ||
    query.roast !== null ||
    query.minRating !== null
  );
}

function numberParam(params: ParamMap, key: string): number | null {
  const raw = params.get(key);
  return raw === null ? null : Number(raw);
}

export function queryFromParams(params: ParamMap): BrewQuery {
  const raw = params.get('page');
  const page = raw !== null && /^-?\d+$/.test(raw) ? Number(raw) : 1;
  const sort = SORT_KEYS.find((key) => key === params.get('sort')) ?? DEFAULT_QUERY.sort;
  return {
    ...DEFAULT_QUERY,
    q: params.get('q') ?? '',
    methodId: numberParam(params, 'methodId'),
    roast: params.get('roast') as Roast | null,
    minRating: numberParam(params, 'minRating'),
    sort,
    page,
  };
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
