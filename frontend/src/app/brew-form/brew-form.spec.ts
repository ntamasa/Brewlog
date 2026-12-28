import { HarnessLoader, TestKey } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatButtonToggleHarness } from '@angular/material/button-toggle/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import {
  MatCalendarHarness,
  MatDatepickerInputHarness,
} from '@angular/material/datepicker/testing';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatIconHarness } from '@angular/material/icon/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { provideDateFnsAdapter } from '@angular/material-date-fns-adapter';
import { MatSelectHarness } from '@angular/material/select/testing';
import { enGB } from 'date-fns/locale';
import { type Mock, vi } from 'vitest';
import { BREWLOG_DATE_FORMATS } from '../core/date-formats';
import { Toaster } from '../core/toast';
import { BREWLOG_FORM_FIELD_OPTIONS } from '../core/form-field-options';
import { Brew, BrewMethod } from '../core/models';
import { MethodStore } from '../methods/method.store';
import { BrewForm } from './brew-form';

function method(id: number, name: string, iconKey: string, isProtected = false): BrewMethod {
  return {
    id,
    name,
    iconKey,
    predefined: true,
    protected: isProtected,
    position: id,
    brewCount: 0,
  };
}

const METHODS: BrewMethod[] = [
  method(1, 'Espresso', 'espresso'),
  method(2, 'Pour Over', 'pour-over'),
  method(3, 'French Press', 'french-press'),
  method(4, 'AeroPress', 'aeropress'),
  method(5, 'Moka Pot', 'moka-pot'),
  method(6, 'Cold Brew', 'cold-brew'),
  method(99, 'Other', 'cup', true),
];

const CHEMEX: BrewMethod = {
  id: 8,
  name: 'Chemex',
  iconKey: 'cup',
  predefined: false,
  protected: false,
  position: null,
  brewCount: 0,
};
const POST_METHOD = { method: 'POST', url: '/api/methods' };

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

const VALID_BODY = {
  name: 'Kenyan Morning',
  beanName: 'AA Kiambu',
  origin: 'Kenya',
  methodId: 2,
  roast: 'LIGHT',
  rating: 5,
  brewDate: '2026-11-01',
  notes: null,
};

// the form reads its methods from MethodStore: load them and answer the GET
function seedMethods(list: BrewMethod[] = METHODS): void {
  TestBed.inject(MethodStore).load();
  TestBed.inject(HttpTestingController).expectOne('/api/methods').flush(list);
}

