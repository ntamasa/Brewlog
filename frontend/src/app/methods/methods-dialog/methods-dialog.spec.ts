import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ApplicationRef, EnvironmentInjector, Injector, createComponent } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { type Mock, vi } from 'vitest';
import { BREWLOG_FORM_FIELD_OPTIONS } from '../../core/form-field-options';
import { BrewMethod, MethodBrew } from '../../core/models';
import { Toaster } from '../../core/toast';
import { OVERLAY_HANDLE, OverlayOutlet } from '../../core/overlay-outlet';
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

const CUSTOM_CHEMEX: BrewMethod = {
  id: 8,
  name: 'Chemex',
  iconKey: 'cup',
  predefined: false,
  protected: false,
  position: null,
  brewCount: 0,
};

const HARIO_SWITCH: BrewMethod = {
  id: 11,
  name: 'Hario Switch',
  iconKey: 'cup',
  predefined: false,
  protected: false,
  position: null,
  brewCount: 0,
};

const MOKA: BrewMethod = {
  id: 10,
  name: 'moka',
  iconKey: 'cup',
  predefined: false,
  protected: false,
  position: null,
  brewCount: 0,
};

const CAFE: BrewMethod = {
  id: 12,
  name: 'Cafe',
  iconKey: 'cup',
  predefined: false,
  protected: false,
  position: null,
  brewCount: 0,
};

const POST = { method: 'POST', url: '/api/methods' };

// the dialog as JournalPage hosts it: an OverlayOutlet in a MatDialog, closed through OVERLAY_HANDLE
function openHosted(): { closed: Mock } {
  const dialog = TestBed.inject(MatDialog);
  const hosted: { ref?: MatDialogRef<OverlayOutlet, void> } = {};
  const view = createComponent(MethodsDialog, {
    environmentInjector: TestBed.inject(EnvironmentInjector),
    elementInjector: Injector.create({
      providers: [
        {
          provide: OVERLAY_HANDLE,
          useValue: {
            close: () => {
              hosted.ref?.componentInstance?.release();
              hosted.ref?.close();
              view.destroy();
            },
          },
        },
      ],
      parent: TestBed.inject(Injector),
    }),
  });
  const host = dialog.open(OverlayOutlet, {
    data: { view: view.hostView },
    width: '560px',
    autoFocus: '[cdkFocusInitial]',
    disableClose: true,
  });
  hosted.ref = host;
  const closed = vi.fn();
  host.afterClosed().subscribe(closed);
  host.backdropClick().subscribe(() => view.instance.requestClose());
  return { closed };
}

