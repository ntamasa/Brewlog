import { BreakpointObserver } from '@angular/cdk/layout';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { BREWLOG_FORM_FIELD_OPTIONS } from '../../core/form-field-options';
import { BrewMethod, BrewQuery, DEFAULT_QUERY } from '../../core/models';
import { JournalStore } from '../journal.store';
import { JournalToolbar } from './journal-toolbar';

// the seeded methods (Other is last in the seed) plus a custom one, in no particular order
function method(id: number, name: string, predefined: boolean): BrewMethod {
  return {
    id,
    name,
    iconKey: 'cup',
    predefined,
    protected: name === 'Other',
    position: null,
    brewCount: 0,
  };
}

const METHODS: BrewMethod[] = [
  method(1, 'Espresso', true),
  method(2, 'Pour Over', true),
  method(3, 'French Press', true),
  method(4, 'AeroPress', true),
  method(5, 'Moka Pot', true),
  method(6, 'Cold Brew', true),
  method(99, 'Other', true),
  method(7, 'chemex', false),
];

function render(query: BrewQuery): ComponentFixture<JournalToolbar> {
  const fixture = TestBed.createComponent(JournalToolbar);
  fixture.componentRef.setInput('query', query);
  fixture.componentRef.setInput('methods', METHODS);
  fixture.detectChanges();
  return fixture;
}

