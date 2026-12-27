import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import {
  brewCount,
  methodsAz,
  minRatingLegend,
  ROAST_OPTIONS,
  SORT_OPTIONS,
} from '../../core/format';
import { Roast, SortKey } from '../../core/models';
import { BeanRating } from '../../shared/bean-rating/bean-rating';
import { MethodStore } from '../../methods/method.store';
import { JournalStore } from '../journal.store';
import { noneToNull } from '../journal-query';

// the bean picker's radios, from 1 bean ("Any rating") to 5 beans
const BEAN_LABELS = [
  'Any rating',
  'At least 2 beans',
  'At least 3 beans',
  'At least 4 beans',
  'At least 5 beans',
];

@Component({
  selector: 'app-filters-sheet',
  imports: [
    FormsModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    BeanRating,
  ],
  templateUrl: './filters-sheet.html',
  styleUrl: './filters-sheet.scss',
})
export class FiltersSheet {
  protected readonly store = inject(JournalStore);
  private readonly methodStore = inject(MethodStore);
  private readonly sheet = inject(MatBottomSheetRef);

  protected readonly sortedMethods = computed(() => methodsAz(this.methodStore.methods()));
  protected readonly roastOptions = ROAST_OPTIONS;
  protected readonly sortOptions = SORT_OPTIONS;
  protected readonly beanLabels = BEAN_LABELS;
  protected readonly brewCount = brewCount;
  protected readonly minRatingLegend = minRatingLegend;

  protected pickMethod(value: number | ''): void {
    this.store.setFilter({ methodId: noneToNull(value) });
  }

  protected pickRoast(value: Roast | ''): void {
    this.store.setFilter({ roast: noneToNull(value) });
  }

  // a minimum of 1 bean is no filter
  protected onMinRating(value: number): void {
    this.store.setFilter({ minRating: value === 1 ? null : value });
  }

  protected pickSort(value: SortKey): void {
    this.store.setSort(value);
  }

  protected close(): void {
    this.sheet.dismiss();
  }
}