// the host element: where an Esc from the dialog's own controls and its container arrives
function dialogHost(): HTMLElement | null {
  return document.querySelector<HTMLElement>('app-methods-dialog');
}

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
        { provide: OVERLAY_HANDLE, useValue: { close: vi.fn() } },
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

  describe('close through OVERLAY_HANDLE (R56)', () => {
    function overlayClose(): Mock {
      return (TestBed.inject(OVERLAY_HANDLE) as unknown as { close: Mock }).close;
    }

    it('in the list view, requestClose() calls close once, and Esc on the host calls it once', async () => {
      await loadedWith(SEEDED);

      fixture.componentInstance.requestClose();
      expect(overlayClose()).toHaveBeenCalledTimes(1);

      el().dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      );
      expect(overlayClose()).toHaveBeenCalledTimes(2);
    });

    it('while GET /api/methods is open, requestClose() calls close once', () => {
      fixture.componentInstance.requestClose();
      expect(overlayClose()).toHaveBeenCalledTimes(1);
      http.expectOne({ method: 'GET', url: '/api/methods' }).flush(SEEDED);
    });
  });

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
      expect(
        rowFor('Other').querySelector('.locked mat-icon')?.getAttribute('data-mat-icon-name'),
      ).toBe('lock');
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

    it('while the POST is in flight, requestClose() and Esc on the host close nothing and change nothing; after the 201, requestClose() closes once (R56)', async () => {
      const close = (TestBed.inject(OVERLAY_HANDLE) as unknown as { close: Mock }).close;

      fixture.componentInstance.requestClose();
      el().dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();
      fixture.detectChanges();

      expect(close).not.toHaveBeenCalled();
      expect(addButtonEl().getAttribute('aria-busy')).toBe('true');
      expect(addInput().value).toBe('Chemex');

      http.expectOne(POST).flush(ADDED, { status: 201, statusText: 'Created' });
      await fixture.whenStable();
      fixture.detectChanges();
      fixture.componentInstance.requestClose();
      expect(close).toHaveBeenCalledTimes(1);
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

  describe('rename (R32, R48, R49, R56)', () => {
    const PUT_CHEMEX = { method: 'PUT', url: '/api/methods/8' };

    function pencil(name: string): HTMLButtonElement | null {
      return el().querySelector<HTMLButtonElement>(`button[aria-label="Rename ${name}"]`);
    }

    function pencils(): HTMLButtonElement[] {
      return Array.from(el().querySelectorAll<HTMLButtonElement>('button[data-rename-id]'));
    }

    function renameRow(): HTMLElement | null {
      return el().querySelector<HTMLElement>('li.m-row.editing');
    }

    function renameInput(): HTMLInputElement | null {
      return el().querySelector<HTMLInputElement>('#rename');
    }

    function renameButton(label: string): HTMLButtonElement {
      const button = Array.from(
        renameRow()?.querySelectorAll<HTMLButtonElement>('button') ?? [],
      ).find((b) => b.textContent.trim() === label);
      if (!button) {
        throw new Error(`no "${label}" button in the rename row`);
      }
      return button;
    }

    function namedButton(label: string): HTMLButtonElement {
      const button = Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find(
        (b) => b.textContent.trim() === label,
      );
      if (!button) {
        throw new Error(`no "${label}" button`);
      }
      return button;
    }

    function closeX(): HTMLButtonElement {
      return el().querySelector<HTMLButtonElement>('button[aria-label="Close"]')!;
    }

    function renameFieldInvalid(): boolean {
      return (
        renameRow()
          ?.querySelector('.mat-mdc-form-field')
          ?.classList.contains('mat-form-field-invalid') ?? false
      );
    }

    async function renameErrors(): Promise<string[]> {
      return (
        await loader.getHarness(MatFormFieldHarness.with({ ancestor: '.m-row.editing' }))
      ).getTextErrors();
    }

    async function settle(): Promise<void> {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    }

    function typeRename(name: string): void {
      const input = renameInput()!;
      input.value = name;
      input.dispatchEvent(new Event('input'));
    }

    function pressEnter(target: HTMLElement): void {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    }

    // opens "Chemex"'s rename row, the way a user clicks its pencil
    async function openChemexRename(): Promise<void> {
      await loadedWith([...SEEDED, CUSTOM_CHEMEX]);
      pencil('Chemex')!.click();
      await settle();
    }

    it('renames "Chemex" with one PUT, shows the new name, toasts it and reloads the journal', async () => {
      await openChemexRename();
      expect(document.activeElement).toBe(renameInput());

      typeRename('Chemex Classic');
      pressEnter(renameInput()!);
      await settle();

      const request = http.expectOne(PUT_CHEMEX);
      expect(request.request.body).toEqual({ name: 'Chemex Classic' });
      request.flush({ ...CUSTOM_CHEMEX, name: 'Chemex Classic' });
      await settle();

      expect(renameRow()).toBeNull();
      expect(rowFor('Chemex Classic')).toBeTruthy();
      expect(toaster.show).toHaveBeenCalledWith('Renamed to “Chemex Classic”');
      http.expectOne((r) => r.method === 'GET' && r.url === '/api/brews');
    });

    it('after a rename, focus goes to the renamed row\'s pencil "Rename Chemex Classic"', async () => {
      await loadedWith([...SEEDED, CUSTOM_CHEMEX]);
      pencil('Chemex')!.click();
      await settle();
      typeRename('Chemex Classic');
      pressEnter(renameInput()!);
      await settle();

      http.expectOne(PUT_CHEMEX).flush({ ...CUSTOM_CHEMEX, name: 'Chemex Classic' });
      await settle();

      expect(document.activeElement).toBe(pencil('Chemex Classic'));
      expect(document.activeElement).not.toBe(document.body);
    });

    it("after a rename that moves the row in A–Z order, focus goes to the moved row's pencil", async () => {
      await loadedWith([...SEEDED, CUSTOM_CHEMEX, HARIO_SWITCH]);
      pencil('Chemex')!.click();
      await settle();
      typeRename('Kono');
      pressEnter(renameInput()!);
      await settle();

      http.expectOne(PUT_CHEMEX).flush({ ...CUSTOM_CHEMEX, name: 'Kono' });
      await settle();

      // "Other" stays last, so the two custom rows sit just before it
      expect(rowNames().slice(-3, -1)).toEqual(['Hario Switch', 'Kono']);
      expect(document.activeElement).toBe(pencil('Kono'));
      expect(document.activeElement).not.toBe(pencil('Hario Switch'));
    });

    it('a 400 DUPLICATE answer to a rename puts focus back on #rename with the typed name', async () => {
      await openChemexRename();
      typeRename('Chemex Classic');
      pressEnter(renameInput()!);
      await settle();

      // jsdom keeps focus on a disabled input; a browser drops it to <body>
      renameInput()!.blur();
      expect(document.activeElement).toBe(document.body);

      http
        .expectOne(PUT_CHEMEX)
        .flush(
          { errors: [{ field: 'name', code: 'DUPLICATE' }] },
          { status: 400, statusText: 'Bad Request' },
        );
      await settle();

      expect(renameInput()!.disabled).toBe(false);
      expect(renameInput()!.value).toBe('Chemex Classic');
      expect(document.activeElement).toBe(renameInput());
      expect(document.activeElement).not.toBe(document.body);
    });

    it('an empty rename sends nothing and keeps focus on #rename', async () => {
      await openChemexRename();
      typeRename('');
      pressEnter(renameInput()!);
      await settle();

      http.expectNone(PUT_CHEMEX);
      expect(renameRow()).not.toBeNull();
      expect(renameInput()).not.toBeNull();
      expect(renameInput()!.disabled).toBe(false);
      expect(renameInput()!.value).toBe('');
      expect(document.activeElement).toBe(renameInput());
    });

    it('renames "moka" to "Moka" with one PUT and no error', async () => {
      await loadedWith([...SEEDED, MOKA]);
      pencil('moka')!.click();
      await settle();

      typeRename('Moka');
      pressEnter(renameInput()!);
      await settle();

      const request = http.expectOne({ method: 'PUT', url: '/api/methods/10' });
      expect(request.request.body).toEqual({ name: 'Moka' });
      expect(renameFieldInvalid()).toBe(false);
    });

    it('Cancel keeps "Chemex" unchanged, sends nothing, keeps the dialog open and focuses its pencil', async () => {
      await openChemexRename();
      typeRename('Chemex Classic');

      renameButton('Cancel').click();
      await settle();

      http.expectNone(PUT_CHEMEX);
      expect(renameRow()).toBeNull();
      expect(rowFor('Chemex').textContent).toContain('0 brews · added by you');
      expect(document.activeElement).toBe(pencil('Chemex'));
    });

    it('an empty name shows "Enter a method name" under the row input and sends nothing', async () => {
      await openChemexRename();
      expect(renameFieldInvalid()).toBe(false);

      typeRename('');
      pressEnter(renameInput()!);
      await settle();

      expect(await renameErrors()).toEqual(['Enter a method name']);
      expect(renameFieldInvalid()).toBe(true);
      http.expectNone(PUT_CHEMEX);
    });

    it('a 51-character name shows "Method name can be at most 50 characters" and sends nothing', async () => {
      await openChemexRename();

      typeRename('a'.repeat(51));
      pressEnter(renameInput()!);
      await settle();

      expect(await renameErrors()).toEqual(['Method name can be at most 50 characters']);
      expect(renameFieldInvalid()).toBe(true);
      http.expectNone(PUT_CHEMEX);
    });

    it('"espresso" shows the duplicate message and sends nothing', async () => {
      await openChemexRename();

      typeRename('espresso');
      pressEnter(renameInput()!);
      await settle();

      expect(await renameErrors()).toEqual([
        '“Espresso” already exists. Method names must be unique.',
      ]);
      expect(renameFieldInvalid()).toBe(true);
      http.expectNone(PUT_CHEMEX);
    });

    it('"Café" with "Cafe" in the list is accepted: one PUT, no error', async () => {
      await loadedWith([...SEEDED, CUSTOM_CHEMEX, CAFE]);
      pencil('Chemex')!.click();
      await settle();

      typeRename('Café');
      pressEnter(renameInput()!);
      await settle();

      const request = http.expectOne(PUT_CHEMEX);
      expect(request.request.body).toEqual({ name: 'Café' });
      expect(await renameErrors()).toEqual([]);
    });

    it('"CAFE" with "Cafe" in the list shows the duplicate message and sends nothing', async () => {
      await loadedWith([...SEEDED, CUSTOM_CHEMEX, CAFE]);
      pencil('Chemex')!.click();
      await settle();

      typeRename('CAFE');
      pressEnter(renameInput()!);
      await settle();

      expect(await renameErrors()).toEqual(['“Cafe” already exists. Method names must be unique.']);
      http.expectNone(PUT_CHEMEX);
    });

    it('after a refused name, a valid name clears the error and sends one PUT', async () => {
      await openChemexRename();
      typeRename('espresso');
      pressEnter(renameInput()!);
      await settle();

      typeRename('Chemex Classic');
      pressEnter(renameInput()!);
      await settle();

      expect(renameFieldInvalid()).toBe(false);
      expect(await renameErrors()).toEqual([]);
      http.expectOne(PUT_CHEMEX);
    });

    it('a failed PUT (503) shows "Couldn’t save the method. Try again." under the row input and keeps its value', async () => {
      await openChemexRename();
      typeRename('Chemex Classic');
      pressEnter(renameInput()!);
      await settle();

      http.expectOne(PUT_CHEMEX).flush(null, { status: 503, statusText: 'Service Unavailable' });
      await settle();

      expect(await renameErrors()).toEqual(['Couldn’t save the method. Try again.']);
      expect(renameFieldInvalid()).toBe(true);
      expect(renameInput()!.value).toBe('Chemex Classic');
    });

    it.each([
      ['a 400 with no errors', 400, {}],
      ['a 422 INVALID_BODY on name', 422, { status: 422, code: 'INVALID_BODY', field: 'name' }],
    ])(
      'after %s, the rename field shows "Couldn’t save the method. Try again.", keeps "Chemex Classic" and the dialog shows no banner',
      async (_label, status, body) => {
        await openChemexRename();
        typeRename('Chemex Classic');
        pressEnter(renameInput()!);
        await settle();

        http.expectOne(PUT_CHEMEX).flush(body, { status, statusText: String(status) });
        await settle();

        expect(await renameErrors()).toEqual(['Couldn’t save the method. Try again.']);
        expect(renameFieldInvalid()).toBe(true);
        expect(renameInput()!.value).toBe('Chemex Classic');
        expect(el().querySelector('.banner-error')).toBeNull();
      },
    );

    it('a 400 DUPLICATE from the server shows the duplicate message under the row input', async () => {
      await openChemexRename();
      typeRename('Chemex Classic');
      pressEnter(renameInput()!);
      await settle();

      http
        .expectOne(PUT_CHEMEX)
        .flush(
          { errors: [{ field: 'name', code: 'DUPLICATE' }] },
          { status: 400, statusText: 'Bad Request' },
        );
      await settle();

      expect(await renameErrors()).toEqual([
        '“Chemex Classic” already exists. Method names must be unique.',
      ]);
    });

    it('"Other" has no pencil', async () => {
      await loadedWith(SEEDED);

      expect(pencil('Other')).toBeNull();
    });

    describe('while the rename saves', () => {
      beforeEach(async () => {
        await openChemexRename();
        typeRename('Chemex Classic');
        pressEnter(renameInput()!);
        await settle();
      });

      it('Save is busy with no spinner, the input is disabled, and every other sender and close button is blocked', () => {
        const save = renameButton('Save');
        expect(save.getAttribute('aria-busy')).toBe('true');
        expect(save.getAttribute('aria-disabled')).toBe('true');
        expect(save.hasAttribute('disabled')).toBe(false);
        expect(save.textContent.trim()).toBe('Save');
        expect(save.querySelector('span.spinner')).toBeNull();
        expect(renameInput()!.disabled).toBe(true);
        expect(renameInput()!.value).toBe('Chemex Classic');

        expect(addButtonEl().getAttribute('aria-disabled')).toBe('true');
        expect(addButtonEl().getAttribute('tabindex')).toBe('-1');
        expect(addButtonEl().hasAttribute('aria-busy')).toBe(false);
        for (const pencilButton of pencils()) {
          expect(pencilButton.getAttribute('aria-disabled')).toBe('true');
          expect(pencilButton.getAttribute('tabindex')).toBe('-1');
          expect(pencilButton.hasAttribute('aria-busy')).toBe(false);
        }
        for (const button of [renameButton('Cancel'), namedButton('Done'), closeX()]) {
          expect(button.getAttribute('aria-disabled')).toBe('true');
          expect(button.getAttribute('tabindex')).toBe('-1');
          expect(button.hasAttribute('aria-busy')).toBe(false);
        }
      });

      it('a second click on Save sends no second PUT, and a click on another pencil opens no second rename', async () => {
        renameButton('Save').click();
        pencil('Espresso')!.click();
        await settle();

        http.expectOne(PUT_CHEMEX);
        expect(el().querySelectorAll('#rename')).toHaveLength(1);
        expect(renameInput()!.value).toBe('Chemex Classic');
      });

      it('when the PUT answers 503, Save is idle, the input is enabled, keeps its value and is focused', async () => {
        http.expectOne(PUT_CHEMEX).flush(null, { status: 503, statusText: 'Service Unavailable' });
        await settle();

        const save = renameButton('Save');
        expect(save.hasAttribute('aria-busy')).toBe(false);
        expect(renameInput()!.disabled).toBe(false);
        expect(renameInput()!.value).toBe('Chemex Classic');
        expect(document.activeElement).toBe(renameInput());
        for (const pencilButton of pencils()) {
          expect(pencilButton.getAttribute('aria-disabled')).not.toBe('true');
        }
        for (const button of [renameButton('Cancel'), namedButton('Done'), closeX()]) {
          expect(button.getAttribute('aria-disabled')).not.toBe('true');
        }
      });
    });

    it('while "+ Add" is busy, every pencil is blocked and clicking one opens no rename', async () => {
      await loadedWith(SEEDED);
      await typeAndAdd('Chemex');

      for (const pencilButton of pencils()) {
        expect(pencilButton.getAttribute('aria-disabled')).toBe('true');
        expect(pencilButton.getAttribute('tabindex')).toBe('-1');
      }
      pencil('Espresso')!.click();
      await settle();

      expect(renameInput()).toBeNull();
      http.expectOne(POST);
    });

    it('while a rename is open and "+ Add" is busy, the row Save is blocked and sends no PUT', async () => {
      await openChemexRename();
      await typeAndAdd('Kalita Wave');

      const save = renameButton('Save');
      expect(save.getAttribute('aria-disabled')).toBe('true');
      expect(save.getAttribute('tabindex')).toBe('-1');
      expect(save.hasAttribute('aria-busy')).toBe(false);
      save.click();
      await settle();

      http.expectNone(PUT_CHEMEX);
      http.expectOne(POST);
    });

    it('after a refused name, Cancel and a new pencil click clear the error', async () => {
      await openChemexRename();
      typeRename('');
      pressEnter(renameInput()!);
      await settle();
      expect(await renameErrors()).toEqual(['Enter a method name']);

      renameButton('Cancel').click();
      await settle();
      pencil('Chemex')!.click();
      await settle();

      expect(renameFieldInvalid()).toBe(false);
      expect(await renameErrors()).toEqual([]);
    });

    describe('rename step: the brews load before the confirm step (R33, R56, R59)', () => {
      const PUT_POUR_OVER = { method: 'PUT', url: '/api/methods/2' };
      const GET_BREWS_POUR_OVER = { method: 'GET', url: '/api/methods/2/brews' };
      const POUR_OVER_V60 = builtIn(2, 'Pour Over (V60)', 'pour-over', 2, 14);

      function brews(count: number): MethodBrew[] {
        return Array.from({ length: count }, (_, i) => ({
          id: i + 1,
          name: `Brew ${i + 1}`,
          beanName: 'AA Kiambu',
          origin: 'Kenya',
          brewDate: '2026-10-01',
        }));
      }

      function refMock(): { close: Mock } {
        return TestBed.inject(OVERLAY_HANDLE) as unknown as { close: Mock };
      }

      function stepRoot(): HTMLElement | null {
        return el().querySelector<HTMLElement>('app-rename-step');
      }

      function stepButtons(): HTMLButtonElement[] {
        return Array.from(stepRoot()?.querySelectorAll<HTMLButtonElement>('button') ?? []);
      }

      function stepButton(label: string): HTMLButtonElement {
        const button = stepButtons().find((b) => b.textContent.trim() === label);
        if (!button) {
          throw new Error(`no "${label}" button in the rename step`);
        }
        return button;
      }

      function stepPrimary(): HTMLButtonElement {
        const button = stepButtons().find((b) => {
          const text = b.textContent.trim();
          return text.startsWith('Rename for ') || text === 'Renaming…';
        });
        if (!button) {
          throw new Error('no primary button in the rename step');
        }
        return button;
      }

      function stepBack(): HTMLButtonElement {
        return stepRoot()!.querySelector<HTMLButtonElement>(
          'button[aria-label="Back to methods"]',
        )!;
      }

      function stepClose(): HTMLButtonElement {
        return stepRoot()!.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!;
      }

      function stepRows(): HTMLElement[] {
        return Array.from(stepRoot()?.querySelectorAll<HTMLElement>('.rb-list > .rb-row') ?? []);
      }

      function stepTitle(): string {
        return stepRoot()?.querySelector('h2')?.textContent.trim() ?? '';
      }

      function stepLede(): string {
        return (stepRoot()?.querySelector('.lede')?.textContent ?? '').replace(/\s+/g, ' ').trim();
      }

      // Pour Over's pencil, the name typed as "Pour Over (V60)", Enter pressed: the brews load
      async function pressEnterOnPourOver(): Promise<void> {
        await loadedWith(SEEDED);
        pencil('Pour Over')!.click();
        await settle();
        typeRename('Pour Over (V60)');
        pressEnter(renameInput()!);
        await settle();
      }

      // the brews answer, so the step view is open
      async function openConfirm(count = 14): Promise<void> {
        await pressEnterOnPourOver();
        http.expectOne(GET_BREWS_POUR_OVER).flush(brews(count));
        await settle();
      }

      it('Enter on a valid rename of a method with brews sends a GET for its brews and no PUT, and the loaded brews set the step view', async () => {
        await pressEnterOnPourOver();

        const request = http.expectOne(GET_BREWS_POUR_OVER);
        http.expectNone(PUT_POUR_OVER);
        request.flush(brews(14));
        await settle();

        expect(stepTitle()).toBe('Rename “Pour Over” to “Pour Over (V60)”?');
        expect(stepLede()).toBe('14 brews use this method and will show the new name:');
        expect(stepRows()).toHaveLength(14);
        expect(stepPrimary().textContent.trim()).toBe('Rename for all 14 brews');
      });

      it('"Rename for all 14 brews" sends the PUT and shows "Renaming…"; the renamed list toasts, reloads the journal and focuses the pencil', async () => {
        await openConfirm();

        stepPrimary().click();
        await settle();
        const put = http.expectOne(PUT_POUR_OVER);
        expect(put.request.body).toEqual({ name: 'Pour Over (V60)' });
        expect(stepPrimary().textContent.trim()).toBe('Renaming…');
        put.flush(POUR_OVER_V60);
        await settle();

        expect(toaster.show).toHaveBeenCalledWith('Renamed to “Pour Over (V60)”');
        expect(rowFor('Pour Over (V60)')).toBeTruthy();
        expect(
          rowFor('Pour Over (V60)').querySelector('mat-icon')?.getAttribute('data-mat-icon-name'),
        ).toBe('pour-over');
        http.expectOne((r) => r.method === 'GET' && r.url === '/api/brews');
        await fixture.whenStable();
        expect(document.activeElement).toBe(pencil('Pour Over (V60)'));
      });

      it('one brew reads "1 brew uses this method…" and "Rename for 1 brew"', async () => {
        await pressEnterOnPourOver();
        http.expectOne(GET_BREWS_POUR_OVER).flush(brews(1));
        await settle();

        expect(stepLede()).toBe('1 brew uses this method and will show the new name:');
        expect(stepRows()).toHaveLength(1);
        expect(stepPrimary().textContent.trim()).toBe('Rename for 1 brew');
      });

      it('the loaded list is the truth: 13 brews read 13 and "Rename for all 13 brews", though the row showed 14', async () => {
        await pressEnterOnPourOver();
        http.expectOne(GET_BREWS_POUR_OVER).flush(brews(13));
        await settle();

        expect(stepLede()).toBe('13 brews use this method and will show the new name:');
        expect(stepRows()).toHaveLength(13);
        expect(stepPrimary().textContent.trim()).toBe('Rename for all 13 brews');
      });

      it.each(['Cancel', 'Back to methods', 'Escape'])(
        'leaving the step with %s shows the list with "Pour Over (V60)" kept and focused, and sends no PUT',
        async (how) => {
          await openConfirm();

          if (how === 'Escape') {
            stepRoot()!.dispatchEvent(
              new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
            );
          } else if (how === 'Cancel') {
            stepButton('Cancel').click();
          } else {
            stepBack().click();
          }
          await settle();
          await fixture.whenStable();

          expect(stepRoot()).toBeNull();
          expect(renameInput()!.value).toBe('Pour Over (V60)');
          expect(document.activeElement).toBe(renameInput());
          http.expectNone(PUT_POUR_OVER);
        },
      );

      it('a PUT that fails with 503 shows the banner in the step view, and the primary sends the PUT again', async () => {
        await openConfirm();
        stepPrimary().click();
        await settle();
        http
          .expectOne(PUT_POUR_OVER)
          .flush(null, { status: 503, statusText: 'Service Unavailable' });
        await settle();

        const alert = stepRoot()!.querySelector<HTMLElement>('[role="alert"]')!;
        expect(alert.querySelector('strong')?.textContent).toBe('Couldn’t save the method');
        const body = alert.querySelector('div')!;
        expect(
          Array.from(body.childNodes)
            .filter((node) => node.nodeType === Node.TEXT_NODE)
            .map((node) => node.textContent!.trim())
            .join(''),
        ).toBe('Nothing was changed. Try again.');
        expect(alert.textContent).not.toContain('—');

        stepPrimary().click();
        await settle();
        http.expectOne(PUT_POUR_OVER);
      });

      it('while "Renaming…" runs, it is busy with one spinner, and Cancel, back and × are blocked', async () => {
        await openConfirm();
        stepPrimary().click();
        await settle();
        http.expectOne(PUT_POUR_OVER);

        const busy = stepPrimary();
        expect(busy.textContent.trim()).toBe('Renaming…');
        expect(busy.getAttribute('aria-busy')).toBe('true');
        expect(busy.getAttribute('aria-disabled')).toBe('true');
        expect(busy.hasAttribute('disabled')).toBe(false);
        expect(stepRoot()!.querySelectorAll('span.spinner[aria-hidden="true"]')).toHaveLength(1);
        for (const blocked of [stepButton('Cancel'), stepBack(), stepClose()]) {
          expect(blocked.getAttribute('aria-disabled')).toBe('true');
          expect(blocked.getAttribute('tabindex')).toBe('-1');
          expect(blocked.hasAttribute('aria-busy')).toBe(false);
        }
      });

      it('a second click on "Renaming…" sends no second PUT', async () => {
        await openConfirm();
        stepPrimary().click();
        await settle();
        stepPrimary().click();
        await settle();

        http.expectOne(PUT_POUR_OVER);
      });

      it('after the PUT answers 503, the primary reads "Rename for all 14 brews" unbusy and Cancel, back and × are unblocked', async () => {
        await openConfirm();
        stepPrimary().click();
        await settle();
        http
          .expectOne(PUT_POUR_OVER)
          .flush(null, { status: 503, statusText: 'Service Unavailable' });
        await settle();

        const primary = stepPrimary();
        expect(primary.textContent.trim()).toBe('Rename for all 14 brews');
        expect(primary.hasAttribute('aria-busy')).toBe(false);
        expect(primary.getAttribute('aria-disabled')).not.toBe('true');
        for (const free of [stepButton('Cancel'), stepBack(), stepClose()]) {
          expect(free.getAttribute('aria-disabled')).not.toBe('true');
        }
      });

      it('Esc on the host in the rename step goes back to the rename row, closes nothing and is handled (R33, R56)', async () => {
        await openConfirm();
        const event = new KeyboardEvent('keydown', {
          key: 'Escape',
          bubbles: true,
          cancelable: true,
        });
        el().dispatchEvent(event);
        await settle();

        expect(stepRoot()).toBeNull();
        expect(renameInput()!.value).toBe('Pour Over (V60)');
        expect(refMock().close).not.toHaveBeenCalled();
        expect(event.defaultPrevented).toBe(true);
      });

      it('requestClose() in the rename step calls close once (R56)', async () => {
        await openConfirm();

        fixture.componentInstance.requestClose();
        expect(refMock().close).toHaveBeenCalledTimes(1);
      });

      it('while the step rename PUT is open, requestClose() and Esc on the host close nothing and keep the step; after the 200, requestClose() closes once (R56)', async () => {
        await openConfirm();
        stepPrimary().click();
        await settle();
        const put = http.expectOne(PUT_POUR_OVER);

        fixture.componentInstance.requestClose();
        el().dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
        );
        await settle();
        expect(refMock().close).not.toHaveBeenCalled();
        expect(stepRoot()).not.toBeNull();
        expect(stepPrimary().textContent?.trim()).toBe('Renaming…');

        put.flush(POUR_OVER_V60);
        await settle();
        fixture.componentInstance.requestClose();
        expect(refMock().close).toHaveBeenCalledTimes(1);
      });

      it('while the PUT is open, Cancel, back, × and Escape change nothing: the step stays, the dialog stays open, and the PUT still answers 200', async () => {
        await openConfirm();
        stepPrimary().click();
        await settle();
        const put = http.expectOne(PUT_POUR_OVER);

        stepButton('Cancel').click();
        stepBack().click();
        stepClose().click();
        stepRoot()!.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
        );
        await settle();

        expect(stepPrimary().textContent.trim()).toBe('Renaming…');
        expect(refMock().close).not.toHaveBeenCalled();

        put.flush(POUR_OVER_V60);
        await settle();
        expect(rowFor('Pour Over (V60)')).toBeTruthy();
      });

      it('the step rows show the name, then "Bean · Origin · date" with the date as "1 Nov 2026", in the order the API sends them', async () => {
        await pressEnterOnPourOver();
        http.expectOne(GET_BREWS_POUR_OVER).flush([
          {
            id: 31,
            name: 'Sunday Moka',
            beanName: 'Santos',
            origin: 'Brazil',
            brewDate: '2026-11-01',
          },
          {
            id: 30,
            name: 'Kenyan Morning',
            beanName: 'AA Kiambu',
            origin: 'Kenya',
            brewDate: '2026-10-28',
          },
          {
            id: 12,
            name: 'Yirga Light',
            beanName: 'Kochere',
            origin: 'Ethiopia',
            brewDate: '2026-09-05',
          },
        ]);
        await settle();

        const rows = stepRows();
        expect(rows.map((row) => row.querySelector('.rb-info strong')!.textContent.trim())).toEqual(
          ['Sunday Moka', 'Kenyan Morning', 'Yirga Light'],
        );
        expect(rows.map((row) => row.querySelector('.rb-info span')!.textContent.trim())).toEqual([
          'Santos · Brazil · 1 Nov 2026',
          'AA Kiambu · Kenya · 28 Oct 2026',
          'Kochere · Ethiopia · 5 Sep 2026',
        ]);
      });

      it('a method with exactly 1 brew opens the step view after its brews load, with no PUT', async () => {
        await loadedWith(SEEDED);
        pencil('Espresso')!.click();
        await settle();
        typeRename('Espresso Bar');
        pressEnter(renameInput()!);
        await settle();

        http.expectOne({ method: 'GET', url: '/api/methods/1/brews' }).flush(brews(1));
        await settle();

        http.expectNone({ method: 'PUT', url: '/api/methods/1' });
        expect(stepTitle()).toBe('Rename “Espresso” to “Espresso Bar”?');
        expect(stepLede()).toBe('1 brew uses this method and will show the new name:');
        expect(stepPrimary().textContent.trim()).toBe('Rename for 1 brew');
      });

      it('entering the step view moves focus to its title', async () => {
        await openConfirm();

        expect(document.activeElement).toBe(stepRoot()!.querySelector('h2'));
      });

      describe('rename brews load: busy, blocked, dropped, empty and failed (R59, B30)', () => {
        const POST = { method: 'POST', url: '/api/methods' };

        function addInput(): HTMLInputElement {
          return el().querySelector<HTMLInputElement>('#new-m')!;
        }

        function addButtonEl(): HTMLButtonElement {
          return el().querySelector<HTMLButtonElement>('[data-field="add"] button')!;
        }

        function isBlocked(button: HTMLElement): boolean {
          return button.getAttribute('aria-disabled') === 'true';
        }

        it('while the brews load: one GET, no PUT, #rename disabled, row Save busy with its own label, "+ Add" and every pencil blocked, row Cancel, Done and × free', async () => {
          await pressEnterOnPourOver();
          http.expectOne(GET_BREWS_POUR_OVER);
          http.expectNone(PUT_POUR_OVER);

          expect(renameInput()!.disabled).toBe(true);
          expect(renameInput()!.value).toBe('Pour Over (V60)');
          const save = renameButton('Save');
          expect(save.textContent.trim()).toBe('Save');
          expect(save.getAttribute('aria-busy')).toBe('true');
          expect(isBlocked(save)).toBe(true);
          expect(save.querySelector('span.spinner')).toBeNull();
          expect(isBlocked(addButtonEl())).toBe(true);
          expect(addButtonEl().getAttribute('tabindex')).toBe('-1');
          expect(pencils().length).toBeGreaterThan(0);
          for (const pencil of pencils()) {
            expect(isBlocked(pencil)).toBe(true);
            expect(pencil.getAttribute('tabindex')).toBe('-1');
          }
          for (const free of [renameButton('Cancel'), namedButton('Done'), closeX()]) {
            expect(free.hasAttribute('aria-disabled')).toBe(false);
          }
        });

        it('a GET that answers no brews renames at once with the row PUT and opens no step view', async () => {
          await pressEnterOnPourOver();
          http.expectOne(GET_BREWS_POUR_OVER).flush([]);
          await settle();

          expect(stepRoot()).toBeNull();
          const put = http.expectOne(PUT_POUR_OVER);
          expect(put.request.body).toEqual({ name: 'Pour Over (V60)' });
          expect(renameButton('Save').getAttribute('aria-busy')).toBe('true');

          put.flush(POUR_OVER_V60);
          await settle();
          expect(toaster.show).toHaveBeenCalledWith('Renamed to “Pour Over (V60)”');
          expect(rowFor('Pour Over (V60)')).toBeTruthy();
        });

        it('when the brews answer, busy and blocked end: after the step view "Cancel", "+ Add", the pencils, row Save and #rename are free again', async () => {
          await openConfirm();

          stepButton('Cancel').click();
          await settle();

          expect(isBlocked(renameButton('Save'))).toBe(false);
          expect(isBlocked(addButtonEl())).toBe(false);
          for (const pencil of pencils()) {
            expect(isBlocked(pencil)).toBe(false);
          }
          expect(renameInput()!.disabled).toBe(false);
        });

        it('while the brews load, a second Enter or a click on row Save sends no second GET, a pencil opens no other row, and "+ Add" sends no POST', async () => {
          await pressEnterOnPourOver();
          http.expectOne(GET_BREWS_POUR_OVER);

          pressEnter(renameInput()!);
          renameButton('Save').click();
          await settle();
          http.expectNone(GET_BREWS_POUR_OVER);
          http.expectNone(PUT_POUR_OVER);

          el().querySelector<HTMLButtonElement>('button[aria-label="Rename Espresso"]')!.click();
          await settle();
          expect(el().querySelectorAll('li.m-row.editing')).toHaveLength(1);
          expect(renameInput()!.value).toBe('Pour Over (V60)');

          addInput().value = 'Chemex';
          addButtonEl().click();
          await settle();
          http.expectNone(POST);
        });

        it.each([
          [
            'a 503',
            (request: TestRequest) =>
              request.flush(null, { status: 503, statusText: 'Service Unavailable' }),
          ],
          ['a network error', (request: TestRequest) => request.error(new ProgressEvent('error'))],
        ])(
          'a failed brews load (%s) opens no step view, sends no PUT, shows the row error with the row free and focused, and Enter asks again',
          async (_, fail) => {
            await pressEnterOnPourOver();
            fail(http.expectOne(GET_BREWS_POUR_OVER));
            await settle();

            expect(stepRoot()).toBeNull();
            http.expectNone(PUT_POUR_OVER);
            expect(await renameErrors()).toEqual(['Couldn’t save the method. Try again.']);
            expect(renameFieldInvalid()).toBe(true);
            expect(renameInput()!.disabled).toBe(false);
            expect(renameInput()!.value).toBe('Pour Over (V60)');
            await fixture.whenStable();
            expect(document.activeElement).toBe(renameInput());
            expect(isBlocked(addButtonEl())).toBe(false);
            for (const pencil of pencils()) {
              expect(isBlocked(pencil)).toBe(false);
            }

            pressEnter(renameInput()!);
            await settle();
            http.expectOne(GET_BREWS_POUR_OVER);
          },
        );

        it('the row "Cancel" cancels the GET, keeps "Pour Over" unchanged, focuses its pencil and opens no step view', async () => {
          await pressEnterOnPourOver();
          const request = http.expectOne(GET_BREWS_POUR_OVER);

          renameButton('Cancel').click();
          await settle();
          await fixture.whenStable();

          expect(request.cancelled).toBe(true);
          expect(renameRow()).toBeNull();
          expect(rowFor('Pour Over')).toBeTruthy();
          expect(stepRoot()).toBeNull();
          http.expectNone(PUT_POUR_OVER);
          expect(document.activeElement).toBe(pencil('Pour Over'));
        });
      });
    });

    describe('one open row action (R64, B32)', () => {
      const KALITA_ROW: BrewMethod = {
        id: 10,
        name: 'Kalita Wave',
        iconKey: 'cup',
        predefined: false,
        protected: false,
        position: null,
        brewCount: 0,
      };
      const METHODS: BrewMethod[] = [
        ...SEEDED.map((m) => (m.id === 5 ? { ...m, brewCount: 3 } : m)),
        KALITA_ROW,
      ];
      const PANEL_TEXT = 'Delete “Kalita Wave”? No brews use it. This can’t be undone.';
      const SAVE_FAILED = 'Couldn’t delete the method. Try again.';
      const DELETE_KALITA = { method: 'POST', url: '/api/methods/10/delete' };
      const PUT_POUR_OVER = { method: 'PUT', url: '/api/methods/2' };
      const GET_BREWS_POUR_OVER = { method: 'GET', url: '/api/methods/2/brews' };

      afterEach(() => {
        http.verify();
      });

      function trash(name: string): HTMLButtonElement | null {
        return el().querySelector<HTMLButtonElement>(`button[aria-label="Delete ${name}"]`);
      }

      function deleteMethodButton(): HTMLButtonElement | undefined {
        return Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find(
          (b) => b.textContent.trim() === 'Delete method',
        );
      }

      function panelShown(): boolean {
        return el().textContent.includes(PANEL_TEXT);
      }

      function rowText(name: string): string {
        return rowFor(name).textContent;
      }

      async function openKalitaPanel(): Promise<void> {
        await loadedWith(METHODS);
        trash('Kalita Wave')!.click();
        await settle();
      }

      it('the Espresso pencil closes the Kalita Wave panel and starts its rename (R64)', async () => {
        await openKalitaPanel();
        expect(panelShown()).toBe(true);

        pencil('Espresso')!.click();
        await settle();

        expect(panelShown()).toBe(false);
        expect(renameInput()!.value).toBe('Espresso');
        await fixture.whenStable();
        expect(document.activeElement).toBe(renameInput());
      });

      it('after a failed delete, the Kalita Wave pencil closes the panel and its failure text (R64)', async () => {
        await openKalitaPanel();
        deleteMethodButton()!.click();
        await settle();
        http.expectOne(DELETE_KALITA).flush({}, { status: 503, statusText: 'Service Unavailable' });
        await settle();
        expect(el().textContent).toContain(SAVE_FAILED);

        pencil('Kalita Wave')!.click();
        await settle();

        expect(panelShown()).toBe(false);
        expect(el().textContent).not.toContain(SAVE_FAILED);
        expect(renameInput()!.value).toBe('Kalita Wave');
        await fixture.whenStable();
        expect(document.activeElement).toBe(renameInput());
        http.expectNone((req) => req.method !== 'GET');
      });

      it('the Kalita Wave trash ends the Pour Over rename with its typed text dropped and opens the panel (R64, R34)', async () => {
        await loadedWith(METHODS);
        pencil('Pour Over')!.click();
        await settle();
        typeRename('Pour Over (V60)');
        await settle();

        trash('Kalita Wave')!.click();
        await settle();

        expect(renameInput()).toBeNull();
        expect(pencil('Pour Over')).not.toBeNull();
        expect(trash('Pour Over')).not.toBeNull();
        expect(rowText('Pour Over')).not.toContain('V60');
        expect(panelShown()).toBe(true);
        http.expectNone(PUT_POUR_OVER);
        http.expectNone(GET_BREWS_POUR_OVER);
      });

      it('the Kalita Wave trash ends an empty Pour Over rename with its error dropped, and the next rename starts clean (B32)', async () => {
        await loadedWith(METHODS);
        pencil('Pour Over')!.click();
        await settle();
        typeRename('');
        renameButton('Save').click();
        await settle();
        expect(await renameErrors()).toEqual(['Enter a method name']);

        trash('Kalita Wave')!.click();
        await settle();

        expect(el().textContent).not.toContain('Enter a method name');
        expect(renameInput()).toBeNull();
        expect(panelShown()).toBe(true);

        pencil('Pour Over')!.click();
        await settle();

        expect(renameInput()!.value).toBe('Pour Over');
        expect(await renameErrors()).toEqual([]);
      });

      it('the Moka Pot trash ends the Pour Over rename and opens no panel, sending no brews request for Pour Over (R64, R34)', async () => {
        await loadedWith(METHODS);
        pencil('Pour Over')!.click();
        await settle();
        typeRename('Pour Over (V60)');
        await settle();

        trash('Moka Pot')!.click();
        await settle();

        expect(renameInput()).toBeNull();
        expect(rowText('Pour Over')).not.toContain('V60');
        expect(el().textContent).not.toContain('Delete “Moka Pot”? No brews use it.');
        expect(panelShown()).toBe(false);
        http.expectNone(PUT_POUR_OVER);
        http.expectNone(GET_BREWS_POUR_OVER);
        // Moka Pot's brews load is BREW-74's; drain it so this test holds before and after it
        http.match((r) => r.url === '/api/methods/5/brews');
      });

      it('while Delete method is in flight, the Espresso pencil does nothing (R64, R48)', async () => {
        await openKalitaPanel();
        deleteMethodButton()!.click();
        await settle();

        pencil('Espresso')!.click();
        await settle();

        expect(panelShown()).toBe(true);
        expect(renameInput()).toBeNull();
        http.expectOne(DELETE_KALITA);
      });

      it('while the Pour Over brews load, the Kalita Wave trash does nothing and the rename stays (R64, R59)', async () => {
        await loadedWith(METHODS);
        pencil('Pour Over')!.click();
        await settle();
        typeRename('Pour Over (V60)');
        pressEnter(renameInput()!);
        await settle();
        http.expectOne(GET_BREWS_POUR_OVER);

        trash('Kalita Wave')!.click();
        await settle();

        expect(renameInput()!.value).toBe('Pour Over (V60)');
        expect(panelShown()).toBe(false);
      });
    });
  });
});

