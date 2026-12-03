import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { type Mock, vi } from 'vitest';
import { BREWLOG_FORM_FIELD_OPTIONS } from '../../core/form-field-options';
import { BrewMethod } from '../../core/models';
import { Toaster } from '../../core/toast';
import { MethodsDialog } from './methods-dialog';

function builtIn(
  id: number,
  name: string,
  iconKey: string,
  position: number,
  brewCount: number,
): BrewMethod {
  return { id, name, iconKey, predefined: true, protected: false, position, brewCount };
}

const SEEDED: BrewMethod[] = [
  builtIn(1, 'Espresso', 'espresso', 1, 1),
  builtIn(2, 'Pour Over', 'pour-over', 2, 14),
  builtIn(3, 'French Press', 'french-press', 3, 0),
  builtIn(4, 'AeroPress', 'aeropress', 4, 0),
  builtIn(5, 'Moka Pot', 'moka-pot', 5, 0),
  builtIn(6, 'Cold Brew', 'cold-brew', 6, 0),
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

const CHEMEX: BrewMethod = {
  id: 8,
  name: 'chemex',
  iconKey: 'cup',
  predefined: false,
  protected: false,
  position: null,
  brewCount: 0,
};

const ADDED: BrewMethod = {
  id: 9,
  name: 'Chemex',
  iconKey: 'cup',
  predefined: false,
  protected: false,
  position: null,
  brewCount: 0,
};

const POST = { method: 'POST', url: '/api/methods' };

describe('MethodsDialog', () => {
  let fixture: ComponentFixture<MethodsDialog>;
  let loader: HarnessLoader;
  let http: HttpTestingController;
  let toaster: { show: Mock };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MethodsDialog],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Toaster, useValue: { show: vi.fn() } },
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
        { provide: MatDialogRef, useValue: { close: vi.fn(), disableClose: false } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    toaster = TestBed.inject(Toaster) as unknown as { show: Mock };
    fixture = TestBed.createComponent(MethodsDialog);
    loader = TestbedHarnessEnvironment.loader(fixture);
  });

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  // opens the dialog and answers its GET /api/methods
  async function loadedWith(methods: BrewMethod[]): Promise<void> {
    fixture.detectChanges();
    http.expectOne('/api/methods').flush(methods);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function loadFailed(): Promise<void> {
    fixture.detectChanges();
    http.expectOne('/api/methods').flush(null, { status: 0, statusText: 'Unknown Error' });
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function rowNames(): string[] {
    return Array.from(el().querySelectorAll('li.m-row strong')).map((s) =>
      (s.textContent ?? '').trim(),
    );
  }

  function rowFor(name: string): HTMLElement {
    const row = Array.from(el().querySelectorAll<HTMLElement>('li.m-row')).find(
      (li) => li.querySelector('strong')?.textContent.trim() === name,
    );
    if (!row) {
      throw new Error(`no row "${name}"`);
    }
    return row;
  }

  function highlightedNames(): string[] {
    return Array.from(el().querySelectorAll<HTMLElement>('li.m-row.highlight')).map(
      (li) => li.querySelector('strong')?.textContent.trim() ?? '',
    );
  }

  function addInput(): HTMLInputElement {
    return el().querySelector<HTMLInputElement>('#new-m')!;
  }

  function addButtonEl(): HTMLButtonElement {
    return el().querySelector<HTMLButtonElement>('[data-field="add"] button')!;
  }

  async function input(): Promise<MatInputHarness> {
    return loader.getHarness(MatInputHarness.with({ selector: '#new-m' }));
  }

  async function addButton(): Promise<MatButtonHarness> {
    return loader.getHarness(MatButtonHarness.with({ text: 'Add' }));
  }

  async function addErrors(): Promise<string[]> {
    return (
      await loader.getHarness(MatFormFieldHarness.with({ ancestor: '[data-field="add"]' }))
    ).getTextErrors();
  }

  function addFieldInvalid(): boolean {
    return (
      el()
        .querySelector('[data-field="add"] .mat-mdc-form-field')
        ?.classList.contains('mat-form-field-invalid') ?? false
    );
  }

  async function typeAndAdd(text: string): Promise<void> {
    await (await input()).setValue(text);
    await (await addButton()).click();
  }

  describe('list and add', () => {
    it('lists the methods in order with their counts, and Other is protected', async () => {
      await loadedWith([...SEEDED, CHEMEX]);

      expect(rowNames()).toEqual([
        'Espresso',
        'Pour Over',
        'French Press',
        'AeroPress',
        'Moka Pot',
        'Cold Brew',
        'chemex',
        'Other',
      ]);
      expect(rowFor('Espresso').textContent).toContain('1 brew');
      expect(rowFor('Espresso').textContent).not.toContain('1 brews');
      expect(rowFor('Pour Over').textContent).toContain('14 brews');
      expect(rowFor('chemex').textContent).toContain('0 brews · added by you');
      expect(rowFor('Other').textContent).toContain('PROTECTED');
      expect(rowFor('Other').querySelectorAll('button')).toHaveLength(0);
    });

    it('adds " Chemex " with one POST, highlights its row, toasts it and clears and refocuses the input', async () => {
      await loadedWith(SEEDED);

      await typeAndAdd(' Chemex ');
      const request = http.expectOne(POST);
      expect(request.request.body).toEqual({ name: ' Chemex ' });
      request.flush(ADDED, { status: 201, statusText: 'Created' });
      await fixture.whenStable();
      fixture.detectChanges();

      expect(highlightedNames()).toEqual(['Chemex']);
      expect(rowFor('Chemex').textContent).toContain('0 brews · added by you');
      expect(toaster.show).toHaveBeenCalledWith('“Chemex” added');
      expect(addInput().value).toBe('');
      expect(document.activeElement).toBe(addInput());
    });
  });

  describe('negative', () => {
    it('an empty name shows "Enter a method name" with the alert icon and sends nothing', async () => {
      await loadedWith(SEEDED);
      expect(await addErrors()).toEqual([]);
      expect(addFieldInvalid()).toBe(false);

      await (await addButton()).click();

      expect(await addErrors()).toEqual(['Enter a method name']);
      expect(
        el().querySelector('[data-field="add"] mat-error mat-icon')?.getAttribute('svgicon'),
      ).toBe('alert');
      expect(addFieldInvalid()).toBe(true);
      http.expectNone(POST);
    });

    it('a typed name clears the error, and the next add sends exactly one POST', async () => {
      await loadedWith(SEEDED);
      await (await addButton()).click();
      expect(addFieldInvalid()).toBe(true);

      await typeAndAdd('Chemex');

      expect(addFieldInvalid()).toBe(false);
      expect(await addErrors()).toEqual([]);
      http.expectOne(POST);
    });

    it('a name of 51 characters shows "Method name can be at most 50 characters" and sends nothing', async () => {
      await loadedWith(SEEDED);

      await typeAndAdd('a'.repeat(51));

      expect(await addErrors()).toEqual(['Method name can be at most 50 characters']);
      expect(addFieldInvalid()).toBe(true);
      http.expectNone(POST);
    });

    it('"pour over" shows the duplicate message and sends nothing', async () => {
      await loadedWith(SEEDED);

      await typeAndAdd('pour over');

      expect(await addErrors()).toEqual([
        '“Pour Over” already exists. Method names must be unique.',
      ]);
      expect(addFieldInvalid()).toBe(true);
      http.expectNone(POST);
    });

    it.each([0, 500])(
      'a failed save (status %i) shows "Couldn’t save the method. Try again.", keeps the input and highlights nothing',
      async (status) => {
        await loadedWith(SEEDED);
        await typeAndAdd('Chemex');

        http.expectOne(POST).flush(null, { status, statusText: 'Error' });
        await fixture.whenStable();
        fixture.detectChanges();

        expect(await addErrors()).toEqual(['Couldn’t save the method. Try again.']);
        expect(addFieldInvalid()).toBe(true);
        expect(addInput().value).toBe('Chemex');
        expect(highlightedNames()).toEqual([]);
      },
    );

    it('when the list fails to load, the load-error panel replaces the add row, the list and the hint, Done stays, and Try again sends GET again', async () => {
      await loadFailed();

      expect(el().textContent).toContain('We couldn’t load your methods');
      expect(el().textContent).toContain(
        'The Brewlog server didn’t respond. Check that the backend is running, then try again.',
      );
      expect(addInput()).toBeNull();
      expect(el().querySelector('li.m-row')).toBeNull();
      expect(el().textContent).not.toContain('is always available');
      expect(await loader.getHarness(MatButtonHarness.with({ text: 'Done' }))).toBeTruthy();

      await (await loader.getHarness(MatButtonHarness.with({ text: 'Try again' }))).click();

      http.expectOne({ method: 'GET', url: '/api/methods' });
    });

    it.each([
      ['a 400 with no errors', 400, {}],
      ['a 422 INVALID_BODY on name', 422, { status: 422, code: 'INVALID_BODY', field: 'name' }],
    ])(
      'after %s, the add field shows "Couldn’t save the method. Try again.", keeps "Chemex" focused and shows no banner',
      async (_label, status, body) => {
        await loadedWith(SEEDED);
        await typeAndAdd('Chemex');

        http.expectOne(POST).flush(body, { status, statusText: String(status) });
        await fixture.whenStable();
        fixture.detectChanges();

        expect(await addErrors()).toEqual(['Couldn’t save the method. Try again.']);
        expect(addInput().value).toBe('Chemex');
        expect(document.activeElement).toBe(addInput());
        expect(el().querySelector('.banner-error')).toBeNull();
      },
    );
  });

  describe('while an add is in flight', () => {
    beforeEach(async () => {
      await loadedWith(SEEDED);
      await typeAndAdd('Chemex');
    });

    it('"+ Add" is busy and the input is disabled and keeps its value', () => {
      const button = addButtonEl();
      expect(button.getAttribute('aria-busy')).toBe('true');
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(button.hasAttribute('disabled')).toBe(false);
      expect(button.textContent.trim()).toBe('Add');
      expect(button.querySelector('span.spinner')).toBeNull();
      expect(addInput().disabled).toBe(true);
      expect(addInput().value).toBe('Chemex');
    });

    it('when the POST answers 201, "+ Add" is idle, the input is enabled, empty and focused', async () => {
      http.expectOne(POST).flush(ADDED, { status: 201, statusText: 'Created' });
      await fixture.whenStable();
      fixture.detectChanges();

      expect(addButtonEl().hasAttribute('aria-busy')).toBe(false);
      expect(addInput().disabled).toBe(false);
      expect(addInput().value).toBe('');
      expect(document.activeElement).toBe(addInput());
    });

    it('a second click on "+ Add" sends no second POST', async () => {
      await (await addButton()).click();

      http.expectOne(POST);
    });

    it.each([
      ['a network error', 0, null],
      ['a 400 DUPLICATE', 400, { errors: [{ field: 'name', code: 'DUPLICATE' }] }],
    ])(
      'after %s, "+ Add" is idle, the input is enabled, keeps "Chemex" and is focused',
      async (_label, status, body) => {
        http.expectOne(POST).flush(body, { status, statusText: 'Error' });
        await fixture.whenStable();
        fixture.detectChanges();

        const button = addButtonEl();
        expect(button.hasAttribute('aria-busy')).toBe(false);
        expect(button.getAttribute('aria-disabled')).not.toBe('true');
        expect(addInput().disabled).toBe(false);
        expect(addInput().value).toBe('Chemex');
        expect(document.activeElement).toBe(addInput());
      },
    );
  });

  describe('row highlight', () => {
    const KALITA: BrewMethod = {
      id: 10,
      name: 'Kalita Wave',
      iconKey: 'cup',
      predefined: false,
      protected: false,
      position: null,
      brewCount: 0,
    };

    beforeEach(async () => {
      await loadedWith(SEEDED);
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.restoreAllMocks();
      vi.useRealTimers();
    });

    async function settle(): Promise<void> {
      TestBed.flushEffects();
      await fixture.whenStable();
      fixture.detectChanges();
    }

    async function addAndAccept(name: string, method: BrewMethod): Promise<void> {
      await typeAndAdd(name);
      http.expectOne(POST).flush(method, { status: 201, statusText: 'Created' });
      await settle();
    }

    it('keeps the added row highlighted for 1200 ms, then fades it back', async () => {
      await addAndAccept(' Chemex ', ADDED);
      expect(highlightedNames()).toEqual(['Chemex']);

      vi.advanceTimersByTime(1199);
      await settle();
      expect(highlightedNames()).toEqual(['Chemex']);

      vi.advanceTimersByTime(1);
      await settle();
      expect(el().querySelector('li.m-row.highlight')).toBeNull();
    });

    it('a second add keeps its own full 1200 ms and cancels the first timer', async () => {
      await addAndAccept(' Chemex ', ADDED);
      vi.advanceTimersByTime(600);
      await settle();

      await addAndAccept('Kalita Wave', KALITA);
      expect(highlightedNames()).toEqual(['Kalita Wave']);

      vi.advanceTimersByTime(600);
      await settle();
      expect(highlightedNames()).toEqual(['Kalita Wave']);

      vi.advanceTimersByTime(599);
      await settle();
      expect(highlightedNames()).toEqual(['Kalita Wave']);

      vi.advanceTimersByTime(1);
      await settle();
      expect(el().querySelector('li.m-row.highlight')).toBeNull();
    });

    it('a rejected duplicate add saves nothing and keeps the highlight where it is', async () => {
      await addAndAccept(' Chemex ', ADDED);

      await typeAndAdd('Chemex');

      expect(await addErrors()).toEqual(['“Chemex” already exists. Method names must be unique.']);
      http.expectNone(POST);
      expect(highlightedNames()).toEqual(['Chemex']);
    });
  });
});

