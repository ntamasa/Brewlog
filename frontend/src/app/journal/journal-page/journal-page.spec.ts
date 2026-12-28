import { BreakpointObserver } from '@angular/cdk/layout';
import { HarnessLoader, TestKey } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideAppInitializer } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatDatepicker } from '@angular/material/datepicker';
import { MatButtonToggleHarness } from '@angular/material/button-toggle/testing';
import { MATERIAL_ANIMATIONS, MAT_DATE_LOCALE } from '@angular/material/core';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatMenuHarness } from '@angular/material/menu/testing';
import { provideDateFnsAdapter } from '@angular/material-date-fns-adapter';
import { MatSelectHarness } from '@angular/material/select/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { enGB } from 'date-fns/locale';
import { BehaviorSubject, map, of } from 'rxjs';
import { type Mock, vi } from 'vitest';
import { routes } from '../../app.routes';
import { MethodStore } from '../../methods/method.store';
import { BREWLOG_DATE_FORMATS } from '../../core/date-formats';
import { BREWLOG_FORM_FIELD_OPTIONS } from '../../core/form-field-options';
import { registerIcons } from '../../core/icons';
import { Brew, BrewMethod, BrewPage, DEFAULT_QUERY, MethodBrew } from '../../core/models';
import { Toaster } from '../../core/toast';
import { JournalStore } from '../journal.store';
import { JournalPage } from './journal-page';

const SAVED: Brew = {
  id: 7,
  name: 'Kenyan Morning',
  beanName: 'AA Kiambu',
  origin: 'Kenya',
  method: { id: 2, name: 'Pour Over', iconKey: 'pour-over' },
  roast: 'LIGHT',
  rating: 5,
  brewDate: '2026-11-01',
  notes: null,
};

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
  {
    id: 99,
    name: 'Other',
    iconKey: 'cup',
    predefined: true,
    protected: true,
    position: 99,
    brewCount: 0,
  },
];

function empty(): BrewPage {
  return { items: [], page: 1, totalPages: 0, matchingCount: 0, totalCount: 0 };
}

function threeBrews(): BrewPage {
  return {
    items: [brewAt(1), brewAt(2), brewAt(3)],
    page: 1,
    totalPages: 1,
    matchingCount: 3,
    totalCount: 3,
  };
}

async function expectFormClosed(page: HTMLElement): Promise<void> {
  await vi.waitFor(() => {
    expect(page.querySelector('mat-sidenav')!.classList.contains('mat-drawer-opened')).toBe(false);
    expect(page.querySelector('app-brew-form')).toBeNull();
  });
}

function showFab(page: HTMLElement): HTMLButtonElement {
  const fab = page.querySelector<HTMLButtonElement>('button[aria-label="Add brew"]');
  if (!fab) {
    throw new Error('no FAB "Add brew"');
  }
  expect(getComputedStyle(fab).display).toBe('none');
  fab.style.setProperty('display', 'inline-flex', 'important');
  return fab;
}

async function field(loader: HarnessLoader, selector: string): Promise<MatInputHarness> {
  return loader.getHarness(MatInputHarness.with({ selector }));
}

async function fillValid(loader: HarnessLoader, page: HTMLElement): Promise<void> {
  await (await field(loader, '#name')).setValue('Kenyan Morning');
  await (await field(loader, '#bean')).setValue('AA Kiambu');
  await (await field(loader, '#origin')).setValue('Kenya');
  await (
    await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
  ).clickOptions({ text: 'Pour Over' });
  await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Light' }))).check();
  page.querySelectorAll<HTMLInputElement>('.rating-input input[type="radio"]')[4].click();
}

function brewAt(n: number): Brew {
  return {
    id: n,
    name: `Brew ${n}`,
    beanName: 'AA Kiambu',
    origin: 'Kenya',
    method: { id: 2, name: 'Pour Over', iconKey: 'pour-over' },
    roast: 'MEDIUM',
    rating: 3,
    brewDate: '2026-10-28',
    notes: null,
  };
}

function page(first: number, count: number, pageNumber: number): BrewPage {
  return {
    items: Array.from({ length: count }, (_, i) => brewAt(first + i)),
    page: pageNumber,
    totalPages: 4,
    matchingCount: 41,
    totalCount: 41,
  };
}

function cardNames(element: HTMLElement): string[] {
  return Array.from(element.querySelectorAll('app-brew-card h3')).map((h) => h.textContent.trim());
}

function must(element: HTMLElement, selector: string): HTMLElement {
  const found = element.querySelector<HTMLElement>(selector);
  if (!found) {
    throw new Error(`no element "${selector}"`);
  }
  return found;
}

// a key press Esc on `target` itself, cancelable so that preventDefault() shows
function escapeOn(target: HTMLElement): void {
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
  );
}

// Esc with focus on <body>: the focused element is blurred first, then Esc goes to the body
function escapeOnBody(): void {
  (document.activeElement as HTMLElement).blur();
  escapeOn(document.body);
}

// an Esc key press on `target`, with keyCode 27 too: Material reads keyCode, which the KeyboardEvent
// constructor doesn't set from key, so escapeOn() and escapeOnBody() don't close a Material overlay
function pressEscapeOn(target: HTMLElement): void {
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  Object.defineProperty(event, 'keyCode', { value: 27 });
  target.dispatchEvent(event);
}

