import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MatButtonToggleHarness } from '@angular/material/button-toggle/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MatSelectHarness } from '@angular/material/select/testing';
import { type Mock, vi } from 'vitest';
import { BREWLOG_FORM_FIELD_OPTIONS } from '../../core/form-field-options';
import { BrewMethod, BrewQuery, DEFAULT_QUERY } from '../../core/models';
import { MethodStore } from '../../methods/method.store';
import { JournalStore } from '../journal.store';
import { FiltersSheet } from './filters-sheet';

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
  method(2, 'Pour Over', true),
  method(1, 'Espresso', true),
  method(99, 'Other', true),
  method(7, 'chemex', false),
];

interface FakeJournalStore {
  query: WritableSignal<BrewQuery>;
  matchingCount: WritableSignal<number>;
  setFilter: Mock;
  setSort: Mock;
  clearFilters: Mock;
}

let store: FakeJournalStore;
let sheetRef: { dismiss: Mock };

beforeEach(() => {
  store = {
    query: signal<BrewQuery>(DEFAULT_QUERY),
    matchingCount: signal(0),
    setFilter: vi.fn(),
    setSort: vi.fn(),
    clearFilters: vi.fn(),
  };
  sheetRef = { dismiss: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
      { provide: JournalStore, useValue: store },
      { provide: MethodStore, useValue: { methods: signal(METHODS) } },
      { provide: MatBottomSheetRef, useValue: sheetRef },
    ],
  });
});

// one fixture per test: the sheet is created once, and later changes only set the fake signals
async function render(): Promise<ComponentFixture<FiltersSheet>> {
  const fixture = TestBed.createComponent(FiltersSheet);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

async function settle(fixture: ComponentFixture<FiltersSheet>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

function radios(root: HTMLElement): HTMLInputElement[] {
  return Array.from(root.querySelectorAll<HTMLInputElement>('app-bean-rating input[type="radio"]'));
}

function filledBeans(root: HTMLElement): number {
  return root.querySelectorAll('app-bean-rating label.on').length;
}

// the legend's .opt text, e.g. "Any rating" or "4+ beans"
function legend(root: HTMLElement): string | undefined {
  return root.querySelector('legend .opt')?.textContent?.trim();
}

function buttonWithText(root: HTMLElement, text: string): HTMLButtonElement | undefined {
  return Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
    (button) => (button.textContent ?? '').trim() === text,
  );
}

function press(radio: HTMLInputElement, key: string): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  radio.dispatchEvent(event);
  return event;
}