describe('BrewForm', () => {
  let fixture: ComponentFixture<BrewForm>;
  let form: BrewForm;
  let loader: HarnessLoader;
  let http: HttpTestingController;
  let toaster: { show: Mock };
  let saved: Mock;
  let closed: Mock;

  function mount(): void {
    seedMethods();
    fixture = TestBed.createComponent(BrewForm);
    form = fixture.componentInstance;
    saved = vi.fn();
    closed = vi.fn();
    form.saved.subscribe((brew) => saved(brew));
    form.closed.subscribe(() => closed());
    fixture.detectChanges();
    loader = TestbedHarnessEnvironment.loader(fixture);
  }

  async function field(selector: string): Promise<MatInputHarness> {
    return loader.getHarness(MatInputHarness.with({ selector }));
  }

  function radios(): HTMLInputElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.rating-input input[type="radio"]'));
  }

  async function fieldOf(name: string): Promise<MatFormFieldHarness> {
    return loader.getHarness(MatFormFieldHarness.with({ ancestor: `[data-field="${name}"]` }));
  }

  function bannerEl(): HTMLElement | null {
    return fixture.nativeElement.querySelector('.banner-error');
  }

  function bannerTitle(): string {
    return bannerEl()?.querySelector('strong')?.textContent?.trim() ?? '';
  }

  function bannerLinkTexts(): string[] {
    return Array.from(bannerEl()?.querySelectorAll('a') ?? []).map((link) =>
      (link.textContent ?? '').trim(),
    );
  }

  function dateInput(): Promise<MatDatepickerInputHarness> {
    return loader.getHarness(MatDatepickerInputHarness.with({ selector: '#date' }));
  }

  async function addToJournal(): Promise<void> {
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Add to journal' }))).click();
  }

  async function fillValid(): Promise<void> {
    await (await field('#name')).setValue('Kenyan Morning');
    await (await field('#bean')).setValue('AA Kiambu');
    await (await field('#origin')).setValue('Kenya');
    await (
      await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
    ).clickOptions({ text: 'Pour Over' });
    await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Light' }))).check();
    radios()[4].click();
    fixture.detectChanges();
  }

  async function fillValidExcept(skipped: 'method' | 'roast' | 'rating' | 'date'): Promise<void> {
    await (await field('#name')).setValue('Kenyan Morning');
    await (await field('#bean')).setValue('AA Kiambu');
    await (await field('#origin')).setValue('Kenya');
    if (skipped !== 'method') {
      await (
        await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
      ).clickOptions({ text: 'Pour Over' });
    }
    if (skipped !== 'roast') {
      await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Light' }))).check();
    }
    if (skipped !== 'rating') {
      radios()[4].click();
    }
    fixture.detectChanges();
  }

  async function expectFormDisabled(disabled: boolean): Promise<void> {
    expect(await (await field('#name')).isDisabled()).toBe(disabled);
    expect(await (await field('#bean')).isDisabled()).toBe(disabled);
    expect(await (await field('#origin')).isDisabled()).toBe(disabled);
    expect(await (await field('#notes')).isDisabled()).toBe(disabled);
    expect(
      await (
        await loader.getHarness(MatDatepickerInputHarness.with({ selector: '#date' }))
      ).isDisabled(),
    ).toBe(disabled);
    expect(
      await (
        await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
      ).isDisabled(),
    ).toBe(disabled);
    for (const toggle of await loader.getAllHarnesses(MatButtonToggleHarness)) {
      expect(await toggle.isDisabled()).toBe(disabled);
    }
    expect(radios().length).toBe(5);
    for (const radio of radios()) {
      expect(radio.disabled).toBe(disabled);
    }
  }

  async function expectKeptAfterFailure(): Promise<void> {
    fixture.detectChanges();
    const button = await loader.getHarness(MatButtonHarness.with({ text: 'Add to journal' }));
    expect(await button.isDisabled()).toBe(false);
    expect(fixture.nativeElement.querySelector('button[aria-busy]')).toBeNull();
    const primary: HTMLButtonElement = fixture.nativeElement.querySelector(
      'button[matbutton="filled"]',
    );
    expect(primary.getAttribute('aria-disabled')).not.toBe('true');
    await expectFormDisabled(false);

    expect(await (await field('#name')).isDisabled()).toBe(false);
    expect(await (await field('#name')).getValue()).toBe('Kenyan Morning');
    expect(await (await field('#bean')).getValue()).toBe('AA Kiambu');
    expect(await (await field('#origin')).getValue()).toBe('Kenya');
    expect(
      await (
        await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
      ).getValueText(),
    ).toBe('Pour Over');
    expect(
      await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Light' }))).isChecked(),
    ).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('5 of 5');
    expect(
      await (
        await loader.getHarness(MatDatepickerInputHarness.with({ selector: '#date' }))
      ).getValue(),
    ).toBe('1 Nov 2026');
    expect(fixture.nativeElement.querySelector('h2').textContent).toContain('Log a brew');
    expect(saved).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
    expect(toaster.show).not.toHaveBeenCalled();
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 1, 9, 0));
    TestBed.configureTestingModule({
      imports: [BrewForm],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideDateFnsAdapter(BREWLOG_DATE_FORMATS),
        { provide: MAT_DATE_LOCALE, useValue: enGB },
        { provide: Toaster, useValue: { show: vi.fn() } },
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    toaster = TestBed.inject(Toaster) as unknown as { show: Mock };
    mount();
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  // Happy path

  it('labels Brew name, Bean name, Origin, Date and Tasting notes above their inputs', () => {
    const el: HTMLElement = fixture.nativeElement;
    const labels: [string, string][] = [
      ['name', 'Brew name'],
      ['bean', 'Bean name'],
      ['origin', 'Origin'],
      ['date', 'Date'],
    ];
    for (const [id, text] of labels) {
      const label = el.querySelector(`label.field-label[for="${id}"]`);
      expect(label?.textContent?.trim()).toBe(text);
      expect(el.querySelector(`#${id}`)).not.toBeNull();
    }
    expect(el.querySelector('#name')?.tagName).toBe('INPUT');
    expect(el.querySelector('#bean')?.tagName).toBe('INPUT');
    expect(el.querySelector('#origin')?.tagName).toBe('INPUT');
    expect(el.querySelector('#date')?.tagName).toBe('INPUT');

    const notes = el.querySelector('label.field-label[for="notes"]');
    expect(notes?.textContent?.trim().startsWith('Tasting notes')).toBe(true);
    expect(notes?.querySelector('span.opt')?.textContent?.trim()).toBe('Optional');
    expect(el.querySelector('#notes')?.tagName).toBe('TEXTAREA');
  });

  it('builds every form field as an outlined field with no floating label or mat-label', async () => {
    const fields = await loader.getAllHarnesses(MatFormFieldHarness);
    expect(fields.length).toBeGreaterThan(0);
    for (const formField of fields) {
      expect(await formField.getAppearance()).toBe('outline');
      expect(await formField.hasLabel()).toBe(false);
    }
    expect(fixture.nativeElement.querySelector('mat-label')).toBeNull();
  });

  it('shows the name and date help text as hints, each marked as field-help', async () => {
    const name = await loader.getHarness(
      MatFormFieldHarness.with({ ancestor: '[data-field="name"]' }),
    );
    expect(await name.getTextHints()).toEqual([
      'A name only you would recognise, like “Sunday Moka”. Must be unique.',
    ]);
    const date = await loader.getHarness(
      MatFormFieldHarness.with({ ancestor: '[data-field="date"]' }),
    );
    expect(await date.getTextHints()).toEqual([
      'Defaults to today. Change it if you’re logging an earlier brew.',
    ]);
    const hints = Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('mat-hint'));
    expect(hints.length).toBe(2);
    for (const hint of hints) {
      expect(hint.classList.contains('field-help')).toBe(true);
    }
  });

  it('groups Roast level and Rating as fieldsets with their legends, and Rating has the id rating', () => {
    const el: HTMLElement = fixture.nativeElement;
    const roast = el.querySelector('fieldset.field[data-field="roast"]');
    expect(roast?.querySelector('legend.field-label')?.textContent?.trim()).toBe('Roast level');
    const rating = el.querySelector('fieldset.field[data-field="rating"]#rating');
    expect(rating?.querySelector('legend.field-label')?.textContent?.trim()).toBe('Rating');
  });

  it('labels the rating radiogroup of the form Rating', () => {
    const radiogroup: HTMLElement = fixture.nativeElement.querySelector(
      'fieldset[data-field="rating"] [role="radiogroup"]',
    );
    expect(radiogroup.getAttribute('aria-label')).toBe('Rating');
  });

  it('checks Light as the only roast with no checkmark in the roast group', async () => {
    await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Light' }))).check();
    fixture.detectChanges();

    expect(form.form.controls.roast.value).toBe('LIGHT');
    const toggles = await loader.getAllHarnesses(MatButtonToggleHarness);
    expect(await toggles[0].isChecked()).toBe(true);
    expect(await toggles[1].isChecked()).toBe(false);
    expect(await toggles[2].isChecked()).toBe(false);
    const group: HTMLElement = fixture.nativeElement.querySelector('mat-button-toggle-group');
    expect(group.querySelectorAll('.mat-pseudo-checkbox').length).toBe(0);
    expect(group.querySelectorAll('.mat-button-toggle-checkbox-wrapper').length).toBe(0);
  });

  it('gives the roast group the segmented class, radiogroup role and Roast level label, with a swatch per toggle', () => {
    const group: HTMLElement = fixture.nativeElement.querySelector('mat-button-toggle-group');
    expect(group.classList.contains('segmented')).toBe(true);
    expect(group.getAttribute('role')).toBe('radiogroup');
    expect(group.getAttribute('aria-label')).toBe('Roast level');

    const toggles = Array.from<HTMLElement>(group.querySelectorAll('mat-button-toggle'));
    expect(toggles.map((toggle) => toggle.textContent?.trim())).toEqual([
      'Light',
      'Medium',
      'Dark',
    ]);
    expect(toggles[0].querySelector('.swatch-light')).not.toBeNull();
    expect(toggles[1].querySelector('.swatch-medium')).not.toBeNull();
    expect(toggles[2].querySelector('.swatch-dark')).not.toBeNull();
  });

  it('shows no roast checked and no checkmark in the roast group before a choice is made', async () => {
    for (const toggle of await loader.getAllHarnesses(MatButtonToggleHarness)) {
      expect(await toggle.isChecked()).toBe(false);
    }
    const group: HTMLElement = fixture.nativeElement.querySelector('mat-button-toggle-group');
    expect(group.querySelectorAll('.mat-pseudo-checkbox').length).toBe(0);
  });

  it('moves the roast from Light to Dark, unchecking Light and keeping the group without a checkmark', async () => {
    await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Light' }))).check();
    await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Dark' }))).check();
    fixture.detectChanges();

    expect(form.form.controls.roast.value).toBe('DARK');
    expect(
      await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Light' }))).isChecked(),
    ).toBe(false);
    expect(
      await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Dark' }))).isChecked(),
    ).toBe(true);
    const group: HTMLElement = fixture.nativeElement.querySelector('mat-button-toggle-group');
    expect(group.querySelectorAll('.mat-pseudo-checkbox').length).toBe(0);
  });

  it('in create mode shows an empty form with the date defaulting to today', async () => {
    expect(fixture.nativeElement.querySelector('h2').textContent).toContain('Log a brew');
    expect(await (await field('#name')).getValue()).toBe('');
    expect(await (await field('#bean')).getValue()).toBe('');
    expect(await (await field('#origin')).getValue()).toBe('');
    expect(form.form.controls.notes.value).toBe('');
    expect(fixture.nativeElement.querySelector('textarea').value).toBe('');

    expect(form.form.controls.methodId.value).toBeNull();
    const method = await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }));
    expect(await method.isEmpty()).toBe(true);
    expect(await method.getValueText()).toBe('Choose a method');

    expect(form.form.controls.roast.value).toBeNull();
    for (const toggle of await loader.getAllHarnesses(MatButtonToggleHarness)) {
      expect(await toggle.isChecked()).toBe(false);
    }

    expect(form.form.controls.rating.value).toBeNull();
    expect(radios().some((radio) => radio.checked)).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Not rated');

    expect(
      await (
        await loader.getHarness(MatDatepickerInputHarness.with({ selector: '#date' }))
      ).getValue(),
    ).toBe('1 Nov 2026');
  });

  it('with the valid form, sends one POST and emits the saved brew once the server answers 201', async () => {
    await fillValid();
    await addToJournal();

    const request = http.expectOne('/api/brews');
    expect(request.request.body).toEqual(VALID_BODY);

    const busy = fixture.nativeElement.querySelector('button[aria-busy="true"]');
    expect(busy.textContent).toContain('Saving…');
    expect(await (await field('#name')).isDisabled()).toBe(true);
    expect(
      await (
        await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
      ).isDisabled(),
    ).toBe(true);

    request.flush(SAVED, { status: 201, statusText: 'Created' });
    fixture.detectChanges();

    expect(saved).toHaveBeenCalledTimes(1);
    expect(saved).toHaveBeenCalledWith(SAVED);
  });

  it('with tasting notes of only spaces, sends one POST with notes null', async () => {
    await fillValid();
    await (await field('#notes')).setValue('   ');
    await addToJournal();

    const request = http.expectOne('/api/brews');
    expect(request.request.body).toEqual(VALID_BODY);
    request.flush(SAVED, { status: 201, statusText: 'Created' });
    fixture.detectChanges();
  });

  it('with tasting notes Bright padded with spaces, sends them as typed', async () => {
    await fillValid();
    await (await field('#notes')).setValue(' Bright ');
    await addToJournal();

    const request = http.expectOne('/api/brews');
    expect(request.request.body).toEqual({ ...VALID_BODY, notes: ' Bright ' });
    request.flush(SAVED, { status: 201, statusText: 'Created' });
    fixture.detectChanges();
  });

  it('after a 500 the same valid form sends the same body again, and a 201 emits saved once', async () => {
    await fillValid();
    await addToJournal();
    http.expectOne('/api/brews').flush({}, { status: 500, statusText: 'Internal Server Error' });
    fixture.detectChanges();

    await addToJournal();
    const retry = http.expectOne('/api/brews');
    expect(retry.request.body).toEqual(VALID_BODY);
    retry.flush(SAVED, { status: 201, statusText: 'Created' });
    fixture.detectChanges();

    expect(saved).toHaveBeenCalledTimes(1);
    expect(saved).toHaveBeenCalledWith(SAVED);
  });

  it('while the POST is in flight the primary is busy: aria-busy and aria-disabled, no native disabled, Saving… with one spinner', async () => {
    await fillValid();
    await addToJournal();
    const request = http.expectOne('/api/brews');

    const busy: HTMLButtonElement = fixture.nativeElement.querySelector('button[aria-busy="true"]');
    expect(busy.getAttribute('aria-disabled')).toBe('true');
    expect(busy.hasAttribute('disabled')).toBe(false);
    expect(busy.classList.contains('mat-mdc-button-disabled')).toBe(true);
    expect(busy.textContent).toContain('Saving…');
    expect(busy.querySelectorAll('span.spinner[aria-hidden="true"]').length).toBe(1);
    expect(busy.querySelectorAll('span.spinner').length).toBe(1);

    request.flush(SAVED, { status: 201, statusText: 'Created' });
    fixture.detectChanges();
  });

  it('while the POST is in flight every brew form field, the date and the roast and rating controls are disabled', async () => {
    await fillValid();
    await addToJournal();

    const request = http.expectOne('/api/brews');

    await expectFormDisabled(true);
    request.flush(SAVED, { status: 201, statusText: 'Created' });
    fixture.detectChanges();
  });

  it('while the POST is in flight Cancel and × are blocked, a click, Esc or backdrop closes nothing, and the 201 emits saved once', async () => {
    await fillValid();
    await addToJournal();
    const request = http.expectOne('/api/brews');

    const cancel: HTMLButtonElement = fixture.nativeElement.querySelector(
      'footer.foot button.btn-secondary',
    );
    const close: HTMLButtonElement = fixture.nativeElement.querySelector(
      'button[aria-label="Close without saving"]',
    );
    for (const button of [cancel, close]) {
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(button.getAttribute('tabindex')).toBe('-1');
      expect(button.hasAttribute('disabled')).toBe(false);
      expect(button.hasAttribute('aria-busy')).toBe(false);
    }

    await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
    await (
      await loader.getHarness(
        MatButtonHarness.with({ selector: 'button[aria-label="Close without saving"]' }),
      )
    ).click();
    fixture.nativeElement.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    fixture.detectChanges();
    expect(closed).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('footer.foot').textContent).not.toContain(
      'Discard changes?',
    );

    request.flush(SAVED, { status: 201, statusText: 'Created' });
    fixture.detectChanges();
    expect(saved).toHaveBeenCalledTimes(1);
    expect(saved).toHaveBeenCalledWith(SAVED);
  });

  it('after the POST answers 503, Cancel and × are enabled again with tabindex 0, and Cancel asks Discard changes?', async () => {
    await fillValid();
    await addToJournal();
    http.expectOne('/api/brews').flush({}, { status: 503, statusText: 'Service Unavailable' });
    fixture.detectChanges();

    const cancel: HTMLButtonElement = fixture.nativeElement.querySelector(
      'footer.foot button.btn-secondary',
    );
    const close: HTMLButtonElement = fixture.nativeElement.querySelector(
      'button[aria-label="Close without saving"]',
    );
    for (const button of [cancel, close]) {
      expect(button.hasAttribute('aria-disabled')).toBe(false);
      expect(button.getAttribute('tabindex')).toBe('0');
    }

    await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
    expect(fixture.nativeElement.querySelector('footer.foot').textContent).toContain(
      'Discard changes?',
    );
    expect(closed).not.toHaveBeenCalled();
    expect(saved).not.toHaveBeenCalled();
  });

  // Negative

  it('opens the calendar with 2 Nov 2026 disabled and 1 Nov 2026 enabled', async () => {
    await (
      await loader.getHarness(MatDatepickerInputHarness.with({ selector: '#date' }))
    ).openCalendar();
    const calendar =
      await TestbedHarnessEnvironment.documentRootLoader(fixture).getHarness(MatCalendarHarness);

    const [second] = await calendar.getCells({ text: '2' });
    const [first] = await calendar.getCells({ text: '1' });
    expect(await second.isDisabled()).toBe(true);
    expect(await first.isDisabled()).toBe(false);
  });

  it('Cancel emits closed and sends no request', async () => {
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();

    expect(closed).toHaveBeenCalledTimes(1);
    expect(saved).not.toHaveBeenCalled();
    http.expectNone('/api/brews');
  });

  it('while not saving, an untouched form has × and Cancel enabled with tabindex 0, and × closes it once', async () => {
    const close: HTMLButtonElement = fixture.nativeElement.querySelector(
      'button[aria-label="Close without saving"]',
    );
    const cancel: HTMLButtonElement = fixture.nativeElement.querySelector(
      'footer.foot button.btn-secondary',
    );
    for (const button of [close, cancel]) {
      expect(button.hasAttribute('disabled')).toBe(false);
      expect(button.hasAttribute('aria-disabled')).toBe(false);
      expect(button.getAttribute('tabindex')).toBe('0');
    }

    close.click();
    fixture.detectChanges();
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('after a 500 keeps every value, re-enables the form and emits nothing', async () => {
    await fillValid();
    await addToJournal();
    http.expectOne('/api/brews').flush({}, { status: 500, statusText: 'Internal Server Error' });
    fixture.detectChanges();

    await expectKeptAfterFailure();
  });

  it('after a status 0 failure or a 400 with a field error keeps every value and emits nothing', async () => {
    await fillValid();
    await addToJournal();
    http.expectOne('/api/brews').error(new ProgressEvent('error'));
    fixture.detectChanges();
    await expectKeptAfterFailure();

    await addToJournal();
    http
      .expectOne('/api/brews')
      .flush(
        { errors: [{ field: 'name', code: 'REQUIRED' }] },
        { status: 400, statusText: 'Bad Request' },
      );
    fixture.detectChanges();
    await expectKeptAfterFailure();
  });

  it('with only the default date sends no POST and stays open', async () => {
    await addToJournal();

    http.expectNone('/api/brews');
    const button = await loader.getHarness(MatButtonHarness.with({ text: 'Add to journal' }));
    expect(await button.getText()).toBe('Add to journal');
    expect(await button.isDisabled()).toBe(false);
    expect(saved).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('h2').textContent).toContain('Log a brew');
  });

  it('with the bean name of only spaces sends no POST', async () => {
    await fillValid();
    await (await field('#bean')).setValue('   ');
    await addToJournal();

    http.expectNone('/api/brews');
    expect(saved).not.toHaveBeenCalled();
  });

  it('sends no POST when the method, roast, rating or date is missing', async () => {
    // method unset
    await fillValidExcept('method');
    await addToJournal();
    http.expectNone('/api/brews');

    // roast unset
    fixture.destroy();
    mount();
    await fillValidExcept('roast');
    await addToJournal();
    http.expectNone('/api/brews');

    // rating unset
    fixture.destroy();
    mount();
    await fillValidExcept('rating');
    await addToJournal();
    http.expectNone('/api/brews');

    // date cleared
    fixture.destroy();
    mount();
    await fillValidExcept('date');
    await (
      await loader.getHarness(MatDatepickerInputHarness.with({ selector: '#date' }))
    ).setValue('');
    await addToJournal();
    http.expectNone('/api/brews');
    expect(saved).not.toHaveBeenCalled();
  });

  it('with a date typed as 2 Nov 2026 sends no POST', async () => {
    await fillValid();
    await (
      await loader.getHarness(MatDatepickerInputHarness.with({ selector: '#date' }))
    ).setValue('2 Nov 2026');
    await addToJournal();

    http.expectNone('/api/brews');
    expect(saved).not.toHaveBeenCalled();
  });

  it('with an empty create form sends no POST, lists the six invalid fields in the banner in order and moves focus to the banner', async () => {
    await addToJournal();

    http.expectNone('/api/brews');
    expect(bannerTitle()).toBe('6 fields need your attention');
    expect(bannerLinkTexts()).toEqual([
      'Enter a brew name',
      'Enter a bean name',
      'Enter where the beans are from',
      'Choose a brew method',
      'Choose a roast level',
      'Choose a rating from 1 to 5 beans',
    ]);
    expect(document.activeElement).toBe(bannerEl());
    expect(await (await fieldOf('name')).getTextErrors()).toEqual(['Enter a brew name']);
    expect(await (await fieldOf('bean')).getTextErrors()).toEqual(['Enter a bean name']);
    expect(await (await fieldOf('origin')).getTextErrors()).toEqual([
      'Enter where the beans are from',
    ]);
    expect(await (await fieldOf('method')).getTextErrors()).toEqual(['Choose a brew method']);
    expect(
      fixture.nativeElement.querySelector('[data-field="roast"]').classList.contains('has-error'),
    ).toBe(true);
    expect(
      fixture.nativeElement.querySelector('[data-field="roast"] p.field-error').textContent,
    ).toContain('Choose a roast level');
    expect(
      fixture.nativeElement.querySelector('[data-field="rating"]').classList.contains('has-error'),
    ).toBe(true);
    expect(
      fixture.nativeElement.querySelector('[data-field="rating"] p.field-error').textContent,
    ).toContain('Choose a rating from 1 to 5 beans');
  });

  it('after the banner, a Brew name typed and blurred clears its error and the banner still counts six', async () => {
    await addToJournal();
    await (await field('#name')).setValue('Kenyan Morning');
    await (await field('#name')).blur();
    fixture.detectChanges();

    expect(await (await fieldOf('name')).getTextErrors()).toEqual([]);
    expect(bannerTitle()).toBe('6 fields need your attention');
  });

  it('shows the notes counter from 1801 characters, not at 1800, and turns error-coloured above 2000', async () => {
    const notes = await field('#notes');

    await notes.setValue('a'.repeat(1801));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.counter').textContent.trim()).toBe(
      '1,801 / 2,000',
    );

    await notes.setValue('a'.repeat(1800));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.counter')).toBeNull();

    await notes.setValue('a'.repeat(2001));
    fixture.detectChanges();
    const counter: HTMLElement = fixture.nativeElement.querySelector('.counter');
    expect(counter.textContent.trim()).toBe('2,001 / 2,000');
    expect(counter.classList.contains('counter-error')).toBe(true);
    expect(await notes.getValue()).toHaveLength(2001);
  });

  it('with the date input cleared, submitting shows Choose a date', async () => {
    await fillValid();
    await (await dateInput()).setValue('');
    await addToJournal();

    http.expectNone('/api/brews');
    expect(await (await fieldOf('date')).getTextErrors()).toEqual(['Choose a date']);
  });

  it('with the date typed as 2 Nov 2026, shows only the future date error and sends nothing', async () => {
    await fillValid();
    await (await dateInput()).setValue('2 Nov 2026');
    await addToJournal();

    http.expectNone('/api/brews');
    const errors = form.form.controls.brewDate.errors ?? {};
    expect(Object.keys(errors)).toEqual(
      expect.arrayContaining(['FUTURE_DATE', 'matDatepickerMax']),
    );
    expect(await (await fieldOf('date')).getTextErrors()).toEqual([
      'The date can’t be in the future',
    ]);
    expect(bannerTitle()).toBe('1 field needs your attention');
    expect(bannerLinkTexts()).toEqual(['The date can’t be in the future']);
  });

  it('keeps pasted names of 101 characters in full and shows the length error for Brew name, Bean name and Origin', async () => {
    await fillValid();
    await (await field('#name')).setValue('a'.repeat(101));
    await (await field('#bean')).setValue('b'.repeat(101));
    await (await field('#origin')).setValue('c'.repeat(101));
    await addToJournal();

    http.expectNone('/api/brews');
    expect(await (await field('#name')).getValue()).toHaveLength(101);
    expect(await (await fieldOf('name')).getTextErrors()).toEqual([
      'Brew name can be at most 100 characters',
    ]);
    expect(await (await fieldOf('bean')).getTextErrors()).toEqual([
      'Bean name can be at most 100 characters',
    ]);
    expect(await (await fieldOf('origin')).getTextErrors()).toEqual([
      'Origin can be at most 100 characters',
    ]);
  });

  it('with a bean name of only spaces shows Enter a bean name and a banner of exactly one field', async () => {
    await fillValid();
    await (await field('#bean')).setValue('   ');
    await addToJournal();

    http.expectNone('/api/brews');
    expect(await (await fieldOf('bean')).getTextErrors()).toEqual(['Enter a bean name']);
    expect(bannerTitle()).toBe('1 field needs your attention');
    expect(bannerLinkTexts()).toEqual(['Enter a bean name']);
  });

  it('with Brew name, Bean name and Origin empty, the banner reads 3 fields need your attention with three links', async () => {
    await fillValid();
    await (await field('#name')).setValue('');
    await (await field('#bean')).setValue('');
    await (await field('#origin')).setValue('');
    await addToJournal();

    http.expectNone('/api/brews');
    expect(bannerTitle()).toBe('3 fields need your attention');
    expect(bannerLinkTexts()).toEqual([
      'Enter a brew name',
      'Enter a bean name',
      'Enter where the beans are from',
    ]);
  });

  it('with no rating, shows Choose a rating from 1 to 5 beans and the rating group reads Not rated', async () => {
    await fillValidExcept('rating');
    await addToJournal();

    http.expectNone('/api/brews');
    const rating: HTMLElement = fixture.nativeElement.querySelector('[data-field="rating"]');
    expect(rating.querySelector('p.field-error')?.textContent).toContain(
      'Choose a rating from 1 to 5 beans',
    );
    expect(rating.textContent).toContain('Not rated');
  });

  it('with an empty create form, Brew name, Bean name, Origin and method have the error state, icon and no hint', async () => {
    await addToJournal();

    for (const name of ['name', 'bean', 'origin', 'method']) {
      const formField = await fieldOf(name);
      expect(await (await formField.host()).hasClass('mat-form-field-invalid')).toBe(true);
      expect(await formField.getTextHints()).toEqual([]);
      const errorEl: HTMLElement = fixture.nativeElement.querySelector(
        `[data-field="${name}"] mat-error`,
      );
      expect(errorEl.classList.contains('field-error')).toBe(true);
      const icon = await loader.getHarness(
        MatIconHarness.with({ ancestor: `[data-field="${name}"] mat-error` }),
      );
      expect(await icon.getName()).toBe('alert');
    }
  });

  it('after Brew name shows its error, typing a valid name removes the error and shows the hint again', async () => {
    await addToJournal();
    const name = await fieldOf('name');
    expect(await (await name.host()).hasClass('mat-form-field-invalid')).toBe(true);
    expect(await name.getTextHints()).toEqual([]);

    await (await field('#name')).setValue('Kenyan Morning');
    fixture.detectChanges();

    expect(await (await name.host()).hasClass('mat-form-field-invalid')).toBe(false);
    expect(await name.getTextHints()).toEqual([
      'A name only you would recognise, like “Sunday Moka”. Must be unique.',
    ]);
  });

  it('clicking the banner links moves focus to Origin, to the roast group and to the rating group', async () => {
    await addToJournal();

    const link = (href: string): HTMLAnchorElement =>
      bannerEl()?.querySelector(`a[href="${href}"]`) as HTMLAnchorElement;

    link('#origin').click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('#origin'));

    link('#roast').click();
    fixture.detectChanges();
    const roast: HTMLElement = fixture.nativeElement.querySelector('#roast');
    expect(roast.contains(document.activeElement)).toBe(true);
    expect(document.activeElement?.tagName).toBe('BUTTON');

    link('#rating').click();
    fixture.detectChanges();
    const rating: HTMLElement = fixture.nativeElement.querySelector('#rating');
    expect(rating.contains(document.activeElement)).toBe(true);
    expect(document.activeElement?.getAttribute('tabindex')).toBe('0');
  });

  it('with the typed date "not a date" and everything else valid, shows Choose a date and sends nothing', async () => {
    await fillValid();
    await (await dateInput()).setValue('not a date');
    await addToJournal();

    http.expectNone('/api/brews');
    expect(await (await fieldOf('date')).getTextErrors()).toEqual(['Choose a date']);
  });

  it('before any submit no roast or rating message and no method error shows, and after submit all three do', async () => {
    await (await field('#bean')).setValue('AA');
    await (await field('#bean')).setValue('');
    await (await field('#origin')).focus();
    await (await field('#origin')).blur();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-field="roast"] p.field-error')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-field="rating"] p.field-error')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-field="roast"]').classList).not.toContain(
      'has-error',
    );
    expect(fixture.nativeElement.querySelector('[data-field="rating"]').classList).not.toContain(
      'has-error',
    );
    expect(await (await (await fieldOf('method')).host()).hasClass('mat-form-field-invalid')).toBe(
      false,
    );
    expect(fixture.nativeElement.querySelector('mat-error')).toBeNull();

    await addToJournal();

    expect(
      fixture.nativeElement.querySelector('[data-field="roast"]').classList.contains('has-error'),
    ).toBe(true);
    expect(
      fixture.nativeElement.querySelector('[data-field="roast"] p.field-error').textContent,
    ).toContain('Choose a roast level');
    expect(
      fixture.nativeElement.querySelector('[data-field="rating"]').classList.contains('has-error'),
    ).toBe(true);
    expect(
      fixture.nativeElement.querySelector('[data-field="rating"] p.field-error').textContent,
    ).toContain('Choose a rating from 1 to 5 beans');
    expect(await (await (await fieldOf('method')).host()).hasClass('mat-form-field-invalid')).toBe(
      true,
    );
  });

  it('the notes live region reads the counter only when it appears, changes or crosses 2000', async () => {
    const notes = await field('#notes');
    const live = (): string =>
      fixture.nativeElement
        .querySelector('[data-field="notes"] span.sr-only[aria-live="polite"]')
        .textContent.trim();

    await notes.setValue('a'.repeat(1801));
    fixture.detectChanges();
    expect(live()).toBe('1,801 / 2,000');

    await (await notes.host()).sendKeys('a');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.counter').textContent.trim()).toBe(
      '1,802 / 2,000',
    );
    expect(live()).toBe('1,801 / 2,000');

    await notes.setValue('a'.repeat(2001));
    fixture.detectChanges();
    expect(live()).toBe('2,001 / 2,000');

    await notes.setValue('a'.repeat(1800));
    fixture.detectChanges();
    expect(live()).toBe('');
  });

  it('a Brew name cleared after typing and blurred shows no error state and no mat-error', async () => {
    await (await field('#name')).setValue('Kenyan Morning');
    await (await field('#name')).setValue('');
    await (await field('#name')).blur();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.mat-form-field-invalid').length).toBe(0);
    expect(fixture.nativeElement.querySelector('mat-error')).toBeNull();
  });

  async function answerSaveWithFieldErrors(
    errors: { field: string; code: string }[],
  ): Promise<void> {
    http.expectOne('/api/brews').flush({ errors }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function originTooLong(): Promise<void> {
    await fillValid();
    await addToJournal();
    await answerSaveWithFieldErrors([{ field: 'origin', code: 'TOO_LONG' }]);
  }

  const DUPLICATE_MESSAGE =
    'You already have a brew called “kenyan morning”. Brew names must be unique, ignoring capitals.';

  async function duplicateName(): Promise<void> {
    await fillValid();
    await (await field('#name')).setValue('  kenyan morning ');
    await addToJournal();
    await answerSaveWithFieldErrors([{ field: 'name', code: 'DUPLICATE' }]);
  }

  it('after a 400 with an origin TOO_LONG error, Origin shows its message in error state, the banner lists it and every value is kept', async () => {
    await originTooLong();

    expect(await (await fieldOf('origin')).getTextErrors()).toEqual([
      'Origin can be at most 100 characters',
    ]);
    expect(await (await (await fieldOf('origin')).host()).hasClass('mat-form-field-invalid')).toBe(
      true,
    );
    expect(bannerTitle()).toBe('1 field needs your attention');
    expect(bannerLinkTexts()).toEqual(['Origin can be at most 100 characters']);
    expect(await (await field('#name')).getValue()).toBe('Kenyan Morning');
    expect(await (await field('#origin')).getValue()).toBe('Kenya');
  });

  it('after a 400 with a DUPLICATE name error, Brew name shows the message with the trimmed name and keeps every value', async () => {
    await duplicateName();

    expect(await (await fieldOf('name')).getTextErrors()).toEqual([DUPLICATE_MESSAGE]);
    expect(await (await (await fieldOf('name')).host()).hasClass('mat-form-field-invalid')).toBe(
      true,
    );
    expect(await (await field('#name')).getValue()).toBe('  kenyan morning ');
    expect(await (await field('#bean')).getValue()).toBe('AA Kiambu');
  });

  it('a changed Brew name clears its server error, and the banner keeps it until the next submit, which sends the new name', async () => {
    await duplicateName();
    expect(await (await fieldOf('name')).getTextErrors()).toEqual([DUPLICATE_MESSAGE]);
    expect(bannerTitle()).toBe('Couldn’t save your changes');
    expect(bannerLinkTexts()).toEqual(['That brew name is already taken']);

    await (await field('#name')).setValue('Kenyan Evening');
    await (await field('#name')).blur();
    fixture.detectChanges();
    expect(await (await fieldOf('name')).getTextErrors()).toEqual([]);
    expect(await (await (await fieldOf('name')).host()).hasClass('mat-form-field-invalid')).toBe(
      false,
    );
    expect(bannerTitle()).toBe('Couldn’t save your changes');
    expect(bannerLinkTexts()).toEqual(['That brew name is already taken']);

    await addToJournal();
    expect(bannerEl()).toBeNull();
    const request = http.expectOne('/api/brews');
    expect(request.request.body.name).toBe('Kenyan Evening');
    request.flush(SAVED, { status: 201, statusText: 'Created' });
    expect(saved).toHaveBeenCalledWith(SAVED);
  });

  it('a changed Origin keeps its server error only until its own change, and the next submit sends once the origin is changed', async () => {
    await originTooLong();

    await (await field('#origin')).setValue('Nyeri');
    await (await field('#origin')).blur();
    fixture.detectChanges();
    expect(await (await fieldOf('origin')).getTextErrors()).toEqual([]);
    expect(await (await (await fieldOf('origin')).host()).hasClass('mat-form-field-invalid')).toBe(
      false,
    );
    expect(bannerTitle()).toBe('1 field needs your attention');

    await addToJournal();
    const request = http.expectOne('/api/brews');
    expect(request.request.body.origin).toBe('Nyeri');
    request.flush(SAVED, { status: 201, statusText: 'Created' });
  });

  it('with an origin TOO_LONG error, changing only Bean name keeps the Origin error, and the next submit sends nothing and lists it again', async () => {
    await originTooLong();

    await (await field('#bean')).setValue('AA Batch');
    fixture.detectChanges();
    expect(await (await fieldOf('origin')).getTextErrors()).toEqual([
      'Origin can be at most 100 characters',
    ]);
    expect(await (await (await fieldOf('origin')).host()).hasClass('mat-form-field-invalid')).toBe(
      true,
    );

    await addToJournal();
    http.expectNone('/api/brews');
    expect(bannerTitle()).toBe('1 field needs your attention');
    expect(bannerLinkTexts()).toEqual(['Origin can be at most 100 characters']);
    expect(document.activeElement).toBe(bannerEl());
  });

  it('with a DUPLICATE name error, submitting again without a change sends nothing and lists the name error in the banner with focus on it', async () => {
    await duplicateName();

    await addToJournal();
    http.expectNone('/api/brews');
    expect(bannerTitle()).toBe('1 field needs your attention');
    expect(bannerLinkTexts()).toEqual([DUPLICATE_MESSAGE]);
    expect(document.activeElement).toBe(bannerEl());
  });

  it('with an origin TOO_LONG error, clearing Brew name and submitting lists the empty name and the origin error in order', async () => {
    await originTooLong();

    await (await field('#name')).setValue('');
    await addToJournal();

    http.expectNone('/api/brews');
    expect(bannerTitle()).toBe('2 fields need your attention');
    expect(bannerLinkTexts()).toEqual([
      'Enter a brew name',
      'Origin can be at most 100 characters',
    ]);
  });

  it('a 400 with an origin error and a methodId TOO_LONG error shows only the origin error, and the method field gets no error', async () => {
    await fillValid();
    await addToJournal();
    await answerSaveWithFieldErrors([
      { field: 'origin', code: 'TOO_LONG' },
      { field: 'methodId', code: 'TOO_LONG' },
    ]);

    expect(await (await fieldOf('origin')).getTextErrors()).toEqual([
      'Origin can be at most 100 characters',
    ]);
    expect(await (await fieldOf('method')).getTextErrors()).toEqual([]);
    expect(await (await (await fieldOf('method')).host()).hasClass('mat-form-field-invalid')).toBe(
      false,
    );
    expect(bannerTitle()).toBe('1 field needs your attention');
    expect(bannerLinkTexts()).toEqual(['Origin can be at most 100 characters']);
  });

  it('after the dropped methodId TOO_LONG pair, changing Origin and submitting sends the POST', async () => {
    await fillValid();
    await addToJournal();
    await answerSaveWithFieldErrors([
      { field: 'origin', code: 'TOO_LONG' },
      { field: 'methodId', code: 'TOO_LONG' },
    ]);
    expect(bannerTitle()).toBe('1 field needs your attention');

    await (await field('#origin')).setValue('Nyeri');
    await addToJournal();

    const request = http.expectOne('/api/brews');
    expect(request.request.body.origin).toBe('Nyeri');
    request.flush(SAVED, { status: 201, statusText: 'Created' });
  });

  const SERVER_FAILURE_TEXT =
    'The Brewlog server didn’t respond. Nothing was lost: your entry is still here, so you can try again.';
  const METHOD_GONE_MESSAGE = 'This method no longer exists. Choose another one.';

  async function methodGone(): Promise<void> {
    await fillValid();
    await addToJournal();
    await answerSaveWithFieldErrors([{ field: 'methodId', code: 'METHOD_NOT_FOUND' }]);
    http.expectOne('/api/methods').flush(METHODS);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function serverFailure(): Promise<void> {
    await fillValid();
    await addToJournal();
    http.expectOne('/api/brews').error(new ProgressEvent('error'));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('a POST that fails with status 0 sets no field error, shows the server banner, and keeps the fields enabled with their values', async () => {
    await serverFailure();

    expect(fixture.nativeElement.querySelector('mat-error')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.mat-form-field-invalid').length).toBe(0);
    expect(bannerTitle()).toBe('Couldn’t save your brew');
    expect(bannerEl()?.textContent).toContain(SERVER_FAILURE_TEXT);
    await expectKeptAfterFailure();
    expect(toaster.show).not.toHaveBeenCalled();
  });

  it('after a 500 shows the server banner with its text and keeps the values', async () => {
    await fillValid();
    await addToJournal();
    http.expectOne('/api/brews').flush({}, { status: 500, statusText: 'Internal Server Error' });
    fixture.detectChanges();

    expect(bannerTitle()).toBe('Couldn’t save your brew');
    expect(bannerEl()?.textContent).toContain(SERVER_FAILURE_TEXT);
    await expectKeptAfterFailure();
  });

  it('after a 400 without field errors shows the server banner with its text, sets no field error and keeps the values', async () => {
    await fillValid();
    await addToJournal();
    http.expectOne('/api/brews').flush({}, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('mat-error')).toBeNull();
    expect(bannerTitle()).toBe('Couldn’t save your brew');
    expect(bannerEl()?.textContent).toContain(SERVER_FAILURE_TEXT);
    await expectKeptAfterFailure();
    expect(saved).not.toHaveBeenCalled();
  });

  it('while the POST is unflushed the button reads Saving… with aria-busy and every input is disabled', async () => {
    await fillValid();
    await addToJournal();
    fixture.detectChanges();

    const busy: HTMLElement = fixture.nativeElement.querySelector('button[aria-busy="true"]');
    expect(busy.textContent).toContain('Saving…');
    await expectFormDisabled(true);
    http.expectOne('/api/brews').flush(SAVED, { status: 201, statusText: 'Created' });
  });

  it('a DUPLICATE answer shows the duplicate banner with its link, the name error and no method error, and keeps every value', async () => {
    await duplicateName();

    expect(bannerTitle()).toBe('Couldn’t save your changes');
    expect(bannerLinkTexts()).toEqual(['That brew name is already taken']);
    expect(await (await fieldOf('name')).getTextErrors()).toEqual([DUPLICATE_MESSAGE]);
    const select: HTMLElement = fixture.nativeElement.querySelector('[data-field="method"]');
    expect(select.querySelector('mat-error')).toBeNull();
    expect(select.querySelector('.mat-form-field-invalid')).toBeNull();
    expect(await (await field('#name')).getValue()).toBe('  kenyan morning ');
    expect(await (await field('#bean')).getValue()).toBe('AA Kiambu');
    expect(saved).not.toHaveBeenCalled();
  });

  it('a METHOD_NOT_FOUND answer reloads the methods once, shows Choose a method with its error and the method-gone banner, and keeps the other values', async () => {
    await methodGone();

    const select: HTMLElement = fixture.nativeElement.querySelector('[data-field="method"]');
    expect(select.textContent).toContain('Choose a method');
    expect(select.querySelector('mat-error')?.textContent?.trim()).toBe(METHOD_GONE_MESSAGE);
    expect(select.querySelector('.mat-form-field-invalid')).not.toBeNull();
    expect(bannerTitle()).toBe('Couldn’t save your brew');
    expect(bannerLinkTexts()).toEqual(['This method no longer exists']);
    expect(await (await field('#name')).getValue()).toBe('Kenyan Morning');
    expect(await (await field('#bean')).getValue()).toBe('AA Kiambu');
    expect(await (await field('#origin')).getValue()).toBe('Kenya');
    expect(saved).not.toHaveBeenCalled();
  });

  it('after a method is gone, choosing another method sends the POST with that method', async () => {
    await methodGone();
    await (
      await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
    ).clickOptions({ text: 'AeroPress' });
    await addToJournal();

    const request = http.expectOne('/api/brews');
    expect(request.request.body.methodId).toBe(4);
    request.flush(SAVED, { status: 201, statusText: 'Created' });
    expect(saved).toHaveBeenCalledWith(SAVED);
  });

  it('after a method is gone, choosing another method clears its error and the banner keeps it until the next submit', async () => {
    await methodGone();
    await (
      await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
    ).clickOptions({ text: 'AeroPress' });
    fixture.detectChanges();

    const select: HTMLElement = fixture.nativeElement.querySelector('[data-field="method"]');
    expect(select.querySelector('mat-error')).toBeNull();
    expect(select.querySelector('.mat-form-field-invalid')).toBeNull();
    expect(bannerTitle()).toBe('Couldn’t save your brew');
    expect(bannerLinkTexts()).toEqual(['This method no longer exists']);
  });

  it('after a server failure, changing a field keeps the server banner, and the next submit hides it and sends the change', async () => {
    await serverFailure();

    await (await field('#origin')).setValue('Kenya');
    fixture.detectChanges();
    expect(bannerTitle()).toBe('Couldn’t save your brew');

    await addToJournal();
    expect(bannerEl()).toBeNull();
    const request = http.expectOne('/api/brews');
    expect(request.request.body.origin).toBe('Kenya');
    request.flush(SAVED, { status: 201, statusText: 'Created' });
    expect(saved).toHaveBeenCalledWith(SAVED);
  });

  it('after a method is gone, Add to journal without choosing one sends nothing and lists the method error in the banner', async () => {
    await methodGone();
    await addToJournal();

    http.expectNone('/api/brews');
    expect(bannerTitle()).toBe('1 field needs your attention');
    expect(bannerLinkTexts()).toEqual([METHOD_GONE_MESSAGE]);
  });

  it('after a server failure, a cleared Brew name and Add to journal sends nothing, lists the name error and drops the server banner', async () => {
    await serverFailure();

    await (await field('#name')).setValue('');
    await addToJournal();

    http.expectNone('/api/brews');
    expect(bannerTitle()).toBe('1 field needs your attention');
    expect(bannerLinkTexts()).toEqual(['Enter a brew name']);
    expect(fixture.nativeElement.textContent).not.toContain(SERVER_FAILURE_TEXT);
  });

  // Unsaved changes (R21)

  async function cancelWithNameChanged(): Promise<void> {
    await (await field('#name')).setValue('K');
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
    fixture.detectChanges();
  }

  function footText(): string {
    return fixture.nativeElement.querySelector('footer.foot')?.textContent ?? '';
  }

  function discardText(): HTMLElement | null {
    return fixture.nativeElement.querySelector('footer.foot .discard-text');
  }

  function cancelButton(): HTMLButtonElement {
    return fixture.nativeElement.querySelector('footer.foot button.btn-secondary');
  }

  it('Cancel with a changed name asks Discard changes? with Keep editing and Discard, and focuses the prompt text', async () => {
    await cancelWithNameChanged();

    expect(await loader.hasHarness(MatButtonHarness.with({ text: 'Cancel' }))).toBe(false);
    expect(await loader.hasHarness(MatButtonHarness.with({ text: 'Add to journal' }))).toBe(false);
    expect(await loader.hasHarness(MatButtonHarness.with({ text: 'Keep editing' }))).toBe(true);
    expect(await loader.hasHarness(MatButtonHarness.with({ text: 'Discard' }))).toBe(true);
    expect(closed).not.toHaveBeenCalled();
    expect(discardText()?.textContent?.trim()).toBe('Discard changes?');
    expect(discardText()?.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(discardText());
  });

  it('Discard after the prompt emits closed once and sends no request', async () => {
    await cancelWithNameChanged();

    await (await loader.getHarness(MatButtonHarness.with({ text: 'Discard' }))).click();

    expect(closed).toHaveBeenCalledTimes(1);
    http.expectNone('/api/brews');
  });

  it('Keep editing hides the prompt, shows Cancel and Add to journal again, keeps the name and emits nothing', async () => {
    await cancelWithNameChanged();

    await (await loader.getHarness(MatButtonHarness.with({ text: 'Keep editing' }))).click();
    fixture.detectChanges();

    expect(discardText()).toBeNull();
    expect(await loader.hasHarness(MatButtonHarness.with({ text: 'Cancel' }))).toBe(true);
    expect(await loader.hasHarness(MatButtonHarness.with({ text: 'Add to journal' }))).toBe(true);
    expect(await (await field('#name')).getValue()).toBe('K');
    expect(closed).not.toHaveBeenCalled();
  });

  it('after Esc in a changed Origin, Keep editing focuses Origin, and Esc in Origin asks Discard changes? with focus on the prompt', async () => {
    await (await field('#origin')).setValue('Kenya Peaberry');
    await (await field('#origin')).focus();
    await (await (await field('#origin')).host()).sendKeys(TestKey.ESCAPE);
    fixture.detectChanges();
    expect(discardText()).not.toBeNull();
    expect(document.activeElement).toBe(discardText());

    await (await loader.getHarness(MatButtonHarness.with({ text: 'Keep editing' }))).click();
    fixture.detectChanges();

    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('#origin'));
    expect((document.activeElement as HTMLInputElement).value).toBe('Kenya Peaberry');
  });

  it('after Keep editing, Cancel focuses the new Cancel button', async () => {
    await (await field('#name')).setValue('K');
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).focus();
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Keep editing' }))).click();
    fixture.detectChanges();

    expect(document.activeElement).toBe(cancelButton());
    expect(cancelButton().textContent?.trim()).toBe('Cancel');
  });

  it('after × with changes, Keep editing focuses ×', async () => {
    await (await field('#name')).setValue('K');
    const close = await loader.getHarness(
      MatButtonHarness.with({ selector: 'button[aria-label="Close without saving"]' }),
    );
    await close.focus();
    await close.click();
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Keep editing' }))).click();
    fixture.detectChanges();

    expect(document.activeElement).toBe(
      fixture.nativeElement.querySelector('button[aria-label="Close without saving"]'),
    );
  });

  it('an untouched form closes at once from Cancel, × or Esc, with no Discard changes? prompt', async () => {
    const actions: (() => Promise<void>)[] = [
      async () => (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click(),
      async () =>
        (
          await loader.getHarness(
            MatButtonHarness.with({ selector: 'button[aria-label="Close without saving"]' }),
          )
        ).click(),
      async () => (await (await field('#name')).host()).sendKeys(TestKey.ESCAPE),
    ];
    for (const act of actions) {
      mount();
      await act();
      fixture.detectChanges();

      expect(closed).toHaveBeenCalledTimes(1);
      expect(footText()).not.toContain('Discard changes?');
    }
  });

  it('after only the rating changed, Esc asks Discard changes? and emits nothing', async () => {
    radios()[4].click();
    fixture.detectChanges();
    await (await (await field('#name')).host()).sendKeys(TestKey.ESCAPE);
    fixture.detectChanges();

    expect(footText()).toContain('Discard changes?');
    expect(closed).not.toHaveBeenCalled();
  });

  it('Esc pressed on the prompt text keeps the prompt, emits nothing, and Keep editing still focuses Origin', async () => {
    await (await field('#origin')).setValue('Kenya Peaberry');
    await (await field('#origin')).focus();
    await (await (await field('#origin')).host()).sendKeys(TestKey.ESCAPE);
    fixture.detectChanges();

    discardText()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(discardText()).not.toBeNull();
    expect(closed).not.toHaveBeenCalled();

    await (await loader.getHarness(MatButtonHarness.with({ text: 'Keep editing' }))).click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('#origin'));
  });

  it('a second click on the busy Saving button sends no second POST and emits saved once', async () => {
    await fillValid();
    await addToJournal();
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Saving…' }))).click();
    fixture.detectChanges();

    const request = http.expectOne('/api/brews');
    request.flush(SAVED, { status: 201, statusText: 'Created' });
    fixture.detectChanges();

    expect(saved).toHaveBeenCalledTimes(1);
    expect(saved).toHaveBeenCalledWith(SAVED);
  });

  describe('Manage methods…', () => {
    it('choosing "Manage methods…" emits manageMethods once and leaves the method empty and the form open', async () => {
      const manage = vi.fn();
      form.manageMethods.subscribe(() => manage());
      const method = await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }));

      await method.clickOptions({ text: 'Manage methods…' });

      expect(manage).toHaveBeenCalledTimes(1);
      expect(form.form.controls.methodId.value).toBeNull();
      expect(closed).not.toHaveBeenCalled();
    });

    it('after Pour Over is chosen, choosing "Manage methods…" keeps Pour Over as the method', async () => {
      const manage = vi.fn();
      form.manageMethods.subscribe(() => manage());
      const method = await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }));
      await method.clickOptions({ text: 'Pour Over' });

      await method.clickOptions({ text: 'Manage methods…' });

      expect(manage).toHaveBeenCalledTimes(1);
      expect(form.form.controls.methodId.value).toBe(2);
    });

    it('choosing a method never emits manageMethods', async () => {
      const manage = vi.fn();
      form.manageMethods.subscribe(() => manage());
      const method = await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }));
      await method.clickOptions({ text: 'Pour Over' });
      await method.clickOptions({ text: 'AeroPress' });

      expect(manage).not.toHaveBeenCalled();
    });
  });

  describe('methods from MethodStore (R40)', () => {
    // the rows of the opened method select: the options without the class add
    async function methodRows(): Promise<string[]> {
      const select = await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }));
      await select.open();
      const rows: string[] = [];
      for (const option of await select.getOptions()) {
        if (!(await (await option.host()).hasClass('add'))) rows.push(await option.getText());
      }
      return rows;
    }

    it('a reloaded list reaches the open form: its method rows are the reloaded ones, and Moka Pot stays selected (R40)', async () => {
      const select = await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }));
      await select.clickOptions({ text: 'Moka Pot' });
      seedMethods([...METHODS.slice(0, 6), method(7, 'Chemex', 'pour-over'), METHODS[6]]);
      fixture.detectChanges();

      expect(await methodRows()).toEqual([
        'AeroPress',
        'Chemex',
        'Cold Brew',
        'Espresso',
        'French Press',
        'Moka Pot',
        'Pour Over',
        'Other',
      ]);
      expect(await select.getValueText()).toBe('Moka Pot');
    });

    it('when the reload answers 503, the open form keeps its method rows and Moka Pot stays selected (R40)', async () => {
      const select = await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }));
      await select.clickOptions({ text: 'Moka Pot' });
      TestBed.inject(MethodStore).load();
      TestBed.inject(HttpTestingController)
        .expectOne('/api/methods')
        .flush({}, { status: 503, statusText: 'Service Unavailable' });
      fixture.detectChanges();

      expect(await methodRows()).toEqual([
        'AeroPress',
        'Cold Brew',
        'Espresso',
        'French Press',
        'Moka Pot',
        'Pour Over',
        'Other',
      ]);
      expect(await select.getValueText()).toBe('Moka Pot');
    });
  });

  describe('quick-add', () => {
    // every test answers POST /api/methods through this
    async function answerMethodPost(body: object | null, status: number): Promise<void> {
      const request = http.expectOne(POST_METHOD);
      if (status === 0) request.error(new ProgressEvent('error'));
      else request.flush(body, { status, statusText: String(status) });
      fixture.detectChanges();
      await fixture.whenStable();
    }

    async function chooseAddNew(): Promise<void> {
      await (
        await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
      ).clickOptions({ text: 'Add new method…' });
    }

    async function typeNew(name: string): Promise<void> {
      await (await field('#new-method')).setValue(name);
    }

    async function addButton(): Promise<MatButtonHarness> {
      return loader.getHarness(MatButtonHarness.with({ ancestor: '.add-method', text: 'Add' }));
    }

    async function cancelButton(): Promise<MatButtonHarness> {
      return loader.getHarness(MatButtonHarness.with({ ancestor: '.add-method', text: 'Cancel' }));
    }

    async function addBoxErrors(): Promise<string[]> {
      return (
        await loader.getHarness(MatFormFieldHarness.with({ ancestor: '.add-method' }))
      ).getTextErrors();
    }

    function addBoxInvalid(): boolean {
      return (
        fixture.nativeElement
          .querySelector('.add-method .mat-mdc-form-field')
          ?.classList.contains('mat-form-field-invalid') ?? false
      );
    }

    it('saves the typed method, selects it and keeps the other values', async () => {
      await fillValidExcept('method');
      await chooseAddNew();
      await typeNew('Chemex');
      await (await addButton()).click();

      const request = http.expectOne(POST_METHOD);
      expect(request.request.body).toEqual({ name: 'Chemex' });
      request.flush(CHEMEX, { status: 201, statusText: 'Created' });
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(
        await (
          await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
        ).getValueText(),
      ).toBe('Chemex');
      expect(await (await field('#name')).getValue()).toBe('Kenyan Morning');
      expect(await (await field('#bean')).getValue()).toBe('AA Kiambu');
      expect(
        await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Light' }))).isChecked(),
      ).toBe(true);
      expect(fixture.nativeElement.textContent).toContain('5 of 5');
    });

    it('Cancel returns to the select with its previous value and focuses it', async () => {
      await fillValid();
      await chooseAddNew();

      await (await cancelButton()).click();
      await fixture.whenStable();

      expect(
        await (
          await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
        ).getValueText(),
      ).toBe('Pour Over');
      expect(await loader.getHarnessOrNull(MatInputHarness.with({ selector: '#new-method' }))).toBe(
        null,
      );
      expect(document.activeElement).toBe(el('#method-btn'));
    });

    it('an empty name shows "Enter a method name" with the alert icon and sends nothing, and a typed name clears it', async () => {
      await chooseAddNew();
      expect(addBoxInvalid()).toBe(false);

      await (await addButton()).click();

      expect(await addBoxErrors()).toEqual(['Enter a method name']);
      expect(
        fixture.nativeElement
          .querySelector('.add-method mat-error mat-icon')
          ?.getAttribute('svgicon'),
      ).toBe('alert');
      expect(addBoxInvalid()).toBe(true);
      http.expectNone(POST_METHOD);

      await typeNew('Chemex');
      await (await addButton()).click();

      expect(addBoxInvalid()).toBe(false);
      expect(await addBoxErrors()).toEqual([]);
      await answerMethodPost(CHEMEX, 201);
    });

    it('"pour over" shows "“Pour Over” already exists." and sends nothing', async () => {
      await chooseAddNew();
      await typeNew('pour over');

      await (await addButton()).click();

      expect(await addBoxErrors()).toEqual(['“Pour Over” already exists.']);
      expect(addBoxInvalid()).toBe(true);
      http.expectNone(POST_METHOD);
    });

    it('a name of 51 characters shows "Method name can be at most 50 characters" and sends nothing', async () => {
      await chooseAddNew();
      await typeNew('a'.repeat(51));

      await (await addButton()).click();

      expect(await addBoxErrors()).toEqual(['Method name can be at most 50 characters']);
      expect(addBoxInvalid()).toBe(true);
      http.expectNone(POST_METHOD);
    });

    it('a 503 shows "Couldn’t save the method. Try again." and keeps the typed name', async () => {
      await chooseAddNew();
      await typeNew('Chemex');
      await (await addButton()).click();

      await answerMethodPost(null, 503);

      expect(await addBoxErrors()).toEqual(['Couldn’t save the method. Try again.']);
      expect(addBoxInvalid()).toBe(true);
      expect(await (await field('#new-method')).getValue()).toBe('Chemex');
    });

    it.each([
      ['a 400 with no errors', 400, {}],
      ['a 422 INVALID_BODY', 422, { status: 422, code: 'INVALID_BODY', field: 'name' }],
    ])(
      'after %s the box shows "Couldn’t save the method. Try again.", stays open and the form shows no banner',
      async (_label, status, body) => {
        await fillValidExcept('method');
        await chooseAddNew();
        await typeNew('Chemex');
        await (await addButton()).click();

        await answerMethodPost(body, status);

        expect(await addBoxErrors()).toEqual(['Couldn’t save the method. Try again.']);
        expect(addBoxInvalid()).toBe(true);
        expect(await (await field('#new-method')).getValue()).toBe('Chemex');
        expect(fixture.nativeElement.querySelector('.add-method')).not.toBeNull();
        expect(bannerEl()).toBeNull();
      },
    );

    it('a DUPLICATE for a name the local list lacks shows "“pour over” already exists."', async () => {
      seedMethods(METHODS.filter((m) => m.id !== 2));
      fixture.detectChanges();
      await chooseAddNew();
      await typeNew('pour over');
      await (await addButton()).click();

      await answerMethodPost({ errors: [{ field: 'name', code: 'DUPLICATE' }] }, 400);

      expect(await addBoxErrors()).toEqual(['“pour over” already exists.']);
    });

    it('after the error, Cancel and choosing "Add new method…" again show a clean box', async () => {
      await chooseAddNew();
      await (await addButton()).click();
      expect(addBoxInvalid()).toBe(true);

      await (await cancelButton()).click();
      await chooseAddNew();

      expect(addBoxInvalid()).toBe(false);
      expect(await addBoxErrors()).toEqual([]);
    });

    it('with the method invalid, Cancel after choosing "Add new method…" shows the method error again', async () => {
      await addToJournal();

      await chooseAddNew();
      expect(fixture.nativeElement.querySelector('.add-method')).not.toBeNull();
      await (await cancelButton()).click();

      const method = await fieldOf('method');
      expect(await method.getTextErrors()).toEqual(['Choose a brew method']);
      expect(
        fixture.nativeElement
          .querySelector('[data-field="method"] .mat-mdc-form-field')
          ?.classList.contains('mat-form-field-invalid'),
      ).toBe(true);
    });

    function el<T extends HTMLElement = HTMLElement>(selector: string): T | null {
      return fixture.nativeElement.querySelector(selector);
    }

    function addEl(): HTMLButtonElement {
      return el<HTMLButtonElement>('.add-method button[matbutton="filled"]')!;
    }

    function boxCancelEl(): HTMLButtonElement {
      return el<HTMLButtonElement>('.add-method button[matbutton="text"]')!;
    }

    function footCancelEl(): HTMLButtonElement {
      return el<HTMLButtonElement>('footer.foot button.btn-secondary')!;
    }

    function closeEl(): HTMLButtonElement {
      return el<HTMLButtonElement>('button[aria-label="Close without saving"]')!;
    }

    function primaryEl(): HTMLButtonElement {
      return el<HTMLButtonElement>('footer.foot button[matbutton="filled"]')!;
    }

    function newMethodEl(): HTMLInputElement {
      return el<HTMLInputElement>('#new-method')!;
    }

    function ariaDisabled(button: HTMLElement): boolean {
      return button.getAttribute('aria-disabled') === 'true';
    }

    // Add saving: the box's Add, the form's primary, the box's and the foot's Cancel and × are checked
    async function startAddSaving(): Promise<void> {
      await fillValid();
      await chooseAddNew();
      await typeNew('Chemex');
      addEl().click();
      fixture.detectChanges();
    }

    // Add saving with "Discard changes?" already open: the prompt came from the box's Cancel
    async function startAddSavingWithPrompt(): Promise<void> {
      await fillValid();
      await chooseAddNew();
      await typeNew('Chemex');
      footCancelEl().click();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('footer.foot').textContent).toContain(
        'Discard changes?',
      );
      addEl().click();
      fixture.detectChanges();
    }

    // Esc on a box control: dispatched there, and whether it bubbles up to the BrewForm host
    function escapeOn(target: HTMLElement): { event: KeyboardEvent; reachedForm: Mock } {
      const reachedForm = vi.fn();
      fixture.nativeElement.addEventListener('keydown', reachedForm);
      const event = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      });
      target.dispatchEvent(event);
      fixture.nativeElement.removeEventListener('keydown', reachedForm);
      fixture.detectChanges();
      return { event, reachedForm };
    }

    // the form untouched: not closed, no "Discard changes?", the name kept
    async function expectFormUntouched(): Promise<void> {
      expect(closed).not.toHaveBeenCalled();
      expect(footText()).not.toContain('Discard changes?');
      expect(await (await field('#name')).getValue()).toBe('Kenyan Morning');
    }

    async function expectBoxClosedOnPourOver(): Promise<void> {
      expect(el('.add-method')).toBeNull();
      expect(
        await (
          await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
        ).getValueText(),
      ).toBe('Pour Over');
      await fixture.whenStable();
      expect(document.activeElement).toBe(el('#method-btn'));
    }

    it('Esc in the quick-add name closes the box, keeps the form and focuses the method select', async () => {
      await fillValid();
      await chooseAddNew();
      await typeNew('Chem');

      const { event, reachedForm } = escapeOn(newMethodEl());

      await expectBoxClosedOnPourOver();
      expect(event.defaultPrevented).toBe(true);
      expect(reachedForm).not.toHaveBeenCalled();
      await expectFormUntouched();
      http.expectNone(POST_METHOD);
    });

    it('Esc on the quick-add Add closes the box, keeps the form and focuses the method select', async () => {
      await fillValid();
      await chooseAddNew();
      await typeNew('Chem');

      const { event, reachedForm } = escapeOn(addEl());

      await expectBoxClosedOnPourOver();
      expect(event.defaultPrevented).toBe(true);
      expect(reachedForm).not.toHaveBeenCalled();
      await expectFormUntouched();
      http.expectNone(POST_METHOD);
    });

    it('Esc on the quick-add Cancel closes the box, keeps the form and focuses the method select', async () => {
      await fillValid();
      await chooseAddNew();

      const { event, reachedForm } = escapeOn(boxCancelEl());

      await expectBoxClosedOnPourOver();
      expect(event.defaultPrevented).toBe(true);
      expect(reachedForm).not.toHaveBeenCalled();
      await expectFormUntouched();
      http.expectNone(POST_METHOD);
    });

    it('Esc on the quick-add Add does nothing while quick-add Add saves', async () => {
      await startAddSaving();

      try {
        const { event, reachedForm } = escapeOn(addEl());

        expect(el('.add-method')).not.toBeNull();
        expect(newMethodEl().value).toBe('Chemex');
        expect(el('#method-btn')).toBeNull();
        expect(event.defaultPrevented).toBe(true);
        expect(reachedForm).not.toHaveBeenCalled();
        await expectFormUntouched();
      } finally {
        // answer the open POST even when an assertion fails, so no later test sees it
        await answerMethodPost(CHEMEX, 201);
      }
    });

    it('Esc on the quick-add Cancel does nothing while the brew form saves', async () => {
      await fillValid();
      await chooseAddNew();
      await typeNew('Chemex');
      primaryEl().click();
      fixture.detectChanges();

      try {
        const { reachedForm } = escapeOn(boxCancelEl());

        expect(el('.add-method')).not.toBeNull();
        expect(newMethodEl().value).toBe('Chemex');
        expect(reachedForm).not.toHaveBeenCalled();
        expect(closed).not.toHaveBeenCalled();
      } finally {
        // answer the open PATCH/POST of the brew form even when an assertion fails
        http.expectOne('/api/brews').flush(SAVED, { status: 201, statusText: 'Created' });
      }
    });

    it('while quick-add Add saves, Add is busy, its input is disabled and every other button is blocked', async () => {
      await startAddSaving();

      expect(addEl().getAttribute('aria-busy')).toBe('true');
      expect(ariaDisabled(addEl())).toBe(true);
      expect(addEl().hasAttribute('disabled')).toBe(false);
      expect(addEl().textContent?.trim()).toBe('Add');
      expect(addEl().querySelector('span.spinner')).toBeNull();

      expect(newMethodEl().disabled).toBe(true);
      expect(newMethodEl().value).toBe('Chemex');

      expect(primaryEl().textContent?.trim()).toBe('Add to journal');
      expect(ariaDisabled(primaryEl())).toBe(true);
      expect(primaryEl().getAttribute('tabindex')).toBe('-1');
      expect(primaryEl().hasAttribute('aria-busy')).toBe(false);

      for (const button of [boxCancelEl(), footCancelEl(), closeEl()]) {
        expect(ariaDisabled(button)).toBe(true);
        expect(button.getAttribute('tabindex')).toBe('-1');
        expect(button.hasAttribute('aria-busy')).toBe(false);
      }

      await answerMethodPost(CHEMEX, 201);
    });

    it('when quick-add Add answers 201, the select shows Chemex and the blocked buttons are enabled again', async () => {
      await startAddSaving();

      await answerMethodPost(CHEMEX, 201);
      fixture.detectChanges();

      expect(
        await (
          await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
        ).getValueText(),
      ).toBe('Chemex');
      expect(ariaDisabled(primaryEl())).toBe(false);
      expect(primaryEl().getAttribute('tabindex')).toBe('0');
      expect(ariaDisabled(footCancelEl())).toBe(false);
      expect(footCancelEl().getAttribute('tabindex')).toBe('0');
      expect(ariaDisabled(closeEl())).toBe(false);
      expect(closeEl().getAttribute('tabindex')).toBe('0');
    });

    it('a second click on quick-add Add or on the primary sends nothing while the method saves', async () => {
      await startAddSaving();

      addEl().click();
      primaryEl().click();
      fixture.detectChanges();

      http.expectNone('/api/brews');
      await answerMethodPost(CHEMEX, 201);
    });

    it('when quick-add Add fails with 503, the error shows, Add is enabled again and the input keeps Chemex and has focus', async () => {
      await startAddSaving();

      await answerMethodPost(null, 503);

      expect(await addBoxErrors()).toEqual(['Couldn’t save the method. Try again.']);
      expect(addEl().hasAttribute('aria-busy')).toBe(false);
      expect(ariaDisabled(addEl())).toBe(false);
      expect(newMethodEl().disabled).toBe(false);
      expect(newMethodEl().value).toBe('Chemex');
      expect(document.activeElement).toBe(newMethodEl());
      expect(ariaDisabled(primaryEl())).toBe(false);
    });

    it('while quick-add Add saves, Add to journal is blocked and sends no method request', async () => {
      await fillValid();
      await chooseAddNew();
      await typeNew('Chemex');
      primaryEl().click();
      fixture.detectChanges();

      expect(ariaDisabled(addEl())).toBe(true);
      expect(addEl().getAttribute('tabindex')).toBe('-1');
      expect(addEl().hasAttribute('aria-busy')).toBe(false);
      addEl().click();

      http.expectNone(POST_METHOD);
      http.expectOne('/api/brews').flush(SAVED, { status: 201, statusText: 'Created' });
    });

    it('while quick-add Add saves, Cancel, × and Esc do nothing, and Discard changes? does not open', async () => {
      await startAddSaving();

      boxCancelEl().click();
      footCancelEl().click();
      closeEl().click();
      fixture.nativeElement.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      fixture.detectChanges();

      expect(el('.add-method')).not.toBeNull();
      expect(newMethodEl().value).toBe('Chemex');
      expect(closed).not.toHaveBeenCalled();
      expect(fixture.nativeElement.querySelector('footer.foot').textContent).not.toContain(
        'Discard changes?',
      );

      await answerMethodPost(CHEMEX, 201);
      footCancelEl().click();
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('footer.foot').textContent).toContain(
        'Discard changes?',
      );
    });

    // with the prompt open, Discard and Keep editing are the foot's two buttons
    it('with the prompt open, when quick-add Add answers 201, Discard and Keep editing work again and Chemex is selected', async () => {
      await startAddSavingWithPrompt();

      await answerMethodPost(CHEMEX, 201);

      expect(ariaDisabled(primaryEl())).toBe(false);
      expect(primaryEl().getAttribute('tabindex')).toBe('0');
      expect(ariaDisabled(footCancelEl())).toBe(false);
      expect(footCancelEl().getAttribute('tabindex')).toBe('0');

      footCancelEl().click();
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('footer.foot').textContent).not.toContain(
        'Discard changes?',
      );
      expect(closed).not.toHaveBeenCalled();
      expect(
        await (
          await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
        ).getValueText(),
      ).toBe('Chemex');
    });

    it('with the prompt open, when quick-add Add fails with 503, Discard and Keep editing are enabled again and Discard closes the form', async () => {
      await startAddSavingWithPrompt();

      await answerMethodPost(null, 503);

      expect(ariaDisabled(primaryEl())).toBe(false);
      expect(ariaDisabled(footCancelEl())).toBe(false);
      expect(footCancelEl().getAttribute('tabindex')).toBe('0');
      expect(primaryEl().getAttribute('tabindex')).toBe('0');
      primaryEl().click();

      expect(closed).toHaveBeenCalledTimes(1);
    });

    it('with the prompt open, while quick-add Add saves, Discard and Keep editing are blocked and not focusable', async () => {
      await startAddSavingWithPrompt();

      try {
        expect(ariaDisabled(primaryEl())).toBe(true);
        expect(primaryEl().getAttribute('tabindex')).toBe('-1');
        expect(primaryEl().hasAttribute('disabled')).toBe(false);
        expect(primaryEl().hasAttribute('aria-busy')).toBe(false);
        expect(ariaDisabled(footCancelEl())).toBe(true);
        expect(footCancelEl().getAttribute('tabindex')).toBe('-1');
        expect(footCancelEl().hasAttribute('disabled')).toBe(false);
        expect(footCancelEl().hasAttribute('aria-busy')).toBe(false);
      } finally {
        // answer the open POST even when an assertion fails, so no later test sees it
        await answerMethodPost(CHEMEX, 201);
      }
    });

    it('with the prompt open, while quick-add Add saves, Discard and Keep editing do nothing and send no second POST', async () => {
      await startAddSavingWithPrompt();

      try {
        primaryEl().click();
        footCancelEl().click();
        fixture.detectChanges();

        expect(closed).not.toHaveBeenCalled();
        expect(fixture.nativeElement.querySelector('footer.foot').textContent).toContain(
          'Discard changes?',
        );
        expect(newMethodEl().value).toBe('Chemex');
      } finally {
        // answerMethodPost's expectOne fails here if a second POST /api/methods was sent
        await answerMethodPost(CHEMEX, 201);
      }
    });

    it('when quick-add Add fails with 503, the box Cancel is enabled again and closes the box', async () => {
      await startAddSaving();

      await answerMethodPost(null, 503);

      expect(ariaDisabled(boxCancelEl())).toBe(false);
      await (await cancelButton()).click();

      expect(el('.add-method')).toBeNull();
    });

    it('while the form saves, quick-add Add is blocked and the box Cancel does nothing', async () => {
      await fillValid();
      await chooseAddNew();
      await typeNew('Chemex');
      primaryEl().click();
      fixture.detectChanges();

      expect(ariaDisabled(boxCancelEl())).toBe(true);
      expect(boxCancelEl().getAttribute('tabindex')).toBe('-1');
      expect(boxCancelEl().hasAttribute('aria-busy')).toBe(false);
      expect(newMethodEl().disabled).toBe(true);
      expect(newMethodEl().value).toBe('Chemex');

      boxCancelEl().click();
      fixture.detectChanges();

      expect(el('.add-method')).not.toBeNull();
      expect(newMethodEl().value).toBe('Chemex');
      expect(el('#method-btn')).toBeNull();

      http.expectOne('/api/brews').flush(SAVED, { status: 201, statusText: 'Created' });
    });

    it('when the form save fails with 503, the box Cancel is enabled again and closes the box', async () => {
      await fillValid();
      await chooseAddNew();
      await typeNew('Chemex');
      primaryEl().click();
      fixture.detectChanges();

      http.expectOne('/api/brews').flush({}, { status: 503, statusText: 'Service Unavailable' });
      fixture.detectChanges();

      expect(ariaDisabled(boxCancelEl())).toBe(false);
      expect(boxCancelEl().getAttribute('tabindex')).toBe('0');
      expect(newMethodEl().disabled).toBe(false);
      expect(newMethodEl().value).toBe('Chemex');

      await (await cancelButton()).click();

      expect(el('.add-method')).toBeNull();
      expect(
        await (
          await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
        ).getValueText(),
      ).toBe('Pour Over');
    });
  });

  it('focusMethodSelect() puts the focus on the method select (R66)', () => {
    mount();

    form.focusMethodSelect();

    expect(document.activeElement).toBe(
      fixture.nativeElement.querySelector('mat-select#method-btn'),
    );
  });
});