// closes the open overlay the way the tests name: Esc on the focused control, Esc with focus
// on <body>, or a click on the backdrop
function closeBy(way: 'escape' | 'body' | 'backdrop'): void {
  if (way === 'backdrop') {
    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
  } else if (way === 'body') {
    (document.activeElement as HTMLElement).blur();
    pressEscapeOn(document.body);
  } else {
    pressEscapeOn(document.activeElement as HTMLElement);
  }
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

// Opening the journal asks for the methods first: the list is requested only once they answer.
async function answerMethods(
  http: HttpTestingController,
  harness: RouterTestingHarness,
): Promise<void> {
  http.expectOne('/api/methods').flush(METHODS);
  TestBed.flushEffects();
  await harness.fixture.whenStable();
}

// jsdom has neither, and paging calls both (R8). Returns the scrollIntoView mock
function stubPagingScroll(reducedMotion: () => boolean = () => false): Mock {
  const scrollIntoView = vi.fn();
  Element.prototype.scrollIntoView = scrollIntoView;
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reducedMotion() && query === '(prefers-reduced-motion: reduce)',
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  return scrollIntoView;
}

function unstubPagingScroll(): void {
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  vi.unstubAllGlobals();
}

describe('JournalPage', () => {
  let http: HttpTestingController;
  let toaster: { show: Mock };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAppInitializer(registerIcons),
        provideDateFnsAdapter(BREWLOG_DATE_FORMATS),
        { provide: MAT_DATE_LOCALE, useValue: enGB },
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: Toaster, useValue: { show: vi.fn() } },
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
        { provide: BreakpointObserver, useValue: desktopBreakpoints },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    toaster = TestBed.inject(Toaster) as unknown as { show: Mock };
  });

  it('shows the count, twelve cards in order, the footer and the page numbers for page 1', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;

    expect(element.textContent).toContain('41 brews');
    expect(cardNames(element)).toEqual(Array.from({ length: 12 }, (_, i) => `Brew ${i + 1}`));
    expect(element.textContent).toContain('Showing 1–12 of 41');
    for (const label of ['1', '2', '3', '4']) {
      expect(buttonWithText(element, label)).toBeTruthy();
    }
    expect(buttonWithText(element, '‹').disabled).toBe(true);
  });

  it('loads the clicked page and shows the last five brews with their footer', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
    await harness.fixture.whenStable();

    buttonWithText(harness.fixture.nativeElement, '4').click();
    http.expectOne('/api/brews?sort=NEWEST&page=4').flush(page(37, 5, 4));
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/journal?page=4');
    expect(harness.fixture.nativeElement.textContent).toContain('Showing 37–41 of 41');
  });

  it('requests the page given in the URL on open', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal?page=2', JournalPage);
    await answerMethods(http, harness);

    http.expectOne('/api/brews?sort=NEWEST&page=2');
  });

  it('shows the count, the footer and the truncated page numbers for page 10 of 20', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal?page=10', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=10').flush({
      ...page(109, 12, 10),
      totalPages: 20,
      matchingCount: 240,
      totalCount: 240,
    });
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;
    const nav = must(element, 'nav.pagination');

    expect(element.textContent).toContain('240 brews');
    expect(element.textContent).toContain('Showing 109–120 of 240');
    expect(
      Array.from<HTMLElement>(nav.querySelectorAll('button, .page-gap')).map((e) =>
        e.textContent.trim(),
      ),
    ).toEqual(['‹', '1', '…', '9', '10', '11', '…', '20', '›']);
  });

  it('sends the search 250 ms after it is set, from page 1, and writes it to the URL', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
    await harness.fixture.whenStable();

    vi.useFakeTimers();
    try {
      TestBed.inject(JournalStore).setSearch('  kenya ');
      vi.advanceTimersByTime(250);

      http.expectOne('/api/brews?q=kenya&sort=NEWEST&page=1').flush(page(1, 12, 1));
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/journal?q=kenya');
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows six skeleton cards in a busy grid, with a skeleton count and no footer, while the first page loads', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;

    const grid = must(element, 'section.brew-grid');
    expect(grid.getAttribute('aria-busy')).toBe('true');
    expect(grid.getAttribute('aria-label')).toBe('Loading brews');
    const cards = element.querySelectorAll('.skel-card');
    expect(cards).toHaveLength(6);
    for (const card of Array.from(cards)) {
      expect(card.getAttribute('aria-hidden')).toBe('true');
      expect(card.querySelectorAll('.skeleton')).toHaveLength(8);
    }
    expect(element.querySelectorAll('app-brew-card')).toHaveLength(0);
    const count = must(element, 'p.count');
    expect(count.querySelectorAll('.skeleton')).toHaveLength(1);
    expect(count.textContent.trim()).toBe('');
    expect(element.querySelector('.list-foot')).toBeNull();
    expect(element.querySelector('app-pagination')).toBeNull();
    expect(element.textContent).not.toContain('Showing');
  });

  it('shows the load error panel with its message when the request fails with status 0', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').error(new ProgressEvent('error'));
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;

    const alert = must(element, '[role="alert"]');
    expect(alert.textContent).toContain('We couldn’t load your brews');
    expect(alert.textContent).toContain(
      'The Brewlog server didn’t respond. Check that the backend is running, then try again. Your entries are safe.',
    );
    const count = must(element, 'p.count');
    expect(count.textContent.trim()).toBe('');
    expect(count.querySelector('.skeleton')).toBeNull();
    expect(element.querySelector('.skel-card')).toBeNull();
    expect(element.querySelector('.brew-grid')).toBeNull();
    expect(element.querySelector('.list-foot')).toBeNull();
  });

  it('reloads the list when Try again is clicked, then shows the first page', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http
      .expectOne('/api/brews?sort=NEWEST&page=1')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;

    buttonWithText(element, 'Try again').click();
    await harness.fixture.whenStable();
    const retry = http.expectOne('/api/brews?sort=NEWEST&page=1');
    expect(element.querySelectorAll('.skel-card')).toHaveLength(6);
    expect(element.querySelector('[role="alert"]')).toBeNull();

    retry.flush(page(1, 12, 1));
    await harness.fixture.whenStable();

    expect(element.querySelectorAll('app-brew-card')).toHaveLength(12);
    expect(element.textContent).toContain('41 brews');
    expect(element.textContent).toContain('Showing 1–12 of 41');
    expect(element.querySelector('.skel-card')).toBeNull();
    expect(element.querySelector('[aria-busy]')).toBeNull();
  });

  it('shows skeleton cards and no footer while a clicked page loads', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;

    buttonWithText(element, '4').click();
    await harness.fixture.whenStable();
    http.expectOne('/api/brews?sort=NEWEST&page=4');

    expect(element.querySelectorAll('.skel-card')).toHaveLength(6);
    expect(element.querySelectorAll('app-brew-card')).toHaveLength(0);
    expect(element.querySelector('.list-foot')).toBeNull();
    const count = must(element, 'p.count');
    expect(count.querySelectorAll('.skeleton')).toHaveLength(1);
    expect(count.textContent.trim()).toBe('');
  });

  it('shows the error panel with no cards and no footer when the first request answers 500', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http
      .expectOne('/api/brews?sort=NEWEST&page=1')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;

    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    expect(element.querySelectorAll('app-brew-card')).toHaveLength(0);
    expect(element.querySelector('.list-foot')).toBeNull();
    expect(must(element, 'p.count').textContent.trim()).toBe('');
  });

  it('shows the error panel again and no skeleton cards when Try again is answered 500 again', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http
      .expectOne('/api/brews?sort=NEWEST&page=1')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;

    buttonWithText(element, 'Try again').click();
    await harness.fixture.whenStable();
    http
      .expectOne('/api/brews?sort=NEWEST&page=1')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await harness.fixture.whenStable();

    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    expect(element.querySelector('.skel-card')).toBeNull();
    expect(must(element, 'p.count').textContent.trim()).toBe('');
  });

  it('shows "No brews yet", the empty panel and its button when the journal has no brews', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(empty());
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;

    expect(must(element, 'p.count').textContent).toContain('No brews yet');
    expect(element.textContent).toContain('Your journal is waiting');
    expect(buttonWithText(element, 'Log your first brew')).toBeTruthy();
    expect(element.querySelector('app-brew-card')).toBeNull();
    expect(element.querySelector('.list-foot')).toBeNull();
    expect(element.querySelector('app-pagination')).toBeNull();
  });

  it('opens the brew form from "Log your first brew" and loads the methods', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(empty());
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;

    buttonWithText(element, 'Log your first brew').click();
    await harness.fixture.whenStable();

    expect(http.match('/api/methods')).toHaveLength(0);
    expect(element.querySelector('app-brew-form h2')!.textContent).toContain('Log a brew');
  });

  it('saves a brew from the form: closes it, shows the toast, highlights the card and reloads the page', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal?page=2', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=2').flush({
      items: [brewAt(13), brewAt(14)],
      page: 2,
      totalPages: 2,
      matchingCount: 14,
      totalCount: 14,
    });
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(harness.fixture);

    buttonWithText(element, 'Add brew').click();
    await harness.fixture.whenStable();
    await harness.fixture.whenStable();
    await fillValid(loader, element);
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Add to journal' }))).click();
    http.expectOne('/api/brews').flush(SAVED, { status: 201, statusText: 'Created' });
    await harness.fixture.whenStable();

    await expectFormClosed(element);
    expect(toaster.show).toHaveBeenCalledTimes(1);
    expect(toaster.show).toHaveBeenCalledWith('“Kenyan Morning” saved to your journal');
    http.expectOne('/api/brews?sort=NEWEST&page=2').flush({
      items: [SAVED, brewAt(8)],
      page: 2,
      totalPages: 2,
      matchingCount: 14,
      totalCount: 14,
    });
    await harness.fixture.whenStable();

    await vi.waitFor(() => {
      const highlighted = element.querySelectorAll('.brew-card-highlight');
      expect(highlighted).toHaveLength(1);
      expect(highlighted[0].querySelector('h3')!.textContent.trim()).toBe('Kenyan Morning');
    });
  });

  it('closes only the method listbox on Esc: the drawer stays open and the typed values are kept', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(threeBrews());
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(harness.fixture);

    buttonWithText(element, 'Add brew').click();
    await harness.fixture.whenStable();
    await harness.fixture.whenStable();
    await (await field(loader, '#name')).setValue('Kenyan Morning');
    const select = await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }));
    await select.open();

    await (await select.host()).sendKeys(TestKey.ESCAPE);

    expect(await select.isOpen()).toBe(false);
    expect(element.querySelector('mat-sidenav')!.classList.contains('mat-drawer-opened')).toBe(
      true,
    );
    expect(element.querySelector('app-brew-form')).not.toBeNull();
    expect(await (await field(loader, '#name')).getValue()).toBe('Kenyan Morning');
    expect(await select.isEmpty()).toBe(true);
    http.expectNone((req) => req.url.startsWith('/api/'));
  });

  it('keeps the chosen method when Esc closes the listbox after an arrow key moved the active option', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(threeBrews());
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(harness.fixture);

    buttonWithText(element, 'Add brew').click();
    await harness.fixture.whenStable();
    await harness.fixture.whenStable();
    const select = await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }));
    await select.clickOptions({ text: 'Pour Over' });
    await select.open();
    await (await select.host()).sendKeys(TestKey.DOWN_ARROW);

    await (await select.host()).sendKeys(TestKey.ESCAPE);

    expect(await select.isOpen()).toBe(false);
    expect(element.querySelector('mat-sidenav')!.classList.contains('mat-drawer-opened')).toBe(
      true,
    );
    expect(await select.getValueText()).toBe('Pour Over');
  });

  it('closes the form on Esc when the method select is focused and its listbox is closed', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(threeBrews());
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(harness.fixture);

    buttonWithText(element, 'Add brew').click();
    await harness.fixture.whenStable();
    await harness.fixture.whenStable();
    const select = await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }));
    await select.focus();

    await (await select.host()).sendKeys(TestKey.ESCAPE);

    await expectFormClosed(element);
  });

  it('returns focus to "+ Add brew" when the form is cancelled, and focuses Brew name when it opens', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(threeBrews());
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(harness.fixture);
    const trigger = buttonWithText(element, 'Add brew');

    trigger.focus();
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Add brew' }))).click();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(element.querySelector('input[formcontrolname="name"]')),
    );

    await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
    await expectFormClosed(element);
  });

  it('opens the form from the FAB and returns focus to the FAB when it is closed without saving', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(threeBrews());
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(harness.fixture);
    const fab = showFab(element);

    fab.focus();
    await (
      await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Add brew"]' }))
    ).click();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(element.querySelector('input[formcontrolname="name"]')),
    );

    await (
      await loader.getHarness(
        MatButtonHarness.with({ selector: '[aria-label="Close without saving"]' }),
      )
    ).click();
    await vi.waitFor(() => expect(document.activeElement).toBe(fab));
    await expectFormClosed(element);
  });

  it('returns focus to "+ Log your first brew" when the form is cancelled from the empty state', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(empty());
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(harness.fixture);
    const trigger = buttonWithText(element, 'Log your first brew');

    trigger.focus();
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Log your first brew' }))).click();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(element.querySelector('input[formcontrolname="name"]')),
    );

    await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
    await expectFormClosed(element);
  });

  it('does not show the empty state when the brews request fails', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http
      .expectOne('/api/brews?sort=NEWEST&page=1')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;

    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    expect(element.textContent).not.toContain('Your journal is waiting');
    expect(element.textContent).not.toContain('No brews yet');
  });

  it('keeps focus on the FAB when the form opened from it is cancelled, and opens exactly one focus target', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(threeBrews());
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(harness.fixture);
    const fab = showFab(element);

    fab.focus();
    await (
      await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Add brew"]' }))
    ).click();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(element.querySelector('input[formcontrolname="name"]')),
    );
    const sidenav = element.querySelector('mat-sidenav')!;
    expect(sidenav.querySelectorAll('[cdkFocusInitial]')).toHaveLength(1);
    expect(sidenav.querySelector('[cdkFocusInitial]')).toBe(
      element.querySelector('input[formcontrolname="name"]'),
    );

    await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
    await expectFormClosed(element);
    await vi.waitFor(() => expect(document.activeElement).toBe(fab));
    expect(document.activeElement).not.toBe(buttonWithText(element, 'Add brew'));
    expect(document.activeElement).not.toBe(document.body);
  });

  describe('unsaved changes', () => {
    async function openFormWithOriginChanged(): Promise<{
      element: HTMLElement;
      loader: HarnessLoader;
      trigger: HTMLButtonElement;
      harness: RouterTestingHarness;
    }> {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/journal', JournalPage);
      await answerMethods(http, harness);
      http.expectOne('/api/brews?sort=NEWEST&page=1').flush(threeBrews());
      await harness.fixture.whenStable();
      const element: HTMLElement = harness.fixture.nativeElement;
      const loader = TestbedHarnessEnvironment.loader(harness.fixture);
      const trigger = buttonWithText(element, 'Add brew');

      trigger.focus();
      await (await loader.getHarness(MatButtonHarness.with({ text: 'Add brew' }))).click();
      await vi.waitFor(() =>
        expect(document.activeElement).toBe(element.querySelector('input[formcontrolname="name"]')),
      );
      await (await field(loader, '#origin')).setValue('Kenya');
      return { element, loader, trigger, harness };
    }

    function isOpen(element: HTMLElement): boolean {
      return element.querySelector('mat-sidenav')!.classList.contains('mat-drawer-opened');
    }

    function discardText(element: HTMLElement): HTMLElement | null {
      return element.querySelector('app-brew-form footer.foot .discard-text');
    }

    function backdropClick(element: HTMLElement): void {
      (element.querySelector('.mat-drawer-backdrop') as HTMLElement).click();
    }

    it('a backdrop click with Origin changed keeps the form open and asks Discard changes? with focus on it', async () => {
      const { element } = await openFormWithOriginChanged();

      backdropClick(element);

      await vi.waitFor(() => {
        expect(isOpen(element)).toBe(true);
        expect(discardText(element)?.textContent?.trim()).toBe('Discard changes?');
        expect(document.activeElement).toBe(discardText(element));
      });
    });

    it('after a backdrop click from a blurred page, Keep editing focuses the form Cancel', async () => {
      const { element, loader } = await openFormWithOriginChanged();
      (document.activeElement as HTMLElement).blur();

      backdropClick(element);
      await vi.waitFor(() => expect(discardText(element)).not.toBeNull());
      await (await loader.getHarness(MatButtonHarness.with({ text: 'Keep editing' }))).click();

      await vi.waitFor(() =>
        expect(document.activeElement).toBe(
          element.querySelector('app-brew-form footer.foot button.btn-secondary'),
        ),
      );
    });

    it('Esc in Origin, then Discard closes the form and returns focus to "+ Add brew"', async () => {
      const { element, loader, trigger } = await openFormWithOriginChanged();

      await (await (await field(loader, '#origin')).host()).sendKeys(TestKey.ESCAPE);
      await (await loader.getHarness(MatButtonHarness.with({ text: 'Discard' }))).click();

      await expectFormClosed(element);
      await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
    });

    it('Esc in Origin, then Keep editing keeps the form open and focuses Origin, not "+ Add brew"', async () => {
      const { element, loader } = await openFormWithOriginChanged();

      await (await (await field(loader, '#origin')).host()).sendKeys(TestKey.ESCAPE);
      await (await loader.getHarness(MatButtonHarness.with({ text: 'Keep editing' }))).click();

      await vi.waitFor(() => {
        expect(isOpen(element)).toBe(true);
        expect(document.activeElement).toBe(element.querySelector('#origin'));
      });
    });

    it('while the POST is unflushed, a backdrop click and Esc keep the form open with no prompt, and the 201 closes it with the saved toast', async () => {
      const { element, loader, harness } = await openFormWithOriginChanged();
      await fillValid(loader, element);
      await (await loader.getHarness(MatButtonHarness.with({ text: 'Add to journal' }))).click();
      const request = http.expectOne('/api/brews');

      backdropClick(element);
      element
        .querySelector('app-brew-form')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await harness.fixture.whenStable();
      expect(isOpen(element)).toBe(true);
      expect(discardText(element)).toBeNull();

      request.flush(SAVED, { status: 201, statusText: 'Created' });
      await harness.fixture.whenStable();
      http.expectOne('/api/brews?sort=NEWEST&page=1').flush(threeBrews());
      await harness.fixture.whenStable();
      await vi.waitFor(() => expect(isOpen(element)).toBe(false));
      expect(toaster.show).toHaveBeenCalledWith('“Kenyan Morning” saved to your journal');
    });

    it('after the POST answers 503, a backdrop click asks Discard changes? and the form stays open', async () => {
      const { element, loader, harness } = await openFormWithOriginChanged();
      await fillValid(loader, element);
      await (await loader.getHarness(MatButtonHarness.with({ text: 'Add to journal' }))).click();
      http.expectOne('/api/brews').flush({}, { status: 503, statusText: 'Service Unavailable' });
      await harness.fixture.whenStable();

      backdropClick(element);
      await vi.waitFor(() =>
        expect(discardText(element)?.textContent?.trim()).toBe('Discard changes?'),
      );
      expect(isOpen(element)).toBe(true);
    });
  });

  describe('search, chip and count', () => {
    function listOf(count: number): Brew[] {
      return Array.from({ length: count }, (_, i) => brewAt(i + 1));
    }

    function answer(items: Brew[], totalPages: number, matchingCount: number): BrewPage {
      return { items, page: 1, totalPages, matchingCount, totalCount: 41 };
    }

    function hasButton(element: HTMLElement, text: string): boolean {
      return Array.from(element.querySelectorAll('button')).some(
        (b) => b.textContent.trim() === text,
      );
    }

    async function openJournal(): Promise<RouterTestingHarness> {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/journal', JournalPage);
      await answerMethods(http, harness);
      http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
      await harness.fixture.whenStable();
      return harness;
    }

    async function typeSearch(harness: RouterTestingHarness, text: string): Promise<void> {
      const loader = TestbedHarnessEnvironment.loader(harness.fixture);
      await (await loader.getHarness(MatInputHarness.with({ selector: '#q' }))).setValue(text);
      vi.advanceTimersByTime(250);
    }

    it('sends the search 250 ms after it is typed, then shows the matches, the count, the chip, the footer and the URL', async () => {
      const harness = await openJournal();
      const element: HTMLElement = harness.fixture.nativeElement;

      vi.useFakeTimers();
      try {
        await typeSearch(harness, '  kenya ');
        http.expectOne('/api/brews?q=kenya&sort=NEWEST&page=1').flush(answer(listOf(2), 1, 2));
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        expect(element.querySelectorAll('app-brew-card')).toHaveLength(2);
        expect(must(element, '.count').textContent).toContain('2 of 41 brews');
        expect(must(element, '.chip').textContent).toContain('“kenya”');
        expect(element.textContent).toContain('Showing 1–2 of 2');
        expect(TestBed.inject(Router).url).toBe('/journal?q=kenya');
      } finally {
        vi.useRealTimers();
      }
    });

    it('clears the search from its chip: the full list, an empty Search field, no chip and the plain URL', async () => {
      const harness = await openJournal();
      const element: HTMLElement = harness.fixture.nativeElement;

      vi.useFakeTimers();
      try {
        await typeSearch(harness, '  kenya ');
        http.expectOne('/api/brews?q=kenya&sort=NEWEST&page=1').flush(answer(listOf(2), 1, 2));
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        must(element, 'button[aria-label="Clear search"]').click();
        http.expectOne('/api/brews?sort=NEWEST&page=1').flush(answer(listOf(12), 4, 41));
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        expect(must(element, '.count').textContent).toContain('41 brews');
        expect(element.querySelectorAll('app-brew-card')).toHaveLength(12);
        expect(element.querySelector<HTMLInputElement>('#q')!.value).toBe('');
        expect(element.querySelector('.chip')).toBeNull();
        expect(hasButton(element, 'Clear all')).toBe(false);
        expect(TestBed.inject(Router).url).toBe('/journal');
      } finally {
        vi.useRealTimers();
      }
    });

    it('sends no search for spaces only: the list is unfiltered, with the total count and no chip', async () => {
      const harness = await openJournal();
      const element: HTMLElement = harness.fixture.nativeElement;

      vi.useFakeTimers();
      try {
        await typeSearch(harness, '   ');
        http.expectOne('/api/brews?sort=NEWEST&page=1').flush(answer(listOf(12), 4, 41));
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        expect(must(element, '.count').textContent).toContain('41 brews');
        expect(element.querySelector('.chip')).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    it('hides the toolbar and the chips in the empty journal', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/journal', JournalPage);
      await answerMethods(http, harness);
      http.expectOne('/api/brews?sort=NEWEST&page=1').flush(empty());
      await harness.fixture.whenStable();
      const element: HTMLElement = harness.fixture.nativeElement;

      expect(element.textContent).toContain('Your journal is waiting');
      expect(element.querySelector('.toolbar')).toBeNull();
      expect(element.querySelector('#q')).toBeNull();
      expect(element.querySelector('.chip')).toBeNull();
    });

    it('shows the toolbar with Search above the skeleton cards while loading, and still after a failed first load', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/journal', JournalPage);
      await answerMethods(http, harness);
      await harness.fixture.whenStable();
      const element: HTMLElement = harness.fixture.nativeElement;

      expect(must(element, 'section.brew-grid').getAttribute('aria-busy')).toBe('true');
      expect(element.querySelector('.toolbar #q')).not.toBeNull();

      http
        .expectOne('/api/brews?sort=NEWEST&page=1')
        .flush('', { status: 500, statusText: 'Server Error' });
      await harness.fixture.whenStable();

      expect(element.textContent).toContain('We couldn’t load your brews');
      expect(element.querySelector('.toolbar #q')).not.toBeNull();
    });

    it('counts the matches of the search against all brews', async () => {
      const harness = await openJournal();
      const element: HTMLElement = harness.fixture.nativeElement;

      vi.useFakeTimers();
      try {
        await typeSearch(harness, 'kenya');
        http.expectOne('/api/brews?q=kenya&sort=NEWEST&page=1').flush(answer(listOf(1), 1, 1));
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        expect(must(element, '.count').textContent).toContain('1 of 41 brews');
      } finally {
        vi.useRealTimers();
      }
    });

    it('sends a search typed again after its chip cleared it, and shows its matches', async () => {
      const harness = await openJournal();
      const element: HTMLElement = harness.fixture.nativeElement;

      vi.useFakeTimers();
      try {
        await typeSearch(harness, 'kenya');
        http.expectOne('/api/brews?q=kenya&sort=NEWEST&page=1').flush(answer(listOf(2), 1, 2));
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        must(element, 'button[aria-label="Clear search"]').click();
        http.expectOne('/api/brews?sort=NEWEST&page=1').flush(answer(listOf(12), 4, 41));
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        await typeSearch(harness, 'kenya');
        http.expectOne('/api/brews?q=kenya&sort=NEWEST&page=1').flush(answer(listOf(2), 1, 2));
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        expect(element.querySelectorAll('app-brew-card')).toHaveLength(2);
        expect(must(element, '.count').textContent).toContain('2 of 41 brews');
        expect(must(element, '.chip').textContent).toContain('“kenya”');
        expect(TestBed.inject(Router).url).toBe('/journal?q=kenya');
      } finally {
        vi.useRealTimers();
      }
    });

    it('shows the no-results panel for a search that matches nothing, with the total count', async () => {
      const harness = await openJournal();
      const element: HTMLElement = harness.fixture.nativeElement;

      vi.useFakeTimers();
      try {
        await typeSearch(harness, '  panama natural ');
        http.expectOne('/api/brews?q=panama%20natural&sort=NEWEST&page=1').flush(answer([], 0, 0));
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        expect(must(element, '.count').textContent).toContain('0 of 41 brews');
        expect(element.textContent).toContain('No brews match');
        expect(element.textContent).toContain(
          'Nothing in your journal matches “panama natural” with these filters. Try a different name or loosen a filter.',
        );
        expect(buttonWithText(element, 'Clear search and filters')).toBeTruthy();
      } finally {
        vi.useRealTimers();
      }
    });

    it('clears the search and the filters from the no-results panel', async () => {
      const harness = await openJournal();
      const element: HTMLElement = harness.fixture.nativeElement;

      vi.useFakeTimers();
      try {
        await typeSearch(harness, 'panama natural');
        http.expectOne('/api/brews?q=panama%20natural&sort=NEWEST&page=1').flush(answer([], 0, 0));
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        buttonWithText(element, 'Clear search and filters').click();
        http.expectOne('/api/brews?sort=NEWEST&page=1').flush(answer(listOf(12), 4, 41));
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        expect(element.textContent).not.toContain('No brews match');
        expect(element.querySelectorAll('app-brew-card')).toHaveLength(12);
        expect(must(element, '.count').textContent).toContain('41 brews');
        expect(element.querySelector<HTMLInputElement>('#q')!.value).toBe('');
        expect(element.querySelector('.chip')).toBeNull();
        expect(TestBed.inject(Router).url).toBe('/journal');
      } finally {
        vi.useRealTimers();
      }
    });

    it('shows no list, footer or pagination in the no-results panel', async () => {
      const harness = await openJournal();
      const element: HTMLElement = harness.fixture.nativeElement;

      vi.useFakeTimers();
      try {
        await typeSearch(harness, 'panama natural');
        http.expectOne('/api/brews?q=panama%20natural&sort=NEWEST&page=1').flush(answer([], 0, 0));
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        expect(element.querySelector('.list-foot')).toBeNull();
        expect(element.querySelector('app-pagination')).toBeNull();
        expect(element.querySelector('.brew-grid')).toBeNull();
        expect(element.textContent).not.toContain('Showing');
      } finally {
        vi.useRealTimers();
      }
    });

    it('sends nothing when the same search is typed again while it is the current search', async () => {
      const harness = await openJournal();
      const element: HTMLElement = harness.fixture.nativeElement;

      vi.useFakeTimers();
      try {
        await typeSearch(harness, 'kenya');
        http.expectOne('/api/brews?q=kenya&sort=NEWEST&page=1').flush(answer(listOf(2), 1, 2));
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        await typeSearch(harness, 'kenya');
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        expect(http.match((req) => req.url === '/api/brews')).toEqual([]);
        expect(must(element, '.count').textContent).toContain('2 of 41 brews');
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('sort', () => {
    it('sends the sort chosen in the Sort select, writes it to the URL and lists the response order', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/journal', JournalPage);
      await answerMethods(http, harness);
      http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
      await harness.fixture.whenStable();
      const element: HTMLElement = harness.fixture.nativeElement;
      const loader = TestbedHarnessEnvironment.loader(harness.fixture);

      await (
        await loader.getHarness(MatSelectHarness.with({ selector: '#f-sort' }))
      ).clickOptions({ text: 'Lowest rated' });
      http.expectOne('/api/brews?sort=LOWEST&page=1').flush({
        items: [brewAt(3), brewAt(1), brewAt(2)],
        page: 1,
        totalPages: 1,
        matchingCount: 3,
        totalCount: 3,
      });
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/journal?sort=LOWEST');
      expect(cardNames(element)).toEqual(['Brew 3', 'Brew 1', 'Brew 2']);
    });

    it('keeps the sort when Clear all is clicked', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/journal?q=kenya&sort=HIGHEST', JournalPage);
      await answerMethods(http, harness);
      http.expectOne('/api/brews?q=kenya&sort=HIGHEST&page=1').flush({
        items: [brewAt(1)],
        page: 1,
        totalPages: 1,
        matchingCount: 1,
        totalCount: 41,
      });
      await harness.fixture.whenStable();
      const element: HTMLElement = harness.fixture.nativeElement;

      buttonWithText(element, 'Clear all').click();
      http.expectOne('/api/brews?sort=HIGHEST&page=1').flush(page(1, 12, 1));
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/journal?sort=HIGHEST');
      expect(must(element, '.count').textContent).toContain('41 brews');
    });
  });

  describe('filters', () => {
    const THREE_MATCHES: BrewPage = {
      items: [brewAt(1), brewAt(2), brewAt(3)],
      page: 1,
      totalPages: 1,
      matchingCount: 3,
      totalCount: 41,
    };
    const NO_MATCHES: BrewPage = {
      items: [],
      page: 1,
      totalPages: 0,
      matchingCount: 0,
      totalCount: 41,
    };

    async function openJournal(
      url: string,
      request: string,
      body: BrewPage,
    ): Promise<RouterTestingHarness> {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(url, JournalPage);
      await answerMethods(http, harness);
      http.expectOne(request).flush(body);
      await harness.fixture.whenStable();
      return harness;
    }

    async function choose(harness: RouterTestingHarness, selector: string, text: string) {
      const loader = TestbedHarnessEnvironment.loader(harness.fixture);
      await (await loader.getHarness(MatSelectHarness.with({ selector }))).clickOptions({ text });
    }

    function chipTexts(element: HTMLElement): string[] {
      return Array.from(element.querySelectorAll('.chip')).map((c) => c.textContent.trim());
    }

    function noResultsPanel(element: HTMLElement): HTMLElement {
      return must(element, 'section.panel');
    }

    it('says "these filters" in the no-results panel when only a filter is set and nothing matches (R11)', async () => {
      const harness = await openJournal(
        '/journal?roast=DARK',
        '/api/brews?roast=DARK&sort=NEWEST&page=1',
        NO_MATCHES,
      );
      const element: HTMLElement = harness.fixture.nativeElement;

      expect(must(element, '.count').textContent).toContain('0 of 41 brews');
      const panel = noResultsPanel(element);
      expect(must(panel, 'h2').textContent.trim()).toBe('No brews match');
      expect(must(panel, 'p.muted').textContent.trim()).toBe(
        'Nothing in your journal matches these filters. Try loosening or removing one.',
      );
      expect(buttonWithText(element, 'Clear search and filters')).toBeTruthy();
    });

    it('says "these filters" too when the search is only spaces, which counts as no search (B17, R11)', async () => {
      const harness = await openJournal(
        '/journal?roast=DARK',
        '/api/brews?roast=DARK&sort=NEWEST&page=1',
        NO_MATCHES,
      );
      const element: HTMLElement = harness.fixture.nativeElement;

      vi.useFakeTimers();
      try {
        TestBed.inject(JournalStore).setSearch('   ');
        vi.advanceTimersByTime(250);
        http.expectOne('/api/brews?roast=DARK&sort=NEWEST&page=1').flush(NO_MATCHES);
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        expect(must(noResultsPanel(element), 'p.muted').textContent.trim()).toBe(
          'Nothing in your journal matches these filters. Try loosening or removing one.',
        );
      } finally {
        vi.useRealTimers();
      }
    });

    it('names the search in the no-results panel when a search and a filter match nothing (R11)', async () => {
      const harness = await openJournal(
        '/journal?q=kenya&roast=DARK',
        '/api/brews?q=kenya&roast=DARK&sort=NEWEST&page=1',
        NO_MATCHES,
      );
      const element: HTMLElement = harness.fixture.nativeElement;

      expect(must(noResultsPanel(element), 'p.muted').textContent.trim()).toBe(
        'Nothing in your journal matches “kenya” with these filters. Try a different name or loosen a filter.',
      );
    });

    it('sends each filter and the sort chosen in the toolbar, then shows the matches, the count, the footer, the chips, no pagination and the URL', async () => {
      const harness = await openJournal(
        '/journal?page=2',
        '/api/brews?sort=NEWEST&page=2',
        page(13, 12, 2),
      );
      const element: HTMLElement = harness.fixture.nativeElement;

      await choose(harness, '#f-method', 'Pour Over');
      http.expectOne('/api/brews?methodId=2&sort=NEWEST&page=1').flush(page(1, 12, 1));
      await choose(harness, '#f-roast', 'Light');
      http.expectOne('/api/brews?methodId=2&roast=LIGHT&sort=NEWEST&page=1').flush(page(1, 12, 1));
      await choose(harness, '#f-min', '4+ beans');
      http
        .expectOne('/api/brews?methodId=2&roast=LIGHT&minRating=4&sort=NEWEST&page=1')
        .flush(page(1, 12, 1));
      await choose(harness, '#f-sort', 'Highest rated');
      http
        .expectOne('/api/brews?methodId=2&roast=LIGHT&minRating=4&sort=HIGHEST&page=1')
        .flush(THREE_MATCHES);
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      expect(cardNames(element)).toEqual(['Brew 1', 'Brew 2', 'Brew 3']);
      expect(must(element, '.count').textContent).toContain('3 of 41 brews');
      expect(element.textContent).toContain('Showing 1–3 of 3');
      expect(element.querySelector('app-pagination nav')).toBeNull();
      expect(element.querySelectorAll('app-pagination button')).toHaveLength(0);
      expect(chipTexts(element)).toEqual(['Pour Over', 'Light roast', '4+ beans']);
      const params = TestBed.inject(Router).parseUrl(TestBed.inject(Router).url).queryParams;
      expect(params).toEqual({ methodId: '2', roast: 'LIGHT', minRating: '4', sort: 'HIGHEST' });
    });

    it('removes only the roast when its chip is clicked, and keeps the other filters and the sort', async () => {
      const harness = await openJournal(
        '/journal?methodId=2&roast=LIGHT&minRating=4&sort=HIGHEST',
        '/api/brews?methodId=2&roast=LIGHT&minRating=4&sort=HIGHEST&page=1',
        THREE_MATCHES,
      );
      const element: HTMLElement = harness.fixture.nativeElement;

      must(element, 'button[aria-label="Remove roast filter Light"]').click();
      http.expectOne('/api/brews?methodId=2&minRating=4&sort=HIGHEST&page=1').flush(THREE_MATCHES);
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      expect(chipTexts(element)).toEqual(['Pour Over', '4+ beans']);
      expect(TestBed.inject(Router).url).not.toContain('roast');
    });

    it('clears the search and every filter with Clear all, and keeps the sort', async () => {
      const harness = await openJournal(
        '/journal?methodId=2&roast=LIGHT&minRating=4&sort=HIGHEST',
        '/api/brews?methodId=2&roast=LIGHT&minRating=4&sort=HIGHEST&page=1',
        THREE_MATCHES,
      );
      const element: HTMLElement = harness.fixture.nativeElement;

      vi.useFakeTimers();
      try {
        const loader = TestbedHarnessEnvironment.loader(harness.fixture);
        await (await loader.getHarness(MatInputHarness.with({ selector: '#q' }))).setValue('kenya');
        vi.advanceTimersByTime(250);
        http
          .expectOne('/api/brews?q=kenya&methodId=2&roast=LIGHT&minRating=4&sort=HIGHEST&page=1')
          .flush(THREE_MATCHES);
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        buttonWithText(element, 'Clear all').click();
        http.expectOne('/api/brews?sort=HIGHEST&page=1').flush(page(1, 12, 1));
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        expect(TestBed.inject(Router).url).toBe('/journal?sort=HIGHEST');
        expect(element.querySelector('.chips-row')).toBeNull();
        expect(must(element, '.count').textContent).toContain('41 brews');
      } finally {
        vi.useRealTimers();
      }
    });

    it('counts exactly one match as "1 of 41 brews"', async () => {
      const harness = await openJournal(
        '/journal?methodId=2',
        '/api/brews?methodId=2&sort=NEWEST&page=1',
        { items: [brewAt(1)], page: 1, totalPages: 1, matchingCount: 1, totalCount: 41 },
      );

      expect(must(harness.fixture.nativeElement, '.count').textContent).toContain('1 of 41 brews');
    });

    it('shows no chips row and the total count when only the sort is changed', async () => {
      const harness = await openJournal(
        '/journal',
        '/api/brews?sort=NEWEST&page=1',
        page(1, 12, 1),
      );
      const element: HTMLElement = harness.fixture.nativeElement;

      await choose(harness, '#f-sort', 'Highest rated');
      http.expectOne('/api/brews?sort=HIGHEST&page=1').flush(page(1, 12, 1));
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      expect(element.querySelector('.chips-row')).toBeNull();
      expect(must(element, '.count').textContent).toContain('41 brews');
    });
    describe('focus after removing filters (R72)', () => {
      // "used": focused, then clicked; the list request stays open until the test answers it
      async function use(harness: RouterTestingHarness, button: HTMLElement): Promise<void> {
        button.focus();
        button.click();
        await harness.fixture.whenStable();
      }

      it('moves the focus from a removed method chip to the next × at once, and keeps it when the list answers (R72)', async () => {
        const harness = await openJournal(
          '/journal?q=kenya&methodId=2&roast=DARK&minRating=4',
          '/api/brews?q=kenya&methodId=2&roast=DARK&minRating=4&sort=NEWEST&page=1',
          THREE_MATCHES,
        );
        const element: HTMLElement = harness.fixture.nativeElement;
        const roast = must(element, 'button[aria-label="Remove roast filter Dark"]');

        await use(harness, must(element, 'button[aria-label="Remove method filter Pour Over"]'));
        expect(document.activeElement).toBe(roast);

        http
          .expectOne('/api/brews?q=kenya&roast=DARK&minRating=4&sort=NEWEST&page=1')
          .flush(THREE_MATCHES);
        TestBed.flushEffects();
        await harness.fixture.whenStable();
        expect(document.activeElement).toBe(roast);
      });

      it('moves the focus from a removed minimum rating chip to the × before it at once (R72)', async () => {
        const harness = await openJournal(
          '/journal?q=kenya&methodId=2&roast=DARK&minRating=4',
          '/api/brews?q=kenya&methodId=2&roast=DARK&minRating=4&sort=NEWEST&page=1',
          THREE_MATCHES,
        );
        const element: HTMLElement = harness.fixture.nativeElement;

        await use(harness, must(element, 'button[aria-label="Remove minimum rating filter"]'));
        expect(document.activeElement).toBe(
          must(element, 'button[aria-label="Remove roast filter Dark"]'),
        );
      });

      it('moves the focus to the heading at once when the last chip is removed (R72)', async () => {
        const harness = await openJournal(
          '/journal?roast=DARK',
          '/api/brews?roast=DARK&sort=NEWEST&page=1',
          THREE_MATCHES,
        );
        const element: HTMLElement = harness.fixture.nativeElement;

        await use(harness, must(element, 'button[aria-label="Remove roast filter Dark"]'));
        expect(element.querySelector('.chips-row')).toBeNull();
        expect(document.activeElement).toBe(must(element, 'h1'));
      });

      it('moves the focus to the heading at once on "Clear all" in the chip row (R72)', async () => {
        const harness = await openJournal(
          '/journal?q=kenya&roast=DARK',
          '/api/brews?q=kenya&roast=DARK&sort=NEWEST&page=1',
          THREE_MATCHES,
        );
        const element: HTMLElement = harness.fixture.nativeElement;

        await use(harness, buttonWithText(element, 'Clear all'));
        expect(document.activeElement).toBe(must(element, 'h1'));
      });

      it('moves the focus to the heading at once on "Clear search and filters" in the no-results panel (R72)', async () => {
        const harness = await openJournal(
          '/journal?q=kenya&roast=DARK',
          '/api/brews?q=kenya&roast=DARK&sort=NEWEST&page=1',
          NO_MATCHES,
        );
        const element: HTMLElement = harness.fixture.nativeElement;

        await use(harness, buttonWithText(element, 'Clear search and filters'));
        expect(document.activeElement).toBe(must(element, 'h1'));
      });

      it('keeps the focus on the × when the list fails after the chip is removed (R72)', async () => {
        const harness = await openJournal(
          '/journal?methodId=2&roast=DARK',
          '/api/brews?methodId=2&roast=DARK&sort=NEWEST&page=1',
          THREE_MATCHES,
        );
        const element: HTMLElement = harness.fixture.nativeElement;
        const roast = must(element, 'button[aria-label="Remove roast filter Dark"]');

        await use(harness, must(element, 'button[aria-label="Remove method filter Pour Over"]'));
        http
          .expectOne('/api/brews?roast=DARK&sort=NEWEST&page=1')
          .flush({}, { status: 503, statusText: 'Service Unavailable' });
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        expect(element.textContent).toContain('We couldn’t load your brews');
        expect(document.activeElement).toBe(roast);
      });

      it('keeps the focus on the heading when the list fails after "Clear all" (R72)', async () => {
        const harness = await openJournal(
          '/journal?q=kenya&roast=DARK',
          '/api/brews?q=kenya&roast=DARK&sort=NEWEST&page=1',
          THREE_MATCHES,
        );
        const element: HTMLElement = harness.fixture.nativeElement;

        await use(harness, buttonWithText(element, 'Clear all'));
        http
          .expectOne('/api/brews?sort=NEWEST&page=1')
          .flush({}, { status: 503, statusText: 'Service Unavailable' });
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        expect(element.textContent).toContain('We couldn’t load your brews');
        expect(document.activeElement).toBe(must(element, 'h1'));
      });

      it('keeps the focus on the heading when the list fails after "Clear search and filters" (R72)', async () => {
        const harness = await openJournal(
          '/journal?q=kenya&roast=DARK',
          '/api/brews?q=kenya&roast=DARK&sort=NEWEST&page=1',
          NO_MATCHES,
        );
        const element: HTMLElement = harness.fixture.nativeElement;

        await use(harness, buttonWithText(element, 'Clear search and filters'));
        http
          .expectOne('/api/brews?sort=NEWEST&page=1')
          .flush({}, { status: 503, statusText: 'Service Unavailable' });
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        expect(element.textContent).toContain('We couldn’t load your brews');
        expect(document.activeElement).toBe(must(element, 'h1'));
      });

      it('moves the focus to the heading when the list that answers a removed chip is an empty journal (R72)', async () => {
        const harness = await openJournal(
          '/journal?roast=DARK&minRating=4',
          '/api/brews?roast=DARK&minRating=4&sort=NEWEST&page=1',
          THREE_MATCHES,
        );
        const element: HTMLElement = harness.fixture.nativeElement;

        await use(harness, must(element, 'button[aria-label="Remove minimum rating filter"]'));
        expect(document.activeElement).toBe(
          must(element, 'button[aria-label="Remove roast filter Dark"]'),
        );
        http.expectOne('/api/brews?roast=DARK&sort=NEWEST&page=1').flush(empty());
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        expect(element.textContent).toContain('Your journal is waiting');
        expect(element.querySelector('.chips-row')).toBeNull();
        expect(document.activeElement).toBe(must(element, 'h1'));
      });

      it('moves the focus to the heading when the search field has the focus and the list that answers a removed chip is an empty journal (R72)', async () => {
        const harness = await openJournal(
          '/journal?roast=DARK&minRating=4',
          '/api/brews?roast=DARK&minRating=4&sort=NEWEST&page=1',
          THREE_MATCHES,
        );
        const element: HTMLElement = harness.fixture.nativeElement;

        await use(harness, must(element, 'button[aria-label="Remove minimum rating filter"]'));
        must(element, '#q').focus();
        http.expectOne('/api/brews?roast=DARK&sort=NEWEST&page=1').flush(empty());
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        expect(document.activeElement).toBe(must(element, 'h1'));
      });

      it('keeps the focus on the × when the list that answers a removed chip shows no matches (R72)', async () => {
        const harness = await openJournal(
          '/journal?roast=DARK&minRating=4',
          '/api/brews?roast=DARK&minRating=4&sort=NEWEST&page=1',
          THREE_MATCHES,
        );
        const element: HTMLElement = harness.fixture.nativeElement;

        await use(harness, must(element, 'button[aria-label="Remove minimum rating filter"]'));
        http.expectOne('/api/brews?roast=DARK&sort=NEWEST&page=1').flush(NO_MATCHES);
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        expect(element.textContent).toContain('No brews match');
        expect(document.activeElement).toBe(
          must(element, 'button[aria-label="Remove roast filter Dark"]'),
        );
      });
    });
  });
  describe('URL sync', () => {
    async function openUrl(url: string): Promise<RouterTestingHarness> {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(url, JournalPage);
      return harness;
    }

    async function openPage3(): Promise<RouterTestingHarness> {
      const harness = await openUrl('/journal?page=3');
      await answerMethods(http, harness);
      http.expectOne('/api/brews?sort=NEWEST&page=3').flush(page(25, 12, 3));
      await harness.fixture.whenStable();
      return harness;
    }

    async function answerPastLast(harness: RouterTestingHarness): Promise<void> {
      http
        .expectOne('/api/brews?sort=NEWEST&page=9')
        .flush({ items: [], page: 9, totalPages: 4, matchingCount: 41, totalCount: 41 });
      http.expectOne('/api/brews?sort=NEWEST&page=4').flush(page(37, 5, 4));
      TestBed.flushEffects();
      await harness.fixture.whenStable();
    }

    function noBrewsRequest(): boolean {
      return http.match((request) => request.url === '/api/brews').length === 0;
    }

    it('shows the URL values in the toolbar and asks the API for the same list (R8)', async () => {
      const harness = await openUrl('/journal?q=kenya&roast=LIGHT&minRating=4&sort=HIGHEST&page=2');
      await answerMethods(http, harness);
      http
        .expectOne('/api/brews?q=kenya&roast=LIGHT&minRating=4&sort=HIGHEST&page=2')
        .flush(page(13, 12, 2));
      await harness.fixture.whenStable();
      const loader = TestbedHarnessEnvironment.loader(harness.fixture);

      expect(
        await (await loader.getHarness(MatInputHarness.with({ selector: '#q' }))).getValue(),
      ).toBe('kenya');
      expect(
        await (
          await loader.getHarness(MatSelectHarness.with({ selector: '#f-roast' }))
        ).getValueText(),
      ).toBe('Light');
      expect(
        await (
          await loader.getHarness(MatSelectHarness.with({ selector: '#f-min' }))
        ).getValueText(),
      ).toBe('4+ beans');
      expect(
        await (
          await loader.getHarness(MatSelectHarness.with({ selector: '#f-sort' }))
        ).getValueText(),
      ).toBe('Highest rated');
    });

    it.each<[string, string, string, string]>([
      ['method', '#f-method', 'Pour Over', '/api/brews?methodId=2&sort=NEWEST&page=1'],
      ['roast', '#f-roast', 'Light', '/api/brews?roast=LIGHT&sort=NEWEST&page=1'],
      ['minimum rating', '#f-min', '4+ beans', '/api/brews?minRating=4&sort=NEWEST&page=1'],
      ['sort', '#f-sort', 'Oldest first', '/api/brews?sort=OLDEST&page=1'],
    ])('on page 3, a new %s loads page 1 (R8, B20)', async (_name, selector, option, next) => {
      const harness = await openPage3();
      const loader = TestbedHarnessEnvironment.loader(harness.fixture);

      await (
        await loader.getHarness(MatSelectHarness.with({ selector }))
      ).clickOptions({ text: option });

      http.expectOne(next).flush(page(1, 12, 1));
      await harness.fixture.whenStable();
    });

    it('on page 3, a new search loads page 1 once it is sent (R8, B20)', async () => {
      const harness = await openPage3();

      vi.useFakeTimers();
      try {
        TestBed.inject(JournalStore).setSearch('kenya');
        vi.advanceTimersByTime(250);

        http.expectOne('/api/brews?q=kenya&sort=NEWEST&page=1').flush(page(1, 12, 1));
        TestBed.flushEffects();
        await harness.fixture.whenStable();
      } finally {
        vi.useRealTimers();
      }
    });

    it('going back to /journal after a page click loads page 1, with no navigation (R8)', async () => {
      const harness = await openUrl('/journal');
      await answerMethods(http, harness);
      http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
      await harness.fixture.whenStable();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
      buttonWithText(harness.fixture.nativeElement, '2').click();
      http.expectOne('/api/brews?sort=NEWEST&page=2').flush(page(13, 12, 2));
      TestBed.flushEffects();
      await harness.fixture.whenStable();
      expect(navigate).toHaveBeenCalledTimes(1);

      await TestBed.inject(Router).navigateByUrl('/journal');
      http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      expect(navigate).toHaveBeenCalledTimes(1);
      expect(harness.fixture.nativeElement.textContent).toContain('Showing 1–12 of 41');
    });

    it('a page past the last loads the last page and replaces the entry (R10, B29)', async () => {
      const harness = await RouterTestingHarness.create();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
      await harness.navigateByUrl('/journal?page=9', JournalPage);
      await answerMethods(http, harness);
      await answerPastLast(harness);

      expect(navigate).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith([], {
        queryParams: { page: 4 },
        replaceUrl: true,
        scroll: 'manual',
      });
      expect(TestBed.inject(Router).url).toBe('/journal?page=4');
    });

    it('while the methods load, a leftover page shows skeletons, then loads page 1 with no navigation (R8, R9)', async () => {
      TestBed.inject(JournalStore).setQuery({ ...DEFAULT_QUERY, page: 3 });
      http.expectOne('/api/brews?sort=NEWEST&page=3').flush(page(25, 12, 3));
      const harness = await RouterTestingHarness.create();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');

      await harness.navigateByUrl('/journal', JournalPage);
      await harness.fixture.whenStable();
      const element: HTMLElement = harness.fixture.nativeElement;

      expect(element.querySelectorAll('.skel-card')).toHaveLength(6);
      expect(element.querySelectorAll('app-brew-card')).toHaveLength(0);
      await answerMethods(http, harness);
      http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
      await harness.fixture.whenStable();

      expect(navigate).not.toHaveBeenCalled();
      expect(TestBed.inject(Router).url).toBe('/journal');
    });

    it('shows six skeleton cards and no "No brews yet" until the methods answer, with no list request (R9)', async () => {
      const harness = await openUrl('/journal');
      await harness.fixture.whenStable();
      const element: HTMLElement = harness.fixture.nativeElement;

      expect(element.querySelectorAll('.skel-card')).toHaveLength(6);
      expect(element.textContent).not.toContain('No brews yet');
      expect(noBrewsRequest()).toBe(true);
    });

    it('drops an unknown method and an invalid roast from the URL, replacing the entry, and lists all brews (R9, B29)', async () => {
      const harness = await RouterTestingHarness.create();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
      await harness.navigateByUrl('/journal?roast=FOO&methodId=9', JournalPage);
      await harness.fixture.whenStable();

      expect(noBrewsRequest()).toBe(true);
      expect(navigate).not.toHaveBeenCalled();
      expect(TestBed.inject(Router).url).toBe('/journal?roast=FOO&methodId=9');

      await answerMethods(http, harness);
      http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
      await harness.fixture.whenStable();

      expect(navigate).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith([], {
        queryParams: {},
        replaceUrl: true,
        scroll: 'manual',
      });
      expect(TestBed.inject(Router).url).toBe('/journal');
      expect(noBrewsRequest()).toBe(true);
      const loader = TestbedHarnessEnvironment.loader(harness.fixture);
      expect(
        await (
          await loader.getHarness(MatSelectHarness.with({ selector: '#f-roast' }))
        ).getValueText(),
      ).toBe('All roasts');
      expect(
        await (
          await loader.getHarness(MatSelectHarness.with({ selector: '#f-method' }))
        ).getValueText(),
      ).toBe('All methods');
    });

    it('keeps the method in the URL and skips its check when the methods fail to load (R9)', async () => {
      const harness = await RouterTestingHarness.create();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
      await harness.navigateByUrl('/journal?methodId=9', JournalPage);
      http
        .expectOne('/api/methods')
        .flush('', { status: 500, statusText: 'Internal Server Error' });
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      http.expectOne('/api/brews?methodId=9&sort=NEWEST&page=1').flush(page(1, 12, 1));
      await harness.fixture.whenStable();

      expect(navigate).not.toHaveBeenCalled();
      expect(TestBed.inject(Router).url).toBe('/journal?methodId=9');
    });

    it('does not navigate when the URL already matches the loaded query (R8)', async () => {
      const harness = await RouterTestingHarness.create();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
      await harness.navigateByUrl('/journal?q=kenya&sort=HIGHEST&page=2', JournalPage);
      await answerMethods(http, harness);
      http.expectOne('/api/brews?q=kenya&sort=HIGHEST&page=2').flush(page(13, 12, 2));
      await harness.fixture.whenStable();

      expect(navigate).not.toHaveBeenCalled();
      expect(TestBed.inject(Router).url).toBe('/journal?q=kenya&sort=HIGHEST&page=2');
    });

    it('after the page past the last is corrected, sends no further list request (R10)', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/journal?page=9', JournalPage);
      await answerMethods(http, harness);
      await answerPastLast(harness);

      expect(TestBed.inject(Router).url).toBe('/journal?page=4');
      expect(noBrewsRequest()).toBe(true);
    });

    it('a page click pushes one history entry: one navigate with the page and no replaceUrl (R8, B29)', async () => {
      const harness = await openUrl('/journal');
      await answerMethods(http, harness);
      http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
      await harness.fixture.whenStable();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');

      buttonWithText(harness.fixture.nativeElement, '2').click();
      http.expectOne('/api/brews?sort=NEWEST&page=2').flush(page(13, 12, 2));
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      expect(navigate).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith([], { queryParams: { page: 2 }, scroll: 'manual' });
      expect(navigate.mock.calls[0][1]).not.toHaveProperty('replaceUrl');
      expect(noBrewsRequest()).toBe(true);
    });

    it('on the last page, the next button is disabled (R8)', async () => {
      const harness = await openUrl('/journal?page=4');
      await answerMethods(http, harness);
      http.expectOne('/api/brews?sort=NEWEST&page=4').flush(page(37, 5, 4));
      await harness.fixture.whenStable();

      expect(buttonWithText(harness.fixture.nativeElement, '›').disabled).toBe(true);
    });

    describe('paging scroll', () => {
      let reducedMotion = false;
      let scrollIntoView: Mock;

      beforeEach(() => {
        scrollIntoView = stubPagingScroll(() => reducedMotion);
      });

      afterEach(() => {
        unstubPagingScroll();
        reducedMotion = false;
      });

      it('scrolls the grid top smoothly when a page is clicked, and keeps the marker while the page loads (R8)', async () => {
        const harness = await openUrl('/journal');
        await answerMethods(http, harness);
        http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
        await harness.fixture.whenStable();
        const element: HTMLElement = harness.fixture.nativeElement;

        buttonWithText(element, '2').click();
        await harness.fixture.whenStable();

        const marker = must(element, '.grid-top');
        expect(scrollIntoView).toHaveBeenCalledTimes(1);
        expect(scrollIntoView.mock.contexts[0]).toBe(marker);
        expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' });
        expect(marker.getAttribute('aria-hidden')).toBe('true');
        expect(element.querySelectorAll('.skel-card')).toHaveLength(6);

        http.expectOne('/api/brews?sort=NEWEST&page=2').flush(page(13, 12, 2));
        await harness.fixture.whenStable();
      });

      it('scrolls the grid top instantly when the browser asks for reduced motion (R8)', async () => {
        reducedMotion = true;
        const harness = await openUrl('/journal');
        await answerMethods(http, harness);
        http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
        await harness.fixture.whenStable();
        const element: HTMLElement = harness.fixture.nativeElement;

        buttonWithText(element, '2').click();
        await harness.fixture.whenStable();

        expect(scrollIntoView).toHaveBeenCalledTimes(1);
        expect(scrollIntoView.mock.contexts[0]).toBe(must(element, '.grid-top'));
        expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'auto' });

        http.expectOne('/api/brews?sort=NEWEST&page=2').flush(page(13, 12, 2));
        await harness.fixture.whenStable();
      });

      it('does not scroll when the list is first loaded from the URL (R8)', async () => {
        const harness = await openUrl('/journal?page=2');
        await answerMethods(http, harness);
        http.expectOne('/api/brews?sort=NEWEST&page=2').flush(page(13, 12, 2));
        await harness.fixture.whenStable();

        expect(scrollIntoView).not.toHaveBeenCalled();
      });
    });
  });

  describe('focus after paging and Try again (R72)', () => {
    let scrollIntoView: Mock;

    beforeEach(() => {
      scrollIntoView = stubPagingScroll();
    });

    afterEach(() => {
      unstubPagingScroll();
    });

    // "used": focused, then clicked; the list request stays open until the test answers it
    async function use(harness: RouterTestingHarness, button: HTMLElement): Promise<void> {
      button.focus();
      button.click();
      await harness.fixture.whenStable();
      expect(document.activeElement).toBe(document.body);
    }

    async function openFirstPage(): Promise<RouterTestingHarness> {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/journal', JournalPage);
      await answerMethods(http, harness);
      http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
      await harness.fixture.whenStable();
      return harness;
    }

    async function openPage2(): Promise<RouterTestingHarness> {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/journal?page=2', JournalPage);
      await answerMethods(http, harness);
      http.expectOne('/api/brews?sort=NEWEST&page=2').flush(page(13, 12, 2));
      await harness.fixture.whenStable();
      return harness;
    }

    async function choose(harness: RouterTestingHarness, selector: string, text: string) {
      const loader = TestbedHarnessEnvironment.loader(harness.fixture);
      await (await loader.getHarness(MatSelectHarness.with({ selector }))).clickOptions({ text });
    }

    it('focuses the name of the first card on page 2 after page button 2 is used, and scrolls with preventScroll (R72)', async () => {
      const harness = await openFirstPage();
      const element: HTMLElement = harness.fixture.nativeElement;

      await use(harness, buttonWithText(element, '2'));
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      try {
        http.expectOne('/api/brews?sort=NEWEST&page=2').flush(page(13, 12, 2));
        TestBed.flushEffects();
        await harness.fixture.whenStable();

        const name = must(element, 'app-brew-card .stretched-link');
        expect(name.textContent.trim()).toBe('Brew 13');
        expect(document.activeElement).toBe(name);
        expect(focus.mock.contexts.at(-1)).toBe(name);
        expect(focus.mock.lastCall).toEqual([{ preventScroll: true }]);
      } finally {
        focus.mockRestore();
      }
    });

    it('focuses the first card after "›" from page 1 (R72)', async () => {
      const harness = await openFirstPage();
      const element: HTMLElement = harness.fixture.nativeElement;

      await use(harness, buttonWithText(element, '›'));
      http.expectOne('/api/brews?sort=NEWEST&page=2').flush(page(13, 12, 2));
      TestBed.flushEffects();
      await harness.fixture.whenStable();
      expect(document.activeElement).toBe(must(element, 'app-brew-card .stretched-link'));
      expect(document.activeElement?.textContent.trim()).toBe('Brew 13');
    });

    it('focuses "Brew 1" after "‹" from page 2 (R72)', async () => {
      const harness = await openPage2();
      const element: HTMLElement = harness.fixture.nativeElement;

      await use(harness, buttonWithText(element, '‹'));
      http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
      TestBed.flushEffects();
      await harness.fixture.whenStable();
      expect(document.activeElement?.textContent.trim()).toBe('Brew 1');
    });

    it('focuses the heading when the page answers with no cards and "No brews match" shows (R72)', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/journal?roast=DARK', JournalPage);
      await answerMethods(http, harness);
      http.expectOne('/api/brews?roast=DARK&sort=NEWEST&page=1').flush(page(1, 12, 1));
      await harness.fixture.whenStable();
      const element: HTMLElement = harness.fixture.nativeElement;

      await use(harness, buttonWithText(element, '2'));
      http.expectOne('/api/brews?roast=DARK&sort=NEWEST&page=2').flush({
        items: [],
        page: 2,
        totalPages: 0,
        matchingCount: 0,
        totalCount: 41,
      });
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      expect(element.textContent).toContain('No brews match');
      expect(document.activeElement).toBe(must(element, 'h1'));
    });

    it('focuses the heading when the page answers with no cards and "Your journal is waiting" shows (R72)', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/journal?roast=DARK', JournalPage);
      await answerMethods(http, harness);
      http.expectOne('/api/brews?roast=DARK&sort=NEWEST&page=1').flush(page(1, 12, 1));
      await harness.fixture.whenStable();
      const element: HTMLElement = harness.fixture.nativeElement;

      await use(harness, buttonWithText(element, '2'));
      http.expectOne('/api/brews?roast=DARK&sort=NEWEST&page=2').flush({
        items: [],
        page: 2,
        totalPages: 0,
        matchingCount: 0,
        totalCount: 0,
      });
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      expect(element.textContent).toContain('Your journal is waiting');
      expect(document.activeElement).toBe(must(element, 'h1'));
    });

    it('focuses the heading when "Try again" succeeds with a page of brews (R72)', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/journal', JournalPage);
      await answerMethods(http, harness);
      http
        .expectOne('/api/brews?sort=NEWEST&page=1')
        .flush({}, { status: 503, statusText: 'Service Unavailable' });
      await harness.fixture.whenStable();
      const element: HTMLElement = harness.fixture.nativeElement;

      await use(harness, buttonWithText(element, 'Try again'));
      http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      expect(document.activeElement).toBe(must(element, 'h1'));
    });

    it('focuses the heading when "Try again" succeeds with an empty journal (R72)', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/journal', JournalPage);
      await answerMethods(http, harness);
      http
        .expectOne('/api/brews?sort=NEWEST&page=1')
        .flush({}, { status: 503, statusText: 'Service Unavailable' });
      await harness.fixture.whenStable();
      const element: HTMLElement = harness.fixture.nativeElement;

      await use(harness, buttonWithText(element, 'Try again'));
      http.expectOne('/api/brews?sort=NEWEST&page=1').flush(empty());
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      expect(document.activeElement).toBe(must(element, 'h1'));
    });

    it('focuses the heading when "Try again" succeeds and "No brews match" shows (R72)', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/journal?roast=DARK', JournalPage);
      await answerMethods(http, harness);
      http
        .expectOne('/api/brews?roast=DARK&sort=NEWEST&page=1')
        .flush({}, { status: 503, statusText: 'Service Unavailable' });
      await harness.fixture.whenStable();
      const element: HTMLElement = harness.fixture.nativeElement;

      await use(harness, buttonWithText(element, 'Try again'));
      http.expectOne('/api/brews?roast=DARK&sort=NEWEST&page=1').flush({
        items: [],
        page: 1,
        totalPages: 0,
        matchingCount: 0,
        totalCount: 41,
      });
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      expect(element.textContent).toContain('No brews match');
      expect(document.activeElement).toBe(must(element, 'h1'));
    });

    it('focuses "Try again" when the list fails after paging (R72)', async () => {
      const harness = await openFirstPage();
      const element: HTMLElement = harness.fixture.nativeElement;

      await use(harness, buttonWithText(element, '2'));
      http
        .expectOne('/api/brews?sort=NEWEST&page=2')
        .flush({}, { status: 503, statusText: 'Service Unavailable' });
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      expect(element.textContent).toContain('We couldn’t load your brews');
      expect(document.activeElement).toBe(buttonWithText(element, 'Try again'));
    });

    it('focuses the new "Try again" when it fails once more (R72)', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/journal', JournalPage);
      await answerMethods(http, harness);
      http
        .expectOne('/api/brews?sort=NEWEST&page=1')
        .flush({}, { status: 503, statusText: 'Service Unavailable' });
      await harness.fixture.whenStable();
      const element: HTMLElement = harness.fixture.nativeElement;

      await use(harness, buttonWithText(element, 'Try again'));
      http
        .expectOne('/api/brews?sort=NEWEST&page=1')
        .flush({}, { status: 503, statusText: 'Service Unavailable' });
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      expect(document.activeElement).toBe(buttonWithText(element, 'Try again'));
    });

    it('keeps the focus where the user put it while the page loads, when it is not on the body (R72)', async () => {
      const harness = await openFirstPage();
      const element: HTMLElement = harness.fixture.nativeElement;
      const search = must(element, '#q');

      await use(harness, buttonWithText(element, '2'));
      search.focus();
      http.expectOne('/api/brews?sort=NEWEST&page=2').flush(page(13, 12, 2));
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      expect(document.activeElement).toBe(search);
    });

    it('keeps the focus on the search when page 2 fails the same way (R72)', async () => {
      const harness = await openFirstPage();
      const element: HTMLElement = harness.fixture.nativeElement;
      const search = must(element, '#q');

      await use(harness, buttonWithText(element, '2'));
      search.focus();
      http
        .expectOne('/api/brews?sort=NEWEST&page=2')
        .flush({}, { status: 503, statusText: 'Service Unavailable' });
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      expect(document.activeElement).toBe(search);
    });

    it('moves no focus to a card or the heading on the first list of a URL with a page, or on a new sort (R72)', async () => {
      const harness = await openPage2();
      const element: HTMLElement = harness.fixture.nativeElement;
      expect(document.activeElement).not.toBe(must(element, 'app-brew-card .stretched-link'));
      expect(document.activeElement).not.toBe(must(element, 'h1'));

      await choose(harness, '#f-sort', 'Highest rated');
      http.expectOne('/api/brews?sort=HIGHEST&page=1').flush(page(1, 12, 1));
      TestBed.flushEffects();
      await harness.fixture.whenStable();

      expect(document.activeElement).not.toBe(must(element, 'app-brew-card .stretched-link'));
      expect(document.activeElement).not.toBe(must(element, 'h1'));
    });
  });
});

