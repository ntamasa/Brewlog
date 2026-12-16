import { Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';
import { formatDate } from '../../core/format';
import { BrewMethod, MethodBrew, Reassignment } from '../../core/models';

@Component({
  selector: 'app-delete-step',
  templateUrl: './delete-step.html',
  styleUrl: './delete-step.scss',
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
  protected readonly targets = signal<Record<number, number>>({});
  protected readonly bulkTarget = signal<number | null>(null);
  protected readonly protectedId = computed<number>(() => {
    throw new Error('BREW-73: not implemented: protectedId()');
  });
  protected readonly targetOptions = computed<BrewMethod[]>(() => {
    throw new Error('BREW-73: not implemented: targetOptions()');
  });
  protected readonly lede = computed<string>(() => {
    throw new Error('BREW-73: not implemented: lede()');
  });
  protected readonly summary = computed<string>(() => {
    throw new Error('BREW-73: not implemented: summary()');
  });

  protected target(brewId: number): number {
    throw new Error(`BREW-73: not implemented: target(${brewId})`);
  }

  protected setTarget(brewId: number, methodId: number): void {
    throw new Error(`BREW-73: not implemented: setTarget(${brewId}, ${methodId})`);
  }

  protected setAll(methodId: number): void {
    throw new Error(`BREW-73: not implemented: setAll(${methodId})`);
  }

  // Esc always stops here (the dialog container must not close), then leaves the step like Keep
  protected onEscape(event: Event): void {
    throw new Error(`BREW-73: not implemented: onEscape(${event.type})`);
  }

  protected cancel(): void {
    throw new Error('BREW-73: not implemented: cancel()');
  }

  protected onClose(): void {
    throw new Error('BREW-73: not implemented: onClose()');
  }

  protected onConfirm(): void {
    throw new Error('BREW-73: not implemented: onConfirm()');
  }
}