describe('delete a method without brews (R34, R37, R48, R56, B26)', () => {
  const KALITA: BrewMethod = {
    id: 10,
    name: 'Kalita Wave',
    iconKey: 'cup',
    predefined: false,
    protected: false,
    position: null,
    brewCount: 0,
  };
  const HARIO: BrewMethod = { ...KALITA, id: 11, name: 'Hario Switch' };
  const MOKA_WITH_BREWS: BrewMethod[] = SEEDED.map((m) =>
    m.id === 5 ? { ...m, brewCount: 3 } : m,
  );
  const DELETE_KALITA = { method: 'POST', url: '/api/methods/10/delete' };
  const POST = { method: 'POST', url: '/api/methods' };
  const GET_BREWS_POUR_OVER = { method: 'GET', url: '/api/methods/2/brews' };
  const PANEL_TEXT = 'Delete “Kalita Wave”? No brews use it. This can’t be undone.';
  const SAVE_FAILED = 'Couldn’t delete the method. Try again.';

  let fixture: ComponentFixture<MethodsDialog>;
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
        { provide: OVERLAY_HANDLE, useValue: { close: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    toaster = TestBed.inject(Toaster) as unknown as { show: Mock };
    fixture = TestBed.createComponent(MethodsDialog);
  });

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function loadedWith(methods: BrewMethod[]): Promise<void> {
    fixture.detectChanges();
    http.expectOne('/api/methods').flush(methods);
    await settle();
  }

  function rowNames(): string[] {
    return Array.from(el().querySelectorAll('li.m-row strong')).map((s) =>
      (s.textContent ?? '').trim(),
    );
  }

  function trash(name: string): HTMLButtonElement | null {
    return el().querySelector<HTMLButtonElement>(`button[aria-label="Delete ${name}"]`);
  }

  function trashes(): HTMLButtonElement[] {
    return Array.from(el().querySelectorAll<HTMLButtonElement>('button[aria-label^="Delete "]'));
  }

  function pencils(): HTMLButtonElement[] {
    return Array.from(el().querySelectorAll<HTMLButtonElement>('button[data-rename-id]'));
  }

  function buttonNamed(label: string): HTMLButtonElement | undefined {
    return Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent.trim() === label,
    );
  }

  function closeX(): HTMLButtonElement {
    return el().querySelector<HTMLButtonElement>('button[aria-label="Close"]')!;
  }

  function addButtonEl(): HTMLButtonElement {
    return el().querySelector<HTMLButtonElement>('[data-field="add"] button')!;
  }

  function addInput(): HTMLInputElement {
    return el().querySelector<HTMLInputElement>('#new-m')!;
  }

  function panelFor(name: string): boolean {
    return el().textContent.includes(`Delete “${name}”? No brews use it.`);
  }

  async function openPanel(name: string): Promise<void> {
    trash(name)!.click();
    await settle();
  }

  async function typeAndAdd(text: string): Promise<void> {
    addInput().value = text;
    addInput().dispatchEvent(new Event('input'));
    addButtonEl().click();
    await settle();
  }

  function expectBusyAndBlocked(): void {
    for (const button of [...pencils(), ...trashes()]) {
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(button.getAttribute('tabindex')).toBe('-1');
    }
    expect(addButtonEl().getAttribute('aria-disabled')).toBe('true');
    expect(addButtonEl().getAttribute('tabindex')).toBe('-1');
    for (const label of ['Keep', 'Done']) {
      const button = buttonNamed(label)!;
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(button.getAttribute('tabindex')).toBe('-1');
      expect(button.hasAttribute('aria-busy')).toBe(false);
    }
    expect(closeX().getAttribute('aria-disabled')).toBe('true');
    expect(closeX().getAttribute('tabindex')).toBe('-1');
  }

  function expectNotBusyOrBlocked(): void {
    for (const button of [...pencils(), ...trashes()]) {
      expect(button.getAttribute('aria-disabled')).not.toBe('true');
    }
    for (const label of ['Keep', 'Done']) {
      expect(buttonNamed(label)!.getAttribute('aria-disabled')).not.toBe('true');
    }
    expect(closeX().getAttribute('aria-disabled')).not.toBe('true');
  }

  it('the trash opens the inline panel with its confirm text (R34)', async () => {
    await loadedWith([...SEEDED, KALITA]);

    await openPanel('Kalita Wave');

    expect(el().textContent).toContain(PANEL_TEXT);
    expect(buttonNamed('Delete method')).toBeDefined();
    expect(buttonNamed('Keep')).toBeDefined();
  });

  it('the panel bolds its question and keeps the confirm text (R34)', async () => {
    await loadedWith([...SEEDED, KALITA]);

    await openPanel('Kalita Wave');

    const strongs = el().querySelectorAll('li.delete-confirm p strong');
    expect(strongs).toHaveLength(1);
    expect(strongs[0].textContent.trim()).toBe('Delete “Kalita Wave”?');
    expect(strongs[0].textContent).not.toContain('No brews');
    const firstParagraph = el().querySelector('li.delete-confirm p')!;
    expect((firstParagraph.textContent ?? '').replace(/\s+/g, ' ').trim()).toBe(PANEL_TEXT);
  });

  it('Keep is the outlined secondary button and Delete method the danger button (R34)', async () => {
    await loadedWith([...SEEDED, KALITA]);
    await openPanel('Kalita Wave');

    const keep = buttonNamed('Keep')!;
    const del = buttonNamed('Delete method')!;
    expect(keep.classList).toContain('btn-secondary');
    expect(keep.classList).toContain('mat-mdc-outlined-button');
    expect(keep.classList).not.toContain('mat-mdc-button');
    expect(del.classList).toContain('btn-danger');
    expect(del.classList).toContain('mat-mdc-unelevated-button');
  });

  it('Delete method sends one POST with no reassignments, removes the row and toasts it (R34)', async () => {
    await loadedWith([...SEEDED, KALITA]);
    await openPanel('Kalita Wave');

    buttonNamed('Delete method')!.click();
    await settle();
    const request = http.expectOne(DELETE_KALITA);
    expect(request.request.body).toEqual({ reassignments: [] });
    request.flush({ reassignedBrewCount: 0 });
    await settle();
    http.expectOne('/api/methods').flush(SEEDED);
    await settle();

    expect(rowNames()).not.toContain('Kalita Wave');
    expect(panelFor('Kalita Wave')).toBe(false);
    expect(toaster.show).toHaveBeenCalledWith('“Kalita Wave” deleted');
  });

  it('Keep closes the panel and sends no request (R34)', async () => {
    await loadedWith([...SEEDED, KALITA]);
    await openPanel('Kalita Wave');

    buttonNamed('Keep')!.click();
    await settle();

    expect(panelFor('Kalita Wave')).toBe(false);
    http.expectNone((req) => req.method !== 'GET');
  });

  it('a 503 shows the failure text in the panel and keeps the row, without a toast (R34)', async () => {
    await loadedWith([...SEEDED, KALITA]);
    await openPanel('Kalita Wave');
    buttonNamed('Delete method')!.click();
    await settle();

    http.expectOne(DELETE_KALITA).flush(null, { status: 503, statusText: 'Service Unavailable' });
    await settle();

    expect(el().textContent).toContain(SAVE_FAILED);
    expect(rowNames()).toContain('Kalita Wave');
    expect(toaster.show).not.toHaveBeenCalled();
  });

  it('a 400 from the delete shows the same failure text, keeps the row and sends no toast (R34)', async () => {
    await loadedWith([...SEEDED, KALITA]);
    await openPanel('Kalita Wave');
    buttonNamed('Delete method')!.click();
    await settle();

    http
      .expectOne(DELETE_KALITA)
      .flush(
        { errors: [{ field: 'reassignments', code: 'INVALID' }] },
        { status: 400, statusText: 'Bad Request' },
      );
    await settle();

    expect(el().textContent).toContain(SAVE_FAILED);
    expect(rowNames()).toContain('Kalita Wave');
    expect(toaster.show).not.toHaveBeenCalled();
  });

  it('a panel open on one row moves to another row when its trash is clicked (R34)', async () => {
    await loadedWith([...SEEDED, KALITA, HARIO]);
    await openPanel('Kalita Wave');

    await openPanel('Hario Switch');

    expect(panelFor('Hario Switch')).toBe(true);
    expect(panelFor('Kalita Wave')).toBe(false);
  });

  describe('while the delete is in flight (R48, B26)', () => {
    async function sendDelete(): Promise<void> {
      await loadedWith([...SEEDED, KALITA]);
      await openPanel('Kalita Wave');
      buttonNamed('Delete method')!.click();
      await settle();
    }

    it('Delete method is busy, and every pencil, trash, + Add, Keep, Done and × is blocked', async () => {
      await sendDelete();
      const busy = buttonNamed('Delete method')!;

      expect(http.match(DELETE_KALITA)).toHaveLength(1);
      expect(busy.getAttribute('aria-busy')).toBe('true');
      expect(busy.getAttribute('aria-disabled')).toBe('true');
      expect(busy.hasAttribute('disabled')).toBe(false);
      expect(busy.textContent.trim()).toBe('Delete method');
      expect(busy.querySelector('span.spinner')).toBeNull();
      expectBusyAndBlocked();
    });

    it('a second click on Delete method sends nothing more, and a trash click opens no panel', async () => {
      await sendDelete();

      buttonNamed('Delete method')!.click();
      await settle();
      trash('Espresso')!.click();
      await settle();

      expect(http.match(DELETE_KALITA)).toHaveLength(1);
      expect(panelFor('Kalita Wave')).toBe(true);
      expect(panelFor('Espresso')).toBe(false);
    });

    it('a 503 ends the busy state and shows the failure text', async () => {
      await sendDelete();

      http.expectOne(DELETE_KALITA).flush(null, { status: 503, statusText: 'Service Unavailable' });
      await settle();

      expect(el().textContent).toContain(SAVE_FAILED);
      expect(buttonNamed('Delete method')!.hasAttribute('aria-busy')).toBe(false);
      expect(buttonNamed('Delete method')!.getAttribute('aria-disabled')).not.toBe('true');
      expectNotBusyOrBlocked();
    });

    it('a trash click opens no panel while "+ Add" is in flight', async () => {
      await loadedWith([...SEEDED, KALITA]);
      await typeAndAdd('Chemex');
      http.expectOne(POST);

      for (const button of trashes()) {
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.getAttribute('tabindex')).toBe('-1');
      }
      await openPanel('Kalita Wave');

      expect(panelFor('Kalita Wave')).toBe(false);
    });

    it('Delete method is blocked while "+ Add" is in flight, and its click sends no delete', async () => {
      await loadedWith([...SEEDED, KALITA]);
      await openPanel('Kalita Wave');
      await typeAndAdd('Chemex');
      http.expectOne(POST);
      const blocked = buttonNamed('Delete method')!;

      expect(blocked.getAttribute('aria-disabled')).toBe('true');
      expect(blocked.getAttribute('tabindex')).toBe('-1');
      expect(blocked.hasAttribute('aria-busy')).toBe(false);
      blocked.click();
      await settle();

      http.expectNone(DELETE_KALITA);
    });
  });

  it('a trash on a row with brews opens no inline panel and loads its brews (R60)', async () => {
    await loadedWith([...MOKA_WITH_BREWS, KALITA]);
    const mokaTrash = trash('Moka Pot')!;
    expect(mokaTrash.getAttribute('aria-disabled')).toBeNull();

    mokaTrash.click();
    await settle();

    expect(panelFor('Moka Pot')).toBe(false);
    http.expectNone((req) => req.url === '/api/methods/5/delete');
    http.expectOne((req) => req.url === '/api/methods/5/brews');
  });

  it("while a method's brews load, every trash is blocked and clicking one opens no panel (R59, R48)", async () => {
    await loadedWith([...SEEDED, KALITA]);
    pencils()
      .find((b) => b.getAttribute('aria-label') === 'Rename Pour Over')!
      .click();
    await settle();
    const input = el().querySelector<HTMLInputElement>('#rename')!;
    input.value = 'Pour Over (V60)';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle();
    http.expectOne(GET_BREWS_POUR_OVER);

    for (const button of trashes()) {
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(button.getAttribute('tabindex')).toBe('-1');
    }
    await openPanel('Kalita Wave');

    expect(panelFor('Kalita Wave')).toBe(false);
  });

  describe('focus after Keep and a delete (R34, R47)', () => {
    function title(): HTMLElement | null {
      return el().querySelector<HTMLElement>('.dialog-head h2');
    }

    afterEach(() => {
      http.verify();
    });

    it('after Keep, focus is on the trash of the row whose panel closed (R34)', async () => {
      await loadedWith([...SEEDED, HARIO, KALITA]);
      await openPanel('Kalita Wave');

      buttonNamed('Keep')!.click();
      await settle();

      expect(el().textContent).not.toContain(PANEL_TEXT);
      http.expectNone(DELETE_KALITA);
      expect(document.activeElement).toBe(trash('Kalita Wave'));
      expect(document.activeElement).not.toBe(trash('Hario Switch'));
    });

    it('after Keep with the error shown, focus is on the trash of that row (R34)', async () => {
      await loadedWith([...SEEDED, KALITA]);
      await openPanel('Kalita Wave');
      buttonNamed('Delete method')!.click();
      await settle();
      http.expectOne(DELETE_KALITA).flush(null, { status: 503, statusText: 'Service Unavailable' });
      await settle();
      expect(el().textContent).toContain(SAVE_FAILED);

      buttonNamed('Keep')!.click();
      await settle();

      expect(el().textContent).not.toContain(PANEL_TEXT);
      expect(el().textContent).not.toContain(SAVE_FAILED);
      expect(document.activeElement).toBe(trash('Kalita Wave'));
    });

    it('after an inline delete, focus is on the dialog title once the list has reloaded (R34, R47)', async () => {
      await loadedWith([...SEEDED, KALITA]);
      await openPanel('Kalita Wave');
      buttonNamed('Delete method')!.click();
      await settle();
      http.expectOne(DELETE_KALITA).flush({ reassignedBrewCount: 0 });
      await settle();
      http.expectOne('/api/methods').flush([...SEEDED, HARIO]);
      await settle();

      expect(trash('Kalita Wave')).toBeNull();
      expect(title()!.textContent.trim()).toBe('Brew methods');
      expect(title()!.getAttribute('tabindex')).toBe('-1');
      expect(document.activeElement).toBe(title());
    });

    it('after the 200 and before the list has reloaded, focus is not on the title (R34)', async () => {
      await loadedWith([...SEEDED, KALITA]);
      await openPanel('Kalita Wave');
      buttonNamed('Delete method')!.click();
      await settle();
      http.expectOne(DELETE_KALITA).flush({ reassignedBrewCount: 0 });
      await settle();

      expect(document.activeElement).not.toBe(title());

      http.expectOne('/api/methods').flush([...SEEDED, HARIO]);
      await settle();
    });

    it('a blocked Keep moves no focus (R56)', async () => {
      await loadedWith([...SEEDED, KALITA]);
      await openPanel('Kalita Wave');
      buttonNamed('Delete method')!.click();
      await settle();
      buttonNamed('Delete method')!.focus();

      buttonNamed('Keep')!.click();
      await settle();

      expect(el().textContent).toContain(PANEL_TEXT);
      expect(document.activeElement).toBe(buttonNamed('Delete method'));
      http.expectOne(DELETE_KALITA).flush(null, { status: 503, statusText: 'Service Unavailable' });
      await settle();
    });

    it('a failed inline delete moves no focus and reloads no list (R34)', async () => {
      await loadedWith([...SEEDED, KALITA]);
      await openPanel('Kalita Wave');
      buttonNamed('Delete method')!.click();
      await settle();
      http.expectOne(DELETE_KALITA).flush(null, { status: 503, statusText: 'Service Unavailable' });
      await settle();

      expect(el().textContent).toContain(SAVE_FAILED);
      expect(document.activeElement).not.toBe(title());
      http.expectNone('/api/methods');
    });
  });
});