// BREW-35: the card's Actions menu opens the form in edit mode

describe('JournalPage edit from a card', () => {
  let http: HttpTestingController;
  let toaster: { show: Mock };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAppInitializer(registerIcons),
        provideDateFnsAdapter(BREWLOG_DATE_FORMATS),
        { provide: MAT_DATE_LOCALE, useValue: enGB },
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: Toaster, useValue: { show: vi.fn() } },
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    toaster = TestBed.inject(Toaster) as unknown as { show: Mock };
  });

  async function openKenyanMorningEdit(): Promise<{
    harness: RouterTestingHarness;
    element: HTMLElement;
    loader: HarnessLoader;
  }> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush({
      items: [SAVED],
      page: 1,
      totalPages: 1,
      matchingCount: 1,
      totalCount: 1,
    });
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(harness.fixture);

    const menu = await loader.getHarness(
      MatMenuHarness.with({ selector: '[aria-label="Actions for Kenyan Morning"]' }),
    );
    await menu.open();
    await menu.clickItem({ text: 'Edit brew' });
    await harness.fixture.whenStable();
    for (const request of http.match('/api/methods')) {
      request.flush(METHODS);
    }
    await harness.fixture.whenStable();
    return { harness, element, loader };
  }

  it('Edit brew from the Actions menu opens the form in edit mode with that brew, and a 200 shows the toast, reloads and highlights the card', async () => {
    const { harness, element, loader } = await openKenyanMorningEdit();

    expect(must(element, 'app-brew-form h2').textContent).toContain('Edit brew');
    expect(await (await field(loader, '#name')).getValue()).toBe('Kenyan Morning');
    element.querySelectorAll<HTMLInputElement>('.rating-input input[type="radio"]')[3].click();
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Save changes' }))).click();
    http.expectOne('/api/brews/7').flush({ ...SAVED, rating: 4 });
    await harness.fixture.whenStable();

    expect(toaster.show).toHaveBeenCalledTimes(1);
    expect(toaster.show).toHaveBeenCalledWith('“Kenyan Morning” saved to your journal');
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush({
      items: [{ ...SAVED, rating: 4 }],
      page: 1,
      totalPages: 1,
      matchingCount: 1,
      totalCount: 1,
    });
    await harness.fixture.whenStable();

    await vi.waitFor(() => {
      const highlighted = element.querySelectorAll('.brew-card-highlight');
      expect(highlighted).toHaveLength(1);
      expect(highlighted[0].querySelector('h3')!.textContent.trim()).toBe('Kenyan Morning');
    });
  });

  it('Edit brew focuses the Brew name input, which reads Kenyan Morning, and not the card Actions button', async () => {
    const { element } = await openKenyanMorningEdit();

    await vi.waitFor(() => {
      expect(document.activeElement).toBe(element.querySelector('app-brew-form #name'));
    });
    expect((element.querySelector('app-brew-form #name') as HTMLInputElement).value).toBe(
      'Kenyan Morning',
    );
  });

  it('after Edit brew is cancelled, + Add brew shows Log a brew with an empty Brew name focused', async () => {
    const { harness, element, loader } = await openKenyanMorningEdit();

    await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
    await expectFormClosed(element);

    buttonWithText(element, 'Add brew').click();
    await harness.fixture.whenStable();
    for (const request of http.match('/api/methods')) {
      request.flush(METHODS);
    }
    await harness.fixture.whenStable();

    expect(must(element, 'app-brew-form h2').textContent).toContain('Log a brew');
    expect(await (await field(loader, '#name')).getValue()).toBe('');
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(element.querySelector('app-brew-form #name'));
    });
  });

  it('a PATCH answered 404 BREW_NOT_FOUND reloads the list once and keeps the form open in the brew-gone state', async () => {
    const { harness, element, loader } = await openKenyanMorningEdit();
    element.querySelectorAll<HTMLInputElement>('.rating-input input[type="radio"]')[3].click();
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Save changes' }))).click();
    http
      .expectOne('/api/brews/7')
      .flush({ code: 'BREW_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await harness.fixture.whenStable();

    http
      .expectOne('/api/brews?sort=NEWEST&page=1')
      .flush({ items: [], page: 1, totalPages: 0, matchingCount: 0, totalCount: 0 });
    await harness.fixture.whenStable();

    expect(cardNames(element)).toEqual([]);
    expect(element.querySelector('app-brew-form')).not.toBeNull();
    expect(element.querySelector('app-brew-form')!.textContent).toContain(
      'This brew no longer exists',
    );
    await loader.getHarness(MatButtonHarness.with({ text: 'Close' })); // throws if absent
    await loader.getHarness(MatButtonHarness.with({ text: 'Save as new brew' })); // throws if absent
    expect(toaster.show).not.toHaveBeenCalled();
  });

  it('a PATCH answered 500 keeps the form open with the server banner and does not reload the list', async () => {
    const { harness, element, loader } = await openKenyanMorningEdit();
    element.querySelectorAll<HTMLInputElement>('.rating-input input[type="radio"]')[3].click();
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Save changes' }))).click();
    http
      .expectOne('/api/brews/7')
      .flush(null, { status: 500, statusText: 'Internal Server Error' });
    await harness.fixture.whenStable();

    http.expectNone('/api/brews?sort=NEWEST&page=1');
    expect(element.querySelector('app-brew-form')).not.toBeNull();
    expect(element.querySelector('app-brew-form')!.textContent).toContain(
      'Couldn’t save your brew',
    );
    expect(cardNames(element)).toEqual(['Kenyan Morning']);
    expect(toaster.show).not.toHaveBeenCalled();
  });
});

// BREW-132: focus after the brew form closes (R53)

describe('JournalPage focus after the brew form closes', () => {
  let http: HttpTestingController;
  const RELOAD = '/api/brews?sort=NEWEST&page=1';

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAppInitializer(registerIcons),
        provideDateFnsAdapter(BREWLOG_DATE_FORMATS),
        { provide: MAT_DATE_LOCALE, useValue: enGB },
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: Toaster, useValue: { show: vi.fn() } },
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function listOf(...items: Brew[]): BrewPage {
    return { items, page: 1, totalPages: 1, matchingCount: items.length, totalCount: items.length };
  }

  async function openJournal(list: BrewPage): Promise<{
    harness: RouterTestingHarness;
    element: HTMLElement;
    loader: HarnessLoader;
  }> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne(RELOAD).flush(list);
    await harness.fixture.whenStable();
    return {
      harness,
      element: harness.fixture.nativeElement,
      loader: TestbedHarnessEnvironment.loader(harness.fixture),
    };
  }

  async function flushMethods(harness: RouterTestingHarness): Promise<void> {
    await harness.fixture.whenStable();
    for (const request of http.match('/api/methods')) {
      request.flush(METHODS);
    }
    await harness.fixture.whenStable();
  }

  // Opens the edit form from a card's Actions menu, as the edit describe above does.
  async function openEditFrom(
    list: BrewPage,
    name: string,
  ): Promise<{ harness: RouterTestingHarness; element: HTMLElement; loader: HarnessLoader }> {
    const opened = await openJournal(list);
    const menu = await opened.loader.getHarness(
      MatMenuHarness.with({ selector: `[aria-label="Actions for ${name}"]` }),
    );
    await menu.open();
    await menu.clickItem({ text: 'Edit brew' });
    await flushMethods(opened.harness);
    return opened;
  }

  function openKenyanMorningEdit(): Promise<{
    harness: RouterTestingHarness;
    element: HTMLElement;
    loader: HarnessLoader;
  }> {
    return openEditFrom(listOf(SAVED), 'Kenyan Morning');
  }

  async function changeRatingAndSave(
    harness: RouterTestingHarness,
    loader: HarnessLoader,
    element: HTMLElement,
  ): Promise<void> {
    element.querySelectorAll<HTMLInputElement>('.rating-input input[type="radio"]')[3].click();
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Save changes' }))).click();
    await harness.fixture.whenStable();
  }

  // The PATCH answers 404 and the reload still lists the brew: the brew-gone state.
  async function goneAfterSave(
    harness: RouterTestingHarness,
    loader: HarnessLoader,
    element: HTMLElement,
  ): Promise<void> {
    await changeRatingAndSave(harness, loader, element);
    http
      .expectOne('/api/brews/7')
      .flush({ code: 'BREW_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await harness.fixture.whenStable();
    http.expectOne(RELOAD).flush(listOf(SAVED));
    await harness.fixture.whenStable();
  }

  async function saveNewBrew(
    harness: RouterTestingHarness,
    loader: HarnessLoader,
    element: HTMLElement,
  ): Promise<void> {
    await fillValid(loader, element);
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Add to journal' }))).click();
    http.expectOne('/api/brews').flush(SAVED, { status: 201, statusText: 'Created' });
    await harness.fixture.whenStable();
  }

  async function expectFocusOn(target: () => Element): Promise<void> {
    await vi.waitFor(() => expect(document.activeElement).toBe(target()));
    expect(document.activeElement).not.toBe(document.body);
  }

  const kenyanMenu = (element: HTMLElement): HTMLElement =>
    must(element, '[aria-label="Actions for Kenyan Morning"]');

  describe('happy path', () => {
    it("Cancel on the edit form from the card menu returns focus to that card's Actions button", async () => {
      const { element, loader } = await openKenyanMorningEdit();

      await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();

      await expectFormClosed(element);
      await expectFocusOn(() => kenyanMenu(element));
    });

    it("the × Close without saving returns focus to the card's Actions button", async () => {
      const { element, loader } = await openKenyanMorningEdit();

      await (
        await loader.getHarness(
          MatButtonHarness.with({ selector: '[aria-label="Close without saving"]' }),
        )
      ).click();

      await expectFormClosed(element);
      await expectFocusOn(() => kenyanMenu(element));
    });

    it("Esc closes the edit form and returns focus to the card's Actions button", async () => {
      const { element, loader } = await openKenyanMorningEdit();

      await (await (await field(loader, '#name')).host()).sendKeys(TestKey.ESCAPE);

      await expectFormClosed(element);
      await expectFocusOn(() => kenyanMenu(element));
    });

    it("a backdrop click with nothing changed returns focus to the card's Actions button", async () => {
      const { element } = await openKenyanMorningEdit();

      must(element, '.mat-drawer-backdrop').click();

      await expectFormClosed(element);
      await expectFocusOn(() => kenyanMenu(element));
    });

    it("Discard after a change returns focus to the card's Actions button", async () => {
      const { element, loader } = await openKenyanMorningEdit();
      await (await field(loader, '#origin')).setValue('Nyeri');
      await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
      await (await loader.getHarness(MatButtonHarness.with({ text: 'Discard' }))).click();

      await expectFormClosed(element);
      await expectFocusOn(() => kenyanMenu(element));
    });

    it("a save whose reload lists the brew again focuses the re-rendered card's Actions button", async () => {
      const { harness, element, loader } = await openKenyanMorningEdit();
      await changeRatingAndSave(harness, loader, element);
      http.expectOne('/api/brews/7').flush({ ...SAVED, rating: 4 });
      await harness.fixture.whenStable();
      http.expectOne(RELOAD).flush(listOf({ ...SAVED, rating: 4 }));
      await harness.fixture.whenStable();

      await expectFormClosed(element);
      await expectFocusOn(() => kenyanMenu(element));
    });

    it('Cancel focuses the Actions button of the edited card, not the first card', async () => {
      const { element, loader } = await openEditFrom(listOf(brewAt(1), brewAt(2)), 'Brew 2');

      await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();

      await expectFormClosed(element);
      await expectFocusOn(() => must(element, '[aria-label="Actions for Brew 2"]'));
    });

    it('saving the first brew from "+ Log your first brew" focuses the heading once the list reloads', async () => {
      const { harness, element, loader } = await openJournal(empty());
      const trigger = buttonWithText(element, 'Log your first brew');
      trigger.focus();
      await (
        await loader.getHarness(MatButtonHarness.with({ text: 'Log your first brew' }))
      ).click();
      await flushMethods(harness);
      await saveNewBrew(harness, loader, element);
      http.expectOne(RELOAD).flush(listOf(SAVED));
      await harness.fixture.whenStable();

      await expectFormClosed(element);
      await expectFocusOn(() => must(element, 'h1'));
    });

    it('(guard) saving a brew from "+ Add brew" returns focus to "+ Add brew"', async () => {
      const { harness, element, loader } = await openJournal(threeBrews());
      const trigger = buttonWithText(element, 'Add brew');
      trigger.focus();
      await (await loader.getHarness(MatButtonHarness.with({ text: 'Add brew' }))).click();
      await flushMethods(harness);
      await saveNewBrew(harness, loader, element);
      http.expectOne(RELOAD).flush(listOf(SAVED));
      await harness.fixture.whenStable();

      await expectFormClosed(element);
      await expectFocusOn(() => buttonWithText(element, 'Add brew'));
    });

    it('(guard) Cancel on the form opened from "+ Add brew" focuses "+ Add brew", not the heading', async () => {
      const { harness, element, loader } = await openJournal(threeBrews());
      const trigger = buttonWithText(element, 'Add brew');
      trigger.focus();
      await (await loader.getHarness(MatButtonHarness.with({ text: 'Add brew' }))).click();
      await flushMethods(harness);

      await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();

      await expectFormClosed(element);
      await expectFocusOn(() => trigger);
      expect(document.activeElement).not.toBe(must(element, 'h1'));
    });

    it('(guard) saving from the FAB returns focus to the FAB', async () => {
      const { harness, element, loader } = await openJournal(threeBrews());
      const fab = showFab(element);
      fab.focus();
      await (
        await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Add brew"]' }))
      ).click();
      await flushMethods(harness);
      await saveNewBrew(harness, loader, element);
      http.expectOne(RELOAD).flush(listOf(SAVED));
      await harness.fixture.whenStable();

      await expectFormClosed(element);
      await expectFocusOn(() => fab);
    });
  });

  describe('negative', () => {
    it('a save whose reload no longer lists the brew focuses the heading', async () => {
      const { harness, element, loader } = await openKenyanMorningEdit();
      await changeRatingAndSave(harness, loader, element);
      http.expectOne('/api/brews/7').flush(SAVED);
      await harness.fixture.whenStable();
      http.expectOne(RELOAD).flush(threeBrews());
      await harness.fixture.whenStable();

      await expectFormClosed(element);
      await expectFocusOn(() => must(element, 'h1'));
    });

    it('a save whose reload fails shows "We couldn’t load your brews" and focuses the heading', async () => {
      const { harness, element, loader } = await openKenyanMorningEdit();
      await changeRatingAndSave(harness, loader, element);
      http.expectOne('/api/brews/7').flush(SAVED);
      await harness.fixture.whenStable();
      http.expectOne(RELOAD).flush(null, { status: 500, statusText: 'Server Error' });
      await harness.fixture.whenStable();

      await expectFormClosed(element);
      expect(element.textContent).toContain('We couldn’t load your brews');
      await expectFocusOn(() => must(element, 'h1'));
    });

    it("Close in the brew-gone state focuses the heading, not the card's Actions button", async () => {
      const { harness, element, loader } = await openKenyanMorningEdit();
      await goneAfterSave(harness, loader, element);

      await (await loader.getHarness(MatButtonHarness.with({ text: 'Close' }))).click();

      await expectFormClosed(element);
      await expectFocusOn(() => must(element, 'h1'));
    });

    it('a successful "Save as new brew" in the brew-gone state focuses the heading', async () => {
      const { harness, element, loader } = await openKenyanMorningEdit();
      await goneAfterSave(harness, loader, element);
      await (await loader.getHarness(MatButtonHarness.with({ text: 'Save as new brew' }))).click();
      http
        .expectOne('/api/brews')
        .flush({ ...SAVED, id: 9 }, { status: 201, statusText: 'Created' });
      await harness.fixture.whenStable();
      http.expectOne(RELOAD).flush(listOf({ ...SAVED, id: 9 }));
      await harness.fixture.whenStable();

      await expectFormClosed(element);
      await expectFocusOn(() => must(element, 'h1'));
    });
  });

  describe('brew detail', () => {
    const ANOTHER = brewAt(2);

    function detailButton(text: string): HTMLButtonElement {
      return buttonWithText(document.body, text);
    }

    function detailClose(): HTMLButtonElement {
      const close = document.querySelector<HTMLButtonElement>(
        'mat-dialog-container button[aria-label="Close"]',
      );
      if (!close) {
        throw new Error('no × "Close" in the dialog');
      }
      return close;
    }

    function pressEscape(): void {
      // CDK's dialog reads keyCode, which the KeyboardEvent constructor doesn't set from key
      const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
      Object.defineProperty(event, 'keyCode', { value: 27 });
      must(document.body, 'mat-dialog-container').dispatchEvent(event);
    }

    async function waitForDialogClosed(): Promise<void> {
      await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).toBeNull());
    }

    function toastShow(): Mock {
      return (TestBed.inject(Toaster) as unknown as { show: Mock }).show;
    }

    // Clicks the card's name button, which opens the detail dialog.
    async function openDetailFrom(
      list: BrewPage,
      name: string,
    ): Promise<{ harness: RouterTestingHarness; element: HTMLElement; loader: HarnessLoader }> {
      const opened = await openJournal(list);
      const nameButton = buttonWithText(opened.element, name);
      nameButton.focus();
      nameButton.click();
      await opened.harness.fixture.whenStable();
      return opened;
    }

    // The detail opened from Kenyan Morning's name button, then "Edit brew" clicked.
    async function openEditFromDetail(): Promise<{
      harness: RouterTestingHarness;
      element: HTMLElement;
      loader: HarnessLoader;
    }> {
      const opened = await openDetailFrom(listOf(SAVED), 'Kenyan Morning');
      detailButton('Edit brew').click();
      await flushMethods(opened.harness);
      return opened;
    }

    // The detail opened from Kenyan Morning's name button, then "Delete" and "Delete brew" in the dialog.
    async function openDeleteFromDetail(): Promise<{
      harness: RouterTestingHarness;
      element: HTMLElement;
      loader: HarnessLoader;
    }> {
      const opened = await openDetailFrom(listOf(SAVED), 'Kenyan Morning');
      detailButton('Delete').click();
      await vi.waitFor(() =>
        expect(document.querySelector('mat-dialog-container')?.textContent).toContain(
          'Delete this brew?',
        ),
      );
      return opened;
    }

    describe('happy path', () => {
      it('a click on a card opens the detail with its brew', async () => {
        await openDetailFrom(listOf(SAVED), 'Kenyan Morning');

        await vi.waitFor(() =>
          expect(document.querySelector('mat-dialog-container')?.textContent).toContain(
            'Pour Over',
          ),
        );
        expect(document.querySelector('mat-dialog-container')?.textContent).toContain(
          'Kenyan Morning',
        );
      });

      it('Edit brew in the detail opens the edit form for that brew', async () => {
        const { element } = await openEditFromDetail();

        await vi.waitFor(() => {
          expect(document.activeElement).toBe(element.querySelector('app-brew-form #name'));
        });
        expect((element.querySelector('app-brew-form #name') as HTMLInputElement).value).toBe(
          'Kenyan Morning',
        );
      });

      it('Delete in the detail opens "Delete this brew?"', async () => {
        await openDeleteFromDetail();

        expect(document.querySelector('mat-dialog-container')?.textContent).toContain(
          'Delete this brew?',
        );
      });

      it('the detail opens with focus on × Close, and Esc returns focus to the card name button', async () => {
        const { element } = await openDetailFrom(listOf(SAVED), 'Kenyan Morning');

        await vi.waitFor(() => expect(document.activeElement).toBe(detailClose()));
        pressEscape();

        await waitForDialogClosed();
        await expectFocusOn(() => buttonWithText(element, 'Kenyan Morning'));
      });

      it("× Close on the detail of the second card returns focus to the second card's name button", async () => {
        const { element } = await openDetailFrom(listOf(SAVED, ANOTHER), 'Brew 2');

        await vi.waitFor(() => expect(document.activeElement).toBe(detailClose()));
        detailClose().click();

        await waitForDialogClosed();
        await expectFocusOn(() => buttonWithText(element, 'Brew 2'));
      });

      it('the detail pane is 640 px wide and at most the screen wide', async () => {
        await openDetailFrom(listOf(SAVED), 'Kenyan Morning');

        await vi.waitFor(() =>
          expect(document.querySelector('mat-dialog-container')).not.toBeNull(),
        );
        const pane = must(document.body, 'mat-dialog-container').closest<HTMLElement>(
          '.cdk-overlay-pane',
        );
        expect(pane?.style.width).toBe('640px');
        expect(pane?.style.maxWidth).toBe('100vw');
      });
    });

    describe('negative', () => {
      it('the ⋮ "Actions for Kenyan Morning" opens its menu and not the detail', async () => {
        const { loader } = await openJournal(listOf(SAVED));
        const menu = await loader.getHarness(
          MatMenuHarness.with({ selector: '[aria-label="Actions for Kenyan Morning"]' }),
        );

        await menu.open();

        expect(await menu.isOpen()).toBe(true);
        expect(document.querySelector('mat-dialog-container')).toBeNull();
      });

      it('the detail opens with × Close as its only [cdkFocusInitial] and "Edit brew" without focus', async () => {
        await openDetailFrom(listOf(SAVED), 'Kenyan Morning');

        await vi.waitFor(() => expect(document.activeElement).toBe(detailClose()));
        const focusInitial = document.querySelectorAll('mat-dialog-container [cdkFocusInitial]');
        expect(focusInitial).toHaveLength(1);
        expect(focusInitial[0]).toBe(detailClose());
        expect(document.activeElement).not.toBe(detailButton('Edit brew'));
      });
    });

    describe('focus after the edit form opened from the detail', () => {
      it('Cancel on the edit form returns focus to the name button, not to the ⋮ menu', async () => {
        const { element, loader } = await openEditFromDetail();

        await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();

        await expectFormClosed(element);
        await expectFocusOn(() => buttonWithText(element, 'Kenyan Morning'));
      });

      it('a save with a changed rating focuses the re-rendered name button', async () => {
        const { harness, element, loader } = await openEditFromDetail();
        await changeRatingAndSave(harness, loader, element);
        http.expectOne('/api/brews/7').flush({ ...SAVED, rating: 4 });
        await harness.fixture.whenStable();
        http.expectOne(RELOAD).flush(listOf({ ...SAVED, rating: 4 }));
        await harness.fixture.whenStable();

        await expectFocusOn(() => buttonWithText(element, 'Kenyan Morning'));
      });

      it('a save whose reload no longer lists the brew focuses the heading, not the body', async () => {
        const { harness, element, loader } = await openEditFromDetail();
        await changeRatingAndSave(harness, loader, element);
        http.expectOne('/api/brews/7').flush({ ...SAVED, rating: 4 });
        await harness.fixture.whenStable();
        http.expectOne(RELOAD).flush(threeBrews());
        await harness.fixture.whenStable();

        await expectFocusOn(() => must(element, 'h1'));
      });
    });

    describe('focus after a delete from the detail', () => {
      it('a deleted brew (204) focuses the heading', async () => {
        const { harness, element } = await openDeleteFromDetail();
        detailButton('Delete brew').click();
        http
          .expectOne({ method: 'DELETE', url: '/api/brews/7' })
          .flush(null, { status: 204, statusText: 'No Content' });
        await harness.fixture.whenStable();
        http.expectOne(RELOAD).flush(threeBrews());
        await harness.fixture.whenStable();

        await expectFocusOn(() => must(element, 'h1'));
      });

      it('a brew already gone (404) focuses the heading and shows the "no longer exists" toast', async () => {
        const { harness, element } = await openDeleteFromDetail();
        detailButton('Delete brew').click();
        http
          .expectOne({ method: 'DELETE', url: '/api/brews/7' })
          .flush({ code: 'BREW_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
        await harness.fixture.whenStable();
        http.expectOne(RELOAD).flush(threeBrews());
        await harness.fixture.whenStable();

        await expectFocusOn(() => must(element, 'h1'));
        expect(toastShow()).toHaveBeenCalledWith('This brew no longer exists', 'alert');
      });

      it('"Keep brew" returns focus to the name button and does not reload the list', async () => {
        const { harness, element } = await openDeleteFromDetail();
        detailButton('Keep brew').click();

        await waitForDialogClosed();
        await harness.fixture.whenStable();
        await expectFocusOn(() => buttonWithText(element, 'Kenyan Morning'));
        http.expectNone(RELOAD);
      });

      it('a failed delete (503) and Esc return focus to the name button and do not reload the list', async () => {
        const { harness, element } = await openDeleteFromDetail();
        detailButton('Delete brew').click();
        http
          .expectOne({ method: 'DELETE', url: '/api/brews/7' })
          .flush({}, { status: 503, statusText: 'Service Unavailable' });
        await harness.fixture.whenStable();
        await vi.waitFor(() =>
          expect(document.body.textContent).toContain('Couldn’t delete this brew'),
        );

        pressEscape();

        await waitForDialogClosed();
        await expectFocusOn(() => buttonWithText(element, 'Kenyan Morning'));
        http.expectNone(RELOAD);
      });
    });
  });
});

