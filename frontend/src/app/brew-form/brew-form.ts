import {
  Component,
  ElementRef,
  Injector,
  computed,
  forwardRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
  afterNextRender,
  OnInit,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDatepicker, MatDatepickerModule } from '@angular/material/datepicker';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { format, parseISO, startOfDay } from 'date-fns';
import { map } from 'rxjs';
import { BrewApi } from '../core/brew-api';
import { BREW_TEXT_LIMITS, NOTES_WARN_AT } from '../core/brew-limits';
import { parseApiError } from '../core/api-error';
import { brewFieldMessage, fieldErrorMessage } from '../core/error-messages';
import { ApiFieldError, Brew, BrewBody, Roast } from '../core/models';
import { BeanRating } from '../shared/bean-rating/bean-rating';
import { MethodStore } from '../methods/method.store';
import { changedFields } from './diff';
import { notesOrNull } from './notes';
import { BREW_VALIDATORS } from './brew-validators';
import { MethodSelect } from './method-select/method-select';

export interface BrewFormControls {
  name: FormControl<string>;
  beanName: FormControl<string>;
  origin: FormControl<string>;
  notes: FormControl<string>;
  methodId: FormControl<number | null>;
  roast: FormControl<Roast | null>;
  rating: FormControl<number | null>;
  brewDate: FormControl<Date | null>;
}

export interface BannerLink {
  id: string;
  message: string;
}

export type FormBanner =
  | { kind: 'fields'; links: BannerLink[] }
  | { kind: 'duplicate' }
  | { kind: 'methodGone' }
  | { kind: 'server' };

const BANNER_FIELDS: { field: keyof BrewFormControls; id: string }[] = [
  { field: 'name', id: 'name' },
  { field: 'beanName', id: 'bean' },
  { field: 'origin', id: 'origin' },
  { field: 'methodId', id: 'method-btn' },
  { field: 'roast', id: 'roast' },
  { field: 'rating', id: 'rating' },
  { field: 'brewDate', id: 'date' },
  { field: 'notes', id: 'notes' },
];

@Component({
  selector: 'app-brew-form',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    BeanRating,
    MethodSelect,
  ],
  templateUrl: './brew-form.html',
  styleUrl: './brew-form.scss',
  providers: [{ provide: ErrorStateMatcher, useExisting: forwardRef(() => BrewForm) }],
  host: { '(keydown.escape)': 'requestClose()' },
})
export class BrewForm implements ErrorStateMatcher, OnInit {
  readonly mode = input<'create' | 'edit'>('create');
  readonly brew = input<Brew | null>(null);
  readonly saved = output<Brew>();
  readonly closed = output<void>();
  readonly stale = output<void>();
  readonly manageMethods = output<void>();

  private readonly brewApi = inject(BrewApi);
  protected readonly methodStore = inject(MethodStore);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly methodSelect = viewChild(MethodSelect);
  private readonly calendar = viewChild<MatDatepicker<Date>>('picker');
  private calendarOpener: HTMLElement | null = null;
  private readonly bannerEl = viewChild<ElementRef<HTMLElement>>('banner');
  private readonly goneBanner = viewChild<ElementRef<HTMLElement>>('goneBanner');
  private readonly cancelButton = viewChild('cancelButton', {
    read: ElementRef<HTMLButtonElement>,
  });
  private readonly discardText = viewChild<ElementRef<HTMLElement>>('discardText');
  private returnTo: HTMLElement | 'cancel' = 'cancel';

  protected readonly today = startOfDay(new Date());
  readonly saving = signal(false);
  readonly brewGone = signal(false);
  readonly submitted = signal(false);
  readonly banner = signal<FormBanner | null>(null);
  readonly confirmingDiscard = signal(false);
  // quick-add "Add" in the method select is saving: the form's primary and closing are blocked
  protected readonly quickAddPending = computed(() => this.methodStore.pending() === 'quick-add');

  readonly form = new FormGroup<BrewFormControls>({
    name: new FormControl('', { nonNullable: true, validators: BREW_VALIDATORS.name }),
    beanName: new FormControl('', { nonNullable: true, validators: BREW_VALIDATORS.beanName }),
    origin: new FormControl('', { nonNullable: true, validators: BREW_VALIDATORS.origin }),
    notes: new FormControl('', { nonNullable: true, validators: BREW_VALIDATORS.notes }),
    methodId: new FormControl<number | null>(null, BREW_VALIDATORS.methodId),
    roast: new FormControl<Roast | null>(null, BREW_VALIDATORS.roast),
    rating: new FormControl<number | null>(null, BREW_VALIDATORS.rating),
    brewDate: new FormControl<Date | null>(this.today, BREW_VALIDATORS.brewDate),
  });

