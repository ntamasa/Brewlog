import { Component, computed, inject, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { methodsAz, ROAST_OPTIONS, SORT_OPTIONS } from '../../core/format';
import { BrewMethod, BrewQuery, Roast, SortKey } from '../../core/models';
import { Viewport } from '../../core/viewport';
import { JournalStore } from '../journal.store';
import { noneToNull } from '../journal-query';

@Component({
  selector: 'app-journal-toolbar',
  imports: [MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule],
  templateUrl: './journal-toolbar.html',
  styleUrl: './journal-toolbar.scss',
})
export class JournalToolbar {
  query = input.required<BrewQuery>();
  searchChange = output<string>();
  sort = output<SortKey>();
  methods = input.required<BrewMethod[]>();
  filter = output<Partial<BrewQuery>>();
  openFilters = output<void>();

  protected readonly store = inject(JournalStore);
  private readonly viewport = inject(Viewport);
  // below 1120 px the toolbar is Search and Filters only; the filters sheet holds the rest (R42)
  protected readonly compact = computed(() => !this.viewport.isDesktop());

  protected readonly sortedMethods = computed(() => methodsAz(this.methods()));
  protected readonly roastOptions = ROAST_OPTIONS;
  protected readonly sortOptions = SORT_OPTIONS;

  // the "All" and "Any" options have the value '', which means no filter (null)
  protected pickMethod(value: number | ''): void {
    this.filter.emit({ methodId: noneToNull(value) });
  }

  protected pickRoast(value: Roast | ''): void {
    this.filter.emit({ roast: noneToNull(value) });
  }

  protected pickMinRating(value: number | ''): void {
    this.filter.emit({ minRating: noneToNull(value) });
  }
}
