import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { BrewApi } from '../core/brew-api';
import { Brew, BrewPage, BrewQuery, DEFAULT_QUERY } from '../core/models';
import { JournalStore } from './journal.store';

function brew(id: number): Brew {
  return {
    id,
    name: `Brew ${id}`,
    beanName: 'AA Kiambu',
    origin: 'Kenya',
    method: { id: 2, name: 'Pour Over', iconKey: 'pour-over' },
    roast: 'MEDIUM',
    rating: 3,
    brewDate: '2026-10-28',
    notes: null,
  };
}

const FIRST_PAGE: BrewPage = {
  items: Array.from({ length: 12 }, (_, i) => brew(i + 1)),
  page: 1,
  totalPages: 4,
  matchingCount: 41,
  totalCount: 41,
};

describe('JournalStore', () => {
  let list: (query: BrewQuery) => Observable<BrewPage>;
  let store: InstanceType<typeof JournalStore>;

  function setUp(answer: () => Observable<BrewPage>): void {
    list = vi.fn(answer);
    TestBed.configureTestingModule({ providers: [{ provide: BrewApi, useValue: { list } }] });
    store = TestBed.inject(JournalStore);
  }

  it('shows loading, then the loaded page with its counts', () => {
    const answer = new Subject<BrewPage>();
    setUp(() => answer);

    store.setQuery(DEFAULT_QUERY);
    expect(store.status()).toBe('loading');

    answer.next(FIRST_PAGE);
    expect(store.status()).toBe('ready');
    expect(store.items()).toHaveLength(12);
    expect(store.page()).toBe(1);
    expect(store.totalPages()).toBe(4);
    expect(store.matchingCount()).toBe(41);
    expect(store.totalCount()).toBe(41);
  });

  it('loads the requested page and keeps it in the query', () => {
    setUp(() => of(FIRST_PAGE));
    store.setQuery(DEFAULT_QUERY);

    store.setPage(3);

    expect(list).toHaveBeenLastCalledWith({ ...DEFAULT_QUERY, page: 3 });
    expect(store.query().page).toBe(3);
  });

  it('sets the status to error and keeps the query when the list request fails', () => {
    setUp(() => throwError(() => new HttpErrorResponse({ status: 503 })));

    store.setQuery(DEFAULT_QUERY);

    expect(store.status()).toBe('error');
    expect(store.query()).toEqual(DEFAULT_QUERY);
  });

  it('reloads the same query after an error and shows the loaded page', () => {
    let fail = true;
    setUp(() => (fail ? throwError(() => new HttpErrorResponse({ status: 503 })) : of(FIRST_PAGE)));
    store.setQuery(DEFAULT_QUERY);

    fail = false;
    store.reload();

    expect(store.status()).toBe('ready');
    expect(store.items()).toHaveLength(12);
  });

  describe('page past the last (R10)', () => {
    const PAST_LAST: BrewPage = {
      items: [],
      page: 9,
      totalPages: 4,
      matchingCount: 41,
      totalCount: 41,
    };

    it('loads the last page once more when the answer is an empty page past the last', () => {
      list = vi.fn((query: BrewQuery) =>
        of(query.page === 9 ? PAST_LAST : { ...FIRST_PAGE, page: 4 }),
      );
      TestBed.configureTestingModule({ providers: [{ provide: BrewApi, useValue: { list } }] });
      store = TestBed.inject(JournalStore);

      store.setQuery({ ...DEFAULT_QUERY, page: 9 });

      expect(list).toHaveBeenCalledTimes(2);
      expect(list).toHaveBeenLastCalledWith({ ...DEFAULT_QUERY, page: 4 });
      expect(store.query().page).toBe(4);
    });

    it('makes no second call when there are no brews at all', () => {
      setUp(() => of({ items: [], page: 1, totalPages: 0, matchingCount: 0, totalCount: 0 }));

      store.setQuery(DEFAULT_QUERY);

      expect(list).toHaveBeenCalledTimes(1);
      expect(store.query().page).toBe(1);
    });
  });

  describe('highlight', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      setUp(() => of(FIRST_PAGE));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('highlights the saved brew for 1.2 s, then clears it', () => {
      store.highlight(7);
      expect(store.highlightId()).toBe(7);

      vi.advanceTimersByTime(1199);
      expect(store.highlightId()).toBe(7);

      vi.advanceTimersByTime(1);
      expect(store.highlightId()).toBeNull();
    });

    it('keeps a later highlight for its full 1.2 s when an earlier highlight started 600 ms before', () => {
      store.highlight(7);
      vi.advanceTimersByTime(600);
      store.highlight(8);
      expect(store.highlightId()).toBe(8);

      vi.advanceTimersByTime(600);
      expect(store.highlightId()).toBe(8);

      vi.advanceTimersByTime(599);
      expect(store.highlightId()).toBe(8);

      vi.advanceTimersByTime(1);
      expect(store.highlightId()).toBeNull();
    });

    it('cancels the earlier highlight timer when a later highlight starts', () => {
      store.highlight(7);
      vi.advanceTimersByTime(600);
      store.highlight(8);
      expect(vi.getTimerCount()).toBe(1);

      vi.advanceTimersByTime(1200);
      expect(store.highlightId()).toBeNull();
      expect(vi.getTimerCount()).toBe(0);
    });

    it('keeps the same brew highlighted when it is highlighted again 600 ms later', () => {
      store.highlight(7);
      vi.advanceTimersByTime(600);
      store.highlight(7);

      vi.advanceTimersByTime(600);
      expect(store.highlightId()).toBe(7);

      vi.advanceTimersByTime(600);
      expect(store.highlightId()).toBeNull();
    });
  });

  describe('setSearch', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      setUp(() => of(FIRST_PAGE));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('sends the search to the API after 250 ms, on page 1', () => {
      store.setQuery({ ...DEFAULT_QUERY, page: 3 });
      expect(list).toHaveBeenCalledTimes(1);

      store.setSearch('  kenya ');
      vi.advanceTimersByTime(250);

      expect(list).toHaveBeenCalledTimes(2);
      expect(list).toHaveBeenLastCalledWith({ ...DEFAULT_QUERY, q: '  kenya ', page: 1 });
    });

    it('sends one request for the last of several searches typed within 250 ms', () => {
      store.setQuery(DEFAULT_QUERY);
      store.setSearch('k');
      vi.advanceTimersByTime(100);
      store.setSearch('ke');
      vi.advanceTimersByTime(100);
      store.setSearch('kenya');
      vi.advanceTimersByTime(250);

      expect(list).toHaveBeenCalledTimes(2);
      expect(list).toHaveBeenLastCalledWith({ ...DEFAULT_QUERY, q: 'kenya', page: 1 });
    });

    it('sends nothing before 250 ms have passed', () => {
      store.setQuery(DEFAULT_QUERY);
      store.setSearch('kenya');
      vi.advanceTimersByTime(249);

      expect(list).toHaveBeenCalledTimes(1);
    });

    it('is filtered only when the search is not blank after trimming', () => {
      store.setSearch('   ');
      vi.advanceTimersByTime(250);
      expect(store.isFiltered()).toBe(false);

      store.setSearch('kenya');
      vi.advanceTimersByTime(250);
      expect(store.isFiltered()).toBe(true);
    });

    it('sends the same search again after clearFilters', () => {
      store.setQuery(DEFAULT_QUERY);
      store.setSearch('kenya');
      vi.advanceTimersByTime(250);
      expect(list).toHaveBeenCalledTimes(2);

      store.clearFilters();
      expect(list).toHaveBeenCalledTimes(3);

      store.setSearch('kenya');
      vi.advanceTimersByTime(250);

      expect(list).toHaveBeenCalledTimes(4);
      expect(list).toHaveBeenLastCalledWith({ ...DEFAULT_QUERY, q: 'kenya', page: 1 });
      expect(store.isFiltered()).toBe(true);
    });

    it('sends the same search again after removeFilter("q")', () => {
      store.setQuery(DEFAULT_QUERY);
      store.setSearch('kenya');
      vi.advanceTimersByTime(250);
      expect(list).toHaveBeenCalledTimes(2);

      store.removeFilter('q');
      expect(list).toHaveBeenCalledTimes(3);

      store.setSearch('kenya');
      vi.advanceTimersByTime(250);

      expect(list).toHaveBeenCalledTimes(4);
      expect(list).toHaveBeenLastCalledWith({ ...DEFAULT_QUERY, q: 'kenya', page: 1 });
    });

    it('sends the same search again after the query is set back to the journal', () => {
      store.setQuery(DEFAULT_QUERY);
      store.setSearch('kenya');
      vi.advanceTimersByTime(250);
      expect(list).toHaveBeenCalledTimes(2);

      store.setQuery(DEFAULT_QUERY);
      expect(list).toHaveBeenCalledTimes(3);

      store.setSearch('kenya');
      vi.advanceTimersByTime(250);

      expect(list).toHaveBeenCalledTimes(4);
      expect(list).toHaveBeenLastCalledWith({ ...DEFAULT_QUERY, q: 'kenya', page: 1 });
      expect(store.isFiltered()).toBe(true);
    });

    it('does not send the same search again while it is still the current query', () => {
      store.setQuery(DEFAULT_QUERY);
      store.setSearch('kenya');
      vi.advanceTimersByTime(250);
      expect(list).toHaveBeenCalledTimes(2);

      store.setSearch('kenya');
      vi.advanceTimersByTime(250);

      expect(list).toHaveBeenCalledTimes(2);
    });

    it('does not send a search equal to the current query, even after a typed change was debounced away', () => {
      store.setQuery({ ...DEFAULT_QUERY, q: 'kenya', page: 2 });
      expect(list).toHaveBeenCalledTimes(1);

      store.setSearch('kenyan');
      vi.advanceTimersByTime(100);
      store.setSearch('kenya');
      vi.advanceTimersByTime(250);

      expect(list).toHaveBeenCalledTimes(1);
      expect(store.query()).toEqual({ ...DEFAULT_QUERY, q: 'kenya', page: 2 });
    });
  });

  describe('clearFilters and removeFilter', () => {
    beforeEach(() => {
      setUp(() => of(FIRST_PAGE));
    });

    it('clearFilters keeps the sort, resets the search and filters, and goes to page 1', () => {
      store.setQuery({ ...DEFAULT_QUERY, q: 'kenya', sort: 'OLDEST', page: 3 });

      store.clearFilters();

      expect(list).toHaveBeenLastCalledWith({ ...DEFAULT_QUERY, sort: 'OLDEST' });
      expect(store.query()).toEqual({ ...DEFAULT_QUERY, sort: 'OLDEST' });
    });

    it('removeFilter("q") clears the search and goes to page 1', () => {
      store.setQuery({ ...DEFAULT_QUERY, q: 'kenya', page: 3 });

      store.removeFilter('q');

      expect(list).toHaveBeenLastCalledWith(DEFAULT_QUERY);
      expect(store.isFiltered()).toBe(false);
    });

    it('removeFilter("q") keeps the sort and the other filters', () => {
      store.setQuery({ ...DEFAULT_QUERY, q: 'kenya', sort: 'HIGHEST', page: 2 });

      store.removeFilter('q');

      expect(list).toHaveBeenLastCalledWith({ ...DEFAULT_QUERY, sort: 'HIGHEST' });
    });
  });

  describe('setSort', () => {
    beforeEach(() => {
      setUp(() => of(FIRST_PAGE));
    });

    it('loads page 1 with the new sort when the sort changes on page 3', () => {
      store.setQuery({ ...DEFAULT_QUERY, sort: 'OLDEST', page: 3 });

      store.setSort('HIGHEST');

      expect(list).toHaveBeenLastCalledWith({ ...DEFAULT_QUERY, sort: 'HIGHEST', page: 1 });
      expect(store.query().page).toBe(1);
      expect(store.query().sort).toBe('HIGHEST');
    });

    it('keeps the search and filters when the sort changes', () => {
      store.setQuery({
        ...DEFAULT_QUERY,
        q: 'kenya',
        roast: 'LIGHT',
        minRating: 4,
        sort: 'OLDEST',
        page: 3,
      });

      store.setSort('HIGHEST');

      const expected: BrewQuery = {
        ...DEFAULT_QUERY,
        q: 'kenya',
        roast: 'LIGHT',
        minRating: 4,
        sort: 'HIGHEST',
        page: 1,
      };
      expect(list).toHaveBeenLastCalledWith(expected);
      expect(store.query()).toEqual(expected);
    });
  });

  describe('setFilter', () => {
    beforeEach(() => {
      setUp(() => of(FIRST_PAGE));
    });

    it('sends the changed filter with the rest of the query, on page 1', () => {
      store.setQuery({ ...DEFAULT_QUERY, q: 'kenya', roast: 'LIGHT', sort: 'OLDEST', page: 3 });

      store.setFilter({ minRating: 4 });

      const expected: BrewQuery = {
        ...DEFAULT_QUERY,
        q: 'kenya',
        roast: 'LIGHT',
        minRating: 4,
        sort: 'OLDEST',
        page: 1,
      };
      expect(list).toHaveBeenLastCalledWith(expected);
      expect(store.query()).toEqual(expected);
    });
  });

  describe('activeFilterCount', () => {
    beforeEach(() => {
      setUp(() => of(FIRST_PAGE));
    });

    it('counts the method, roast and minimum rating set, and the search too once it is not blank', () => {
      store.setQuery({ ...DEFAULT_QUERY, methodId: 2, roast: 'LIGHT', minRating: 4 });
      expect(store.activeFilterCount()).toBe(3);

      store.setQuery({ ...DEFAULT_QUERY, q: 'kenya', methodId: 2, roast: 'LIGHT', minRating: 4 });
      expect(store.activeFilterCount()).toBe(4);
    });

    it('counts nothing for the sort or the page, nor for a search that is blank after trimming', () => {
      store.setQuery({ ...DEFAULT_QUERY, sort: 'HIGHEST', page: 3 });
      expect(store.activeFilterCount()).toBe(0);

      store.setQuery({ ...DEFAULT_QUERY, q: '   ' });
      expect(store.activeFilterCount()).toBe(0);
    });
  });

  describe('urlReplace and markLoading', () => {
    describe('before the answer', () => {
      beforeEach(() => {
        setUp(() => new Subject<BrewPage>());
      });

      it('starts with urlReplace false', () => {
        expect(store.urlReplace()).toBe(false);
      });

      it('shows loading with the query and urlReplace true while the answer is pending', () => {
        store.setQuery({ ...DEFAULT_QUERY, page: 2 }, { replaceUrl: true });

        expect(store.urlReplace()).toBe(true);
        expect(store.query().page).toBe(2);
        expect(store.status()).toBe('loading');
      });
    });

    describe('answered with FIRST_PAGE', () => {
      beforeEach(() => {
        setUp(() => of(FIRST_PAGE));
      });

      it.each<[string, (target: InstanceType<typeof JournalStore>) => void]>([
        ['setPage', (target) => target.setPage(2)],
        ['setSort', (target) => target.setSort('OLDEST')],
        ['setFilter', (target) => target.setFilter({ roast: 'LIGHT' })],
        ['clearFilters', (target) => target.clearFilters()],
        ['removeFilter', (target) => target.removeFilter('q')],
        ['reload', (target) => target.reload()],
        ['reloadAfterDelete', (target) => target.reloadAfterDelete()],
      ])('%s clears urlReplace left by a replaced query', (_name, act) => {
        store.setQuery(DEFAULT_QUERY, { replaceUrl: true });

        act(store);

        expect(store.urlReplace()).toBe(false);
      });

      it('keeps urlReplace false for a query without the option, with or without an empty one', () => {
        store.setQuery(DEFAULT_QUERY);
        expect(store.urlReplace()).toBe(false);

        store.setQuery(DEFAULT_QUERY, {});
        expect(store.urlReplace()).toBe(false);
      });

      it('markLoading sets loading and keeps the items, the query and urlReplace', () => {
        store.setQuery(DEFAULT_QUERY);
        const query = store.query();

        store.markLoading();

        expect(store.status()).toBe('loading');
        expect(store.items()).toHaveLength(12);
        expect(store.query()).toEqual(query);
        expect(store.urlReplace()).toBe(false);
        expect(list).toHaveBeenCalledTimes(1);
      });

      it('urlCorrected replaces the entry with the same query and loads nothing (R71)', () => {
        store.setQuery({ ...DEFAULT_QUERY, roast: 'DARK' });
        const query = store.query();

        store.urlCorrected();

        expect(store.urlReplace()).toBe(true);
        expect(store.query()).toEqual(query);
        expect(store.query()).not.toBe(query);
        expect(store.status()).toBe('ready');
        expect(list).toHaveBeenCalledTimes(1);
        expect(store.items()).toHaveLength(12);
      });
    });

    describe('setSearch', () => {
      beforeEach(() => {
        vi.useFakeTimers();
        setUp(() => of(FIRST_PAGE));
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it('clears urlReplace when the search is sent 250 ms later', () => {
        store.setQuery(DEFAULT_QUERY, { replaceUrl: true });

        store.setSearch('kenya');
        vi.advanceTimersByTime(250);

        expect(store.urlReplace()).toBe(false);
      });
    });

    describe('a page past the last', () => {
      let pageAtSecondCall: number | undefined;
      let urlReplaceAtSecondCall: boolean | undefined;

      beforeEach(() => {
        let calls = 0;
        setUp(() => {
          calls++;
          if (calls === 1) {
            return of({ items: [], page: 9, totalPages: 4, matchingCount: 41, totalCount: 41 });
          }
          pageAtSecondCall = store.query().page;
          urlReplaceAtSecondCall = store.urlReplace();
          return of({ ...FIRST_PAGE, page: 4 });
        });
      });

      it('loads the last page with urlReplace true, and keeps it true', () => {
        store.setQuery({ ...DEFAULT_QUERY, page: 9 });

        expect(list).toHaveBeenCalledTimes(2);
        expect(list).toHaveBeenLastCalledWith({ ...DEFAULT_QUERY, page: 4 });
        expect(pageAtSecondCall).toBe(4);
        expect(urlReplaceAtSecondCall).toBe(true);
        expect(store.urlReplace()).toBe(true);
        expect(store.query().page).toBe(4);
      });
    });

    describe('page 2 with items', () => {
      beforeEach(() => {
        setUp(() => of({ ...FIRST_PAGE, page: 2 }));
      });

      it('an answer with items is no correction, so urlReplace stays false', () => {
        store.setQuery({ ...DEFAULT_QUERY, page: 2 });

        expect(list).toHaveBeenCalledTimes(1);
        expect(store.urlReplace()).toBe(false);
      });
    });

    describe('no brews at all', () => {
      beforeEach(() => {
        setUp(() => of({ items: [], page: 1, totalPages: 0, matchingCount: 0, totalCount: 0 }));
      });

      it('an empty journal is no correction, so urlReplace stays false', () => {
        store.setQuery(DEFAULT_QUERY);

        expect(list).toHaveBeenCalledTimes(1);
        expect(store.urlReplace()).toBe(false);
      });
    });
  });
});

