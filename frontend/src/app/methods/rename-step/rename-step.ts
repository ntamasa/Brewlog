import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { brewCount, formatDate } from '../../core/format';
import { BrewMethod, MethodBrew } from '../../core/models';

@Component({
  selector: 'app-rename-step',
  imports: [MatButtonModule, MatIconModule],
  templateUrl: './rename-step.html',
  styleUrl: './rename-step.scss',
  host: { '(keydown.escape)': 'onEscape($event)' },
})
export class RenameStep {
  method = input.required<BrewMethod>();
  newName = input.required<string>();
  brews = input.required<MethodBrew[]>();
  saving = input.required<boolean>();
  error = input.required<boolean>();

  confirm = output<void>();
  cancelled = output<void>();
  closeDialog = output<void>();

  protected readonly formatDate = formatDate;
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  private readonly injector = inject(Injector);
  protected readonly count = computed(() => this.brews().length);
  protected readonly lede = computed(
    () =>
      brewCount(this.count()) +
      (this.count() === 1 ? ' uses' : ' use') +
      ' this method and will show the new name:',
  );
  protected readonly primaryLabel = computed(() =>
    this.count() === 1 ? 'Rename for 1 brew' : `Rename for all ${this.count()} brews`,
  );

  constructor() {
    // the title takes focus when the step opens
    afterNextRender(() => this.title().nativeElement.focus(), { injector: this.injector });
  }

  // Esc always stops here (the dialog container must not close); it leaves the step unless a save runs
  protected onEscape(event: Event): void {
    event.stopPropagation();
    event.preventDefault();
    if (!this.saving()) {
      this.cancelled.emit();
    }
  }

  protected onBack(): void {
    if (this.saving()) return;
    this.cancelled.emit();
  }

  protected onCancel(): void {
    if (this.saving()) return;
    this.cancelled.emit();
  }

  protected onClose(): void {
    if (this.saving()) return;
    this.closeDialog.emit();
  }

  protected onConfirm(): void {
    if (this.saving()) return;
    this.confirm.emit();
  }
}
