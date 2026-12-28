import { Component, computed, ElementRef, input, output, viewChildren } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { minRatingLegend, ROAST_LABELS } from '../../core/format';
import { BrewMethod, BrewQuery } from '../../core/models';
import { FilterKey, isFiltered } from '../journal-query';

// the chips in their order on screen
const CHIP_ORDER: readonly FilterKey[] = ['q', 'methodId', 'roast', 'minRating'];

@Component({
  selector: 'app-filter-chips',
  imports: [MatButtonModule, MatIconModule],
  templateUrl: './filter-chips.html',
  styleUrl: './filter-chips.scss',
})
export class FilterChips {
  query = input.required<BrewQuery>();
  remove = output<FilterKey>();
  clearAll = output<void>();
  methods = input.required<BrewMethod[]>();

  private readonly closeButtons = viewChildren<ElementRef<HTMLButtonElement>>('closeButton');

  protected readonly isFiltered = computed(() => isFiltered(this.query()));
  protected readonly search = computed(() => this.query().q.trim());
  protected readonly methodName = computed(
    () => this.methods().find((method) => method.id === this.query().methodId)?.name ?? '',
  );
  protected readonly roastLabel = computed(() => {
    const roast = this.query().roast;
    return roast === null ? '' : ROAST_LABELS[roast];
  });
  protected readonly ratingLabel = computed(() => minRatingLegend(this.query().minRating));

  // focuses the × that took the removed one's place, else the one before; false when no chip is left
  focusAfter(removed: FilterKey): boolean {
    const buttons = this.closeButtons();
    const before = CHIP_ORDER.slice(0, CHIP_ORDER.indexOf(removed)).filter((key) =>
      key === 'q' ? this.search() !== '' : this.query()[key] !== null,
    ).length;
    const target = buttons.at(Math.min(before, buttons.length - 1));
    target?.nativeElement.focus();
    return target !== undefined;
  }
}
