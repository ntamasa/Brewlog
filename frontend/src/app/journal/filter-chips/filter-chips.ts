import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { minRatingLegend, ROAST_LABELS } from '../../core/format';
import { BrewMethod, BrewQuery } from '../../core/models';
import { FilterKey, isFiltered } from '../journal-query';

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
}