describe('JournalToolbar', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
        { provide: BreakpointObserver, useValue: desktopBreakpoints },
      ],
    });
  });

  it('labels the Search field and emits the typed text untrimmed', async () => {
    const fixture = render(DEFAULT_QUERY);
    const element: HTMLElement = fixture.nativeElement;
    const searchChange = vi.fn();
    fixture.componentInstance.searchChange.subscribe(searchChange);

    expect(element.querySelector('.toolbar')!.getAttribute('role')).toBe('search');
    expect(element.querySelector('label.field-label[for="q"]')!.textContent.trim()).toBe('Search');
    expect(element.querySelector<HTMLInputElement>('#q')!.placeholder).toBe('Search brew names');

    const loader = TestbedHarnessEnvironment.loader(fixture);
    await (await loader.getHarness(MatInputHarness.with({ selector: '#q' }))).setValue('  kenya ');

    expect(searchChange).toHaveBeenLastCalledWith('  kenya ');
  });

  it('shows the query search text, and clears it without emitting when the query is reset', () => {
    const fixture = render({ ...DEFAULT_QUERY, q: 'kenya' });
    const element: HTMLElement = fixture.nativeElement;
    const searchChange = vi.fn();
    fixture.componentInstance.searchChange.subscribe(searchChange);

    expect(element.querySelector<HTMLInputElement>('#q')!.value).toBe('kenya');

    fixture.componentRef.setInput('query', DEFAULT_QUERY);
    fixture.detectChanges();

    expect(element.querySelector<HTMLInputElement>('#q')!.value).toBe('');
    expect(searchChange).not.toHaveBeenCalled();
  });

  it('labels the Sort select, shows Newest first and lists the four orders in order', async () => {
    const fixture = render(DEFAULT_QUERY);
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('span.field-label#f-sort-label')!.textContent.trim()).toBe('Sort');
    expect(element.querySelector('#f-sort')!.getAttribute('aria-labelledby')).toContain(
      'f-sort-label',
    );

    const loader = TestbedHarnessEnvironment.loader(fixture);
    const select = await loader.getHarness(MatSelectHarness.with({ selector: '#f-sort' }));
    expect(await select.getValueText()).toBe('Newest first');

    await select.open();
    const options = await select.getOptions();
    const texts = await Promise.all(options.map((option) => option.getText()));
    expect(texts).toEqual(['Newest first', 'Oldest first', 'Highest rated', 'Lowest rated']);
    await select.close();
  });

  it('emits HIGHEST when Highest rated is chosen', async () => {
    const fixture = render(DEFAULT_QUERY);
    const sort = vi.fn();
    fixture.componentInstance.sort.subscribe(sort);

    const loader = TestbedHarnessEnvironment.loader(fixture);
    await (
      await loader.getHarness(MatSelectHarness.with({ selector: '#f-sort' }))
    ).clickOptions({ text: 'Highest rated' });

    expect(sort).toHaveBeenLastCalledWith('HIGHEST');
  });

  it('lists All methods, then the methods A–Z ignoring case, with Other last', async () => {
    const fixture = render(DEFAULT_QUERY);
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const select = await loader.getHarness(MatSelectHarness.with({ selector: '#f-method' }));

    expect(await select.getValueText()).toBe('All methods');
    await select.open();
    const options = await select.getOptions();
    const texts = await Promise.all(options.map((option) => option.getText()));
    expect(texts).toEqual([
      'All methods',
      'AeroPress',
      'chemex',
      'Cold Brew',
      'Espresso',
      'French Press',
      'Moka Pot',
      'Pour Over',
      'Other',
    ]);
    await select.close();
  });

  it('emits the method id of the chosen method, and null for All methods', async () => {
    const fixture = render(DEFAULT_QUERY);
    const filter = vi.fn();
    fixture.componentInstance.filter.subscribe(filter);
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const select = await loader.getHarness(MatSelectHarness.with({ selector: '#f-method' }));

    await select.clickOptions({ text: 'Pour Over' });
    expect(filter).toHaveBeenLastCalledWith({ methodId: 2 });

    await select.clickOptions({ text: 'All methods' });
    expect(filter).toHaveBeenLastCalledWith({ methodId: null });
  });

  it('emits the roast, the minimum rating, and null for All roasts', async () => {
    const fixture = render(DEFAULT_QUERY);
    const filter = vi.fn();
    fixture.componentInstance.filter.subscribe(filter);
    const loader = TestbedHarnessEnvironment.loader(fixture);

    await (
      await loader.getHarness(MatSelectHarness.with({ selector: '#f-roast' }))
    ).clickOptions({ text: 'Light' });
    expect(filter).toHaveBeenLastCalledWith({ roast: 'LIGHT' });

    await (
      await loader.getHarness(MatSelectHarness.with({ selector: '#f-min' }))
    ).clickOptions({ text: '4+ beans' });
    expect(filter).toHaveBeenLastCalledWith({ minRating: 4 });

    await (
      await loader.getHarness(MatSelectHarness.with({ selector: '#f-roast' }))
    ).clickOptions({ text: 'All roasts' });
    expect(filter).toHaveBeenLastCalledWith({ roast: null });
  });

  it('labels the Method, Roast and Min. rating selects and lists the roast and rating options', async () => {
    const fixture = render(DEFAULT_QUERY);
    const element: HTMLElement = fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(fixture);

    expect(element.querySelector('span.field-label#f-method-label')!.textContent.trim()).toBe(
      'Method',
    );
    expect(element.querySelector('span.field-label#f-roast-label')!.textContent.trim()).toBe(
      'Roast',
    );
    expect(element.querySelector('span.field-label#f-min-label')!.textContent.trim()).toBe(
      'Min. rating',
    );

    const roast = await loader.getHarness(MatSelectHarness.with({ selector: '#f-roast' }));
    await roast.open();
    const roastOptions = await Promise.all(
      (await roast.getOptions()).map((option) => option.getText()),
    );
    expect(roastOptions).toEqual(['All roasts', 'Light', 'Medium', 'Dark']);
    await roast.close();

    const min = await loader.getHarness(MatSelectHarness.with({ selector: '#f-min' }));
    await min.open();
    const minOptions = await Promise.all(
      (await min.getOptions()).map((option) => option.getText()),
    );
    expect(minOptions).toEqual(['Any rating', '2+ beans', '3+ beans', '4+ beans', '5 beans only']);
    await min.close();
  });

  it('shows no Filters button on desktop (R42)', async () => {
    const fixture = render(DEFAULT_QUERY);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;

    expect(filtersButton(element)).toBeUndefined();
    expect(element.querySelector('#f-method')).not.toBeNull();
    expect(element.querySelector('#f-roast')).not.toBeNull();
    expect(element.querySelector('#f-min')).not.toBeNull();
    expect(element.querySelector('#f-sort')).not.toBeNull();
  });
});

