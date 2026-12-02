import {
  Component,
  computed,
  effect,
  forwardRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelect, MatSelectModule } from '@angular/material/select';
import { methodsAz } from '../../core/format';
import { BrewMethod } from '../../core/models';

// the value of the "Manage methods…" option: it never becomes the selected method
const MANAGE_VALUE = 'manage-methods';

@Component({
  selector: 'app-method-select',
  imports: [MatFormFieldModule, MatIconModule, MatSelectModule],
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

  constructor() {
    effect(() => {
      this.error();
      this.matSelect().updateErrorState();
    });
  }

  private readonly matSelect = viewChild.required(MatSelect);

  protected readonly sorted = computed(() => methodsAz(this.methods()));
  protected readonly selected = computed(
    () => this.methods().find((method) => method.id === this.value()) ?? null,
  );
  protected readonly value = signal<number | null>(null);
  protected readonly isDisabled = signal(false);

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

  protected readonly manageValue = MANAGE_VALUE;

  protected select(id: number | string): void {
    if (id === MANAGE_VALUE) {
      // the select shows the method it had before, and only the manage output is sent
      this.matSelect().value = this.value();
      this.manage.emit();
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
    if (!matSelect.panelOpen) return; // listbox closed: the drawer handles Esc as before
    event.stopPropagation(); // never reaches mat-sidenav
    event.preventDefault();
    matSelect.close(); // the overlay never sees this Esc, so close it here
  }
}