describe('FiltersSheet', () => {
  it('puts the grab handle first, above the head, hidden from screen readers', async () => {
    const fixture = await render();
    const root: HTMLElement = fixture.nativeElement;
    const handle = root.firstElementChild as HTMLElement;

    expect(handle.tagName).toBe('SPAN');
    expect(handle.classList.contains('sheet-handle')).toBe(true);
    expect(handle.getAttribute('aria-hidden')).toBe('true');
    expect(handle.textContent).toBe('');
    expect(handle.nextElementSibling?.classList.contains('sheet-head')).toBe(true);
    expect(handle.nextElementSibling?.querySelector('h2')?.textContent?.trim()).toBe(
      'Filter & sort',
    );
    expect(root.querySelectorAll('.sheet-handle')).toHaveLength(1);
  });

  it('reads Show 3 brews for 3 matches and Show 1 brew for 1', async () => {
    store.matchingCount.set(3);
    const fixture = await render();
    expect(buttonWithText(fixture.nativeElement, 'Show 3 brews')).toBeDefined();

    store.matchingCount.set(1);
    await settle(fixture);
    expect(buttonWithText(fixture.nativeElement, 'Show 1 brew')).toBeDefined();
  });

  it('sets the roast to Light when Light is tapped', async () => {
    const fixture = await render();
    const loader: HarnessLoader = TestbedHarnessEnvironment.loader(fixture);
    await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Light' }))).check();

    expect(store.setFilter).toHaveBeenCalledWith({ roast: 'LIGHT' });
  });

  it('fills 1 bean and reads Any rating with no minimum rating', async () => {
    const fixture = await render();

    expect(filledBeans(fixture.nativeElement)).toBe(1);
    expect(legend(fixture.nativeElement)).toBe('Any rating');
  });

  it('sets the minimum rating to 4 when bean 4 is tapped, then fills 4 beans and reads 4+ beans', async () => {
    const fixture = await render();
    radios(fixture.nativeElement)[3].click();

    expect(store.setFilter).toHaveBeenCalledWith({ minRating: 4 });

    store.query.set({ ...DEFAULT_QUERY, minRating: 4 });
    await settle(fixture);
    expect(filledBeans(fixture.nativeElement)).toBe(4);
    expect(legend(fixture.nativeElement)).toBe('4+ beans');
  });

  it('sets the minimum rating to 5 when bean 5 is tapped, and reads 5 beans only', async () => {
    const fixture = await render();
    radios(fixture.nativeElement)[4].click();

    expect(store.setFilter).toHaveBeenCalledWith({ minRating: 5 });

    store.query.set({ ...DEFAULT_QUERY, minRating: 5 });
    await settle(fixture);
    expect(legend(fixture.nativeElement)).toBe('5 beans only');
  });

  it('removes the minimum rating when bean 1 is tapped, then fills 1 bean and reads Any rating', async () => {
    store.query.set({ ...DEFAULT_QUERY, minRating: 4 });
    const fixture = await render();
    radios(fixture.nativeElement)[0].click();

    expect(store.setFilter).toHaveBeenCalledWith({ minRating: null });

    store.query.set({ ...DEFAULT_QUERY, minRating: null });
    await settle(fixture);
    expect(filledBeans(fixture.nativeElement)).toBe(1);
    expect(legend(fixture.nativeElement)).toBe('Any rating');
  });

  it('names the five beans Any rating and At least 2 to 5 beans, and the picker Minimum rating', async () => {
    const fixture = await render();
    const root: HTMLElement = fixture.nativeElement;

    expect(radios(root).map((radio) => radio.getAttribute('aria-label'))).toEqual([
      'Any rating',
      'At least 2 beans',
      'At least 3 beans',
      'At least 4 beans',
      'At least 5 beans',
    ]);
    expect(
      root.querySelector('app-bean-rating [role="radiogroup"]')?.getAttribute('aria-label'),
    ).toBe('Minimum rating');
  });

  it('clears all filters with the outlined Clear all button', async () => {
    const fixture = await render();
    const clear = fixture.nativeElement.querySelector(
      'button.btn-secondary.mat-mdc-outlined-button',
    ) as HTMLButtonElement;

    expect(clear.textContent.trim()).toBe('Clear all');
    clear.click();

    expect(store.clearFilters).toHaveBeenCalledTimes(1);
  });

  it('closes with × and with the primary button, and never changes a filter by closing', async () => {
    store.matchingCount.set(3);
    const fixture = await render();
    const root: HTMLElement = fixture.nativeElement;

    (root.querySelector('[aria-label="Close filters"]') as HTMLButtonElement).click();
    expect(sheetRef.dismiss).toHaveBeenCalledTimes(1);

    buttonWithText(root, 'Show 3 brews')!.click();
    expect(sheetRef.dismiss).toHaveBeenCalledTimes(2);
    expect(store.setFilter).not.toHaveBeenCalled();
    expect(store.setSort).not.toHaveBeenCalled();
  });

  it('makes bean 1 the only Tab stop without a rating, and bean 4 the only one at 4', async () => {
    const fixture = await render();
    expect(radios(fixture.nativeElement).map((radio) => radio.tabIndex)).toEqual([
      0, -1, -1, -1, -1,
    ]);

    store.query.set({ ...DEFAULT_QUERY, minRating: 4 });
    await settle(fixture);
    expect(radios(fixture.nativeElement).map((radio) => radio.tabIndex)).toEqual([
      -1, -1, -1, 0, -1,
    ]);
  });

  it('checks bean 2 with ArrowRight from bean 1 when no rating is set, and reads 2+ beans', async () => {
    const fixture = await render();
    const bean1 = radios(fixture.nativeElement)[0];
    bean1.focus();
    press(bean1, 'ArrowRight');

    expect(store.setFilter).toHaveBeenCalledWith({ minRating: 2 });

    store.query.set({ ...DEFAULT_QUERY, minRating: 2 });
    await settle(fixture);
    expect(legend(fixture.nativeElement)).toBe('2+ beans');
  });

  it('never sends a minimum rating of 1 when bean 1 is tapped with no rating set', async () => {
    const fixture = await render();
    radios(fixture.nativeElement)[0].click();

    expect(store.setFilter).not.toHaveBeenCalledWith(expect.objectContaining({ minRating: 1 }));
  });

  it('keeps no rating and reads Any rating when ArrowLeft and then ArrowDown are pressed on bean 1', async () => {
    const fixture = await render();
    const bean1 = radios(fixture.nativeElement)[0];
    bean1.focus();
    press(bean1, 'ArrowLeft');
    press(bean1, 'ArrowDown');
    await settle(fixture);

    expect(store.setFilter).not.toHaveBeenCalled();
    expect(legend(fixture.nativeElement)).toBe('Any rating');
  });

  it('keeps 5 beans only and sends nothing when ArrowRight and then ArrowUp are pressed on bean 5', async () => {
    store.query.set({ ...DEFAULT_QUERY, minRating: 5 });
    const fixture = await render();
    const bean5 = radios(fixture.nativeElement)[4];
    bean5.focus();
    press(bean5, 'ArrowRight');
    press(bean5, 'ArrowUp');
    await settle(fixture);

    expect(store.setFilter).not.toHaveBeenCalled();
    expect(legend(fixture.nativeElement)).toBe('5 beans only');
  });
});

