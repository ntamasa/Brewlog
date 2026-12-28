import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrewMethod, BrewQuery, DEFAULT_QUERY } from '../../core/models';
import { vi } from 'vitest';
import { FilterChips } from './filter-chips';

const METHODS: BrewMethod[] = [
  {
    id: 2,
    name: 'Pour Over',
    iconKey: 'pour-over',
    predefined: true,
    protected: false,
    position: 2,
    brewCount: 0,
  },
];

async function render(query: BrewQuery): Promise<ComponentFixture<FilterChips>> {
  const fixture = TestBed.createComponent(FilterChips);
  fixture.componentRef.setInput('query', query);
  fixture.componentRef.setInput('methods', METHODS);
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture;
}

function buttonWithText(element: HTMLElement, text: string): HTMLButtonElement {
  const found = Array.from<HTMLButtonElement>(element.querySelectorAll('button')).find(
    (b) => b.textContent.trim() === text,
  );
  if (!found) {
    throw new Error(`no button "${text}"`);
  }
  return found;
}

describe('FilterChips', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('shows the trimmed search as one chip, and emits remove("q") and clearAll on its buttons', async () => {
    const fixture = await render({ ...DEFAULT_QUERY, q: '  kenya ' });
    const element: HTMLElement = fixture.nativeElement;
    const remove = vi.fn();
    const clearAll = vi.fn();
    fixture.componentInstance.remove.subscribe(remove);
    fixture.componentInstance.clearAll.subscribe(clearAll);

    const chips = element.querySelectorAll('.chip');
    expect(chips).toHaveLength(1);
    expect(chips[0].textContent).toContain('“kenya”');
    expect(buttonWithText(element, 'Clear all')).toBeTruthy();

    element.querySelector<HTMLButtonElement>('button[aria-label="Clear search"]')!.click();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith('q');

    buttonWithText(element, 'Clear all').click();
    expect(clearAll).toHaveBeenCalledTimes(1);
  });

  it('renders no chips row, chip or button without an active search', async () => {
    const fixture = await render(DEFAULT_QUERY);
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('.chips-row')).toBeNull();
    expect(element.querySelector('.chip')).toBeNull();
    expect(element.querySelector('button')).toBeNull();
  });

  it('shows one chip for the method, the roast and the minimum rating, and none for the sort', async () => {
    const fixture = await render({
      ...DEFAULT_QUERY,
      methodId: 2,
      roast: 'LIGHT',
      minRating: 4,
      sort: 'HIGHEST',
    });
    const element: HTMLElement = fixture.nativeElement;

    const chips = Array.from(element.querySelectorAll('.chip')).map((c) => c.textContent.trim());
    expect(chips).toEqual(['Pour Over', 'Light roast', '4+ beans']);
    expect(element.textContent).not.toContain('Highest rated');
  });

  it('emits remove with the key of the chip whose × is clicked', async () => {
    const fixture = await render({ ...DEFAULT_QUERY, methodId: 2, roast: 'LIGHT', minRating: 4 });
    const element: HTMLElement = fixture.nativeElement;
    const remove = vi.fn();
    fixture.componentInstance.remove.subscribe(remove);

    element
      .querySelector<HTMLButtonElement>('button[aria-label="Remove method filter Pour Over"]')!
      .click();
    element
      .querySelector<HTMLButtonElement>('button[aria-label="Remove roast filter Light"]')!
      .click();
    element
      .querySelector<HTMLButtonElement>('button[aria-label="Remove minimum rating filter"]')!
      .click();

    expect(remove.mock.calls).toEqual([['methodId'], ['roast'], ['minRating']]);
  });

  it('renders no chips row when only the sort is changed', async () => {
    const fixture = await render({ ...DEFAULT_QUERY, sort: 'LOWEST' });
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('.chips-row')).toBeNull();
    expect(element.querySelector('.chip')).toBeNull();
  });

  it('shows 5 beans only as the rating chip for a minimum of 5', async () => {
    const fixture = await render({ ...DEFAULT_QUERY, minRating: 5 });
    const element: HTMLElement = fixture.nativeElement;

    const chips = element.querySelectorAll('.chip');
    expect(chips).toHaveLength(1);
    expect(chips[0].textContent.trim()).toBe('5 beans only');
  });

  it('names each roast chip by its roast label', async () => {
    const cases: [BrewQuery['roast'], string][] = [
      ['LIGHT', 'Light'],
      ['MEDIUM', 'Medium'],
      ['DARK', 'Dark'],
    ];
    for (const [roast, label] of cases) {
      const fixture = await render({ ...DEFAULT_QUERY, roast });
      const element: HTMLElement = fixture.nativeElement;

      const chips = element.querySelectorAll('.chip');
      expect(chips).toHaveLength(1);
      expect(chips[0].textContent.trim()).toBe(`${label} roast`);
      expect(
        element.querySelector(`button[aria-label="Remove roast filter ${label}"]`),
      ).not.toBeNull();
    }
  });

  it('shows no rating chip without a minimum rating', async () => {
    const fixture = await render({ ...DEFAULT_QUERY, roast: 'DARK', minRating: null });
    const element: HTMLElement = fixture.nativeElement;

    const chips = element.querySelectorAll('.chip');
    expect(chips).toHaveLength(1);
    expect(chips[0].textContent.trim()).toBe('Dark roast');
    expect(element.textContent).not.toContain('Any rating');
    expect(element.querySelector('button[aria-label="Remove minimum rating filter"]')).toBeNull();
  });
  describe('focusAfter (R72)', () => {
    function focusedLabel(): string | null {
      return (document.activeElement as HTMLElement | null)?.getAttribute('aria-label') ?? null;
    }

    it('focuses the × that takes the place of a removed method chip', async () => {
      const fixture = await render({ ...DEFAULT_QUERY, q: 'kenya', roast: 'DARK', minRating: 4 });

      expect(fixture.componentInstance.focusAfter('methodId')).toBe(true);
      expect(focusedLabel()).toBe('Remove roast filter Dark');
    });

    it('focuses the × before the removed minimum rating chip when it was the last one', async () => {
      const fixture = await render({ ...DEFAULT_QUERY, q: 'kenya', methodId: 2, roast: 'DARK' });

      expect(fixture.componentInstance.focusAfter('minRating')).toBe(true);
      expect(focusedLabel()).toBe('Remove roast filter Dark');
    });

    it('focuses the first × when the removed search chip was the first', async () => {
      const fixture = await render({ ...DEFAULT_QUERY, methodId: 2, roast: 'DARK' });

      expect(fixture.componentInstance.focusAfter('q')).toBe(true);
      expect(focusedLabel()).toBe('Remove method filter Pour Over');
    });

    it('returns false and focuses nothing when no chip is left', async () => {
      const fixture = await render({ ...DEFAULT_QUERY, sort: 'HIGHEST' });

      expect(fixture.componentInstance.focusAfter('roast')).toBe(false);
      expect(document.activeElement).toBe(document.body);
    });
  });
});
