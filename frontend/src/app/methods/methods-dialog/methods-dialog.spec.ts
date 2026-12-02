import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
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

    it('closing the dialog clears the pending highlight timer', async () => {
      const set = vi.spyOn(globalThis, 'setTimeout');
      await addAndAccept(' Chemex ', ADDED);
      const timerCall = set.mock.calls.findIndex((call) => call[1] === 1200);
      expect(timerCall).not.toBe(-1);
      const timer = set.mock.results[timerCall]?.value;
      const clear = vi.spyOn(globalThis, 'clearTimeout');

      fixture.destroy();

      expect(clear).toHaveBeenCalledWith(timer);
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