describe('JournalPage delete a brew', () => {
  let http: HttpTestingController;
  let toaster: { show: Mock };
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAppInitializer(registerIcons),
        provideDateFnsAdapter(BREWLOG_DATE_FORMATS),
        { provide: MAT_DATE_LOCALE, useValue: enGB },
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: Toaster, useValue: { show: vi.fn() } },
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    toaster = TestBed.inject(Toaster) as unknown as { show: Mock };
    router = TestBed.inject(Router);
  });

  const BREW_37: Brew = { ...SAVED, id: 37 };
  const LIST = (page: number): string => `/api/brews?sort=NEWEST&page=${page}`;
  const DELETE_37 = { method: 'DELETE', url: '/api/brews/37' };

  function answer(items: Brew[], pageNumber: number, totalPages: number, total: number): BrewPage {
    return {
      items,
      page: pageNumber,
      totalPages,
      matchingCount: total,
      totalCount: total,
    };
  }

  function twelveBrews(firstId: number): Brew[] {
    return Array.from({ length: 12 }, (_, i) => brewAt(firstId + i));
  }

  async function openJournal(
    url: string,
    first: BrewPage,
  ): Promise<{ harness: RouterTestingHarness; element: HTMLElement; loader: HarnessLoader }> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, JournalPage);
    await answerMethods(http, harness);
    http.expectOne(LIST(first.page)).flush(first);
    await harness.fixture.whenStable();
    return {
      harness,
      element: harness.fixture.nativeElement,
      loader: TestbedHarnessEnvironment.loader(harness.fixture),
    };
  }

  async function chooseDeleteFor(loader: HarnessLoader, name: string): Promise<void> {
    const menu = await loader.getHarness(
      MatMenuHarness.with({ selector: `[aria-label="Actions for ${name}"]` }),
    );
    await menu.open();
    await menu.clickItem({ text: 'Delete brew' });
  }

  function dialog(): HTMLElement {
    return must(document.body, 'mat-dialog-container');
  }

  async function settle(harness: RouterTestingHarness): Promise<void> {
    await harness.fixture.whenStable();
  }

  function pressEscape(): void {
    // CDK's dialog reads keyCode, which the KeyboardEvent constructor doesn't set from key
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    Object.defineProperty(event, 'keyCode', { value: 27 });
    dialog().dispatchEvent(event);
  }

  function clickBackdrop(): void {
    must(document.body, '.cdk-overlay-dark-backdrop').click();
  }

  async function expectFocusOn(target: () => Element): Promise<void> {
    await vi.waitFor(() => expect(document.activeElement).toBe(target()));
    expect(document.activeElement).not.toBe(document.body);
  }

  describe('happy path', () => {
    it('Delete brew on page 4 with 204 shows "Brew deleted", reloads page 4, then page 3 when page 4 is empty, and the URL moves to page 3', async () => {
      const { harness, loader } = await openJournal('/journal?page=4', answer([BREW_37], 4, 4, 37));
      const navigate = vi.spyOn(router, 'navigate');
      await chooseDeleteFor(loader, 'Kenyan Morning');
      buttonWithText(dialog(), 'Delete brew').click();
      await settle(harness);
      http.expectOne(DELETE_37).flush(null, { status: 204, statusText: 'No Content' });
      await settle(harness);

      await vi.waitFor(() => expect(toaster.show).toHaveBeenCalledWith('Brew deleted'));
      http.expectOne(LIST(4)).flush(answer([], 4, 3, 36));
      await settle(harness);
      http.expectOne(LIST(3)).flush(answer(twelveBrews(100), 3, 3, 36));
      await settle(harness);

      await vi.waitFor(() => expect(router.url).toBe('/journal?page=3'));
      expect(navigate).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith([], {
        queryParams: { page: 3 },
        replaceUrl: true,
        scroll: 'manual',
      });
    });

    it('Delete brew on page 4 when every brew is gone steps back to page 3 and replaces the URL entry', async () => {
      const { harness, loader } = await openJournal('/journal?page=4', answer([BREW_37], 4, 4, 37));
      const navigate = vi.spyOn(router, 'navigate');
      await chooseDeleteFor(loader, 'Kenyan Morning');
      buttonWithText(dialog(), 'Delete brew').click();
      await settle(harness);
      http.expectOne(DELETE_37).flush(null, { status: 204, statusText: 'No Content' });
      await settle(harness);

      await vi.waitFor(() => expect(toaster.show).toHaveBeenCalledWith('Brew deleted'));
      http.expectOne(LIST(4)).flush(answer([], 4, 0, 0));
      await settle(harness);
      http.expectOne(LIST(3)).flush(answer([], 3, 0, 0));
      await settle(harness);

      await vi.waitFor(() => expect(router.url).toBe('/journal?page=3'));
      expect(navigate).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith([], {
        queryParams: { page: 3 },
        replaceUrl: true,
        scroll: 'manual',
      });
    });

    it('Delete brew on page 2 reloads page 2 and keeps the URL on page 2', async () => {
      const { harness, loader } = await openJournal(
        '/journal?page=2',
        answer(twelveBrews(1), 2, 2, 24),
      );
      const navigate = vi.spyOn(router, 'navigate');
      await chooseDeleteFor(loader, 'Brew 1');
      buttonWithText(dialog(), 'Delete brew').click();
      await settle(harness);
      http
        .expectOne({ method: 'DELETE', url: '/api/brews/1' })
        .flush(null, { status: 204, statusText: 'No Content' });
      await vi.waitFor(() => expect(toaster.show).toHaveBeenCalledWith('Brew deleted'));

      http.expectOne(LIST(2)).flush(answer(twelveBrews(13).slice(0, 11), 2, 2, 23));
      await settle(harness);

      expect(navigate).not.toHaveBeenCalled();
      expect(router.url).toBe('/journal?page=2');
    });

    it('the card\'s "Delete brew" opens "Delete this brew?" as an alertdialog with focus on "Keep brew"', async () => {
      const { harness, loader } = await openJournal('/journal', answer([BREW_37], 1, 1, 1));
      await chooseDeleteFor(loader, 'Kenyan Morning');
      await settle(harness);

      expect(dialog().getAttribute('role')).toBe('alertdialog');
      expect(dialog().textContent).toContain('Delete this brew?');
      await expectFocusOn(() => buttonWithText(dialog(), 'Keep brew'));
    });

    it('marks "Delete this brew?" as a modal alertdialog named by its title and described by its text', async () => {
      const { harness, loader } = await openJournal('/journal', answer([BREW_37], 1, 1, 1));
      await chooseDeleteFor(loader, 'Kenyan Morning');
      await settle(harness);

      expect(dialog().getAttribute('role')).toBe('alertdialog');
      expect(dialog().getAttribute('aria-modal')).toBe('true');
      expect(dialog().getAttribute('aria-labelledby')).toBe('del-title');
      expect(dialog().getAttribute('aria-describedby')).toBe('del-desc');
    });

    it('gives the title and the text the ids the dialog names and describes itself by', async () => {
      const { harness, loader } = await openJournal('/journal', answer([BREW_37], 1, 1, 1));
      await chooseDeleteFor(loader, 'Kenyan Morning');
      await settle(harness);

      const title = document.getElementById('del-title');
      expect(title?.tagName).toBe('H2');
      expect(dialog().contains(title)).toBe(true);
      expect(title?.classList.contains('mat-mdc-dialog-title')).toBe(true);
      expect(title?.classList.contains('t-headline-md')).toBe(true);
      expect(title?.textContent?.trim()).toBe('Delete this brew?');

      const text = document.getElementById('del-desc');
      expect(text?.tagName).toBe('P');
      expect(dialog().contains(text)).toBe(true);
      expect(text?.textContent?.trim()).toBe(
        'It will be permanently removed from your journal. This can’t be undone.',
      );
    });

    it('does not give the delete dialog an aria-label, so the title stays its name', async () => {
      const { harness, loader } = await openJournal('/journal', answer([BREW_37], 1, 1, 1));
      await chooseDeleteFor(loader, 'Kenyan Morning');
      await settle(harness);

      expect(dialog().hasAttribute('aria-label')).toBe(false);
      expect(document.querySelectorAll('#del-title')).toHaveLength(1);
      expect(document.querySelectorAll('#del-desc')).toHaveLength(1);
      expect(dialog().querySelectorAll('.mat-mdc-dialog-title')).toHaveLength(1);
    });

    it('after a 204 on page 1, the list reloads without the brew and focus moves to the heading "Your brews" once it is in', async () => {
      const { harness, element, loader } = await openJournal('/journal', answer([SAVED], 1, 1, 1));
      await chooseDeleteFor(loader, 'Kenyan Morning');
      buttonWithText(dialog(), 'Delete brew').click();
      await settle(harness);
      http.expectOne({ method: 'DELETE', url: '/api/brews/7' }).flush(null, {
        status: 204,
        statusText: 'No Content',
      });
      await vi.waitFor(() => expect(toaster.show).toHaveBeenCalledWith('Brew deleted'));

      const reload = http.expectOne(LIST(1));
      await settle(harness);
      expect(document.activeElement).not.toBe(must(element, 'h1'));
      reload.flush(answer([brewAt(2), brewAt(3)], 1, 1, 2));
      await settle(harness);

      await expectFocusOn(() => must(element, 'h1'));
    });
  });

  describe('negative', () => {
    it('the "Delete this brew?" pane keeps its 480 px width and has no max width', async () => {
      const { loader } = await openJournal('/journal', answer([BREW_37], 1, 1, 1));
      await chooseDeleteFor(loader, 'Kenyan Morning');

      await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).not.toBeNull());
      const pane = must(document.body, 'mat-dialog-container').closest<HTMLElement>(
        '.cdk-overlay-pane',
      );
      expect(pane?.style.width).toBe('480px');
      expect(pane?.style.maxWidth).toBe('');
    });

    it('a 404 closes the dialog with the alert toast "This brew no longer exists", never "Brew deleted", and reloads page 1 with focus on the heading', async () => {
      const { harness, element, loader } = await openJournal('/journal', answer([SAVED], 1, 1, 1));
      await chooseDeleteFor(loader, 'Kenyan Morning');
      buttonWithText(dialog(), 'Delete brew').click();
      await settle(harness);
      http
        .expectOne({ method: 'DELETE', url: '/api/brews/7' })
        .flush({ code: 'BREW_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
      await settle(harness);

      await vi.waitFor(() =>
        expect(toaster.show).toHaveBeenCalledWith('This brew no longer exists', 'alert'),
      );
      expect(toaster.show).toHaveBeenCalledTimes(1);
      expect(toaster.show).not.toHaveBeenCalledWith('Brew deleted');
      http.expectOne(LIST(1)).flush(answer([brewAt(2), brewAt(3)], 1, 1, 2));
      await settle(harness);

      await expectFocusOn(() => must(element, 'h1'));
    });

    it('a 404 on the only brew of page 4 reloads page 4, then page 3, and moves the URL to page 3', async () => {
      const { harness, loader } = await openJournal('/journal?page=4', answer([BREW_37], 4, 4, 37));
      await chooseDeleteFor(loader, 'Kenyan Morning');
      buttonWithText(dialog(), 'Delete brew').click();
      await settle(harness);
      http
        .expectOne(DELETE_37)
        .flush({ code: 'BREW_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
      await vi.waitFor(() =>
        expect(toaster.show).toHaveBeenCalledWith('This brew no longer exists', 'alert'),
      );

      http.expectOne(LIST(4)).flush(answer([], 4, 3, 36));
      await settle(harness);
      http.expectOne(LIST(3)).flush(answer(twelveBrews(100), 3, 3, 36));
      await settle(harness);

      await vi.waitFor(() => expect(router.url).toContain('page=3'));
    });

    it('"Keep brew" sends no DELETE, reloads nothing and shows no toast', async () => {
      const { harness, loader } = await openJournal('/journal', answer([BREW_37], 1, 1, 1));
      await chooseDeleteFor(loader, 'Kenyan Morning');
      buttonWithText(dialog(), 'Keep brew').click();

      await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).toBeNull());
      await settle(harness);
      http.expectNone({ method: 'DELETE' });
      http.expectNone(LIST(1));
      expect(toaster.show).not.toHaveBeenCalled();
    });

    it('before "Delete brew" is used, "Delete brew" has no focus and "Keep brew" is the only [cdkFocusInitial] in the dialog', async () => {
      const { loader } = await openJournal('/journal', answer([BREW_37], 1, 1, 1));
      await chooseDeleteFor(loader, 'Kenyan Morning');

      await expectFocusOn(() => buttonWithText(dialog(), 'Keep brew'));
      expect(document.activeElement).not.toBe(buttonWithText(dialog(), 'Delete brew'));
      const focusInitial = dialog().querySelectorAll('[cdkFocusInitial]');
      expect(focusInitial).toHaveLength(1);
      expect(focusInitial[0]).toBe(buttonWithText(dialog(), 'Keep brew'));
    });

    it('while the DELETE is in flight, Esc and a backdrop click leave the dialog open, and the 204 then closes it with "Brew deleted"', async () => {
      const { harness, loader } = await openJournal('/journal', answer([BREW_37], 1, 1, 1));
      await chooseDeleteFor(loader, 'Kenyan Morning');
      buttonWithText(dialog(), 'Delete brew').click();
      await settle(harness);

      pressEscape();
      clickBackdrop();
      await settle(harness);
      expect(document.querySelector('mat-dialog-container')).not.toBeNull();
      expect(buttonWithText(dialog(), 'Deleting…')).toBeDefined();

      http.expectOne(DELETE_37).flush(null, { status: 204, statusText: 'No Content' });
      await vi.waitFor(() => expect(toaster.show).toHaveBeenCalledWith('Brew deleted'));
    });
  });

  describe('focus after closing without deleting', () => {
    function menuOf(name: string): HTMLElement {
      return must(document.body, `[aria-label="Actions for ${name}"]`);
    }

    async function expectDialogClosed(): Promise<void> {
      await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).toBeNull());
    }

    describe('happy path', () => {
      it('"Keep brew" sends no DELETE, reloads nothing and moves focus to the ⋮ of the card the dialog was opened from', async () => {
        const { harness, loader } = await openJournal('/journal', answer([BREW_37], 1, 1, 1));
        await chooseDeleteFor(loader, 'Kenyan Morning');
        buttonWithText(dialog(), 'Keep brew').click();
        await expectDialogClosed();
        await settle(harness);

        http.expectNone({ method: 'DELETE' });
        http.expectNone(LIST(1));
        await expectFocusOn(() => menuOf('Kenyan Morning'));
      });

      it('Esc closes without a reload and moves focus to the ⋮ "Actions for Kenyan Morning"', async () => {
        const { harness, loader } = await openJournal('/journal', answer([BREW_37], 1, 1, 1));
        await chooseDeleteFor(loader, 'Kenyan Morning');
        pressEscape();
        await expectDialogClosed();
        await settle(harness);

        http.expectNone(LIST(1));
        await expectFocusOn(() => menuOf('Kenyan Morning'));
      });

      it('a backdrop click closes without a reload and moves focus to the ⋮ "Actions for Kenyan Morning"', async () => {
        const { harness, loader } = await openJournal('/journal', answer([BREW_37], 1, 1, 1));
        await chooseDeleteFor(loader, 'Kenyan Morning');
        clickBackdrop();
        await expectDialogClosed();
        await settle(harness);

        http.expectNone(LIST(1));
        await expectFocusOn(() => menuOf('Kenyan Morning'));
      });
    });

    describe('negative', () => {
      it('"Keep brew" on the dialog opened from the second card moves focus to that card\'s ⋮, not the first', async () => {
        const { harness, loader } = await openJournal(
          '/journal',
          answer([BREW_37, brewAt(38)], 1, 1, 2),
        );
        await chooseDeleteFor(loader, 'Brew 38');
        buttonWithText(dialog(), 'Keep brew').click();
        await expectDialogClosed();
        await settle(harness);

        http.expectNone(LIST(1));
        await expectFocusOn(() => menuOf('Brew 38'));
        expect(document.activeElement).not.toBe(menuOf('Kenyan Morning'));
      });

      it('"Keep brew" after a failed DELETE closes without a reload or toast and moves focus to the ⋮ "Actions for Kenyan Morning"', async () => {
        const { harness, loader } = await openJournal('/journal', answer([BREW_37], 1, 1, 1));
        await chooseDeleteFor(loader, 'Kenyan Morning');
        buttonWithText(dialog(), 'Delete brew').click();
        await settle(harness);
        http.expectOne(DELETE_37).flush(null, { status: 503, statusText: 'Service Unavailable' });
        await settle(harness);
        expect(dialog().textContent).toContain('Couldn’t delete this brew');

        buttonWithText(dialog(), 'Keep brew').click();
        await expectDialogClosed();
        await settle(harness);

        http.expectNone(LIST(1));
        expect(toaster.show).not.toHaveBeenCalled();
        await expectFocusOn(() => menuOf('Kenyan Morning'));
      });

      it('Esc after a failed DELETE closes without a reload and moves focus to the ⋮ "Actions for Kenyan Morning"', async () => {
        const { harness, loader } = await openJournal('/journal', answer([BREW_37], 1, 1, 1));
        await chooseDeleteFor(loader, 'Kenyan Morning');
        buttonWithText(dialog(), 'Delete brew').click();
        await settle(harness);
        http.expectOne(DELETE_37).flush(null, { status: 503, statusText: 'Service Unavailable' });
        await settle(harness);
        expect(dialog().textContent).toContain('Couldn’t delete this brew');

        pressEscape();
        await expectDialogClosed();
        await settle(harness);

        http.expectNone(LIST(1));
        await expectFocusOn(() => menuOf('Kenyan Morning'));
      });
    });
  });
});

// a phone-width breakpoint: the toolbar shows Filters and the sheet opens
describe('JournalPage: the brew form in the drawer (R47, R53, R56)', () => {
  let http: HttpTestingController;

  const AERO_PRESS: BrewMethod = {
    id: 4,
    name: 'AeroPress',
    iconKey: 'aeropress',
    predefined: true,
    protected: false,
    position: 4,
    brewCount: 0,
  };
  const MOKA_POT: BrewMethod = {
    id: 5,
    name: 'Moka Pot',
    iconKey: 'moka-pot',
    predefined: true,
    protected: false,
    position: 5,
    brewCount: 0,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAppInitializer(registerIcons),
        provideDateFnsAdapter(BREWLOG_DATE_FORMATS),
        { provide: MAT_DATE_LOCALE, useValue: enGB },
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: Toaster, useValue: { show: vi.fn() } },
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  // opens "+ Add brew" from the journal with three brews, and answers the methods with `methods`
  async function openAddBrew(methods: BrewMethod[]): Promise<{
    harness: RouterTestingHarness;
    element: HTMLElement;
    loader: HarnessLoader;
    trigger: HTMLElement;
  }> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    http.expectOne('/api/methods').flush(methods);
    TestBed.flushEffects();
    await harness.fixture.whenStable();
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(threeBrews());
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(harness.fixture);
    const trigger = buttonWithText(element, 'Add brew');

    trigger.focus();
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Add brew' }))).click();
    await harness.fixture.whenStable();
    return { harness, element, loader, trigger };
  }

  it('"+ Add brew" opens the form in the drawer with focus on Brew name and the store methods, and Cancel closes it with focus on "+ Add brew" (R47, R53)', async () => {
    const { element, loader, trigger } = await openAddBrew([AERO_PRESS, MOKA_POT]);
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(element.querySelector('input[formcontrolname="name"]')),
    );
    expect(element.querySelector('mat-sidenav app-brew-form')).not.toBeNull();

    const select = await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }));
    await select.open();
    const rows: string[] = [];
    for (const option of await select.getOptions()) {
      if (!(await (await option.host()).hasClass('add'))) rows.push(await option.getText());
    }
    expect(rows).toEqual(['AeroPress', 'Moka Pot']);
    await select.close();

    await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
    await expectFormClosed(element);
  });

  it('Escape on the drawer itself closes the untouched form and focuses "+ Add brew" (R53)', async () => {
    const { element, trigger } = await openAddBrew(METHODS);
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(element.querySelector('input[formcontrolname="name"]')),
    );

    escapeOn(must(element, 'mat-sidenav'));

    await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
    await expectFormClosed(element);
  });

  it('with the POST open, Escape on the drawer and a click on its backdrop keep the form open with no "Discard changes?", and the 201 closes it (R56)', async () => {
    const { harness, element, loader } = await openAddBrew(METHODS);
    await fillValid(loader, element);
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Add to journal' }))).click();
    const post = http.expectOne('/api/brews');
    await harness.fixture.whenStable();

    escapeOn(must(element, 'mat-sidenav'));
    await harness.fixture.whenStable();
    expect(must(element, 'mat-sidenav').classList).toContain('mat-drawer-opened');
    expect(element.querySelector('app-brew-form')).not.toBeNull();

    must(element, '.mat-drawer-backdrop').click();
    await harness.fixture.whenStable();
    expect(must(element, 'mat-sidenav').classList).toContain('mat-drawer-opened');
    expect(element.querySelector('app-brew-form')).not.toBeNull();
    expect(element.textContent).not.toContain('Discard changes?');

    post.flush(SAVED, { status: 201, statusText: 'Created' });
    await harness.fixture.whenStable();
    await expectFormClosed(element);
  });

  it('"+ Add brew" clicked twice in a row opens one form, and after Cancel, Edit brew from its card opens one form with that brew (R53, R22)', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    http.expectOne('/api/methods').flush(METHODS);
    TestBed.flushEffects();
    await harness.fixture.whenStable();
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(threeBrews());
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(harness.fixture);
    const trigger = buttonWithText(element, 'Add brew');

    trigger.focus();
    trigger.click();
    trigger.click();
    await harness.fixture.whenStable();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(element.querySelector('input[formcontrolname="name"]')),
    );
    expect(element.querySelectorAll('app-brew-form')).toHaveLength(1);

    await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
    await expectFormClosed(element);

    const menu = await loader.getHarness(
      MatMenuHarness.with({ selector: '[aria-label="Actions for Brew 1"]' }),
    );
    await menu.clickItem({ text: 'Edit brew' });
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(element.querySelectorAll('app-brew-form')).toHaveLength(1));
    expect((element.querySelector('input[formcontrolname="name"]') as HTMLInputElement).value).toBe(
      'Brew 1',
    );
  });

  it('"+ Add brew" clicked as the dirty form is discarded opens one new, empty form that stays, and Escape closes it (R53)', async () => {
    const { harness, element, loader, trigger } = await openAddBrew(METHODS);
    await (await field(loader, '#name')).setValue('Sunday Moka');
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Discard' }))).click();
    trigger.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await harness.fixture.whenStable();

    expect(element.querySelectorAll('app-brew-form')).toHaveLength(1);
    expect(must(element, 'mat-sidenav').classList).toContain('mat-drawer-opened');
    const name = element.querySelector<HTMLInputElement>('input[formcontrolname="name"]')!;
    expect(name.value).toBe('');
    await vi.waitFor(() => expect(document.activeElement).toBe(name));

    escapeOn(must(element, 'mat-sidenav'));
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
    await expectFormClosed(element);
  });

  it('"+ Add brew" clicked after a brew was saved, while the form is closing, opens one new, empty form, and the reloaded list keeps it (R12, R53)', async () => {
    const { harness, element, loader, trigger } = await openAddBrew(METHODS);
    await fillValid(loader, element);
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Add to journal' }))).click();
    const post = http.expectOne('/api/brews');
    await harness.fixture.whenStable();

    post.flush(SAVED, { status: 201, statusText: 'Created' });
    trigger.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await harness.fixture.whenStable();
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(threeBrews());
    await new Promise((resolve) => setTimeout(resolve, 20));
    await harness.fixture.whenStable();

    expect(element.querySelectorAll('app-brew-form')).toHaveLength(1);
    const name = element.querySelector<HTMLInputElement>('input[formcontrolname="name"]')!;
    expect(name.value).toBe('');
    await vi.waitFor(() => expect(document.activeElement).toBe(name));
  });

  it('"+ Add brew" clicked again while the form is open keeps the typed Brew name (R21)', async () => {
    const { harness, element, loader, trigger } = await openAddBrew(METHODS);
    await (await field(loader, '#name')).setValue('Sunday Moka');
    trigger.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await harness.fixture.whenStable();

    expect(element.querySelectorAll('app-brew-form')).toHaveLength(1);
    expect(element.querySelector<HTMLInputElement>('input[formcontrolname="name"]')!.value).toBe(
      'Sunday Moka',
    );
  });
  it('Escape with focus on the page body closes the untouched form and focuses "+ Add brew" (R67, R53)', async () => {
    const { element, trigger } = await openAddBrew(METHODS);
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(element.querySelector('input[formcontrolname="name"]')),
    );

    escapeOnBody();

    await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
    await expectFormClosed(element);
  });

  it('Escape with focus on the page body, with Origin changed, asks "Discard changes?" and keeps the form open (R67, R21)', async () => {
    const { element, loader } = await openAddBrew(METHODS);
    await (await field(loader, '#origin')).setValue('Kenya');

    escapeOnBody();

    await vi.waitFor(() =>
      expect(
        element.querySelector('app-brew-form footer.foot .discard-text')?.textContent?.trim(),
      ).toBe('Discard changes?'),
    );
    expect(element.querySelector('app-brew-form')).not.toBeNull();
  });

  it('with the POST open, Escape on the page body keeps the form open with no "Discard changes?", and after a 503 it asks "Discard changes?" (R67, R56)', async () => {
    const { harness, element, loader } = await openAddBrew(METHODS);
    await fillValid(loader, element);
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Add to journal' }))).click();
    const post = http.expectOne('/api/brews');
    await harness.fixture.whenStable();

    escapeOnBody();
    await harness.fixture.whenStable();
    expect(must(element, 'mat-sidenav').classList).toContain('mat-drawer-opened');
    expect(element.querySelector('app-brew-form')).not.toBeNull();
    expect(element.textContent).not.toContain('Discard changes?');

    post.flush({}, { status: 503, statusText: 'Service Unavailable' });
    await harness.fixture.whenStable();
    escapeOnBody();

    await vi.waitFor(() =>
      expect(
        element.querySelector('app-brew-form footer.foot .discard-text')?.textContent?.trim(),
      ).toBe('Discard changes?'),
    );
    expect(element.querySelector('app-brew-form')).not.toBeNull();
  });

  it('Escape with focus on the page body closes only the open Brew method panel, and the form stays (R67)', async () => {
    const { element, loader } = await openAddBrew(METHODS);
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(element.querySelector('input[formcontrolname="name"]')),
    );
    const select = await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }));
    await select.open();
    (document.activeElement as HTMLElement).blur();

    // CDK's overlay reads keyCode, which the KeyboardEvent constructor doesn't set from key
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    Object.defineProperty(event, 'keyCode', { value: 27 });
    document.body.dispatchEvent(event);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(await select.isOpen()).toBe(false);
    expect(must(element, 'mat-sidenav').classList).toContain('mat-drawer-opened');
    expect(element.querySelector('app-brew-form')).not.toBeNull();
  });
});

const OTHER_METHOD: BrewMethod = {
  id: 99,
  name: 'Other',
  iconKey: 'cup',
  predefined: true,
  protected: true,
  position: 99,
  brewCount: 0,
};
const HOSTED_LIST: BrewMethod[] = [
  {
    id: 1,
    name: 'Espresso',
    iconKey: 'espresso',
    predefined: true,
    protected: false,
    position: 1,
    brewCount: 1,
  },
  {
    id: 2,
    name: 'Pour Over',
    iconKey: 'pour-over',
    predefined: true,
    protected: false,
    position: 2,
    brewCount: 0,
  },
  {
    id: 4,
    name: 'AeroPress',
    iconKey: 'aeropress',
    predefined: true,
    protected: false,
    position: 4,
    brewCount: 0,
  },
  {
    id: 6,
    name: 'Cold Brew',
    iconKey: 'cold-brew',
    predefined: true,
    protected: false,
    position: 6,
    brewCount: 0,
  },
  OTHER_METHOD,
];
const HOSTED_MOKA: BrewMethod = {
  id: 5,
  name: 'Moka Pot',
  iconKey: 'moka-pot',
  predefined: true,
  protected: false,
  position: 5,
  brewCount: 1,
};
const MOKA_BREW: MethodBrew = {
  id: 31,
  name: 'Sunday Moka',
  beanName: 'Santos',
  origin: 'Brazil',
  brewDate: '2026-11-01',
};

describe('JournalPage: the methods dialog hosted in an overlay (R35, R40, R47, R56)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAppInitializer(registerIcons),
        provideDateFnsAdapter(BREWLOG_DATE_FORMATS),
        { provide: MAT_DATE_LOCALE, useValue: enGB },
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: Toaster, useValue: { show: vi.fn() } },
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  async function openJournal(): Promise<RouterTestingHarness> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(threeBrews());
    await harness.fixture.whenStable();
    return harness;
  }

  // the header's "Manage methods" and the dialog's own GET answered with `methods`
  async function openFromHeader(
    harness: RouterTestingHarness,
    methods = [...HOSTED_LIST, HOSTED_MOKA],
  ): Promise<void> {
    buttonWithText(harness.fixture.nativeElement, 'Manage methods').click();
    http.expectOne('/api/methods').flush(methods);
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(dialogEl()?.textContent).toContain('Brew methods'));
  }

  function dialogEl(): HTMLElement | null {
    return document.querySelector<HTMLElement>('mat-dialog-container');
  }

  function trashOf(name: string): HTMLButtonElement {
    const found = document.querySelector<HTMLButtonElement>(`button[aria-label="Delete ${name}"]`);
    if (!found) throw new Error(`no trash for ${name}`);
    return found;
  }

  // Moka Pot's trash clicked and its brews answered: the delete step is open
  async function openMokaStep(harness: RouterTestingHarness): Promise<void> {
    trashOf('Moka Pot').click();
    await harness.fixture.whenStable();
    http.expectOne('/api/methods/5/brews').flush([MOKA_BREW]);
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(dialogEl()?.textContent).toContain('Delete “Moka Pot”?'));
  }

  // the GETs a close sends: the method list and the journal's brews
  function closeRequests(): { methods: TestRequest[]; brews: TestRequest[] } {
    return {
      methods: http.match((request) => request.method === 'GET' && request.url === '/api/methods'),
      brews: http.match(
        (request) => request.method === 'GET' && request.url.startsWith('/api/brews'),
      ),
    };
  }

  it('the header "Manage methods" opens the dialog in an outlet, with focus on × Close; Done closes it and sends both GETs (R47, R40)', async () => {
    const harness = await openJournal();
    await openFromHeader(harness);

    const container = dialogEl()!;
    expect(container.querySelector('app-overlay-outlet + app-methods-dialog')).not.toBeNull();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(container.querySelector('button[aria-label="Close"]')),
    );

    Array.from(container.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent.trim() === 'Done')!
      .click();
    await vi.waitFor(() => expect(dialogEl()).toBeNull());
    expect(document.querySelector('app-methods-dialog')).toBeNull();
    const sent = closeRequests();
    expect(sent.methods).toHaveLength(1);
    expect(sent.brews).toHaveLength(1);
    sent.methods[0].flush(HOSTED_LIST);
    sent.brews[0].flush(threeBrews());
  });

  it('names the dialog "Brew methods", also in the delete step (R42)', async () => {
    const harness = await openJournal();
    await openFromHeader(harness);
    await vi.waitFor(() => expect(dialogEl()!.getAttribute('aria-label')).toBe('Brew methods'));

    await openMokaStep(harness);
    expect(dialogEl()!.getAttribute('aria-label')).toBe('Brew methods');
  });

  it('a backdrop click in the step "Delete “Moka Pot”?" closes the dialog and sends both GETs (R40)', async () => {
    const harness = await openJournal();
    await openFromHeader(harness);
    await openMokaStep(harness);

    must(document.body, '.cdk-overlay-dark-backdrop').click();
    await vi.waitFor(() => expect(dialogEl()).toBeNull());
    const sent = closeRequests();
    expect(sent.methods).toHaveLength(1);
    expect(sent.brews).toHaveLength(1);
    sent.methods[0].flush(HOSTED_LIST);
    sent.brews[0].flush(threeBrews());
  });

  it('closeAll() as Back sends both GETs once, leaves no host and no error (R40)', async () => {
    const harness = await openJournal();
    await openFromHeader(harness);

    TestBed.inject(MatDialog).closeAll();
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(dialogEl()).toBeNull());
    expect(document.querySelector('app-methods-dialog')).toBeNull();
    const sent = closeRequests();
    expect(sent.methods).toHaveLength(1);
    expect(sent.brews).toHaveLength(1);
    sent.methods[0].flush(HOSTED_LIST);
    sent.brews[0].flush(threeBrews());
  });

  it('Esc on the dialog container in the delete step goes back to the list with focus on the trash, and a second one closes the dialog with both GETs; a reopened Esc on the host goes back once and keeps it open (R35, R40)', async () => {
    const harness = await openJournal();
    await openFromHeader(harness);
    await openMokaStep(harness);

    escapeOn(dialogEl()!);
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(document.activeElement).toBe(trashOf('Moka Pot')));
    expect(closeRequests()).toEqual({ methods: [], brews: [] });

    escapeOn(dialogEl()!);
    await vi.waitFor(() => expect(dialogEl()).toBeNull());
    const sent = closeRequests();
    expect(sent.methods).toHaveLength(1);
    expect(sent.brews).toHaveLength(1);
    sent.methods[0].flush(HOSTED_LIST);
    sent.brews[0].flush(threeBrews());
    await harness.fixture.whenStable();

    await openFromHeader(harness);
    await openMokaStep(harness);
    escapeOn(document.querySelector<HTMLElement>('app-methods-dialog')!);
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(document.activeElement).toBe(trashOf('Moka Pot')));
    expect(dialogEl()).not.toBeNull();
    expect(closeRequests()).toEqual({ methods: [], brews: [] });
  });

  it('with the form open, a Cold Brew rename in flight: a backdrop click and Esc on the host and on the dialog container keep the dialog open, the form stays, and no "Discard changes?" appears (R56)', async () => {
    const harness = await openJournal();
    const element: HTMLElement = harness.fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(harness.fixture);
    buttonWithText(element, 'Add brew').click();
    await harness.fixture.whenStable();
    await (await field(loader, '#name')).setValue('Sunday Moka');
    await (
      await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
    ).clickOptions({ text: 'Manage methods…' });
    http.expectOne('/api/methods').flush(HOSTED_LIST);
    await vi.waitFor(() => expect(dialogEl()?.textContent).toContain('Brew methods'));
    await harness.fixture.whenStable();

    dialogEl()!.querySelector<HTMLButtonElement>('button[aria-label="Rename Cold Brew"]')!.click();
    await harness.fixture.whenStable();
    const input = dialogEl()!.querySelector<HTMLInputElement>('#rename')!;
    input.value = 'Cold Brew 2';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await harness.fixture.whenStable();
    const put = http.expectOne({ method: 'PUT', url: '/api/methods/6' });

    must(document.body, '.cdk-overlay-dark-backdrop').click();
    await harness.fixture.whenStable();
    escapeOn(document.querySelector<HTMLElement>('app-methods-dialog')!);
    await harness.fixture.whenStable();
    escapeOn(dialogEl()!);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(dialogEl()).not.toBeNull();
    expect(element.querySelector('app-brew-form')).not.toBeNull();
    expect(element.textContent).not.toContain('Discard changes?');
    put.flush({ ...HOSTED_LIST[3], name: 'Cold Brew 2' });
  });

  it('"Manage methods" clicked twice in a row opens one dialog, and after Esc closes it the next click opens one again (R40)', async () => {
    const harness = await openJournal();
    const button = buttonWithText(harness.fixture.nativeElement, 'Manage methods');
    button.click();
    button.click();
    http.expectOne('/api/methods').flush(HOSTED_LIST);
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(dialogEl()?.textContent).toContain('Brew methods'));
    expect(document.querySelectorAll('app-methods-dialog')).toHaveLength(1);
    expect(document.querySelectorAll('mat-dialog-container')).toHaveLength(1);

    escapeOn(document.querySelector<HTMLElement>('app-methods-dialog')!);
    await vi.waitFor(() => expect(dialogEl()).toBeNull());
    expect(document.querySelector('app-methods-dialog')).toBeNull();
    const sent = closeRequests();
    expect(sent.methods).toHaveLength(1);
    expect(sent.brews).toHaveLength(1);
    sent.methods[0].flush(HOSTED_LIST);
    sent.brews[0].flush(threeBrews());
    await harness.fixture.whenStable();

    buttonWithText(harness.fixture.nativeElement, 'Manage methods').click();
    http.expectOne('/api/methods').flush(HOSTED_LIST);
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(dialogEl()?.textContent).toContain('Brew methods'));
    expect(document.querySelectorAll('app-methods-dialog')).toHaveLength(1);
    expect(document.querySelectorAll('mat-dialog-container')).toHaveLength(1);
    expect(closeRequests()).toEqual({ methods: [], brews: [] });
  });

  it('"Manage methods" clicked while the previous dialog is closing opens one new dialog, and it stays (R40)', async () => {
    const harness = await openJournal();
    await openFromHeader(harness);
    const old = dialogEl()!;

    // no await between the two clicks: the old container is still closing at the second one
    Array.from(old.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent.trim() === 'Done')!
      .click();
    buttonWithText(harness.fixture.nativeElement, 'Manage methods').click();
    expect(old.isConnected).toBe(true);

    const sent = closeRequests();
    expect(sent.methods).toHaveLength(2);
    expect(sent.brews).toHaveLength(1);
    for (const request of sent.methods) {
      if (!request.cancelled) request.flush([...HOSTED_LIST, HOSTED_MOKA]);
    }
    sent.brews[0].flush(threeBrews());

    await vi.waitFor(() => expect(old.isConnected).toBe(false));
    await new Promise((resolve) => setTimeout(resolve, 20));
    await harness.fixture.whenStable();

    expect(document.querySelectorAll('mat-dialog-container')).toHaveLength(1);
    expect(document.querySelectorAll('app-methods-dialog')).toHaveLength(1);
    const container = dialogEl()!;
    expect(container).not.toBe(old);
    expect(container.querySelector('app-methods-dialog')).not.toBeNull();
    expect(closeRequests()).toEqual({ methods: [], brews: [] });
  });

  it('Escape with focus on the page body on the Moka Pot delete step goes back to the list, and after an add it closes the dialog and sends both GETs (R67, R35, R40, R56)', async () => {
    const harness = await openJournal();
    await openFromHeader(harness);
    await vi.waitFor(() =>
      expect(document.querySelector('button[aria-label="Delete Moka Pot"]')).not.toBeNull(),
    );
    await openMokaStep(harness);

    escapeOnBody();

    await vi.waitFor(() => expect(document.activeElement).toBe(trashOf('Moka Pot')));
    expect(dialogEl()).not.toBeNull();

    const loader = TestbedHarnessEnvironment.documentRootLoader(harness.fixture);
    await (
      await loader.getHarness(MatInputHarness.with({ selector: '#new-m' }))
    ).setValue('Chemex');
    document
      .querySelector<HTMLButtonElement>('mat-dialog-container [data-field="add"] button')!
      .click();
    const post = http.expectOne({ method: 'POST', url: '/api/methods' });
    await harness.fixture.whenStable();

    escapeOnBody();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(dialogEl()).not.toBeNull();

    post.flush(
      {
        id: 9,
        name: 'Chemex',
        iconKey: 'cup',
        predefined: false,
        protected: false,
        position: null,
        brewCount: 0,
      },
      { status: 201, statusText: 'Created' },
    );
    await harness.fixture.whenStable();
    escapeOnBody();
    await vi.waitFor(() => expect(dialogEl()).toBeNull());
    const sent = closeRequests();
    expect(sent.methods).toHaveLength(1);
    expect(sent.brews).toHaveLength(1);
  });

  it('Escape with focus on the page body closes only the methods over the form with "Sunday Moka", and the form stays with no "Discard changes?" (R67)', async () => {
    const harness = await openJournal();
    const element: HTMLElement = harness.fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(harness.fixture);
    buttonWithText(element, 'Add brew').click();
    await harness.fixture.whenStable();
    await (await field(loader, '#name')).setValue('Sunday Moka');
    await (
      await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
    ).clickOptions({ text: 'Manage methods…' });
    http.expectOne('/api/methods').flush(HOSTED_LIST);
    await vi.waitFor(() => expect(dialogEl()?.textContent).toContain('Brew methods'));
    await harness.fixture.whenStable();

    escapeOnBody();

    await vi.waitFor(() => expect(dialogEl()).toBeNull());
    expect(must(element, 'mat-sidenav').classList).toContain('mat-drawer-opened');
    expect(element.querySelector('app-brew-form')).not.toBeNull();
    expect(element.querySelector<HTMLInputElement>('input[formcontrolname="name"]')!.value).toBe(
      'Sunday Moka',
    );
    expect(element.textContent).not.toContain('Discard changes?');
  });

  it('Escape on the methods dialog over the untouched form closes only the methods, handled once (R67, R40)', async () => {
    const harness = await openJournal();
    const element: HTMLElement = harness.fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(harness.fixture);
    buttonWithText(element, 'Add brew').click();
    await harness.fixture.whenStable();
    await (
      await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
    ).clickOptions({ text: 'Manage methods…' });
    http.expectOne('/api/methods').flush(HOSTED_LIST);
    await vi.waitFor(() => expect(dialogEl()?.textContent).toContain('Brew methods'));
    await harness.fixture.whenStable();

    escapeOn(document.querySelector<HTMLElement>('app-methods-dialog')!);

    await vi.waitFor(() => expect(dialogEl()).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(must(element, 'mat-sidenav').classList).toContain('mat-drawer-opened');
    expect(element.querySelector('app-brew-form')).not.toBeNull();
  });
});

