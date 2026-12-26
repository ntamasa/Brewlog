import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelect, MatSelectModule } from '@angular/material/select';
import { brewCount, formatDate, methodsAz } from '../../core/format';
import { BrewMethod, MethodBrew, Reassignment } from '../../core/models';

@Component({
  selector: 'app-delete-step',
  imports: [MatButtonModule, MatFormFieldModule, MatIconModule, MatSelectModule],
  templateUrl: './delete-step.html',
  styleUrl: './delete-step.scss',
  host: { '(keydown.escape)': 'onEscape($event)' },
})
export class DeleteStep {
  method = input.required<BrewMethod>();
  brews = input.required<MethodBrew[]>();
  methods = input.required<BrewMethod[]>();
  deleting = input.required<boolean>();
  error = input.required<boolean>();

  confirm = output<Reassignment[]>();
  cancelled = output<void>();
  closeDialog = output<void>();

  protected readonly formatDate = formatDate;
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  private readonly selects = viewChildren(MatSelect);

  // R66: closes the open list of its selects and returns the element that opened it, or null
  closePopups(): HTMLElement | null {
    const open = this.selects().find((select) => select.panelOpen);
    if (!open) return null;
    open.close();
    return open._elementRef.nativeElement;
  }
  private readonly injector = inject(Injector);

  // a brew's target by brew id; every brew starts on the protected method ("Other")
  protected readonly targets = signal<Record<number, number>>({});
  protected readonly bulkTarget = signal<number | null>(null);
  protected readonly protectedId = computed(() => this.methods().find((m) => m.protected)!.id);
  protected readonly targetOptions = computed(() =>
    methodsAz(this.methods()).filter((m) => m.id !== this.method().id),
  );
  protected readonly count = computed(() => this.brews().length);
  protected readonly lede = computed(
    () =>
      brewCount(this.count()) +
      (this.count() === 1 ? ' uses' : ' use') +
      ' this method. Choose where each one goes; any you leave on “Other” move there. Deleting the method can’t be undone.',
  );
  // "<count> to <method>", largest count first, equal counts in the target list order
  protected readonly summary = computed(() =>
    this.targetOptions()
      .map((option) => ({
        option,
        n: this.brews().filter((b) => this.target(b.id) === option.id).length,
      }))
      .filter((group) => group.n > 0)
      .sort((a, b) => b.n - a.n)
      .map((group) => `${group.n} to ${group.option.name}`)
      .join(' · '),
  );

  constructor() {
    // the title takes focus when the step opens
    afterNextRender(() => this.title().nativeElement.focus(), { injector: this.injector });
  }

  protected target(brewId: number): number {
    return this.targets()[brewId] ?? this.protectedId();
  }

  protected setTarget(brewId: number, methodId: number): void {
    this.targets.update((targets) => ({ ...targets, [brewId]: methodId }));
  }

  protected setAll(methodId: number): void {
    this.bulkTarget.set(methodId);
    this.targets.set(Object.fromEntries(this.brews().map((b) => [b.id, methodId])));
  }

  // Esc always stops here (the dialog container must not close), then leaves the step like Keep
  protected onEscape(event: Event): void {
    event.stopPropagation();
    event.preventDefault();
    this.cancel();
  }

  protected cancel(): void {
    if (this.deleting()) return;
    this.cancelled.emit();
  }

  protected onClose(): void {
    if (this.deleting()) return;
    this.closeDialog.emit();
  }

  protected onConfirm(): void {
    if (this.deleting()) return;
    this.confirm.emit(this.brews().map((b) => ({ brewId: b.id, methodId: this.target(b.id) })));
  }
}