describe('MethodsDialog opened with MatDialog rename brews load (R59, R56, B26)', () => {
  let http: HttpTestingController;
  const PUT_POUR_OVER = { method: 'PUT', url: '/api/methods/2' };
  const GET_BREWS_POUR_OVER = { method: 'GET', url: '/api/methods/2/brews' };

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

  async function settle(): Promise<void> {
    TestBed.tick();
    await TestBed.inject(ApplicationRef).whenStable();
  }

  // opens the dialog with Pour Over's rename in flight: its brews are loading
  async function openPourOverLoading(): Promise<{
    closed: ReturnType<typeof vi.fn>;
    request: TestRequest;
  }> {
    const { closed } = openHosted();
    await settle();
    http.expectOne({ method: 'GET', url: '/api/methods' }).flush(SEEDED);
    await settle();

    document
      .querySelector<HTMLButtonElement>(
        'mat-dialog-container button[aria-label="Rename Pour Over"]',
      )!
      .click();
    await settle();
    const input = document.querySelector<HTMLInputElement>('mat-dialog-container #rename')!;
    input.value = 'Pour Over (V60)';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle();

    return { closed, request: http.expectOne(GET_BREWS_POUR_OVER) };
  }

  it.each([
    [
      'Done',
      () =>
        document
          .querySelector<HTMLButtonElement>('mat-dialog-container .dialog-foot button')!
          .click(),
    ],
    [
      '×',
      () =>
        document
          .querySelector<HTMLButtonElement>('mat-dialog-container button[aria-label="Close"]')!
          .click(),
    ],
    [
      'Esc',
      () => {
        const event = new KeyboardEvent('keydown', {
          key: 'Escape',
          bubbles: true,
          cancelable: true,
        });
        Object.defineProperty(event, 'keyCode', { value: 27 });
        document.querySelector<HTMLElement>('app-methods-dialog')!.dispatchEvent(event);
      },
    ],
  ])(
    '%s during the brews load closes the dialog, cancels the GET and sends no PUT',
    async (_, close) => {
      const { closed, request } = await openPourOverLoading();

      close();

      await vi.waitFor(() => expect(closed).toHaveBeenCalled());
      expect(request.cancelled).toBe(true);
      http.expectNone(PUT_POUR_OVER);
    },
  );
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
    const { closed } = openHosted();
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

  function pressEscape(target: HTMLElement | null = dialogHost()): void {
    if (target === null) {
      throw new Error('no dialog is open');
    }
    // CDK's dialog reads keyCode, which the KeyboardEvent constructor doesn't set from key
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    Object.defineProperty(event, 'keyCode', { value: 27 });
    target.dispatchEvent(event);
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
  async function openLoaded(
    methods: BrewMethod[] = SEEDED,
  ): Promise<{ closed: ReturnType<typeof vi.fn> }> {
    const opened = openDialog();
    await settle();
    http.expectOne(GET).flush(methods);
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

  it('after opening, focus is on × Close and not on the title (R47)', async () => {
    await openLoaded();
    await TestBed.inject(ApplicationRef).whenStable();

    expect(document.activeElement).toBe(
      document.querySelector('mat-dialog-container button[aria-label="Close"]'),
    );
    expect(document.activeElement).not.toBe(
      document.querySelector('mat-dialog-container .dialog-head h2'),
    );
  });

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

  describe('rename in the dialog (R32, R56)', () => {
    const PUT_CHEMEX = { method: 'PUT', url: '/api/methods/8' };

    function pencilNamed(label: string): HTMLButtonElement {
      return document.querySelector<HTMLButtonElement>(
        `mat-dialog-container button[aria-label="${label}"]`,
      )!;
    }

    function renameRow(): HTMLElement | null {
      return document.querySelector<HTMLElement>('mat-dialog-container li.m-row.editing');
    }

    function renameInput(): HTMLInputElement {
      return document.querySelector<HTMLInputElement>('mat-dialog-container #rename')!;
    }

    function rowButton(label: string): HTMLButtonElement {
      const button = Array.from(
        renameRow()?.querySelectorAll<HTMLButtonElement>('button') ?? [],
      ).find((b) => b.textContent.trim() === label);
      if (!button) {
        throw new Error(`no "${label}" button in the rename row`);
      }
      return button;
    }

    function rowNames(): (string | undefined)[] {
      return rows().map((row) => row.querySelector('strong')?.textContent.trim());
    }

    function typeRename(name: string): void {
      const input = renameInput();
      input.value = name;
      input.dispatchEvent(new Event('input'));
    }

    function pressEnter(target: HTMLElement): void {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    }

    // opens the dialog with "Chemex" and its rename row open, the way a user clicks its pencil
    async function openChemexRename(): Promise<{ closed: ReturnType<typeof vi.fn> }> {
      const opened = await openLoaded([...SEEDED, CUSTOM_CHEMEX]);
      pencilNamed('Rename Chemex').click();
      await settle();
      return opened;
    }

    async function expectEscapeCloses(target: () => HTMLElement): Promise<void> {
      const { closed } = await openChemexRename();
      typeRename('Chemex Classic');

      pressEscape(target());
      await vi.waitFor(() => expect(closed).toHaveBeenCalled());

      expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(0);
      http.expectNone(PUT_CHEMEX);
    }

    it('Esc in the rename input closes the dialog and sends no PUT', async () => {
      await expectEscapeCloses(() => renameInput());
    });

    it('Esc on the row "Save" closes the dialog and sends no PUT', async () => {
      await expectEscapeCloses(() => rowButton('Save'));
    });

    it('Esc on the row "Cancel" closes the dialog and sends no PUT', async () => {
      await expectEscapeCloses(() => rowButton('Cancel'));
    });

    it('the row "Cancel" keeps "Chemex", keeps the dialog open and focuses its pencil', async () => {
      const { closed } = await openChemexRename();
      typeRename('Chemex Classic');

      rowButton('Cancel').click();
      await settle();

      expect(closed).not.toHaveBeenCalled();
      expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(1);
      http.expectNone(PUT_CHEMEX);
      expect(renameRow()).toBeNull();
      expect(rowNames()).toContain('Chemex');
      expect(document.activeElement).toBe(pencilNamed('Rename Chemex'));
    });

    it('while the rename saves, row "Cancel" and Esc on "Save" change nothing and close nothing', async () => {
      const { closed } = await openChemexRename();
      typeRename('Chemex Classic');
      pressEnter(renameInput());
      await settle();

      const puts = http.match(PUT_CHEMEX);
      expect(puts).toHaveLength(1);

      rowButton('Cancel').click();
      await settle();
      pressEscape(rowButton('Save'));
      await settle();

      expect(renameRow()).not.toBeNull();
      expect(renameInput().value).toBe('Chemex Classic');
      expect(closed).not.toHaveBeenCalled();
      expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(1);
      expect(http.match(PUT_CHEMEX)).toHaveLength(0);

      puts[0].flush({ ...CUSTOM_CHEMEX, name: 'Chemex Classic' });
      await settle();

      expect(renameRow()).toBeNull();
      expect(rowNames()).toContain('Chemex Classic');
      expect(closed).not.toHaveBeenCalled();
      http.expectOne((r) => r.method === 'GET' && r.url === '/api/brews');
    });
    // types "Chemex Classic", presses Enter and answers the PUT: 200 renames, 503 fails
    async function renameAnswered(
      status: 200 | 503,
    ): Promise<{ closed: ReturnType<typeof vi.fn> }> {
      const opened = await openChemexRename();
      typeRename('Chemex Classic');
      pressEnter(renameInput());
      await settle();

      const put = http.expectOne(PUT_CHEMEX);
      if (status === 200) {
        put.flush({ ...CUSTOM_CHEMEX, name: 'Chemex Classic' });
      } else {
        put.flush(null, { status: 503, statusText: 'Service Unavailable' });
      }
      await settle();
      if (status === 200) {
        http.expectOne((r) => r.method === 'GET' && r.url === '/api/brews');
      }
      return opened;
    }

    async function expectClosed(closed: ReturnType<typeof vi.fn>): Promise<void> {
      await vi.waitFor(() => expect(closed).toHaveBeenCalled());
      expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(0);
    }

    it('while a rename PUT is in flight, a backdrop click, ×, Done and Esc leave the dialog open', async () => {
      const { closed } = await openChemexRename();
      typeRename('Chemex Classic');
      pressEnter(renameInput());
      await settle();

      clickBackdrop();
      closeX().click();
      buttonNamed('Done')!.click();
      pressEscape();
      await settle();

      expect(closed).not.toHaveBeenCalled();
      expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(1);
      expect(renameRow()).not.toBeNull();
      expect(renameInput().value).toBe('Chemex Classic');
      http.expectOne(PUT_CHEMEX);
    });

    it('after a 200 answer, Esc closes the dialog', async () => {
      const { closed } = await renameAnswered(200);

      pressEscape();

      await expectClosed(closed);
    });

    it('after a 200 answer, a backdrop click closes the dialog', async () => {
      const { closed } = await renameAnswered(200);

      clickBackdrop();

      await expectClosed(closed);
    });

    it('after a 200 answer, Done closes the dialog', async () => {
      const { closed } = await renameAnswered(200);

      buttonNamed('Done')!.click();

      await expectClosed(closed);
    });

    it('after a 200 answer, × closes the dialog', async () => {
      const { closed } = await renameAnswered(200);

      closeX().click();

      await expectClosed(closed);
    });

    it('after a 503 answer, a backdrop click closes the dialog', async () => {
      const { closed } = await renameAnswered(503);

      clickBackdrop();

      await expectClosed(closed);
    });
  });

  describe('Try again (R39)', () => {
    function tryAgain(): HTMLButtonElement | undefined {
      return buttonNamed('Try again');
    }

    function dialogTitle(): HTMLElement | null {
      return document.querySelector<HTMLElement>('mat-dialog-container .dialog-head h2');
    }

    it('a successful Try again with focus on Try again moves focus to the title "Brew methods" (R39)', async () => {
      await openFailed();
      tryAgain()!.focus();
      tryAgain()!.click();
      await settle();

      http.expectOne(GET).flush(SEEDED);
      await settle();

      expect(document.activeElement).toBe(dialogTitle());
    });

    it('a successful Try again with focus on Done leaves focus on Done (R39)', async () => {
      await openFailed();
      tryAgain()!.focus();
      tryAgain()!.click();
      await settle();

      buttonNamed('Done')!.focus();
      http.expectOne(GET).flush(SEEDED);
      await settle();

      expect(rows()).toHaveLength(7);
      expect(document.activeElement).toBe(buttonNamed('Done'));
    });

    it('a failed Try again keeps focus on Try again, and a second Try again that succeeds moves it to the title (R39)', async () => {
      await openFailed();
      tryAgain()!.focus();
      tryAgain()!.click();
      await settle();

      http.expectOne(GET).flush(null, { status: 503, statusText: 'Service Unavailable' });
      await settle();

      expect(errorPanel()).not.toBeNull();
      expect(document.activeElement).toBe(tryAgain());

      tryAgain()!.click();
      await settle();

      http.expectOne(GET).flush(SEEDED);
      await settle();

      expect(document.activeElement).toBe(dialogTitle());
    });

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

  describe('rename step Esc (R33, R56)', () => {
    const PUT_POUR_OVER = { method: 'PUT', url: '/api/methods/2' };
    const GET_BREWS_POUR_OVER = { method: 'GET', url: '/api/methods/2/brews' };

    // opens Pour Over's rename step: "Pour Over (V60)" typed, Enter, its 14 brews loaded
    async function openPourOverStep(): Promise<{ closed: ReturnType<typeof vi.fn> }> {
      const opened = await openLoaded();
      document
        .querySelector<HTMLButtonElement>(
          'mat-dialog-container button[aria-label="Rename Pour Over"]',
        )!
        .click();
      await settle();
      const input = document.querySelector<HTMLInputElement>('mat-dialog-container #rename')!;
      input.value = 'Pour Over (V60)';
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await settle();
      http.expectOne(GET_BREWS_POUR_OVER).flush(
        Array.from({ length: 14 }, (_, index) => ({
          id: index + 1,
          name: `Brew ${index + 1}`,
          beanName: 'AA Kiambu',
          origin: 'Kenya',
          brewDate: '2026-10-01',
        })),
      );
      await settle();
      return opened;
    }

    function stepRoot(): HTMLElement | null {
      return document.querySelector<HTMLElement>('mat-dialog-container app-rename-step');
    }

    async function expectBackToRow(closed: ReturnType<typeof vi.fn>): Promise<void> {
      expect(stepRoot()).toBeNull();
      expect(closed).not.toHaveBeenCalled();
      expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(1);
      const input = document.querySelector<HTMLInputElement>('mat-dialog-container #rename')!;
      expect(input.value).toBe('Pour Over (V60)');
      await TestBed.inject(ApplicationRef).whenStable();
      expect(document.activeElement).toBe(input);
      http.expectNone(PUT_POUR_OVER);
    }

    it('Esc on the dialog host goes back to the rename row, keeps the dialog open and sends no PUT', async () => {
      const { closed } = await openPourOverStep();

      pressEscape(dialogHost());
      await settle();

      await expectBackToRow(closed);
    });

    it('Esc on the step title goes back to the rename row, keeps the dialog open and sends no PUT', async () => {
      const { closed } = await openPourOverStep();

      pressEscape(stepRoot()!.querySelector<HTMLElement>('h2'));
      await settle();

      await expectBackToRow(closed);
    });

    it('while "Renaming…" is shown, Esc on the dialog host and on the title does nothing', async () => {
      const { closed } = await openPourOverStep();
      buttonNamed('Rename for all 14 brews')!.click();
      await settle();

      pressEscape(dialogHost());
      pressEscape(stepRoot()!.querySelector<HTMLElement>('h2'));
      await settle();

      expect(dialogContainer()!.textContent).toContain('Renaming…');
      expect(closed).not.toHaveBeenCalled();
      http.expectOne(PUT_POUR_OVER).flush({
        id: 2,
        name: 'Pour Over (V60)',
        iconKey: 'pour-over',
        predefined: true,
        protected: false,
        position: 2,
        brewCount: 14,
      });
      await settle();
      expect(rows().some((row) => row.textContent?.includes('Pour Over (V60)'))).toBe(true);
    });

    it('Esc on the dialog host in the list view closes the dialog', async () => {
      const { closed } = await openLoaded();

      pressEscape(dialogHost());

      await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    });
  });

  describe('delete step Esc (R35, R56)', () => {
    const DELETE_MOKA_OPEN = { method: 'POST', url: '/api/methods/5/delete' };
    const GET_BREWS_MOKA_OPEN = { method: 'GET', url: '/api/methods/5/brews' };
    const MOKA_WITH_BREWS = SEEDED.map((method) =>
      method.id === 5 ? { ...method, brewCount: 3 } : method,
    );

    function stepRoot(): HTMLElement | null {
      return document.querySelector<HTMLElement>('mat-dialog-container app-delete-step');
    }

    // opens Moka Pot's delete step: its trash clicked, its 3 brews loaded
    async function openMokaStep(): Promise<{ closed: ReturnType<typeof vi.fn> }> {
      const opened = await openLoaded(MOKA_WITH_BREWS);
      document
        .querySelector<HTMLButtonElement>(
          'mat-dialog-container button[aria-label="Delete Moka Pot"]',
        )!
        .click();
      await settle();
      http.expectOne(GET_BREWS_MOKA_OPEN).flush(
        Array.from({ length: 3 }, (_, index) => ({
          id: index + 1,
          name: `Brew ${index + 1}`,
          beanName: 'AA Kiambu',
          origin: 'Kenya',
          brewDate: '2026-10-01',
        })),
      );
      await settle();
      return opened;
    }

    it('Esc on the dialog host goes back to the list, keeps the dialog open and sends no delete', async () => {
      const { closed } = await openMokaStep();

      pressEscape(dialogHost());
      await settle();

      expect(stepRoot()).toBeNull();
      expect(closed).not.toHaveBeenCalled();
      expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(1);
      await TestBed.inject(ApplicationRef).whenStable();
      expect(document.activeElement).toBe(
        document.querySelector('mat-dialog-container button[aria-label="Delete Moka Pot"]'),
      );
      http.expectNone(DELETE_MOKA_OPEN);
    });

    it('Esc on the step title goes back to the list, keeps the dialog open and sends no delete', async () => {
      const { closed } = await openMokaStep();

      pressEscape(stepRoot()!.querySelector<HTMLElement>('h2'));
      await settle();

      expect(stepRoot()).toBeNull();
      expect(closed).not.toHaveBeenCalled();
      expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(1);
      await TestBed.inject(ApplicationRef).whenStable();
      expect(document.activeElement).toBe(
        document.querySelector('mat-dialog-container button[aria-label="Delete Moka Pot"]'),
      );
      http.expectNone(DELETE_MOKA_OPEN);
    });

    it('while "Deleting…" is shown, Esc on the dialog host and on the title does nothing', async () => {
      const { closed } = await openMokaStep();
      buttonNamed('Delete method')!.click();
      await settle();

      pressEscape(dialogHost());
      pressEscape(stepRoot()!.querySelector<HTMLElement>('h2'));
      await settle();

      expect(stepRoot()!.textContent).toContain('Deleting…');
      expect(closed).not.toHaveBeenCalled();
      const posts = http.match(DELETE_MOKA_OPEN);
      expect(posts).toHaveLength(1);
      posts[0].flush({ reassignedBrewCount: 3 });
      await settle();
    });
  });

  describe('delete in flight (R56)', () => {
    const KALITA_DIALOG = {
      id: 10,
      name: 'Kalita Wave',
      iconKey: 'cup',
      predefined: false,
      protected: false,
      position: null,
      brewCount: 0,
    };
    const DELETE_KALITA = { method: 'POST', url: '/api/methods/10/delete' };

    it('while the delete is in flight, Keep, Esc and a backdrop click leave the panel and the dialog open, and Done closes after the 200', async () => {
      const { closed } = openHosted();
      await settle();
      http.expectOne({ method: 'GET', url: '/api/methods' }).flush([...SEEDED, KALITA_DIALOG]);
      await settle();
      document
        .querySelector<HTMLButtonElement>(
          'mat-dialog-container button[aria-label="Delete Kalita Wave"]',
        )!
        .click();
      await settle();
      buttonNamed('Delete method')!.click();
      await settle();

      buttonNamed('Keep')!.click();
      await settle();
      pressEscape(dialogHost());
      document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
      await settle();

      expect(closed).not.toHaveBeenCalled();
      expect(dialogContainer()!.textContent).toContain('No brews use it.');
      const requests = http.match(DELETE_KALITA);
      expect(requests).toHaveLength(1);
      requests[0].flush({ reassignedBrewCount: 0 });
      await settle();
      http.expectOne({ method: 'GET', url: '/api/methods' }).flush(SEEDED);
      await settle();
      expect(dialogContainer()!.textContent).not.toContain('Kalita Wave');

      buttonNamed('Done')!.click();
      await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    });
  });
});

const WITH_MOKA_BREWS: BrewMethod[] = [
  builtIn(1, 'Espresso', 'espresso', 1, 1),
  builtIn(2, 'Pour Over', 'pour-over', 2, 14),
  builtIn(3, 'French Press', 'french-press', 3, 0),
  builtIn(4, 'AeroPress', 'aeropress', 4, 0),
  builtIn(5, 'Moka Pot', 'moka-pot', 5, 3),
  {
    id: 7,
    name: 'Other',
    iconKey: 'cup',
    predefined: true,
    protected: true,
    position: 99,
    brewCount: 0,
  },
];

const MOKA_BREWS: MethodBrew[] = [
  { id: 31, name: 'Sunday Moka', beanName: 'Santos', origin: 'Brazil', brewDate: '2026-11-01' },
  {
    id: 30,
    name: 'Kenyan Morning',
    beanName: 'AA Kiambu',
    origin: 'Kenya',
    brewDate: '2026-10-28',
  },
  { id: 29, name: 'Old Morning', beanName: 'Huila', origin: 'Colombia', brewDate: '2026-09-02' },
];

// the list after Moka Pot's 3 brews moved: Other +2, AeroPress +1
const AFTER_MOKA_DELETE: BrewMethod[] = [
  builtIn(1, 'Espresso', 'espresso', 1, 1),
  builtIn(2, 'Pour Over', 'pour-over', 2, 14),
  builtIn(3, 'French Press', 'french-press', 3, 0),
  builtIn(4, 'AeroPress', 'aeropress', 4, 1),
  {
    id: 7,
    name: 'Other',
    iconKey: 'cup',
    predefined: true,
    protected: true,
    position: 99,
    brewCount: 2,
  },
];

const MOKA_DELETE_BODY = {
  reassignments: [
    { brewId: 31, methodId: 7 },
    { brewId: 30, methodId: 7 },
    { brewId: 29, methodId: 4 },
  ],
};

describe('delete a method with brews: the brews load and the delete step (R35, R60, R48, R56, B14, B23, B26, B30)', () => {
  const GET_BREWS_MOKA = { method: 'GET', url: '/api/methods/5/brews' };
  const DELETE_MOKA = { method: 'POST', url: '/api/methods/5/delete' };
  const GET_BREWS_ESPRESSO = { method: 'GET', url: '/api/methods/1/brews' };
  const GET_BREWS_POUR_OVER = { method: 'GET', url: '/api/methods/2/brews' };
  const PUT_POUR_OVER = { method: 'PUT', url: '/api/methods/2' };
  const DELETE_KALITA = { method: 'POST', url: '/api/methods/10/delete' };
  const GET_METHODS = { method: 'GET', url: '/api/methods' };
  const KALITA: BrewMethod = {
    id: 10,
    name: 'Kalita Wave',
    iconKey: 'cup',
    predefined: false,
    protected: false,
    position: null,
    brewCount: 0,
  };
  const LOAD_FAILED = 'Couldn’t load the brews of “Moka Pot”. Try again.';
  const LEDE_TWO =
    '2 brews use this method. Choose where each one goes; any you leave on “Other” move there. Deleting the method can’t be undone.';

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
        { provide: OVERLAY_HANDLE, useValue: { close: vi.fn() } },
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

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function loadedWith(methods: BrewMethod[]): Promise<void> {
    fixture.detectChanges();
    http.expectOne('/api/methods').flush(methods);
    await settle();
  }

  function rowNames(): string[] {
    return Array.from(el().querySelectorAll('li.m-row strong')).map((s) =>
      (s.textContent ?? '').trim(),
    );
  }

  function countOf(name: string): string {
    const row = Array.from(el().querySelectorAll<HTMLElement>('li.m-row')).find(
      (li) => li.querySelector('strong')?.textContent.trim() === name,
    );
    return row!.querySelector('.name span')!.textContent.trim();
  }

  function trash(name: string): HTMLButtonElement | null {
    return el().querySelector<HTMLButtonElement>(`button[aria-label="Delete ${name}"]`);
  }

  function trashes(): HTMLButtonElement[] {
    return Array.from(el().querySelectorAll<HTMLButtonElement>('button[aria-label^="Delete "]'));
  }

  function pencils(): HTMLButtonElement[] {
    return Array.from(el().querySelectorAll<HTMLButtonElement>('button[data-rename-id]'));
  }

  function buttonNamed(label: string): HTMLButtonElement | undefined {
    return Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent.trim() === label,
    );
  }

  function closeX(): HTMLButtonElement {
    return el().querySelector<HTMLButtonElement>('.dialog-head button[aria-label="Close"]')!;
  }

  function addButtonEl(): HTMLButtonElement {
    return el().querySelector<HTMLButtonElement>('[data-field="add"] button')!;
  }

  function stepRoot(): HTMLElement | null {
    return el().querySelector<HTMLElement>('app-delete-step');
  }

  function stepButton(label: string): HTMLButtonElement {
    const button = Array.from(stepRoot()?.querySelectorAll<HTMLButtonElement>('button') ?? []).find(
      (b) => b.textContent.trim() === label,
    );
    if (!button) {
      throw new Error(`no "${label}" button in the delete step`);
    }
    return button;
  }

  function stepBack(): HTMLButtonElement {
    return stepRoot()!.querySelector<HTMLButtonElement>('button[aria-label="Back to methods"]')!;
  }

  function stepClose(): HTMLButtonElement {
    return stepRoot()!.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!;
  }

  function stepRows(): string[] {
    return Array.from(stepRoot()!.querySelectorAll('.rb-list > .rb-row .rb-info strong')).map((s) =>
      (s.textContent ?? '').trim(),
    );
  }

  function stepTitle(): string {
    return stepRoot()!.querySelector('h2')!.textContent.trim();
  }

  function stepLede(): string {
    return (stepRoot()!.querySelector('.lede')!.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  function stepSummary(): string {
    return (stepRoot()!.querySelector('.summary')!.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  async function selectOldMorningAeroPress(): Promise<void> {
    const select = await loader.getHarness(
      MatSelectHarness.with({ selector: '[aria-label="Move “Old Morning” to"]' }),
    );
    await select.clickOptions({ text: 'AeroPress' });
  }

  async function oldMorningSelectDisabled(): Promise<boolean> {
    const select = await loader.getHarness(
      MatSelectHarness.with({ selector: '[aria-label="Move “Old Morning” to"]' }),
    );
    return select.isDisabled();
  }

  // Moka Pot's trash clicked, its brews GET not flushed yet
  async function openMokaBrews(): Promise<void> {
    await loadedWith(WITH_MOKA_BREWS);
    trash('Moka Pot')!.click();
    await settle();
  }

  // Moka Pot's trash clicked and its brews answered: the delete step is open
  async function openMokaStep(): Promise<void> {
    await openMokaBrews();
    http.expectOne(GET_BREWS_MOKA).flush(MOKA_BREWS);
    await settle();
  }

  it('Esc on the host in the delete step goes back to the list with focus on the trash, and closes nothing (R35, R56)', async () => {
    const close = (TestBed.inject(OVERLAY_HANDLE) as unknown as { close: Mock }).close;
    await openMokaStep();

    el().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    await settle();

    expect(stepRoot()).toBeNull();
    expect(document.activeElement).toBe(trash('Moka Pot'));
    expect(close).not.toHaveBeenCalled();
  });

  it('the trash of a method with brews sends GET /api/methods/5/brews and, once it answers, opens the step view with its brews (R60, R35)', async () => {
    await openMokaBrews();

    http.expectOne(GET_BREWS_MOKA).flush(MOKA_BREWS);
    await settle();

    expect(stepTitle()).toBe('Delete “Moka Pot”?');
    expect(stepRows()).toEqual(['Sunday Moka', 'Kenyan Morning', 'Old Morning']);
  });

  it('Delete method sends one POST with every target, then reloads the list and toasts the reassigned count (R35)', async () => {
    await openMokaStep();
    await selectOldMorningAeroPress();
    await settle();

    stepButton('Delete method').click();
    await settle();
    const post = http.expectOne(DELETE_MOKA);
    expect(post.request.body).toEqual(MOKA_DELETE_BODY);
    post.flush({ reassignedBrewCount: 3 });
    await settle();
    http.expectOne(GET_METHODS).flush(AFTER_MOKA_DELETE);
    await settle();

    expect(rowNames()).not.toContain('Moka Pot');
    expect(countOf('Other')).toBe('2 brews');
    expect(countOf('AeroPress')).toBe('1 brew');
    expect(toaster.show).toHaveBeenCalledWith('“Moka Pot” deleted · 3 brews reassigned');
    expect(http.match((req) => req.url.startsWith('/api/brews')).length).toBeGreaterThan(0);
  });

  it('a single reassigned brew reads "1 brew reassigned" in the toast (R35, B23)', async () => {
    await loadedWith(WITH_MOKA_BREWS);
    trash('Moka Pot')!.click();
    await settle();
    http.expectOne(GET_BREWS_MOKA).flush([MOKA_BREWS[0]]);
    await settle();

    stepButton('Delete method').click();
    await settle();
    const post = http.expectOne(DELETE_MOKA);
    expect(post.request.body).toEqual({ reassignments: [{ brewId: 31, methodId: 7 }] });
    post.flush({ reassignedBrewCount: 1 });
    await settle();
    http.expectOne(GET_METHODS).flush(AFTER_MOKA_DELETE);
    await settle();

    expect(toaster.show).toHaveBeenCalledWith('“Moka Pot” deleted · 1 brew reassigned');
  });

  it.each([
    ['Keep method', (): void => stepButton('Keep method').click()],
    ['back', (): void => stepBack().click()],
    [
      'Esc',
      (): void => {
        stepRoot()!.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
        );
      },
    ],
  ])(
    '%s leaves the step without sending a delete and the list shows Moka Pot unchanged (R35)',
    async (_, leave) => {
      await openMokaStep();

      leave();
      await settle();

      expect(stepRoot()).toBeNull();
      expect(rowNames()).toContain('Moka Pot');
      expect(countOf('Moka Pot')).toBe('3 brews');
      http.expectNone((req) => req.method === 'POST');
    },
  );

  it('a 503 on the delete shows the banner, keeps the AeroPress choice with the selects enabled, and Delete method sends the same body again (R35, R48)', async () => {
    await openMokaStep();
    await selectOldMorningAeroPress();
    await settle();
    stepButton('Delete method').click();
    await settle();
    http.expectOne(DELETE_MOKA).flush(null, { status: 503, statusText: 'Service Unavailable' });
    await settle();

    expect(stepRoot()!.querySelector('.banner-error strong')!.textContent.trim()).toBe(
      'Couldn’t delete the method',
    );
    expect(stepRoot()!.querySelector('.banner-error')!.textContent).toContain(
      'Nothing was changed. Try again.',
    );
    expect(stepSummary()).toBe('2 to Other · 1 to AeroPress');
    expect(await oldMorningSelectDisabled()).toBe(false);
    expect(stepButton('Delete method').hasAttribute('aria-busy')).toBe(false);

    stepButton('Delete method').click();
    await settle();
    expect(http.expectOne(DELETE_MOKA).request.body).toEqual(MOKA_DELETE_BODY);
  });

  it('while the delete is in flight, Deleting… is busy, the selects are disabled, and a second click sends no second POST (R48, R49)', async () => {
    await openMokaStep();
    stepButton('Delete method').click();
    await settle();

    const busy = stepButton('Deleting…');
    expect(busy.getAttribute('aria-busy')).toBe('true');
    expect(await oldMorningSelectDisabled()).toBe(true);
    busy.click();
    await settle();

    http.expectOne(DELETE_MOKA);
  });

  it('when the POST answers 503 the step is no longer blocked: Keep method, back and × are enabled, and Keep method returns to the list unchanged (R56)', async () => {
    await openMokaStep();
    stepButton('Delete method').click();
    await settle();
    http.expectOne(DELETE_MOKA).flush(null, { status: 503, statusText: 'Service Unavailable' });
    await settle();

    for (const button of [stepButton('Keep method'), stepBack(), stepClose()]) {
      expect(button.getAttribute('aria-disabled')).not.toBe('true');
    }
    stepButton('Keep method').click();
    await settle();

    expect(stepRoot()).toBeNull();
    expect(rowNames()).toContain('Moka Pot');
  });

  it('while the brews load, Moka Pot’s trash is busy and every other pencil, trash and "+ Add" is blocked, but Done and × are not (R60, R48)', async () => {
    await openMokaBrews();

    expect(stepRoot()).toBeNull();
    const mokaTrash = trash('Moka Pot')!;
    expect(mokaTrash.getAttribute('aria-busy')).toBe('true');
    expect(mokaTrash.getAttribute('aria-disabled')).toBe('true');
    for (const button of [...pencils(), ...trashes().filter((b) => b !== mokaTrash)]) {
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(button.getAttribute('tabindex')).toBe('-1');
    }
    expect(addButtonEl().getAttribute('aria-disabled')).toBe('true');
    expect(addButtonEl().getAttribute('tabindex')).toBe('-1');
    expect(buttonNamed('Done')!.getAttribute('aria-disabled')).not.toBe('true');
    expect(closeX().getAttribute('aria-disabled')).not.toBe('true');
  });

  it('a load that answers 2 brews opens the step view with 2 rows, its lede and the summary "2 to Other" (R60)', async () => {
    await openMokaBrews();

    http.expectOne(GET_BREWS_MOKA).flush(MOKA_BREWS.slice(0, 2));
    await settle();

    expect(stepRows()).toEqual(['Sunday Moka', 'Kenyan Morning']);
    expect(stepLede()).toBe(LEDE_TWO);
    expect(stepSummary()).toBe('2 to Other');
  });

  it('a load that answers no brews opens no step view but the inline panel, whose Delete method sends an empty reassignment list (R60, R34)', async () => {
    await openMokaBrews();

    http.expectOne(GET_BREWS_MOKA).flush([]);
    await settle();

    expect(stepRoot()).toBeNull();
    expect(el().textContent).toContain('Delete “Moka Pot”? No brews use it. This can’t be undone.');
    buttonNamed('Delete method')!.click();
    await settle();
    expect(http.expectOne(DELETE_MOKA).request.body).toEqual({ reassignments: [] });
  });

  it('in the load, a second click on Moka Pot’s trash sends no second GET, and Espresso’s trash and pencil send and open nothing (R60, R48)', async () => {
    await openMokaBrews();
    trash('Moka Pot')!.click();
    await settle();
    http.expectOne(GET_BREWS_MOKA);

    trash('Espresso')!.click();
    el().querySelector<HTMLButtonElement>('button[aria-label="Rename Espresso"]')!.click();
    await settle();

    http.expectNone(GET_BREWS_ESPRESSO);
    expect(el().querySelector('#rename')).toBeNull();
    expect(el().textContent).not.toContain('No brews use it.');
  });

  it.each([
    [
      'a 503',
      (request: TestRequest) =>
        request.flush(null, { status: 503, statusText: 'Service Unavailable' }),
    ],
    ['a network error', (request: TestRequest) => request.error(new ProgressEvent('error'))],
  ])(
    'when the brews GET fails with %s, no step view opens, nothing is deleted, the toast shows and the trash is enabled and focused (R60)',
    async (_, fail) => {
      await openMokaBrews();

      fail(http.expectOne(GET_BREWS_MOKA));
      await settle();

      expect(stepRoot()).toBeNull();
      http.expectNone((req) => req.method === 'POST');
      expect(toaster.show).toHaveBeenCalledWith(LOAD_FAILED, 'alert');
      const mokaTrash = trash('Moka Pot')!;
      expect(mokaTrash.hasAttribute('aria-busy')).toBe(false);
      expect(mokaTrash.getAttribute('aria-disabled')).not.toBe('true');
      await fixture.whenStable();
      expect(document.activeElement).toBe(mokaTrash);

      mokaTrash.click();
      await settle();
      http.expectOne(GET_BREWS_MOKA);
    },
  );

  it('a Moka Pot trash click while Pour Over is renamed ends the rename with its typed text dropped, and sends no Pour Over request (R64, R60)', async () => {
    await loadedWith(WITH_MOKA_BREWS);
    pencils()
      .find((b) => b.getAttribute('aria-label') === 'Rename Pour Over')!
      .click();
    await settle();
    const input = el().querySelector<HTMLInputElement>('#rename')!;
    input.value = 'Pour Over (V60)';
    input.dispatchEvent(new Event('input'));
    await settle();

    trash('Moka Pot')!.click();
    await settle();

    expect(el().querySelector('#rename')).toBeNull();
    expect(rowNames()).toContain('Pour Over');
    http.expectNone(PUT_POUR_OVER);
    http.expectNone(GET_BREWS_POUR_OVER);
    http.expectOne(GET_BREWS_MOKA).flush(MOKA_BREWS);
    await settle();
    stepButton('Keep method').click();
    await settle();

    expect(el().querySelector('#rename')).toBeNull();
  });

  it('with Kalita Wave’s panel open, Moka Pot’s trash starts its load and blocks Kalita’s Delete method, whose click sends nothing, while Keep still closes the panel (R59, B30)', async () => {
    await loadedWith([...WITH_MOKA_BREWS, KALITA]);
    trash('Kalita Wave')!.click();
    await settle();
    trash('Moka Pot')!.click();
    await settle();

    http.expectOne(GET_BREWS_MOKA);
    const kalitaDelete = buttonNamed('Delete method')!;
    expect(kalitaDelete.getAttribute('aria-disabled')).toBe('true');
    expect(kalitaDelete.getAttribute('tabindex')).toBe('-1');
    expect(kalitaDelete.hasAttribute('aria-busy')).toBe(false);
    kalitaDelete.click();
    await settle();
    http.expectNone(DELETE_KALITA);

    const keep = buttonNamed('Keep')!;
    expect(keep.getAttribute('aria-disabled')).not.toBe('true');
    keep.click();
    await settle();
    expect(el().textContent).not.toContain('No brews use it.');
  });

  describe('focus after the delete step (R35, R47)', () => {
    function title(): HTMLElement | null {
      return el().querySelector<HTMLElement>('.dialog-head h2');
    }

    function pressEscapeOnStep(): void {
      stepRoot()!
        .querySelector<HTMLElement>('h2')!
        .dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
        );
    }

    it('after Keep method, focus is on the trash "Delete Moka Pot" (R35)', async () => {
      await openMokaStep();

      stepButton('Keep method').click();
      await settle();

      expect(stepRoot()).toBeNull();
      expect(document.activeElement).toBe(trash('Moka Pot'));
    });

    it('after back, focus is on the trash "Delete Moka Pot" (R35)', async () => {
      await openMokaStep();

      stepBack().click();
      await settle();

      expect(stepRoot()).toBeNull();
      expect(document.activeElement).toBe(trash('Moka Pot'));
    });

    it('after Esc in the step, focus is on the trash "Delete Moka Pot" (R35)', async () => {
      await openMokaStep();

      pressEscapeOnStep();
      await settle();

      expect(stepRoot()).toBeNull();
      expect(document.activeElement).toBe(trash('Moka Pot'));
    });

    it('after Keep method with the failure banner shown, focus is on the trash "Delete Moka Pot" (R35)', async () => {
      await openMokaStep();
      stepButton('Delete method').click();
      await settle();
      http.expectOne(DELETE_MOKA).flush(null, { status: 503, statusText: 'Service Unavailable' });
      await settle();
      expect(stepRoot()!.querySelector('.banner-error')).not.toBeNull();

      stepButton('Keep method').click();
      await settle();

      expect(stepRoot()).toBeNull();
      expect(document.activeElement).toBe(trash('Moka Pot'));
    });

    it('after a delete, the dialog title takes focus once GET /api/methods has answered (R35)', async () => {
      await openMokaStep();
      stepButton('Delete method').click();
      await settle();
      http.expectOne(DELETE_MOKA).flush({ reassignedBrewCount: 3 });
      await settle();

      expect(document.activeElement).not.toBe(title());

      http.expectOne(GET_METHODS).flush(AFTER_MOKA_DELETE);
      await settle();

      expect(rowNames()).not.toContain('Moka Pot');
      expect(title()!.getAttribute('tabindex')).toBe('-1');
      expect(document.activeElement).toBe(title());
    });

    it('with "Deleting…" focused, a blocked Keep method and back move no focus (R56)', async () => {
      await openMokaStep();
      stepButton('Delete method').click();
      await settle();
      const deleting = stepButton('Deleting…');
      deleting.focus();

      stepButton('Keep method').click();
      stepBack().click();
      await settle();

      expect(stepRoot()).not.toBeNull();
      expect(document.activeElement).toBe(deleting);
      expect(document.activeElement).not.toBe(trash('Moka Pot'));
      http.expectOne(DELETE_MOKA).flush(null, { status: 503, statusText: 'Service Unavailable' });
      await settle();
    });

    it('after a failed delete, focus is not on the dialog title and no list is loaded (R35)', async () => {
      await openMokaStep();
      stepButton('Delete method').click();
      await settle();
      http.expectOne(DELETE_MOKA).flush(null, { status: 503, statusText: 'Service Unavailable' });
      await settle();

      expect(document.activeElement).not.toBe(title());
      http.expectNone(GET_METHODS);
    });
  });
});

describe('delete a method with brews opened with MatDialog (R60, R35, R56, B26)', () => {
  let http: HttpTestingController;
  const GET_METHODS = { method: 'GET', url: '/api/methods' };
  const GET_BREWS_MOKA = { method: 'GET', url: '/api/methods/5/brews' };
  const DELETE_MOKA = { method: 'POST', url: '/api/methods/5/delete' };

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

  async function settle(): Promise<void> {
    TestBed.tick();
    await TestBed.inject(ApplicationRef).whenStable();
  }

  function dialogContainer(): HTMLElement | null {
    return document.querySelector<HTMLElement>('mat-dialog-container');
  }

  function dialogButton(label: string): HTMLButtonElement {
    const button = Array.from(
      dialogContainer()!.querySelectorAll<HTMLButtonElement>('button'),
    ).find((b) => b.textContent.trim() === label);
    if (!button) {
      throw new Error(`no "${label}" button in the dialog`);
    }
    return button;
  }

  function pressEscape(target: HTMLElement | null): void {
    if (target === null) {
      throw new Error('no dialog is open');
    }
    // CDK's dialog reads keyCode, which the KeyboardEvent constructor doesn't set from key
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    Object.defineProperty(event, 'keyCode', { value: 27 });
    target.dispatchEvent(event);
  }

  // opens the dialog, then Moka Pot's trash: its brews GET is not flushed
  async function openMokaLoading(): Promise<{
    closed: ReturnType<typeof vi.fn>;
    request: TestRequest;
  }> {
    const { closed } = openHosted();
    await settle();
    http.expectOne(GET_METHODS).flush(WITH_MOKA_BREWS);
    await settle();

    document
      .querySelector<HTMLButtonElement>(
        'mat-dialog-container button[aria-label="Delete Moka Pot"]',
      )!
      .click();
    await settle();

    return { closed, request: http.expectOne(GET_BREWS_MOKA) };
  }

  it.each([
    [
      'Done',
      () =>
        document
          .querySelector<HTMLButtonElement>('mat-dialog-container .dialog-foot button')!
          .click(),
    ],
    [
      '×',
      () =>
        document
          .querySelector<HTMLButtonElement>(
            'mat-dialog-container .dialog-head button[aria-label="Close"]',
          )!
          .click(),
    ],
    ['Esc', () => pressEscape(dialogHost())],
  ])(
    '%s during the Moka Pot brews load closes the dialog, cancels the GET and sends no delete (R60, R56)',
    async (_, close) => {
      const { closed, request } = await openMokaLoading();

      close();

      await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
      expect(request.cancelled).toBe(true);
      http.expectNone(DELETE_MOKA);
    },
  );

  it('while the delete is in flight, Keep method, back and × are blocked, Esc and a backdrop click leave the step open, and Done closes after the 200 (R56, B26)', async () => {
    const { closed, request } = await openMokaLoading();
    request.flush(MOKA_BREWS);
    await settle();
    dialogButton('Delete method').click();
    await settle();
    const post = http.expectOne(DELETE_MOKA);

    const step = dialogContainer()!.querySelector<HTMLElement>('app-delete-step')!;
    for (const button of [
      dialogButton('Keep method'),
      step.querySelector<HTMLButtonElement>('button[aria-label="Back to methods"]')!,
      step.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!,
    ]) {
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(button.getAttribute('tabindex')).toBe('-1');
    }
    pressEscape(dialogHost());
    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
    await settle();

    expect(closed).not.toHaveBeenCalled();
    expect(dialogContainer()!.textContent).toContain('Deleting…');

    post.flush({ reassignedBrewCount: 3 });
    await settle();
    http.expectOne(GET_METHODS).flush(AFTER_MOKA_DELETE);
    await settle();
    expect(dialogContainer()!.textContent).not.toContain('Moka Pot');

    dialogButton('Done').click();
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
  });
});

describe('method gone in the dialog (R38, R48, R49, R56)', () => {
  const PUT_CHEMEX = { method: 'PUT', url: '/api/methods/8' };
  const GET_METHODS = { method: 'GET', url: '/api/methods' };
  const GET_BREWS_JOURNAL = (r: { method: string; url: string }) =>
    r.method === 'GET' && r.url === '/api/brews';
  const GET_BREWS_MOKA = { method: 'GET', url: '/api/methods/5/brews' };
  const DELETE_MOKA = { method: 'POST', url: '/api/methods/5/delete' };
  const GET_BREWS_POUR_OVER = { method: 'GET', url: '/api/methods/2/brews' };
  const PUT_POUR_OVER = { method: 'PUT', url: '/api/methods/2' };
  const DELETE_KALITA = { method: 'POST', url: '/api/methods/10/delete' };
  const KALITA: BrewMethod = {
    id: 10,
    name: 'Kalita Wave',
    iconKey: 'cup',
    predefined: false,
    protected: false,
    position: null,
    brewCount: 0,
  };
  const MOKA_WITH_BREWS: BrewMethod[] = SEEDED.map((m) =>
    m.id === 5 ? { ...m, brewCount: 3 } : m,
  );
  const GONE_BODY = { code: 'METHOD_NOT_FOUND' };
  const GONE_STATUS = { status: 404, statusText: 'Not Found' };
  const GONE_TOAST = 'That method no longer exists. The list has been refreshed.';
  const SAVE_FAILED = 'Couldn’t save the method. Try again.';
  const DELETE_FAILED = 'Couldn’t delete the method. Try again.';
  const LOAD_FAILED = 'Couldn’t load the brews of “Moka Pot”. Try again.';
  const PANEL_KALITA = 'Delete “Kalita Wave”? No brews use it.';

  let fixture: ComponentFixture<MethodsDialog>;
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
        { provide: OVERLAY_HANDLE, useValue: { close: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    toaster = TestBed.inject(Toaster) as unknown as { show: Mock };
    fixture = TestBed.createComponent(MethodsDialog);
  });

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function loadedWith(methods: BrewMethod[]): Promise<void> {
    fixture.detectChanges();
    http.expectOne('/api/methods').flush(methods);
    await settle();
  }

  function without(id: number): BrewMethod[] {
    return SEEDED.filter((m) => m.id !== id);
  }

  function pencil(name: string): HTMLButtonElement | null {
    return el().querySelector<HTMLButtonElement>(`button[aria-label="Rename ${name}"]`);
  }

  function trash(name: string): HTMLButtonElement | null {
    return el().querySelector<HTMLButtonElement>(`button[aria-label="Delete ${name}"]`);
  }

  function pencils(): HTMLButtonElement[] {
    return Array.from(el().querySelectorAll<HTMLButtonElement>('button[data-rename-id]'));
  }

  function trashes(): HTMLButtonElement[] {
    return Array.from(el().querySelectorAll<HTMLButtonElement>('button[aria-label^="Delete "]'));
  }

  function addButtonEl(): HTMLButtonElement {
    return el().querySelector<HTMLButtonElement>('[data-field="add"] button')!;
  }

  function renameRow(): HTMLElement | null {
    return el().querySelector<HTMLElement>('li.m-row.editing');
  }

  function renameInput(): HTMLInputElement | null {
    return el().querySelector<HTMLInputElement>('#rename');
  }

  function typeRename(name: string): void {
    const input = renameInput()!;
    input.value = name;
    input.dispatchEvent(new Event('input'));
  }

  function pressEnter(target: HTMLElement): void {
    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  }

  function rowNames(): string[] {
    return Array.from(el().querySelectorAll('li.m-row strong')).map((s) =>
      (s.textContent ?? '').trim(),
    );
  }

  function titleEl(): HTMLElement | undefined {
    return Array.from(el().querySelectorAll<HTMLElement>('h2')).find(
      (h) => h.textContent.trim() === 'Brew methods',
    );
  }

  function stepRoot(tag: 'app-rename-step' | 'app-delete-step'): HTMLElement | null {
    return el().querySelector<HTMLElement>(tag);
  }

  function stepButton(
    tag: 'app-rename-step' | 'app-delete-step',
    label: string,
  ): HTMLButtonElement {
    const button = Array.from(
      stepRoot(tag)?.querySelectorAll<HTMLButtonElement>('button') ?? [],
    ).find((b) => b.textContent.trim() === label);
    if (!button) {
      throw new Error(`no "${label}" button in ${tag}`);
    }
    return button;
  }

  function brews(count: number): MethodBrew[] {
    return Array.from({ length: count }, (_, i) => ({
      id: i + 1,
      name: `Brew ${i + 1}`,
      beanName: 'AA Kiambu',
      origin: 'Kenya',
      brewDate: '2026-10-01',
    }));
  }

  // R38, R49: the list reload answers without the gone method; then focus, then the rows
  // are not blocked and the Espresso pencil opens its rename input (its click comes last)
  async function expectListBackWithout(name: string, methods: BrewMethod[]): Promise<void> {
    http.expectOne(GET_METHODS).flush(methods);
    await settle();
    expect(rowNames()).not.toContain(name);
    expect(document.activeElement).toBe(titleEl());
    expect(titleEl()!.getAttribute('tabindex')).toBe('-1');
    for (const button of [addButtonEl(), ...pencils(), ...trashes()]) {
      expect(button.getAttribute('aria-disabled')).not.toBe('true');
      expect(button.getAttribute('tabindex')).toBe('0');
    }
    pencil('Espresso')!.click();
    await settle();
    expect(renameInput()).not.toBeNull();
    expect(renameInput()!.value).toBe('Espresso');
  }

  it('a rename answered 404 METHOD_NOT_FOUND closes the input, reloads the list without the method, toasts it and reloads the journal (R38)', async () => {
    await loadedWith([...SEEDED, { ...CUSTOM_CHEMEX }]);
    pencil('Chemex')!.click();
    await settle();
    typeRename('Chemex Classic');
    pressEnter(renameInput()!);
    await settle();

    http.expectOne(PUT_CHEMEX).flush(GONE_BODY, GONE_STATUS);
    await settle();

    expect(renameRow()).toBeNull();
    expect(toaster.show).toHaveBeenCalledWith(GONE_TOAST, 'refresh');
    http.expectOne(GET_BREWS_JOURNAL);
    // R38: the list is not back yet, so the title has no focus (test 9)
    expect(document.activeElement).not.toBe(titleEl());
    await expectListBackWithout('Chemex', without(8));
  });

  it('a delete step POST answered 404 METHOD_NOT_FOUND closes the step, reloads the list without the method, toasts it and reloads the journal (R38)', async () => {
    await loadedWith(MOKA_WITH_BREWS);
    trash('Moka Pot')!.click();
    await settle();
    http.expectOne(GET_BREWS_MOKA).flush(brews(3));
    await settle();
    stepButton('app-delete-step', 'Delete method').click();
    await settle();

    http.expectOne(DELETE_MOKA).flush(GONE_BODY, GONE_STATUS);
    await settle();

    expect(stepRoot('app-delete-step')).toBeNull();
    expect(toaster.show).toHaveBeenCalledWith(GONE_TOAST, 'refresh');
    http.expectOne(GET_BREWS_JOURNAL);
    await expectListBackWithout('Moka Pot', without(5));
  });

  it('a trash click whose brews GET answers 404 opens no step view, shows no load toast, and reloads the list (R38, R60)', async () => {
    await loadedWith(MOKA_WITH_BREWS);
    trash('Moka Pot')!.click();
    await settle();

    http.expectOne(GET_BREWS_MOKA).flush(GONE_BODY, GONE_STATUS);
    await settle();

    expect(stepRoot('app-delete-step')).toBeNull();
    expect(toaster.show).not.toHaveBeenCalledWith(LOAD_FAILED, 'alert');
    expect(toaster.show).toHaveBeenCalledWith(GONE_TOAST, 'refresh');
    http.expectOne(GET_BREWS_JOURNAL);
    await expectListBackWithout('Moka Pot', without(5));
  });

  it('a rename whose brews GET answers 404 closes the input, opens no step view and sends no PUT (R38, R59)', async () => {
    await loadedWith(SEEDED);
    pencil('Pour Over')!.click();
    await settle();
    typeRename('Pour Over (V60)');
    pressEnter(renameInput()!);
    await settle();

    http.expectOne(GET_BREWS_POUR_OVER).flush(GONE_BODY, GONE_STATUS);
    await settle();

    expect(renameRow()).toBeNull();
    expect(stepRoot('app-rename-step')).toBeNull();
    http.expectNone(PUT_POUR_OVER);
    expect(el().textContent).not.toContain(SAVE_FAILED);
    expect(toaster.show).toHaveBeenCalledWith(GONE_TOAST, 'refresh');
    http.expectOne(GET_BREWS_JOURNAL);
    await expectListBackWithout('Pour Over', without(2));
  });

  it('a rename step PUT answered 404 METHOD_NOT_FOUND closes the step, reloads the list without the method and toasts it (R38)', async () => {
    await loadedWith(SEEDED);
    pencil('Pour Over')!.click();
    await settle();
    typeRename('Pour Over (V60)');
    pressEnter(renameInput()!);
    await settle();
    http.expectOne(GET_BREWS_POUR_OVER).flush(brews(14));
    await settle();
    expect(stepButton('app-rename-step', 'Rename for all 14 brews')).toBeTruthy();

    stepButton('app-rename-step', 'Rename for all 14 brews').click();
    await settle();
    http.expectOne(PUT_POUR_OVER).flush(GONE_BODY, GONE_STATUS);
    await settle();

    expect(stepRoot('app-rename-step')).toBeNull();
    expect(toaster.show).toHaveBeenCalledWith(GONE_TOAST, 'refresh');
    http.expectOne(GET_BREWS_JOURNAL);
    http.expectOne(GET_METHODS).flush(without(2));
    await settle();
    expect(rowNames()).not.toContain('Pour Over');
    expect(document.activeElement).toBe(titleEl());
  });

  it('an inline delete POST answered 404 METHOD_NOT_FOUND closes the panel, shows no delete error, and reloads the list (R38)', async () => {
    await loadedWith([...SEEDED, KALITA]);
    trash('Kalita Wave')!.click();
    await settle();
    expect(el().textContent).toContain(PANEL_KALITA);
    Array.from(el().querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => b.textContent.trim() === 'Delete method')!
      .click();
    await settle();

    http.expectOne(DELETE_KALITA).flush(GONE_BODY, GONE_STATUS);
    await settle();

    expect(el().textContent).not.toContain(PANEL_KALITA);
    expect(el().textContent).not.toContain(DELETE_FAILED);
    expect(toaster.show).toHaveBeenCalledWith(GONE_TOAST, 'refresh');
    http.expectOne(GET_BREWS_JOURNAL);
    await expectListBackWithout('Kalita Wave', without(10));
  });

  it('a row save answered 503 shows the save error, keeps the input and toasts nothing', async () => {
    await loadedWith([...SEEDED, { ...CUSTOM_CHEMEX }]);
    pencil('Chemex')!.click();
    await settle();
    typeRename('Chemex Classic');
    pressEnter(renameInput()!);
    await settle();

    http.expectOne(PUT_CHEMEX).flush(null, { status: 503, statusText: 'Service Unavailable' });
    await settle();

    expect(el().textContent).toContain(SAVE_FAILED);
    expect(renameInput()).not.toBeNull();
    expect(toaster.show).not.toHaveBeenCalled();
  });

  it('after a row save answered 503 the focus stays on the rename input, not on the title (R49)', async () => {
    await loadedWith([...SEEDED, { ...CUSTOM_CHEMEX }]);
    pencil('Chemex')!.click();
    await settle();
    typeRename('Chemex Classic');
    pressEnter(renameInput()!);
    await settle();

    http.expectOne(PUT_CHEMEX).flush(null, { status: 503, statusText: 'Service Unavailable' });
    await fixture.whenStable();

    expect(document.activeElement).toBe(renameInput());
    expect(document.activeElement).not.toBe(titleEl());
  });
});

describe('deletedIds: the methods deleted in the dialog (R40)', () => {
  const DELETE_KALITA = { method: 'POST', url: '/api/methods/10/delete' };
  const DELETE_MOKA = { method: 'POST', url: '/api/methods/5/delete' };
  const GET_BREWS_MOKA = { method: 'GET', url: '/api/methods/5/brews' };
  const KALITA: BrewMethod = {
    id: 10,
    name: 'Kalita Wave',
    iconKey: 'cup',
    predefined: false,
    protected: false,
    position: null,
    brewCount: 0,
  };
  const MOKA_WITH_BREWS: BrewMethod[] = SEEDED.map((m) =>
    m.id === 5 ? { ...m, brewCount: 3 } : m,
  );

  let fixture: ComponentFixture<MethodsDialog>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MethodsDialog],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Toaster, useValue: { show: vi.fn() } },
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
        { provide: OVERLAY_HANDLE, useValue: { close: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MethodsDialog);
  });

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function loadedWith(methods: BrewMethod[]): Promise<void> {
    fixture.detectChanges();
    http.expectOne('/api/methods').flush(methods);
    await settle();
  }

  function buttonNamed(label: string): HTMLButtonElement {
    const button = Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent.trim() === label,
    );
    if (!button) {
      throw new Error(`no "${label}" button`);
    }
    return button;
  }

  function trash(name: string): HTMLButtonElement {
    return el().querySelector<HTMLButtonElement>(`button[aria-label="Delete ${name}"]`)!;
  }

  function stepButton(label: string): HTMLButtonElement {
    const button = Array.from(
      el().querySelectorAll<HTMLButtonElement>('app-delete-step button'),
    ).find((b) => b.textContent.trim() === label);
    if (!button) {
      throw new Error(`no "${label}" button in the delete step`);
    }
    return button;
  }

  function brews(count: number): MethodBrew[] {
    return Array.from({ length: count }, (_, i) => ({
      id: i + 1,
      name: `Brew ${i + 1}`,
      beanName: 'AA Kiambu',
      origin: 'Kenya',
      brewDate: '2026-10-01',
    }));
  }

  // the signal is read through the instance: the member is what these tests add
  function deletedIds(): number[] {
    return (fixture.componentInstance as unknown as { deletedIds: () => number[] }).deletedIds();
  }

  // Kalita Wave (0 brews): its inline panel, "Delete method" clicked
  async function clickDeleteKalita(): Promise<void> {
    await loadedWith([...SEEDED, KALITA]);
    trash('Kalita Wave').click();
    await settle();
    buttonNamed('Delete method').click();
    await settle();
  }

  // Moka Pot (3 brews): its delete step, "Delete method" clicked
  async function clickDeleteMokaStep(): Promise<void> {
    await loadedWith(MOKA_WITH_BREWS);
    trash('Moka Pot').click();
    await settle();
    http.expectOne(GET_BREWS_MOKA).flush(brews(3));
    await settle();
    stepButton('Delete method').click();
    await settle();
  }

  it('a successful inline delete adds the method id to deletedIds (R40)', async () => {
    await clickDeleteKalita();

    http.expectOne(DELETE_KALITA).flush({ reassignedBrewCount: 0 });
    await settle();

    expect(deletedIds()).toEqual([10]);
  });

  it('a successful delete step adds the method id to deletedIds (R40)', async () => {
    await clickDeleteMokaStep();

    http.expectOne(DELETE_MOKA).flush({ reassignedBrewCount: 3 });
    await settle();

    expect(deletedIds()).toEqual([5]);
  });

  it('a 503 on the inline delete adds nothing to deletedIds (R40)', async () => {
    await clickDeleteKalita();

    http.expectOne(DELETE_KALITA).flush(null, { status: 503, statusText: 'Service Unavailable' });
    await settle();

    expect(deletedIds()).toEqual([]);
  });

  it('a 400 on the inline delete adds nothing to deletedIds (R40)', async () => {
    await clickDeleteKalita();

    http
      .expectOne(DELETE_KALITA)
      .flush({ code: 'INVALID' }, { status: 400, statusText: 'Bad Request' });
    await settle();

    expect(deletedIds()).toEqual([]);
  });

  it('a 404 METHOD_NOT_FOUND on the inline delete adds nothing to deletedIds (R38, R40)', async () => {
    await clickDeleteKalita();

    http
      .expectOne(DELETE_KALITA)
      .flush({ code: 'METHOD_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await settle();

    expect(deletedIds()).toEqual([]);
  });

  it('a 503 on the delete step adds nothing to deletedIds (R40)', async () => {
    await clickDeleteMokaStep();

    http.expectOne(DELETE_MOKA).flush(null, { status: 503, statusText: 'Service Unavailable' });
    await settle();

    expect(deletedIds()).toEqual([]);
  });
});