describe('JournalPage: the methods dialog hosted in an overlay on phone (R42, R47, R56)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAppInitializer(registerIcons),
        provideDateFnsAdapter(BREWLOG_DATE_FORMATS),
        { provide: MAT_DATE_LOCALE, useValue: enGB },
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: Toaster, useValue: { show: vi.fn() } },
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
        { provide: BreakpointObserver, useValue: phoneBreakpoints },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  async function openJournal(): Promise<RouterTestingHarness> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(threeBrews());
    await harness.fixture.whenStable();
    return harness;
  }

  function sheetEl(): HTMLElement | null {
    return document.querySelector<HTMLElement>('mat-bottom-sheet-container');
  }

  it('the header "Manage methods" opens the host in the sheet with focus on × Close and exactly one initial focus target (R42, R47)', async () => {
    const harness = await openJournal();
    must(harness.fixture.nativeElement, 'button[aria-label="Manage methods"]').click();
    http.expectOne('/api/methods').flush(HOSTED_LIST);
    await harness.fixture.whenStable();

    await vi.waitFor(() => expect(sheetEl()?.querySelector('app-methods-dialog')).not.toBeNull());
    expect(document.querySelectorAll('mat-bottom-sheet-container [cdkFocusInitial]')).toHaveLength(
      1,
    );
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(sheetEl()!.querySelector('button[aria-label="Close"]')),
    );
  });

  it('names the sheet "Brew methods" (R42)', async () => {
    const harness = await openJournal();
    must(harness.fixture.nativeElement, 'button[aria-label="Manage methods"]').click();
    http.expectOne('/api/methods').flush(HOSTED_LIST);
    await harness.fixture.whenStable();

    await vi.waitFor(() => expect(sheetEl()?.querySelector('app-methods-dialog')).not.toBeNull());
    await vi.waitFor(() => expect(sheetEl()!.getAttribute('aria-label')).toBe('Brew methods'));
  });

  it('a backdrop tap closes the sheet and sends both GETs, two of /api/methods open (R56)', async () => {
    const harness = await openJournal();
    must(harness.fixture.nativeElement, 'button[aria-label="Manage methods"]').click();
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(sheetEl()).not.toBeNull());

    must(document.body, '.cdk-overlay-backdrop').click();
    await vi.waitFor(() => expect(sheetEl()).toBeNull());
    expect(http.match((request) => request.url === '/api/methods')).toHaveLength(2);
  });

  it('while the add POST is in flight, × and Done are aria-disabled, a backdrop tap and Esc on the host and the sheet keep it open, and after the 201 Esc on the sheet closes it (R56)', async () => {
    const harness = await openJournal();
    must(harness.fixture.nativeElement, 'button[aria-label="Manage methods"]').click();
    http.expectOne('/api/methods').flush(HOSTED_LIST);
    await vi.waitFor(() => expect(sheetEl()?.querySelector('app-methods-dialog')).not.toBeNull());

    const loader = TestbedHarnessEnvironment.documentRootLoader(harness.fixture);
    await (
      await loader.getHarness(MatInputHarness.with({ selector: '#new-m' }))
    ).setValue('Chemex');
    document
      .querySelector<HTMLButtonElement>('mat-bottom-sheet-container [data-field="add"] button')!
      .click();
    const post = http.expectOne({ method: 'POST', url: '/api/methods' });
    await harness.fixture.whenStable();

    expect(
      sheetEl()!.querySelector('button[aria-label="Close"]')!.getAttribute('aria-disabled'),
    ).toBe('true');
    expect(
      Array.from(sheetEl()!.querySelectorAll('button'))
        .find((b) => b.textContent.trim() === 'Done')!
        .getAttribute('aria-disabled'),
    ).toBe('true');

    must(document.body, '.cdk-overlay-backdrop').click();
    escapeOn(sheetEl()!.querySelector<HTMLElement>('app-methods-dialog')!);
    escapeOn(sheetEl()!);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(sheetEl()).not.toBeNull();

    post.flush(
      {
        id: 9,
        name: 'Chemex',
        iconKey: 'cup',
        predefined: false,
        protected: false,
        position: null,
        brewCount: 0,
      },
      { status: 201, statusText: 'Created' },
    );
    await harness.fixture.whenStable();
    escapeOn(sheetEl()!);
    await vi.waitFor(() => expect(sheetEl()).toBeNull());
  });

  it('"Manage methods" tapped twice in a row opens one sheet with one dialog, and Esc on the dialog closes it (R42)', async () => {
    const harness = await openJournal();
    const button = must(harness.fixture.nativeElement, 'button[aria-label="Manage methods"]');
    button.click();
    button.click();
    http.expectOne('/api/methods').flush(HOSTED_LIST);
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(sheetEl()?.querySelector('app-methods-dialog')).not.toBeNull());
    expect(document.querySelectorAll('app-methods-dialog')).toHaveLength(1);
    expect(document.querySelectorAll('mat-bottom-sheet-container')).toHaveLength(1);

    escapeOn(document.querySelector<HTMLElement>('app-methods-dialog')!);
    await vi.waitFor(() => expect(sheetEl()).toBeNull());
    expect(document.querySelector('app-methods-dialog')).toBeNull();
  });

  it('Escape with focus on the page body on the Moka Pot delete step goes back to the list, and after an add it closes the sheet (R67, R35, R56)', async () => {
    const harness = await openJournal();
    must(harness.fixture.nativeElement, 'button[aria-label="Manage methods"]').click();
    http.expectOne('/api/methods').flush([...HOSTED_LIST, HOSTED_MOKA]);
    await vi.waitFor(() => expect(sheetEl()?.querySelector('app-methods-dialog')).not.toBeNull());
    await vi.waitFor(() =>
      expect(document.querySelector('button[aria-label="Delete Moka Pot"]')).not.toBeNull(),
    );

    must(document.body, 'button[aria-label="Delete Moka Pot"]').click();
    await harness.fixture.whenStable();
    http.expectOne('/api/methods/5/brews').flush([MOKA_BREW]);
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(sheetEl()?.textContent).toContain('Delete “Moka Pot”?'));

    escapeOnBody();

    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        document.querySelector('button[aria-label="Delete Moka Pot"]'),
      ),
    );
    expect(sheetEl()).not.toBeNull();

    const loader = TestbedHarnessEnvironment.documentRootLoader(harness.fixture);
    await (
      await loader.getHarness(MatInputHarness.with({ selector: '#new-m' }))
    ).setValue('Chemex');
    document
      .querySelector<HTMLButtonElement>('mat-bottom-sheet-container [data-field="add"] button')!
      .click();
    const post = http.expectOne({ method: 'POST', url: '/api/methods' });
    await harness.fixture.whenStable();

    escapeOnBody();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(sheetEl()).not.toBeNull();

    post.flush(
      {
        id: 9,
        name: 'Chemex',
        iconKey: 'cup',
        predefined: false,
        protected: false,
        position: null,
        brewCount: 0,
      },
      { status: 201, statusText: 'Created' },
    );
    await harness.fixture.whenStable();
    escapeOnBody();
    await vi.waitFor(() => expect(sheetEl()).toBeNull());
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

describe('JournalPage on tablet (R42)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAppInitializer(registerIcons),
        provideDateFnsAdapter(BREWLOG_DATE_FORMATS),
        { provide: MAT_DATE_LOCALE, useValue: enGB },
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: Toaster, useValue: { show: vi.fn() } },
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
        { provide: BreakpointObserver, useValue: tabletBreakpoints },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  it('"Filters" opens "Filter & sort" in a bottom sheet, not a dialog (R42)', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
    await harness.fixture.whenStable();

    const filters = Array.from(
      (harness.fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    ).find((button) => (button.textContent ?? '').trim().startsWith('Filters'));
    filters!.click();
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();

    await vi.waitFor(() =>
      expect(document.querySelector('mat-bottom-sheet-container')).not.toBeNull(),
    );
    expect(document.querySelector('mat-bottom-sheet-container')!.textContent).toContain(
      'Filter & sort',
    );
    expect(document.querySelector('mat-dialog-container')).toBeNull();
    document
      .querySelector<HTMLElement>('mat-bottom-sheet-container [aria-label="Close filters"]')!
      .click();
    await vi.waitFor(() => expect(document.querySelector('mat-bottom-sheet-container')).toBeNull());
  });
});

describe('JournalPage on phone', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAppInitializer(registerIcons),
        provideDateFnsAdapter(BREWLOG_DATE_FORMATS),
        { provide: MAT_DATE_LOCALE, useValue: enGB },
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: Toaster, useValue: { show: vi.fn() } },
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
        { provide: BreakpointObserver, useValue: phoneBreakpoints },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  async function openPhoneJournal(): Promise<RouterTestingHarness> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
    await harness.fixture.whenStable();
    return harness;
  }

  function filtersButton(root: HTMLElement): HTMLButtonElement {
    const found = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((button) =>
      (button.textContent ?? '').trim().startsWith('Filters'),
    );
    if (!found) throw new Error('no Filters button in the toolbar');
    return found;
  }

  // the bottom sheet's container is in the document body, not in the page
  const sheetClose = (): HTMLElement | null =>
    document.querySelector<HTMLElement>('mat-bottom-sheet-container [aria-label="Close filters"]');

  it('names the Filter & sort sheet, marks it aria-modal and gives it a brewlog-backdrop backdrop', async () => {
    const harness = await openPhoneJournal();
    filtersButton(harness.fixture.nativeElement).click();
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();

    await vi.waitFor(() =>
      expect(document.querySelector('mat-bottom-sheet-container')).not.toBeNull(),
    );
    const container = document.querySelector('mat-bottom-sheet-container')!;
    expect(container.getAttribute('role')).toBe('dialog');
    expect(container.getAttribute('aria-label')).toBe('Filter & sort');
    expect(container.getAttribute('aria-modal')).toBe('true');
    expect(document.querySelector('.cdk-overlay-backdrop')!.classList).toContain(
      'brewlog-backdrop',
    );
    sheetClose()!.click();
    await vi.waitFor(() => expect(document.querySelector('mat-bottom-sheet-container')).toBeNull());
  });

  it('opens Filter & sort from Filters with focus on × Close filters, and × closes it', async () => {
    const harness = await openPhoneJournal();
    filtersButton(harness.fixture.nativeElement).click();
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();

    expect(document.querySelector('mat-bottom-sheet-container')).not.toBeNull();
    await vi.waitFor(() => expect(document.activeElement).toBe(sheetClose()));

    sheetClose()!.click();
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(document.querySelector('mat-bottom-sheet-container')).toBeNull());
  });

  it('opens the sheet in the brewlog-sheet pane', async () => {
    const harness = await openPhoneJournal();
    filtersButton(harness.fixture.nativeElement).click();
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();

    const container = document.querySelector('.brewlog-sheet mat-bottom-sheet-container');
    expect(container).not.toBeNull();
    expect(container!.querySelector('[aria-label="Close filters"]')).not.toBeNull();

    sheetClose()!.click();
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(document.querySelector('mat-bottom-sheet-container')).toBeNull());
  });

  it('gives the sheet exactly one initial focus target, × Close filters, and not the Method select', async () => {
    const harness = await openPhoneJournal();
    filtersButton(harness.fixture.nativeElement).click();
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();

    const initial = document.querySelectorAll('mat-bottom-sheet-container [cdkFocusInitial]');
    expect(initial).toHaveLength(1);
    expect(initial[0]).toBe(sheetClose());
    await vi.waitFor(() => expect(document.activeElement).toBe(sheetClose()));
    expect(document.activeElement?.id).not.toBe('s-method');
  });

  it.each(['escape', 'body', 'backdrop'] as const)(
    'closes Filter & sort by %s, with nothing sent (R67)',
    async (way) => {
      const harness = await openPhoneJournal();
      filtersButton(harness.fixture.nativeElement).click();
      harness.fixture.detectChanges();
      await harness.fixture.whenStable();
      await vi.waitFor(() => expect(document.activeElement).toBe(sheetClose()));

      closeBy(way);

      await vi.waitFor(() =>
        expect(document.querySelector('mat-bottom-sheet-container')).toBeNull(),
      );
      http.expectNone((request) => request.url.startsWith('/api/'));
    },
  );
  it('keeps the focus on "Clear all" in the "Filter & sort" sheet, which stays on screen (R72)', async () => {
    const harness = await openPhoneJournal();
    filtersButton(harness.fixture.nativeElement).click();
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();
    await vi.waitFor(() =>
      expect(document.querySelector('mat-bottom-sheet-container')).not.toBeNull(),
    );

    const sheet = document.querySelector<HTMLElement>('mat-bottom-sheet-container')!;
    const clearAll = buttonWithText(sheet, 'Clear all');
    clearAll.focus();
    clearAll.click();
    await harness.fixture.whenStable();
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
    TestBed.flushEffects();
    await harness.fixture.whenStable();

    expect(document.activeElement).toBe(clearAll);
  });
});

// BREW-60: the "Brew methods" dialog opened from the journal
describe('JournalPage: Brew methods dialog', () => {
  let http: HttpTestingController;

  const LIST: BrewMethod[] = [
    {
      id: 1,
      name: 'Espresso',
      iconKey: 'espresso',
      predefined: true,
      protected: false,
      position: 1,
      brewCount: 1,
    },
    {
      id: 4,
      name: 'AeroPress',
      iconKey: 'aeropress',
      predefined: true,
      protected: false,
      position: 4,
      brewCount: 0,
    },
    {
      id: 6,
      name: 'Cold Brew',
      iconKey: 'cold-brew',
      predefined: true,
      protected: false,
      position: 6,
      brewCount: 0,
    },
    {
      id: 2,
      name: 'Pour Over',
      iconKey: 'pour-over',
      predefined: true,
      protected: false,
      position: 2,
      brewCount: 14,
    },
    {
      id: 99,
      name: 'Other',
      iconKey: 'cup',
      predefined: true,
      protected: true,
      position: 99,
      brewCount: 0,
    },
  ];
  const ADDED: BrewMethod = {
    id: 9,
    name: 'Chemex',
    iconKey: 'cup',
    predefined: false,
    protected: false,
    position: null,
    brewCount: 0,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAppInitializer(registerIcons),
        provideDateFnsAdapter(BREWLOG_DATE_FORMATS),
        { provide: MAT_DATE_LOCALE, useValue: enGB },
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: Toaster, useValue: { show: vi.fn() } },
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
        { provide: BreakpointObserver, useValue: desktopBreakpoints },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  async function openJournal(): Promise<RouterTestingHarness> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(threeBrews());
    await harness.fixture.whenStable();
    return harness;
  }

  // clicks the header "Manage methods" and answers the dialog's own GET
  async function openDialogFromHeader(harness: RouterTestingHarness): Promise<void> {
    buttonWithText(harness.fixture.nativeElement, 'Manage methods').click();
    http.expectOne('/api/methods').flush(LIST);
    await harness.fixture.whenStable();
  }

  async function openFormFromHeader(harness: RouterTestingHarness): Promise<void> {
    buttonWithText(harness.fixture.nativeElement, 'Add brew').click();
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();
  }

  function dialogEl(): HTMLElement | null {
    return document.querySelector<HTMLElement>('mat-dialog-container');
  }

  function dialogClose(): HTMLElement | null {
    return document.querySelector<HTMLElement>('mat-dialog-container button[aria-label="Close"]');
  }

  describe('opening', () => {
    it('the header "Manage methods" opens "Brew methods"', async () => {
      const harness = await openJournal();

      await openDialogFromHeader(harness);

      await vi.waitFor(() => expect(dialogEl()?.textContent).toContain('Brew methods'));
    });

    it('with the form open, choosing "Manage methods…" opens the dialog and leaves the method unchanged', async () => {
      const harness = await openJournal();
      const loader = TestbedHarnessEnvironment.loader(harness.fixture);
      await openFormFromHeader(harness);
      const method = await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }));
      const before = await method.getValueText();

      await method.clickOptions({ text: 'Manage methods…' });
      http.expectOne('/api/methods').flush(LIST);

      await vi.waitFor(() => expect(dialogEl()?.textContent).toContain('Brew methods'));
      expect(await method.getValueText()).toBe(before);
    });

    it('a method added in the dialog is in the Method filter and the form list, between AeroPress and Cold Brew', async () => {
      const harness = await openJournal();
      const loader = TestbedHarnessEnvironment.documentRootLoader(harness.fixture);
      await openDialogFromHeader(harness);
      await (
        await loader.getHarness(MatInputHarness.with({ selector: '#new-m' }))
      ).setValue('Chemex');
      await (await loader.getHarness(MatButtonHarness.with({ text: 'Add' }))).click();
      http
        .expectOne({ method: 'POST', url: '/api/methods' })
        .flush(ADDED, { status: 201, statusText: 'Created' });
      await harness.fixture.whenStable();
      await (await loader.getHarness(MatButtonHarness.with({ text: 'Done' }))).click();
      await harness.fixture.whenStable();

      const filter = await loader.getHarness(MatSelectHarness.with({ selector: '#f-method' }));
      await filter.open();
      const filterNames = await Promise.all((await filter.getOptions()).map((o) => o.getText()));
      await filter.close();
      const between = (names: string[]): string[] =>
        names.slice(names.indexOf('AeroPress') + 1, names.indexOf('Cold Brew'));
      expect(between(filterNames)).toEqual(['Chemex']);

      await openFormFromHeader(harness);
      const method = await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }));
      await method.open();
      const formNames = await Promise.all((await method.getOptions()).map((o) => o.getText()));
      expect(between(formNames)).toEqual(['Chemex']);
    });
  });

  describe('focus', () => {
    it('the dialog opens with focus on its × Close, the only [cdkFocusInitial]', async () => {
      const harness = await openJournal();

      await openDialogFromHeader(harness);

      await vi.waitFor(() => expect(document.activeElement).toBe(dialogClose()));
      const focusInitial = document.querySelectorAll('mat-dialog-container [cdkFocusInitial]');
      expect(focusInitial).toHaveLength(1);
      expect(focusInitial[0]).toBe(dialogClose());
    });

    it('opened from the form, the dialog also opens with focus on its × Close', async () => {
      const harness = await openJournal();
      const loader = TestbedHarnessEnvironment.loader(harness.fixture);
      await openFormFromHeader(harness);
      const method = await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }));
      await method.clickOptions({ text: 'Manage methods…' });
      http.expectOne('/api/methods').flush(LIST);

      await vi.waitFor(() => expect(document.activeElement).toBe(dialogClose()));
    });

    it('when the list fails to load, the dialog opens with focus on × Close and has no add input', async () => {
      const harness = await openJournal();

      buttonWithText(harness.fixture.nativeElement, 'Manage methods').click();
      http.expectOne('/api/methods').flush(null, { status: 0, statusText: 'Unknown Error' });
      await harness.fixture.whenStable();

      await vi.waitFor(() => expect(document.activeElement).toBe(dialogClose()));
      expect(dialogEl()?.querySelector('#new-m')).toBeNull();
    });

    it('when loaded, the add input does not have focus', async () => {
      const harness = await openJournal();

      await openDialogFromHeader(harness);
      await vi.waitFor(() => expect(document.activeElement).toBe(dialogClose()));

      expect(document.activeElement).not.toBe(dialogEl()?.querySelector('#new-m'));
    });
  });
});

describe('JournalPage: a method deleted in the dialog while the form is open (R40)', () => {
  let http: HttpTestingController;

  const SUNDAY: Brew = {
    ...SAVED,
    id: 7,
    name: 'Sunday Moka',
    method: { id: 5, name: 'Moka Pot', iconKey: 'moka-pot' },
    rating: 4,
  };
  const AERO_BREW: Brew = { ...SUNDAY, method: { id: 1, name: 'AeroPress', iconKey: 'aeropress' } };
  const AEROPRESS: BrewMethod = {
    id: 1,
    name: 'AeroPress',
    iconKey: 'aeropress',
    predefined: true,
    protected: false,
    position: 4,
    brewCount: 0,
  };
  const MOKA: BrewMethod = {
    id: 5,
    name: 'Moka Pot',
    iconKey: 'moka-pot',
    predefined: true,
    protected: false,
    position: 5,
    brewCount: 0,
  };
  const WITH_MOKA: BrewMethod[] = [...METHODS, AEROPRESS, MOKA];
  const WITHOUT_MOKA: BrewMethod[] = [...METHODS, AEROPRESS];
  const DELETE_MOKA = { method: 'POST', url: '/api/methods/5/delete' };
  const BREWS = '/api/brews?sort=NEWEST&page=1';

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAppInitializer(registerIcons),
        provideDateFnsAdapter(BREWLOG_DATE_FORMATS),
        { provide: MAT_DATE_LOCALE, useValue: enGB },
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: Toaster, useValue: { show: vi.fn() } },
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function onePage(brew: Brew): BrewPage {
    return { items: [brew], page: 1, totalPages: 1, matchingCount: 1, totalCount: 1 };
  }

  function isBrewsGet(request: { method: string; url: string }): boolean {
    return request.method === 'GET' && request.url.startsWith('/api/brews');
  }

  function dialogContainer(): HTMLElement {
    return must(document.body, 'mat-dialog-container');
  }

  function dialogButton(text: string): HTMLButtonElement {
    const found = Array.from(dialogContainer().querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent.trim() === text,
    );
    if (!found) {
      throw new Error(`no dialog button "${text}"`);
    }
    return found;
  }

  function isFormOpen(element: HTMLElement): boolean {
    return element.querySelector('mat-sidenav')!.classList.contains('mat-drawer-opened');
  }

  function checkedRating(element: HTMLElement): number {
    const radios = Array.from(
      element.querySelectorAll<HTMLInputElement>('.rating-input input[type="radio"]'),
    );
    return radios.findIndex((radio) => radio.checked) + 1;
  }

  async function openEditOf(brew: Brew): Promise<{
    harness: RouterTestingHarness;
    element: HTMLElement;
    loader: HarnessLoader;
  }> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    http.expectOne('/api/methods').flush(WITH_MOKA);
    TestBed.flushEffects();
    await harness.fixture.whenStable();
    http.expectOne(BREWS).flush(onePage(brew));
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;
    const loader = TestbedHarnessEnvironment.loader(harness.fixture);
    const menu = await loader.getHarness(
      MatMenuHarness.with({ selector: `[aria-label="Actions for ${brew.name}"]` }),
    );
    await menu.open();
    await menu.clickItem({ text: 'Edit brew' });
    await harness.fixture.whenStable();
    for (const request of http.match('/api/methods')) {
      request.flush(WITH_MOKA);
    }
    await harness.fixture.whenStable();
    return { harness, element, loader };
  }

  // "Manage methods…" in the form's method list; the dialog's own GET answered
  async function chooseManageMethods(
    harness: RouterTestingHarness,
    loader: HarnessLoader,
  ): Promise<void> {
    const method = await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }));
    await method.clickOptions({ text: 'Manage methods…' });
    http.expectOne('/api/methods').flush(WITH_MOKA);
    await vi.waitFor(() => expect(dialogContainer().textContent).toContain('Brew methods'));
    await harness.fixture.whenStable();
  }

  // Moka Pot (no brews) deleted in the dialog: its inline panel, "Delete method", 200, the reload
  async function deleteMokaInDialog(harness: RouterTestingHarness): Promise<void> {
    dialogContainer()
      .querySelector<HTMLButtonElement>('button[aria-label="Delete Moka Pot"]')!
      .click();
    await harness.fixture.whenStable();
    dialogButton('Delete method').click();
    await harness.fixture.whenStable();
    http.expectOne(DELETE_MOKA).flush({ reassignedBrewCount: 0 });
    await vi.waitFor(() => http.expectOne('/api/methods').flush(WITHOUT_MOKA));
    await harness.fixture.whenStable();
  }

  async function closeDialogBy(
    how: 'Done' | 'close' | 'Esc' | 'backdrop',
    harness: RouterTestingHarness,
  ): Promise<void> {
    if (how === 'Done') {
      dialogButton('Done').click();
    } else if (how === 'close') {
      dialogContainer().querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click();
    } else if (how === 'Esc') {
      // CDK's dialog reads keyCode, which the KeyboardEvent constructor doesn't set from key
      const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
      Object.defineProperty(event, 'keyCode', { value: 27 });
      dialogContainer().dispatchEvent(event);
    } else {
      must(document.body, '.cdk-overlay-dark-backdrop').click();
    }
    await harness.fixture.whenStable();
  }

  // the close's reload: GET /api/methods and GET /api/brews, answered
  async function answerReloadAfterClose(
    harness: RouterTestingHarness,
    methods: BrewMethod[],
    brew: Brew,
  ): Promise<void> {
    await vi.waitFor(() => http.expectOne('/api/methods').flush(methods));
    await vi.waitFor(() => http.expectOne(isBrewsGet).flush(onePage(brew)));
    await harness.fixture.whenStable();
  }

  async function methodText(loader: HarnessLoader): Promise<string> {
    const method = await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }));
    return method.getValueText();
  }

  describe('happy path', () => {
    it.each(['Done', 'close', 'Esc', 'backdrop'] as const)(
      'Moka Pot deleted in the dialog, closed with %s: both GETs are sent, the form shows "Other" with its name and rating kept (R40)',
      async (how) => {
        const { harness, element, loader } = await openEditOf(SUNDAY);
        await chooseManageMethods(harness, loader);
        await deleteMokaInDialog(harness);

        await closeDialogBy(how, harness);
        await answerReloadAfterClose(harness, WITHOUT_MOKA, SUNDAY);

        expect(await methodText(loader)).toBe('Other');
        expect(await (await field(loader, '#name')).getValue()).toBe('Sunday Moka');
        expect(checkedRating(element)).toBe(4);
      },
    );

    it('the dialog opened from the header with no form open, closed with Esc, sends both GETs (R40)', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/journal', JournalPage);
      http.expectOne('/api/methods').flush(WITH_MOKA);
      TestBed.flushEffects();
      await harness.fixture.whenStable();
      http.expectOne(BREWS).flush(onePage(SUNDAY));
      await harness.fixture.whenStable();
      buttonWithText(harness.fixture.nativeElement, 'Manage methods').click();
      http.expectOne('/api/methods').flush(WITH_MOKA);
      await vi.waitFor(() => expect(dialogContainer().textContent).toContain('Brew methods'));

      await closeDialogBy('Esc', harness);

      await answerReloadAfterClose(harness, WITH_MOKA, SUNDAY);
    });
  });

  describe('negative', () => {
    it('after the switch to "Other" with no edits of the user, Cancel closes the form without "Discard changes?" (R40, R21)', async () => {
      const { harness, element, loader } = await openEditOf(SUNDAY);
      await chooseManageMethods(harness, loader);
      await deleteMokaInDialog(harness);
      await closeDialogBy('Done', harness);
      await answerReloadAfterClose(harness, WITHOUT_MOKA, SUNDAY);

      await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();

      await vi.waitFor(() => expect(isFormOpen(element)).toBe(false));
      expect(element.textContent).not.toContain('Discard changes?');
    });

    it('with the name edited before "Manage methods…", the switch to "Other" keeps the edit, so Cancel asks "Discard changes?" (R40, R21)', async () => {
      const { harness, element, loader } = await openEditOf(SUNDAY);
      await (await field(loader, '#name')).setValue('Sunday Moka 2');
      await chooseManageMethods(harness, loader);
      await deleteMokaInDialog(harness);
      await closeDialogBy('Done', harness);
      await answerReloadAfterClose(harness, WITHOUT_MOKA, SUNDAY);
      expect(await methodText(loader)).toBe('Other');

      await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();

      await vi.waitFor(() => expect(element.textContent).toContain('Discard changes?'));
    });

    it('with AeroPress selected, deleting Moka Pot in the dialog and closing with × keeps AeroPress (R40)', async () => {
      const { harness, loader } = await openEditOf(AERO_BREW);
      await chooseManageMethods(harness, loader);
      await deleteMokaInDialog(harness);

      await closeDialogBy('close', harness);
      await answerReloadAfterClose(harness, WITHOUT_MOKA, AERO_BREW);

      expect(await methodText(loader)).toBe('AeroPress');
    });

    it('with Moka Pot selected, its "Delete method" answered 404 in the dialog and closed with Done keeps the selection, not "Other" (R38, R40)', async () => {
      const { harness, loader } = await openEditOf(SUNDAY);
      await chooseManageMethods(harness, loader);
      dialogContainer()
        .querySelector<HTMLButtonElement>('button[aria-label="Delete Moka Pot"]')!
        .click();
      await harness.fixture.whenStable();
      dialogButton('Delete method').click();
      await harness.fixture.whenStable();
      http
        .expectOne(DELETE_MOKA)
        .flush({ code: 'METHOD_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
      await harness.fixture.whenStable();
      // the dialog's own reload after the gone answer
      for (const request of http.match('/api/methods')) {
        request.flush(WITHOUT_MOKA);
      }
      for (const request of http.match(isBrewsGet)) {
        request.flush(onePage(SUNDAY));
      }
      await harness.fixture.whenStable();

      await closeDialogBy('Done', harness);
      await answerReloadAfterClose(harness, WITHOUT_MOKA, SUNDAY);

      expect(await methodText(loader)).not.toBe('Other');
    });

    it('with Moka Pot selected and nothing deleted, Done keeps the selection "Moka Pot" (R40)', async () => {
      const { harness, loader } = await openEditOf(SUNDAY);
      await chooseManageMethods(harness, loader);

      await closeDialogBy('Done', harness);
      await answerReloadAfterClose(harness, WITH_MOKA, SUNDAY);

      expect(await methodText(loader)).toBe('Moka Pot');
    });
  });
});

describe('JournalPage: the brew form on phone, opened twice (R53)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAppInitializer(registerIcons),
        provideDateFnsAdapter(BREWLOG_DATE_FORMATS),
        { provide: MAT_DATE_LOCALE, useValue: enGB },
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: Toaster, useValue: { show: vi.fn() } },
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
        { provide: BreakpointObserver, useValue: phoneBreakpoints },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  it('the FAB clicked twice in a row opens one form, and Cancel closes it with focus on the FAB (R53)', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    await answerMethods(http, harness);
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(threeBrews());
    await harness.fixture.whenStable();
    const element: HTMLElement = harness.fixture.nativeElement;
    const fab = showFab(element);

    fab.focus();
    fab.click();
    fab.click();
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(document.querySelectorAll('app-brew-form')).toHaveLength(1));

    buttonWithText(document.body, 'Cancel').click();
    await vi.waitFor(() => expect(document.querySelector('app-brew-form')).toBeNull());
    await vi.waitFor(() => expect(document.activeElement).toBe(fab));
  });
});

function configureOverlayTest(breakpoints: unknown): HttpTestingController {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideHttpClient(),
      provideHttpClientTesting(),
      provideAppInitializer(registerIcons),
      provideDateFnsAdapter(BREWLOG_DATE_FORMATS),
      { provide: MAT_DATE_LOCALE, useValue: enGB },
      { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      { provide: Toaster, useValue: { show: vi.fn() } },
      { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
      { provide: BreakpointObserver, useValue: breakpoints },
    ],
  });
  return TestBed.inject(HttpTestingController);
}

// the methods dialog's container (Material's mat-dialog-container), or null
function methodsContainer(): HTMLElement | null {
  return document.querySelector<HTMLElement>('mat-dialog-container');
}

function brewFormName(): string {
  return document.querySelector<HTMLInputElement>('app-brew-form #name')!.value;
}

// the journal with its methods answered, then the create form with Brew name "Sunday Moka"
// and "Moka Pot" selected: from the FAB on phone, from "Add brew" on desktop
async function openJournalForm(
  http: HttpTestingController,
  phone: boolean,
): Promise<RouterTestingHarness> {
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/journal', JournalPage);
  http.expectOne('/api/methods').flush([...HOSTED_LIST, HOSTED_MOKA]);
  TestBed.flushEffects();
  await harness.fixture.whenStable();
  http.expectOne('/api/brews?sort=NEWEST&page=1').flush(threeBrews());
  await harness.fixture.whenStable();
  const element: HTMLElement = harness.fixture.nativeElement;
  if (phone) {
    showFab(element).click();
  } else {
    buttonWithText(element, 'Add brew').click();
  }
  await harness.fixture.whenStable();
  // the sidenav focuses Brew name in a setTimeout: wait for it, or it takes the focus from the methods
  await new Promise((resolve) => setTimeout(resolve, 20));
  const loader = TestbedHarnessEnvironment.documentRootLoader(harness.fixture);
  await (await field(loader, '#name')).setValue('Sunday Moka');
  await (
    await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
  ).clickOptions({ text: 'Moka Pot' });
  await harness.fixture.whenStable();
  return harness;
}

// "Manage methods…" picked in the form's method list; the dialog's own GET answered
async function chooseManageMethods(
  http: HttpTestingController,
  harness: RouterTestingHarness,
): Promise<void> {
  const loader = TestbedHarnessEnvironment.documentRootLoader(harness.fixture);
  await (
    await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
  ).clickOptions({ text: 'Manage methods…' });
  http.expectOne('/api/methods').flush([...HOSTED_LIST, HOSTED_MOKA]);
  await vi.waitFor(() => expect(methodsContainer()?.textContent).toContain('Brew methods'));
  await harness.fixture.whenStable();
}

// "Manage methods…" picked with a pointer: the select's listbox keeps the focus, as a tap does
async function pickManageMethodsByPointer(
  http: HttpTestingController,
  harness: RouterTestingHarness,
): Promise<void> {
  const loader = TestbedHarnessEnvironment.documentRootLoader(harness.fixture);
  const select = await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }));
  await select.open();
  must(document.body, '.mat-mdc-select-panel').focus(); // what a pointer press on an option does
  await select.clickOptions({ text: 'Manage methods…' });
  http.expectOne('/api/methods').flush([...HOSTED_LIST, HOSTED_MOKA]);
  await vi.waitFor(() => expect(methodsContainer()?.textContent).toContain('Brew methods'));
  await vi.waitFor(() =>
    expect(document.activeElement).toBe(must(methodsContainer()!, 'button[aria-label="Close"]')),
  );
  await harness.fixture.whenStable();
}

async function methodValue(harness: RouterTestingHarness): Promise<string> {
  const loader = TestbedHarnessEnvironment.documentRootLoader(harness.fixture);
  return (
    await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
  ).getValueText();
}

