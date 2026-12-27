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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInput, MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { parseApiError } from '../../core/api-error';
import {
  checkMethodName,
  methodNameMessage,
  methodSaveErrorMessage,
} from '../../core/error-messages';
import { brewCount, methodsDialogOrder } from '../../core/format';
import { OVERLAY_HANDLE } from '../../core/overlay-outlet';
import { MethodApi } from '../../core/method-api';
import { BrewMethod, MethodBrew, Reassignment } from '../../core/models';
import { Toaster } from '../../core/toast';
import { JournalStore } from '../../journal/journal.store';
import { MethodIcon } from '../../shared/method-icon/method-icon';
import { MethodStatus, MethodStore } from '../method.store';
import { DeleteStep } from '../delete-step/delete-step';
import { RenameStep } from '../rename-step/rename-step';

const DELETE_FAILED = 'Couldn’t delete the method. Try again.';

@Component({
  selector: 'app-methods-dialog',
  host: { '(keydown.escape)': 'onEscape($event)' },
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatTooltipModule,
    DeleteStep,
    MethodIcon,
    RenameStep,
  ],
  templateUrl: './methods-dialog.html',
  styleUrl: './methods-dialog.scss',
})
export class MethodsDialog {
  protected readonly methodStore = inject(MethodStore);
  private readonly overlay = inject(OVERLAY_HANDLE);
  private readonly toaster = inject(Toaster);
  private readonly journalStore = inject(JournalStore);
  private readonly methodApi = inject(MethodApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly newInput = viewChild.required<ElementRef<HTMLInputElement>>('newInput');
  private readonly newMatInput = viewChild('newInput', { read: MatInput });
  private readonly renameInput = viewChild<ElementRef<HTMLInputElement>>('renameInput');
  private readonly renameMatInput = viewChild('renameInput', { read: MatInput });
  private readonly deleteStepView = viewChild(DeleteStep);
  private readonly dialogTitle = viewChild<ElementRef<HTMLHeadingElement>>('dialogTitle');
  // R34: set by a successful inline delete; the title takes focus once the list has reloaded
  private readonly focusTitleAfterLoad = signal(false);
  // R39: set by "Try again"; the title takes focus on a successful answer if focus fell to <body>
  private readonly focusTitleAfterRetry = signal(false);
  // R40: the ids of the methods deleted in this dialog, read by JournalPage when it closes
  readonly deletedIds = signal<number[]>([]);

  protected readonly addError = signal<string | null>(null);
  protected readonly highlightId = signal<number | null>(null);
  private highlightTimer: ReturnType<typeof setTimeout> | undefined;
  protected readonly addErrorMatcher: ErrorStateMatcher = {
    isErrorState: () => this.addError() !== null,
  };
  protected readonly view = signal<'list' | 'rename' | 'delete'>('list');
  protected readonly renameStep = signal<{
    method: BrewMethod;
    newName: string;
    brews: MethodBrew[];
  } | null>(null);
  protected readonly renameStepError = signal(false);
  protected readonly deleteStep = signal<{ method: BrewMethod; brews: MethodBrew[] } | null>(null);
  protected readonly deleteStepError = signal(false);
  // R59: the method whose brews are loading (its row's Save or its trash), null when none
  protected readonly brewsLoad = signal<{ id: number; kind: 'rename' | 'delete' } | null>(null);
  private brewsLoadSub: Subscription | undefined;
  protected readonly renamingId = signal<number | null>(null);
  protected readonly renameError = signal<string | null>(null);
  // R34: the inline delete panel, one at a time
  protected readonly confirmingDeleteId = signal<number | null>(null);
  protected readonly deleteError = signal<string | null>(null);
  protected readonly renameErrorMatcher: ErrorStateMatcher = {
    isErrorState: () => this.renameError() !== null,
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
    // loads on open: JournalPage.openMethods() creates the component with createComponent,
    // before any change detection
    this.methodStore.load();
    this.destroyRef.onDestroy(() => clearTimeout(this.highlightTimer));
    // #new-m has no ngControl, so MatInput never re-runs addErrorMatcher by itself:
    // re-run it whenever addError changes or the input (re)appears.
    effect(() => {
      this.addError();
      this.newMatInput()?.updateErrorState();
    });
    // same for the rename input, which appears with its row
    effect(() => {
      this.renameError();
      this.renameMatInput()?.updateErrorState();
    });
    // R34: remove's tap() sets status to 'loading' before the flag is set, so the effect first
    // sees 'loading' and focuses the title on the answer of GET /api/methods
    effect(() => {
      if (!this.focusTitleAfterLoad() || this.methodStore.status() === 'loading') return;
      this.focusTitleAfterLoad.set(false);
      afterNextRender(() => this.dialogTitle()?.nativeElement.focus(), { injector: this.injector });
    });
    // R39: the removed "Try again" leaves focus on <body>; the check runs after the render
    effect(() => {
      if (!this.focusTitleAfterRetry() || this.methodStore.status() === 'loading') return;
      this.focusTitleAfterRetry.set(false);
      if (this.methodStore.status() !== 'ready') return;
      afterNextRender(
        () => {
          // anywhere else the user has moved focus to, and it stays
          if (document.activeElement === document.body) this.dialogTitle()?.nativeElement.focus();
        },
        { injector: this.injector },
      );
    });
  }

  protected countText(method: BrewMethod): string {
    return brewCount(method.brewCount) + (method.predefined ? '' : ' · added by you');
  }

  protected add(): void {
    if (this.methodStore.pending() || this.brewsLoad()) return;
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
        this.addError.set(
          methodSaveErrorMessage(error, value, this.methodStore.methods(), null, 'dialog'),
        );
        this.refocusAddInput();
      },
    });
  }

  // R34: a trash opens the inline panel; a row with brews loads its brews first (R60)
  protected openDelete(method: BrewMethod): void {
    if (this.methodStore.pending() || this.brewsLoad()) return;
    this.renamingId.set(null);
    this.renameError.set(null);
    if (method.brewCount > 0) {
      this.loadDeleteBrews(method);
      return;
    }
    this.deleteError.set(null);
    this.confirmingDeleteId.set(method.id);
  }

  // R34, R56: a blocked Keep returns before any focus move
  protected keepDelete(): void {
    if (this.methodStore.pending()) return;
    const id = this.confirmingDeleteId();
    this.deleteError.set(null);
    this.confirmingDeleteId.set(null);
    if (id !== null) this.focusTrash(id);
  }

  // R34: "Delete method" of a method without brews; the toast says only that it was deleted
  protected confirmDelete(method: BrewMethod): void {
    if (this.methodStore.pending() || this.brewsLoad()) return;
    this.methodStore.remove(method.id, [], 'inline-delete').subscribe({
      next: () => {
        this.confirmingDeleteId.set(null);
        this.deleteError.set(null);
        this.deletedIds.update((ids) => [...ids, method.id]);
        this.toaster.show(`“${method.name}” deleted`);
        this.focusTitleAfterLoad.set(true);
      },
      error: (error: unknown) => {
        if (this.gone(error)) return;
        this.deleteError.set(DELETE_FAILED);
      },
    });
  }

  protected startRename(id: number): void {
    if (this.methodStore.pending() || this.brewsLoad()) return;
    this.confirmingDeleteId.set(null);
    this.renameError.set(null);
    this.renamingId.set(id);
    this.focusRenameInput();
  }

  protected saveRename(id: number): void {
    if (this.methodStore.pending() || this.brewsLoad()) return;
    this.renameError.set(null);
    const value = this.renameInput()!.nativeElement.value;
    const check = checkMethodName(value, this.methodStore.methods(), id);
    if (check) {
      this.renameError.set(methodNameMessage(check.code, check.existing ?? null, 'dialog'));
      return;
    }
    const method = this.methodStore.methods().find((m) => m.id === id);
    if (method && method.brewCount >= 1) {
      this.loadRenameBrews(method, value);
      return;
    }
    this.sendRowRename(id, value);
  }

  // R60: the trash of a method with brews is busy until its brews answer
  protected trashLoading(id: number): boolean {
    const load = this.brewsLoad();
    return load?.kind === 'delete' && load.id === id;
  }

  protected confirmStepDelete(reassignments: Reassignment[]): void {
    const step = this.deleteStep();
    if (!step || this.methodStore.pending()) return;
    this.deleteStepError.set(false);
    this.methodStore.remove(step.method.id, reassignments, 'step-delete').subscribe({
      next: (response) => {
        this.deletedIds.update((ids) => [...ids, step.method.id]);
        this.deleteStep.set(null);
        this.view.set('list');
        this.toaster.show(
          `“${step.method.name}” deleted · ${brewCount(response.reassignedBrewCount)} reassigned`,
        );
        this.journalStore.reload();
        // R35: the title takes focus once the list has reloaded
        this.focusTitleAfterLoad.set(true);
      },
      error: (error: unknown) => {
        if (this.gone(error)) return;
        this.deleteStepError.set(true);
      },
    });
  }

  // R35: Keep method, back and Esc focus the method's trash once the list is back
  protected cancelStepDelete(): void {
    const id = this.deleteStep()?.method.id;
    this.deleteStep.set(null);
    this.view.set('list');
    if (id !== undefined) this.focusTrash(id);
  }

  protected confirmStepRename(): void {
    const step = this.renameStep();
    if (!step || this.methodStore.pending()) return;
    this.renameStepError.set(false);
    this.methodStore.rename(step.method.id, step.newName, 'step-rename').subscribe({
      next: (method) => {
        this.renamingId.set(null);
        this.renameStep.set(null);
        this.view.set('list');
        this.toaster.show(`Renamed to “${method.name}”`);
        this.journalStore.reload();
        this.focusPencil(step.method.id);
      },
      error: (error: unknown) => {
        if (this.gone(error)) return;
        this.renameStepError.set(true);
      },
    });
  }

  protected cancelStepRename(): void {
    const step = this.renameStep();
    if (!step) return;
    this.renameStep.set(null);
    this.view.set('list');
    // the row is back with the typed name, focused, once the list has rendered again
    afterNextRender(
      () => {
        const input = this.renameInput()?.nativeElement;
        if (input) {
          input.value = step.newName;
          input.focus();
        }
      },
      { injector: this.injector },
    );
  }

  private cancelStep(): void {
    if (this.view() === 'rename') this.cancelStepRename();
    else if (this.view() === 'delete') this.cancelStepDelete();
  }

  // R33, R59: the brews of a method with brews load before its confirm step opens
  private loadRenameBrews(method: BrewMethod, newName: string): void {
    this.brewsLoad.set({ id: method.id, kind: 'rename' });
    this.brewsLoadSub = this.methodApi
      .brewsOf(method.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (brews) => {
          this.brewsLoad.set(null);
          if (brews.length === 0) {
            this.sendRowRename(method.id, newName);
            return;
          }
          this.renameStepError.set(false);
          this.renameStep.set({ method, newName, brews });
          this.view.set('rename');
        },
        error: (error: unknown) => {
          this.brewsLoad.set(null);
          if (this.gone(error)) return;
          this.renameError.set(methodNameMessage('NETWORK', null, 'dialog'));
          this.focusRenameInput();
        },
      });
  }

  // R60: the brews of a method with brews load before its delete step view opens
  private loadDeleteBrews(method: BrewMethod): void {
    this.brewsLoad.set({ id: method.id, kind: 'delete' });
    this.brewsLoadSub = this.methodApi
      .brewsOf(method.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (brews) => {
          this.brewsLoad.set(null);
          if (brews.length === 0) {
            this.confirmingDeleteId.set(method.id);
            return;
          }
          this.deleteStepError.set(false);
          this.deleteStep.set({ method, brews });
          this.view.set('delete');
        },
        error: (error: unknown) => {
          this.brewsLoad.set(null);
          if (this.gone(error)) return;
          this.toaster.show(`Couldn’t load the brews of “${method.name}”. Try again.`, 'alert');
          this.focusTrash(method.id);
        },
      });
  }

  // R38: a 404 means the method was deleted elsewhere; the only place that recognizes it
  private gone(error: unknown): boolean {
    if (parseApiError(error).kind === 'notFound') {
      this.handleGone();
      return true;
    }
    return false;
  }

  // R38: the method was deleted elsewhere: close its step or confirm, reload the list, toast, refresh the journal
  private handleGone(): void {
    this.view.set('list');
    this.renamingId.set(null);
    this.confirmingDeleteId.set(null);
    this.methodStore.load();
    this.toaster.show('That method no longer exists. The list has been refreshed.', 'refresh');
    this.journalStore.reload();
    this.focusTitleAfterLoad.set(true);
  }

  private sendRowRename(id: number, value: string): void {
    this.methodStore.rename(id, value, 'row-rename').subscribe({
      next: (method) => {
        this.renamingId.set(null);
        this.toaster.show(`Renamed to “${method.name}”`);
        this.journalStore.reload();
        this.focusPencil(id);
      },
      error: (error: unknown) => {
        if (this.gone(error)) return;
        this.renameError.set(
          methodSaveErrorMessage(error, value, this.methodStore.methods(), id, 'dialog'),
        );
        this.focusRenameInput();
      },
    });
  }

  protected cancelRename(): void {
    if (this.methodStore.pending()) return;
    // R59: the row's Cancel drops a brews load in flight, so its answer opens no step view
    this.brewsLoadSub?.unsubscribe();
    this.brewsLoad.set(null);
    const id = this.renamingId();
    this.renameError.set(null);
    this.renamingId.set(null);
    if (id === null) return;
    this.focusPencil(id);
  }

  // R66: closes the open list of the delete step, and returns the element that opened it
  closePopups(): HTMLElement | null {
    return this.deleteStepView()?.closePopups() ?? null;
  }

  // R56: the backdrop, routed by JournalPage: nothing while a change is in flight
  requestClose(): void {
    if (this.methodStore.pending() !== null) return;
    this.close();
  }

  // R33, R35: Esc in a step view is its Cancel; in the list it closes. Routed here by the host
  // and by JournalPage for an Esc on the container itself. Nothing while a change is in flight.
  onEscape(event: Event): void {
    if (this.methodStore.pending() !== null) return;
    if (this.view() !== 'list') {
      event.stopPropagation();
      event.preventDefault();
      this.cancelStep();
      return;
    }
    this.requestClose();
  }

  // R56: × and "Done" do nothing while a change is in flight
  protected close(): void {
    if (this.methodStore.pending() !== null) return;
    this.overlay.close();
  }

  protected retry(): void {
    if (this.methodStore.status() === 'loading') return;
    this.methodStore.load();
    this.focusTitleAfterRetry.set(true);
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

  // R32: the row's pencil, found by id, so it is right wherever the A–Z order put the row
  private focusPencil(id: number): void {
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLButtonElement>(`button[data-rename-id="${id}"]`)
          ?.focus(),
      { injector: this.injector },
    );
  }

  // R34: the row's trash, found by id as focusPencil finds the pencil
  private focusTrash(id: number): void {
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLButtonElement>(`button[data-delete-id="${id}"]`)
          ?.focus(),
      { injector: this.injector },
    );
  }

  // #rename appears (startRename) or is enabled again (after a failed save) only on the next render
  private focusRenameInput(): void {
    afterNextRender(() => this.renameInput()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }
}
