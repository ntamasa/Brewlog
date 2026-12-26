import {
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInput, MatInputModule } from '@angular/material/input';
import { MatSelect, MatSelectModule } from '@angular/material/select';
import {
  checkMethodName,
  methodNameMessage,
  methodSaveErrorMessage,
} from '../../core/error-messages';
import { methodsAz } from '../../core/format';
import { BrewMethod } from '../../core/models';
import { MethodStore } from '../../methods/method.store';

// the value of the "Manage methods…" option: it never becomes the selected method
const MANAGE_VALUE = 'manage-methods';
// the value of the "Add new method…" option: it never becomes the selected method either
const ADD_VALUE = 'add-new-method';

@Component({
  selector: 'app-method-select',
  imports: [MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule],
  templateUrl: './method-select.html',
  styleUrl: './method-select.scss',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => MethodSelect), multi: true },
  ],
})
export class MethodSelect implements ControlValueAccessor {
  methods = input.required<BrewMethod[]>();
  error = input<string | null>(null);
  readonly manage = output<void>();
  protected readonly errorMatcher: ErrorStateMatcher = {
    isErrorState: () => this.error() !== null,
  };
  protected readonly addErrorMatcher: ErrorStateMatcher = {
    isErrorState: () => this.addError() !== null,
  };

  constructor() {
    // Neither control has an ngControl, so Material never re-runs their matchers by itself:
    // re-run each one when its message changes or the control (re)appears.
    effect(() => {
      this.addError();
      this.quickAddInput()?.updateErrorState();
    });
    effect(() => {
      this.error();
      this.matSelect()?.updateErrorState();
    });
  }

  private readonly matSelect = viewChild(MatSelect);
  private readonly quickAddInput = viewChild('quickAddInput', { read: MatInput });
  private readonly methodStore = inject(MethodStore);
  private readonly injector = inject(Injector);

  protected readonly sorted = computed(() => methodsAz(this.methods()));
  protected readonly selected = computed(
    () => this.methods().find((method) => method.id === this.value()) ?? null,
  );
  protected readonly value = signal<number | null>(null);
  protected readonly isDisabled = signal(false);
  // the quick-add box replaces the select while it is open
  protected readonly adding = signal(false);
  protected readonly addError = signal<string | null>(null);
  // quick-add "Add" is busy while its own save is in flight
  protected readonly addBusy = computed(() => this.methodStore.pending() === 'quick-add');
  // quick-add "Add" is blocked while the brew form saves or another method change is in flight
  protected readonly addBlocked = computed(
    () =>
      this.isDisabled() ||
      (this.methodStore.pending() !== null && this.methodStore.pending() !== 'quick-add'),
  );
  // the box's input and "Cancel" are locked while the brew form saves or quick-add "Add" is pending
  protected readonly boxLocked = computed(() => this.isDisabled() || this.addBusy());

  private onChange: (value: number | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: number | null): void {
    this.value.set(value);
  }

  registerOnChange(fn: (value: number | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.isDisabled.set(disabled);
  }

  // R66: focuses the select when the methods close over a moved form
  focus(): void {
    this.matSelect()?.focus();
  }

  // R66: closes an open list and returns the element that opened it, or null when none is open
  closePopups(): HTMLElement | null {
    const select = this.matSelect();
    if (!select?.panelOpen) return null;
    select.close();
    return select._elementRef.nativeElement;
  }

  protected readonly manageValue = MANAGE_VALUE;
  protected readonly addValue = ADD_VALUE;

  protected select(id: number | string): void {
    if (id === MANAGE_VALUE) {
      // the select shows the method it had before, and only the manage output is sent
      this.restoreSelect();
      // a pointer pick leaves the focus on the listbox, which goes away: the methods return it here
      this.matSelect()?.focus();
      this.manage.emit();
      return;
    }
    if (id === ADD_VALUE) {
      this.restoreSelect();
      this.openAdd();
      return;
    }
    this.value.set(id as number);
    this.onChange(id as number);
  }

  protected touch(): void {
    this.onTouched();
  }

  protected closeOnEscape(event: Event): void {
    const matSelect = this.matSelect();
    if (!matSelect?.panelOpen) return; // listbox closed: the drawer handles Esc as before
    event.stopPropagation(); // never reaches mat-sidenav
    event.preventDefault();
    matSelect.close(); // the overlay never sees this Esc, so close it here
  }

  // Esc in the box closes it like "Cancel", and never reaches the brew form, the sidenav or the sheet
  protected cancelAddOnEscape(event: Event): void {
    event.stopPropagation();
    event.preventDefault();
    this.cancelAdd();
  }

  protected cancelAdd(): void {
    if (this.boxLocked()) return;
    this.addError.set(null);
    this.adding.set(false);
    // the select is rendered again only on the next render: focus it then
    afterNextRender(() => this.matSelect()?.focus(), { injector: this.injector });
  }

  protected addMethod(): void {
    if (this.methodStore.pending() !== null || this.isDisabled()) return;
    this.addError.set(null);
    const value = this.quickAddInput()?.value ?? '';
    const check = checkMethodName(value, this.methodStore.methods(), null);
    if (check) {
      this.addError.set(methodNameMessage(check.code, check.existing ?? null, 'form'));
      return;
    }
    this.methodStore.add(value, 'quick-add').subscribe({
      next: (method) => {
        this.adding.set(false);
        this.value.set(method.id);
        this.onChange(method.id);
      },
      error: (error: unknown) => {
        this.addError.set(
          methodSaveErrorMessage(error, value, this.methodStore.methods(), null, 'form'),
        );
        // the input is enabled again after this render: focus it then, not now
        afterNextRender(() => this.quickAddInput()?.focus(), { injector: this.injector });
      },
    });
  }

  private restoreSelect(): void {
    const matSelect = this.matSelect();
    if (matSelect) matSelect.value = this.value();
  }

  private openAdd(): void {
    this.addError.set(null);
    this.adding.set(true);
    afterNextRender(() => this.quickAddInput()?.focus(), { injector: this.injector });
  }
}