describe('JournalPage: the methods over the brew form on phone (R65, R47, R56)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    http = configureOverlayTest(phoneBreakpoints);
  });

  it('"Manage methods…" from the form opens the methods in a mat-dialog-container with the pane class brewlog-sheet-dialog, and the one bottom sheet holds the form, not the methods (R65)', async () => {
    const harness = await openJournalForm(http, true);

    await chooseManageMethods(http, harness);

    const container = methodsContainer()!;
    expect(container.closest('.cdk-overlay-pane')!.classList).toContain('brewlog-sheet-dialog');
    const sheets = document.querySelectorAll('mat-bottom-sheet-container');
    expect(sheets).toHaveLength(1);
    expect(sheets[0].querySelector('app-brew-form')).not.toBeNull();
    expect(sheets[0].querySelector('app-methods-dialog')).toBeNull();
    expect(document.querySelectorAll('mat-dialog-container')).toHaveLength(1);
    expect(container.getAttribute('aria-label')).toBe('Brew methods');
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(container.querySelector('button[aria-label="Close"]')),
    );
    expect(brewFormName()).toBe('Sunday Moka');
  });

  it('"Done" closes the methods, sends both GETs, and the form stays open with its values (R65)', async () => {
    const harness = await openJournalForm(http, true);
    await chooseManageMethods(http, harness);

    buttonWithText(methodsContainer()!, 'Done').click();
    await vi.waitFor(() => expect(methodsContainer()).toBeNull());
    await harness.fixture.whenStable();

    expect(http.match((request) => request.url === '/api/methods')).toHaveLength(1);
    expect(http.match((request) => request.url.startsWith('/api/brews'))).toHaveLength(1);
    expect(brewFormName()).toBe('Sunday Moka');
    expect(await methodValue(harness)).toBe('Moka Pot');
  });

  it('Esc dispatched on the methods container itself closes the methods, sends both GETs and keeps the form (R65)', async () => {
    const harness = await openJournalForm(http, true);
    await chooseManageMethods(http, harness);

    escapeOn(methodsContainer()!);
    await vi.waitFor(() => expect(methodsContainer()).toBeNull());
    await harness.fixture.whenStable();

    expect(http.match((request) => request.url === '/api/methods')).toHaveLength(1);
    expect(http.match((request) => request.url.startsWith('/api/brews'))).toHaveLength(1);
    expect(brewFormName()).toBe('Sunday Moka');
  });

  it('while the add POST is in flight, Esc on the methods container keeps the methods and the form open with no GET, and after the 201 it closes the methods (R56)', async () => {
    const harness = await openJournalForm(http, true);
    await chooseManageMethods(http, harness);
    const loader = TestbedHarnessEnvironment.documentRootLoader(harness.fixture);
    await (
      await loader.getHarness(MatInputHarness.with({ selector: '#new-m' }))
    ).setValue('Chemex');
    methodsContainer()!.querySelector<HTMLButtonElement>('[data-field="add"] button')!.click();
    const post = http.expectOne({ method: 'POST', url: '/api/methods' });
    await harness.fixture.whenStable();

    escapeOn(methodsContainer()!);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(methodsContainer()).not.toBeNull();
    expect(
      http.match((request) => request.method === 'GET' && request.url.startsWith('/api/')),
    ).toHaveLength(0);
    expect(brewFormName()).toBe('Sunday Moka');

    post.flush(
      {
        id: 9,
        name: 'Chemex',
        iconKey: 'cup',
        predefined: false,
        protected: false,
        position: null,
        brewCount: 0,
      },
      { status: 201, statusText: 'Created' },
    );
    await harness.fixture.whenStable();
    escapeOn(methodsContainer()!);
    await vi.waitFor(() => expect(methodsContainer()).toBeNull());
  });

  it.each([
    ['"Done"', (container: HTMLElement) => buttonWithText(container, 'Done').click()],
    [
      '× "Close"',
      (container: HTMLElement) => must(container, 'button[aria-label="Close"]').click(),
    ],
    ['Esc', (container: HTMLElement) => escapeOn(must(container, 'button[aria-label="Close"]'))],
  ])(
    'closing the methods picked by pointer with %s on phone returns the focus to the Brew method select (R47, R65)',
    async (_label, close) => {
      const harness = await openJournalForm(http, true);
      await pickManageMethodsByPointer(http, harness);

      close(methodsContainer()!);
      await vi.waitFor(() => expect(methodsContainer()).toBeNull());

      await vi.waitFor(() =>
        expect(document.activeElement).toBe(document.querySelector('#method-btn')),
      );
      expect(brewFormName()).toBe('Sunday Moka');
    },
  );

  it('a keyboard pick of "Manage methods…" and its "Done" return the focus to the Brew method select on phone (R47, R65)', async () => {
    const harness = await openJournalForm(http, true);
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(document.querySelector('#method-btn')),
    );

    await chooseManageMethods(http, harness);
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(must(methodsContainer()!, 'button[aria-label="Close"]')),
    );

    buttonWithText(methodsContainer()!, 'Done').click();
    await vi.waitFor(() => expect(methodsContainer()).toBeNull());
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(document.querySelector('#method-btn')),
    );
  });

  it('the header "Manage methods" with no form open opens the methods in a mat-bottom-sheet-container, and no overlay pane has brewlog-sheet-dialog (R42, R65)', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/journal', JournalPage);
    http.expectOne('/api/methods').flush([...HOSTED_LIST, HOSTED_MOKA]);
    TestBed.flushEffects();
    await harness.fixture.whenStable();
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(threeBrews());
    await harness.fixture.whenStable();

    must(harness.fixture.nativeElement, 'button[aria-label="Manage methods"]').click();
    http.expectOne('/api/methods').flush([...HOSTED_LIST, HOSTED_MOKA]);
    await vi.waitFor(() =>
      expect(
        document.querySelector('mat-bottom-sheet-container app-methods-dialog'),
      ).not.toBeNull(),
    );
    expect(document.querySelector('.cdk-overlay-pane.brewlog-sheet-dialog')).toBeNull();
  });

  describe('closing the methods over the phone form sheet (R65, R40, R35, R56, R67)', () => {
    const THREE_MOKA_BREWS: MethodBrew[] = [31, 32, 33].map((id) => ({
      ...MOKA_BREW,
      id,
      name: `Moka brew ${id}`,
    }));

    async function typeOrigin(harness: RouterTestingHarness, origin: string): Promise<void> {
      const loader = TestbedHarnessEnvironment.documentRootLoader(harness.fixture);
      await (await field(loader, '#origin')).setValue(origin);
      await harness.fixture.whenStable();
    }

    async function originValue(harness: RouterTestingHarness): Promise<string> {
      const loader = TestbedHarnessEnvironment.documentRootLoader(harness.fixture);
      return (await field(loader, '#origin')).getValue();
    }

    // Moka Pot's trash, and its brews answered: none opens the inline confirm, some the delete step
    async function trashMoka(harness: RouterTestingHarness, brews: MethodBrew[]): Promise<void> {
      methodsContainer()!
        .querySelector<HTMLButtonElement>('button[aria-label="Delete Moka Pot"]')!
        .click();
      await vi.waitFor(() => http.expectOne('/api/methods/5/brews').flush(brews));
      await harness.fixture.whenStable();
    }

    // the last backdrop is the methods dialog's own, above the form sheet's
    function clickDialogBackdrop(): void {
      const backdrops = document.querySelectorAll<HTMLElement>('.cdk-overlay-backdrop');
      backdrops[backdrops.length - 1].click();
    }

    // Moka Pot (no brews) deleted in the dialog: the POST answered 200, then the reload
    async function deleteMokaWithNoBrews(harness: RouterTestingHarness): Promise<void> {
      await trashMoka(harness, []);
      buttonWithText(methodsContainer()!, 'Delete method').click();
      await harness.fixture.whenStable();
      http
        .expectOne({ method: 'POST', url: '/api/methods/5/delete' })
        .flush({ reassignedBrewCount: 0 });
      await vi.waitFor(() => http.expectOne('/api/methods').flush(HOSTED_LIST));
      await harness.fixture.whenStable();
    }

    it('Moka Pot deleted in the dialog, then "Done": the dialog closes, both GETs are sent, and the form keeps "Sunday Moka" and "Kenya" with "Other" selected (R65, R40)', async () => {
      const harness = await openJournalForm(http, true);
      await typeOrigin(harness, 'Kenya');
      await chooseManageMethods(http, harness);
      await deleteMokaWithNoBrews(harness);

      buttonWithText(methodsContainer()!, 'Done').click();
      await vi.waitFor(() => expect(methodsContainer()).toBeNull());
      await harness.fixture.whenStable();

      expect(http.match((r) => r.method === 'GET' && r.url === '/api/methods')).toHaveLength(1);
      expect(http.match((r) => r.method === 'GET' && r.url.startsWith('/api/brews'))).toHaveLength(
        1,
      );
      expect(brewFormName()).toBe('Sunday Moka');
      expect(await originValue(harness)).toBe('Kenya');
      expect(await methodValue(harness)).toBe('Other');
    });

    it('a backdrop click in the list closes only the methods: the form keeps "Sunday Moka" and asks nothing (R65)', async () => {
      const harness = await openJournalForm(http, true);
      await typeOrigin(harness, 'Kenya');
      await chooseManageMethods(http, harness);

      clickDialogBackdrop();
      await vi.waitFor(() => expect(methodsContainer()).toBeNull());
      await harness.fixture.whenStable();

      expect(brewFormName()).toBe('Sunday Moka');
      expect(document.querySelector('mat-bottom-sheet-container app-brew-form')).not.toBeNull();
      expect(document.querySelector('.discard-text')).toBeNull();
    });

    it('a backdrop click in the step "Delete “Moka Pot”?" closes only the methods: the form keeps "Sunday Moka" and asks nothing (R65)', async () => {
      const harness = await openJournalForm(http, true);
      await typeOrigin(harness, 'Kenya');
      await chooseManageMethods(http, harness);
      await trashMoka(harness, THREE_MOKA_BREWS);
      await vi.waitFor(() =>
        expect(methodsContainer()!.textContent).toContain('Delete “Moka Pot”?'),
      );

      clickDialogBackdrop();
      await vi.waitFor(() => expect(methodsContainer()).toBeNull());
      await harness.fixture.whenStable();

      expect(brewFormName()).toBe('Sunday Moka');
      expect(document.querySelector('mat-bottom-sheet-container app-brew-form')).not.toBeNull();
      expect(document.querySelector('.discard-text')).toBeNull();
    });

    it('Esc on the dialog in the list closes only the methods (R65, R35)', async () => {
      const harness = await openJournalForm(http, true);
      await typeOrigin(harness, 'Kenya');
      await chooseManageMethods(http, harness);

      escapeOn(must(methodsContainer()!, 'app-methods-dialog'));
      await vi.waitFor(() => expect(methodsContainer()).toBeNull());
      await harness.fixture.whenStable();

      expect(brewFormName()).toBe('Sunday Moka');
      expect(document.querySelector('.discard-text')).toBeNull();
    });

    it('Esc on the dialog in the step "Delete “Moka Pot”?" goes back to the list and the dialog stays (R35)', async () => {
      const harness = await openJournalForm(http, true);
      await typeOrigin(harness, 'Kenya');
      await chooseManageMethods(http, harness);
      await trashMoka(harness, THREE_MOKA_BREWS);
      await vi.waitFor(() =>
        expect(methodsContainer()!.textContent).toContain('Delete “Moka Pot”?'),
      );

      escapeOn(must(methodsContainer()!, 'app-methods-dialog'));
      await vi.waitFor(() =>
        expect(
          methodsContainer()!.querySelector('button[aria-label="Delete Moka Pot"]'),
        ).not.toBeNull(),
      );

      expect(methodsContainer()!.textContent).not.toContain('Delete “Moka Pot”?');
      expect(brewFormName()).toBe('Sunday Moka');
    });

    it('Esc on document.body, with focus blurred, closes only the methods in the list and keeps the form (R67)', async () => {
      const harness = await openJournalForm(http, true);
      await typeOrigin(harness, 'Kenya');
      await chooseManageMethods(http, harness);

      escapeOnBody();
      await vi.waitFor(() => expect(methodsContainer()).toBeNull());
      await harness.fixture.whenStable();

      expect(brewFormName()).toBe('Sunday Moka');
      expect(document.querySelector('.discard-text')).toBeNull();
    });

    it('while the delete POST is in flight, a backdrop click and Esc on the dialog and on document.body close nothing; after the 200, "Done" closes the dialog and the form stays (R65, R56)', async () => {
      const harness = await openJournalForm(http, true);
      await typeOrigin(harness, 'Kenya');
      await chooseManageMethods(http, harness);
      await trashMoka(harness, []);
      buttonWithText(methodsContainer()!, 'Delete method').click();
      await harness.fixture.whenStable();
      const post = http.expectOne({ method: 'POST', url: '/api/methods/5/delete' });

      clickDialogBackdrop();
      escapeOn(must(methodsContainer()!, 'app-methods-dialog'));
      escapeOnBody();
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(methodsContainer()).not.toBeNull();
      expect(brewFormName()).toBe('Sunday Moka');

      post.flush({ reassignedBrewCount: 0 });
      await vi.waitFor(() => http.expectOne('/api/methods').flush(HOSTED_LIST));
      await harness.fixture.whenStable();

      buttonWithText(methodsContainer()!, 'Done').click();
      await vi.waitFor(() => expect(methodsContainer()).toBeNull());
      await harness.fixture.whenStable();

      expect(brewFormName()).toBe('Sunday Moka');
      expect(await originValue(harness)).toBe('Kenya');
      expect(document.querySelector('.discard-text')).toBeNull();
    });
  });
});

describe('JournalPage: the methods over the brew form on desktop (R65)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    http = configureOverlayTest(desktopBreakpoints);
  });

  it('"Manage methods…" from the drawer form opens the methods in a mat-dialog-container whose pane has no brewlog-sheet-dialog, and no bottom sheet exists (R65)', async () => {
    const harness = await openJournalForm(http, false);

    await chooseManageMethods(http, harness);

    const pane = methodsContainer()!.closest('.cdk-overlay-pane')!;
    expect(pane.classList).not.toContain('brewlog-sheet-dialog');
    expect(document.querySelector('mat-bottom-sheet-container')).toBeNull();
  });

  it.each([
    ['"Done"', (container: HTMLElement) => buttonWithText(container, 'Done').click()],
    [
      '× "Close"',
      (container: HTMLElement) => must(container, 'button[aria-label="Close"]').click(),
    ],
    ['Esc', (container: HTMLElement) => escapeOn(must(container, 'button[aria-label="Close"]'))],
  ])(
    'closing the methods picked by pointer with %s on desktop returns the focus to the Brew method select (R47, R65)',
    async (_label, close) => {
      const harness = await openJournalForm(http, false);
      await pickManageMethodsByPointer(http, harness);

      close(methodsContainer()!);
      await vi.waitFor(() => expect(methodsContainer()).toBeNull());

      await vi.waitFor(() =>
        expect(document.activeElement).toBe(document.querySelector('#method-btn')),
      );
      expect(brewFormName()).toBe('Sunday Moka');
    },
  );
});

// the brew form in a bottom sheet below 768 px (BREW-82): its container is in the overlay container
function listWithSaved(): BrewPage {
  return { items: [SAVED], page: 1, totalPages: 1, matchingCount: 1, totalCount: 1 };
}

// the journal with its methods and the given list answered
async function openJournalPage(
  http: HttpTestingController,
  list: BrewPage,
): Promise<{ harness: RouterTestingHarness; element: HTMLElement }> {
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/journal', JournalPage);
  await answerMethods(http, harness);
  http.expectOne('/api/brews?sort=NEWEST&page=1').flush(list);
  await harness.fixture.whenStable();
  return { harness, element: harness.fixture.nativeElement };
}

function docLoader(harness: RouterTestingHarness): HarnessLoader {
  return TestbedHarnessEnvironment.documentRootLoader(harness.fixture);
}

function sheetOf(): HTMLElement | null {
  return document.querySelector<HTMLElement>('mat-bottom-sheet-container');
}

function brewNameInput(): HTMLInputElement {
  return document.querySelector<HTMLInputElement>('app-brew-form #name')!;
}

// the closed sheet leaves the page a moment later, so wait for it (animations are disabled)
async function sheetClosed(): Promise<void> {
  await vi.waitFor(() => expect(document.querySelector('mat-bottom-sheet-container')).toBeNull());
  expect(document.querySelector('app-brew-form')).toBeNull();
}

// the FAB is hidden by the test's desktop-width CSS: show it, as showFab() does, without checking
function fabOf(element: HTMLElement): HTMLButtonElement {
  const fab = element.querySelector<HTMLButtonElement>('button[aria-label="Add brew"]');
  if (!fab) {
    throw new Error('no FAB "Add brew"');
  }
  fab.style.setProperty('display', 'inline-flex', 'important');
  return fab;
}

// the header's icon "Manage methods" (phone): shown the same way as the FAB
function headerMethodsIcon(element: HTMLElement): HTMLButtonElement {
  const icon = element.querySelector<HTMLButtonElement>('button[aria-label="Manage methods"]');
  if (!icon) {
    throw new Error('no header icon "Manage methods"');
  }
  icon.style.setProperty('display', 'inline-flex', 'important');
  return icon;
}

// the element's first child is one handle row: a div.handle-host holding one span.sheet-handle
function expectHandleFirst(host: Element): void {
  const first = host.firstElementChild as HTMLElement;
  expect(first.matches('div.handle-host')).toBe(true);
  const handles = first.querySelectorAll('span.sheet-handle');
  expect(handles).toHaveLength(1);
  expect(handles[0].getAttribute('aria-hidden')).toBe('true');
}

// the reloads a closed methods dialog sends: the methods and the journal list
function flushReloads(http: HttpTestingController): void {
  for (const request of http.match((r) => r.url === '/api/methods')) {
    request.flush([...HOSTED_LIST, HOSTED_MOKA]);
  }
  for (const request of http.match((r) => r.url.startsWith('/api/brews'))) {
    request.flush(threeBrews());
  }
}

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 20));
}

// "Edit brew" from the ⋮ menu of Kenyan Morning, with the edit form in the sheet
async function openEditSheet(harness: RouterTestingHarness): Promise<void> {
  const menu = await TestbedHarnessEnvironment.loader(harness.fixture).getHarness(
    MatMenuHarness.with({ selector: '[aria-label="Actions for Kenyan Morning"]' }),
  );
  await menu.open();
  await menu.clickItem({ text: 'Edit brew' });
  await harness.fixture.whenStable();
  await vi.waitFor(() => expect(sheetOf()!.querySelector('app-brew-form')).not.toBeNull());
}

describe('JournalPage: the brew form in a bottom sheet on phone (R42, R47, R53, R56, R65, R67)', () => {
  let http: HttpTestingController;
  const RELOAD = '/api/brews?sort=NEWEST&page=1';

  beforeEach(() => {
    http = configureOverlayTest(phoneBreakpoints);
  });

  it('the FAB opens the form in a bottom sheet with the pane classes brewlog-sheet and brew-form-sheet, and nothing in the drawer (R42)', async () => {
    const { harness, element } = await openJournalPage(http, threeBrews());

    fabOf(element).click();
    await harness.fixture.whenStable();

    await vi.waitFor(() => expect(sheetOf()).not.toBeNull());
    const outlet = sheetOf()!.querySelector('app-overlay-outlet')!;
    expect(outlet.nextElementSibling!.tagName).toBe('APP-BREW-FORM');
    const pane = sheetOf()!.closest('.cdk-overlay-pane')!;
    expect(pane.classList).toContain('brewlog-sheet');
    expect(pane.classList).toContain('brew-form-sheet');
    expect(document.querySelector('mat-sidenav app-brew-form')).toBeNull();
  });

  it('names the form sheet "Log a brew" and marks it aria-modal, with a brewlog-backdrop backdrop (R42, R47)', async () => {
    const { harness, element } = await openJournalPage(http, threeBrews());

    fabOf(element).click();
    await harness.fixture.whenStable();

    await vi.waitFor(() => expect(sheetOf()).not.toBeNull());
    await vi.waitFor(() => expect(sheetOf()!.getAttribute('aria-label')).toBe('Log a brew'));
    expect(sheetOf()!.getAttribute('aria-modal')).toBe('true');
    expect(document.querySelector('.cdk-overlay-backdrop')!.classList).toContain(
      'brewlog-backdrop',
    );
  });

  it('names the edit form sheet "Edit brew", and a new form after Cancel is named "Log a brew" again (R42, R47)', async () => {
    const { harness } = await openJournalPage(http, listWithSaved());
    await openEditSheet(harness);
    await vi.waitFor(() => expect(sheetOf()!.getAttribute('aria-label')).toBe('Edit brew'));
    expect(sheetOf()!.getAttribute('aria-modal')).toBe('true');

    buttonWithText(document.body, 'Cancel').click();
    await sheetClosed();

    fabOf(harness.fixture.nativeElement).click();
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(sheetOf()!.getAttribute('aria-label')).toBe('Log a brew'));
  });

  it('a valid brew saved in the form sheet closes it, leaves no form and shows the toast (R42)', async () => {
    const { harness, element } = await openJournalPage(http, threeBrews());
    fabOf(element).click();
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(sheetOf()!.querySelector('app-brew-form')).not.toBeNull());

    await fillValid(docLoader(harness), document.body);
    buttonWithText(document.body, 'Add to journal').click();
    http
      .expectOne({ method: 'POST', url: '/api/brews' })
      .flush(SAVED, { status: 201, statusText: 'Created' });
    await harness.fixture.whenStable();
    http.expectOne(RELOAD).flush(threeBrews());

    await sheetClosed();
    expect(TestBed.inject(Toaster).show as unknown as Mock).toHaveBeenCalledWith(
      '“Kenyan Morning” saved to your journal',
    );
  });

  it('the focused FAB opens the form with focus on "Brew name", and Cancel closes it with focus back on the FAB (R47)', async () => {
    const { harness, element } = await openJournalPage(http, threeBrews());
    const fab = fabOf(element);
    fab.focus();
    fab.click();
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(document.activeElement).toBe(brewNameInput()));

    buttonWithText(document.body, 'Cancel').click();

    await sheetClosed();
    await vi.waitFor(() => expect(document.activeElement).toBe(fab));
  });

  it('the focused "Log your first brew" opens the form with focus on "Brew name", and Cancel returns focus to it (R47)', async () => {
    const { harness, element } = await openJournalPage(http, empty());
    const first = buttonWithText(element, 'Log your first brew');
    first.focus();
    first.click();
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(document.activeElement).toBe(brewNameInput()));

    buttonWithText(document.body, 'Cancel').click();

    await sheetClosed();
    await vi.waitFor(() => expect(document.activeElement).toBe(first));
  });

  it('the edit sheet opened from the ⋮ menu closes on Cancel with focus back on that ⋮ (R53)', async () => {
    const { harness, element } = await openJournalPage(http, listWithSaved());
    await openEditSheet(harness);

    buttonWithText(document.body, 'Cancel').click();

    await sheetClosed();
    const actions = element.querySelector<HTMLElement>(
      '[aria-label="Actions for Kenyan Morning"]',
    )!;
    await vi.waitFor(() => expect(document.activeElement).toBe(actions));
  });

  it('a valid brew saved from the focused FAB closes the sheet with focus back on the FAB, once the list has reloaded (R53)', async () => {
    const { harness, element } = await openJournalPage(http, threeBrews());
    const fab = fabOf(element);
    fab.focus();
    fab.click();
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(sheetOf()!.querySelector('app-brew-form')).not.toBeNull());

    await fillValid(docLoader(harness), document.body);
    buttonWithText(document.body, 'Add to journal').click();
    http
      .expectOne({ method: 'POST', url: '/api/brews' })
      .flush(SAVED, { status: 201, statusText: 'Created' });
    await harness.fixture.whenStable();
    http.expectOne(RELOAD).flush(threeBrews());

    await sheetClosed();
    await vi.waitFor(() => expect(document.activeElement).toBe(fab));
  });

  it('Esc dispatched on the sheet container itself closes an untouched form sheet with focus back on the FAB (R42, R53)', async () => {
    const { harness, element } = await openJournalPage(http, threeBrews());
    const fab = fabOf(element);
    fab.focus();
    fab.click();
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(document.activeElement).toBe(brewNameInput()));

    escapeOn(sheetOf()!);

    await sheetClosed();
    await vi.waitFor(() => expect(document.activeElement).toBe(fab));
  });

  it('the form sheet and the methods sheet each start with one handle row as their first element (R42)', async () => {
    const { harness, element } = await openJournalPage(http, threeBrews());
    fabOf(element).click();
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(document.querySelector('app-brew-form')).not.toBeNull());
    expectHandleFirst(document.querySelector('app-brew-form')!);
    buttonWithText(document.body, 'Cancel').click();
    await sheetClosed();

    headerMethodsIcon(element).click();
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(document.querySelector('app-methods-dialog')).not.toBeNull());
    expectHandleFirst(document.querySelector('app-methods-dialog')!);
  });

  it('a backdrop tap on a changed form sheet keeps it open with "Discard changes?" (R42, R21)', async () => {
    const { harness, element } = await openJournalPage(http, threeBrews());
    fabOf(element).click();
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(sheetOf()!.querySelector('app-brew-form')).not.toBeNull());
    await (await field(docLoader(harness), '#name')).setValue('Sunday Moka');

    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();

    await vi.waitFor(() => expect(document.body.textContent).toContain('Discard changes?'));
    expect(sheetOf()).not.toBeNull();
  });

  it('Cancel then Discard on a changed form sheet closes it with focus on the FAB, not on body (R47, R21)', async () => {
    const { harness, element } = await openJournalPage(http, threeBrews());
    const fab = fabOf(element);
    fab.focus();
    fab.click();
    await vi.waitFor(() => expect(sheetOf()!.querySelector('app-brew-form')).not.toBeNull());
    await (await field(docLoader(harness), '#origin')).setValue('Kenya');

    buttonWithText(document.body, 'Cancel').click();
    await vi.waitFor(() => expect(document.body.textContent).toContain('Discard changes?'));
    buttonWithText(document.body, 'Discard').click();

    await sheetClosed();
    await vi.waitFor(() => expect(document.activeElement).toBe(fab));
  });

  it('the form sheet just opened has focus on "Brew name", not on its container, and one [cdkFocusInitial] (R47)', async () => {
    const { harness, element } = await openJournalPage(http, threeBrews());
    fabOf(element).click();
    await harness.fixture.whenStable();

    await vi.waitFor(() => expect(document.activeElement).toBe(brewNameInput()));
    expect(document.activeElement).not.toBe(sheetOf());
    expect(sheetOf()!.querySelectorAll('[cdkFocusInitial]')).toHaveLength(1);
  });

  it('while the add POST is in flight the form sheet is busy and blocked, Esc and a backdrop tap leave it open, and the 201 closes it (R48, R56, B26)', async () => {
    const { harness, element } = await openJournalPage(http, threeBrews());
    fabOf(element).click();
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(sheetOf()!.querySelector('app-brew-form')).not.toBeNull());
    await fillValid(docLoader(harness), document.body);
    const add = buttonWithText(document.body, 'Add to journal');

    add.click();
    add.click();
    await harness.fixture.whenStable();

    const posts = http.match({ method: 'POST', url: '/api/brews' });
    expect(posts).toHaveLength(1);
    const primary = document.querySelector<HTMLButtonElement>(
      'app-brew-form button[aria-busy="true"]',
    )!;
    expect(primary.textContent.trim()).toBe('Saving…');
    expect(primary.getAttribute('aria-disabled')).toBe('true');
    const cancel = buttonWithText(document.body, 'Cancel');
    expect(cancel.getAttribute('aria-disabled')).toBe('true');
    expect(cancel.getAttribute('tabindex')).toBe('-1');
    const close = document.querySelector<HTMLButtonElement>(
      'app-brew-form button[aria-label="Close without saving"]',
    )!;
    expect(close.getAttribute('aria-disabled')).toBe('true');
    expect(close.getAttribute('tabindex')).toBe('-1');

    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
    escapeOn(document.querySelector<HTMLElement>('app-brew-form')!);
    escapeOn(sheetOf()!);
    await harness.fixture.whenStable();
    expect(document.body.textContent).not.toContain('Discard changes?');
    expect(sheetOf()).not.toBeNull();

    posts[0].flush(SAVED, { status: 201, statusText: 'Created' });
    await harness.fixture.whenStable();
    http.expectOne(RELOAD).flush(threeBrews());
    await sheetClosed();
  });

  it('a 404 on the edit save shows the gone state, and Close after the reload leaves focus on the heading "Your brews" (R53, R25)', async () => {
    const { harness, element } = await openJournalPage(http, listWithSaved());
    await openEditSheet(harness);
    (
      document.querySelectorAll(
        'app-brew-form .rating-input input[type="radio"]',
      )[3] as HTMLInputElement
    ).click();
    buttonWithText(document.body, 'Save changes').click();
    http
      .expectOne({ method: 'PATCH', url: '/api/brews/7' })
      .flush({ code: 'BREW_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await harness.fixture.whenStable();
    http.expectOne(RELOAD).flush(listWithSaved());
    await harness.fixture.whenStable();

    buttonWithText(document.body, 'Close').click();

    await sheetClosed();
    await vi.waitFor(() => expect(document.activeElement).toBe(element.querySelector('h1')));
  });

  it('a failed reload after a saved edit shows "We couldn’t load your brews" and focuses the heading "Your brews" (R53)', async () => {
    const { harness, element } = await openJournalPage(http, listWithSaved());
    await openEditSheet(harness);
    (
      document.querySelectorAll(
        'app-brew-form .rating-input input[type="radio"]',
      )[3] as HTMLInputElement
    ).click();
    buttonWithText(document.body, 'Save changes').click();
    http.expectOne({ method: 'PATCH', url: '/api/brews/7' }).flush({ ...SAVED, rating: 4 });
    await harness.fixture.whenStable();
    http.expectOne(RELOAD).flush(null, { status: 500, statusText: 'Server Error' });
    await harness.fixture.whenStable();

    await sheetClosed();
    expect(element.textContent).toContain('We couldn’t load your brews');
    await vi.waitFor(() => expect(document.activeElement).toBe(element.querySelector('h1')));
  });

  it('Discard closes a changed form sheet, and the FAB then opens one fresh form with "Brew name" empty (R42, R21)', async () => {
    const { harness, element } = await openJournalPage(http, threeBrews());
    const fab = fabOf(element);
    fab.click();
    await vi.waitFor(() => expect(sheetOf()!.querySelector('app-brew-form')).not.toBeNull());
    await (await field(docLoader(harness), '#name')).setValue('Sunday Moka');
    buttonWithText(document.body, 'Cancel').click();
    await vi.waitFor(() => expect(document.body.textContent).toContain('Discard changes?'));
    buttonWithText(document.body, 'Discard').click();
    await sheetClosed();

    fab.click();
    await harness.fixture.whenStable();

    await vi.waitFor(() => expect(document.querySelectorAll('app-brew-form')).toHaveLength(1));
    expect(document.querySelectorAll('mat-bottom-sheet-container')).toHaveLength(1);
    expect(brewNameInput().value).toBe('');
  });

  it('"Manage methods…" over a changed form sheet opens the methods in a mat-dialog-container, and Done or Esc keeps the form with its name (R65, R42)', async () => {
    const harness = await openJournalForm(http, true);
    await chooseManageMethods(http, harness);
    expect(methodsContainer()!.closest('.cdk-overlay-pane')!.classList).toContain(
      'brewlog-sheet-dialog',
    );
    expect(document.querySelectorAll('mat-bottom-sheet-container')).toHaveLength(1);
    expect(brewFormName()).toBe('Sunday Moka');

    buttonWithText(methodsContainer()!, 'Done').click();
    await vi.waitFor(() => expect(methodsContainer()).toBeNull());
    await harness.fixture.whenStable();
    flushReloads(http);
    expect(brewFormName()).toBe('Sunday Moka');

    await chooseManageMethods(http, harness);
    escapeOn(methodsContainer()!);
    await vi.waitFor(() => expect(methodsContainer()).toBeNull());
    await harness.fixture.whenStable();
    flushReloads(http);
    expect(document.querySelector('mat-bottom-sheet-container app-brew-form')).not.toBeNull();
    expect(brewFormName()).toBe('Sunday Moka');
  });

  it('Esc with focus on body closes an untouched form sheet with focus on the FAB, shows "Discard changes?" for a changed one, and does nothing while the POST is open (R67, R56)', async () => {
    const { harness, element } = await openJournalPage(http, threeBrews());
    const fab = fabOf(element);
    fab.focus();
    fab.click();
    await vi.waitFor(() => expect(document.activeElement).toBe(brewNameInput()));

    escapeOnBody();

    await sheetClosed();
    await vi.waitFor(() => expect(document.activeElement).toBe(fab));

    fab.click();
    await vi.waitFor(() => expect(sheetOf()!.querySelector('app-brew-form')).not.toBeNull());
    await (await field(docLoader(harness), '#origin')).setValue('Kenya');
    escapeOnBody();
    await vi.waitFor(() => expect(document.body.textContent).toContain('Discard changes?'));
    expect(sheetOf()).not.toBeNull();

    buttonWithText(document.body, 'Keep editing').click();
    await fillValid(docLoader(harness), document.body);
    buttonWithText(document.body, 'Add to journal').click();
    await harness.fixture.whenStable();
    const post = http.expectOne({ method: 'POST', url: '/api/brews' });
    escapeOnBody();
    await harness.fixture.whenStable();
    expect(sheetOf()).not.toBeNull();
    expect(document.body.textContent).not.toContain('Discard changes?');

    post.flush(SAVED, { status: 201, statusText: 'Created' });
    await harness.fixture.whenStable();
    http.expectOne(RELOAD).flush(threeBrews());
    await sheetClosed();
  });

  it('the FAB clicked twice in a row opens one form sheet, and Cancel leaves neither it nor a second one (R53)', async () => {
    const { harness, element } = await openJournalPage(http, threeBrews());
    const fab = fabOf(element);
    fab.focus();
    fab.click();
    fab.click();
    await harness.fixture.whenStable();

    await vi.waitFor(() => expect(document.querySelectorAll('app-brew-form')).toHaveLength(1));
    expect(document.querySelectorAll('mat-bottom-sheet-container')).toHaveLength(1);
    buttonWithText(document.body, 'Cancel').click();

    await sheetClosed();
    await vi.waitFor(() => expect(document.activeElement).toBe(fab));
  });

  it('Discard and, in the same tick, the FAB leave one fresh sheet with "Brew name" empty and focused; Cancel then closes it with focus on the FAB (R53)', async () => {
    const { harness, element } = await openJournalPage(http, threeBrews());
    const fab = fabOf(element);
    fab.click();
    await vi.waitFor(() => expect(sheetOf()!.querySelector('app-brew-form')).not.toBeNull());
    await (await field(docLoader(harness), '#name')).setValue('Sunday Moka');
    buttonWithText(document.body, 'Cancel').click();
    await vi.waitFor(() => expect(document.body.textContent).toContain('Discard changes?'));

    buttonWithText(document.body, 'Discard').click();
    fab.click();

    await vi.waitFor(() => {
      expect(document.querySelectorAll('mat-bottom-sheet-container')).toHaveLength(1);
      expect(document.querySelectorAll('app-brew-form')).toHaveLength(1);
    });
    await vi.waitFor(() => expect(document.activeElement).toBe(brewNameInput()));
    expect(brewNameInput().value).toBe('');
    buttonWithText(document.body, 'Cancel').click();

    await sheetClosed();
    await vi.waitFor(() => expect(document.activeElement).toBe(fab));
  });

  it('"Manage methods" in the same tick as Cancel leaves one methods sheet focused on its × Close, and × returns focus to the header icon (R65, R42)', async () => {
    const { element } = await openJournalPage(http, threeBrews());
    fabOf(element).click();
    await vi.waitFor(() => expect(sheetOf()!.querySelector('app-brew-form')).not.toBeNull());
    await vi.waitFor(() => expect(document.activeElement).toBe(brewNameInput()));
    const icon = headerMethodsIcon(element);
    icon.focus();

    buttonWithText(document.body, 'Cancel').click();
    icon.click();

    await vi.waitFor(() =>
      expect(document.querySelectorAll('mat-bottom-sheet-container')).toHaveLength(1),
    );
    for (const request of http.match((r) => r.url === '/api/methods')) {
      request.flush([...HOSTED_LIST, HOSTED_MOKA]);
    }
    await settle();
    expect(document.querySelector('mat-bottom-sheet-container app-methods-dialog')).not.toBeNull();
    expect(document.querySelector('mat-dialog-container')).toBeNull();
    expect(document.querySelector('app-brew-form')).toBeNull();
    const close = document.querySelector<HTMLElement>(
      'app-methods-dialog button[aria-label="Close"]',
    )!;
    await vi.waitFor(() => expect(document.activeElement).toBe(close));

    close.click();

    await sheetClosed();
    flushReloads(http);
    await vi.waitFor(() => expect(document.activeElement).toBe(icon));
  });

  it('Back closes the form sheet at once with no "Discard changes?" and focus on the FAB, and the FAB then opens one fresh form (R42, R53)', async () => {
    const { harness, element } = await openJournalPage(http, threeBrews());
    const fab = fabOf(element);
    fab.focus();
    fab.click();
    await vi.waitFor(() => expect(sheetOf()!.querySelector('app-brew-form')).not.toBeNull());
    await (await field(docLoader(harness), '#name')).setValue('Sunday Moka');

    TestBed.inject(Location).back();

    await sheetClosed();
    expect(document.body.textContent).not.toContain('Discard changes?');
    await vi.waitFor(() => expect(document.activeElement).toBe(fab));

    fab.click();
    await vi.waitFor(() => expect(document.querySelectorAll('app-brew-form')).toHaveLength(1));
    await vi.waitFor(() => expect(document.activeElement).toBe(brewNameInput()));
    expect(brewNameInput().value).toBe('');
  });
});