  protected readonly notesLength = toSignal(
    this.form.controls.notes.valueChanges.pipe(map((value) => value.trim().length)),
    { initialValue: 0 },
  );
  protected readonly counterText = computed(
    () =>
      `${this.notesLength().toLocaleString('en-US')} / ${BREW_TEXT_LIMITS.notes.toLocaleString('en-US')}`,
  );
  protected readonly notesState = computed(() =>
    this.notesLength() > BREW_TEXT_LIMITS.notes
      ? 'over'
      : this.notesLength() > NOTES_WARN_AT
        ? 'near'
        : 'none',
  );
  // recomputed only when notesState changes; the counter text is read untracked
  protected readonly notesAnnouncement = linkedSignal({
    source: this.notesState,
    computation: (state) => (state === 'none' ? '' : untracked(this.counterText)),
  });

  ngOnInit(): void {
    const brew = this.brew();
    if (this.mode() !== 'edit' || brew === null) return;
    this.form.setValue({
      name: brew.name,
      beanName: brew.beanName,
      origin: brew.origin,
      notes: brew.notes ?? '',
      methodId: brew.method.id,
      roast: brew.roast,
      rating: brew.rating,
      brewDate: parseISO(brew.brewDate),
    });
  }

  fieldMessage(field: keyof BrewFormControls): string | null {
    return fieldErrorMessage(field, this.form.controls[field].errors, this.messageValue(field));
  }

  // the value a message quotes: only the brew name's DUPLICATE message does
  private messageValue(field: keyof BrewFormControls): string | undefined {
    return field === 'name' ? this.form.controls.name.value.trim() : undefined;
  }

  shownMessage(field: keyof BrewFormControls): string | null {
    const control = this.form.controls[field];
    if (!this.submitted() || !(control.touched || control.dirty)) return null;
    return this.fieldMessage(field);
  }

  isErrorState(control: AbstractControl | null): boolean {
    const field = (Object.keys(this.form.controls) as (keyof BrewFormControls)[]).find(
      (key) => this.form.controls[key] === control,
    );
    return field !== undefined && this.shownMessage(field) !== null;
  }

  private setFieldsBanner(): void {
    const links: BannerLink[] = [];
    for (const { field, id } of BANNER_FIELDS) {
      const message = this.fieldMessage(field);
      if (message !== null) links.push({ id, message });
    }
    this.showBanner(links.length === 0 ? null : { kind: 'fields', links });
  }

  private showBanner(banner: FormBanner | null): void {
    this.banner.set(banner);
    if (banner !== null) {
      afterNextRender(() => this.bannerEl()?.nativeElement.focus(), { injector: this.injector });
    }
  }

  requestClose(): void {
    if (this.saving() || this.quickAddPending()) return;
    if (this.confirmingDiscard()) return;
    if (!this.form.dirty) {
      this.closed.emit();
      return;
    }
    const active = document.activeElement;
    this.returnTo =
      active instanceof HTMLElement &&
      active !== this.cancelButton()?.nativeElement &&
      this.host.nativeElement.contains(active)
        ? active // ×, a field
        : 'cancel'; // Cancel itself (removed by the prompt), or outside the form (backdrop click)
    this.confirmingDiscard.set(true);
    afterNextRender(() => this.discardText()?.nativeElement.focus(), { injector: this.injector });
  }

  keepEditing(): void {
    if (this.saving() || this.quickAddPending()) return;
    const target = this.returnTo;
    this.confirmingDiscard.set(false);
    afterNextRender(
      () => {
        const focusable =
          target !== 'cancel' && this.host.nativeElement.contains(target)
            ? target
            : this.cancelButton()?.nativeElement; // the re-rendered Cancel
        focusable?.focus();
      },
      { injector: this.injector },
    );
  }

  discard(): void {
    if (this.saving() || this.quickAddPending()) return;
    this.closed.emit();
  }

  closeGone(): void {
    if (this.saving() || this.quickAddPending()) return;
    this.closed.emit();
  }

  protected focusField(event: Event, id: string): void {
    event.preventDefault();
    const target = this.host.nativeElement.querySelector<HTMLElement>('#' + id);
    const focusable =
      target?.tagName === 'FIELDSET'
        ? target.querySelector<HTMLElement>('input[tabindex="0"], button')
        : target;
    focusable?.focus();
  }

  // R40: a method deleted in the methods dialog: a form with it selected switches to "Other";
  // setValue marks nothing dirty, so the switch is not an unsaved change
  methodsDeleted(ids: number[]): void {
    const methodId = this.form.controls.methodId;
    if (methodId.value === null || !ids.includes(methodId.value)) return;
    const other = this.methodStore.methods().find((m) => m.protected);
    if (other === undefined) return;
    methodId.setValue(other.id);
  }

