import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { EMPTY, catchError, debounceTime, filter, map, of, pipe, switchMap, tap } from 'rxjs';
import { BrewApi } from '../core/brew-api';
import { Brew, BrewQuery, DEFAULT_QUERY, SortKey } from '../core/models';
import { FilterKey, isFiltered } from './journal-query';

interface JournalState {
  query: BrewQuery;
  items: Brew[];
  page: number;
  totalPages: number;
  matchingCount: number;
  totalCount: number;
  status: 'loading' | 'ready' | 'error';
  highlightId: number | null;
  urlReplace: boolean;
}

export const JournalStore = signalStore(
  { providedIn: 'root' },
  withState<JournalState>({
    query: DEFAULT_QUERY,
    items: [],
    page: 1,
    totalPages: 0,
    matchingCount: 0,
    totalCount: 0,
    status: 'ready',
    highlightId: null,
    urlReplace: false,
  }),
  withComputed(({ query }) => ({
    isFiltered: computed(() => isFiltered(query())),
    activeFilterCount: computed((): number => {
      const current = query();
      const search = current.q.trim() !== '' ? 1 : 0;
      const filters = [current.methodId, current.roast, current.minRating].filter(
        (value) => value !== null,
      ).length;
      return search + filters;
    }),
  })),
  withMethods((store) => {
    const api = inject(BrewApi);
    let highlightTimer: ReturnType<typeof setTimeout> | undefined;

    // afterDelete: a page that came back empty shows the previous page instead, and the empty answer isn't applied
    const load = rxMethod<{ query: BrewQuery; replaceUrl: boolean; afterDelete?: boolean }>(
      pipe(
        tap(({ query, replaceUrl }) =>
          patchState(store, { query, urlReplace: replaceUrl, status: 'loading' }),
        ),
        switchMap(({ query, afterDelete }) =>
          api.list(query).pipe(
            switchMap((answer) => {
              // R10: an empty page past the last loads the last page once more.
              if (
                answer.items.length === 0 &&
                answer.totalPages >= 1 &&
                answer.page > answer.totalPages
              ) {
                const last = { ...query, page: answer.totalPages };
                patchState(store, { query: last, urlReplace: true });
                return api.list(last).pipe(map((result) => ({ query: last, result })));
              }
              if (!afterDelete || answer.items.length > 0 || query.page <= 1) {
                return of({ query, result: answer });
              }
              const previous = { ...query, page: query.page - 1 };
              patchState(store, { query: previous });
              return api.list(previous).pipe(map((result) => ({ query: previous, result })));
            }),
            tap(({ result }) =>
              patchState(store, {
                items: result.items,
                page: result.page,
                totalPages: result.totalPages,
                matchingCount: result.matchingCount,
                totalCount: result.totalCount,
                status: 'ready',
              }),
            ),
            catchError(() => {
              patchState(store, { status: 'error' });
              return EMPTY;
            }),
          ),
        ),
      ),
    );

    const search = rxMethod<string>(
      pipe(
        debounceTime(250),
        filter((text) => text !== store.query().q),
        tap((text) => load({ query: { ...store.query(), q: text, page: 1 }, replaceUrl: false })),
      ),
    );

    return {
      setSearch: search,
      highlight(id: number): void {
        clearTimeout(highlightTimer);
        patchState(store, { highlightId: id });
        highlightTimer = setTimeout(() => patchState(store, { highlightId: null }), 1200);
      },
      setQuery(query: BrewQuery, opts?: { replaceUrl?: boolean }): void {
        load({ query, replaceUrl: opts?.replaceUrl ?? false });
      },
      markLoading(): void {
        patchState(store, { status: 'loading' });
      },
      setSort(sort: SortKey): void {
        load({ query: { ...store.query(), sort, page: 1 }, replaceUrl: false });
      },
      setFilter(partial: Partial<BrewQuery>): void {
        load({ query: { ...store.query(), ...partial, page: 1 }, replaceUrl: false });
      },
      clearFilters(): void {
        load({ query: { ...DEFAULT_QUERY, sort: store.query().sort }, replaceUrl: false });
      },
      removeFilter(key: FilterKey): void {
        load({
          query: { ...store.query(), [key]: DEFAULT_QUERY[key], page: 1 },
          replaceUrl: false,
        });
      },
      setPage(page: number): void {
        load({ query: { ...store.query(), page }, replaceUrl: false });
      },
      reload(): void {
        load({ query: store.query(), replaceUrl: false });
      },
      reloadAfterDelete(): void {
        load({ query: store.query(), replaceUrl: false, afterDelete: true });
      },
    };
  }),
);