describe('JournalStore.reloadAfterDelete', () => {
  // Every list request gets its own subject, in call order, so each answer is sent by the test.
  let answers: Subject<BrewPage>[];
  let list: (query: BrewQuery) => Observable<BrewPage>;
  let store: InstanceType<typeof JournalStore>;

  beforeEach(() => {
    answers = [];
    list = vi.fn<(query: BrewQuery) => Observable<BrewPage>>(() => {
      const answer = new Subject<BrewPage>();
      answers.push(answer);
      return answer;
    });
    TestBed.configureTestingModule({ providers: [{ provide: BrewApi, useValue: { list } }] });
    store = TestBed.inject(JournalStore);
  });

  function pageOf(page: number, count: number, totalPages: number): BrewPage {
    const items = Array.from({ length: count }, (_, i) => brew(page * 100 + i));
    return { items, page, totalPages, matchingCount: totalPages * 12, totalCount: totalPages * 12 };
  }

  it('stays on page 3 when page 3 still has items after a delete', () => {
    store.setQuery({ ...DEFAULT_QUERY, page: 3 });
    answers[0].next(pageOf(3, 12, 4));

    store.reloadAfterDelete();
    answers[1].next(pageOf(3, 12, 4));

    expect(list).toHaveBeenCalledTimes(2);
    expect(list).toHaveBeenLastCalledWith({ ...DEFAULT_QUERY, page: 3 });
    expect(store.query().page).toBe(3);
    expect(store.page()).toBe(3);
    expect(store.status()).toBe('ready');
    expect(store.urlReplace()).toBe(false);
  });

  it('loads page 3 when page 4 has no items left, and stays loading until page 3 answers', () => {
    store.setQuery({ ...DEFAULT_QUERY, page: 4 });
    answers[0].next(pageOf(4, 12, 4));
    const before = store.items();

    store.reloadAfterDelete();
    answers[1].next(pageOf(4, 0, 3));

    expect(list).toHaveBeenLastCalledWith({ ...DEFAULT_QUERY, page: 3 });
    expect(store.query().page).toBe(3);
    expect(store.urlReplace()).toBe(true);
    expect(store.status()).toBe('loading');
    expect(store.items()).toBe(before);

    answers[2].next(pageOf(3, 12, 3));

    expect(store.status()).toBe('ready');
    expect(store.page()).toBe(3);
    expect(store.items()).toHaveLength(12);
  });

  it('steps back to page 3 with urlReplace true when every brew is gone after a delete on page 4', () => {
    store.setQuery({ ...DEFAULT_QUERY, page: 4 });
    answers[0].next(pageOf(4, 12, 4));

    store.reloadAfterDelete();
    answers[1].next(pageOf(4, 0, 0));

    expect(list).toHaveBeenLastCalledWith({ ...DEFAULT_QUERY, page: 3 });
    expect(store.query().page).toBe(3);
    expect(store.urlReplace()).toBe(true);
    expect(store.status()).toBe('loading');

    answers[2].next(pageOf(3, 0, 0));

    expect(store.status()).toBe('ready');
    expect(store.page()).toBe(3);
    expect(store.urlReplace()).toBe(true);
  });

  it('makes no step back from page 1, and urlReplace stays false', () => {
    store.setQuery(DEFAULT_QUERY);
    answers[0].next(pageOf(1, 12, 1));

    store.reloadAfterDelete();
    answers[1].next(pageOf(1, 0, 0));

    expect(list).toHaveBeenCalledTimes(2);
    expect(store.query().page).toBe(1);
    expect(store.status()).toBe('ready');
    expect(store.urlReplace()).toBe(false);
  });
});