// BREW-35: edit mode, the brew-gone state, and the busy and error states of an edit

const KENYAN: Brew = {
  id: 7,
  name: 'Kenyan Morning',
  beanName: 'AA Kiambu',
  origin: 'Kenya',
  method: { id: 2, name: 'Pour Over', iconKey: 'pour-over' },
  roast: 'LIGHT',
  rating: 5,
  brewDate: '2026-10-28',
  notes: 'Bright',
};

const KENYAN_RATED_FOUR: Brew = { ...KENYAN, rating: 4 };

@Component({
  imports: [BrewForm],
  template: `
    <app-brew-form
      mode="edit"
      [brew]="brew"
      (saved)="saved($event)"
      (closed)="closed()"
      (stale)="stale()"
    />
  `,
})
class EditHost {
  readonly brew = KENYAN;
  readonly saved = vi.fn();
  readonly closed = vi.fn();
  readonly stale = vi.fn();
}

describe('BrewForm in edit mode', () => {
  let fixture: ComponentFixture<EditHost>;
  let host: EditHost;
  let loader: HarnessLoader;
  let http: HttpTestingController;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 1, 9, 0));
    TestBed.configureTestingModule({
      imports: [EditHost],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideDateFnsAdapter(BREWLOG_DATE_FORMATS),
        { provide: MAT_DATE_LOCALE, useValue: enGB },
        { provide: Toaster, useValue: { show: vi.fn() } },
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    seedMethods();
    fixture = TestBed.createComponent(EditHost);
    host = fixture.componentInstance;
    fixture.detectChanges();
    loader = TestbedHarnessEnvironment.loader(fixture);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  function text(): string {
    return fixture.nativeElement.textContent;
  }

  function radios(): HTMLInputElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.rating-input input[type="radio"]'));
  }

  async function field(selector: string): Promise<MatInputHarness> {
    return loader.getHarness(MatInputHarness.with({ selector }));
  }

  async function button(label: string): Promise<MatButtonHarness> {
    return loader.getHarness(MatButtonHarness.with({ text: label }));
  }

  function primary(): HTMLButtonElement {
    return fixture.nativeElement.querySelector('button[matbutton="filled"]');
  }

  async function saveChanges(): Promise<void> {
    await (await button('Save changes')).click();
    fixture.detectChanges();
  }

  function bannerEl(): HTMLElement | null {
    return fixture.nativeElement.querySelector('.banner-error');
  }

  function bannerTitle(): string {
    return bannerEl()?.querySelector('strong')?.textContent?.trim() ?? '';
  }

  function bannerLinkTexts(): string[] {
    return Array.from(bannerEl()?.querySelectorAll('a') ?? []).map((link) =>
      (link.textContent ?? '').trim(),
    );
  }

  function changeRatingToFour(): void {
    radios()[3].click();
    fixture.detectChanges();
  }

  async function brewGone(): Promise<void> {
    changeRatingToFour();
    await saveChanges();
    http
      .expectOne('/api/brews/7')
      .flush({ code: 'BREW_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
  }

  it('edit mode titles the form Edit brew, prefills every field and offers Save changes, with no date help and no Last edited', async () => {
    expect(fixture.nativeElement.querySelector('h2').textContent).toContain('Edit brew');
    expect(await (await field('#name')).getValue()).toBe('Kenyan Morning');
    expect(await (await field('#bean')).getValue()).toBe('AA Kiambu');
    expect(await (await field('#origin')).getValue()).toBe('Kenya');
    expect(
      await (
        await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
      ).getValueText(),
    ).toBe('Pour Over');
    expect(
      await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Light' }))).isChecked(),
    ).toBe(true);
    expect(text()).toContain('5 of 5');
    expect(
      await (
        await loader.getHarness(MatDatepickerInputHarness.with({ selector: '#date' }))
      ).getValue(),
    ).toBe('28 Oct 2026');
    expect(fixture.nativeElement.querySelector('[data-field="date"] .field-help')).toBeNull();
    expect(text()).not.toContain('Last edited');
    expect(primary().textContent).toContain('Save changes');
  });

  it('Save changes after a rating change sends a PATCH with only the rating and emits saved on 200', async () => {
    changeRatingToFour();
    await saveChanges();

    const request = http.expectOne('/api/brews/7');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ rating: 4 });
    request.flush(KENYAN_RATED_FOUR);
    fixture.detectChanges();

    expect(host.saved).toHaveBeenCalledTimes(1);
    expect(host.saved).toHaveBeenCalledWith(KENYAN_RATED_FOUR);
  });

  it('emptied tasting notes send a PATCH with notes null', async () => {
    await (await field('#notes')).setValue('');
    await saveChanges();

    expect(http.expectOne('/api/brews/7').request.body).toEqual({ notes: null });
  });

  it('a PATCH answered 404 shows the brew-gone state, emits stale and keeps the edited values', async () => {
    await brewGone();

    expect(host.stale).toHaveBeenCalledTimes(1);
    expect(text()).toContain('This brew no longer exists');
    expect(text()).toContain(
      'It may have been deleted in another tab. Your changes are still here: save them as a new brew, or close.',
    );
    await button('Close');
    await button('Save as new brew');
    expect(text()).toContain('4 of 5');
    expect(host.saved).not.toHaveBeenCalled();
  });

  it('Save as new brew in the brew-gone state POSTs all current values and emits saved on 201', async () => {
    await brewGone();
    await (await button('Save as new brew')).click();

    const request = http.expectOne('/api/brews');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'Kenyan Morning',
      beanName: 'AA Kiambu',
      origin: 'Kenya',
      methodId: 2,
      roast: 'LIGHT',
      rating: 4,
      brewDate: '2026-10-28',
      notes: 'Bright',
    });
    const created = { ...KENYAN_RATED_FOUR, id: 9 };
    request.flush(created, { status: 201, statusText: 'Created' });
    fixture.detectChanges();

    expect(host.saved).toHaveBeenCalledTimes(1);
    expect(host.saved).toHaveBeenCalledWith(created);
  });

  it('Close in the brew-gone state emits closed at once, without Discard changes?', async () => {
    await brewGone();
    await (await button('Close')).click();

    expect(host.closed).toHaveBeenCalledTimes(1);
    expect(text()).not.toContain('Discard changes?');
  });

  it('Save as new brew answering 400 DUPLICATE on name shows the duplicate-name state', async () => {
    await brewGone();
    await (await button('Save as new brew')).click();
    http
      .expectOne('/api/brews')
      .flush(
        { errors: [{ field: 'name', code: 'DUPLICATE' }] },
        { status: 400, statusText: 'Bad Request' },
      );
    fixture.detectChanges();

    expect(bannerTitle()).toBe('Couldn’t save your changes');
    expect(bannerLinkTexts()).toEqual(['That brew name is already taken']);
    expect(host.saved).not.toHaveBeenCalled();
  });

  it('while the PATCH is unflushed the primary is busy, Brew name is disabled, and a second click sends no second PATCH', async () => {
    changeRatingToFour();
    await saveChanges();

    expect(primary().textContent).toContain('Saving…');
    expect(primary().getAttribute('aria-busy')).toBe('true');
    expect(primary().getAttribute('aria-disabled')).toBe('true');
    expect(await (await field('#name')).isDisabled()).toBe(true);

    await (await button('Saving…')).click();
    fixture.detectChanges();

    http.expectOne('/api/brews/7').flush(KENYAN_RATED_FOUR);
    fixture.detectChanges();
    expect(host.saved).toHaveBeenCalledTimes(1);
  });

  it('while Save as new brew is unflushed it is busy, Close is blocked and a click on it emits nothing, and a second click sends no second POST', async () => {
    await brewGone();
    await (await button('Save as new brew')).click();
    fixture.detectChanges();

    expect(primary().textContent).toContain('Saving…');
    expect(primary().getAttribute('aria-busy')).toBe('true');
    const close = await button('Close');
    expect(await close.isDisabled()).toBe(true);
    expect(await (await close.host()).getAttribute('aria-disabled')).toBe('true');
    expect(await (await close.host()).getAttribute('tabindex')).toBe('-1');

    await close.click();
    fixture.detectChanges();
    expect(host.closed).not.toHaveBeenCalled();

    await (await button('Saving…')).click();
    fixture.detectChanges();

    http
      .expectOne('/api/brews')
      .flush({ ...KENYAN_RATED_FOUR, id: 9 }, { status: 201, statusText: 'Created' });
    fixture.detectChanges();
    expect(host.saved).toHaveBeenCalledTimes(1);
  });

  it('while the PATCH is unflushed × and Cancel are blocked, a click on Cancel emits nothing, and a 500 enables them again', async () => {
    changeRatingToFour();
    await saveChanges();
    const request = http.expectOne('/api/brews/7');

    const cancel = await button('Cancel');
    expect(await (await cancel.host()).getAttribute('aria-disabled')).toBe('true');
    expect(await (await cancel.host()).getAttribute('tabindex')).toBe('-1');
    const close: HTMLButtonElement = fixture.nativeElement.querySelector(
      'button[aria-label="Close without saving"]',
    );
    expect(close.getAttribute('aria-disabled')).toBe('true');

    await cancel.click();
    fixture.detectChanges();
    expect(host.closed).not.toHaveBeenCalled();
    expect(text()).not.toContain('Discard changes?');

    request.flush({}, { status: 500, statusText: 'Internal Server Error' });
    fixture.detectChanges();
    expect(await (await (await button('Cancel')).host()).getAttribute('aria-disabled')).toBeNull();
    expect(close.getAttribute('aria-disabled')).toBeNull();
    expect(close.getAttribute('tabindex')).toBe('0');
  });

  it('a DUPLICATE name answer clears when the name changes, the banner keeps it until the next save, which sends the new name', async () => {
    await (await field('#name')).setValue('sunday moka');
    await saveChanges();
    http
      .expectOne('/api/brews/7')
      .flush(
        { errors: [{ field: 'name', code: 'DUPLICATE' }] },
        { status: 400, statusText: 'Bad Request' },
      );
    fixture.detectChanges();

    expect(bannerTitle()).toBe('Couldn’t save your changes');
    expect(bannerLinkTexts()).toEqual(['That brew name is already taken']);

    await (await field('#name')).setValue('Kenyan Evening');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-field="name"] mat-error')).toBeNull();
    expect(bannerTitle()).toBe('Couldn’t save your changes');
    expect(bannerLinkTexts()).toEqual(['That brew name is already taken']);

    await saveChanges();

    expect(bannerEl()).toBeNull();
    expect(http.expectOne('/api/brews/7').request.body).toEqual({ name: 'Kenyan Evening' });
  });

  it('after a DUPLICATE name answer, saving again without a change sends nothing and lists the name error with focus on the banner', async () => {
    await (await field('#name')).setValue('sunday moka');
    await saveChanges();
    http
      .expectOne('/api/brews/7')
      .flush(
        { errors: [{ field: 'name', code: 'DUPLICATE' }] },
        { status: 400, statusText: 'Bad Request' },
      );
    fixture.detectChanges();

    await saveChanges();

    http.expectNone((request) => request.method === 'PATCH');
    expect(bannerTitle()).toBe('1 field needs your attention');
    expect(bannerLinkTexts()).toEqual([
      'You already have a brew called “sunday moka”. Brew names must be unique, ignoring capitals.',
    ]);
    await vi.waitFor(() => expect(document.activeElement).toBe(bannerEl()));
  });

  it('in the brew-gone state, a changed rating leaves the brew-gone banner and its foot in place', async () => {
    await brewGone();
    radios()[2].click();
    fixture.detectChanges();

    expect(text()).toContain('This brew no longer exists');
    await button('Close');
    await button('Save as new brew');
  });

  function goneBannerEl(): HTMLElement | null {
    const banners = Array.from<HTMLElement>(
      fixture.nativeElement.querySelectorAll('.banner-error'),
    );
    return (
      banners.find(
        (banner) =>
          banner.querySelector('strong')?.textContent?.trim() === 'This brew no longer exists',
      ) ?? null
    );
  }

  it('after a PATCH answered 404, focus is on the brew-gone banner, which is an alert with tabindex -1', async () => {
    await brewGone();

    await vi.waitFor(() => expect(document.activeElement).toBe(goneBannerEl()));
    expect(goneBannerEl()!.getAttribute('role')).toBe('alert');
    expect(goneBannerEl()!.getAttribute('tabindex')).toBe('-1');
    expect(goneBannerEl()!.textContent).toContain('This brew no longer exists');
  });

  it('after a DUPLICATE answer to Save as new brew, focus is on the duplicate-name banner, not the brew-gone banner', async () => {
    await brewGone();
    await (await button('Save as new brew')).click();
    fixture.detectChanges();
    http
      .expectOne('/api/brews')
      .flush(
        { errors: [{ field: 'name', code: 'DUPLICATE' }] },
        { status: 400, statusText: 'Bad Request' },
      );
    fixture.detectChanges();

    await vi.waitFor(() => expect(document.activeElement).toBe(bannerEl()));
    expect(bannerTitle()).toBe('Couldn’t save your changes');
    expect(goneBannerEl()).not.toBeNull();
  });

  // BREW-179: the brew-gone foot while quick-add Add is pending
  async function answerMethodPost(body: object | null, status: number): Promise<void> {
    const request = http.expectOne(POST_METHOD);
    if (status === 0) request.error(new ProgressEvent('error'));
    else request.flush(body, { status, statusText: String(status) });
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function goneWithQuickAddPending(): Promise<void> {
    await brewGone();
    await (
      await loader.getHarness(MatSelectHarness.with({ selector: '#method-btn' }))
    ).clickOptions({ text: 'Add new method…' });
    await (await field('#new-method')).setValue('Chemex');
    await (
      await loader.getHarness(MatButtonHarness.with({ ancestor: '.add-method', text: 'Add' }))
    ).click();
  }

  function footButton(label: string): HTMLButtonElement {
    return Array.from<HTMLButtonElement>(
      fixture.nativeElement.querySelectorAll('footer.foot button'),
    ).find((button) => button.textContent?.trim() === label)!;
  }

  it('while quick-add Add saves, Save as new brew and Close are blocked with no busy look', async () => {
    await goneWithQuickAddPending();

    const save = footButton('Save as new brew');
    expect(save.getAttribute('aria-disabled')).toBe('true');
    expect(save.getAttribute('tabindex')).toBe('-1');
    expect(save.hasAttribute('aria-busy')).toBe(false);
    expect(save.querySelector('span.spinner')).toBeNull();
    expect(save.textContent?.trim()).toBe('Save as new brew');

    const close = footButton('Close');
    expect(close.getAttribute('aria-disabled')).toBe('true');
    expect(close.getAttribute('tabindex')).toBe('-1');

    await answerMethodPost(CHEMEX, 201);
  });

  it('when quick-add Add answers 201, Save as new brew and Close are enabled, and Save as new brew POSTs with methodId 8 and rating 4', async () => {
    await goneWithQuickAddPending();

    await answerMethodPost(CHEMEX, 201);
    fixture.detectChanges();

    expect(footButton('Save as new brew').getAttribute('aria-disabled')).not.toBe('true');
    expect(footButton('Save as new brew').getAttribute('tabindex')).toBe('0');
    expect(footButton('Close').getAttribute('aria-disabled')).not.toBe('true');
    expect(footButton('Close').getAttribute('tabindex')).toBe('0');

    footButton('Save as new brew').click();
    fixture.detectChanges();
    const request = http.expectOne('/api/brews');
    expect(request.request.body).toMatchObject({ methodId: 8, rating: 4 });
    request.flush(
      { ...KENYAN_RATED_FOUR, id: 9, method: { id: 8, name: 'Chemex', iconKey: 'cup' } },
      { status: 201, statusText: 'Created' },
    );
    fixture.detectChanges();

    expect(host.saved).toHaveBeenCalledTimes(1);
    expect(host.saved).toHaveBeenCalledWith({
      ...KENYAN_RATED_FOUR,
      id: 9,
      method: { id: 8, name: 'Chemex', iconKey: 'cup' },
    });
  });

  it('when quick-add Add fails with 503, Close is enabled again and emits closed once, with no Discard changes?', async () => {
    await goneWithQuickAddPending();

    await answerMethodPost(null, 503);
    fixture.detectChanges();

    expect(footButton('Close').getAttribute('aria-disabled')).not.toBe('true');
    expect(footButton('Close').getAttribute('tabindex')).toBe('0');

    footButton('Close').click();
    fixture.detectChanges();

    expect(host.closed).toHaveBeenCalledTimes(1);
    expect(text()).not.toContain('Discard changes?');
  });

  it('while quick-add Add saves, a click on Save as new brew sends no brew request, and a click on Close emits nothing', async () => {
    await goneWithQuickAddPending();

    footButton('Save as new brew').click();
    footButton('Close').click();
    fixture.detectChanges();

    http.expectNone('/api/brews');
    expect(host.closed).not.toHaveBeenCalled();
    expect(footButton('Close')).toBeDefined();
    expect(footButton('Save as new brew')).toBeDefined();

    await answerMethodPost(CHEMEX, 201);
  });
});
