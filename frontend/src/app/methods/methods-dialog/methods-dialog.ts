import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInput, MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { checkMethodName, methodNameMessage } from '../../core/error-messages';
import { brewCount, methodsDialogOrder } from '../../core/format';
import { BrewMethod } from '../../core/models';
import { Toaster } from '../../core/toast';
import { MethodIcon } from '../../shared/method-icon/method-icon';
import { MethodStatus, MethodStore } from '../method.store';

@Component({
  selector: 'app-methods-dialog',
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatTooltipModule,
    MethodIcon,
  ],
  templateUrl: './methods-dialog.html',
  styleUrl: './methods-dialog.scss',
})
export class MethodsDialog {
  protected readonly methodStore = inject(MethodStore);
  private readonly ref = inject(MatDialogRef);
  private readonly toaster = inject(Toaster);
  private readonly injector = inject(Injector);
  private readonly newInput = viewChild.required<ElementRef<HTMLInputElement>>('newInput');
  private readonly newMatInput = viewChild('newInput', { read: MatInput });

  protected readonly addError = signal<string | null>(null);
  protected readonly highlightId = signal<number | null>(null);
  private highlightTimer: ReturnType<typeof setTimeout> | undefined;
  protected readonly addErrorMatcher: ErrorStateMatcher = {
    isErrorState: () => this.addError() !== null,
  };
  protected readonly ordered = computed(() => methodsDialogOrder(this.methodStore.methods()));
  // R39: the error panel stays while "Try again" reloads (status 'loading' after 'error'),
  // and goes away only when the answer is 'ready'.
  protected readonly loadFailed = linkedSignal<MethodStatus, boolean>({
    source: this.methodStore.status,
    computation: (status, previous) =>
      status === 'loading' ? (previous?.value ?? false) : status === 'error',
  });

  constructor() {
    // loads on open: the component is created by MatDialog.open, before any change detection
    this.methodStore.load();
    inject(DestroyRef).onDestroy(() => clearTimeout(this.highlightTimer));
    // #new-m has no ngControl, so MatInput never re-runs addErrorMatcher by itself:
    // re-run it whenever addError changes or the input (re)appears.
    effect(() => {
      this.addError();
      this.newMatInput()?.updateErrorState();
    });
    // R56: Esc and the backdrop do nothing while a change is in flight
    effect(() => {
      this.ref.disableClose = this.methodStore.pending() !== null;
    });
  }

  protected countText(method: BrewMethod): string {
    return brewCount(method.brewCount) + (method.predefined ? '' : ' · added by you');
  }

  protected add(): void {
    if (this.methodStore.pending()) return;
    this.addError.set(null);
    const value = this.newInput().nativeElement.value;
    const check = checkMethodName(value, this.methodStore.methods(), null);
    if (check) {
      this.addError.set(methodNameMessage(check.code, check.existing ?? null, 'dialog'));
      return;
    }
    this.methodStore.add(value, 'add').subscribe({
      next: (method) => {
        this.highlight(method.id);
        this.toaster.show(`“${method.name}” added`);
        this.newInput().nativeElement.value = '';
        this.refocusAddInput();
      },
      error: (error: unknown) => {
        this.addError.set(this.saveErrorMessage(error, value));
        this.refocusAddInput();
      },
    });
  }

  // R56: × and "Done" do nothing while a change is in flight
  protected close(): void {
    if (this.methodStore.pending() !== null) return;
    this.ref.close();
  }

  protected retry(): void {
    if (this.methodStore.status() === 'loading') return;
    this.methodStore.load();
  }

  // R30: a second add cancels the earlier timer, so its row keeps the full 1200 ms
  private highlight(id: number): void {
    clearTimeout(this.highlightTimer);
    this.highlightId.set(id);
    this.highlightTimer = setTimeout(() => this.highlightId.set(null), 1200);
  }

  // pending() is still 'add' inside next/error (the store's finalize runs right after them),
  // so #new-m is still disabled there: focus it after the render that enables it again.
  private refocusAddInput(): void {
    afterNextRender(() => this.newInput().nativeElement.focus(), { injector: this.injector });
  }

  private saveErrorMessage(error: unknown, typed: string): string {
    const errors =
      error instanceof HttpErrorResponse && error.status === 400
        ? ((error.error as { errors?: { field: string; code: string }[] } | null)?.errors ?? [])
        : [];
    const nameError = errors.find((e) => e.field === 'name');
    if (!nameError) return methodNameMessage('NETWORK', null, 'dialog');
    const existing =
      this.methodStore
        .methods()
        .find((m) => m.name.localeCompare(typed.trim(), 'en', { sensitivity: 'base' }) === 0)
        ?.name ?? typed.trim();
    return methodNameMessage(nameError.code, existing, 'dialog');
  }
}