describe('FiltersSheet filter options', () => {
  it('lists the four sort orders in order, and Highest rated sets HIGHEST', async () => {
    const fixture = await render();
    const loader: HarnessLoader = TestbedHarnessEnvironment.loader(fixture);
    const select = await loader.getHarness(MatSelectHarness.with({ selector: '#s-sort' }));
    await select.open();
    const texts = await Promise.all((await select.getOptions()).map((option) => option.getText()));
    expect(texts).toEqual(['Newest first', 'Oldest first', 'Highest rated', 'Lowest rated']);

    await (await select.getOptions({ text: 'Highest rated' }))[0].click();
    expect(store.setSort).toHaveBeenCalledWith('HIGHEST');
  });

  it('lists the roast toggles All, Light, Medium and Dark, with a swatch on the last three', async () => {
    const fixture = await render();
    const root: HTMLElement = fixture.nativeElement;
    const toggles = Array.from(root.querySelectorAll<HTMLElement>('mat-button-toggle'));
    expect(toggles.map((toggle) => toggle.textContent?.trim())).toEqual([
      'All',
      'Light',
      'Medium',
      'Dark',
    ]);
    expect(toggles[1].querySelector('.swatch-light')).not.toBeNull();
    expect(toggles[2].querySelector('.swatch-medium')).not.toBeNull();
    expect(toggles[3].querySelector('.swatch-dark')).not.toBeNull();
  });

  it('sends null for All methods and for All roasts, and the method id for Espresso', async () => {
    store.query.set({ ...DEFAULT_QUERY, methodId: 7, roast: 'DARK' });
    const fixture = await render();
    const loader: HarnessLoader = TestbedHarnessEnvironment.loader(fixture);
    const select = await loader.getHarness(MatSelectHarness.with({ selector: '#s-method' }));

    await select.open();
    await (await select.getOptions({ text: 'All methods' }))[0].click();
    expect(store.setFilter).toHaveBeenLastCalledWith({ methodId: null });

    await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'All' }))).check();
    expect(store.setFilter).toHaveBeenLastCalledWith({ roast: null });

    await select.open();
    await (await select.getOptions({ text: 'Espresso' }))[0].click();
    expect(store.setFilter).toHaveBeenLastCalledWith({ methodId: 1 });
  });
});