describe('MethodsDialog opened with MatDialog', () => {
  let http: HttpTestingController;
  const GET = { method: 'GET', url: '/api/methods' };
  const POST = { method: 'POST', url: '/api/methods' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Toaster, useValue: { show: vi.fn() } },
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  // Opens the dialog the way JournalPage does and records how it closes.
  function openDialog(): { closed: ReturnType<typeof vi.fn> } {
    const ref = TestBed.inject(MatDialog).open(MethodsDialog, {
      width: '560px',
      autoFocus: '[cdkFocusInitial]',
    });
    const closed = vi.fn();
    ref.afterClosed().subscribe(closed);
    return { closed };
  }

  async function settle(): Promise<void> {
    TestBed.tick();
    await TestBed.inject(ApplicationRef).whenStable();
  }

  function dialogContainer(): HTMLElement | null {
    return document.querySelector<HTMLElement>('mat-dialog-container');
  }

  function buttonNamed(label: string): HTMLButtonElement | undefined {
    return Array.from(
      document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button'),
    ).find((button) => button.textContent?.trim() === label);
  }

  function closeX(): HTMLButtonElement {
    return document.querySelector<HTMLButtonElement>(
      'mat-dialog-container button[aria-label="Close"]',
    )!;
  }

  function addInput(): HTMLInputElement {
    return document.querySelector<HTMLInputElement>('mat-dialog-container #new-m')!;
  }

  function addButton(): HTMLButtonElement {
    return document.querySelector<HTMLButtonElement>(
      'mat-dialog-container [data-field="add"] button',
    )!;
  }

  function pressEscape(): void {
    const container = dialogContainer();
    if (container === null) {
      throw new Error('no dialog is open');
    }
    // CDK's dialog reads keyCode, which the KeyboardEvent constructor doesn't set from key
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    Object.defineProperty(event, 'keyCode', { value: 27 });
    container.dispatchEvent(event);
  }

  function clickBackdrop(): void {
    const backdrop = document.querySelector<HTMLElement>('.cdk-overlay-backdrop');
    if (backdrop === null) {
      throw new Error('no backdrop is shown');
    }
    backdrop.click();
  }

  function errorPanel(): HTMLElement | null {
    return dialogContainer()?.querySelector<HTMLElement>('.banner-error') ?? null;
  }

  function rows(): HTMLElement[] {
    return Array.from(document.querySelectorAll<HTMLElement>('mat-dialog-container li.m-row'));
  }

  // opens the dialog and answers its GET /api/methods with the list
  async function openLoaded(): Promise<{ closed: ReturnType<typeof vi.fn> }> {
    const opened = openDialog();
    await settle();
    http.expectOne(GET).flush(SEEDED);
    await settle();
    return opened;
  }

  // opens the dialog and answers its GET /api/methods with a network error
  async function openFailed(): Promise<{ closed: ReturnType<typeof vi.fn> }> {
    const opened = openDialog();
    await settle();
    http.expectOne(GET).flush(null, { status: 0, statusText: 'Unknown Error' });
    await settle();
    return opened;
  }

  async function typeAndAdd(name: string): Promise<void> {
    addInput().value = name;
    addButton().click();
    await settle();
  }

  describe('closing during a change (R56)', () => {
    it('while an add is in flight, × and Done are blocked: aria-disabled, tabindex -1, no aria-busy', async () => {
      await openLoaded();
      await typeAndAdd('Chemex');

      for (const button of [closeX(), buttonNamed('Done')!]) {
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.getAttribute('tabindex')).toBe('-1');
        expect(button.hasAttribute('aria-busy')).toBe(false);
      }
    });

    it('while an add is in flight, × and Done, Esc and the backdrop do nothing: one POST is still open', async () => {
      const { closed } = await openLoaded();
      await typeAndAdd('Chemex');

      closeX().click();
      buttonNamed('Done')!.click();
      pressEscape();
      clickBackdrop();
      await settle();

      expect(closed).not.toHaveBeenCalled();
      expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(1);
      http.expectOne(POST);
    });

    it('after the add is answered, × and Done are unblocked, and Done closes the dialog and clears the highlight timer', async () => {
      const { closed } = await openLoaded();
      const set = vi.spyOn(globalThis, 'setTimeout');
      await typeAndAdd('Chemex');
      http.expectOne(POST).flush(ADDED, { status: 201, statusText: 'Created' });
      await settle();

      for (const button of [closeX(), buttonNamed('Done')!]) {
        expect(button.getAttribute('aria-disabled')).not.toBe('true');
        expect(button.hasAttribute('disabled')).toBe(false);
        expect(button.tabIndex).toBe(0);
      }
      expect(
        Array.from(document.querySelectorAll('mat-dialog-container li.m-row.highlight')).map((li) =>
          li.querySelector('strong')?.textContent?.trim(),
        ),
      ).toEqual(['Chemex']);

      const timerCall = set.mock.calls.findIndex((call) => call[1] === 1200);
      expect(timerCall).not.toBe(-1);
      const timer = set.mock.results[timerCall]?.value;
      const clear = vi.spyOn(globalThis, 'clearTimeout');

      buttonNamed('Done')!.click();

      await vi.waitFor(() => expect(closed).toHaveBeenCalled());
      expect(clear).toHaveBeenCalledWith(timer);
    });

    it('after a failed add, × and Done are unblocked and Esc closes the dialog', async () => {
      const { closed } = await openLoaded();
      await typeAndAdd('Chemex');
      http.expectOne(POST).flush(null, { status: 0, statusText: 'Unknown Error' });
      await settle();

      expect(closeX().getAttribute('aria-disabled')).not.toBe('true');
      expect(buttonNamed('Done')!.getAttribute('aria-disabled')).not.toBe('true');

      pressEscape();

      await vi.waitFor(() => expect(closed).toHaveBeenCalled());
    });

    it('with nothing in flight, × and Done are neither aria-disabled nor disabled, and × closes the dialog', async () => {
      const { closed } = await openLoaded();

      for (const button of [closeX(), buttonNamed('Done')!]) {
        expect(button.hasAttribute('aria-disabled')).toBe(false);
        expect(button.hasAttribute('disabled')).toBe(false);
      }

      closeX().click();

      await vi.waitFor(() => expect(closed).toHaveBeenCalled());
    });
  });

  describe('Try again (R39)', () => {
    function tryAgain(): HTMLButtonElement | undefined {
      return buttonNamed('Try again');
    }

    it('while Try again reloads, the error panel stays, Try again is busy without a spinner, and × and Done are not blocked', async () => {
      await openFailed();
      tryAgain()!.click();
      await settle();

      const request = http.expectOne(GET);
      expect(errorPanel()?.textContent).toContain('We couldn’t load your methods');
      const retry = tryAgain()!;
      expect(retry.getAttribute('aria-busy')).toBe('true');
      expect(retry.getAttribute('aria-disabled')).toBe('true');
      expect(retry.hasAttribute('disabled')).toBe(false);
      expect(retry.textContent?.trim()).toBe('Try again');
      expect(retry.querySelector('span.spinner')).toBeNull();
      for (const button of [closeX(), buttonNamed('Done')!]) {
        expect(button.hasAttribute('aria-disabled')).toBe(false);
        expect(button.hasAttribute('disabled')).toBe(false);
      }

      request.flush(SEEDED);
      await settle();

      expect(rows()).toHaveLength(7);
      expect(errorPanel()).toBeNull();
    });

    it('a second click on Try again sends no second GET', async () => {
      await openFailed();
      tryAgain()!.click();
      await settle();
      tryAgain()!.click();
      await settle();

      http.expectOne(GET);
    });

    it('when the retry GET fails again, the error panel shows and Try again is no longer busy', async () => {
      await openFailed();
      tryAgain()!.click();
      await settle();

      http.expectOne(GET).flush(null, { status: 500, statusText: 'Internal Server Error' });
      await settle();

      expect(errorPanel()?.textContent).toContain('We couldn’t load your methods');
      expect(tryAgain()!.hasAttribute('aria-busy')).toBe(false);
      expect(tryAgain()!.getAttribute('aria-disabled')).not.toBe('true');
    });

    it('while the retry GET is unanswered, Esc closes the dialog', async () => {
      const { closed } = await openFailed();
      tryAgain()!.click();
      await settle();

      pressEscape();

      await vi.waitFor(() => expect(closed).toHaveBeenCalled());
    });

    it('while the retry GET is unanswered, a click on Done closes the dialog', async () => {
      const { closed } = await openFailed();
      tryAgain()!.click();
      await settle();

      buttonNamed('Done')!.click();

      await vi.waitFor(() => expect(closed).toHaveBeenCalled());
    });
  });
});