  // R66: focuses the method select when the methods close over a moved form
  focusMethodSelect(): void {
    this.methodSelect()?.focus();
  }

  // R66: closes an open calendar or method list, and returns the element that opened it
  closePopups(): HTMLElement | null {
    const calendar = this.calendar();
    if (calendar?.opened) {
      this.closeCalendar(calendar);
      return this.calendarOpener;
    }
    return this.methodSelect()?.closePopups() ?? null;
  }

  protected onCalendarOpened(): void {
    this.calendarOpener = document.activeElement as HTMLElement | null;
  }

  private closeCalendar(picker: MatDatepicker<Date>): void {
    picker.restoreFocus = false; // JournalPage puts the focus back, not Material after its animation
    picker.close();
    picker.restoreFocus = true;
    // after every attempt, the first one too: Material ignores close() while the opening animation
    // runs, and it can focus the calendar's active day after JournalPage has focused the opener
    setTimeout(() => {
      if (picker.opened) return this.closeCalendar(picker);
      const active = document.activeElement;
      if (!active || active === document.body || active.closest('.mat-datepicker-content')) {
        this.calendarOpener?.focus();
      }
    }, 50);
  }

  submit(): void {
    if (this.saving() || this.quickAddPending()) return;
    this.send(this.mode() === 'edit' && !this.brewGone() ? 'patch' : 'create');
  }

  saveAsNew(): void {
    if (this.saving() || this.quickAddPending()) return;
    this.send('create');
  }

  private send(kind: 'patch' | 'create'): void {
    if (this.saving()) return;
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.setFieldsBanner(); // nothing is sent
      return;
    }
    this.banner.set(null); // the old banner hides while the request is in flight
    // read before disable(): a disabled group's .value is {}
    const body = this.toBody(this.form.getRawValue());
    this.saving.set(true);
    this.form.disable();
    const brew = this.brew();
    const request =
      kind === 'patch' && brew !== null
        ? this.brewApi.patch(brew.id, changedFields(brew, body))
        : this.brewApi.create(body);
    request.subscribe({
      next: (saved) => this.saved.emit(saved),
      error: (err: unknown) => {
        // any status: values kept, form stays open
        this.saving.set(false);
        // enable() re-runs every validator, so it must come before the server errors are set
        this.form.enable();
        const error = parseApiError(err);
        if (error.kind === 'notFound') {
          this.brewGone.set(true);
          afterNextRender(() => this.goneBanner()?.nativeElement.focus(), {
            injector: this.injector,
          });
          this.stale.emit();
          return;
        }
        if (error.kind === 'network') {
          this.showBanner({ kind: 'server' });
          return;
        }
        if (error.kind !== 'fields') return;
        // the server answers DUPLICATE or METHOD_NOT_FOUND alone, never with other field errors
        const duplicate = error.fields.some(
          ({ field, code }) => field === 'name' && code === 'DUPLICATE',
        );
        const methodGone = error.fields.some(
          ({ field, code }) => field === 'methodId' && code === 'METHOD_NOT_FOUND',
        );
        if (methodGone) {
          this.methodStore.load();
          // setValue re-runs the validators, so it must come before the server errors are set
          this.form.controls.methodId.setValue(null);
        }
        this.setServerFieldErrors(error.fields);
        if (duplicate) this.showBanner({ kind: 'duplicate' });
        else if (methodGone) this.showBanner({ kind: 'methodGone' });
        else this.setFieldsBanner();
      },
    });
  }

  private setServerFieldErrors(fields: ApiFieldError[]): void {
    const byField = new Map<keyof BrewFormControls, ValidationErrors>();
    for (const { field, code } of fields) {
      // a pair with no text to show is dropped: it must not block sending
      if (!Object.hasOwn(this.form.controls, field)) continue;
      const key = field as keyof BrewFormControls;
      if (brewFieldMessage(key, code, this.messageValue(key)) === null) continue;
      byField.set(key, { ...byField.get(key), [code]: true });
    }
    for (const [key, errors] of byField) {
      this.form.controls[key].setErrors(errors);
    }
  }

  toBody(value: {
    name: string;
    beanName: string;
    origin: string;
    notes: string;
    methodId: number | null;
    roast: Roast | null;
    rating: number | null;
    brewDate: Date | null;
  }): BrewBody {
    return {
      name: value.name,
      beanName: value.beanName,
      origin: value.origin,
      methodId: value.methodId,
      roast: value.roast,
      rating: value.rating,
      brewDate: value.brewDate === null ? null : format(value.brewDate, 'yyyy-MM-dd'),
      notes: notesOrNull(value.notes),
    };
  }
}