describe('JournalPage: the brew form in the drawer beside the phone sheet (R42, R47, R53, R65)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    http = configureOverlayTest(desktopBreakpoints);
  });

  it('"Add brew" opens the form in the drawer, and no bottom sheet exists (R42)', async () => {
    const { harness, element } = await openJournalPage(http, threeBrews());

    buttonWithText(element, 'Add brew').click();
    await harness.fixture.whenStable();

    await vi.waitFor(() =>
      expect(document.querySelector('mat-sidenav app-brew-form')).not.toBeNull(),
    );
    expect(document.querySelector('mat-bottom-sheet-container')).toBeNull();
  });

  it('"Manage methods" in the same tick as Cancel on the drawer form opens the methods in a dialog focused on ×, not on "Add brew" (R47)', async () => {
    const { harness, element } = await openJournalPage(http, threeBrews());
    buttonWithText(element, 'Add brew').click();
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(document.activeElement).toBe(brewNameInput()));
    const manage = [...element.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent.replace(/\s+/g, ' ').trim() === 'Manage methods',
    )!;

    buttonWithText(document.body, 'Cancel').click();
    manage.click();

    await settle();
    flushReloads(http);
    await vi.waitFor(() => expect(methodsContainer()).not.toBeNull());
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        methodsContainer()!.querySelector('button[aria-label="Close"]'),
      ),
    );
    expect(document.querySelector('app-brew-form')).toBeNull();
  });
});

// the brew detail in a bottom sheet below 768 px (BREW-156): its container is in the overlay container
function detailSheet(): HTMLElement | null {
  return document.querySelector<HTMLElement>('mat-bottom-sheet-container');
}

describe('JournalPage: the brew detail in a bottom sheet on phone (R42, R47, R26)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    http = configureOverlayTest(phoneBreakpoints);
  });

  it('a click on a card opens the detail in a bottom sheet with the pane classes brewlog-sheet and brew-detail-panel, and no dialog (R42)', async () => {
    const { element } = await openJournalPage(http, listWithSaved());

    buttonWithText(element, 'Kenyan Morning').click();

    await vi.waitFor(() => expect(detailSheet()).not.toBeNull());
    expect(detailSheet()!.querySelector('app-brew-detail-dialog')).not.toBeNull();
    const pane = detailSheet()!.closest('.cdk-overlay-pane')!;
    expect(pane.classList).toContain('brewlog-sheet');
    expect(pane.classList).toContain('brew-detail-panel');
    expect(document.querySelector('mat-dialog-container')).toBeNull();
  });

  it('names the detail sheet with the brew name, marks it aria-modal and gives it a brewlog-backdrop backdrop (R26, R47)', async () => {
    const { element } = await openJournalPage(http, listWithSaved());

    buttonWithText(element, 'Kenyan Morning').click();

    await vi.waitFor(() => expect(detailSheet()).not.toBeNull());
    await vi.waitFor(() =>
      expect(detailSheet()!.getAttribute('aria-label')).toBe('Kenyan Morning'),
    );
    expect(detailSheet()!.getAttribute('aria-modal')).toBe('true');
    expect(document.querySelector('.cdk-overlay-backdrop')!.classList).toContain(
      'brewlog-backdrop',
    );
  });

  it('the detail sheet opens with focus on × Close, and × closes it with focus back on the card name button (R47, R26)', async () => {
    const { element } = await openJournalPage(http, listWithSaved());
    const name = buttonWithText(element, 'Kenyan Morning');
    name.focus();
    name.click();

    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        detailSheet()!.querySelector('button[aria-label="Close"]'),
      ),
    );
    detailSheet()!.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click();

    await vi.waitFor(() => expect(detailSheet()).toBeNull());
    await vi.waitFor(() => expect(document.activeElement).toBe(name));
  });

  it('the detail sheet just opened has focus on × Close, not on its container, and one [cdkFocusInitial] (R47)', async () => {
    const { element } = await openJournalPage(http, listWithSaved());
    buttonWithText(element, 'Kenyan Morning').click();

    await vi.waitFor(() => expect(detailSheet()).not.toBeNull());
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        detailSheet()!.querySelector('button[aria-label="Close"]'),
      ),
    );
    expect(document.activeElement).not.toBe(detailSheet());
    expect(detailSheet()!.querySelectorAll('[cdkFocusInitial]')).toHaveLength(1);
  });

  it('Edit brew in the detail sheet opens the edit form in the sheet, and its Cancel returns focus to the card name button (R26, R53)', async () => {
    const { element } = await openJournalPage(http, listWithSaved());
    buttonWithText(element, 'Kenyan Morning').click();
    await vi.waitFor(() => expect(detailSheet()).not.toBeNull());

    buttonWithText(detailSheet()!, 'Edit brew').click();

    await vi.waitFor(() => expect(detailSheet()!.querySelector('app-brew-form')).not.toBeNull());
    expect(detailSheet()!.querySelector('app-brew-detail-dialog')).toBeNull();
    expect(detailSheet()!.querySelector('app-brew-form h2')!.textContent.trim()).toBe('Edit brew');
    expect(document.querySelectorAll('mat-bottom-sheet-container')).toHaveLength(1);
    await vi.waitFor(() => expect(document.activeElement).toBe(brewNameInput()));
    expect(brewNameInput().value).toBe('Kenyan Morning');

    buttonWithText(sheetOf()!, 'Cancel').click();
    await sheetClosed();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(buttonWithText(element, 'Kenyan Morning')),
    );
    http.expectNone('/api/brews?sort=NEWEST&page=1');
    http.expectNone('/api/brews/7');
  });

  it('Delete in the detail sheet opens "Delete this brew?", and Keep brew returns focus to the card name button without a reload (R26, R55)', async () => {
    const { element } = await openJournalPage(http, listWithSaved());
    buttonWithText(element, 'Kenyan Morning').click();
    await vi.waitFor(() => expect(detailSheet()).not.toBeNull());

    buttonWithText(detailSheet()!, 'Delete').click();

    await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).not.toBeNull());
    expect(document.querySelector('mat-dialog-container')!.textContent).toContain(
      'Delete this brew?',
    );
    expect(detailSheet()).toBeNull();

    buttonWithText(
      document.querySelector<HTMLElement>('mat-dialog-container')!,
      'Keep brew',
    ).click();

    await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).toBeNull());
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(buttonWithText(element, 'Kenyan Morning')),
    );
    http.expectNone('/api/brews?sort=NEWEST&page=1');
    http.expectNone('/api/brews/7');
  });

  it.each(['escape', 'body', 'backdrop'] as const)(
    'closes the detail sheet by %s, with focus back on the card name button and nothing sent (R26, R47, R67)',
    async (way) => {
      const { element } = await openJournalPage(http, listWithSaved());
      const name = buttonWithText(element, 'Kenyan Morning');
      name.focus();
      name.click();
      await vi.waitFor(() =>
        expect(document.activeElement).toBe(
          detailSheet()!.querySelector('button[aria-label="Close"]'),
        ),
      );

      closeBy(way);

      await vi.waitFor(() => expect(detailSheet()).toBeNull());
      await vi.waitFor(() => expect(document.activeElement).toBe(name));
      expect(document.querySelector('app-brew-form')).toBeNull();
      expect(document.querySelector('mat-dialog-container')).toBeNull();
      http.expectNone((request) => request.url.startsWith('/api/'));
    },
  );

  it.each(['escape', 'body', 'backdrop'] as const)(
    'closes "Delete this brew?" from the detail by %s, with focus back on the card name button and nothing sent (R55, R67)',
    async (way) => {
      const { element } = await openJournalPage(http, listWithSaved());
      buttonWithText(element, 'Kenyan Morning').click();
      await vi.waitFor(() => expect(detailSheet()).not.toBeNull());
      buttonWithText(detailSheet()!, 'Delete').click();
      await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).not.toBeNull());
      const keep = buttonWithText(
        document.querySelector<HTMLElement>('mat-dialog-container')!,
        'Keep brew',
      );
      await vi.waitFor(() => expect(document.activeElement).toBe(keep));

      closeBy(way);

      await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).toBeNull());
      await vi.waitFor(() =>
        expect(document.activeElement).toBe(buttonWithText(element, 'Kenyan Morning')),
      );
      http.expectNone((request) => request.url.startsWith('/api/'));
    },
  );
});

describe('JournalPage: the brew detail in a dialog on desktop (R42, R47, R26)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    http = configureOverlayTest(desktopBreakpoints);
  });

  it('a click on a card opens the detail in a dialog with focus on × Close, 640 px wide and at most the viewport wide (R42, R47, R26)', async () => {
    const { element } = await openJournalPage(http, listWithSaved());
    buttonWithText(element, 'Kenyan Morning').click();

    await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).not.toBeNull());
    const container = document.querySelector('mat-dialog-container')!;
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(container.querySelector('button[aria-label="Close"]')),
    );
    expect(document.querySelector('mat-bottom-sheet-container')).toBeNull();
    const pane = container.closest<HTMLElement>('.cdk-overlay-pane')!;
    expect(pane.style.width).toBe('640px');
    expect(pane.style.maxWidth).toBe('100vw');
  });

  it('names the detail dialog with the brew name (R26)', async () => {
    const { element } = await openJournalPage(http, listWithSaved());
    buttonWithText(element, 'Kenyan Morning').click();

    await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).not.toBeNull());
    await vi.waitFor(() =>
      expect(document.querySelector('mat-dialog-container')!.getAttribute('aria-label')).toBe(
        'Kenyan Morning',
      ),
    );
  });
});

type Width = 'phone' | 'tablet' | 'desktop';

// each width answers only its own query, tablet neither
const WIDTH_QUERY: Record<Width, string | null> = {
  phone: '(max-width: 767.98px)',
  tablet: null,
  desktop: '(min-width: 1120px)',
};

// a BreakpointObserver whose width the test flips with setWidth()
function flipBreakpoints(width: Width): {
  observer: Partial<BreakpointObserver>;
  setWidth(width: Width): void;
} {
  const width$ = new BehaviorSubject<Width>(width);
  const matches = (query: string | string[]) => query === WIDTH_QUERY[width$.value];
  return {
    observer: {
      observe: (query: string | string[]) =>
        width$.pipe(map(() => ({ matches: matches(query), breakpoints: {} }))),
      isMatched: matches,
    },
    setWidth: (value: Width) => width$.next(value),
  };
}