// answers each media query by itself (spec.md → Test widths); null is a tablet, which matches neither
function breakpointsAt(width: string | null): Partial<BreakpointObserver> {
  const matches = (query: string | readonly string[]) => query === width;
  return {
    observe: (query) => of({ matches: matches(query), breakpoints: {} }),
    isMatched: matches,
  };
}
const phoneBreakpoints = breakpointsAt('(max-width: 767.98px)');
const tabletBreakpoints = breakpointsAt(null);
const desktopBreakpoints = breakpointsAt('(min-width: 1120px)');

// the number shown as the Filters badge: a leaf element of the button whose text is only digits
function badgeText(button: HTMLElement): string | undefined {
  return Array.from(button.querySelectorAll<HTMLElement>('*'))
    .filter((el) => el.childElementCount === 0)
    .map((el) => (el.textContent ?? '').trim())
    .find((text) => /^\d+$/.test(text));
}

function filtersButton(root: HTMLElement): HTMLButtonElement | undefined {
  return Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((button) =>
    (button.textContent ?? '').trim().startsWith('Filters'),
  );
}

describe.each([
  ['phone', phoneBreakpoints],
  ['tablet', tabletBreakpoints],
])('JournalToolbar on %s', (_width, breakpoints) => {
  let fakeStore: { activeFilterCount: WritableSignal<number> };

  beforeEach(() => {
    fakeStore = { activeFilterCount: signal(3) };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
        { provide: BreakpointObserver, useValue: breakpoints },
        { provide: JournalStore, useValue: fakeStore },
      ],
    });
  });

  it('shows only Search and Filters, and the Filters badge counts the active filters', async () => {
    const fixture = render(DEFAULT_QUERY);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('.toolbar-mobile #q')).not.toBeNull();
    expect(element.querySelector('label.field-label[for="q"]')).toBeNull();
    expect(element.querySelector('#f-method')).toBeNull();
    expect(element.querySelector('#f-roast')).toBeNull();
    expect(element.querySelector('#f-min')).toBeNull();
    expect(element.querySelector('#f-sort')).toBeNull();
    expect(badgeText(filtersButton(element)!)).toBe('3');

    fakeStore.activeFilterCount.set(4);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(badgeText(filtersButton(element)!)).toBe('4');
  });

  it('shows no Filters badge when no filter is active', async () => {
    fakeStore.activeFilterCount.set(0);
    const fixture = render(DEFAULT_QUERY);
    await fixture.whenStable();

    expect(filtersButton(fixture.nativeElement)).toBeDefined();
    expect(badgeText(filtersButton(fixture.nativeElement)!)).toBeUndefined();
  });

  it('renders the phone Search as the only #q, named Search brew names, with no caption', async () => {
    const fixture = render(DEFAULT_QUERY);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;

    const searches = element.querySelectorAll<HTMLInputElement>('#q');
    expect(searches).toHaveLength(1);
    const search = searches[0];
    expect(search.closest('.toolbar-mobile')).not.toBeNull();
    expect(search.tagName).toBe('INPUT');
    expect(search.getAttribute('type')).toBe('search');
    expect(search.getAttribute('placeholder')).toBe('Search brew names');
    expect(search.getAttribute('aria-label')).toBe('Search brew names');
    expect(element.querySelector('label.field-label[for="q"]')).toBeNull();
  });

  it('renders no desktop Search caption or second search field on phone', async () => {
    const fixture = render(DEFAULT_QUERY);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('label[for="q"]')).toBeNull();
    expect(element.querySelector('.toolbar:not(.toolbar-mobile)')).toBeNull();
    expect(element.querySelectorAll('input[type="search"]')).toHaveLength(1);
  });
});