describe('JournalPage: overlays follow the screen width (R66, B33)', () => {
  let http: HttpTestingController;
  let flip: ReturnType<typeof flipBreakpoints>;
  const DELETE_MOKA = { method: 'POST', url: '/api/methods/5/delete' };
  const MOKA_EMPTY: BrewMethod = { ...HOSTED_MOKA, brewCount: 0 };
  const MOKA_BREWS: MethodBrew[] = [1, 2, 3].map((n) => ({
    id: n,
    name: `Brew ${n}`,
    beanName: 'AA Kiambu',
    origin: 'Kenya',
    brewDate: '2026-10-28',
  }));

  // the width the test starts at; each test sets it before its page opens
  function setUpWidth(width: Width): void {
    flip = flipBreakpoints(width);
    http = configureOverlayTest(flip.observer);
  }

  async function cross(harness: RouterTestingHarness, width: Width): Promise<void> {
    flip.setWidth(width);
    TestBed.tick();
    await harness.fixture.whenStable();
  }

  // the 400 ms a crossing needs before the focus has settled (the next subtasks use it too)
  async function pastFlip(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 400));
  }

  function noApiRequest(): void {
    http.expectNone((request) => request.url.startsWith('/api/'));
  }

  function ratingRadio(scope: HTMLElement, rating: number): HTMLInputElement {
    return scope.querySelectorAll<HTMLInputElement>('.rating-input input[type="radio"]')[
      rating - 1
    ];
  }

  // the value of the step's select for "Brew 1"
  async function brewOneTarget(loader: HarnessLoader): Promise<string> {
    return (
      await loader.getHarness(
        MatSelectHarness.with({ selector: '[aria-label="Move “Brew 1” to"]' }),
      )
    ).getValueText();
  }

  // the edit form of Kenyan Morning in the drawer, rating 4 and the cursor in Origin
  async function editInDrawer(): Promise<RouterTestingHarness> {
    const { harness } = await openJournalPage(http, listWithSaved());
    const menu = await TestbedHarnessEnvironment.loader(harness.fixture).getHarness(
      MatMenuHarness.with({ selector: '[aria-label="Actions for Kenyan Morning"]' }),
    );
    await menu.open();
    await menu.clickItem({ text: 'Edit brew' });
    await harness.fixture.whenStable();
    await settle();
    const drawer = must(harness.fixture.nativeElement, 'mat-sidenav');
    ratingRadio(drawer, 4).click();
    must(drawer, '#origin').focus();
    return harness;
  }

  // the header's "Manage methods", its list answered with Moka Pot
  async function openHeaderMethods(harness: RouterTestingHarness): Promise<void> {
    buttonWithText(harness.fixture.nativeElement, 'Manage methods').click();
    http.expectOne('/api/methods').flush([...HOSTED_LIST, HOSTED_MOKA]);
    await vi.waitFor(() => expect(methodsContainer()?.textContent).toContain('Brew methods'));
    await harness.fixture.whenStable();
  }

  // Moka Pot's trash, then its three brews answered: the delete step is open
  async function openMokaStep(harness: RouterTestingHarness): Promise<void> {
    await openHeaderMethods(harness);
    must(document.body, 'button[aria-label="Delete Moka Pot"]').click();
    await harness.fixture.whenStable();
    http.expectOne('/api/methods/5/brews').flush(MOKA_BREWS);
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(methodsContainer()?.textContent).toContain('Delete “Moka Pot”?'));
  }

  // the create form with Moka Pot listed without brews, the methods opened from its list
  async function openMethodsOverForm(harness: RouterTestingHarness): Promise<void> {
    const loader = TestbedHarnessEnvironment.documentRootLoader(harness.fixture);
    await (
      await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
    ).clickOptions({ text: 'Manage methods…' });
    http.expectOne('/api/methods').flush([...HOSTED_LIST, MOKA_EMPTY]);
    await vi.waitFor(() => expect(methodsContainer()?.textContent).toContain('Brew methods'));
    await harness.fixture.whenStable();
  }

  it('the edit form in the drawer moves into a bottom sheet below 768 px with its rating, focus and "Discard changes?" kept, and sends no request (R66, R21)', async () => {
    setUpWidth('desktop');
    const harness = await editInDrawer();

    await cross(harness, 'phone');

    const sheet = sheetOf()!;
    expect(sheet.querySelector('app-brew-form')).not.toBeNull();
    expect(
      must(harness.fixture.nativeElement, 'mat-sidenav').querySelector('app-brew-form'),
    ).toBeNull();
    expect(
      must(harness.fixture.nativeElement, 'mat-sidenav').classList.contains('mat-drawer-opened'),
    ).toBe(false);
    expect(ratingRadio(sheet, 4).checked).toBe(true);
    await vi.waitFor(() => expect(document.activeElement).toBe(must(sheet, '#origin')));
    noApiRequest();
    buttonWithText(sheet, 'Save changes');

    buttonWithText(sheet, 'Cancel').click();
    await vi.waitFor(() => expect(sheet.textContent).toContain('Discard changes?'));
  });

  it('the form goes back into the drawer at 768 px and above with the same values and focus, and sends no request (R66)', async () => {
    setUpWidth('desktop');
    const harness = await editInDrawer();
    await cross(harness, 'phone');

    await cross(harness, 'desktop');

    const drawer = must(harness.fixture.nativeElement, 'mat-sidenav');
    await vi.waitFor(() => expect(drawer.classList.contains('mat-drawer-opened')).toBe(true));
    expect(drawer.querySelector('app-brew-form')).not.toBeNull();
    await vi.waitFor(() => expect(document.querySelector('mat-bottom-sheet-container')).toBeNull());
    expect(ratingRadio(drawer, 4).checked).toBe(true);
    await vi.waitFor(() => expect(document.activeElement).toBe(must(drawer, '#origin')));
    noApiRequest();
  });

  it('a save in flight keeps "Saving…" in the moved sheet, and the 200 answer closes it with the toast (R66, R48)', async () => {
    setUpWidth('desktop');
    const harness = await editInDrawer();
    buttonWithText(must(harness.fixture.nativeElement, 'mat-sidenav'), 'Save changes').click();
    const patch = http.expectOne({ method: 'PATCH', url: '/api/brews/7' });
    await harness.fixture.whenStable();

    await cross(harness, 'phone');

    noApiRequest();

    buttonWithText(sheetOf()!, 'Saving…');
    patch.flush({ ...SAVED, rating: 4 });
    await harness.fixture.whenStable();
    http.expectOne((request) => request.url.startsWith('/api/brews')).flush(listWithSaved());
    await harness.fixture.whenStable();
    await sheetClosed();
    expect(TestBed.inject(Toaster).show).toHaveBeenCalledWith(
      '“Kenyan Morning” saved to your journal',
    );
    noApiRequest();
  });

  it('the methods step "Delete “Moka Pot”?" moves into a bottom sheet with its choices and summary, and back into a dialog (R66)', async () => {
    setUpWidth('desktop');
    const { harness } = await openJournalPage(http, listWithSaved());
    await openMokaStep(harness);
    const loader = TestbedHarnessEnvironment.documentRootLoader(harness.fixture);
    await (
      await loader.getHarness(
        MatSelectHarness.with({ selector: '[aria-label="Move “Brew 1” to"]' }),
      )
    ).clickOptions({ text: 'AeroPress' });
    await harness.fixture.whenStable();

    await cross(harness, 'phone');

    const sheet = sheetOf()!;
    expect(sheet.querySelector('app-methods-dialog')).not.toBeNull();
    expect(document.querySelector('mat-dialog-container')).toBeNull();
    expect(sheet.textContent).toContain('Delete “Moka Pot”?');
    expect(await brewOneTarget(loader)).toBe('AeroPress');
    expect(must(sheet, 'p.summary').textContent.trim()).toBe('2 to Other · 1 to AeroPress');
    noApiRequest();

    await cross(harness, 'desktop');

    await vi.waitFor(() => expect(methodsContainer()).not.toBeNull());
    const dialog = methodsContainer()!;
    await vi.waitFor(() => expect(document.querySelector('mat-bottom-sheet-container')).toBeNull());
    expect(dialog.textContent).toContain('Delete “Moka Pot”?');
    expect(await brewOneTarget(loader)).toBe('AeroPress');
    expect(must(dialog, 'p.summary').textContent.trim()).toBe('2 to Other · 1 to AeroPress');
    noApiRequest();
  });

  it('a methods dialog over the phone form moves into the drawer side: the form to the drawer, the methods to a dialog, and "Done" shows "Other" (R66, R40)', async () => {
    setUpWidth('phone');
    const harness = await openJournalForm(http, true);
    await openMethodsOverForm(harness);
    must(methodsContainer()!, 'button[aria-label="Delete Moka Pot"]').click();
    await harness.fixture.whenStable();
    buttonWithText(methodsContainer()!, 'Delete method').click();
    await harness.fixture.whenStable();
    http.expectOne(DELETE_MOKA).flush({ reassignedBrewCount: 0 });
    await vi.waitFor(() => http.expectOne('/api/methods').flush(HOSTED_LIST));
    await harness.fixture.whenStable();

    await cross(harness, 'desktop');
    noApiRequest();

    const drawer = must(harness.fixture.nativeElement, 'mat-sidenav');
    await vi.waitFor(() => expect(drawer.classList.contains('mat-drawer-opened')).toBe(true));
    expect(drawer.querySelector('app-brew-form')).not.toBeNull();
    await vi.waitFor(() => expect(document.querySelector('mat-bottom-sheet-container')).toBeNull());
    expect(methodsContainer()!.closest('.cdk-overlay-pane')!.classList).not.toContain(
      'brewlog-sheet-dialog',
    );

    buttonWithText(methodsContainer()!, 'Done').click();
    await vi.waitFor(() => expect(methodsContainer()).toBeNull());
    await harness.fixture.whenStable();
    http.expectOne('/api/methods').flush(HOSTED_LIST);
    http.expectOne((request) => request.url.startsWith('/api/brews')).flush(threeBrews());
    await harness.fixture.whenStable();
    expect(brewFormName()).toBe('Sunday Moka');
    expect(await methodValue(harness)).toBe('Other');
    noApiRequest();
  });

  it('the methods over the form sheet come back over the sheet at 768 px and below, one bottom sheet holds the form (R66, R65)', async () => {
    setUpWidth('phone');
    const harness = await openJournalForm(http, true);
    await openMethodsOverForm(harness);

    await cross(harness, 'desktop');
    await cross(harness, 'phone');

    await vi.waitFor(() =>
      expect(document.querySelectorAll('mat-bottom-sheet-container')).toHaveLength(1),
    );
    expect(sheetOf()!.querySelector('app-brew-form')).not.toBeNull();
    expect(methodsContainer()!.closest('.cdk-overlay-pane')!.classList).toContain(
      'brewlog-sheet-dialog',
    );
    expect(document.querySelectorAll('app-methods-dialog')).toHaveLength(1);
    noApiRequest();
  });

  it('the focus on the step\'s "Keep method" stays on it across the move (R66, R35)', async () => {
    setUpWidth('desktop');
    const { harness } = await openJournalPage(http, listWithSaved());
    await openMokaStep(harness);
    const keep = buttonWithText(methodsContainer()!, 'Keep method');
    keep.focus();

    await cross(harness, 'phone');

    await vi.waitFor(() => expect(document.activeElement).toBe(keep));
    noApiRequest();
  });

  it('Esc on the new methods container itself goes back to the list, then closes the dialog, with one GET of each on close (R66, R35, R40)', async () => {
    setUpWidth('desktop');
    const { harness } = await openJournalPage(http, listWithSaved());
    await openMokaStep(harness);
    await cross(harness, 'phone');

    escapeOn(sheetOf()!);
    await vi.waitFor(() => expect(sheetOf()!.textContent).not.toContain('Delete “Moka Pot”?'));
    expect(sheetOf()!.querySelector('app-methods-dialog')).not.toBeNull();

    await cross(harness, 'desktop');
    await vi.waitFor(() => expect(methodsContainer()).not.toBeNull());
    escapeOn(methodsContainer()!);
    await vi.waitFor(() => expect(methodsContainer()).toBeNull());
    await harness.fixture.whenStable();
    http.expectOne('/api/methods').flush(HOSTED_LIST);
    http.expectOne((request) => request.url.startsWith('/api/brews')).flush(threeBrews());
    noApiRequest();
  });

  it('Esc on the form sheet container itself, after the move, asks "Discard changes?" (R66, R21)', async () => {
    setUpWidth('desktop');
    const harness = await editInDrawer();
    await cross(harness, 'phone');

    escapeOn(sheetOf()!);

    await vi.waitFor(() => expect(sheetOf()!.textContent).toContain('Discard changes?'));
    noApiRequest();
  });

  it('a crossing with nothing open sends no request and opens nothing (R66)', async () => {
    setUpWidth('desktop');
    const { harness } = await openJournalPage(http, listWithSaved());

    await cross(harness, 'phone');

    expect(document.querySelector('mat-bottom-sheet-container')).toBeNull();
    expect(document.querySelector('mat-dialog-container')).toBeNull();
    expect(
      must(harness.fixture.nativeElement, 'mat-sidenav').classList.contains('mat-drawer-opened'),
    ).toBe(false);
    noApiRequest();
  });

  it('a crossing with the methods open runs none of the close effects: no GET, no toast, one dialog (R66)', async () => {
    setUpWidth('desktop');
    const { harness } = await openJournalPage(http, listWithSaved());
    await openHeaderMethods(harness);
    const toaster = TestBed.inject(Toaster);

    await cross(harness, 'phone');

    expect(document.querySelectorAll('app-methods-dialog')).toHaveLength(1);
    expect(toaster.show).not.toHaveBeenCalled();
    noApiRequest();
  });

  it('a delete in flight stays "Deleting…" after the move, Esc on the new container does nothing, and the 200 answer leaves the list without Moka Pot (R66, R35)', async () => {
    setUpWidth('desktop');
    const { harness } = await openJournalPage(http, listWithSaved());
    await openMokaStep(harness);
    buttonWithText(methodsContainer()!, 'Delete method').click();
    await harness.fixture.whenStable();
    const post = http.expectOne(DELETE_MOKA);

    await cross(harness, 'phone');

    buttonWithText(sheetOf()!, 'Deleting…');
    escapeOn(sheetOf()!);
    await harness.fixture.whenStable();
    buttonWithText(sheetOf()!, 'Deleting…');

    post.flush({ reassignedBrewCount: 3 });
    await vi.waitFor(() => http.expectOne('/api/methods').flush(HOSTED_LIST));
    http.expectOne((request) => request.url.startsWith('/api/brews')).flush(threeBrews());
    await harness.fixture.whenStable();
    const sheet = sheetOf()!;
    expect(sheet.textContent).toContain('Brew methods');
    expect(sheet.textContent).not.toContain('Delete “Moka Pot”?');
    expect(sheet.textContent).not.toContain('Deleting…');
    const rows = sheet.querySelectorAll('li.m-row');
    expect(rows).toHaveLength(HOSTED_LIST.length);
    expect(Array.from(rows).some((row) => row.textContent?.includes('Moka Pot'))).toBe(false);
    noApiRequest();
  });

  it("the focus on <body> before the move lands on the form's Brew name, not on the body (R66)", async () => {
    setUpWidth('desktop');
    const harness = await editInDrawer();
    (document.activeElement as HTMLElement).blur();

    await cross(harness, 'phone');

    await vi.waitFor(() => expect(document.activeElement).toBe(must(sheetOf()!, '#name')));
    noApiRequest();
  });

  // the edit form of Kenyan Morning from its ⋮ menu, not changed
  async function openEditFromMenu(harness: RouterTestingHarness): Promise<void> {
    const menu = await TestbedHarnessEnvironment.loader(harness.fixture).getHarness(
      MatMenuHarness.with({ selector: '[aria-label="Actions for Kenyan Morning"]' }),
    );
    await menu.open();
    await menu.clickItem({ text: 'Edit brew' });
    await harness.fixture.whenStable();
    await settle();
  }

  // the detail of Kenyan Morning, opened from its name link in the desktop dialog
  async function openDetailOnDesktop(
    harness: RouterTestingHarness,
    element: HTMLElement,
  ): Promise<void> {
    const name = buttonWithText(element, 'Kenyan Morning');
    name.focus();
    name.click();
    await vi.waitFor(() =>
      expect(methodsContainer()?.getAttribute('aria-label')).toBe('Kenyan Morning'),
    );
    await harness.fixture.whenStable();
    await settle();
  }

  it('the detail moves into a bottom sheet with focus on ×, back into a dialog with focus on ×, and × returns focus to the card name (R66, R26)', async () => {
    setUpWidth('desktop');
    const { harness, element } = await openJournalPage(http, listWithSaved());
    const name = buttonWithText(element, 'Kenyan Morning');
    await openDetailOnDesktop(harness, element);

    await cross(harness, 'phone');

    const sheet = sheetOf()!;
    expect(sheet.querySelector('app-brew-detail-dialog')).not.toBeNull();
    expect(sheet.textContent).toContain('Kenyan Morning');
    expect(document.querySelector('mat-dialog-container')).toBeNull();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(must(sheet, 'button[aria-label="Close"]')),
    );
    noApiRequest();

    await cross(harness, 'desktop');
    await vi.waitFor(() => expect(document.querySelector('mat-bottom-sheet-container')).toBeNull());
    const dialog = methodsContainer()!;
    expect(dialog.querySelector('app-brew-detail-dialog')).not.toBeNull();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(must(dialog, 'button[aria-label="Close"]')),
    );

    must(dialog, 'button[aria-label="Close"]').click();
    await vi.waitFor(() => expect(methodsContainer()).toBeNull());
    await vi.waitFor(() => expect(document.activeElement).toBe(name));
    noApiRequest();
  });

  it('"Filter & sort" stays open with its choice and focus between phone and tablet, and closes from a tablet at 1120 px (R66)', async () => {
    setUpWidth('phone');
    const { harness, element } = await openJournalPage(http, threeBrews());
    buttonWithText(element, 'Filters').click();
    await harness.fixture.whenStable();
    await settle();
    const loader = docLoader(harness);
    await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Light' }))).check();
    await harness.fixture.whenStable();
    http.expectOne('/api/brews?roast=LIGHT&sort=NEWEST&page=1').flush(threeBrews());
    await harness.fixture.whenStable();
    const sheet = sheetOf()!;
    const light = Array.from(
      sheet.querySelectorAll<HTMLButtonElement>('mat-button-toggle button'),
    ).find((button) => button.textContent?.trim() === 'Light')!;
    light.focus();

    await cross(harness, 'tablet');
    await pastFlip();
    expect(sheetOf()).toBe(sheet);
    expect(document.activeElement).toBe(light);
    expect(
      await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Light' }))).isChecked(),
    ).toBe(true);

    await cross(harness, 'phone');
    await pastFlip();
    expect(sheetOf()).toBe(sheet);
    expect(document.activeElement).toBe(light);
    expect(
      await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Light' }))).isChecked(),
    ).toBe(true);

    await cross(harness, 'tablet');
    await cross(harness, 'desktop');
    await vi.waitFor(() => expect(document.querySelector('mat-bottom-sheet-container')).toBeNull());
    expect(
      await (
        await loader.getHarness(MatSelectHarness.with({ selector: '#f-roast' }))
      ).getValueText(),
    ).toBe('Light');
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toContain('roast=LIGHT'));
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(must(harness.fixture.nativeElement, '#q')),
    );
    noApiRequest();
  });

  it('a "Filter & sort" closed earlier pulls no focus to Search on a later crossing (R66)', async () => {
    setUpWidth('phone');
    const { harness, element } = await openJournalPage(http, threeBrews());
    buttonWithText(element, 'Filters').click();
    await harness.fixture.whenStable();
    await settle();
    must(document.body, 'button[aria-label="Close filters"]').click();
    await vi.waitFor(() => expect(document.querySelector('mat-bottom-sheet-container')).toBeNull());
    const fab = fabOf(element);
    fab.focus();

    await cross(harness, 'desktop');
    await pastFlip();
    expect(document.activeElement).toBe(fab);
    noApiRequest();
  });

  it('"Filter & sort" closes when the width crosses from phone to 1120 px, keeps Roast Light and the URL, and focuses Search (R66)', async () => {
    setUpWidth('phone');
    const { harness, element } = await openJournalPage(http, threeBrews());
    buttonWithText(element, 'Filters').click();
    await harness.fixture.whenStable();
    await settle();
    const loader = docLoader(harness);
    await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Light' }))).check();
    await harness.fixture.whenStable();
    http.expectOne('/api/brews?roast=LIGHT&sort=NEWEST&page=1').flush(threeBrews());
    await harness.fixture.whenStable();

    await cross(harness, 'desktop');

    await vi.waitFor(() => expect(document.querySelector('mat-bottom-sheet-container')).toBeNull());
    expect(
      await (
        await loader.getHarness(MatSelectHarness.with({ selector: '#f-roast' }))
      ).getValueText(),
    ).toBe('Light');
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toContain('roast=LIGHT'));
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(must(harness.fixture.nativeElement, '#q')),
    );
    noApiRequest();
  });

  it('"Delete this brew?" stays where it is, with focus on "Keep brew", when the width crosses (R66)', async () => {
    setUpWidth('desktop');
    const { harness } = await openJournalPage(http, listWithSaved());
    const menu = await TestbedHarnessEnvironment.loader(harness.fixture).getHarness(
      MatMenuHarness.with({ selector: '[aria-label="Actions for Kenyan Morning"]' }),
    );
    await menu.open();
    await menu.clickItem({ text: 'Delete brew' });
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(methodsContainer()?.textContent).toContain('Delete this brew?'));
    const keep = buttonWithText(methodsContainer()!, 'Keep brew');
    await vi.waitFor(() => expect(document.activeElement).toBe(keep));

    await cross(harness, 'phone');

    const dialogs = document.querySelectorAll('mat-dialog-container');
    expect(dialogs).toHaveLength(1);
    expect(dialogs[0].textContent).toContain('Delete this brew?');
    expect(document.activeElement).toBe(keep);
    noApiRequest();
  });

  it('the create form from "+ Add brew" returns focus to the FAB after a move to phone, and the form from the FAB returns it to "+ Add brew" (R66)', async () => {
    setUpWidth('desktop');
    const { harness, element } = await openJournalPage(http, listWithSaved());
    const addBrew = buttonWithText(element, 'Add brew');
    addBrew.focus();
    addBrew.click();
    await harness.fixture.whenStable();
    await settle();

    await cross(harness, 'phone');

    buttonWithText(sheetOf()!, 'Cancel').click();
    const fab = fabOf(element);
    await vi.waitFor(() => expect(document.activeElement).toBe(fab));

    fab.click();
    await harness.fixture.whenStable();
    await settle();
    await cross(harness, 'desktop');
    await vi.waitFor(() => expect(document.querySelector('mat-bottom-sheet-container')).toBeNull());
    const drawer = must(element, 'mat-sidenav');
    await vi.waitFor(() => expect(drawer.classList.contains('mat-drawer-opened')).toBe(true));
    buttonWithText(drawer, 'Cancel').click();
    await vi.waitFor(() => expect(document.activeElement).toBe(addBrew));
    noApiRequest();
  });

  it('the form from "+ Log your first brew" returns focus to that button after a move to phone and a Cancel (R66)', async () => {
    setUpWidth('desktop');
    const { harness, element } = await openJournalPage(http, empty());
    const first = buttonWithText(element, 'Log your first brew');
    first.focus();
    first.click();
    await harness.fixture.whenStable();
    await settle();

    await cross(harness, 'phone');

    buttonWithText(sheetOf()!, 'Cancel').click();
    await vi.waitFor(() => expect(document.activeElement).toBe(first));
    noApiRequest();
  });

  it('the methods from the header return focus to the header control they came from, text on desktop and icon on phone (R66)', async () => {
    setUpWidth('desktop');
    const { harness, element } = await openJournalPage(http, listWithSaved());
    const text = buttonWithText(element, 'Manage methods');
    text.focus();
    text.click();
    http.expectOne('/api/methods').flush([...HOSTED_LIST, HOSTED_MOKA]);
    await vi.waitFor(() => expect(methodsContainer()?.textContent).toContain('Brew methods'));
    await harness.fixture.whenStable();

    await cross(harness, 'phone');

    headerMethodsIcon(element); // jsdom doesn't focus a hidden element
    must(sheetOf()!, 'button[aria-label="Close"]').click();
    await harness.fixture.whenStable();
    flushReloads(http);
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(document.activeElement).toBe(headerMethodsIcon(element)));

    headerMethodsIcon(element).click();
    http.expectOne('/api/methods').flush([...HOSTED_LIST, HOSTED_MOKA]);
    await vi.waitFor(() => expect(sheetOf()?.textContent).toContain('Brew methods'));
    await harness.fixture.whenStable();

    await cross(harness, 'desktop');
    await vi.waitFor(() => expect(document.querySelector('mat-bottom-sheet-container')).toBeNull());
    must(methodsContainer()!, 'button[aria-label="Close"]').click();
    await harness.fixture.whenStable();
    flushReloads(http);
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(document.activeElement).toBe(text));
    noApiRequest();
  });

  it('a backdrop click on the moved methods puts focus on "Manage methods" once they have closed, and leaves a focus moved to Search (R66)', async () => {
    setUpWidth('desktop');
    const { harness, element } = await openJournalPage(http, listWithSaved());
    await openHeaderMethods(harness);
    await cross(harness, 'phone');
    await pastFlip();

    headerMethodsIcon(element); // jsdom doesn't focus a hidden element
    (document.activeElement as HTMLElement).blur(); // a real mouse press on the backdrop does this
    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
    await pastFlip();
    expect(sheetOf()).toBeNull();
    expect(document.activeElement).toBe(headerMethodsIcon(element));
    flushReloads(http);
    await harness.fixture.whenStable();

    // the methods opened again over the phone sheet, then moved to the dialog
    headerMethodsIcon(element).click();
    http.expectOne('/api/methods').flush([...HOSTED_LIST, HOSTED_MOKA]);
    await vi.waitFor(() => expect(sheetOf()?.textContent).toContain('Brew methods'));
    await harness.fixture.whenStable();
    await cross(harness, 'desktop');
    await pastFlip();

    must(methodsContainer()!, 'button[aria-label="Close"]').click();
    must(document.body, '#q').focus();
    await pastFlip();
    expect(sheetOf()).toBeNull();
    expect(document.querySelector('mat-bottom-sheet-container')).toBeNull();
    expect(document.activeElement).toBe(must(document.body, '#q'));
    flushReloads(http);
    await harness.fixture.whenStable();
    noApiRequest();
  });

  it('"Done" in the methods from the form, after a move to the drawer, returns focus to the form\'s Brew method select (R66)', async () => {
    setUpWidth('phone');
    const harness = await openJournalForm(http, true);
    await chooseManageMethods(http, harness);

    await cross(harness, 'desktop');
    await vi.waitFor(() => expect(document.querySelector('mat-bottom-sheet-container')).toBeNull());
    buttonWithText(methodsContainer()!, 'Done').click();
    await harness.fixture.whenStable();
    flushReloads(http);
    await harness.fixture.whenStable();

    const drawer = must(harness.fixture.nativeElement, 'mat-sidenav');
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(must(drawer, 'mat-select#method-btn')),
    );
    noApiRequest();
  });

  it('Back closes the methods moved from the header to a phone sheet, with focus on the icon "Manage methods" (R66)', async () => {
    setUpWidth('desktop');
    const { harness, element } = await openJournalPage(http, listWithSaved());
    await openHeaderMethods(harness);
    await cross(harness, 'phone');
    await pastFlip();
    headerMethodsIcon(element); // jsdom doesn't focus a hidden element
    expect(sheetOf()!.contains(document.activeElement)).toBe(true);

    TestBed.inject(Location).back();

    await vi.waitFor(() => expect(sheetOf()).toBeNull());
    await vi.waitFor(() => expect(document.activeElement).toBe(headerMethodsIcon(element)));
    flushReloads(http);
    await harness.fixture.whenStable();
    expect(document.activeElement).toBe(headerMethodsIcon(element));
    noApiRequest();
  });

  it('Back closes the methods moved from the header to a dialog, with focus on the text "Manage methods" (R66)', async () => {
    setUpWidth('phone');
    const { harness, element } = await openJournalPage(http, listWithSaved());
    headerMethodsIcon(element).click();
    http.expectOne('/api/methods').flush([...HOSTED_LIST, HOSTED_MOKA]);
    await vi.waitFor(() => expect(sheetOf()?.textContent).toContain('Brew methods'));
    await harness.fixture.whenStable();
    await cross(harness, 'desktop');
    await pastFlip();
    expect(methodsContainer()!.contains(document.activeElement)).toBe(true);

    TestBed.inject(Location).back();

    await vi.waitFor(() => expect(methodsContainer()).toBeNull());
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(buttonWithText(element, 'Manage methods')),
    );
    flushReloads(http);
    await harness.fixture.whenStable();
    expect(document.activeElement).toBe(buttonWithText(element, 'Manage methods'));
    noApiRequest();
  });

  it("Back closes the methods from the form after a move to the drawer, with focus on the form's Brew method select (R66)", async () => {
    setUpWidth('phone');
    const harness = await openJournalForm(http, true);
    await chooseManageMethods(http, harness);
    await cross(harness, 'desktop');
    await pastFlip();
    expect(methodsContainer()!.contains(document.activeElement)).toBe(true);

    TestBed.inject(Location).back();

    await vi.waitFor(() => expect(methodsContainer()).toBeNull());
    const drawer = must(harness.fixture.nativeElement, 'mat-sidenav');
    must(drawer, 'app-brew-form');
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(must(drawer, 'mat-select#method-btn')),
    );
    flushReloads(http);
    await harness.fixture.whenStable();
    expect(document.activeElement).toBe(must(drawer, 'mat-select#method-btn'));
    noApiRequest();
  });

  it('the edit form from the ⋮ returns focus to that ⋮ after a move to phone and a Cancel (R66, R53)', async () => {
    setUpWidth('desktop');
    const { harness, element } = await openJournalPage(http, listWithSaved());
    await openEditFromMenu(harness);

    await cross(harness, 'phone');

    buttonWithText(sheetOf()!, 'Cancel').click();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        must(element, 'button[aria-label="Actions for Kenyan Morning"]'),
      ),
    );
    noApiRequest();
  });

  it('"Edit brew" in the detail moved to a sheet opens the edit form with Kenyan Morning (R66, R26)', async () => {
    setUpWidth('desktop');
    const { harness, element } = await openJournalPage(http, listWithSaved());
    await openDetailOnDesktop(harness, element);

    await cross(harness, 'phone');

    await vi.waitFor(() =>
      expect(sheetOf()?.querySelector('app-brew-detail-dialog')).not.toBeNull(),
    );
    buttonWithText(sheetOf()!, 'Edit brew').click();
    await vi.waitFor(() => expect(document.querySelector('app-brew-form')).not.toBeNull());
    await vi.waitFor(() => expect(brewFormName()).toBe('Kenyan Morning'));
    noApiRequest();
  });

  it('the detail crossing runs none of the close: no edit form, no "Delete this brew?" and no request (R66)', async () => {
    setUpWidth('desktop');
    const { harness, element } = await openJournalPage(http, listWithSaved());
    await openDetailOnDesktop(harness, element);

    await cross(harness, 'phone');
    await vi.waitFor(() =>
      expect(document.querySelector('mat-bottom-sheet-container')).not.toBeNull(),
    );
    await cross(harness, 'desktop');
    await vi.waitFor(() => expect(document.querySelector('mat-bottom-sheet-container')).toBeNull());
    await settle();

    expect(document.querySelector('app-brew-form')).toBeNull();
    expect(document.body.textContent).not.toContain('Delete this brew?');
    noApiRequest();
  });

  it('after a moved overlay closes, focus is never on <body> (R66)', async () => {
    setUpWidth('desktop');
    const { harness, element } = await openJournalPage(http, listWithSaved());
    const addBrew = buttonWithText(element, 'Add brew');
    addBrew.focus();
    addBrew.click();
    await harness.fixture.whenStable();
    await settle();
    await cross(harness, 'phone');
    buttonWithText(sheetOf()!, 'Cancel').click();
    await vi.waitFor(() => expect(document.activeElement).toBe(fabOf(element)));
    expect(document.activeElement).not.toBe(document.body);

    headerMethodsIcon(element).click();
    http.expectOne('/api/methods').flush([...HOSTED_LIST, HOSTED_MOKA]);
    await vi.waitFor(() => expect(sheetOf()?.textContent).toContain('Brew methods'));
    await harness.fixture.whenStable();
    await cross(harness, 'desktop');
    await vi.waitFor(() => expect(document.querySelector('mat-bottom-sheet-container')).toBeNull());
    must(methodsContainer()!, 'button[aria-label="Close"]').click();
    await harness.fixture.whenStable();
    flushReloads(http);
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(document.activeElement).not.toBe(document.body));
    expect(document.activeElement).not.toBe(document.body);
    noApiRequest();
  });

  // one of the methods over the form takes the focus: the new name input (typed "Chem"), × "Close",
  // a row's pencil, or "Keep method" in the delete step
  async function focusMethodsTarget(
    harness: RouterTestingHarness,
    target: MethodsTarget,
  ): Promise<HTMLElement> {
    if (target === 'keep') {
      must(document.body, 'button[aria-label="Delete Moka Pot"]').click();
      await harness.fixture.whenStable();
      http.expectOne('/api/methods/5/brews').flush(MOKA_BREWS);
      await harness.fixture.whenStable();
    }
    const scope = methodsContainer()!;
    let element: HTMLElement;
    if (target === 'add') {
      element = must(scope, '#new-m');
      (element as HTMLInputElement).value = 'Chem';
      element.dispatchEvent(new Event('input'));
    } else if (target === 'close') {
      element = must(scope, 'button[aria-label="Close"]');
    } else if (target === 'rename') {
      element = must(scope, 'button[aria-label="Rename Espresso"]');
    } else {
      element = buttonWithText(scope, 'Keep method');
    }
    element.focus();
    return element;
  }

  type MethodsTarget = 'add' | 'close' | 'rename' | 'keep';
  const TARGETS: { name: string; target: MethodsTarget }[] = [
    { name: 'the new method input', target: 'add' },
    { name: '"Close"', target: 'close' },
    { name: '"Rename Espresso"', target: 'rename' },
    { name: '"Keep method"', target: 'keep' },
  ];
  const FOCUS_CASES = TARGETS.flatMap((row) => [
    { ...row, from: 'desktop' as Width, to: 'phone' as Width },
    { ...row, from: 'phone' as Width, to: 'desktop' as Width },
  ]);

  it.each(FOCUS_CASES)(
    'focus stays on $name in the methods over the form, $from to $to (R66)',
    async ({ target, from, to }) => {
      setUpWidth(from);
      const harness = await openJournalForm(http, from === 'phone');
      await chooseManageMethods(http, harness);
      const element = await focusMethodsTarget(harness, target);

      await cross(harness, to);
      await pastFlip();
      expect(document.activeElement).toBe(element);
      expect(methodsContainer()!.contains(element)).toBe(true);
      if (target === 'add') expect((element as HTMLInputElement).value).toBe('Chem');
      noApiRequest();
    },
  );

  it('focus on <body> before the move lands on × "Close" of the methods over the form (R66)', async () => {
    setUpWidth('desktop');
    const harness = await openJournalForm(http, false);
    await chooseManageMethods(http, harness);
    (document.activeElement as HTMLElement | null)?.blur();
    expect(document.activeElement).toBe(document.body);

    await cross(harness, 'phone');
    await pastFlip();
    expect(document.activeElement).toBe(must(methodsContainer()!, 'button[aria-label="Close"]'));
    noApiRequest();
  });

  it('a crossing with no "Filter & sort" open leaves the focus on the FAB, not on Search (R66)', async () => {
    setUpWidth('phone');
    const { harness, element } = await openJournalPage(http, threeBrews());
    const fab = fabOf(element);
    fab.focus();

    await cross(harness, 'desktop');
    await settle();

    expect(document.activeElement).toBe(fab);
    noApiRequest();
  });

  it('after a move, × on the detail whose card a search removed returns focus to the heading "Your brews" (R66, R26)', async () => {
    setUpWidth('desktop');
    const { harness, element } = await openJournalPage(http, listWithSaved());
    await openDetailOnDesktop(harness, element);
    await cross(harness, 'phone');
    await vi.waitFor(() =>
      expect(sheetOf()?.querySelector('app-brew-detail-dialog')).not.toBeNull(),
    );
    await cross(harness, 'desktop');
    await vi.waitFor(() => expect(document.querySelector('mat-bottom-sheet-container')).toBeNull());

    TestBed.inject(JournalStore).setSearch('Sunday');
    await new Promise((resolve) => setTimeout(resolve, 300));
    const sunday = { ...listWithSaved(), items: [{ ...SAVED, id: 8, name: 'Sunday Moka' }] };
    await vi.waitFor(() =>
      http.expectOne((request) => request.url.startsWith('/api/brews')).flush(sunday),
    );
    await harness.fixture.whenStable();

    must(methodsContainer()!, 'button[aria-label="Close"]').click();
    await vi.waitFor(() => expect(methodsContainer()).toBeNull());
    await vi.waitFor(() => expect(document.activeElement).toBe(must(element, 'h1[tabindex="-1"]')));
    noApiRequest();
  });

  // the calendar of the edit form, opened from its button or from #date with Alt + Down
  function openCalendarFrom(opener: 'button' | 'date'): HTMLElement {
    if (opener === 'button') {
      const button = must(document.body, '[data-field="date"] .mat-datepicker-toggle button');
      button.focus();
      button.click();
      return button;
    }
    const input = must(document.body, '#date');
    input.focus();
    const event = new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true });
    Object.defineProperty(event, 'keyCode', { value: 40 });
    input.dispatchEvent(event);
    return input;
  }

  // the list of a select: its trigger is the mat-select element, which takes the focus
  async function openSelectList(
    harness: RouterTestingHarness,
    selector: string,
  ): Promise<HTMLElement> {
    const select = must(document.body, `mat-select${selector}`);
    select.focus();
    await (await docLoader(harness).getHarness(MatSelectHarness.with({ selector }))).open();
    return select;
  }

  function calendarShown(): boolean {
    return document.querySelector('.mat-datepicker-content') !== null;
  }

  function listShown(): boolean {
    return document.querySelector('.mat-mdc-select-panel') !== null;
  }

  it.each([
    { name: 'the calendar button', opener: 'button' as const },
    { name: '#date', opener: 'date' as const },
  ])(
    'the calendar opened from $name closes on a crossing with focus back on it and the date kept (R66)',
    async ({ opener }) => {
      setUpWidth('desktop');
      const { harness } = await openJournalPage(http, listWithSaved());
      await openEditFromMenu(harness);
      for (const to of ['phone', 'desktop'] as const) {
        const trigger = openCalendarFrom(opener);
        await vi.waitFor(() => expect(calendarShown()).toBe(true));

        await cross(harness, to);
        await pastFlip();
        expect(calendarShown()).toBe(false);
        expect(document.activeElement).toBe(trigger);
        expect((must(document.body, '#date') as HTMLInputElement).value).toBe('1 Nov 2026');
      }
      noApiRequest();
    },
  );

  it.each([
    { name: 'the Brew method list', selector: '#method-btn', value: 'Pour Over' },
    { name: 'the "Move all brews to" list', selector: '#dl-all', value: 'Other' },
    {
      name: 'the "Move “Brew 1” to" list',
      selector: '[aria-label="Move “Brew 1” to"]',
      value: 'Other',
    },
  ])(
    '$name closes on a crossing, keeps its choice, and focus is on the select (R66)',
    async ({ selector, value }) => {
      setUpWidth('desktop');
      const { harness } = await openJournalPage(http, listWithSaved());
      if (selector === '#method-btn') {
        await openEditFromMenu(harness);
      } else {
        await openMokaStep(harness);
      }
      for (const to of ['phone', 'desktop'] as const) {
        const select = await openSelectList(harness, selector);
        await vi.waitFor(() => expect(listShown()).toBe(true));

        await cross(harness, to);
        await pastFlip();
        expect(listShown()).toBe(false);
        expect(document.activeElement).toBe(select);
        expect(
          await (
            await docLoader(harness).getHarness(MatSelectHarness.with({ selector }))
          ).getValueText(),
        ).toBe(value);
      }
      noApiRequest();
    },
  );

  it.each([
    { name: '"Move all brews to"', selector: '#dl-all' },
    { name: 'the "Move “Brew 1” to" list', selector: '[aria-label="Move “Brew 1” to"]' },
  ])(
    '$name with the methods over the form closes on a crossing, keeps every choice, and focus is on the select (R66)',
    async ({ selector }) => {
      setUpWidth('desktop');
      const harness = await openJournalForm(http, false);
      await chooseManageMethods(http, harness);
      must(document.body, 'button[aria-label="Delete Moka Pot"]').click();
      await harness.fixture.whenStable();
      http.expectOne('/api/methods/5/brews').flush(MOKA_BREWS);
      await harness.fixture.whenStable();
      await (
        await docLoader(harness).getHarness(
          MatSelectHarness.with({ selector: '[aria-label="Move “Brew 2” to"]' }),
        )
      ).clickOptions({ text: 'AeroPress' });

      for (const to of ['phone', 'desktop'] as const) {
        const select = await openSelectList(harness, selector);
        await vi.waitFor(() => expect(listShown()).toBe(true));

        await cross(harness, to);
        await pastFlip();
        expect(listShown()).toBe(false);
        expect(document.activeElement).toBe(select);
        expect(
          await (
            await docLoader(harness).getHarness(MatSelectHarness.with({ selector }))
          ).getValueText(),
        ).toBe('Other');
        expect(must(document.body, 'p.summary').textContent.trim()).toBe(
          '2 to Other · 1 to AeroPress',
        );
      }
      noApiRequest();
    },
  );

  it.each([
    { from: 'desktop' as const, to: 'phone' as const },
    { from: 'phone' as const, to: 'desktop' as const },
  ])(
    'a crossing while the form is closing keeps the form, $from to $to (R66)',
    async ({ from, to }) => {
      setUpWidth(from);
      const { harness } = await openJournalPage(http, listWithSaved());
      if (from === 'desktop') {
        await openEditFromMenu(harness);
      } else {
        await openEditSheet(harness);
      }
      const form = must(document.body, 'app-brew-form');

      // no await between the click and the crossing: the form is still closing when the width changes
      buttonWithText(form, 'Cancel').click();
      await cross(harness, to);
      await pastFlip();

      expect(document.querySelectorAll('app-brew-form')).toHaveLength(1);
      expect(document.querySelector('app-brew-form')).toBe(form);
      if (to === 'phone') {
        expect(sheetOf()?.contains(form)).toBe(true);
      } else {
        expect(must(document.body, 'mat-sidenav.mat-drawer-opened').contains(form)).toBe(true);
      }
      expect(brewFormName()).toBe('Kenyan Morning');
      noApiRequest();

      buttonWithText(must(document.body, 'app-brew-form'), 'Cancel').click();
      await harness.fixture.whenStable();
      await vi.waitFor(() => expect(document.querySelector('app-brew-form')).toBeNull());
      await vi.waitFor(() =>
        expect(document.activeElement).toBe(
          must(document.body, 'button[aria-label="Actions for Kenyan Morning"]'),
        ),
      );
    },
  );

  it('a calendar flipped right after its opening click closes too, and the next click opens it (R66)', async () => {
    setUpWidth('desktop');
    const { harness } = await openJournalPage(http, listWithSaved());
    await openEditFromMenu(harness);
    const button = openCalendarFrom('button');

    await cross(harness, 'phone');
    await pastFlip();
    expect(calendarShown()).toBe(false);
    expect(document.activeElement).toBe(button);

    button.click();
    await vi.waitFor(() => expect(calendarShown()).toBe(true));
    noApiRequest();
  });

  it('a calendar whose close Material ignores is closed by the next try (R66)', async () => {
    setUpWidth('desktop');
    const { harness } = await openJournalPage(http, listWithSaved());
    await openEditFromMenu(harness);
    const button = openCalendarFrom('button');
    await vi.waitFor(() => expect(calendarShown()).toBe(true));
    const close = vi
      .spyOn(MatDatepicker.prototype, 'close')
      .mockImplementationOnce(() => undefined);

    await cross(harness, 'phone');
    expect(calendarShown()).toBe(true);
    await pastFlip();
    expect(calendarShown()).toBe(false);
    expect(document.activeElement).toBe(button);
    close.mockRestore();
    noApiRequest();
  });

  it('with animations on, a calendar flipped right after its opening click closes with focus back on its button (R66)', async () => {
    TestBed.overrideProvider(MATERIAL_ANIMATIONS, { useValue: { animationsDisabled: false } });
    setUpWidth('desktop');
    const { harness } = await openJournalPage(http, listWithSaved());
    await openEditFromMenu(harness);
    const button = openCalendarFrom('button');

    await cross(harness, 'phone');
    expect(calendarShown()).toBe(true);
    await pastFlip();
    expect(calendarShown()).toBe(false);
    expect(document.activeElement).toBe(button);
    expect((must(document.body, '#date') as HTMLInputElement).value).toBe('1 Nov 2026');
    noApiRequest();
  });

  it('focus moved to Origin while the calendar is still open stays there (R66)', async () => {
    setUpWidth('desktop');
    const { harness } = await openJournalPage(http, listWithSaved());
    await openEditFromMenu(harness);
    openCalendarFrom('button');
    await vi.waitFor(() => expect(calendarShown()).toBe(true));
    await vi.waitFor(() =>
      expect(document.activeElement?.closest('.mat-datepicker-content')).toBeTruthy(),
    );
    const close = vi
      .spyOn(MatDatepicker.prototype, 'close')
      .mockImplementationOnce(() => undefined);

    let shownAtMove = false;
    setTimeout(() => {
      shownAtMove = calendarShown();
      must(document.body, '#origin').focus();
    }, 10);
    await cross(harness, 'phone');
    await pastFlip();
    expect(shownAtMove).toBe(true);
    expect(calendarShown()).toBe(false);
    expect(document.activeElement).toBe(must(document.body, '#origin'));
    close.mockRestore();
    noApiRequest();
  });

  it('with no popup open, a crossing keeps the focus in Origin (R66)', async () => {
    setUpWidth('desktop');
    const harness = await editInDrawer();

    await cross(harness, 'phone');
    await pastFlip();
    expect(document.activeElement).toBe(must(document.body, '#origin'));
    expect(calendarShown()).toBe(false);
    expect(listShown()).toBe(false);
    noApiRequest();
  });
});

describe('JournalPage: the filtered method is gone (R71, B35)', () => {
  let http: HttpTestingController;
  let toaster: { show: Mock };

  const DELETE_MOKA = { method: 'POST', url: '/api/methods/5/delete' };
  const DARK_SORTED = '/api/brews?roast=DARK&sort=HIGHEST&page=1';
  const U = '/journal?methodId=5&roast=DARK&sort=HIGHEST&page=2';
  const U_REQUEST = '/api/brews?methodId=5&roast=DARK&sort=HIGHEST&page=2';

  beforeEach(() => {
    http = configureOverlayTest(desktopBreakpoints);
    toaster = TestBed.inject(Toaster) as unknown as { show: Mock };
  });

  function isBrewsGet(request: { method: string; url: string }): boolean {
    return request.method === 'GET' && request.url.startsWith('/api/brews');
  }

  function dialogContainer(): HTMLElement {
    return must(document.body, 'mat-dialog-container');
  }

  function chipTexts(element: HTMLElement): string[] {
    return Array.from(element.querySelectorAll('.chip')).map((c) => c.textContent.trim());
  }

  // the journal with its methods answered and its first list answered with `body`
  async function openFiltered(
    url: string,
    request: string,
    body: BrewPage = page(1, 12, 1),
  ): Promise<RouterTestingHarness> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, JournalPage);
    http.expectOne('/api/methods').flush([...HOSTED_LIST, HOSTED_MOKA]);
    TestBed.flushEffects();
    await harness.fixture.whenStable();
    http.expectOne(request).flush(body);
    await harness.fixture.whenStable();
    return harness;
  }

  // "Manage methods" in the header, its own GET answered with `methods`
  async function openDialog(
    harness: RouterTestingHarness,
    methods: BrewMethod[] = [...HOSTED_LIST, HOSTED_MOKA],
  ): Promise<void> {
    buttonWithText(harness.fixture.nativeElement, 'Manage methods').click();
    http.expectOne('/api/methods').flush(methods);
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(dialogContainer().textContent).toContain('Brew methods'));
  }

  // Moka Pot's trash clicked and its brews answered: the delete step is open
  async function openMokaStep(harness: RouterTestingHarness, brews: MethodBrew[]): Promise<void> {
    dialogContainer()
      .querySelector<HTMLButtonElement>('button[aria-label="Delete Moka Pot"]')!
      .click();
    await harness.fixture.whenStable();
    http.expectOne('/api/methods/5/brews').flush(brews);
    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(dialogContainer().textContent).toContain('Delete “Moka Pot”?'));
  }

  // the Reset (R71): the selects, the chips, the one URL write and the corrected list
  function expectReset(harness: RouterTestingHarness, navigate: unknown): void {
    const element: HTMLElement = harness.fixture.nativeElement;
    expect(must(element, '#f-method').textContent).toContain('All methods');
    expect(must(element, '#f-sort').textContent).toContain('Highest rated');
    expect(chipTexts(element)).toEqual(['Dark roast']);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith([], {
      queryParams: { roast: 'DARK', sort: 'HIGHEST' },
      replaceUrl: true,
      scroll: 'manual',
    });
    expect(TestBed.inject(Router).url).toBe('/journal?roast=DARK&sort=HIGHEST');
  }

  // the dialog's delete of Moka Pot, answered with `status`; the methods reload answers `methods`
  async function deleteMoka(
    harness: RouterTestingHarness,
    brews: MethodBrew[],
    answer: { status: number; body: object },
    methods: BrewMethod[],
  ): Promise<void> {
    await openMokaStep(harness, brews);
    dialogButtonOf('Delete method').click();
    await harness.fixture.whenStable();
    const post = http.expectOne(DELETE_MOKA);
    if (answer.status === 200) post.flush(answer.body);
    else post.flush(answer.body, { status: answer.status, statusText: 'Error' });
    await vi.waitFor(() => http.expectOne('/api/methods').flush(methods));
    await harness.fixture.whenStable();
  }

  function dialogButtonOf(text: string): HTMLButtonElement {
    return buttonWithText(dialogContainer(), text);
  }

  it('Moka Pot with one brew, deleted in the dialog: the filter goes back to "All methods", the list reloads and one toast shows (R71, B35)', async () => {
    const harness = await openFiltered(U, U_REQUEST);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    await openDialog(harness);
    await deleteMoka(
      harness,
      [MOKA_BREW],
      { status: 200, body: { reassignedBrewCount: 1 } },
      HOSTED_LIST,
    );
    http.expectOne(DARK_SORTED).flush(page(1, 12, 1));
    TestBed.flushEffects();
    await harness.fixture.whenStable();

    expectReset(harness, navigate);
    expect(toaster.show).toHaveBeenCalledTimes(1);
  });

  it('Moka Pot with no brews, deleted with the inline "Delete method": the filter is reset and the list reloads (R71, B35)', async () => {
    const harness = await openFiltered(U, U_REQUEST);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    await openDialog(harness);
    await deleteMoka(harness, [], { status: 200, body: { reassignedBrewCount: 0 } }, HOSTED_LIST);
    http.expectOne(DARK_SORTED).flush(page(1, 12, 1));
    TestBed.flushEffects();
    await harness.fixture.whenStable();

    expectReset(harness, navigate);
    expect(toaster.show).toHaveBeenCalledTimes(1);
  });

  it('Moka Pot answered 404 METHOD_NOT_FOUND in the dialog: the filter is reset (R71, R38)', async () => {
    const harness = await openFiltered(U, U_REQUEST);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    await openDialog(harness);
    await deleteMoka(harness, [], { status: 404, body: { code: 'METHOD_NOT_FOUND' } }, HOSTED_LIST);
    http.expectOne(DARK_SORTED).flush(page(1, 12, 1));
    TestBed.flushEffects();
    await harness.fixture.whenStable();

    expectReset(harness, navigate);
  });

  it('Moka Pot deleted in another tab: the methods dialog opened and its list without Moka Pot resets the filter, with no toast (R71, B35)', async () => {
    const harness = await openFiltered(U, U_REQUEST);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    await openDialog(harness, HOSTED_LIST);
    http.expectOne(DARK_SORTED).flush(page(1, 12, 1));
    TestBed.flushEffects();
    await harness.fixture.whenStable();

    expectReset(harness, navigate);
    expect(toaster.show).not.toHaveBeenCalled();
  });

  it('a Back to an entry that still holds the deleted method replaces it with the URL of the list on screen, without a request (R71)', async () => {
    const harness = await openFiltered(
      '/journal?methodId=5',
      '/api/brews?methodId=5&sort=NEWEST&page=1',
    );
    buttonWithText(harness.fixture.nativeElement, 'Clear all').click();
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
    await harness.fixture.whenStable();
    TestBed.inject(MethodStore).load();
    http.expectOne('/api/methods').flush(HOSTED_LIST);
    TestBed.flushEffects();
    await harness.fixture.whenStable();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');

    await TestBed.inject(Router).navigateByUrl('/journal?methodId=5');
    await harness.fixture.whenStable();
    TestBed.flushEffects();
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/journal');
    expect(navigate).toHaveBeenLastCalledWith([], {
      queryParams: {},
      replaceUrl: true,
      scroll: 'manual',
    });
    expect(http.match(isBrewsGet)).toHaveLength(0);
  });

  it('a Back to an entry with another param loads the list without the method and replaces the URL (R71)', async () => {
    const harness = await openFiltered(
      '/journal?methodId=5',
      '/api/brews?methodId=5&sort=NEWEST&page=1',
    );
    buttonWithText(harness.fixture.nativeElement, 'Clear all').click();
    http.expectOne('/api/brews?sort=NEWEST&page=1').flush(page(1, 12, 1));
    await harness.fixture.whenStable();
    TestBed.inject(MethodStore).load();
    http.expectOne('/api/methods').flush(HOSTED_LIST);
    TestBed.flushEffects();
    await harness.fixture.whenStable();

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    await TestBed.inject(Router).navigateByUrl('/journal?methodId=5&roast=DARK');
    await harness.fixture.whenStable();
    http.expectOne('/api/brews?roast=DARK&sort=NEWEST&page=1').flush(page(1, 12, 1));
    TestBed.flushEffects();
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/journal?roast=DARK');
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith([], {
      queryParams: { roast: 'DARK' },
      replaceUrl: true,
      scroll: 'manual',
    });
  });

  it('after the method is gone, the search, roast, minimum rating and sort stay and page 1 loads with no toast (R71, B35)', async () => {
    const harness = await openFiltered(
      '/journal?q=kenya&methodId=5&roast=DARK&minRating=4&sort=HIGHEST&page=2',
      '/api/brews?q=kenya&methodId=5&roast=DARK&minRating=4&sort=HIGHEST&page=2',
      page(13, 12, 2),
    );
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');

    TestBed.inject(MethodStore).load();
    http.expectOne('/api/methods').flush(HOSTED_LIST);
    TestBed.flushEffects();
    await harness.fixture.whenStable();
    http
      .expectOne('/api/brews?q=kenya&roast=DARK&minRating=4&sort=HIGHEST&page=1')
      .flush(page(1, 12, 1));
    TestBed.flushEffects();
    await harness.fixture.whenStable();

    const element: HTMLElement = harness.fixture.nativeElement;
    expect((must(element, '#q') as HTMLInputElement).value).toBe('kenya');
    expect(must(element, '#f-method').textContent).toContain('All methods');
    expect(must(element, '#f-min').textContent).toContain('4+ beans');
    expect(must(element, '#f-sort').textContent).toContain('Highest rated');
    expect(chipTexts(element)).toEqual(['“kenya”', 'Dark roast', '4+ beans']);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith([], {
      queryParams: { q: 'kenya', roast: 'DARK', minRating: 4, sort: 'HIGHEST' },
      replaceUrl: true,
      scroll: 'manual',
    });
    expect(toaster.show).not.toHaveBeenCalled();
  });

  it('a method kept in the list stays as the filter and the URL, with no navigation (R71, B35)', async () => {
    const harness = await openFiltered(
      '/journal?methodId=4',
      '/api/brews?methodId=4&sort=NEWEST&page=1',
    );
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');

    TestBed.inject(MethodStore).load();
    http.expectOne('/api/methods').flush(HOSTED_LIST);
    TestBed.flushEffects();
    await harness.fixture.whenStable();

    expect(http.match(isBrewsGet)).toHaveLength(0);
    expect(navigate).not.toHaveBeenCalled();
    expect(chipTexts(harness.fixture.nativeElement)).toContain('AeroPress');
  });

  it('a failed methods reload keeps the filter until a later list answers without the method (R71, B35)', async () => {
    const harness = await openFiltered(U, U_REQUEST);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');

    TestBed.inject(MethodStore).load();
    http.expectOne('/api/methods').flush({}, { status: 503, statusText: 'Service Unavailable' });
    TestBed.flushEffects();
    await harness.fixture.whenStable();

    expect(http.match(isBrewsGet)).toHaveLength(0);
    expect(navigate).not.toHaveBeenCalled();
    expect(chipTexts(harness.fixture.nativeElement)).toContain('Moka Pot');

    TestBed.inject(MethodStore).load();
    http.expectOne('/api/methods').flush(HOSTED_LIST);
    TestBed.flushEffects();
    await harness.fixture.whenStable();
    http.expectOne(DARK_SORTED).flush(page(1, 12, 1));
    TestBed.flushEffects();
    await harness.fixture.whenStable();

    expectReset(harness, navigate);
  });
});
